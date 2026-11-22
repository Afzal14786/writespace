---
description: How database migrations are configured, generated, and applied using Drizzle Kit and DATABASE_DIRECT_URL in Writespace.
---

# Migrations & Drizzle Kit

> **Purpose:** Document how Writespace manages PostgreSQL schema changes using Drizzle Kit (`drizzle.config.ts`), `drizzle/0000_initial_schema.sql`, and the snapshot metadata in `drizzle/meta/`.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Database Schema Reference](schema.md) and [ADR-0006: Direct PostgreSQL Connection (`DATABASE_DIRECT_URL`) for Drizzle Migrations](../decisions/ADR-0006-direct-connection-migrations.md).

## Overview

Writespace manages its PostgreSQL schema declaratively in TypeScript under `src/db/schema/` and uses **Drizzle Kit** (`drizzle-kit` `^0.31.8` in `package.json`) to generate versioned SQL migration files in `drizzle/`. In production and standard local development, migrations are applied via `npm run db:migrate`, which records applied migrations in `drizzle.__drizzle_migrations`.

## Drizzle Kit configuration (`drizzle.config.ts`)

`drizzle.config.ts` at the repository root configures four key settings:

```typescript
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  migrations: {
    schema: "drizzle",
    table: "__drizzle_migrations",
  },
  dbCredentials: {
    url: databaseDirectUrl,
  },
});
```

**Mandatory `DATABASE_DIRECT_URL`:** Before exporting the config, `drizzle.config.ts` reads `process.env.DATABASE_DIRECT_URL`. If it is missing or empty, it throws `new AppError(HTTP_STATUS.INTERNAL_SERVER_ERROR, "DATABASE_DIRECT_URL must be configured for Drizzle Kit operations.")`. It intentionally never falls back to `DATABASE_URL` ([ADR-0006](../decisions/ADR-0006-direct-connection-migrations.md)).

**Isolated migration schema (`drizzle.__drizzle_migrations`):** Migration tracking metadata is stored in the `drizzle` schema rather than mixing with application tables in `public`.

## Migration artifacts in `drizzle/`

The `drizzle/` directory contains the committed SQL migrations and Drizzle Kit's internal diffing metadata:

| Path                              | Purpose                                                                                                                                                                                                                                                 | Git Policy                              |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------- |
| `drizzle/0000_initial_schema.sql` | Baseline SQL migration creating all 8 public enums, all 28 public tables, 34 foreign keys, and 53 B-tree/unique/partial indexes separated by `--> statement-breakpoint`.                                                                                | Must be committed.                      |
| `drizzle/meta/_journal.json`      | Ordered manifest of generated migrations (`idx: 0`, `tag: "0000_initial_schema"`, `version: "7"`).                                                                                                                                                      | Must be committed.                      |
| `drizzle/meta/0000_snapshot.json` | Complete JSON AST snapshot of the schema at migration 0000 (`id: "9de52d20-5f8a-4410-97a8-c3d87eb4c9e4"`). Drizzle Kit compares `src/db/schema/index.ts` against the latest snapshot in `drizzle/meta/` to compute the SQL diff for the next migration. | Must be committed. Never edit manually. |
| `drizzle/0002_chilly_calypso.sql` | Adds `article_media` and `content_reports` tables, `comments.moderation_status` column + check constraint, GIN indexes on `posts.tags` and `articles.tags`, and `content_items_author_type_status_updated_idx`.                                         | **Must be committed.**                  |

## NPM migration commands (`package.json`)

