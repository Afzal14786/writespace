import { Request, Response, NextFunction } from "express";

import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

import type { PublicUser } from "@modules/users/interface/user.interface";

import type { CreateWaitlistInput } from "./dtos/create-waitlist.dto";
import { waitlistService } from "./services/waitlist.service";

/**
 * Extends Express Request with the authenticated user.
 * This follows the same request typing pattern used in the
 * existing Posts and Interactions controllers.
 */
interface AuthRequest extends Request {
  user?: PublicUser;
}

class WaitlistController {
  /**
   * POST /waitlist
   *
   * Public endpoint: allows visitors to join the waitlist
   * without creating a Writespace account.
   */
  public joinWaitlist = async (
    req: Request<Record<string, string>, unknown, CreateWaitlistInput>,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const { email } = req.body;

      const result = await waitlistService.join(email);

      const status = result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK;

      const message = result.created
        ? "You have successfully joined the Writespace waitlist!"
        : "This email address is already on the waitlist.";

      new ApiResponse(res, status, message, {
        email: result.email,
        alreadyRegistered: !result.created,
      }).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /admin/waitlist
   *
   * Admin-only endpoint: retrieves the email addresses
   * registered through the landing page.
   */
  public getSubscribers = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      // Only authenticated administrators can access the waitlist.
      if (!req.user || req.user.role !== "admin") {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "You are not authorized to access the waitlist",
        );
      }

      const subscribers = await waitlistService.getSubscribers();

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Waitlist subscribers fetched successfully",
        {
          total: subscribers.length,
          subscribers,
        },
      ).send();
    } catch (error) {
      next(error);
    }
  };
}

export const waitlistController = new WaitlistController();
