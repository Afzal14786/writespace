---
description: Endpoint reference for /api/v1/auth and /api/v1/sessions.
---

# Auth & Session Endpoints

> **Purpose:** Document the request parameters, headers, cookies, and response contracts for all 12 `/api/v1/auth/*` endpoints (`src/modules/auth/auth.routes.ts`) and all 5 `/api/v1/sessions/*` endpoints (`src/modules/sessions/session.routes.ts`).
> **Audience:** First-party web/native client developers.
> **Prerequisites:** Read [Frontend Authentication & Token Flow](../authentication.md) and [Rate Limiting & Origin Security Controls](../rate-limits.md).

## Overview

`/api/v1/auth` handles registration, OTP verification, password and OAuth 2.0 logins, password recovery, and token rotation. `/api/v1/sessions` allows an authenticated user to inspect and revoke their active device sessions (`Cache-Control: private, no-store`).

---

## 1. `POST /api/v1/auth/register`

Validate uniqueness of `email` and `username`, cache the bcrypt-hashed password and HMAC-SHA256 OTP digest in Redis for 10 minutes (`auth:register:<email>`), and enqueue the 6-digit OTP verification email (`AuthController.register`).

- **Auth required:** None
- **Rate limits:** `registerLimiter` (`10` req / 1h per IP) + `registerEmailLimiter` (`3` req / 1h per email)

### Request body (`registerSchema`)

