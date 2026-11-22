import { and, eq, isNull } from "drizzle-orm";

import type { SeedTransaction } from "./seed-types";
import type { NewNotification } from "@db/schema/notifications";
import type { NewNotificationDelivery } from "@db/schema/notification-deliveries";
import type { NewNotificationDeliveryAttempt } from "@db/schema/notification-delivery-attempts";
import type { NewNotificationGroup } from "@db/schema/notification-groups";
import type { NewNotificationGroupEvent } from "@db/schema/notification-group-events";
import type { NewNotificationPreference } from "@db/schema/notification-preferences";
import type { NewNotificationSuppression } from "@db/schema/notification-suppressions";
import type { NewNotificationUserSettings } from "@db/schema/notification-user-settings";
import type { NewOutboxEvent } from "@db/schema/outbox-events";
import type { NewProcessedEvent } from "@db/schema/processed-events";

import { NOTIFICATION_POLICY_VERSION } from "@modules/notification/domain/notification-policy.registry";

import {
  comments,
  contentItems,
  contentMentions,
  contentReactions,
  follows,
  notificationDeliveries,
  notificationDeliveryAttempts,
  notificationGroupEvents,
  notificationGroups,
  notificationPreferences,
  notificationSuppressions,
  notificationUserSettings,
  notifications,
  outboxEvents,
  processedEvents,
  users,
} from "../../db/schema";

import { DEMO_USERS, seedSha256, seedUuid } from "./seed-data";

