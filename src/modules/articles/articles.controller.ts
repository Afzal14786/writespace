import type { Request, Response, NextFunction } from "express";

import { articleService } from "./articles.service";

import { CreateArticleSchema } from "./dtos/create-article.dto";
import { UpdateArticleSchema } from "./dtos/update-article.dto";

import type {
  CreateArticleData,
  UpdateArticleData,
} from "./services/article-command.service";

import {
  ARTICLE_STATUS_FILTERS,
  type ArticleStatusFilter,
} from "./services/article-query.service";

import type { ArticleCoverImage } from "./interfaces/article.interface";

import { articleMediaService } from "./services/article-media.service";

import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

import type { PublicUser } from "@modules/users/interface/user.interface";
import type { CloudinaryFilesMap } from "@shared/types/cloudinary-file";

/**
 * Authenticated or optionally-authenticated Express request.
 *
 * authenticate guarantees user is populated; optionalAuthenticate populates
 * user when a valid Bearer token is sent and leaves it undefined for guests.
 */
interface AuthRequest<
  ReqBody = unknown,
  ReqQuery = Record<string, string | undefined>,
  ReqParams = Record<string, string>,
> extends Request<ReqParams, unknown, ReqBody, ReqQuery> {
  user?: PublicUser;
}

/**
 * Normalize an incoming request body into a plain object.
 */
function getRequestBody(body: unknown): Record<string, unknown> {
  if (body === undefined || body === null) {
    return {};
  }

  if (typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Request body must be a JSON object",
    );
  }

  return {
    ...(body as Record<string, unknown>),
  };
}

/**
 * Parse complex multipart/form-data fields submitted as JSON strings.
 */
function parseJsonFields(
  body: Record<string, unknown>,
  fields: string[],
): Record<string, unknown> {
  const parsedBody = { ...body };

  for (const field of fields) {
    const value = parsedBody[field];

    if (typeof value !== "string") {
      continue;
    }

    if (value.trim() === "") {
      delete parsedBody[field];
      continue;
    }

    try {
      parsedBody[field] = JSON.parse(value);
    } catch {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `${field} must contain valid JSON`,
      );
    }
  }

  return parsedBody;
}

/**
 * Convert Zod validation issues into readable API error messages.
 */
function getValidationMessage(
  issues: Array<{
    path: PropertyKey[];
    message: string;
  }>,
): string {
  return issues
    .map((issue) => {
      const field = issue.path.map(String).join(".") || "body";

      return `${field}: ${issue.message}`;
    })
    .join("; ");
}

/**
 * Parse and validate an optional ?status= query parameter for /articles/me.
 */
