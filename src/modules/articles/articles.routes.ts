import { Router, RequestHandler } from "express";

import { articlesController } from "./articles.controller";

import {
  authenticate,
  optionalAuthenticate,
} from "@shared/middlewares/auth.middleware";
import { upload } from "@shared/middlewares/upload.middleware";
import { validate } from "@shared/middlewares/validate.middleware";
import { parseFormDataJson } from "@shared/middlewares/parse-form-data.middleware";

import { CreateArticleSchema } from "./dtos/create-article.dto";
import { UpdateArticleSchema } from "./dtos/update-article.dto";

const router = Router();

/**
 * GET /articles/public/:slug/preview
 *
 * Public endpoint for social-media crawlers.
 * Registered before /:slug so static paths are never matched as slugs.
 */
router.get(
  "/public/:slug/preview",
  articlesController.getArticlePreview as RequestHandler,
);

/**
 * GET /articles/tags/popular
 *
 * Public endpoint returning top tags across published Articles and Posts.
 * Registered before /:slug.
 */
router.get(
  "/tags/popular",
  articlesController.getPopularTags as RequestHandler,
);

/**
 * GET /articles/me
 *
 * Retrieve the authenticated author's own Articles (draft, scheduled, or published).
 * Registered before /:slug so "me" is never treated as an Article slug.
 */
router.get(
  "/me",
  authenticate as RequestHandler,
  articlesController.getMyArticles as RequestHandler,
);

/**
 * GET /articles
 *
 * Retrieve a paginated feed of published Articles.
 * Supports optional ?authorId= and ?tag= filters; publicly readable via
 * optionalAuthenticate.
 */
router.get(
  "/",
  optionalAuthenticate as RequestHandler,
  articlesController.getArticles as RequestHandler,
);

/**
 * GET /articles/id/:id
 *
 * Retrieve an Article using its database UUID.
 * Published Articles are publicly readable; drafts require owner auth.
 */
router.get(
  "/id/:id",
  optionalAuthenticate as RequestHandler,
  articlesController.getArticleById as RequestHandler,
);

/**
 * GET /articles/:slug
 *
 * Retrieve an Article using its public slug.
 * Published Articles are publicly readable; drafts require owner auth.
 */
router.get(
  "/:slug",
  optionalAuthenticate as RequestHandler,
  articlesController.getArticleBySlug as RequestHandler,
);

/**
 * POST /articles/media/upload
 *
 * Upload an inline image for the Notion-style Article editor.
 */
router.post(
  "/media/upload",
  authenticate as RequestHandler,
  upload.fields([{ name: "image", maxCount: 1 }]),
  articlesController.uploadArticleMedia as RequestHandler,
);

/**
 * POST /articles/create
 *
 * Create an Article (application/json or multipart/form-data with optional coverImage).
 */
router.post(
  "/create",
  authenticate as RequestHandler,
  upload.fields([{ name: "coverImage", maxCount: 1 }]),
  parseFormDataJson as RequestHandler,
  validate(CreateArticleSchema) as RequestHandler,
  articlesController.createArticle as RequestHandler,
);

/**
 * PUT /articles/:id
 *
 * Update an existing Article.
 */
router.put(
  "/:id",
  authenticate as RequestHandler,
  upload.fields([{ name: "coverImage", maxCount: 1 }]),
  parseFormDataJson as RequestHandler,
  validate(UpdateArticleSchema) as RequestHandler,
  articlesController.updateArticle as RequestHandler,
);

/**
 * DELETE /articles/:id
 *
 * Permanently delete an Article.
 */
router.delete(
  "/:id",
  authenticate as RequestHandler,
  articlesController.deleteArticle as RequestHandler,
);

/**
 * POST /articles/:id/like
 *
 * Like or unlike a published Article.
 */
router.post(
  "/:id/like",
  authenticate as RequestHandler,
  articlesController.likeArticle as RequestHandler,
);

/**
 * POST /articles/:id/share
 *
 * Generate a platform-specific Article sharing URL.
 */
router.post(
  "/:id/share",
  authenticate as RequestHandler,
  articlesController.shareArticle as RequestHandler,
);

export const articlesRoutes = router;
