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

/**
 * Enforcement action taken by an administrator when resolving a report.
 */
export const CONTENT_REPORT_RESOLUTION_ACTIONS = [
  "none",
  "hide_target",
  "delete_target",
  "hide_and_suspend_author",
] as const;
export type ContentReportResolutionAction =
  (typeof CONTENT_REPORT_RESOLUTION_ACTIONS)[number];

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

    /** Administrator who reviewed or dismissed this report. */
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),

    /** Timestamp when this report transitioned out of `open`. */
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),

    /** Enforcement action executed alongside resolving the report. */
    resolutionAction:
      text("resolution_action").$type<ContentReportResolutionAction>(),

    /** Optional operator note recorded during report triage. */
    resolutionNote: text("resolution_note"),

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

    check(
      "content_reports_resolution_action_check",
      sql`${table.resolutionAction} IS NULL OR ${table.resolutionAction} IN (
        'none',
        'hide_target',
        'delete_target',
        'hide_and_suspend_author'
      )`,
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