| Field      | Type     | Required | Constraints                                                    |
| :--------- | :------- | :------- | :------------------------------------------------------------- |
| `fullname` | `string` | Yes      | Min `3` chars.                                                 |
| `username` | `string` | Yes      | Min `3` chars.                                                 |
| `email`    | `string` | Yes      | Valid email format.                                            |
| `password` | `string` | Yes      | Min `8` chars; must match `/[A-Z]/`, `/[a-z]/`, and `/[0-9]/`. |

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "fullname": "Aarav Mehta",
    "username": "aaravmehta",
    "email": "aarav@writespace.test",
    "password": "Password123"
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/auth/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    fullname: "Aarav Mehta",
    username: "aaravmehta",
    email: "aarav@writespace.test",
    password: "Password123",
  }),
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "OTP sent to email. Please verify to complete registration.",
  "data": null,
  "timestamp": "2026-11-17T07:00:00.000Z"
}
```

### Status codes & errors

| Status | `message`                            | Cause                                                |
| :----- | :----------------------------------- | :--------------------------------------------------- |
| `400`  | `"Validation failed"`                | Zod schema failure (`registerSchema`).               |
| `409`  | `"Email or Username already exists"` | Duplicate `email` or `username`.                     |
| `429`  | Rate-limit message                   | `registerLimiter` / `registerEmailLimiter` exceeded. |

## 2. `POST /api/v1/auth/verify-email`

Verify the 6-digit registration OTP, atomically consume the pending Redis registration (`GETDEL`), create the `users` and `auth_identities` records, create an `auth_sessions` row, and return authentication credentials (`AuthController.verifyEmail`).

- **Auth required:** None
- **Rate limits:** `emailVerificationLimiter` (`10` failed / 15m per IP) + `emailVerificationEmailLimiter` (`5` failed / 10m per email)
- **Optional headers:** `x-client-type` (`"web"` default, or `"native"`), `x-client-platform`, `x-device-label`

### Request body (`verifyOtpSchema`)

| Field   | Type     | Required | Constraints                                    |
| :------ | :------- | :------- | :--------------------------------------------- |
| `email` | `string` | Yes      | Valid email matching the pending registration. |
| `otp`   | `string` | Yes      | Exactly 6 digits (`/^\d{6}$/`).                |

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -i -X POST http://localhost:8000/api/v1/auth/verify-email \
  -H "Content-Type: application/json" \
  -H "x-client-type: web" \
  -d '{
    "email": "aarav@writespace.test",
    "otp": "482910"
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/auth/verify-email`, {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "aarav@writespace.test", otp: "482910" }),
});
```

{% endtab %}
{% endtabs %}

### Response example (`201 Created`)

Sets `Set-Cookie: refreshToken=<64-hex>; Path=/; HttpOnly; SameSite=Lax` (or returns `"refreshToken"` in `data` when `x-client-type: native`):

```json
{
  "success": true,
  "statusCode": 201,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "e4d909c2-90d0-4fb1-ca06-8ffaddf22cbd",
      "fullname": "Aarav Mehta",
      "email": "aarav@writespace.test",
      "username": "aaravmehta",
      "bio": "",
      "headline": "",
      "location": "",
      "profileImageUrl": "https://api.dicebear.com/7.x/adventurer/svg?seed=mail",
      "profileImagePublicId": "",
      "bannerImageUrl": "",
      "bannerImagePublicId": "",
      "youtube": "",
      "instagram": "",
      "facebook": "",
      "twitter": "",
      "github": "",
      "website": "",
      "linkedin": "",
      "leetcode": "",
      "geeksforgeeks": "",
      "codeforces": "",
      "totalPosts": 0,
      "totalReads": 0,
      "totalFollowers": 0,
      "totalFollowing": 0,
      "status": "active",
      "role": "user",
      "createdAt": "2026-11-17T07:01:00.000Z",
      "updatedAt": "2026-11-17T07:01:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  },
  "timestamp": "2026-11-17T07:01:00.000Z"
}
```

### Status codes & errors

| Status | `message`                                        | Cause                                                                  |
| :----- | :----------------------------------------------- | :--------------------------------------------------------------------- |
| `400`  | `"Invalid OTP"`                                  | Wrong 6-digit code; Redis key preserved for retry.                     |
| `400`  | `"OTP expired or invalid"`                       | Pending registration expired (past 10m) or already consumed.           |
| `400`  | `"Invalid client type. Expected web or native."` | `x-client-type` header not `"web"` or `"native"`.                      |
| `429`  | Rate-limit message                               | `emailVerificationLimiter` / `emailVerificationEmailLimiter` exceeded. |

## 3. `POST /api/v1/auth/login`

Authenticate with email and password, create a new `auth_sessions` record, and issue `accessToken` + `refreshToken` (`AuthController.login`).

- **Auth required:** None
- **Rate limits:** `loginLimiter` (`10` failed / 15m per IP) + `loginEmailLimiter` (`5` failed / 15m per email)
- **Optional headers:** `x-client-type` (`"web"` | `"native"`), `x-client-platform`, `x-device-label`

### Request body (`loginSchema`)

| Field      | Type     | Required | Constraints                                               |
| :--------- | :------- | :------- | :-------------------------------------------------------- |
| `email`    | `string` | Yes      | Valid email format.                                       |
| `password` | `string` | Yes      | Min `1` char (validated against stored hash server-side). |

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -i -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "alexmorgan@writespace.test",
    "password": "WritespaceDemo2026!"
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/auth/login`, {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: "alexmorgan@writespace.test",
    password: "WritespaceDemo2026!",
  }),
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

