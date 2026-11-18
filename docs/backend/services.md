---
description: Reference guide to transactional service orchestration, pessimistic FOR UPDATE lock ordering, optimistic concurrency, and database clock synchronization in Writespace.
---

# Transactional Services & Locking

> **Purpose:** Document how Writespace services and repositories coordinate multi-table PostgreSQL transactions, prevent deadlocks with deterministic `FOR UPDATE` lock ordering, and handle optimistic vs. pessimistic concurrency.
> **Audience:** Internal backend developers writing or debugging services and repositories.
> **Prerequisites:** Read [Backend Execution Model](overview.md) and [ADR-0008: Denormalized Counters Maintained Transactionally](../decisions/ADR-0008-transactional-denormalized-counters.md).

## Overview

In Writespace, every multi-step state change executes inside `db.transaction(async (tx) => ...)` using the `DatabaseTransaction` type exported from `src/db/index.ts`. Because multiple HTTP requests and background workers (`notificationEventsWorker`, `notificationDeliveryEventsWorker`, `outboxDispatcherWorker`, `notificationReconciliationWorker`) run concurrently, the codebase uses three complementary concurrency control techniques:

1. **Optimistic concurrency (`content_items.version`)** for author edits to Posts and Articles.
2. **Pessimistic row-level locking (`SELECT ... FOR UPDATE`)** with strict lock acquisition ordering for counters, comments, reactions, follows, sessions, refresh tokens, and inbox lifecycle mutations.
3. **Database-clock-anchored expiring leases (`clock_timestamp()`)** for background worker coordination across `outbox_events` and `notification_deliveries`.

## 1. Pessimistic `FOR UPDATE` lock catalog & ordering rules

Whenever a transaction locks more than one row, every code path in the application must acquire those locks in the **exact same table and row order** to prevent PostgreSQL deadlocks (`40P01`):

| Domain Workflow                                                   | Lock Acquisition Order (`SELECT ... FOR UPDATE`)                                                                                                                            | Participating Repositories & Methods                                                                                                                                                                                                                                                      | Why This Order Is Required                                                                                                                                                                                |
| :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Follow / Unfollow / Toggle & Notification Verification**        | **1.** `users` rows for `[followerId, followingId]` ordered by **`ORDER BY users.id ASC FOR UPDATE`**<br>**2.** `follows` row `FOR UPDATE` (in notification processor)      | `FollowRepository.createFollow`, `deleteFollow`, `toggleFollow` (`src/modules/interactions/repositories/follow.repository.ts`); `NotificationRepository.hasFollowRelationship` (`src/modules/notification/repositories/notification.repository.ts`)                                       | Prevents deadlocks when User A follows User B while User B simultaneously follows User A, or when `notificationEventsWorker` verifies a follow while a user unfollows.                                    |
| **Content Reactions & Comment Creation / Deletion**               | **1.** Parent `content_items` row `FOR UPDATE`<br>**2.** Child `comments` or `content_reactions` row `FOR UPDATE`<br>**3.** Grandchild `comment_reactions` row `FOR UPDATE` | `ReactionRepository.setContentItemReaction`, `toggleContentItemLike`, `deleteContentItemReaction`, `setCommentReaction` (`reaction.repository.ts`); `CommentRepository.createComment`, `deleteComment` (`comment.repository.ts`); `NotificationRepository.hasMatchingContentItemReaction` | Serializes counter updates (`reaction_count`, `comment_count`) on `content_items` and ensures reactions/comments cannot be added while a content item is being unpublished or a comment is being deleted. |
| **Content Shares**                                                | **1.** Parent `content_items` row `FOR UPDATE`                                                                                                                              | `ShareRepository.createContentItemShareInTransaction` (`src/modules/interactions/repositories/share.repository.ts`)                                                                                                                                                                       | Verifies `status = 'published'` and serializes `share_count + 1` increments.                                                                                                                              |
| **Account Password Change, Suspension & Bulk Session Revocation** | **1.** Parent `users` row `FOR UPDATE`<br>**2.** Active `auth_sessions` rows for `userId` `FOR UPDATE`                                                                      | `UserService.updatePassword`, `UserService.deleteUser` (`src/modules/users/user.service.ts`); `SessionRepository.revokeOtherSessionsForUserInTransaction` (`session.repository.ts`); `RefreshTokenRepository.revokeAllForUserInTransaction` (`refresh-token.repository.ts`)               | Serializes account-wide session invalidation against concurrent password changes or session mutations.                                                                                                    |
| **Single Session Revocation & Refresh Token Rotation**            | **1.** `refresh_tokens` joined with `auth_sessions` (and `users` on rotate) `FOR UPDATE`                                                                                    | `RefreshTokenRepository.rotate`, `revokeByTokenHash` (`refresh-token.repository.ts`); `SessionRepository.revokeSessionForUser` (`session.repository.ts`)                                                                                                                                  | Prevents two concurrent `/auth/refresh-token` requests from creating two successor tokens for the same `parent_token_id`.                                                                                 |
| **Password Reset Challenge Consumption**                          | **1.** Active `auth_challenges` row `FOR UPDATE`<br>**2.** `users` row `FOR UPDATE` (via `revokeAllUserSessionsInTransaction`)<br>**3.** `auth_sessions` rows `FOR UPDATE`  | `AuthService.resetPassword` (`src/modules/auth/auth.service.ts`)                                                                                                                                                                                                                          | Guarantees a password reset token can only be consumed once even under concurrent requests.                                                                                                               |
| **Notification Grouping (Post Reactions)**                        | **1.** Active `notification_groups` row `FOR UPDATE`<br>**2.** Active `notifications` presentation row `FOR UPDATE`                                                         | `NotificationGroupRepository.addPostReactionToGroup` (`src/modules/notification/repositories/notification-group.repository.ts`)                                                                                                                                                           | Coordinates concurrent reaction events arriving in the same 5-minute UTC bucket (`group_count + 1` and actor preview update).                                                                             |
| **Notification Inbox Lifecycle Mutations**                        | **1.** Target `notifications` row (`WHERE id = ? AND recipient_user_id = ?`) `FOR UPDATE`                                                                                   | `NotificationRepository.dismissForRecipient`, `restoreForRecipient`, `deleteForRecipient` (`src/modules/notification/repositories/notification.repository.ts`)                                                                                                                            | Serializes concurrent dismiss, restore, and soft-delete requests by the recipient.                                                                                                                        |
| **Notification Delivery Claim, Heartbeat & Completion**           | **1.** `notification_deliveries` row `FOR UPDATE`<br>**2.** Active `notification_delivery_attempts` row `FOR UPDATE`                                                        | `NotificationDeliveryRepository.claimForProcessing`, `renewLease`, `completeAttempt`, `markExpiredLeaseAsUnknown` (`src/modules/notification/repositories/notification-delivery.repository.ts`)                                                                                           | Prevents a stale worker whose lease expired from overwriting a newer worker's state or reviving an expired lease.                                                                                         |