export async function seedNotifications(tx: SeedTransaction) {
  const userRows = await tx
    .select({
      id: users.id,
      fullname: users.fullname,
      username: users.username,
      createdAt: users.createdAt,
    })
    .from(users);

  const actorNames = new Map(
    userRows.map((user) => [user.id, user.fullname || user.username]),
  );

  const formatActorMessage = (actorId: string, action: string) => {
    const actorName = actorNames.get(actorId);
    if (!actorName) {
      throw new Error(`Could not find notification actor: ${actorId}`);
    }
    return `${actorName} ${action}`;
  };

  // 1. User notification settings (timezone & quiet hours)
  const settingsRows: NewNotificationUserSettings[] = DEMO_USERS.map(
    (user, index) => ({
      userId: user.id,
      timezone: user.timezone,
      quietHoursEnabled: index % 2 === 0,
      quietHoursStart: index % 2 === 0 ? "22:00:00" : null,
      quietHoursEnd: index % 2 === 0 ? "07:00:00" : null,
      createdAt: user.createdAt,
      updatedAt: user.createdAt,
    }),
  );

  await tx
    .insert(notificationUserSettings)
    .values(settingsRows)
    .onConflictDoNothing();

  // 2. User notification preferences matrix
  const categories = ["social", "platform", "security"] as const;
  const channels = ["in_app", "email", "browser_push"] as const;

  const preferenceRows: NewNotificationPreference[] = DEMO_USERS.flatMap(
    (user, userIdx) =>
      categories.flatMap((category) =>
        channels.map((channel) => ({
          userId: user.id,
          category,
          channel,
          enabled: channel !== "browser_push" || userIdx % 2 === 0,
          frequency:
            channel === "email" && category === "social"
              ? ("daily_digest" as const)
              : ("immediate" as const),
          updatedAt: user.createdAt,
        })),
      ),
  );

  await tx
    .insert(notificationPreferences)
    .values(preferenceRows)
    .onConflictDoNothing();

  // 3. Notification suppressions (hashed fingerprints only — never raw emails)
  const suppressionRows: NewNotificationSuppression[] = [
    {
      id: seedUuid("suppression:email:bounced"),
      channel: "email",
      destinationFingerprint: seedSha256("bounced.address@writespace.test"),
      reason: "hard_bounce",
      source: "smtp_feedback",
    },
    {
      id: seedUuid("suppression:push:expired"),
      channel: "browser_push",
      destinationFingerprint: seedSha256("expired-push-endpoint-demo"),
      reason: "subscription_expired",
      source: "web_push_gateway",
    },
  ];

  await tx
    .insert(notificationSuppressions)
    .values(suppressionRows)
    .onConflictDoNothing();

  // 4. Historical outbox events (marked PUBLISHED so dispatchers never re-emit)
  const outboxRows: NewOutboxEvent[] = [];
  const processedRows: NewProcessedEvent[] = [];
  const notificationRows: NewNotification[] = [];

  const registerEvent = (
    eventId: string,
    eventName: string,
    producer: string,
    aggregateType: string,
    aggregateId: string,
    actorId: string | null,
    payload: Record<string, unknown>,
    occurredAt: Date,
    outcome: NewProcessedEvent["outcome"],
  ) => {
    outboxRows.push({
      id: eventId,
      eventName,
      eventVersion: 1,
      producer,
      aggregateType,
      aggregateId,
      actorId,
      payload,
      metadata: { seeded: true },
      occurredAt,
      status: "PUBLISHED",
      availableAt: occurredAt,
      attemptCount: 1,
      lockedAt: null,
      lockedBy: null,
      leaseExpiresAt: null,
      lastAttemptAt: occurredAt,
      lastError: null,
      publishedAt: occurredAt,
      failedAt: null,
      createdAt: occurredAt,
      updatedAt: occurredAt,
    });

    processedRows.push({
      consumerName: "notification-processor",
      eventId,
      outcome,
      processedAt: occurredAt,
    });
  };

  // Welcome notifications
  for (const user of userRows) {
    const eventId = seedUuid(`outbox:welcome:${user.id}`);
    registerEvent(
      eventId,
      "user.registered",
      "auth",
      "user",
      user.id,
      user.id,
      { username: user.username },
      user.createdAt,
      "notification_created",
    );

    notificationRows.push({
      id: seedUuid(`notif:welcome:${user.id}`),
      recipientUserId: user.id,
      actorUserId: null,
      sourceEventId: eventId,
      notificationType: "WELCOME",
      category: "platform",
      priority: "normal",
      title: "Welcome to Writespace",
      body: `Welcome to Writespace, ${user.username}! Start drafting your first post or long-form article.`,
      presentationData: {},
      resourceType: "user",
      resourceId: user.id,
      actionType: "open_resource",
      dedupeKey: `welcome:${user.id}`,
      status: "active",
      createdAt: user.createdAt,
    });
  }

  // Follow notifications
  const followRows = await tx
    .select({
      recipientId: follows.followingId,
      actorId: follows.followerId,
      createdAt: follows.createdAt,
    })
    .from(follows);

  for (const follow of followRows) {
    if (follow.recipientId === follow.actorId) continue;

    const eventId = seedUuid(
      `outbox:follow:${follow.actorId}:${follow.recipientId}`,
    );
    registerEvent(
      eventId,
      "follow.created",
      "interactions",
      "user",
      follow.recipientId,
      follow.actorId,
      { followingId: follow.recipientId },
      follow.createdAt,
      "notification_created",
    );

    notificationRows.push({
      id: seedUuid(`notif:follow:${follow.actorId}:${follow.recipientId}`),
      recipientUserId: follow.recipientId,
      actorUserId: follow.actorId,
      sourceEventId: eventId,
      notificationType: "FOLLOW",
      category: "social",
      priority: "normal",
      title: "New follower",
      body: formatActorMessage(follow.actorId, "started following you."),
      presentationData: {},
      resourceType: "user",
      resourceId: follow.actorId,
      actionType: "open_resource",
      dedupeKey: `follow:${follow.actorId}:${follow.recipientId}`,
      status: "active",
      createdAt: follow.createdAt,
    });
  }

  // Mention notifications
  const mentionRows = await tx
    .select({
      recipientId: contentMentions.mentionedUserId,
      actorId: contentItems.authorId,
      contentItemId: contentMentions.contentItemId,
      contentType: contentItems.contentType,
      createdAt: contentMentions.createdAt,
    })
    .from(contentMentions)
    .innerJoin(contentItems, eq(contentMentions.contentItemId, contentItems.id))
    .where(eq(contentItems.status, "published"));

  for (const mention of mentionRows) {
    if (mention.recipientId === mention.actorId) continue;

    const eventId = seedUuid(
      `outbox:mention:${mention.contentItemId}:${mention.recipientId}`,
    );
    registerEvent(
      eventId,
      "content.mentioned",
      "content",
      "content_item",
      mention.contentItemId,
      mention.actorId,
      {
        mentionedUserId: mention.recipientId,
        contentType: mention.contentType,
      },
      mention.createdAt,
      "notification_created",
    );

    const contentLabel =
      mention.contentType === "article" ? "an article" : "a post";

    notificationRows.push({
      id: seedUuid(
        `notif:mention:${mention.contentItemId}:${mention.recipientId}`,
      ),
      recipientUserId: mention.recipientId,
      actorUserId: mention.actorId,
      sourceEventId: eventId,
      notificationType: "MENTION",
      category: "social",
      priority: "high",
      title: "You were mentioned",
      body: formatActorMessage(
        mention.actorId,
        `mentioned you in ${contentLabel}.`,
      ),
      presentationData: { contentType: mention.contentType },
      resourceType: "content_item",
      resourceId: mention.contentItemId,
      actionType: "open_resource",
      dedupeKey: `mention:${mention.contentItemId}:${mention.recipientId}`,
      status: "active",
      createdAt: mention.createdAt,
    });
  }

  // 5. Grouped Reaction Notifications (`notification_groups` + `notification_group_events`)
  const reactionRows = await tx
    .select({
      recipientId: contentItems.authorId,
      actorId: contentReactions.userId,
      contentItemId: contentReactions.contentItemId,
      reactionType: contentReactions.reactionType,
      createdAt: contentReactions.createdAt,
    })
    .from(contentReactions)
    .innerJoin(
      contentItems,
      eq(contentReactions.contentItemId, contentItems.id),
    )
    .where(eq(contentItems.status, "published"));

  const reactionsByContent = new Map<string, typeof reactionRows>();
  for (const reaction of reactionRows) {
    if (reaction.recipientId === reaction.actorId) continue;
    const list = reactionsByContent.get(reaction.contentItemId) ?? [];
    list.push(reaction);
    reactionsByContent.set(reaction.contentItemId, list);
  }

  const groupRows: NewNotificationGroup[] = [];
  const groupEventRows: NewNotificationGroupEvent[] = [];

  for (const [contentItemId, list] of reactionsByContent.entries()) {
    const sorted = [...list].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];
    const groupId = seedUuid(`notif-group:reaction:${contentItemId}`);
    const notificationId = seedUuid(`notif:reaction-group:${contentItemId}`);

    const windowStart = new Date(first.createdAt);
    windowStart.setUTCMinutes(0, 0, 0);

    groupRows.push({
      id: groupId,
      recipientUserId: first.recipientId,
      groupingKey: `reaction:content_item:${contentItemId}`,
      groupingWindowStart: windowStart,
      activityType: "REACTION",
      resourceType: "content_item",
      resourceId: contentItemId,
      groupCount: sorted.length,
      firstActivityAt: first.createdAt,
      lastActivityAt: latest.createdAt,
      status: "active",
      createdAt: first.createdAt,
      updatedAt: latest.createdAt,
    });

    for (const reaction of sorted) {
      const eventId = seedUuid(
        `outbox:reaction:${contentItemId}:${reaction.actorId}`,
      );
      registerEvent(
        eventId,
        "reaction.added",
        "interactions",
        "content_item",
        contentItemId,
        reaction.actorId,
        { reactionType: reaction.reactionType },
        reaction.createdAt,
        "group_updated",
      );

      groupEventRows.push({
        id: seedUuid(`notif-group-event:${contentItemId}:${reaction.actorId}`),
        groupId,
        notificationId,
        sourceEventId: eventId,
        actorUserId: reaction.actorId,
        occurredAt: reaction.createdAt,
      });
    }

    const othersCount = sorted.length - 1;
    const summaryText =
      othersCount > 0
        ? formatActorMessage(
            latest.actorId,
            `and ${othersCount} other${othersCount === 1 ? "" : "s"} reacted to your content.`,
          )
        : formatActorMessage(latest.actorId, "reacted to your content.");

    notificationRows.push({
      id: notificationId,
      recipientUserId: first.recipientId,
      actorUserId: latest.actorId,
      sourceEventId: null,
      notificationType: "REACTION",
      category: "social",
      priority: "normal",
      title: "New reactions",
      body: summaryText,
      presentationData: {
        reactionType: latest.reactionType,
        groupCount: sorted.length,
      },
      resourceType: "content_item",
      resourceId: contentItemId,
      actionType: "open_resource",
      dedupeKey: `reaction-group:${contentItemId}`,
      groupId,
      status: "active",
      createdAt: latest.createdAt,
    });
  }

  // Top-level visible comment notifications
  const commentRows = await tx
    .select({
      recipientId: contentItems.authorId,
      actorId: comments.authorId,
      contentItemId: comments.contentItemId,
      commentId: comments.id,
      content: comments.content,
      createdAt: comments.createdAt,
    })
    .from(comments)
    .innerJoin(contentItems, eq(comments.contentItemId, contentItems.id))
    .where(
      and(
        isNull(comments.parentCommentId),
        eq(comments.moderationStatus, "visible"),
        eq(contentItems.status, "published"),
      ),
    );

  for (const comment of commentRows) {
    if (comment.recipientId === comment.actorId) continue;

    const eventId = seedUuid(`outbox:comment:${comment.commentId}`);
    const preview = comment.content.trim().slice(0, 100);

    registerEvent(
      eventId,
      "comment.created",
      "interactions",
      "comment",
      comment.commentId,
      comment.actorId,
      { contentItemId: comment.contentItemId, commentPreview: preview },
      comment.createdAt,
      "notification_created",
    );

    notificationRows.push({
      id: seedUuid(`notif:comment:${comment.commentId}`),
      recipientUserId: comment.recipientId,
      actorUserId: comment.actorId,
      sourceEventId: eventId,
      notificationType: "COMMENT",
      category: "social",
      priority: "normal",
      title: "New comment",
      body: formatActorMessage(comment.actorId, `commented: "${preview}"`),
      presentationData: {
        contentItemId: comment.contentItemId,
        commentPreview: preview,
      },
      resourceType: "comment",
      resourceId: comment.commentId,
      actionType: "open_resource",
      dedupeKey: `comment:${comment.commentId}`,
      status: "active",
      createdAt: comment.createdAt,
    });
  }

  // Insert outbox & processed events
  if (outboxRows.length > 0) {
    await tx.insert(outboxEvents).values(outboxRows).onConflictDoNothing();
  }
  if (processedRows.length > 0) {
    await tx
      .insert(processedEvents)
      .values(processedRows)
      .onConflictDoNothing();
  }

  // Insert groups BEFORE notifications (FK dependency)
  if (groupRows.length > 0) {
    await tx.insert(notificationGroups).values(groupRows).onConflictDoNothing();
  }

  // Insert notifications (mix of unread, read, and a few archived)
  const insertedNotifications = await tx
    .insert(notifications)
    .values(
      notificationRows.map((notification, index) => ({
        ...notification,
        status: index % 17 === 0 ? ("archived" as const) : ("active" as const),
        readAt: index % 3 === 0 ? notification.createdAt : null,
      })),
    )
    .returning({
      id: notifications.id,
      recipientUserId: notifications.recipientUserId,
      groupId: notifications.groupId,
      sourceEventId: notifications.sourceEventId,
      createdAt: notifications.createdAt,
    });

  // Insert group events AFTER notifications exist
  if (groupEventRows.length > 0) {
    await tx
      .insert(notificationGroupEvents)
      .values(groupEventRows)
      .onConflictDoNothing();
  }

  // 6. Historical Deliveries + Delivery Attempts (all terminal — never picked up by workers)
  const deliveryRows: NewNotificationDelivery[] = insertedNotifications.map(
    (notification, index) => {
      const isSuppressedSample = index % 25 === 0;
      const createdAt = notification.createdAt;

      return {
        id: seedUuid(`delivery:realtime:${notification.id}`),
        notificationId: notification.id,
        groupId: notification.groupId,
        recipientUserId: notification.recipientUserId,
        sourceEventId: notification.sourceEventId,
        channel: isSuppressedSample ? "email" : "realtime",
        status: isSuppressedSample ? "suppressed" : "delivered",
        idempotencyKey: `seed:${isSuppressedSample ? "email" : "realtime"}:${notification.id}`,
        attemptCount: 1,
        nextAttemptAt: null,
        lockedAt: null,
        lockedBy: null,
        leaseExpiresAt: null,
        reconciliationAttemptCount: 0,
        reconciliationLockedAt: null,
        reconciliationLockedBy: null,
        reconciliationLeaseExpiresAt: null,
        acceptedAt: isSuppressedSample ? null : createdAt,
        confirmedDeliveredAt: isSuppressedSample ? null : createdAt,
        policyVersion: NOTIFICATION_POLICY_VERSION,
        eligibilityDecision: isSuppressedSample ? "suppressed" : "eligible",
        reasonCode: isSuppressedSample
          ? "quiet_hours_suppressed"
          : "seeded_notification",
        preferenceEvaluatedAt: createdAt,
        createdAt,
        updatedAt: createdAt,
      };
    },
  );

  await tx
    .insert(notificationDeliveries)
    .values(deliveryRows)
    .onConflictDoNothing();

  const attemptRows: NewNotificationDeliveryAttempt[] = deliveryRows.map(
    (delivery, index) => {
      const startedAt = delivery.createdAt ?? new Date();
      const latencyMs = 12 + (index % 85);
      const isSuppressed = delivery.status === "suppressed";

      return {
        id: seedUuid(`delivery-attempt:${delivery.id}:1`),
        deliveryId: delivery.id!,
        attemptNumber: 1,
        outcome: isSuppressed ? "suppressed" : "delivered",
        startedAt,
        completedAt: new Date(startedAt.getTime() + latencyMs),
        latencyMs,
        errorCode: null,
        providerResponseCode: isSuppressed ? null : "200",
        providerMessageId: isSuppressed ? null : `seed-msg-${index + 1}`,
      };
    },
  );

  await tx
    .insert(notificationDeliveryAttempts)
    .values(attemptRows)
    .onConflictDoNothing();

  return {
    notificationUserSettings: settingsRows.length,
    notificationPreferences: preferenceRows.length,
    notificationSuppressions: suppressionRows.length,
    notificationGroups: groupRows.length,
    notificationGroupEvents: groupEventRows.length,
    notifications: insertedNotifications.length,
    notificationDeliveries: deliveryRows.length,
    notificationDeliveryAttempts: attemptRows.length,
    outboxEvents: outboxRows.length,
    processedEvents: processedRows.length,
  };
}
