---
description: Endpoint reference for /api/v1/articles, covering slug and UUID lookups, public crawler previews, author studio drafts, popular tags, inline media uploads, multipart coverImage uploads, lifecycle rules, likes, and shares.
---

# Article Endpoints

> **Purpose:** Document the request parameters, `ContentDocument` validation rules, inline media and cover-image multipart fields, and response shapes for all 12 `/api/v1/articles/*` endpoints (`src/modules/articles/articles.routes.ts`).
> **Audience:** First-party web/native client developers.
> **Prerequisites:** Read [Posts & Articles (Shared Content)](../../modules/content.md) and [Pagination, Filtering & Sorting](../pagination-filtering-sorting.md).

## Overview

Long-form Articles (`/api/v1/articles`) require a `title` (`5..200` chars), maintain a unique URL `slug` (`<= 250` chars, auto-generated with a UUID suffix if omitted on create), calculate `readTime` (`Math.max(1, Math.ceil(words / 200))`), support one optional cover image (`coverImage`) with `altText` and `credit`, and accept up to 25 inline `image` blocks uploaded via `POST /api/v1/articles/media/upload` inside the expanded `ContentDocument` (`version: 1`) AST.

---

### 1. `GET /api/v1/articles/public/:slug/preview`

Retrieve public Open Graph metadata for a **published** Article using its `slug` (`ArticlesController.getArticlePreview`).

- **Auth required:** None (Public)
- **Cache-Control:** `public, max-age=60, s-maxage=300, stale-while-revalidate=600`
- **Path parameters:** `slug` (`string`, `1..250` chars)

#### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s http://localhost:8000/api/v1/articles/public/understanding-postgresql-indexes-alexmorgan-7/preview
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/articles/public/${slug}/preview`);
```

{% endtab %}
{% endtabs %}

#### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Article preview fetched successfully",
  "data": {
    "id": "9f8e7d6c-5b4a-5321-8765-4321fedcba09",
    "slug": "understanding-postgresql-indexes-alexmorgan-7",
    "canonicalPath": "/articles/understanding-postgresql-indexes-alexmorgan-7",
    "title": "Understanding PostgreSQL Indexes — Alex Morgan | Writespace",
    "description": "A practical exploration of PostgreSQL indexing, query plans, and the trade-offs between read and write performance.",
    "subtitle": "Understanding how indexes influence database performance",
    "author": {
      "name": "Alex Morgan",
      "username": "alexmorgan",
      "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan](https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan)"
    },
    "publishedAt": "2026-01-13T01:00:00.000Z",
    "tags": ["postgresql", "database", "performance"],
    "image": {
      "url": "[https://images.unsplash.com/photo-1518770660439-4636190af475?w=1400](https://images.unsplash.com/photo-1518770660439-4636190af475?w=1400)",
      "altText": "Electronic circuit board",
      "credit": "Unsplash"
    }
  },
  "timestamp": "2026-11-22T07:15:00.000Z"
}
```

#### Status codes & errors

| Status | `message`                                | Cause                              |
| :----- | :--------------------------------------- | :--------------------------------- |
| `200`  | `"Article preview fetched successfully"` | Article is published.              |
| `400`  | `"Invalid Article slug"`                 | `:slug` violates the slug pattern. |
| `404`  | `"Article not found"`                    | Missing, draft, or scheduled.      |

### 2. `GET /api/v1/articles`, `GET /api/v1/articles/:slug`, `GET /api/v1/articles/id/:id`, `GET /api/v1/articles/me` & `GET /api/v1/articles/tags/popular`

| Endpoint                            | Auth                               | Purpose                                       | Parameters                                                                                                                              | Visibility Rule                                                                                               | Response `data` Shape                                                                                                                    |
| :---------------------------------- | :--------------------------------- | :-------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/articles`              | Optional (`optionalAuthenticate`)  | Cursor-paginated feed of published Articles.  | **Query:** `limit` (`1..50`, default `20`), `cursor` (Base64URL `{ publishDate, id }`), `authorId` (`uuid`), `tag` (`<= 50` chars, GIN) | Published Articles only (`status === "published"`).                                                           | `{ articles: [...], pagination: { limit, nextCursor } }` (includes `myReaction`, `isLikedByMe`, `isSavedByMe`, `author.isFollowingByMe`) |
| `GET /api/v1/articles/:slug`        | Optional (`optionalAuthenticate`)  | Fetch single Article by public URL slug.      | **Path:** `slug` (`1..250` chars)                                                                                                       | Published visible to all (including guests); draft/scheduled visible only to `article.authorId` (`404` else). | Single Article object (`myReaction`, `isLikedByMe`, `isSavedByMe`, and `isFollowingByMe` nested inside `author`).                        |
| `GET /api/v1/articles/id/:id`       | Optional (`optionalAuthenticate`)  | Fetch single Article by database UUID.        | **Path:** `id` (`uuid`)                                                                                                                 | Same as `/:slug`.                                                                                             | Identical to `GET /api/v1/articles/:slug`.                                                                                               |
| `GET /api/v1/articles/me`           | Required (`authenticate`)          | Author's own drafts, scheduled & published.   | **Query:** `limit` (`1..50`, default `20`), `status` (`"draft"` \| `"scheduled"` \| `"published"`), `cursor` (`{ updatedAt, id }`)      | Authenticated author's own Articles only, ordered by `(updatedAt DESC, id DESC)`.                             | `{ articles: [...], pagination: { limit, nextCursor } }` (`"message": "My articles fetched successfully"`).                              |
| `GET /api/v1/articles/tags/popular` | None (Public; cached `60s`/`300s`) | Popular discovery tags across Posts/Articles. | **Query:** `limit` (`1..30`, default `15`)                                                                                              | Aggregated across published Articles and Posts only.                                                          | `{ tags: [{ tag: "postgresql", count: 12 }] }` (`"message": "Popular tags fetched successfully"`).                                       |

