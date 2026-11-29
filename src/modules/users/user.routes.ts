import { Router, type RequestHandler } from "express";
import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { UserController } from "./user.controller";
import {
  authenticate,
  authorize,
  optionalAuthenticate,
} from "@shared/middlewares/auth.middleware";
import { validate } from "@shared/middlewares/validate.middleware";
import { parseFormDataJson } from "@shared/middlewares/parse-form-data.middleware";
import { upload } from "@shared/middlewares/upload.middleware";
import { UpdateProfileSchema } from "./dtos/update-profile.dto";
import { updatePasswordSchema } from "./dtos/update-password.dto";
import { deleteOwnAccountSchema } from "./dtos/delete-account.dto";

const router = Router();

/**
 * Allows profile updates only for the account owner or an administrator.
 *
 * Executes before Multer/Cloudinary to prevent unauthorized asset uploads.
 */
const authorizeProfileOwnerOrAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user?.id) {
    return next(
      new AppError(HTTP_STATUS.UNAUTHORIZED, "Authentication required"),
    );
  }

  if (req.params.id !== req.user.id && req.user.role !== "admin") {
    return next(
      new AppError(
        HTTP_STATUS.FORBIDDEN,
        "You do not have permission to update this profile",
      ),
    );
  }

  next();
};

/**
 * @route   GET /api/v1/users/check-username
 * @desc    Check if a username is available during registration
 * @access  Public
 */
router.get("/check-username", UserController.checkUsername);

/**
 * @route   GET /api/v1/users/suggested
 * @desc    Retrieve suggested active authors for discovery widgets
 * @access  Public (optional auth excludes caller & already-followed authors)
 */
router.get(
  "/suggested",
  optionalAuthenticate,
  UserController.getSuggestedUsers,
);

/**
 * @route   GET /api/v1/users/og/:username
 * @desc    Generate a dynamic profile Open Graph PNG image
 * @access  Public (optional auth for crawlers & SSR link previews)
 */
router.get(
  "/og/:username",
  optionalAuthenticate,
  UserController.getProfileDynamicOgImage,
);

/**
 * @route   GET /api/v1/users/search
 * @desc    Search active users by username or fullname
 * @access  Private
 */
router.get("/search", authenticate, UserController.searchUsers);

/**
 * @route   GET /api/v1/users/me
 * @desc    Get current authenticated user's session data
 * @access  Private
 */
router.get("/me", authenticate, UserController.getMe);

/**
 * @route   GET /api/v1/users/me/studio-counts
 * @desc    Get exact Creator Studio counts across drafts, scheduled, and published items
 * @access  Private
 */
router.get("/me/studio-counts", authenticate, UserController.getMyStudioCounts);

/**
 * @route   PUT /api/v1/users/me/password
 * @desc    Change the authenticated user's password
 * @access  Private
 */
router.put(
  "/me/password",
  authenticate,
  validate(updatePasswordSchema),
  UserController.updatePassword,
);

/**
 * @route   POST /api/v1/users/me/delete/request-otp
 * @desc    Send a 6-digit verification code to confirm self-deletion
 * @access  Private
 */
router.post(
  "/me/delete/request-otp",
  authenticate,
  UserController.requestAccountDeletionOtp,
);

/**
 * @route   POST /api/v1/users/me/delete
 * @desc    Delete the authenticated user's own account (password or OTP verified)
 * @access  Private
 */
router.post(
  "/me/delete",
  authenticate,
  validate(deleteOwnAccountSchema),
  UserController.deleteMe,
);

/**
 * @route   GET /api/v1/users/profile/:username
 * @desc    Get a user's public profile
 * @access  Public (optional auth populates isFollowingByMe)
 */
router.get(
  "/profile/:username",
  optionalAuthenticate,
  UserController.getProfile,
);

/**
 * @route   POST /api/v1/users/:id/follow
 * @desc    Toggle follow/unfollow for a user
 * @access  Private
 */
router.post("/:id/follow", authenticate, UserController.toggleFollow);

/**
 * @route   PUT /api/v1/users/:id
 * @desc    Update profile fields (Fullname, Bio, Social Links, Avatar/Banner Images)
 * @access  Private (Owner/Admin)
 */
router.put(
  "/:id",
  authenticate,
  authorizeProfileOwnerOrAdmin,
  upload.fields([
    { name: "profileImage", maxCount: 1 },
    { name: "bannerImage", maxCount: 1 },
  ]),
  parseFormDataJson,
  validate(UpdateProfileSchema),
  UserController.updateProfile,
);

/**
 * @route   DELETE /api/v1/users/:id
 * @desc    Suspend account (admin-only legacy endpoint; prefer POST /api/v1/admin/users/:id/suspend)
 * @access  Private (Admin)
 */
router.delete(
  "/:id",
  authenticate,
  authorize("admin"),
  UserController.deleteUser,
);

export const userRoutes = router;