`"message": "Login successful"`, `data: { user, accessToken }` (plus `Set-Cookie: refreshToken=...` on web, or `data.refreshToken` on native).

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "e4d909c2-90d0-4fb1-ca06-8ffaddf22cbd",
      "fullname": "Alex Morgan",
      "email": "alexmorgan@writespace.test",
      "username": "alexmorgan",
      "status": "active",
      "role": "user",
      "createdAt": "2026-11-17T07:01:00.000Z",
      "updatedAt": "2026-11-17T07:01:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  },
  "timestamp": "2026-11-17T07:01:30.000Z"
}
```

### Status codes & errors

| Status | `message`                           | Cause                                          |
| :----- | :---------------------------------- | :--------------------------------------------- |
| `401`  | `"Invalid email or password"`       | Email not found or password hash mismatch.     |
| `403`  | `"Your account has been suspended"` | `users.status = 'suspended'`.                  |
| `403`  | `"Your account has been banned"`    | `users.status = 'banned'`.                     |
| `429`  | Rate-limit message                  | `loginLimiter` / `loginEmailLimiter` exceeded. |

## 4. `POST /api/v1/auth/refresh-token` & `POST /api/v1/auth/logout`

| Endpoint                          | Purpose                                                                                                                                             | Credential Input                                                                   | Security / Origin Check                                                                  | `200 OK` Response `data`                                                                                                                  | Error Codes                                                                                                                                                                                                                       |
| :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/refresh-token` | Rotate the submitted 64-hex refresh token and issue a new `accessToken` + replacement `refreshToken`.                                               | **web:** `Cookie: refreshToken=<hex>`<br>**native:** `{ "refreshToken": "<hex>" }` | `requireTrustedOriginForCookieAuth` (`Origin` must match `CLIENT_URL` if cookie present) | **web:** `{ "accessToken": "..." }` + rotated `Set-Cookie: refreshToken`<br>**native:** `{ "accessToken": "...", "refreshToken": "..." }` | `401` `"Refresh Token required"`; `401` `"Session expired or invalid"`; `401` `"Refresh token reuse detected. Please sign in again."` (revokes session); `403` `"Your account is not active"`; `403` `"Untrusted request origin"` |
| `POST /api/v1/auth/logout`        | Best-effort revocation of the session associated with `refreshToken` (`revoke_reason: "user_logout"`) and clears the browser `refreshToken` cookie. | **web:** `Cookie: refreshToken=<hex>`<br>**native:** `{ "refreshToken": "<hex>" }` | `requireTrustedOriginForCookieAuth`                                                      | `null` (`"message": "Logged out successfully"`)                                                                                           | `403` `"Untrusted request origin"`                                                                                                                                                                                                |

### Request example

{% tabs %}
{% tab title="curl (Web Cookie Refresh)" %}

```bash
curl -s -X POST http://localhost:8000/api/v1/auth/refresh-token \
  -H "Origin: http://localhost:5173" \
  -H "Cookie: refreshToken=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/auth/refresh-token`, {
  method: "POST",
  credentials: "include",
});
```

{% endtab %}
{% endtabs %}

## 5. Password recovery & OAuth 2.0 endpoints

| Method & Path                                                            | Auth & Rate Limits                                                                  | Request Params / Body                                                                 | Response (`200 OK` / `302`)                                                                                                | Error Codes                                                                                  |
| :----------------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/forgot-password`                                      | None; `forgotPasswordLimiter` (5/1h IP) + `forgotPasswordEmailLimiter` (3/1h email) | `{ "email": "alexmorgan@writespace.test" }`                                           | `{ "message": "If that email exists, a reset link has been sent.", "data": null }` (identical whether email exists or not) | `400` invalid email; `429` rate limit                                                        |
| `POST /api/v1/auth/reset-password`                                       | None; `resetPasswordLimiter` (10 failed/15m IP)                                     | `{ "token": "<64-hex-chars>", "password": "NewPassword123" }` (`resetPasswordSchema`) | `{ "message": "Password reset successfully", "data": null }` (revokes all user sessions)                                   | `400` `"Invalid or expired password reset token"` or `"Validation failed"`; `429` rate limit |
| `PUT /api/v1/auth/update-password`                                       | `Bearer` JWT                                                                        | `{ "currentPassword": "...", "newPassword": "..." }`                                  | Backward-compatible alias for `PUT /api/v1/users/me/password` (see [User Endpoints](./users.md)).                          | `400`, `401`, `409`                                                                          |
| `GET /api/v1/auth/google`<br>`GET /api/v1/auth/github`                   | None                                                                                | Browser navigation                                                                    | `302` Redirect to Google/GitHub with `Set-Cookie: oauth_state_<provider>_<state>`                                          | `500` if OAuth client ID/secret not configured                                               |
| `GET /api/v1/auth/google/callback`<br>`GET /api/v1/auth/github/callback` | OAuth state + `oauth_state_*` cookie                                                | Query `code` & `state` from provider                                                  | Sets `refreshToken` cookie and `302` Redirect to `${CLIENT_URL}/auth/success` (or `/auth/failed`)                          | `409` `"An account with this email already exists..."`; `400` if `x-client-type: native`     |

## 6. Session management endpoints (`/api/v1/sessions`)

