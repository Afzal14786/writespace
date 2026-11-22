import { asc, eq } from "drizzle-orm";

import type { SeedTransaction } from "./seed-types";

import {
  commentReactions,
  comments,
  contentItems,
  contentReactions,
  contentReports,
  contentSaves,
  contentShares,
  interactionEvents,
  reactionTypes,
  users,
} from "@db/schema";

import type { NewContentReport } from "@db/schema/content-reports";
import type { NewInteractionEvent } from "@db/schema/interaction-events";
import { seedUuid } from "./seed-data";

const COMMENT_TEXTS = [
  "This breakdown matches what we saw in production last quarter. The buffer numbers make the trade-off obvious.",
  "Super clean write-up. Keeping the AST strict at the DTO boundary saved us from a whole class of editor bugs.",
  "Have you benchmarked this pattern with connection pooling enabled? Curious how PgBouncer affects it.",
  "Bookmarking this for our next architecture review—especially the callout on idempotency keys.",
  "Great real-world example. Too many posts skip the failure modes and only show the happy path.",
  "Appreciate the code snippet with the actual file path. Makes it much easier to map to a real codebase.",
];

const REPLY_TEXTS = [
  "Good question—with PgBouncer in transaction mode, avoiding prepared-statement collisions was the key tweak.",
  "Glad it helped! Happy to share the benchmark script if your team wants to run it locally.",
  "Exactly—once we enforced idempotency keys in PostgreSQL, retry storms stopped causing duplicate side effects.",
];

const SHARE_PLATFORMS = ["copy_link", "linkedin", "x"] as const;

