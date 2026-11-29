import { Router } from "express";

import { validate } from "@shared/middlewares/validate.middleware";

import { AdminAppealController } from "./controllers/admin-appeal.controller";
import {
  requestAppealOtpSchema,
  submitAppealSchema,
} from "./dto/admin-moderation.dto";

const router = Router();

/**
 * @route   POST /api/v1/appeals/request-otp
 * @desc    Send a 6-digit ownership verification code to a suspended account's email
 * @access  Public
 */
router.post(
  "/request-otp",
  validate(requestAppealOtpSchema),
  AdminAppealController.requestOtp,
);

/**
 * @route   POST /api/v1/appeals
 * @desc    Verify OTP and submit a reinstatement appeal for a suspended account
 * @access  Public (OTP-verified)
 */
router.post(
  "/",
  validate(submitAppealSchema),
  AdminAppealController.submitAppeal,
);

export const appealRoutes = router;
