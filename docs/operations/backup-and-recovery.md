---
description: PostgreSQL nightly pg_dump backup script, restore verification procedure, Redis AOF persistence rationale, and outbox/delivery replay behavior for Path A.
---

# Backup, Recovery & Outbox Replay

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Specify the mandatory self-managed backup, restore-testing, Redis persistence, and outbox recovery procedures for Path A.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Environments (Local vs. OCI Single-VM)](environments.md) and [Background Jobs, Outbox & Queues](../backend/background-jobs-and-queues.md).

## Overview

Because Path A runs PostgreSQL and Redis inside Docker containers on a single OCI VM rather than managed cloud services, **backups and disaster recovery are entirely our responsibility**. PostgreSQL is the durable source of truth (including `outbox_events` and `notification_deliveries`); Redis persistence (AOF) reduces disruption for ephemeral queues and challenges.

## 1. Nightly PostgreSQL `pg_dump` backup (`[PROPOSED — not in current source]`)

Configure a host `cron` job or `systemd` timer to dump the `writespace` database in PostgreSQL custom compressed format (`-Fc`) to a dedicated host directory (e.g., `/var/backups/writespace/`):

```bash
#!/usr/bin/env bash
# /usr/local/bin/writespace-pg-backup.sh [PROPOSED]
set -euo pipefail

BACKUP_DIR="/var/backups/writespace"
RETENTION_DAYS=14 # TODO(ops): choose final retention window before first deploy
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="${BACKUP_DIR}/writespace-${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

docker exec writespace-postgres-prod \
  pg_dump -U writespace -Fc writespace > "${DUMP_FILE}"

# Verify archive integrity immediately after dump
pg_restore --list "${DUMP_FILE}" > /dev/null

# Prune local backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "writespace-*.dump" -mtime "+${RETENTION_DAYS}" -delete
```

Example nightly cron entry (`02:15 UTC daily`):

```cron
15 2 * * * /usr/local/bin/writespace-pg-backup.sh >> /var/log/writespace-backup.log 2>&1
```

`TODO(ops): decide before first deploy:`

- Final local retention window (e.g., 14 or 30 days).
- Offsite copy target (e.g., OCI Object Storage Always Free bucket or Cloudflare R2 via `rclone` / `oci os object put`), because local host dumps are lost if the VM's boot/block volume fails.

## 2. Tested PostgreSQL restore procedure

A backup is untrusted until restored. Test restoration into a scratch database before launch and quarterly thereafter:

```bash
# 1. Create a temporary verification database inside the Postgres container
docker exec -it writespace-postgres-prod \
  psql -U writespace -d postgres -c "CREATE DATABASE writespace_restore_test;"

# 2. Restore the latest custom-format dump
docker exec -i writespace-postgres-prod \
  pg_restore -U writespace -d writespace_restore_test --no-owner --no-acl \
  < /var/backups/writespace/writespace-<timestamp>.dump

# 3. Verify schema and row counts (28 public tables + drizzle.__drizzle_migrations)
docker exec -it writespace-postgres-prod \
  psql -U writespace -d writespace_restore_test -c "
SELECT count(*) AS public_tables FROM information_schema.tables WHERE table_schema = 'public';
SELECT count(*) AS users FROM users;
SELECT count(*) AS content_items FROM content_items;
SELECT count(*) AS migrations FROM drizzle.__drizzle_migrations;
"

# 4. Drop the temporary verification database
docker exec -it writespace-postgres-prod \
  psql -U writespace -d postgres -c "DROP DATABASE writespace_restore_test;"
```

### Full production database restore (disaster recovery)

```bash
# 1. Stop API container first to close active pool connections
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml stop api

# 2. Restore over the production database
docker exec -i writespace-postgres-prod \
  pg_restore -U writespace -d writespace --clean --if-exists --no-owner --no-acl \
  < /var/backups/writespace/writespace-<timestamp>.dump

# 3. Restart API container and verify /health
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml start api
curl -fsS http://127.0.0.1:8000/health
```

## 3. Redis persistence mode (AOF vs. RDB)

`docker-compose.yml` configures Redis 7 with `--appendonly yes` (Append-Only File persistence, default `appendfsync everysec`), and Path A production retains the same mode:

| Persistence Mode                     | Behavior                                                            | Rationale for Writespace                                                                                                                                                               |
| :----------------------------------- | :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AOF (`--appendonly yes`, chosen)** | Appends every write command to the AOF log and fsyncs every second. | Limits potential loss of queued `email-queue` / `media-cleanup` BullMQ jobs and 10-minute registration OTPs (`auth:register:*`) to at most ~1 second on an unexpected container crash. |
| **RDB snapshots only (rejected)**    | Periodic point-in-time dumps (e.g., every 5–15 minutes).            | Risks losing minutes of queued transactional emails and Cloudinary cleanup jobs after a host reboot.                                                                                   |

## 4. Outbox & delivery replay after a Redis wipe or DB restore

**If Redis data is lost completely:** Do not panic about durable notifications. Start Redis cleanly, and `writespace-api` will recover automatically:

1. `outboxDispatcherWorker` (`src/modules/notification/workers/outbox-dispatcher.worker.ts`) dispatches all `PENDING` rows in `outbox_events`.
2. `notificationReconciliationWorker` (`src/modules/notification/services/notification-reconciliation.service.ts`) detects `queued` and `retryable_failed` rows in `notification_deliveries` whose BullMQ job is missing and recreates them within 15–45 seconds.
3. Only ephemeral Redis-only state is lost (active registration OTPs, 5-minute OAuth states, rate-limit counters, and unconsumed `email-queue` / `media-cleanup` jobs).

**If PostgreSQL is restored from an older backup:** Inspect `outbox_events` and `notification_deliveries` before restarting `writespace-api` with `OUTBOX_PROCESSING_ENABLED=true`. If restoring a snapshot from hours ago, expire stale `PENDING` outbox rows if you do not want old notifications re-emitted.

## Key decisions & rationale

**Why use PostgreSQL custom format (`pg_dump -Fc`) instead of plain SQL?** Custom format is compressed by default, supports parallel or selective table restore via `pg_restore`, and allows non-destructive archive validation (`pg_restore --list`) immediately after every backup.

## Gotchas & edge cases

- **`docker exec -T` vs `-it` in cron:** Cron jobs have no TTY; always omit `-t` (`docker exec` without `-it`) inside backup scripts, otherwise `pg_dump` exits with `the input device is not a TTY`.
- **Cloudinary media is stored externally:** `pg_dump` backs up image URLs and `public_id` references in `users`, `post_media`, and `articles`, not the binary image files stored on Cloudinary.

## Related

- [Release & Rollback Process](release-process.md)
- [Outbox Dispatcher Stalled or Lease Expired](runbooks/outbox-stalled.md)
- [Notification Delivery Reconciliation & Unknown Outcomes](runbooks/delivery-reconciliation.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
