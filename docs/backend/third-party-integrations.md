---
description: "Technical reference for Writespace's external integrations: Cloudinary, SMTP (Nodemailer), Google and GitHub OAuth 2.0, and jsDelivr/avatar services."
---

# Third-Party Integrations

> **Purpose:** Document every external third-party service integrated into Writespace v1, including client initialization, timeout settings, failure modes, and environment variables.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Architecture Overview (C4 L1 & L2)](../architecture/overview.md) and [Configuration & Environment Profiles](../getting-started/configuration.md).

## Overview

In v1, Writespace integrates with four categories of external services:

1. **Cloudinary** (`cloudinary` `^2.11.0`) for streaming image uploads and asynchronous asset deletion.
2. **SMTP Mail Server** (`nodemailer` `^10.0.12`) for authentication, security alert, and notification emails.
3. **Google & GitHub OAuth 2.0** (`passport-google-oauth20` `^2.0.0`, `passport-github2` `^0.1.12`) for social sign-in.
4. **jsDelivr CDN, DiceBear & UI-Avatars** for Open Graph font fetching and fallback profile avatars.

(In addition, `@google/genai` `^2.27.0` is installed for the experimental v2 AI post-assistant feature—see [AI Integration (Gemini) — Coming in v2](../modules/ai.md).)

## 1. Cloudinary (`upload.middleware.ts` & `media.worker.ts`)

Cloudinary is initialized in both `src/shared/middlewares/upload.middleware.ts` and `src/shared/queues/media.worker.ts` using:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

| Operation                   | SDK Method                                                                                                                              | Where Invoked                                                                         | Behavior & Error Handling                                                                                                                                                                                                                                         |
| :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Streaming Upload**        | `cloudinary.uploader.upload_stream({ folder: "uploads/users/<userId>", public_id: "<timestamp>-<cleanName>", resource_type: "image" })` | `CloudinaryStorageEngine._handleFile` (`src/shared/middlewares/upload.middleware.ts`) | Streams `file.stream` directly to Cloudinary. If Cloudinary returns an error, passes `new Error(error.message)` to Multer's callback, failing the HTTP request before the controller runs.                                                                        |
| **Multer Rollback Removal** | `cloudinary.uploader.destroy(publicId)`                                                                                                 | `CloudinaryStorageEngine._removeFile` (`upload.middleware.ts`)                        | Invoked by Multer if a multi-file upload aborts mid-stream.                                                                                                                                                                                                       |
| **Async Batch Deletion**    | `await cloudinary.uploader.destroy(publicId)`                                                                                           | `mediaWorker` (`src/shared/queues/media.worker.ts`)                                   | Consumes `media-cleanup` jobs (`publicIds: string[]`). Skips invalid IDs starting with `"http"`. Logs errors per `publicId`, processes the rest of the batch, and throws an aggregate `Error` if any failed so BullMQ retries up to `MEDIA_QUEUE_ATTEMPTS` (`3`). |

## 2. SMTP / Nodemailer (`src/shared/infra/mailer.ts`)

`Mailer` in `src/shared/infra/mailer.ts` creates a reusable Nodemailer SMTP transporter configured via six environment variables from `src/config/env.ts`:

| Variable / Setting  | Value in `mailer.ts` / `env.ts`                      | Purpose                                                                                         |
| :------------------ | :--------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| `host`              | `env.SMTP_HOST` (default `"smtp.gmail.com"`)         | SMTP relay hostname.                                                                            |
| `port`              | `env.SMTP_PORT` (default `587`)                      | SMTP relay port (`465` for implicit TLS, `587` for STARTTLS).                                   |
| `secure`            | `env.SMTP_PORT === 465`                              | Uses implicit TLS when port is `465`; otherwise upgrades via STARTTLS.                          |
| `requireTLS`        | `true`                                               | Forces TLS encryption before authenticating or transmitting message data.                       |
| `auth`              | `{ user: env.SMTP_USER, pass: env.SMTP_PASS }`       | SMTP authentication credentials; `from` header is formatted as `Writespace <${env.SMTP_USER}>`. |
| `connectionTimeout` | `env.SMTP_CONNECTION_TIMEOUT_MS` (default `30000ms`) | Max time to establish the TCP connection to the SMTP server.                                    |
| `greetingTimeout`   | `env.SMTP_GREETING_TIMEOUT_MS` (default `15000ms`)   | Max time to wait for the initial SMTP `220` greeting banner after connecting.                   |
| `socketTimeout`     | `env.SMTP_SOCKET_TIMEOUT_MS` (default `60000ms`)     | Max socket inactivity timeout during SMTP commands and `DATA` transmission.                     |

### Recipient normalization boundary (`normalizeAddresses`)

