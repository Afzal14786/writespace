---
description: Index of operational incident runbooks for Writespace v1 on the single-VM Oracle Cloud Always Free topology (Path A).
---

# Runbooks

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Provide a fast-entry directory to step-by-step operational runbooks for provisioning and incident response on Path A.
> **Audience:** Operations maintainers (solo author).
> **Prerequisites:** SSH access to the OCI Ampere A1 host and familiarity with [Environments](../environments.md).

## Overview

Each runbook below is command-first: triage query first, root-cause classification second, and safe remediation third. Never run manual `UPDATE` or `DELETE` statements against PostgreSQL in production without first taking a snapshot (`pg_dump -Fc`) or checking the impact on active worker leases.

## Runbook directory

| Runbook                                                                               | When to Use                                                               | Primary Symptoms                                                                                                                                              |
| :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [First Deploy on OCI Ampere A1 (Path A)](first-deploy.md)                             | Provisioning the VM and performing the initial production launch          | Fresh OCI Ubuntu ARM64 host, dual firewall setup, Nginx/TLS, migrations, and enabling `OUTBOX_PROCESSING_ENABLED`                                             |
| [Outbox Dispatcher Stalled or Lease Expired](outbox-stalled.md)                       | Notifications stop arriving or `outbox_events` backlog grows              | Rows stuck in `PENDING`, expired `PROCESSING` leases, or rows transitioning to `FAILED`                                                                       |
| [Notification Delivery Reconciliation & Unknown Outcomes](delivery-reconciliation.md) | Delivery alerts log `unknown`, `dead_lettered`, or manual recovery errors | `notification_deliveries.status IN ('unknown', 'dead_lettered')`, `reconciliation_attempt_count >= 5`, or `reconciliation_last_error = 'outbox_event_failed'` |
| [Database Connection Pool Exhaustion](db-pool-exhaustion.md)                          | HTTP requests or workers time out waiting for PostgreSQL                  | `timeout exceeded when trying to connect` after `DB_CONNECTION_TIMEOUT_MS` (`10000ms`), high `pg_stat_activity` active/lock-wait counts                       |

## Quick triage snapshot command

Run on the OCI host to inspect container health, outbox status, delivery status, and active PostgreSQL connections in one pass:

```bash
docker ps --format "table {{.Names}}\t{{.Status}}" && \
curl -fsS http://127.0.0.1:8000/health && echo "" && \
docker exec writespace-postgres-prod psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT status, count(*) FROM outbox_events GROUP BY status;
SELECT channel, status, count(*) FROM notification_deliveries GROUP BY channel, status;
SELECT state, count(*) FROM pg_stat_activity WHERE datname = current_database() GROUP BY state;
"
```

## Key decisions & rationale

**Why document runbooks before first deploy?** Recording exact SQL queries and lease invariants while the codebase is fresh eliminates guesswork during an outage on a solo-maintained VM.

## Gotchas & edge cases

- **Container names in Path A commands:** Commands across these runbooks assume `writespace-api`, `writespace-postgres-prod`, and `writespace-redis-prod` matching `docker-compose.prod.yml` and the proposed Path A override in [suspicious link removed]. Update container names if you customize `container_name`.

## Related

- [Environments (Local vs. OCI Single-VM)](../environments.md)
- [Observability, Logging & Healthchecks](../observability.md)
- [Release & Rollback Process](../release-process.md)

---

_Last verified against: v1.0.0 (45aea58, documentation branch, 2026-11-21)_
