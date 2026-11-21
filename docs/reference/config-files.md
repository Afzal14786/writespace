---
description: Reference guide to every root configuration file in the Writespace repository (TypeScript, ESLint, Drizzle, Nodemon, Docker, and Git).
---

# Configuration Files

> **Purpose:** Summarize the role and key settings of every root-level configuration file in the Writespace repository.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Repository Structure](../codebase/repository-structure.md).

## Overview

All tooling, compiler, linter, database migration, and container definitions live in root-level configuration files. None of these files contain runtime secrets; secrets are injected exclusively through `.env` or `.env.production`.

## Root configuration file inventory

| File                          | Tool                    | Key Settings & Invariants                                                                                                                                                                                                                                                                                                                                                   |
| :---------------------------- | :---------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`package.json`**            | npm / Node.js           | Package name `writespace-backend`, version `1.0.0`, MIT license, `main: "dist/server.js"`, scripts (`dev`, `build`, `start`, `lint`, `db:*`, `studio`), runtime dependencies, and `devDependencies`.                                                                                                                                                                        |
| **`tsconfig.json`**           | TypeScript (`^5.9.3`)   | `target: "es2022"`, `module: "CommonJS"`, `moduleResolution: "node"`, `rootDir: "./src"`, `outDir: "./dist"`, `strict: true`, `strictPropertyInitialization: false`, `esModuleInterop: true`, `skipLibCheck: true`, `sourceMap: true`. Defines path aliases: `@modules/*`, `@config/*`, `@shared/*`, `@db/*`. Excludes `node_modules`, `dist`, `test`.                      |
| **`tsconfig.eslint.json`**    | TypeScript ESLint       | Extends `./tsconfig.json` (`noEmit: true`) and expands `include` to cover `src/**/*.ts`, `test/**/*.ts`, and `*.config.ts` so ESLint type-aware rules lint root config files and tests too.                                                                                                                                                                                 |
| **`eslint.config.mjs`**       | ESLint 9 (Flat Config)  | Ignores `dist/`, `node_modules/`, `logs/`, `uploads/`, `drizzle/`, `eslint.config.mjs`. Applies `@eslint/js` recommended + `typescript-eslint` recommended + type-checked rules (`project: "./tsconfig.eslint.json"`). Warns on `@typescript-eslint/no-unsafe-*`, enforces `no-unused-vars` ignoring `^_` prefixes, and applies `eslint-config-prettier`.                   |
| **`.prettierrc`**             | Prettier                | Present at repository root (0 bytes — uses Prettier defaults).                                                                                                                                                                                                                                                                                                              |
| **`nodemon.json`**            | Nodemon                 | Watches `["src"]`, extensions `"ts"`, ignores `["src/**/*.spec.ts"]`, executes `"ts-node -r tsconfig-paths/register ./src/server.ts"`.                                                                                                                                                                                                                                      |
| **`drizzle.config.ts`**       | Drizzle Kit (`^0.31.8`) | Loads `dotenv/config`, requires `process.env.DATABASE_DIRECT_URL` (throws `AppError(500)` if unset), reads schema from `./src/db/schema/index.ts`, writes SQL migrations to `./drizzle`, sets `dialect: "postgresql"`, and isolates migration history in `drizzle.__drizzle_migrations`.                                                                                    |
| **`Dockerfile`**              | Docker                  | Multi-stage build on `node:24-bookworm-slim`: `base` (`npm ci` + `mkdir -p logs uploads`), `development` (`EXPOSE 8000`, `npm run dev`), `builder` (`npm run build`), `production` (`NODE_ENV=production`, `npm ci --omit=dev`, copies `dist`, `chown node:node`, runs as `USER node`, `CMD ["node", "dist/server.js"]`).                                                   |
| **`docker-compose.yml`**      | Docker Compose (Dev)    | Defines `api` (`writespace-api-dev`, `target: development`, `stop_grace_period: 30s`, binds `127.0.0.1:${HOST_PORT:-8000}:8000`, bind-mounts `./src`, `./logs`, `./uploads`), `postgres` (`postgres:18-alpine`, `127.0.0.1:5433:5432`, volume `postgres_data_v18`), and `redis` (`redis:7-alpine --appendonly yes`, `127.0.0.1:6380:6379`, volume `redis_data`).            |
| **`docker-compose.prod.yml`** | Docker Compose (Prod)   | Defines `api` (`writespace-api`, `image: writespace-api:production`, `target: production`, `restart: unless-stopped`, `stop_grace_period: 30s`, `env_file: .env.production`, binds `127.0.0.1:${HOST_PORT:-8000}:8000`, `/health` healthcheck every 30s, named volumes `api_logs` and `api_uploads`). Requires Path A override to add internal-only `postgres` and `redis`. |
| **`.dockerignore`**           | Docker Build Context    | Excludes `.git`, `node_modules`, `dist`, `logs`, `uploads`, `.env*`, `docs`, `test`, `tests`, `README.md`, and IDE folders from Docker builds.                                                                                                                                                                                                                              |
| **`.gitignore`**              | Git                     | Ignores `node_modules/`, `dist/`, `.env`, `.env.local`, `.env.*.local`, `.env.production`, `logs/*` (except `!logs/.gitkeep`), `*.log`, `uploads/`, and OS/editor swap files.                                                                                                                                                                                               |
| **`.env.example`**            | Environment Template    | Documents local defaults for Docker Compose and native Node.js (note: 8 outbox/delivery env vars are pending addition to `.env.example`; see [Environment Variables](env-vars.md)).                                                                                                                                                                                         |

## Key decisions & rationale

- **Why maintain a separate `tsconfig.eslint.json`?** Keeping `test/` and `*.config.ts` out of `tsconfig.json` ensures `npm run build` compiles only `src/` into `dist/`, while `tsconfig.eslint.json` still gives `npm run lint` full TypeScript type-checking over `drizzle.config.ts` and test files.

## Gotchas & edge cases

- **`.dockerignore` excludes `.env*`:** Never expect a local `.env` file to be baked into a Docker image; environment variables must always be supplied at container runtime via `env_file:` or `environment:` in Docker Compose.

## Related

- [Repository Structure](../codebase/repository-structure.md)
- [Environment Variables](env-vars.md)
- [NPM Scripts & CLI Commands](cli-commands.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
