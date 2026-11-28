import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "@shared/constants/http-codes";
import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";

import {
  listAdminAppealsQuerySchema,
  type RequestAppealOtpBody,
  type ReviewAppealBody,
  type SubmitAppealBody,
} from "../dto/admin-moderation.dto";
import { adminAppealService } from "../services/admin-appeal.service";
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
 * HTTP controller for both public suspended-account appeal submission
 * (`/api/v1/appeals`) and admin appeal review (`/api/v1/admin/appeals`).
 */
export class AdminAppealController {
  /** POST /api/v1/appeals/request-otp (Public) */
  public static async requestOtp(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = req.body as RequestAppealOtpBody;
      const result = await adminAppealService.requestAppealOtp(body);

      new ApiResponse(res, HTTP_STATUS.OK, result.message, null).send();
    } catch (error) {
      next(error);
    }
  }

  /** POST /api/v1/appeals (Public, OTP-verified) */
  public static async submitAppeal(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const body = req.body as SubmitAppealBody;
      const appeal = await adminAppealService.submitAppeal(body);

      new ApiResponse(
        res,
        HTTP_STATUS.CREATED,
        "Your account appeal has been submitted for review",
        { appeal },
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** GET /api/v1/admin/appeals (Admin) */
  public static async listAppeals(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = listAdminAppealsQuerySchema.parse(req.query);
      const data = await adminAppealService.listAppeals(query);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Account appeals retrieved successfully",
        data,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /** PATCH /api/v1/admin/appeals/:id (Admin) */
  public static async reviewAppeal(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const appealId = getParamString(req.params.id, "appeal ID");
      const body = req.body as ReviewAppealBody;
      const actor = getActorContext(req);

      const appeal = await adminAppealService.reviewAppeal(
        appealId,
        body,
        actor,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        `Appeal ${body.decision} successfully`,
        { appeal },
      ).send();
    } catch (error) {
      next(error);
    }
  }
}
