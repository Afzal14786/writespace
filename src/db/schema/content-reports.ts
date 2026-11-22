/**
 * User-submitted abuse and moderation reports for Comments, Posts, and Articles.
 *
 * Design notes:
 * - Uses `text` columns + SQL `CHECK` constraints (rather than `pgEnum`) so new
 *   report reasons or statuses can be added without `ALTER TYPE` migration friction.
 * - `target_id` is intentionally polymorphic (no foreign key) because it points
 *   to either `content_items.id` (for Posts/Articles) or `comments.id`.
 * - A unique composite index on `(reporter_id, target_type, target_id)` ensures
 *   one user cannot spam duplicate reports against the same comment or post.
 */

import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./users";

export const CONTENT_REPORT_TARGET_TYPES = ["CONTENT_ITEM", "COMMENT"] as const;
export type ContentReportTargetType =
  (typeof CONTENT_REPORT_TARGET_TYPES)[number];

export const CONTENT_REPORT_REASONS = [
  "spam",
  "harassment",
  "hate_speech",
  "misinformation",
  "other",
] as const;
export type ContentReportReason = (typeof CONTENT_REPORT_REASONS)[number];

export const CONTENT_REPORT_STATUSES = [
  "open",
  "reviewed",
  "dismissed",
] as const;
export type ContentReportStatus = (typeof CONTENT_REPORT_STATUSES)[number];

export const contentReports = pgTable(
  "content_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    /** Authenticated user who filed the report. */
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    /** Discriminator indicating whether `target_id` refers to `content_items` or `comments`. */
    targetType: text("target_type").$type<ContentReportTargetType>().notNull(),

    /** Polymorphic UUID of the reported `content_items.id` or `comments.id`. */
    targetId: uuid("target_id").notNull(),

    /** Structured abuse category selected by the reporter in the Report modal. */
    reason: text("reason").$type<ContentReportReason>().notNull(),

    /** Optional free-text context provided by the reporter (capped in DTO validation). */
    details: text("details"),

    /** Moderation triage state (`open` -> `reviewed` or `dismissed`). */
    status: text("status")
      .$type<ContentReportStatus>()
      .notNull()
      .default("open"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      "content_reports_target_type_check",
      sql`${table.targetType} IN ('CONTENT_ITEM', 'COMMENT')`,
    ),
    check(
      "content_reports_reason_check",
      sql`${table.reason} IN ('spam', 'harassment', 'hate_speech', 'misinformation', 'other')`,
    ),
    check(
      "content_reports_status_check",
      sql`${table.status} IN ('open', 'reviewed', 'dismissed')`,
    ),
    // Enforces at most one report per user per target item.
    uniqueIndex("content_reports_reporter_target_uidx").on(
      table.reporterId,
      table.targetType,
      table.targetId,
    ),
    // Powers the moderation queue sorted by oldest/newest open reports.
    index("content_reports_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    // Accelerates counting distinct reports on a target for auto-hide thresholds.
    index("content_reports_target_idx").on(table.targetType, table.targetId),
  ],
);

export type ContentReport = typeof contentReports.$inferSelect;
export type NewContentReport = typeof contentReports.$inferInsert;
