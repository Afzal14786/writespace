import { asc, eq } from "drizzle-orm";

import type { SeedTransaction } from "./seed-types";

import {
  articles,
  contentItems,
  contentMentions,
  follows,
  interactionEvents,
  posts,
  users,
} from "@db/schema";

import type {
  ContentDocument,
  ContentInlineNode,
} from "@db/schema/content-document";
import type { NewInteractionEvent } from "@db/schema/interaction-events";

function extractInlineMentionIds(nodes: ContentInlineNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (node.type === "mention") {
      ids.push(node.userId);
    }
  }
  return ids;
}

function extractDocumentMentionIds(document: ContentDocument): string[] {
  const ids: string[] = [];

  for (const block of document.blocks) {
    switch (block.type) {
      case "paragraph":
      case "heading":
      case "blockquote":
      case "callout":
        ids.push(...extractInlineMentionIds(block.children));
        break;
      case "bulletList":
      case "orderedList":
        for (const item of block.items) {
          ids.push(...extractInlineMentionIds(item.children));
        }
        break;
      default:
        break;
    }
  }

  return ids;
}

export async function seedSocialData(tx: SeedTransaction) {
  const userRows = await tx
    .select({ id: users.id })
    .from(users)
    .orderBy(asc(users.createdAt), asc(users.id));

  if (userRows.length < 6) {
    throw new Error(
      `Social seeding requires at least 6 users. Found ${userRows.length}.`,
    );
  }

  const publishedContent = await tx
    .select({
      id: contentItems.id,
      authorId: contentItems.authorId,
    })
    .from(contentItems)
    .where(eq(contentItems.status, "published"))
    .orderBy(asc(contentItems.createdAt), asc(contentItems.id));

  if (publishedContent.length === 0) {
    throw new Error(
      "No published content found. Run the content seed before social seeding.",
    );
  }

  // Varied follow counts (3 to 5 outgoing follows) so follower counts differ
  // naturally and `/users/suggested` always has unfollowed authors to display.
  const followRows = userRows.flatMap((user, index) => {
    const followCount = 3 + (index % 3); // 3, 4, or 5
    return Array.from({ length: followCount }, (_, step) => ({
      followerId: user.id,
      followingId: userRows[(index + step + 1) % userRows.length].id,
    }));
  });

  await tx.insert(follows).values(followRows).onConflictDoNothing();

  // Persist every mention found across all rich-text blocks in published content.
  const publishedContentIds = new Set(publishedContent.map((item) => item.id));
  const knownUserIds = new Set(userRows.map((user) => user.id));
  const mentionRows = new Map<
    string,
    { contentItemId: string; mentionedUserId: string }
  >();

  const collectMentions = (
    contentItemId: string,
    document: ContentDocument,
  ) => {
    if (!publishedContentIds.has(contentItemId)) {
      return;
    }

    for (const userId of extractDocumentMentionIds(document)) {
      if (!knownUserIds.has(userId)) {
        throw new Error(
          `Content ${contentItemId} mentions an unknown user: ${userId}`,
        );
      }

      mentionRows.set(`${contentItemId}:${userId}`, {
        contentItemId,
        mentionedUserId: userId,
      });
    }
  };

  const postDocuments = await tx
    .select({ id: posts.id, contentDocument: posts.contentDocument })
    .from(posts);

  for (const post of postDocuments) {
    collectMentions(post.id, post.contentDocument);
  }

  const articleDocuments = await tx
    .select({ id: articles.id, contentDocument: articles.contentDocument })
    .from(articles);

  for (const article of articleDocuments) {
    collectMentions(article.id, article.contentDocument);
  }

  const mentionValues = Array.from(mentionRows.values());

  if (mentionValues.length > 0) {
    await tx
      .insert(contentMentions)
      .values(mentionValues)
      .onConflictDoNothing();
  }

  const followEventRows: NewInteractionEvent[] = followRows.map((follow) => ({
    actorId: follow.followerId,
    eventType: "follow.created",
    targetType: "USER",
    targetId: follow.followingId,
    metadata: { followingId: follow.followingId },
  }));

  if (followEventRows.length > 0) {
    await tx.insert(interactionEvents).values(followEventRows);
  }

  return {
    follows: followRows.length,
    mentions: mentionValues.length,
    followEvents: followEventRows.length,
  };
}
