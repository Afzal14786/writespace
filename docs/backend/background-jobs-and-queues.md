---
description: Complete reference for Writespace's four BullMQ queues, two PostgreSQL polling workers, outbox dispatch backoff, delivery reconciliation, and SMTP error classification.
---

# Background Jobs, Outbox & Queues

> **Purpose:** Document every BullMQ queue, worker processor, polling loop, retry/backoff formula, and SMTP error classification rule in `src/shared/queues/` and `src/modules/notification/`.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [ADR-0003](../decisions/ADR-0003-transactional-outbox-and-idempotency.md) and [ADR-0005](../decisions/ADR-0005-dual-lease-delivery-reconciliation.md).

## Overview

Writespace runs **four BullMQ queues** backed by Redis (`src/shared/queues/`) and **two database polling workers** (`src/modules/notification/workers/`). The two core queues (`email-queue` and `media-cleanup`) start unconditionally in `src/server.ts`. The two durable notification queues (`notification-events-queue` and `notification-delivery-events-queue`) and the two polling workers (`outboxDispatcherWorker` and `notificationReconciliationWorker`) start when `env.OUTBOX_PROCESSING_ENABLED` is `true`.

> **Pending:** The 8 outbox and delivery lease environment variables (`OUTBOX_PROCESSING_ENABLED`, `OUTBOX_DISPATCHER_POLL_INTERVAL_MS`, `OUTBOX_DISPATCHER_BATCH_SIZE`, `OUTBOX_DISPATCHER_LEASE_DURATION_MS`, `NOTIFICATION_DELIVERY_LEASE_DURATION_MS`, `OUTBOX_DISPATCHER_MAX_ATTEMPTS`, `OUTBOX_DISPATCHER_BACKOFF_BASE_MS`, and `OUTBOX_DISPATCHER_BACKOFF_MAX_MS`) are validated in `src/config/env.ts` but are not yet present in `.env.example` — they will be added in a follow-up repository change.

## Queue & worker inventory

### 1. BullMQ queues (`src/shared/queues/`)

| Queue Name (`const`)                                                                 | Queue File & Worker File                                                                                                               | Payload Interface                                          | Concurrency                              | Attempts & Backoff                                                               | Retention (`removeOnComplete` / `removeOnFail`)                                                              |
| :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- | :--------------------------------------- | :------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| **`email-queue`** (`EMAIL_QUEUE_NAME`)                                               | `src/shared/queues/email.queue.ts`<br>`src/shared/queues/email.worker.ts`                                                              | `IEmailPayload` (`{ to, subject, html, text }`)            | `EMAIL_WORKER_CONCURRENCY` (`5`)         | `EMAIL_QUEUE_ATTEMPTS` (`3`), exponential `QUEUE_BACKOFF_DELAY_MS` (`1000ms`)    | Complete: `true`<br>Fail: `{ age: 86400, count: 5000 }` (overridden to `true` for OTP & password reset jobs) |
| **`media-cleanup`** (`MEDIA_QUEUE_NAME`)                                             | `src/shared/queues/media.queue.ts`<br>`src/shared/queues/media.worker.ts`                                                              | `MediaCleanupJobData` (`{ publicIds: string[] }`)          | `MEDIA_WORKER_CONCURRENCY` (`5`)         | `MEDIA_QUEUE_ATTEMPTS` (`3`), exponential `1000ms`                               | Complete: `true`<br>Fail: `false` (retained for retry/inspection)                                            |
| **`notification-events-queue`** (`NOTIFICATION_EVENTS_QUEUE_NAME`)                   | `src/shared/queues/notification-events.queue.ts`<br>`src/modules/notification/workers/notification-events.worker.ts`                   | `NotificationEventJobData` (`{ eventId: string }`)         | `NOTIFICATION_WORKER_CONCURRENCY` (`10`) | `NOTIFICATION_QUEUE_ATTEMPTS` (`2`), exponential `1000ms`                        | Complete: `{ age: 86400, count: 10000 }` (24h)<br>Fail: `{ age: 604800, count: 50000 }` (7d)                 |
| **`notification-delivery-events-queue`** (`NOTIFICATION_DELIVERY_EVENTS_QUEUE_NAME`) | `src/shared/queues/notification-delivery-events.queue.ts`<br>`src/modules/notification/workers/notification-delivery-events.worker.ts` | `NotificationDeliveryEventJobData` (`{ eventId: string }`) | `NOTIFICATION_WORKER_CONCURRENCY` (`10`) | `NOTIFICATION_QUEUE_ATTEMPTS` (`2`), exponential `1000ms` (plus `moveToDelayed`) | Complete: `{ age: 86400, count: 10000 }` (24h)<br>Fail: `{ age: 604800, count: 50000 }` (7d)                 |

