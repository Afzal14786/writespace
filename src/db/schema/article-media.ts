/**
 * Tracks inline images uploaded for long-form Articles (`POST /api/v1/articles/media/upload`).
 *
 * Why this table exists:
 * In the Notion-style editor, authors drag or paste images while drafting BEFORE
 * clicking Save or Publish. Storing each upload here lets us:
 * 1. Verify that a writer owns every `public_id` they embed in `articles.content_document`.
 * 2. Link uploaded assets to `article_id` when the Article is created or updated.
 * 3. Detect abandoned uploads (`article_id IS NULL` older than 24h) so a cleanup
 *    worker can enqueue them to BullMQ `media-cleanup` and avoid Cloudinary leaks.
 *
 * Note: Top-level Article cover images remain on `articles.cover_image_*`, and
 * short Post images remain on `post_media`.
 */

import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { articles } from "./articles";
import { users } from "./users";

export const articleMedia = pgTable(
  "article_media",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    /** Uploader who owns this Cloudinary asset (`uploads/users/<userId>/...`). */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    /**
     * Article currently referencing this image.
     * - `NULL` while uploaded in an unsaved draft or after detachment.
     * - `onDelete: "set null"` so deleting an Article leaves the row intact if
     *   needed for auditing before async Cloudinary cleanup completes.
     */
    articleId: uuid("article_id").references(() => articles.id, {
      onDelete: "set null",
    }),

    /** Public HTTPS delivery URL returned by Cloudinary (`secure_url`). */
    url: text("url").notNull(),

    /** Authoritative Cloudinary asset identifier used by `cloudinary.uploader.destroy`. */
    publicId: text("public_id").notNull(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // Prevents the same Cloudinary asset from being registered twice.
    uniqueIndex("article_media_public_id_uidx").on(table.publicId),
    // Accelerates loading or unlinking all inline media belonging to an Article.
    index("article_media_article_idx").on(table.articleId),
    // Supports per-user upload history and orphaned-upload cleanup queries.
    index("article_media_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export type ArticleMedia = typeof articleMedia.$inferSelect;
export type NewArticleMedia = typeof articleMedia.$inferInsert;
