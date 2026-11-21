---
description: Execution model of the Writespace Node.js backend, covering single-process concurrency, PostgreSQL connection pooling, and dual Redis client management.
---

# Backend Execution Model

![Backend Infrastructure section banner](../assets/banners/backend.svg)

> **Purpose:** Explain how the Writespace Node.js process executes HTTP requests, WebSocket connections, BullMQ workers, and database/Redis connection pools concurrently.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Architecture Overview (C4 L1 & L2)](../architecture/overview.md) and [Entry Points & Server Lifecycle](../codebase/entry-points.md).

## Overview

Writespace runs as a **single-process Node.js 24 application** (`src/server.ts`) compiled from TypeScript (`target: "es2022"`, `module: "CommonJS"` in `tsconfig.json`). Within that single Node.js event loop, four execution surfaces share the same PostgreSQL connection pool (`src/db/index.ts`) and Redis server (`src/config/redis.ts`, `src/config/bullmq.ts`):

1. **Express 5 HTTP Server (`src/app.ts`):** Handles synchronous REST requests under `/api/v1/*`, `/health`, `/uploads/*`, and crawler `/post/:id` + `/profile/:username` requests.
2. **Socket.IO Realtime Server (`notification-socket.server.ts`):** Maintains persistent authenticated WebSocket connections mapped to private `user:<userId>` rooms.
3. **BullMQ Queue Consumers:** Up to 4 `Worker` instances (`emailWorker`, `mediaWorker`, `notificationEventsWorker`, `notificationDeliveryEventsWorker`) processing asynchronous jobs from Redis.
4. **Sequential Polling Workers:** 2 timer-driven background loops (`outboxDispatcherWorker`, `notificationReconciliationWorker`) polling PostgreSQL for pending outbox events and due delivery reconciliations.

## Process concurrency & worker budget

Because all HTTP handlers and background workers execute in the same Node.js process and share one `pg.Pool`, concurrency is bounded by explicit environment settings in `src/config/env.ts`:

| Subsystem                                                                   | Concurrency / Interval Setting                                                       | Default Value         | Max / Bounds in `env.ts`             | Database Pool Usage                                                                                                                                                               |
| :-------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :-------------------- | :----------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PostgreSQL Pool (`src/db/index.ts`)**                                     | `DB_POOL_MIN` / `DB_POOL_MAX`                                                        | `min = 2`, `max = 10` | `min >= 0`, `max >= 1`, `min <= max` | Hard ceiling of **10** concurrent PostgreSQL client connections across the entire process.                                                                                        |
| **Email Worker (`email.worker.ts`)**                                        | `EMAIL_WORKER_CONCURRENCY`                                                           | `5`                   | `1..50`                              | **0** DB connections (talks only to Redis and SMTP via `mailer.sendEmail`).                                                                                                       |
| **Media Worker (`media.worker.ts`)**                                        | `MEDIA_WORKER_CONCURRENCY`                                                           | `5`                   | `1..50`                              | **0** DB connections (talks only to Redis and Cloudinary via `cloudinary.uploader.destroy`).                                                                                      |
| **Notification Events Worker (`notification-events.worker.ts`)**            | `NOTIFICATION_WORKER_CONCURRENCY`                                                    | `10`                  | `1..50`                              | Uses **1** DB transaction per active job (`notificationProcessorService.process`).                                                                                                |
| **Notification Delivery Worker (`notification-delivery-events.worker.ts`)** | `NOTIFICATION_WORKER_CONCURRENCY`                                                    | `10`                  | `1..50`                              | Acquires short DB transactions for `claimForProcessing`, `renewLease` (every 20s), and `completeAttempt`; releases DB connection while `handler.deliver()` executes external I/O. |
| **Outbox Dispatcher (`outbox-dispatcher.worker.ts`)**                       | `OUTBOX_DISPATCHER_POLL_INTERVAL_MS` / `OUTBOX_DISPATCHER_BATCH_SIZE`                | `1000ms` / `25` rows  | Single active loop (`isRunning`)     | Uses short DB queries to `claimBatch`, `markPublished`, and `markDispatchFailure`.                                                                                                |
| **Delivery Reconciliation (`notification-reconciliation.worker.ts`)**       | `NOTIFICATION_RECONCILIATION_INTERVAL_MS` / `NOTIFICATION_RECONCILIATION_BATCH_SIZE` | `15000ms` / `25` rows | Single active cycle (`activeCycle`)  | Uses short DB queries every 15s to expire leases/deliveries and claim due repairs.                                                                                                |

## PostgreSQL connection pool (`src/db/index.ts`)

`src/db/index.ts` initializes a single `pg.Pool` instance and binds it to Drizzle ORM (`drizzle(pool, { schema })`):

```typescript
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  min: env.DB_POOL_MIN,
  idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
});
```