### 2. PostgreSQL polling workers (`src/modules/notification/workers/`)

| Worker Class                           | File Path                                                                                           | Poll Interval                                         | Batch Size & Lease Duration                                                                                                                 | Max Attempts & Backoff                                                                                                 | Role                                                                                                                                                                                      |
| :------------------------------------- | :-------------------------------------------------------------------------------------------------- | :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`OutboxDispatcherWorker`**           | `workers/outbox-dispatcher.worker.ts` → `services/outbox-dispatcher.service.ts`                     | `OUTBOX_DISPATCHER_POLL_INTERVAL_MS` (`1000ms`)       | `OUTBOX_DISPATCHER_BATCH_SIZE` (`25`), lease `OUTBOX_DISPATCHER_LEASE_DURATION_MS` (`60000ms`)                                              | `OUTBOX_DISPATCHER_MAX_ATTEMPTS` (`10`), exp backoff `1000ms..60000ms` + up to 20% jitter                              | Claims due `PENDING` / expired-lease `PROCESSING` rows in `outbox_events`, enqueues `{ eventId }` to BullMQ, and marks rows `PUBLISHED` or `FAILED`.                                      |
| **`NotificationReconciliationWorker`** | `workers/notification-reconciliation.worker.ts` → `services/notification-reconciliation.service.ts` | `NOTIFICATION_RECONCILIATION_INTERVAL_MS` (`15000ms`) | `NOTIFICATION_RECONCILIATION_BATCH_SIZE` (`25`), lease `NOTIFICATION_RECONCILIATION_LEASE_DURATION_MS` (`30000ms`), initial grace `30000ms` | `NOTIFICATION_RECONCILIATION_MAX_ATTEMPTS` (`5`), retry delay `NOTIFICATION_RECONCILIATION_RETRY_DELAY_MS` (`60000ms`) | Expires stale worker leases (`-> unknown`), expires past-due deliveries (`-> permanent_failed`), flags `FAILED` outbox events, and repairs missing/failed/completed BullMQ delivery jobs. |

## Queue topology & SMTP error classification

Both `emailWorker` (`src/shared/queues/email.worker.ts`) and `NotificationEmailHandler` (`src/modules/notification/handlers/notification-email.handler.ts`) inspect Nodemailer's extended error properties (`permanent`, `responseCode`, `code`, `originalCode`, `command`, `timeoutType`, `rejectedErrors`) before deciding whether an SMTP failure is safe to retry.

**Diagram: BullMQ Queue Topology & SMTP Error Classification**

```mermaid
flowchart TD
  subgraph Producers["Job Producers"]
    AuthSvc["NotificationService (OTP, Reset, Welcome, Alerts)"]
    CmdSvc["Post & Article Command Services"]
    Outbox["OutboxDispatcherService (Polls outbox_events)"]
  end

  subgraph Queues["BullMQ Redis Queues"]
    EQ["email-queue (emailWorker)"]
    MQ["media-cleanup (mediaWorker)"]
    NEQ["notification-events-queue (notificationEventsWorker)"]
    NDEQ["notification-delivery-events-queue (notificationDeliveryEventsWorker)"]
  end

  subgraph SmtpCheck["SMTP Error Classification (emailWorker & notificationEmailHandler)"]
    Send["mailer.sendEmail()"]
    Perm{"permanent == true OR 5xx (except 503 in emailWorker) OR EAUTH/ECONFIG/EENVELOPE?"}
    Temp{"permanent == false OR 4xx / 503 OR EDNS/ECONNREFUSED OR timeout/drop BEFORE DATA?"}
    Uncertain["Mid-DATA drop, socket timeout, or unconfirmed recipient"]
    NoRetry["UnrecoverableError / permanent_failed / unknown (NO automatic retry)"]
    Retry["Throw Error / transient_failure (Bounded exponential retry)"]
  end

  AuthSvc --> EQ
  CmdSvc --> MQ
  Outbox -->|"Domain events"| NEQ
  Outbox -->|"notification.delivery.requested"| NDEQ
  EQ --> Send
  NDEQ -->|"channel == email"| Send
  Send --> Perm
  Perm -->|"Yes"| NoRetry
  Perm -->|"No"| Temp
  Temp -->|"Yes"| Retry
  Temp -->|"No"| Uncertain --> NoRetry
```

