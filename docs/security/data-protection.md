---
description: Data protection controls in Writespace, including transport security, HTTP security headers, CSRF guards, input validation, upload restrictions, and XSS escaping.
---

# Data Protection, CSRF & Input Sanitization

> **Purpose:** Document how Writespace protects data in transit and validates, sanitizes, and escapes untrusted user input across HTTP requests, file uploads, HTML emails, and crawler previews.
> **Audience:** Internal backend developers.
> **Prerequisites:** Read [Threat Model](threat-model.md) and [Data Retention, Anonymization & PII](../data/retention-and-pii.md).

## Overview

Writespace applies defense-in-depth data protection across five layers: TLS transport enforcement, HTTP security headers (`helmet` and strict `cors`), cookie CSRF origin verification (`requireTrustedOriginForCookieAuth`), strict Zod runtime validation of all inputs, and context-aware output escaping for HTML and email headers.

## 1. Transport security & cookie flags

| Channel                                                   | Encryption / Protection Control                                                                                                                                                  | Source File                                                            |
| :-------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| **External HTTP / WebSocket (Path A)**                    | Host Nginx terminates HTTPS/WSS with Let's Encrypt (`certbot`) certificates and proxies locally to `http://127.0.0.1:8000`.                                                      | [Deployment Topology (Path A)](../architecture/deployment-topology.md) |
| **SMTP Outbound**                                         | `requireTLS: true` (STARTTLS on port `587` or implicit TLS `secure: true` on port `465`).                                                                                        | `src/shared/infra/mailer.ts`                                           |
| **Redis Outbound (Path B ready)**                         | `src/config/bullmq.ts` automatically attaches `{ tls: {} }` whenever `REDIS_URL` uses the `rediss:` protocol.                                                                    | `src/config/bullmq.ts`                                                 |
| **`refreshToken` Cookie**                                 | `httpOnly: true`, `path: "/"`, `maxAge: 604800000` (7 days). In `NODE_ENV=production`: `secure: true`, `sameSite: "none"`. In `development`: `secure: false`, `sameSite: "lax"`. | `src/modules/auth/auth.controller.ts`                                  |
| **OAuth State Cookie (`oauth_state_<provider>_<state>`)** | `httpOnly: true`, `sameSite: "lax"`, `secure: env.NODE_ENV === "production"`, `maxAge: 300000` (5 minutes), `path: "/api/v1/auth/<provider>/callback"`.                          | `src/modules/auth/oauth-state.store.ts`                                |

## 2. HTTP security headers & CSRF origin guard

