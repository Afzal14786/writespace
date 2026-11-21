---
description: Dependency pinning, vulnerability auditing commands, Docker base image hygiene, and upgrade procedures for Writespace.
---

# Dependency & Vulnerability Policy

> **Purpose:** Define the commands and policies for auditing npm packages, maintaining `package-lock.json`, and keeping Docker base images patched in Writespace.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Third-Party Dependencies & Licenses](../reference/dependencies.md).

## Overview

Writespace pins its exact transitive dependency graph in `package-lock.json` (npm lockfile v3) and installs production dependencies deterministically via `npm ci --omit=dev` in `Dockerfile`. Because Writespace has no automated CI/CD pipeline in v1, dependency vulnerability checks are executed manually before releases and after adding packages.

## Audit & maintenance commands

Run these commands from the repository root before cutting a release or after updating `package.json`:

```bash
# 1. Audit production dependencies for known advisories (moderate and above)
npm audit --omit=dev --audit-level=moderate

# 2. Check all dependencies (including devDependencies)
npm audit

# 3. Inspect outdated packages
npm outdated

# 4. Verify lint and TypeScript compilation after any dependency bump
npm run lint
npm run build
```

## Dependency & container hygiene rules

- **Always commit `package-lock.json` alongside `package.json`:** `Dockerfile` runs `npm ci` (base stage) and `npm ci --omit=dev` (production stage) so production containers never resolve floating semver ranges at build time.
- **Keep `devDependencies` out of production images:** The `production` target in `Dockerfile` installs with `--omit=dev` and copies only compiled `./dist` from the `builder` stage, excluding `typescript`, `ts-node`, `nodemon`, `eslint`, `prettier`, and `drizzle-kit` from the runtime container.
- **Refresh base images periodically:** Rebuild with `--pull` when cutting a release so `node:24-bookworm-slim`, `postgres:18-alpine`, and `redis:7-alpine` pick up upstream OS/OpenSSL security patches:

  ```bash
  docker buildx build --pull --platform linux/amd64,linux/arm64 --target production -t writespace-api:production .
  ```

- **Verify Node.js engine compatibility before upgrading:** Some transitive packages (such as `sanitize-html@2.18.1` in `package-lock.json`, which requires `node >= 22.12.0`) enforce minimum Node versions; verify compatibility against `node:24-bookworm-slim` (`Dockerfile`).

## Vulnerability response SLA (Solo Maintainer Baseline)

| Severity                                   | Action                                                                                                            | Verification Before Redeploy                                                    |
| :----------------------------------------- | :---------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| **Critical / High (runtime `--omit=dev`)** | Patch immediately via `npm update <pkg>` or `npm audit fix` (avoid `--force` without reviewing breaking changes). | `npm run lint`, `npm run build`, smoke-test `/health` and `/api/v1/auth/login`. |
| **Moderate (runtime)**                     | Patch in the next planned maintenance release.                                                                    | Same as above.                                                                  |
| **Low / devDependencies only**             | Batch into monthly dependency maintenance.                                                                        | `npm run lint`, `npm run build`.                                                |

## Key decisions & rationale

**Why use `npm ci --omit=dev` in a separate production Dockerfile stage?** Separating `builder` (which needs `devDependencies` for `tsc && tsc-alias`) from `production` shrinks the final image attack surface and guarantees deterministic builds matching `package-lock.json`.

## Gotchas & edge cases

- **No automated Dependabot/Renovate or CI audit gate in v1:** Dependency checks are manual until CI/CD is introduced (see [suspicious link removed]). `> TODO(ops): add a scheduled GitHub Actions npm audit workflow when CI/CD is enabled.`

## Related

- [Third-Party Dependencies & Licenses](../reference/dependencies.md)
- [Release & Rollback Process](../operations/release-process.md)
- [Threat Model](threat-model.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
