---
description: Step-by-step first-deploy runbook and pre-deploy checklist for launching Writespace v1 on a single Oracle Cloud Always Free Ampere A1 VM (Path A).
---

# First Deploy on OCI Ampere A1 (Path A)

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Execute the initial production provisioning, dual-firewall configuration, TLS reverse proxy setup, database migration, and controlled activation of `OUTBOX_PROCESSING_ENABLED` on OCI Ampere A1.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Deployment Topology (Path A)](../../architecture/deployment-topology.md), [Environments](../environments.md), and [Secrets & Credential Hashing](../../security/secrets-management.md).

## Overview

This runbook covers bringing Writespace v1 live on a single Oracle Cloud Infrastructure (OCI) Always Free Ampere A1 (`linux/arm64`) VM (~12 GB RAM). Complete every item in the pre-deploy checklist before exposing Nginx on ports `80`/`443`.

## Pre-deploy checklist (seeded from Path A TODOs)

- [ ] **Verify OCI Always Free terms & provision Ampere A1 VM:** Confirm current shape and egress allowances on the official [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) page. Provision one ARM64 Ampere A1 VM (~12 GB RAM). _Note:_ "Out of host capacity" errors are normal on A1 in popular regions — retry periodically or try a different Availability Domain.
- [ ] **`TODO(ops):` Confirm Ubuntu ARM64 image:** Record the exact Ubuntu LTS ARM64 image version before provisioning.
- [ ] **`TODO(ops):` Open dual-layer firewalls for TCP `80` and `443`:** Allow `80`/`443` in **both** the OCI VCN Security List/NSG **and** the VM's host `iptables`/`firewalld`.
- [ ] **`TODO(ops):` Confirm DNS & configure Nginx + TLS:** Point your domain A/AAAA records at the OCI public IP (`TODO(ops): confirm registrar / Cloudflare`) and configure host Nginx + Let's Encrypt (`certbot`) proxying to `http://127.0.0.1:8000` (with WebSocket upgrade headers on `/socket.io/`).
- [ ] **`TODO(ops):` Add Path A `postgres` and `redis` services to production Compose (`[PROPOSED — not in current source]`):** Create `docker-compose.prod.override.yml` with internal-only `postgres:18-alpine` and `redis:7-alpine` (**zero published host `ports:`**) and explicit `mem_limit` budgets totaling within ~12 GB.
- [ ] **`TODO(ops):` Configure Docker log rotation:** Cap Docker `json-file` logs in `/etc/docker/daemon.json` (`max-size: "10m"`, `max-file: "5"`).
- [ ] **`TODO(ops):` Build ARM64 / multi-arch API image:** Build with `docker buildx build --platform linux/amd64,linux/arm64` (or build natively on the A1 host) to prevent `exec format error`.
- [ ] **`TODO(ops):` Populate `.env.production` (`chmod 600`):** Generate fresh 256-bit secrets (`openssl rand -hex 32`), set `TRUST_PROXY_HOPS=1`, and leave `OUTBOX_PROCESSING_ENABLED=false` until after migrations succeed.
- [ ] **`TODO(ops):` Decide migration runner strategy:** `drizzle-kit` is in `devDependencies` (`package.json`) and excluded from the `production` Docker stage (`npm ci --omit=dev`). Choose between running migrations from the `builder` stage or moving `drizzle-kit` to `dependencies`.
- [ ] **`TODO(ops):` Configure nightly `pg_dump` backups & offsite target:** Install `/usr/local/bin/writespace-pg-backup.sh`, choose retention window + offsite bucket, and verify a test `pg_restore`.

## Step-by-step first deploy procedure

{% stepper %}
{% step %}

### Provision VM, install Docker & configure log rotation

SSH into the freshly provisioned Ubuntu ARM64 Ampere A1 VM, install Docker Engine + Compose V2, and enable Docker log rotation:

```bash
# Verify ARM64 architecture
uname -m
# Expected: aarch64

# Configure Docker json-file log limits before starting containers
sudo tee /etc/docker/daemon.json > /dev/null <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "5"
  }
}
EOF
sudo systemctl restart docker
```

{% endstep %}

{% step %}

### Open BOTH OCI and host firewall layers (TCP 80 & 443)

In the OCI Console (Networking → VCN → Security List or NSG), add ingress rules for `0.0.0.0/0` on destination TCP ports `80` and `443`.

On the VM host OS, open `80` and `443` in `iptables` ahead of Oracle's default REJECT rule:

