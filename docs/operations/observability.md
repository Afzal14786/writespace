---
description: Logging transports, Docker log inspection commands, healthcheck endpoints, and SQL diagnostic queries for Writespace v1.
---

# Observability, Logging & Healthchecks

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Document the v1 logging outputs, healthcheck probes, and direct PostgreSQL/Redis inspection commands used to monitor Writespace.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** Read [Entry Points & Server Lifecycle](../codebase/entry-points.md).

## Overview

In v1, observability consists of **Docker stdout/stderr logs**, **Zario rotating file logs** (`logs/combined.log` in the `api_logs` volume), and the **`GET /health`** endpoint. Prometheus metrics, APM tracing, traffic analytics, and statistics dashboards are explicitly deferred past v1 (see [Known Limitations & v1 Deferred Roadmap](../reference/limitations-and-roadmap.md)).

## 1. Logging architecture (`src/config/logger.ts` & `http-logger.middleware.ts`)

| Property                 | Development (`NODE_ENV=development`)                                                   | Production (`NODE_ENV=production`)                                                   |
| :----------------------- | :------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| **Log Level**            | `debug`                                                                                | `info`                                                                               |
| **Format**               | Colorized text, prefix `[WriteSpace]`                                                  | Structured JSON, prefix `[WriteSpace]`                                               |
| **Stdout / Docker Logs** | `ConsoleTransport` (`docker logs writespace-api-dev`)                                  | `ConsoleTransport` (`docker logs writespace-api`)                                    |
| **File Transport**       | `./logs/combined.log` (max `10 MB`, `5` rotated files)                                 | Named volume `api_logs` mounted at `/app/logs/combined.log` (max `10 MB`, `5` files) |
| **HTTP Request Logs**    | Morgan `:method :url :status :res[content-length] - :response-time ms` → `logger.info` | Same                                                                                 |

### Useful log inspection commands

```bash
# Stream live API JSON logs
docker logs -f --tail=100 writespace-api

# Filter error-level log lines in production JSON logs
docker logs --since=1h writespace-api 2>&1 | grep -i '"level":"error"'

# Inspect outbox or delivery reconciliation activity
docker logs --since=30m writespace-api 2>&1 | grep -E "outbox|reconcil|delivery"

# Inspect host Nginx access and error logs
sudo tail -n 100 /var/log/nginx/error.log
```

`TODO(ops): configure Docker daemon json-file log driver rotation (max-size: "10m", max-file: "5") in /etc/docker/daemon.json on the OCI VM before first deploy so Docker stdout logs cannot fill root disk space.`

## 2. Healthchecks

| Target                               | Probe                                                                                                                      | Interval / Retries                                    | Source                                              |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- | :-------------------------------------------------- |
| **API Container (`writespace-api`)** | `node -e "fetch('http://127.0.0.1:8000/health').then((res) => process.exit(res.ok ? 0 : 1)).catch(() => process.exit(1))"` | Every 30s, timeout 5s, `start_period: 20s`, 3 retries | `docker-compose.prod.yml`, `src/app.ts`             |
| **PostgreSQL Container**             | `pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"`                                                                         | Every 10s, timeout 5s, 5 retries                      | `docker-compose.yml` (and proposed Path A override) |
| **Redis Container**                  | `redis-cli ping`                                                                                                           | Every 10s, timeout 3s, 5 retries                      | `docker-compose.yml` (and proposed Path A override) |

```bash
# Quick health check from host
curl -fsS http://127.0.0.1:8000/health
docker ps --format "table {{.Names}}\t{{.Status}}"
```

## 3. Quick SQL & Redis health queries

Because `/health` only checks that Express is responding (it does not run `SELECT 1` or `PING` on every request), run these commands when diagnosing degraded background processing:

```bash
# Check outbox backlog and failed events
docker exec -it writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT status, count(*), min(created_at) AS oldest
FROM outbox_events
GROUP BY status
ORDER BY status;
"

# Check notification delivery status breakdown (watch for unknown / dead_lettered)
docker exec -it writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT channel, status, count(*)
FROM notification_deliveries
GROUP BY channel, status
ORDER BY channel, status;
"

# Check active PostgreSQL connections
docker exec -it writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT state, count(*) FROM pg_stat_activity WHERE datname = current_database() GROUP BY state;
"

# Check Redis memory usage and AOF status
docker exec -it writespace-redis-prod redis-cli info memory | grep -E "used_memory_human|maxmemory_human"
```

## Key decisions & rationale

**Why keep `/health` lightweight (no DB/Redis query)?** Docker polls `/health` every 30 seconds (`docker-compose.prod.yml`). Keeping `/health` in-memory prevents a transient PostgreSQL slowdown from causing Docker to mark the container unhealthy and restart-loop it while in-flight connections are draining.

## Gotchas & edge cases

- **`api_logs` volume vs. Docker `json-file` logs:** Zario writes to both stdout (captured by Docker) and `/app/logs/combined.log` (50 MB max via `maxSize: 10 MB`, `maxFiles: 5`). Without Docker's `json-file` log-rotation limits in `/etc/docker/daemon.json`, Docker's own stdout capture grows unbounded even though `combined.log` rotates.

## Related

- [Outbox Dispatcher Stalled or Lease Expired](runbooks/outbox-stalled.md)
- [Notification Delivery Reconciliation & Unknown Outcomes](runbooks/delivery-reconciliation.md)
- [Database Connection Pool Exhaustion](runbooks/db-pool-exhaustion.md)
- [Resource Budgeting, Performance & Scaling](performance-and-scaling.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
