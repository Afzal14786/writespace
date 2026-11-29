import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { createHmac, randomInt, timingSafeEqual } from "crypto";
import env from "@config/env";
import bcrypt from "bcryptjs";
import { authChallenges } from "@db/schema/auth-challenges";
import type { DeleteOwnAccountInput } from "./dtos/delete-account.dto";
import { db } from "../../db";
import { users, type User } from "@db/schema/users";
import { contentItems } from "@db/schema";
import { follows } from "@db/schema/follows";
import { authIdentities } from "@db/schema/auth-identities";
import { authService } from "../auth/auth.service";
import type { UpdatePasswordInput } from "./dtos/update-password.dto";
import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import type { UpdateProfileDto } from "./dtos/update-profile.dto";
import type {
  PublicUser,
  PublicProfile,
  StudioContentCounts,
} from "./interface/user.interface";
import { addMediaCleanupJob } from "@shared/queues/media.queue";
import logger from "@config/logger";

import { sessionService } from "../sessions/session.service";
import {
  securityEventRepository,
  SECURITY_EVENT_OUTCOMES,
  SECURITY_EVENT_TYPES,
} from "../sessions/security-event.repository";
import { notificationService } from "../notification/notification.service";

const SALT_ROUNDS = 12;

const ACCOUNT_DELETION_OTP_TTL_MINUTES = 15;

function hashAccountDeletionOtp(userId: string, otp: string): string {
  return createHmac("sha256", Buffer.from(env.AUTH_CHALLENGE_SECRET, "hex"))
    .update(`writespace:account_deletion:${userId}:${otp}`)
    .digest("hex");
}

function safeDigestEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export interface UsernameAvailability {
  available: boolean;
  suggestions?: string[];
}

/** Compact public author card returned by GET /api/v1/users/suggested. */
export interface SuggestedUser {
  id: string;
  username: string;
  fullname: string;
  headline: string | null;
  bio: string | null;
  profileImageUrl: string | null;
  totalPosts: number;
  totalFollowers: number;
  isFollowingByMe: boolean;
}

export class UserService {
  /**
   * Strip sensitive authentication and account-management columns before
   * returning a user record to the account owner.
   */
  private static toPublicUser(user: User): PublicUser {
    const hasPassword = Boolean(user.passwordHash);
    const publicFields = { ...user };

    Reflect.deleteProperty(publicFields, "passwordHash");
    Reflect.deleteProperty(publicFields, "loginAttempts");
    Reflect.deleteProperty(publicFields, "lockUntil");
    Reflect.deleteProperty(publicFields, "googleAuth");
    Reflect.deleteProperty(publicFields, "githubAuth");
    Reflect.deleteProperty(publicFields, "statusReason");
    Reflect.deleteProperty(publicFields, "statusUpdatedAt");
    Reflect.deleteProperty(publicFields, "statusUpdatedBy");
    Reflect.deleteProperty(publicFields, "suspendedUntil");

    return {
      ...publicFields,
      hasPassword,
    } as PublicUser;
  }

  /**
   * Enqueue replaced or uncommitted profile/banner Cloudinary assets for
   * asynchronous deletion via the BullMQ media-cleanup queue.
   *
   * Must only be called after DB commit (for replaced assets) or inside an
   * error handler (for newly uploaded assets whose DB write rolled back).
   */
  private static async enqueueMediaCleanup(
    userId: string,
    publicIds: string[],
  ): Promise<void> {
    const uniquePublicIds = [
      ...new Set(
        publicIds
          .map((id) => id.trim())
          .filter(
            (id) =>
              id.length > 0 &&
              !id.startsWith("http://") &&
              !id.startsWith("https://"),
          ),
      ),
    ];

    if (uniquePublicIds.length === 0) {
      return;
    }

    try {
      await addMediaCleanupJob(uniquePublicIds);
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(`Failed to enqueue Cloudinary cleanup for User ${userId}`, {
        error: err,
        publicIds: uniquePublicIds,
      });
    }
  }

  /**
   * Check whether a normalized username is available and generate up to three
   * numeric fallback suggestions when taken.
   */
  public static async checkUsernameAvailability(
    username: string,
  ): Promise<UsernameAvailability> {
    const normalizedUsername = username.trim().toLowerCase();

    if (!normalizedUsername) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Username cannot be empty");
    }

    const existing = await db.query.users.findFirst({
      where: eq(users.username, normalizedUsername),
      columns: { id: true },
    });

