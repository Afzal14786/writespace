import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import env from "@config/env";
import { eventPublisherService } from "@modules/notification/services/event-publisher.service";

import { db, type DatabaseTransaction } from "../../../db";

import {
  articleMedia,
  articles,
  contentItems,
  contentMentions,
  users,
} from "@db/schema";

import type { ContentDocument } from "@db/schema/content-document";

import type { CreateArticleInput } from "../dtos/create-article.dto";
import type { UpdateArticleInput } from "../dtos/update-article.dto";

import {
  ArticleStatus,
  type ArticleCoverImage,
} from "../interfaces/article.interface";

import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

import logger from "@config/logger";

import {
  calculateArticleReadTime,
  collectArticleInlineImagePublicIds,
  collectArticleMentionedUserIds,
  generateArticleExcerpt,
  hasPublishableArticleContent,
} from "../domain/article-content";

import {
  assertValidTransition,
  toArticleStatus,
} from "../domain/article-lifecycle";

import { generateArticleSlugCandidate } from "../domain/article-slug";

import { articleMediaService } from "./article-media.service";

import { addMediaCleanupJob } from "@shared/queues/media.queue";

/**
 * Article content must contain at least some publishable content
 * (text, code, table, or inline image) before it can be published or scheduled.
 *
 * Empty drafts are permitted so authors can create an Article
 * and continue writing later.
 */
export interface CreateArticleData extends CreateArticleInput {
  coverImage?: ArticleCoverImage;
}

/**
 * Additional fields populated by the upload layer during updates.
 */
export interface UpdateArticleData extends UpdateArticleInput {
  coverImage?: ArticleCoverImage;
}

/**
 * Returned to the Plate.js editor after uploading an inline Article image
 * via `POST /api/v1/articles/media/upload`.
 */
export interface UploadedArticleInlineMedia {
  id: string;
  url: string;
  publicId: string;
  createdAt: Date;
}

interface LifecycleState {
  status: ArticleStatus;
  scheduledAt: Date | null;
  publishDate: Date | null;
}

