---
description: Inventory of all cryptographic secrets, hashing algorithms, credential storage rules, and rotation procedures in Writespace.
---

# Secrets & Credential Hashing

> **Purpose:** Catalog every secret required by `src/config/env.ts`, document the exact cryptographic algorithms used to hash credentials, and provide rotation procedures for compromised secrets.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Configuration & Environment Profiles](../getting-started/configuration.md) and [Threat Model](threat-model.md).

## Overview

Writespace stores all runtime secrets in environment variables validated at boot by `src/config/env.ts` (`.env` locally, `.env.production` in production). No production secrets are committed to Git (`.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, `.env.production`, and `.dockerignore` excludes `.env*`). All user-facing credentials and tokens are cryptographically hashed before persistence.

## Secret environment variables inventory

| Environment Variable                           | Required at Boot (`env.ts`)                                       | Format / Entropy Requirement                                           | Where Consumed                                                                                                                               | Rotation Impact                                                                                                                           |
| :--------------------------------------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_ACCESS_SECRET`                            | Yes                                                               | High-entropy random string (`openssl rand -hex 32`)                    | `src/modules/auth/auth.service.ts` (`sign`), `auth.middleware.ts` (`verify`), `notification-socket.server.ts` (`verify`)                     | Immediately invalidates all live 15-minute access JWTs; clients automatically obtain a new access token via `/api/v1/auth/refresh-token`. |
| `JWT_REFRESH_SECRET`                           | Yes                                                               | High-entropy random string (`openssl rand -hex 32`)                    | Validated in `src/config/env.ts` (opaque refresh tokens in `session.service.ts` now use `randomBytes(32)` + SHA-256 rather than JWT signing) | No active session impact after migration to opaque hashed refresh tokens.                                                                 |
| `AUTH_CHALLENGE_SECRET`                        | Yes                                                               | **Exact 64 hex chars** (`/^[a-fA-F0-9]{64}$/`, `openssl rand -hex 32`) | `src/modules/auth/auth.service.ts` (HMAC-SHA256 key for registration OTPs)                                                                   | Invalidates in-flight 10-minute registration OTPs stored in Redis (`auth:register:*`); users re-submit `/auth/register`.                  |
| `DATABASE_URL` & `DATABASE_DIRECT_URL`         | `DATABASE_URL` (app), `DATABASE_DIRECT_URL` (`drizzle.config.ts`) | PostgreSQL URI with strong password                                    | `src/db/index.ts`, `drizzle.config.ts`                                                                                                       | Requires updating PostgreSQL role password, `.env.production`, and restarting the `api` container.                                        |
| `REDIS_PASSWORD`                               | Optional                                                          | Strong random string if Redis AUTH is enabled                          | `src/config/redis.ts`, `src/config/bullmq.ts`                                                                                                | Requires updating Redis config and restarting `api` container.                                                                            |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`  | Yes                                                               | Issued by Cloudinary dashboard                                         | `src/shared/middlewares/upload.middleware.ts`, `src/shared/queues/media.worker.ts`                                                           | Rotate in Cloudinary console, update `.env.production`, restart `api`.                                                                    |
| `SMTP_USER`, `SMTP_PASS`                       | Yes                                                               | App password / SMTP relay token                                        | `src/shared/infra/mailer.ts`                                                                                                                 | Rotate at SMTP provider, update `.env.production`, restart `api`.                                                                         |
| `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET` | Optional                                                          | Issued by Google Cloud / GitHub OAuth app                              | `src/modules/auth/auth.utils.ts`                                                                                                             | Rotate in provider console, update `.env.production`, restart `api`.                                                                      |
| `GEMINI_API_KEY`                               | Yes (boot validation; v2 AI stub)                                 | Non-empty string required by `env.ts` even when `AI_ENABLED=false`     | `src/shared/ai/providers/gemini.provider.ts` (v2 — see [AI Integration](../modules/ai.md))                                                   | Keep placeholder when `AI_ENABLED=false`.                                                                                                 |

## Cryptographic primitives used in code

| Credential / Artifact                 | Algorithm & Parameters                                                                                              | Source File                                                                                               | Comparison / Verification                                                                                                       |
| :------------------------------------ | :------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **User Passwords**                    | `bcryptjs.hash(password, 12)` (`SALT_ROUNDS = 12`)                                                                  | `src/modules/auth/auth.service.ts`, `src/modules/users/user.service.ts`, `src/scripts/seed/users.seed.ts` | `bcryptjs.compare(submitted, storedHash)`                                                                                       |
| **Access JWT**                        | `jsonwebtoken.sign({ id, role, sid }, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRE })` (`HS256`)       | `src/modules/auth/auth.service.ts`                                                                        | `jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ["HS256"] })` (algorithm pinned to block `alg: none` / RS256 confusion) |
| **Opaque Refresh Tokens**             | `crypto.randomBytes(32).toString("hex")` (256-bit) → `SHA-256` (`token_hash`)                                       | `src/modules/sessions/session.service.ts`                                                                 | Exact SQL lookup on unique `refresh_tokens.token_hash`                                                                          |
| **Registration OTP (6-digit)**        | `crypto.randomInt(0, 10)` x 6 → `HMAC-SHA256(AUTH_CHALLENGE_SECRET, "${challengeId}:${email}:${otp}")`              | `src/modules/auth/auth.utils.ts`, `src/modules/auth/auth.service.ts`                                      | Constant-time `crypto.timingSafeEqual` on hex buffers                                                                           |
| **Password Reset Token**              | `crypto.randomBytes(32).toString("hex")` (256-bit) → `SHA-256` (`secret_hash`)                                      | `src/modules/auth/auth.service.ts`                                                                        | Exact SQL lookup on unique `auth_challenges.secret_hash`                                                                        |
| **OAuth 2.0 State & Browser Binding** | `crypto.randomBytes(32).toString("hex")` for both `state` and `browserBinding` → `SHA-256` keys and values in Redis | `src/modules/auth/oauth-state.store.ts`                                                                   | Constant-time `crypto.timingSafeEqual` on `sha256(cookieBinding)` vs. stored Redis value                                        |
| **Email Rate-Limit Keys**             | `SHA-256(email.trim().toLowerCase())`                                                                               | `src/shared/middlewares/rate-limit.middleware.ts`                                                         | Redis key lookup `rl:<prefix>:email:<sha256>`                                                                                   |

## Secret generation & storage rules for Path A production

Run on the OCI host when creating `.env.production`:

```bash
# Generate 256-bit hex secrets for JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, AUTH_CHALLENGE_SECRET
openssl rand -hex 32
openssl rand -hex 32
openssl rand -hex 32

