import { accountAppeals, adminAuditLogs } from "@db/schema";
import type { NewAccountAppeal } from "@db/schema/account-appeals";
import type { NewAdminAuditLog } from "@db/schema/admin-audit-logs";

import { seedUuid } from "./seed-data";
import {
  ADMIN_USER_ID,
  BANNED_USER,
  DAY_MS,
  HOUR_MS,
  REINSTATED_USER,
  REMOVED_ARTICLE_FIXTURE,
  REMOVED_POST_FIXTURE,
  SEED_MODERATION_IDS,
  SEED_NOW_MS,
  SUSPENDED_PENDING_USER,
  SUSPENDED_TIMED_USER,
} from "./seed-lifecycle-data";
import type { SeedTransaction } from "./seed-types";

const ADMIN_DEMO_IP = "198.51.100.10";
const ADMIN_DEMO_UA = "Chrome 131 / macOS 15";

/**
 * Seeds `account_appeals` and `admin_audit_logs` so all admin operations
 * dashboards (Appeals Queue, User Moderation, Content Moderation, and Audit
 * Logs) have realistic local development data immediately after seeding.
 *
 * Invariants preserved:
 * - At most one `pending` appeal per user (`account_appeals_one_pending_per_user_uidx`).
 * - Every `admin_audit_logs.targetId` references a real seeded entity UUID.
 */
