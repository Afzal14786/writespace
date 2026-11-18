---
description: Cursor pagination specification, response shapes, page size limits, and filtering parameters across all paginated Writespace endpoints.
---

# Pagination, Filtering & Sorting

> **Purpose:** Document the opaque Base64URL cursor pagination contract, query parameters, and response shapes across all paginated endpoints so frontend lists and infinite-scroll hooks integrate cleanly.
> **Audience:** First-party client developers and internal backend developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md) and [Engineering Conventions](../codebase/conventions.md).

## Overview

Writespace uses **keyset cursor pagination** ordered descending by timestamp and a deterministic tie-breaker ID across all feed, comment, bookmark, share, and inbox endpoints. Offset (`page`/`offset`) pagination is never used.

Clients must treat `nextCursor` as an **opaque string** and pass it back unchanged in the `?cursor=<nextCursor>` query parameter to fetch the next page. When `nextCursor` is `null`, the client has reached the end of the dataset.

## Paginated endpoints comparison matrix

Note that different modules structure their pagination response fields slightly differently (`pagination.nextCursor`, top-level `nextCursor`, or `page.nextCursor`). Use this table as the exact contract for each endpoint:

| Endpoint                                                                                                  | Default `limit` | Min / Max `limit` | Cursor Tuple (Base64URL JSON)               | Ordering                                | Response `data` Shape                                                  | Filtering Query Params                                                                     |
| :-------------------------------------------------------------------------------------------------------- | :-------------- | :---------------- | :------------------------------------------ | :-------------------------------------- | :--------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `GET /api/v1/posts`                                                                                       | `20`            | `1..50`           | `{ publishDate, id }` (`uuid`)              | `publish_date DESC, id DESC`            | `{ posts: [...], pagination: { limit, nextCursor } }`                  | `authorId` (`uuid`)                                                                        |
| `GET /api/v1/articles`                                                                                    | `20`            | `1..50`           | `{ publishDate, id }` (`uuid`)              | `publish_date DESC, id DESC`            | `{ articles: [...], pagination: { limit, nextCursor } }`               | `authorId` (`uuid`)                                                                        |
| `GET /api/v1/interactions/content/:contentItemId/comments`<br>`GET /api/v1/interactions/comments/:postId` | `20`            | `1..100`          | `{ createdAt, id }` (`uuid`)                | `created_at DESC, id DESC`              | `{ comments: [...], nextCursor }`                                      | None                                                                                       |
| `GET /api/v1/interactions/comments/:commentId/replies`                                                    | `20`            | `1..100`          | `{ createdAt, id }` (`uuid`)                | `created_at DESC, id DESC`              | `{ replies: [...], nextCursor }`                                       | None                                                                                       |
| `GET /api/v1/interactions/saved-content`                                                                  | `20`            | `1..100`          | `{ createdAt, contentItemId }` (`uuid`)     | `created_at DESC, content_item_id DESC` | `{ savedContent: [...], nextCursor }`                                  | None                                                                                       |
| `GET /api/v1/interactions/saved-posts` (legacy)                                                           | `20`            | `1..100`          | `{ createdAt, postId }` (`uuid`)            | `created_at DESC, content_item_id DESC` | `{ savedPosts: [...], nextCursor }`                                    | None                                                                                       |
| `GET /api/v1/interactions/posts/:postId/shares`                                                           | `20`            | `1..100`          | `{ createdAt, id }` (`number` serial)       | `created_at DESC, id DESC`              | `{ shares: [...], nextCursor }`                                        | None                                                                                       |
| `GET /api/v1/notifications`                                                                               | `20`            | `1..50`           | `{ createdAt, id }` (`uuid`, max 512 chars) | `created_at DESC, id DESC`              | `{ notifications: [...], page: { nextCursor, hasMore }, unreadCount }` | `view` (`active`\|`archived`\|`dismissed`), `unread` (`true`\|`false`), `category`, `type` |

### Non-paginated list endpoints

- `GET /api/v1/users/search?q=<query>`: Returns at most **5** active users matching `%query%` via `ILIKE` on `username` or `fullname` (`src/modules/users/user.service.ts`). Does not accept `limit` or `cursor`.
- `GET /api/v1/sessions`: Returns all active, unrevoked, unexpired sessions for the authenticated user ordered by `created_at DESC` (`src/modules/sessions/session.repository.ts`).
- `GET /api/v1/interactions/posts/:postId/my-shares`: Returns all share records by the authenticated user for the given item ordered by `created_at DESC, id DESC` (`src/modules/interactions/repositories/share.repository.ts`).

## How the cursor format works internally

Every cursor is a Base64URL-encoded UTF-8 JSON object containing a microsecond-precision UTC timestamp (`YYYY-MM-DDTHH:mm:ss.SSSSSSZ`, validated against `/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/`) and a tie-breaker ID:

```json
{
  "publishDate": "2026-01-15T01:00:00.000000Z",
  "id": "b4c9e49d-e52d-505f-8a44-1097a8c3d87e"
}
```

When decoded on the server, the query applies a strict tuple inequality:

```sql
WHERE (content_items.publish_date, content_items.id) < (
  '2026-01-15T01:00:00.000000Z'::timestamptz,
  'b4c9e49d-e52d-505f-8a44-1097a8c3d87e'::uuid
)
ORDER BY content_items.publish_date DESC, content_items.id DESC
LIMIT 21; -- when limit=20
```

## Key decisions & rationale

- **Why fetch `limit + 1` rows instead of running a separate `COUNT(*)` query?** Fetching one extra row (`limit + 1`) tells the service whether another page exists (`hasMore = rows.length > limit`) in a single B-tree index scan without scanning the rest of the table to count total pages.

## Gotchas & edge cases

- **Strict query parameter validation on `GET /api/v1/notifications`:** `inboxQuerySchema` in `src/modules/notification/notification.controller.ts` uses `.strict()`. Passing any unrecognized query parameter (such as `?page=1` or `?_t=123`) to `GET /api/v1/notifications` fails with `400 Bad Request` (`"Invalid notification query parameters."`).

- **Cursors are endpoint-type specific:** A cursor from `GET /api/v1/interactions/saved-content` encodes `{ createdAt, contentItemId }`, whereas `GET /api/v1/interactions/saved-posts` encodes `{ createdAt, postId }`, and `GET /api/v1/posts` encodes `{ publishDate, id }`. Passing a cursor from one endpoint to another returns `400 Bad Request`.

## Related

- [API Overview & First-Party Scope](overview.md)
- [Post Endpoints](./endpoints/posts.md)
- [Article Endpoints](./endpoints/articles.md)
- [Notification & Preference Endpoints](./endpoints/notifications.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