function parseArticleStatusFilter(
  value: string | undefined,
): ArticleStatusFilter | undefined {
  if (value === undefined || value.trim() === "") {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (!ARTICLE_STATUS_FILTERS.includes(normalized as ArticleStatusFilter)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid status filter. Must be one of: ${ARTICLE_STATUS_FILTERS.join(", ")}`,
    );
  }

  return normalized as ArticleStatusFilter;
}

class ArticlesController {
  /**
   * Upload an inline Article image for the block editor.
   */
  public uploadArticleMedia = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const authorId = req.user!.id;
      const files = req.files as CloudinaryFilesMap | undefined;
      const imageFile = files?.["image"]?.[0];

      if (!imageFile?.location || !imageFile?.public_id) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "An image file in the 'image' field is required",
        );
      }

      const uploadedMedia = await articleService.uploadInlineImage(
        authorId,
        imageFile.location,
        imageFile.public_id,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.CREATED,
        "Article inline image uploaded successfully",
        uploadedMedia,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Create a new Article (application/json or multipart/form-data).
   */
  public createArticle = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const authorId = req.user!.id;

      const files = req.files as CloudinaryFilesMap | undefined;

      const requestBody = parseJsonFields(getRequestBody(req.body), [
        "contentDocument",
        "tags",
      ]);

      const validation = CreateArticleSchema.safeParse({
        body: requestBody,
      });

      if (!validation.success) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          getValidationMessage(validation.error.issues),
        );
      }

      const coverImageFile = files?.["coverImage"]?.[0];

      let coverImage: ArticleCoverImage | undefined;

      if (coverImageFile) {
        coverImage = articleMediaService.createCoverImage(
          coverImageFile.location,
          coverImageFile.public_id,
          validation.data.body.coverImageAltText,
          validation.data.body.coverImageCredit,
        );
      }

      const payload: CreateArticleData = {
        ...validation.data.body,
        ...(coverImage ? { coverImage } : {}),
      };

      const createdArticle = await articleService.createArticle(
        authorId,
        payload,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.CREATED,
        "Article created successfully",
        createdArticle,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieve the top tags across published Articles and Posts
   * (GET /api/v1/articles/tags/popular).
   *
   * Intentionally public and cacheable to power the Writespace Desk tag bar.
   */
  public getPopularTags = async (
    req: AuthRequest<unknown, { limit?: string }>,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const limitQuery = req.query.limit;
      const limit = limitQuery === undefined ? 15 : Number(limitQuery);

      if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Tag limit must be an integer between 1 and 30",
        );
      }

      const tags = await articleService.getPopularTags(limit);

      res.setHeader(
        "Cache-Control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Popular tags fetched successfully",
        { tags },
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieve a paginated list of the authenticated author's own Articles
   * (GET /api/v1/articles/me), supporting ?status=draft|scheduled|published,
   * ?limit=1..50, and ?cursor=.
   */
  public getMyArticles = async (
    req: AuthRequest<
      unknown,
      {
        cursor?: string;
        limit?: string;
        status?: string;
      }
    >,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const authorId = req.user!.id;
      const cursor = req.query.cursor;
      const limitQuery = req.query.limit;
      const statusFilter = parseArticleStatusFilter(req.query.status);

      const limit = limitQuery === undefined ? 20 : Number(limitQuery);

      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Limit must be an integer between 1 and 50",
        );
      }

      const { articles, nextCursor } = await articleService.getMyArticles(
        authorId,
        limit,
        statusFilter,
        cursor,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "My articles fetched successfully", {
        articles,
        pagination: {
          limit,
          nextCursor,
        },
      }).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieve an Article using its public slug.
   *
   * Published Articles are publicly readable; unpublished Articles require
   * owner authentication (optionalAuthenticate).
   */
  public getArticleBySlug = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const slug = req.params.slug;
      const requesterId = req.user?.id;

      const article = await articleService.getArticleBySlug(slug, requesterId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Article fetched successfully",
        article,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieve an Article using its database UUID.
   */
  public getArticleById = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const articleId = req.params.id;
      const requesterId = req.user?.id;

      const article = await articleService.getArticleById(
        articleId,
        requesterId,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Article fetched successfully",
        article,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieve a paginated feed of published Articles.
   *
   * Publicly accessible via optionalAuthenticate. Optional query parameters:
   * - limit: integer 1..50 (default 20)
   * - cursor: opaque pagination cursor
   * - authorId: restrict results to one author UUID
   * - tag: filter published Articles containing the specified tag
   */
  public getArticles = async (
    req: AuthRequest<
      unknown,
      {
        cursor?: string;
        limit?: string;
        authorId?: string;
        tag?: string;
      }
    >,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const cursor = req.query.cursor;
      const limitQuery = req.query.limit;
      const authorIdFilter = req.query.authorId;
      const tagFilter = req.query.tag;

      const limit = limitQuery === undefined ? 20 : Number(limitQuery);

      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Limit must be an integer between 1 and 50",
        );
      }

      const requesterId = req.user?.id;

      const { articles, nextCursor } = await articleService.getArticles(
        limit,
        cursor,
        requesterId,
        authorIdFilter,
        tagFilter,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "Articles fetched successfully", {
        articles,
        pagination: {
          limit,
          nextCursor,
        },
      }).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Update an existing Article.
   */
  public updateArticle = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const articleId = req.params.id;
      const authorId = req.user!.id;

      const files = req.files as CloudinaryFilesMap | undefined;

      const requestBody = parseJsonFields(getRequestBody(req.body), [
        "contentDocument",
        "tags",
        "removeCoverImage",
      ]);

      const validation = UpdateArticleSchema.safeParse({
        body: requestBody,
      });

      if (!validation.success) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          getValidationMessage(validation.error.issues),
        );
      }

      const coverImageFile = files?.["coverImage"]?.[0];

      let coverImage: ArticleCoverImage | undefined;

      if (coverImageFile) {
        coverImage = articleMediaService.createCoverImage(
          coverImageFile.location,
          coverImageFile.public_id,
          validation.data.body.coverImageAltText,
          validation.data.body.coverImageCredit,
        );
      }

      const { removeCoverImage, ...updateFields } = validation.data.body;

      const payload: UpdateArticleData = {
        ...updateFields,

        ...(removeCoverImage !== undefined ? { removeCoverImage } : {}),

        ...(coverImage ? { coverImage } : {}),
      };

      const updatedArticle = await articleService.updateArticle(
        articleId,
        authorId,
        payload,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Article updated successfully",
        updatedArticle,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Permanently delete an Article (owner only).
   */
  public deleteArticle = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const articleId = req.params.id;
      const authorId = req.user!.id;

      await articleService.deleteArticle(articleId, authorId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Article deleted successfully",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieve public Article preview metadata for social crawlers.
   */
  public getArticlePreview = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const slug = req.params.slug;

      const preview = await articleService.getPublicArticlePreview(slug);

      res.setHeader(
        "Cache-Control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Article preview fetched successfully",
        preview,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Like or unlike a published Article.
   */
  public likeArticle = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const articleId = req.params.id;
      const userId = req.user!.id;

      const result = await articleService.likeArticle(articleId, userId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        result.status === "liked" ? "Article liked" : "Article unliked",
        result,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Generate a platform-specific sharing destination and record the share.
   */
  public shareArticle = async (
    req: AuthRequest<{ platform?: string }>,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const articleId = req.params.id;
      const userId = req.user!.id;

      const platform =
        typeof req.body?.platform === "string" ? req.body.platform : "generic";

      const shareData = await articleService.shareArticle(
        articleId,
        userId,
        platform,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Article share link generated",
        shareData,
      ).send();
    } catch (error) {
      next(error);
    }
  };
}

export const articlesController = new ArticlesController();