#### Single Article response example (`GET /api/v1/articles/:slug` or `/id/:id`)

{% tabs %}
{% tab title="curl" %}

```bash
curl -s http://localhost:8000/api/v1/articles/understanding-postgresql-indexes-alexmorgan-7 \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(
  `${SERVER_URL}/articles/understanding-postgresql-indexes-alexmorgan-7`,
  { headers: { Authorization: `Bearer ${accessToken}` } },
);
```

{% endtab %}
{% endtabs %}

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Article fetched successfully",
  "data": {
    "id": "9f8e7d6c-5b4a-5321-8765-4321fedcba09",
    "title": "Understanding PostgreSQL Indexes — Alex Morgan",
    "slug": "understanding-postgresql-indexes-alexmorgan-7",
    "subtitle": "Understanding how indexes influence database performance",
    "contentDocument": {
      "version": 1,
      "blocks": [
        {
          "type": "paragraph",
          "children": [
            {
              "type": "text",
              "text": "Indexes help PostgreSQL locate rows without scanning an entire table."
            }
          ]
        }
      ]
    },
    "excerpt": "A practical exploration of PostgreSQL indexing, query plans, and the trade-offs between read and write performance.",
    "tags": ["postgresql", "database", "performance"],
    "readTime": 1,
    "authorId": "5b7c8232-0251-5341-8911-d6d56f3641b1",
    "status": "published",
    "scheduledAt": null,
    "publishDate": "2026-01-13T01:00:00.000Z",
    "viewCount": 180,
    "reactionCount": 3,
    "commentCount": 3,
    "shareCount": 1,
    "version": 1,
    "createdAt": "2026-01-13T00:00:00.000Z",
    "updatedAt": "2026-01-13T01:00:00.000Z",
    "coverImage": {
      "url": "[https://images.unsplash.com/photo-1518770660439-4636190af475?w=1400](https://images.unsplash.com/photo-1518770660439-4636190af475?w=1400)",
      "altText": "Electronic circuit board",
      "credit": "Unsplash"
    },
    "myReaction": null,
    "isLikedByMe": false,
    "isSavedByMe": false,
    "author": {
      "id": "5b7c8232-0251-5341-8911-d6d56f3641b1",
      "username": "alexmorgan",
      "fullname": "Alex Morgan",
      "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan](https://api.dicebear.com/9.x/avataaars/svg?seed=alexmorgan)",
      "isFollowingByMe": false
    }
  },
  "timestamp": "2026-11-22T07:16:00.000Z"
}
```

### 3. `POST /api/v1/articles/media/upload`

Upload a single inline image for the Notion-style Article editor (`ArticlesController.uploadArticleMedia`). Streams the raster file to Cloudinary under `uploads/users/<userId>/`, records a tracking row in `article_media` (`article_id = NULL`), and returns `{ id, url, publicId, createdAt }` to embed in a `ContentImageBlock`.

- **Auth required:** `Bearer` access JWT
- **Content-Type:** `multipart/form-data`
- **Form field:** `image` (`maxCount: 1`, `<= 5 MB`, `.jpg`/`.jpeg`/`.png`/`.gif`/`.webp`)

#### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/articles/media/upload \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -F "image=@./diagram.png"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const formData = new FormData();
formData.append("image", file);

const res = await fetch(`${SERVER_URL}/articles/media/upload`, {
  method: "POST",
  headers: { Authorization: `Bearer ${accessToken}` },
  body: formData,
});
```

