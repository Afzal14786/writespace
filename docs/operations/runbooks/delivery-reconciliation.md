---
description: Incident runbook for investigating and resolving unknown, dead_lettered, or reconciliation-exhausted notification_deliveries rows.
---

# Notification Delivery Reconciliation & Unknown Outcomes

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Diagnose and resolve `notification_deliveries` rows parked in `unknown`, `dead_lettered`, `permanent_failed`, or `reconciliation_attempt_count >= 5`.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [ADR-0005: Dual-Lease Notification Delivery & Queue Reconciliation](../../decisions/ADR-0005-dual-lease-delivery-reconciliation.md) and [Background Jobs, Outbox & Queues](../../backend/background-jobs-and-queues.md).

## Overview

By design (`ADR-0005`), Writespace refuses to blindly retry deliveries whose external side effect is uncertain (`status = 'unknown'`), deliveries that exhausted external attempts (`status = 'dead_lettered'`), or deliveries whose queue repair hit `NOTIFICATION_RECONCILIATION_MAX_ATTEMPTS` (`5`). This runbook explains how to inspect attempt diagnostics and decide whether manual replay is safe.

## 1. Triage queries

### Summary of non-healthy deliveries

```bash
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT channel, status, last_error_code, reconciliation_last_error, count(*)
FROM notification_deliveries
WHERE status IN ('unknown', 'dead_lettered', 'permanent_failed', 'retryable_failed')
   OR reconciliation_attempt_count >= 5
   OR reconciliation_last_error IS NOT NULL
GROUP BY channel, status, last_error_code, reconciliation_last_error
ORDER BY count(*) DESC;
"
```

### Inspect specific deliveries and their attempt history

```bash
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT d.id AS delivery_id, d.channel, d.status, d.attempt_count, d.reconciliation_attempt_count,
       d.last_error_code, d.reconciliation_last_error,
       a.attempt_number, a.outcome, a.error_code AS attempt_error, a.provider_response_code, a.latency_ms
FROM notification_deliveries d
LEFT JOIN notification_delivery_attempts a ON a.delivery_id = d.id
WHERE d.status IN ('unknown', 'dead_lettered')
   OR d.reconciliation_attempt_count >= 5
ORDER BY d.updated_at DESC, a.attempt_number DESC
LIMIT 30;
"
```

## 2. Diagnosis & safe remediation by status

### Case A: `status = 'unknown'` (`worker_lease_expired`, `smtp_outcome_unknown`, or `delivery_handler_unexpected_error`)

{% hint style="danger" %}
**NEVER blindly reset `channel = 'email'` deliveries from `unknown` to `queued`:** An `unknown` status means either the worker lease expired while external I/O was in flight or an SMTP socket dropped after `DATA` started (`src/modules/notification/handlers/notification-email.handler.ts`). The email may have already been accepted by the SMTP relay.
{% endhint %}

