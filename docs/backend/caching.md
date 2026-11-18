---
description: How Writespace uses Redis for rate limiting, OAuth state, registration OTPs, and BullMQ queues, alongside in-memory font caching and HTTP Cache-Control headers.
---

# Redis Usage & Rate-Limit Store

> **Purpose:** Document every Redis key namespace, TTL, in-memory cache, and HTTP `Cache-Control` header used in Writespace v1.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Backend Execution Model](overview.md) and [Cross-Cutting Concerns](../architecture/cross-cutting.md).

## Overview

In Writespace v1, **Redis is used strictly for operational state, security rate limiting, one-time authentication challenges, and BullMQ job queues—not for caching PostgreSQL domain entities** (such as user profiles, Posts, or Articles). Every read query for profiles, feeds, comments, and notifications hits PostgreSQL directly using indexed Drizzle queries.

Caching in v1 consists of:

1. **Redis operational & security keys** (`rl:*`, `oauth:state:*`, `auth:register:*`, `bull:*`).
2. **In-memory process caching** (`fontCache` in `src/shared/utils/og-generator.ts`).
3. **HTTP `Cache-Control` response headers** for public previews, generated Open Graph PNGs, and private user endpoints.

## 1. Complete Redis key namespace inventory

All application Redis keys follow explicit colon-delimited namespaces:

| Key Pattern                                                                                                                         | Module / File                                     | Redis Data Type & Commands                               | TTL / Eviction                                                     | Purpose                                                                                                   |
| :---------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ | :------------------------------------------------------- | :----------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `rl:api:<ip>`                                                                                                                       | `src/shared/middlewares/rate-limit.middleware.ts` | Counter (`rate-limit-redis` via `client.sendCommand`)    | `API_RATE_LIMIT_WINDOW_MS` (`900000ms` / 15m)                      | Global `/api/v1` IP rate limiter (`300` req / 15m).                                                       |
| `rl:login:<ip>`                                                                                                                     | `rate-limit.middleware.ts`                        | Counter                                                  | `LOGIN_RATE_LIMIT_WINDOW_MS` (`900000ms` / 15m)                    | IP failed-login limiter (`10` failed attempts / 15m, `skipSuccessfulRequests: true`).                     |
| `rl:login-email:email:<sha256(email)>`                                                                                              | `rate-limit.middleware.ts`                        | Counter                                                  | `LOGIN_EMAIL_RATE_LIMIT_WINDOW_MS` (`900000ms` / 15m)              | Per-account failed-login limiter (`5` failed attempts / 15m, `skipSuccessfulRequests: true`).             |
| `rl:register:<ip>`                                                                                                                  | `rate-limit.middleware.ts`                        | Counter                                                  | `REGISTER_RATE_LIMIT_WINDOW_MS` (`3600000ms` / 1h)                 | IP registration limiter (`10` req / 1h).                                                                  |
| `rl:register-email:email:<sha256(email)>`                                                                                           | `rate-limit.middleware.ts`                        | Counter                                                  | `REGISTER_EMAIL_RATE_LIMIT_WINDOW_MS` (`3600000ms` / 1h)           | Per-email registration limiter (`3` req / 1h).                                                            |
| `rl:email-verification:<ip>`                                                                                                        | `rate-limit.middleware.ts`                        | Counter                                                  | `EMAIL_VERIFICATION_RATE_LIMIT_WINDOW_MS` (`900000ms` / 15m)       | IP failed OTP verification limiter (`10` failed / 15m, `skipSuccessfulRequests: true`).                   |
| `rl:email-verification-email:email:<sha256(email)>`                                                                                 | `rate-limit.middleware.ts`                        | Counter                                                  | `EMAIL_VERIFICATION_EMAIL_RATE_LIMIT_WINDOW_MS` (`600000ms` / 10m) | Per-email failed OTP verification limiter (`5` failed / 10m, `skipSuccessfulRequests: true`).             |
| `rl:forgot-password:<ip>`                                                                                                           | `rate-limit.middleware.ts`                        | Counter                                                  | `FORGOT_PASSWORD_RATE_LIMIT_WINDOW_MS` (`3600000ms` / 1h)          | IP password-reset request limiter (`5` req / 1h).                                                         |
| `rl:forgot-password-email:email:<sha256(email)>`                                                                                    | `rate-limit.middleware.ts`                        | Counter                                                  | `FORGOT_PASSWORD_EMAIL_RATE_LIMIT_WINDOW_MS` (`3600000ms` / 1h)    | Per-email password-reset request limiter (`3` req / 1h).                                                  |
| `rl:reset-password:<ip>`                                                                                                            | `rate-limit.middleware.ts`                        | Counter                                                  | `RESET_PASSWORD_RATE_LIMIT_WINDOW_MS` (`900000ms` / 15m)           | IP failed password-reset submission limiter (`10` failed / 15m, `skipSuccessfulRequests: true`).          |
| `oauth:state:google:<sha256(state)>`<br>`oauth:state:github:<sha256(state)>`                                                        | `src/modules/auth/oauth-state.store.ts`           | String (`SET ... EX 300 NX`, `GET`, `GETDEL`)            | **5 minutes** (`300s`) or consumed on callback                     | Stores `sha256(browserBinding)` to bind OAuth2 callbacks to the initiating browser tab.                   |
| `auth:register:<email>`                                                                                                             | `src/modules/auth/auth.service.ts`                | JSON String (`SET ... EX 600`, `GET`, `GETDEL`, `DEL`)   | **10 minutes** (`600s`) or consumed on verify                      | Stores `PendingRegistration` (`fullname`, `username`, `email`, `passwordHash`, `challengeId`, `otpHash`). |
| `refresh_token:<userId>:*`                                                                                                          | `src/modules/auth/auth.service.ts`                | Legacy scan cleanup (`SCAN MATCH ... COUNT 100` + `DEL`) | Legacy compatibility                                               | Cleaned up during `resetPassword`, `revokeAllRefreshTokens`, and `deleteUser`.                            |
| `bull:email-queue:*`<br>`bull:media-cleanup:*`<br>`bull:notification-events-queue:*`<br>`bull:notification-delivery-events-queue:*` | `src/shared/queues/*.ts`                          | BullMQ hashes, streams, and sorted sets                  | Controlled by `removeOnComplete` & `removeOnFail`                  | Job state, delayed schedules, lock tokens, and results for BullMQ queues.                                 |

