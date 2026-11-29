import { Request, Response, NextFunction } from "express";
import { UserService } from "./user.service";
import { ApiResponse } from "@shared/utils/api-response";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { AppError } from "@shared/utils/app.error";
import { generateProfileOgImage } from "@shared/utils/og-generator";
import type { CloudinaryFilesMap } from "@shared/types/cloudinary-file";
import type { UpdateProfileDto } from "./dtos/update-profile.dto";
import type { UpdatePasswordInput } from "./dtos/update-password.dto";
import type { DeleteOwnAccountInput } from "./dtos/delete-account.dto";
import { followService } from "../interactions/services/follow.service";

export class UserController {
  /**
   * GET /api/v1/users/check-username?username=afzal
   */
  public static async checkUsername(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const username = req.query.username;

      if (typeof username !== "string" || !username.trim()) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Username query parameter is required",
        );
      }

      const result = await UserService.checkUsernameAvailability(username);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Username availability checked",
        result,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/suggested?limit=5
   *
   * Returns active authors for discovery widgets. Publicly readable via
   * optionalAuthenticate; when authenticated, excludes the caller and users
   * they already follow.
   */
  public static async getSuggestedUsers(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const rawLimit =
        typeof req.query.limit === "string" ? req.query.limit : undefined;
      const limit = rawLimit === undefined ? 5 : Number(rawLimit);

      if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Limit must be an integer between 1 and 20",
        );
      }

      const users = await UserService.getSuggestedUsers(req.user?.id, limit);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Suggested users retrieved successfully",
        { users },
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/search?q=afzal
   */
  public static async searchUsers(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = typeof req.query.q === "string" ? req.query.q : "";

      const results = await UserService.searchUsers(query);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Search results retrieved",
        results,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/me
   */
  public static async getMe(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user?.id) {
        throw new AppError(
          HTTP_STATUS.UNAUTHORIZED,
          "Session expired or invalid.",
        );
      }

      const userRecord = await UserService.getMe(req.user.id);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Current user record retrieved",
        userRecord,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/users/me/password
   *
   * Changes the authenticated user's password.
   */
  public static async updatePassword(
    req: Request<Record<string, never>, unknown, UpdatePasswordInput>,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user?.id || !req.user.sessionId) {
        throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required");
      }

      const result = await UserService.updatePassword(
        req.user.id,
        req.user.sessionId,
        req.body,
      );

      new ApiResponse(res, HTTP_STATUS.OK, result.message, null).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/users/me/delete/request-otp
   *
   * Sends a 6-digit email OTP to verify account deletion.
   */
  public static async requestAccountDeletionOtp(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user?.id) {
        throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required");
      }

      const result = await UserService.requestAccountDeletionOtp(req.user.id);

      new ApiResponse(res, HTTP_STATUS.OK, result.message, {
        expiresMinutes: result.expiresMinutes,
      }).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/users/me/delete
   *
   * Verifies username + password/OTP and deletes the authenticated user's account.
   */
  public static async deleteMe(
    req: Request<Record<string, never>, unknown, DeleteOwnAccountInput>,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user?.id) {
        throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required");
      }

      await UserService.deleteOwnAccount(req.user.id, req.body);

      res.clearCookie("refreshToken", {
        httpOnly: true,
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Your account has been deleted. A confirmation email has been sent.",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/profile/:username
   *
   * Publicly accessible via optionalAuthenticate. Returns isFollowingByMe: false
   * for unauthenticated visitors and live follow state for authenticated callers.
   */
  public static async getProfile(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const username = req.params.username as string;

      if (!username || !username.trim()) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Username parameter is required",
        );
      }

      const profile = await UserService.getUserProfile(username, req.user?.id);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "User profile retrieved successfully",
        profile,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/users/:id
   */
  public static async updateProfile(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = req.params.id as string;

      if (!req.user) {
        throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required");
      }

      if (id !== req.user.id && req.user.role !== "admin") {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "You do not have permission to update this profile",
        );
      }

      const updateData = req.body as UpdateProfileDto;

      const files = req.files as CloudinaryFilesMap | undefined;

      const profileFile = files?.profileImage?.[0];
      const bannerFile = files?.bannerImage?.[0];

      const mediaPaths = {
        profileImage: profileFile
          ? { url: profileFile.location, publicId: profileFile.public_id }
          : undefined,
        bannerImage: bannerFile
          ? { url: bannerFile.location, publicId: bannerFile.public_id }
          : undefined,
      };

      const updatedUser = await UserService.updateUser(
        id,
        updateData,
        mediaPaths,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Profile updated successfully",
        updatedUser,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/users/:id
   */
  public static async deleteUser(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const id = req.params.id as string;

      if (!req.user) {
        throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required");
      }

      if (id !== req.user.id && req.user.role !== "admin") {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "You do not have permission to delete this account",
        );
      }

      await UserService.deleteUser(id);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Account has been successfully suspended",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/users/:id/follow
   */
  public static async toggleFollow(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user?.id) {
        throw new AppError(
          HTTP_STATUS.UNAUTHORIZED,
          "Authentication required to follow users",
        );
      }

      const currentUserId = req.user.id;
      const targetUserId = req.params.id as string;

      const result = await followService.toggleFollow({
        actorId: currentUserId,
        targetUserId,
      });

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Follow status updated successfully",
        result,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/me/studio-counts
   *
   * Returns exact Draft, Scheduled, and Published counts (broken down by
   * Articles and Posts) for the authenticated author's Creator Studio.
   */
  public static async getMyStudioCounts(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user?.id) {
        throw new AppError(
          HTTP_STATUS.UNAUTHORIZED,
          "Session expired or invalid.",
        );
      }

      const counts = await UserService.getMyStudioCounts(req.user.id);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Studio counts retrieved successfully",
        counts,
      ).send();
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/og/:username
   *
   * Dynamically generates and returns a 1200x630 PNG Open Graph card.
   * Publicly accessible via optionalAuthenticate so social crawlers and
   * unauthenticated browsers can render profile preview cards.
   */
  public static async getProfileDynamicOgImage(
    req: Request,
    res: Response,
  ): Promise<void> {
    try {
      const username = req.params.username as string;

      if (!username || !username.trim()) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Username parameter is required",
        );
      }

      const userData = await UserService.getRawUserDataForOgImage(username);

      // Satori requires absolute URLs for embedded avatar images.
      let absoluteAvatarUrl = userData.profileImageUrl;
      if (absoluteAvatarUrl && absoluteAvatarUrl.startsWith("/")) {
        absoluteAvatarUrl = `${req.protocol}://${req.get("host")}${absoluteAvatarUrl}`;
      }

      const pngBuffer = await generateProfileOgImage({
        username: userData.username,
        fullname: userData.fullname,
        headline: userData.headline,
        avatar: absoluteAvatarUrl,
      });

      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.status(HTTP_STATUS.OK).send(pngBuffer);
    } catch (error) {
      console.error("[OG-IMAGE-GEN-ERROR]", error);
      res.status(HTTP_STATUS.NOT_FOUND).send("Image generation failed");
    }
  }
}
