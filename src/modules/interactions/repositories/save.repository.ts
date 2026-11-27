import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import { db, type DatabaseTransaction } from "../../../db";

import {
  articles,
  contentItems,
  contentSaves,
  contentReactions,
  postMedia,
  posts,
  users,
} from "@db/schema";

import type { PostMedia } from "@db/schema";
import type { SavedPostCursor } from "../contracts/save.types";

/**
 * Generic cursor for saved content.
 *
 * Uses contentItemId because saved content can represent either a Post
 * or an Article.
 */
export interface SavedContentCursor {
  createdAt: string;
  contentItemId: string;
}

/** Lookup map used when batch-hydrating saved Post media attachments. */
type PostMediaLookup = Map<string, PostMedia[]>;

export class SaveRepository {
  /**
   * Check whether a content item exists and has a valid content subtype.
   */
  public async findContentItem(contentItemId: string) {
    const [contentItem] = await db
      .select({
        id: contentItems.id,
        contentType: contentItems.contentType,
        status: contentItems.status,
      })
      .from(contentItems)
      .where(
        and(
          eq(contentItems.id, contentItemId),
          inArray(contentItems.contentType, ["post", "article"]),
        ),
      )
      .limit(1);

    if (!contentItem) {
      return null;
    }

    if (contentItem.contentType === "post") {
      const [post] = await db
        .select({ id: posts.id })
        .from(posts)
        .where(eq(posts.id, contentItemId))
        .limit(1);

      return post ? contentItem : null;
    }

    const [article] = await db
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.id, contentItemId))
      .limit(1);

    return article ? contentItem : null;
  }

  /**
   * Legacy Post-specific existence check.
   */
  public async findPost(postId: string) {
    const [result] = await db
      .select({
        id: contentItems.id,
      })
      .from(contentItems)
      .innerJoin(posts, eq(posts.id, contentItems.id))
      .where(
        and(eq(contentItems.id, postId), eq(contentItems.contentType, "post")),
      )
      .limit(1);

    return result ?? null;
  }

  /**
   * Find an existing save relationship by (contentItemId, userId).
   */
  public async findContentItemSave(userId: string, contentItemId: string) {
    const [save] = await db
      .select({
        contentItemId: contentSaves.contentItemId,
        userId: contentSaves.userId,
        createdAt: contentSaves.createdAt,
      })
      .from(contentSaves)
      .where(
        and(
          eq(contentSaves.userId, userId),
          eq(contentSaves.contentItemId, contentItemId),
        ),
      )
      .limit(1);

    return save ?? null;
  }

  /**
   * Determine whether a user has saved a content item.
   */
  public async isContentItemSaved(
    userId: string,
    contentItemId: string,
  ): Promise<boolean> {
    const [result] = await db
      .select({
        exists: sql<boolean>`true`,
      })
      .from(contentSaves)
      .where(
        and(
          eq(contentSaves.userId, userId),
          eq(contentSaves.contentItemId, contentItemId),
        ),
      )
      .limit(1);

    return Boolean(result);
  }

  private async createContentItemSaveInTransaction(
    transaction: DatabaseTransaction,
    userId: string,
    contentItemId: string,
  ) {
    const [save] = await transaction
      .insert(contentSaves)
      .values({
        userId,
        contentItemId,
      })
      .onConflictDoNothing({
        target: [contentSaves.contentItemId, contentSaves.userId],
      })
      .returning({
        contentItemId: contentSaves.contentItemId,
        userId: contentSaves.userId,
        createdAt: contentSaves.createdAt,
      });

    return save ?? null;
  }

  /**
   * Create a save relationship for a Post or Article.
   */
  public async createContentItemSave(
    userId: string,
    contentItemId: string,
    transaction?: DatabaseTransaction,
  ) {
    if (transaction) {
      return this.createContentItemSaveInTransaction(
        transaction,
        userId,
        contentItemId,
      );
    }

    return db.transaction((tx) =>
      this.createContentItemSaveInTransaction(tx, userId, contentItemId),
    );
  }

  private async deleteContentItemSaveInTransaction(
    transaction: DatabaseTransaction,
    userId: string,
    contentItemId: string,
  ) {
    const [deleted] = await transaction
      .delete(contentSaves)
      .where(
        and(
          eq(contentSaves.userId, userId),
          eq(contentSaves.contentItemId, contentItemId),
        ),
      )
      .returning({
        contentItemId: contentSaves.contentItemId,
        userId: contentSaves.userId,
        createdAt: contentSaves.createdAt,
      });

    return deleted ?? null;
  }

  /**
   * Remove a save relationship.
   */
  public async deleteContentItemSave(
    userId: string,
    contentItemId: string,
    transaction?: DatabaseTransaction,
  ) {
    if (transaction) {
      return this.deleteContentItemSaveInTransaction(
        transaction,
        userId,
        contentItemId,
      );
    }

    return db.transaction((tx) =>
      this.deleteContentItemSaveInTransaction(tx, userId, contentItemId),
    );
  }

  /**
   * Retrieve hydrated saved Posts and Articles using stable cursor pagination.
   *
   * Joins content_items, users, posts, and articles, then batch-loads
   * post_media in a single query for any saved Posts on the page so the
   * Bookmarks page renders directly with zero N+1 requests.
   */
  public async getSavedContent(
    userId: string,
    limit: number,
    cursor?: SavedContentCursor,
  ) {
    const conditions = [
      eq(contentSaves.userId, userId),
      inArray(contentItems.contentType, ["post", "article"]),
      eq(contentItems.status, "published"),
    ];

    if (cursor) {
      conditions.push(
        sql`(
          ${contentSaves.createdAt} < ${cursor.createdAt}::timestamptz
          OR (
            ${contentSaves.createdAt} = ${cursor.createdAt}::timestamptz
            AND ${contentSaves.contentItemId} < ${cursor.contentItemId}::uuid
          )
        )`,
      );
    }

    const rows = await db
      .select({
        contentItemId: contentSaves.contentItemId,
        contentType: contentItems.contentType,
        userId: contentSaves.userId,
        createdAt: contentSaves.createdAt,

        cursorCreatedAt: sql<string>`
          to_char(
            ${contentSaves.createdAt} AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
          )
        `,

        publishDate: contentItems.publishDate,
        reactionCount: contentItems.reactionCount,
        commentCount: contentItems.commentCount,
        shareCount: contentItems.shareCount,

        authorId: users.id,
        authorUsername: users.username,
        authorFullname: users.fullname,
        authorProfileImageUrl: users.profileImageUrl,

        postContentDocument: posts.contentDocument,
        postTags: posts.tags,

        articleTitle: articles.title,
        articleSlug: articles.slug,
        articleSubtitle: articles.subtitle,
        articleExcerpt: articles.excerpt,
        articleContentDocument: articles.contentDocument,
        articleTags: articles.tags,
        articleReadTime: articles.readTime,
        articleCoverImageUrl: articles.coverImageUrl,
        articleCoverImageAltText: articles.coverImageAltText,
        articleCoverImageCredit: articles.coverImageCredit,
      })
      .from(contentSaves)
      .innerJoin(contentItems, eq(contentItems.id, contentSaves.contentItemId))
      .innerJoin(users, eq(users.id, contentItems.authorId))
      .leftJoin(posts, eq(posts.id, contentItems.id))
      .leftJoin(articles, eq(articles.id, contentItems.id))
      .where(and(...conditions))
      .orderBy(desc(contentSaves.createdAt), desc(contentSaves.contentItemId))
      .limit(limit);

    // Batch-load ordered post_media attachments for any saved Posts on this page.
    const savedContentItemIds = rows.map((row) => row.contentItemId);
    const savedPostIds = rows
      .filter((row) => row.contentType === "post")
      .map((row) => row.contentItemId);

    const mediaByPostId: PostMediaLookup = new Map();
    const reactionByItemId = new Map<
      string,
      (typeof contentReactions.$inferSelect)["reactionType"]
    >();

    const [mediaRecords, reactionRecords] = await Promise.all([
      savedPostIds.length > 0
        ? db
            .select()
            .from(postMedia)
            .where(inArray(postMedia.postId, savedPostIds))
            .orderBy(asc(postMedia.postId), asc(postMedia.position))
        : Promise.resolve([]),
      savedContentItemIds.length > 0
        ? db
            .select({
              contentItemId: contentReactions.contentItemId,
              reactionType: contentReactions.reactionType,
            })
            .from(contentReactions)
            .where(
              and(
                eq(contentReactions.userId, userId),
                inArray(contentReactions.contentItemId, savedContentItemIds),
              ),
            )
        : Promise.resolve([]),
    ]);

    for (const media of mediaRecords) {
      const existing = mediaByPostId.get(media.postId) ?? [];
      existing.push(media);
      mediaByPostId.set(media.postId, existing);
    }

    for (const reaction of reactionRecords) {
      reactionByItemId.set(reaction.contentItemId, reaction.reactionType);
    }

    return rows.map((row) => {
      const author = {
        id: row.authorId,
        username: row.authorUsername,
        fullname: row.authorFullname,
        profileImageUrl: row.authorProfileImageUrl,
      };

      const myReaction = reactionByItemId.get(row.contentItemId) ?? null;

      const base = {
        contentItemId: row.contentItemId,
        contentType: row.contentType,
        userId: row.userId,
        createdAt: row.createdAt,
        cursorCreatedAt: row.cursorCreatedAt,
        publishDate: row.publishDate,
        reactionCount: row.reactionCount,
        commentCount: row.commentCount,
        shareCount: row.shareCount,
        myReaction,
        isLikedByMe: myReaction === "like",
        isSavedByMe: true,
        author,
      };

      if (row.contentType === "article") {
        return {
          ...base,
          article: {
            id: row.contentItemId,
            title: row.articleTitle ?? "",
            slug: row.articleSlug ?? "",
            subtitle: row.articleSubtitle,
            excerpt: row.articleExcerpt,
            contentDocument: row.articleContentDocument ?? {
              version: 1,
              blocks: [],
            },
            tags: row.articleTags ?? [],
            readTime: row.articleReadTime ?? 1,
            coverImage: row.articleCoverImageUrl
              ? {
                  url: row.articleCoverImageUrl,
                  altText: row.articleCoverImageAltText,
                  credit: row.articleCoverImageCredit,
                }
              : null,
          },
          post: null,
        };
      }

      return {
        ...base,
        post: {
          id: row.contentItemId,
          contentDocument: row.postContentDocument ?? {
            version: 1,
            blocks: [],
          },
          tags: row.postTags ?? [],
          media: mediaByPostId.get(row.contentItemId) ?? [],
        },
        article: null,
      };
    });
  }

  // Backward-compatible Post methods

  /**
   * @deprecated Use findContentItemSave().
   */
  public async findSave(userId: string, postId: string) {
    const save = await this.findContentItemSave(userId, postId);

    if (!save) {
      return null;
    }

    return {
      postId: save.contentItemId,
      userId: save.userId,
      createdAt: save.createdAt,
    };
  }

  /**
   * @deprecated Use isContentItemSaved().
   */
  public async isPostSaved(userId: string, postId: string): Promise<boolean> {
    return this.isContentItemSaved(userId, postId);
  }

  /**
   * @deprecated Use createContentItemSave().
   */
  public async createSave(
    userId: string,
    postId: string,
    transaction?: DatabaseTransaction,
  ) {
    const save = await this.createContentItemSave(userId, postId, transaction);

    if (!save) {
      return null;
    }

    return {
      postId: save.contentItemId,
      userId: save.userId,
      createdAt: save.createdAt,
    };
  }

  public async deleteSave(
    userId: string,
    postId: string,
    transaction?: DatabaseTransaction,
  ) {
    const deleted = await this.deleteContentItemSave(
      userId,
      postId,
      transaction,
    );

    if (!deleted) {
      return null;
    }

    return {
      postId: deleted.contentItemId,
      userId: deleted.userId,
      createdAt: deleted.createdAt,
    };
  }

  /**
   * @deprecated Use getSavedContent().
   */
  public async getSavedPosts(
    userId: string,
    limit: number,
    cursor?: SavedPostCursor,
  ) {
    const conditions = [
      eq(contentSaves.userId, userId),
      eq(contentItems.contentType, "post"),
    ];

    if (cursor) {
      conditions.push(
        sql`(
          ${contentSaves.createdAt} < ${cursor.createdAt}::timestamptz
          OR (
            ${contentSaves.createdAt} = ${cursor.createdAt}::timestamptz
            AND ${contentSaves.contentItemId} < ${cursor.postId}::uuid
          )
        )`,
      );
    }

    return db
      .select({
        postId: contentSaves.contentItemId,
        userId: contentSaves.userId,
        createdAt: contentSaves.createdAt,

        cursorCreatedAt: sql<string>`
          to_char(
            ${contentSaves.createdAt} AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
          )
        `,
      })
      .from(contentSaves)
      .innerJoin(contentItems, eq(contentItems.id, contentSaves.contentItemId))
      .innerJoin(posts, eq(posts.id, contentItems.id))
      .where(and(...conditions))
      .orderBy(desc(contentSaves.createdAt), desc(contentSaves.contentItemId))
      .limit(limit);
  }
}

export const saveRepository = new SaveRepository();
