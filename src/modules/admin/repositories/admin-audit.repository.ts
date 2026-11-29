import { and, desc, eq, sql, type SQL } from "drizzle-orm";

import { db, type DatabaseTransaction } from "../../../db";
import { adminAuditLogs, users } from "@db/schema";

/**
 * Canonical dot-delimited audit action identifiers written to
 * `admin_audit_logs.action`.
 *
 * Centralizing these strings ensures audit filters, dashboards, and future
 * Phase 2B/2C moderation actions stay consistent across the codebase.
 */
export const ADMIN_AUDIT_ACTIONS = {
  USER_SUSPENDED: "user.suspended",
  USER_BANNED: "user.banned",
  USER_RESTORED: "user.restored",
  USER_SESSION_REVOKED: "user.session_revoked",
  USER_SESSIONS_REVOKED: "user.sessions_revoked",
  CONTENT_HIDDEN: "content.hidden",
  CONTENT_RESTORED: "content.restored",
  CONTENT_DELETED: "content.deleted",
  COMMENT_HIDDEN: "comment.hidden",
  COMMENT_RESTORED: "comment.restored",
  COMMENT_DELETED: "comment.deleted",
  REPORT_REVIEWED: "report.reviewed",
  REPORT_DISMISSED: "report.dismissed",
  APPEAL_APPROVED: "appeal.approved",
  APPEAL_REJECTED: "appeal.rejected",
  ANALYTICS_EXPORTED: "analytics.exported",
  SYSTEM_QUEUE_FAILED_RETRIED: "system.queue_failed_retried",
  SYSTEM_OUTBOX_FAILED_RETRIED: "system.outbox_failed_retried",
} as const;

export type AdminAuditAction =
  (typeof ADMIN_AUDIT_ACTIONS)[keyof typeof ADMIN_AUDIT_ACTIONS];

/**
 * Payload required to append a single immutable audit record.
 * `metadata` must contain safe diagnostic/snapshot fields only (never secrets).
 */
export interface CreateAuditLogInput {
  adminId: string;
  action: AdminAuditAction;
  targetType: string;
  targetId: string;
  reason?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Filter and pagination options accepted by `AdminAuditRepository.list()`.
 */
export interface AuditLogFilter {
  action?: string;
  targetType?: string;
  targetId?: string;
  adminId?: string;
  page: number;
  limit: number;
}

/** Allows callers to run audit writes either standalone or inside a DB tx. */
type DbExecutor = typeof db | DatabaseTransaction;

/**
 * Data-access repository for the immutable `admin_audit_logs` table.
 *
 * By design, this repository exposes only append (`create`) and read
 * (`findByTarget`, `list`) operations — audit entries must never be mutated
 * or deleted through application code.
 */
export class AdminAuditRepository {
  /**
   * Append an immutable record to `admin_audit_logs`.
   *
   * Pass the active Drizzle transaction (`tx`) whenever the audited action
   * modifies state so the domain change and its audit entry commit or roll
   * back atomically.
   */
  public async create(
    executor: DbExecutor,
    input: CreateAuditLogInput,
  ): Promise<void> {
    await executor.insert(adminAuditLogs).values({
      adminId: input.adminId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason ?? null,
      metadata: input.metadata ?? {},
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  }

  /**
   * Retrieve the most recent audit entries targeting a specific entity
   * (e.g., all moderation actions previously taken against a user account).
   *
   * Backed by composite index `admin_audit_logs_target_idx`.
   */
  public async findByTarget(targetType: string, targetId: string, limit = 15) {
    return db
      .select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        targetType: adminAuditLogs.targetType,
        targetId: adminAuditLogs.targetId,
        reason: adminAuditLogs.reason,
        metadata: adminAuditLogs.metadata,
        ipAddress: adminAuditLogs.ipAddress,
        createdAt: adminAuditLogs.createdAt,
        admin: {
          id: users.id,
          username: users.username,
          fullname: users.fullname,
          profileImageUrl: users.profileImageUrl,
        },
      })
      .from(adminAuditLogs)
      .innerJoin(users, eq(adminAuditLogs.adminId, users.id))
      .where(
        and(
          eq(adminAuditLogs.targetType, targetType),
          eq(adminAuditLogs.targetId, targetId),
        ),
      )
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(limit);
  }

  /**
   * Retrieve a paginated, filterable stream of admin audit records ordered
   * newest-first for `GET /api/v1/admin/audit-logs`.
   *
   * Executes the page query and total row count in parallel.
   */
  public async list(filter: AuditLogFilter) {
    const conditions: SQL<unknown>[] = [];

    if (filter.action) {
      conditions.push(eq(adminAuditLogs.action, filter.action));
    }
    if (filter.targetType) {
      conditions.push(eq(adminAuditLogs.targetType, filter.targetType));
    }
    if (filter.targetId) {
      conditions.push(eq(adminAuditLogs.targetId, filter.targetId));
    }
    if (filter.adminId) {
      conditions.push(eq(adminAuditLogs.adminId, filter.adminId));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (filter.page - 1) * filter.limit;

    const [rows, [countRow]] = await Promise.all([
      db
        .select({
          id: adminAuditLogs.id,
          action: adminAuditLogs.action,
          targetType: adminAuditLogs.targetType,
          targetId: adminAuditLogs.targetId,
          reason: adminAuditLogs.reason,
          metadata: adminAuditLogs.metadata,
          ipAddress: adminAuditLogs.ipAddress,
          userAgent: adminAuditLogs.userAgent,
          createdAt: adminAuditLogs.createdAt,
          admin: {
            id: users.id,
            username: users.username,
            fullname: users.fullname,
            profileImageUrl: users.profileImageUrl,
          },
        })
        .from(adminAuditLogs)
        .innerJoin(users, eq(adminAuditLogs.adminId, users.id))
        .where(whereClause)
        .orderBy(desc(adminAuditLogs.createdAt))
        .limit(filter.limit)
        .offset(offset),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
        })
        .from(adminAuditLogs)
        .where(whereClause),
    ]);

    const total = Number(countRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / filter.limit));

    return {
      logs: rows,
      pagination: {
        page: filter.page,
        limit: filter.limit,
        total,
        totalPages,
        hasNextPage: filter.page < totalPages,
        hasPrevPage: filter.page > 1,
      },
    };
  }
}

export const adminAuditRepository = new AdminAuditRepository();
