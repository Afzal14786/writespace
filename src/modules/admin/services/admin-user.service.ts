import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import logger from "@config/logger";
import { db } from "../../../db";
import {
  authIdentities,
  authSessions,
  comments,
  contentItems,
  securityEvents,
  users,
} from "@db/schema";
import { authService } from "@modules/auth/auth.service";
import {
  securityEventRepository,
  SECURITY_EVENT_OUTCOMES,
  SECURITY_EVENT_TYPES,
} from "@modules/sessions/security-event.repository";
import { sessionService } from "@modules/sessions/session.service";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { AppError } from "@shared/utils/app.error";

import {
  UUID_REGEX,
  type BanUserBody,
  type ListAdminAuditLogsQuery,
  type ListAdminUsersQuery,
  type RestoreUserBody,
  type SuspendUserBody,
} from "../dto/admin-user.dto";
import {
  ADMIN_AUDIT_ACTIONS,
  adminAuditRepository,
} from "../repositories/admin-audit.repository";

/**
 * Request metadata identifying the administrator executing a moderation
 * action. Persisted alongside every entry in `admin_audit_logs`.
 */
export interface AdminActorContext {
  adminId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

/**
 * Explicit column projection returned for admin user list rows and mutation
 * responses. Intentionally omits `passwordHash` and other auth secrets.
 */
const ADMIN_USER_SUMMARY_COLUMNS = {
  id: users.id,
  fullname: users.fullname,
  username: users.username,
  email: users.email,
  role: users.role,
  status: users.status,
  statusReason: users.statusReason,
  statusUpdatedAt: users.statusUpdatedAt,
  statusUpdatedBy: users.statusUpdatedBy,
  suspendedUntil: users.suspendedUntil,
  profileImageUrl: users.profileImageUrl,
  headline: users.headline,
  location: users.location,
  totalPosts: users.totalPosts,
  totalReads: users.totalReads,
  totalFollowers: users.totalFollowers,
  totalFollowing: users.totalFollowing,
  googleAuth: users.googleAuth,
  githubAuth: users.githubAuth,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
} as const;

/**
 * Defensive runtime guard for UUID path parameters before issuing DB queries
 * (prevents PostgreSQL `22P02 invalid input syntax for type uuid` 500 errors).
 */
function assertValidUuid(value: string, label: string): void {
  if (!UUID_REGEX.test(value)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, `Invalid ${label}`);
  }
}

/**
 * Core service powering Phase 2A admin user management, session enforcement,
 * and audit trail queries.
 *
 * Security invariants enforced here:
 * 1. An admin cannot suspend or ban their own account.
 * 2. Administrator accounts cannot be suspended or banned via moderation APIs.
 * 3. Account status changes, session revocations, security events, and audit
 *    logs execute inside a single PostgreSQL transaction with row-level locking
 *    (`FOR UPDATE`) to prevent lost updates under concurrent requests.
 */
