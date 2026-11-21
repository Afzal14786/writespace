---
description: Memory budgeting for the ~12 GB OCI Ampere A1 single-VM topology (Path A), database pool tuning, known single-VM limitations, and Path A to Path B scaling triggers.
---

# Resource Budgeting, Performance & Scaling

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Define the ~12 GB single-VM memory budget, container resource limits, database connection tuning, single-VM failure limitations, and the migration trigger to Path B.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Deployment Topology (Path A)](../architecture/deployment-topology.md) and [ADR-0009: Defer PgBouncer in Single-VM Topology (Path A)](../decisions/ADR-0009-defer-pgbouncer-single-vm.md).

## Overview

In Path A, the host OS, Nginx, `writespace-api`, `postgres:18-alpine`, and `redis:7-alpine` all share **one OCI Always Free Ampere A1 VM (~12 GB RAM)**. To prevent any single container (such as a Redis queue burst or PostgreSQL work memory spike) from triggering the Linux OOM killer against the host, every service in the production Compose file must declare explicit memory limits (`mem_limit` or `deploy.resources.limits.memory`).

## 1. Memory budget table (~12 GB Ampere A1 VM)

> TODO(ops): finalize and apply exact `mem_limit`, PostgreSQL `shared_buffers`, and Redis `maxmemory` values in the production Compose file before first deploy. The figures below are starting-point budgets totaling 12 GB.

| Component                                 | Target Allocation | Container / Engine Settings to Configure                                                                   | Rationale                                                                                                               |
| :---------------------------------------- | :---------------- | :--------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| **Ubuntu OS + Kernel Page Cache + Nginx** | ~3.0 GB           | Host OS reserve (no Docker cap)                                                                            | Keeps SSH, `systemd`, `certbot`, Nginx, and Linux filesystem page cache responsive under load.                          |
| **`postgres:18-alpine`**                  | ~4.0 GB           | `mem_limit: 4g`; tune `shared_buffers` (~1 GB, 25% of container budget) and `effective_cache_size` (~3 GB) | Primary workload store for 28 tables, `FOR UPDATE` locks, and B-tree indexes.                                           |
| **`writespace-api` (Node.js 24)**         | ~2.5 GB           | `mem_limit: 2560m`; optional `NODE_OPTIONS=--max-old-space-size=1536`                                      | Hosts Express, Socket.IO, 4 BullMQ workers, 2 polling loops, and Satori/Resvg OG image rasterization.                   |
| **`redis:7-alpine`**                      | ~1.0 GB           | `mem_limit: 1g`; set `--maxmemory 768mb --maxmemory-policy noeviction`                                     | BullMQ **requires** `noeviction` so Redis never silently evicts active queue keys or lock tokens under memory pressure. |
| **Headroom / `pg_dump` & Build Buffer**   | ~1.5 GB           | Unallocated host reserve                                                                                   | Absorbs transient RAM spikes during nightly `pg_dump`, log compression, or native Docker builds.                        |

## 2. Database & worker concurrency tuning (`src/config/env.ts`)

| Setting                                                 | Default         | Path A Single-VM Guidance                                                                                                                                                                                                                 |
| :------------------------------------------------------ | :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DB_POOL_MAX` / `DB_POOL_MIN`                           | `10` / `2`      | Sufficient for a single API process (`ADR-0009`). Monitor `pg_stat_activity`; increase to `15`–`20` only if HTTP requests contend with `notificationEventsWorker` bursts.                                                                 |
| `NOTIFICATION_WORKER_CONCURRENCY`                       | `10`            | Because `NOTIFICATION_WORKER_CONCURRENCY` equals `DB_POOL_MAX` (`10`), consider lowering to `5` in `.env.production` so background notification bursts always leave at least 5 PostgreSQL connections free for interactive HTTP requests. |
| `EMAIL_WORKER_CONCURRENCY` / `MEDIA_WORKER_CONCURRENCY` | `5` / `5`       | Safe defaults; neither consumes PostgreSQL connections.                                                                                                                                                                                   |
| `OUTBOX_DISPATCHER_POLL_INTERVAL_MS` / `BATCH_SIZE`     | `1000ms` / `25` | Low overhead (`1` indexed query/sec).                                                                                                                                                                                                     |

## 3. Known limitations (Path A Single-VM)

State plainly for v1 operations:

- **Single point of failure:** One OCI VM hosts Nginx, the API, PostgreSQL, and Redis. There is **no high availability (HA)** and **no automatic failover**.
- **Maintenance causes downtime:** Kernel reboots, Docker engine upgrades, and container recreations interrupt HTTP and WebSocket availability.
- **No horizontal scaling without architectural changes:** Running two `writespace-api` containers requires:
  1. Adding `@socket.io/redis-adapter` (currently `notification-socket.server.ts` emits only to process-local Socket.IO rooms).
  2. Introducing PgBouncer or managed PostgreSQL pooling (`ADR-0009`).
  3. Placing an external load balancer in front of the API nodes.

## 4. Migration path: Path A → Path B (Managed Services)

When single-VM memory consistently exceeds 80%, CPU contention degrades latency, or HA/managed backups are needed, cut over to **Path B** (external managed PostgreSQL + managed Redis) as specified in [ADR-0010](../decisions/ADR-0010-path-a-to-path-b-migration.md):

1. Provision managed PostgreSQL 18 (pooled `DATABASE_URL` + direct `DATABASE_DIRECT_URL`) and managed Redis 7 (`rediss://`).
2. Run `docker compose ... stop api` to drain in-flight BullMQ jobs cleanly.
3. Run `pg_dump -Fc` from local `postgres` and `pg_restore --no-owner --no-acl -d "$DATABASE_DIRECT_URL"` into managed PostgreSQL.
4. Update `DATABASE_URL`, `DATABASE_DIRECT_URL`, `REDIS_URL`, and `REDIS_PASSWORD` in `.env.production` (do not copy Redis files; `outboxDispatcherWorker` and `notificationReconciliationWorker` self-heal undelivered durable jobs from PostgreSQL).
5. Start the `api` container using the unmodified base `docker-compose.prod.yml` (without local `postgres`/`redis` containers).

## Key decisions & rationale

- **Why require `maxmemory-policy noeviction` on Redis?** BullMQ relies on Redis keys remaining present until jobs finish; an `allkeys-lru` eviction policy corrupts BullMQ job states and rate-limit windows.

## Gotchas & edge cases

- **Native ARM64 builds (`docker compose build api`) consume extra RAM:** Running `tsc && tsc-alias` inside Docker on the live VM competes with PostgreSQL and Node.js. Keep ~1.5 GB headroom or build images via `docker buildx` on your workstation and pull them on the VM.

## Related

- [ADR-0009: Defer PgBouncer in Single-VM Topology (Path A)](../decisions/ADR-0009-defer-pgbouncer-single-vm.md)
- [ADR-0010: Single-VM (Path A) to Managed Services (Path B) Migration Strategy](../decisions/ADR-0010-path-a-to-path-b-migration.md)
- [Database Connection Pool Exhaustion](runbooks/db-pool-exhaustion.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
