---
description: Endpoint reference for /api/v1/interactions, covering public visible comments, threaded replies, 7-type reactions, follows, hydrated saved content bookmarks, shares, and abuse reports.
---

# Interaction & Comment Endpoints

> **Purpose:** Document all 27 endpoints under `/api/v1/interactions/*` (`src/modules/interactions/interactions.routes.ts`), including canonical `contentItemId` routes, backward-compatible `postId` routes, and content/comment abuse reporting.
> **Audience:** First-party web/native client developers.
> **Prerequisites:** Read [Comments, Reactions, Saves & Shares](../../modules/interactions.md) and [Pagination, Filtering & Sorting](../pagination-filtering-sorting.md).

## Overview

Comment read endpoints (`GET .../comments`, `.../replies`, `.../detail`) use `optionalAuthenticate` and return only `moderation_status = 'visible'` comments on published content. All write endpoints, follows, saves, shares, and abuse reports require `authenticate` (`Bearer` access JWT). Because Posts and Articles share `content_items.id` (`ADR-0001`), the `/content/:contentItemId/*` endpoints work seamlessly for both Posts and Articles.

---

### 1. Comments & threaded replies (8 endpoints)

| Method & Path                                                                                                                 | Auth                              | Purpose                                                                                                                                                        | Path / Query / Body Params                                                                                                                          | Status & `data` Payload                                                          | Error Codes                                                                                                                                         |
| :---------------------------------------------------------------------------------------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/interactions/content/:contentItemId/comments`<br>_(Legacy alias: `GET /api/v1/interactions/comments/:postId`)_   | Optional (`optionalAuthenticate`) | List cursor-paginated visible top-level comments (`parentCommentId IS NULL`, `moderation_status = 'visible'`) for a published Post or Article.                 | **Path:** `contentItemId` (`uuid`)<br>**Query:** `limit` (`1..100`, default `20`), `cursor` (Base64URL `{ createdAt, id }`)                         | `200 OK`: `{ "comments": [...], "nextCursor": "..." \| null }`                   | `400` `"Limit must be an integer between 1 and 100"` or `"Invalid cursor"`                                                                          |
| `POST /api/v1/interactions/content/:contentItemId/comments`<br>_(Legacy alias: `POST /api/v1/interactions/comments/:postId`)_ | Required (`authenticate`)         | Add a top-level comment or reply (`parentCommentId`) to a published Post or Article.                                                                           | **Path:** `contentItemId` (`uuid`)<br>**Body** (`addCommentSchema`): `{ "content": "1..2500 trimmed chars", "parentCommentId"?: "<uuid>" \| null }` | `201 Created`: Single hydrated comment object                                    | `400` `"Parent comment does not belong to this content item"` or `"Validation failed"`; `404` `"Content not found"` or `"Parent comment not found"` |
| `GET /api/v1/interactions/comments/:commentId/replies`                                                                        | Optional (`optionalAuthenticate`) | List cursor-paginated visible direct replies to `:commentId` (can be called recursively for nested threads).                                                   | **Path:** `commentId` (`uuid`)<br>**Query:** `limit` (`1..100`, default `20`), `cursor`                                                             | `200 OK`: `{ "replies": [...], "nextCursor": "..." \| null }`                    | `400` invalid limit/cursor; `404` `"Comment not found"`                                                                                             |
| `GET /api/v1/interactions/comments/:commentId/detail`                                                                         | Optional (`optionalAuthenticate`) | Retrieve a single visible comment on a published content item by its UUID.                                                                                     | **Path:** `commentId` (`uuid`)                                                                                                                      | `200 OK`: Single comment object (includes `contentItemId`, `postId`, `authorId`) | `404` `"Comment not found"`                                                                                                                         |
| `PUT /api/v1/interactions/comments/:commentId`                                                                                | Required (`authenticate`)         | Edit a comment's text (`isEdited` becomes `true`). Restricted to `comment.authorId`.                                                                           | **Path:** `commentId` (`uuid`)<br>**Body** (`updateCommentSchema`): `{ "content": "1..2500 trimmed chars" }`                                        | `200 OK`: Updated comment object                                                 | `400` empty/invalid content; `403` `"You are not authorized to edit this comment"`; `404` `"Comment not found"`                                     |
| `DELETE /api/v1/interactions/comments/:commentId`                                                                             | Required (`authenticate`)         | Delete a comment and all nested replies (`ON DELETE CASCADE`) and recount `comment_count`/`reply_count`. Allowed for `comment.authorId` or `role === "admin"`. | **Path:** `commentId` (`uuid`)                                                                                                                      | `200 OK`: `null` (`"message": "Comment deleted successfully"`)                   | `403` `"Not authorized to delete this comment"`; `404` `"Comment not found"`                                                                        |

#### Request & response example: Create comment (`201 Created`)

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/interactions/content/7c9e6679-7425-40de-944b-e07fc1f90ae7/comments \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "content": "Great breakdown of B-tree index selectivity!",
    "parentCommentId": null
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(
  `${SERVER_URL}/interactions/content/${contentItemId}/comments`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      content: "Great breakdown of B-tree index selectivity!",
      parentCommentId: null,
    }),
  },
);
```

