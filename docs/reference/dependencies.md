---
description: Inventory of runtime and development third-party npm dependencies in Writespace with versions, roles, and license audit guidance.
---

# Third-Party Dependencies & Licenses

> **Purpose:** Catalog the primary runtime and development dependencies declared in `package.json`, where each is used, and how to verify transitive licenses.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Technology Stack & Rationale](../architecture/tech-stack.md).

## Overview

Writespace itself is licensed under the **MIT License** (`LICENSE`). All runtime packages below are pinned in `package-lock.json` and installed in production via `npm ci --omit=dev` (`Dockerfile`).

## Key runtime dependencies (`package.json`)

| Package                   | Version Range           | Role in Writespace                                                                        | Primary Source Files                                                                         | License                                      |
| :------------------------ | :---------------------- | :---------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- | :------------------------------------------- |
| `express`                 | `^5.2.1`                | HTTP routing, middleware pipeline, async promise error propagation                        | `src/app.ts`, `src/routes/index.ts`                                                          | `[UNVERIFIED — verify in package-lock.json]` |
| `socket.io`               | `^4.8.4`                | Authenticated WebSocket real-time notification server (`user:<id>` rooms)                 | `src/modules/notification/realtime/notification-socket.server.ts`                            | `[UNVERIFIED — verify in package-lock.json]` |
| `drizzle-orm`             | `^0.45.4`               | Typed SQL query builder, schema definitions, transactions, and relations                  | `src/db/index.ts`, `src/db/schema/*`                                                         | `[UNVERIFIED — verify in package-lock.json]` |
| `pg`                      | `^8.x` (`package.json`) | PostgreSQL driver and `pg.Pool` connection pool                                           | `src/db/index.ts`                                                                            | `[UNVERIFIED — verify in package-lock.json]` |
| `redis`                   | `^5.10.0`               | Application Redis client (`GETDEL`, `rate-limit-redis` store, OAuth state, OTP cache)     | `src/config/redis.ts`, `rate-limit.middleware.ts`, `oauth-state.store.ts`, `auth.service.ts` | `[UNVERIFIED — verify in package-lock.json]` |
| `bullmq`                  | `^5.66.4`               | Redis-backed job queues and workers (`email-queue`, `media-cleanup`, `notification-*`)    | `src/shared/queues/*`, `src/modules/notification/workers/*`                                  | `[UNVERIFIED — verify in package-lock.json]` |
| `zod`                     | `^4.6.7`                | Runtime validation for env vars, HTTP DTOs, pagination cursors, and outbox event payloads | `src/config/env.ts`, `validate.middleware.ts`, `*/dtos/*`, `event.schemas.ts`                | `[UNVERIFIED — verify in package-lock.json]` |
| `jsonwebtoken`            | `^9.0.3`                | `HS256` access token signing and verification                                             | `auth.service.ts`, `auth.middleware.ts`, `notification-socket.server.ts`                     | `[UNVERIFIED — verify in package-lock.json]` |
| `bcryptjs`                | `^3.0.3`                | 12-round password hashing and comparison                                                  | `auth.service.ts`, `user.service.ts`, `users.seed.ts`                                        | `[UNVERIFIED — verify in package-lock.json]` |
| `passport`                | `^0.7.0`                | OAuth 2.0 middleware framework                                                            | `src/app.ts`, `src/modules/auth/auth.utils.ts`                                               | `[UNVERIFIED — verify in package-lock.json]` |
| `passport-google-oauth20` | `^2.0.0`                | Google OAuth 2.0 strategy                                                                 | `src/modules/auth/auth.utils.ts`                                                             | `[UNVERIFIED — verify in package-lock.json]` |
| `passport-github2`        | `^0.1.12`               | GitHub OAuth 2.0 strategy                                                                 | `src/modules/auth/auth.utils.ts`                                                             | `[UNVERIFIED — verify in package-lock.json]` |
| `helmet`                  | `^8.1.0`                | HTTP security response headers                                                            | `src/app.ts`                                                                                 | `[UNVERIFIED — verify in package-lock.json]` |
| `cors`                    | `^2.x` (`package.json`) | Origin-restricted CORS middleware (`CLIENT_URL`, `credentials: true`)                     | `src/app.ts`                                                                                 | `[UNVERIFIED — verify in package-lock.json]` |
| `cookie-parser`           | `^1.x` (`package.json`) | Parses `refreshToken` and `oauth_state_*` cookies                                         | `src/app.ts`, `auth.controller.ts`, `oauth-state.store.ts`                                   | `[UNVERIFIED — verify in package-lock.json]` |
| `express-rate-limit`      | `^7.5.1`                | IP and SHA-256 email sliding-window rate limiting                                         | `src/shared/middlewares/rate-limit.middleware.ts`                                            | `[UNVERIFIED — verify in package-lock.json]` |
| `rate-limit-redis`        | `^4.3.1`                | Redis backing store (`rl:*`) for `express-rate-limit`                                     | `src/shared/middlewares/rate-limit.middleware.ts`                                            | `[UNVERIFIED — verify in package-lock.json]` |
| `multer`                  | `^2.4.0`                | Multipart form-data file upload handler                                                   | `src/shared/middlewares/upload.middleware.ts`                                                | `[UNVERIFIED — verify in package-lock.json]` |
| `cloudinary`              | `^2.11.0`               | Streaming image upload and asynchronous asset deletion                                    | `upload.middleware.ts`, `media.worker.ts`                                                    | `[UNVERIFIED — verify in package-lock.json]` |
| `nodemailer`              | `^10.0.12`              | Outbound SMTP email transport with STARTTLS/TLS                                           | `src/shared/infra/mailer.ts`                                                                 | `[UNVERIFIED — verify in package-lock.json]` |
| `satori` & `satori-html`  | `^0.33.5` / `^0.3.2`    | HTML/CSS-to-SVG rendering for dynamic 1200x630 profile OG cards                           | `src/shared/utils/og-generator.ts`                                                           | `[UNVERIFIED — verify in package-lock.json]` |
| `@resvg/resvg-js`         | `^2.6.2`                | Rust-backed SVG-to-PNG rasterizer for profile OG cards                                    | `src/shared/utils/og-generator.ts`                                                           | `[UNVERIFIED — verify in package-lock.json]` |
| `slugify`                 | `^1.x` (`package.json`) | URL-safe Article slug generation                                                          | `src/modules/articles/domain/article-slug.ts`, `post-slug.ts`                                | `[UNVERIFIED — verify in package-lock.json]` |
| `sanitize-html`           | `^2.17.0`               | HTML sanitization library (note: resolved `2.18.1` requires Node `>=22.12.0`)             | Installed in `package.json`                                                                  | `[UNVERIFIED — verify in package-lock.json]` |
| `zario`                   | `^0.7.0`                | Structured console and rotating file logger (`logs/combined.log`)                         | `src/config/logger.ts`                                                                       | `[UNVERIFIED — verify in package-lock.json]` |
| `morgan`                  | `^1.10.1`               | HTTP access logging middleware piped into Zario                                           | `src/shared/middlewares/http-logger.middleware.ts`                                           | `[UNVERIFIED — verify in package-lock.json]` |
| `dotenv`                  | `^16.x` / `^17.x`       | Loads `.env` variables at startup and during Drizzle Kit commands                         | `src/config/env.ts`, `drizzle.config.ts`                                                     | `[UNVERIFIED — verify in package-lock.json]` |
| `@google/genai`           | `^2.27.0`               | v2 — see [AI Integration (Gemini) — Coming in v2](../modules/ai.md)                       | `src/shared/ai/` (v2, not documented in v1)                                                  | `[UNVERIFIED — verify in package-lock.json]` |

