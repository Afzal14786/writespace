import { and, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";

import { db } from "../../../db";
import {
  accountAppeals,
  adminAuditLogs,
  articles,
  comments,
  contentItems,
  contentReactions,
  contentReports,
  posts,
  securityEvents,
  users,
} from "@db/schema";
import { extractContentText } from "@modules/posts/domain/post-content";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { AppError } from "@shared/utils/app.error";

import type {
  AnalyticsExportQuery,
  AnalyticsTrendRange,
} from "../dto/admin-analytics.dto";
import {
  ADMIN_AUDIT_ACTIONS,
  adminAuditRepository,
} from "../repositories/admin-audit.repository";
import type { AdminActorContext } from "./admin-user.service";

const RANGE_TO_DAYS: Record<AnalyticsTrendRange, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "1y": 365,
};

/**
 * Neutralize CSV formula injection (`=`, `+`, `-`, `@`, tab, CR) and apply
 * RFC-4180 quoting so exported spreadsheets open safely in Excel and Sheets.
 */
function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  let text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);

  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

/**
 * Serialize an array of flat records into an RFC-4180 CSV document with a
 * deterministic column order.
 */
function toCsvDocument<T extends Record<string, unknown>>(
  columns: readonly (keyof T)[],
  rows: readonly T[],
): string {
  const headerLine = columns.map((col) => escapeCsvCell(String(col))).join(",");
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(row[col])).join(","),
  );
  return [headerLine, ...dataLines].join("\r\n");
}

/**
 * Long-term platform analytics and reporting service backed directly by
 * PostgreSQL (avoiding Grafana Cloud Free's 14-day telemetry retention window).
 */
