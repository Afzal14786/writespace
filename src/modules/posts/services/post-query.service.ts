import { and, asc, desc, eq, inArray, isNotNull, SQL, sql } from "drizzle-orm";

import { Buffer } from "node:buffer";

import { db } from "../../../db";
import {
  contentItems,
  contentReactions,
  contentSaves,
  follows,
  postMedia,
  posts,
  users,
} from "@db/schema";

import type { PostMedia } from "@db/schema";

import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import {
  maskPublicAuthor,
  maskPublicAuthorWithFollow,
} from "@shared/utils/author-masking";

/** Allowed lifecycle status filters for author-owned Post queries (GET /posts/me). */
export const POST_STATUS_FILTERS = ["draft", "scheduled", "published"] as const;
export type PostStatusFilter = (typeof POST_STATUS_FILTERS)[number];

/** Reaction union inferred directly from content_reactions.reaction_type. */
export type PostReactionType =
  (typeof contentReactions.$inferSelect)["reactionType"];

/** Lookup maps returned by internal batch-hydration helpers. */
type PostMediaLookup = Map<string, PostMedia[]>;
type PostReactionLookup = Map<string, PostReactionType>;
type StringIdSet = Set<string>;

export interface HydratedMention {
  id: string;
  username: string;
  fullname: (typeof users.$inferSelect)["fullname"];
  profileImageUrl: (typeof users.$inferSelect)["profileImageUrl"];
  isSuspended: boolean;
}

type PostMentionLookup = Map<string, HydratedMention[]>;

function extractMentionUserIds(doc: unknown): string[] {
  if (!doc || typeof doc !== "object" || !("blocks" in doc)) {
    return [];
  }

  const blocks = (doc as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks)) {
    return [];
  }

  const ids = new Set<string>();

  const collectInline = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (
        node &&
        typeof node === "object" &&
        (node as { type?: unknown }).type === "mention" &&
        typeof (node as { userId?: unknown }).userId === "string"
      ) {
        const userId = (node as { userId: string }).userId.trim();
        if (UUID_REGEX.test(userId)) {
          ids.add(userId);
        }
      }
    }
  };

  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const record = block as { children?: unknown; items?: unknown };

    if (Array.isArray(record.children)) {
      collectInline(record.children);
    }

    if (Array.isArray(record.items)) {
      for (const item of record.items) {
        if (item && typeof item === "object" && "children" in item) {
          collectInline((item as { children?: unknown }).children);
        }
      }
    }
  }

  return [...ids];
}

/**
 * Pagination cursor for the public published Post feed.
 *
 * Both fields are required because multiple Posts can share the
 * same publication timestamp:
 * - publishDate controls primary descending order.
 * - id provides a deterministic tie-breaker.
 */
interface PostCursor {
  publishDate: string;
  id: string;
}

/**
 * Pagination cursor for author-owned Posts (GET /posts/me).
 *
 * Draft and scheduled Posts have publish_date = NULL, so /posts/me
 * paginates by (updatedAt DESC, id DESC) instead of publishDate.
 */
interface MyPostCursor {
  updatedAt: string;
  id: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PostgreSQL timestamps preserve microsecond precision.
 * Cursor timestamps are serialized with six fractional digits so keyset
 * comparisons never skip or repeat rows across pages.
 */
const CURSOR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

/** Maximum tag length accepted by ?tag= filtering (matches DTO tag cap). */
const MAX_TAG_FILTER_LENGTH = 50;

/**
 * Encode public feed cursor data as Base64URL.
 * Clients must treat cursors as opaque strings and send them back unchanged.
 */
function encodeCursor(cursor: PostCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/**
 * Decode and validate a public feed pagination cursor.
 * Rejects malformed client input with a controlled 400 Bad Request.
 */
function decodeCursor(value: string): PostCursor {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      !("publishDate" in decoded) ||
      !("id" in decoded) ||
      typeof decoded.publishDate !== "string" ||
      typeof decoded.id !== "string" ||
      !CURSOR_DATE_REGEX.test(decoded.publishDate) ||
      Number.isNaN(Date.parse(decoded.publishDate)) ||
      !UUID_REGEX.test(decoded.id)
    ) {
      throw new Error("Invalid cursor payload");
    }

    return {
      publishDate: decoded.publishDate,
      id: decoded.id,
    };
  } catch {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid post pagination cursor",
    );
  }
}

