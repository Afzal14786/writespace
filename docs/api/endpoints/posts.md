---
description: Endpoint reference for /api/v1/posts, covering public crawler previews, cursor-paginated feeds, author drafts, multipart Post creation and updates, deletion, likes, and shares.
---

# Post Endpoints

> **Purpose:** Document the request parameters, `ContentDocument` payload rules, multipart `media` upload contracts, and responses for all 9 `/api/v1/posts/*` endpoints (`src/modules/posts/posts.routes.ts`).
> **Audience:** First-party web/native client developers.
> **Prerequisites:** Read [Posts & Articles (Shared Content)](../../modules/content.md) and [Pagination, Filtering & Sorting](../pagination-filtering-sorting.md).

## Overview

Short-form Posts (`/api/v1/posts`) have no title, subtitle, or slug. They store a structured `ContentDocument` (`version: 1`) restricted to the 6-block `PostContentBlock` subset (`paragraph`, `code`, `blockquote`, `bulletList`, `orderedList`, `divider` with `InlineMark`s; up to 150 blocks and 6,000 visible characters), up to 5 `tags` (`1..50` chars each), and up to 5 ordered image attachments in `post_media`.

---

### 1. `GET /api/v1/posts/public/:id/preview`

Retrieve public Open Graph metadata for a **published** Post (`PostsController.getPostPreview`). Draft and scheduled Posts return `404 Not Found`.

- **Auth required:** None (Public — used by social crawlers and SSR metadata routes)
- **Cache-Control:** `public, max-age=60, s-maxage=300, stale-while-revalidate=600`
- **Path parameters:** `id` (`uuid`, required)

#### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s http://localhost:8000/api/v1/posts/public/7c9e6679-7425-40de-944b-e07fc1f90ae7/preview
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/posts/public/${postId}/preview`);
```

{% endtab %}
{% endtabs %}

#### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Post preview fetched successfully",
  "data": {
    "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "canonicalPath": "/posts/7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "title": "Alex Morgan on Writespace",
    "description": "I've been exploring understanding postgresql indexes while working on backend applications...",
    "author": {
      "name": "Alex Morgan",
      "username": "alexmorgan",
      "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan](https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan)"
    },
    "publishedAt": "2026-01-01T01:00:00.000Z",
    "tags": ["postgresql", "database", "performance"],
    "image": {
      "url": "[https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200](https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200)",
      "altText": "Electronic circuit board"
    }
  },
  "timestamp": "2026-11-22T07:10:00.000Z"
}
```

#### Status codes & errors

| Status | `message`                             | Cause                                          |
| :----- | :------------------------------------ | :--------------------------------------------- |
| `200`  | `"Post preview fetched successfully"` | Post is published.                             |
| `400`  | `"Invalid Post ID"`                   | `:id` is not a valid UUID.                     |
| `404`  | `"Post not found"`                    | Missing, draft, scheduled, or an Article UUID. |

### 2. `GET /api/v1/posts`, `GET /api/v1/posts/:id` & `GET /api/v1/posts/me`

#### `GET /api/v1/posts` (Paginated Public Feed)

- **Auth required:** Optional (`optionalAuthenticate`). Published Posts are publicly readable; when authenticated, each item hydrates `myReaction`, `isLikedByMe`, `isSavedByMe`, and `author.isFollowingByMe`.
- **Query parameters:**
  - `limit`: integer `1..50` (default `20`)
  - `cursor`: opaque Base64URL `{ publishDate, id }` string from `data.pagination.nextCursor`
  - `authorId`: optional `uuid` to filter published Posts by one author
  - `tag`: optional string (`<= 50` chars) to filter published Posts containing the specified tag (backed by GIN index `posts_tags_gin_idx`)

#### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s "http://localhost:8000/api/v1/posts?limit=10&tag=postgresql" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/posts?limit=10&tag=postgresql`, {
  headers: { Authorization: `Bearer ${accessToken}` },
});
```

{% endtab %}
{% endtabs %}

#### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Posts fetched successfully",
  "data": {
    "posts": [
      {
        "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        "contentDocument": {
          "version": 1,
          "blocks": [
            {
              "type": "paragraph",
              "children": [
                {
                  "type": "text",
                  "text": "Exploring PostgreSQL B-tree indexes."
                }
              ]
            }
          ]
        },
        "tags": ["postgresql", "database"],
        "authorId": "5b7c8232-0251-5341-8911-d6d56f3641b1",
        "status": "published",
        "publishDate": "2026-01-01T01:00:00.000Z",
        "viewCount": 120,
        "reactionCount": 3,
        "commentCount": 3,
        "shareCount": 1,
        "createdAt": "2026-01-01T00:00:00.000Z",
        "updatedAt": "2026-01-01T01:00:00.000Z",
        "myReaction": null,
        "isLikedByMe": false,
        "isSavedByMe": false,
        "media": [
          {
            "id": "a1b2c3d4-e5f6-5a7b-8c9d-0e1f2a3b4c5d",
            "postId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
            "url": "[https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200](https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200)",
            "publicId": null,
            "position": 0,
            "altText": "Electronic circuit board",
            "createdAt": "2026-01-01T00:01:00.000Z"
          }
        ],
        "author": {
          "id": "5b7c8232-0251-5341-8911-d6d56f3641b1",
          "username": "alexmorgan",
          "fullname": "Alex Morgan",
          "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan](https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan)",
          "isFollowingByMe": false
        }
      }
    ],
    "pagination": {
      "limit": 10,
      "nextCursor": "eyJwdWJsaXNoRGF0ZSI6IjIwMjYtMDEtMDFUMDE6MDA6MDAuMDAwMDAwWiIsImlkIjoiN2M5ZTY2NzktNzQyNS00MGRlLTk0NGItZTA3ZmMxZjkwYWU3In0"
    }
  },
  "timestamp": "2026-11-22T07:11:00.000Z"
}
```