{% endtab %}
{% endtabs %}

#### Response example (`201 Created`)

```json
{
  "success": true,
  "statusCode": 201,
  "message": "Article inline image uploaded successfully",
  "data": {
    "id": "2c7f3a1b-8d4e-4b9f-9a1c-0d5e6f7a8b9c",
    "url": "[https://res.cloudinary.com/example/image/upload/v1732260000/uploads/users/5b7c8232-0251-5341-8911-d6d56f3641b1/1732260000-diagram.png](https://res.cloudinary.com/example/image/upload/v1732260000/uploads/users/5b7c8232-0251-5341-8911-d6d56f3641b1/1732260000-diagram.png)",
    "publicId": "uploads/users/5b7c8232-0251-5341-8911-d6d56f3641b1/1732260000-diagram",
    "createdAt": "2026-11-22T09:30:00.000Z"
  },
  "timestamp": "2026-11-22T09:30:00.000Z"
}
```

#### Status codes & errors

| Status | `message`                                                                 | Cause                                                           |
| :----- | :------------------------------------------------------------------------ | :-------------------------------------------------------------- |
| `201`  | `"Article inline image uploaded successfully"`                            | Asset uploaded to Cloudinary and tracked in `article_media`.    |
| `400`  | `"An image file in the 'image' field is required"`                        | Missing multipart `image` file field.                           |
| `403`  | `"You cannot embed an inline image that does not belong to your account"` | Uploaded asset `publicId` is outside `uploads/users/<userId>/`. |

### 4. `POST /api/v1/articles/create` & `PUT /api/v1/articles/:id`

Create or update a long-form Article (`ArticlesController.createArticle`, `ArticlesController.updateArticle`). Supports `application/json` and `multipart/form-data`.

- **Auth required:** `Bearer` access JWT (for `PUT /:id`, caller must be `article.authorId`)

#### Body & multipart fields (`CreateArticleSchema` & `UpdateArticleSchema`)

