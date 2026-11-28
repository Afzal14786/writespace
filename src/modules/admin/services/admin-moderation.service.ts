import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";

import logger from "@config/logger";
import { db, type DatabaseTransaction } from "../../../db";
import {
  articleMedia,
  articles,
  comments,
  contentItems,
  contentReports,
  postMedia,
  posts,
  users,
} from "@db/schema";
import { collectArticleInlineImagePublicIds } from "@modules/articles/domain/article-content";
import { authService } from "@modules/auth/auth.service";
import { extractContentText } from "@modules/posts/domain/post-content";
import {
  securityEventRepository,
  SECURITY_EVENT_OUTCOMES,
  SECURITY_EVENT_TYPES,
} from "@modules/sessions/security-event.repository";
import { sessionService } from "@modules/sessions/session.service";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { addMediaCleanupJob } from "@shared/queues/media.queue";
import { AppError } from "@shared/utils/app.error";

import type {
  DeleteModerationTargetBody,
  HideModerationTargetBody,
  ListAdminReportsQuery,
  ResolveReportBody,
  RestoreModerationTargetBody,
} from "../dto/admin-moderation.dto";
import { UUID_REGEX } from "../dto/admin-user.dto";
import {
  ADMIN_AUDIT_ACTIONS,
  adminAuditRepository,
} from "../repositories/admin-audit.repository";
import type { AdminActorContext } from "./admin-user.service";

/** Compact preview hydrated for each reported target in the admin queue. */
export interface HydratedReportTarget {
  exists: boolean;
  targetType: "CONTENT_ITEM" | "COMMENT";
  contentType?: "post" | "article";
  title?: string | null;
  slug?: string | null;
  excerpt: string | null;
  moderationStatus?: string;
  author?: {
    id: string;
    username: string;
    fullname: string;
    status: string;
  };
}

function assertValidUuid(value: string, label: string): void {
  if (!UUID_REGEX.test(value)) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, `Invalid ${label}`);
  }
}

/**
 * Admin moderation service powering:
 * 1. Unified user-report triage (`content_reports`).
 * 2. Reversible takedown and restoration of Posts, Articles, and Comments.
 * 3. Permanent deletion of Posts, Articles, and Comments with transactional
 *    counter recalculation and post-commit Cloudinary asset cleanup.
 */
