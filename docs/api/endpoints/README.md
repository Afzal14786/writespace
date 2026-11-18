---
description: Master index of all 63 HTTP endpoints across the Writespace v1 backend.
---

# Endpoints Reference

> **Purpose:** Provide a single scannable lookup table of every HTTP endpoint in Writespace v1, grouped by module and linked to its detailed contract specification.
> **Audience:** First-party web/native client developers and internal backend developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](../overview.md).

## Overview

Writespace v1 exposes **63 HTTP routes** across `src/app.ts` and `src/routes/index.ts` (excluding the experimental v2 `/api/v1/ai/*` routes). Every endpoint below is documented with its exact parameter schemas, `curl` + `fetch` examples, and response/error envelopes in the linked module reference pages.

## Root & crawler routes (`src/app.ts` & `bot-interceptor.middleware.ts`)

These four routes are mounted directly on the root Express application outside `/api/v1`:

| Method | Path                 | Auth Required               | Purpose                                                                                                                                                |
| :----- | :------------------- | :-------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/health`            | None                        | Liveness and Docker healthcheck returning `{ status: "OK", timestamp, uptime }`.                                                                       |
| `GET`  | `/uploads/*`         | None                        | Static file serving from the local `uploads/` directory (`express.static("uploads")`).                                                                 |
| `GET`  | `/post/:id`          | None (Crawler `User-Agent`) | Returns Open Graph HTML for a published Post when requested by a social crawler bot (`botInterceptor`). Passes through to `404` for standard browsers. |
| `GET`  | `/profile/:username` | None (Crawler `User-Agent`) | Returns Open Graph HTML for a user profile (excluding `/profile/me`) when requested by a social crawler bot (`botInterceptor`).                        |

### `GET /health` reference

```bash
curl -s http://localhost:8000/health
```

```json
{
  "status": "OK",
  "timestamp": "2026-11-17T06:45:00.000Z",
  "uptime": 184.512
}
```

## `/api/v1` Endpoints Master Index

### 1. [Notification & Preference Endpoints](./notifications.md) (10 endpoints)

| Method   | Full Path                                       | Auth       | Summary                                                                           |
| -------- | ----------------------------------------------- | ---------- | --------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/notifications`                         | Bearer JWT | List cursor-paginated inbox notifications with view/unread/category/type filters. |
| `GET`    | `/api/v1/notifications/unread-count`            | Bearer JWT | Get active unread notification count for the bell badge.                          |
| `GET`    | `/api/v1/notifications/:notificationId`         | Bearer JWT | Get a single inbox notification by UUID.                                          |
| `PATCH`  | `/api/v1/notifications/:notificationId/read`    | Bearer JWT | Mark a single notification as read (idempotent).                                  |
| `POST`   | `/api/v1/notifications/read-all`                | Bearer JWT | Mark all active unread notifications as read.                                     |
| `POST`   | `/api/v1/notifications/:notificationId/dismiss` | Bearer JWT | Dismiss an active notification from the inbox.                                    |
| `POST`   | `/api/v1/notifications/:notificationId/restore` | Bearer JWT | Restore a dismissed or archived notification to active.                           |
| `DELETE` | `/api/v1/notifications/:notificationId`         | Bearer JWT | Soft-delete a notification from the inbox (`deleted_at`).                         |
| `GET`    | `/api/v1/notification-preferences`              | Bearer JWT | Get effective in-app notification preferences (social, security).                 |
| `PATCH`  | `/api/v1/notification-preferences`              | Bearer JWT | Update editable in-app category preferences (social).                             |

### 2. [Auth & Session Endpoints](./auth.md) (17 endpoints)

| Method   | Full Path                        | Auth                           | Summary                                                                 |
| -------- | -------------------------------- | ------------------------------ | ----------------------------------------------------------------------- |
| `POST`   | `/api/v1/auth/register`          | None (IP + Email rate-limited) | Initiate registration and send 6-digit OTP email.                       |
| `POST`   | `/api/v1/auth/verify-email`      | None (IP + Email rate-limited) | Verify registration OTP, create user account, and issue session tokens. |
| `POST`   | `/api/v1/auth/login`             | None (IP + Email rate-limited) | Authenticate with email + password and issue session tokens.            |
| `POST`   | `/api/v1/auth/refresh-token`     | Cookie or Body `refreshToken`  | Rotate refresh token and issue a new `accessToken`.                     |
| `POST`   | `/api/v1/auth/logout`            | Cookie or Body `refreshToken`  | Revoke the session associated with the refresh token and clear cookie.  |
| `POST`   | `/api/v1/auth/forgot-password`   | None (IP + Email rate-limited) | Send a 1-hour password-reset link if the email exists.                  |
| `POST`   | `/api/v1/auth/reset-password`    | None (IP rate-limited)         | Consume reset token, update password, and revoke all active sessions.   |
| `PUT`    | `/api/v1/auth/update-password`   | Bearer JWT                     | Backward-compatible alias for `PUT /api/v1/users/me/password`.          |
| `GET`    | `/api/v1/auth/google`            | None                           | Initiate Google OAuth 2.0 redirect flow.                                |
| `GET`    | `/api/v1/auth/google/callback`   | OAuth State + Cookie           | Complete Google OAuth 2.0 flow and redirect to `CLIENT_URL`.            |
| `GET`    | `/api/v1/auth/github`            | None                           | Initiate GitHub OAuth 2.0 redirect flow.                                |
| `GET`    | `/api/v1/auth/github/callback`   | OAuth State + Cookie           | Complete GitHub OAuth 2.0 flow and redirect to `CLIENT_URL`.            |
| `GET`    | `/api/v1/sessions`               | Bearer JWT                     | List all active sessions for the authenticated user.                    |
| `GET`    | `/api/v1/sessions/:sessionId`    | Bearer JWT                     | Get a single session belonging to the authenticated user.               |
| `DELETE` | `/api/v1/sessions/:sessionId`    | Bearer JWT                     | Revoke a specific session (clears cookie if current session).           |
| `POST`   | `/api/v1/sessions/revoke-others` | Bearer JWT                     | Revoke all other sessions while keeping the current session active.     |
| `POST`   | `/api/v1/sessions/revoke-all`    | Bearer JWT                     | Revoke all sessions including the current session and clear cookie.     |

### 3. [User & Follow Endpoints](./users.md) (9 endpoints)

| Method   | Full Path                         | Auth                        | Summary                                                                |
| -------- | --------------------------------- | --------------------------- | ---------------------------------------------------------------------- |
| `GET`    | `/api/v1/users/check-username`    | None                        | Check whether a username is available (with up to 3 suggestions).      |
| `GET`    | `/api/v1/users/search`            | Bearer JWT                  | Search active users by `username` or `fullname` (ILIKE, max 5).        |
| `GET`    | `/api/v1/users/me`                | Bearer JWT                  | Get the authenticated user's `PublicUser` record.                      |
| `PUT`    | `/api/v1/users/me/password`       | Bearer JWT                  | Change password and revoke all other active sessions.                  |
| `GET`    | `/api/v1/users/profile/:username` | Bearer JWT                  | Get another active user's `PublicProfile` and `isFollowingByMe`.       |
| `PUT`    | `/api/v1/users/:id`               | Bearer JWT (Owner or Admin) | Update personal info, social links, `profileImage`, and `bannerImage`. |
| `DELETE` | `/api/v1/users/:id`               | Bearer JWT (Owner or Admin) | Suspend account (`status = 'suspended'`) and revoke all sessions.      |
| `POST`   | `/api/v1/users/:id/follow`        | Bearer JWT                  | Toggle follow/unfollow relationship (`followed` / `unfollowed`).       |
| `GET`    | `/api/v1/users/og/:username`      | Bearer JWT                  | Generate and stream a 1200x630 `image/png` Open Graph card.            |

### 4. [Post Endpoints](./posts.md) (8 endpoints)

| Method   | Full Path                          | Auth               | Summary                                                              |
| -------- | ---------------------------------- | ------------------ | -------------------------------------------------------------------- |
| `GET`    | `/api/v1/posts/public/:id/preview` | None               | Get public social preview metadata for a published Post.             |
| `GET`    | `/api/v1/posts`                    | Bearer JWT         | Get cursor-paginated feed of published Posts (optional `authorId`).  |
| `GET`    | `/api/v1/posts/:id`                | Bearer JWT         | Get a single Post by UUID (draft/scheduled visible to owner only).   |
| `POST`   | `/api/v1/posts/create`             | Bearer JWT         | Create a Post (JSON or multipart with up to 5 media images).         |
| `PUT`    | `/api/v1/posts/:id`                | Bearer JWT (Owner) | Update a Post, lifecycle status, tags, and media attachments.        |
| `DELETE` | `/api/v1/posts/:id`                | Bearer JWT (Owner) | Permanently delete a Post and enqueue Cloudinary media cleanup.      |
| `POST`   | `/api/v1/posts/:id/like`           | Bearer JWT         | Toggle `'like'` reaction on a published Post.                        |
| `POST`   | `/api/v1/posts/:id/share`          | Bearer JWT         | Generate a platform share URL for a published Post and record share. |

### 5. [Article Endpoints](./articles.md) (9 endpoints)

| Method   | Full Path                               | Auth               | Summary                                                                  |
| -------- | --------------------------------------- | ------------------ | ------------------------------------------------------------------------ |
| `GET`    | `/api/v1/articles/public/:slug/preview` | None               | Get public social preview metadata for a published Article by slug.      |
| `GET`    | `/api/v1/articles`                      | Bearer JWT         | Get cursor-paginated feed of published Articles (optional `authorId`).   |
| `GET`    | `/api/v1/articles/id/:id`               | Bearer JWT         | Get an Article by database UUID (draft/scheduled visible to owner only). |
| `GET`    | `/api/v1/articles/:slug`                | Bearer JWT         | Get an Article by slug (draft/scheduled visible to owner only).          |
| `POST`   | `/api/v1/articles/create`               | Bearer JWT         | Create an Article (JSON or multipart with optional `coverImage`).        |
| `PUT`    | `/api/v1/articles/:id`                  | Bearer JWT (Owner) | Update an Article, slug (if unpublished), status, and cover image.       |
| `DELETE` | `/api/v1/articles/:id`                  | Bearer JWT (Owner) | Permanently delete an Article and enqueue cover image cleanup.           |
| `POST`   | `/api/v1/articles/:id/like`             | Bearer JWT         | Toggle `'like'` reaction on a published Article.                         |
| `POST`   | `/api/v1/articles/:id/share`            | Bearer JWT         | Generate a platform share URL (11 platforms) and record share.           |

### 6. [Interaction & Comment Endpoints](./interactions.md) (24 endpoints)

| Method   | Full Path                                              | Auth                         | Summary                                                                  |
| -------- | ------------------------------------------------------ | ---------------------------- | ------------------------------------------------------------------------ |
| `GET`    | `/api/v1/interactions/content/:contentItemId/comments` | Bearer JWT                   | List top-level comments on a published Post or Article.                  |
| `POST`   | `/api/v1/interactions/content/:contentItemId/comments` | Bearer JWT                   | Create a comment or reply (`parentCommentId`) on a Post or Article.      |
| `GET`    | `/api/v1/interactions/comments/:postId`                | Bearer JWT                   | Legacy alias for listing top-level comments on a content item.           |
| `POST`   | `/api/v1/interactions/comments/:postId`                | Bearer JWT                   | Legacy alias for creating a comment or reply on a content item.          |
| `GET`    | `/api/v1/interactions/comments/:commentId/replies`     | Bearer JWT                   | List direct replies to a comment (cursor-paginated).                     |
| `GET`    | `/api/v1/interactions/comments/:commentId/detail`      | Bearer JWT                   | Get a single comment by UUID.                                            |
| `PUT`    | `/api/v1/interactions/comments/:commentId`             | Bearer JWT (Author)          | Edit comment text (`isEdited = true`).                                   |
| `DELETE` | `/api/v1/interactions/comments/:commentId`             | Bearer JWT (Author or Admin) | Delete a comment and its nested replies (CASCADE).                       |
| `POST`   | `/api/v1/interactions/posts/:postId/reaction`          | Bearer JWT                   | Set or change a 7-type reaction on a Post or Article.                    |
| `DELETE` | `/api/v1/interactions/posts/:postId/reaction`          | Bearer JWT                   | Remove the caller's reaction from a Post or Article.                     |
| `POST`   | `/api/v1/interactions/comments/:commentId/reaction`    | Bearer JWT                   | Set or change a 7-type reaction on a comment.                            |
| `DELETE` | `/api/v1/interactions/comments/:commentId/reaction`    | Bearer JWT                   | Remove the caller's reaction from a comment.                             |
| `POST`   | `/api/v1/interactions/users/:userId/follow`            | Bearer JWT                   | Follow a user (idempotent).                                              |
| `DELETE` | `/api/v1/interactions/users/:userId/follow`            | Bearer JWT                   | Unfollow a user (idempotent).                                            |
| `GET`    | `/api/v1/interactions/users/:userId/follow`            | Bearer JWT                   | Check whether the caller follows `:userId`.                              |
| `POST`   | `/api/v1/interactions/content/:contentItemId/save`     | Bearer JWT                   | Bookmark a Post or Article (idempotent).                                 |
| `DELETE` | `/api/v1/interactions/content/:contentItemId/save`     | Bearer JWT                   | Remove a Post or Article bookmark (idempotent).                          |
| `GET`    | `/api/v1/interactions/saved-content`                   | Bearer JWT                   | List cursor-paginated saved Posts and Articles (`contentType` included). |
| `POST`   | `/api/v1/interactions/posts/:postId/save`              | Bearer JWT                   | Legacy Post-only bookmark endpoint.                                      |
| `DELETE` | `/api/v1/interactions/posts/:postId/save`              | Bearer JWT                   | Legacy Post-only unsave endpoint.                                        |
| `GET`    | `/api/v1/interactions/saved-posts`                     | Bearer JWT                   | Legacy Post-only saved items list.                                       |
| `POST`   | `/api/v1/interactions/posts/:postId/share`             | Bearer JWT                   | Record a share interaction on a Post.                                    |
| `GET`    | `/api/v1/interactions/posts/:postId/shares`            | Bearer JWT                   | List cursor-paginated share records for a content item.                  |
| `GET`    | `/api/v1/interactions/posts/:postId/my-shares`         | Bearer JWT                   | List share records created by the caller for a content item.             |

## Key decisions & rationale

- **Why keep `/api/v1/articles/id/:id` separate from `/api/v1/articles/:slug`?** As noted in `src/modules/articles/articles.routes.ts`, placing UUID lookups under `/id/:id` prevents route ambiguity between an Article slug (which can end in a UUID suffix) and a raw database UUID.

## Gotchas & edge cases

- **Static routes are registered before dynamic parameter routes:** In `articles.routes.ts`, `/public/:slug/preview` and `/id/:id` are registered before `/:slug`. In `notification.routes.ts`, `/unread-count` and `/read-all` are registered before `/:notificationId`. In `session.routes.ts`, `/revoke-others` and `/revoke-all` are registered before `/:sessionId`.

## Related

- [Notification Endpoints](./notifications.md)
- [Auth Endpoints](./auth.md)
- [Post Endpoints](./posts.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
