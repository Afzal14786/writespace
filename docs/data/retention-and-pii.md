---
description: Inventory of Personally Identifiable Information (PII), credential hashing rules, soft-deletion policies, and Redis/PostgreSQL retention windows in Writespace.
---

# Data Retention, Anonymization & PII

> **Purpose:** Catalog every database column and Redis key that stores Personally Identifiable Information (PII) or authentication secrets, and document how Writespace protects, redacts, and retains that data.
> **Audience:** Internal backend developers and operations maintainers.
> **Prerequisites:** Read [Database Schema Reference](schema.md) and [Authentication & Sessions](../modules/auth.md).

## Overview

Writespace minimizes sensitive data exposure through four design rules enforced in the schema and service layers:

1. **Never persist raw credentials or one-time secrets:** Passwords, refresh tokens, registration OTPs, OAuth states, and password-reset tokens are always hashed (bcrypt, SHA-256, or HMAC-SHA256) before touching PostgreSQL or Redis.
2. **Never put PII or secrets into BullMQ notification queues:** `notification-events-queue` and `notification-delivery-events-queue` carry only `{ eventId: "<uuid>" }`.
3. **Bound the retention of failed transactional email jobs in Redis:** Sensitive OTP and password-reset email jobs set `removeOnFail: true`, and general failed email jobs expire after 24 hours.
4. **Decouple audit and operational logs from user rows via `ON DELETE SET NULL`:** Security events, outbox events, and delivery logs preserve operational history without retaining foreign-key blocks if an account is anonymized or removed.

## PII & credential column inventory

| Table                       | Column(s)                                                                                      | Classification             | Storage Format & Protection Rule                                                                                                                                                                                                                                                                             |
| :-------------------------- | :--------------------------------------------------------------------------------------------- | :------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                     | `email`, `username`, `fullname`                                                                | Direct PII                 | Stored as plaintext (`email` and `username` have `UNIQUE` constraints). `email` is omitted from `PublicProfile` (`GET /api/v1/users/profile/:username`) so other users cannot read a user's email address (`src/modules/users/user.service.ts`).                                                             |
| `users`                     | `bio`, `headline`, `location`, `profile_image_url`, `banner_image_url`, 10 social link columns | User-supplied PII          | Publicly visible to authenticated users via `PublicProfile`.                                                                                                                                                                                                                                                 |
| `users` & `auth_identities` | `password_hash`                                                                                | Credential digest          | Hashed with `bcryptjs` (`SALT_ROUNDS = 12`). Stripped from `PublicUser` and `PublicProfile`.                                                                                                                                                                                                                 |
| `auth_identities`           | `provider_subject`                                                                             | External identity          | Immutable Google/GitHub account ID (`UNIQUE (provider, provider_subject)`). Never exposed in API responses.                                                                                                                                                                                                  |
| `auth_sessions`             | `first_ip`, `last_ip`, `user_agent_summary`, `device_label`, `platform`                        | Network / Device PII       | Normalized and truncated before storage (`ipAddress` max 64 chars, `deviceLabel` max 100 chars, `userAgentSummary` max 512 chars in `src/modules/sessions/session.service.ts`). `first_ip`, `last_ip`, and `user_agent_summary` are stripped by `toSessionSummary` and never returned by `/api/v1/sessions`. |
| `refresh_tokens`            | `token_hash`                                                                                   | Credential digest          | SHA-256 hex digest of 32-byte random token (`src/modules/sessions/session.service.ts`). Raw token is never stored.                                                                                                                                                                                           |
| `auth_challenges`           | `target_email`, `secret_hash`                                                                  | Direct PII + Secret digest | `target_email` stores normalized email; `secret_hash` stores SHA-256 digest of 32-byte password-reset token (`src/modules/auth/auth.service.ts`).                                                                                                                                                            |
| `security_events`           | `user_id`, `session_id`, `metadata`                                                            | Security audit log         | Schema comment (`src/db/schema/security-events.ts`) and `SecurityEventRepository` forbid storing passwords, OTPs, JWTs, refresh tokens, or recovery secrets in `metadata`.                                                                                                                                   |
| `notification_suppressions` | `destination_fingerprint`                                                                      | Pseudonymized PII          | Stores a keyed fingerprint of the normalized destination rather than the raw email address (`src/db/schema/notification-suppressions.ts`).                                                                                                                                                                   |

## Account suspension, soft deletion & FK survival rules

Writespace uses **account suspension** (`DELETE /api/v1/users/:id` → `UserService.deleteUser`) rather than physical row deletion for user accounts:

- **What happens on `DELETE /api/v1/users/:id` (`src/modules/users/user.service.ts`):**
  1. `users.status` is set to `'suspended'`.
  2. All active `auth_sessions` and `refresh_tokens` for the user are revoked atomically (`revoke_reason: "account_suspended"`).
  3. An `account.suspended` event is recorded in `security_events` (triggering a final mandatory security alert email).
  4. Subsequent login attempts (`AuthService.ensureAccountIsActive`), token refreshes (`RefreshTokenRepository.rotate`), access-token requests (`SessionService.isSessionValidForAccess`), profile lookups (`UserService.getUserProfile`), user searches (`UserService.searchUsers`), and non-security notification emails (`NotificationEmailHandler.deliver`) are immediately blocked or hidden.