/**
 * Encode /posts/me cursor data as Base64URL.
 */
function encodeMyPostCursor(cursor: MyPostCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/**
 * Decode and validate a /posts/me pagination cursor ({ updatedAt, id }).
 */
function decodeMyPostCursor(value: string): MyPostCursor {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      !("updatedAt" in decoded) ||
      !("id" in decoded) ||
      typeof decoded.updatedAt !== "string" ||
      typeof decoded.id !== "string" ||
      !CURSOR_DATE_REGEX.test(decoded.updatedAt) ||
      Number.isNaN(Date.parse(decoded.updatedAt)) ||
      !UUID_REGEX.test(decoded.id)
    ) {
      throw new Error("Invalid cursor payload");
    }

    return {
      updatedAt: decoded.updatedAt,
      id: decoded.id,
    };
  } catch {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid post pagination cursor",
    );
  }
}

class PostQueryService {
  /**
   * Batch-load ordered image attachments from post_media for a set of Posts.
   *
   * Executes one query per page instead of one query per Post (no N+1).
   */
  private async getMediaByPostIds(postIds: string[]): Promise<PostMediaLookup> {
    const mediaByPostId: PostMediaLookup = new Map();

    if (postIds.length === 0) {
      return mediaByPostId;
    }

    const mediaRecords = await db
      .select()
      .from(postMedia)
      .where(inArray(postMedia.postId, postIds))
      .orderBy(asc(postMedia.postId), asc(postMedia.position));

    for (const media of mediaRecords) {
      const existingMedia = mediaByPostId.get(media.postId) ?? [];
      existingMedia.push(media);
      mediaByPostId.set(media.postId, existingMedia);
    }

    return mediaByPostId;
  }

  /**
   * Batch-load the requester's exact reaction type (myReaction) across a set
   * of Posts from content_reactions.
   *
   * Returns an empty map when the request is unauthenticated.
   */
  private async getReactionsByPostIds(
    postIds: string[],
    requesterId?: string,
  ): Promise<PostReactionLookup> {
    const reactionsByPostId: PostReactionLookup = new Map();

    if (!requesterId || postIds.length === 0) {
      return reactionsByPostId;
    }

    const rows = await db
      .select({
        contentItemId: contentReactions.contentItemId,
        reactionType: contentReactions.reactionType,
      })
      .from(contentReactions)
      .where(
        and(
          eq(contentReactions.userId, requesterId),
          inArray(contentReactions.contentItemId, postIds),
        ),
      );

    for (const row of rows) {
      reactionsByPostId.set(row.contentItemId, row.reactionType);
    }

    return reactionsByPostId;
  }

  /**
   * Batch-load which Posts in the current page are bookmarked by the requester
   * in content_saves.
   *
   * Returns an empty set when the request is unauthenticated.
   */
  private async getSavedPostIds(
    postIds: string[],
    requesterId?: string,
  ): Promise<StringIdSet> {
    if (!requesterId || postIds.length === 0) {
      return new Set<string>();
    }

    const rows = await db
      .select({
        contentItemId: contentSaves.contentItemId,
      })
      .from(contentSaves)
      .where(
        and(
          eq(contentSaves.userId, requesterId),
          inArray(contentSaves.contentItemId, postIds),
        ),
      );

    return new Set(rows.map((row) => row.contentItemId));
  }

  /**
   * Batch-load which authors on the current page are followed by the requester.
   *
   * Checks only the unique authorIds present on this page rather than loading
   * the requester's entire following list.
   */
  private async getFollowedAuthorIds(
    authorIds: string[],
    requesterId?: string,
  ): Promise<StringIdSet> {
    if (!requesterId || authorIds.length === 0) {
      return new Set<string>();
    }

    const uniqueAuthorIds = [...new Set(authorIds)];

    const rows = await db
      .select({
        followingId: follows.followingId,
      })
      .from(follows)
      .where(
        and(
          eq(follows.followerId, requesterId),
          inArray(follows.followingId, uniqueAuthorIds),
        ),
      );

    return new Set(rows.map((row) => row.followingId));
  }