```bash
sudo iptables -L INPUT -n --line-numbers
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

{% endstep %}

{% step %}

### Prepare repository, Compose override & `.env.production`

Clone the repository, add `docker-compose.prod.override.yml` (see [Deployment Topology (Path A)](../../architecture/deployment-topology.md)), and create `.env.production` with `chmod 600`:

```bash
git clone https://github.com/Afzal14786/writespace.git /opt/writespace
cd /opt/writespace
cp .env.example .env.production
chmod 600 .env.production
```

Edit `.env.production` and verify these critical production values:

- `NODE_ENV=production` and `PORT=8000`
- `TRUST_PROXY_HOPS=1`
- `CLIENT_URL=https://<frontend-domain>` and `SERVER_URL=https://<api-domain>/api/v1`
- `DATABASE_URL=postgresql://<user>:<strong-pass>@postgres:5432/writespace`
- `DATABASE_DIRECT_URL=postgresql://<user>:<strong-pass>@postgres:5432/writespace`
- `REDIS_URL=redis://redis:6379` (plus `REDIS_PASSWORD` if `--requirepass` is enabled)
- Fresh `openssl rand -hex 32` values for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `AUTH_CHALLENGE_SECRET`
- Real production Cloudinary, SMTP, and (optional) Google/GitHub OAuth credentials
- `OUTBOX_PROCESSING_ENABLED=false` initially until Step 4 completes

Optional tuning: `NOTIFICATION_WORKER_CONCURRENCY=5` (leaves 5 connections of `DB_POOL_MAX=10` free for HTTP traffic).
{% endstep %}

{% step %}

### Start PostgreSQL & Redis, then apply Drizzle migrations

Start only `postgres` and `redis` first and confirm neither publishes host ports:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d postgres redis
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml ps
# Confirm PORTS column shows 5432/tcp and 6379/tcp ONLY (no 0.0.0.0: or 127.0.0.1: host bindings)
```

Apply `drizzle/0000_initial_schema.sql` using a container that includes `drizzle-kit` (for example, building the `builder` stage or running `drizzle-kit migrate` on the internal Docker network with `.env.production`):

```bash
# Example using the Dockerfile builder stage (which includes devDependencies / drizzle-kit)
docker build --target builder -t writespace-migrator:tmp .
docker run --rm --network writespace_default --env-file .env.production writespace-migrator:tmp npm run db:migrate
docker rmi writespace-migrator:tmp
```

Verify all 28 tables and `drizzle.__drizzle_migrations` exist:

```bash
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT count(*) AS public_tables FROM information_schema.tables WHERE table_schema = 'public';
SELECT * FROM drizzle.__drizzle_migrations;
"
```

{% endstep %}

{% step %}

### Enable `OUTBOX_PROCESSING_ENABLED=true` and launch `writespace-api`

{% hint style="danger" %}
**CRITICAL — Set `OUTBOX_PROCESSING_ENABLED=true` AFTER migrations are applied:** `OUTBOX_PROCESSING_ENABLED` defaults to `false` in `src/config/env.ts` and is not yet listed in `.env.example`. If you start `writespace-api` without explicitly setting `OUTBOX_PROCESSING_ENABLED=true` in `.env.production`, the server will boot cleanly while silently running with no outbox dispatcher or notification workers, and interaction services will skip writing notification events.
{% endhint %}

Update `.env.production` to set `OUTBOX_PROCESSING_ENABLED=true`, then build (or pull) the ARM64 production image and start `api`:

```bash
# Native ARM64 build on the A1 host (or pull multi-arch image built via docker buildx)
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml build api
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d api

# Verify local health and startup logs
curl -fsS http://127.0.0.1:8000/health
docker logs --tail=60 writespace-api
```

Confirm logs show `Outbox dispatcher worker started`, `Notification reconciliation worker started`, and `Server is running on port 8000`.
{% endstep %}

{% step %}

### Configure Host Nginx, TLS (certbot) & nightly backups

Install `nginx` and `certbot` (`python3-certbot-nginx`), configure the reverse proxy to `http://127.0.0.1:8000` with `/socket.io/` WebSocket upgrade headers (see [Environments (Local vs. OCI Single-VM)](../environments.md)), and run `sudo certbot --nginx -d <api-domain>`.

Test external HTTPS from outside the VM:

```bash
curl -fsS https://<api-domain>/health
```

Install the nightly `pg_dump` backup script and verify a test `pg_restore` per [Backup, Recovery & Outbox Replay](../backup-and-recovery.md).
{% endstep %}
{% endstepper %}

## Key decisions & rationale

**Why keep `OUTBOX_PROCESSING_ENABLED=false` during Step 3 and flip it to `true` in Step 5?** Booting the API with `OUTBOX_PROCESSING_ENABLED=true` before `0000_initial_schema.sql` is applied causes `outboxDispatcherWorker` and `notificationReconciliationWorker` to fail immediately with `relation "outbox_events" does not exist`. Applying migrations first and enabling the flag immediately afterward guarantees a clean startup.

## Gotchas & edge cases

- **OCI "Out of host capacity" on Ampere A1:** This is a known OCI Free Tier capacity constraint, not a misconfiguration. Switch Availability Domains within your home region or retry provisioning later.

- **Nginx `client_max_body_size` default (`1m`):** Nginx defaults to 1 MB max upload size, which rejects valid 5 MB Post/Article image uploads (`MAX_FILE_SIZE_MB=5`) with `413 Request Entity Too Large` before they ever reach Multer. Set `client_max_body_size 30m;` in your Nginx `server` block.

## Related

- [Environments (Local vs. OCI Single-VM)](../environments.md)
- [Build & Manual Deployment Workflow](../ci-cd.md)
- [Release & Rollback Process](../release-process.md)
- [Backup, Recovery & Outbox Replay](../backup-and-recovery.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
