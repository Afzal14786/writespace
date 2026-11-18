---
description: Security controls for Redis-backed IP and email rate limiting, CORS origin restrictions, and CSRF trusted-origin enforcement.
---

# Rate Limiting & Origin Security Controls

> **Purpose:** Document the Redis rate limiters, CORS policy, and CSRF trusted-origin controls that protect the Writespace API, along with how the first-party client handles `429` and `403` responses.
> **Audience:** First-party client developers, internal backend developers, and operations maintainers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md) and [Cross-Cutting Concerns](../architecture/cross-cutting.md).

## Overview

In Writespace, rate limiters, CORS headers, and origin checks are **security controls**, not public API service tiers. They exist to block credential stuffing, OTP brute-forcing, account enumeration, and Cross-Site Request Forgery (CSRF) against cookie-authenticated endpoints.

## 1. Redis rate-limiting controls (`src/shared/middlewares/rate-limit.middleware.ts`)

All rate limiters use `express-rate-limit` (`^7.5.1`) with `rate-limit-redis` (`^4.3.1`), configured with:

- `standardHeaders: true` (emits standard `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, and `Retry-After` headers)
- `legacyHeaders: false` (omits `X-RateLimit-*` headers)
- `passOnStoreError: false` (fails closed if Redis is unavailable)

### Active rate limiters & exact default values (`src/config/env.ts`)

| Limiter Export                  | Applied To                                            | Key Strategy & Redis Prefix                            | Window (`windowMs`) | Max Requests (`limit`) | `skipSuccessfulRequests`                    | `429` Error `message`                                                        |
| :------------------------------ | :---------------------------------------------------- | :----------------------------------------------------- | :------------------ | :--------------------- | :------------------------------------------ | :--------------------------------------------------------------------------- |
| `apiLimiter`                    | All `/api/v1/*` routes (`src/app.ts`)                 | Client IP (`rl:api:`)                                  | `15m` (`900000ms`)  | `300`                  | `false`                                     | `"Too many requests. Please try again later."`                               |
| `loginLimiter`                  | `POST /api/v1/auth/login` (pre-validation)            | Client IP (`rl:login:`)                                | `15m` (`900000ms`)  | `10`                   | **`true`** (counts failed `4xx`/`5xx` only) | `"Too many login attempts. Please try again later."`                         |
| `loginEmailLimiter`             | `POST /api/v1/auth/login` (post-validation)           | `sha256(email)` (`rl:login-email:email:`)              | `15m` (`900000ms`)  | `5`                    | **`true`** (counts failed `4xx`/`5xx` only) | `"Too many login attempts for this account. Please try again later."`        |
| `registerLimiter`               | `POST /api/v1/auth/register` (pre-validation)         | Client IP (`rl:register:`)                             | `1h` (`3600000ms`)  | `10`                   | `false`                                     | `"Too many registration attempts. Please try again later."`                  |
| `registerEmailLimiter`          | `POST /api/v1/auth/register` (post-validation)        | `sha256(email)` (`rl:register-email:email:`)           | `1h` (`3600000ms`)  | `3`                    | `false`                                     | `"Too many registration attempts for this email. Please try again later."`   |
| `emailVerificationLimiter`      | `POST /api/v1/auth/verify-email` (pre-validation)     | Client IP (`rl:email-verification:`)                   | `15m` (`900000ms`)  | `10`                   | **`true`**                                  | `"Too many email verification attempts. Please try again later."`            |
| `emailVerificationEmailLimiter` | `POST /api/v1/auth/verify-email` (post-validation)    | `sha256(email)` (`rl:email-verification-email:email:`) | `10m` (`600000ms`)  | `5`                    | **`true`**                                  | `"Too many verification attempts for this email. Please try again later."`   |
| `forgotPasswordLimiter`         | `POST /api/v1/auth/forgot-password` (pre-validation)  | Client IP (`rl:forgot-password:`)                      | `1h` (`3600000ms`)  | `5`                    | `false`                                     | `"Too many password reset requests. Please try again later."`                |
| `forgotPasswordEmailLimiter`    | `POST /api/v1/auth/forgot-password` (post-validation) | `sha256(email)` (`rl:forgot-password-email:email:`)    | `1h` (`3600000ms`)  | `3`                    | `false`                                     | `"Too many password reset requests for this email. Please try again later."` |
| `resetPasswordLimiter`          | `POST /api/v1/auth/reset-password` (pre-validation)   | Client IP (`rl:reset-password:`)                       | `15m` (`900000ms`)  | `10`                   | **`true`**                                  | `"Too many password reset attempts. Please try again later."`                |

### Layered IP + Email evaluation on `/api/v1/auth/*`

On `login`, `register`, `verify-email`, and `forgot-password`, a request passes through **three** rate limiters in sequence:

1. Global `apiLimiter` (`src/app.ts`)
2. Route IP limiter (`loginLimiter`, `registerLimiter`, `emailVerificationLimiter`, or `forgotPasswordLimiter`)
3. `validate(schema)` (rejects malformed JSON or invalid email syntax with `400 Bad Request`)
4. Route Email limiter (`loginEmailLimiter`, `registerEmailLimiter`, `emailVerificationEmailLimiter`, or `forgotPasswordEmailLimiter`)

Because `loginLimiter`, `loginEmailLimiter`, `emailVerificationLimiter`, `emailVerificationEmailLimiter`, and `resetPasswordLimiter` set `skipSuccessfulRequests: true`, a validation failure (`400`) or wrong password/OTP (`400`/`401`) increments the counter, whereas a `200`/`201` success does not.

## 2. CORS & Trusted-Origin CSRF controls

| Control                                                     | Source File                                                                                                              | What It Protects                                                                                                                                                                                                                                                                                                                                                                                       | Behavior on Violation                                                                   |
| :---------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| **HTTP CORS**                                               | `src/app.ts`: `cors({ origin: env.CLIENT_URL, credentials: true })`                                                      | Blocks cross-origin browser scripts outside `CLIENT_URL` from reading API responses.                                                                                                                                                                                                                                                                                                                   | Browser blocks cross-origin response access.                                            |
| **Socket.IO CORS**                                          | `src/modules/notification/realtime/notification-socket.server.ts`: `cors: { origin: env.CLIENT_URL, credentials: true }` | Restricts browser WebSocket handshakes to `CLIENT_URL`.                                                                                                                                                                                                                                                                                                                                                | Socket.IO rejects cross-origin browser handshake.                                       |
| **Cookie CSRF Guard (`requireTrustedOriginForCookieAuth`)** | `src/shared/middlewares/trusted-origin.middleware.ts`                                                                    | Applied to `POST /api/v1/auth/refresh-token` and `POST /api/v1/auth/logout`. In production (`SameSite=None; Secure`), browsers attach the `refreshToken` cookie on cross-site `POST` requests. This middleware checks `req.cookies.refreshToken`: if present, it extracts `new URL(req.get("origin") ?? req.get("referer")).origin` and requires an exact match with `new URL(env.CLIENT_URL).origin`. | Returns `403 Forbidden`: `{ "success": false, "message": "Untrusted request origin" }`. |

## Key decisions & rationale

- **Why does `getRequestOrigin` in `trusted-origin.middleware.ts` never fall back to `Referer` when `Origin` is present?** `const candidate = origin ?? referer;` ensures that if a request includes an explicit `Origin` header that is untrusted or malformed, a spoofed or secondary `Referer` header can never override it.
- **Why is there no email-based limiter on `POST /api/v1/auth/reset-password`?** The `/reset-password` request body (`src/modules/auth/dtos/password-reset.dto.ts`) contains `{ token, password }` (a 64-hex-character random token), not an email address. Brute-forcing is bounded by `resetPasswordLimiter` (`10` failed attempts per 15m per IP) and the 256-bit entropy of the reset token.

## Gotchas & edge cases

- **`TRUST_PROXY_HOPS` must match your reverse-proxy topology:** `express-rate-limit` keys IP limiters by `req.ip`. In local development (`TRUST_PROXY_HOPS=0`), `req.ip` is the direct socket address. Behind host Nginx in production (`docker-compose.prod.yml`), `.env.production` **must** set `TRUST_PROXY_HOPS=1`; if left at `0`, every user's request arrives from `127.0.0.1` and all users will share a single `rl:api:127.0.0.1` rate-limit bucket!
- **Testing `/auth/refresh-token` with `curl` or Postman when sending a `Cookie` header:** If you manually pass `-H "Cookie: refreshToken=..."` in `curl` without also passing `-H "Origin: http://localhost:5173"`, `requireTrustedOriginForCookieAuth` will reject the request with `403 Untrusted request origin`.

## Related

- [Frontend Authentication & Token Flow](./authentication.md)
- [Error Envelope & Status Codes](./errors.md)
- [Threat Model](../security/threat-model.md)
- [Data Protection, CSRF & Input Sanitization](../security/data-protection.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
