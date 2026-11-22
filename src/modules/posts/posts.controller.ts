import type { Request, Response, NextFunction } from "express";

import { postService } from "./posts.service";

import { CreatePostSchema } from "./dtos/create-post.dto";
import { updatePostSchema } from "./dtos/update-post.dto";

import type { UpdatePostData } from "./services/post-command.service";
import {
  POST_STATUS_FILTERS,
  type PostStatusFilter,
} from "./services/post-query.service";
import type { PostMediaItem } from "./interfaces/post.interface";

import { ApiResponse } from "@shared/utils/api-response";
import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

import { postMediaService } from "./services/post-media.service";
import { postPreviewService } from "./services/post-preview.service";

import type { PublicUser } from "@modules/users/interface/user.interface";
import type { CloudinaryFilesMap } from "@shared/types/cloudinary-file";

/**
 * Authenticated or optionally-authenticated Express request.
 *
 * `authenticate` guarantees `user` is populated; `optionalAuthenticate`
 * populates `user` when a valid Bearer token is provided and leaves it
 * `undefined` for public visitors.
 */
interface AuthRequest<
  ReqBody = unknown,
  ReqQuery = Record<string, string | undefined>,
  ReqParams = Record<string, string>,
> extends Request<ReqParams, unknown, ReqBody, ReqQuery> {
  user?: PublicUser;
}

/**
 * Convert an unknown request body into a plain object.
 * Protects DTO parsing from unexpected payload types such as arrays or null.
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

  return { ...(body as Record<string, unknown>) };
}

/**
 * Parse fields that may arrive as JSON strings through multipart/form-data.
 *
 * JSON requests pass through unchanged; empty optional multipart strings are
 * treated as omitted.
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
 * Format Zod validation issues into a readable API error message.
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
 * Parse and validate an optional `?status=` query parameter for `/posts/me`.
 */
function parsePostStatusFilter(
  value: string | undefined,
): PostStatusFilter | undefined {
  if (value === undefined || value.trim() === "") {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (!POST_STATUS_FILTERS.includes(normalized as PostStatusFilter)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid status filter. Must be one of: ${POST_STATUS_FILTERS.join(", ")}`,
    );
  }

  return normalized as PostStatusFilter;
}

class PostsController {
  /**
   * Create a new Post.
   *
   * Supports `application/json` and `multipart/form-data` (up to 5 images
   * in the `media` field).
   */
  public createPost = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const authorId = req.user!.id;

      const files = req.files as CloudinaryFilesMap | undefined;

      const mediaFiles = files?.["media"] ?? [];

      const media: PostMediaItem[] = mediaFiles.map((file) =>
        postMediaService.createMediaItem(file.location, file.public_id),
      );

      const requestBody = parseJsonFields(getRequestBody(req.body), [
        "contentDocument",
        "tags",
      ]);

      const validation = CreatePostSchema.safeParse({
        body: requestBody,
      });

      if (!validation.success) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          getValidationMessage(validation.error.issues),
        );
      }

      const payload = {
        ...validation.data.body,
        media,
      };

      const createdPost = await postService.createPost(authorId, payload);

      new ApiResponse(
        res,
        HTTP_STATUS.CREATED,
        "Post created successfully",
        createdPost,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Get public social-sharing metadata for a published Post.
   *
   * Intentionally unauthenticated for external social crawlers.
   */
  public getPostPreview = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const postId = req.params.id;

      const UUID_REGEX =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      if (!UUID_REGEX.test(postId)) {
        throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid Post ID");
      }

      const preview = await postPreviewService.getPublicPostPreview(postId);

      res.setHeader(
        "Cache-Control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Post preview fetched successfully",
        preview,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Fetch a paginated list of the authenticated author's own Posts
   * (`GET /api/v1/posts/me`), supporting `?status=draft|scheduled|published`,
   * `?limit=1..50`, and `?cursor=`.
   */
  public getMyPosts = async (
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
      const statusFilter = parsePostStatusFilter(req.query.status);

      const limit = limitQuery === undefined ? 20 : Number(limitQuery);

      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Limit must be an integer between 1 and 50",
        );
      }

      const { posts, nextCursor } = await postService.getMyPosts(
        authorId,
        limit,
        statusFilter,
        cursor,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "My posts fetched successfully", {
        posts,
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
   * Fetch a paginated feed of published Posts.
   *
   * Publicly accessible via `optionalAuthenticate`. When authenticated,
   * each item includes `myReaction`, `isLikedByMe`, `isSavedByMe`, and
   * `author.isFollowingByMe`.
   *
   * Optional query parameters:
   * - `limit`: integer 1..50 (default 20)
   * - `cursor`: opaque pagination cursor
   * - `authorId`: restrict results to one author UUID
   * - `tag`: filter published Posts containing the specified tag
   */
  public getPosts = async (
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

      const { posts, nextCursor } = await postService.getPosts(
        limit,
        cursor,
        requesterId,
        authorIdFilter,
        tagFilter,
      );

      new ApiResponse(res, HTTP_STATUS.OK, "Posts fetched successfully", {
        posts,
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
   * Fetch one Post by its UUID.
   *
   * Published Posts are publicly readable; draft/scheduled Posts require the
   * authenticated owner (`optionalAuthenticate`).
   */
  public getPost = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const postId = req.params.id;
      const requesterId = req.user?.id;

      const post = await postService.getPost(postId, requesterId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Post fetched successfully",
        post,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Update an existing Post (content, tags, lifecycle status, schedule,
   * added images, or removed media attachment UUIDs).
   */
  public updatePost = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const postId = req.params.id;
      const authorId = req.user!.id;

      const files = req.files as CloudinaryFilesMap | undefined;

      const mediaFiles = files?.["media"] ?? [];

      const media: PostMediaItem[] = mediaFiles.map((file) =>
        postMediaService.createMediaItem(file.location, file.public_id),
      );

      const requestBody = parseJsonFields(getRequestBody(req.body), [
        "contentDocument",
        "tags",
        "removeMediaIds",
      ]);

      const validation = updatePostSchema.safeParse({
        body: requestBody,
      });

      if (!validation.success) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          getValidationMessage(validation.error.issues),
        );
      }

      const { removeMediaIds, ...updateFields } = validation.data.body;

      const payload: UpdatePostData = {
        ...updateFields,

        ...(removeMediaIds !== undefined ? { removeMediaIds } : {}),

        ...(media.length > 0 ? { media } : {}),
      };

      const updatedPost = await postService.updatePost(
        postId,
        authorId,
        payload,
      );

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Post updated successfully",
        updatedPost,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Permanently delete a Post (owner only).
   */
  public deletePost = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const postId = req.params.id;
      const authorId = req.user!.id;

      await postService.deletePost(postId, authorId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Post deleted successfully",
        null,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Like or unlike a published Post.
   */
  public likePost = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const postId = req.params.id;
      const userId = req.user!.id;

      const result = await postService.likePost(postId, userId);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        result.status === "liked" ? "Post liked" : "Post unliked",
        result,
      ).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Generate a share URL for a published Post and record the interaction.
   */
  public sharePost = async (
    req: AuthRequest<{ platform?: string }>,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const postId = req.params.id;
      const userId = req.user!.id;

      const platform =
        typeof req.body?.platform === "string" ? req.body.platform : "generic";

      const shareData = await postService.sharePost(postId, userId, platform);

      new ApiResponse(
        res,
        HTTP_STATUS.OK,
        "Share link generated",
        shareData,
      ).send();
    } catch (error) {
      next(error);
    }
  };
}

export const postsController = new PostsController();