export async function seedInteractionData(tx: SeedTransaction) {
  const userRows = await tx
    .select({ id: users.id })
    .from(users)
    .orderBy(asc(users.createdAt), asc(users.id));

  if (userRows.length < 8) {
    throw new Error(
      `Interaction seeding requires at least 8 users. Found ${userRows.length}.`,
    );
  }

  const publishedContent = await tx
    .select({
      id: contentItems.id,
      authorId: contentItems.authorId,
      createdAt: contentItems.createdAt,
      publishDate: contentItems.publishDate,
    })
    .from(contentItems)
    .where(eq(contentItems.status, "published"))
    .orderBy(asc(contentItems.createdAt), asc(contentItems.id));

  if (publishedContent.length === 0) {
    throw new Error(
      "No published content found. Run the content seed before interaction seeding.",
    );
  }

  const userIndexById = new Map(
    userRows.map((user, index) => [user.id, index]),
  );

  const userForOffset = (authorId: string, offset: number) => {
    const authorIndex = userIndexById.get(authorId);
    if (authorIndex === undefined) {
      throw new Error(`Unknown content author: ${authorId}`);
    }
    return userRows[(authorIndex + offset) % userRows.length].id;
  };

  // 1. Top-level visible comments (2 per published item)
  const rootCommentRows = publishedContent.flatMap((item, index) => {
    const baseDate = item.publishDate ?? item.createdAt;

    return [
      {
        id: seedUuid(`comment:root1:${item.id}`),
        content: COMMENT_TEXTS[index % COMMENT_TEXTS.length],
        contentItemId: item.id,
        authorId: userForOffset(item.authorId, 1),
        moderationStatus: "visible" as const,
        isEdited: index % 4 === 0,
        createdAt: new Date(baseDate.getTime() + 45 * 60 * 1000),
      },
      {
        id: seedUuid(`comment:root2:${item.id}`),
        content: COMMENT_TEXTS[(index + 2) % COMMENT_TEXTS.length],
        contentItemId: item.id,
        authorId: userForOffset(item.authorId, 2),
        moderationStatus: "visible" as const,
        isEdited: false,
        createdAt: new Date(baseDate.getTime() + 85 * 60 * 1000),
      },
    ];
  });

  // Add 3 moderated comments (hidden_by_auto_mod & removed) to verify public read filtering
  const moderatedComments = publishedContent.slice(0, 3).map((item, idx) => {
    const baseDate = item.publishDate ?? item.createdAt;
    return {
      id: seedUuid(`comment:moderated:${item.id}`),
      content:
        idx < 2
          ? "Buy cheap backlinks and spammy crypto signals here!"
          : "This comment was removed by a moderator.",
      contentItemId: item.id,
      authorId: userForOffset(item.authorId, 7),
      moderationStatus:
        idx < 2 ? ("hidden_by_auto_mod" as const) : ("removed" as const),
      isEdited: false,
      createdAt: new Date(baseDate.getTime() + 95 * 60 * 1000),
    };
  });

  const insertedRoots = await tx
    .insert(comments)
    .values([...rootCommentRows, ...moderatedComments])
    .returning({
      id: comments.id,
      contentItemId: comments.contentItemId,
      authorId: comments.authorId,
      moderationStatus: comments.moderationStatus,
      createdAt: comments.createdAt,
    });

  const visibleRoots = insertedRoots.filter(
    (c) => c.moderationStatus === "visible",
  );

  const firstVisibleRootByContent = new Map<
    string,
    (typeof visibleRoots)[number]
  >();
  for (const comment of visibleRoots) {
    if (!firstVisibleRootByContent.has(comment.contentItemId)) {
      firstVisibleRootByContent.set(comment.contentItemId, comment);
    }
  }

  // 2. Threaded replies (author replies back to first root comment)
  const replyRows = publishedContent.map((item, index) => {
    const parentComment = firstVisibleRootByContent.get(item.id);
    if (!parentComment) {
      throw new Error(`Missing root comment for content item ${item.id}`);
    }
    const baseDate = item.publishDate ?? item.createdAt;

    return {
      id: seedUuid(`comment:reply1:${item.id}`),
      content: REPLY_TEXTS[index % REPLY_TEXTS.length],
      contentItemId: item.id,
      authorId: item.authorId,
      parentCommentId: parentComment.id,
      moderationStatus: "visible" as const,
      isEdited: false,
      createdAt: new Date(baseDate.getTime() + 2 * 60 * 60 * 1000),
    };
  });

  const insertedReplies = await tx
    .insert(comments)
    .values(replyRows)
    .returning({
      id: comments.id,
      contentItemId: comments.contentItemId,
      authorId: comments.authorId,
      createdAt: comments.createdAt,
    });

  const allVisibleComments = [...visibleRoots, ...insertedReplies];

  // 3. Comment reactions
  const commentReactionRows = allVisibleComments.map((comment, index) => ({
    commentId: comment.id,
    userId: userForOffset(comment.authorId, 1),
    reactionType: reactionTypes[index % reactionTypes.length],
    createdAt: new Date(comment.createdAt.getTime() + 10 * 60 * 1000),
  }));

  if (commentReactionRows.length > 0) {
    await tx.insert(commentReactions).values(commentReactionRows);
  }

  // 4. Content reactions (varied 2..5 per published item across all 7 reaction types)
  const contentReactionRows: Array<{
    contentItemId: string;
    userId: string;
    reactionType: (typeof reactionTypes)[number];
    createdAt: Date;
  }> = [];

  const eventRows: NewInteractionEvent[] = [];

  for (const [index, item] of publishedContent.entries()) {
    const baseDate = item.publishDate ?? item.createdAt;
    const reactionTotal = 2 + (index % 4); // 2, 3, 4, or 5 reactions

    for (let offset = 1; offset <= reactionTotal; offset += 1) {
      const userId = userForOffset(item.authorId, offset);
      const reactionType =
        reactionTypes[(index + offset) % reactionTypes.length];
      const createdAt = new Date(
        baseDate.getTime() + (3 + offset) * 60 * 60 * 1000,
      );

      contentReactionRows.push({
        contentItemId: item.id,
        userId,
        reactionType,
        createdAt,
      });

      eventRows.push({
        actorId: userId,
        eventType: "reaction.added",
        targetType: "CONTENT_ITEM",
        targetId: item.id,
        metadata: { reactionType },
        createdAt,
      });
    }
  }

  if (contentReactionRows.length > 0) {
    await tx.insert(contentReactions).values(contentReactionRows);
  }

  // 5. Saves (2 per published item — ensures every user has both saved Posts & saved Articles)
  const saveRows = publishedContent.flatMap((item) => {
    const baseDate = item.publishDate ?? item.createdAt;

    return [4, 5].map((offset) => ({
      contentItemId: item.id,
      userId: userForOffset(item.authorId, offset),
      createdAt: new Date(baseDate.getTime() + (7 + offset) * 60 * 60 * 1000),
    }));
  });

  if (saveRows.length > 0) {
    await tx.insert(contentSaves).values(saveRows);

    for (const save of saveRows) {
      eventRows.push({
        actorId: save.userId,
        eventType: "save.created",
        targetType: "CONTENT_ITEM",
        targetId: save.contentItemId,
        metadata: {},
        createdAt: save.createdAt,
      });
    }
  }

  // 6. Shares
  const shareRows = publishedContent.map((item, index) => {
    const baseDate = item.publishDate ?? item.createdAt;

    return {
      userId: userForOffset(item.authorId, 6),
      contentItemId: item.id,
      platform: SHARE_PLATFORMS[index % SHARE_PLATFORMS.length],
      createdAt: new Date(baseDate.getTime() + 15 * 60 * 60 * 1000),
    };
  });

  if (shareRows.length > 0) {
    await tx.insert(contentShares).values(shareRows);

    for (const share of shareRows) {
      eventRows.push({
        actorId: share.userId,
        eventType: "share.created",
        targetType: "CONTENT_ITEM",
        targetId: share.contentItemId,
        metadata: { platform: share.platform },
        createdAt: share.createdAt,
      });
    }
  }

  // 7. Content & Comment Reports (`content_reports`)
  const reportRows: NewContentReport[] = [
    {
      id: seedUuid("report:comment:1"),
      reporterId: userRows[1].id,
      targetType: "COMMENT",
      targetId: moderatedComments[0].id,
      reason: "spam",
      details: "Unsolicited promotional link spam in technical thread.",
      status: "reviewed",
    },
    {
      id: seedUuid("report:comment:2"),
      reporterId: userRows[2].id,
      targetType: "COMMENT",
      targetId: moderatedComments[1].id,
      reason: "spam",
      details: "Repeated automated spam comment.",
      status: "reviewed",
    },
    {
      id: seedUuid("report:comment:3"),
      reporterId: userRows[3].id,
      targetType: "COMMENT",
      targetId: visibleRoots[0].id,
      reason: "other",
      details: "Checked and confirmed constructive feedback.",
      status: "dismissed",
    },
    {
      id: seedUuid("report:content:1"),
      reporterId: userRows[4].id,
      targetType: "CONTENT_ITEM",
      targetId: publishedContent[publishedContent.length - 1].id,
      reason: "misinformation",
      details: "Flagged for benchmark verification review.",
      status: "open",
    },
  ];

  await tx.insert(contentReports).values(reportRows).onConflictDoNothing();

  if (eventRows.length > 0) {
    await tx.insert(interactionEvents).values(eventRows);
  }

  return {
    comments: insertedRoots.length + insertedReplies.length,
    commentReactions: commentReactionRows.length,
    contentReactions: contentReactionRows.length,
    saves: saveRows.length,
    shares: shareRows.length,
    contentReports: reportRows.length,
    interactionEvents: eventRows.length,
  };
}
