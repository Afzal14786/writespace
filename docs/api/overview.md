---
description: First-party scope, base URLs, content types, response envelopes, and route prefixes for the Writespace v1 API.
---

# API Overview & First-Party Scope

![First-Party API Reference section banner](../assets/banners/api.svg)

> **Scope:** This API is first-party only. It is consumed exclusively
> by the Writespace web/native client (CLIENT_URL). It is not a
> public integration surface and behavior may change without a
> deprecation cycle.

> **Purpose:** Define the base URLs, request/response envelopes, content types, and route prefixes for the Writespace first-party client (`CLIENT_URL`).
> **Audience:** First-party web/native client developers and internal backend developers.
> **Prerequisites:** Read [System Mental Model](../concepts/overview.md).

## Overview

The Writespace HTTP API is mounted at `/api/v1` in `src/app.ts` and `src/routes/index.ts`, sharing the Node.js HTTP server (`PORT=8000`) with the Socket.IO real-time notification server (`src/server.ts`). All endpoints—except `/health`, `/uploads/*`, `/api/v1/users/check-username`, `/api/v1/posts/public/:id/preview`, `/api/v1/articles/public/:slug/preview`, and the authentication/OAuth entry routes—require a valid `Bearer` access JWT bound to an active session in `auth_sessions`.

## Base URLs & transport protocols

| Environment                        | REST Base URL (`SERVER_URL`)                                   | Health & Static Root    | Socket.IO Endpoint               | CORS Allowed Origin (`CLIENT_URL`)            |
| :--------------------------------- | :------------------------------------------------------------- | :---------------------- | :------------------------------- | :-------------------------------------------- |
| **Local Development**              | `http://localhost:8000/api/v1`                                 | `http://localhost:8000` | `ws://localhost:8000/socket.io/` | `http://localhost:5173` (`credentials: true`) |
| **Production (Intended — Path A)** | `https://<domain>/api/v1` (via host Nginx -> `127.0.0.1:8000`) | `https://<domain>`      | `wss://<domain>/socket.io/`      | Production `CLIENT_URL` (`credentials: true`) |

## Request & response conventions

### Content types

- **`application/json`:** Default request and response format (`express.json()` in `src/app.ts`).
- **`multipart/form-data`:** Supported on content and profile write endpoints that accept image uploads:
  - `POST /api/v1/posts/create` and `PUT /api/v1/posts/:id` (field `media`, up to 5 images)
  - `POST /api/v1/articles/create` and `PUT /api/v1/articles/:id` (field `coverImage`, up to 1 image)
  - `PUT /api/v1/users/:id` (fields `profileImage` max 1, `bannerImage` max 1)
  - When submitting `multipart/form-data` to Post or Article routes, serialize complex fields (`contentDocument`, `tags`, `removeMediaIds`, `removeCoverImage`) as JSON strings (`src/modules/posts/posts.controller.ts`, `src/modules/articles/articles.controller.ts`).
- **`image/png`:** Returned as a binary buffer by `GET /api/v1/users/og/:username` (`src/modules/users/user.controller.ts`).
- **`text/html`:** Returned by `botInterceptor` (`src/shared/middlewares/bot-interceptor.middleware.ts`) when a social-media crawler requests `GET /post/:id` or `GET /profile/:username`.

### Standard JSON response envelope (`ApiResponse<T>`)

All JSON API controllers wrap successful responses using `ApiResponse<T>` (`src/shared/utils/api-response.ts`):

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Human-readable result message",
  "data": {},
  "timestamp": "2026-11-17T06:45:00.000Z"
}
```

> **Note:** `GET /health` (`src/app.ts`) bypasses `ApiResponse` and returns `{ "status": "OK", "timestamp": "...", "uptime": 123.45 }`. Error responses use the `errorHandler` envelope documented in [Error Envelope & Status Codes](./errors.md).

## Route prefix map (`src/routes/index.ts`)

| Prefix                                                      | Source Router                                      | Reference Page                                                      |
| ----------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| `/health`, `/uploads/*`, `/post/:id`, `/profile/:username`  | `src/app.ts`, `bot-interceptor.middleware.ts`      | [Endpoints](./endpoints/README.md) Reference                        |
| `/api/v1/auth`                                              | `src/modules/auth/auth.routes.ts`                  | [Auth & Session](./endpoints/auth.md) Endpoints                     |
| `/api/v1/sessions`                                          | `src/modules/sessions/session.routes.ts`           | [Auth & Session](./endpoints/auth.md) Endpoints                     |
| `/api/v1/users`                                             | `src/modules/users/user.routes.ts`                 | [User & Follow](./endpoints/users.md) Endpoints                     |
| `/api/v1/posts`                                             | `src/modules/posts/posts.routes.ts`                | [Post](./endpoints/posts.md) Endpoints                              |
| `/api/v1/articles`                                          | `src/modules/articles/articles.routes.ts`          | [Article](./endpoints/articles.md) Endpoints                        |
| `/api/v1/interactions`                                      | `src/modules/interactions/interactions.routes.ts`  | [Interaction & Comment](./endpoints/interactions.md) Endpoints      |
| `/api/v1/notifications`, `/api/v1/notification-preferences` | `src/modules/notification/notification*.routes.ts` | [Notification & Preference](./endpoints/notifications.md) Endpoints |

**Not documented in v1**  
AI endpoints exist at `/api/v1/ai/*` but are not documented in v1 — see [modules/ai](../modules/ai.md).

## Key decisions & rationale

- **Single version prefix (`/api/v1`):** All REST routes mount under `/api/v1` (`src/app.ts`) behind `apiLimiter` (300 requests per 15 minutes per IP). Because the API is consumed solely by our own first-party frontend (`CLIENT_URL`), breaking contract changes are coordinated directly between the frontend and backend repositories.

## Gotchas & edge cases

- **CORS credentials requirement:** Because `src/app.ts` configures `cors({ origin: env.CLIENT_URL, credentials: true })`, the browser client must set `credentials: "include"` on fetch requests to `/api/v1/auth/*` and `/api/v1/sessions/*` so the HttpOnly `refreshToken` cookie is sent and received.

## Related

- [Frontend Authentication & Token Flow](./authentication.md)
- [Authorization & Roles](./authorization.md)
- [Error Envelope & Status Codes](./errors.md)
- [Endpoints Reference](./endpoints/README.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
