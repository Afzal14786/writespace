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

/**
 * Lifecycle states for a suspended user's account appeal.
 * Transitions are one-way: `pending` -> `approved` | `rejected`.
 */
export const ACCOUNT_APPEAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export type AccountAppealStatus = (typeof ACCOUNT_APPEAL_STATUSES)[number];

/**
 * Formal account-reinstatement appeals submitted by suspended users.
 *
 * Design invariants:
 * - A partial unique index enforces at most one `pending` appeal per user at
 *   any time, preventing appeal queue flooding.
 * - `suspensionReasonSnapshot` captures the original `users.status_reason`
 *   when the appeal is filed so historical context survives even after an
 *   approved appeal clears `users.status_reason`.
 */
export const accountAppeals = pgTable(
  "account_appeals",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    /** Suspended account requesting reinstatement. */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    /** Current review state (`pending` -> `approved` | `rejected`). */
    status: text("status")
      .$type<AccountAppealStatus>()
      .default("pending")
      .notNull(),

    /** Snapshot of `users.status` at submission time (e.g., `suspended`). */
    accountStatusSnapshot: text("account_status_snapshot").notNull(),

    /** Snapshot of `users.status_reason` at submission time for audit context. */
    suspensionReasonSnapshot: text("suspension_reason_snapshot"),

    /** User's written explanation requesting account reinstatement. */
    message: text("message").notNull(),

    /** Administrator who approved or rejected this appeal. */
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),

    /** Timestamp when the appeal decision was finalized. */
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),

    /** Admin decision note stored for auditability and sent in outcome emails. */
    reviewNote: text("review_note"),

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
      "account_appeals_status_check",
      sql`${table.status} IN ('pending', 'approved', 'rejected')`,
    ),

    // Enforces at most one open pending appeal per account.
    uniqueIndex("account_appeals_one_pending_per_user_uidx")
      .on(table.userId)
      .where(sql`${table.status} = 'pending'`),

    // Powers the admin appeals queue sorted by status and submission date.
    index("account_appeals_status_created_idx").on(
      table.status,
      table.createdAt,
    ),

    // Supports per-user appeal history and post-rejection cooldown checks.
    index("account_appeals_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export type AccountAppeal = typeof accountAppeals.$inferSelect;
export type NewAccountAppeal = typeof accountAppeals.$inferInsert;
