import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "@shared/constants/http-codes";
import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";

import {
  listAdminAuditLogsQuerySchema,
  listAdminUsersQuerySchema,
  listUserSessionsQuerySchema,
  type BanUserBody,
  type RestoreUserBody,
  type RevokeSessionBody,
  type SuspendUserBody,
} from "../dto/admin-user.dto";
import {
  adminUserService,
  type AdminActorContext,
} from "../services/admin-user.service";

/**
 * Safely extract and trim a required Express route parameter.
 * Handles string-array edge cases cleanly for strict TypeScript builds.
 */
function getParamString(
  value: string | string[] | undefined,
  label: string,
): string {
  const resolved = Array.isArray(value) ? value[0] : value;
  if (!resolved || !resolved.trim()) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, `Missing ${label}`);
  }
  return resolved.trim();
}

/**
 * Build the `AdminActorContext` from the authenticated Express request for
 * immutable audit logging (`adminId`, client IP, and truncated User-Agent).
 */
function getActorContext(req: Request): AdminActorContext {
  if (!req.user?.id) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required");
  }

  const forwardedFor = req.headers["x-forwarded-for"];
  const rawForwarded = Array.isArray(forwardedFor)
    ? forwardedFor[0]
    : forwardedFor;
  const ipAddress = rawForwarded?.split(",")[0]?.trim() || req.ip || null;
  const userAgent = req.get("user-agent")?.slice(0, 512) ?? null;

  return {
    adminId: req.user.id,
    ipAddress,
    userAgent,
  };
}

/**
 * HTTP controller for Phase 2A Admin User Moderation, Session Enforcement,
 * and Audit Log endpoints (`/api/v1/admin/*`).
 */
export class AdminUserController {
  /**
   * GET /api/v1/admin/users
   * List platform users with search, status/role filters, sorting, and counts.
   */
  public static async listUsers(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = listAdminUsersQuerySchema.parse(req.query);
      const data = await adminUserService.listUsers(query);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Admin users retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/users/:id
   * Return the complete account inspector payload for a single user.
   */
  public static async getUserDetail(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const data = await adminUserService.getUserDetail(userId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Admin user details retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/suspend
   * Suspend an account with a required reason and optional expiration timestamp.
   */
  public static async suspendUser(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const body = req.body as SuspendUserBody;
      const actor = getActorContext(req);

      const user = await adminUserService.suspendUser(userId, body, actor);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "User account suspended successfully",
        { user },
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/ban
   * Permanently ban an account and revoke all active sessions.
   */
  public static async banUser(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const body = req.body as BanUserBody;
      const actor = getActorContext(req);

      const user = await adminUserService.banUser(userId, body, actor);

      new ApiResponse(res, HTTP_STATUS.OK, "User account banned successfully", {
        user,
      }).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/restore
   * Reactivate a suspended or banned user back to active status.
   */
  public static async restoreUser(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const body = (req.body ?? {}) as RestoreUserBody;
      const actor = getActorContext(req);

      const user = await adminUserService.restoreUser(userId, body, actor);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "User account restored successfully",
        { user },
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/users/:id/sessions
   * List active (or all, with `?includeRevoked=true`) sessions for a user.
   */
  public static async listUserSessions(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const query = listUserSessionsQuerySchema.parse(req.query);

      const sessions = await adminUserService.listUserSessions(
        userId,
        query.includeRevoked,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "User sessions retrieved successfully",
        { sessions },
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/admin/users/:id/sessions/:sessionId
   * Force-revoke a single session belonging to the target user.
   */
  public static async revokeUserSession(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const sessionId = getParamString(req.params.sessionId, "session ID");
      const body = (req.body ?? {}) as RevokeSessionBody;
      const actor = getActorContext(req);

      await adminUserService.revokeUserSession(
        userId,
        sessionId,
        body.reason,
        actor,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "User session revoked successfully",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/admin/users/:id/sessions/revoke-all
   * Force-sign-out a user from all active devices without suspending them.
   */
  public static async revokeAllUserSessions(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = getParamString(req.params.id, "user ID");
      const body = (req.body ?? {}) as RevokeSessionBody;
      const actor = getActorContext(req);

      await adminUserService.revokeAllUserSessions(userId, body.reason, actor);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "All user sessions revoked successfully",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/admin/audit-logs
   * Query the immutable admin audit log with pagination and entity filters.
   */
  public static async listAuditLogs(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = listAdminAuditLogsQuerySchema.parse(req.query);
      const data = await adminUserService.listAuditLogs(query);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Admin audit logs retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }
}