- **If a `users` row is ever hard-deleted (after removing authored content/comments):**
  - **Cascaded (deleted):** `follows`, `auth_identities`, `auth_sessions` (and `refresh_tokens`), `auth_challenges`, `content_mentions` (where user is mentioned), `content_reactions`, `comment_reactions`, `content_saves`, `content_shares`, `interaction_events`, `notifications` (where user is `recipient_user_id`), `notification_groups`, `notification_preferences`, `notification_user_settings`.
  - **Anonymized (`ON DELETE SET NULL`):** `security_events.user_id`, `outbox_events.actor_id`, `notifications.actor_user_id`, `notification_group_events.actor_user_id`, and `notification_deliveries.recipient_user_id` automatically become `NULL`, preserving operational and audit history without orphaned foreign keys.
- **Notification soft deletion (`DELETE /api/v1/notifications/:notificationId`):** Sets `notifications.deleted_at = now()` (`NotificationRepository.deleteForRecipient`). The row is hidden from all inbox queries (`WHERE deleted_at IS NULL`), while preserving `notification_deliveries` and `notification_delivery_attempts` history.

## Redis & BullMQ data retention windows

| Store / Queue                                                                   | Key Pattern / Queue Name          | Retention / TTL Policy                                                                                                                                                                                                                                                                                                          | Source File                                                                               |
| :------------------------------------------------------------------------------ | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------- |
| **Redis (Registration OTP)**                                                    | `auth:register:<email>`           | **10 minutes** (`EX: 600`), or deleted immediately on successful verification via `redis.getDel()`                                                                                                                                                                                                                              | `src/modules/auth/auth.service.ts`                                                        |
| **Redis (OAuth2 State)**                                                        | `oauth:state:<provider>:<sha256>` | **5 minutes** (`EX: 300`), or deleted immediately on callback verification via `redis.getDel()`                                                                                                                                                                                                                                 | `src/modules/auth/oauth-state.store.ts`                                                   |
| **Redis (Rate Limiters)**                                                       | `rl:<prefix>:*`                   | **10 minutes** (`email-verification-email`), **15 minutes** (`api`, `login`, `login-email`, `email-verification`, `reset-password`), or **60 minutes** (`register`, `register-email`, `forgot-password`, `forgot-password-email`)                                                                                               | `src/shared/middlewares/rate-limit.middleware.ts`, `src/config/env.ts`                    |
| **BullMQ (`email-queue`)**                                                      | `bull:email-queue:*`              | Completed jobs: **deleted immediately** (`removeOnComplete: true`).<br>Failed OTP & password-reset jobs: **deleted immediately after max attempts** (`removeOnFail: true` in `notification.service.ts`).<br>Other failed email jobs: retained for **24 hours** or **5,000 jobs** (`removeOnFail: { age: 86400, count: 5000 }`). | `src/shared/queues/email.queue.ts`, `src/modules/notification/notification.service.ts`    |
| **BullMQ (`media-cleanup`)**                                                    | `bull:media-cleanup:*`            | Completed jobs: **deleted immediately** (`removeOnComplete: true`).<br>Failed jobs: **retained indefinitely** (`removeOnFail: false`) so failed Cloudinary `publicId` deletions can be inspected and retried.                                                                                                                   | `src/shared/queues/media.queue.ts`                                                        |
| **BullMQ (`notification-events-queue` & `notification-delivery-events-queue`)** | `bull:notification-*-queue:*`     | Completed jobs: retained for **24 hours** or **10,000 jobs** (`removeOnComplete: { age: 86400, count: 10000 }`).<br>Failed jobs: retained for **7 days** or **50,000 jobs** (`removeOnFail: { age: 604800, count: 50000 }`). Payloads contain only `{ eventId }`.                                                               | `src/shared/queues/notification-events.queue.ts`, `notification-delivery-events.queue.ts` |

## Key decisions & rationale

- **Why override `removeOnFail: true` on OTP and password-reset email jobs?** `email-queue` payloads (`IEmailPayload`) contain the rendered HTML and plain-text email body (`src/modules/notification/interface/email.interface.ts`). For ordinary welcome or profile-update emails, retaining failed jobs in Redis for 24 hours (`FAILED_EMAIL_JOB_RETENTION`) helps debug SMTP outages. For `sendOtpEmail` and `sendPasswordResetEmail` (`src/modules/notification/notification.service.ts`), the email body contains a live 6-digit OTP or 32-byte password reset link, so `removeOnFail: true` purges the payload from Redis as soon as BullMQ exhausts its retry attempts.

## Gotchas & edge cases

- **No automated PostgreSQL TTL cleanup job exists in v1 for `outbox_events`, `processed_events`, or `auth_sessions`:** Although `processed_events` (`processed_events_processed_at_idx`) and `refresh_tokens` (`refresh_tokens_expiry_idx`) include B-tree indexes designed to support periodic retention cleanup, no background worker in v1 automatically purges old `PUBLISHED` rows from `outbox_events`, old rows from `processed_events`, or expired rows from `auth_sessions` / `refresh_tokens`.

## Related

- [Database Schema Reference](schema.md)
- [Secrets & Credential Hashing](../security/secrets-management.md)
- [Data Protection, CSRF & Input Sanitization](../security/data-protection.md)
- [ADR-0003: Transactional Outbox & Decoupled `processed_events`](../decisions/ADR-0003-transactional-outbox-and-idempotency.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
