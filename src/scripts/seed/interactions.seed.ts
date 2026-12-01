import { and, asc, eq } from "drizzle-orm";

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

import type { NewComment } from "@db/schema/comments";
import type { NewContentReport } from "@db/schema/content-reports";
import type { NewInteractionEvent } from "@db/schema/interaction-events";

import { seedUuid } from "./seed-data";
import {
  ADMIN_USER_ID,
  BANNED_USER,
  DAY_MS,
  DELETED_USER,
  HOUR_MS,
  REMOVED_ARTICLE_FIXTURE,
  REMOVED_POST_FIXTURE,
  SEED_MODERATION_IDS,
  SEED_NOW_MS,
  SUSPENDED_PENDING_USER,
} from "./seed-lifecycle-data";

const COMMENT_TEXTS = [
  "This breakdown matches what we saw in production last quarter. Running `EXPLAIN (ANALYZE, BUFFERS)` made the trade-off obvious.",
  "Super clean write-up. Keeping the **ContentDocument AST** strict at the DTO boundary saved us from a whole class of editor bugs.",
  "Have you benchmarked this pattern with connection pooling enabled? Curious how **PgBouncer** transaction mode affects prepared statements.",
  "Bookmarking this for our next architecture review — especially the callout on `idempotency_key` constraints.",
  "Great real-world example. Too many posts skip failure modes and only show the happy path.\n\n```sql\nSELECT status, count(*) FROM outbox_events GROUP BY status;\n```",
  "Appreciate the snippet with the actual file path (`src/config/env.ts`). Makes it much easier to map to a real codebase.",
];

const REPLY_TEXTS = [
  "Good question — with **PgBouncer** in transaction mode, disabling unnamed prepared statements eliminated the pool collisions completely.",
  "Glad it helped! Happy to share the benchmark script if your team wants to run it locally against `postgres:18-alpine`.",
  "Exactly — once we enforced unique `idempotency_key` constraints in PostgreSQL, retry storms stopped causing duplicate side effects.",
];

const NESTED_REPLY_TEXTS = [
  "That confirms what we suspected. Switching `pool.max` down to match our container RAM budget also stabilized p99 latency.",
  "Thanks for the follow-up! Adding that check to our pre-deploy runbook today.",
  "Makes total sense — keeping leases bounded avoids stale locks after sudden container restarts.",
];

const SHARE_PLATFORMS = ["copy_link", "linkedin", "x"] as const;

/**
 * Seeds comments (including Markdown formatting, multi-level nested replies,
 * moderated comments, and non-active author masking samples), reactions,
 * saves, shares, interaction audit events, and triaged/open abuse reports.
 */
