---
description: Reference for Writespace's HTTP error envelope, Zod validation error formatting, PostgreSQL error code translation, and HTTP status codes.
---

# Error Envelope & Status Codes

> **Purpose:** Document the exact JSON error shapes returned by `errorHandler` (`src/shared/middlewares/error.middleware.ts`) and `rate-limit.middleware.ts` so client error handlers can parse them reliably.
> **Audience:** First-party client developers and internal backend developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md).

## Overview

All operational errors (`AppError`), schema validation failures (`ZodError`), PostgreSQL constraint errors (`PgError`), and unhandled exceptions flow into the terminal `errorHandler` middleware in `src/shared/middlewares/error.middleware.ts`. Rate-limit rejections (`429`) are returned directly by the custom `handler` in `src/shared/middlewares/rate-limit.middleware.ts`.

## Error response shapes

### 1. Standard operational or server error (`AppError` / `PgError` / `Error`)

Returned by `errorHandler` (`src/shared/middlewares/error.middleware.ts`):

```json
{
  "success": false,
  "message": "Article was modified by another request. Please refresh and try again."
}
```

When `env.NODE_ENV === "development"`, `errorHandler` also includes `"stack": "Error: ..."` on the response object. In production, `"stack"` is omitted.

### 2. Route-level Zod validation error (`ZodError`)

