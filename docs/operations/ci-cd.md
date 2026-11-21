---
description: Manual build, multi-arch ARM64 Docker image creation, and SSH deployment workflow for Writespace v1 (Path A).
---

# Build & Manual Deployment Workflow

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Document the exact local verification, multi-arch `docker buildx` build commands, and manual SSH deployment workflow used for v1 Path A.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Environments (Local vs. OCI Single-VM)](environments.md).

## Overview

Writespace v1 has **no automated CI/CD deploy pipeline** (explicitly deferred to [Known Limitations & v1 Deferred Roadmap](../reference/limitations-and-roadmap.md)). Deployments are performed manually via Git, `docker buildx` (or native ARM64 build on the OCI Ampere A1 host), and SSH + `docker compose`.

## Manual build & deploy pipeline

**Diagram: Multi-Arch Buildx & Manual SSH Release Workflow (Path A)**

```mermaid
flowchart LR
  Local["Local Dev Check (npm run lint & build)"]
  Build["Multi-Arch Build (docker buildx --platform linux/amd64,linux/arm64)"]
  SSH["SSH to OCI Ampere A1 VM"]
  Backup["Pre-Deploy pg_dump Snapshot"]
  Migrate["Run Drizzle Migrations (npm run db:migrate)"]
  Up["docker compose -f docker-compose.prod.yml up -d"]
  Verify["Verify GET /health & docker logs"]

  Local --> Build --> SSH --> Backup --> Migrate --> Up --> Verify
```

## 1. Local quality gate (before tagging or deploying)

Run from the repository root:

```bash
npm run lint
npm run build
npm audit --omit=dev --audit-level=moderate
```

`npm run build` executes `tsc && tsc-alias` (`package.json`), verifying TypeScript types and rewriting `@modules/*`, `@config/*`, `@shared/*`, and `@db/*` imports in `dist/`.

## 2. Building the production Docker image for Ampere A1 (`linux/arm64`)

Oracle Cloud Ampere A1 instances use `linux/arm64`. Official `postgres:18-alpine`, `redis:7-alpine`, and `node:24-bookworm-slim` images are multi-arch, but building `writespace-api:production` on an `x86_64` laptop without targeting `linux/arm64` will fail on A1 with `exec format error`.

Choose **Option A** (multi-arch push to a container registry from your workstation) or **Option B** (native ARM64 build directly on the A1 VM):

### Option A: Multi-arch build via `docker buildx` (recommended when using a registry)

```bash
# Ensure a multi-arch buildx builder is active
docker buildx create --name writespace-builder --use || docker buildx use writespace-builder

# Build and push multi-arch production image (linux/amd64 + linux/arm64)
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  --target production \
  -t <registry>/writespace-api:<git-tag> \
  -t <registry>/writespace-api:latest \
  --push .
```

`TODO(ops): decide before first deploy whether to push images to a registry (GHCR / Docker Hub / OCIR) or build natively on the OCI A1 VM via git pull.`

### Option B: Native ARM64 build directly on the OCI A1 VM

```bash
# On the OCI Ampere A1 host (already linux/arm64)
git pull origin main
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml build api
```

## 3. Manual SSH deploy sequence

```bash
# 1. Take pre-deploy DB backup (see backup-and-recovery.md)
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml \
  exec -T postgres pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" \
  > "/var/backups/writespace/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ).dump"

# 2. Apply pending Drizzle SQL migrations (uses DATABASE_DIRECT_URL)
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml \
  run --rm --no-deps api npm run db:migrate

# 3. Recreate API container with updated image
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d api

# 4. Verify healthcheck and boot logs
curl -fsS http://127.0.0.1:8000/health
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml logs --tail=50 api
```

## Key decisions & rationale

**Why skip automated CI/CD in v1?** With a single developer deploying to one Always Free VM, manual SSH + Compose keeps deployment transparent and avoids maintaining registry secrets and runner SSH keys before the service is live.

## Gotchas & edge cases

- **`drizzle-kit` is in `devDependencies` (`package.json`):** The `production` stage of `Dockerfile` runs `npm ci --omit=dev`, so `drizzle-kit` is **not installed inside the production container image**! Running `docker compose ... run --rm api npm run db:migrate` against the production image will fail with `drizzle-kit: not found`. Either run migrations using a one-off builder stage image, install `drizzle-kit` temporarily via `npx drizzle-kit migrate` on the host/container with `DATABASE_DIRECT_URL`, or move `drizzle-kit` into `dependencies` before first deploy (`> TODO(ops): decide migration runner image strategy before first deploy`).

## Related

- [Release & Rollback Process](release-process.md)
- [First Deploy on OCI Ampere A1 (Path A)](runbooks/first-deploy.md)
- [Backup, Recovery & Outbox Replay](backup-and-recovery.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