export class AdminAnalyticsService {
  /**
   * Executive platform KPIs for the `/admin` overview dashboard.
   * Executes independent aggregate queries in parallel for sub-50ms responses.
   */
  public async getOverview() {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      [userStats],
      [contentStats],
      [commentStats],
      [reactionStats],
      [reportStats],
      [appealStats],
      [auditStats],
    ] = await Promise.all([
      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          active: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'active')::int`,
          suspended: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'suspended')::int`,
          banned: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'banned')::int`,
          deleted: sql<number>`COUNT(*) FILTER (WHERE ${users.status} = 'deleted')::int`,
          admins: sql<number>`COUNT(*) FILTER (WHERE ${users.role} = 'admin')::int`,
          newLast7d: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= ${sevenDaysAgo})::int`,
          newLast30d: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= ${thirtyDaysAgo})::int`,
        })
        .from(users),

      db
        .select({
          totalPosts: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'post')::int`,
          publishedPosts: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'post' AND ${contentItems.status} = 'published' AND ${contentItems.moderationStatus} = 'visible')::int`,
          draftPosts: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'post' AND ${contentItems.status} = 'draft')::int`,
          scheduledPosts: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'post' AND ${contentItems.status} = 'scheduled')::int`,
          totalArticles: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'article')::int`,
          publishedArticles: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'article' AND ${contentItems.status} = 'published' AND ${contentItems.moderationStatus} = 'visible')::int`,
          draftArticles: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'article' AND ${contentItems.status} = 'draft')::int`,
          scheduledArticles: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.contentType} = 'article' AND ${contentItems.status} = 'scheduled')::int`,
          hiddenItems: sql<number>`COUNT(*) FILTER (WHERE ${contentItems.moderationStatus} = 'removed')::int`,
          totalViews: sql<number>`COALESCE(SUM(${contentItems.viewCount}), 0)::int`,
        })
        .from(contentItems),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          visible: sql<number>`COUNT(*) FILTER (WHERE ${comments.moderationStatus} = 'visible')::int`,
          hidden: sql<number>`COUNT(*) FILTER (WHERE ${comments.moderationStatus} <> 'visible')::int`,
          newLast7d: sql<number>`COUNT(*) FILTER (WHERE ${comments.createdAt} >= ${sevenDaysAgo})::int`,
        })
        .from(comments),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
        })
        .from(contentReactions),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          open: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'open')::int`,
          reviewed: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'reviewed')::int`,
          dismissed: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'dismissed')::int`,
        })
        .from(contentReports),

      db
        .select({
          total: sql<number>`COUNT(*)::int`,
          pending: sql<number>`COUNT(*) FILTER (WHERE ${accountAppeals.status} = 'pending')::int`,
          approved: sql<number>`COUNT(*) FILTER (WHERE ${accountAppeals.status} = 'approved')::int`,
          rejected: sql<number>`COUNT(*) FILTER (WHERE ${accountAppeals.status} = 'rejected')::int`,
        })
        .from(accountAppeals),

      db
        .select({
          actionsLast7d: sql<number>`COUNT(*) FILTER (WHERE ${adminAuditLogs.createdAt} >= ${sevenDaysAgo})::int`,
        })
        .from(adminAuditLogs),
    ]);

    return {
      generatedAt: now.toISOString(),
      users: {
        total: Number(userStats?.total ?? 0),
        active: Number(userStats?.active ?? 0),
        suspended: Number(userStats?.suspended ?? 0),
        banned: Number(userStats?.banned ?? 0),
        deleted: Number(userStats?.deleted ?? 0),
        admins: Number(userStats?.admins ?? 0),
        newLast7d: Number(userStats?.newLast7d ?? 0),
        newLast30d: Number(userStats?.newLast30d ?? 0),
      },
      content: {
        posts: {
          total: Number(contentStats?.totalPosts ?? 0),
          published: Number(contentStats?.publishedPosts ?? 0),
          draft: Number(contentStats?.draftPosts ?? 0),
          scheduled: Number(contentStats?.scheduledPosts ?? 0),
        },
        articles: {
          total: Number(contentStats?.totalArticles ?? 0),
          published: Number(contentStats?.publishedArticles ?? 0),
          draft: Number(contentStats?.draftArticles ?? 0),
          scheduled: Number(contentStats?.scheduledArticles ?? 0),
        },
        hiddenItems: Number(contentStats?.hiddenItems ?? 0),
        totalViews: Number(contentStats?.totalViews ?? 0),
        totalReactions: Number(reactionStats?.total ?? 0),
        comments: {
          total: Number(commentStats?.total ?? 0),
          visible: Number(commentStats?.visible ?? 0),
          hidden: Number(commentStats?.hidden ?? 0),
          newLast7d: Number(commentStats?.newLast7d ?? 0),
        },
      },
      moderation: {
        reports: {
          total: Number(reportStats?.total ?? 0),
          open: Number(reportStats?.open ?? 0),
          reviewed: Number(reportStats?.reviewed ?? 0),
          dismissed: Number(reportStats?.dismissed ?? 0),
        },
        appeals: {
          total: Number(appealStats?.total ?? 0),
          pending: Number(appealStats?.pending ?? 0),
          approved: Number(appealStats?.approved ?? 0),
          rejected: Number(appealStats?.rejected ?? 0),
        },
        adminActionsLast7d: Number(auditStats?.actionsLast7d ?? 0),
      },
    };
  }

  /**
   * Gap-free daily time-series metrics for signups, publishing, comments,
   * and moderation activity across `7d`, `30d`, `90d`, or `1y`.
   */
  public async getTrends(range: AnalyticsTrendRange) {
    const days = RANGE_TO_DAYS[range];
    const startOffsetDays = days - 1;

    const result = await db.execute(sql`
      WITH date_buckets AS (
        SELECT generate_series(
          date_trunc('day', NOW() AT TIME ZONE 'UTC') - (${startOffsetDays} * INTERVAL '1 day'),
          date_trunc('day', NOW() AT TIME ZONE 'UTC'),
          INTERVAL '1 day'
        ) AS bucket
      ),
      user_counts AS (
        SELECT date_trunc('day', ${users.createdAt} AT TIME ZONE 'UTC') AS bucket,
               COUNT(*)::int AS cnt
        FROM ${users}
        WHERE ${users.createdAt} >= date_trunc('day', NOW() AT TIME ZONE 'UTC') - (${startOffsetDays} * INTERVAL '1 day')
        GROUP BY 1
      ),
      post_counts AS (
        SELECT date_trunc('day', COALESCE(${contentItems.publishDate}, ${contentItems.createdAt}) AT TIME ZONE 'UTC') AS bucket,
               COUNT(*)::int AS cnt
        FROM ${contentItems}
        WHERE ${contentItems.contentType} = 'post'
          AND ${contentItems.status} = 'published'
          AND COALESCE(${contentItems.publishDate}, ${contentItems.createdAt}) >= date_trunc('day', NOW() AT TIME ZONE 'UTC') - (${startOffsetDays} * INTERVAL '1 day')
        GROUP BY 1
      ),
      article_counts AS (
        SELECT date_trunc('day', COALESCE(${contentItems.publishDate}, ${contentItems.createdAt}) AT TIME ZONE 'UTC') AS bucket,
               COUNT(*)::int AS cnt
        FROM ${contentItems}
        WHERE ${contentItems.contentType} = 'article'
          AND ${contentItems.status} = 'published'
          AND COALESCE(${contentItems.publishDate}, ${contentItems.createdAt}) >= date_trunc('day', NOW() AT TIME ZONE 'UTC') - (${startOffsetDays} * INTERVAL '1 day')
        GROUP BY 1
      ),
      comment_counts AS (
        SELECT date_trunc('day', ${comments.createdAt} AT TIME ZONE 'UTC') AS bucket,
               COUNT(*)::int AS cnt
        FROM ${comments}
        WHERE ${comments.createdAt} >= date_trunc('day', NOW() AT TIME ZONE 'UTC') - (${startOffsetDays} * INTERVAL '1 day')
        GROUP BY 1
      ),
      moderation_counts AS (
        SELECT date_trunc('day', ${adminAuditLogs.createdAt} AT TIME ZONE 'UTC') AS bucket,
               COUNT(*)::int AS cnt
        FROM ${adminAuditLogs}
        WHERE ${adminAuditLogs.createdAt} >= date_trunc('day', NOW() AT TIME ZONE 'UTC') - (${startOffsetDays} * INTERVAL '1 day')
        GROUP BY 1
      )
      SELECT
        to_char(d.bucket, 'YYYY-MM-DD') AS date,
        COALESCE(u.cnt, 0)::int AS "newUsers",
        COALESCE(p.cnt, 0)::int AS "publishedPosts",
        COALESCE(a.cnt, 0)::int AS "publishedArticles",
        COALESCE(c.cnt, 0)::int AS "newComments",
        COALESCE(m.cnt, 0)::int AS "moderationActions"
      FROM date_buckets d
      LEFT JOIN user_counts u ON u.bucket = d.bucket
      LEFT JOIN post_counts p ON p.bucket = d.bucket
      LEFT JOIN article_counts a ON a.bucket = d.bucket
      LEFT JOIN comment_counts c ON c.bucket = d.bucket
      LEFT JOIN moderation_counts m ON m.bucket = d.bucket
      ORDER BY d.bucket ASC
    `);

    const series = result.rows.map((row) => ({
      date: String(row.date ?? ""),
      newUsers: Number(row.newUsers ?? 0),
      publishedPosts: Number(row.publishedPosts ?? 0),
      publishedArticles: Number(row.publishedArticles ?? 0),
      newComments: Number(row.newComments ?? 0),
      moderationActions: Number(row.moderationActions ?? 0),
    }));

    return {
      range,
      days,
      series,
    };
  }

  /**
   * Top-performing content, trending tags, abuse-report distribution, and
   * 7-day security-event breakdown for `/admin` insight cards.
   */
  public async getTopInsights(limit: number) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      topArticles,
      topPostsRaw,
      topTagsResult,
      reportsByReason,
      securityBreakdown,
    ] = await Promise.all([
      db
        .select({
          id: contentItems.id,
          title: articles.title,
          slug: articles.slug,
          viewCount: contentItems.viewCount,
          reactionCount: contentItems.reactionCount,
          commentCount: contentItems.commentCount,
          publishDate: contentItems.publishDate,
          authorUsername: users.username,
          authorFullname: users.fullname,
        })
        .from(contentItems)
        .innerJoin(articles, eq(articles.id, contentItems.id))
        .innerJoin(users, eq(contentItems.authorId, users.id))
        .where(
          and(
            eq(contentItems.contentType, "article"),
            eq(contentItems.status, "published"),
            eq(contentItems.moderationStatus, "visible"),
          ),
        )
        .orderBy(desc(contentItems.viewCount), desc(contentItems.reactionCount))
        .limit(limit),

      db
        .select({
          id: contentItems.id,
          contentDocument: posts.contentDocument,
          reactionCount: contentItems.reactionCount,
          commentCount: contentItems.commentCount,
          shareCount: contentItems.shareCount,
          publishDate: contentItems.publishDate,
          authorUsername: users.username,
          authorFullname: users.fullname,
        })
        .from(contentItems)
        .innerJoin(posts, eq(posts.id, contentItems.id))
        .innerJoin(users, eq(contentItems.authorId, users.id))
        .where(
          and(
            eq(contentItems.contentType, "post"),
            eq(contentItems.status, "published"),
            eq(contentItems.moderationStatus, "visible"),
          ),
        )
        .orderBy(
          desc(contentItems.reactionCount),
          desc(contentItems.commentCount),
        )
        .limit(limit),

      db.execute(sql`
        SELECT tag, COUNT(*)::int AS count
        FROM (
          SELECT UNNEST(${articles.tags}) AS tag
          FROM ${articles}
          INNER JOIN ${contentItems} ON ${contentItems.id} = ${articles.id}
          WHERE ${contentItems.contentType} = 'article'
            AND ${contentItems.status} = 'published'
            AND ${contentItems.moderationStatus} = 'visible'
          UNION ALL
          SELECT UNNEST(${posts.tags}) AS tag
          FROM ${posts}
          INNER JOIN ${contentItems} ON ${contentItems.id} = ${posts.id}
          WHERE ${contentItems.contentType} = 'post'
            AND ${contentItems.status} = 'published'
            AND ${contentItems.moderationStatus} = 'visible'
        ) combined_tags
        WHERE LENGTH(TRIM(tag)) > 0
        GROUP BY tag
        ORDER BY count DESC, tag ASC
        LIMIT ${limit}
      `),

      db
        .select({
          reason: contentReports.reason,
          total: sql<number>`COUNT(*)::int`,
          open: sql<number>`COUNT(*) FILTER (WHERE ${contentReports.status} = 'open')::int`,
        })
        .from(contentReports)
        .groupBy(contentReports.reason)
        .orderBy(desc(sql`COUNT(*)`)),

      db
        .select({
          eventType: securityEvents.eventType,
          outcome: securityEvents.outcome,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(securityEvents)
        .where(gte(securityEvents.occurredAt, sevenDaysAgo))
        .groupBy(securityEvents.eventType, securityEvents.outcome)
        .orderBy(desc(sql`COUNT(*)`)),
    ]);

    return {
      topArticles,
      topPosts: topPostsRaw.map((row) => ({
        id: row.id,
        excerpt: extractContentText(row.contentDocument).slice(0, 140),
        reactionCount: row.reactionCount,
        commentCount: row.commentCount,
        shareCount: row.shareCount,
        publishDate: row.publishDate,
        authorUsername: row.authorUsername,
        authorFullname: row.authorFullname,
      })),
      topTags: topTagsResult.rows.map((row) => ({
        tag: String(row.tag ?? ""),
        count: Number(row.count ?? 0),
      })),
      reportsByReason: reportsByReason.map((row) => ({
        reason: row.reason,
        total: Number(row.total ?? 0),
        open: Number(row.open ?? 0),
      })),
      securityEventsLast7d: securityBreakdown.map((row) => ({
        eventType: row.eventType,
        outcome: row.outcome,
        count: Number(row.count ?? 0),
      })),
    };
  }

  /**
   * Generate a downloadable CSV or JSON snapshot for `users`, `content`, or
   * `moderation` records within an optional `[from, to]` date window.
   */
  public async exportReport(
    query: AnalyticsExportQuery,
    actor: AdminActorContext,
  ): Promise<{
    filename: string;
    contentType: string;
    payload: string;
    rowCount: number;
  }> {
    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? new Date(query.to) : undefined;

    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "'from' date must be earlier than or equal to 'to' date",
      );
    }

    let payload = "";
    let rowCount = 0;

    if (query.type === "users") {
      const conditions: SQL<unknown>[] = [];
      if (fromDate) conditions.push(gte(users.createdAt, fromDate));
      if (toDate) conditions.push(lte(users.createdAt, toDate));

      const rows = await db
        .select({
          id: users.id,
          username: users.username,
          fullname: users.fullname,
          email: users.email,
          role: users.role,
          status: users.status,
          statusReason: users.statusReason,
          totalPosts: users.totalPosts,
          totalFollowers: users.totalFollowers,
          totalFollowing: users.totalFollowing,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(users.createdAt))
        .limit(query.limit);

      rowCount = rows.length;
      payload =
        query.format === "json"
          ? JSON.stringify(rows, null, 2)
          : toCsvDocument(
              [
                "id",
                "username",
                "fullname",
                "email",
                "role",
                "status",
                "statusReason",
                "totalPosts",
                "totalFollowers",
                "totalFollowing",
                "createdAt",
              ],
              rows,
            );
    } else if (query.type === "content") {
      const conditions: SQL<unknown>[] = [];
      if (fromDate) conditions.push(gte(contentItems.createdAt, fromDate));
      if (toDate) conditions.push(lte(contentItems.createdAt, toDate));

      const rows = await db
        .select({
          id: contentItems.id,
          contentType: contentItems.contentType,
          status: contentItems.status,
          moderationStatus: contentItems.moderationStatus,
          moderationReason: contentItems.moderationReason,
          authorUsername: users.username,
          title: articles.title,
          slug: articles.slug,
          viewCount: contentItems.viewCount,
          reactionCount: contentItems.reactionCount,
          commentCount: contentItems.commentCount,
          shareCount: contentItems.shareCount,
          publishDate: contentItems.publishDate,
          createdAt: contentItems.createdAt,
        })
        .from(contentItems)
        .innerJoin(users, eq(contentItems.authorId, users.id))
        .leftJoin(articles, eq(articles.id, contentItems.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(contentItems.createdAt))
        .limit(query.limit);

      rowCount = rows.length;
      payload =
        query.format === "json"
          ? JSON.stringify(rows, null, 2)
          : toCsvDocument(
              [
                "id",
                "contentType",
                "status",
                "moderationStatus",
                "moderationReason",
                "authorUsername",
                "title",
                "slug",
                "viewCount",
                "reactionCount",
                "commentCount",
                "shareCount",
                "publishDate",
                "createdAt",
              ],
              rows,
            );
    } else {
      const conditions: SQL<unknown>[] = [];
      if (fromDate) conditions.push(gte(adminAuditLogs.createdAt, fromDate));
      if (toDate) conditions.push(lte(adminAuditLogs.createdAt, toDate));

      const rows = await db
        .select({
          id: adminAuditLogs.id,
          action: adminAuditLogs.action,
          targetType: adminAuditLogs.targetType,
          targetId: adminAuditLogs.targetId,
          reason: adminAuditLogs.reason,
          adminUsername: users.username,
          ipAddress: adminAuditLogs.ipAddress,
          createdAt: adminAuditLogs.createdAt,
        })
        .from(adminAuditLogs)
        .innerJoin(users, eq(adminAuditLogs.adminId, users.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(adminAuditLogs.createdAt))
        .limit(query.limit);

      rowCount = rows.length;
      payload =
        query.format === "json"
          ? JSON.stringify(rows, null, 2)
          : toCsvDocument(
              [
                "id",
                "action",
                "targetType",
                "targetId",
                "reason",
                "adminUsername",
                "ipAddress",
                "createdAt",
              ],
              rows,
            );
    }

    await adminAuditRepository.create(db, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.ANALYTICS_EXPORTED,
      targetType: "report_export",
      targetId: actor.adminId,
      reason: `Exported ${query.type} report (${query.format})`,
      metadata: {
        type: query.type,
        format: query.format,
        from: query.from ?? null,
        to: query.to ?? null,
        rowCount,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `writespace-${query.type}-report-${dateStamp}.${query.format}`;
    const contentType =
      query.format === "json"
        ? "application/json; charset=utf-8"
        : "text/csv; charset=utf-8";

    return {
      filename,
      contentType,
      payload,
      rowCount,
    };
  }
}

export const adminAnalyticsService = new AdminAnalyticsService();