## 2. Re-reading after acquiring a parent lock

Look closely at how `CommentRepository.deleteComment` (`src/modules/interactions/repositories/comment.repository.ts`) and `ReactionRepository.setCommentReaction` (`src/modules/interactions/repositories/reaction.repository.ts`) lock a comment and its parent `content_items` row:

1. **Unlocked lookup first:** Because the caller only passes `commentId` (not `contentItemId`), the repository first runs an **unlocked** `SELECT content_item_id FROM comments WHERE id = :commentId LIMIT 1` to discover the parent `contentItemId`.
2. **Lock parent `content_items` first:** It then locks the parent `content_items` row (`WHERE id = :contentItemId FOR UPDATE`) to respect the global `content_items` → `comments` lock order.
3. **Re-read and lock `comments` second:** While the transaction was waiting to acquire the `content_items` lock, another concurrent transaction could have deleted the comment. Therefore, after acquiring the `content_items` lock, the repository re-queries `SELECT ... FROM comments WHERE id = :commentId AND content_item_id = :contentItemId FOR UPDATE` and returns `null` if the comment disappeared.

## 3. Optimistic concurrency (`content_items.version`)

Unlike high-frequency counter increments (where `FOR UPDATE` serializes short transactions), author edits to Posts (`PostCommandService.updatePost`) and Articles (`ArticleCommandService.updateArticle`) use **optimistic concurrency**:

- The service reads `contentItem.version` at the start of the transaction.
- If `hasChanges` is `true`, it executes `UPDATE content_items SET ..., version = version + 1 WHERE id = :id AND version = :readVersion RETURNING id`.
- If `updatedContentItem` is undefined, it throws `409 Conflict` (`"Post/Article was modified by another request. Please refresh and try again."`), rolling back the transaction.
- If no fields changed (`hasChanges === false`), the service returns early without incrementing `version` or touching the database.

## 4. Database clock synchronization (`clock_timestamp()`)

In `NotificationDeliveryRepository` (`src/modules/notification/repositories/notification-delivery.repository.ts`), lease expiration checks (`leaseExpiresAt <= now`) and latency calculations (`now - attempt.startedAt`) never use JavaScript's `new Date()` or PostgreSQL's transaction-start `now()`. Instead, after locking the `notification_deliveries` row `FOR UPDATE`, `getDatabaseNow` executes:

```typescript
const [result] = await transaction
  .select({ now: sql<unknown>`clock_timestamp()` })
  .from(notificationDeliveries)
  .where(eq(notificationDeliveries.id, deliveryId))
  .limit(1);
```

Because `now()` in PostgreSQL returns the timestamp when the transaction started (before waiting on the `FOR UPDATE` row lock), using `clock_timestamp()` ensures lease comparisons reflect the actual wall-clock instant after the lock was acquired, immune to NTP clock skew between Node.js containers and the database server.

## Key decisions & rationale

**Why keep external I/O (bcrypt, Cloudinary, SMTP, Socket.IO) outside database transactions?** Holding a `FOR UPDATE` lock while waiting for a 200ms `bcrypt` hash, a 500ms Cloudinary delete, or a 30-second SMTP timeout would stall concurrent requests and exhaust the 10-connection pool (`DB_POOL_MAX=10`). Services perform CPU-heavy `bcrypt.hash` calls before opening `db.transaction` (`auth.service.ts`, `user.service.ts`), and perform Cloudinary cleanup, `interaction_events` history writes, and channel deliveries after the transaction commits.

## Gotchas & edge cases

- **`onConflictDoNothing().returning()` defensive pattern:** Even when parent rows are locked with `FOR UPDATE`, repositories such as `FollowRepository.createFollow`, `ReactionRepository.setContentItemReaction`, and `NotificationGroupRepository.addPostReactionToGroup` use `.onConflictDoNothing().returning()` when inserting child rows and increment counters only when `.returning()` yields a newly inserted row. This defends against any future caller that might insert into the child table without acquiring the parent lock first.

## Related

- [Backend Execution Model](overview.md)
- [Background Jobs, Outbox & Queues](background-jobs-and-queues.md)
- [Cross-Cutting Concerns](../architecture/cross-cutting.md)
- [ADR-0008: Denormalized Counters Maintained Transactionally](../decisions/ADR-0008-transactional-denormalized-counters.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