{% endtab %}
{% endtabs %}

#### Response example (`201 Created`)

```json
{
  "success": true,
  "statusCode": 201,
  "message": "Comment added successfully",
  "data": {
    "id": "11a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c",
    "content": "Great breakdown of B-tree index selectivity!",
    "contentItemId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "postId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "authorId": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
    "parentCommentId": null,
    "replyCount": 0,
    "isEdited": false,
    "likeCount": 0,
    "createdAt": "2026-11-22T07:20:00.000Z",
    "updatedAt": "2026-11-22T07:20:00.000Z",
    "author": {
      "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
      "username": "mayachen",
      "fullname": "Maya Chen",
      "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen](https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen)"
    },
    "reactionType": null,
    "isReacted": false
  },
  "timestamp": "2026-11-22T07:20:00.000Z"
}
```

### 2. Reactions on content & comments (6 endpoints)

Allowed `reactionType` values (`setReactionSchema` in `src/modules/interactions/dtos/set-reaction.dto.ts`):

`"like"`, `"love"`, `"laugh"`, `"celebrate"`, `"support"`, `"sad"`, `"angry"`

| Method & Path                                                 | Target                                                              | Request Body                      | `200 OK` Response `data`                                                                                 | Error Codes                                                                        |
| :------------------------------------------------------------ | :------------------------------------------------------------------ | :-------------------------------- | :------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| `POST /api/v1/interactions/content/:contentItemId/reaction`   | **Canonical:** Published Post or Article (`setContentItemReaction`) | `{ "reactionType": "celebrate" }` | `{ "targetId": "<uuid>", "targetType": "CONTENT_ITEM", "reactionType": "celebrate", "isReacted": true }` | `400` invalid `reactionType`; `404` `"Content not found"` (missing or unpublished) |
| `DELETE /api/v1/interactions/content/:contentItemId/reaction` | **Canonical:** Post or Article (idempotent if no reaction exists)   | None                              | `{ "targetId": "<uuid>", "targetType": "CONTENT_ITEM", "reactionType": null, "isReacted": false }`       | `401` unauthorized                                                                 |
| `POST /api/v1/interactions/posts/:postId/reaction`            | Legacy alias for `POST /content/:contentItemId/reaction`            | `{ "reactionType": "celebrate" }` | `{ "targetId": "<uuid>", "targetType": "CONTENT_ITEM", "reactionType": "celebrate", "isReacted": true }` | `400` invalid `reactionType`; `404` `"Content not found"`                          |
| `DELETE /api/v1/interactions/posts/:postId/reaction`          | Legacy alias for `DELETE /content/:contentItemId/reaction`          | None                              | `{ "targetId": "<uuid>", "targetType": "CONTENT_ITEM", "reactionType": null, "isReacted": false }`       | `401` unauthorized                                                                 |
| `POST /api/v1/interactions/comments/:commentId/reaction`      | Comment on a published content item                                 | `{ "reactionType": "love" }`      | `{ "targetId": "<uuid>", "targetType": "COMMENT", "reactionType": "love", "isReacted": true }`           | `400` invalid `reactionType`; `404` `"Content not found"`                          |
| `DELETE /api/v1/interactions/comments/:commentId/reaction`    | Comment (idempotent if no reaction exists)                          | None                              | `{ "targetId": "<uuid>", "targetType": "COMMENT", "reactionType": null, "isReacted": false }`            | `401` unauthorized                                                                 |