All `/api/v1/sessions` endpoints (`src/modules/sessions/session.routes.ts`) require `authenticate` (`Bearer` JWT) and return `Cache-Control: private, no-store`.

| Method & Path                         | Purpose                                                                                                                                                    | Path Params           | `200 OK` `data` Payload                                                                                                                            | Error Codes                                                             |
| :------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| `GET /api/v1/sessions`                | List all active, unrevoked, unexpired sessions for the caller, ordered by `createdAt DESC`.                                                                | None                  | Array of `SessionSummary`: `[{ "id", "clientType", "deviceLabel", "createdAt", "lastSeenAt", "idleExpiresAt", "absoluteExpiresAt", "isCurrent" }]` | `401` unauthorized                                                      |
| `GET /api/v1/sessions/:sessionId`     | Get a single session belonging to the caller (includes revoked/expired sessions if still in DB).                                                           | `:sessionId` (`uuid`) | Single `SessionSummary` object                                                                                                                     | `400` `"A valid session ID is required."`; `404` `"Session not found."` |
| `DELETE /api/v1/sessions/:sessionId`  | Revoke a specific session (`revoke_reason: "user_revoked_session"`). Clears browser `refreshToken` cookie if `sessionId === currentSessionId`. Idempotent. | `:sessionId` (`uuid`) | `{ "sessionId": "<uuid>", "revoked": true }`                                                                                                       | `400` invalid UUID; `404` `"Session not found."`                        |
| `POST /api/v1/sessions/revoke-others` | Revoke all active sessions except `currentSessionId` (`revoke_reason: "user_revoked_other_sessions"`).                                                     | None                  | `{ "revokedCount": 2 }`                                                                                                                            | `401` unauthorized                                                      |
| `POST /api/v1/sessions/revoke-all`    | Revoke all active sessions including `currentSessionId` (`revoke_reason: "user_revoked_all_sessions"`) and clear browser `refreshToken` cookie.            | None                  | `{ "revoked": true }`                                                                                                                              | `401` unauthorized                                                      |

### Example: List sessions & revoke other devices

{% tabs %}
{% tab title="curl" %}

```bash
curl -s http://localhost:8000/api/v1/sessions \
  -H "Authorization: Bearer <ACCESS_TOKEN>"

curl -s -X POST http://localhost:8000/api/v1/sessions/revoke-others \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/sessions/revoke-others`, {
  method: "POST",
  headers: { Authorization: `Bearer ${accessToken}` },
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK` — list sessions)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Sessions retrieved successfully.",
  "data": [
    {
      "id": "91c4e8a0-4d12-4b88-9c1a-77e2d1a0f8c3",
      "clientType": "web",
      "deviceLabel": "Web browser",
      "createdAt": "2026-11-17T06:45:00.000Z",
      "lastSeenAt": "2026-11-17T07:00:00.000Z",
      "idleExpiresAt": "2026-11-24T07:00:00.000Z",
      "absoluteExpiresAt": "2026-12-17T06:45:00.000Z",
      "isCurrent": true
    }
  ],
  "timestamp": "2026-11-17T07:02:00.000Z"
}
```

## Key decisions & rationale

- **Why does `GET /api/v1/sessions` return only active sessions while `GET /api/v1/sessions/:sessionId` can return a revoked session?** `listUserSessions` calls `findActiveForUser` (`revoked_at IS NULL AND idle_expires_at > now AND absolute_expires_at > now`) so the user's "Active Sessions" settings page only displays live devices, whereas `getUserSession` calls `findByIdForUser` so inspecting a specific session ID after a security alert still works.

## Gotchas & edge cases

- **`POST /api/v1/sessions/revoke-all` invalidates the caller's own `accessToken` immediately:** As soon as `/sessions/revoke-all` returns `200 OK`, the current session's `revoked_at` is non-null in PostgreSQL and the browser's `refreshToken` cookie is cleared. The frontend must immediately clear its in-memory auth store and redirect to the login screen.

## Related

- [Article Endpoints](./articles.md)
- [Post Endpoints](./posts.md)
- [Notification Endpoints](./notifications.md)
- [User & Follow Endpoints](./users.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
