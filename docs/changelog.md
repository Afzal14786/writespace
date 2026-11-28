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

## Verification

- [x] `npm run lint` passes with zero ESLint errors or warnings.
- [x] `npm run build` (`tsc && tsc-alias`) compiles cleanly with zero TypeScript errors.
- [x] Verified suspended account content remains visible in Posts, Articles, and Comments while returning `fullname: "Suspended User"`, `username: ""`, `profileImageUrl: null`, `isSuspended: true`, and `isFollowingByMe: false`.

## Related

- [Writespace Engineering Documentation](README.md)
- [API Changelog](api/changelog.md)
- [ADR Index](decisions/README.md)
- [Known Limitations & v1 Deferred Roadmap](reference/limitations-and-roadmap.md)