## Subtle differences between `emailWorker` and `NotificationEmailHandler`

While both email paths enforce the same core safety principle — never automatically retry if the SMTP connection dropped after `DATA` began — they have two subtle differences dictated by their backing stores:

| Behavior                                            | Legacy `emailWorker` (`src/shared/queues/email.worker.ts`)                                                                                                                         | Durable `NotificationEmailHandler` (`src/modules/notification/handlers/notification-email.handler.ts`)                                                                                                        |
| :-------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Expired OTP guard**                               | If `job.data.subject === "Verify Your Account - OTP"` and `Date.now() - job.timestamp > 600000` (10 minutes), skips sending and returns `{ status: "expired" }`.                   | N/A (handles persisted inbox notifications and `SECURITY_ALERT` emails).                                                                                                                                      |
| **Recipient in `result.rejected`**                  | Parses 3-digit `responseCode` from `result.response`: retries 4xx and 503 by throwing `Error`; throws `UnrecoverableError` on 5xx.                                                 | Immediately returns `{ outcome: "permanent_failure", errorCode: "smtp_recipient_rejected" }`.                                                                                                                 |
| **Thrown SMTP error with `responseCode` 4xx / 503** | Checks `permanent === true` first, then `permanent === false`, then falls back to `responseCode === 503 \|\| (400..499)` (retryable `Error`) vs `500..599` (`UnrecoverableError`). | Relies on Nodemailer's explicit `smtpError.permanent === true` (`permanent_failure`) or `smtpError.permanent === false` (`transient_failure`), deliberately avoiding raw numeric response-code range guesses. |
| **Pre-DATA command stage check**                    | Regex `/^(CONN\|EHLO\|HELO\|STARTTLS\|AUTH\b\|MAIL FROM\b\|RCPT TO\b)/i` on `ECONNECTION`, `ESOCKET`, `ETIMEDOUT`.                                                                 | Prefix check against `["CONN", "EHLO", "HELO", "STARTTLS", "AUTH LOGIN", "AUTH PLAIN", "AUTH XOAUTH2", "MAIL FROM", "RCPT TO"]` on `ETIMEDOUT`, `ECONNECTION`, `ESOCKET`, `ETLS`.                             |
| **Uncertain / mid-DATA failure result**             | Throws BullMQ `UnrecoverableError("Email outcome is uncertain; automatic retry suppressed...")`.                                                                                   | Returns `{ outcome: "ambiguous", errorCode: "smtp_outcome_unknown" }`, which transitions `notification_deliveries.status` to `"unknown"`.                                                                     |

## Outbox dispatcher retry & jitter formula (`outbox-dispatcher.service.ts`)

When `outboxDispatcherService.dispatchOne` fails to enqueue an outbox event to BullMQ (for example, if Redis is temporarily unreachable), `calculateRetryDelay` (`src/modules/notification/services/outbox-dispatcher.service.ts`) computes a bounded exponential backoff with up to 20% positive random jitter:

$$
\text{exponentialDelay} = \min\left(
  \text{baseDelayMs} \times 2^{\min(\max(0, \text{attemptCount} - 1), 30)},
  \text{maxDelayMs}
\right)
$$

$$
\text{delay} = \min\left(
  \text{exponentialDelay} + \left\lfloor \operatorname{random}() \times \text{exponentialDelay} \times 0.2 \right\rfloor,
  \text{maxDelayMs}
\right)
$$

With defaults `OUTBOX_DISPATCHER_BACKOFF_BASE_MS = 1000` and `OUTBOX_DISPATCHER_BACKOFF_MAX_MS = 60000`, `available_at` advances by ~1s, ~2s, ~4s, ~8s, ~16s, ~32s, and caps at 60s until `attempt_count` reaches `OUTBOX_DISPATCHER_MAX_ATTEMPTS` (`10`), at which point the outbox row transitions to `status = 'FAILED'`.