## 2. Lazy initialization of Redis rate limiters (`rate-limit.middleware.ts`)

In `src/shared/middlewares/rate-limit.middleware.ts`, both `createRateLimiter` and `createEmailRateLimiter` instantiate their `rateLimit({ store: new RedisStore(...) })` instance **lazily on the first incoming request** rather than at module import time:

```typescript
const createRateLimiter = (config: RateLimiterConfig): RequestHandler => {
  let limiter: RequestHandler | undefined;
  return (req, res, next) => {
    if (!limiter) {
      limiter = rateLimit({
        // ...
        store: new RedisStore({
          sendCommand: (...args: string[]) => client.sendCommand(args),
          prefix: `rl:${prefix}:`,
        }),
      });
    }
    return limiter(req, res, next);
  };
};
```

Because `RedisStore` sends a script-loading command to Redis when instantiated, lazy initialization guarantees that `new RedisStore(...)` only runs after `await connectRedis()` has completed in `src/server.ts`.

## 3. In-memory font cache (`src/shared/utils/og-generator.ts`)

`src/shared/utils/og-generator.ts` declares a module-scoped cache variable:

```typescript
let fontCache: ArrayBuffer | null = null;
```

On the first call to `generateProfileOgImage` (`GET /api/v1/users/og/:username`), the function downloads `Inter-SemiBold.otf` from `https://cdn.jsdelivr.net/gh/rsms/inter@3.19/docs/font-files/Inter-SemiBold.otf` and stores the `ArrayBuffer` in `fontCache`. All subsequent Open Graph PNG renders reuse `fontCache` in memory for the lifetime of the Node.js process without making external HTTP requests for the font.

## 4. HTTP `Cache-Control` response headers

| Route Pattern                                                                                     | Header Value                                                                  | Rationale                                                                                                                                                                                                                  |
| :------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/notifications/*`<br><br>`/api/v1/notification-preferences/*`<br><br>`/api/v1/sessions/*` | `Cache-Control: private, no-store`                                            | Prevents browsers and shared proxies from caching user-specific inbox state, preferences, or active device session lists (`notification.controller.ts`, `notification-preference.controller.ts`, `session.controller.ts`). |
| `GET /api/v1/posts/public/:id/preview`<br><br>`GET /api/v1/articles/public/:slug/preview`         | `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600` | Allows browser caching for 1 minute and CDN/reverse-proxy caching for 5 minutes (with 10-minute stale-while-revalidate) on public crawler metadata (`posts.controller.ts`, `articles.controller.ts`).                      |
| `GET /api/v1/users/og/:username`                                                                  | `Cache-Control: public, max-age=86400`                                        | Caches rendered 1200x630 profile PNG buffers for 24 hours (`user.controller.ts`).                                                                                                                                          |

## Key decisions & rationale

**Why run Redis with `--appendonly yes` in `docker-compose.yml`?** Because Redis holds active BullMQ jobs (`media-cleanup`, `email-queue`, `notification-*-queue`), rate-limit counters, and 10-minute registration OTPs, enabling Append-Only File (AOF) persistence prevents a Redis container restart from wiping queued background jobs and in-flight OTPs.

**Why hash emails with SHA-256 in `createEmailRateLimiter`?** Hashing normalized emails (`email:${createHash("sha256").update(normalizedEmail).digest("hex")}`) produces fixed-length Redis keys (`rl:<prefix>:email:<64-hex-chars>`) without storing plaintext email addresses in rate-limit key names (`src/shared/middlewares/rate-limit.middleware.ts`).

## Gotchas & edge cases

- **Order of middleware in `auth.routes.ts` matters for `createEmailRateLimiter`:** `createEmailRateLimiter` reads `req.body.email`. In `src/modules/auth/auth.routes.ts`, the IP rate limiter runs before `validate(schema)`, and the email rate limiter runs after `validate(schema)` so malformed request bodies are rejected before reaching the email rate limiter.
- **`skipSuccessfulRequests: true` on login, verification, and reset limiters:** `loginLimiter`, `loginEmailLimiter`, `emailVerificationLimiter`, `emailVerificationEmailLimiter`, and `resetPasswordLimiter` set `skipSuccessfulRequests: true`, meaning 2xx responses do not consume rate-limit quota—only failed (4xx/5xx) attempts count toward the limit.

## Related

- [Backend Execution Model](overview.md)
- [Background Jobs, Outbox & Queues](background-jobs-and-queues.md)
- [Rate Limiting & Origin Security Controls](../api/rate-limits.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
