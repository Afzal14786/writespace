---
description: Incident runbook for diagnosing and resolving PostgreSQL pg.Pool exhaustion, FOR UPDATE lock contention, and connection timeouts.
---

# Database Connection Pool Exhaustion

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Diagnose and resolve PostgreSQL connection pool starvation (`DB_POOL_MAX=10`, `DB_CONNECTION_TIMEOUT_MS=10000`) and row-lock waits in Writespace.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Backend Execution Model](../../backend/overview.md) and [Transactional Services & Locking](../../backend/services.md).

## Overview

In Path A (`ADR-0009`), the entire `writespace-api` process shares one `pg.Pool` (`src/db/index.ts`) with `DB_POOL_MAX=10` and `DB_CONNECTION_TIMEOUT_MS=10000`. If all 10 connections are busy for more than 10 seconds—typically due to a long-running transaction, an `idle in transaction` session holding a `FOR UPDATE` lock, or a burst of `NOTIFICATION_WORKER_CONCURRENCY=10` jobs—new HTTP requests fail with `timeout exceeded when trying to connect`.

## 1. Triage queries

Run immediately on the OCI host:

### Inspect connection states and long-running queries

```bash
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT pid, state, wait_event_type, wait_event,
       now() - xact_start AS xact_age,
       now() - query_start AS query_age,
       left(query, 100) AS query
FROM pg_stat_activity
WHERE datname = current_database()
  AND pid <> pg_backend_pid()
ORDER BY xact_start ASC NULLS LAST;
"
```

### Find blocking PIDs if queries are waiting on row locks (`wait_event_type = 'Lock'`)

```bash
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT blocked.pid AS blocked_pid,
       blocking.pid AS blocking_pid,
       now() - blocking.xact_start AS blocking_xact_age,
       left(blocking.query, 80) AS blocking_query,
       left(blocked.query, 80) AS blocked_query
FROM pg_stat_activity blocked
JOIN LATERAL unnest(pg_blocking_pids(blocked.pid)) AS bp(pid) ON true
JOIN pg_stat_activity blocking ON blocking.pid = bp.pid;
"
```

## 2. Immediate mitigation

### Case A: A single `idle in transaction` or stuck query is blocking other connections

```bash
# Cancel the active query gracefully first
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "SELECT pg_cancel_backend(<BLOCKING_PID>);"

# If still stuck in 'idle in transaction', terminate the backend session
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "SELECT pg_terminate_backend(<BLOCKING_PID>);"
```

**Note:** `pool.on("error", ...)` in `src/db/index.ts` catches terminated client errors safely without crashing Node.js, and `pg.Pool` replaces the evicted connection automatically.

### Case B: Notification worker burst starving HTTP requests

**Symptom:** All 10 pool connections are `active` (`state = 'active'`) running `NotificationProcessorService` / `outbox_events` queries while HTTP requests wait for `pg.Pool`.

**Fix:**

1. Lower `NOTIFICATION_WORKER_CONCURRENCY` from `10` to `5` (and/or raise `DB_POOL_MAX` from `10` to `15–20`) in `.env.production`.
2. Recreate the API container:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d --no-deps api
```

### Case C: Single viral Post/Article experiencing heavy `FOR UPDATE` lock contention

**Symptom:** Multiple active queries blocked on `UPDATE content_items ...` or `SELECT ... FROM content_items WHERE id = '<uuid>' FOR UPDATE`.

- **Short-term mitigation:** Verify no slow external I/O or unindexed query is running inside the transaction; check `docker logs writespace-api` for slow-request Morgan timings.
- **Long-term fix:** Revisit counter batching per [suspicious link removed].

## Key decisions & rationale

**Why keep `DB_POOL_MAX` modest (`10–20`) on Path A?** PostgreSQL allocates per-backend memory for every open connection. Keeping `DB_POOL_MAX` small protects the ~4 GB PostgreSQL memory budget on the single ~12 GB VM (see [suspicious link removed]).

## Gotchas & edge cases

**Remember `DB_POOL_MIN <= DB_POOL_MAX`:** When editing `.env.production`, `src/config/env.ts` enforces `DB_POOL_MIN <= DB_POOL_MAX` and exits with code `1` on boot if violated.

## Related

- [Backup & Recovery](../backup-and-recovery.md)
- [Environments](../environments.md)
- [Release Process](../release-process.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