Nodemailer's `sendMail()` result can contain strings or `{ address: string }` objects in `result.accepted` and `result.rejected`. `Mailer.sendEmail` normalizes both arrays into `string[]` at the infrastructure boundary (`src/shared/infra/mailer.ts`). Both `emailWorker` (`src/shared/queues/email.worker.ts`) and `NotificationEmailHandler` (`src/modules/notification/handlers/notification-email.handler.ts`) verify that the normalized target recipient address is explicitly present in `result.accepted` and absent from `result.rejected` before recording `"accepted"`.

## 3. Google & GitHub OAuth 2.0 (`src/modules/auth/auth.utils.ts`)

`configurePassport()` in `src/modules/auth/auth.utils.ts` registers OAuth 2.0 strategies conditionally based on whether credentials are present in `src/config/env.ts`:

| Provider   | Strategy Package                       | Required Env Vars                                                 | Callback URL & Scopes                                                                                     | State Store                                                                    |
| :--------- | :------------------------------------- | :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| **Google** | `passport-google-oauth20` (`Strategy`) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional in `env.ts`) | `${env.SERVER_URL}/auth/google/callback`<br>Scopes: `["profile", "email"]` (`auth.routes.ts`)             | `new RedisOAuthStateStore("google")` (`src/modules/auth/oauth-state.store.ts`) |
| **GitHub** | `passport-github2` (`Strategy`)        | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (optional in `env.ts`) | `${env.SERVER_URL}/auth/github/callback`<br>Scopes: `["user:email"]` (`auth.utils.ts` & `auth.routes.ts`) | `new RedisOAuthStateStore("github")` (`src/modules/auth/oauth-state.store.ts`) |

## 4. Font CDN & fallback avatar services (`og-generator.ts` & `users.ts`)

| External URL                                                                     | Where Used                                                                                        | Behavior & Fallback                                                                                                                                                                                                                                                                                        |
| :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `https://cdn.jsdelivr.net/gh/rsms/inter@3.19/docs/font-files/Inter-SemiBold.otf` | `generateProfileOgImage` (`src/shared/utils/og-generator.ts`)                                     | Fetched once via `fetch(fontUrl)` and cached in `fontCache` (`ArrayBuffer`). If the download fails (`!fontRes.ok`), throws `Error("Failed to download font...")`, which `UserController.getProfileDynamicOgImage` catches and turns into `404 Not Found` (`"Image generation failed"`).                    |
| `https://api.dicebear.com/7.x/adventurer/svg?seed=mail`                          | `users.profile_image_url` column default (`src/db/schema/users.ts`)                               | Default avatar URL assigned to new users who have not uploaded a custom profile image. Note: When `generateProfileOgImage` renders a DiceBear URL in Satori, it rewrites `/svg` to `/png` (`avatarUrl.replace("/svg", "/png")`) because Satori requires raster or supported image formats in `<img>` tags. |
| `https://ui-avatars.com/api/?name=<username>&size=...`                           | `generateProfileOgImage` (`og-generator.ts`) & `botInterceptor` (`bot-interceptor.middleware.ts`) | Fallback avatar URL used when `userData.avatar` is null or empty.                                                                                                                                                                                                                                          |

## Key decisions & rationale

- **Why make Google and GitHub OAuth credentials optional in `src/config/env.ts` while Cloudinary and SMTP are required?** Making `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET` `.optional()` in `src/config/env.ts` allows developers to boot the server and test password authentication without registering OAuth applications on Google Cloud Console and GitHub first.
- **Why set explicit `connectionTimeout`, `greetingTimeout`, and `socketTimeout` on Nodemailer?** Without explicit SMTP timeouts in `src/shared/infra/mailer.ts`, a hung SMTP relay connection can stall a BullMQ worker slot (`emailWorker` or `notificationDeliveryEventsWorker`) for several minutes.

## Gotchas & edge cases

- **Calling `/api/v1/auth/google` or `/api/v1/auth/github` when OAuth env vars are omitted:** Because `auth.routes.ts` always mounts the `/google` and `/github` routes while `configurePassport()` (`auth.utils.ts`) only registers the Passport strategy when `CLIENT_ID` and `CLIENT_SECRET` are truthy, hitting `GET /api/v1/auth/google` without Google credentials configured causes Passport to throw `Error: Unknown authentication strategy "google"`, which `errorHandler` catches and returns as `500 Internal Server Error`.
- **Outbound network dependency on first `/api/v1/users/og/:username` call:** If the server container has no outbound internet access to `cdn.jsdelivr.net`, `api.dicebear.com`, or `res.cloudinary.com`, Satori's font or `<img src="...">` fetch in `generateProfileOgImage` will fail and `GET /api/v1/users/og/:username` will return `404 Image generation failed`.

## Related

- [Media & OG Image Handling](../modules/media.md)
- [Authentication & Sessions](../modules/auth.md)
- [Background Jobs, Outbox & Queues](background-jobs-and-queues.md)
- [AI Integration (Gemini) — Coming in v2](../modules/ai.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
