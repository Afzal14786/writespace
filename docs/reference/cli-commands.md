---
description: Complete reference for Writespace npm scripts, database CLI commands, and Docker Compose operational commands.
---

# NPM Scripts & CLI Commands

> **Purpose:** Document every script defined in `package.json` and the standard Docker Compose commands used during local development and Path A operations.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Installation & Local Setup](../getting-started/installation.md).

## Overview

Writespace exposes its development, build, linting, and Drizzle database workflows through `package.json` scripts and `scripts/seed.sh`. There is no separate published end-user CLI binary.

## NPM scripts (`package.json`)

| Command               | Underlying Script                                                                              | Environment / Prerequisites                 | Purpose                                                                                                                                                |
| :-------------------- | :--------------------------------------------------------------------------------------------- | :------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | `nodemon` (configured by `nodemon.json`: `ts-node -r tsconfig-paths/register ./src/server.ts`) | `.env`, running Postgres & Redis            | Starts the TypeScript dev server with automatic reload on `.ts` file edits in `src/`.                                                                  |
| `npm run build`       | `tsc && tsc-alias`                                                                             | `tsconfig.json`                             | Compiles `src/` into CommonJS JavaScript in `dist/` and rewrites `@modules/*`, `@config/*`, `@shared/*`, and `@db/*` path aliases to relative imports. |
| `npm start`           | `node dist/server.js`                                                                          | Built `dist/` directory                     | Starts the compiled production server directly with Node.js.                                                                                           |
| `npm run lint`        | `eslint .`                                                                                     | `eslint.config.mjs`, `tsconfig.eslint.json` | Runs ESLint 9 flat config checks across `.ts`, `.js`, `.mjs`, and `.cjs` files.                                                                        |
| `npm run db:generate` | `drizzle-kit generate`                                                                         | `DATABASE_DIRECT_URL` set                   | Diffs `src/db/schema/index.ts` against `drizzle/meta/` snapshots and generates a new SQL migration in `drizzle/`.                                      |
| `npm run db:migrate`  | `drizzle-kit migrate`                                                                          | `DATABASE_DIRECT_URL` set                   | Applies pending SQL migrations from `drizzle/` and updates `drizzle.__drizzle_migrations`.                                                             |
| `npm run db:push`     | `drizzle-kit push`                                                                             | `DATABASE_DIRECT_URL` set                   | Pushes `src/db/schema/index.ts` directly to PostgreSQL without writing migration files (prototyping only; do not mix with `db:migrate`).               |
| `npm run db:seed`     | `sh scripts/seed.sh`                                                                           | Empty `users` table, migrated schema        | Executes `src/scripts/seed/index.ts` in one transaction to seed deterministic demo users, content, interactions, notifications, and counters.          |
| `npm run studio`      | `drizzle-kit studio`                                                                           | `DATABASE_DIRECT_URL` set                   | Opens the local Drizzle Studio web UI for inspecting PostgreSQL tables.                                                                                |

> **TODO(owner):** verify whether any additional scripts (such as `lint:fix`, `format`, or `test`) were added to `package.json` after commit `12bc4d7`.

## Common Docker Compose commands

### Local development (`docker-compose.yml`)

```bash
# Build and start api, postgres:18-alpine, and redis:7-alpine in background
docker compose up --build -d

# Stream API logs
docker compose logs -f api

# Run migrations and seed inside the dev API container
docker compose exec api npm run db:migrate
docker compose exec api npm run db:seed

# Reset local database and Redis volumes completely (DESTRUCTIVE)
docker compose down -v
```

### Production Path A (`docker-compose.prod.yml` + override)

```bash
# Build ARM64 image on A1 host and recreate only the api container
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml build api
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d --no-deps api

# Inspect running container status and logs
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml ps
docker logs -f --tail=100 writespace-api
```

## Key decisions & rationale

**Why invoke `sh scripts/seed.sh` for `npm run db:seed`?** Wrapping the TypeScript seed execution in `scripts/seed.sh` keeps the invocation consistent across local shells and Docker containers (`docker compose exec api npm run db:seed`).

## Gotchas & edge cases

**Running `npm run dev` inside `docker-compose.yml`:** `docker-compose.yml` overrides the default Nodemon invocation with `npm run dev -- --legacy-watch --ext ts,js,json --signal SIGTERM` so file-watching works reliably across Docker Desktop bind mounts and triggers `gracefulShutdown` via `SIGTERM`.

**Do not run `tsc` without `tsc-alias`:** Running `npx tsc` alone leaves `@config/*` and `@modules/*` aliases unresolved in `dist/`, causing `MODULE_NOT_FOUND` errors on `npm start`. Always use `npm run build`.

## Related

- [Config Files](./config-files.md)
- [Env Vars](./env-vars.md)
- [Configuration Files](./config-files.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
