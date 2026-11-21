---
description: Semantic versioning, Git tagging, pre-release checks, deployment execution, and rollback procedures for Writespace v1 (Path A).
---

# Release & Rollback Process

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Provide exact, command-first checklists for cutting a release, deploying it on Path A, and rolling back if a release regresses.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Build & Manual Deployment Workflow](ci-cd.md) and [Backup, Recovery & Outbox Replay](backup-and-recovery.md).

## Overview

Releases follow Semantic Versioning (`vMAJOR.MINOR.PATCH`, starting from `v1.0.0` in `package.json`). Every production deploy on the single OCI Ampere A1 VM is preceded by a `pg_dump` snapshot and validated against `GET /health` and container logs.

## 1. Cutting a release (local workstation)

```bash
# 1. Verify clean working tree and passing checks
git status
npm run lint
npm run build

# 2. Bump version in package.json (if releasing a new version) and tag commit
git tag -a v1.0.1 -m "Release v1.0.1"
git push origin main --tags

# 3. Build multi-arch image for Ampere A1 (linux/arm64) if using a registry
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  --target production \
  -t <registry>/writespace-api:v1.0.1 \
  --push .
```

## 2. Executing the release (OCI host)

1. **Snapshot PostgreSQL first:** Run `pg_dump -Fc` to `/var/backups/writespace/` before touching containers or schema.

2. **Inspect pending migrations:** Check `git log <old-tag>..v1.0.1 -- drizzle/` to see if new SQL migrations exist.

3. **Run Drizzle migrations (if `drizzle/` changed):** Apply migrations against `DATABASE_DIRECT_URL` before starting the new `api` container. (Note the `drizzle-kit` devDependencies gotcha in [Build & Manual Deployment Workflow](ci-cd.md).)

4. **Update and start the `api` container:**

   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d --no-deps api
   ```

5. **Post-deploy verification:**

   ```bash
   curl -fsS http://127.0.0.1:8000/health
   docker ps --filter name=writespace-api
   docker logs --tail=100 writespace-api
   ```

   Confirm logs show:
   - `PostgreSQL connected successfully`
   - `Redis connected successfully`
   - `Outbox dispatcher worker started` (when `OUTBOX_PROCESSING_ENABLED=true`)
   - `Server is running on port 8000`

## 3. Rollback procedure

### Case A: Code-only regression (no breaking DB migration)

```bash
# Roll back to previous Git tag / image tag and recreate only the api container
git checkout <previous-tag>
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml build api
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d --no-deps api

# Verify health
curl -fsS http://127.0.0.1:8000/health
```

### Case B: Regression involving an incompatible DB migration

Because Drizzle Kit does not auto-generate down scripts:

```bash
# 1. Stop API container (graceful shutdown waits up to stop_grace_period: 30s)
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml stop api

# 2. Restore the pre-deploy pg_dump snapshot (see backup-and-recovery.md)
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml \
  exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists \
  < /var/backups/writespace/pre-deploy-<timestamp>.dump

# 3. Checkout previous Git tag and restart api
git checkout <previous-tag>
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d --no-deps api
```

## Key decisions & rationale

**Why keep `postgres` and `redis` running during code-only releases (`--no-deps api`)?** Restarting only the `api` container minimizes downtime to a few seconds and avoids unnecessary PostgreSQL cache warm-up and Redis AOF reload cycles.

## Gotchas & edge cases

- **In-flight graceful shutdown window (30s):** `docker-compose.prod.yml` sets `stop_grace_period: 30s`. During a deploy, Docker sends `SIGTERM` to `writespace-api`, allowing `gracefulShutdown` (`src/server.ts`) 30 seconds to stop polling workers and drain active BullMQ jobs before `SIGKILL`.

- **Single-VM maintenance downtime:** Recreating the single `writespace-api` container causes a brief (~3–10 second) interruption in HTTP requests and disconnects active Socket.IO clients (which automatically reconnect and sync on `notification.connection.ready`).

## Related

- [Build & Manual Deployment Workflow](ci-cd.md)
- [Backup, Recovery & Outbox Replay](backup-and-recovery.md)
- [Environments (Local vs. OCI Single-VM)](environments.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
