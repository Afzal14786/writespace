---
description: Chronological changelog of the Writespace engineering documentation suite.
---

# Documentation Changelog

## Phase 1 — Batch 1 Changelog

| Action    | File Path                          | Summary of Changes                                                                                                                                                    |
| :-------- | :--------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Added** | `.gitbook.yaml`                    | Configured GitBook root, `README.md`, and `SUMMARY.md`.                                                                                                               |
| **Added** | `SUMMARY.md`                       | Full GitBook TOC with the 3 approved edits (`api/endpoints/ai.md` removed, `modules/ai.md` marked as v2 stub, `modules/media.md` titled _Media & OG Image Handling_). |
| **Added** | `README.md`                        | Documentation landing page with role-based navigation table, high-level Mermaid architecture diagram, and architectural pillars.                                      |
| **Added** | `getting-started/prerequisites.md` | Docker Compose vs. Native Node.js requirements, Node 24 / PG 18 / Redis 7 versions, and boot-time Zod secret validation rules.                                        |
| **Added** | `getting-started/installation.md`  | Step-by-step setup, `uploads/` and `logs/` directory rules (Finding B.2), and `db:migrate` vs. `db:push` guidance.                                                    |
| **Added** | `getting-started/quickstart.md`    | 5-minute quickstart covering Docker boot, `db:seed` output (10 users, 100 content items), `/health`, `/check-username`, and `/auth/login`.                            |
| **Added** | `getting-started/configuration.md` | Configuration profiles table, resolved `PORT=8000` default note (Condition 2), cross-field Zod refinements, and `OUTBOX_PROCESSING_ENABLED` flag.                     |
| **Added** | `getting-started/project-tour.md`  | Guided tour of `src/server.ts` bootstrap, `src/app.ts` middleware flowchart, and an end-to-end reaction-to-Socket.IO trace.                                           |

## Phase 1 Batch 2 — Changelog

| Action | File                                  | Summary                                                                                                                                                                                                                                          |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Added  | `concepts/overview.md`                | Documented the 5 core mental models of Writespace (content_items shared identity, unified interactions + dual event recording, server-managed sessions, two-stage transactional outbox, and streaming media lifecycle) with a Mermaid flowchart. |
| Added  | `concepts/domain-model.md`            | Mapped all 28 tables across 4 bounded contexts with lifecycle states, FK delete rules (RESTRICT, CASCADE, SET NULL), and a 15-node core erDiagram.                                                                                               |
| Added  | `concepts/glossary.md`                | Defined 27 canonical Writespace domain, security, and architectural terms (A–Z) with database identifiers and source paths.                                                                                                                      |
| Added  | `concepts/faq.md`                     | Answered 10 high-value engineering FAQs traced directly to schema, service, and repository implementations.                                                                                                                                      |
| Added  | `architecture/overview.md`            | Created C4 Level 1 System Context and C4 Level 2 Container diagrams and tables; enforced the AI v2 stub policy (AI (v2, not documented) single box).                                                                                             |
| Added  | `architecture/components.md`          | Created C4 Level 3 Component diagram and detailed breakdown of middlewares, controllers, facade/sub-service/domain layering, and workers; enforced the AI v2 stub policy.                                                                        |
| Added  | `architecture/data-flow.md`           | Authored 3 end-to-end Mermaid sequence diagrams covering content creation + media rollback cleanup, two-stage outbox-to-channel delivery with lease heartbeats, and refresh token rotation + reuse detection.                                    |
| Added  | `architecture/tech-stack.md`          | Documented all runtime, framework, database, queue, validation, auth, rate-limit, media, OG rendering, and logging technologies with rationale and trade-offs.                                                                                   |
| Added  | `architecture/deployment-topology.md` | Documented local Docker Compose topology and intended Path A single-VM OCI Ampere A1 ARM64 topology, including proposed postgres and redis Compose additions, dual firewalls, and PgBouncer deferral.                                            |
| Added  | `architecture/cross-cutting.md`       | Documented Zario/Morgan logging, credential redaction, ApiResponse/AppError/errorHandler mappings, JWT+session auth, trusted-origin CSRF, 10 Redis rate limiters, FOR UPDATE lock ordering, and Cache-Control policies.                          |
| Added  | `architecture/diagrams.md`            | Registered all 23 Mermaid diagrams across the documentation suite with target pages, diagram types, scopes, and authoring rules.                                                                                                                 |

## Phase 1 Batch 3 — Changelog

| Action | File                                                         | Summary                                                                                                                                                                                                              |
| ------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `decisions/README.md`                                        | Concise 25-line ADR index with status legend, 10-row decision summary table, and instructions for adding future ADRs.                                                                                                |
| Added  | `decisions/ADR-0001-shared-content-identity.md`              | Documented the class-table inheritance decision (`content_items` parent with 1:1 `posts` and `articles` subtypes), rejected single-table and dual-FK options, and the application-enforced `content_type` trade-off. |
| Added  | `decisions/ADR-0002-structured-content-document.md`          | Documented why prose, links, mentions, and code live in versioned `ContentDocument` JSONB (`version: 1`) while Post images live in `post_media` and mentions sync to `content_mentions`.                             |
| Added  | `decisions/ADR-0003-transactional-outbox-and-idempotency.md` | Documented the transactional outbox pattern (`outbox_events`), minimal `{ eventId }` BullMQ payloads, and why `processed_events` omits a foreign key to `outbox_events`.                                             |
| Added  | `decisions/ADR-0004-decoupled-notification-architecture.md`  | Documented the separation of `notifications` (inbox), `notification_groups` + `notification_group_events` (5-minute Post reaction aggregation), and `notification_deliveries` (transport).                           |
| Added  | `decisions/ADR-0005-dual-lease-delivery-reconciliation.md`   | Documented the dual-lease model on `notification_deliveries` (worker lease with 20s heartbeat vs. reconciliation lease) and why expired worker leases and uncertain SMTP errors transition to `unknown`.             |
| Added  | `decisions/ADR-0006-direct-connection-migrations.md`         | Documented why `drizzle.config.ts` requires `DATABASE_DIRECT_URL` without falling back to `DATABASE_URL` and stores migration metadata in `drizzle.__drizzle_migrations`.                                            |
| Added  | `decisions/ADR-0007-session-and-refresh-token-rotation.md`   | Documented server-managed `auth_sessions` checked on every HTTP and Socket.IO request, SHA-256 hashed refresh token rotation, and session-wide revocation on token reuse.                                            |
| Added  | `decisions/ADR-0008-transactional-denormalized-counters.md`  | Documented denormalized counters on `users`, `content_items`, and `comments`, `FOR UPDATE` lock ordering rules, and single-row write contention trade-offs.                                                          |
| Added  | `decisions/ADR-0009-defer-pgbouncer-single-vm.md`            | Proposed ADR explaining why PgBouncer is deferred in the v1 single-VM OCI Ampere A1 topology (`DB_POOL_MAX=10`) and when to revisit.                                                                                 |
| Added  | `decisions/ADR-0010-path-a-to-path-b-migration.md`           | Proposed ADR defining the 5-step cutover strategy from co-located single-VM containers (Path A) to external managed PostgreSQL and Redis (Path B).                                                                   |

<br/>

## Phase 2 Batch 1 — Changelog