## Delivery reconciliation 4-step cycle (`notification-reconciliation.service.ts`)

Every `NOTIFICATION_RECONCILIATION_INTERVAL_MS` (`15000ms`), `NotificationReconciliationService.reconcile` runs four bounded operations (`batchSize = 25`):

1. **`resolveExpiredProcessingLeases(batchSize)`:** Finds `notification_deliveries` rows with `status = 'processing'` and `lease_expires_at <= clock_timestamp()`, marks their active `notification_delivery_attempts` row `outcome = 'ambiguous'` (`error_code = 'worker_lease_expired'`), and sets `notification_deliveries.status = 'unknown'`.

2. **`expireDueDeliveries(batchSize)`:** Finds `queued` or `retryable_failed` deliveries whose `expires_at <= clock_timestamp()` and transitions them to `status = 'permanent_failed'` (`last_error_code = 'delivery_expired'`).

3. **`flagFailedOutboxDeliveries(batchSize)`:** Finds deliveries whose corresponding `notification.delivery.requested` row in `outbox_events` has reached `status = 'FAILED'`, records `reconciliation_last_error = 'outbox_event_failed'`, and logs an error for manual recovery (`Notification delivery requires manual outbox recovery`).

4. **`claimDueDeliveries(options)` & `reconcileOne`:** Claims `queued` or `retryable_failed` (`eligibility_decision = 'eligible'`) deliveries whose `outbox_events` row is `'PUBLISHED'` and that are older than `NOTIFICATION_RECONCILIATION_INITIAL_GRACE_PERIOD_MS` (`30000ms`). For each claimed delivery, it looks up BullMQ job `notification-delivery-event-${outboxEvent.id}` in `notification-delivery-events-queue`:
   - **Job missing (`!job`):** Consumes 1 reconciliation attempt (`beginRecoveryAttempt`), recreates the BullMQ job, and sets `errorCode = 'delivery_queue_job_recreated'`.
   - **Job `state === 'failed'`:** Consumes 1 reconciliation attempt, calls `job.retry("failed", { resetAttemptsMade: true, resetAttemptsStarted: true })`, and sets `errorCode = 'delivery_failed_job_retried'`.
   - **Job `state === 'completed'` (inconsistent with DB `queued`/`retryable_failed`):** Consumes 1 reconciliation attempt, calls `await job.remove()`, re-adds the job to BullMQ, and sets `errorCode = 'delivery_completed_job_requeued'`.
   - **Job state in `['active', 'waiting', 'delayed', 'prioritized', 'waiting-children']`:** Increments `result.healthyJobs` without consuming a reconciliation attempt.
   - **Job payload mismatch or `state === 'unknown'`:** Consumes 1 diagnostic reconciliation attempt and logs an error without mutating the BullMQ job.

## Key decisions & rationale

**Why consume the reconciliation attempt in PostgreSQL before mutating BullMQ (`beginRecoveryAttempt`)?** In `NotificationReconciliationService.reconcileOne` (`src/modules/notification/services/notification-reconciliation.service.ts`), `markRecoveryAttempt` increments `reconciliation_attempt_count` in PostgreSQL before calling `queue.add()` or `job.retry()`. If the process crashes immediately after mutating Redis, the incremented counter is already durable so the worker cannot get stuck in an infinite queue-recreation loop.

## Gotchas & edge cases

- **Deterministic BullMQ `jobId` prevents duplicate enqueues:** `OutboxDispatcherService.publishToQueue` sets `jobId: "notification-event-${event.id}"` (or `"notification-delivery-event-${event.id}"`). In BullMQ, while a job with that `jobId` still exists in Redis (including the 24-hour `removeOnComplete` window), calling `queue.add` with the same `jobId` is a no-op that returns the existing job. That is why `NotificationReconciliationService` must call `await job.remove()` before re-adding an inconsistent `'completed'` job.

## Related

- [Backend Execution Model](overview.md)
- [Notifications, Outbox & Realtime](../modules/notifications.md)
- [Outbox Dispatcher Stalled or Lease Expired](../operations/runbooks/outbox-stalled.md)
- [Notification Delivery Reconciliation & Unknown Outcomes](../operations/runbooks/delivery-reconciliation.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
