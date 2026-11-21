---
description: Incident runbook for diagnosing and recovering a stalled outbox dispatcher, expired PROCESSING leases, or FAILED rows in outbox_events.
---

# Outbox Dispatcher Stalled or Lease Expired

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Diagnose why rows in `outbox_events` are accumulating in `PENDING`, stuck in `PROCESSING`, or failing into `FAILED`, and safely resume dispatching.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Background Jobs, Outbox & Queues](../../backend/background-jobs-and-queues.md) and [ADR-0003](../../decisions/ADR-0003-transactional-outbox-and-idempotency.md).

## Overview

`OutboxDispatcherWorker` (`src/modules/notification/workers/outbox-dispatcher.worker.ts`) polls `outbox_events` every `OUTBOX_DISPATCHER_POLL_INTERVAL_MS` (`1000ms`), claims up to `25` rows with a `60000ms` lease, pushes `{ eventId }` into BullMQ (`notification-events-queue` or `notification-delivery-events-queue`), and marks rows `PUBLISHED`. After `OUTBOX_DISPATCHER_MAX_ATTEMPTS` (`10`) dispatch failures, a row transitions to `status = 'FAILED'`.

## 1. Triage queries

Run on the OCI host:

```bash
# 1. Check status breakdown and oldest pending event
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT status, count(*), min(created_at) AS oldest_created, max(updated_at) AS latest_updated
FROM outbox_events
GROUP BY status
ORDER BY status;
"

# 2. Inspect FAILED or repeatedly failing rows (last_error is credential-redacted)
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT id, event_name, status, attempt_count, available_at, lease_expires_at, left(last_error, 120) AS last_error
FROM outbox_events
WHERE status IN ('FAILED', 'PROCESSING') OR attempt_count > 0
ORDER BY updated_at DESC
LIMIT 20;
"

# 3. Verify Redis connectivity and API dispatcher logs
docker exec writespace-redis-prod redis-cli ping
docker logs --since=30m writespace-api 2>&1 | grep -i "outbox" | tail -n 40
```

## 2. Diagnosis & remediation by failure mode

### Case A: `OUTBOX_PROCESSING_ENABLED` is false (or unset)

**Symptom:** API startup logs contain `"Durable notification event processing is disabled. New events will remain pending in PostgreSQL until the dispatcher is enabled."` Security events (`auth.security_alert`) pile up in `PENDING` with `attempt_count = 0`.

**Fix:**

1. Set `OUTBOX_PROCESSING_ENABLED=true` in `.env.production`.
2. Recreate the API container:

   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.prod.override.yml up -d --no-deps api
   ```

3. Confirm logs print `Outbox dispatcher worker started` and `PENDING` count drains to `0`.

### Case B: Redis unreachable or `OOM command not allowed`

**Symptom:** `outbox_events.last_error` shows `ECONNREFUSED`, `Connection is closed`, or `OOM command not allowed when used memory > 'maxmemory'`, and `attempt_count` is climbing toward `10`.

**Fix:**

1. Check Redis container health and memory (`docker logs --tail=50 writespace-redis-prod` and `redis-cli info memory`).
2. Restart Redis if down, or clear stale completed/failed BullMQ keys if Redis hit `maxmemory`.
3. Rows still in `PENDING` with `attempt_count < 10` will automatically dispatch once `available_at <= now()`.

### Case C: Rows stuck in `PROCESSING` with expired `lease_expires_at`

**Symptom:** `status = 'PROCESSING'` and `lease_expires_at < now()`.

**Expected behavior:** `OutboxRepository.claimBatch` (`src/modules/notification/repositories/outbox.repository.ts`) automatically reclaims `PROCESSING` rows whose `lease_expires_at <= now()` on the next poll cycle.

**If they are NOT being reclaimed:** Confirm `writespace-api` is running, check for database lock contention ([Database Connection Pool Exhaustion](db-pool-exhaustion.md)), and restart `writespace-api` if the polling loop exited unexpectedly.

### Case D: Replaying `FAILED` rows after root cause is fixed

Rows that exhausted `OUTBOX_DISPATCHER_MAX_ATTEMPTS` (`10`) stay in `status = 'FAILED'` permanently until manually requeued. Because downstream consumers (`processed_events` and `notification_deliveries.idempotency_key`) are idempotent ([ADR-0003](../../decisions/ADR-0003-transactional-outbox-and-idempotency.md)), resetting `FAILED` rows to `PENDING` is safe once the underlying Redis or queue issue is resolved:

```bash
# Inspect exact FAILED rows before resetting
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT id, event_name, created_at, attempt_count, last_error
FROM outbox_events
WHERE status = 'FAILED'
ORDER BY created_at ASC;
"

# Reset FAILED rows back to PENDING (adjust WHERE clause if targeting specific IDs)
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
UPDATE outbox_events
SET status = 'PENDING',
    attempt_count = 0,
    available_at = now(),
    failed_at = NULL,
    locked_at = NULL,
    locked_by = NULL,
    lease_expires_at = NULL,
    last_error = NULL,
    updated_at = now()
WHERE status = 'FAILED';
"
```

If any of the recovered `FAILED` rows were `notification.delivery.requested` events, also clear `reconciliation_last_error = NULL` on the matching `notification_deliveries` rows if they were flagged as `outbox_event_failed` (see [Notification Delivery Reconciliation & Unknown Outcomes](delivery-reconciliation.md)).

## Key decisions & rationale

**Why not auto-retry `FAILED` outbox rows indefinitely?** Capping attempts at `10` (`OUTBOX_DISPATCHER_MAX_ATTEMPTS`) prevents a malformed or permanently unroutable event name from burning CPU and log storage forever in a tight polling loop.

## Gotchas & edge cases

- **Check `event_name` before replaying `FAILED` rows:** If `last_error` indicates an unrecognized `event_name` (missing from `eventRegistry` or unknown routing target in `OutboxDispatcherService.resolveQueue`), replaying the row will fail again until the matching code release is deployed.

## Related

- [Notification Delivery Reconciliation & Unknown Outcomes](delivery-reconciliation.md)
- [Database Connection Pool Exhaustion](db-pool-exhaustion.md)
- [Background Jobs, Outbox & Queues](../../backend/background-jobs-and-queues.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
