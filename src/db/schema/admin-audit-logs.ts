import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./users";

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    adminId: uuid("admin_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),

    /**
     * Dot-delimited action identifier, e.g.:
     * "user.suspended" | "user.banned" | "user.restored" |
     * "user.session_revoked" | "user.sessions_revoked"
     */
    action: text("action").notNull(),

    /** Entity category affected by the action (e.g., "user", "session", "content_item"). */
    targetType: text("target_type").notNull(),

    /** Primary UUID of the affected entity. */
    targetId: uuid("target_id").notNull(),

    /** Optional operator-supplied justification shown in audit history. */
    reason: text("reason"),

    /** Structured before/after snapshot and contextual fields. */
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),

    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("admin_audit_logs_admin_created_idx").on(
      table.adminId,
      table.createdAt,
    ),
    index("admin_audit_logs_target_idx").on(
      table.targetType,
      table.targetId,
      table.createdAt,
    ),
    index("admin_audit_logs_action_created_idx").on(
      table.action,
      table.createdAt,
    ),
    index("admin_audit_logs_created_at_idx").on(table.createdAt),
  ],
);

export type AdminAuditLog = typeof adminAuditLogs.$inferSelect;
export type NewAdminAuditLog = typeof adminAuditLogs.$inferInsert;