class ArticleCommandService {
  /**
   * Ensure an uploaded cover image belongs to the authenticated
   * user's Cloudinary upload directory (`uploads/users/<userId>/`).
   */
  private assertCoverImageOwnedByUser(
    coverImage: ArticleCoverImage | undefined,
    userId: string,
  ): void {
    if (!coverImage) {
      return;
    }

    const userFolderPrefix = `uploads/users/${userId}/`;

    if (!coverImage.publicId.startsWith(userFolderPrefix)) {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        "You cannot attach a cover image that does not belong to your account",
      );
    }
  }

  /**
   * Ensure every inline `image` block's Cloudinary `publicId` belongs to the
   * authenticated author's upload folder (`uploads/users/<userId>/`).
   */
  private assertInlineImagesOwnedByUser(
    publicIds: string[],
    userId: string,
  ): void {
    if (publicIds.length === 0) {
      return;
    }

    const userFolderPrefix = `uploads/users/${userId}/`;

    for (const publicId of publicIds) {
      if (!publicId.startsWith(userFolderPrefix)) {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "You cannot embed an inline image that does not belong to your account",
        );
      }
    }
  }

  /**
   * Register a newly uploaded inline Article image in `article_media`.
   *
   * Called by `POST /api/v1/articles/media/upload` while the author is drafting
   * in the Plate.js editor. The row starts with `article_id = NULL` and is
   * linked when the Article is created or updated.
   *
   * If validation or the database insert fails, the uploaded Cloudinary asset
   * is enqueued for cleanup so it never leaks.
   */
  public async registerInlineImage(
    userId: string,
    url: string,
    publicId: string,
  ): Promise<UploadedArticleInlineMedia> {
    const normalizedUrl = url.trim();
    const normalizedPublicId = publicId.trim();

    try {
      // Reuse cover-image URL/publicId validation rules for inline uploads.
      articleMediaService.createCoverImage(normalizedUrl, normalizedPublicId);

      // Verify Cloudinary placed the asset inside the caller's folder.
      this.assertInlineImagesOwnedByUser([normalizedPublicId], userId);

      const [createdMedia] = await db
        .insert(articleMedia)
        .values({
          userId,
          articleId: null,
          url: normalizedUrl,
          publicId: normalizedPublicId,
        })
        .returning({
          id: articleMedia.id,
          url: articleMedia.url,
          publicId: articleMedia.publicId,
          createdAt: articleMedia.createdAt,
        });

      if (!createdMedia) {
        throw new AppError(
          HTTP_STATUS.INTERNAL_SERVER_ERROR,
          "Failed to register uploaded Article inline image",
        );
      }

      return createdMedia;
    } catch (error) {
      if (normalizedPublicId) {
        await this.enqueueMediaCleanup("failed-inline-upload", [
          normalizedPublicId,
        ]);
      }

      throw error;
    }
  }

  /**
   * Verify that every newly embedded inline `image` block references a tracked
   * `article_media` row owned by `authorId` that is either unattached or
   * already linked to `targetArticleId`, then bind those rows to `targetArticleId`.
   *
   * Preventing one `article_media` asset from being attached to two different
   * Articles ensures that deleting one Article can never destroy an image still
   * displayed in another Article.
   */
  private async attachInlineMediaInTransaction(
    transaction: DatabaseTransaction,
    authorId: string,
    targetArticleId: string,
    publicIds: string[],
  ): Promise<void> {
    if (publicIds.length === 0) {
      return;
    }

    const availableRows = await transaction
      .select({
        id: articleMedia.id,
        publicId: articleMedia.publicId,
      })
      .from(articleMedia)
      .where(
        and(
          eq(articleMedia.userId, authorId),
          inArray(articleMedia.publicId, publicIds),
          or(
            isNull(articleMedia.articleId),
            eq(articleMedia.articleId, targetArticleId),
          ),
        ),
      );

    if (availableRows.length !== publicIds.length) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "One or more inline images were not found, do not belong to your account, or are already attached to another Article",
      );
    }

    await transaction
      .update(articleMedia)
      .set({
        articleId: targetArticleId,
      })
      .where(
        and(
          eq(articleMedia.userId, authorId),
          inArray(articleMedia.publicId, publicIds),
          isNull(articleMedia.articleId),
        ),
      );
  }

  /**
   * Record one mention event for each eligible mentioned user.
   *
   * Events are written through the caller's transaction so they cannot
   * survive if the associated Article or mention records roll back.
   */
  private async recordMentionCreatedEvents(
    transaction: DatabaseTransaction,
    contentItemId: string,
    authorId: string,
    mentionedUserIds: string[],
  ): Promise<void> {
    if (!env.OUTBOX_PROCESSING_ENABLED || mentionedUserIds.length === 0) {
      return;
    }

    for (const mentionedUserId of mentionedUserIds) {
      await eventPublisherService.recordInTransaction(transaction, {
        eventName: "mention.created",
        eventVersion: 1,
        producer: "articles.commands",

        aggregate: {
          type: "content_item",
          id: contentItemId,
        },

        actorId: authorId,

        payload: {
          contentItemId,
          mentionedUserId,
        },
      });
    }
  }

  /**
   * Ensure an Article contains actual publishable content before it is
   * scheduled or published.
   *
   * Allows text, code, tables, or inline images; rejects empty or divider-only
   * documents. Empty drafts remain permitted while `status = 'draft'`.
   */
  private assertPublishableContent(document: ContentDocument): void {
    if (!hasPublishableArticleContent(document)) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "An Article must contain content before it can be scheduled or published",
      );
    }
  }

  /**
   * Validate lifecycle timestamps and resolve the resulting state.
   *
   * When updating an existing scheduled Article, an omitted `scheduledAt`
   * retains the existing schedule.
   *
   * Publishing records the actual publication time. Returning an Article
   * to draft clears both scheduling and publication timestamps.
   */
  private resolveLifecycleState(
    status: ArticleStatus,
    scheduledAtInput: string | null | undefined,
    currentState?: LifecycleState,
  ): LifecycleState {
    const now = new Date();

    if (status === ArticleStatus.SCHEDULED) {
      let scheduledAt: Date | null;

      if (scheduledAtInput === undefined) {
        scheduledAt = currentState?.scheduledAt ?? null;
      } else if (scheduledAtInput === null) {
        scheduledAt = null;
      } else {
        scheduledAt = new Date(scheduledAtInput);
      }

      if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "A valid scheduledAt value is required for a scheduled Article",
        );
      }

      if (scheduledAt <= now) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "scheduledAt must be in the future",
        );
      }

      return {
        status,
        scheduledAt,
        publishDate: null,
      };
    }

    if (scheduledAtInput != null) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "scheduledAt can only be provided for a scheduled Article",
      );
    }

    if (status === ArticleStatus.PUBLISHED) {
      return {
        status,
        scheduledAt: null,

        // Preserve the original publication date when editing an
        // Article that is already published.
        publishDate:
          currentState?.status === ArticleStatus.PUBLISHED &&
          currentState.publishDate
            ? currentState.publishDate
            : now,
      };
    }

    return {
      status: ArticleStatus.DRAFT,
      scheduledAt: null,
      publishDate: null,
    };
  }

  /**
   * Check whether a slug is already being used by another Article.
   *
   * The database unique constraint remains the final protection against
   * concurrent requests attempting to create the same custom slug.
   */
  private async assertSlugAvailable(
    executor: Pick<typeof db, "select">,
    slug: string,
    currentArticleId?: string,
  ): Promise<void> {
    const conditions = [eq(articles.slug, slug)];

    if (currentArticleId) {
      // An Article may retain its own existing slug.
      conditions.push(sql`${articles.id} <> ${currentArticleId}`);
    }

    const [existingArticle] = await executor
      .select({
        id: articles.id,
      })
      .from(articles)
      .where(and(...conditions))
      .limit(1);

    if (existingArticle) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        "An Article with this slug already exists",
      );
    }
  }

  /**
   * Check whether a database error represents a unique-constraint violation.
   *
   * Used to translate a race condition on the unique slug index into a
   * meaningful `409 Conflict` API response.
   */
  private isUniqueConstraintViolation(error: unknown): boolean {
    if (typeof error !== "object" || error === null || !("code" in error)) {
      return false;
    }

    return error.code === "23505";
  }

  /**
   * Queue cleanup for Cloudinary assets that are no longer referenced
   * by a committed Article record.
   *
   * Database transactions must commit before this method is called.
   */
  private async enqueueMediaCleanup(
    articleId: string,
    publicIds: string[],
  ): Promise<void> {
    const uniquePublicIds = [
      ...new Set(
        publicIds.filter(
          (publicId) =>
            typeof publicId === "string" && publicId.trim().length > 0,
        ),
      ),
    ];

    if (uniquePublicIds.length === 0) {
      return;
    }

    try {
      await addMediaCleanupJob(uniquePublicIds);
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(
        `Failed to enqueue Cloudinary cleanup for Article ${articleId}`,
        {
          error: err,
          publicIds: uniquePublicIds,
        },
      );
    }
  }

  /**
   * Create a new Article.
   *
   * The parent `content_items` record must be inserted before `articles`
   * because `articles.id` references `content_items.id`. Any inline images
   * referenced in `contentDocument` are verified and linked in `article_media`
   * within the same transaction.
   */
  public async createArticle(
    authorId: string,
    data: CreateArticleData,
  ): Promise<string> {
    const {
      title,
      subtitle,
      contentDocument,
      excerpt,
      tags,
      status,
      scheduledAt,
      slug: requestedSlug,
    } = data;

    try {
      /*
       * 1. Validate content, cover image ownership, and inline image ownership.
       */
      this.assertCoverImageOwnedByUser(data.coverImage, authorId);

      const inlineImagePublicIds =
        collectArticleInlineImagePublicIds(contentDocument);
      this.assertInlineImagesOwnedByUser(inlineImagePublicIds, authorId);

      const nextStatus = toArticleStatus(status ?? ArticleStatus.DRAFT);

      if (
        nextStatus === ArticleStatus.PUBLISHED ||
        nextStatus === ArticleStatus.SCHEDULED
      ) {
        this.assertPublishableContent(contentDocument);
      }

      /*
       * 2. Resolve the Article lifecycle.
       */
      const lifecycle = this.resolveLifecycleState(nextStatus, scheduledAt);

      /*
       * 3. Generate the slug if the client did not supply one.
       *
       * A generated slug contains a UUID suffix.
       */
      const slug = requestedSlug ?? generateArticleSlugCandidate(title);

      /*
       * 4. Prepare derived Article information.
       */
      const generatedExcerpt = generateArticleExcerpt(contentDocument);

      const finalExcerpt =
        excerpt !== undefined ? excerpt : generatedExcerpt || null;

      const readTime = calculateArticleReadTime(contentDocument);

      const mentionedUserIds = collectArticleMentionedUserIds(contentDocument);

      const coverImageDbState = articleMediaService.toDatabase({
        coverImage: data.coverImage ?? null,
      });

      /*
       * 5. Persist the parent, Article, inline media links, mentions, and
       *    profile count atomically within one transaction.
       */
      const articleId = await db.transaction(async (tx) => {
        // Validate the requested URL slug before attempting insertion.
        await this.assertSlugAvailable(tx, slug);

        // Every mention must reference a registered user.
        if (mentionedUserIds.length > 0) {
          const existingUsers = await tx
            .select({
              id: users.id,
            })
            .from(users)
            .where(inArray(users.id, mentionedUserIds));

          if (existingUsers.length !== mentionedUserIds.length) {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              "One or more mentioned users do not exist",
            );
          }
        }

        const [createdContentItem] = await tx
          .insert(contentItems)
          .values({
            contentType: "article",
            authorId,
            status: lifecycle.status,
            scheduledAt: lifecycle.scheduledAt,
            publishDate: lifecycle.publishDate,
          })
          .returning({
            id: contentItems.id,
          });

        if (!createdContentItem) {
          throw new AppError(
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            "Failed to create Article content item",
          );
        }

        const createdArticleId = createdContentItem.id;

        await tx.insert(articles).values({
          id: createdArticleId,
          title,
          slug,
          subtitle: subtitle ?? null,
          contentDocument,
          excerpt: finalExcerpt,
          tags: tags ?? [],
          readTime,

          ...coverImageDbState,
        });

        // Verify ownership & attach all inline images referenced by the document.
        await this.attachInlineMediaInTransaction(
          tx,
          authorId,
          createdArticleId,
          inlineImagePublicIds,
        );

        // Store unique mentioned users for lookup and notification creation.
        if (mentionedUserIds.length > 0) {
          await tx.insert(contentMentions).values(
            mentionedUserIds.map((mentionedUserId) => ({
              contentItemId: createdArticleId,
              mentionedUserId,
            })),
          );
        }

        // Only initially published Articles notify their mentioned users.
        // Draft and scheduled Articles notify mentions when they are published.
        if (lifecycle.status === ArticleStatus.PUBLISHED) {
          await this.recordMentionCreatedEvents(
            tx,
            createdArticleId,
            authorId,
            mentionedUserIds,
          );
        }

        /*
         * Preserve the existing profile-counter behavior from Posts:
         * a newly created content item increments totalPosts.
         */
        await tx
          .update(users)
          .set({
            totalPosts: sql`${users.totalPosts} + 1`,
          })
          .where(eq(users.id, authorId));

        return createdArticleId;
      });

      return articleId;
    } catch (error) {
      /*
       * The cover image is uploaded in the same request before the transaction.
       * If Article creation fails, queue its removal to avoid leaving an
       * unreferenced Cloudinary asset.
       *
       * Inline images uploaded earlier via `/articles/media/upload` are
       * intentionally NOT destroyed here: they stay tracked in `article_media`
       * with `article_id = NULL` so the writer can fix a slug/validation error
       * and retry saving without re-uploading every image.
       */
      if (data.coverImage?.publicId) {
        await this.enqueueMediaCleanup("failed-article-create", [
          data.coverImage.publicId,
        ]);
      }

      if (this.isUniqueConstraintViolation(error)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "An Article with this slug already exists",
        );
      }

      throw error;
    }
  }

  /**
   * Update an existing Article.
   *
   * Partial updates are supported. Omitted fields retain their current values.
   * The parent `content_items.version` is used for optimistic concurrency so
   * simultaneous edits cannot silently overwrite each other.
   *
   * When `contentDocument` changes, newly embedded inline images are verified
   * and attached in `article_media`, while removed inline images are detached
   * and queued for Cloudinary cleanup after transaction commit.
   */
  public async updateArticle(
    articleId: string,
    userId: string,
    data: UpdateArticleData,
  ): Promise<string> {
    try {
      const result = await db.transaction(async (tx) => {
        /*
         * 1. Load the shared content record and Article-specific record.
         */
        const [record] = await tx
          .select({
            contentItem: contentItems,
            article: articles,
          })
          .from(contentItems)
          .innerJoin(articles, eq(articles.id, contentItems.id))
          .where(
            and(
              eq(contentItems.id, articleId),
              eq(contentItems.contentType, "article"),
            ),
          )
          .limit(1);

        if (!record) {
          throw new AppError(HTTP_STATUS.NOT_FOUND, "Article not found");
        }

        const { contentItem, article } = record;

        /*
         * 2. Verify ownership.
         */
        if (contentItem.authorId !== userId) {
          throw new AppError(
            HTTP_STATUS.FORBIDDEN,
            "You are not authorized to edit this Article",
          );
        }

        /*
         * 3. Resolve and validate the lifecycle transition.
         */
        const currentStatus = toArticleStatus(contentItem.status);

        const nextStatus =
          data.status === undefined
            ? currentStatus
            : toArticleStatus(data.status);

        assertValidTransition(currentStatus, nextStatus);

        const currentLifecycle: LifecycleState = {
          status: currentStatus,
          scheduledAt: contentItem.scheduledAt,
          publishDate: contentItem.publishDate,
        };

        const nextLifecycle = this.resolveLifecycleState(
          nextStatus,
          data.scheduledAt,
          currentLifecycle,
        );

        /*
         * 4. Resolve the next content document and inline image diff.
         */
        const nextContentDocument =
          data.contentDocument ?? article.contentDocument;

        const contentDocumentChanged =
          data.contentDocument !== undefined &&
          JSON.stringify(data.contentDocument) !==
            JSON.stringify(article.contentDocument);

        if (
          nextStatus === ArticleStatus.PUBLISHED ||
          nextStatus === ArticleStatus.SCHEDULED
        ) {
          this.assertPublishableContent(nextContentDocument);
        }

        let addedInlinePublicIds: string[] = [];
        let removedInlinePublicIds: string[] = [];

        if (contentDocumentChanged) {
          const previousInlineSet = new Set(
            collectArticleInlineImagePublicIds(article.contentDocument),
          );
          const nextInlinePublicIds =
            collectArticleInlineImagePublicIds(nextContentDocument);
          const nextInlineSet = new Set(nextInlinePublicIds);

          // Verify every inline image referenced in the updated document is owned by userId.
          this.assertInlineImagesOwnedByUser(nextInlinePublicIds, userId);

          addedInlinePublicIds = nextInlinePublicIds.filter(
            (publicId) => !previousInlineSet.has(publicId),
          );
          removedInlinePublicIds = [...previousInlineSet].filter(
            (publicId) => !nextInlineSet.has(publicId),
          );
        }

        /*
         * 5. Resolve Article slug changes.
         *
         * Changing the title alone does not alter the existing slug.
         * Explicit slug changes are allowed for drafts and scheduled Articles.
         * Published Article slugs stay immutable until URL redirects exist.
         */
        let nextSlug = article.slug;

        if (data.slug !== undefined && data.slug !== article.slug) {
          if (currentStatus === ArticleStatus.PUBLISHED) {
            throw new AppError(
              HTTP_STATUS.BAD_REQUEST,
              "Published Article slugs cannot be changed until URL redirects are supported",
            );
          }

          await this.assertSlugAvailable(tx, data.slug, articleId);

          nextSlug = data.slug;
        }

        /*
         * 6. Resolve the next cover-image state.
         */
        const previousCoverImage = articleMediaService.fromDatabase(
          article.coverImageUrl,
          article.coverImagePublicId,
          article.coverImageAltText,
          article.coverImageCredit,
        ).coverImage;

        if (data.removeCoverImage && data.coverImage) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            "A cover image cannot be uploaded and removed in the same update",
          );
        }

        this.assertCoverImageOwnedByUser(data.coverImage, userId);

        let nextCoverImage: ArticleCoverImage | null = previousCoverImage;

        if (data.removeCoverImage === true) {
          nextCoverImage = null;
        } else if (data.coverImage) {
          // A replacement image gets its own metadata. Do not silently
          // inherit the previous image's alt text or attribution.
          nextCoverImage = articleMediaService.createCoverImage(
            data.coverImage.url,
            data.coverImage.publicId,
            data.coverImageAltText ?? data.coverImage.altText ?? null,
            data.coverImageCredit ?? data.coverImage.credit ?? null,
          );
        } else if (previousCoverImage) {
          // Metadata can be updated without replacing the actual asset.
          nextCoverImage = {
            ...previousCoverImage,

            altText:
              data.coverImageAltText !== undefined
                ? data.coverImageAltText
                : previousCoverImage.altText,

            credit:
              data.coverImageCredit !== undefined
                ? data.coverImageCredit
                : previousCoverImage.credit,
          };
        } else if (
          data.coverImageAltText !== undefined ||
          data.coverImageCredit !== undefined
        ) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            "Cover image metadata cannot be updated without a cover image",
          );
        }

        const coverImageDiff = articleMediaService.diff(
          previousCoverImage,
          nextCoverImage,
        );

        /*
         * 7. Resolve excerpt and reading time.
         */
        let nextExcerpt = article.excerpt;

        if (data.excerpt !== undefined) {
          // Explicit null or text takes precedence over automatic generation.
          nextExcerpt = data.excerpt;
        } else if (contentDocumentChanged) {
          // Regenerate the excerpt if content changes and the caller
          // did not provide an explicit replacement excerpt.
          nextExcerpt = generateArticleExcerpt(nextContentDocument) || null;
        }

        const nextReadTime = contentDocumentChanged
          ? calculateArticleReadTime(nextContentDocument)
          : article.readTime;

        /*
         * 8. Resolve the next Article-specific fields.
         */
        const nextTitle = data.title ?? article.title;
        const nextSubtitle =
          data.subtitle !== undefined ? data.subtitle : article.subtitle;

        const nextTags = data.tags ?? article.tags;

        const titleChanged = nextTitle !== article.title;
        const subtitleChanged = nextSubtitle !== article.subtitle;

        const tagsChanged =
          JSON.stringify(nextTags) !== JSON.stringify(article.tags);

        const slugChanged = nextSlug !== article.slug;
        const excerptChanged = nextExcerpt !== article.excerpt;
        const readTimeChanged = nextReadTime !== article.readTime;

        const scheduleChanged =
          nextLifecycle.scheduledAt?.getTime() !==
          currentLifecycle.scheduledAt?.getTime();

        const publishDateChanged =
          nextLifecycle.publishDate?.getTime() !==
          currentLifecycle.publishDate?.getTime();

        const statusChanged = nextLifecycle.status !== currentStatus;

        /*
         * Nothing changed: avoid unnecessarily incrementing the version.
         */
        const hasChanges =
          titleChanged ||
          subtitleChanged ||
          tagsChanged ||
          slugChanged ||
          excerptChanged ||
          readTimeChanged ||
          contentDocumentChanged ||
          coverImageDiff.changed ||
          statusChanged ||
          scheduleChanged ||
          publishDateChanged;

        if (!hasChanges) {
          return {
            cleanupPublicIds: [] as string[],
          };
        }

        /*
         * 9. Validate new mentions before writing any changes.
         */
        let nextMentionedUserIds: string[] | undefined;

        if (contentDocumentChanged) {
          nextMentionedUserIds =
            collectArticleMentionedUserIds(nextContentDocument);

          if (nextMentionedUserIds.length > 0) {
            const existingUsers = await tx
              .select({
                id: users.id,
              })
              .from(users)
              .where(inArray(users.id, nextMentionedUserIds));

            if (existingUsers.length !== nextMentionedUserIds.length) {
              throw new AppError(
                HTTP_STATUS.BAD_REQUEST,
                "One or more mentioned users do not exist",
              );
            }
          }
        }

        /*
         * 10. Update the shared content item first.
         *
         * This version check is the concurrency guard for the entire Article
         * update. If another update has already committed, this transaction
         * rolls back cleanly with `409 Conflict`.
         */
        const [updatedContentItem] = await tx
          .update(contentItems)
          .set({
            status: nextLifecycle.status,
            scheduledAt: nextLifecycle.scheduledAt,
            publishDate: nextLifecycle.publishDate,
            version: sql`${contentItems.version} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(contentItems.id, articleId),
              eq(contentItems.version, contentItem.version),
            ),
          )
          .returning({
            id: contentItems.id,
          });

        if (!updatedContentItem) {
          throw new AppError(
            HTTP_STATUS.CONFLICT,
            "Article was modified by another request. Please refresh and try again.",
          );
        }

        /*
         * 11. Update Article-specific columns.
         */
        const articleUpdates: Partial<typeof articles.$inferInsert> = {};

        if (titleChanged) {
          articleUpdates.title = nextTitle;
        }

        if (subtitleChanged) {
          articleUpdates.subtitle = nextSubtitle;
        }

        if (slugChanged) {
          articleUpdates.slug = nextSlug;
        }

        if (contentDocumentChanged) {
          articleUpdates.contentDocument = nextContentDocument;
        }

        if (excerptChanged) {
          articleUpdates.excerpt = nextExcerpt;
        }

        if (tagsChanged) {
          articleUpdates.tags = nextTags;
        }

        if (readTimeChanged) {
          articleUpdates.readTime = nextReadTime;
        }

        if (coverImageDiff.changed) {
          const coverImageDbState = articleMediaService.toDatabase({
            coverImage: nextCoverImage,
          });

          Object.assign(articleUpdates, coverImageDbState);
        }

        if (Object.keys(articleUpdates).length > 0) {
          await tx
            .update(articles)
            .set(articleUpdates)
            .where(eq(articles.id, articleId));
        }

        /*
         * 12. Synchronize `article_media` rows for inline images when the
         *     document changed.
         */
        if (addedInlinePublicIds.length > 0) {
          await this.attachInlineMediaInTransaction(
            tx,
            userId,
            articleId,
            addedInlinePublicIds,
          );
        }

        if (removedInlinePublicIds.length > 0) {
          await tx
            .delete(articleMedia)
            .where(
              and(
                eq(articleMedia.articleId, articleId),
                inArray(articleMedia.publicId, removedInlinePublicIds),
              ),
            );
        }

        /*
         * 13. Synchronize mention lookup rows when the document changes.
         */
        if (nextMentionedUserIds !== undefined) {
          await tx
            .delete(contentMentions)
            .where(eq(contentMentions.contentItemId, articleId));

          if (nextMentionedUserIds.length > 0) {
            await tx.insert(contentMentions).values(
              nextMentionedUserIds.map((mentionedUserId) => ({
                contentItemId: articleId,
                mentionedUserId,
              })),
            );
          }
        }

        /*
         * Determine which mentions have become eligible for notification.
         *
         * Publishing a previously unpublished Article notifies every current
         * mention. Editing an already-published Article only notifies users
         * newly introduced in the updated document.
         */
        let mentionUserIdsToNotify: string[] = [];

        if (nextLifecycle.status === ArticleStatus.PUBLISHED) {
          if (currentStatus !== ArticleStatus.PUBLISHED) {
            // First publication: all current mentions become eligible.
            mentionUserIdsToNotify =
              nextMentionedUserIds ??
              collectArticleMentionedUserIds(article.contentDocument);
          } else if (nextMentionedUserIds !== undefined) {
            // Already-published content: notify only newly added mentions.
            const previousMentionedUserIds = new Set(
              collectArticleMentionedUserIds(article.contentDocument),
            );

            mentionUserIdsToNotify = nextMentionedUserIds.filter(
              (mentionedUserId) =>
                !previousMentionedUserIds.has(mentionedUserId),
            );
          }
        }

        await this.recordMentionCreatedEvents(
          tx,
          articleId,
          userId,
          mentionUserIdsToNotify,
        );

        /*
         * 14. Collect old cover-image and removed inline-image assets.
         *
         * Cloudinary cleanup must happen only after this transaction commits.
         */
        return {
          cleanupPublicIds: [
            ...articleMediaService.getRemovedPublicIds(coverImageDiff),
            ...removedInlinePublicIds,
          ],
        };
      });

      /*
       * Database transaction committed successfully.
       * Now queue removal of replaced/removed cover and inline Cloudinary assets.
       */
      await this.enqueueMediaCleanup(articleId, result.cleanupPublicIds);

      return articleId;
    } catch (error) {
      /*
       * A newly uploaded cover image that was not committed to the database
       * should not remain orphaned in Cloudinary.
       *
       * Compare it against the current Article cover before queueing cleanup
       * to avoid deleting an asset that is still referenced.
       */
      if (data.coverImage?.publicId) {
        try {
          const [currentArticle] = await db
            .select({
              coverImagePublicId: articles.coverImagePublicId,
            })
            .from(articles)
            .where(eq(articles.id, articleId))
            .limit(1);

          if (currentArticle?.coverImagePublicId !== data.coverImage.publicId) {
            await this.enqueueMediaCleanup(articleId, [
              data.coverImage.publicId,
            ]);
          }
        } catch (cleanupError: unknown) {
          logger.error(
            `Unable to inspect failed cover upload for Article ${articleId}`,
            {
              error: cleanupError,
              publicId: data.coverImage.publicId,
            },
          );
        }
      }

      if (this.isUniqueConstraintViolation(error)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "An Article with this slug already exists",
        );
      }

      throw error;
    }
  }

  /**
   * Permanently delete an Article.
   *
   * Deleting the parent `content_items` row cascades to:
   * - `articles`
   * - `content_mentions`
   * - `content_reactions`, `content_saves`, `content_shares`
   * - `comments` and `comment_reactions`
   *
   * Both the cover image `publicId` and all inline image `publicId`s (from
   * `contentDocument` and `article_media`) are captured before deletion, their
   * `article_media` rows are removed, and Cloudinary cleanup is queued after
   * the database transaction commits.
   */
  public async deleteArticle(articleId: string, userId: string): Promise<void> {
    const cleanupPublicIds = await db.transaction(async (tx) => {
      const [record] = await tx
        .select({
          contentItem: contentItems,
          article: articles,
        })
        .from(contentItems)
        .innerJoin(articles, eq(articles.id, contentItems.id))
        .where(
          and(
            eq(contentItems.id, articleId),
            eq(contentItems.contentType, "article"),
          ),
        )
        .limit(1);

      if (!record) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Article not found");
      }

      if (record.contentItem.authorId !== userId) {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          "You are not authorized to delete this Article",
        );
      }

      // Capture cover image + all attached inline media public IDs before deletion.
      const attachedInlineMedia = await tx
        .select({
          publicId: articleMedia.publicId,
        })
        .from(articleMedia)
        .where(eq(articleMedia.articleId, articleId));

      const publicIdsToClean: string[] = [
        ...(record.article.coverImagePublicId
          ? [record.article.coverImagePublicId]
          : []),
        ...collectArticleInlineImagePublicIds(record.article.contentDocument),
        ...attachedInlineMedia.map((media) => media.publicId),
      ];

      // Explicitly remove `article_media` rows (FK is ON DELETE SET NULL)
      // because these Cloudinary assets are about to be destroyed.
      if (attachedInlineMedia.length > 0) {
        await tx
          .delete(articleMedia)
          .where(eq(articleMedia.articleId, articleId));
      }

      // The parent deletion removes the Article and dependent records.
      await tx
        .delete(contentItems)
        .where(
          and(
            eq(contentItems.id, articleId),
            eq(contentItems.contentType, "article"),
          ),
        );

      // Keep the existing content counter consistent with Posts.
      await tx
        .update(users)
        .set({
          totalPosts: sql`GREATEST(${users.totalPosts} - 1, 0)`,
        })
        .where(eq(users.id, record.contentItem.authorId));

      return publicIdsToClean;
    });

    // Queue Cloudinary cleanup after the database commit.
    await this.enqueueMediaCleanup(articleId, cleanupPublicIds);
  }
}

export const articleCommandService = new ArticleCommandService();