# Restrict .env.production file permissions to owner read/write only
chmod 600 .env.production
```

## Key decisions & rationale

**Why pin `{ algorithms: ["HS256"] }` in `jwt.verify`?** Both `src/shared/middlewares/auth.middleware.ts` and `src/modules/notification/realtime/notification-socket.server.ts` explicitly restrict JWT verification to HS256, preventing algorithm-downgrade or key-confusion attacks.

**Why bind registration OTP HMACs to both `challengeId` and `email`?** Including `${challengeId}:${email}:${otp}` in the HMAC input (`src/modules/auth/auth.service.ts`) prevents an OTP digest generated for one registration attempt or email address from ever validating against another.

## Gotchas & edge cases

- **`JWT_REFRESH_SECRET` is still validated at boot even though refresh tokens are now opaque:** `src/config/env.ts` still marks `JWT_REFRESH_SECRET` as a required non-empty string (`z.string().min(1)`). Do not remove it from `.env` or `.env.production` until `envSchema` is updated.
- **Never commit `.env.production` or paste real `.env` values into logs or issues:** `docker-compose.prod.yml` reads `.env.production` via `env_file:`; keep it exclusively on the production VM with `chmod 600`.

## Related

- [Threat Model](threat-model.md)
- [Data Protection, CSRF & Input Sanitization](data-protection.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