| Script                | Underlying Command     | When to Use                                                                                                                                              |
| :-------------------- | :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:generate` | `drizzle-kit generate` | After modifying any file in `src/db/schema/`, run this to generate the next `drizzle/000X_<name>.sql` file and update `drizzle/meta/`.                   |
| `npm run db:migrate`  | `drizzle-kit migrate`  | Standard workflow in local development and production to apply pending SQL migrations from `drizzle/` and record them in `drizzle.__drizzle_migrations`. |
| `npm run db:push`     | `drizzle-kit push`     | Prototyping-only workflow that diffs `src/db/schema/index.ts` directly against the live database without generating or recording migration files.        |
| `npm run studio`      | `drizzle-kit studio`   | Launches the local Drizzle Studio web UI against `DATABASE_DIRECT_URL` to inspect tables and rows.                                                       |

## How to add a new migration safely

{% stepper %}
{% step %}

### Edit the TypeScript schema in `src/db/schema/`

Modify an existing table definition in `src/db/schema/<table-name>.ts` or add a new schema file and export it from `src/db/schema/index.ts` (and `src/db/schema/relations.ts` if adding relational queries).
{% endstep %}

{% step %}

### Generate the SQL migration and snapshot

Run `db:generate` on your host (or inside the `api` container):

```bash
npm run db:generate
```

Drizzle Kit compares `src/db/schema/index.ts` against the latest snapshot in `drizzle/meta/`, writes a new `drizzle/0001_<tag>.sql` file, creates `drizzle/meta/0001_snapshot.json`, and appends an entry to `drizzle/meta/_journal.json`.
{% endstep %}

{% step %}

### Review the generated SQL before applying

Open the generated `drizzle/0001_<tag>.sql` file and inspect every DDL statement:

- Verify that column renames or type changes do not drop and recreate columns with data loss.
- Check that new `NOT NULL` columns on populated tables either have a safe `DEFAULT` or backfill existing rows first.

{% endstep %}

{% step %}

### Apply and test the migration locally

Run `db:migrate` and verify that `npm run db:seed` (on a clean DB) and the application boot cleanly:

```bash
# Native Node.js
npm run db:migrate

# Docker Compose
docker compose exec api npm run db:migrate
```

{% endstep %}

{% step %}

### Commit schema, SQL, and `drizzle/meta/` together

Stage and commit the changes in `src/db/schema/`, `drizzle/*.sql`, and `drizzle/meta/*` in the same Git commit so the TypeScript schema and Drizzle snapshot history never diverge.
{% endstep %}
{% endstepper %}

## Rollback & recovery policy

Drizzle Kit does not auto-generate down migration scripts. Follow these rules for rollbacks:

**Local development:** Drop and recreate the local `writespace` database (or run `docker compose down -v && docker compose up -d`), then re-run `npm run db:migrate` and `npm run db:seed`.

**Production (Path A):**

- Always take a fresh `pg_dump -Fc` snapshot immediately before running `db:migrate` during a release (see [Release & Rollback Process](../operations/release-process.md) and [Backup, Recovery & Outbox Replay](../operations/backup-and-recovery.md)).
- Favor backward-compatible, expand-and-contract migrations (add nullable column → deploy code → backfill → add constraint in a later release).
- If a migration fails mid-transaction in PostgreSQL, the DDL transaction rolls back automatically; if a committed migration must be reversed, either apply a forward corrective migration or restore the pre-deploy `pg_dump` backup.

## Key decisions & rationale

**Why commit `drizzle/meta/` alongside `drizzle/*.sql`?** Drizzle Kit does not connect to a live database during `npm run db:generate`; it computes diffs purely by comparing your current TypeScript AST in `src/db/schema/index.ts` against the most recent `drizzle/meta/*_snapshot.json`. If `drizzle/meta/` were gitignored, `drizzle-kit generate` would regenerate the entire 28-table initial schema from scratch on every developer's machine.

## Gotchas & edge cases

- **Never run both `db:push` and `db:migrate` on the same database instance:** `npm run db:push` creates tables in `public` without inserting a record into `drizzle.__drizzle_migrations`. If you later run `npm run db:migrate` on that same database, Drizzle Kit will attempt to run `0000_initial_schema.sql` from the beginning and fail with `type "user_role" already exists`.
- **Adding values to PostgreSQL ENUM types vs. TEXT + CHECK constraints:** Notice in `src/db/schema/` that newer tables (`notifications`, `notification_deliveries`, `notification_delivery_attempts`, `notification_groups`, `notification_preferences`, `processed_events`, `auth_identities`, `auth_sessions`, `auth_challenges`) use `text` columns with SQL `CHECK (... IN (...))` constraints rather than `pgEnum`. As noted in `src/db/schema/outbox-events.ts`, using `text` + `CHECK` avoids `ALTER TYPE ... ADD VALUE` migration restrictions in PostgreSQL.

## Related

- [Database Schema Reference](schema.md)
- [Deterministic Seeding & Fixtures](seed-and-fixtures.md)
- [ADR-0006: Direct PostgreSQL Connection (`DATABASE_DIRECT_URL`) for Drizzle Migrations](../decisions/ADR-0006-direct-connection-migrations.md)
- [Release & Rollback Process](../operations/release-process.md)

---

_Last verified against: v1.0.0 (4ebc774, documentation branch, 2026-11-22)_
