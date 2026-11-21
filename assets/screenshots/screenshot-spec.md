---
description: Capture specification listing every recommended UI, Drizzle Studio, and terminal screenshot for the Writespace documentation without fabricating imagery.
---

# Screenshot Capture Specification

> **Purpose:** List every real screenshot worth capturing from a running local or Path A Writespace instance—including exact route, viewport dimensions, required callouts, and target filename—without fabricating placeholder screenshots.
> **Audience:** Internal developers capturing real screenshots after running the app locally or completing the first OCI deploy.
> **Prerequisites:** Have the local stack running and seeded via [5-Minute Quickstart](../../getting-started/quickstart.md).

## Overview

Writespace documentation never uses fabricated or mock UI screenshots. Capture each image below directly from your seeded local environment (or live Path A host after first deploy), save it under `assets/screenshots/`, and reference it with descriptive alt text (`![<alt>](../assets/screenshots/<filename> "<title>")`).

## Capture checklist & specification table

| #   | Target Documentation Page             | What to Capture                                                                                                                                                                                                    | URL / Route / Command                                                                                         | Viewport Size           | Annotations / Callouts Needed                                                                      | Suggested Filename                  |
| :-- | :------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ | :---------------------- | :------------------------------------------------------------------------------------------------- | :---------------------------------- |
| 1   | `getting-started/quickstart.md`       | Terminal output showing `docker compose ps` (3 healthy containers) and the JSON summary printed by `npm run db:seed`.                                                                                              | `docker compose ps && docker compose exec api npm run db:seed`                                                | `1280x720` (2x retina)  | Callout box around `healthy` status and the `users: 10`, `posts: 60`, `articles: 40` table counts. | `quickstart-seed-output.png`        |
| 2   | `data/schema.md`                      | Drizzle Studio table browser showing the 28 `public` tables alongside `content_items`, `posts`, and `articles` rows sharing identical UUIDs.                                                                       | `npm run studio` (Drizzle Studio web UI)                                                                      | `1440x900`              | Highlight matching UUIDs across `content_items.id` and `posts.id` / `articles.id`.                 | `drizzle-studio-shared-content.png` |
| 3   | `api/realtime-events.md`              | Browser DevTools Network -> WS tab displaying the `/socket.io/` WebSocket frame sequence: `notification.connection.ready` (`syncRequired: true`), `notification.created`, and `notification.unread-count.updated`. | First-party client (`CLIENT_URL`) connected to `ws://localhost:8000/socket.io/`                               | `1440x900`              | Arrow callouts labeling the handshake auth frame, `syncRequired: true`, and live event payload.    | `socketio-ws-frames.png`            |
| 4   | `modules/media.md`                    | Rendered 1200x630 PNG output returned by Satori + Resvg for a seeded demo user (`alexmorgan`).                                                                                                                     | `GET http://localhost:8000/api/v1/users/og/alexmorgan` (with Bearer token)                                    | `1200x630` (native PNG) | None — save the raw PNG output directly as an example artifact.                                    | `profile-og-card-example.png`       |
| 5   | `modules/notifications.md`            | Rendered HTML preview of `securityAlertEmailTemplate` (`templates/security-alert.ts`) and `otpVerifyTemplate` (`templates/otp-verify.ts`) in a local SMTP sink (Mailpit / Mailtrap).                               | Local SMTP inbox preview after triggering `POST /api/v1/auth/register` and `POST /api/v1/auth/reset-password` | `1280x800`              | Label the Midnight Navy header, Coral action button, and escaped dynamic metadata block.           | `email-templates-preview.png`       |
| 6   | `operations/runbooks/first-deploy.md` | OCI Console VCN Security List ingress rules (`TCP 80` and `TCP 443`) paired with sanitized `sudo iptables -L INPUT -n --line-numbers` terminal output on the Ampere A1 host.                                       | OCI Console + SSH terminal (post first deploy)                                                                | `1440x860`              | Redact public IP and OCIDs; highlight the two-layer firewall rules (OCI NSG + host `iptables`).    | `oci-dual-firewall-verified.png`    |
| 7   | `operations/observability.md`         | Output of the triage snapshot query (`outbox_events`, `notification_deliveries`, `pg_stat_activity`) and `curl -fsS https://<domain>/health` after first deploy.                                                   | SSH terminal on OCI Ampere A1 host                                                                            | `1280x720`              | Redact domain/credentials if needed; highlight `status: "OK"` and `0` failed outbox rows.          | `ops-triage-snapshot.png`           |

## Capture & hygiene rules

1. **Never capture real secrets or personal emails:** Use seeded `@writespace.test` accounts locally, and redact any real domain credentials, JWTs, `refreshToken` cookies, or OCI OCIDs before committing screenshots.
2. **Use consistent dark or light chrome:** Match the dark terminal/DevTools theme to complement the `#11141B` documentation banners.
3. **Optimize image size:** Compress PNGs with `pngquant` or convert large UI captures to WebP (`< 300 KB` per image) before committing to `assets/screenshots/`.

## Key decisions & rationale

- **Why track a capture spec instead of embedding synthetic mockups?** Synthetic screenshots diverge immediately from the real API and UI, whereas a capture spec gives any developer a repeatable checklist to drop verified screenshots into the exact target pages.

## Gotchas & edge cases

- **`GET /api/v1/users/og/:username` requires authentication:** When capturing screenshot #4 (`profile-og-card-example.png`), pass an `Authorization: Bearer <ACCESS_TOKEN>` header (`curl -H "Authorization: Bearer ..." http://localhost:8000/api/v1/users/og/alexmorgan -o profile-og-card-example.png`) rather than opening the URL directly in an unauthenticated browser tab.

## Related

- [Documentation Visual Identity & Brand Guide](../banners/brand-guide.md)
- [Image-Generation Prompts (Optional Upgrade Path)](../banners/image-prompts.md)
- [5-Minute Quickstart](../../getting-started/quickstart.md)

---

_Last verified against: v1.0.0 (55b583f, documentation branch, 2026-11-21)_
