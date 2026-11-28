import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "@shared/constants/http-codes";
import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";

import {
  analyticsExportQuerySchema,
  analyticsTopQuerySchema,
  analyticsTrendsQuerySchema,
  type RetryableQueueName,
  type RetryFailedOutboxBody,
  type RetryFailedQueueBody,
} from "../dto/admin-analytics.dto";
import { adminAnalyticsService } from "../services/admin-analytics.service";
import { adminSystemService } from "../services/admin-system.service";
import type { AdminActorContext } from "../services/admin-user.service";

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
 * HTTP controller for Phase 2C Platform Analytics, Exportable Reports, and
 * System Pipeline Health (`/api/v1/admin/analytics/*` & `/api/v1/admin/system/*`).
 */
export class AdminAnalyticsController {
  /** GET /api/v1/admin/analytics/overview */
  public static async getOverview(
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const data = await adminAnalyticsService.getOverview();
      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Platform analytics overview retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** GET /api/v1/admin/analytics/trends?range=7d|30d|90d|1y */
  public static async getTrends(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = analyticsTrendsQuerySchema.parse(req.query);
      const data = await adminAnalyticsService.getTrends(query.range);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Platform trend series retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** GET /api/v1/admin/analytics/top?limit=10 */
  public static async getTopInsights(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = analyticsTopQuerySchema.parse(req.query);
      const data = await adminAnalyticsService.getTopInsights(query.limit);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Top platform insights retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** GET /api/v1/admin/analytics/export?type=users|content|moderation&format=csv|json */
  public static async exportReport(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = analyticsExportQuerySchema.parse(req.query);
      const actor = getActorContext(req);
      const result = await adminAnalyticsService.exportReport(query, actor);

      res.setHeader("Content-Type", result.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.filename}"`,
      );
      res.setHeader("X-Export-Row-Count", String(result.rowCount));
      res.status(HTTP_STATUS.OK).send(result.payload);
    } catch (error) {
      next(error);
    }
  }

  /** GET /api/v1/admin/system/health */
  public static async getSystemHealth(
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const data = await adminSystemService.getSystemHealth();

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "System health snapshot retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** POST /api/v1/admin/system/queues/:name/retry-failed */
  public static async retryFailedQueueJobs(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const queueName = req.params.name as RetryableQueueName;
      const body = (req.body ?? {}) as RetryFailedQueueBody;
      const actor = getActorContext(req);

      const data = await adminSystemService.retryFailedQueueJobs(
        queueName,
        body.limit ?? 50,
        actor,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        `Retried ${data.retriedCount} failed job(s) in ${queueName}`,
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** POST /api/v1/admin/system/outbox/retry-failed */
  public static async retryFailedOutboxEvents(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = (req.body ?? {}) as RetryFailedOutboxBody;
      const actor = getActorContext(req);

      const data = await adminSystemService.retryFailedOutboxEvents(
        body.limit ?? 50,
        actor,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        `Re-queued ${data.retriedCount} failed outbox event(s)`,
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }
}
