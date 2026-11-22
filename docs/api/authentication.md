---
description: How the Writespace web and native clients authenticate, manage session-bound access JWTs, and rotate refresh credentials.
---

# Frontend Authentication & Token Flow

> **Purpose:** Specify how the Writespace first-party web and native clients authenticate requests, send client metadata headers, and rotate refresh tokens.
> **Audience:** First-party web and native client developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md) and [Authentication & Sessions](../modules/auth.md).

## Overview

Writespace uses a two-token authentication model backed by `auth_sessions` and `refresh_tokens` (`src/modules/auth/auth.controller.ts`, `src/modules/sessions/session.service.ts`):

1. **Access Token (`accessToken`):** Short-lived `HS256` JWT (`JWT_ACCESS_EXPIRE`, default `15m`) returned in the JSON response body on login, OTP verification, and token refresh. Sent by the client in the `Authorization: Bearer <accessToken>` header on REST requests and in `handshake.auth.token` on Socket.IO connections.
2. **Refresh Token (`refreshToken`):** 64-character hexadecimal opaque credential (`32` random bytes) bound to the session's idle timeout (`SESSION_IDLE_TIMEOUT_SECONDS`, default `604800s` / 7 days) and absolute timeout (`SESSION_ABSOLUTE_TIMEOUT_SECONDS`, default `2592000s` / 30 days).

## Web vs. Native client transport (`x-client-type`)

`getAuthSessionContext(req)` in `src/modules/auth/auth.controller.ts` inspects the `x-client-type` request header to determine how `refreshToken` is delivered and read:

| Client Mode               | `x-client-type` Header | How `refreshToken` is Issued (`verify-email`, `login`, `refresh-token`)                                                                                                                          | How `refreshToken` is Sent (`refresh-token`, `logout`)                                                                                                       | Origin CSRF Check (`requireTrustedOriginForCookieAuth`)                                                                           |
| :------------------------ | :--------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| **Web Browser (Default)** | Omitted or `"web"`     | Set in `HttpOnly` cookie `refreshToken` (`path: "/"`, `maxAge: 604800000`, `secure: true` & `sameSite: "none"` in prod; `secure: false` & `sameSite: "lax"` in dev). **Omitted** from JSON body. | Sent automatically via browser `Cookie: refreshToken=<hex>` (`credentials: "include"`). (Fallback: also checks `req.body.refreshToken` if cookie is absent.) | **Enforced** whenever `refreshToken` cookie is present: `Origin` (or fallback `Referer`) must equal `new URL(CLIENT_URL).origin`. |
| **Native App**            | `"native"`             | Returned in JSON response body (`data.refreshToken`). **No cookie is set.**                                                                                                                      | Sent in JSON request body: `{ "refreshToken": "<64-hex>" }`.                                                                                                 | Bypassed when no `refreshToken` cookie is present on the request.                                                                 |

### Optional authentication (`optionalAuthenticate`)

Public-readable endpoints (published feeds, single Articles/Posts, public profiles, profile OG images, suggested authors, and visible comments) use `optionalAuthenticate` (`src/shared/middlewares/auth.middleware.ts`):

- **No `Authorization` header:** Leaves `req.user = undefined` and continues so unauthenticated visitors and Next.js SSR crawlers can read published content (`myReaction: null`, `isLikedByMe: false`, `isSavedByMe: false`, `isFollowingByMe: false`).
- **`Authorization` header present:** Validates the `HS256` JWT and `auth_sessions` row strictly, returning the exact same `401 Unauthorized` errors (`"Token expired"`, `"Invalid token"`, `"Session expired or revoked"`) as `authenticate`. This ensures the first-party HTTP interceptor triggers its single-flight refresh flow instead of silently degrading an authenticated user into a guest view.

{% hint style="warning" %}
**Invalid `x-client-type` values fail with `400 Bad Request`:** Supplying any value other than `"web"` or `"native"` (case-insensitive) in `x-client-type` throws `400 Bad Request` (`"Invalid client type. Expected web or native."` in `src/modules/auth/auth.controller.ts`).
{% endhint %}

### Optional descriptive session headers

When calling `POST /api/v1/auth/verify-email` or `POST /api/v1/auth/login`, the client may supply descriptive device headers recorded on `auth_sessions` (`src/modules/auth/auth.controller.ts`, `src/modules/sessions/session.service.ts`):

