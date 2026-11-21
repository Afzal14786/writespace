---
description: Environment configuration differences between Local Development and the intended OCI Ampere A1 Single-VM Production environment (Path A).
---

# Environments (Local vs. OCI Single-VM)

![Operations and Runbooks section banner](../assets/banners/operations.svg)

> **INTENDED — not yet running in production.**
> Derived from `docker-compose.prod.yml` plus the planned single-VM Oracle Cloud Always Free deployment (Path A). Verify against the live host after first deploy.

> **Purpose:** Provide a terse comparison of Local Development and Production (Path A) configurations, OCI firewall requirements, and pre-deploy decisions.
> **Audience:** Operations maintainers (solo author) and internal developers.
> **Prerequisites:** Read [Deployment Topology (Path A)](../architecture/deployment-topology.md) and [Configuration & Environment Profiles](../getting-started/configuration.md).

## Overview

Writespace has **two environments** in v1: Local Development (`docker-compose.yml` or native Node.js) and Production (Path A on a single OCI Always Free Ampere A1 ARM64 VM). There is **no staging environment** in v1 (deferred to [Known Limitations & v1 Deferred Roadmap](../reference/limitations-and-roadmap.md)).

## Environment comparison matrix

| Parameter                                 | Local Development (`docker-compose.yml`)                   | Production — Path A (OCI Ampere A1 Single-VM)                                                                                                                                                                                          |
| :---------------------------------------- | :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Host / Shape**                          | Developer workstation (`amd64` / `arm64`)                  | 1x OCI Always Free Ampere A1 (`linux/arm64`), ~12 GB RAM allocation (Always Free allowance is up to 4 OCPU / 24 GB total; verify current terms on [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) before provisioning). |
| **Host OS**                               | macOS / Linux / Windows                                    | Ubuntu ARM64 — `> TODO(ops): confirm exact Ubuntu LTS ARM64 image before first deploy.`                                                                                                                                                |
| **Compose Files**                         | `docker-compose.yml`                                       | `docker-compose.prod.yml` + Path A `postgres` and `redis` service additions (`[PROPOSED — not in current source]`).                                                                                                                    |
| **Env File**                              | `.env` (copied from `.env.example`)                        | `.env.production` (`chmod 600`, never committed).                                                                                                                                                                                      |
| **Reverse Proxy & TLS**                   | None (direct `http://localhost:8000`)                      | Host Nginx + Let's Encrypt (`certbot`), proxying HTTPS/WSS to `http://127.0.0.1:8000`. Not yet configured.                                                                                                                             |
| **DNS**                                   | `localhost`                                                | `> TODO(ops): confirm registrar / Cloudflare DNS setup before first deploy.`                                                                                                                                                           |
| **`NODE_ENV`**                            | `development`                                              | `production`                                                                                                                                                                                                                           |
| **`PORT` / Host Bind**                    | `8000` (`127.0.0.1:8000:8000`)                             | `8000` (`127.0.0.1:${HOST_PORT:-8000}:8000`)                                                                                                                                                                                           |
| **`TRUST_PROXY_HOPS`**                    | `0`                                                        | `1` (required for accurate `req.ip` behind host Nginx)                                                                                                                                                                                 |
| **Postgres & Redis Host Ports**           | Published to loopback (`127.0.0.1:5433`, `127.0.0.1:6380`) | **NONE.** Internal Docker bridge network only (`postgres:5432`, `redis:6379`).                                                                                                                                                         |
| **PgBouncer**                             | Not used                                                   | Deferred (`ADR-0009`); both `DATABASE_URL` and `DATABASE_DIRECT_URL` point to `postgres:5432`.                                                                                                                                         |
| **`OUTBOX_PROCESSING_ENABLED`**           | `false` default; set `true` after `db:migrate`             | Set `true` **after** `db:migrate` succeeds (see [First Deploy Runbook](runbooks/first-deploy.md)).                                                                                                                                     |
| **Logger (`src/config/logger.ts`)**       | `debug` level, colorized text                              | `info` level, JSON format (`logs/combined.log` + `docker logs`).                                                                                                                                                                       |
| **Refresh Cookie (`auth.controller.ts`)** | `secure: false`, `sameSite: "lax"`                         | `secure: true`, `sameSite: "none"` (requires HTTPS).                                                                                                                                                                                   |
| **Observability**                         | Local console / `logs/combined.log`                        | `docker logs` + `api_logs` volume + `/health` only.                                                                                                                                                                                    |

## Oracle Cloud (OCI) dual-layer firewall requirement

**Known OCI failure mode:** Oracle Cloud stock Ubuntu images block TCP `80` and `443` at **two independent layers**. If you open only one layer, Nginx will listen and respond on `localhost` while remaining unreachable from the public internet:

1. **Layer 1 — OCI VCN Security List / Network Security Group (NSG):** Add stateless/stateful ingress rules allowing `0.0.0.0/0` (and `::/0` if IPv6 enabled) to destination TCP ports `80` and `443`.
2. **Layer 2 — Host OS `iptables` / `ufw`:** Oracle Ubuntu images ship with a restrictive `INPUT` `REJECT` rule in `iptables` ahead of normal rules. Open `80` and `443` and persist rules on the VM:

```bash
# Inspect current iptables INPUT rules
sudo iptables -L INPUT -n --line-numbers

# Allow HTTP (80) and HTTPS (443) before the REJECT rule (adjust line number as needed)
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## Host Nginx reverse proxy requirements (`[PROPOSED — not in current source]`)

When configuring Nginx on the OCI host in front of `http://127.0.0.1:8000`:

- Forward `X-Forwarded-For`, `X-Forwarded-Proto`, and `Host` headers so Express (`TRUST_PROXY_HOPS=1`) resolves client IPs accurately.
- Enable WebSocket `Upgrade` and `Connection "upgrade"` headers on `/socket.io/` for `notification-socket.server.ts`.
- Set `client_max_body_size` to at least `30m` to accommodate up to 5 Post image uploads (5 MB each default via `MAX_FILE_SIZE_MB=5`).

```nginx
# [PROPOSED — not in current source]
location / {
    proxy_pass http://127.0.0.1:8000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /socket.io/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Key decisions & rationale

**Why keep `docker-compose.prod.yml` bound to `127.0.0.1:8000`?** Prevents Docker from exposing port 8000 on the VM's public interface, forcing all ingress through Nginx TLS termination.

## Gotchas & edge cases

- **TODO(ops) items before first deploy:** Confirm Ubuntu ARM64 image, confirm DNS registrar/Cloudflare, add internal-only `postgres` and `redis` services with `mem_limit` to the production Compose setup, and populate `.env.production` (including `OUTBOX_PROCESSING_ENABLED=true` after initial migration).

## Related

- [First Deploy on OCI Ampere A1 (Path A)](runbooks/first-deploy.md)
- [Build & Manual Deployment Workflow](ci-cd.md)
- [Resource Budgeting, Performance & Scaling](performance-and-scaling.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