#### Request example (`POST /api/v1/interactions/content/:contentItemId/reaction`)

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/interactions/content/7c9e6679-7425-40de-944b-e07fc1f90ae7/reaction \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{ "reactionType": "celebrate" }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
await fetch(`${SERVER_URL}/interactions/content/${contentItemId}/reaction`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ reactionType: "celebrate" }),
});
```

{% endtab %}
{% endtabs %}

### 3. Directed user follows (3 endpoints)

Unlike `POST /api/v1/users/:id/follow` (which toggles follow state), these three endpoints provide idempotent explicit follow, unfollow, and status check operations:

| Method & Path                                      | Purpose & Idempotency                                 | `200 OK` Response `data`                                                          | Error Codes                                                      |
| :------------------------------------------------- | :---------------------------------------------------- | :-------------------------------------------------------------------------------- | :--------------------------------------------------------------- |
| `POST /api/v1/interactions/users/:userId/follow`   | Follow `:userId`. Idempotent if already following.    | `{ "followerId": "<callerId>", "followingId": "<userId>", "isFollowing": true }`  | `400` `"You cannot follow yourself"`; `404` `"User not found"`   |
| `DELETE /api/v1/interactions/users/:userId/follow` | Unfollow `:userId`. Idempotent if not following.      | `{ "followerId": "<callerId>", "followingId": "<userId>", "isFollowing": false }` | `400` `"You cannot unfollow yourself"`; `404` `"User not found"` |
| `GET /api/v1/interactions/users/:userId/follow`    | Check whether the caller currently follows `:userId`. | `{ "isFollowing": true \| false }`                                                | `401` unauthorized                                               |

### 4. Saved content bookmarks (6 endpoints)

Prefer the generic `/content/:contentItemId/save` and `/saved-content` endpoints, which support both Posts and Articles:

| Method & Path                                             | Scope                        | Query Params                                                                          | `200 OK` Response `data`                                                                                                                                                                                                                      | Error Codes                                                                              |
| :-------------------------------------------------------- | :--------------------------- | :------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `POST /api/v1/interactions/content/:contentItemId/save`   | Post or Article (idempotent) | None                                                                                  | `{ "userId": "<uuid>", "contentItemId": "<uuid>", "isSaved": true }`                                                                                                                                                                          | `404` `"Content not found"`                                                              |
| `DELETE /api/v1/interactions/content/:contentItemId/save` | Post or Article (idempotent) | None                                                                                  | `{ "userId": "<uuid>", "contentItemId": "<uuid>", "isSaved": false }`                                                                                                                                                                         | `401` unauthorized                                                                       |
| `GET /api/v1/interactions/saved-content`                  | Hydrated Posts & Articles    | `limit` (`1..100`, default `20`), `cursor` (Base64URL `{ createdAt, contentItemId }`) | `{ "savedContent": [{ "contentItemId", "contentType", "userId", "createdAt", "publishDate", "reactionCount", "commentCount", "shareCount", "isSavedByMe": true, "author", "post": {...} \| null, "article": {...} \| null }], "nextCursor" }` | `400` `"Limit must be an integer between 1 and 100"` or `"Invalid saved-content cursor"` |
| `POST /api/v1/interactions/posts/:postId/save`            | Legacy Post-only             | None                                                                                  | `{ "userId": "<uuid>", "postId": "<uuid>", "isSaved": true }`                                                                                                                                                                                 | `404` `"Post not found"` (rejects Article IDs)                                           |
| `DELETE /api/v1/interactions/posts/:postId/save`          | Legacy Post-only             | None                                                                                  | `{ "userId": "<uuid>", "postId": "<uuid>", "isSaved": false }`                                                                                                                                                                                | `401` unauthorized                                                                       |
| `GET /api/v1/interactions/saved-posts`                    | Legacy Post-only             | `limit` (`1..100`, default `20`), `cursor` (Base64URL `{ createdAt, postId }`)        | `{ "savedPosts": [{ "postId": "<uuid>", "userId": "<uuid>", "createdAt": "..." }], "nextCursor": "..." \| null }`                                                                                                                             | `400` `"Invalid saved-Post cursor"`                                                      |

### 5. Content shares (3 endpoints)

| Method & Path                                      | Purpose                                                                                                                                                                                                            | Params / Body                                                                                                                | Status & Response `data`                                                                                                                                  | Error Codes                                                                                                  |
| :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/interactions/posts/:postId/share`    | Record a share interaction for a published Post (`ensurePostExists`) and increment `share_count`. (For share URL generation + recording, use `POST /api/v1/posts/:id/share` or `POST /api/v1/articles/:id/share`.) | **Path:** `postId` (`uuid`)<br>**Body:** `{ "platform": "linkedin" }` (non-empty string)                                     | `201 Created`: `{ "id": 81, "userId": "<uuid>", "postId": "<uuid>", "platform": "linkedin", "createdAt": "..." }`                                         | `400` `"Share platform is required"`; `404` `"Post not found"`; `500` `"Content not found"` (if unpublished) |
| `GET /api/v1/interactions/posts/:postId/shares`    | List cursor-paginated share records for a content item (`:postId` works for both Posts and Articles).                                                                                                              | **Path:** `postId` (`uuid`)<br>**Query:** `limit` (`1..100`, default `20`), `cursor` (Base64URL `{ createdAt, id: number }`) | `200 OK`: `{ "shares": [{ "id": 81, "userId": "<uuid>", "postId": "<uuid>", "platform": "linkedin", "createdAt": "..." }], "nextCursor": "..." \| null }` | `400` `"Limit must be an integer between 1 and 100"` or `"Invalid cursor"`                                   |
| `GET /api/v1/interactions/posts/:postId/my-shares` | List all share records created by the authenticated caller for `:postId`.                                                                                                                                          | **Path:** `postId` (`uuid`)                                                                                                  | `200 OK`: `[{ "id": 81, "userId": "<uuid>", "postId": "<uuid>", "platform": "linkedin", "createdAt": "..." }]`                                            | `401` unauthorized                                                                                           |