**Idle & connection timeouts:** Idle clients above `DB_POOL_MIN` (2) are closed after `DB_IDLE_TIMEOUT_MS` (30000ms / 30s). If all `DB_POOL_MAX` (10) connections are busy, a caller waiting for a connection times out after `DB_CONNECTION_TIMEOUT_MS` (10000ms / 10s).

**Pool error listener:** `pool.on("error", ...)` logs unexpected idle-client errors via `logger.error("Unexpected PostgreSQL pool error", { error })` so an idle socket reset from PostgreSQL does not crash the Node.js process with an unhandled `'error'` event.

## Dual Redis client architecture (`redis.ts` vs. `bullmq.ts`)

Writespace connects to Redis through two separate client configurations:

**Application Redis Client (`src/config/redis.ts`):**

- Uses the `redis` (`^5.10.0`) package (`createClient({ url: env.REDIS_URL, password: env.REDIS_PASSWORD, socket: { connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS } })`).
- Explicitly connected during `startServer()` via `await connectRedis()` and closed during `gracefulShutdown` via `await redisClient.quit()`.
- Consumed by `rate-limit.middleware.ts` (`client.sendCommand`), `oauth-state.store.ts` (`redis.set`, `redis.get`, `redis.getDel`), and `auth.service.ts` (`redis.set`, `redis.get`, `redis.getDel`, `redis.del`, `redis.scanIterator`).

**BullMQ Redis Connection Options (`src/config/bullmq.ts`):**

- Parses `new URL(env.REDIS_URL)` into an `ioredis`-compatible options object (`bullmqRedisConnection`) containing `{ host, port, username, password, db, tls?, connectTimeout }`.
- Passed to every BullMQ `Queue` and `Worker` instance (`emailQueue`, `mediaQueue`, `notificationEventsQueue`, `notificationDeliveryEventsQueue`, and their 4 workers). BullMQ manages its own dedicated `ioredis` connections per queue and worker and closes them when `worker.close()` and `queue.close()` are called in `src/server.ts`.

## Key decisions & rationale

**Why release the database transaction before invoking channel delivery handlers?** In `NotificationDeliveryService.process` (`src/modules/notification/services/notification-delivery.service.ts`), `claimForProcessing` commits its transaction and releases the PostgreSQL connection back to `pg.Pool` before calling `await handler.deliver(...)`. Because SMTP connections can take up to `SMTP_SOCKET_TIMEOUT_MS` (60000ms), holding a database transaction open during `handler.deliver()` with `NOTIFICATION_WORKER_CONCURRENCY=10` would exhaust all 10 connections in `DB_POOL_MAX` immediately.

**Why prevent overlapping polling cycles in `OutboxDispatcherWorker` and `NotificationReconciliationWorker`?** Neither polling worker uses `setInterval`. Instead, `OutboxDispatcherWorker.runLoop` (`src/modules/notification/workers/outbox-dispatcher.worker.ts`) awaits `dispatchBatch` before starting the `setTimeout` for `OUTBOX_DISPATCHER_POLL_INTERVAL_MS`, and `NotificationReconciliationWorker.runCycle` (`src/modules/notification/workers/notification-reconciliation.worker.ts`) schedules the next `setTimeout` in `finally` only after `executeCycle()` finishes. A slow database batch can never pile up overlapping polling queries inside the same process.

## Gotchas & edge cases

- **`NOTIFICATION_WORKER_CONCURRENCY` (10) equals `DB_POOL_MAX` (10):** When `OUTBOX_PROCESSING_ENABLED=true`, a sudden burst of 10 concurrent `notificationEventsWorker` jobs (each running a multi-query `db.transaction` in `NotificationProcessorService.process`) can temporarily contend with incoming HTTP requests for the 10 connections in `pg.Pool`. If you increase `NOTIFICATION_WORKER_CONCURRENCY`, increase `DB_POOL_MAX` proportionally (or tune `NOTIFICATION_WORKER_CONCURRENCY` down to 5 on the single-VM Path A deployment—see [Database Connection Pool Exhaustion](../operations/runbooks/db-pool-exhaustion.md)).
- **`REDIS_PASSWORD` precedence in `bullmq.ts` vs. `redis.ts`:** In `src/config/bullmq.ts`, password resolves `env.REDIS_PASSWORD || (redisUrl.password ? decodeURIComponent(redisUrl.password) : undefined)`. Note that `docker-compose.yml` sets `REDIS_PASSWORD: ""` in the `api` container environment, which is an empty string (`""`) rather than `undefined`.

## Related

- [Transactional Services & Locking](services.md)
- [Background Jobs, Outbox & Queues](background-jobs-and-queues.md)
- [Redis Usage & Rate-Limit Store](caching.md)
- [Resource Budgeting, Performance & Scaling](../operations/performance-and-scaling.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