export async function seedAdminData(tx: SeedTransaction) {
  const now = SEED_NOW_MS;

  // 1. Account Appeals (`pending`, `rejected`, and historical `approved`)
  const pendingCreatedAt = new Date(
    SUSPENDED_PENDING_USER.statusUpdatedAt.getTime() + 18 * HOUR_MS,
  );
  const rejectedCreatedAt = new Date(
    SUSPENDED_TIMED_USER.statusUpdatedAt.getTime() + 12 * HOUR_MS,
  );
  const rejectedReviewedAt = new Date(
    SUSPENDED_TIMED_USER.statusUpdatedAt.getTime() + 30 * HOUR_MS,
  );
  const approvedCreatedAt = new Date(now - 14 * DAY_MS);
  const approvedReviewedAt = new Date(now - 13 * DAY_MS);

  const appealRows: NewAccountAppeal[] = [
    {
      id: SEED_MODERATION_IDS.pendingAppealId,
      userId: SUSPENDED_PENDING_USER.id,
      status: "pending",
      accountStatusSnapshot: "suspended",
      suspensionReasonSnapshot: SUSPENDED_PENDING_USER.statusReason,
      message:
        "I understand why my earlier links were flagged as promotional spam. I have reviewed the community guidelines and will keep future posts strictly technical. Please consider reinstating my account.",
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: pendingCreatedAt,
      updatedAt: pendingCreatedAt,
    },
    {
      id: SEED_MODERATION_IDS.rejectedAppealId,
      userId: SUSPENDED_TIMED_USER.id,
      status: "rejected",
      accountStatusSnapshot: "suspended",
      suspensionReasonSnapshot: SUSPENDED_TIMED_USER.statusReason,
      message:
        "My replies were blunt during a benchmarking disagreement, not intended as harassment. Requesting early lift of the temporary suspension.",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: rejectedReviewedAt,
      reviewNote:
        "Reviewed thread context. The 14-day cooling-off period remains in effect; account will be eligible after the scheduled expiration.",
      createdAt: rejectedCreatedAt,
      updatedAt: rejectedReviewedAt,
    },
    {
      id: SEED_MODERATION_IDS.approvedAppealId,
      userId: REINSTATED_USER.id,
      status: "approved",
      accountStatusSnapshot: "suspended",
      suspensionReasonSnapshot:
        "Automated spam flag triggered by rapid incident-postmortem edits.",
      message:
        "I was editing a live SRE postmortem with multiple log links and accidentally tripped the spam filter. All links point to our public status docs.",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: approvedReviewedAt,
      reviewNote: "False positive verified. Restored account status to active.",
      createdAt: approvedCreatedAt,
      updatedAt: approvedReviewedAt,
    },
  ];

  await tx.insert(accountAppeals).values(appealRows).onConflictDoNothing();

  // 2. Admin Audit Logs (chronological moderation & account-lifecycle trail)
  const auditRows: NewAdminAuditLog[] = [
    {
      id: seedUuid("audit:appeal:approved:liamgarcia"),
      adminId: ADMIN_USER_ID,
      action: "appeal.approved",
      targetType: "account_appeal",
      targetId: SEED_MODERATION_IDS.approvedAppealId,
      reason: "False positive verified. Restored account status to active.",
      metadata: {
        userId: REINSTATED_USER.id,
        previousStatus: "suspended",
        newStatus: "active",
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: approvedReviewedAt,
    },
    {
      id: seedUuid("audit:user:restored:liamgarcia"),
      adminId: ADMIN_USER_ID,
      action: "user.restored",
      targetType: "user",
      targetId: REINSTATED_USER.id,
      reason: "Reinstated following approved appeal.",
      metadata: {
        appealId: SEED_MODERATION_IDS.approvedAppealId,
        previousStatus: "suspended",
        newStatus: "active",
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: new Date(approvedReviewedAt.getTime() + 1000),
    },
    {
      id: seedUuid("audit:content:removed:article"),
      adminId: ADMIN_USER_ID,
      action: "content.removed",
      targetType: "content_item",
      targetId: REMOVED_ARTICLE_FIXTURE.id,
      reason: REMOVED_ARTICLE_FIXTURE.moderationReason,
      metadata: {
        contentType: "article",
        authorId: BANNED_USER.id,
        previousModerationStatus: "visible",
        newModerationStatus: "removed",
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: BANNED_USER.statusUpdatedAt,
    },
    {
      id: seedUuid("audit:user:banned:victorcross"),
      adminId: ADMIN_USER_ID,
      action: "user.banned",
      targetType: "user",
      targetId: BANNED_USER.id,
      reason: BANNED_USER.statusReason,
      metadata: {
        previousStatus: "active",
        newStatus: "banned",
        revokedSessionsCount: 1,
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: new Date(BANNED_USER.statusUpdatedAt.getTime() + 2000),
    },
    {
      id: seedUuid("audit:user:suspended:derekvance"),
      adminId: ADMIN_USER_ID,
      action: "user.suspended",
      targetType: "user",
      targetId: SUSPENDED_TIMED_USER.id,
      reason: SUSPENDED_TIMED_USER.statusReason,
      metadata: {
        previousStatus: "active",
        newStatus: "suspended",
        suspendedUntil: SUSPENDED_TIMED_USER.suspendedUntil?.toISOString(),
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: SUSPENDED_TIMED_USER.statusUpdatedAt,
    },
    {
      id: seedUuid("audit:appeal:rejected:derekvance"),
      adminId: ADMIN_USER_ID,
      action: "appeal.rejected",
      targetType: "account_appeal",
      targetId: SEED_MODERATION_IDS.rejectedAppealId,
      reason:
        "Reviewed thread context. The 14-day cooling-off period remains in effect.",
      metadata: {
        userId: SUSPENDED_TIMED_USER.id,
        status: "rejected",
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: rejectedReviewedAt,
    },
    {
      id: seedUuid("audit:report:reviewed:removed-post"),
      adminId: ADMIN_USER_ID,
      action: "report.reviewed",
      targetType: "content_report",
      targetId: SEED_MODERATION_IDS.removedPostReportId,
      reason: "Confirmed repetitive affiliate spam and suspended author.",
      metadata: {
        targetType: "CONTENT_ITEM",
        targetId: REMOVED_POST_FIXTURE.id,
        resolutionAction: "hide_and_suspend_author",
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: SUSPENDED_PENDING_USER.statusUpdatedAt,
    },
    {
      id: seedUuid("audit:content:removed:post"),
      adminId: ADMIN_USER_ID,
      action: "content.removed",
      targetType: "content_item",
      targetId: REMOVED_POST_FIXTURE.id,
      reason: REMOVED_POST_FIXTURE.moderationReason,
      metadata: {
        contentType: "post",
        authorId: SUSPENDED_PENDING_USER.id,
        reportId: SEED_MODERATION_IDS.removedPostReportId,
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: new Date(
        SUSPENDED_PENDING_USER.statusUpdatedAt.getTime() + 1000,
      ),
    },
    {
      id: seedUuid("audit:user:suspended:marcusreed"),
      adminId: ADMIN_USER_ID,
      action: "user.suspended",
      targetType: "user",
      targetId: SUSPENDED_PENDING_USER.id,
      reason: SUSPENDED_PENDING_USER.statusReason,
      metadata: {
        previousStatus: "active",
        newStatus: "suspended",
        reportId: SEED_MODERATION_IDS.removedPostReportId,
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: new Date(
        SUSPENDED_PENDING_USER.statusUpdatedAt.getTime() + 2000,
      ),
    },
    {
      id: seedUuid("audit:report:dismissed:comment"),
      adminId: ADMIN_USER_ID,
      action: "report.dismissed",
      targetType: "content_report",
      targetId: SEED_MODERATION_IDS.dismissedCommentReportId,
      reason: "Comment is constructive technical feedback; no action required.",
      metadata: {
        targetType: "COMMENT",
        resolutionAction: "none",
      },
      ipAddress: ADMIN_DEMO_IP,
      userAgent: ADMIN_DEMO_UA,
      createdAt: new Date(now - 2 * DAY_MS),
    },
  ];

  await tx.insert(adminAuditLogs).values(auditRows).onConflictDoNothing();

  return {
    accountAppeals: appealRows.length,
    adminAuditLogs: auditRows.length,
  };
}
