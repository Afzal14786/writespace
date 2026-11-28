import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { and, desc, eq, gt, isNull, sql, type SQL } from "drizzle-orm";

import env from "@config/env";
import logger from "@config/logger";
import { db } from "../../../db";
import { accountAppeals, authChallenges, users } from "@db/schema";
import { notificationService } from "@modules/notification/notification.service";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { AppError } from "@shared/utils/app.error";

import type {
  ListAdminAppealsQuery,
  RequestAppealOtpBody,
  ReviewAppealBody,
  SubmitAppealBody,
} from "../dto/admin-moderation.dto";
import { UUID_REGEX } from "../dto/admin-user.dto";
import {
  ADMIN_AUDIT_ACTIONS,
  adminAuditRepository,
} from "../repositories/admin-audit.repository";
import type { AdminActorContext } from "./admin-user.service";

const APPEAL_OTP_TTL_MINUTES = 15;

function assertValidUuid(value: string, label: string): void {
  if (!UUID_REGEX.test(value)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, `Invalid ${label}`);
  }
}

/**
 * Derive an HMAC-SHA256 digest for short-lived appeal OTPs using a dedicated
 * domain prefix so raw 6-digit codes are never stored in PostgreSQL.
 */
function hashAppealOtp(email: string, otp: string): string {
  return createHmac("sha256", env.JWT_ACCESS_SECRET)
    .update(`writespace:account_appeal:${email.toLowerCase()}:${otp}`)
    .digest("hex");
}

function safeDigestEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  if (
    "cause" in error &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "code" in error.cause &&
    error.cause.code === "23505"
  ) {
    return true;
  }
  return false;
}

/**
 * Service managing suspended-account reinstatement appeals:
 * - Public OTP verification & appeal submission (`POST /api/v1/appeals/*`)
 * - Admin appeals queue & approve/reject decisions (`/api/v1/admin/appeals/*`)
 */
