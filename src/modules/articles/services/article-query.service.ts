import { and, desc, eq, inArray, isNotNull, SQL, sql } from "drizzle-orm";

import { Buffer } from "node:buffer";

import { db } from "../../../db";

import {
  articles,
  contentItems,
  contentReactions,
  contentSaves,
  follows,
  posts,
  users,
} from "@db/schema";

import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import {
  maskPublicAuthor,
  maskPublicAuthorWithFollow,
} from "@shared/utils/author-masking";

/** Allowed lifecycle status filters for author-owned Article queries (GET /articles/me). */
export const ARTICLE_STATUS_FILTERS = [
  "draft",
  "scheduled",
  "published",
] as const;
export type ArticleStatusFilter = (typeof ARTICLE_STATUS_FILTERS)[number];

/** Reaction union inferred directly from content_reactions.reaction_type. */
export type ArticleReactionType =
  (typeof contentReactions.$inferSelect)["reactionType"];

/** Aggregated tag count returned by GET /api/v1/articles/tags/popular. */
export interface PopularTag {
  tag: string;
  count: number;
}

/** Lookup types returned by internal batch-hydration helpers. */
type ArticleReactionLookup = Map<string, ArticleReactionType>;
type StringIdSet = Set<string>;

export interface HydratedMention {
  id: string;
  username: string;
  fullname: (typeof users.$inferSelect)["fullname"];
  profileImageUrl: (typeof users.$inferSelect)["profileImageUrl"];
  isSuspended: boolean;
}

type ArticleMentionLookup = Map<string, HydratedMention[]>;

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
 * Cursor used for public Article feed pagination.
 *
 * Both fields are required:
 * - publishDate determines the primary descending order.
 * - id provides a stable tie-breaker when publication timestamps match.
 */
interface ArticleCursor {
  publishDate: string;
  id: string;
}

/**
 * Cursor used for author-owned Article pagination (GET /articles/me).
 *
 * Draft and scheduled Articles have publish_date = NULL, so /articles/me
 * paginates by (updatedAt DESC, id DESC).
 */
interface MyArticleCursor {
  updatedAt: string;
  id: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PostgreSQL timestamps are preserved with microsecond precision
 * when generating pagination cursors.
 */
const CURSOR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

/** Maximum tag length accepted by ?tag= filtering (matches DTO tag cap). */
const MAX_TAG_FILTER_LENGTH = 50;

/**
 * Encode public feed pagination cursor as Base64URL.
 * Clients must treat the cursor as opaque and send it back unchanged.
 */
function encodeCursor(cursor: ArticleCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/**
 * Decode and validate a public feed pagination cursor before querying PostgreSQL.
 */
function decodeCursor(value: string): ArticleCursor {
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
      "Invalid Article pagination cursor",
    );
  }
}

/**
 * Encode /articles/me pagination cursor as Base64URL.
 */
function encodeMyArticleCursor(cursor: MyArticleCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/**
 * Decode and validate a /articles/me pagination cursor ({ updatedAt, id }).
 */
function decodeMyArticleCursor(value: string): MyArticleCursor {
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
      "Invalid Article pagination cursor",
    );
  }
}

class ArticleQueryService {
  /**
   * Batch-load the requester's exact reaction type (myReaction) across a set
   * of Articles from content_reactions.
   */
  private async getReactionsByArticleIds(
    articleIds: string[],
    requesterId?: string,
  ): Promise<ArticleReactionLookup> {
    const reactionsByArticleId: ArticleReactionLookup = new Map();

    if (!requesterId || articleIds.length === 0) {
      return reactionsByArticleId;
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
          inArray(contentReactions.contentItemId, articleIds),
        ),
      );

    for (const row of rows) {
      reactionsByArticleId.set(row.contentItemId, row.reactionType);
    }

