import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "@shared/constants/http-codes";
import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";

import {
  listAdminReportsQuerySchema,
  type DeleteModerationTargetBody,
  type HideModerationTargetBody,
  type ResolveReportBody,
  type RestoreModerationTargetBody,
} from "../dto/admin-moderation.dto";
import { adminModerationService } from "../services/admin-moderation.service";
import type { AdminActorContext } from "../services/admin-user.service";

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
 * HTTP controller for Phase 2B Reports Queue and Direct Content/Comment
 * Moderation endpoints (`/api/v1/admin/reports`, `/content`, `/comments`).
 */
export class AdminModerationController {
  public static async listReports(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = listAdminReportsQuerySchema.parse(req.query);
      const data = await adminModerationService.listReports(query);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Moderation reports retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  public static async resolveReport(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const reportId = getParamString(req.params.id, "report ID");
      const body = req.body as ResolveReportBody;
      const actor = getActorContext(req);

      const report = await adminModerationService.resolveReport(
        reportId,
        body,
        actor,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "Report updated successfully", {
        report,
      }).send();
    } catch (error) {
      next(error);
    }
  }

  public static async hideContentItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = getParamString(req.params.id, "content item ID");
      const body = req.body as HideModerationTargetBody;
      const actor = getActorContext(req);

      const contentItem = await adminModerationService.hideContentItem(
        id,
        body,
        actor,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "Content item hidden successfully", {
        contentItem,
      }).send();
    } catch (error) {
      next(error);
    }
  }

  public static async restoreContentItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = getParamString(req.params.id, "content item ID");
      const body = (req.body ?? {}) as RestoreModerationTargetBody;
      const actor = getActorContext(req);

      const contentItem = await adminModerationService.restoreContentItem(
        id,
        body,
        actor,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Content item restored successfully",
        { contentItem },
      ).send();
    } catch (error) {
      next(error);
    }
  }

  public static async deleteContentItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = getParamString(req.params.id, "content item ID");
      const body = req.body as DeleteModerationTargetBody;
      const actor = getActorContext(req);

      await adminModerationService.deleteContentItem(id, body, actor);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Content item permanently deleted",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  public static async hideComment(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = getParamString(req.params.id, "comment ID");
      const body = req.body as HideModerationTargetBody;
      const actor = getActorContext(req);

      const comment = await adminModerationService.hideComment(id, body, actor);

      new ApiResponse(res, HTTP_STATUS.OK, "Comment hidden successfully", {
        comment,
      }).send();
    } catch (error) {
      next(error);
    }
  }

  public static async restoreComment(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = getParamString(req.params.id, "comment ID");
      const body = (req.body ?? {}) as RestoreModerationTargetBody;
      const actor = getActorContext(req);

      const comment = await adminModerationService.restoreComment(
        id,
        body,
        actor,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "Comment restored successfully", {
        comment,
      }).send();
    } catch (error) {
      next(error);
    }
  }

  public static async deleteComment(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = getParamString(req.params.id, "comment ID");
      const body = req.body as DeleteModerationTargetBody;
      const actor = getActorContext(req);

      await adminModerationService.deleteComment(id, body, actor);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Comment permanently deleted",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  }
}