When a route uses the `validate(schema)` middleware (`src/shared/middlewares/validate.middleware.ts`) and validation fails, `errorHandler` catches the `ZodError` and returns `400 Bad Request` with `err.flatten()` attached under `errors`:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "formErrors": [],
    "fieldErrors": {
      "body": ["Password must contain at least one uppercase letter"]
    }
  }
}
```

{% hint style="info" %}
**Controller-formatted Zod errors** (notifications, notification-preferences, posts, articles): In `NotificationController`, `NotificationPreferenceController`, `PostsController`, and `ArticlesController`, controllers call `.safeParse()` directly and throw an `AppError(400, ...)` rather than passing a raw `ZodError` to `next(err)`. Those routes return the standard `AppError` shape (`{ "success": false, "message": "..." }`) **without** the `errors` property.
{% endhint %}

### 3. Rate-limit exceeded error (`429 Too Many Requests`)

Returned by `createRateLimiter` and `createEmailRateLimiter` (`src/shared/middlewares/rate-limit.middleware.ts`):

```json
{
  "success": false,
  "message": "Too many login attempts. Please try again later.",
  "data": null
}
```

### 4. Non-JSON error exception (`GET /api/v1/users/og/:username`)

Because `GET /api/v1/users/og/:username` (`src/modules/users/user.controller.ts`) streams a binary `image/png` buffer directly to `<img src="...">` or social crawlers, its `catch` block returns **plain text** `404 Not Found` with body `"Image generation failed"` instead of JSON.

## PostgreSQL error code translation (`error.middleware.ts`)

If a database constraint error is not caught and rethrown by a service, `errorHandler` (`src/shared/middlewares/error.middleware.ts`) translates PostgreSQL SQLSTATE codes as follows:

| PostgreSQL `err.code` | Condition                                           | HTTP Status Returned        | `message` Returned                     |
| --------------------- | --------------------------------------------------- | --------------------------- | -------------------------------------- |
| `23505`               | `unique_violation`                                  | `409 Conflict`              | `"Resource already exists"`            |
| `23503`               | `foreign_key_violation`                             | `400 Bad Request`           | `"Referenced resource does not exist"` |
| `23502`               | `not_null_violation`                                | `400 Bad Request`           | `"Required field is missing"`          |
| `22P02`               | `invalid_text_representation` (e.g. malformed UUID) | `400 Bad Request`           | `"Invalid data format"`                |
| Any other `PgError`   | Unhandled database error                            | `500 Internal Server Error` | `"Database operation failed"`          |

## HTTP status codes table (`src/shared/constants/http-codes.ts`)

`HTTP_STATUS` in `src/shared/constants/http-codes.ts` defines the 18 status codes available in the codebase:

| Constant                                                                   | Code                       | How It Is Used in Writespace                                                                                                                                                |
| -------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OK`                                                                       | `200`                      | Successful reads, updates, deletes, logins, logouts, likes, saves, and article shares.                                                                                      |
| `CREATED`                                                                  | `201`                      | Account creation (`POST /auth/verify-email`), Post/Article creation, comment creation, and `POST /interactions/posts/:postId/share`.                                        |
| `ACCEPTED`                                                                 | `202`                      | Defined in `HTTP_STATUS` (not currently returned by v1 controllers).                                                                                                        |
| `NO_CONTENT`                                                               | `204`                      | Defined in `HTTP_STATUS` (not currently returned by v1 controllers; deletes return `200` with `ApiResponse`).                                                               |
| `BAD_REQUEST`                                                              | `400`                      | Validation failures, invalid pagination cursors, invalid file types, self-follow attempts, invalid lifecycle transitions, or expired OTP/reset tokens.                      |
| `UNAUTHORIZED`                                                             | `401`                      | Missing/expired/invalid access JWT, revoked/expired session, invalid login password, missing refresh token, or detected refresh-token reuse.                                |
| `FORBIDDEN`                                                                | `403`                      | Suspended/banned account, insufficient role permissions (`authorize`), non-owner edit/delete attempt, foreign Cloudinary `publicId`, or untrusted cookie `Origin`.          |
| `NOT_FOUND`                                                                | `404`                      | Missing or unpublished Post/Article, missing user/comment/session/notification, or failed OG PNG generation.                                                                |
| `METHOD_NOT_ALLOWED`                                                       | `405`                      | Defined in `HTTP_STATUS`.                                                                                                                                                   |
| `CONFLICT`                                                                 | `409`                      | Duplicate email/username/slug, OAuth email collision, optimistic concurrency version conflict, password changed mid-request, or invalid notification dismiss/restore state. |
| `UNPROCESSABLE_ENTITY`                                                     | `422`                      | Attempting to disable non-editable `"security"` notification preferences (`PATCH /notification-preferences`).                                                               |
| `TOO_MANY_REQUESTS`                                                        | `429`                      | IP or email rate limit exceeded (`rate-limit.middleware.ts`).                                                                                                               |
| `INTERNAL_SERVER_ERROR`                                                    | `500`                      | Unhandled exception, database failure, or inconsistent cover-image/media state in DB.                                                                                       |
| `NOT_IMPLEMENTED`, `BAD_GATEWAY`, `SERVICE_UNAVAILABLE`, `GATEWAY_TIMEOUT` | `501`, `502`, `503`, `504` | Defined in `HTTP_STATUS` (used in `src/shared/ai/errors/ai.errors.ts` for v2 AI features).                                                                                  |

## Key decisions & rationale

**Why return `{ success: false, message }` without leaking PostgreSQL constraint or column names?** In `src/shared/middlewares/error.middleware.ts`, `PgError` includes `constraint`, `detail`, and `column`, which are logged server-side via `logger.error` (`logs/combined.log`) but never echoed into the HTTP response body.

## Gotchas & edge cases

**`statusCode` property on success vs. error responses:** `ApiResponse.send()` (`src/shared/utils/api-response.ts`) includes `"statusCode": 200` in the JSON body on 2xx responses, whereas `errorHandler` (`src/shared/middlewares/error.middleware.ts`) sets the HTTP status on the response (`res.status(statusCode)`) and returns `{ "success": false, "message": "..." }` **without** a `"statusCode"` field in the JSON body. Client code should check `response.status` (HTTP status code) or `body.success`.

## Related

- [API Overview & First-Party Scope](./overview.md)
- [Rate Limiting & Origin Security Controls](./rate-limits.md)
- [Real Time Events](./realtime-events.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