| Action | File                               | Summary                                                                                                                                                                                                                                       |
| ------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `codebase/repository-structure.md` | Annotated depth-3 directory tree, runtime directory rules (`logs/`, `uploads/`, `dist/`), and one-time mention of `restructure-writespace-docs.sh` (Finding B.1).                                                                             |
| Added  | `codebase/module-map.md`           | Module ownership matrix mapping `auth`, `sessions`, `users`, `posts`, `articles`, `interactions`, `notification`, and `shared` to routes, tables, Redis keys, and cross-module exports.                                                       |
| Added  | `codebase/entry-points.md`         | Detailed `src/server.ts` bootstrap table, signal handlers, LIFO `unshift` graceful shutdown sequence, and Diagram #13 (Server Bootstrap & LIFO Graceful Shutdown Sequence).                                                                   |
| Added  | `codebase/conventions.md`          | Documented `interactions.controllers.ts` plural naming (Finding A.1), facade + sub-services pattern (Finding A.2), pure `*/domain/` layer rule (Finding A.3), `DatabaseTransaction` propagation, and microsecond Base64URL cursor pagination. |
| Added  | `modules/auth.md`                  | Deep-dive into `src/modules/auth/` and `src/modules/sessions/`, HMAC-SHA256 OTP registration, `RedisOAuthStateStore` (Diagram #14), password reset/change session revocation, and token rotation.                                             |
| Added  | `modules/users.md`                 | Deep-dive into `src/modules/users/`, `PublicUser` vs. `PublicProfile` projections, username availability suggestions, `ILIKE` search, pre-Multer authorization, and soft-delete suspension.                                                   |
| Added  | `modules/content.md`               | Deep-dive into `src/modules/posts/` and `src/modules/articles/`, Posts vs. Articles comparison table, `ContentDocument` processing, mention diffing, optimistic concurrency, and Diagram #15 (Content Lifecycle State Machine).               |
| Added  | `modules/interactions.md`          | Deep-dive into `src/modules/interactions/` covering threaded comments, 7-type reactions, deadlock-free follow locking, saves, shares, and `outbox_events` vs. `interaction_events`.                                                           |
| Added  | `modules/notifications.md`         | Deep-dive into `src/modules/notification/` covering the 12-event registry, policy catalog, 5-minute Post reaction grouping, Diagram #16 (Inbox Lifecycle), Diagram #17 (Channel Delivery Lifecycle), and email templates.                     |
| Added  | `modules/media.md`                 | Cross-cutting guide to `CloudinaryStorageEngine`, `PostMediaService`, `ArticleMediaService`, `media-cleanup` queue/worker, Satori/Resvg OG PNG rendering, and `botInterceptor`.                                                               |
| Added  | `modules/ai.md`                    | Exact v2 stub page per the locked AI v2 stub policy.                                                                                                                                                                                          |

## Phase 2 Batch 2 — Changelog

| Action | File                                    | Summary                                                                                                                                                                                                                                                                                                                           |
| ------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `data/schema.md`                        | Complete reference for all 8 PostgreSQL enums and all 28 application tables with columns, types, defaults, FKs (CASCADE, RESTRICT, SET NULL), check constraints, B-tree/partial index rationale, PII callouts, and 3 split erDiagram blocks (Diagrams #18, #19, #20).                                                             |
| Added  | `data/migrations.md`                    | Documented `drizzle.config.ts` (`DATABASE_DIRECT_URL` requirement, `drizzle.__drizzle_migrations`), `drizzle/0000_initial_schema.sql`, `drizzle/meta/` (`0000_snapshot.json` and `_journal.json` per Finding C), step-by-step migration workflow, and rollback policy.                                                            |
| Added  | `data/seed-and-fixtures.md`             | Documented `npm run db:seed`, deterministic UUID v5 `seedUuid(key)` generation, all 10 demo user credentials (`WritespaceDemo2026!`), and the 6-stage single-transaction seeding pipeline.                                                                                                                                        |
| Added  | `data/retention-and-pii.md`             | Cataloged all PII and credential-digest columns across the 28 tables, account suspension vs. FK SET NULL/CASCADE anonymization rules, and Redis/BullMQ TTL and `removeOnFail` retention windows.                                                                                                                                  |
| Added  | `backend/overview.md`                   | Documented the single-process Node.js 24 execution model, worker concurrency budget vs. `DB_POOL_MAX=10`, `pg.Pool` configuration (`src/db/index.ts`), and the dual Redis client setup (`redis.ts` vs. `bullmq.ts`).                                                                                                              |
| Added  | `backend/services.md`                   | Cataloged all pessimistic `FOR UPDATE` row-locking orders, unlocked-lookup-then-parent-lock re-verification patterns, optimistic concurrency (`content_items.version`), and `clock_timestamp()` lease synchronization.                                                                                                            |
| Added  | `backend/background-jobs-and-queues.md` | Documented all 4 BullMQ queues and 2 PostgreSQL polling workers, Pending `.env.example` note for the 8 outbox env vars (Condition 3), Diagram #22 (BullMQ Queue Topology & SMTP Error Classification), `emailWorker` vs. `NotificationEmailHandler` SMTP differences, outbox jitter formula, and the 4-step reconciliation cycle. |
| Added  | `backend/caching.md`                    | Documented all Redis key namespaces (`rl:*`, `oauth:state:*`, `auth:register:*`, `bull:*`), lazy `RedisStore` initialization, in-memory `fontCache` (`og-generator.ts`), and HTTP `Cache-Control` policies.                                                                                                                       |
| Added  | `backend/third-party-integrations.md`   | Documented Cloudinary streaming/cleanup, Nodemailer SMTP timeouts and recipient normalization, Google/GitHub OAuth2 strategies, jsDelivr/DiceBear/UI-Avatars, and the one-line AI v2 stub pointer.                                                                                                                                |

## Phase 2 Batch 3 — Changelog

| Action | File                                  | Summary                                                                                                                                                                                                                                                 |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `api/overview.md`                     | First-party scope banner (Q4), base URLs, `application/json` & `multipart/form-data` rules, `ApiResponse<T>` envelope, route prefix map, and "Not documented in v1" AI note.                                                                            |
| Added  | `api/authentication.md`               | Frontend authentication guide covering `x-client-type` (web cookie vs. native JSON body), HS256 access JWT claims, 401 error messages, OAuth2 redirect flow, and single-flight refresh mutex rules.                                                     |
| Added  | `api/authorization.md`                | Account status checks (`active`, `suspended`, `banned`), user vs. admin role elevation matrix (3 endpoints), and resource ownership rules (403 vs. 404 privacy hiding).                                                                                 |
| Added  | `api/errors.md`                       | Error envelope reference covering `AppError`, route-level `ZodError` (`err.flatten()`), controller-level `.safeParse()` errors, 429 rate-limit responses, PostgreSQL error code mappings (`23505`, `23503`, `23502`, `22P02`), and `HTTP_STATUS` table. |
| Added  | `api/pagination-filtering-sorting.md` | Complete comparison matrix of all 8 cursor-paginated endpoints (limit bounds, cursor JSON tuples, response shapes, and filters) plus non-paginated list endpoints.                                                                                      |
| Added  | `api/rate-limits.md`                  | Security controls reference documenting all 10 Redis rate limiters (`rl:*`) with exact windows/limits, layered IP + SHA-256 email evaluation, CORS rules, and `requireTrustedOriginForCookieAuth` CSRF protection.                                      |
| Added  | `api/realtime-events.md`              | Full Socket.IO contract with Diagram #21 (Socket.IO Handshake, Room Assignment & Sync Flow), `socket.io-client` TypeScript example, handshake error table, and exact JSON payloads for all 4 server-to-client events.                                   |
| Added  | `api/endpoints/README.md`             | Master index of all 63 HTTP routes across root (`/health`, `/uploads/*`, crawler OG routes) and `/api/v1/*`.                                                                                                                                            |
| Added  | `api/endpoints/notifications.md`      | Full endpoint reference for all 8 `/api/v1/notifications` routes and both `/api/v1/notification-preferences` routes.                                                                                                                                    |
| Added  | `api/endpoints/auth.md`               | Full endpoint reference for all 12 `/api/v1/auth` routes and all 5 `/api/v1/sessions` routes.                                                                                                                                                           |
| Added  | `api/endpoints/users.md`              | Full endpoint reference for all 9 `/api/v1/users` routes (`check-username`, `search`, `me`, `me/password`, `profile/:username`, `:id` update/suspend, `:id/follow`, and `og/:username`).                                                                |
| Added  | `api/endpoints/posts.md`              | Full endpoint reference for all 8 `/api/v1/posts` routes (`public/:id/preview`, feed, detail, create, update, delete, like, share).                                                                                                                     |
| Added  | `api/endpoints/articles.md`           | Full endpoint reference for all 9 `/api/v1/articles` routes (`public/:slug/preview`, feed, `id/:id`, `:slug`, create, update, delete, like, 11-platform share).                                                                                         |
| Added  | `api/endpoints/interactions.md`       | Full endpoint reference for all 24 `/api/v1/interactions` routes (comments, replies, detail, edit, delete, content/comment reactions, follows, generic/legacy saves, and shares).                                                                       |
| Added  | `api/changelog.md`                    | Baseline v1.0.0 API changelog and legacy route/field compatibility table.                                                                                                                                                                               |

---

_Phase 2 Batch 3 — all files Added; no modifications(except those files who are not created earlier for reference) and delete `docs/reference/documentation-changelog.md` because this is the duplicate one of `changelog.md` file_

## Phase 3 Batch 1 — Changelog

| Action    | File                                     | Summary                                                                                                                                                                                                                              |
| :-------- | :--------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Added** | `security/threat-model.md`               | Documented trust boundaries (including the Path A internal-only Postgres/Redis network security control), 10-row threat/mitigation matrix mapped to source files, and v1 residual risks.                                             |
| **Added** | `security/secrets-management.md`         | Cataloged all secret environment variables, rotation impacts, cryptographic primitives (`bcryptjs` 12 rounds, pinned `HS256`, SHA-256 refresh/reset tokens, HMAC-SHA256 OTPs, `timingSafeEqual`), and `openssl` generation commands. |
| **Added** | `security/data-protection.md`            | Documented TLS/cookie flags, `helmet` + CORS + `requireTrustedOriginForCookieAuth`, Zod validation, raster-only Cloudinary uploads, HTML/URL escaping (`escapeHtml`, `safeEmailUrl`), and SMTP header stripping.                     |
| **Added** | `security/dependency-and-vuln-policy.md` | Documented manual `npm audit` / `npm outdated` commands, `package-lock.json` + `--omit=dev` Docker build hygiene, and solo-maintainer remediation SLAs.                                                                              |
| **Added** | `operations/environments.md`             | Compared Local Dev vs. OCI Ampere A1 Path A with the mandatory `INTENDED` banner, OCI dual-layer firewall commands (NSG + `iptables`), and proposed host Nginx proxy config.                                                         |
| **Added** | `operations/ci-cd.md`                    | Documented manual build/deploy workflow, Diagram #23 (`Multi-Arch Buildx & Manual SSH Release Workflow (Path A)`), `docker buildx --platform linux/amd64,linux/arm64` command, and the `drizzle-kit` `devDependencies` gotcha.       |
| **Added** | `operations/release-process.md`          | Command-first release tagging, pre-deploy `pg_dump`, migration, `--no-deps api` cutover, and code-only vs. DB-migration rollback procedures.                                                                                         |
| **Added** | `operations/observability.md`            | Documented v1 Docker logs, Zario `logs/combined.log`, `/health` probe, and direct PostgreSQL/Redis diagnostic queries (noting metrics/APM/analytics are deferred).                                                                   |
| **Added** | `operations/performance-and-scaling.md`  | Defined the ~12 GB OCI VM memory budget table (`mem_limit`, `shared_buffers`, Redis `noeviction`), `DB_POOL_MAX` vs. `NOTIFICATION_WORKER_CONCURRENCY` tuning, single-VM SPOF limitations, and Path A → Path B cutover steps.        |
| **Added** | `operations/backup-and-recovery.md`      | Authored nightly `pg_dump -Fc` backup script, tested `pg_restore` verification commands, Redis AOF vs. RDB rationale, and PostgreSQL outbox/reconciliation replay behavior.                                                          |

## Phase 3 Batch 2 — Changelog

| Action | File                                             | Summary                                                                                                                                                                                                                                                 |
| ------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `operations/runbooks/README.md`                  | Command-first incident runbook directory with one-line triage snapshot script and INTENDED Path A banner.                                                                                                                                               |
| Added  | `operations/runbooks/first-deploy.md`            | Complete OCI Ampere A1 first-deploy runbook and pre-deploy checklist seeded from every Q5 TODO, dual firewall setup, OCI capacity note, and prominent warning to set `OUTBOX_PROCESSING_ENABLED=true` after migrations (Condition 3).                   |
| Added  | `operations/runbooks/outbox-stalled.md`          | Triage SQL and recovery procedures for disabled outbox flag, Redis outage/OOM, expired `PROCESSING` leases, and safe replay of `FAILED` rows.                                                                                                           |
| Added  | `operations/runbooks/delivery-reconciliation.md` | Triage SQL and safe recovery procedures for `unknown`, `dead_lettered`, `outbox_event_failed`, and `reconciliation_attempt_count >= 5` deliveries, including the `(delivery_id, attempt_number)` replay gotcha.                                         |
| Added  | `operations/runbooks/db-pool-exhaustion.md`      | `pg_stat_activity` and `pg_blocking_pids` diagnostics, backend termination commands, and `NOTIFICATION_WORKER_CONCURRENCY` vs. `DB_POOL_MAX` tuning.                                                                                                    |
| Added  | `reference/env-vars.md`                          | Single-source table of all 92 environment variables (`src/config/env.ts`, `drizzle.config.ts`, Compose), resolved `PORT=8000` note (Condition 2), inline Pending notes on all 8 missing outbox/delivery vars (Condition 3), and v2 pointers on AI vars. |
| Added  | `reference/cli-commands.md`                      | Reference for all verified `package.json` scripts, `scripts/seed.sh`, and local/Path A Docker Compose commands.                                                                                                                                         |
| Added  | `reference/config-files.md`                      | Reference for all 13 root configuration files (`package.json`, `tsconfig*.json`, `eslint.config.mjs`, `.prettierrc`, `nodemon.json`, `drizzle.config.ts`, `Dockerfile`, `docker-compose*.yml`, `.dockerignore`, `.gitignore`, `.env.example`).          |
| Added  | `reference/dependencies.md`                      | Inventory of runtime and development dependencies (retaining `@google/genai` with its v2 stub note), native ARM64 `@resvg/resvg-js` gotcha, and local license audit snippet.                                                                            |
| Added  | `reference/limitations-and-roadmap.md`           | Full inventory of v1 deferred features (including the AI v2 planned bullet, admin panel, analytics, APM, CI/CD, staging, HA, PgBouncer, offsite backup automation) and 8 verified codebase limitations.                                                 |
| Added  | `changelog.md`                                   | Root documentation changelog tracking the clean-slate v1.0.0 (`12bc4d7`) documentation build across Phases 1–3.                                                                                                                                         |

## Phase 4 Batch 1 — Changelog

| Action | File                                   | Summary                                                                                                                                                                                                                                  |
| ------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `assets/banners/brand-guide.md`        | Defined the understated editorial-technical documentation palette (`#11141B` ink surfaces, `#F4F2ED` warm paper text, `#C86A50` terracotta accent, `#6E7CA8` slate-indigo), system typography rules, logo usage, and 13-banner registry. |
| Added  | `assets/brand/writespace-mark.svg`     | Authored compact 64x64 geometric monogram mark (W + terracotta editor cursor bar) scalable from 24px to 200px (save as `.svg`).                                                                                                          |
| Added  | `assets/brand/writespace-wordmark.svg` | Authored 300x64 horizontal brand wordmark on a dark ink plate for light/dark GitBook theme compatibility (save as `.svg`).                                                                                                               |
| Added  | `assets/banners/home.svg`              | Authored 1200x260 Home banner with `<title>`, `<desc>`, subtle editorial/outbox schematic, and monogram footer (save as `.svg`).                                                                                                         |
| Added  | `assets/banners/getting-started.svg`   | Authored 1200x260 Getting Started section banner with minimal terminal setup schematic (save as `.svg`).                                                                                                                                 |
| Added  | `assets/banners/concepts.svg`          | Authored 1200x260 Core Concepts section banner with `content_items -> posts / articles` entity schematic (save as `.svg`).                                                                                                               |
| Added  | `assets/banners/architecture.svg`      | Authored 1200x260 Architecture section banner with C4 container schematic (save as `.svg`).                                                                                                                                              |
| Added  | `assets/banners/codebase.svg`          | Authored 1200x260 Codebase Guide section banner with `src/` path-alias tree schematic (save as `.svg`).                                                                                                                                  |
| Added  | `assets/banners/modules.svg`           | Authored 1200x260 Application Modules section banner with 6-domain modular tile grid (save as `.svg`).                                                                                                                                   |

## Phase 4 Batch 2 — Changelog

| Action | File                                    | Summary                                                                                                                                 |
| ------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Added  | `assets/banners/data.svg`               | Authored 1200x260 Data & Storage banner (`public.*` 28-table + `drizzle/meta` schematic; save as `.svg`).                               |
| Added  | `assets/banners/api.svg`                | Authored 1200x260 First-Party API Reference banner (`GET`/`POST`/`WSS` endpoint schematic; save as `.svg`).                             |
| Added  | `assets/banners/backend.svg`            | Authored 1200x260 Backend Infrastructure banner (outbox `->` BullMQ `->` delivery/email/media schematic; save as `.svg`).               |
| Added  | `assets/banners/security.svg`           | Authored 1200x260 Security & Data Protection banner (perimeter boundary & cryptographic shield schematic; save as `.svg`).              |
| Added  | `assets/banners/operations.svg`         | Authored 1200x260 Operations & Runbooks banner (OCI Ampere A1 single-VM nginx `->` api / pg:18 / redis:7 schematic; save as `.svg`).    |
| Added  | `assets/banners/decisions.svg`          | Authored 1200x260 Architecture Decisions banner (ADR ledger schematic; save as `.svg`).                                                 |
| Added  | `assets/banners/reference.svg`          | Authored 1200x260 Engineering Reference banner (`PORT`, `DB_POOL_MAX`, `TRUST_PROXY_HOPS`, `ENV_VARS_TOTAL` schematic; save as `.svg`). |
| Added  | `assets/banners/image-prompts.md`       | Authored 4 optional, understated editorial-technical image-generation prompts with exact hex palette codes and negative prompts.        |
| Added  | `assets/screenshots/screenshot-spec.md` | Authored 7-item screenshot capture specification table with exact routes, viewports, redaction rules, and filenames.                    |

## Unreleased (`editor/notion_compatable`, `2026-11-22`) — Commit 1A: Schema & `ContentDocument` Expansion

- **Database Schema (`drizzle/0002_chilly_calypso.sql`):**
  - Added `article_media` (`src/db/schema/article-media.ts`) for tracking inline Article image uploads and orphan cleanup.
  - Added `content_reports` (`src/db/schema/content-reports.ts`) for user-submitted abuse reports on comments and content items.
  - Added `comments.moderation_status` (`'visible'`, `'hidden_by_auto_mod'`, `'removed'`) with check constraint in `src/db/schema/comments.ts`.
  - Added GIN indexes on `posts.tags` and `articles.tags`, plus `content_items_author_type_status_updated_idx`.
- **`ContentDocument` Contract (`src/db/schema/content-document.ts`):** Expanded `version: 1` in place with `InlineMark` formatting, `PostContentBlock` (`paragraph`, `code`, `blockquote`, `bulletList`, `orderedList`, `divider`), and full Article `ContentBlock` types (`heading`, `callout`, `image`, `table`). Amended `ADR-0002`.

## Unreleased (`editor/notion_compatable`, `2026-11-22`) — Commit 1B: `ContentDocument` Domain, DTOs & Inline Article Media

- **Domain & Validation (`src/modules/articles/`, `src/modules/posts/`):**
  - Updated `article-content.ts` and `post-content.ts` to traverse all expanded `version: 1` blocks exhaustively; added `collectArticleInlineImagePublicIds` and `hasPublishableArticleContent`.
  - Expanded Article DTOs (`create-article.dto.ts`, `update-article.dto.ts`) for all 10 block types (`500` blocks max, `25` inline images max, table alignment) and Post DTOs (`create-post.dto.ts`, `update-post.dto.ts`) for the 6-block `PostContentBlock` subset (`http:`/`https:` link protocol check, tag max 50 chars).
  - Delegated plain-text extraction and read-time calculation in `bot-interceptor.middleware.ts` and `seed-data.ts` to the shared domain helpers.
- **Inline Article Media & Cover Image Fix:**
  - Added `POST /api/v1/articles/media/upload` backed by `article_media`, atomic inline image ownership/attachment in `ArticleCommandService`, and post-commit Cloudinary cleanup on update/delete.
  - Updated `ArticleMediaService.fromDatabase` so externally hosted/seeded covers (`coverImagePublicId: null`) update cleanly without throwing `500`.
- **Docs Updated:** `modules/content.md`, `modules/media.md`, `api/endpoints/articles.md`, `api/endpoints/posts.md`, `api/changelog.md`.

## Unreleased (`editor/notion_compatable`, `2026-11-22`) — Commit 2: Public Read, Studio Drafts, Discovery & Moderation

- **Auth & Public Reading:** Added `optionalAuthenticate` in `src/shared/middlewares/auth.middleware.ts` and enabled public read access across published Posts, Articles, Profiles, OG images, and visible Comments.
- **Posts, Articles & Users:** Added `/posts/me`, `/articles/me`, `/articles/tags/popular`, `/users/suggested`, `?tag=` GIN filtering, batch-hydrated `myReaction` / `isSavedByMe` / `author.isFollowingByMe`, and Cloudinary cleanup on replaced/failed user profile/banner uploads.
- **Interactions:** Filtered public comments by `moderation_status = 'visible'`, added canonical `/content/:contentItemId/reaction` routes, hydrated `GET /saved-content`, and added `POST /api/v1/interactions/reports`.
- **Docs Updated:** `api/authentication.md`, `api/endpoints/posts.md`, `api/endpoints/articles.md`, `api/endpoints/users.md`, `api/endpoints/interactions.md`, `api/changelog.md`.

## Unreleased (`editor/notion_compatable`, `2026-11-22`) — Commit 3: Crawler Fix & Users Docs Sync

- **Bot Interceptor (`src/shared/middlewares/bot-interceptor.middleware.ts`):** Removed the overly broad `mozilla/5.0 (x11; ubuntu; linux` match from `isBot` so standard Ubuntu desktop browsers are no longer served raw Open Graph HTML.
- **Docs Updated:** `api/endpoints/users.md`, `modules/media.md`.

## [Unreleased] - 2026-11-27

### Added

- **Scheduled Content Publisher Service (`src/shared/workers/scheduled-content-publisher.service.ts`)**
  - Added `ScheduledContentPublisherService` to atomically claim and publish due scheduled Posts and Articles (`status = 'scheduled'` and `scheduled_at <= NOW()`).
  - Uses `FOR UPDATE SKIP LOCKED` backed by `content_items_status_scheduled_at_idx` to prevent duplicate publishing across concurrent server instances.
  - Transitions claimed items to `status = 'published'`, clears `scheduled_at`, sets `publish_date`, increments `version`, and records deferred `mention.created` outbox events within the same transaction when `OUTBOX_PROCESSING_ENABLED` is enabled.
- **Scheduled Content Publisher Worker (`src/shared/workers/scheduled-content-publisher.worker.ts`)**
  - Added `ScheduledContentPublisherWorker` polling PostgreSQL every 15 seconds (batch size `50`, with immediate backlog draining when a full batch is processed).
  - Implements idempotent `start()` and graceful `close()` lifecycle methods aligned with `OutboxDispatcherWorker`.

### Changed

- **Server Bootstrap & Graceful Shutdown (`src/server.ts`)**
  - Registered and started `scheduledContentPublisherWorker` unconditionally during server startup so scheduled content publishes regardless of outbox pipeline configuration.
  - Prepended the worker to the graceful shutdown sequence so it stops before `outboxDispatcherWorker` and PostgreSQL pool teardown.

### Fixed

- **OAuth Callback Error Handling (`src/modules/auth/auth.controller.ts`)**
  - Updated `googleCallback` and `githubCallback` to catch authentication errors instead of forwarding raw JSON error responses and stack traces to the browser.
  - Added structured failure reason mapping (`account_exists`, `verified_email_required`, `account_restricted`, `oauth_failed`) and warning logs, redirecting users cleanly to `${CLIENT_URL}/auth/failed?reason=<reason>&provider=<provider>`.

## [Unreleased] - 2026-11-28

### Added

- **Paginated Followers & Following Endpoints (`interactions` module)**
  - **`src/modules/interactions/contracts/follow.types.ts`**: Added `FollowCursor`, `FollowUserListItem`, and `FollowListPageResult` contracts for cursor-paginated follow lists.
  - **`src/modules/interactions/repositories/follow.repository.ts`**: Added `getFollowers()`, `getFollowing()`, and batch `resolveFollowingIds()` helper to query active users ordered by `follows.createdAt DESC, users.id DESC` and hydrate `isFollowingByMe` in a single query.
  - **`src/modules/interactions/services/follow.service.ts`**: Added `getFollowers()` and `getFollowing()` with target-user existence checks, limit validation (`1–50`, default `20`), and base64url cursor encoding/validation.
  - **`src/modules/interactions/interactions.service.ts`**: Exposed `getFollowers()` and `getFollowing()` facade methods delegating to `followService`.
  - **`src/modules/interactions/interactions.controllers.ts`**: Added `getFollowers` and `getFollowing` Express handlers supporting `limit`, `cursor`, and optional `req.user?.id`.
  - **`src/modules/interactions/interactions.routes.ts`**: Registered `GET /api/v1/interactions/users/:userId/followers` and `GET /api/v1/interactions/users/:userId/following` using `optionalAuthenticate`.

## [Unreleased]

### Fixed

- **Saved Content Reaction Hydration (`src/modules/interactions/repositories/save.repository.ts`):** Batch-loaded the requesting user's rows from `content_reactions` in parallel with `post_media` inside `getSavedContent()` and attached `myReaction` (`ReactionType | null`) and `isLikedByMe` (`boolean`) to hydrated saved posts and articles[cite: 9, 28].

## [Unreleased] - 2026-11-28

### Added

- **Official Brand Asset Kit (`brand/logos/`):**
  - Added the complete Writespace logo, emblem, app icon, and favicon asset set (`app-icon-512.png`, `writespace-app-icon.svg`, `favicon-32.png`, `apple-touch-icon.png`, high-resolution `1024px` PNG exports, and light/dark/monochrome SVG emblems) for consistent branding across web, mobile, and email channels.
- **Batch Notification Target & Comment Snippet Hydration (`notification.repository.ts`, `notification-inbox.service.ts`):**
  - Added `findCommentSummariesByIds()` and `findContentTargetSummariesByIds()` batch lookup queries to load visible comment content, content subtype (`post` vs `article`), and article metadata (`slug`, `title`) with zero N+1 queries.
  - Added `hydrateNotificationTargets()` and `buildCommentPreview()` (markdown-stripped, single-line normalized, truncated to 120 characters) to attach a structured `target` object (`contentItemId`, `contentType`, `articleSlug`, `articleTitle`, `commentId`, `commentPreview`) to every item returned by `GET /api/v1/notifications` and `GET /api/v1/notifications/:notificationId`.
  - Automatically enriched realtime Socket.IO events (`notification.created` and `notification.updated`) since `NotificationRealtimeHandler` reuses `notificationInboxService.getNotification()`.
- **Email Layout Primitives (`src/modules/notification/templates/layout.ts`):**
  - Added `EMAIL_THEME` design tokens aligned with the dark-first Writespace web interface (`#09090B` canvas, `#111113` card surface, `#18181B` callout surface, `#27272A` hairline borders).
  - Added reusable `emailKicker()`, `emailCallout()` (`neutral`, `warning`, `danger`), primary/secondary `emailButton()`, hidden inbox preheader support, and dynamic logo URL resolution (`EMAIL_LOGO_URL` → public `CLIENT_URL/brand/app-icon-512.png` → production fallback).

### Changed

- **Instagram-Style Reaction Grouping Across Posts & Articles (`notification-grouping.policy.ts`, `notification-group.repository.ts`, `notification-processor.service.ts`):**
  - Extended `POST_REACTION_GROUPING_WINDOW_MS` from 5 minutes to 24 hours and unified the deterministic grouping key per content item (`content-reaction:<contentItemId>`) so multiple reactions on the same post or article roll into a single inbox notification instead of creating separate cards.
  - Enabled reaction grouping for **Articles** in addition to **Posts** inside `buildPostReactionGroupingInput()`.
  - Added `profileImageUrl` to grouped actor previews (`findGroupActorPreviews()`) to support stacked actor avatars on the frontend.
  - Updated `appendToExistingGroup()` to refresh `actorUserId`, `createdAt`, `readAt: null`, and merged `presentationData` so newly grouped activity bumps the notification back to the top of the inbox as unread.
- **Content-Aware Notification Copy (`notification-processor.service.ts`, `notification.repository.ts`):**
  - Included `contentType` in `findCommentCreatedNotificationContext()` and `findMentionCreatedNotificationContext()`.
  - Replaced generic `"content"` copy with explicit `"post"` / `"article"` phrasing across `reaction.added`, `comment.created`, and `mention.created` notifications while storing `contentType` in `presentationData`.
- **Dark-Editorial Email Template Redesign (`src/modules/notification/templates/*`):**
  - Migrated all 8 transactional, security, and notification templates (`otp-verify.ts`, `welcome.ts`, `login-alert.ts`, `password-reset.ts`, `password-update.ts`, `profile-update.ts`, `security-alert.ts`, `notification-email.ts`) to the redesigned shared layout with monospace metadata/OTP blocks and preheader text while preserving all existing function exports, input types, and template version constants.

---

# Changelog — Suspended Author Masking (`feat/suspended-author-masking`)

**Date:** 2026-11-28  
**Repository:** `writespace` (Backend API)  
**Branch:** `feat/suspended-author-masking`  
**Scope:** Public content & interaction read paths (`posts`, `articles`, `comments`, `mentions`)

---

## Summary

Implemented server-side **Suspended Author Masking** across all public Post, Article, Comment, Reply, and Mention read endpoints. When a user account is suspended (or otherwise inactive), their published content and comments remain visible to preserve platform discussions and canonical links, while all personally identifiable profile fields (`fullname`, `username`, `profileImageUrl`) are stripped at the API boundary before leaving the server.

---

## Product & Security Policy

- **Preserve Content Continuity:** Published Posts, Articles, and Comments authored by a suspended account remain readable so shared links, technical discussions, and reply threads do not break.
- **Enforce Identity Anonymization Server-Side:** Rather than relying on frontend-only hiding (which would still leak real names, handles, and avatar URLs in raw JSON responses), identity masking is applied in the backend query/repository layer.
- **Fail-Safe Default:** Masking checks strictly for `status === "active"`. Any non-active state (`suspended`, `banned`, or future moderation states) is automatically anonymized without requiring extra conditionals across modules.
- **Zero Extra Database Queries:** Status lookup piggybacks on existing `INNER JOIN users` queries (`users.status`), introducing zero schema migrations and zero additional database round-trips.

---

## Core Masking Logic (`src/shared/utils/author-masking.ts`)

Added a centralized utility module to keep author anonymization consistent across every content and interaction service:

- **`SUSPENDED_AUTHOR_FULLNAME = "Suspended User"`** — Canonical display name for anonymized accounts.
- **`isActiveAccountStatus(status)`** — Returns `true` strictly when `status === "active"`.
- **`maskPublicAuthor(author, status)`**:
  - **Active account (`status === "active"`):** Returns the original `author` object with `isSuspended: false`.
  - **Inactive account (`status !== "active"`):** Preserves `id` (for stable client list keys and internal references) while scrubbing identifying fields:
    ```json
    {
      "id": "<author-uuid>",
      "username": "",
      "fullname": "Suspended User",
      "profileImageUrl": null,
      "isSuspended": true
    }
    ```
- **`maskPublicAuthorWithFollow(author, status, isFollowingByMe)`** — Wraps `maskPublicAuthor` and forces `isFollowingByMe: false` whenever `isSuspended` is `true`, ensuring clients never expose follow state or follow actions for suspended accounts.

---

## Detailed Changes by File

### 1. Added `src/shared/utils/author-masking.ts`

- Created shared types (`PublicAuthorBase`, `MaskedPublicAuthor`) and helper functions (`isActiveAccountStatus`, `maskPublicAuthor`, `maskPublicAuthorWithFollow`) as the single source of truth for public author anonymization.

### 2. Modified `src/modules/posts/services/post-query.service.ts`

- **Single Post Retrieval (`getPost`)**:
  - Extended the Drizzle projection to select `authorStatus: users.status`.
  - Replaced raw `author` construction with `maskPublicAuthorWithFollow(row.author, row.authorStatus, followedAuthorIds.has(row.post.authorId))`.
- **Public Post Feed (`getPosts`)**:
  - Added `authorStatus: users.status` to `selectFields`.
  - Stripped `authorStatus` from the returned post object and mapped the embedded `author` through `maskPublicAuthorWithFollow(...)`.
- **Inline Mention Hydration (`getMentionsByPosts`)**:
  - Extended `HydratedMention` with `isSuspended: boolean`.
  - Added `status: users.status` to the batch `users` lookup query (`inArray(users.id, ...)`).
  - Mapped each hydrated user through `maskPublicAuthor(row, status)` so mentions pointing to suspended users do not leak handles or link to 404 profiles.
- **Author Studio / Own Posts (`getMyPosts`)**:
  - Added `isSuspended: false` to the returned `author` object to keep the TypeScript/JSON author DTO shape identical across all Post endpoints.

### 3. Modified `src/modules/articles/services/article-query.service.ts`

- **Single Article Retrieval (`getArticleByCondition` — shared by `getArticleBySlug` & `getArticleById`)**:
  - Selected `authorStatus: users.status` alongside the joined author record.
  - Masked the returned `author` via `maskPublicAuthorWithFollow(row.author, row.authorStatus, followedAuthorIds.has(article.authorId))`.
- **Public Article Feed (`getArticles`)**:
  - Added `authorStatus: users.status` to `selectFields`.
  - Stripped `authorStatus` from the formatted payload and applied `maskPublicAuthorWithFollow(...)` to each article's `author`.
- **Inline Mention Hydration (`getMentionsByArticles`)**:
  - Extended `HydratedMention` with `isSuspended: boolean`.
  - Added `status: users.status` to the batch mention query and mapped hydrated mention records through `maskPublicAuthor(row, status)`.
- **Author Studio / Own Articles (`getMyArticles`)**:
  - Added `isSuspended: false` to the `author` object to maintain a uniform response contract.

### 4. Modified `src/modules/interactions/repositories/comment.repository.ts`

- **Top-Level Comments (`getTopLevelComments`)**:
  - Added `authorStatus: users.status` to the comment query projection.
  - Mapped each row to strip `authorStatus` and pass `author` through `maskPublicAuthor(author, authorStatus)`.
- **Nested Replies (`getCommentReplies`)**:
  - Added `authorStatus: users.status` and mapped each reply's `author` through `maskPublicAuthor(author, authorStatus)`.
- **Single Comment Lookup (`findCommentById` — backing `getCommentById` & `getCommentByIdForManagement`)**:
  - Selected `authorStatus: users.status` and anonymized `author` via `maskPublicAuthor(author, authorStatus)` while preserving internal `authorId` on the comment record for ownership checks.

---

## API Response Contract Changes

All public `author` objects (on Posts, Articles, Comments, and Replies) and `mentions[]` entries now include the boolean flag `isSuspended`.

### Active Author Payload

```json
{
  "author": {
    "id": "f498b153-9533-4cd8-bce9-14615e2e945b",
    "username": "mdafzal9131",
    "fullname": "Md Afzal",
    "profileImageUrl": "https://...",
    "isSuspended": false,
    "isFollowingByMe": true
  }
}
```

### Suspended / Inactive Author Payload

```json
{
  "author": {
    "id": "49b3ea46-b77f-49a6-b1a4-59ced168ac4b",
    "username": "",
    "fullname": "Suspended User",
    "profileImageUrl": null,
    "isSuspended": true,
    "isFollowingByMe": false
  }
}
```

> **Backward Compatibility:** Strictly additive (`isSuspended` boolean) for active users. Existing clients reading `author.fullname` will automatically display `"Suspended User"` for suspended accounts, while updated clients can check `author.isSuspended` (or empty `username`) to render a placeholder icon and disable profile links/follow actions.

---

## File Manifest

| Status       | File Path                                                     | Summary of Changes                                                                                                                       |
| :----------- | :------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------- |
| **Added**    | `src/shared/utils/author-masking.ts`                          | Centralized status check and public author anonymization helpers                                                                         |
| **Modified** | `src/modules/posts/services/post-query.service.ts`            | Masked authors and hydrated mentions across `getPost`, `getPosts`, `getMentionsByPosts`, and aligned `getMyPosts`                        |
| **Modified** | `src/modules/articles/services/article-query.service.ts`      | Masked authors and hydrated mentions across `getArticleByCondition`, `getArticles`, `getMentionsByArticles`, and aligned `getMyArticles` |
| **Modified** | `src/modules/interactions/repositories/comment.repository.ts` | Masked comment and reply authors across `getTopLevelComments`, `getCommentReplies`, and `findCommentById`                                |

---

# Writespace Backend — Phase 2 (2A, 2B & 2C): Admin System, Content Moderation, Appeals, Analytics & Observability

**Branch:** `feat/admin-core-users`

**Scope:** Admin User Lifecycle & Security Control (Phase 2A), Reports Queue, Reversible/Permanent Content & Comment Takedowns & OTP-Verified Appeals (Phase 2B), PostgreSQL Platform Analytics, Exportable Reports, Pipeline Recovery & Grafana Cloud Free OpenTelemetry Observability (Phase 2C).

**Verification:** `npm run lint` (0 errors, 0 warnings) & `npm run build` (`tsc && tsc-alias`) passing cleanly.

---

## 1. Architectural Overview & Core Invariants

The Phase 2 backend introduces a dedicated `src/modules/admin/` domain alongside platform-wide moderation visibility filters, public appeal workflows, and production observability. Every operation adheres to five strict engineering invariants:

1. **Zero-Trust Admin Boundary:** Every route under `/api/v1/admin` runs behind global `authenticate` + `authorize("admin")` middleware, validating both the signed JWT and an active, unrevoked `auth_sessions` row belonging to an active administrator account.
2. **Operator Self-Protection:** Administrators cannot suspend or ban their own account, and moderation APIs explicitly block suspending or banning any account with `role === "admin"`.
3. **Atomic Domain + Audit Writes:** All state-changing admin actions execute inside a single PostgreSQL transaction using row-level locking (`SELECT ... FOR UPDATE`), writing the domain change, session revocations, security events, and an immutable `admin_audit_logs` record atomically.
4. **Post-Commit External Side Effects:** Cloudinary asset deletions (`mediaQueue`), legacy Redis refresh-token cleanups, and transactional appeal emails (`emailQueue`) are dispatched only after the database transaction commits, preventing orphaned deletes or phantom emails on rollback.
5. **Dual-Layer Observability Strategy:**
   - **Layer 1 (Real-Time Telemetry — Grafana Cloud Free):** OpenTelemetry OTLP HTTP push for distributed traces and low-cardinality HTTP metrics, paired with `X-Request-Id` correlation and structured HTTP logging.
   - **Layer 2 (Long-Term Platform Analytics — PostgreSQL):** Permanent product KPIs, gap-free daily trends, top-content insights, and downloadable CSV/JSON reports queried directly from PostgreSQL (independent of Grafana Cloud Free's 14-day retention window).

---

## 2. Database Schema & Migrations

Two Drizzle migrations bring the database from 31 tables to 33 tables (`drizzle/0003_slow_mandrill.sql` and `drizzle/0004_first_butterfly.sql`, tracked in `drizzle/meta/_journal.json`, `0003_snapshot.json`, and `0004_snapshot.json`).

### 2.1 New Tables

#### `admin_audit_logs` (`src/db/schema/admin-audit-logs.ts`)

Append-only operational audit trail. The repository intentionally exposes only `create`, `findByTarget`, and `list` — entries are never updated or deleted through application code.

| Column        | Type        | Constraints / Default                          | Purpose                                                                                                                                     |
| ------------- | ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | uuid        | PK, `defaultRandom()`                          | Unique audit event ID                                                                                                                       |
| `admin_id`    | uuid        | NOT NULL, FK → `users.id` (ON DELETE RESTRICT) | Acting administrator (prevents silent history loss)                                                                                         |
| `action`      | text        | NOT NULL                                       | Canonical dot-delimited action identifier (see Section 2.3)                                                                                 |
| `target_type` | text        | NOT NULL                                       | Affected entity type (`user`, `session`, `content_item`, `comment`, `content_report`, `account_appeal`, `report_export`, `queue`, `outbox`) |
| `target_id`   | uuid        | NOT NULL                                       | Primary UUID of the affected entity                                                                                                         |
| `reason`      | text        | Nullable                                       | Operator-supplied justification                                                                                                             |
| `metadata`    | jsonb       | NOT NULL, default `{}`                         | Before/after state snapshots and safe diagnostic metadata (never secrets)                                                                   |
| `ip_address`  | text        | Nullable                                       | Resolved client IP (`X-Forwarded-For` first hop or `req.ip`)                                                                                |
| `user_agent`  | text        | Nullable                                       | Truncated User-Agent (max 512 chars)                                                                                                        |
| `created_at`  | timestamptz | NOT NULL, `defaultNow()`                       | Immutable action timestamp                                                                                                                  |

**Indexes:**

- `admin_audit_logs_admin_created_idx` (`admin_id`, `created_at`)
- `admin_audit_logs_target_idx` (`target_type`, `target_id`, `created_at`)
- `admin_audit_logs_action_created_idx` (`action`, `created_at`)
- `admin_audit_logs_created_at_idx` (`created_at`)

#### `account_appeals` (`src/db/schema/account-appeals.ts`)

Tracks reinstatement requests submitted by suspended users with historical snapshots preserved even after reinstatement clears `users.status_reason`.

| Column                       | Type        | Constraints / Default                                                             | Purpose                                                        |
| ---------------------------- | ----------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `id`                         | uuid        | PK, `defaultRandom()`                                                             | Unique appeal ID                                               |
| `user_id`                    | uuid        | NOT NULL, FK → `users.id` (ON DELETE CASCADE)                                     | Appealing user account                                         |
| `status`                     | text        | NOT NULL, default `'pending'`, CHECK IN (`'pending'`, `'approved'`, `'rejected'`) | One-way review lifecycle                                       |
| `account_status_snapshot`    | text        | NOT NULL                                                                          | Account status when the appeal was filed (`suspended`)         |
| `suspension_reason_snapshot` | text        | Nullable                                                                          | Snapshot of `users.status_reason` at submission time           |
| `message`                    | text        | NOT NULL                                                                          | User's written appeal explanation (15–2000 chars)              |
| `reviewed_by`                | uuid        | Nullable, FK → `users.id` (ON DELETE SET NULL)                                    | Reviewing administrator                                        |
| `reviewed_at`                | timestamptz | Nullable                                                                          | Decision timestamp                                             |
| `review_note`                | text        | Nullable                                                                          | Admin note saved in audit logs and included in decision emails |
| `created_at` / `updated_at`  | timestamptz | NOT NULL, `defaultNow()`                                                          | Record timestamps                                              |

**Indexes:**

- `account_appeals_one_pending_per_user_uidx` — Partial unique index on (`user_id`) WHERE `status = 'pending'`, enforcing at most one open appeal per user at the database layer.
- `account_appeals_status_created_idx` (`status`, `created_at`)
- `account_appeals_user_created_idx` (`user_id`, `created_at`)

### 2.2 Modified Tables

- **`users`** (`src/db/schema/users.ts`) — Migration `0003`:
  Added `status_reason` (text), `status_updated_at` (timestamptz), `status_updated_by` (uuid, self-FK → `users.id` ON DELETE SET NULL), and `suspended_until` (timestamptz). All four columns are explicitly stripped inside `UserService.toPublicUser()` so internal moderation metadata never leaks through `GET /api/v1/users/me`.

- **`content_items`** (`src/db/schema/content-items.ts`) — Migration `0004`:
  Added `moderation_status` (text, default `'visible'`, CHECK IN (`'visible'`, `'removed'`)), `moderation_reason` (text), `moderated_at` (timestamptz), `moderated_by` (uuid, FK → `users.id` ON DELETE SET NULL), plus composite index `content_items_moderation_status_updated_idx` (`moderation_status`, `updated_at`).

- **`comments`** (`src/db/schema/comments.ts`) — Migration `0004`:
  Retained existing `moderation_status` (`'visible'` | `'hidden_by_auto_mod'` | `'removed'`) and added `moderation_reason` (text), `moderated_at` (timestamptz), and `moderated_by` (uuid, FK → `users.id` ON DELETE SET NULL).

- **`content_reports`** (`src/db/schema/content-reports.ts`) — Migration `0004`:
  Added `reviewed_by` (uuid, FK → `users.id` ON DELETE SET NULL), `reviewed_at` (timestamptz), `resolution_action` (text, CHECK IS NULL OR IN (`'none'`, `'hide_target'`, `'delete_target'`, `'hide_and_suspend_author'`)), and `resolution_note` (text).

- **`auth_challenges`** (`src/db/schema/auth-challenges.ts`) — Migration `0004`:
  Extended `AuthChallengePurpose` and `auth_challenges_purpose_check` with `'account_appeal'` so suspended password and OAuth users can prove email ownership via 6-digit OTP.

### 2.3 Canonical Audit Actions (`ADMIN_AUDIT_ACTIONS`)

| Domain                    | Action Identifiers                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| User Lifecycle & Sessions | `user.suspended`, `user.banned`, `user.restored`, `user.session_revoked`, `user.sessions_revoked`                |
| Content & Comments        | `content.hidden`, `content.restored`, `content.deleted`, `comment.hidden`, `comment.restored`, `comment.deleted` |
| Reports & Appeals         | `report.reviewed`, `report.dismissed`, `appeal.approved`, `appeal.rejected`                                      |
| Analytics & Operations    | `analytics.exported`, `system.queue_failed_retried`, `system.outbox_failed_retried`                              |

---

## 3. Complete API Reference

### 3.1 Phase 2A — Admin User Management, Sessions & Audit Logs

Mounted at `/api/v1/admin` (`authenticate` + `authorize("admin")`).

| Method & Endpoint                                    | Query / Body Parameters                                                                                                                                               | Behavior & Side Effects                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/admin/users`                            | Query: `search`, `status` (`active\|suspended\|banned`), `role` (`user\|admin`), `sort` (`newest\|oldest\|followers\|posts`), `page` (1), `limit` (1–100, default 20) | Case-insensitive ILIKE search across `username`, `fullname`, and `email`. Returns paginated users (secrets omitted), global status/role badge counts (`counts`), and pagination.                                                                                                                                                            |
| `GET /api/v1/admin/users/:id`                        | Param: `id` (UUID)                                                                                                                                                    | Full account inspector: profile & moderation metadata (`statusUpdatedByAdmin`), linked `auth_identities` providers, Post/Article lifecycle counts (published, draft, scheduled) + comment count, active `auth_sessions`, last 15 `security_events`, and last 15 `admin_audit_logs` targeting this user.                                     |
| `POST /api/v1/admin/users/:id/suspend`               | Body: `{ reason: string (3–500), suspendedUntil?: ISO-8601 \| null }`                                                                                                 | Rejects self-suspension, admin targets, banned targets, or past `suspendedUntil`. Atomically updates `users.status = 'suspended'`, revokes all `auth_sessions`, emits `account.suspended` security event (driving outbox alerts on new suspensions), writes `user.suspended` audit log, and clears legacy Redis refresh tokens post-commit. |
| `POST /api/v1/admin/users/:id/ban`                   | Body: `{ reason: string (3–500) }`                                                                                                                                    | Permanent ban. Rejects self-ban, admin targets, and already-banned accounts. Clears `suspendedUntil`, revokes all sessions, persists security event, writes `user.banned` audit log, and clears legacy Redis tokens.                                                                                                                        |
| `POST /api/v1/admin/users/:id/restore`               | Body (optional): `{ reason?: string }`                                                                                                                                | Reactivates a suspended or banned user to `active`. Clears `statusReason`, `suspendedUntil`, `loginAttempts = 0`, and `lockUntil = null`. Because Phase 1 author masking is dynamic, profile & author identities unmask automatically. Writes `user.restored` audit log.                                                                    |
| `GET /api/v1/admin/users/:id/sessions`               | Query: `includeRevoked` (`true\|false`, default `false`)                                                                                                              | Lists up to 50 most recent active (or all) sessions with IP, device label, auth methods, and expiry metadata.                                                                                                                                                                                                                               |
| `DELETE /api/v1/admin/users/:id/sessions/:sessionId` | Body (optional): `{ reason?: string }`                                                                                                                                | Force-revokes one specific session (`admin_revoked_session`) and writes `user.session_revoked` audit log.                                                                                                                                                                                                                                   |
| `POST /api/v1/admin/users/:id/sessions/revoke-all`   | Body (optional): `{ reason?: string }`                                                                                                                                | Force-signs-out a user across all devices without changing account status (`admin_revoked_all_sessions`), writes `user.sessions_revoked` audit log, and clears legacy Redis tokens.                                                                                                                                                         |
| `GET /api/v1/admin/audit-logs`                       | Query: `action`, `targetType`, `targetId`, `adminId`, `page` (1), `limit` (1–100, default 25)                                                                         | Paginated newest-first stream of immutable audit records joined with acting admin identity (`id`, `username`, `fullname`, `profileImageUrl`).                                                                                                                                                                                               |

### 3.2 Phase 2B — Reports Queue, Direct Takedowns & Account Appeals

#### Reports & Direct Moderation (`/api/v1/admin/*`, Admin Only)

| Method & Endpoint                         | Query / Body Parameters                                                                                                                                            | Behavior & Side Effects                                                                                                                                                                                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/admin/reports`               | Query: `status` (`open\|reviewed\|dismissed`), `targetType` (`CONTENT_ITEM\|COMMENT`), `reason`, `page`, `limit`                                                   | Returns paginated reports joined with reporter info, global status counts, and batch-hydrated target previews (max 2 queries per page, zero N+1) showing content type, title/slug/excerpt, current `moderationStatus`, and author status.                                                                         |
| `PATCH /api/v1/admin/reports/:id`         | Body: `{ status: 'reviewed' \| 'dismissed', resolutionAction?: 'none' \| 'hide_target' \| 'delete_target' \| 'hide_and_suspend_author', resolutionNote?: string }` | Dismissed reports must use `resolutionAction: 'none'`. Executes enforcement + report resolution + audit logging in one transaction. When `status === 'reviewed'` with an enforcement action, auto-closes all sibling open reports on the same (`targetType`, `targetId`).                                         |
| `POST /api/v1/admin/content/:id/hide`     | Body: `{ reason: string (3–500) }`                                                                                                                                 | Soft-hides a Post or Article (`moderationStatus = 'removed'`), immediately removing it from public feeds, lookups, tags, and comment endpoints while preserving data for restoration. Logs `content.hidden`.                                                                                                      |
| `POST /api/v1/admin/content/:id/restore`  | Body (optional): `{ reason?: string }`                                                                                                                             | Restores a hidden Post or Article back to `moderationStatus = 'visible'` and clears `moderationReason`. Logs `content.restored`.                                                                                                                                                                                  |
| `DELETE /api/v1/admin/content/:id`        | Body: `{ reason: string (3–500) }`                                                                                                                                 | Permanently deletes a Post or Article (`content_items` cascade), decrements author `totalPosts` (`GREATEST(total_posts - 1, 0)`), collects all Post media / Article cover & inline `article_media` public IDs, deletes `article_media` rows, logs `content.deleted`, and enqueues Cloudinary cleanup post-commit. |
| `POST /api/v1/admin/comments/:id/hide`    | Body: `{ reason: string (3–500) }`                                                                                                                                 | Soft-hides a Comment (`moderationStatus = 'removed'`), preserving nested reply tree integrity. Logs `comment.hidden`.                                                                                                                                                                                             |
| `POST /api/v1/admin/comments/:id/restore` | Body (optional): `{ reason?: string }`                                                                                                                             | Restores a hidden Comment back to `moderationStatus = 'visible'`. Logs `comment.restored`.                                                                                                                                                                                                                        |
| `DELETE /api/v1/admin/comments/:id`       | Body: `{ reason: string (3–500) }`                                                                                                                                 | Permanently deletes a Comment (cascading child replies), recalculates `content_items.commentCount` and parent `comments.replyCount` transactionally, and logs `comment.deleted`.                                                                                                                                  |

#### Account Appeals (Public OTP Flow + Admin Review)

| Method & Endpoint                  | Access                | Request Contract & Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/appeals/request-otp` | Public                | Body: `{ email }`. Works for both password and OAuth-only suspended accounts. If the email belongs to a suspended user with no existing pending appeal, revokes prior open appeal OTPs, creates a 15-minute `auth_challenges` row (`purpose = 'account_appeal'`, max 5 attempts) storing only an HMAC-SHA256 digest (`writespace:account_appeal:<email>:<otp>`), and emails the 6-digit code. Always returns a generic `200 OK` message to prevent account-status enumeration. |
| `POST /api/v1/appeals`             | Public (OTP-verified) | Body: `{ email, otp (6 digits), message (15–2000 chars) }`. Validates OTP using `timingSafeEqual` (incrementing attempts on mismatch), consumes the challenge, and creates a pending row in `account_appeals` with status/reason snapshots. Returns `409 Conflict` if a pending appeal already exists.                                                                                                                                                                         |
| `GET /api/v1/admin/appeals`        | Admin                 | Query: `status` (`pending\|approved\|rejected`), `page`, `limit`. Returns paginated appeals joined with appealing user details and global counts (`total`, `pending`, `approved`, `rejected`).                                                                                                                                                                                                                                                                                 |
| `PATCH /api/v1/admin/appeals/:id`  | Admin                 | Body: `{ decision: 'approved' \| 'rejected', reviewNote?: string }`. Rejects already-reviewed appeals (`409`). On `approved`, atomically restores the user to `active`, clears lockouts/suspension metadata, logs `appeal.approved`, and queues the Account Restored email post-commit. On `rejected`, logs `appeal.rejected` and queues the Appeal Decision email post-commit.                                                                                                |

### 3.3 Phase 2C — Analytics, Exportable Reports, Pipeline Recovery & Health Probes

#### Admin Analytics & System Operations (`/api/v1/admin/*`, Admin Only)

| Method & Endpoint                                     | Query / Body Parameters                                                                                                                        | Response & Behavior                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/admin/analytics/overview`                | None                                                                                                                                           | Parallelized executive KPIs: user totals/statuses + 7d/30d signups; Post & Article counts by lifecycle (published, draft, scheduled), hidden count, total views, total reactions, comment stats; open/reviewed/dismissed reports, pending/approved/rejected appeals, and 7d admin action volume.                                                 |
| `GET /api/v1/admin/analytics/trends`                  | Query: `range` (`7d\|30d\|90d\|1y`, default `30d`)                                                                                             | Uses PostgreSQL `generate_series` + `date_trunc('day', ... AT TIME ZONE 'UTC')` to return gap-free daily buckets for `newUsers`, `publishedPosts`, `publishedArticles`, `newComments`, and `moderationActions`.                                                                                                                                  |
| `GET /api/v1/admin/analytics/top`                     | Query: `limit` (1–25, default 10)                                                                                                              | Returns `topArticles` (by views/reactions), `topPosts` (by reactions/comments with extracted plain-text excerpt), `topTags` across visible published Posts & Articles, `reportsByReason`, and `securityEventsLast7d`.                                                                                                                            |
| `GET /api/v1/admin/analytics/export`                  | Query: `type` (`users\|content\|moderation`), `format` (`csv\|json`, default `csv`), `from` (ISO), `to` (ISO), `limit` (1–10000, default 5000) | Streams downloadable attachment (`Content-Disposition: attachment; filename="writespace-<type>-report-YYYY-MM-DD.<ext>"` and `X-Export-Row-Count`). CSV cells are RFC-4180 escaped and neutralized against spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`). Every export is audited under `analytics.exported`. |
| `GET /api/v1/admin/system/health`                     | None                                                                                                                                           | Returns PostgreSQL & Redis status/latency, Node.js RSS/heap memory (MB), uptime, `outbox_events` counts (`PENDING`, `PROCESSING`, `PUBLISHED`, `FAILED`) + oldest pending timestamp, `notification_deliveries` status counts, and live BullMQ job counts (`waiting`, `active`, `delayed`, `failed`, `completed`) for active queues.              |
| `POST /api/v1/admin/system/queues/:name/retry-failed` | Param: `name` (`email\|media\|notification-events\|notification-delivery-events`); Body: `{ limit?: 1–200 (default 50) }`                      | Inspects failed BullMQ jobs and retries them cleanly (e.g., after an SMTP outage). Audits under `system.queue_failed_retried`.                                                                                                                                                                                                                   |
| `POST /api/v1/admin/system/outbox/retry-failed`       | Body: `{ limit?: 1–200 (default 50) }`                                                                                                         | Locks up to `limit` FAILED rows in `outbox_events` (`FOR UPDATE`), resets them to PENDING with `attemptCount = 0` and cleared lease/error fields, and logs `system.outbox_failed_retried`.                                                                                                                                                       |

#### Public Infrastructure Probes (`src/app.ts`)

| Endpoint            | Success / Failure Codes              | Purpose                                                                                                        |
| ------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `GET /health`       | `200 OK`                             | Backward-compatible basic uptime check.                                                                        |
| `GET /health/live`  | `200 OK`                             | Fast event-loop liveness probe (suppressed from info-level HTTP logs on < 400 responses to prevent log noise). |
| `GET /health/ready` | `200 OK` / `503 Service Unavailable` | Executes live PostgreSQL `SELECT 1` and Redis `PING` checks with millisecond latency reporting.                |

---

## 4. Security Hardening & Moderation Visibility Enforcement

Beyond the new admin endpoints, existing modules were hardened to close edge-case leaks:

- **Locked Down Self-Suspension** (`src/modules/users/user.routes.ts`): Changed `DELETE /api/v1/users/:id` from `authorize("admin", "user")` to `authorize("admin")` so regular users can no longer self-suspend their accounts.
- **Protected Internal User Columns** (`src/modules/users/user.service.ts`): Stripped `statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, and `suspendedUntil` in `UserService.toPublicUser()`.
- **Link-Preview Bot Masking** (`src/shared/middlewares/bot-interceptor.middleware.ts`):
  - `/post/:id` crawler previews now read `users.status` and substitute `SUSPENDED_AUTHOR_FULLNAME` ("Suspended User") when the author is not active.
  - `/profile/:username` crawler previews now filter by `eq(users.status, "active")` so social unfurls never leak profile data for suspended or banned accounts.
- **Global `moderationStatus = "visible"` Filtering:**
  - `src/modules/posts/services/post-query.service.ts` — Hides admin-removed posts from public `getPosts` feeds and non-owner `getPost` detail lookups.
  - `src/modules/articles/services/article-query.service.ts` — Hides admin-removed articles from `getArticles`, non-owner `getArticleByCondition`, and `getPopularTags`.
  - `src/modules/interactions/repositories/comment.repository.ts` — Blocks new comments on admin-removed content (`createComment`) and excludes comments belonging to removed content in `getTopLevelComments`, `getCommentReplies`, and `findCommentById`.
  - `src/modules/interactions/services/report.service.ts` — Prevents duplicate abuse reports against already-removed content items or comments.

---

## 5. Transactional Appeal Emails

Added `src/modules/notification/templates/appeal-decision.ts` using the shared dark-editorial layout helpers (`EMAIL_THEME`, `baseEmailLayout`, `emailKicker`, `emailCallout`, `emailButton`) and exposed three methods on `NotificationService` (`src/modules/notification/notification.service.ts`):

1. `sendAppealOtpEmail` (`appealOtpTemplate`) — Delivers the 6-digit verification code with expiry window; queued with `removeOnFail: true` so short-lived OTP secrets are never retained in failed BullMQ job payloads.
2. `sendAppealApprovedEmail` (`appealApprovedTemplate`) — Notifies reinstated users with optional admin `reviewNote` and a direct **Sign in to Writespace** CTA.
3. `sendAppealRejectedEmail` (`appealRejectedTemplate`) — Notifies users that the suspension stands along with optional `reviewNote`.

---

## 6. Observability & Grafana Cloud Free Configuration

### 6.1 Request Correlation & Structured HTTP Logging

- **`src/shared/types/express.d.ts`:** Declared `requestId?: string` on global `Express.Request`.
- **`src/shared/middlewares/request-id.middleware.ts`:** Registered ahead of `httpLogger` in `src/app.ts`; accepts safe incoming `X-Request-Id` headers (`^[a-zA-Z0-9._-]{8,128}$`) or generates a fresh UUIDv4, attaching it to `req.requestId` and the `X-Request-Id` response header.
- **`src/shared/middlewares/http-logger.middleware.ts`:** Replaced plain-text Morgan output with a structured response-finish listener emitting `{ requestId, method, path, route, statusCode, durationMs, contentLength, userId, ip }` via Zario (pretty console in development, newline-delimited JSON in production) without ever logging `Authorization` headers, cookies, or request bodies.

### 6.2 OpenTelemetry OTLP Push (`src/config/telemetry.ts`)

- **Dependencies added** (`package.json` / `package-lock.json`): `@opentelemetry/api`, `@opentelemetry/sdk-node`, `@opentelemetry/sdk-metrics`, `@opentelemetry/auto-instrumentations-node`, `@opentelemetry/exporter-trace-otlp-http`, and `@opentelemetry/exporter-metrics-otlp-http`.
- **Lifecycle** (`src/server.ts`): `startTelemetry()` initializes right at startup (no-op when `OTEL_ENABLED=false`) with `metricReaders: [metricReader]` and filesystem instrumentation disabled to stay well within Grafana Cloud Free quotas; `shutdownTelemetry()` flushes pending spans/metrics during graceful shutdown after PostgreSQL closes.
- **Low-Cardinality Custom Metrics:**
  - `writespace_http_requests_total` (Counter)
  - `writespace_http_request_duration_ms` (Histogram, ms)
  - Labels strictly bounded to `{ method, route, status_class }` using normalized Express route templates (e.g., `/api/v1/posts/:id` or `unmatched`) — never unbounded IDs or raw URLs.

### 6.3 New Environment Variables (`src/config/env.ts` & `.env.example`)

| Variable                         | Default              | Required When                         | Description                                                                                         |
| -------------------------------- | -------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `OTEL_ENABLED`                   | `false`              | Optional                              | Master toggle for OpenTelemetry OTLP push                                                           |
| `OTEL_SERVICE_NAME`              | `writespace-backend` | Optional                              | Service label displayed in Grafana Cloud                                                            |
| `OTEL_EXPORTER_OTLP_ENDPOINT`    | —                    | `OTEL_ENABLED=true`                   | Grafana Cloud OTLP gateway base URL (e.g., `https://otlp-gateway-prod-ap-south-1.grafana.net/otlp`) |
| `OTEL_EXPORTER_OTLP_HEADERS`     | —                    | Optional (required for Grafana Cloud) | Comma-separated headers (`Authorization=Basic <base64-instanceId:token>`)                           |
| `OTEL_METRIC_EXPORT_INTERVAL_MS` | `30000`              | Optional (min 5000)                   | Periodic metric push interval in milliseconds                                                       |

---

## 7. Complete File-by-File Manifest

### Modified Files (24)

| File Path                                                     | Summary of Changes                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `.env.example`                                                | Documented `OTEL_*` environment variables for Grafana Cloud Free OTLP setup                             |
| `package.json` / `package-lock.json`                          | Installed OpenTelemetry SDK, auto-instrumentations, and OTLP HTTP trace/metric exporters                |
| `drizzle/meta/_journal.json`                                  | Registered migrations `0003_slow_mandrill` and `0004_first_butterfly`                                   |
| `src/config/env.ts`                                           | Added Zod validation and conditional `superRefine` checks for `OTEL_*` variables                        |
| `src/app.ts`                                                  | Wired `requestIdMiddleware`, structured `httpLogger`, `/health/live`, and `/health/ready` probes        |
| `src/server.ts`                                               | Added `startTelemetry()` at boot and `shutdownTelemetry()` in graceful shutdown                         |
| `src/routes/index.ts`                                         | Mounted `/admin` (`adminRoutes`) and `/appeals` (`appealRoutes`)                                        |
| `src/db/schema/index.ts`                                      | Exported `admin-audit-logs` and `account-appeals` schemas                                               |
| `src/db/schema/users.ts`                                      | Added `statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, and `suspendedUntil` columns                |
| `src/db/schema/content-items.ts`                              | Added `moderationStatus`, `moderationReason`, `moderatedAt`, `moderatedBy`, check constraint, and index |
| `src/db/schema/comments.ts`                                   | Added `moderationReason`, `moderatedAt`, and `moderatedBy` columns                                      |
| `src/db/schema/content-reports.ts`                            | Added `reviewedBy`, `reviewedAt`, `resolutionAction`, `resolutionNote`, and resolution check constraint |
| `src/db/schema/auth-challenges.ts`                            | Added `'account_appeal'` purpose to `AuthChallengePurpose` and SQL check constraint                     |
| `src/modules/users/user.routes.ts`                            | Restricted `DELETE /api/v1/users/:id` to `authorize("admin")` (disabled user self-suspension)           |
| `src/modules/users/user.service.ts`                           | Stripped internal moderation fields inside `UserService.toPublicUser()`                                 |
| `src/modules/posts/services/post-query.service.ts`            | Enforced `moderationStatus = 'visible'` on public post feeds and detail queries                         |
| `src/modules/articles/services/article-query.service.ts`      | Enforced `moderationStatus = 'visible'` on public article feeds, detail lookups, and popular tags       |
| `src/modules/interactions/repositories/comment.repository.ts` | Enforced parent `content_items.moderationStatus = 'visible'` across comment creation and reads          |
| `src/modules/interactions/services/report.service.ts`         | Blocked reporting already-removed (`moderationStatus !== 'visible'`) posts, articles, and comments      |
| `src/modules/notification/notification.service.ts`            | Added `sendAppealOtpEmail`, `sendAppealApprovedEmail`, and `sendAppealRejectedEmail`                    |
| `src/shared/middlewares/bot-interceptor.middleware.ts`        | Masked suspended post authors and filtered suspended profiles out of crawler OG HTML previews           |
| `src/shared/middlewares/http-logger.middleware.ts`            | Replaced Morgan with structured correlation-aware HTTP logger and low-cardinality OTel metrics          |
| `src/shared/types/express.d.ts`                               | Added `requestId?: string` to global `Express.Request` declaration                                      |

### Added Files (25)

| File Path                                                              | Purpose                                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `drizzle/0003_slow_mandrill.sql` & `drizzle/meta/0003_snapshot.json`   | Phase 2A migration (`admin_audit_logs` table + `users` moderation columns)                                                     |
| `drizzle/0004_first_butterfly.sql` & `drizzle/meta/0004_snapshot.json` | Phase 2B migration (`account_appeals`, content/comment/report moderation columns, `account_appeal` challenge purpose)          |
| `src/config/telemetry.ts`                                              | OpenTelemetry OTLP `NodeSDK` lifecycle and low-cardinality HTTP metric helpers                                                 |
| `src/shared/middlewares/request-id.middleware.ts`                      | `X-Request-Id` correlation middleware                                                                                          |
| `src/db/schema/admin-audit-logs.ts`                                    | Immutable `admin_audit_logs` Drizzle schema                                                                                    |
| `src/db/schema/account-appeals.ts`                                     | `account_appeals` Drizzle schema with partial unique pending-appeal index                                                      |
| `src/modules/notification/templates/appeal-decision.ts`                | Dark-editorial HTML/text templates for appeal OTP, approval, and rejection emails                                              |
| `src/modules/admin/admin.routes.ts`                                    | Unified `/api/v1/admin/*` router protected by `authenticate` + `authorize("admin")`                                            |
| `src/modules/admin/appeals.routes.ts`                                  | Public `/api/v1/appeals/*` router for OTP-verified reinstatement requests                                                      |
| `src/modules/admin/dto/admin-user.dto.ts`                              | Zod schemas for user directory, suspend/ban/restore, session revocations, and audit log filters                                |
| `src/modules/admin/dto/admin-moderation.dto.ts`                        | Zod schemas for reports queue, report resolution, content/comment moderation, and appeals                                      |
| `src/modules/admin/dto/admin-analytics.dto.ts`                         | Zod schemas for analytics trends, top insights, report exports, and queue/outbox retries                                       |
| `src/modules/admin/repositories/admin-audit.repository.ts`             | Append-only audit log repository and canonical `ADMIN_AUDIT_ACTIONS` registry                                                  |
| `src/modules/admin/services/admin-user.service.ts`                     | Admin user directory, inspector, suspend/ban/restore, session revocation, and audit viewer                                     |
| `src/modules/admin/services/admin-moderation.service.ts`               | Reports queue with batch preview hydration, compound resolution, hide/restore, and permanent deletion with Cloudinary cleanups |
| `src/modules/admin/services/admin-appeal.service.ts`                   | HMAC-verified appeal OTP flow, appeal creation, and atomic approve/reject with emails                                          |
| `src/modules/admin/services/admin-analytics.service.ts`                | PostgreSQL executive overview, gap-free daily trends, top insights, and RFC-4180/formula-safe CSV/JSON exports                 |
| `src/modules/admin/services/admin-system.service.ts`                   | Readiness checks, outbox/delivery/BullMQ health snapshots, and manual failed job/outbox recovery                               |
| `src/modules/admin/controllers/admin-user.controller.ts`               | Express handlers for Phase 2A admin user & audit routes                                                                        |
| `src/modules/admin/controllers/admin-moderation.controller.ts`         | Express handlers for Phase 2B reports & content/comment moderation routes                                                      |
| `src/modules/admin/controllers/admin-appeal.controller.ts`             | Express handlers for public and admin appeal routes                                                                            |
| `src/modules/admin/controllers/admin-analytics.controller.ts`          | Express handlers for Phase 2C analytics, exports, and system recovery routes                                                   |

---

# Writespace Backend — Voluntary Account Self-Deletion (feat/user-delete)

- **Branch:** `feat/user-delete`
- **Scope:** Voluntary account self-deletion (`status = "deleted"`) with universal verification (current password or 6-digit email OTP), session revocation, dark-editorial OTP & confirmation emails, "Deleted User" vs. "Suspended User" dynamic masking, authentication & admin guardrails, and Drizzle migration 0005.
- **Verification:** `npm run lint` & `npm run build` passing cleanly.

---

## 1. Architectural Overview & Design Separation

Voluntary user account deletion is intentionally separated from administrative suspension (`"suspended"`) and permanent banning (`"banned"`):

- **Distinct Account State (`"deleted"`):** Adds `"deleted"` to `userStatusEnum` so users who close their own account are never conflated with accounts suspended or banned by moderators, and do not get routed into the suspended-account `/appeal` flow.
- **Operator Lockout Protection:** Accounts with `role === "admin"` cannot self-delete through the user self-service endpoint (403 Forbidden), protecting administrator access.
- **Universal Verification (Password + OAuth Accounts):** Supports both credentialed accounts (current password check) and OAuth-only or password-optional accounts (6-digit HMAC-SHA256 email OTP stored in `auth_challenges` with `purpose = "account_deletion"` and bounded attempts), alongside explicit username confirmation (`confirmUsername`).
- **Atomic State & Session Revocation:** Inside a single PostgreSQL transaction with row-level locking (`FOR UPDATE`), any used OTP challenge is marked `consumedAt`, `users.status` becomes `"deleted"`, moderation/lockout state is cleared, and every active `auth_sessions` row for the user is revoked.
- **Post-Commit Side Effects & Content Preservation:** Legacy Redis refresh tokens are cleaned up and the Account Deleted confirmation email is queued only after the database transaction commits. Published posts, articles, and comments remain intact so links and threads stay valid, while author attribution dynamically masks deleted users as `Deleted User` (and null avatar/username) rather than `Suspended User`.

---

## 2. Database Schema & Migration (0005)

Migration `drizzle/0005_sad_frightful_four.sql` (with snapshot `drizzle/meta/0005_snapshot.json` and journal update in `drizzle/meta/_journal.json`) extends two schema files:

- `src/db/schema/users.ts` — Adds `"deleted"` to `userStatusEnum` (`["active", "suspended", "banned", "deleted"]`).
- `src/db/schema/auth-challenges.ts` — Adds `"account_deletion"` to `AuthChallengePurpose` and includes `'account_deletion'` in the `auth_challenges_purpose_check` SQL check constraint.

---

## 3. New & Updated Endpoints and Contracts

### 3.1 User Self-Deletion Endpoints (`/api/v1/users/me/delete/*`)

| Method & Endpoint                          | Auth                                                     | Request Contract & Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :----------------------------------------- | :------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/users/me/delete/request-otp` | Bearer (`authenticate`)                                  | Validates that the caller has an active, non-admin account; revokes any prior unconsumed/unrevoked `account_deletion` challenges; creates a 15-minute challenge storing an HMAC-SHA256 digest (`writespace:account_deletion:<userId>:<otp>`, `maxAttempts: 5`); enqueues the 6-digit OTP email; returns `{ expiresMinutes: 15 }`.                                                                                                                                                                                                                                                                                |
| `POST /api/v1/users/me/delete`             | Bearer (`authenticate`) + Zod (`deleteOwnAccountSchema`) | Validates `{ confirmUsername, password?, otp?, reason? }` (requires `confirmUsername` matching the account's username—case-insensitive, stripping leading `@`—plus either `password` or a 6-digit `otp`). Verifies `bcrypt.compare` against `passwordHash` or `timingSafeEqual` against the active OTP challenge (incrementing attempts on invalid OTP). Atomically updates `users.status = "deleted"`, consumes the challenge if used, and revokes all active sessions. Clears the `refreshToken` cookie, cleans up legacy Redis refresh tokens, and queues the Account Deleted confirmation email post-commit. |

### 3.2 User Serialization & Type Updates

- `src/modules/users/interface/user.interface.ts` — Adds `hasPassword: boolean` to `PublicUser` and omits internal moderation metadata (`statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, `suspendedUntil`) from `PublicUser` while keeping `PublicProfile` focused on public profile fields.
- `src/modules/users/user.service.ts` — `UserService.toPublicUser` computes `hasPassword: Boolean(user.passwordHash)` and strips `passwordHash`, `loginAttempts`, `lockUntil`, `googleAuth`, `githubAuth`, `statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, and `suspendedUntil`.
- `src/modules/auth/auth.service.ts` — `toPublicUser` also strips internal moderation columns and includes `hasPassword`.

---

## 4. Authentication, Moderation & Masking Guardrails

### Sign-In & Password Reset (`src/modules/auth/auth.service.ts`)

- `ensureAccountIsActive` throws a 403 error with `"This account has been deleted"` for `status === "deleted"`, distinct from `"Your account has been suspended"` and `"Your account has been banned"`.
- `forgotPassword` returns the generic response early without issuing a reset token when `user.status` is `"deleted"` or `"banned"`.

### Admin Directory, Lifecycle & Analytics (`src/modules/admin/`)

- `src/modules/admin/dto/admin-user.dto.ts` allows filtering user lists by `status = "deleted"`.
- `src/modules/admin/services/admin-user.service.ts` includes deleted counts in `listUsers()` global status counters and rejects `suspendUser` and `banUser` with 409 Conflict when the target account has `status === "deleted"`.
- `src/modules/admin/services/admin-analytics.service.ts` includes deleted counts in `getOverview()` user statistics.

### Author Masking & Crawler Previews

- `src/shared/utils/author-masking.ts` exports `DELETED_AUTHOR_FULLNAME = "Deleted User"` and updates `maskPublicAuthor` so inactive accounts use `"Deleted User"` when `status === "deleted"` and `"Suspended User"` otherwise (clearing `username` and `profileImageUrl` and setting `isSuspended: true`).
- `src/shared/middlewares/bot-interceptor.middleware.ts` imports `DELETED_AUTHOR_FULLNAME` and sets `displayAuthor` to `"Deleted User"` when `postData.authorStatus === "deleted"` and `"Suspended User"` for other non-active statuses.

---

## 5. Transactional Notification Emails

- `src/modules/notification/templates/account-deletion.ts` — Adds two dark-editorial email templates built on `./layout`:
  - `accountDeletionOtpTemplate` — Sends the 6-digit verification code, expiry window, and summary of deletion effects.
  - `accountDeletedTemplate` — Confirms account closure (`@username`, UTC timestamp) and explains session sign-out, profile removal, and preservation of posts/articles/comments as `Deleted User`.
- `src/modules/notification/notification.service.ts` — Adds `sendAccountDeletionOtpEmail` (configured with `removeOnFail: true` so failed job payloads do not retain OTPs) and `sendAccountDeletedEmail` to `INotificationService` and `NotificationService`.

---

## 6. File-by-File Manifest (feat/user-delete)

### Modified Files (14)

| File Path                                               | Summary of Changes                                                                                                |
| :------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------- |
| `drizzle/meta/_journal.json`                            | Registered migration `0005_sad_frightful_four`                                                                    |
| `src/db/schema/auth-challenges.ts`                      | Added `"account_deletion"` purpose to type and check constraint                                                   |
| `src/db/schema/users.ts`                                | Added `"deleted"` value to `userStatusEnum`                                                                       |
| `src/modules/admin/dto/admin-user.dto.ts`               | Added `"deleted"` to user status filter enum                                                                      |
| `src/modules/admin/services/admin-analytics.service.ts` | Added deleted user count to overview analytics                                                                    |
| `src/modules/admin/services/admin-user.service.ts`      | Added deleted count to user directory stats and guarded `suspendUser`/`banUser` against deleted accounts          |
| `src/modules/auth/auth.service.ts`                      | Handled `"deleted"` status in login/password-reset checks and updated `toPublicUser` shape                        |
| `src/modules/notification/notification.service.ts`      | Added `sendAccountDeletionOtpEmail` and `sendAccountDeletedEmail`                                                 |
| `src/modules/users/interface/user.interface.ts`         | Added `hasPassword` to `PublicUser` and refined omitted/picked fields                                             |
| `src/modules/users/user.controller.ts`                  | Added `requestAccountDeletionOtp` and `deleteMe` handlers and cleared `refreshToken` cookie                       |
| `src/modules/users/user.routes.ts`                      | Registered `POST /api/v1/users/me/delete/request-otp` and `POST /api/v1/users/me/delete`                          |
| `src/modules/users/user.service.ts`                     | Implemented `requestAccountDeletionOtp` and `deleteOwnAccount`, updated `toPublicUser`                            |
| `src/shared/middlewares/bot-interceptor.middleware.ts`  | Used `DELETED_AUTHOR_FULLNAME` for `"deleted"` post authors in bot OG previews                                    |
| `src/shared/utils/author-masking.ts`                    | Added `DELETED_AUTHOR_FULLNAME` and distinguished `"deleted"` from suspended/banned authors in `maskPublicAuthor` |

### Added Files (4)

| File Path                                                | Purpose                                                                            |
| :------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| `drizzle/0005_sad_frightful_four.sql`                    | Migration adding `'deleted'` enum value and `'account_deletion'` challenge purpose |
| `drizzle/meta/0005_snapshot.json`                        | Drizzle schema snapshot for migration 0005                                         |
| `src/modules/notification/templates/account-deletion.ts` | HTML/text templates for account deletion OTP and confirmation emails               |
| `src/modules/users/dtos/delete-account.dto.ts`           | Zod request schema (`deleteOwnAccountSchema`) for self-deletion                    |

---

## [Unreleased] - 2026-11-28

### Added

- **Paginated Followers & Following Endpoints (`interactions` module)**
  - **`src/modules/interactions/contracts/follow.types.ts`**: Added `FollowCursor`, `FollowUserListItem`, and `FollowListPageResult` contracts for cursor-paginated follow lists.
  - **`src/modules/interactions/repositories/follow.repository.ts`**: Added `getFollowers()`, `getFollowing()`, and batch `resolveFollowingIds()` helper to query active users ordered by `follows.createdAt DESC, users.id DESC` and hydrate `isFollowingByMe` in a single query.
  - **`src/modules/interactions/services/follow.service.ts`**: Added `getFollowers()` and `getFollowing()` with target-user existence checks, limit validation (`1–50`, default `20`), and base64url cursor encoding/validation.
  - **`src/modules/interactions/interactions.service.ts`**: Exposed `getFollowers()` and `getFollowing()` facade methods delegating to `followService`.
  - **`src/modules/interactions/interactions.controllers.ts`**: Added `getFollowers` and `getFollowing` Express handlers supporting `limit`, `cursor`, and optional `req.user?.id`.
  - **`src/modules/interactions/interactions.routes.ts`**: Registered `GET /api/v1/interactions/users/:userId/followers` and `GET /api/v1/interactions/users/:userId/following` using `optionalAuthenticate`.

## [Unreleased]

### Fixed

- **Saved Content Reaction Hydration (`src/modules/interactions/repositories/save.repository.ts`):** Batch-loaded the requesting user's rows from `content_reactions` in parallel with `post_media` inside `getSavedContent()` and attached `myReaction` (`ReactionType | null`) and `isLikedByMe` (`boolean`) to hydrated saved posts and articles[cite: 9, 28].

## [Unreleased] - 2026-11-28

### Added

- **Official Brand Asset Kit (`brand/logos/`):**
  - Added the complete Writespace logo, emblem, app icon, and favicon asset set (`app-icon-512.png`, `writespace-app-icon.svg`, `favicon-32.png`, `apple-touch-icon.png`, high-resolution `1024px` PNG exports, and light/dark/monochrome SVG emblems) for consistent branding across web, mobile, and email channels.
- **Batch Notification Target & Comment Snippet Hydration (`notification.repository.ts`, `notification-inbox.service.ts`):**
  - Added `findCommentSummariesByIds()` and `findContentTargetSummariesByIds()` batch lookup queries to load visible comment content, content subtype (`post` vs `article`), and article metadata (`slug`, `title`) with zero N+1 queries.
  - Added `hydrateNotificationTargets()` and `buildCommentPreview()` (markdown-stripped, single-line normalized, truncated to 120 characters) to attach a structured `target` object (`contentItemId`, `contentType`, `articleSlug`, `articleTitle`, `commentId`, `commentPreview`) to every item returned by `GET /api/v1/notifications` and `GET /api/v1/notifications/:notificationId`.
  - Automatically enriched realtime Socket.IO events (`notification.created` and `notification.updated`) since `NotificationRealtimeHandler` reuses `notificationInboxService.getNotification()`.
- **Email Layout Primitives (`src/modules/notification/templates/layout.ts`):**
  - Added `EMAIL_THEME` design tokens aligned with the dark-first Writespace web interface (`#09090B` canvas, `#111113` card surface, `#18181B` callout surface, `#27272A` hairline borders).
  - Added reusable `emailKicker()`, `emailCallout()` (`neutral`, `warning`, `danger`), primary/secondary `emailButton()`, hidden inbox preheader support, and dynamic logo URL resolution (`EMAIL_LOGO_URL` → public `CLIENT_URL/brand/app-icon-512.png` → production fallback).

### Changed

- **Instagram-Style Reaction Grouping Across Posts & Articles (`notification-grouping.policy.ts`, `notification-group.repository.ts`, `notification-processor.service.ts`):**
  - Extended `POST_REACTION_GROUPING_WINDOW_MS` from 5 minutes to 24 hours and unified the deterministic grouping key per content item (`content-reaction:<contentItemId>`) so multiple reactions on the same post or article roll into a single inbox notification instead of creating separate cards.
  - Enabled reaction grouping for **Articles** in addition to **Posts** inside `buildPostReactionGroupingInput()`.
  - Added `profileImageUrl` to grouped actor previews (`findGroupActorPreviews()`) to support stacked actor avatars on the frontend.
  - Updated `appendToExistingGroup()` to refresh `actorUserId`, `createdAt`, `readAt: null`, and merged `presentationData` so newly grouped activity bumps the notification back to the top of the inbox as unread.
- **Content-Aware Notification Copy (`notification-processor.service.ts`, `notification.repository.ts`):**
  - Included `contentType` in `findCommentCreatedNotificationContext()` and `findMentionCreatedNotificationContext()`.
  - Replaced generic `"content"` copy with explicit `"post"` / `"article"` phrasing across `reaction.added`, `comment.created`, and `mention.created` notifications while storing `contentType` in `presentationData`.
- **Dark-Editorial Email Template Redesign (`src/modules/notification/templates/*`):**
  - Migrated all 8 transactional, security, and notification templates (`otp-verify.ts`, `welcome.ts`, `login-alert.ts`, `password-reset.ts`, `password-update.ts`, `profile-update.ts`, `security-alert.ts`, `notification-email.ts`) to the redesigned shared layout with monospace metadata/OTP blocks and preheader text while preserving all existing function exports, input types, and template version constants.

---

# Changelog — Suspended Author Masking (`feat/suspended-author-masking`)

**Date:** 2026-11-28  
**Repository:** `writespace` (Backend API)  
**Branch:** `feat/suspended-author-masking`  
**Scope:** Public content & interaction read paths (`posts`, `articles`, `comments`, `mentions`)

---

## Summary

Implemented server-side **Suspended Author Masking** across all public Post, Article, Comment, Reply, and Mention read endpoints. When a user account is suspended (or otherwise inactive), their published content and comments remain visible to preserve platform discussions and canonical links, while all personally identifiable profile fields (`fullname`, `username`, `profileImageUrl`) are stripped at the API boundary before leaving the server.

---

## Product & Security Policy

- **Preserve Content Continuity:** Published Posts, Articles, and Comments authored by a suspended account remain readable so shared links, technical discussions, and reply threads do not break.
- **Enforce Identity Anonymization Server-Side:** Rather than relying on frontend-only hiding (which would still leak real names, handles, and avatar URLs in raw JSON responses), identity masking is applied in the backend query/repository layer.
- **Fail-Safe Default:** Masking checks strictly for `status === "active"`. Any non-active state (`suspended`, `banned`, or future moderation states) is automatically anonymized without requiring extra conditionals across modules.
- **Zero Extra Database Queries:** Status lookup piggybacks on existing `INNER JOIN users` queries (`users.status`), introducing zero schema migrations and zero additional database round-trips.

---

## Core Masking Logic (`src/shared/utils/author-masking.ts`)

Added a centralized utility module to keep author anonymization consistent across every content and interaction service:

- **`SUSPENDED_AUTHOR_FULLNAME = "Suspended User"`** — Canonical display name for anonymized accounts.
- **`isActiveAccountStatus(status)`** — Returns `true` strictly when `status === "active"`.
- **`maskPublicAuthor(author, status)`**:
  - **Active account (`status === "active"`):** Returns the original `author` object with `isSuspended: false`.
  - **Inactive account (`status !== "active"`):** Preserves `id` (for stable client list keys and internal references) while scrubbing identifying fields:
    ```json
    {
      "id": "<author-uuid>",
      "username": "",
      "fullname": "Suspended User",
      "profileImageUrl": null,
      "isSuspended": true
    }
    ```
- **`maskPublicAuthorWithFollow(author, status, isFollowingByMe)`** — Wraps `maskPublicAuthor` and forces `isFollowingByMe: false` whenever `isSuspended` is `true`, ensuring clients never expose follow state or follow actions for suspended accounts.

---

## Detailed Changes by File

### 1. Added `src/shared/utils/author-masking.ts`

- Created shared types (`PublicAuthorBase`, `MaskedPublicAuthor`) and helper functions (`isActiveAccountStatus`, `maskPublicAuthor`, `maskPublicAuthorWithFollow`) as the single source of truth for public author anonymization.

### 2. Modified `src/modules/posts/services/post-query.service.ts`

- **Single Post Retrieval (`getPost`)**:
  - Extended the Drizzle projection to select `authorStatus: users.status`.
  - Replaced raw `author` construction with `maskPublicAuthorWithFollow(row.author, row.authorStatus, followedAuthorIds.has(row.post.authorId))`.
- **Public Post Feed (`getPosts`)**:
  - Added `authorStatus: users.status` to `selectFields`.
  - Stripped `authorStatus` from the returned post object and mapped the embedded `author` through `maskPublicAuthorWithFollow(...)`.
- **Inline Mention Hydration (`getMentionsByPosts`)**:
  - Extended `HydratedMention` with `isSuspended: boolean`.
  - Added `status: users.status` to the batch `users` lookup query (`inArray(users.id, ...)`).
  - Mapped each hydrated user through `maskPublicAuthor(row, status)` so mentions pointing to suspended users do not leak handles or link to 404 profiles.
- **Author Studio / Own Posts (`getMyPosts`)**:
  - Added `isSuspended: false` to the returned `author` object to keep the TypeScript/JSON author DTO shape identical across all Post endpoints.

### 3. Modified `src/modules/articles/services/article-query.service.ts`

- **Single Article Retrieval (`getArticleByCondition` — shared by `getArticleBySlug` & `getArticleById`)**:
  - Selected `authorStatus: users.status` alongside the joined author record.
  - Masked the returned `author` via `maskPublicAuthorWithFollow(row.author, row.authorStatus, followedAuthorIds.has(article.authorId))`.
- **Public Article Feed (`getArticles`)**:
  - Added `authorStatus: users.status` to `selectFields`.
  - Stripped `authorStatus` from the formatted payload and applied `maskPublicAuthorWithFollow(...)` to each article's `author`.
- **Inline Mention Hydration (`getMentionsByArticles`)**:
  - Extended `HydratedMention` with `isSuspended: boolean`.
  - Added `status: users.status` to the batch mention query and mapped hydrated mention records through `maskPublicAuthor(row, status)`.
- **Author Studio / Own Articles (`getMyArticles`)**:
  - Added `isSuspended: false` to the `author` object to maintain a uniform response contract.

### 4. Modified `src/modules/interactions/repositories/comment.repository.ts`

- **Top-Level Comments (`getTopLevelComments`)**:
  - Added `authorStatus: users.status` to the comment query projection.
  - Mapped each row to strip `authorStatus` and pass `author` through `maskPublicAuthor(author, authorStatus)`.
- **Nested Replies (`getCommentReplies`)**:
  - Added `authorStatus: users.status` and mapped each reply's `author` through `maskPublicAuthor(author, authorStatus)`.
- **Single Comment Lookup (`findCommentById` — backing `getCommentById` & `getCommentByIdForManagement`)**:
  - Selected `authorStatus: users.status` and anonymized `author` via `maskPublicAuthor(author, authorStatus)` while preserving internal `authorId` on the comment record for ownership checks.

---

## API Response Contract Changes

All public `author` objects (on Posts, Articles, Comments, and Replies) and `mentions[]` entries now include the boolean flag `isSuspended`.

### Active Author Payload

```json
{
  "author": {
    "id": "f498b153-9533-4cd8-bce9-14615e2e945b",
    "username": "mdafzal9131",
    "fullname": "Md Afzal",
    "profileImageUrl": "https://...",
    "isSuspended": false,
    "isFollowingByMe": true
  }
}
```

### Suspended / Inactive Author Payload

```json
{
  "author": {
    "id": "49b3ea46-b77f-49a6-b1a4-59ced168ac4b",
    "username": "",
    "fullname": "Suspended User",
    "profileImageUrl": null,
    "isSuspended": true,
    "isFollowingByMe": false
  }
}
```

> **Backward Compatibility:** Strictly additive (`isSuspended` boolean) for active users. Existing clients reading `author.fullname` will automatically display `"Suspended User"` for suspended accounts, while updated clients can check `author.isSuspended` (or empty `username`) to render a placeholder icon and disable profile links/follow actions.

---

## File Manifest

| Status       | File Path                                                     | Summary of Changes                                                                                                                       |
| :----------- | :------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------- |
| **Added**    | `src/shared/utils/author-masking.ts`                          | Centralized status check and public author anonymization helpers                                                                         |
| **Modified** | `src/modules/posts/services/post-query.service.ts`            | Masked authors and hydrated mentions across `getPost`, `getPosts`, `getMentionsByPosts`, and aligned `getMyPosts`                        |
| **Modified** | `src/modules/articles/services/article-query.service.ts`      | Masked authors and hydrated mentions across `getArticleByCondition`, `getArticles`, `getMentionsByArticles`, and aligned `getMyArticles` |
| **Modified** | `src/modules/interactions/repositories/comment.repository.ts` | Masked comment and reply authors across `getTopLevelComments`, `getCommentReplies`, and `findCommentById`                                |

---

# Writespace Backend — Phase 2 (2A, 2B & 2C): Admin System, Content Moderation, Appeals, Analytics & Observability

**Branch:** `feat/admin-core-users`

**Scope:** Admin User Lifecycle & Security Control (Phase 2A), Reports Queue, Reversible/Permanent Content & Comment Takedowns & OTP-Verified Appeals (Phase 2B), PostgreSQL Platform Analytics, Exportable Reports, Pipeline Recovery & Grafana Cloud Free OpenTelemetry Observability (Phase 2C).

**Verification:** `npm run lint` (0 errors, 0 warnings) & `npm run build` (`tsc && tsc-alias`) passing cleanly.

---

## 1. Architectural Overview & Core Invariants

The Phase 2 backend introduces a dedicated `src/modules/admin/` domain alongside platform-wide moderation visibility filters, public appeal workflows, and production observability. Every operation adheres to five strict engineering invariants:

1. **Zero-Trust Admin Boundary:** Every route under `/api/v1/admin` runs behind global `authenticate` + `authorize("admin")` middleware, validating both the signed JWT and an active, unrevoked `auth_sessions` row belonging to an active administrator account.
2. **Operator Self-Protection:** Administrators cannot suspend or ban their own account, and moderation APIs explicitly block suspending or banning any account with `role === "admin"`.
3. **Atomic Domain + Audit Writes:** All state-changing admin actions execute inside a single PostgreSQL transaction using row-level locking (`SELECT ... FOR UPDATE`), writing the domain change, session revocations, security events, and an immutable `admin_audit_logs` record atomically.
4. **Post-Commit External Side Effects:** Cloudinary asset deletions (`mediaQueue`), legacy Redis refresh-token cleanups, and transactional appeal emails (`emailQueue`) are dispatched only after the database transaction commits, preventing orphaned deletes or phantom emails on rollback.
5. **Dual-Layer Observability Strategy:**
   - **Layer 1 (Real-Time Telemetry — Grafana Cloud Free):** OpenTelemetry OTLP HTTP push for distributed traces and low-cardinality HTTP metrics, paired with `X-Request-Id` correlation and structured HTTP logging.
   - **Layer 2 (Long-Term Platform Analytics — PostgreSQL):** Permanent product KPIs, gap-free daily trends, top-content insights, and downloadable CSV/JSON reports queried directly from PostgreSQL (independent of Grafana Cloud Free's 14-day retention window).

---

## 2. Database Schema & Migrations

Two Drizzle migrations bring the database from 31 tables to 33 tables (`drizzle/0003_slow_mandrill.sql` and `drizzle/0004_first_butterfly.sql`, tracked in `drizzle/meta/_journal.json`, `0003_snapshot.json`, and `0004_snapshot.json`).

### 2.1 New Tables

#### `admin_audit_logs` (`src/db/schema/admin-audit-logs.ts`)

Append-only operational audit trail. The repository intentionally exposes only `create`, `findByTarget`, and `list` — entries are never updated or deleted through application code.

| Column        | Type        | Constraints / Default                          | Purpose                                                                                                                                     |
| ------------- | ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | uuid        | PK, `defaultRandom()`                          | Unique audit event ID                                                                                                                       |
| `admin_id`    | uuid        | NOT NULL, FK → `users.id` (ON DELETE RESTRICT) | Acting administrator (prevents silent history loss)                                                                                         |
| `action`      | text        | NOT NULL                                       | Canonical dot-delimited action identifier (see Section 2.3)                                                                                 |
| `target_type` | text        | NOT NULL                                       | Affected entity type (`user`, `session`, `content_item`, `comment`, `content_report`, `account_appeal`, `report_export`, `queue`, `outbox`) |
| `target_id`   | uuid        | NOT NULL                                       | Primary UUID of the affected entity                                                                                                         |
| `reason`      | text        | Nullable                                       | Operator-supplied justification                                                                                                             |
| `metadata`    | jsonb       | NOT NULL, default `{}`                         | Before/after state snapshots and safe diagnostic metadata (never secrets)                                                                   |
| `ip_address`  | text        | Nullable                                       | Resolved client IP (`X-Forwarded-For` first hop or `req.ip`)                                                                                |
| `user_agent`  | text        | Nullable                                       | Truncated User-Agent (max 512 chars)                                                                                                        |
| `created_at`  | timestamptz | NOT NULL, `defaultNow()`                       | Immutable action timestamp                                                                                                                  |

**Indexes:**

- `admin_audit_logs_admin_created_idx` (`admin_id`, `created_at`)
- `admin_audit_logs_target_idx` (`target_type`, `target_id`, `created_at`)
- `admin_audit_logs_action_created_idx` (`action`, `created_at`)
- `admin_audit_logs_created_at_idx` (`created_at`)

#### `account_appeals` (`src/db/schema/account-appeals.ts`)

Tracks reinstatement requests submitted by suspended users with historical snapshots preserved even after reinstatement clears `users.status_reason`.

| Column                       | Type        | Constraints / Default                                                             | Purpose                                                        |
| ---------------------------- | ----------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `id`                         | uuid        | PK, `defaultRandom()`                                                             | Unique appeal ID                                               |
| `user_id`                    | uuid        | NOT NULL, FK → `users.id` (ON DELETE CASCADE)                                     | Appealing user account                                         |
| `status`                     | text        | NOT NULL, default `'pending'`, CHECK IN (`'pending'`, `'approved'`, `'rejected'`) | One-way review lifecycle                                       |
| `account_status_snapshot`    | text        | NOT NULL                                                                          | Account status when the appeal was filed (`suspended`)         |
| `suspension_reason_snapshot` | text        | Nullable                                                                          | Snapshot of `users.status_reason` at submission time           |
| `message`                    | text        | NOT NULL                                                                          | User's written appeal explanation (15–2000 chars)              |
| `reviewed_by`                | uuid        | Nullable, FK → `users.id` (ON DELETE SET NULL)                                    | Reviewing administrator                                        |
| `reviewed_at`                | timestamptz | Nullable                                                                          | Decision timestamp                                             |
| `review_note`                | text        | Nullable                                                                          | Admin note saved in audit logs and included in decision emails |
| `created_at` / `updated_at`  | timestamptz | NOT NULL, `defaultNow()`                                                          | Record timestamps                                              |

**Indexes:**

- `account_appeals_one_pending_per_user_uidx` — Partial unique index on (`user_id`) WHERE `status = 'pending'`, enforcing at most one open appeal per user at the database layer.
- `account_appeals_status_created_idx` (`status`, `created_at`)
- `account_appeals_user_created_idx` (`user_id`, `created_at`)

### 2.2 Modified Tables

- **`users`** (`src/db/schema/users.ts`) — Migration `0003`:
  Added `status_reason` (text), `status_updated_at` (timestamptz), `status_updated_by` (uuid, self-FK → `users.id` ON DELETE SET NULL), and `suspended_until` (timestamptz). All four columns are explicitly stripped inside `UserService.toPublicUser()` so internal moderation metadata never leaks through `GET /api/v1/users/me`.

- **`content_items`** (`src/db/schema/content-items.ts`) — Migration `0004`:
  Added `moderation_status` (text, default `'visible'`, CHECK IN (`'visible'`, `'removed'`)), `moderation_reason` (text), `moderated_at` (timestamptz), `moderated_by` (uuid, FK → `users.id` ON DELETE SET NULL), plus composite index `content_items_moderation_status_updated_idx` (`moderation_status`, `updated_at`).

- **`comments`** (`src/db/schema/comments.ts`) — Migration `0004`:
  Retained existing `moderation_status` (`'visible'` | `'hidden_by_auto_mod'` | `'removed'`) and added `moderation_reason` (text), `moderated_at` (timestamptz), and `moderated_by` (uuid, FK → `users.id` ON DELETE SET NULL).

- **`content_reports`** (`src/db/schema/content-reports.ts`) — Migration `0004`:
  Added `reviewed_by` (uuid, FK → `users.id` ON DELETE SET NULL), `reviewed_at` (timestamptz), `resolution_action` (text, CHECK IS NULL OR IN (`'none'`, `'hide_target'`, `'delete_target'`, `'hide_and_suspend_author'`)), and `resolution_note` (text).

- **`auth_challenges`** (`src/db/schema/auth-challenges.ts`) — Migration `0004`:
  Extended `AuthChallengePurpose` and `auth_challenges_purpose_check` with `'account_appeal'` so suspended password and OAuth users can prove email ownership via 6-digit OTP.

### 2.3 Canonical Audit Actions (`ADMIN_AUDIT_ACTIONS`)

| Domain                    | Action Identifiers                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| User Lifecycle & Sessions | `user.suspended`, `user.banned`, `user.restored`, `user.session_revoked`, `user.sessions_revoked`                |
| Content & Comments        | `content.hidden`, `content.restored`, `content.deleted`, `comment.hidden`, `comment.restored`, `comment.deleted` |
| Reports & Appeals         | `report.reviewed`, `report.dismissed`, `appeal.approved`, `appeal.rejected`                                      |
| Analytics & Operations    | `analytics.exported`, `system.queue_failed_retried`, `system.outbox_failed_retried`                              |

---

## 3. Complete API Reference

### 3.1 Phase 2A — Admin User Management, Sessions & Audit Logs

Mounted at `/api/v1/admin` (`authenticate` + `authorize("admin")`).

| Method & Endpoint                                    | Query / Body Parameters                                                                                                                                               | Behavior & Side Effects                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/admin/users`                            | Query: `search`, `status` (`active\|suspended\|banned`), `role` (`user\|admin`), `sort` (`newest\|oldest\|followers\|posts`), `page` (1), `limit` (1–100, default 20) | Case-insensitive ILIKE search across `username`, `fullname`, and `email`. Returns paginated users (secrets omitted), global status/role badge counts (`counts`), and pagination.                                                                                                                                                            |
| `GET /api/v1/admin/users/:id`                        | Param: `id` (UUID)                                                                                                                                                    | Full account inspector: profile & moderation metadata (`statusUpdatedByAdmin`), linked `auth_identities` providers, Post/Article lifecycle counts (published, draft, scheduled) + comment count, active `auth_sessions`, last 15 `security_events`, and last 15 `admin_audit_logs` targeting this user.                                     |
| `POST /api/v1/admin/users/:id/suspend`               | Body: `{ reason: string (3–500), suspendedUntil?: ISO-8601 \| null }`                                                                                                 | Rejects self-suspension, admin targets, banned targets, or past `suspendedUntil`. Atomically updates `users.status = 'suspended'`, revokes all `auth_sessions`, emits `account.suspended` security event (driving outbox alerts on new suspensions), writes `user.suspended` audit log, and clears legacy Redis refresh tokens post-commit. |
| `POST /api/v1/admin/users/:id/ban`                   | Body: `{ reason: string (3–500) }`                                                                                                                                    | Permanent ban. Rejects self-ban, admin targets, and already-banned accounts. Clears `suspendedUntil`, revokes all sessions, persists security event, writes `user.banned` audit log, and clears legacy Redis tokens.                                                                                                                        |
| `POST /api/v1/admin/users/:id/restore`               | Body (optional): `{ reason?: string }`                                                                                                                                | Reactivates a suspended or banned user to `active`. Clears `statusReason`, `suspendedUntil`, `loginAttempts = 0`, and `lockUntil = null`. Because Phase 1 author masking is dynamic, profile & author identities unmask automatically. Writes `user.restored` audit log.                                                                    |
| `GET /api/v1/admin/users/:id/sessions`               | Query: `includeRevoked` (`true\|false`, default `false`)                                                                                                              | Lists up to 50 most recent active (or all) sessions with IP, device label, auth methods, and expiry metadata.                                                                                                                                                                                                                               |
| `DELETE /api/v1/admin/users/:id/sessions/:sessionId` | Body (optional): `{ reason?: string }`                                                                                                                                | Force-revokes one specific session (`admin_revoked_session`) and writes `user.session_revoked` audit log.                                                                                                                                                                                                                                   |
| `POST /api/v1/admin/users/:id/sessions/revoke-all`   | Body (optional): `{ reason?: string }`                                                                                                                                | Force-signs-out a user across all devices without changing account status (`admin_revoked_all_sessions`), writes `user.sessions_revoked` audit log, and clears legacy Redis tokens.                                                                                                                                                         |
| `GET /api/v1/admin/audit-logs`                       | Query: `action`, `targetType`, `targetId`, `adminId`, `page` (1), `limit` (1–100, default 25)                                                                         | Paginated newest-first stream of immutable audit records joined with acting admin identity (`id`, `username`, `fullname`, `profileImageUrl`).                                                                                                                                                                                               |

### 3.2 Phase 2B — Reports Queue, Direct Takedowns & Account Appeals

#### Reports & Direct Moderation (`/api/v1/admin/*`, Admin Only)

| Method & Endpoint                         | Query / Body Parameters                                                                                                                                            | Behavior & Side Effects                                                                                                                                                                                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/admin/reports`               | Query: `status` (`open\|reviewed\|dismissed`), `targetType` (`CONTENT_ITEM\|COMMENT`), `reason`, `page`, `limit`                                                   | Returns paginated reports joined with reporter info, global status counts, and batch-hydrated target previews (max 2 queries per page, zero N+1) showing content type, title/slug/excerpt, current `moderationStatus`, and author status.                                                                         |
| `PATCH /api/v1/admin/reports/:id`         | Body: `{ status: 'reviewed' \| 'dismissed', resolutionAction?: 'none' \| 'hide_target' \| 'delete_target' \| 'hide_and_suspend_author', resolutionNote?: string }` | Dismissed reports must use `resolutionAction: 'none'`. Executes enforcement + report resolution + audit logging in one transaction. When `status === 'reviewed'` with an enforcement action, auto-closes all sibling open reports on the same (`targetType`, `targetId`).                                         |
| `POST /api/v1/admin/content/:id/hide`     | Body: `{ reason: string (3–500) }`                                                                                                                                 | Soft-hides a Post or Article (`moderationStatus = 'removed'`), immediately removing it from public feeds, lookups, tags, and comment endpoints while preserving data for restoration. Logs `content.hidden`.                                                                                                      |
| `POST /api/v1/admin/content/:id/restore`  | Body (optional): `{ reason?: string }`                                                                                                                             | Restores a hidden Post or Article back to `moderationStatus = 'visible'` and clears `moderationReason`. Logs `content.restored`.                                                                                                                                                                                  |
| `DELETE /api/v1/admin/content/:id`        | Body: `{ reason: string (3–500) }`                                                                                                                                 | Permanently deletes a Post or Article (`content_items` cascade), decrements author `totalPosts` (`GREATEST(total_posts - 1, 0)`), collects all Post media / Article cover & inline `article_media` public IDs, deletes `article_media` rows, logs `content.deleted`, and enqueues Cloudinary cleanup post-commit. |
| `POST /api/v1/admin/comments/:id/hide`    | Body: `{ reason: string (3–500) }`                                                                                                                                 | Soft-hides a Comment (`moderationStatus = 'removed'`), preserving nested reply tree integrity. Logs `comment.hidden`.                                                                                                                                                                                             |
| `POST /api/v1/admin/comments/:id/restore` | Body (optional): `{ reason?: string }`                                                                                                                             | Restores a hidden Comment back to `moderationStatus = 'visible'`. Logs `comment.restored`.                                                                                                                                                                                                                        |
| `DELETE /api/v1/admin/comments/:id`       | Body: `{ reason: string (3–500) }`                                                                                                                                 | Permanently deletes a Comment (cascading child replies), recalculates `content_items.commentCount` and parent `comments.replyCount` transactionally, and logs `comment.deleted`.                                                                                                                                  |

#### Account Appeals (Public OTP Flow + Admin Review)

| Method & Endpoint                  | Access                | Request Contract & Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/appeals/request-otp` | Public                | Body: `{ email }`. Works for both password and OAuth-only suspended accounts. If the email belongs to a suspended user with no existing pending appeal, revokes prior open appeal OTPs, creates a 15-minute `auth_challenges` row (`purpose = 'account_appeal'`, max 5 attempts) storing only an HMAC-SHA256 digest (`writespace:account_appeal:<email>:<otp>`), and emails the 6-digit code. Always returns a generic `200 OK` message to prevent account-status enumeration. |
| `POST /api/v1/appeals`             | Public (OTP-verified) | Body: `{ email, otp (6 digits), message (15–2000 chars) }`. Validates OTP using `timingSafeEqual` (incrementing attempts on mismatch), consumes the challenge, and creates a pending row in `account_appeals` with status/reason snapshots. Returns `409 Conflict` if a pending appeal already exists.                                                                                                                                                                         |
| `GET /api/v1/admin/appeals`        | Admin                 | Query: `status` (`pending\|approved\|rejected`), `page`, `limit`. Returns paginated appeals joined with appealing user details and global counts (`total`, `pending`, `approved`, `rejected`).                                                                                                                                                                                                                                                                                 |
| `PATCH /api/v1/admin/appeals/:id`  | Admin                 | Body: `{ decision: 'approved' \| 'rejected', reviewNote?: string }`. Rejects already-reviewed appeals (`409`). On `approved`, atomically restores the user to `active`, clears lockouts/suspension metadata, logs `appeal.approved`, and queues the Account Restored email post-commit. On `rejected`, logs `appeal.rejected` and queues the Appeal Decision email post-commit.                                                                                                |

### 3.3 Phase 2C — Analytics, Exportable Reports, Pipeline Recovery & Health Probes

#### Admin Analytics & System Operations (`/api/v1/admin/*`, Admin Only)

| Method & Endpoint                                     | Query / Body Parameters                                                                                                                        | Response & Behavior                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/admin/analytics/overview`                | None                                                                                                                                           | Parallelized executive KPIs: user totals/statuses + 7d/30d signups; Post & Article counts by lifecycle (published, draft, scheduled), hidden count, total views, total reactions, comment stats; open/reviewed/dismissed reports, pending/approved/rejected appeals, and 7d admin action volume.                                                 |
| `GET /api/v1/admin/analytics/trends`                  | Query: `range` (`7d\|30d\|90d\|1y`, default `30d`)                                                                                             | Uses PostgreSQL `generate_series` + `date_trunc('day', ... AT TIME ZONE 'UTC')` to return gap-free daily buckets for `newUsers`, `publishedPosts`, `publishedArticles`, `newComments`, and `moderationActions`.                                                                                                                                  |
| `GET /api/v1/admin/analytics/top`                     | Query: `limit` (1–25, default 10)                                                                                                              | Returns `topArticles` (by views/reactions), `topPosts` (by reactions/comments with extracted plain-text excerpt), `topTags` across visible published Posts & Articles, `reportsByReason`, and `securityEventsLast7d`.                                                                                                                            |
| `GET /api/v1/admin/analytics/export`                  | Query: `type` (`users\|content\|moderation`), `format` (`csv\|json`, default `csv`), `from` (ISO), `to` (ISO), `limit` (1–10000, default 5000) | Streams downloadable attachment (`Content-Disposition: attachment; filename="writespace-<type>-report-YYYY-MM-DD.<ext>"` and `X-Export-Row-Count`). CSV cells are RFC-4180 escaped and neutralized against spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`). Every export is audited under `analytics.exported`. |
| `GET /api/v1/admin/system/health`                     | None                                                                                                                                           | Returns PostgreSQL & Redis status/latency, Node.js RSS/heap memory (MB), uptime, `outbox_events` counts (`PENDING`, `PROCESSING`, `PUBLISHED`, `FAILED`) + oldest pending timestamp, `notification_deliveries` status counts, and live BullMQ job counts (`waiting`, `active`, `delayed`, `failed`, `completed`) for active queues.              |
| `POST /api/v1/admin/system/queues/:name/retry-failed` | Param: `name` (`email\|media\|notification-events\|notification-delivery-events`); Body: `{ limit?: 1–200 (default 50) }`                      | Inspects failed BullMQ jobs and retries them cleanly (e.g., after an SMTP outage). Audits under `system.queue_failed_retried`.                                                                                                                                                                                                                   |
| `POST /api/v1/admin/system/outbox/retry-failed`       | Body: `{ limit?: 1–200 (default 50) }`                                                                                                         | Locks up to `limit` FAILED rows in `outbox_events` (`FOR UPDATE`), resets them to PENDING with `attemptCount = 0` and cleared lease/error fields, and logs `system.outbox_failed_retried`.                                                                                                                                                       |

#### Public Infrastructure Probes (`src/app.ts`)

| Endpoint            | Success / Failure Codes              | Purpose                                                                                                        |
| ------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `GET /health`       | `200 OK`                             | Backward-compatible basic uptime check.                                                                        |
| `GET /health/live`  | `200 OK`                             | Fast event-loop liveness probe (suppressed from info-level HTTP logs on < 400 responses to prevent log noise). |
| `GET /health/ready` | `200 OK` / `503 Service Unavailable` | Executes live PostgreSQL `SELECT 1` and Redis `PING` checks with millisecond latency reporting.                |

---

## 4. Security Hardening & Moderation Visibility Enforcement

Beyond the new admin endpoints, existing modules were hardened to close edge-case leaks:

- **Locked Down Self-Suspension** (`src/modules/users/user.routes.ts`): Changed `DELETE /api/v1/users/:id` from `authorize("admin", "user")` to `authorize("admin")` so regular users can no longer self-suspend their accounts.
- **Protected Internal User Columns** (`src/modules/users/user.service.ts`): Stripped `statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, and `suspendedUntil` in `UserService.toPublicUser()`.
- **Link-Preview Bot Masking** (`src/shared/middlewares/bot-interceptor.middleware.ts`):
  - `/post/:id` crawler previews now read `users.status` and substitute `SUSPENDED_AUTHOR_FULLNAME` ("Suspended User") when the author is not active.
  - `/profile/:username` crawler previews now filter by `eq(users.status, "active")` so social unfurls never leak profile data for suspended or banned accounts.
- **Global `moderationStatus = "visible"` Filtering:**
  - `src/modules/posts/services/post-query.service.ts` — Hides admin-removed posts from public `getPosts` feeds and non-owner `getPost` detail lookups.
  - `src/modules/articles/services/article-query.service.ts` — Hides admin-removed articles from `getArticles`, non-owner `getArticleByCondition`, and `getPopularTags`.
  - `src/modules/interactions/repositories/comment.repository.ts` — Blocks new comments on admin-removed content (`createComment`) and excludes comments belonging to removed content in `getTopLevelComments`, `getCommentReplies`, and `findCommentById`.
  - `src/modules/interactions/services/report.service.ts` — Prevents duplicate abuse reports against already-removed content items or comments.

---

## 5. Transactional Appeal Emails

Added `src/modules/notification/templates/appeal-decision.ts` using the shared dark-editorial layout helpers (`EMAIL_THEME`, `baseEmailLayout`, `emailKicker`, `emailCallout`, `emailButton`) and exposed three methods on `NotificationService` (`src/modules/notification/notification.service.ts`):

1. `sendAppealOtpEmail` (`appealOtpTemplate`) — Delivers the 6-digit verification code with expiry window; queued with `removeOnFail: true` so short-lived OTP secrets are never retained in failed BullMQ job payloads.
2. `sendAppealApprovedEmail` (`appealApprovedTemplate`) — Notifies reinstated users with optional admin `reviewNote` and a direct **Sign in to Writespace** CTA.
3. `sendAppealRejectedEmail` (`appealRejectedTemplate`) — Notifies users that the suspension stands along with optional `reviewNote`.

---

## 6. Observability & Grafana Cloud Free Configuration

### 6.1 Request Correlation & Structured HTTP Logging

- **`src/shared/types/express.d.ts`:** Declared `requestId?: string` on global `Express.Request`.
- **`src/shared/middlewares/request-id.middleware.ts`:** Registered ahead of `httpLogger` in `src/app.ts`; accepts safe incoming `X-Request-Id` headers (`^[a-zA-Z0-9._-]{8,128}$`) or generates a fresh UUIDv4, attaching it to `req.requestId` and the `X-Request-Id` response header.
- **`src/shared/middlewares/http-logger.middleware.ts`:** Replaced plain-text Morgan output with a structured response-finish listener emitting `{ requestId, method, path, route, statusCode, durationMs, contentLength, userId, ip }` via Zario (pretty console in development, newline-delimited JSON in production) without ever logging `Authorization` headers, cookies, or request bodies.

### 6.2 OpenTelemetry OTLP Push (`src/config/telemetry.ts`)

- **Dependencies added** (`package.json` / `package-lock.json`): `@opentelemetry/api`, `@opentelemetry/sdk-node`, `@opentelemetry/sdk-metrics`, `@opentelemetry/auto-instrumentations-node`, `@opentelemetry/exporter-trace-otlp-http`, and `@opentelemetry/exporter-metrics-otlp-http`.
- **Lifecycle** (`src/server.ts`): `startTelemetry()` initializes right at startup (no-op when `OTEL_ENABLED=false`) with `metricReaders: [metricReader]` and filesystem instrumentation disabled to stay well within Grafana Cloud Free quotas; `shutdownTelemetry()` flushes pending spans/metrics during graceful shutdown after PostgreSQL closes.
- **Low-Cardinality Custom Metrics:**
  - `writespace_http_requests_total` (Counter)
  - `writespace_http_request_duration_ms` (Histogram, ms)
  - Labels strictly bounded to `{ method, route, status_class }` using normalized Express route templates (e.g., `/api/v1/posts/:id` or `unmatched`) — never unbounded IDs or raw URLs.

### 6.3 New Environment Variables (`src/config/env.ts` & `.env.example`)

| Variable                         | Default              | Required When                         | Description                                                                                         |
| -------------------------------- | -------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `OTEL_ENABLED`                   | `false`              | Optional                              | Master toggle for OpenTelemetry OTLP push                                                           |
| `OTEL_SERVICE_NAME`              | `writespace-backend` | Optional                              | Service label displayed in Grafana Cloud                                                            |
| `OTEL_EXPORTER_OTLP_ENDPOINT`    | —                    | `OTEL_ENABLED=true`                   | Grafana Cloud OTLP gateway base URL (e.g., `https://otlp-gateway-prod-ap-south-1.grafana.net/otlp`) |
| `OTEL_EXPORTER_OTLP_HEADERS`     | —                    | Optional (required for Grafana Cloud) | Comma-separated headers (`Authorization=Basic <base64-instanceId:token>`)                           |
| `OTEL_METRIC_EXPORT_INTERVAL_MS` | `30000`              | Optional (min 5000)                   | Periodic metric push interval in milliseconds                                                       |

---

## 7. Complete File-by-File Manifest

### Modified Files (24)

| File Path                                                     | Summary of Changes                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `.env.example`                                                | Documented `OTEL_*` environment variables for Grafana Cloud Free OTLP setup                             |
| `package.json` / `package-lock.json`                          | Installed OpenTelemetry SDK, auto-instrumentations, and OTLP HTTP trace/metric exporters                |
| `drizzle/meta/_journal.json`                                  | Registered migrations `0003_slow_mandrill` and `0004_first_butterfly`                                   |
| `src/config/env.ts`                                           | Added Zod validation and conditional `superRefine` checks for `OTEL_*` variables                        |
| `src/app.ts`                                                  | Wired `requestIdMiddleware`, structured `httpLogger`, `/health/live`, and `/health/ready` probes        |
| `src/server.ts`                                               | Added `startTelemetry()` at boot and `shutdownTelemetry()` in graceful shutdown                         |
| `src/routes/index.ts`                                         | Mounted `/admin` (`adminRoutes`) and `/appeals` (`appealRoutes`)                                        |
| `src/db/schema/index.ts`                                      | Exported `admin-audit-logs` and `account-appeals` schemas                                               |
| `src/db/schema/users.ts`                                      | Added `statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, and `suspendedUntil` columns                |
| `src/db/schema/content-items.ts`                              | Added `moderationStatus`, `moderationReason`, `moderatedAt`, `moderatedBy`, check constraint, and index |
| `src/db/schema/comments.ts`                                   | Added `moderationReason`, `moderatedAt`, and `moderatedBy` columns                                      |
| `src/db/schema/content-reports.ts`                            | Added `reviewedBy`, `reviewedAt`, `resolutionAction`, `resolutionNote`, and resolution check constraint |
| `src/db/schema/auth-challenges.ts`                            | Added `'account_appeal'` purpose to `AuthChallengePurpose` and SQL check constraint                     |
| `src/modules/users/user.routes.ts`                            | Restricted `DELETE /api/v1/users/:id` to `authorize("admin")` (disabled user self-suspension)           |
| `src/modules/users/user.service.ts`                           | Stripped internal moderation fields inside `UserService.toPublicUser()`                                 |
| `src/modules/posts/services/post-query.service.ts`            | Enforced `moderationStatus = 'visible'` on public post feeds and detail queries                         |
| `src/modules/articles/services/article-query.service.ts`      | Enforced `moderationStatus = 'visible'` on public article feeds, detail lookups, and popular tags       |
| `src/modules/interactions/repositories/comment.repository.ts` | Enforced parent `content_items.moderationStatus = 'visible'` across comment creation and reads          |
| `src/modules/interactions/services/report.service.ts`         | Blocked reporting already-removed (`moderationStatus !== 'visible'`) posts, articles, and comments      |
| `src/modules/notification/notification.service.ts`            | Added `sendAppealOtpEmail`, `sendAppealApprovedEmail`, and `sendAppealRejectedEmail`                    |
| `src/shared/middlewares/bot-interceptor.middleware.ts`        | Masked suspended post authors and filtered suspended profiles out of crawler OG HTML previews           |
| `src/shared/middlewares/http-logger.middleware.ts`            | Replaced Morgan with structured correlation-aware HTTP logger and low-cardinality OTel metrics          |
| `src/shared/types/express.d.ts`                               | Added `requestId?: string` to global `Express.Request` declaration                                      |

### Added Files (25)

| File Path                                                              | Purpose                                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `drizzle/0003_slow_mandrill.sql` & `drizzle/meta/0003_snapshot.json`   | Phase 2A migration (`admin_audit_logs` table + `users` moderation columns)                                                     |
| `drizzle/0004_first_butterfly.sql` & `drizzle/meta/0004_snapshot.json` | Phase 2B migration (`account_appeals`, content/comment/report moderation columns, `account_appeal` challenge purpose)          |
| `src/config/telemetry.ts`                                              | OpenTelemetry OTLP `NodeSDK` lifecycle and low-cardinality HTTP metric helpers                                                 |
| `src/shared/middlewares/request-id.middleware.ts`                      | `X-Request-Id` correlation middleware                                                                                          |
| `src/db/schema/admin-audit-logs.ts`                                    | Immutable `admin_audit_logs` Drizzle schema                                                                                    |
| `src/db/schema/account-appeals.ts`                                     | `account_appeals` Drizzle schema with partial unique pending-appeal index                                                      |
| `src/modules/notification/templates/appeal-decision.ts`                | Dark-editorial HTML/text templates for appeal OTP, approval, and rejection emails                                              |
| `src/modules/admin/admin.routes.ts`                                    | Unified `/api/v1/admin/*` router protected by `authenticate` + `authorize("admin")`                                            |
| `src/modules/admin/appeals.routes.ts`                                  | Public `/api/v1/appeals/*` router for OTP-verified reinstatement requests                                                      |
| `src/modules/admin/dto/admin-user.dto.ts`                              | Zod schemas for user directory, suspend/ban/restore, session revocations, and audit log filters                                |
| `src/modules/admin/dto/admin-moderation.dto.ts`                        | Zod schemas for reports queue, report resolution, content/comment moderation, and appeals                                      |
| `src/modules/admin/dto/admin-analytics.dto.ts`                         | Zod schemas for analytics trends, top insights, report exports, and queue/outbox retries                                       |
| `src/modules/admin/repositories/admin-audit.repository.ts`             | Append-only audit log repository and canonical `ADMIN_AUDIT_ACTIONS` registry                                                  |
| `src/modules/admin/services/admin-user.service.ts`                     | Admin user directory, inspector, suspend/ban/restore, session revocation, and audit viewer                                     |
| `src/modules/admin/services/admin-moderation.service.ts`               | Reports queue with batch preview hydration, compound resolution, hide/restore, and permanent deletion with Cloudinary cleanups |
| `src/modules/admin/services/admin-appeal.service.ts`                   | HMAC-verified appeal OTP flow, appeal creation, and atomic approve/reject with emails                                          |
| `src/modules/admin/services/admin-analytics.service.ts`                | PostgreSQL executive overview, gap-free daily trends, top insights, and RFC-4180/formula-safe CSV/JSON exports                 |
| `src/modules/admin/services/admin-system.service.ts`                   | Readiness checks, outbox/delivery/BullMQ health snapshots, and manual failed job/outbox recovery                               |
| `src/modules/admin/controllers/admin-user.controller.ts`               | Express handlers for Phase 2A admin user & audit routes                                                                        |
| `src/modules/admin/controllers/admin-moderation.controller.ts`         | Express handlers for Phase 2B reports & content/comment moderation routes                                                      |
| `src/modules/admin/controllers/admin-appeal.controller.ts`             | Express handlers for public and admin appeal routes                                                                            |
| `src/modules/admin/controllers/admin-analytics.controller.ts`          | Express handlers for Phase 2C analytics, exports, and system recovery routes                                                   |

---

# Writespace Backend — Voluntary Account Self-Deletion (feat/user-delete)

- **Branch:** `feat/user-delete`
- **Scope:** Voluntary account self-deletion (`status = "deleted"`) with universal verification (current password or 6-digit email OTP), session revocation, dark-editorial OTP & confirmation emails, "Deleted User" vs. "Suspended User" dynamic masking, authentication & admin guardrails, and Drizzle migration 0005.
- **Verification:** `npm run lint` & `npm run build` passing cleanly.

---

## 1. Architectural Overview & Design Separation

Voluntary user account deletion is intentionally separated from administrative suspension (`"suspended"`) and permanent banning (`"banned"`):

- **Distinct Account State (`"deleted"`):** Adds `"deleted"` to `userStatusEnum` so users who close their own account are never conflated with accounts suspended or banned by moderators, and do not get routed into the suspended-account `/appeal` flow.
- **Operator Lockout Protection:** Accounts with `role === "admin"` cannot self-delete through the user self-service endpoint (403 Forbidden), protecting administrator access.
- **Universal Verification (Password + OAuth Accounts):** Supports both credentialed accounts (current password check) and OAuth-only or password-optional accounts (6-digit HMAC-SHA256 email OTP stored in `auth_challenges` with `purpose = "account_deletion"` and bounded attempts), alongside explicit username confirmation (`confirmUsername`).
- **Atomic State & Session Revocation:** Inside a single PostgreSQL transaction with row-level locking (`FOR UPDATE`), any used OTP challenge is marked `consumedAt`, `users.status` becomes `"deleted"`, moderation/lockout state is cleared, and every active `auth_sessions` row for the user is revoked.
- **Post-Commit Side Effects & Content Preservation:** Legacy Redis refresh tokens are cleaned up and the Account Deleted confirmation email is queued only after the database transaction commits. Published posts, articles, and comments remain intact so links and threads stay valid, while author attribution dynamically masks deleted users as `Deleted User` (and null avatar/username) rather than `Suspended User`.

---

## 2. Database Schema & Migration (0005)

Migration `drizzle/0005_sad_frightful_four.sql` (with snapshot `drizzle/meta/0005_snapshot.json` and journal update in `drizzle/meta/_journal.json`) extends two schema files:

- `src/db/schema/users.ts` — Adds `"deleted"` to `userStatusEnum` (`["active", "suspended", "banned", "deleted"]`).
- `src/db/schema/auth-challenges.ts` — Adds `"account_deletion"` to `AuthChallengePurpose` and includes `'account_deletion'` in the `auth_challenges_purpose_check` SQL check constraint.

---

## 3. New & Updated Endpoints and Contracts

### 3.1 User Self-Deletion Endpoints (`/api/v1/users/me/delete/*`)

| Method & Endpoint                          | Auth                                                     | Request Contract & Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :----------------------------------------- | :------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/users/me/delete/request-otp` | Bearer (`authenticate`)                                  | Validates that the caller has an active, non-admin account; revokes any prior unconsumed/unrevoked `account_deletion` challenges; creates a 15-minute challenge storing an HMAC-SHA256 digest (`writespace:account_deletion:<userId>:<otp>`, `maxAttempts: 5`); enqueues the 6-digit OTP email; returns `{ expiresMinutes: 15 }`.                                                                                                                                                                                                                                                                                |
| `POST /api/v1/users/me/delete`             | Bearer (`authenticate`) + Zod (`deleteOwnAccountSchema`) | Validates `{ confirmUsername, password?, otp?, reason? }` (requires `confirmUsername` matching the account's username—case-insensitive, stripping leading `@`—plus either `password` or a 6-digit `otp`). Verifies `bcrypt.compare` against `passwordHash` or `timingSafeEqual` against the active OTP challenge (incrementing attempts on invalid OTP). Atomically updates `users.status = "deleted"`, consumes the challenge if used, and revokes all active sessions. Clears the `refreshToken` cookie, cleans up legacy Redis refresh tokens, and queues the Account Deleted confirmation email post-commit. |

### 3.2 User Serialization & Type Updates

- `src/modules/users/interface/user.interface.ts` — Adds `hasPassword: boolean` to `PublicUser` and omits internal moderation metadata (`statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, `suspendedUntil`) from `PublicUser` while keeping `PublicProfile` focused on public profile fields.
- `src/modules/users/user.service.ts` — `UserService.toPublicUser` computes `hasPassword: Boolean(user.passwordHash)` and strips `passwordHash`, `loginAttempts`, `lockUntil`, `googleAuth`, `githubAuth`, `statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, and `suspendedUntil`.
- `src/modules/auth/auth.service.ts` — `toPublicUser` also strips internal moderation columns and includes `hasPassword`.

---

## 4. Authentication, Moderation & Masking Guardrails

### Sign-In & Password Reset (`src/modules/auth/auth.service.ts`)

- `ensureAccountIsActive` throws a 403 error with `"This account has been deleted"` for `status === "deleted"`, distinct from `"Your account has been suspended"` and `"Your account has been banned"`.
- `forgotPassword` returns the generic response early without issuing a reset token when `user.status` is `"deleted"` or `"banned"`.

### Admin Directory, Lifecycle & Analytics (`src/modules/admin/`)

- `src/modules/admin/dto/admin-user.dto.ts` allows filtering user lists by `status = "deleted"`.
- `src/modules/admin/services/admin-user.service.ts` includes deleted counts in `listUsers()` global status counters and rejects `suspendUser` and `banUser` with 409 Conflict when the target account has `status === "deleted"`.
- `src/modules/admin/services/admin-analytics.service.ts` includes deleted counts in `getOverview()` user statistics.

### Author Masking & Crawler Previews

- `src/shared/utils/author-masking.ts` exports `DELETED_AUTHOR_FULLNAME = "Deleted User"` and updates `maskPublicAuthor` so inactive accounts use `"Deleted User"` when `status === "deleted"` and `"Suspended User"` otherwise (clearing `username` and `profileImageUrl` and setting `isSuspended: true`).
- `src/shared/middlewares/bot-interceptor.middleware.ts` imports `DELETED_AUTHOR_FULLNAME` and sets `displayAuthor` to `"Deleted User"` when `postData.authorStatus === "deleted"` and `"Suspended User"` for other non-active statuses.

---

## 5. Transactional Notification Emails

- `src/modules/notification/templates/account-deletion.ts` — Adds two dark-editorial email templates built on `./layout`:
  - `accountDeletionOtpTemplate` — Sends the 6-digit verification code, expiry window, and summary of deletion effects.
  - `accountDeletedTemplate` — Confirms account closure (`@username`, UTC timestamp) and explains session sign-out, profile removal, and preservation of posts/articles/comments as `Deleted User`.
- `src/modules/notification/notification.service.ts` — Adds `sendAccountDeletionOtpEmail` (configured with `removeOnFail: true` so failed job payloads do not retain OTPs) and `sendAccountDeletedEmail` to `INotificationService` and `NotificationService`.

---

## 6. File-by-File Manifest (feat/user-delete)

### Modified Files (14)

| File Path                                               | Summary of Changes                                                                                                |
| :------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------- |
| `drizzle/meta/_journal.json`                            | Registered migration `0005_sad_frightful_four`                                                                    |
| `src/db/schema/auth-challenges.ts`                      | Added `"account_deletion"` purpose to type and check constraint                                                   |
| `src/db/schema/users.ts`                                | Added `"deleted"` value to `userStatusEnum`                                                                       |
| `src/modules/admin/dto/admin-user.dto.ts`               | Added `"deleted"` to user status filter enum                                                                      |
| `src/modules/admin/services/admin-analytics.service.ts` | Added deleted user count to overview analytics                                                                    |
| `src/modules/admin/services/admin-user.service.ts`      | Added deleted count to user directory stats and guarded `suspendUser`/`banUser` against deleted accounts          |
| `src/modules/auth/auth.service.ts`                      | Handled `"deleted"` status in login/password-reset checks and updated `toPublicUser` shape                        |
| `src/modules/notification/notification.service.ts`      | Added `sendAccountDeletionOtpEmail` and `sendAccountDeletedEmail`                                                 |
| `src/modules/users/interface/user.interface.ts`         | Added `hasPassword` to `PublicUser` and refined omitted/picked fields                                             |
| `src/modules/users/user.controller.ts`                  | Added `requestAccountDeletionOtp` and `deleteMe` handlers and cleared `refreshToken` cookie                       |
| `src/modules/users/user.routes.ts`                      | Registered `POST /api/v1/users/me/delete/request-otp` and `POST /api/v1/users/me/delete`                          |
| `src/modules/users/user.service.ts`                     | Implemented `requestAccountDeletionOtp` and `deleteOwnAccount`, updated `toPublicUser`                            |
| `src/shared/middlewares/bot-interceptor.middleware.ts`  | Used `DELETED_AUTHOR_FULLNAME` for `"deleted"` post authors in bot OG previews                                    |
| `src/shared/utils/author-masking.ts`                    | Added `DELETED_AUTHOR_FULLNAME` and distinguished `"deleted"` from suspended/banned authors in `maskPublicAuthor` |

### Added Files (4)

| File Path                                                | Purpose                                                                            |
| :------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| `drizzle/0005_sad_frightful_four.sql`                    | Migration adding `'deleted'` enum value and `'account_deletion'` challenge purpose |
| `drizzle/meta/0005_snapshot.json`                        | Drizzle schema snapshot for migration 0005                                         |
| `src/modules/notification/templates/account-deletion.ts` | HTML/text templates for account deletion OTP and confirmation emails               |
| `src/modules/users/dtos/delete-account.dto.ts`           | Zod request schema (`deleteOwnAccountSchema`) for self-deletion                    |

## Verification

- [x] `npm run lint` passes with zero ESLint errors or warnings.
- [x] `npm run build` (`tsc && tsc-alias`) compiles cleanly with zero TypeScript errors.
- [x] Verified suspended account content remains visible in Posts, Articles, and Comments while returning `fullname: "Suspended User"`, `username: ""`, `profileImageUrl: null`, `isSuspended: true`, and `isFollowingByMe: false`.

---

## [2026-11-29] — Scheduled Publish In-App Notifications & Creator Studio Counts

### Added

#### 1. Real-Time In-App Notifications for Scheduled Publishing (No Email)

- **Domain Event & Schema Contract**:
  - Registered `content.scheduled_published` in `DOMAIN_EVENT_NAMES` (`src/modules/notification/domain/event-name.ts`).
  - Defined v1 Zod payload validation via `scheduledContentPublishedEventPayloadSchema` (`contentItemId`, `authorId`, `contentType`) in `src/modules/notification/events/event.schemas.ts` and registered it in `eventRegistry` (`src/modules/notification/events/event.registry.ts`).
- **In-App-Only Notification Policy**:
  - Added `scheduledContentPublishedPolicy` under the `content` category (`priority: "normal"`, `classification: "optional"`) in `src/modules/notification/domain/notification-policy.registry.ts`.
  - Enabled `in_app` (default on, user preference-controlled) and explicitly disabled `email` and `browser_push` so automated scheduled publishing delivers live inbox + Socket.IO alerts without sending transactional emails.
- **Notification Processor Handling**:
  - Implemented the `content.scheduled_published` handler in `NotificationProcessorService.buildNotification()` (`src/modules/notification/services/notification-processor.service.ts`).
  - Validates that the target `content_items` record still exists and belongs to `payload.authorId` before creating a `SCHEDULED_CONTENT_PUBLISHED` inbox record and queuing Socket.IO `realtime` delivery.
- **Transactional Outbox Emission**:
  - Updated `ScheduledContentPublisherService.publishDueBatch()` (`src/shared/workers/scheduled-content-publisher.service.ts`) to record a `content.scheduled_published` outbox event inside the same PostgreSQL transaction that transitions due scheduled Posts and Articles to `published`, guaranteeing atomic delivery with no duplicate or orphaned notifications.

#### 2. Creator Studio Aggregate Counts Endpoint

- **API Endpoint**: Added `GET /api/v1/users/me/studio-counts` (authenticated) in `src/modules/users/user.routes.ts` and `UserController.getMyStudioCounts` in `src/modules/users/user.controller.ts`.
- **Aggregate Query Service**: Added `UserService.getMyStudioCounts(userId)` (`src/modules/users/user.service.ts`) executing a single `GROUP BY status, content_type` query on `content_items` to return exact `draft`, `scheduled`, and `published` totals broken down by `all`, `article`, and `post`, independent of cursor pagination.
- **Type Contracts**: Added `StudioStatusTypeCounts` and `StudioContentCounts` interfaces in `src/modules/users/interface/user.interface.ts`.

### Changed

- **Nullable System Notification Actors**: Updated `InboxNotificationInput.actorUserId` in `src/modules/notification/services/notification-processor.service.ts` to accept `string | null` so system-initiated notifications (such as automated scheduled publishing) align with the nullable `notifications.actor_user_id` column instead of attributing the event to an external user.

### API Summary

| Method | Endpoint                         | Access                   | Description                                                                                                                    |
| :----- | :------------------------------- | :----------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/users/me/studio-counts` | Private (`authenticate`) | Returns exact Creator Studio counts grouped by status (`draft`, `scheduled`, `published`) and type (`all`, `article`, `post`). |

### Modified Files

- `src/modules/notification/domain/event-name.ts`
- `src/modules/notification/domain/notification-policy.registry.ts`
- `src/modules/notification/events/event.registry.ts`
- `src/modules/notification/events/event.schemas.ts`
- `src/modules/notification/services/notification-processor.service.ts`
- `src/modules/users/interface/user.interface.ts`
- `src/modules/users/user.controller.ts`
- `src/modules/users/user.routes.ts`
- `src/modules/users/user.service.ts`
- `src/shared/workers/scheduled-content-publisher.service.ts`

## Verification

- [x] `npm run lint` passes with zero ESLint errors or warnings.
- [x] `npm run build` (`tsc && tsc-alias`) compiles cleanly with zero TypeScript errors.
- [x] Verified suspended account content remains visible in Posts, Articles, and Comments while returning `fullname: "Suspended User"`, `username: ""`, `profileImageUrl: null`, `isSuspended: true`, and `isFollowingByMe: false`.

---

## [Unreleased] - 2026-12-01 (`feat/production`)

### Added

- **Managed TLS Support for Drizzle Migrations (`drizzle.config.ts`)**:
  - Added `DB_SSL_ENABLED`, `DB_SSL_CA` (supporting both raw PEM and Base64-encoded PEM certificates), and `DB_SSL_REJECT_UNAUTHORIZED` parsing to `drizzle.config.ts`.
  - Automatically parses `DATABASE_DIRECT_URL` into discrete connection fields (`host`, `port`, `user`, `password`, `database`, `ssl`) when TLS is enabled so managed PostgreSQL providers (e.g., Aiven) authenticate cleanly without `sslmode` query-string conflicts.
- **Fail-Closed Production Seed Guards (`src/scripts/seed/index.ts`, `scripts/seed.sh`)**:
  - Added an environment and hostname guard (`assertSafeLocalSeedEnvironment`) that immediately aborts seeding if `NODE_ENV=production` or if `DATABASE_URL` points to any non-local host (restricting execution strictly to `localhost`, `127.0.0.1`, `::1`, and Docker's `postgres` service).
  - Added an early shell-level `NODE_ENV=production` check in `scripts/seed.sh`.
- **Admin & Account Lifecycle Seed Modules**:
  - Created `src/scripts/seed/seed-lifecycle-data.ts` with 4 dedicated non-active accounts (`suspended` with pending appeal, time-bounded `suspended` with rejected appeal, `banned`, and self-`deleted`) and 4 lifecycle content fixtures (2 visible posts for dynamic author-masking tests and 2 admin-`removed` items for moderation restore tests).
  - Created `src/scripts/seed/admin.seed.ts` to seed `account_appeals` (`pending`, `approved`, `rejected`) and chronological `admin_audit_logs` covering user, content, report, and appeal actions.
- **Certificate & Secret Ignore Rules (`.gitignore`, `.dockerignore`)**:
  - Added `*.pem`, `*.key`, and `*.crt` to prevent managed TLS certificates (such as Aiven's `ca.pem`) from ever being committed to Git or copied into Docker build layers.

### Changed

- **Full 33-Table Local Development Seeding (`src/scripts/seed/`)**:
  - **`users.seed.ts`**: Seeds the 12 active demo accounts followed by the 4 lifecycle accounts with full moderation metadata (`statusReason`, `statusUpdatedAt`, `statusUpdatedBy`, `suspendedUntil`).
  - **`auth.seed.ts`**: Ensures non-active lifecycle accounts receive strictly revoked historical sessions and zero active refresh tokens; added `account_appeal` and `account_deletion` records so all 6 `auth_challenges` purposes are covered, plus `ACCOUNT_SUSPENDED` security events.
  - **`content.seed.ts`**: Integrated visible and admin-`removed` lifecycle Posts and Articles with moderation metadata (`moderationStatus`, `moderationReason`, `moderatedAt`, `moderatedBy`).
  - **`social.seed.ts`**: Scoped the `follows` graph to `active` accounts and restricted `content_mentions` extraction to `published` and `visible` content.
  - **`interactions.seed.ts`**: Added Markdown-formatted comments (inline code, fenced SQL blocks, bold text), level-2 nested replies, author-masking comment samples (`Suspended User` / `Deleted User`), full comment moderation metadata, and 7 triaged/open `content_reports` across all statuses and resolution actions.
  - **`counters.seed.ts`**: Excluded `moderationStatus = "removed"` items when aggregating user `totalPosts` and `totalReads`.
  - **`index.ts`**: Wired `seedAdminData`, removed unused stubs, and updated the summary output to report exact row counts across all 33 PostgreSQL tables alongside local demo credentials.

### Infrastructure & Verification

- **Aiven PostgreSQL Migration Completed**:
  - Verified and executed all Drizzle migrations (`0000`–`0005`) against the live Aiven PostgreSQL `writespace` database over TLS (`DOTENV_CONFIG_PATH=.env.production npm run db:migrate`), confirming all 33 tables are created and ready.
- **Render Deployment Readiness Audit**:
  - Verified `Dockerfile` (multi-stage build, `npm ci --omit=dev`, non-root `USER node`, `dist/server.js` entrypoint), `docker-compose.yml`, and `docker-compose.prod.yml`.
  - Verified `src/app.ts` (`trust proxy`, CORS credentials, `/health` and `/health/ready` probes), `src/server.ts` (`0.0.0.0` binding, ordered graceful `SIGTERM` shutdown), and `src/modules/auth/auth.controller.ts` (cross-site `httpOnly`, `secure: true`, `sameSite: "none"` production cookies).

## Verification

- [x] `npm run lint` passes with zero ESLint errors or warnings.
- [x] `npm run build` (`tsc && tsc-alias`) compiles cleanly with zero TypeScript errors.
- [x] Verified suspended account content remains visible in Posts, Articles, and Comments while returning `fullname: "Suspended User"`, `username: ""`, `profileImageUrl: null`, `isSuspended: true`, and `isFollowingByMe: false`.

---

## [Unreleased] - 2026-12-01

### Added

- **Multi-Origin CORS Support (`src/config/env.ts`, `src/app.ts`):** Introduced an optional comma-separated `CORS_ALLOWED_ORIGINS` environment variable and a deduplicated `ALLOWED_CORS_ORIGINS` allowlist that automatically includes `CLIENT_URL`, allowing both the main Writespace web app and the separate landing page to communicate with the API.
- **Production Environment Template (`.env.prod.example`):** Documented `CLIENT_URL`, `CORS_ALLOWED_ORIGINS`, `SERVER_URL`, `SHUTDOWN_TIMEOUT_MS`, and `TRUST_PROXY_HOPS` with clear role-based comments.

### Fixed

- **Cross-Origin Admin Exports (`src/app.ts`):** Exposed `Content-Disposition` and `X-Export-Row-Count` in CORS `exposedHeaders` so cross-origin CSV/JSON downloads from Netlify preserve their filenames and row counts.
- **Cross-Origin Static Assets (`src/app.ts`):** Configured Helmet's `crossOriginResourcePolicy` to `cross-origin` so assets served from the API origin are not blocked by browsers on the frontend domain.
- **Trailing-Slash & Origin Normalization (`src/config/env.ts`, `src/modules/notification/realtime/notification-socket.server.ts`):** Stripped trailing slashes from `CLIENT_URL` and `SERVER_URL` during env validation and normalized the Socket.IO CORS origin via `new URL(env.CLIENT_URL).origin`.

---

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- **Self Keep-Alive Worker (`src/shared/workers/keep-alive.worker.ts`)**: Added `KeepAliveWorker` to periodically send `GET` requests to the public `/health/live` endpoint, preventing idle spin-downs on PaaS free tiers (such as Render) while keeping scheduled background workers active.
  - Automatically skips execution for `localhost` and `127.0.0.1` URLs.
  - Uses `AbortController` with a 10-second request timeout and `.unref()` timers so it never blocks graceful shutdown.
  - Aborts any in-flight ping and awaits clean termination on `close()`.
- **Keep-Alive Environment Configuration (`src/config/env.ts`)**: Added Zod-validated environment variables:
  - `KEEP_ALIVE_ENABLED` (default: `false`) — toggles the worker on/off.
  - `KEEP_ALIVE_INTERVAL_MS` (default: `840000` / 14 minutes, min: `60000`) — controls ping frequency.
  - `KEEP_ALIVE_URL` (optional) — overrides the target URL; automatically derives `<SERVER_URL origin>/health/live` when omitted.

### Changed

- **Server Lifecycle (`src/server.ts`)**: Wired `keepAliveWorker` into the HTTP server startup (`server.listen` callback) and registered it at the front of the `workers` shutdown queue (`workers.unshift`) for graceful `SIGTERM`/`SIGINT` cleanup.

## Verification

- [x] `npm run lint` passes with zero ESLint errors or warnings.
- [x] `npm run build` (`tsc && tsc-alias`) compiles cleanly with zero TypeScript errors.

---

## Related

- [Writespace Engineering Documentation](README.md)
- [API Changelog](api/changelog.md)
- [ADR Index](decisions/README.md)
- [Known Limitations & v1 Deferred Roadmap](reference/limitations-and-roadmap.md)