| Field                         | Create (`POST /create`)                                            | Update (`PUT /:id`)                                                                                    | Type & Validation Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| :---------------------------- | :----------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`                       | Required                                                           | Optional                                                                                               | Trimmed string `5..200` chars.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `slug`                        | Optional (auto-generated as `<slugified-title>-<uuid>` if omitted) | Optional (allowed only when `currentStatus !== "published"`)                                           | Trimmed string `1..250` chars matching `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`. Must be unique across `articles.slug`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `subtitle`                    | Optional / Nullable                                                | Optional / Nullable (`null` clears)                                                                    | Trimmed string max `300` chars.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `contentDocument`             | Optional (defaults to `{ version: 1, blocks: [] }`)                | Optional                                                                                               | `ArticleContentDocumentSchema` (JSON object or JSON string in multipart). Supports all 10 `version: 1` block types (`paragraph`, `heading`, `code` with optional `filename`, `blockquote`, `callout`, `bulletList`, `orderedList`, `divider`, `image`, `table`) and `InlineMark`s (`bold`, `italic`, `code`, `strikethrough`). Max `500` blocks, max `25` inline images, max `100` list items, table max `20` cols × `100` rows (all rows must match `headers.length`), and `http:`/`https:` on links and image URLs. Empty/divider-only allowed only while `status === "draft"`. |
| `excerpt`                     | Optional / Nullable (auto-generated up to `200` chars if omitted)  | Optional / Nullable (`null` clears; regenerated if `contentDocument` changes and `excerpt` is omitted) | Trimmed string max `300` chars.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tags`                        | Optional (defaults to `[]`)                                        | Optional (`[]` clears all tags)                                                                        | Array of `0..5` strings, each `1..50` chars.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `status`                      | Optional (defaults to `"draft"`)                                   | Optional                                                                                               | `"draft"`, `"scheduled"`, or `"published"` (`published` → `scheduled` is prohibited).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `scheduledAt`                 | Required iff `status === "scheduled"`                              | Optional / Nullable                                                                                    | ISO-8601 datetime with offset (`> now`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `coverImage` (multipart file) | Optional (`maxCount: 1`)                                           | Optional (`maxCount: 1`, replaces existing cover)                                                      | Single image file (`<= 5 MB`, `.jpg`/`.jpeg`/`.png`/`.gif`/`.webp`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `coverImageAltText`           | Optional / Nullable                                                | Optional / Nullable                                                                                    | Trimmed string max `300` chars. Cannot be updated on `PUT` if no cover image exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `coverImageCredit`            | Optional / Nullable                                                | Optional / Nullable                                                                                    | Trimmed string max `300` chars. Cannot be updated on `PUT` if no cover image exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `removeCoverImage`            | Not applicable                                                     | Optional (`boolean`)                                                                                   | Set `true` to remove the existing cover image and enqueue its Cloudinary `publicId` for deletion. Cannot be `true` in the same request that uploads a new `coverImage` file.                                                                                                                                                                                                                                                                                                                                                                                                      |

#### Request examples

{% tabs %}
{% tab title="curl (JSON Create)" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/articles/create \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Designing Transactional Outboxes in PostgreSQL",
    "subtitle": "How Writespace coordinates Drizzle transactions and BullMQ workers",
    "status": "published",
    "tags": ["postgresql", "bullmq", "architecture"],
    "contentDocument": {
      "version": 1,
      "blocks": [
        {
          "type": "heading",
          "level": 2,
          "children": [{ "type": "text", "text": "Why Use an Outbox?" }]
        },
        {
          "type": "paragraph",
          "children": [
            { "type": "text", "text": "A transactional outbox writes domain events in the same database transaction as the business mutation." }
          ]
        }
      ]
    }
  }'
```

{% endtab %}
{% tab title="Fetch (Multipart Create with Cover Image)" %}

```typescript
const formData = new FormData();
formData.append("title", "Designing Transactional Outboxes in PostgreSQL");
formData.append("status", "published");
formData.append("tags", JSON.stringify(["postgresql", "bullmq"]));
formData.append(
  "contentDocument",
  JSON.stringify({
    version: 1,
    blocks: [
      {
        type: "paragraph",
        children: [{ type: "text", text: "Full article body..." }],
      },
    ],
  }),
);
formData.append("coverImage", coverFile);
formData.append("coverImageAltText", "Outbox architecture diagram");
formData.append("coverImageCredit", "Writespace Engineering");

const res = await fetch(`${SERVER_URL}/articles/create`, {
  method: "POST",
  headers: { Authorization: `Bearer ${accessToken}` },
  body: formData,
});
```

{% endtab %}
{% endtabs %}

#### Status codes & errors (`POST /create` & `PUT /:id`)

| Status        | `message`                                                                                                               | Cause                                                                                                 |
| :------------ | :---------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `201` / `200` | `"Article created successfully"` / `"Article updated successfully"`                                                     | Returns full hydrated Article object in `data`.                                                       |
| `400`         | `"An Article must contain content before it can be scheduled or published"`                                             | Empty or divider-only `contentDocument` when `status` is `"scheduled"` or `"published"`.              |
| `400`         | `"Published Article slugs cannot be changed until URL redirects are supported"`                                         | Attempted to change `slug` on an already `"published"` Article.                                       |
| `400`         | `"A cover image cannot be uploaded and removed in the same update"`                                                     | Both `removeCoverImage: true` and a `coverImage` file were supplied.                                  |
| `400`         | `"Cover image metadata cannot be updated without a cover image"`                                                        | Supplied `coverImageAltText` or `coverImageCredit` on `PUT /:id` when the Article has no cover image. |
| `400`         | `"One or more inline images were not found, do not belong to your account, or are already attached to another Article"` | Inline `image` block `publicId` is missing from `article_media` or already bound to another Article.  |
| `403`         | `"You are not authorized to edit this Article"`                                                                         | Caller is not `article.authorId`.                                                                     |
| `403`         | `"You cannot embed an inline image that does not belong to your account"`                                               | Inline `image` block `publicId` does not start with `uploads/users/<userId>/`.                        |
| `409`         | `"An Article with this slug already exists"`                                                                            | Duplicate slug in `articles`.                                                                         |
| `409`         | `"Article was modified by another request. Please refresh and try again."`                                              | Optimistic concurrency `version` conflict on `PUT /:id`.                                              |

### 5. `DELETE /api/v1/articles/:id`, `POST /api/v1/articles/:id/like` & `POST /api/v1/articles/:id/share`

| Method & Path                     | Auth                      | Request Body                                                                                                                                                                                                                           | `200 OK` Response `data`                                                                                                                     | Error Codes                                                                          |
| :-------------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| `DELETE /api/v1/articles/:id`     | `Bearer` JWT (Owner only) | None (also deletes attached `article_media` rows and queues Cloudinary cleanup for both cover and inline images)                                                                                                                       | `null` (`"message": "Article deleted successfully"`)                                                                                         | `403` `"You are not authorized to delete this Article"`; `404` `"Article not found"` |
| `POST /api/v1/articles/:id/like`  | `Bearer` JWT              | None                                                                                                                                                                                                                                   | `{ "status": "liked" \| "unliked" }` (`"message": "Article liked"` or `"Article unliked"`)                                                   | `404` `"Article not found"` (if missing or unpublished)                              |
| `POST /api/v1/articles/:id/share` | `Bearer` JWT              | `{ "platform"?: string }` — must be one of: `"linkedin"`, `"x"`, `"twitter"` (normalized to `"x"`), `"whatsapp"`, `"facebook"`, `"reddit"`, `"telegram"`, `"bluesky"`, `"pinterest"`, `"email"`, `"generic"` (defaults to `"generic"`) | `{ "url": "https://www.linkedin.com/sharing/share-offsite/?url=...", "platform": "linkedin" }` (`"message": "Article share link generated"`) | `400` `"Unsupported sharing platform: <platform>"`; `404` `"Article not found"`      |

#### Request example (`POST /api/v1/articles/:id/share`)

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/articles/9f8e7d6c-5b4a-5321-8765-4321fedcba09/share \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{ "platform": "linkedin" }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/articles/${articleId}/share`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ platform: "linkedin" }),
});
```

{% endtab %}
{% endtabs %}

### Key decisions & rationale

- **Why does `articleService.likeArticle` and `shareArticle` call `this.getPublishedArticle(articleId, userId)` first?** Because `getArticleById` allows an Article owner to read their own draft or scheduled Article, `getPublishedArticle` explicitly verifies `article.status === "published"` (`src/modules/articles/articles.service.ts`) so an author cannot accidentally like or share their own unpublished draft.

## Gotchas & edge cases

- **Replacing a cover image does not inherit the previous image's `altText` or `credit`:** In `ArticleCommandService.updateArticle` (`src/modules/articles/services/article-command.service.ts`), when a new `coverImage` file is uploaded, `altText` and `credit` are taken from the current request (`data.coverImageAltText ?? null`, `data.coverImageCredit ?? null`). Send the new `coverImageAltText` and `coverImageCredit` alongside the replacement file.

## Related

- [Users Endpoints](./users.md)
- [Post Endpoints](./posts.md)
- [Interaction & Comment Endpoints](./interactions.md)

---

_Last verified against: v1.0.0 (editor/notion_compatable, 2026-11-22)_