export async function seedInteractionData(tx: SeedTransaction) {
  const activeUsers = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.status, "active"))
    .orderBy(asc(users.createdAt), asc(users.id));

  if (activeUsers.length < 8) {
    throw new Error(
      `Interaction seeding requires at least 8 active users. Found ${activeUsers.length}.`,
    );
  }

  const activeUserIdSet = new Set(activeUsers.map((user) => user.id));

  const visiblePublishedContent = await tx
    .select({
      id: contentItems.id,
      authorId: contentItems.authorId,
      createdAt: contentItems.createdAt,
      publishDate: contentItems.publishDate,
    })
    .from(contentItems)
    .where(
      and(
        eq(contentItems.status, "published"),
        eq(contentItems.moderationStatus, "visible"),
      ),
    )
    .orderBy(asc(contentItems.createdAt), asc(contentItems.id));

  // Standard engagement runs across active authors' visible published content so
  // author replies and offset lookups always resolve to active demo accounts.
  const activePublishedContent = visiblePublishedContent.filter((item) =>
    activeUserIdSet.has(item.authorId),
  );

  if (activePublishedContent.length < 3) {
    throw new Error(
      "At least 3 visible published content items from active users are required before interaction seeding.",
    );
  }

  const userIndexById = new Map(
    activeUsers.map((user, index) => [user.id, index]),
  );

  const userForOffset = (authorId: string, offset: number): string => {
    const authorIndex = userIndexById.get(authorId);
    if (authorIndex === undefined) {
      return activeUsers[offset % activeUsers.length].id;
    }
    return activeUsers[(authorIndex + offset) % activeUsers.length].id;
  };

  // 1. Top-level visible comments (2 per active published item)
  const rootCommentRows: NewComment[] = activePublishedContent.flatMap(
    (item, index) => {
      const baseDate = item.publishDate ?? item.createdAt;

      return [
        {
          id: seedUuid(`comment:root1:${item.id}`),
          content: COMMENT_TEXTS[index % COMMENT_TEXTS.length],
          contentItemId: item.id,
          authorId: userForOffset(item.authorId, 1),
          moderationStatus: "visible",
          moderationReason: null,
          moderatedAt: null,
          moderatedBy: null,
          isEdited: index % 4 === 0,
          createdAt: new Date(baseDate.getTime() + 45 * 60 * 1000),
        },
        {
          id: seedUuid(`comment:root2:${item.id}`),
          content: COMMENT_TEXTS[(index + 2) % COMMENT_TEXTS.length],
          contentItemId: item.id,
          authorId: userForOffset(item.authorId, 2),
          moderationStatus: "visible",
          moderationReason: null,
          moderatedAt: null,
          moderatedBy: null,
          isEdited: false,
          createdAt: new Date(baseDate.getTime() + 85 * 60 * 1000),
        },
      ];
    },
  );

  // Add 2 visible comments from non-active accounts on active content so public
  // comment threads exercise `Suspended User` and `Deleted User` author masking.
  const lifecycleCommentRows: NewComment[] = [
    {
      id: seedUuid("comment:lifecycle:suspended-author"),
      content:
        "Historical comment left prior to account suspension. Public readers should see this masked as **Suspended User**.",
      contentItemId: activePublishedContent[0].id,
      authorId: SUSPENDED_PENDING_USER.id,
      moderationStatus: "visible",
      moderationReason: null,
      moderatedAt: null,
      moderatedBy: null,
      isEdited: false,
      createdAt: new Date(
        (
          activePublishedContent[0].publishDate ??
          activePublishedContent[0].createdAt
        ).getTime() +
          90 * 60 * 1000,
      ),
    },
    {
      id: seedUuid("comment:lifecycle:deleted-author"),
      content:
        "Helpful write-up on query plans! This comment remains preserved and should display as **Deleted User**.",
      contentItemId: activePublishedContent[1].id,
      authorId: DELETED_USER.id,
      moderationStatus: "visible",
      moderationReason: null,
      moderatedAt: null,
      moderatedBy: null,
      isEdited: false,
      createdAt: new Date(
        (
          activePublishedContent[1].publishDate ??
          activePublishedContent[1].createdAt
        ).getTime() +
          90 * 60 * 1000,
      ),
    },
  ];

  // Add 3 moderated comments (`hidden_by_auto_mod` & `removed`) with full
  // moderation metadata to verify public read filtering and admin restoration.
  const moderatedCommentRows: NewComment[] = activePublishedContent
    .slice(0, 3)
    .map((item, idx) => {
      const baseDate = item.publishDate ?? item.createdAt;
      const createdAt = new Date(baseDate.getTime() + 95 * 60 * 1000);
      const moderatedAt = new Date(createdAt.getTime() + 30 * 60 * 1000);

      if (idx === 0) {
        return {
          id: seedUuid(`comment:moderated:${item.id}`),
          content: "Buy cheap backlinks and spammy crypto signals here!",
          contentItemId: item.id,
          authorId: SUSPENDED_PENDING_USER.id,
          moderationStatus: "hidden_by_auto_mod",
          moderationReason:
            "Hidden after community spam reports; confirmed during moderation review.",
          moderatedAt,
          moderatedBy: ADMIN_USER_ID,
          isEdited: false,
          createdAt,
        };
      }

      if (idx === 1) {
        return {
          id: seedUuid(`comment:moderated:${item.id}`),
          content: "This comment was removed by a moderator.",
          contentItemId: item.id,
          authorId: BANNED_USER.id,
          moderationStatus: "removed",
          moderationReason:
            "Removed for personal attacks violating community conduct policy.",
          moderatedAt,
          moderatedBy: ADMIN_USER_ID,
          isEdited: false,
          createdAt,
        };
      }

      return {
        id: seedUuid(`comment:moderated:${item.id}`),
        content:
          "Automated promotional drop — click here for instant followers!",
        contentItemId: item.id,
        authorId: userForOffset(item.authorId, 7),
        moderationStatus: "hidden_by_auto_mod",
        moderationReason: "Auto-hidden after reaching spam report threshold.",
        moderatedAt,
        moderatedBy: null,
        isEdited: false,
        createdAt,
      };
    });

  const insertedRoots = await tx
    .insert(comments)
    .values([
      ...rootCommentRows,
      ...lifecycleCommentRows,
      ...moderatedCommentRows,
    ])
    .returning({
      id: comments.id,
      contentItemId: comments.contentItemId,
      authorId: comments.authorId,
      moderationStatus: comments.moderationStatus,
      createdAt: comments.createdAt,
    });

  const activeVisibleRoots = insertedRoots.filter(
    (comment) =>
      comment.moderationStatus === "visible" &&
      activeUserIdSet.has(comment.authorId),
  );

  const firstVisibleRootByContent = new Map<
    string,
    (typeof activeVisibleRoots)[number]
  >();

  for (const comment of activeVisibleRoots) {
    if (!firstVisibleRootByContent.has(comment.contentItemId)) {
      firstVisibleRootByContent.set(comment.contentItemId, comment);
    }
  }

  // 2. Level-1 threaded replies (author replies back to the first root comment)
  const replyRows: NewComment[] = activePublishedContent.map((item, index) => {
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
      moderationStatus: "visible",
      moderationReason: null,
      moderatedAt: null,
      moderatedBy: null,
      isEdited: false,
      createdAt: new Date(baseDate.getTime() + 2 * HOUR_MS),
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

  // 3. Level-2 nested replies on the first 12 threads so nested reply UI
  // rendering and recursive reply counters are thoroughly exercised.
  const nestedReplyRows: NewComment[] = insertedReplies
    .slice(0, 12)
    .map((parentReply, index) => ({
      id: seedUuid(`comment:reply2:${parentReply.id}`),
      content: NESTED_REPLY_TEXTS[index % NESTED_REPLY_TEXTS.length],
      contentItemId: parentReply.contentItemId,
      authorId: userForOffset(parentReply.authorId, 1),
      parentCommentId: parentReply.id,
      moderationStatus: "visible",
      moderationReason: null,
      moderatedAt: null,
      moderatedBy: null,
      isEdited: false,
      createdAt: new Date(parentReply.createdAt.getTime() + 40 * 60 * 1000),
    }));

  const insertedNestedReplies = await tx
    .insert(comments)
    .values(nestedReplyRows)
    .returning({
      id: comments.id,
      contentItemId: comments.contentItemId,
      authorId: comments.authorId,
      createdAt: comments.createdAt,
    });

  const allVisibleComments = [
    ...activeVisibleRoots,
    ...insertedReplies,
    ...insertedNestedReplies,
  ];

  // 4. Comment reactions
  const commentReactionRows = allVisibleComments.map((comment, index) => ({
    commentId: comment.id,
    userId: userForOffset(comment.authorId, 1),
    reactionType: reactionTypes[index % reactionTypes.length],
    createdAt: new Date(comment.createdAt.getTime() + 10 * 60 * 1000),
  }));

  if (commentReactionRows.length > 0) {
    await tx.insert(commentReactions).values(commentReactionRows);
  }

  // 5. Content reactions (varied 2..5 per active published item across all 7 reaction types)
  const contentReactionRows: Array<{
    contentItemId: string;
    userId: string;
    reactionType: (typeof reactionTypes)[number];
    createdAt: Date;
  }> = [];

  const eventRows: NewInteractionEvent[] = [];

  for (const [index, item] of activePublishedContent.entries()) {
    const baseDate = item.publishDate ?? item.createdAt;
    const reactionTotal = 2 + (index % 4); // 2, 3, 4, or 5 reactions

    for (let offset = 1; offset <= reactionTotal; offset += 1) {
      const userId = userForOffset(item.authorId, offset);
      const reactionType =
        reactionTypes[(index + offset) % reactionTypes.length];
      const createdAt = new Date(baseDate.getTime() + (3 + offset) * HOUR_MS);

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

  // 6. Saves (2 per active published item — ensures every user has saved Posts & Articles)
  const saveRows = activePublishedContent.flatMap((item) => {
    const baseDate = item.publishDate ?? item.createdAt;

    return [4, 5].map((offset) => ({
      contentItemId: item.id,
      userId: userForOffset(item.authorId, offset),
      createdAt: new Date(baseDate.getTime() + (7 + offset) * HOUR_MS),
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

  // 7. Shares
  const shareRows = activePublishedContent.map((item, index) => {
    const baseDate = item.publishDate ?? item.createdAt;

    return {
      userId: userForOffset(item.authorId, 6),
      contentItemId: item.id,
      platform: SHARE_PLATFORMS[index % SHARE_PLATFORMS.length],
      createdAt: new Date(baseDate.getTime() + 15 * HOUR_MS),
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

  // 8. Content & Comment Reports (`content_reports`)
  // Exercises every report status (`open`, `reviewed`, `dismissed`), both target
  // types (`CONTENT_ITEM`, `COMMENT`), and every resolution action.
  const now = SEED_NOW_MS;
  const moderatedComment0 = moderatedCommentRows[0];
  const moderatedComment1 = moderatedCommentRows[1];

  if (
    !moderatedComment0?.id ||
    !moderatedComment1?.id ||
    activeVisibleRoots.length < 2
  ) {
    throw new Error(
      "Required comment fixtures missing when seeding content reports.",
    );
  }

  const reportRows: NewContentReport[] = [
    {
      id: SEED_MODERATION_IDS.removedPostReportId,
      reporterId: activeUsers[1].id,
      targetType: "CONTENT_ITEM",
      targetId: REMOVED_POST_FIXTURE.id,
      reason: "spam",
      details: "Repetitive affiliate links pasted into the engineering feed.",
      status: "reviewed",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: SUSPENDED_PENDING_USER.statusUpdatedAt,
      resolutionAction: "hide_and_suspend_author",
      resolutionNote:
        "Confirmed repetitive promotional spam; post removed and author suspended.",
      createdAt: new Date(
        SUSPENDED_PENDING_USER.statusUpdatedAt.getTime() - 4 * HOUR_MS,
      ),
      updatedAt: SUSPENDED_PENDING_USER.statusUpdatedAt,
    },
    {
      id: SEED_MODERATION_IDS.removedArticleReportId,
      reporterId: activeUsers[2].id,
      targetType: "CONTENT_ITEM",
      targetId: REMOVED_ARTICLE_FIXTURE.id,
      reason: "misinformation",
      details: "Article links to deceptive credential-harvesting domains.",
      status: "reviewed",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: BANNED_USER.statusUpdatedAt,
      resolutionAction: "hide_target",
      resolutionNote: "Article removed and author permanently banned.",
      createdAt: new Date(BANNED_USER.statusUpdatedAt.getTime() - 6 * HOUR_MS),
      updatedAt: BANNED_USER.statusUpdatedAt,
    },
    {
      id: SEED_MODERATION_IDS.autoHiddenCommentReportId,
      reporterId: activeUsers[1].id,
      targetType: "COMMENT",
      targetId: moderatedComment0.id,
      reason: "spam",
      details: "Unsolicited promotional link spam in technical thread.",
      status: "reviewed",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: new Date(now - 3 * DAY_MS),
      resolutionAction: "hide_target",
      resolutionNote: "Confirmed spam; kept comment hidden from public view.",
      createdAt: new Date(now - 3 * DAY_MS - 2 * HOUR_MS),
      updatedAt: new Date(now - 3 * DAY_MS),
    },
    {
      id: SEED_MODERATION_IDS.removedCommentReportId,
      reporterId: activeUsers[2].id,
      targetType: "COMMENT",
      targetId: moderatedComment1.id,
      reason: "harassment",
      details: "Hostile personal attack unrelated to the technical discussion.",
      status: "reviewed",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: new Date(now - 4 * DAY_MS),
      resolutionAction: "delete_target",
      resolutionNote: "Comment removed for violating community conduct policy.",
      createdAt: new Date(now - 4 * DAY_MS - 3 * HOUR_MS),
      updatedAt: new Date(now - 4 * DAY_MS),
    },
    {
      id: SEED_MODERATION_IDS.dismissedCommentReportId,
      reporterId: activeUsers[3].id,
      targetType: "COMMENT",
      targetId: activeVisibleRoots[0].id,
      reason: "other",
      details: "Flagged out of caution; please verify tone.",
      status: "dismissed",
      reviewedBy: ADMIN_USER_ID,
      reviewedAt: new Date(now - 2 * DAY_MS),
      resolutionAction: "none",
      resolutionNote:
        "Reviewed and confirmed constructive technical feedback; no action needed.",
      createdAt: new Date(now - 2 * DAY_MS - 5 * HOUR_MS),
      updatedAt: new Date(now - 2 * DAY_MS),
    },
    {
      id: SEED_MODERATION_IDS.openContentReportId,
      reporterId: activeUsers[4].id,
      targetType: "CONTENT_ITEM",
      targetId: activePublishedContent[activePublishedContent.length - 1].id,
      reason: "misinformation",
      details: "Flagged for benchmark verification review in admin queue.",
      status: "open",
      reviewedBy: null,
      reviewedAt: null,
      resolutionAction: null,
      resolutionNote: null,
      createdAt: new Date(now - 10 * HOUR_MS),
      updatedAt: new Date(now - 10 * HOUR_MS),
    },
    {
      id: SEED_MODERATION_IDS.openCommentReportId,
      reporterId: activeUsers[5].id,
      targetType: "COMMENT",
      targetId: activeVisibleRoots[1].id,
      reason: "spam",
      details: "Open comment report queued for live admin triage testing.",
      status: "open",
      reviewedBy: null,
      reviewedAt: null,
      resolutionAction: null,
      resolutionNote: null,
      createdAt: new Date(now - 4 * HOUR_MS),
      updatedAt: new Date(now - 4 * HOUR_MS),
    },
  ];

  await tx.insert(contentReports).values(reportRows).onConflictDoNothing();

  if (eventRows.length > 0) {
    await tx.insert(interactionEvents).values(eventRows);
  }

  return {
    comments:
      insertedRoots.length +
      insertedReplies.length +
      insertedNestedReplies.length,
    commentReactions: commentReactionRows.length,
    contentReactions: contentReactionRows.length,
    saves: saveRows.length,
    shares: shareRows.length,
    contentReports: reportRows.length,
    interactionEvents: eventRows.length,
  };
}