    if (!existing) return { available: true };

    const suggestions: string[] = [];
    for (let i = 0; i < 15 && suggestions.length < 3; i++) {
      const candidate = `${normalizedUsername}${Math.floor(Math.random() * 900) + 100}`;
      const isTaken = await db.query.users.findFirst({
        where: eq(users.username, candidate),
        columns: { id: true },
      });
      if (!isTaken) suggestions.push(candidate);
    }

    return { available: false, suggestions };
  }

  /**
   * Search active users by username or fullname (case-insensitive ILIKE).
   */
  public static async searchUsers(query: string, limitCount = 5) {
    if (!query || query.trim() === "") return [];

    const searchPattern = `%${query}%`;

    const results = await db.query.users.findMany({
      where: and(
        eq(users.status, "active"),
        or(
          ilike(users.username, searchPattern),
          ilike(users.fullname, searchPattern),
        ),
      ),
      columns: {
        id: true,
        username: true,
        fullname: true,
        profileImageUrl: true,
        headline: true,
      },
      limit: limitCount,
    });

    return results;
  }

  /**
   * Retrieve suggested active authors for discovery widgets
   * (GET /api/v1/users/suggested).
   *
   * - Unauthenticated visitors receive the top active authors ordered by
   *   totalFollowers DESC, totalPosts DESC, createdAt ASC.
   * - Authenticated callers additionally exclude themselves and any author
   *   they already follow.
   */
  public static async getSuggestedUsers(
    currentUserId?: string,
    limit = 5,
  ): Promise<SuggestedUser[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Suggested users limit must be an integer between 1 and 20",
      );
    }

    const conditions: SQL<unknown>[] = [eq(users.status, "active")];

    if (currentUserId) {
      conditions.push(ne(users.id, currentUserId));
      conditions.push(
        sql`NOT EXISTS (
          SELECT 1
          FROM ${follows}
          WHERE ${follows.followerId} = ${currentUserId}
            AND ${follows.followingId} = ${users.id}
        )`,
      );
    }

    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullname: users.fullname,
        headline: users.headline,
        bio: users.bio,
        profileImageUrl: users.profileImageUrl,
        totalPosts: users.totalPosts,
        totalFollowers: users.totalFollowers,
      })
      .from(users)
      .where(and(...conditions))
      .orderBy(
        desc(users.totalFollowers),
        desc(users.totalPosts),
        asc(users.createdAt),
      )
      .limit(limit);

    return rows.map((row) => ({
      ...row,
      isFollowingByMe: false,
    }));
  }

  /**
   * Retrieve a public user profile by username.
   *
   * Accessible to both unauthenticated visitors and authenticated users
   * (optionalAuthenticate). Returns isFollowingByMe: false when requesterId
   * is undefined or matches the profile owner.
   */
  public static async getUserProfile(
    username: string,
    currentUserId?: string,
  ): Promise<PublicProfile & { isFollowingByMe: boolean }> {
    const normalizedUsername = username.trim().toLowerCase();

    const user = await db.query.users.findFirst({
      where: and(
        eq(users.username, normalizedUsername),
        eq(users.status, "active"),
      ),
      columns: {
        id: true,
        fullname: true,
        username: true,
        bio: true,
        headline: true,
        location: true,
        profileImageUrl: true,
        bannerImageUrl: true,

        youtube: true,
        instagram: true,
        facebook: true,
        twitter: true,
        github: true,
        website: true,
        linkedin: true,
        leetcode: true,
        geeksforgeeks: true,
        codeforces: true,

        totalPosts: true,
        totalReads: true,
        totalFollowers: true,
        totalFollowing: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
    }

    let isFollowingByMe = false;

    if (currentUserId && currentUserId !== user.id) {
      const [followRecord] = await db
        .select({ followerId: follows.followerId })
        .from(follows)
        .where(
          and(
            eq(follows.followerId, currentUserId),
            eq(follows.followingId, user.id),
          ),
        )
        .limit(1);

      isFollowingByMe = Boolean(followRecord);
    }

    return {
      ...user,
      isFollowingByMe,
    };
  }

  /**
   * Retrieve the authenticated user's own account record (PublicUser).
   */
  public static async getMe(userId: string): Promise<PublicUser> {
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user)
      throw new AppError(HTTP_STATUS.NOT_FOUND, "User session invalid");
    return this.toPublicUser(user);
  }

  /**
   * Update personal info, social links, and/or profile/banner images.
   *
   * - Locks the user row inside a transaction to safely capture previous
   *   Cloudinary public IDs before overwriting them.
   * - After commit, enqueues replaced profile/banner public IDs to
   *   media-cleanup so old assets do not accumulate in Cloudinary.
   * - If validation or the DB transaction fails, enqueues any newly uploaded
   *   assets from this request for cleanup so failed requests do not leak files.
   */
  public static async updateUser(
    userId: string,
    updateData: UpdateProfileDto,
    mediaPaths?: {
      profileImage?: { url: string; publicId: string };
      bannerImage?: { url: string; publicId: string };
    },
  ): Promise<PublicUser> {
    try {
      const sanitized: Partial<User> = {};
      let isCriticalUpdate = false;

      // 1. Extract Personal Info
      if (updateData.personal_info) {
        const { fullname, bio, headline, location } = updateData.personal_info;

        if (fullname !== undefined) {
          sanitized.fullname = fullname;
          isCriticalUpdate = true; // Name change warrants an email
        }

        if (bio !== undefined) sanitized.bio = bio;
        if (headline !== undefined) sanitized.headline = headline;
        if (location !== undefined) sanitized.location = location;
      }

      // 2. Extract Social Links
      if (updateData.social_links) {
        const {
          website,
          github,
          twitter,
          linkedin,
          instagram,
          youtube,
          facebook,
          leetcode,
          geeksforgeeks,
          codeforces,
        } = updateData.social_links;
        if (website !== undefined) sanitized.website = website;
        if (github !== undefined) sanitized.github = github;
        if (twitter !== undefined) sanitized.twitter = twitter;
        if (linkedin !== undefined) sanitized.linkedin = linkedin;
        if (instagram !== undefined) sanitized.instagram = instagram;
        if (youtube !== undefined) sanitized.youtube = youtube;
        if (facebook !== undefined) sanitized.facebook = facebook;
        if (leetcode !== undefined) sanitized.leetcode = leetcode;
        if (geeksforgeeks !== undefined)
          sanitized.geeksforgeeks = geeksforgeeks;
        if (codeforces !== undefined) sanitized.codeforces = codeforces;
      }

      // 3. Extract Media Paths (Cloudinary)
      if (mediaPaths?.profileImage) {
        sanitized.profileImageUrl = mediaPaths.profileImage.url;
        sanitized.profileImagePublicId = mediaPaths.profileImage.publicId;
      }

      if (mediaPaths?.bannerImage) {
        sanitized.bannerImageUrl = mediaPaths.bannerImage.url;
        sanitized.bannerImagePublicId = mediaPaths.bannerImage.publicId;
      }

      if (Object.keys(sanitized).length === 0) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "No valid fields provided for update",
        );
      }

      // 4. Lock user row, capture replaced Cloudinary public IDs, and update atomically.
      const { updated, replacedPublicIds } = await db.transaction(
        async (tx) => {
          const [existing] = await tx
            .select({
              id: users.id,
              profileImagePublicId: users.profileImagePublicId,
              bannerImagePublicId: users.bannerImagePublicId,
            })
            .from(users)
            .where(eq(users.id, userId))
            .for("update");

          if (!existing) {
            throw new AppError(
              HTTP_STATUS.NOT_FOUND,
              "User not found during update",
            );
          }

          const [updatedRow] = await tx
            .update(users)
            .set({ ...sanitized, updatedAt: new Date() })
            .where(eq(users.id, userId))
            .returning();

          if (!updatedRow) {
            throw new AppError(
              HTTP_STATUS.NOT_FOUND,
              "User not found during update",
            );
          }

          const toCleanup: string[] = [];

          if (
            mediaPaths?.profileImage &&
            existing.profileImagePublicId &&
            existing.profileImagePublicId.trim() !== "" &&
            existing.profileImagePublicId !== mediaPaths.profileImage.publicId
          ) {
            toCleanup.push(existing.profileImagePublicId.trim());
          }

          if (
            mediaPaths?.bannerImage &&
            existing.bannerImagePublicId &&
            existing.bannerImagePublicId.trim() !== "" &&
            existing.bannerImagePublicId !== mediaPaths.bannerImage.publicId
          ) {
            toCleanup.push(existing.bannerImagePublicId.trim());
          }

          return {
            updated: updatedRow,
            replacedPublicIds: toCleanup,
          };
        },
      );

      // 5. Enqueue cleanup of old Cloudinary assets only after commit succeeds.
      await this.enqueueMediaCleanup(userId, replacedPublicIds);

      if (isCriticalUpdate) {
        notificationService
          .sendProfileUpdateEmail(updated.email, updated.username)
          .catch((err) =>
            console.error("Failed to send profile update email:", err),
          );
      }

      return this.toPublicUser(updated);
    } catch (error) {
      // Clean up any newly uploaded assets from this request if the DB update failed.
      const newlyUploadedPublicIds = [
        mediaPaths?.profileImage?.publicId,
        mediaPaths?.bannerImage?.publicId,
      ].filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0,
      );

      if (newlyUploadedPublicIds.length > 0) {
        await this.enqueueMediaCleanup(userId, newlyUploadedPublicIds);
      }

      throw error;
    }
  }

  /**
   * Changes the password of an authenticated user.
   *
   * The user must provide the current password before a new password
   * can be saved. Other sessions are revoked while the current session
   * remains active.
   *
   * Password updates, session revocation, and security events are
   * committed in one transaction.
   */
  public static async updatePassword(
    userId: string,
    currentSessionId: string,
    data: UpdatePasswordInput,
  ): Promise<{ message: string }> {
    const [user] = await db
      .select({
        id: users.id,
        passwordHash: users.passwordHash,
        email: users.email,
        username: users.username,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || !user.passwordHash) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "User not found or uses social login without a password.",
      );
    }

    const isMatch = await bcrypt.compare(
      data.currentPassword,
      user.passwordHash,
    );

    if (!isMatch) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        "Incorrect current password",
      );
    }

    const newPasswordHash = await bcrypt.hash(data.newPassword, SALT_ROUNDS);
    const now = new Date();

    await db.transaction(async (tx) => {
      // Lock the account and verify its password did not change concurrently.
      const [lockedUser] = await tx
        .select({
          id: users.id,
          passwordHash: users.passwordHash,
        })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");

      if (!lockedUser || lockedUser.passwordHash !== user.passwordHash) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "Your password has changed. Please try again.",
        );
      }

      // Keep the legacy user record and password identity synchronized.
      await tx
        .update(users)
        .set({ passwordHash: newPasswordHash })
        .where(eq(users.id, userId));

      const [passwordIdentity] = await tx
        .update(authIdentities)
        .set({
          passwordHash: newPasswordHash,
          updatedAt: now,
        })
        .where(
          and(
            eq(authIdentities.userId, userId),
            eq(authIdentities.provider, "password"),
          ),
        )
        .returning({ id: authIdentities.id });

      // Support transitional accounts without a password identity record.
      if (!passwordIdentity) {
        await tx.insert(authIdentities).values({
          userId,
          provider: "password",
          passwordHash: newPasswordHash,
        });
      }

      // Revoke every other session while keeping the current session active.
      await sessionService.revokeOtherUserSessionsInTransaction(
        tx,
        userId,
        currentSessionId,
        now,
        "password_changed",
      );

      // Record the password change atomically (also emits the security outbox event).
      await securityEventRepository.create(tx, {
        userId,
        sessionId: currentSessionId,
        eventType: SECURITY_EVENT_TYPES.PASSWORD_CHANGED,
        outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
        reason: "authenticated_password_change",
        metadata: {},
        occurredAt: now,
      });
    });

    return {
      message:
        "Password updated successfully. Other sessions have been signed out.",
    };
  }

  /**
   * Issue a 6-digit email verification code for authenticated self-deletion.
   * Allows OAuth-only accounts (Google/GitHub) and password users alike to
   * confirm ownership before permanently closing their account.
   */
  public static async requestAccountDeletionOtp(
    userId: string,
  ): Promise<{ message: string; expiresMinutes: number }> {
    const [account] = await db
      .select({
        id: users.id,
        fullname: users.fullname,
        username: users.username,
        email: users.email,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!account || account.status !== "active") {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        "Active user account not found",
      );
    }

    if (account.role === "admin") {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        "Administrator accounts cannot be self-deleted",
      );
    }

    const otp = String(randomInt(100000, 1000000));
    const secretHash = hashAccountDeletionOtp(account.id, otp);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + ACCOUNT_DELETION_OTP_TTL_MINUTES * 60 * 1000,
    );

    await db.transaction(async (tx) => {
      // Revoke any prior open deletion challenges for this user.
      await tx
        .update(authChallenges)
        .set({ revokedAt: now })
        .where(
          and(
            eq(authChallenges.userId, account.id),
            eq(authChallenges.purpose, "account_deletion"),
            isNull(authChallenges.consumedAt),
            isNull(authChallenges.revokedAt),
          ),
        );

      await tx.insert(authChallenges).values({
        userId: account.id,
        purpose: "account_deletion",
        targetEmail: account.email,
        secretHash,
        attempts: 0,
        maxAttempts: 5,
        expiresAt,
      });
    });

    await notificationService.sendAccountDeletionOtpEmail(
      account.email,
      account.fullname,
      account.username,
      otp,
      ACCOUNT_DELETION_OTP_TTL_MINUTES,
    );

    return {
      message: "A 6-digit verification code has been sent to your email.",
      expiresMinutes: ACCOUNT_DELETION_OTP_TTL_MINUTES,
    };
  }

  /**
   * Voluntarily delete the authenticated user's own account (`status = "deleted"`).
   *
   * Security & data-integrity guarantees:
   * - Blocks `admin` accounts from self-deleting to prevent operator lockout.
   * - Requires exact username confirmation + either valid password or valid OTP.
   * - Atomically sets `status = "deleted"`, consumes the OTP (if used), revokes
   *   all active `auth_sessions`, and preserves published content dynamically
   *   masked as "Deleted User" (distinct from admin "Suspended User").
   * - Post-commit: cleans up legacy Redis refresh tokens and queues the
   *   Account Deleted confirmation email.
   */
  public static async deleteOwnAccount(
    userId: string,
    data: DeleteOwnAccountInput,
  ): Promise<void> {
    const [account] = await db
      .select({
        id: users.id,
        fullname: users.fullname,
        username: users.username,
        email: users.email,
        passwordHash: users.passwordHash,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!account || account.status !== "active") {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        "Active user account not found",
      );
    }

    if (account.role === "admin") {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        "Administrator accounts cannot be self-deleted",
      );
    }

    const normalizedConfirmation = data.confirmUsername
      .trim()
      .replace(/^@/, "")
      .toLowerCase();

    if (normalizedConfirmation !== account.username.toLowerCase()) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Confirmation username does not match your account username",
      );
    }

    const now = new Date();
    let challengeIdToConsume: string | null = null;

    if (data.password) {
      if (!account.passwordHash) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "This account uses social login. Please verify deletion with a 6-digit email code.",
        );
      }

      const passwordMatches = await bcrypt.compare(
        data.password,
        account.passwordHash,
      );

      if (!passwordMatches) {
        throw new AppError(
          HTTP_STATUS.UNAUTHORIZED,
          "Incorrect password. Account deletion cancelled.",
        );
      }
    } else if (data.otp) {
      const [challenge] = await db
        .select()
        .from(authChallenges)
        .where(
          and(
            eq(authChallenges.userId, account.id),
            eq(authChallenges.purpose, "account_deletion"),
            isNull(authChallenges.consumedAt),
            isNull(authChallenges.revokedAt),
            gt(authChallenges.expiresAt, now),
          ),
        )
        .orderBy(desc(authChallenges.createdAt))
        .limit(1);

      if (!challenge || challenge.attempts >= challenge.maxAttempts) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Verification code is invalid or expired. Please request a new code.",
        );
      }

      const submittedHash = hashAccountDeletionOtp(account.id, data.otp);
      if (!safeDigestEqual(submittedHash, challenge.secretHash)) {
        await db
          .update(authChallenges)
          .set({ attempts: sql`${authChallenges.attempts} + 1` })
          .where(eq(authChallenges.id, challenge.id));

        throw new AppError(
          HTTP_STATUS.UNAUTHORIZED,
          "Invalid verification code.",
        );
      }

      challengeIdToConsume = challenge.id;
    } else {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        account.passwordHash
          ? "Please confirm deletion with your password or an email verification code."
          : "Please request and enter the 6-digit verification code sent to your email.",
      );
    }

    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: users.id, status: users.status, role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");

      if (!locked || locked.status !== "active") {
        throw new AppError(HTTP_STATUS.CONFLICT, "Account is no longer active");
      }

      if (locked.role === "admin") {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "Administrator accounts cannot be self-deleted",
        );
      }

      if (challengeIdToConsume) {
        await tx
          .update(authChallenges)
          .set({ consumedAt: now })
          .where(eq(authChallenges.id, challengeIdToConsume));
      }

      await tx
        .update(users)
        .set({
          status: "deleted",
          statusReason: data.reason ?? "User requested account deletion",
          statusUpdatedAt: now,
          statusUpdatedBy: userId,
          suspendedUntil: null,
          loginAttempts: 0,
          lockUntil: null,
        })
        .where(eq(users.id, userId));

      await sessionService.revokeAllUserSessionsInTransaction(
        tx,
        userId,
        now,
        "account_deleted",
      );
    });

    // Post-commit cleanup & confirmation email (never fail an already-committed deletion).
    try {
      await authService.revokeAllRefreshTokens(userId);
    } catch (error) {
      logger.error(
        "Failed to clean up legacy refresh tokens after self-deletion",
        {
          userId,
          error,
        },
      );
    }

    try {
      await notificationService.sendAccountDeletedEmail(
        account.email,
        account.fullname,
        account.username,
        now.toISOString(),
      );
    } catch (error) {
      logger.error("Failed to enqueue account deleted confirmation email", {
        userId,
        error,
      });
    }
  }

  /**
   * Suspends an account and revokes all associated authentication sessions.
   */
  public static async deleteUser(userId: string): Promise<void> {
    const now = new Date();

    await db.transaction(async (tx) => {
      const [account] = await tx
        .select({
          id: users.id,
          status: users.status,
        })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");

      if (!account) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      const isNewSuspension = account.status !== "suspended";

      await tx
        .update(users)
        .set({ status: "suspended" })
        .where(eq(users.id, userId));

      await sessionService.revokeAllUserSessionsInTransaction(
        tx,
        userId,
        now,
        "account_suspended",
      );

      if (isNewSuspension) {
        await securityEventRepository.create(tx, {
          userId,
          sessionId: null,
          eventType: SECURITY_EVENT_TYPES.ACCOUNT_SUSPENDED,
          outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
          reason: "account_suspended",
          metadata: {},
          occurredAt: now,
        });
      }
    });

    try {
      await authService.revokeAllRefreshTokens(userId);
    } catch (error) {
      console.error("Failed to clean up legacy refresh tokens:", {
        userId,
        error,
      });
    }
  }

  /**
   * Returns exact Creator Studio counts grouped by lifecycle status
   * (`draft`, `scheduled`, `published`) and content type (`article`, `post`).
   *
   * Uses a single `GROUP BY` aggregate query rather than deriving counts from
   * cursor-paginated list responses so tab badges remain exact beyond page 1.
   */
  public static async getMyStudioCounts(
    userId: string,
  ): Promise<StudioContentCounts> {
    const rows = await db
      .select({
        status: contentItems.status,
        contentType: contentItems.contentType,
        count: sql<number>`count(*)::int`,
      })
      .from(contentItems)
      .where(
        and(
          eq(contentItems.authorId, userId),
          inArray(contentItems.status, ["draft", "scheduled", "published"]),
        ),
      )
      .groupBy(contentItems.status, contentItems.contentType);

    // Pre-seed every status bucket with zeros so the API contract is always
    // complete even when an author has no items in a given status or type.
    const byStatus: StudioContentCounts["byStatus"] = {
      draft: { all: 0, article: 0, post: 0 },
      scheduled: { all: 0, article: 0, post: 0 },
      published: { all: 0, article: 0, post: 0 },
    };

    let total = 0;

    for (const row of rows) {
      if (
        row.status !== "draft" &&
        row.status !== "scheduled" &&
        row.status !== "published"
      ) {
        continue;
      }

      const bucket = byStatus[row.status];
      const count = Number(row.count) || 0;

      if (row.contentType === "article") {
        bucket.article += count;
      } else if (row.contentType === "post") {
        bucket.post += count;
      }

      bucket.all += count;
      total += count;
    }

    return { byStatus, total };
  }

  /**
   * Fast, raw DB lookup used specifically for generating public profile
   * Open Graph PNG cards (active accounts only).
   */
  public static async getRawUserDataForOgImage(username: string) {
    const normalizedUsername = username.trim().toLowerCase();

    const user = await db.query.users.findFirst({
      where: and(
        eq(users.username, normalizedUsername),
        eq(users.status, "active"),
      ),
      columns: {
        username: true,
        fullname: true,
        headline: true,
        profileImageUrl: true,
      },
    });

    if (!user) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        "User not found for OG generation",
      );
    }

    return user;
  }
}