  /**
   * Batch-load mentioned user identities referenced inside contentDocument
   * across a set of Posts (one PK lookup query per page, zero N+1).
   */
  private async getMentionsByPosts(
    items: { id: string; contentDocument: unknown }[],
  ): Promise<PostMentionLookup> {
    const mentionsByPostId: PostMentionLookup = new Map();
    if (items.length === 0) {
      return mentionsByPostId;
    }

    const idsByPost = new Map<string, string[]>();
    const allUserIds = new Set<string>();

    for (const item of items) {
      const userIds = extractMentionUserIds(item.contentDocument);
      if (userIds.length > 0) {
        idsByPost.set(item.id, userIds);
        for (const id of userIds) {
          allUserIds.add(id);
        }
      }
    }

    if (allUserIds.size === 0) {
      return mentionsByPostId;
    }

    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullname: users.fullname,
        profileImageUrl: users.profileImageUrl,
        status: users.status,
      })
      .from(users)
      .where(inArray(users.id, [...allUserIds]));

    const userById = new Map(
      rows.map(({ status, ...row }) => [row.id, maskPublicAuthor(row, status)]),
    );

    for (const [postId, userIds] of idsByPost.entries()) {
      const hydrated: HydratedMention[] = [];
      for (const id of userIds) {
        const user = userById.get(id);
        if (user) {
          hydrated.push(user);
        }
      }
      mentionsByPostId.set(postId, hydrated);
    }

    return mentionsByPostId;
  }

  /**
   * Fetch one Post by UUID.
   *
   * Visibility rules:
   * - Published Posts are publicly readable (authenticated or guest).
   * - Draft and scheduled Posts are readable only by their owner.
   * - Missing and inaccessible Posts both return 404 to avoid leaking
   *   private draft existence.
   *
   * Returns ordered media, myReaction, backward-compatible isLikedByMe,
   * isSavedByMe, and author (including isFollowingByMe).
   */
  public async getPost(postId: string, requesterId?: string) {
    if (!UUID_REGEX.test(postId)) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid Post ID");
    }

    const [row] = await db
      .select({
        post: {
          id: posts.id,
          contentDocument: posts.contentDocument,
          tags: posts.tags,

          // Common content fields are owned by content_items.
          authorId: contentItems.authorId,
          status: contentItems.status,
          moderationStatus: contentItems.moderationStatus,
          scheduledAt: contentItems.scheduledAt,
          publishDate: contentItems.publishDate,
          viewCount: contentItems.viewCount,
          reactionCount: contentItems.reactionCount,
          commentCount: contentItems.commentCount,
          shareCount: contentItems.shareCount,
          version: contentItems.version,
          createdAt: contentItems.createdAt,
          updatedAt: contentItems.updatedAt,
        },

        author: {
          id: users.id,
          username: users.username,
          fullname: users.fullname,
          profileImageUrl: users.profileImageUrl,
        },
        authorStatus: users.status,
      })
      .from(contentItems)
      .innerJoin(posts, eq(posts.id, contentItems.id))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .where(
        and(eq(contentItems.id, postId), eq(contentItems.contentType, "post")),
      )
      .limit(1);

    if (!row) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Post not found");
    }

    const isOwner =
      requesterId !== undefined && requesterId === row.post.authorId;

    // Never expose an unpublished or admin-removed Post to public viewers.
    if (
      !isOwner &&
      (row.post.status !== "published" ||
        row.post.moderationStatus !== "visible")
    ) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Post not found");
    }

    // Fetch attachments and requester interaction state in parallel only after
    // confirming visibility.
    const [
      mediaByPostId,
      reactionsByPostId,
      savedPostIds,
      followedAuthorIds,
      mentionsByPostId,
    ] = await Promise.all([
      this.getMediaByPostIds([postId]),
      this.getReactionsByPostIds([postId], requesterId),
      this.getSavedPostIds([postId], requesterId),
      this.getFollowedAuthorIds([row.post.authorId], requesterId),
      this.getMentionsByPosts([
        { id: postId, contentDocument: row.post.contentDocument },
      ]),
    ]);

    const myReaction = reactionsByPostId.get(postId) ?? null;

    return {
      ...row.post,
      media: mediaByPostId.get(postId) ?? [],
      mentions: mentionsByPostId.get(postId) ?? [],
      myReaction,
      isLikedByMe: myReaction === "like",
      isSavedByMe: savedPostIds.has(postId),
      author: maskPublicAuthorWithFollow(
        row.author,
        row.authorStatus,
        followedAuthorIds.has(row.post.authorId),
      ),
    };
  }

  /**
   * Fetch a paginated public feed of published Posts.
   *
   * Supports:
   * - Unauthenticated and authenticated callers (optionalAuthenticate).
   * - Keyset pagination on (publishDate DESC, id DESC).
   * - Optional authorIdFilter (profile Posts tab).
   * - Optional tagFilter using PostgreSQL GIN index posts_tags_gin_idx.
   *
   * One extra row (limit + 1) is fetched to determine whether another page exists.
   */
  public async getPosts(
    limit: number,
    cursor?: string,
    requesterId?: string,
    authorIdFilter?: string,
    tagFilter?: string,
  ) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Post limit must be an integer between 1 and 50",
      );
    }

    if (authorIdFilter && !UUID_REGEX.test(authorIdFilter)) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid author ID");
    }

    const normalizedTag = tagFilter?.trim() || undefined;

    if (normalizedTag && normalizedTag.length > MAX_TAG_FILTER_LENGTH) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Tag filter cannot exceed ${MAX_TAG_FILTER_LENGTH} characters`,
      );
    }

    const decodedCursor = cursor ? decodeCursor(cursor) : undefined;

    const selectFields = {
      id: posts.id,
      contentDocument: posts.contentDocument,
      tags: posts.tags,

      authorId: contentItems.authorId,
      status: contentItems.status,
      publishDate: contentItems.publishDate,
      viewCount: contentItems.viewCount,
      reactionCount: contentItems.reactionCount,
      commentCount: contentItems.commentCount,
      shareCount: contentItems.shareCount,
      createdAt: contentItems.createdAt,
      updatedAt: contentItems.updatedAt,

      // Preserve microseconds for deterministic keyset pagination.
      cursorPublishDate: sql<string>`
        to_char(
          ${contentItems.publishDate} AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
        )
      `,

      authorUsername: users.username,
      authorProfileImage: users.profileImageUrl,
      authorFullname: users.fullname,
      authorStatus: users.status,
    };

    const conditions: SQL<unknown>[] = [
      eq(contentItems.contentType, "post"),
      eq(contentItems.status, "published"),
      eq(contentItems.moderationStatus, "visible"),
      isNotNull(contentItems.publishDate),
    ];

    if (decodedCursor) {
      conditions.push(
        sql`(
          ${contentItems.publishDate},
          ${contentItems.id}
        ) < (
          ${decodedCursor.publishDate}::timestamptz,
          ${decodedCursor.id}::uuid
        )`,
      );
    }

    if (authorIdFilter) {
      conditions.push(eq(contentItems.authorId, authorIdFilter));
    }

    if (normalizedTag) {
      // Uses PostgreSQL GIN index posts_tags_gin_idx (USING gin (tags)).
      conditions.push(sql`${posts.tags} @> ARRAY[${normalizedTag}]::text[]`);
    }

    const result = await db
      .select(selectFields)
      .from(contentItems)
      .innerJoin(posts, eq(posts.id, contentItems.id))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .where(and(...conditions))
      .orderBy(desc(contentItems.publishDate), desc(contentItems.id))
      .limit(limit + 1);

    const hasMore = result.length > limit;
    const pageResults = result.slice(0, limit);

    const postIds = pageResults.map((post) => post.id);
    const authorIds = pageResults.map((post) => post.authorId);

    // Batch-load attachments and requester interaction state in parallel.
    const [
      mediaByPostId,
      reactionsByPostId,
      savedPostIds,
      followedAuthorIds,
      mentionsByPostId,
    ] = await Promise.all([
      this.getMediaByPostIds(postIds),
      this.getReactionsByPostIds(postIds, requesterId),
      this.getSavedPostIds(postIds, requesterId),
      this.getFollowedAuthorIds(authorIds, requesterId),
      this.getMentionsByPosts(pageResults),
    ]);

    let nextCursor: string | null = null;

    if (hasMore && pageResults.length > 0) {
      const lastPost = pageResults[pageResults.length - 1];

      nextCursor = encodeCursor({
        publishDate: lastPost.cursorPublishDate,
        id: lastPost.id,
      });
    }

    const formattedPosts = pageResults.map((row) => {
      const {
        authorUsername,
        authorProfileImage,
        authorFullname,
        authorStatus,
        cursorPublishDate,
        ...post
      } = row;

      void cursorPublishDate;

      const myReaction = reactionsByPostId.get(post.id) ?? null;

      return {
        ...post,
        media: mediaByPostId.get(post.id) ?? [],
        mentions: mentionsByPostId.get(post.id) ?? [],
        myReaction,
        isLikedByMe: myReaction === "like",
        isSavedByMe: savedPostIds.has(post.id),

        author: maskPublicAuthorWithFollow(
          {
            id: post.authorId,
            username: authorUsername,
            fullname: authorFullname,
            profileImageUrl: authorProfileImage,
          },
          authorStatus,
          followedAuthorIds.has(post.authorId),
        ),
      };
    });

    return {
      posts: formattedPosts,
      nextCursor,
    };
  }

  /**
   * Fetch a paginated list of Posts authored by the authenticated user
   * (GET /api/v1/posts/me), including drafts, scheduled Posts, and published Posts.
   *
   * Ordering and indexing:
   * - Ordered by (updatedAt DESC, id DESC) so recently edited drafts appear first
   *   and publish_date IS NULL rows paginate cleanly.
   * - Backed by content_items_author_type_status_updated_idx.
   */
  public async getMyPosts(
    authorId: string,
    limit: number,
    statusFilter?: PostStatusFilter,
    cursor?: string,
  ) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Post limit must be an integer between 1 and 50",
      );
    }

    const decodedCursor = cursor ? decodeMyPostCursor(cursor) : undefined;

    const conditions: SQL<unknown>[] = [
      eq(contentItems.contentType, "post"),
      eq(contentItems.authorId, authorId),
    ];

    if (statusFilter) {
      conditions.push(eq(contentItems.status, statusFilter));
    }

    if (decodedCursor) {
      conditions.push(
        sql`(
          ${contentItems.updatedAt},
          ${contentItems.id}
        ) < (
          ${decodedCursor.updatedAt}::timestamptz,
          ${decodedCursor.id}::uuid
        )`,
      );
    }

    const result = await db
      .select({
        id: posts.id,
        contentDocument: posts.contentDocument,
        tags: posts.tags,

        authorId: contentItems.authorId,
        status: contentItems.status,
        scheduledAt: contentItems.scheduledAt,
        publishDate: contentItems.publishDate,
        viewCount: contentItems.viewCount,
        reactionCount: contentItems.reactionCount,
        commentCount: contentItems.commentCount,
        shareCount: contentItems.shareCount,
        version: contentItems.version,
        createdAt: contentItems.createdAt,
        updatedAt: contentItems.updatedAt,

        cursorUpdatedAt: sql<string>`
          to_char(
            ${contentItems.updatedAt} AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
          )
        `,

        authorUsername: users.username,
        authorProfileImage: users.profileImageUrl,
        authorFullname: users.fullname,
      })
      .from(contentItems)
      .innerJoin(posts, eq(posts.id, contentItems.id))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .where(and(...conditions))
      .orderBy(desc(contentItems.updatedAt), desc(contentItems.id))
      .limit(limit + 1);

    const hasMore = result.length > limit;
    const pageResults = result.slice(0, limit);
    const postIds = pageResults.map((post) => post.id);

    const [mediaByPostId, reactionsByPostId, savedPostIds, mentionsByPostId] =
      await Promise.all([
        this.getMediaByPostIds(postIds),
        this.getReactionsByPostIds(postIds, authorId),
        this.getSavedPostIds(postIds, authorId),
        this.getMentionsByPosts(pageResults),
      ]);

    let nextCursor: string | null = null;

    if (hasMore && pageResults.length > 0) {
      const lastPost = pageResults[pageResults.length - 1];

      nextCursor = encodeMyPostCursor({
        updatedAt: lastPost.cursorUpdatedAt,
        id: lastPost.id,
      });
    }

    const formattedPosts = pageResults.map((row) => {
      const {
        authorUsername,
        authorProfileImage,
        authorFullname,
        cursorUpdatedAt,
        ...post
      } = row;

      void cursorUpdatedAt;

      const myReaction = reactionsByPostId.get(post.id) ?? null;

      return {
        ...post,
        media: mediaByPostId.get(post.id) ?? [],
        mentions: mentionsByPostId.get(post.id) ?? [],
        myReaction,
        isLikedByMe: myReaction === "like",
        isSavedByMe: savedPostIds.has(post.id),
        author: {
          id: post.authorId,
          username: authorUsername,
          fullname: authorFullname,
          profileImageUrl: authorProfileImage,
          isSuspended: false,
          isFollowingByMe: false,
        },
      };
    });

    return {
      posts: formattedPosts,
      nextCursor,
    };
  }
}

export const postQueryService = new PostQueryService();