- `x-client-platform`: Normalized up to 50 chars (falls back to `sec-ch-ua-platform`).
- `x-device-label`: Normalized up to 100 chars (defaults to `"Web browser"` for `web` or `"Native application"` for `native`, and is displayed in `GET /api/v1/sessions`).

## Access token payload & validation (`authenticate`)

Every access JWT is signed with `env.JWT_ACCESS_SECRET` (`HS256`) and carries three claims (`src/modules/auth/interface/auth.interface.ts`):

```json
{
  "id": "5b7c8232-0251-5341-8911-d6d56f3641b1",
  "role": "user",
  "sid": "91c4e8a0-4d12-4b88-9c1a-77e2d1a0f8c3",
  "iat": 1763361900,
  "exp": 1763362800
}
```

When `authenticate` (`src/shared/middlewares/auth.middleware.ts`) runs, it returns `401 Unauthorized` with specific error messages that the frontend interceptor can branch on:

| Condition                                                           | HTTP Status | `message` in Error JSON                        | Frontend Action                                                             |
| ------------------------------------------------------------------- | ----------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| Missing `Authorization: Bearer <token>` header                      | `401`       | `"No token provided, authorization denied"`    | Prompt sign-in.                                                             |
| Access JWT `exp` has passed (`TokenExpiredError`)                   | `401`       | `"Token expired"`                              | Call `POST /api/v1/auth/refresh-token` once and retry the original request. |
| Malformed JWT or bad signature (`JsonWebTokenError`)                | `401`       | `"Invalid token"` or `"Invalid token payload"` | Clear local auth state and redirect to sign-in.                             |
| Session revoked, idle/absolute expired, or account suspended/banned | `401`       | `"Session expired or revoked"`                 | Clear local auth state and redirect to sign-in (refreshing will also fail). |

## OAuth 2.0 browser redirect flow

Google (`GET /api/v1/auth/google`) and GitHub (`GET /api/v1/auth/github`) sign-in flows are **browser-only** (`clientType === "web"`):

1. Direct the browser window (`window.location.href`) to `${SERVER_URL}/auth/google` or `${SERVER_URL}/auth/github`.
2. `RedisOAuthStateStore` sets HttpOnly cookie `oauth_state_<provider>_<state>` (TTL 5m) and redirects to Google/GitHub.
3. On callback (`/api/v1/auth/{google|github}/callback`), the server verifies the state and browser binding, creates the session, sets the HttpOnly `refreshToken` cookie, and redirects the browser to:
   - **Success:** `${CLIENT_URL}/auth/success` — the frontend page at `/auth/success` must immediately call `POST /api/v1/auth/refresh-token` (with `credentials: "include"`) to obtain its first in-memory `accessToken` (and rotated `refreshToken` cookie), followed by `GET /api/v1/users/me`.
   - **Failure:** `${CLIENT_URL}/auth/failed` or `${CLIENT_URL}/auth/failed?reason=verified_email_required`.

## Key decisions & rationale

- **Why does the OAuth callback redirect to `/auth/success` with only the `refreshToken` cookie instead of putting `accessToken` in the URL query string?** Putting tokens in redirect URL query parameters leaks credentials into browser history, `Referer` headers, and server access logs. Setting the HttpOnly `refreshToken` cookie and having `/auth/success` exchange it via `POST /api/v1/auth/refresh-token` keeps tokens out of URLs.

## Gotchas & edge cases

- **Single-flight mutex required on `/api/v1/auth/refresh-token`:** Every call to `POST /api/v1/auth/refresh-token` consumes the submitted refresh token (`consumed_at = now`) and issues a replacement token (`src/modules/sessions/refresh-token.repository.ts`). If the frontend fires two concurrent refresh requests with the same `refreshToken`, the second request will trigger refresh-token reuse detection (`outcome: "reused"`), revoking the user's entire session (`401: "Refresh token reuse detected. Please sign in again."`). Always deduplicate in-flight refresh calls behind a single shared `Promise` in the client.

## Related

- [API Overview & First-Party Scope](./overview.md)
- [Authorization & Roles](./authorization.md)
- [Auth & Session Endpoints](./endpoints/auth.md)

---

_Last verified against: v1.0.0 (editor/notion_compatable, 2026-11-22)_