### 6. Content & comment abuse reports (1 endpoint)

| Method & Path                       | Auth         | Request Body (`createReportSchema`)                                                                                                                                                          | `201 Created` Response `data`                                                                                          | Error Codes                                                                                                                                      |
| :---------------------------------- | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/interactions/reports` | `Bearer` JWT | `{ "targetType": "CONTENT_ITEM" \| "COMMENT", "targetId": "<uuid>", "reason": "spam" \| "harassment" \| "hate_speech" \| "misinformation" \| "other", "details"?: string (<= 1,000 chars) }` | `{ "id": "<uuid>", "targetType": "...", "targetId": "<uuid>", "reason": "...", "status": "open", "createdAt": "..." }` | `400` self-report (`"You cannot report your own content/comment"`) or validation error; `404` missing/unpublished/hidden target; `409` duplicate |

#### Request example (`POST /api/v1/interactions/reports`)

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/interactions/reports \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "targetType": "COMMENT",
    "targetId": "11a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c",
    "reason": "spam",
    "details": "Repeated promotional links."
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/interactions/reports`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    targetType: "COMMENT",
    targetId: commentId,
    reason: "spam",
    details: "Repeated promotional links.",
  }),
});
```

{% endtab %}
{% endtabs %}

### Key decisions & rationale

- **Why does `GET /api/v1/interactions/saved-content` hydrate Posts and Articles in one pass?** `SaveRepository.getSavedContent` joins `content_items`, `users`, `posts`, and `articles` (filtering to `status = 'published'`) and batch-loads `post_media` for saved Posts in a single `IN (...)` query so the Bookmarks page renders full Post and Article cards with zero N+1 requests.

### Gotchas & edge cases

- **`GET /api/v1/interactions/comments/:commentId/detail` vs. `GET /api/v1/interactions/comments/:postId`:** Because `GET /api/v1/interactions/comments/:postId` is registered for listing top-level comments on a post/content item, fetching a single comment by its own UUID uses the `/detail` suffix (`GET /api/v1/interactions/comments/:commentId/detail`).

## Related

- [Users Endpoints](./users.md)
- [Post Endpoints](./posts.md)
- [Article Endpoints](./articles.md)
- [Notification Endpoints](./notifications.md)

---

_Last verified against: v1.0.0 (editor/notion_compatable, 2026-11-22)_