- **`helmet()` (`src/app.ts`):** Mounted as the first Express middleware to set standard security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Strict-Transport-Security`, `Referrer-Policy`, etc.).
- **CORS (`src/app.ts`, `notification-socket.server.ts`):** Locked to exact origin `env.CLIENT_URL` with `credentials: true` (never wildcard `*`).
- **Trusted-Origin CSRF Middleware (`src/shared/middlewares/trusted-origin.middleware.ts`):** Applied to `POST /api/v1/auth/refresh-token` and `POST /api/v1/auth/logout`. Inspects `req.cookies.refreshToken`; if present, verifies `new URL(req.get("origin") ?? req.get("referer")).origin === new URL(env.CLIENT_URL).origin`. Missing or mismatched origins receive `403 Forbidden`.
- **No-Store Caching on Private Endpoints:** `Cache-Control: private, no-store` is set on all `/api/v1/sessions/*`, `/api/v1/notifications/*`, and `/api/v1/notification-preferences/*` responses to prevent shared proxy or browser disk caching of sensitive user state.

## 3. Input validation & file upload controls

1. **Zod DTO Validation (`src/shared/middlewares/validate.middleware.ts` & `src/modules/*/dtos/`):**
   - All request bodies, notification query parameters (`inboxQuerySchema.strict()`), and preference payloads (`updatePreferencesSchema.strict()`) are validated before reaching services.
   - Article link nodes (`src/modules/articles/dtos/create-article.dto.ts`) restrict URLs to `http:` and `https:` protocols only, blocking `javascript:` and `data:` links.
   - Comment text is trimmed and capped at `2,500` characters (`add-comment.dto.ts`, `update-comment.dto.ts`); Post `ContentDocument` visible text is capped at `6,000` characters (`post-command.service.ts`).
2. **Parameterized SQL via Drizzle ORM:** All database queries use Drizzle ORM parameterized bindings (`eq`, `and`, `inArray`, `sql` template tags) rather than raw string interpolation, eliminating SQL injection across all repositories.
3. **Strict Image Upload Filtering (`src/shared/middlewares/upload.middleware.ts`):**
   - Both the file extension (`.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`) **and** MIME type (`image/jpeg`, `image/png`, `image/gif`, `image/webp`) must match `ALLOWED_IMAGE_EXTENSIONS` and `ALLOWED_IMAGE_MIME_TYPES`.
   - SVG uploads are intentionally disallowed to prevent stored XSS via embedded `<script>` tags inside SVG files.
   - Filenames are sanitized via `replace(/[^a-zA-Z0-9.-]/g, "_")` before building Cloudinary `public_id`.
   - File size is capped at `MAX_FILE_SIZE_MB` (`5 MB` default), and per-route Multer `maxCount` limits enforce 5 images on Posts, 1 cover image on Articles, and 1 profile + 1 banner image on Users.

## 4. Output escaping & header injection prevention

| Output Context                             | Sanitization / Escaping Mechanism                                                                                                                                                                        | Source File                                                       |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- |
| **HTML Email Bodies**                      | `escapeHtml` replaces `&`, `<`, `>`, `"`, `'` with HTML entities across every dynamic field (`username`, `title`, `body`, `device`, `location`, `ipAddress`).                                            | `src/modules/notification/templates/layout.ts`                    |
| **Email Action URLs**                      | `safeEmailUrl` trims input, rejects unsafe schemes, and allows only `http:`, `https:`, `#`, or single-leading-slash `/` relative paths (blocking `//evil.com` protocol-relative URLs and `javascript:`). | `src/modules/notification/templates/layout.ts`                    |
| **Email Subjects (SMTP Header Injection)** | `NotificationEmailHandler` strips `[\r\n\u0000-\u001F\u007F]+`, collapses whitespace, and caps length at `160` chars before passing `subject` to Nodemailer.                                             | `src/modules/notification/handlers/notification-email.handler.ts` |
| **Crawler Open Graph HTML**                | `escapeHtml` escapes all `og:title`, `og:description`, `og:image`, and `og:url` attributes before rendering the crawler HTML response.                                                                   | `src/shared/middlewares/bot-interceptor.middleware.ts`            |
| **Outbox Failure Logs**                    | Regex `/(redis\|rediss\|postgres\|postgresql):\/\/[^@\s]+@/gi` redacts inline connection passwords before storing `outbox_events.last_error`.                                                            | `src/modules/notification/services/outbox-dispatcher.service.ts`  |

## Key decisions & rationale

- **Why disallow SVG uploads in `upload.middleware.ts`?** Accepting arbitrary user-uploaded `.svg` files creates stored XSS risks if served inline. Restricting uploads strictly to raster formats (`jpeg`, `png`, `gif`, `webp`) eliminates SVG script-execution vectors.

## Gotchas & edge cases

- **Post `ContentDocument` link protocol check is looser than Article's:** `src/modules/articles/dtos/create-article.dto.ts` checks `parsed.protocol === "http:" || parsed.protocol === "https:"`, whereas `src/modules/posts/dtos/create-post.dto.ts` uses `z.string().url()` without restricting protocols. The frontend client must still render Post link `href` attributes only for `http:`/`https:` URLs (and adding the same protocol refinement to `create-post.dto.ts` is recommended).
- **Dynamic profile OG PNG (`src/shared/utils/og-generator.ts`):** `generateProfileOgImage` interpolates `displayName` and `username` into an HTML template parsed by `satori-html` (which renders to static SVG/PNG, never executed in a browser DOM).

## Related

- [Threat Model](threat-model.md)
- [Secrets & Credential Hashing](secrets-management.md)
- [Data Retention, Anonymization & PII](../data/retention-and-pii.md)
- [Rate Limiting & Origin Security Controls](../api/rate-limits.md)

---

_Last verified against: v1.0.0 (11713da, documentation branch, 2026-11-21)_