export class AdminAppealService {
  /**
   * Issue a 6-digit email OTP to verify ownership of a suspended account.
   *
   * Returns a generic response regardless of whether the email exists or is
   * suspended to avoid leaking account status to unauthenticated callers.
   */
  public async requestAppealOtp(
    body: RequestAppealOtpBody,
  ): Promise<{ message: string }> {
    const email = body.email.trim().toLowerCase();

    const [user] = await db
      .select({
        id: users.id,
        fullname: users.fullname,
        email: users.email,
        status: users.status,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (user && user.status === "suspended") {
      const [existingPending] = await db
        .select({ id: accountAppeals.id })
        .from(accountAppeals)
        .where(
          and(
            eq(accountAppeals.userId, user.id),
            eq(accountAppeals.status, "pending"),
          ),
        )
        .limit(1);

      if (!existingPending) {
        const otp = String(randomInt(100000, 1000000));
        const secretHash = hashAppealOtp(email, otp);
        const now = new Date();
        const expiresAt = new Date(
          now.getTime() + APPEAL_OTP_TTL_MINUTES * 60 * 1000,
        );

        await db.transaction(async (tx) => {
          // Revoke any prior active appeal OTPs for this email.
          await tx
            .update(authChallenges)
            .set({ revokedAt: now })
            .where(
              and(
                eq(authChallenges.targetEmail, email),
                eq(authChallenges.purpose, "account_appeal"),
                isNull(authChallenges.consumedAt),
                isNull(authChallenges.revokedAt),
              ),
            );

          await tx.insert(authChallenges).values({
            userId: user.id,
            purpose: "account_appeal",
            targetEmail: email,
            secretHash,
            attempts: 0,
            maxAttempts: 5,
            expiresAt,
          });
        });

        await notificationService.sendAppealOtpEmail(
          user.email,
          user.fullname,
          otp,
          APPEAL_OTP_TTL_MINUTES,
        );
      }
    }

    return {
      message:
        "If this email belongs to a suspended account without an open appeal, a 6-digit verification code has been sent.",
    };
  }

  /**
   * Verify the 6-digit email OTP and create a `pending` reinstatement appeal.
   */
  public async submitAppeal(body: SubmitAppealBody) {
    const email = body.email.trim().toLowerCase();
    const now = new Date();

    const [user] = await db
      .select({
        id: users.id,
        status: users.status,
        statusReason: users.statusReason,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user || user.status !== "suspended") {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Invalid verification code or account is not eligible for appeal",
      );
    }

    const [challenge] = await db
      .select()
      .from(authChallenges)
      .where(
        and(
          eq(authChallenges.targetEmail, email),
          eq(authChallenges.purpose, "account_appeal"),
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
        "Verification code is invalid or has expired. Please request a new code.",
      );
    }

    const suppliedHash = hashAppealOtp(email, body.otp);
    if (!safeDigestEqual(suppliedHash, challenge.secretHash)) {
      await db
        .update(authChallenges)
        .set({ attempts: sql`${authChallenges.attempts} + 1` })
        .where(eq(authChallenges.id, challenge.id));

      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Verification code is invalid or has expired.",
      );
    }

    try {
      return await db.transaction(async (tx) => {
        await tx
          .update(authChallenges)
          .set({ consumedAt: now })
          .where(eq(authChallenges.id, challenge.id));

        const [created] = await tx
          .insert(accountAppeals)
          .values({
            userId: user.id,
            status: "pending",
            accountStatusSnapshot: user.status,
            suspensionReasonSnapshot: user.statusReason,
            message: body.message,
          })
          .returning({
            id: accountAppeals.id,
            status: accountAppeals.status,
            createdAt: accountAppeals.createdAt,
          });

        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "You already have a pending appeal under review",
        );
      }
      throw error;
    }
  }

  /**
   * Paginated admin appeals queue with user metadata and global status counts.
   */
  public async listAppeals(query: ListAdminAppealsQuery) {
    const conditions: SQL<unknown>[] = [];

    if (query.status) {
      conditions.push(eq(accountAppeals.status, query.status));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.limit;

    const [rows, [filteredCountRow], [globalCountsRow]] = await Promise.all([
      db
        .select({
          id: accountAppeals.id,
          status: accountAppeals.status,
          accountStatusSnapshot: accountAppeals.accountStatusSnapshot,
          suspensionReasonSnapshot: accountAppeals.suspensionReasonSnapshot,
          message: accountAppeals.message,
          reviewedBy: accountAppeals.reviewedBy,
          reviewedAt: accountAppeals.reviewedAt,
          reviewNote: accountAppeals.reviewNote,
          createdAt: accountAppeals.createdAt,
          updatedAt: accountAppeals.updatedAt,
          user: {
            id: users.id,
            username: users.username,
            fullname: users.fullname,
            email: users.email,
            status: users.status,
            profileImageUrl: users.profileImageUrl,
          },
        })
        .from(accountAppeals)
        .innerJoin(users, eq(accountAppeals.userId, users.id))
        .where(whereClause)
        .orderBy(desc(accountAppeals.createdAt), desc(accountAppeals.id))
        .limit(query.limit)
        .offset(offset),

      db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(accountAppeals)
        .where(whereClause),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          pending: sql<number>`COUNT(*) FILTER (WHERE ${accountAppeals.status} = 'pending')::int`,
          approved: sql<number>`COUNT(*) FILTER (WHERE ${accountAppeals.status} = 'approved')::int`,
          rejected: sql<number>`COUNT(*) FILTER (WHERE ${accountAppeals.status} = 'rejected')::int`,
        })
        .from(accountAppeals),
    ]);

    const total = Number(filteredCountRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      appeals: rows,
      counts: {
        total: Number(globalCountsRow?.total ?? 0),
        pending: Number(globalCountsRow?.pending ?? 0),
        approved: Number(globalCountsRow?.approved ?? 0),
        rejected: Number(globalCountsRow?.rejected ?? 0),
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  /**
   * Approve or reject a pending appeal.
   *
   * - `approved`: Atomically restores the user to `active`, clears lockouts
   *   and suspension metadata, logs `appeal.approved`, and queues the
   *   Account Restored email after commit.
   * - `rejected`: Marks the appeal `rejected`, logs `appeal.rejected`, and
   *   queues the Appeal Decision email after commit.
   */
  public async reviewAppeal(
    appealId: string,
    body: ReviewAppealBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(appealId, "appeal ID");
    const now = new Date();

    const { updatedAppeal, recipient } = await db.transaction(async (tx) => {
      const [appeal] = await tx
        .select()
        .from(accountAppeals)
        .where(eq(accountAppeals.id, appealId))
        .for("update");

      if (!appeal) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Appeal not found");
      }

      if (appeal.status !== "pending") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          `Appeal has already been ${appeal.status}`,
        );
      }

      const [account] = await tx
        .select({
          id: users.id,
          fullname: users.fullname,
          email: users.email,
          status: users.status,
        })
        .from(users)
        .where(eq(users.id, appeal.userId))
        .for("update");

      if (!account) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Appealing user not found");
      }

      if (body.decision === "approved") {
        await tx
          .update(users)
          .set({
            status: "active",
            statusReason: null,
            statusUpdatedAt: now,
            statusUpdatedBy: actor.adminId,
            suspendedUntil: null,
            loginAttempts: 0,
            lockUntil: null,
          })
          .where(eq(users.id, account.id));
      }

      const [resolved] = await tx
        .update(accountAppeals)
        .set({
          status: body.decision,
          reviewedBy: actor.adminId,
          reviewedAt: now,
          reviewNote: body.reviewNote ?? null,
        })
        .where(eq(accountAppeals.id, appealId))
        .returning();

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action:
          body.decision === "approved"
            ? ADMIN_AUDIT_ACTIONS.APPEAL_APPROVED
            : ADMIN_AUDIT_ACTIONS.APPEAL_REJECTED,
        targetType: "account_appeal",
        targetId: appealId,
        reason: body.reviewNote ?? null,
        metadata: {
          userId: account.id,
          previousAccountStatus: account.status,
          newAccountStatus:
            body.decision === "approved" ? "active" : account.status,
          decision: body.decision,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { updatedAppeal: resolved, recipient: account };
    });

    // Queue decision email after the DB transaction has committed.
    try {
      if (body.decision === "approved") {
        await notificationService.sendAppealApprovedEmail(
          recipient.email,
          recipient.fullname,
          body.reviewNote,
        );
      } else {
        await notificationService.sendAppealRejectedEmail(
          recipient.email,
          recipient.fullname,
          body.reviewNote,
        );
      }
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error("Failed to enqueue appeal decision email", {
        appealId,
        decision: body.decision,
        error: err,
      });
    }

    return updatedAppeal;
  }
}

export const adminAppealService = new AdminAppealService();
