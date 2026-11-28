import { Router } from "express";

import { AdminAppealController } from "./controllers/admin-appeal.controller";
import { AdminModerationController } from "./controllers/admin-moderation.controller";
import {
  deleteModerationTargetSchema,
  hideModerationTargetSchema,
  resolveReportSchema,
  restoreModerationTargetSchema,
  reviewAppealSchema,
} from "./dto/admin-moderation.dto";

import { AdminAnalyticsController } from "./controllers/admin-analytics.controller";
import {
  retryFailedOutboxSchema,
  retryFailedQueueSchema,
} from "./dto/admin-analytics.dto";

import { authenticate, authorize } from "@shared/middlewares/auth.middleware";
import { validate } from "@shared/middlewares/validate.middleware";

import { AdminUserController } from "./controllers/admin-user.controller";
import {
  banUserSchema,
  restoreUserSchema,
  revokeAllUserSessionsSchema,
  revokeSingleSessionSchema,
  suspendUserSchema,
} from "./dto/admin-user.dto";

const router = Router();

/**
 * Global admin guard: every route mounted under `/api/v1/admin` requires
 * an active database-backed Bearer session belonging to an `admin` account.
 */
router.use(authenticate, authorize("admin"));

/**
 * @route   GET /api/v1/admin/users
 * @desc    Paginated user directory with search, status/role filters, and counts
 * @access  Private (Admin)
 */
router.get("/users", AdminUserController.listUsers);

/**
 * @route   GET /api/v1/admin/users/:id
 * @desc    Inspect a single user's profile, auth providers, content, sessions, and audit history
 * @access  Private (Admin)
 */
router.get("/users/:id", AdminUserController.getUserDetail);

/**
 * @route   POST /api/v1/admin/users/:id/suspend
 * @desc    Suspend a user account (reversible) and revoke all active sessions
 * @access  Private (Admin)
 */
router.post(
  "/users/:id/suspend",
  validate(suspendUserSchema),
  AdminUserController.suspendUser,
);

/**
 * @route   POST /api/v1/admin/users/:id/ban
 * @desc    Permanently ban a user account and revoke all active sessions
 * @access  Private (Admin)
 */
router.post(
  "/users/:id/ban",
  validate(banUserSchema),
  AdminUserController.banUser,
);

/**
 * @route   POST /api/v1/admin/users/:id/restore
 * @desc    Restore a suspended or banned user back to active status
 * @access  Private (Admin)
 */
router.post(
  "/users/:id/restore",
  validate(restoreUserSchema),
  AdminUserController.restoreUser,
);

/**
 * @route   GET /api/v1/admin/users/:id/sessions
 * @desc    List active (or all) authentication sessions for a target user
 * @access  Private (Admin)
 */
router.get("/users/:id/sessions", AdminUserController.listUserSessions);

/**
 * @route   DELETE /api/v1/admin/users/:id/sessions/:sessionId
 * @desc    Force-revoke a single session for a target user
 * @access  Private (Admin)
 */
router.delete(
  "/users/:id/sessions/:sessionId",
  validate(revokeSingleSessionSchema),
  AdminUserController.revokeUserSession,
);

/**
 * @route   POST /api/v1/admin/users/:id/sessions/revoke-all
 * @desc    Force-logout a target user from every active device
 * @access  Private (Admin)
 */
router.post(
  "/users/:id/sessions/revoke-all",
  validate(revokeAllUserSessionsSchema),
  AdminUserController.revokeAllUserSessions,
);

/**
 * @route   GET /api/v1/admin/audit-logs
 * @desc    Query the immutable admin moderation audit trail
 * @access  Private (Admin)
 */
router.get("/audit-logs", AdminUserController.listAuditLogs);

/**
 * Unified abuse reports queue.
 */
router.get("/reports", AdminModerationController.listReports);
router.patch(
  "/reports/:id",
  validate(resolveReportSchema),
  AdminModerationController.resolveReport,
);

/**
 * Direct Post & Article moderation (hide, restore, permanent delete).
 */
router.post(
  "/content/:id/hide",
  validate(hideModerationTargetSchema),
  AdminModerationController.hideContentItem,
);
router.post(
  "/content/:id/restore",
  validate(restoreModerationTargetSchema),
  AdminModerationController.restoreContentItem,
);
router.delete(
  "/content/:id",
  validate(deleteModerationTargetSchema),
  AdminModerationController.deleteContentItem,
);

/**
 * Direct Comment moderation (hide, restore, permanent delete).
 */
router.post(
  "/comments/:id/hide",
  validate(hideModerationTargetSchema),
  AdminModerationController.hideComment,
);
router.post(
  "/comments/:id/restore",
  validate(restoreModerationTargetSchema),
  AdminModerationController.restoreComment,
);
router.delete(
  "/comments/:id",
  validate(deleteModerationTargetSchema),
  AdminModerationController.deleteComment,
);

/**
 * Suspended account reinstatement appeals.
 */
router.get("/appeals", AdminAppealController.listAppeals);
router.patch(
  "/appeals/:id",
  validate(reviewAppealSchema),
  AdminAppealController.reviewAppeal,
);

/**
 * Platform analytics & downloadable CSV/JSON reports.
 */
router.get("/analytics/overview", AdminAnalyticsController.getOverview);
router.get("/analytics/trends", AdminAnalyticsController.getTrends);
router.get("/analytics/top", AdminAnalyticsController.getTopInsights);
router.get("/analytics/export", AdminAnalyticsController.exportReport);

/**
 * Operational pipeline health & failed job/outbox recovery.
 */
router.get("/system/health", AdminAnalyticsController.getSystemHealth);
router.post(
  "/system/queues/:name/retry-failed",
  validate(retryFailedQueueSchema),
  AdminAnalyticsController.retryFailedQueueJobs,
);
router.post(
  "/system/outbox/retry-failed",
  validate(retryFailedOutboxSchema),
  AdminAnalyticsController.retryFailedOutboxEvents,
);

export const adminRoutes = router;