## Key development dependencies (`package.json`)

| Package                                                                           | Version Range      | Role                                                                              |
| :-------------------------------------------------------------------------------- | :----------------- | :-------------------------------------------------------------------------------- |
| `typescript`                                                                      | `^5.9.3`           | TypeScript compiler (`tsc`)                                                       |
| `drizzle-kit`                                                                     | `^0.31.8`          | SQL migration generator, runner, push tool, and Drizzle Studio                    |
| `ts-node` & `tsconfig-paths`                                                      | See `package.json` | Executes `./src/server.ts` with `@*` path aliases in development (`nodemon.json`) |
| `tsc-alias`                                                                       | See `package.json` | Rewrites `@*` path aliases in compiled `dist/` JavaScript during `npm run build`  |
| `nodemon`                                                                         | See `package.json` | Development file watcher and auto-reloader                                        |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `prettier` | See `package.json` | Flat ESLint 9 linting and Prettier formatting (`eslint.config.mjs`)               |

## Auditing exact licenses locally

Run from the repository root to dump exact SPDX license identifiers from `package-lock.json` / `node_modules`:

```bash
node -e '
const lock = require("./package-lock.json");
const pkgs = Object.entries(lock.packages)
  .filter(([k]) => k && !k.includes("node_modules/node_modules"))
  .map(([k, v]) => `${k.replace(/^node_modules\//, "")}@${v.version}: ${v.license || "UNKNOWN"}`);
console.log(pkgs.sort().join("\n"));
'
```

## Key decisions & rationale

**Why keep `@google/genai` listed here while AI docs are stubbed?** It is an installed runtime dependency in `package.json` and affects bundle size, `npm audit` scope, and licensing, so operators must have visibility into it even though the v2 AI feature is not documented in v1.

## Gotchas & edge cases

**Native binary dependency (`@resvg/resvg-js`):** `@resvg/resvg-js` installs platform-specific native bindings (`linux-arm64-gnu` on OCI Ampere A1 vs. `linux-x64-gnu` / `darwin-arm64` on workstations). Never copy host `node_modules` into a Docker container; always let `Dockerfile` run `npm ci --omit=dev` inside the target architecture build (`--platform linux/arm64`).

## Related

- [Cli Command](./cli-commands.md)
- [Env Vars](./env-vars.md)
- [Limitations & Roadmap](./limitations-and-roadmap.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