#### `GET /api/v1/posts/:id` (Single Post)

- **Auth required:** Optional (`optionalAuthenticate`)
- **Visibility:** Published Posts are publicly readable; draft and scheduled Posts are visible only when `req.user.id === post.authorId` (`404` otherwise). Invalid UUIDs return `400 Bad Request` (`"Invalid Post ID"`).
- **Response (`200 OK`):** Returns the single Post object under `data` (includes `scheduledAt`, `version`, `media`, `myReaction`, `isLikedByMe`, `isSavedByMe`, and `author` with `isFollowingByMe`).

#### `GET /api/v1/posts/me` (Author's Own Posts — Drafts, Scheduled & Published)

- **Auth required:** `Bearer` access JWT (`authenticate`)
- **Query parameters:**
  - `limit`: integer `1..50` (default `20`)
  - `status`: optional `"draft"` | `"scheduled"` | `"published"`
  - `cursor`: opaque Base64URL `{ updatedAt, id }` cursor ordered by `(updatedAt DESC, id DESC)` (backed by `content_items_author_type_status_updated_idx`)
- **Response (`200 OK`):** `{ "posts": [...], "pagination": { "limit": 20, "nextCursor": "..." | null } }` (`"message": "My posts fetched successfully"`).

### 3. `POST /api/v1/posts/create` & `PUT /api/v1/posts/:id`

Create or update a Post (`PostsController.createPost`, `PostsController.updatePost`). Supports both `application/json` and `multipart/form-data`.

- **Auth required:** `Bearer` access JWT (for `PUT /:id`, caller must be `post.authorId`)

#### Body & multipart fields (`CreatePostSchema` & `updatePostSchema`)

| Field                     | Create (`POST /create`)                             | Update (`PUT /:id`)               | Type & Validation Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| :------------------------ | :-------------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contentDocument`         | Optional (defaults to `{ version: 1, blocks: [] }`) | Optional (omitted = unchanged)    | JSON object (or JSON string in multipart). Restricted to `PostContentBlock` (`paragraph`, `code` with optional `filename`, `blockquote`, `bulletList`, `orderedList`, `divider`) + `InlineMark`s (`bold`, `italic`, `code`, `strikethrough`). Max `150` blocks, max `50` items per list, `http:`/`https:` required on link URLs, total visible characters `<= 6000`. Article-only blocks (`heading`, `callout`, `image`, `table`) are rejected. All `mention.userId` UUIDs must exist in `users`. |
| `tags`                    | Optional (defaults to `[]`)                         | Optional (omitted = unchanged)    | Array of `0..5` trimmed strings, each `1..50` chars (or JSON array string in multipart).                                                                                                                                                                                                                                                                                                                                                                                                          |
| `status`                  | Optional (defaults to `"draft"`)                    | Optional (omitted = unchanged)    | `"draft"`, `"scheduled"`, or `"published"`. Note: `published` → `scheduled` is rejected (`400`).                                                                                                                                                                                                                                                                                                                                                                                                  |
| `scheduledAt`             | Required iff `status === "scheduled"`               | Optional (`null` clears schedule) | ISO-8601 datetime with offset (`> now`). Prohibited when resulting status is `"draft"` or `"published"`.                                                                                                                                                                                                                                                                                                                                                                                          |
| `media` (multipart files) | Optional (`0..5` files)                             | Optional (kept + added `<= 5`)    | Up to 5 image files (`<= 5 MB` each, `.jpg`/`.jpeg`/`.png`/`.gif`/`.webp`).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `removeMediaIds`          | Not applicable                                      | Optional (`0..5` UUIDs)           | Array of `post_media.id` UUIDs (**not** Cloudinary `publicId` strings) to remove during update.                                                                                                                                                                                                                                                                                                                                                                                                   |

#### Request examples (JSON & Multipart)

{% tabs %}
{% tab title="curl (JSON Create)" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/posts/create \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "published",
    "tags": ["typescript", "backend"],
    "contentDocument": {
      "version": 1,
      "blocks": [
        {
          "type": "paragraph",
          "children": [
            { "type": "text", "text": "Shipping strict Zod schemas with " },
            { "type": "mention", "userId": "6f9619ff-8b86-d011-b42d-00c04fc964ff" }
          ]
        },
        {
          "type": "code",
          "language": "typescript",
          "filename": "schema.ts",
          "code": "const schema = z.object({ id: z.string().uuid() });"
        }
      ]
    }
  }'
```