export class AdminUserService {
  /**
   * Retrieve a paginated directory of all platform accounts with optional
   * search (`username`, `fullname`, `email`), status/role filters, sorting,
   * and global status counts for admin overview tabs.
   */
  public async listUsers(query: ListAdminUsersQuery) {
    const conditions: SQL<unknown>[] = [];

    if (query.status) {
      conditions.push(eq(users.status, query.status));
    }

    if (query.role) {
      conditions.push(eq(users.role, query.role));
    }

    if (query.search) {
      const pattern = `%${query.search}%`;
      const searchCond = or(
        ilike(users.username, pattern),
        ilike(users.fullname, pattern),
        ilike(users.email, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.limit;

    // Deterministic tie-breaker (`users.id`) prevents rows from drifting across pages.
    const orderByClauses = (() => {
      switch (query.sort) {
        case "oldest":
          return [asc(users.createdAt), asc(users.id)];
        case "followers":
          return [desc(users.totalFollowers), desc(users.createdAt)];
        case "posts":
          return [desc(users.totalPosts), desc(users.createdAt)];
        case "newest":
        default:
          return [desc(users.createdAt), desc(users.id)];
      }
    })();

    // Fetch current page, filtered count (for pagination), and global status
    // breakdown (for filter pill badges) in parallel.
    const [rows, [filteredCountRow], [globalCountsRow]] = await Promise.all([
      db
        .select(ADMIN_USER_SUMMARY_COLUMNS)
        .from(users)
        .where(whereClause)
        .orderBy(...orderByClauses)
        .limit(query.limit)
        .offset(offset),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
        })
        .from(users)
        .where(whereClause),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          active: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'active')::int`,
          suspended: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'suspended')::int`,
          banned: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'banned')::int`,
          deleted: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'deleted')::int`,
          admins: sql<number>`COUNT(*) FILTER (WHERE ${users.role} = 'admin')::int`,
        })
        .from(users),
    ]);

    const total = Number(filteredCountRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      users: rows,
      counts: {
        total: Number(globalCountsRow?.total ?? 0),
        active: Number(globalCountsRow?.active ?? 0),
        suspended: Number(globalCountsRow?.suspended ?? 0),
        banned: Number(globalCountsRow?.banned ?? 0),
        deleted: Number(globalCountsRow?.deleted ?? 0),
        admins: Number(globalCountsRow?.admins ?? 0),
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
   * Build the full admin inspector view for a single user account.
   *
   * Combines:
   * - Account identity, profile links, login-lockout state, and moderation metadata.
   * - Linked authentication providers (`password`, `google`, `github`).
   * - Post/Article lifecycle breakdown (`published`, `draft`, `scheduled`) & comment count.
   * - Currently active sessions (`auth_sessions`).
   * - Last 15 account security events (`security_events`).
   * - Last 15 moderation audit entries targeting this user (`admin_audit_logs`).
   */
  public async getUserDetail(targetUserId: string) {
    assertValidUuid(targetUserId, "user ID");

    const [user] = await db
      .select({
        ...ADMIN_USER_SUMMARY_COLUMNS,
        bio: users.bio,
        bannerImageUrl: users.bannerImageUrl,
        loginAttempts: users.loginAttempts,
        lockUntil: users.lockUntil,
        website: users.website,
        github: users.github,
        linkedin: users.linkedin,
        twitter: users.twitter,
      })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!user) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
    }

    const now = new Date();

    const [
      statusUpdatedByAdminRow,
      identities,
      contentBreakdownRows,
      [commentCountRow],
      activeSessions,
      recentSecurityEvents,
      recentAuditLogs,
    ] = await Promise.all([
      // Resolve the admin who last changed this account's moderation status.
      user.statusUpdatedBy
        ? db
            .select({
              id: users.id,
              username: users.username,
              fullname: users.fullname,
            })
            .from(users)
            .where(eq(users.id, user.statusUpdatedBy))
            .limit(1)
        : Promise.resolve([]),

      // Linked login methods without exposing password hashes or provider secrets.
      db
        .select({
          id: authIdentities.id,
          provider: authIdentities.provider,
          lastUsedAt: authIdentities.lastUsedAt,
          createdAt: authIdentities.createdAt,
        })
        .from(authIdentities)
        .where(eq(authIdentities.userId, targetUserId))
        .orderBy(asc(authIdentities.createdAt)),

      // Aggregate Posts and Articles by lifecycle status in one GROUP BY query.
      db
        .select({
          contentType: contentItems.contentType,
          status: contentItems.status,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(contentItems)
        .where(eq(contentItems.authorId, targetUserId))
        .groupBy(contentItems.contentType, contentItems.status),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
        })
        .from(comments)
        .where(eq(comments.authorId, targetUserId)),

      // Active sessions that are neither revoked nor past idle/absolute expiry.
      db
        .select({
          id: authSessions.id,
          clientType: authSessions.clientType,
          platform: authSessions.platform,
          deviceLabel: authSessions.deviceLabel,
          userAgentSummary: authSessions.userAgentSummary,
          firstIp: authSessions.firstIp,
          lastIp: authSessions.lastIp,
          authMethods: authSessions.authMethods,
          createdAt: authSessions.createdAt,
          lastSeenAt: authSessions.lastSeenAt,
          idleExpiresAt: authSessions.idleExpiresAt,
          absoluteExpiresAt: authSessions.absoluteExpiresAt,
        })
        .from(authSessions)
        .where(
          and(
            eq(authSessions.userId, targetUserId),
            isNull(authSessions.revokedAt),
            gt(authSessions.idleExpiresAt, now),
            gt(authSessions.absoluteExpiresAt, now),
          ),
        )
        .orderBy(desc(authSessions.lastSeenAt)),

      db
        .select({
          id: securityEvents.id,
          sessionId: securityEvents.sessionId,
          eventType: securityEvents.eventType,
          outcome: securityEvents.outcome,
          reason: securityEvents.reason,
          metadata: securityEvents.metadata,
          occurredAt: securityEvents.occurredAt,
        })
        .from(securityEvents)
        .where(eq(securityEvents.userId, targetUserId))
        .orderBy(desc(securityEvents.occurredAt))
        .limit(15),

      adminAuditRepository.findByTarget("user", targetUserId, 15),
    ]);

    const contentSummary = {
      posts: { published: 0, draft: 0, scheduled: 0, total: 0 },
      articles: { published: 0, draft: 0, scheduled: 0, total: 0 },
      comments: Number(commentCountRow?.total ?? 0),
    };

    for (const row of contentBreakdownRows) {
      const count = Number(row.count ?? 0);
      const bucket =
        row.contentType === "article"
          ? contentSummary.articles
          : contentSummary.posts;

      if (
        row.status === "published" ||
        row.status === "draft" ||
        row.status === "scheduled"
      ) {
        bucket[row.status] += count;
      }
      bucket.total += count;
    }

    return {
      user: {
        ...user,
        statusUpdatedByAdmin: statusUpdatedByAdminRow[0] ?? null,
      },
      authProviders: identities,
      contentSummary,
      activeSessions,
      recentSecurityEvents,
      recentAuditLogs,
    };
  }

  /**
   * Suspend a user account (reversible moderation action).
   *
   * Effects executed atomically inside one transaction:
   * - Updates `users.status = "suspended"` with reason, timestamp, actor, and optional expiry.
   * - Revokes all active database-backed sessions and refresh tokens.
   * - Emits an `account.suspended` security event (driving the outbox alert pipeline).
   * - Appends a `user.suspended` entry to `admin_audit_logs` with a before/after snapshot.
   *
   * Because author masking is evaluated dynamically from `users.status`,
   * existing posts, articles, and comments remain visible under "Suspended User".
   */
  public async suspendUser(
    targetUserId: string,
    body: SuspendUserBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(targetUserId, "user ID");

    if (targetUserId === actor.adminId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "You cannot suspend your own administrator account",
      );
    }

    const now = new Date();
    const suspendedUntilDate = body.suspendedUntil
      ? new Date(body.suspendedUntil)
      : null;

    if (suspendedUntilDate && suspendedUntilDate.getTime() <= now.getTime()) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "suspendedUntil must be a future timestamp",
      );
    }

    const updatedUser = await db.transaction(async (tx) => {
      // Lock the user row to serialize concurrent moderation updates.
      const [account] = await tx
        .select({
          id: users.id,
          role: users.role,
          status: users.status,
          statusReason: users.statusReason,
          suspendedUntil: users.suspendedUntil,
        })
        .from(users)
        .where(eq(users.id, targetUserId))
        .for("update");

      if (!account) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      if (account.role === "admin") {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "Administrator accounts cannot be suspended",
        );
      }

      if (account.status === "banned") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "Account is permanently banned. Restore it first before suspending.",
        );
      }

      if (account.status === "deleted") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "Account was deleted by the user and cannot be suspended.",
        );
      }

      const [updated] = await tx
        .update(users)
        .set({
          status: "suspended",
          statusReason: body.reason,
          statusUpdatedAt: now,
          statusUpdatedBy: actor.adminId,
          suspendedUntil: suspendedUntilDate,
        })
        .where(eq(users.id, targetUserId))
        .returning(ADMIN_USER_SUMMARY_COLUMNS);

      if (!updated) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      // Immediately invalidate every active session so Bearer tokens fail on next request.
      await sessionService.revokeAllUserSessionsInTransaction(
        tx,
        targetUserId,
        now,
        "admin_suspended",
      );

      // Avoid emitting duplicate security-alert emails if the admin is only
      // updating the reason/expiry of an already-suspended account.
      if (account.status !== "suspended") {
        await securityEventRepository.create(tx, {
          userId: targetUserId,
          sessionId: null,
          eventType: SECURITY_EVENT_TYPES.ACCOUNT_SUSPENDED,
          outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
          reason: "admin_suspended",
          metadata: {
            suspendedByAdminId: actor.adminId,
            suspendedUntil: suspendedUntilDate?.toISOString() ?? null,
          },
          occurredAt: now,
        });
      }

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.USER_SUSPENDED,
        targetType: "user",
        targetId: targetUserId,
        reason: body.reason,
        metadata: {
          previousStatus: account.status,
          previousReason: account.statusReason,
          previousSuspendedUntil: account.suspendedUntil?.toISOString() ?? null,
          newStatus: "suspended",
          suspendedUntil: suspendedUntilDate?.toISOString() ?? null,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });

    // Best-effort cleanup of any legacy Redis refresh tokens after DB commit.
    await this.cleanupLegacyRefreshTokens(targetUserId);

    return updatedUser;
  }

  /**
   * Permanently ban a user account for severe abuse or spam.
   *
   * Atomically flips `status` to `"banned"`, clears any temporary
   * `suspendedUntil` timestamp, revokes all active sessions, persists a
   * security event, and writes a `user.banned` audit log record.
   */
  public async banUser(
    targetUserId: string,
    body: BanUserBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(targetUserId, "user ID");

    if (targetUserId === actor.adminId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "You cannot ban your own administrator account",
      );
    }

    const now = new Date();

    const updatedUser = await db.transaction(async (tx) => {
      const [account] = await tx
        .select({
          id: users.id,
          role: users.role,
          status: users.status,
          statusReason: users.statusReason,
        })
        .from(users)
        .where(eq(users.id, targetUserId))
        .for("update");

      if (!account) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      if (account.role === "admin") {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "Administrator accounts cannot be banned",
        );
      }

      if (account.status === "banned") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "User account is already banned",
        );
      }

      if (account.status === "deleted") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "Account was deleted by the user.",
        );
      }

      const [updated] = await tx
        .update(users)
        .set({
          status: "banned",
          statusReason: body.reason,
          statusUpdatedAt: now,
          statusUpdatedBy: actor.adminId,
          suspendedUntil: null,
        })
        .where(eq(users.id, targetUserId))
        .returning(ADMIN_USER_SUMMARY_COLUMNS);

      if (!updated) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      await sessionService.revokeAllUserSessionsInTransaction(
        tx,
        targetUserId,
        now,
        "admin_banned",
      );

      await securityEventRepository.create(tx, {
        userId: targetUserId,
        sessionId: null,
        eventType: SECURITY_EVENT_TYPES.ACCOUNT_SUSPENDED,
        outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
        reason: "admin_banned",
        metadata: {
          bannedByAdminId: actor.adminId,
        },
        occurredAt: now,
      });

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.USER_BANNED,
        targetType: "user",
        targetId: targetUserId,
        reason: body.reason,
        metadata: {
          previousStatus: account.status,
          previousReason: account.statusReason,
          newStatus: "banned",
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });

    await this.cleanupLegacyRefreshTokens(targetUserId);

    return updatedUser;
  }

  /**
   * Restore a suspended or banned user back to `"active"`.
   *
   * Also resets brute-force login lockouts (`loginAttempts = 0`, `lockUntil = null`)
   * and clears suspension metadata so the user can sign in immediately and
   * their public profile/author attribution automatically unmask.
   */
  public async restoreUser(
    targetUserId: string,
    body: RestoreUserBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(targetUserId, "user ID");

    const now = new Date();

    return db.transaction(async (tx) => {
      const [account] = await tx
        .select({
          id: users.id,
          status: users.status,
          statusReason: users.statusReason,
          suspendedUntil: users.suspendedUntil,
        })
        .from(users)
        .where(eq(users.id, targetUserId))
        .for("update");

      if (!account) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      if (account.status === "active") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "User account is already active",
        );
      }

      const [updated] = await tx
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
        .where(eq(users.id, targetUserId))
        .returning(ADMIN_USER_SUMMARY_COLUMNS);

      if (!updated) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.USER_RESTORED,
        targetType: "user",
        targetId: targetUserId,
        reason: body.reason ?? null,
        metadata: {
          previousStatus: account.status,
          previousReason: account.statusReason,
          previousSuspendedUntil: account.suspendedUntil?.toISOString() ?? null,
          newStatus: "active",
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });
  }

  /**
   * Inspect authentication sessions for a target user.
   *
   * Returns active sessions by default; pass `includeRevoked = true` to
   * include recently revoked/expired sessions (capped at 50 most recent).
   */
  public async listUserSessions(targetUserId: string, includeRevoked = false) {
    assertValidUuid(targetUserId, "user ID");

    const [exists] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!exists) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
    }

    const now = new Date();
    const conditions: SQL<unknown>[] = [eq(authSessions.userId, targetUserId)];

    if (!includeRevoked) {
      conditions.push(
        isNull(authSessions.revokedAt),
        gt(authSessions.idleExpiresAt, now),
        gt(authSessions.absoluteExpiresAt, now),
      );
    }

    return db
      .select({
        id: authSessions.id,
        clientType: authSessions.clientType,
        platform: authSessions.platform,
        deviceLabel: authSessions.deviceLabel,
        userAgentSummary: authSessions.userAgentSummary,
        firstIp: authSessions.firstIp,
        lastIp: authSessions.lastIp,
        authMethods: authSessions.authMethods,
        createdAt: authSessions.createdAt,
        lastSeenAt: authSessions.lastSeenAt,
        lastRefreshAt: authSessions.lastRefreshAt,
        idleExpiresAt: authSessions.idleExpiresAt,
        absoluteExpiresAt: authSessions.absoluteExpiresAt,
        revokedAt: authSessions.revokedAt,
        revokeReason: authSessions.revokeReason,
      })
      .from(authSessions)
      .where(and(...conditions))
      .orderBy(desc(authSessions.lastSeenAt))
      .limit(50);
  }

  /**
   * Force-revoke a single session belonging to a user and record an audit
   * trail entry (useful for terminating one suspicious device without
   * locking out the entire account).
   */
  public async revokeUserSession(
    targetUserId: string,
    sessionId: string,
    reason: string | undefined,
    actor: AdminActorContext,
  ): Promise<void> {
    assertValidUuid(targetUserId, "user ID");
    assertValidUuid(sessionId, "session ID");

    const [exists] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!exists) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
    }

    const revoked = await sessionService.revokeUserSession(
      targetUserId,
      sessionId,
      "admin_revoked_session",
    );

    if (!revoked) {
      throw new AppError(
        HTTP_STATUS.NOT_FOUND,
        "Active session not found for this user",
      );
    }

    await adminAuditRepository.create(db, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.USER_SESSION_REVOKED,
      targetType: "session",
      targetId: sessionId,
      reason: reason ?? null,
      metadata: {
        userId: targetUserId,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });
  }

  /**
   * Force-logout a user across every active device without changing their
   * account status (useful when an account is suspected to be compromised).
   */
  public async revokeAllUserSessions(
    targetUserId: string,
    reason: string | undefined,
    actor: AdminActorContext,
  ): Promise<void> {
    assertValidUuid(targetUserId, "user ID");

    const now = new Date();

    await db.transaction(async (tx) => {
      const [exists] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, targetUserId))
        .limit(1);

      if (!exists) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
      }

      await sessionService.revokeAllUserSessionsInTransaction(
        tx,
        targetUserId,
        now,
        "admin_revoked_all_sessions",
      );

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.USER_SESSIONS_REVOKED,
        targetType: "user",
        targetId: targetUserId,
        reason: reason ?? null,
        metadata: {},
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
    });

    await this.cleanupLegacyRefreshTokens(targetUserId);
  }

  /**
   * Retrieve paginated, filterable admin audit logs for operational review.
   */
  public async listAuditLogs(query: ListAdminAuditLogsQuery) {
    return adminAuditRepository.list(query);
  }

  /**
   * Best-effort cleanup of legacy Redis refresh tokens after the primary
   * PostgreSQL session-revocation transaction has already committed.
   */
  private async cleanupLegacyRefreshTokens(userId: string): Promise<void> {
    try {
      await authService.revokeAllRefreshTokens(userId);
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(
        "Failed to clean up legacy refresh tokens during admin action",
        {
          userId,
          error: err,
        },
      );
    }
  }
}

export const adminUserService = new AdminUserService();
