---
description: Version history and contract evolution of the Writespace first-party REST and Socket.IO APIs.
---

# API Changelog

> **Purpose:** Track the structural evolution of the `/api/v1` REST surface and Socket.IO event contract across Writespace releases.
> **Audience:** First-party web/native client developers and internal backend developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md).

## Overview

Because the Writespace API is a **first-party-only** contract consumed exclusively by the Writespace web and native client (`CLIENT_URL`), this changelog tracks the active v1 contract and the legacy compatibility aliases retained in `v1.0.0`.

## `v1.0.0` (`12bc4d7`, `2026-11-17`) — Baseline Release

### 1. Shared content identity (`content_items`) & Articles API

- **Added `/api/v1/articles/*` (9 endpoints):** Full CRUD, slug and UUID lookup (`/articles/:slug` and `/articles/id/:id`), public crawler preview (`/articles/public/:slug/preview`), cover-image upload/removal, like toggling, and 11-platform share link generation (`src/modules/articles/articles.routes.ts`).
- **Structured `ContentDocument` (`version: 1`) on Posts and Articles:** Replaced raw text/HTML bodies with block-based JSONB (`paragraph` blocks with `text`, `link`, and `mention` inline nodes, plus `code` blocks).
- **Generic content interaction routes (`/api/v1/interactions/content/:contentItemId/*`):**
  - Added `GET / POST /api/v1/interactions/content/:contentItemId/comments` (`src/modules/interactions/interactions.routes.ts`).
  - Added `POST / DELETE /api/v1/interactions/content/:contentItemId/save` and `GET /api/v1/interactions/saved-content` (returning both Posts and Articles with `contentType`).

### 2. Server-managed sessions & dual-client auth (`web` vs. `native`)

- **Added `/api/v1/sessions/*` (5 endpoints):** Active session listing (`GET /sessions`), single session inspection (`GET /sessions/:sessionId`), single session revocation (`DELETE /sessions/:sessionId`), other-session revocation (`POST /sessions/revoke-others`), and account-wide revocation (`POST /sessions/revoke-all`).
- **Session-bound `HS256` access tokens & hashed refresh token rotation:** Access tokens now include `sid` (`auth_sessions.id`) verified on every HTTP and Socket.IO request. Refresh tokens are 64-hex-character opaque credentials rotated on every call to `POST /api/v1/auth/refresh-token`, with automatic session revocation on reuse detection.
- **`x-client-type` header support (`web` vs. `native`):** Web clients receive `refreshToken` in an `HttpOnly` cookie guarded by `requireTrustedOriginForCookieAuth`; native clients (`x-client-type: native`) receive and submit `refreshToken` in the JSON body.
- **Canonical password change route:** Added `PUT /api/v1/users/me/password` (retaining `PUT /api/v1/auth/update-password` as an alias).

### 3. Durable notification inbox, preferences & Socket.IO realtime contract

- **Added `/api/v1/notifications/*` (8 endpoints) and `/api/v1/notification-preferences` (2 endpoints):** Cursor-paginated inbox retrieval, unread count, single notification lookup, mark-as-read, mark-all-as-read, dismiss, restore, soft-delete, and category-level in-app preference management (`social`, `security`).
- **Added Socket.IO server (`notification-socket.server.ts`):** Emits `notification.connection.ready` (`{ syncRequired: true }`), `notification.created`, `notification.updated` (for 5-minute grouped Post reactions), and `notification.unread-count.updated` to authenticated private rooms (`user:<userId>`).

### 4. Legacy compatibility aliases retained in `v1.0.0`

The following routes remain mounted in `v1.0.0` for backward compatibility with earlier frontend views; new client code should prefer the canonical equivalents:

| Legacy Route / Field                                                                              | Canonical v1 Replacement                                                                                     | Behavior in `v1.0.0`                                                                                  |
| :------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `PUT /api/v1/auth/update-password`                                                                | `PUT /api/v1/users/me/password`                                                                              | Delegates directly to `UserController.updatePassword`.                                                |
| `POST /api/v1/users/:id/follow`                                                                   | `POST / DELETE /api/v1/interactions/users/:userId/follow`                                                    | Toggles follow state (`{ status: "followed" \| "unfollowed" }`) instead of idempotent set/unset.      |
| `GET / POST /api/v1/interactions/comments/:postId`                                                | `GET / POST /api/v1/interactions/content/:contentItemId/comments`                                            | Passes `:postId` directly as `contentItemId` (works for both Posts and Articles).                     |
| `POST / DELETE /api/v1/interactions/posts/:postId/save`<br>`GET /api/v1/interactions/saved-posts` | `POST / DELETE /api/v1/interactions/content/:contentItemId/save`<br>`GET /api/v1/interactions/saved-content` | Restricts saves/queries strictly to `content_type = 'post'` and uses `{ createdAt, postId }` cursors. |
| `comment.postId` & `comment.likeCount` in comment JSON                                            | `comment.contentItemId` & `comments.reaction_count`                                                          | Returned alongside `contentItemId` and `reactionType` in `CommentRepository` responses.               |

## Key decisions & rationale

- **Preserving legacy `:postId` interaction routes during the `content_items` transition:** Keeping the old route paths active while adding `/content/:contentItemId/*` allowed the backend to migrate to the shared `content_items` schema (`ADR-0001`) without breaking existing Post UI components.

## Gotchas & edge cases

- **`/api/v1/ai/*` routes:** Mounted in `src/routes/index.ts` for v2 experimental development; excluded from the v1 contract (see [AI Integration (Gemini) — Coming in v2](../modules/ai.md)).

## Related

- [API Overview & First-Party Scope](./overview.md)
- [Endpoints Reference](./endpoints/README.md)
- [Documentation Changelog](../reference/changelog.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