{% endtab %}
{% tab title="Fetch (Multipart Update with Media)" %}

```typescript
const formData = new FormData();
formData.append("status", "published");
formData.append("tags", JSON.stringify(["typescript", "drizzle"]));
formData.append(
  "removeMediaIds",
  JSON.stringify(["a1b2c3d4-e5f6-5a7b-8c9d-0e1f2a3b4c5d"]),
);
formData.append("media", newImageFile);

const res = await fetch(`${SERVER_URL}/posts/${postId}`, {
  method: "PUT",
  headers: { Authorization: `Bearer ${accessToken}` },
  body: formData,
});
```

{% endtab %}
{% endtabs %}

#### Status codes & errors (`POST /create` & `PUT /:id`)

| Status        | `message`                                                               | Cause                                                       |
| :------------ | :---------------------------------------------------------------------- | :---------------------------------------------------------- |
| `201` / `200` | `"Post created successfully"` / `"Post updated successfully"`           | Returns full hydrated Post object in `data`.                |
| `400`         | `"blocks: Post content cannot exceed 6,000 characters"`                 | Visible character count `> 6,000`.                          |
| `400`         | `"One or more mentioned users do not exist"`                            | Mention node references an unknown user UUID.               |
| `400`         | `"A Post can have a maximum of 5 images"`                               | `keptMedia.length + addedMedia.length > 5`.                 |
| `400`         | `"One or more media attachments do not belong to this Post"`            | `removeMediaIds` contains a UUID not attached to this Post. |
| `400`         | `"Invalid post status transition: published -> scheduled"`              | Disallowed lifecycle transition.                            |
| `403`         | `"You are not authorized to edit this Post"`                            | Caller is not `post.authorId`.                              |
| `409`         | `"Post was modified by another request. Please refresh and try again."` | Optimistic concurrency `version` mismatch on `PUT /:id`.    |

### 4. `DELETE /api/v1/posts/:id`, `POST /api/v1/posts/:id/like` & `POST /api/v1/posts/:id/share`

| Method & Path                  | Auth                      | Request Body                                                                                           | `200 OK` Response `data`                                                                                   | Error Codes                                                                    |
| :----------------------------- | :------------------------ | :----------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| `DELETE /api/v1/posts/:id`     | `Bearer` JWT (Owner only) | None                                                                                                   | `null` (`"message": "Post deleted successfully"`)                                                          | `403` `"You are not authorized to delete this Post"`; `404` `"Post not found"` |
| `POST /api/v1/posts/:id/like`  | `Bearer` JWT              | None                                                                                                   | `{ "status": "liked" \| "unliked" }` (`"message": "Post liked"` or `"Post unliked"`)                       | `404` `"Content not found"` (if missing or unpublished)                        |
| `POST /api/v1/posts/:id/share` | `Bearer` JWT              | `{ "platform"?: "x" \| "twitter" \| "facebook" \| "linkedin" \| "generic" }` (defaults to `"generic"`) | `{ "url": "https://twitter.com/intent/tweet?...", "platform": "x" }` (`"message": "Share link generated"`) | `404` `"Post not found"` (if missing or unpublished)                           |

#### Request example (`POST /api/v1/posts/:id/share`)

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/posts/7c9e6679-7425-40de-944b-e07fc1f90ae7/share \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{ "platform": "twitter" }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/posts/${postId}/share`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ platform: "twitter" }),
});
```

{% endtab %}
{% endtabs %}

### Key decisions & rationale

- **Why does `PUT /api/v1/posts/:id` take `removeMediaIds` (`post_media.id` UUIDs) instead of replacing the entire media array?** Retaining existing images by default and removing specific attachments by their database UUID means the client never has to re-upload or resend Cloudinary `publicId` strings during text edits.

### Gotchas & edge cases

- **Supported share platforms in `posts.service.ts` vs. `articles.service.ts`:** `postService.sharePost` (`src/modules/posts/posts.service.ts`) builds intent URLs for `"twitter"`, `"x"`, `"facebook"`, and `"linkedin"`, and returns the canonical `${CLIENT_URL}/posts/${postId}` URL for any other platform string **without throwing an error**. By contrast, `articleService.shareArticle` validates against a fixed **11-platform allowlist** and throws `400 Bad Request` on unknown platform names.

## Related

- [User Endpoints](./users.md)
- [Article Endpoints](./articles.md)
- [Interaction & Comment Endpoints](./interactions.md)

---

_Last verified against: v1.0.0 (editor/notion_compatable, 2026-11-22)_