- **For `channel = 'email'`:** Check your SMTP provider's sent/activity logs for the recipient and timestamp (`notification_delivery_attempts.started_at`).
  - If the provider already accepted/sent the email: leave the row as `unknown` (or mark `accepted` with the provider message ID if auditing requires it).
  - If the provider confirms the message was never received: replay safely using the SQL in [Case C](#case-c-replaying-confirmed-unsent-dead_lettered-or-unknown-deliveries) below.
- **For `channel = 'realtime'`:** Realtime Socket.IO pushes are best-effort because clients always sync from PostgreSQL on `notification.connection.ready` (`GET /api/v1/notifications`). You generally do not need to replay stale `unknown` realtime deliveries; focus on why the worker crashed or stalled (`docker logs writespace-api`).

### Case B: `reconciliation_last_error = 'outbox_event_failed'`

**Cause:** `NotificationReconciliationService.reconcile` (`src/modules/notification/services/notification-reconciliation.service.ts`) found a `queued` or `retryable_failed` delivery whose matching `notification.delivery.requested` event in `outbox_events` reached `status = 'FAILED'`.

**Fix:**

1. Resolve the underlying Redis/BullMQ issue and replay the `FAILED` `outbox_events` row using [Outbox Dispatcher Stalled or Lease Expired](./outbox-stalled.md).
2. Clear `reconciliation_last_error` on the delivery row so reconciliation tracks it normally:

```bash
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
UPDATE notification_deliveries
SET reconciliation_last_error = NULL,
    next_reconciliation_at = now(),
    updated_at = now()
WHERE reconciliation_last_error = 'outbox_event_failed'
  AND status IN ('queued', 'retryable_failed');
"
```

### Case C: Replaying confirmed-unsent `dead_lettered` or `unknown` deliveries

Only after confirming the root cause (e.g., temporary SMTP outage fixed) and verifying an `unknown` email was not already sent:

```bash
# Replay a specific delivery UUID by resetting it to 'queued' and resetting reconciliation counters.
# Note: CHECK constraint notification_deliveries_lease_state_check requires locked_* columns
# to be NULL when status <> 'processing'.
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
UPDATE notification_deliveries
SET status = 'queued',
    attempt_count = 0,
    next_attempt_at = now(),
    locked_at = NULL,
    locked_by = NULL,
    lease_expires_at = NULL,
    reconciliation_attempt_count = 0,
    next_reconciliation_at = now(),
    reconciliation_locked_at = NULL,
    reconciliation_locked_by = NULL,
    reconciliation_lease_expires_at = NULL,
    reconciliation_last_error = NULL,
    last_error_code = NULL,
    updated_at = now()
WHERE id = '<DELIVERY_UUID>';
"
```

On the next 15-second cycle (`NOTIFICATION_RECONCILIATION_INTERVAL_MS`), `notificationReconciliationWorker` will detect the `queued` delivery, remove any old completed/failed BullMQ job if present, and enqueue a fresh job onto `notification-delivery-events-queue`.

### Case D: `reconciliation_attempt_count >= 5`

**Cause:** The delivery remained in `queued` or `retryable_failed` across 5 queue-repair attempts (`NOTIFICATION_RECONCILIATION_MAX_ATTEMPTS`), usually because `notificationDeliveryEventsWorker` is failing repeatedly or Redis is evicting jobs.

**Fix:** Check `docker logs writespace-api` for `notificationDeliveryEventsWorker` errors and verify Redis `maxmemory-policy` is `noeviction` (`redis-cli config get maxmemory-policy`). Once fixed, reset `reconciliation_attempt_count = 0`, `next_reconciliation_at = now()` on the affected rows.

## Key decisions & rationale

**Why keep `notification_delivery_attempts` rows intact when replaying?** Historical attempt rows preserve the forensic `latency_ms` and `provider_response_code` trail. Note that `notification_delivery_attempts` has a unique index on `(delivery_id, attempt_number)` (`notification_delivery_attempts_delivery_number_uq`).

## Gotchas & edge cases

**Unique `(delivery_id, attempt_number)` constraint when replaying a `dead_lettered` delivery:** Wait — `NotificationDeliveryRepository.claimForProcessing` sets `nextAttemptNumber = delivery.attemptCount + 1` and inserts into `notification_delivery_attempts(delivery_id, attempt_number)`! If `attempt_number = 1` already exists in `notification_delivery_attempts` for that `delivery_id`, resetting `attempt_count = 0` will cause a `23505` unique violation on `notification_delivery_attempts_delivery_number_uq`! Always check `SELECT max(attempt_number) FROM notification_delivery_attempts WHERE delivery_id = '<DELIVERY_UUID>';` before replaying: either leave `attempt_count` at `max(attempt_number)` (and note that `NOTIFICATION_QUEUE_ATTEMPTS` defaults to `2` in `env.ts`), or delete the old diagnostic rows in `notification_delivery_attempts` for that `delivery_id` inside the same transaction if you reset `attempt_count = 0`.

## Related

- [Outbox Dispatcher Stalled or Lease Expired](./outbox-stalled.md)
- [DB Pool Exhaustation](./db-pool-exhaustion.md)
- [Environments](../environments.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
