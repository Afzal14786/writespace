---
description: Known architectural limitations in Writespace v1 and explicitly deferred features planned for v2 and future releases.
---

# Known Limitations & v1 Deferred Roadmap

> **Purpose:** Document every known limitation in Writespace `v1.0.0` alongside every capability explicitly deferred out of v1 so developers and operators never mistake planned work for live behavior.
> **Audience:** Internal backend developers, first-party client integrators, and operations maintainers.
> **Prerequisites:** Read [Architecture Overview (C4 L1 & L2)](../architecture/overview.md) and [Deployment Topology (Path A)](../architecture/deployment-topology.md).

## Overview

Writespace `v1.0.0` delivers the core social blogging backend—authentication and server-managed sessions, Posts and Articles on `content_items`, unified interactions, and the transactional outbox/notification pipeline. Several infrastructure, product, and operational capabilities are deliberately deferred to keep v1 deployable and maintainable on a single OCI Always Free Ampere A1 VM (Path A).

## Explicitly deferred for v1 (planned roadmap)

| Deferred Capability                             | Current State in `v1.0.0`                                                                                                                                                                                                                                                                            | Target Phase / Notes                                                                  |
| :---------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| **AI post-assistant (Gemini)**                  | Endpoint surface (`/api/v1/ai/*`) and provider infrastructure (`src/shared/ai/`) exist in code but are out of scope for v1 documentation.                                                                                                                                                            | **v2 planned:** See [AI Integration (Gemini) — Coming in v2](../modules/ai.md).       |
| **Admin role & moderation panel**               | `users.role` enum (`'user'`, `'admin'`) exists in `src/db/schema/users.ts`, and `"admin"` has elevated permissions on 3 endpoints (`PUT /users/:id`, `DELETE /users/:id`, `DELETE /interactions/comments/:commentId`), but there is no admin panel, moderation queue, or admin-specific API surface. | Planned post-v1.                                                                      |
| **Traffic analytics & view/read tracking**      | `content_items.view_count` and `users.total_reads` columns exist in the schema and are populated by `npm run db:seed`, but no `GET` endpoint increments them at runtime.                                                                                                                             | Planned post-v1.                                                                      |
| **Statistics dashboards & APM / Metrics**       | v1 relies exclusively on Docker stdout logs, Zario `logs/combined.log`, and `GET /health`. No Prometheus `/metrics`, OpenTelemetry traces, or Grafana dashboards exist.                                                                                                                              | Planned post-v1.                                                                      |
| **CI/CD automated deploy pipeline**             | No automated build/deploy pipeline; v1 deploys manually via SSH + `docker compose` (see [Build & Manual Deployment Workflow](../operations/ci-cd.md)).                                                                                                                                               | Planned post-v1.                                                                      |
| **Staging environment**                         | Only Local Development and Production (Path A) exist in v1.                                                                                                                                                                                                                                          | Planned post-v1.                                                                      |
| **High availability (HA) / multi-node scaling** | Single OCI VM is a single point of failure; maintenance requires downtime. Multi-node scaling requires `@socket.io/redis-adapter`, PgBouncer/managed pooling, and a load balancer.                                                                                                                   | Planned via Path B ([ADR-0010](../decisions/ADR-0010-path-a-to-path-b-migration.md)). |
| **PgBouncer connection pooling**                | Deferred in Path A (`ADR-0009`); `pg.Pool` (`DB_POOL_MAX=10`) connects directly to co-located PostgreSQL.                                                                                                                                                                                            | Revisit on horizontal scale or Path B cutover.                                        |
| **Offsite backup automation**                   | Local nightly `pg_dump` script is proposed in [Backup, Recovery & Outbox Replay](../operations/backup-and-recovery.md); automated offsite replication to OCI Object Storage / R2 is deferred until configured by ops.                                                                                | Pre-deploy / post-v1 ops TODO.                                                        |

## Known technical limitations in `v1.0.0` codebase

1. **No scheduled-content publisher worker:** Posts and Articles can be saved with `status = "scheduled"` and a future `scheduledAt` timestamp (indexed by `content_items_status_scheduled_at_idx`), but no background worker in `src/server.ts` currently promotes due `scheduled` items to `published` automatically.
2. **Unwired notification schema capabilities:** Three schema features exist in `drizzle/0000_initial_schema.sql` but have no active runtime handlers or routes yet:
   - `notification_user_settings` (per-user timezone and quiet hours),
   - `notification_suppressions` (hashed bounce/complaint suppression list),
   - `browser_push` channel delivery and `daily_digest` / `weekly_digest` email batching.
3. **No automated PostgreSQL retention cleanup jobs:** Indexes exist on `processed_events(processed_at)` and `refresh_tokens(expires_at)`, but no scheduled worker purges old `PUBLISHED` `outbox_events`, old `processed_events`, or expired `auth_sessions`/`refresh_tokens`.
4. **Native OAuth callback unsupported (`x-client-type: native`):** `AuthController.googleCallback` and `githubCallback` (`src/modules/auth/auth.controller.ts`) reject native client requests with `400 Bad Request`; OAuth sign-in is browser-only in v1.
5. **`ContentDocument` (`version: 1`) block types:** Currently supports `paragraph` (`text`, `link`, `mention`) and `code` blocks only. Inline Article images, headings, lists, and blockquotes require a `version: 2` schema expansion ([ADR-0002](../decisions/ADR-0002-structured-content-document.md)).
6. **Published Article slug redirects:** Because URL redirect tables do not exist yet, changing `slug` on an already `published` Article is blocked with `400 Bad Request` (`src/modules/articles/services/article-command.service.ts`).
7. **Legacy `.env.example` gap (8 outbox variables):** Eight outbox/delivery variables validated in `src/config/env.ts` are pending addition to `.env.example` in a follow-up commit (see [Environment Variables](env-vars.md)).
8. **`drizzle-kit` excluded from `production` Docker stage:** Because `drizzle-kit` is in `devDependencies`, production migrations must run from a `builder` image or host runner rather than the `production` container image (see [Build & Manual Deployment Workflow](../operations/ci-cd.md)).

## Key decisions & rationale

- **Why document unimplemented schema columns (`notification_user_settings`, `view_count`, `scheduled`) explicitly?** When a new developer reads `src/db/schema/`, seeing `quiet_hours_start` or `scheduled_at` can falsely imply an active worker exists. Listing every partial or deferred capability here prevents wasted debugging time.

## Gotchas & edge cases

- **Updating a seeded demo Article (`PUT /api/v1/articles/:id`):** Seeded Articles have `cover_image_url` set with `cover_image_public_id = NULL`, which triggers the `500` integrity guard in `ArticleMediaService.fromDatabase` on update (see [Media & OG Image Handling](../modules/media.md)).

## Related

- [AI Integration (Gemini) — Coming in v2](../modules/ai.md)
- [ADR-0009: Defer PgBouncer in Single-VM Topology (Path A)](../decisions/ADR-0009-defer-pgbouncer-single-vm.md)
- [ADR-0010: Single-VM (Path A) to Managed Services (Path B) Migration Strategy](../decisions/ADR-0010-path-a-to-path-b-migration.md)
- [Documentation Changelog](../changelog.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