    return reactionsByArticleId;
  }

  /**
   * Batch-load which Articles on the current page are bookmarked by the
   * requester in content_saves.
   */
  private async getSavedArticleIds(
    articleIds: string[],
    requesterId?: string,
  ): Promise<StringIdSet> {
    if (!requesterId || articleIds.length === 0) {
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
          inArray(contentSaves.contentItemId, articleIds),
        ),
      );

    return new Set(rows.map((row) => row.contentItemId));
  }

  /**
   * Batch-load which Article authors on the current page are followed by the
   * requester, avoiding loading the requester's entire following list.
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
  private async getMentionsByArticles(
    items: { id: string; contentDocument: unknown }[],
  ): Promise<ArticleMentionLookup> {
    const mentionsByPostId: ArticleMentionLookup = new Map();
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
   * Retrieve one Article using a database condition.
   *
   * Shared by ID-based and slug-based lookups.
   *
   * Visibility:
   * - Published Articles are publicly readable (authenticated or guest).
   * - Draft and scheduled Articles are readable only by their owner.
   * - Missing and inaccessible Articles both return 404.
   *
   * Standardizes isFollowingByMe inside author to match paginated feed items.
   */
  private async getArticleByCondition(
    condition: SQL<unknown>,
    requesterId?: string,
  ) {
    const [row] = await db
      .select({
        article: {
          id: articles.id,
          title: articles.title,
          slug: articles.slug,
          subtitle: articles.subtitle,
          contentDocument: articles.contentDocument,
          excerpt: articles.excerpt,
          tags: articles.tags,
          readTime: articles.readTime,

          coverImageUrl: articles.coverImageUrl,
          coverImageAltText: articles.coverImageAltText,
          coverImageCredit: articles.coverImageCredit,

          // Shared fields are read from content_items.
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
      .innerJoin(articles, eq(articles.id, contentItems.id))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .where(and(condition, eq(contentItems.contentType, "article")))
      .limit(1);

    if (!row) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Article not found");
    }

    const isOwner =
      requesterId !== undefined && requesterId === row.article.authorId;

    // Unpublished or admin-removed Articles are hidden from public viewers.
    if (
      !isOwner &&
      (row.article.status !== "published" ||
        row.article.moderationStatus !== "visible")
    ) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Article not found");
    }

    // Fetch requester interaction state in parallel only after confirming visibility.
    const [
      reactionsByArticleId,
      savedArticleIds,
      followedAuthorIds,
      mentionsByArticleId,
    ] = await Promise.all([
      this.getReactionsByArticleIds([row.article.id], requesterId),
      this.getSavedArticleIds([row.article.id], requesterId),
      this.getFollowedAuthorIds([row.article.authorId], requesterId),
      this.getMentionsByArticles([
        { id: row.article.id, contentDocument: row.article.contentDocument },
      ]),
    ]);

    const { coverImageUrl, coverImageAltText, coverImageCredit, ...article } =
      row.article;

    // Cloudinary publicId is intentionally excluded from public responses.
    const coverImage = coverImageUrl
      ? {
          url: coverImageUrl,
          altText: coverImageAltText,
          credit: coverImageCredit,
        }
      : null;

    const myReaction = reactionsByArticleId.get(article.id) ?? null;

    return {
      ...article,
      coverImage,
      mentions: mentionsByArticleId.get(article.id) ?? [],
      myReaction,
      isLikedByMe: myReaction === "like",
      isSavedByMe: savedArticleIds.has(article.id),
      author: maskPublicAuthorWithFollow(
        row.author,
        row.authorStatus,
        followedAuthorIds.has(article.authorId),
      ),
    };
  }

  /**
   * Retrieve an Article using its public slug (GET /articles/:slug).
   */
  public async getArticleBySlug(slug: string, requesterId?: string) {
    if (!slug.trim() || slug.length > 250) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid Article slug");
    }

    return this.getArticleByCondition(eq(articles.slug, slug), requesterId);
  }

  /**
   * Retrieve an Article using its UUID (GET /articles/id/:id).
   */
  public async getArticleById(articleId: string, requesterId?: string) {
    if (!UUID_REGEX.test(articleId)) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid Article ID");
    }

    return this.getArticleByCondition(eq(articles.id, articleId), requesterId);
  }

  /**
   * Retrieve a paginated public feed of published Articles (GET /articles).
   *
   * Supports:
   * - Unauthenticated and authenticated callers (optionalAuthenticate).
   * - Keyset cursor pagination on (publishDate DESC, id DESC).
   * - Optional authorIdFilter.
   * - Optional tagFilter backed by PostgreSQL GIN index articles_tags_gin_idx.
   * - Batch-hydrated myReaction, isLikedByMe, isSavedByMe, and author.isFollowingByMe.
   */
  public async getArticles(
    limit: number,
    cursor?: string,
    requesterId?: string,
    authorIdFilter?: string,
    tagFilter?: string,
  ) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article limit must be an integer between 1 and 50",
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
      id: articles.id,
      title: articles.title,
      slug: articles.slug,
      subtitle: articles.subtitle,
      contentDocument: articles.contentDocument,
      excerpt: articles.excerpt,
      tags: articles.tags,
      readTime: articles.readTime,

      coverImageUrl: articles.coverImageUrl,
      coverImageAltText: articles.coverImageAltText,
      coverImageCredit: articles.coverImageCredit,

      authorId: contentItems.authorId,
      status: contentItems.status,
      publishDate: contentItems.publishDate,
      viewCount: contentItems.viewCount,
      reactionCount: contentItems.reactionCount,
      commentCount: contentItems.commentCount,
      shareCount: contentItems.shareCount,
      version: contentItems.version,
      createdAt: contentItems.createdAt,
      updatedAt: contentItems.updatedAt,

      // Preserve PostgreSQL microseconds for deterministic keyset pagination.
      cursorPublishDate: sql<string>`
        to_char(
          ${contentItems.publishDate} AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
        )
      `,

      authorUsername: users.username,
      authorFullname: users.fullname,
      authorProfileImage: users.profileImageUrl,
      authorStatus: users.status,
    };

    const conditions: SQL<unknown>[] = [
      eq(contentItems.contentType, "article"),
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
      // Uses PostgreSQL GIN index articles_tags_gin_idx (USING gin (tags)).
      conditions.push(sql`${articles.tags} @> ARRAY[${normalizedTag}]::text[]`);
    }

    const result = await db
      .select(selectFields)
      .from(contentItems)
      .innerJoin(articles, eq(articles.id, contentItems.id))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .where(and(...conditions))
      .orderBy(desc(contentItems.publishDate), desc(contentItems.id))
      .limit(limit + 1);

    const hasMore = result.length > limit;
    const pageResults = result.slice(0, limit);

    const articleIds = pageResults.map((article) => article.id);
    const authorIds = pageResults.map((article) => article.authorId);

    const [
      reactionsByArticleId,
      savedArticleIds,
      followedAuthorIds,
      mentionsByArticleId,
    ] = await Promise.all([
      this.getReactionsByArticleIds(articleIds, requesterId),
      this.getSavedArticleIds(articleIds, requesterId),
      this.getFollowedAuthorIds(authorIds, requesterId),
      this.getMentionsByArticles(pageResults),
    ]);

    let nextCursor: string | null = null;

    if (hasMore && pageResults.length > 0) {
      const lastArticle = pageResults[pageResults.length - 1];

      nextCursor = encodeCursor({
        publishDate: lastArticle.cursorPublishDate,
        id: lastArticle.id,
      });
    }

    const formattedArticles = pageResults.map((row) => {
      const {
        cursorPublishDate,
        coverImageUrl,
        coverImageAltText,
        coverImageCredit,
        authorUsername,
        authorFullname,
        authorProfileImage,
        authorStatus,
        ...article
      } = row;

      void cursorPublishDate;

      const myReaction = reactionsByArticleId.get(article.id) ?? null;

      return {
        ...article,

        coverImage: coverImageUrl
          ? {
              url: coverImageUrl,
              altText: coverImageAltText,
              credit: coverImageCredit,
            }
          : null,

        mentions: mentionsByArticleId.get(article.id) ?? [],
        myReaction,
        isLikedByMe: myReaction === "like",
        isSavedByMe: savedArticleIds.has(article.id),

        author: maskPublicAuthorWithFollow(
          {
            id: article.authorId,
            username: authorUsername,
            fullname: authorFullname,
            profileImageUrl: authorProfileImage,
          },
          authorStatus,
          followedAuthorIds.has(article.authorId),
        ),
      };
    });

    return {
      articles: formattedArticles,
      nextCursor,
    };
  }

  /**
   * Retrieve a paginated list of Articles authored by the authenticated user
   * (GET /api/v1/articles/me), including drafts, scheduled Articles, and
   * published Articles.
   *
   * Ordered by (updatedAt DESC, id DESC) and backed by
   * content_items_author_type_status_updated_idx.
   */
  public async getMyArticles(
    authorId: string,
    limit: number,
    statusFilter?: ArticleStatusFilter,
    cursor?: string,
  ) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article limit must be an integer between 1 and 50",
      );
    }

    const decodedCursor = cursor ? decodeMyArticleCursor(cursor) : undefined;

    const conditions: SQL<unknown>[] = [
      eq(contentItems.contentType, "article"),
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
        id: articles.id,
        title: articles.title,
        slug: articles.slug,
        subtitle: articles.subtitle,
        contentDocument: articles.contentDocument,
        excerpt: articles.excerpt,
        tags: articles.tags,
        readTime: articles.readTime,

        coverImageUrl: articles.coverImageUrl,
        coverImageAltText: articles.coverImageAltText,
        coverImageCredit: articles.coverImageCredit,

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
        authorFullname: users.fullname,
        authorProfileImage: users.profileImageUrl,
      })
      .from(contentItems)
      .innerJoin(articles, eq(articles.id, contentItems.id))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .where(and(...conditions))
      .orderBy(desc(contentItems.updatedAt), desc(contentItems.id))
      .limit(limit + 1);

    const hasMore = result.length > limit;
    const pageResults = result.slice(0, limit);
    const articleIds = pageResults.map((article) => article.id);

    const [reactionsByArticleId, savedArticleIds, mentionsByArticleId] =
      await Promise.all([
        this.getReactionsByArticleIds(articleIds, authorId),
        this.getSavedArticleIds(articleIds, authorId),
        this.getMentionsByArticles(pageResults),
      ]);

    let nextCursor: string | null = null;

    if (hasMore && pageResults.length > 0) {
      const lastArticle = pageResults[pageResults.length - 1];

      nextCursor = encodeMyArticleCursor({
        updatedAt: lastArticle.cursorUpdatedAt,
        id: lastArticle.id,
      });
    }

    const formattedArticles = pageResults.map((row) => {
      const {
        cursorUpdatedAt,
        coverImageUrl,
        coverImageAltText,
        coverImageCredit,
        authorUsername,
        authorFullname,
        authorProfileImage,
        ...article
      } = row;

      void cursorUpdatedAt;

      const myReaction = reactionsByArticleId.get(article.id) ?? null;

      return {
        ...article,

        coverImage: coverImageUrl
          ? {
              url: coverImageUrl,
              altText: coverImageAltText,
              credit: coverImageCredit,
            }
          : null,

        mentions: mentionsByArticleId.get(article.id) ?? [],
        myReaction,
        isLikedByMe: myReaction === "like",
        isSavedByMe: savedArticleIds.has(article.id),

        author: {
          id: article.authorId,
          username: authorUsername,
          fullname: authorFullname,
          profileImageUrl: authorProfileImage,
          isSuspended: false,
          isFollowingByMe: false,
        },
      };
    });

    return {
      articles: formattedArticles,
      nextCursor,
    };
  }

  /**
   * Aggregate the most frequently used tags across published Articles and Posts
   * (GET /api/v1/articles/tags/popular).
   *
   * Preserves exact stored tag strings so clicking a tag pill on the Writespace
   * Desk matches PostgreSQL GIN containment (?tag=) accurately.
   */
  public async getPopularTags(limit = 15): Promise<PopularTag[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Tag limit must be an integer between 1 and 30",
      );
    }

    const result = await db.execute(sql`
      SELECT tag, COUNT(*)::int AS count
      FROM (
        SELECT UNNEST(${articles.tags}) AS tag
        FROM ${articles}
        INNER JOIN ${contentItems} ON ${contentItems.id} = ${articles.id}
        WHERE ${contentItems.contentType} = 'article'
          AND ${contentItems.status} = 'published'
          AND ${contentItems.moderationStatus} = 'visible'
        UNION ALL
        SELECT UNNEST(${posts.tags}) AS tag
        FROM ${posts}
        INNER JOIN ${contentItems} ON ${contentItems.id} = ${posts.id}
        WHERE ${contentItems.contentType} = 'post'
          AND ${contentItems.status} = 'published'
          AND ${contentItems.moderationStatus} = 'visible'
      ) AS all_tags
      WHERE BTRIM(tag) <> ''
      GROUP BY tag
      ORDER BY count DESC, tag ASC
      LIMIT ${limit}
    `);

    return result.rows
      .map((row) => ({
        tag: typeof row.tag === "string" ? row.tag : "",
        count:
          typeof row.count === "number" ? row.count : Number(row.count ?? 0),
      }))
      .filter((item) => item.tag.length > 0);
  }
}

export const articleQueryService = new ArticleQueryService();
