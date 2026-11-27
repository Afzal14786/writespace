import { Router, RequestHandler } from "express";
import { interactionsController } from "./interactions.controllers";
import {
  authenticate,
  optionalAuthenticate,
} from "@shared/middlewares/auth.middleware";
import { validate } from "../../shared/middlewares/validate.middleware";
import { addCommentSchema } from "./dtos/add-comment.dto";
import { updateCommentSchema } from "./dtos/update-comment.dto";
import { setReactionSchema } from "./dtos/set-reaction.dto";
import { createReportSchema } from "./dtos/create-report.dto";

const router = Router();

// Generic content-item comments (Posts and Articles)

/**
 * GET /interactions/content/:contentItemId/comments
 *
 * Retrieve visible top-level comments for a published Post or Article.
 * Publicly readable via optionalAuthenticate.
 */
router.get(
  "/content/:contentItemId/comments",
  optionalAuthenticate as RequestHandler,
  interactionsController.getContentItemComments as RequestHandler,
);

/**
 * POST /interactions/content/:contentItemId/comments
 *
 * Add a comment or reply to a published Post or Article.
 */
router.post(
  "/content/:contentItemId/comments",
  authenticate as RequestHandler,
  validate(addCommentSchema),
  interactionsController.addContentItemComment as RequestHandler,
);

// Legacy Post-compatible comments

/**
 * GET /interactions/comments/:postId
 *
 * Legacy Post comment listing endpoint (publicly readable via optionalAuthenticate).
 */
router.get(
  "/comments/:postId",
  optionalAuthenticate as RequestHandler,
  interactionsController.getTopLevelComments as RequestHandler,
);

/**
 * POST /interactions/comments/:postId
 *
 * Legacy Post comment creation endpoint.
 */
router.post(
  "/comments/:postId",
  authenticate as RequestHandler,
  validate(addCommentSchema),
  interactionsController.addComment as RequestHandler,
);

// Comment replies and comment management

router.get(
  "/comments/:commentId/replies",
  optionalAuthenticate as RequestHandler,
  interactionsController.getCommentReplies as RequestHandler,
);

/**
 * Get a specific visible comment by ID.
 * Publicly readable via optionalAuthenticate.
 */
router.get(
  "/comments/:commentId/detail",
  optionalAuthenticate as RequestHandler,
  interactionsController.getCommentById as RequestHandler,
);

router.put(
  "/comments/:commentId",
  authenticate as RequestHandler,
  validate(updateCommentSchema),
  interactionsController.updateComment as RequestHandler,
);

router.delete(
  "/comments/:commentId",
  authenticate as RequestHandler,
  interactionsController.deleteComment as RequestHandler,
);

// Canonical content-item reactions (Posts and Articles)

router.post(
  "/content/:contentItemId/reaction",
  authenticate as RequestHandler,
  validate(setReactionSchema),
  interactionsController.setContentItemReaction as RequestHandler,
);

router.delete(
  "/content/:contentItemId/reaction",
  authenticate as RequestHandler,
  interactionsController.removeContentItemReaction as RequestHandler,
);

// Legacy Post-compatible reactions

router.post(
  "/posts/:postId/reaction",
  authenticate as RequestHandler,
  validate(setReactionSchema),
  interactionsController.setPostReaction as RequestHandler,
);

router.delete(
  "/posts/:postId/reaction",
  authenticate as RequestHandler,
  interactionsController.removePostReaction as RequestHandler,
);

router.post(
  "/comments/:commentId/reaction",
  authenticate as RequestHandler,
  validate(setReactionSchema),
  interactionsController.setCommentReaction as RequestHandler,
);

router.delete(
  "/comments/:commentId/reaction",
  authenticate as RequestHandler,
  interactionsController.removeCommentReaction as RequestHandler,
);

// Follow

router.post(
  "/users/:userId/follow",
  authenticate as RequestHandler,
  interactionsController.followUser as RequestHandler,
);

router.get(
  "/users/:userId/followers",
  optionalAuthenticate as RequestHandler,
  interactionsController.getFollowers as RequestHandler,
);

router.get(
  "/users/:userId/following",
  optionalAuthenticate as RequestHandler,
  interactionsController.getFollowing as RequestHandler,
);

router.delete(
  "/users/:userId/follow",
  authenticate as RequestHandler,
  interactionsController.unfollowUser as RequestHandler,
);

router.get(
  "/users/:userId/follow",
  authenticate as RequestHandler,
  interactionsController.checkFollowing as RequestHandler,
);

// Generic content-item saves (Posts and Articles)

router.post(
  "/content/:contentItemId/save",
  authenticate as RequestHandler,
  interactionsController.saveContentItem as RequestHandler,
);

router.delete(
  "/content/:contentItemId/save",
  authenticate as RequestHandler,
  interactionsController.unsaveContentItem as RequestHandler,
);

router.get(
  "/saved-content",
  authenticate as RequestHandler,
  interactionsController.getSavedContent as RequestHandler,
);

// Legacy Post-compatible saves

router.post(
  "/posts/:postId/save",
  authenticate as RequestHandler,
  interactionsController.savePost as RequestHandler,
);

router.delete(
  "/posts/:postId/save",
  authenticate as RequestHandler,
  interactionsController.unsavePost as RequestHandler,
);

router.get(
  "/saved-posts",
  authenticate as RequestHandler,
  interactionsController.getSavedPosts as RequestHandler,
);

// Shares

router.post(
  "/posts/:postId/share",
  authenticate as RequestHandler,
  interactionsController.createShare as RequestHandler,
);

router.get(
  "/posts/:postId/shares",
  authenticate as RequestHandler,
  interactionsController.getPostShares as RequestHandler,
);

router.get(
  "/posts/:postId/my-shares",
  authenticate as RequestHandler,
  interactionsController.getUserPostShares as RequestHandler,
);

// Reports

/**
 * POST /interactions/reports
 *
 * Submit an abuse report for a published ContentItem or visible Comment.
 */
router.post(
  "/reports",
  authenticate as RequestHandler,
  validate(createReportSchema),
  interactionsController.createReport as RequestHandler,
);

export const interactionsRoutes = router;
