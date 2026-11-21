import { Router, RequestHandler } from "express";

import { waitlistController } from "./waitlist.controller";

import { authenticate } from "@shared/middlewares/auth.middleware";
import { validate } from "@shared/middlewares/validate.middleware";

import { createWaitlistSchema } from "./dtos/create-waitlist.dto";

// Public waitlist routes

const waitlistRouter = Router();

waitlistRouter.post(
  "/",
  validate(createWaitlistSchema) as RequestHandler,
  waitlistController.joinWaitlist as RequestHandler,
);

// Admin waitlist routes

const waitlistAdminRouter = Router();

waitlistAdminRouter.get(
  "/",
  authenticate as RequestHandler,
  waitlistController.getSubscribers as RequestHandler,
);

export const waitlistRoutes = waitlistRouter;

export const waitlistAdminRoutes = waitlistAdminRouter;
