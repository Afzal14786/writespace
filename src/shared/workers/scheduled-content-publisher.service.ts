import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";

import env from "@config/env";
import logger from "@config/logger";
import { contentItems, contentMentions } from "@db/schema";
import { eventPublisherService } from "@modules/notification/services/event-publisher.service";

import { db } from "../../db";

export interface PublishScheduledBatchOptions {
  batchSize: number;
}

export interface PublishedScheduledItem {
  id: string;
  contentType: (typeof contentItems.$inferSelect)["contentType"];
  authorId: string;
  publishDate: Date | null;
}

class ScheduledContentPublisherService {
  /**
   * Claim and publish up to `batchSize` due scheduled Posts and Articles.
   *
   * Uses `FOR UPDATE SKIP LOCKED` backed by `content_items_status_scheduled_at_idx`
   * so multiple backend instances never publish or notify the same item twice.
   */
  public async publishDueBatch(
    options: PublishScheduledBatchOptions,
  ): Promise<PublishedScheduledItem[]> {
    const now = new Date();

    const publishedItems = await db.transaction(async (tx) => {
      const dueRows = await tx
        .select({
          id: contentItems.id,
        })
        .from(contentItems)
        .where(
          and(
            eq(contentItems.status, "scheduled"),
            lte(contentItems.scheduledAt, now),
          ),
        )
        .orderBy(asc(contentItems.scheduledAt), asc(contentItems.id))
        .limit(options.batchSize)
        .for("update", { skipLocked: true });

      if (dueRows.length === 0) {
        return [] as PublishedScheduledItem[];
      }

      const dueIds = dueRows.map((row) => row.id);

      const updatedItems = await tx
        .update(contentItems)
        .set({
          status: "published",
          scheduledAt: null,
          publishDate: now,
          version: sql`${contentItems.version} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            inArray(contentItems.id, dueIds),
            eq(contentItems.status, "scheduled"),
          ),
        )
        .returning({
          id: contentItems.id,
          contentType: contentItems.contentType,
          authorId: contentItems.authorId,
          publishDate: contentItems.publishDate,
        });

      if (updatedItems.length === 0 || !env.OUTBOX_PROCESSING_ENABLED) {
        return updatedItems;
      }

      const publishedIds = updatedItems.map((item) => item.id);
      const itemById = new Map(updatedItems.map((item) => [item.id, item]));

      /*
       * Emit one transactional outbox event per published item so the author
       * receives an in-app + realtime notification (never email via central policy).
       * Recording inside this transaction guarantees atomicity: if publishing rolls
       * back, no notification event is persisted.
       */
      for (const item of updatedItems) {
        await eventPublisherService.recordInTransaction(tx, {
          eventName: "content.scheduled_published",
          eventVersion: 1,
          producer:
            item.contentType === "article"
              ? "articles.commands"
              : "posts.commands",
          aggregate: {
            type: "content_item",
            id: item.id,
          },
          actorId: item.authorId,
          payload: {
            contentItemId: item.id,
            authorId: item.authorId,
            contentType: item.contentType,
          },
        });
      }

      const mentionRows = await tx
        .select({
          contentItemId: contentMentions.contentItemId,
          mentionedUserId: contentMentions.mentionedUserId,
        })
        .from(contentMentions)
        .where(inArray(contentMentions.contentItemId, publishedIds));

      for (const mention of mentionRows) {
        const item = itemById.get(mention.contentItemId);
        if (!item) {
          continue;
        }

        await eventPublisherService.recordInTransaction(tx, {
          eventName: "mention.created",
          eventVersion: 1,
          producer:
            item.contentType === "article"
              ? "articles.commands"
              : "posts.commands",
          aggregate: {
            type: "content_item",
            id: item.id,
          },
          actorId: item.authorId,
          payload: {
            contentItemId: item.id,
            mentionedUserId: mention.mentionedUserId,
          },
        });
      }

      return updatedItems;
    });

    if (publishedItems.length > 0) {
      logger.info("Published due scheduled content items", {
        count: publishedItems.length,
        items: publishedItems.map((item) => ({
          id: item.id,
          contentType: item.contentType,
        })),
      });
    }

    return publishedItems;
  }
}

export const scheduledContentPublisherService =
  new ScheduledContentPublisherService();