export class AdminModerationService {
  /**
   * Retrieve a paginated list of user abuse reports with batch-hydrated
   * reporter details, target previews, and global status counts.
   */
  public async listReports(query: ListAdminReportsQuery) {
    const conditions: SQL<unknown>[] = [];

    if (query.status) {
      conditions.push(eq(contentReports.status, query.status));
    }
    if (query.targetType) {
      conditions.push(eq(contentReports.targetType, query.targetType));
    }
    if (query.reason) {
      conditions.push(eq(contentReports.reason, query.reason));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.limit;

    const [rows, [filteredCountRow], [globalCountsRow]] = await Promise.all([
      db
        .select({
          id: contentReports.id,
          targetType: contentReports.targetType,
          targetId: contentReports.targetId,
          reason: contentReports.reason,
          details: contentReports.details,
          status: contentReports.status,
          reviewedBy: contentReports.reviewedBy,
          reviewedAt: contentReports.reviewedAt,
          resolutionAction: contentReports.resolutionAction,
          resolutionNote: contentReports.resolutionNote,
          createdAt: contentReports.createdAt,
          updatedAt: contentReports.updatedAt,
          reporter: {
            id: users.id,
            username: users.username,
            fullname: users.fullname,
            profileImageUrl: users.profileImageUrl,
          },
        })
        .from(contentReports)
        .innerJoin(users, eq(contentReports.reporterId, users.id))
        .where(whereClause)
        .orderBy(desc(contentReports.createdAt), desc(contentReports.id))
        .limit(query.limit)
        .offset(offset),

      db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(contentReports)
        .where(whereClause),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          open: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'open')::int`,
          reviewed: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'reviewed')::int`,
          dismissed: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'dismissed')::int`,
        })
        .from(contentReports),
    ]);

    const targetPreviews = await this.hydrateReportTargets(
      rows.map((row) => ({
        targetType: row.targetType,
        targetId: row.targetId,
      })),
    );

    const total = Number(filteredCountRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      reports: rows.map((row) => ({
        ...row,
        target: targetPreviews.get(`${row.targetType}:${row.targetId}`) ?? {
          exists: false,
          targetType: row.targetType,
          excerpt: null,
        },
      })),
      counts: {
        total: Number(globalCountsRow?.total ?? 0),
        open: Number(globalCountsRow?.open ?? 0),
        reviewed: Number(globalCountsRow?.reviewed ?? 0),
        dismissed: Number(globalCountsRow?.dismissed ?? 0),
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
   * Resolve or dismiss a report and optionally execute an enforcement action
   * (`hide_target`, `delete_target`, or `hide_and_suspend_author`) atomically.
   *
   * When an enforcement action is applied, all other `open` reports pointing
   * to the same `(targetType, targetId)` are also marked `reviewed` so the
   * queue never leaves stale duplicates behind.
   */
  public async resolveReport(
    reportId: string,
    body: ResolveReportBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(reportId, "report ID");

    if (body.status === "dismissed" && body.resolutionAction !== "none") {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Dismissed reports must use resolutionAction 'none'",
      );
    }

    const now = new Date();

    const { updatedReport, cleanupPublicIds, suspendedUserId } =
      await db.transaction(async (tx) => {
        const [report] = await tx
          .select()
          .from(contentReports)
          .where(eq(contentReports.id, reportId))
          .for("update");

        if (!report) {
          throw new AppError(HTTP_STATUS.NOT_FOUND, "Report not found");
        }

        if (report.status !== "open") {
          throw new AppError(
            HTTP_STATUS.CONFLICT,
            `Report has already been ${report.status}`,
          );
        }

        const effectiveReason =
          body.resolutionNote ?? `Moderation action from report (${report.reason})`;

        let publicIdsToClean: string[] = [];
        let authorToSuspendId: string | null = null;

        if (body.resolutionAction === "hide_target") {
          if (report.targetType === "CONTENT_ITEM") {
            await this.hideContentItemInTx(
              tx,
              report.targetId,
              effectiveReason,
              actor,
              now,
            );
          } else {
            await this.hideCommentInTx(
              tx,
              report.targetId,
              effectiveReason,
              actor,
              now,
            );
          }
        } else if (body.resolutionAction === "delete_target") {
          if (report.targetType === "CONTENT_ITEM") {
            publicIdsToClean = await this.deleteContentItemInTx(
              tx,
              report.targetId,
              effectiveReason,
              actor,
            );
          } else {
            await this.deleteCommentInTx(
              tx,
              report.targetId,
              effectiveReason,
              actor,
            );
          }
        } else if (body.resolutionAction === "hide_and_suspend_author") {
          if (report.targetType === "CONTENT_ITEM") {
            const hidden = await this.hideContentItemInTx(
              tx,
              report.targetId,
              effectiveReason,
              actor,
              now,
            );
            authorToSuspendId = hidden.authorId;
          } else {
            const hidden = await this.hideCommentInTx(
              tx,
              report.targetId,
              effectiveReason,
              actor,
              now,
            );
            authorToSuspendId = hidden.authorId;
          }

          if (authorToSuspendId) {
            await this.suspendAuthorInTx(
              tx,
              authorToSuspendId,
              effectiveReason,
              actor,
              now,
            );
          }
        }

        const [resolved] = await tx
          .update(contentReports)
          .set({
            status: body.status,
            reviewedBy: actor.adminId,
            reviewedAt: now,
            resolutionAction: body.resolutionAction,
            resolutionNote: body.resolutionNote ?? null,
          })
          .where(eq(contentReports.id, reportId))
          .returning();

        // Close any sibling open reports on the same target when enforcement ran.
        if (body.status === "reviewed" && body.resolutionAction !== "none") {
          await tx
            .update(contentReports)
            .set({
              status: "reviewed",
              reviewedBy: actor.adminId,
              reviewedAt: now,
              resolutionAction: body.resolutionAction,
              resolutionNote:
                body.resolutionNote ??
                `Auto-closed alongside report ${reportId}`,
            })
            .where(
              and(
                eq(contentReports.targetType, report.targetType),
                eq(contentReports.targetId, report.targetId),
                eq(contentReports.status, "open"),
              ),
            );
        }

        await adminAuditRepository.create(tx, {
          adminId: actor.adminId,
          action:
            body.status === "dismissed"
              ? ADMIN_AUDIT_ACTIONS.REPORT_DISMISSED
              : ADMIN_AUDIT_ACTIONS.REPORT_REVIEWED,
          targetType: "content_report",
          targetId: reportId,
          reason: body.resolutionNote ?? null,
          metadata: {
            reportTargetType: report.targetType,
            reportTargetId: report.targetId,
            reportReason: report.reason,
            resolutionAction: body.resolutionAction,
            newStatus: body.status,
          },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });

        return {
          updatedReport: resolved,
          cleanupPublicIds: publicIdsToClean,
          suspendedUserId: authorToSuspendId,
        };
      });

    // Perform post-commit external cleanups (Cloudinary + legacy Redis tokens).
    if (cleanupPublicIds.length > 0) {
      await this.enqueueMediaCleanup(reportId, cleanupPublicIds);
    }

    if (suspendedUserId) {
      await this.cleanupLegacyRefreshTokens(suspendedUserId);
    }

    return updatedReport;
  }

  /**
   * Soft-hide a Post or Article (`moderationStatus = "removed"`).
   */
  public async hideContentItem(
    contentItemId: string,
    body: HideModerationTargetBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(contentItemId, "content item ID");

    return db.transaction((tx) =>
      this.hideContentItemInTx(tx, contentItemId, body.reason, actor, new Date()),
    );
  }

  /**
   * Restore a previously hidden Post or Article back to `moderationStatus = "visible"`.
   */
  public async restoreContentItem(
    contentItemId: string,
    body: RestoreModerationTargetBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(contentItemId, "content item ID");
    const now = new Date();

    return db.transaction(async (tx) => {
      const [item] = await tx
        .select({
          id: contentItems.id,
          contentType: contentItems.contentType,
          moderationStatus: contentItems.moderationStatus,
          moderationReason: contentItems.moderationReason,
        })
        .from(contentItems)
        .where(eq(contentItems.id, contentItemId))
        .for("update");

      if (!item) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Content item not found");
      }

      if (item.moderationStatus === "visible") {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "Content item is already visible",
        );
      }

      const [updated] = await tx
        .update(contentItems)
        .set({
          moderationStatus: "visible",
          moderationReason: null,
          moderatedAt: now,
          moderatedBy: actor.adminId,
        })
        .where(eq(contentItems.id, contentItemId))
        .returning({
          id: contentItems.id,
          contentType: contentItems.contentType,
          authorId: contentItems.authorId,
          moderationStatus: contentItems.moderationStatus,
          moderatedAt: contentItems.moderatedAt,
        });

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.CONTENT_RESTORED,
        targetType: "content_item",
        targetId: contentItemId,
        reason: body.reason ?? null,
        metadata: {
          contentType: item.contentType,
          previousModerationStatus: item.moderationStatus,
          previousModerationReason: item.moderationReason,
          newModerationStatus: "visible",
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });
  }

  /**
   * Permanently delete a Post or Article, decrement the author's `totalPosts`
   * counter, record an audit log entry, and queue Cloudinary cleanup.
   */
  public async deleteContentItem(
    contentItemId: string,
    body: DeleteModerationTargetBody,
    actor: AdminActorContext,
  ): Promise<void> {
    assertValidUuid(contentItemId, "content item ID");

    const publicIds = await db.transaction((tx) =>
      this.deleteContentItemInTx(tx, contentItemId, body.reason, actor),
    );

    await this.enqueueMediaCleanup(contentItemId, publicIds);
  }

  /**
   * Soft-hide a Comment (`moderationStatus = "removed"`).
   */
  public async hideComment(
    commentId: string,
    body: HideModerationTargetBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(commentId, "comment ID");

    return db.transaction((tx) =>
      this.hideCommentInTx(tx, commentId, body.reason, actor, new Date()),
    );
  }

  /**
   * Restore a hidden Comment back to `moderationStatus = "visible"`.
   */
  public async restoreComment(
    commentId: string,
    body: RestoreModerationTargetBody,
    actor: AdminActorContext,
  ) {
    assertValidUuid(commentId, "comment ID");
    const now = new Date();

    return db.transaction(async (tx) => {
      const [comment] = await tx
        .select({
          id: comments.id,
          contentItemId: comments.contentItemId,
          moderationStatus: comments.moderationStatus,
          moderationReason: comments.moderationReason,
        })
        .from(comments)
        .where(eq(comments.id, commentId))
        .for("update");

      if (!comment) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Comment not found");
      }

      if (comment.moderationStatus === "visible") {
        throw new AppError(HTTP_STATUS.CONFLICT, "Comment is already visible");
      }

      const [updated] = await tx
        .update(comments)
        .set({
          moderationStatus: "visible",
          moderationReason: null,
          moderatedAt: now,
          moderatedBy: actor.adminId,
        })
        .where(eq(comments.id, commentId))
        .returning({
          id: comments.id,
          contentItemId: comments.contentItemId,
          authorId: comments.authorId,
          moderationStatus: comments.moderationStatus,
          moderatedAt: comments.moderatedAt,
        });

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.COMMENT_RESTORED,
        targetType: "comment",
        targetId: commentId,
        reason: body.reason ?? null,
        metadata: {
          contentItemId: comment.contentItemId,
          previousModerationStatus: comment.moderationStatus,
          previousModerationReason: comment.moderationReason,
          newModerationStatus: "visible",
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return updated;
    });
  }

  /**
   * Permanently delete a Comment and its nested replies, recalculating
   * denormalized `commentCount` and `replyCount` transactionally.
   */
  public async deleteComment(
    commentId: string,
    body: DeleteModerationTargetBody,
    actor: AdminActorContext,
  ): Promise<void> {
    assertValidUuid(commentId, "comment ID");

    await db.transaction((tx) =>
      this.deleteCommentInTx(tx, commentId, body.reason, actor),
    );
  }

  /* ------------------------------------------------------------------------ */
  /*  Internal Transactional Helpers                                          */
  /* ------------------------------------------------------------------------ */

  private async hideContentItemInTx(
    tx: DatabaseTransaction,
    contentItemId: string,
    reason: string,
    actor: AdminActorContext,
    now: Date,
  ) {
    const [item] = await tx
      .select({
        id: contentItems.id,
        contentType: contentItems.contentType,
        authorId: contentItems.authorId,
        moderationStatus: contentItems.moderationStatus,
      })
      .from(contentItems)
      .where(eq(contentItems.id, contentItemId))
      .for("update");

    if (!item) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Content item not found");
    }

    const [updated] = await tx
      .update(contentItems)
      .set({
        moderationStatus: "removed",
        moderationReason: reason,
        moderatedAt: now,
        moderatedBy: actor.adminId,
      })
      .where(eq(contentItems.id, contentItemId))
      .returning({
        id: contentItems.id,
        contentType: contentItems.contentType,
        authorId: contentItems.authorId,
        moderationStatus: contentItems.moderationStatus,
        moderationReason: contentItems.moderationReason,
        moderatedAt: contentItems.moderatedAt,
      });

    await adminAuditRepository.create(tx, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.CONTENT_HIDDEN,
      targetType: "content_item",
      targetId: contentItemId,
      reason,
      metadata: {
        contentType: item.contentType,
        authorId: item.authorId,
        previousModerationStatus: item.moderationStatus,
        newModerationStatus: "removed",
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return updated;
  }

  private async deleteContentItemInTx(
    tx: DatabaseTransaction,
    contentItemId: string,
    reason: string,
    actor: AdminActorContext,
  ): Promise<string[]> {
    const [item] = await tx
      .select({
        id: contentItems.id,
        contentType: contentItems.contentType,
        authorId: contentItems.authorId,
      })
      .from(contentItems)
      .where(eq(contentItems.id, contentItemId))
      .for("update");

    if (!item) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Content item not found");
    }

    const publicIdsToClean: string[] = [];

    if (item.contentType === "post") {
      const mediaRows = await tx
        .select({ publicId: postMedia.publicId })
        .from(postMedia)
        .where(eq(postMedia.postId, contentItemId));

      for (const row of mediaRows) {
        if (row.publicId) publicIdsToClean.push(row.publicId);
      }
    } else {
      const [articleRow] = await tx
        .select({
          coverImagePublicId: articles.coverImagePublicId,
          contentDocument: articles.contentDocument,
        })
        .from(articles)
        .where(eq(articles.id, contentItemId))
        .limit(1);

      const inlineRows = await tx
        .select({ publicId: articleMedia.publicId })
        .from(articleMedia)
        .where(eq(articleMedia.articleId, contentItemId));

      if (articleRow?.coverImagePublicId) {
        publicIdsToClean.push(articleRow.coverImagePublicId);
      }
      if (articleRow?.contentDocument) {
        publicIdsToClean.push(
          ...collectArticleInlineImagePublicIds(articleRow.contentDocument),
        );
      }
      for (const row of inlineRows) {
        if (row.publicId) publicIdsToClean.push(row.publicId);
      }

      if (inlineRows.length > 0) {
        await tx
          .delete(articleMedia)
          .where(eq(articleMedia.articleId, contentItemId));
      }
    }

    await tx.delete(contentItems).where(eq(contentItems.id, contentItemId));

    await tx
      .update(users)
      .set({
        totalPosts: sql`GREATEST(${users.totalPosts} - 1, 0)`,
      })
      .where(eq(users.id, item.authorId));

    await adminAuditRepository.create(tx, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.CONTENT_DELETED,
      targetType: "content_item",
      targetId: contentItemId,
      reason,
      metadata: {
        contentType: item.contentType,
        authorId: item.authorId,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return publicIdsToClean;
  }

  private async hideCommentInTx(
    tx: DatabaseTransaction,
    commentId: string,
    reason: string,
    actor: AdminActorContext,
    now: Date,
  ) {
    const [comment] = await tx
      .select({
        id: comments.id,
        contentItemId: comments.contentItemId,
        authorId: comments.authorId,
        moderationStatus: comments.moderationStatus,
      })
      .from(comments)
      .where(eq(comments.id, commentId))
      .for("update");

    if (!comment) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Comment not found");
    }

    const [updated] = await tx
      .update(comments)
      .set({
        moderationStatus: "removed",
        moderationReason: reason,
        moderatedAt: now,
        moderatedBy: actor.adminId,
      })
      .where(eq(comments.id, commentId))
      .returning({
        id: comments.id,
        contentItemId: comments.contentItemId,
        authorId: comments.authorId,
        moderationStatus: comments.moderationStatus,
        moderationReason: comments.moderationReason,
        moderatedAt: comments.moderatedAt,
      });

    await adminAuditRepository.create(tx, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.COMMENT_HIDDEN,
      targetType: "comment",
      targetId: commentId,
      reason,
      metadata: {
        contentItemId: comment.contentItemId,
        authorId: comment.authorId,
        previousModerationStatus: comment.moderationStatus,
        newModerationStatus: "removed",
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return updated;
  }

  private async deleteCommentInTx(
    tx: DatabaseTransaction,
    commentId: string,
    reason: string,
    actor: AdminActorContext,
  ): Promise<void> {
    const [comment] = await tx
      .select({
        id: comments.id,
        contentItemId: comments.contentItemId,
        authorId: comments.authorId,
        parentCommentId: comments.parentCommentId,
      })
      .from(comments)
      .where(eq(comments.id, commentId))
      .for("update");

    if (!comment) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Comment not found");
    }

    await tx.delete(comments).where(eq(comments.id, commentId));

    // Recalculate denormalized counters after FK cascade removes child replies.
    await tx
      .update(contentItems)
      .set({
        commentCount: sql`(
          SELECT COUNT(*)::int
          FROM ${comments}
          WHERE ${comments.contentItemId} = ${comment.contentItemId}
        )`,
      })
      .where(eq(contentItems.id, comment.contentItemId));

    if (comment.parentCommentId) {
      await tx
        .update(comments)
        .set({
          replyCount: sql`(
            SELECT COUNT(*)::int
            FROM ${comments} AS child_comments
            WHERE child_comments.parent_comment_id = ${comment.parentCommentId}
          )`,
        })
        .where(eq(comments.id, comment.parentCommentId));
    }

    await adminAuditRepository.create(tx, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.COMMENT_DELETED,
      targetType: "comment",
      targetId: commentId,
      reason,
      metadata: {
        contentItemId: comment.contentItemId,
        authorId: comment.authorId,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });
  }

  private async suspendAuthorInTx(
    tx: DatabaseTransaction,
    targetUserId: string,
    reason: string,
    actor: AdminActorContext,
    now: Date,
  ): Promise<void> {
    if (targetUserId === actor.adminId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "You cannot suspend your own administrator account",
      );
    }

    const [account] = await tx
      .select({
        id: users.id,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, targetUserId))
      .for("update");

    if (!account) {
      return;
    }

    if (account.role === "admin") {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        "Administrator accounts cannot be suspended",
      );
    }

    if (account.status === "banned") {
      return;
    }

    await tx
      .update(users)
      .set({
        status: "suspended",
        statusReason: reason,
        statusUpdatedAt: now,
        statusUpdatedBy: actor.adminId,
      })
      .where(eq(users.id, targetUserId));

    await sessionService.revokeAllUserSessionsInTransaction(
      tx,
      targetUserId,
      now,
      "admin_suspended",
    );

    if (account.status !== "suspended") {
      await securityEventRepository.create(tx, {
        userId: targetUserId,
        sessionId: null,
        eventType: SECURITY_EVENT_TYPES.ACCOUNT_SUSPENDED,
        outcome: SECURITY_EVENT_OUTCOMES.SUCCESS,
        reason: "admin_suspended",
        metadata: { suspendedByAdminId: actor.adminId },
        occurredAt: now,
      });
    }

    await adminAuditRepository.create(tx, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.USER_SUSPENDED,
      targetType: "user",
      targetId: targetUserId,
      reason,
      metadata: {
        previousStatus: account.status,
        newStatus: "suspended",
        via: "report_resolution",
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });
  }

  /**
   * Batch-hydrate Post, Article, and Comment previews for the reports queue
   * (max 2 queries per page, zero N+1).
   */
  private async hydrateReportTargets(
    targets: { targetType: "CONTENT_ITEM" | "COMMENT"; targetId: string }[],
  ): Promise<Map<string, HydratedReportTarget>> {
    const map = new Map<string, HydratedReportTarget>();

    const contentIds = [
      ...new Set(
        targets
          .filter((t) => t.targetType === "CONTENT_ITEM")
          .map((t) => t.targetId),
      ),
    ];
    const commentIds = [
      ...new Set(
        targets
          .filter((t) => t.targetType === "COMMENT")
          .map((t) => t.targetId),
      ),
    ];

    const [contentRows, commentRows] = await Promise.all([
      contentIds.length > 0
        ? db
            .select({
              id: contentItems.id,
              contentType: contentItems.contentType,
              moderationStatus: contentItems.moderationStatus,
              articleTitle: articles.title,
              articleSlug: articles.slug,
              articleExcerpt: articles.excerpt,
              postDocument: posts.contentDocument,
              author: {
                id: users.id,
                username: users.username,
                fullname: users.fullname,
                status: users.status,
              },
            })
            .from(contentItems)
            .innerJoin(users, eq(contentItems.authorId, users.id))
            .leftJoin(articles, eq(articles.id, contentItems.id))
            .leftJoin(posts, eq(posts.id, contentItems.id))
            .where(inArray(contentItems.id, contentIds))
        : Promise.resolve([]),

      commentIds.length > 0
        ? db
            .select({
              id: comments.id,
              content: comments.content,
              moderationStatus: comments.moderationStatus,
              author: {
                id: users.id,
                username: users.username,
                fullname: users.fullname,
                status: users.status,
              },
            })
            .from(comments)
            .innerJoin(users, eq(comments.authorId, users.id))
            .where(inArray(comments.id, commentIds))
        : Promise.resolve([]),
    ]);

    for (const row of contentRows) {
      const previewText =
        row.contentType === "article"
          ? (row.articleExcerpt ?? row.articleTitle ?? null)
          : row.postDocument
            ? extractContentText(row.postDocument).slice(0, 220)
            : null;

      map.set(`CONTENT_ITEM:${row.id}`, {
        exists: true,
        targetType: "CONTENT_ITEM",
        contentType: row.contentType,
        title: row.articleTitle ?? null,
        slug: row.articleSlug ?? null,
        excerpt: previewText,
        moderationStatus: row.moderationStatus,
        author: row.author,
      });
    }

    for (const row of commentRows) {
      map.set(`COMMENT:${row.id}`, {
        exists: true,
        targetType: "COMMENT",
        excerpt: row.content.slice(0, 220),
        moderationStatus: row.moderationStatus,
        author: row.author,
      });
    }

    return map;
  }

  private async enqueueMediaCleanup(
    resourceId: string,
    publicIds: string[],
  ): Promise<void> {
    const unique = [
      ...new Set(
        publicIds.filter(
          (id) => typeof id === "string" && id.trim().length > 0,
        ),
      ),
    ];

    if (unique.length === 0) return;

    try {
      await addMediaCleanupJob(unique);
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(
        `Failed to enqueue Cloudinary cleanup for admin deletion ${resourceId}`,
        { error: err, publicIds: unique },
      );
    }
  }

  private async cleanupLegacyRefreshTokens(userId: string): Promise<void> {
    try {
      await authService.revokeAllRefreshTokens(userId);
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(
        "Failed to clean up legacy refresh tokens after report suspension",
        { userId, error: err },
      );
    }
  }
}

export const adminModerationService = new AdminModerationService();