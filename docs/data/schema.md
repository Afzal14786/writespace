---
description: Complete reference for all 8 PostgreSQL enums, 30 application tables, foreign keys, check constraints, and B-tree indexes in Writespace.
---

# Database Schema Reference

![Data and Storage section banner](../assets/banners/data.svg)

> **Purpose:** Provide a complete, column-by-column and index-by-index reference for every PostgreSQL enum and table defined in `src/db/schema/` and `drizzle/0000_initial_schema.sql`.
> **Audience:** Internal backend developers and database maintainers.
> **Prerequisites:** Read [Domain Model & Entities](../concepts/domain-model.md).

## Overview

Writespace's relational schema consists of **8 PostgreSQL enums** and **30 application tables** in the `public` schema (`src/db/schema/index.ts`, `drizzle/0000_initial_schema.sql`), plus Drizzle Kit's migration tracking table `drizzle.__drizzle_migrations` (`drizzle.config.ts`). All timestamps use `timestamp with time zone` (`timestamptz`), and primary keys use `uuid` (`gen_random_uuid()`), composite UUID pairs, or `serial` integers (`content_shares`, `interaction_events`).

To keep the entity-relationship diagrams readable, the 30 tables are split across three domain diagrams below.

## PostgreSQL enums (`public`)

All 8 native PostgreSQL `ENUM` types are created at the top of `drizzle/0000_initial_schema.sql`:

| Enum Name                       | Allowed Values                                                                                                                                                | Defined In                            | Used By (`table.column`)                                             |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------ | :------------------------------------------------------------------- |
| `user_role`                     | `'user'`, `'admin'`                                                                                                                                           | `src/db/schema/users.ts`              | `users.role`                                                         |
| `user_status`                   | `'active'`, `'suspended'`, `'banned'`                                                                                                                         | `src/db/schema/users.ts`              | `users.status`                                                       |
| `content_item_type`             | `'post'`, `'article'`                                                                                                                                         | `src/db/schema/content-items.ts`      | `content_items.content_type`                                         |
| `content_status`                | `'draft'`, `'scheduled'`, `'published'`                                                                                                                       | `src/db/schema/content-items.ts`      | `content_items.status`                                               |
| `reaction_type`                 | `'like'`, `'love'`, `'laugh'`, `'celebrate'`, `'support'`, `'sad'`, `'angry'`                                                                                 | `src/db/schema/content-reactions.ts`  | `content_reactions.reaction_type`, `comment_reactions.reaction_type` |
| `interaction_event_target_type` | `'CONTENT_ITEM'`, `'COMMENT'`, `'USER'`                                                                                                                       | `src/db/schema/interaction-events.ts` | `interaction_events.target_type`                                     |
| `interaction_event_type`        | `'reaction.added'`, `'reaction.changed'`, `'reaction.removed'`, `'follow.created'`, `'follow.removed'`, `'save.created'`, `'save.removed'`, `'share.created'` | `src/db/schema/interaction-events.ts` | `interaction_events.event_type`                                      |
| `outbox_event_status`           | `'PENDING'`, `'PROCESSING'`, `'PUBLISHED'`, `'FAILED'`                                                                                                        | `src/db/schema/outbox-events.ts`      | `outbox_events.status`                                               |

---

## Group 1: Identity, sessions & security (7 tables)

**Diagram: Identity, Sessions & Security Schema ER**

```mermaid
erDiagram
  USERS ||--o{ FOLLOWS : "follower_id / following_id (CASCADE)"
  USERS ||--o{ AUTH_IDENTITIES : "user_id (CASCADE)"
  USERS ||--o{ AUTH_SESSIONS : "user_id (CASCADE)"
  AUTH_SESSIONS ||--o{ REFRESH_TOKENS : "session_id (CASCADE)"
  REFRESH_TOKENS ||--o| REFRESH_TOKENS : "parent_token_id / replaced_by_token_id (SET NULL)"
  USERS ||--o{ AUTH_CHALLENGES : "user_id (CASCADE)"
  USERS ||--o{ SECURITY_EVENTS : "user_id (SET NULL)"
  AUTH_SESSIONS ||--o{ SECURITY_EVENTS : "session_id (SET NULL)"

  USERS {
    uuid id PK
    text email UK
    text username UK
    user_status status
    user_role role
    int total_posts
    int total_followers
  }
  FOLLOWS {
    uuid follower_id PK,FK
    uuid following_id PK,FK
    timestamptz created_at
  }
  AUTH_IDENTITIES {
    uuid id PK
    uuid user_id FK
    text provider
    text provider_subject
    text password_hash
  }
  AUTH_SESSIONS {
    uuid id PK
    uuid user_id FK
    text client_type
    timestamptz idle_expires_at
    timestamptz absolute_expires_at
    timestamptz revoked_at
  }
  REFRESH_TOKENS {
    uuid id PK
    uuid session_id FK
    text token_hash UK
    uuid parent_token_id FK
    uuid replaced_by_token_id FK
    timestamptz consumed_at
    timestamptz reuse_detected_at
  }
  AUTH_CHALLENGES {
    uuid id PK
    uuid user_id FK
    text purpose
    text target_email
    text secret_hash UK
  }
  SECURITY_EVENTS {
    uuid id PK
    uuid user_id FK
    uuid session_id FK
    text event_type
    text outcome
  }
```

## 1. users (`src/db/schema/users.ts`)

Stores account identity, profile fields, external social links, denormalized counters, and login state.

**PII columns:** `fullname`, `email`, `username`, `bio`, `headline`, `location`, `profile_image_url`, `banner_image_url`, and all 10 external profile link columns (`youtube` through `codeforces`).

| Column                                                                                                                    | Type          | Nullable | Default                                                   | Constraints & Foreign Keys                                   |
| ------------------------------------------------------------------------------------------------------------------------- | ------------- | -------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| `id`                                                                                                                      | `uuid`        | NOT NULL | `gen_random_uuid()`                                       | PRIMARY KEY                                                  |
| `fullname`                                                                                                                | `text`        | NOT NULL | —                                                         | PII                                                          |
| `email`                                                                                                                   | `text`        | NOT NULL | —                                                         | PII; UNIQUE (`users_email_unique`)                           |
| `password_hash`                                                                                                           | `text`        | Nullable | `NULL`                                                    | Nullable for OAuth-only accounts; stripped from `PublicUser` |
| `username`                                                                                                                | `text`        | NOT NULL | —                                                         | PII; UNIQUE (`users_username_unique`)                        |
| `bio`, `headline`, `location`                                                                                             | `text`        | Nullable | `''`                                                      | PII profile text                                             |
| `profile_image_url`                                                                                                       | `text`        | Nullable | `'https://api.dicebear.com/7.x/adventurer/svg?seed=mail'` | PII avatar URL                                               |
| `profile_image_public_id`                                                                                                 | `text`        | Nullable | `''`                                                      | Cloudinary asset ID; stripped from `PublicProfile`           |
| `banner_image_url`, `banner_image_public_id`                                                                              | `text`        | Nullable | `''`                                                      | Banner URL and Cloudinary asset ID                           |
| `youtube`, `instagram`, `facebook`, `twitter`, `github`, `website`, `linkedin`, `leetcode`, `geeksforgeeks`, `codeforces` | `text`        | Nullable | `''`                                                      | PII external profile URLs                                    |
| `total_posts`, `total_reads`, `total_followers`, `total_following`                                                        | `integer`     | NOT NULL | `0`                                                       | Denormalized counters updated inside transactions            |
| `status`                                                                                                                  | `user_status` | NOT NULL | `'active'`                                                | `'active'`, `'suspended'`, `'banned'`                        |
| `role`                                                                                                                    | `user_role`   | NOT NULL | `'user'`                                                  | `'user'`, `'admin'`                                          |
| `login_attempts`                                                                                                          | `integer`     | NOT NULL | `0`                                                       | Stripped from `PublicUser`                                   |
| `lock_until`                                                                                                              | `bigint`      | Nullable | `NULL`                                                    | Stripped from `PublicUser`                                   |
| `google_auth`, `github_auth`                                                                                              | `boolean`     | NOT NULL | `false`                                                   | Legacy OAuth flags; stripped from `PublicUser`               |
| `created_at`, `updated_at`                                                                                                | `timestamptz` | NOT NULL | `now()`                                                   | `$onUpdate` refreshes `updated_at`                           |

## 2. follows (`src/db/schema/follows.ts`)

| Column         | Type          | Nullable | Default | Constraints & Foreign Keys                                                                |
| -------------- | ------------- | -------- | ------- | ----------------------------------------------------------------------------------------- |
| `follower_id`  | `uuid`        | NOT NULL | —       | Composite PRIMARY KEY (`follower_id`, `following_id`); FK -> `users.id` ON DELETE CASCADE |
| `following_id` | `uuid`        | NOT NULL | —       | Composite PRIMARY KEY (`follower_id`, `following_id`); FK -> `users.id` ON DELETE CASCADE |
| `created_at`   | `timestamptz` | NOT NULL | `now()` | —                                                                                         |

**Indexes:**

- `follows_follower_id_following_id_pk` (PRIMARY KEY): Prevents duplicate follows and serves outgoing "who does this user follow?" lookups (`WHERE follower_id = ?`).
- `follows_following_created_idx` (`(following_id, created_at)`): Serves reverse "who follows this user?" queries ordered chronologically.

## 3. auth_identities (`src/db/schema/auth-identities.ts`)

| Column                     | Type          | Nullable | Default             | Constraints & Foreign Keys                                        |
| -------------------------- | ------------- | -------- | ------------------- | ----------------------------------------------------------------- |
| `id`                       | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                       |
| `user_id`                  | `uuid`        | NOT NULL | —                   | FK -> `users.id` ON DELETE CASCADE                                |
| `provider`                 | `text`        | NOT NULL | —                   | CHECK (`provider IN ('password', 'google', 'github')`)            |
| `provider_subject`         | `text`        | Nullable | `NULL`              | Immutable Google/GitHub subject ID; `NULL` for `'password'`       |
| `password_hash`            | `text`        | Nullable | `NULL`              | Populated only for `'password'`; `NULL` for `'google'`/`'github'` |
| `last_used_at`             | `timestamptz` | Nullable | `NULL`              | —                                                                 |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL | `now()`             | —                                                                 |

**Check constraints & indexes:**

- `auth_identities_credentials_check`: Enforces that `'password'` rows have `password_hash IS NOT NULL AND provider_subject IS NULL`, and `'google'`/`'github'` rows have `provider_subject IS NOT NULL AND password_hash IS NULL`.
- `auth_identities_provider_subject_uq` (UNIQUE (`provider`, `provider_subject`) WHERE `provider_subject IS NOT NULL`): Ensures a Google or GitHub account links to at most one Writespace user.
- `auth_identities_user_password_uq` (UNIQUE (`user_id`) WHERE `provider = 'password'`): Ensures a user has at most one password credential.
- `auth_identities_user_idx` (`(user_id)`): Supports loading all linked identities for a user.

## 4. auth_sessions (`src/db/schema/auth-sessions.ts`)

**PII columns:** `first_ip`, `last_ip`, `user_agent_summary`, `device_label`, `platform`.

| Column                                           | Type          | Nullable | Default             | Constraints & Foreign Keys                                         |
| ------------------------------------------------ | ------------- | -------- | ------------------- | ------------------------------------------------------------------ |
| `id`                                             | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                        |
| `user_id`                                        | `uuid`        | NOT NULL | —                   | FK -> `users.id` ON DELETE CASCADE                                 |
| `client_type`                                    | `text`        | NOT NULL | `'web'`             | CHECK (`client_type IN ('web', 'native')`)                         |
| `platform`, `device_label`, `user_agent_summary` | `text`        | Nullable | `NULL`              | PII descriptive client metadata                                    |
| `first_ip`, `last_ip`                            | `text`        | Nullable | `NULL`              | PII client IP addresses (stripped from `SessionSummary`)           |
| `auth_time`, `created_at`, `last_seen_at`        | `timestamptz` | NOT NULL | `now()`             | —                                                                  |
| `auth_methods`                                   | `text[]`      | NOT NULL | `ARRAY[]::text[]`   | e.g., `['password']`, `['google']`                                 |
| `assurance_level`                                | `integer`     | NOT NULL | `1`                 | CHECK (`assurance_level BETWEEN 1 AND 3`)                          |
| `last_refresh_at`                                | `timestamptz` | Nullable | `NULL`              | Updated on refresh token rotation                                  |
| `idle_expires_at`                                | `timestamptz` | NOT NULL | —                   | CHECK (`idle_expires_at <= absolute_expires_at`)                   |
| `absolute_expires_at`                            | `timestamptz` | NOT NULL | —                   | CHECK (`absolute_expires_at > created_at`)                         |
| `revoked_at`                                     | `timestamptz` | Nullable | `NULL`              | Non-null when logged out or revoked                                |
| `revoke_reason`                                  | `text`        | Nullable | `NULL`              | e.g., `'user_logout'`, `'refresh_token_reuse'`, `'password_reset'` |

**Indexes:**

- `auth_sessions_active_user_idx` (`(user_id, created_at DESC)` WHERE `revoked_at IS NULL`): Partial index accelerating `GET /api/v1/sessions` and bulk session revocation queries.
- `auth_sessions_user_created_idx` (`(user_id, created_at DESC)`): Supports full session history queries per user.

## 5. refresh_tokens (`src/db/schema/refresh-tokens.ts`)

| Column                                           | Type          | Nullable | Default             | Constraints & Foreign Keys                                                   |
| ------------------------------------------------ | ------------- | -------- | ------------------- | ---------------------------------------------------------------------------- |
| `id`                                             | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                                  |
| `session_id`                                     | `uuid`        | NOT NULL | —                   | FK -> `auth_sessions.id` ON DELETE CASCADE                                   |
| `token_hash`                                     | `text`        | NOT NULL | —                   | SHA-256 digest of 32-byte hex token; UNIQUE (`refresh_tokens_token_hash_uq`) |
| `parent_token_id`                                | `uuid`        | Nullable | `NULL`              | Self-FK -> `refresh_tokens.id` ON DELETE SET NULL                            |
| `replaced_by_token_id`                           | `uuid`        | Nullable | `NULL`              | Self-FK -> `refresh_tokens.id` ON DELETE SET NULL                            |
| `issued_at`, `created_at`                        | `timestamptz` | NOT NULL | `now()`             | —                                                                            |
| `expires_at`                                     | `timestamptz` | NOT NULL | —                   | CHECK (`expires_at > issued_at`)                                             |
| `consumed_at`, `revoked_at`, `reuse_detected_at` | `timestamptz` | Nullable | `NULL`              | Lifecycle timestamps                                                         |

**Indexes:**

- `refresh_tokens_token_hash_uq` (UNIQUE (`token_hash`)): Primary lookup index during `POST /api/v1/auth/refresh-token` and `/logout`.
- `refresh_tokens_parent_uq` (UNIQUE (`parent_token_id`) WHERE `parent_token_id IS NOT NULL`) & `refresh_tokens_replacement_uq` (UNIQUE (`replaced_by_token_id`) WHERE `replaced_by_token_id IS NOT NULL`): Enforce a strict 1:1 linear rotation chain with no branching successors.
- `refresh_tokens_session_issued_idx` (`(session_id, issued_at DESC)`): Supports session-wide token invalidation.
- `refresh_tokens_expiry_idx` (`(expires_at)`): Supports expired token cleanup scans.

## 6. auth_challenges (`src/db/schema/auth-challenges.ts`)

**PII columns:** `target_email`.

| Column                      | Type          | Nullable | Default             | Constraints & Foreign Keys                                                                    |
| --------------------------- | ------------- | -------- | ------------------- | --------------------------------------------------------------------------------------------- |
| `id`                        | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                                                   |
| `user_id`                   | `uuid`        | Nullable | `NULL`              | FK -> `users.id` ON DELETE CASCADE                                                            |
| `purpose`                   | `text`        | NOT NULL | —                   | CHECK (`purpose IN ('registration', 'email_verification', 'password_reset', 'email_change')`) |
| `target_email`              | `text`        | NOT NULL | —                   | PII normalized email                                                                          |
| `secret_hash`               | `text`        | NOT NULL | —                   | UNIQUE (`auth_challenges_secret_hash_uq`)                                                     |
| `attempts`                  | `integer`     | NOT NULL | `0`                 | CHECK (`attempts >= 0 AND max_attempts > 0`)                                                  |
| `max_attempts`              | `integer`     | NOT NULL | `5`                 | —                                                                                             |
| `expires_at`                | `timestamptz` | NOT NULL | —                   | —                                                                                             |
| `consumed_at`, `revoked_at` | `timestamptz` | Nullable | `NULL`              | —                                                                                             |
| `created_at`                | `timestamptz` | NOT NULL | `now()`             | —                                                                                             |

**Indexes:**

- `auth_challenges_secret_hash_uq` (UNIQUE (`secret_hash`)): Used by `AuthService.resetPassword` to lock and consume password-reset challenges.
- `auth_challenges_active_lookup_idx` (`(target_email, purpose, created_at DESC)` WHERE `consumed_at IS NULL AND revoked_at IS NULL`): Partial index for looking up active challenges by email and purpose.
- `auth_challenges_user_idx` (`(user_id)`): Supports cascade deletes and user challenge lookups.

## 7. security_events (`src/db/schema/security-events.ts`)

| Column        | Type          | Nullable | Default             | Constraints & Foreign Keys                                                 |
| ------------- | ------------- | -------- | ------------------- | -------------------------------------------------------------------------- |
| `id`          | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                                |
| `user_id`     | `uuid`        | Nullable | `NULL`              | FK -> `users.id` ON DELETE SET NULL (survives account deletion)            |
| `session_id`  | `uuid`        | Nullable | `NULL`              | FK -> `auth_sessions.id` ON DELETE SET NULL                                |
| `event_type`  | `text`        | NOT NULL | —                   | e.g., `'auth.login'`, `'password.reset'`, `'refresh_token.reuse_detected'` |
| `outcome`     | `text`        | NOT NULL | —                   | `'success'`, `'detected'`                                                  |
| `reason`      | `text`        | Nullable | `NULL`              | Descriptive audit reason                                                   |
| `metadata`    | `jsonb`       | NOT NULL | `'{}'::jsonb`       | Safe descriptive metadata only (no secrets)                                |
| `occurred_at` | `timestamptz` | NOT NULL | `now()`             | —                                                                          |

**Indexes:**

- `security_events_user_occurred_idx` (`(user_id, occurred_at DESC)`)
- `security_events_session_occurred_idx` (`(session_id, occurred_at DESC)`)
- `security_events_type_occurred_idx` (`(event_type, occurred_at DESC)`)

## Group 2: Shared content & social interactions (13 tables)

**Diagram: Shared Content & Interactions Schema ER**

```mermaid
erDiagram
  USERS ||--o{ CONTENT_ITEMS : "author_id (RESTRICT)"
  CONTENT_ITEMS ||--o| POSTS : "id (CASCADE)"
  CONTENT_ITEMS ||--o| ARTICLES : "id (CASCADE)"
  POSTS ||--o{ POST_MEDIA : "post_id (CASCADE)"
  CONTENT_ITEMS ||--o{ CONTENT_MENTIONS : "content_item_id (CASCADE)"
  USERS ||--o{ CONTENT_MENTIONS : "mentioned_user_id (CASCADE)"
  CONTENT_ITEMS ||--o{ COMMENTS : "content_item_id (CASCADE)"
  USERS ||--o{ COMMENTS : "author_id (RESTRICT)"
  COMMENTS ||--o{ COMMENTS : "parent_comment_id (CASCADE)"
  CONTENT_ITEMS ||--o{ CONTENT_REACTIONS : "content_item_id (CASCADE)"
  COMMENTS ||--o{ COMMENT_REACTIONS : "comment_id (CASCADE)"
  CONTENT_ITEMS ||--o{ CONTENT_SAVES : "content_item_id (CASCADE)"
  CONTENT_ITEMS ||--o{ CONTENT_SHARES : "content_item_id (CASCADE)"
  USERS ||--o{ INTERACTION_EVENTS : "actor_id (CASCADE)"
  ARTICLES ||--o{ ARTICLE_MEDIA : "article_id (SET NULL)"
  USERS ||--o{ ARTICLE_MEDIA : "user_id (CASCADE)"
  USERS ||--o{ CONTENT_REPORTS : "reporter_id (CASCADE)"

  CONTENT_ITEMS {
    uuid id PK
    content_item_type content_type
    uuid author_id FK
    content_status status
    timestamptz publish_date
    int reaction_count
    int comment_count
    int share_count
    int version
  }
  POSTS {
    uuid id PK,FK
    jsonb content_document
    text_array tags
  }
  ARTICLES {
    uuid id PK,FK
    text title
    text slug UK
    jsonb content_document
    int read_time
  }
  POST_MEDIA {
    uuid id PK
    uuid post_id FK
    int position
    text url
    text public_id
  }
  CONTENT_MENTIONS {
    uuid id PK
    uuid content_item_id FK
    uuid mentioned_user_id FK
  }
  COMMENTS {
    uuid id PK
    uuid content_item_id FK
    uuid author_id FK
    uuid parent_comment_id FK
    int reaction_count
    int reply_count
  }
  CONTENT_REACTIONS {
    uuid content_item_id PK,FK
    uuid user_id PK,FK
    reaction_type reaction_type
  }
  COMMENT_REACTIONS {
    uuid comment_id PK,FK
    uuid user_id PK,FK
    reaction_type reaction_type
  }
  CONTENT_SAVES {
    uuid content_item_id PK,FK
    uuid user_id PK,FK
  }
  CONTENT_SHARES {
    serial id PK
    uuid user_id FK
    uuid content_item_id FK
    text platform
  }
  INTERACTION_EVENTS {
    serial id PK
    uuid actor_id FK
    interaction_event_type event_type
    interaction_event_target_type target_type
    uuid target_id
  }
  ARTICLE_MEDIA {
    uuid id PK
    uuid user_id FK
    uuid article_id FK
    text url
    text public_id UK
  }
  CONTENT_REPORTS {
    uuid id PK
    uuid reporter_id FK
    text target_type
    uuid target_id
    text reason
    text status
  }
```

## 8. content_items (`src/db/schema/content-items.ts`)

| Column                                                         | Type                | Nullable | Default             | Constraints & Foreign Keys                                  |
| -------------------------------------------------------------- | ------------------- | -------- | ------------------- | ----------------------------------------------------------- |
| `id`                                                           | `uuid`              | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                 |
| `content_type`                                                 | `content_item_type` | NOT NULL | —                   | `'post'` or `'article'`                                     |
| `author_id`                                                    | `uuid`              | NOT NULL | —                   | FK -> `users.id` ON DELETE RESTRICT                         |
| `status`                                                       | `content_status`    | NOT NULL | `'draft'`           | `'draft'`, `'scheduled'`, `'published'`                     |
| `scheduled_at`                                                 | `timestamptz`       | Nullable | `NULL`              | CHECK (`status <> 'scheduled' OR scheduled_at IS NOT NULL`) |
| `publish_date`                                                 | `timestamptz`       | Nullable | `NULL`              | Set when `status = 'published'`                             |
| `view_count`, `reaction_count`, `comment_count`, `share_count` | `integer`           | NOT NULL | `0`                 | CHECK (all counters >= 0 AND `version >= 1`)                |
| `version`                                                      | `integer`           | NOT NULL | `1`                 | Optimistic concurrency version                              |
| `created_at`, `updated_at`                                     | `timestamptz`       | NOT NULL | `now()`             | —                                                           |

**Indexes:**

- `content_items_status_publish_date_id_idx` (`(status, publish_date, id)`): Drives keyset cursor pagination (`(publish_date, id) < (?, ?)`) on published Post and Article feeds.
- `content_items_status_scheduled_at_idx` (`(status, scheduled_at)`): Prepared for scanning due `'scheduled'` items.
- `content_items_author_created_idx` (`(author_id, created_at)`): Serves author-filtered content queries.
- `content_items_author_type_status_updated_idx` (`(author_id, content_type, status, updated_at)`): Serves author-scoped draft and scheduled queries (`GET /api/v1/posts/me`, `GET /api/v1/articles/me`).

## 9. posts (`src/db/schema/posts.ts`)

| Column             | Type     | Nullable | Default                              | Constraints & Foreign Keys                              |
| ------------------ | -------- | -------- | ------------------------------------ | ------------------------------------------------------- |
| `id`               | `uuid`   | NOT NULL | —                                    | PRIMARY KEY; FK -> `content_items.id` ON DELETE CASCADE |
| `content_document` | `jsonb`  | NOT NULL | `'{"version":1,"blocks":[]}'::jsonb` | ContentDocument JSONB                                   |
| `tags`             | `text[]` | NOT NULL | `'{}'`                               | Up to 5 tags enforced in DTO                            |

- **Indexes (`posts`):** `posts_tags_gin_idx` (`USING gin (tags)`) accelerates tag-pill filtering (`?tag=<name>`).

## 10. articles (`src/db/schema/articles.ts`)

| Column                                                                                   | Type      | Nullable | Default                              | Constraints & Foreign Keys                              |
| ---------------------------------------------------------------------------------------- | --------- | -------- | ------------------------------------ | ------------------------------------------------------- |
| `id`                                                                                     | `uuid`    | NOT NULL | —                                    | PRIMARY KEY; FK -> `content_items.id` ON DELETE CASCADE |
| `title`                                                                                  | `text`    | NOT NULL | —                                    | 5–200 chars enforced in DTO                             |
| `slug`                                                                                   | `text`    | NOT NULL | —                                    | UNIQUE (`articles_slug_unique`)                         |
| `subtitle`, `excerpt`                                                                    | `text`    | Nullable | `NULL`                               | Up to 300 chars enforced in DTO                         |
| `content_document`                                                                       | `jsonb`   | NOT NULL | `'{"version":1,"blocks":[]}'::jsonb` | ContentDocument JSONB                                   |
| `tags`                                                                                   | `text[]`  | NOT NULL | `'{}'`                               | Up to 5 tags                                            |
| `read_time`                                                                              | `integer` | NOT NULL | `0`                                  | Minutes at 200 WPM (`>= 1` when calculated)             |
| `cover_image_url`, `cover_image_public_id`, `cover_image_alt_text`, `cover_image_credit` | `text`    | Nullable | `NULL`                               | Optional cover image metadata                           |

- **Indexes (`articles`):** `articles_tags_gin_idx` (`USING gin (tags)`) accelerates tag-pill filtering (`?tag=<name>`).

## 11. post_media (`src/db/schema/post-media.ts`)

| Column       | Type          | Nullable | Default             | Constraints & Foreign Keys                                   |
| ------------ | ------------- | -------- | ------------------- | ------------------------------------------------------------ |
| `id`         | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                  |
| `post_id`    | `uuid`        | NOT NULL | —                   | FK -> `posts.id` ON DELETE CASCADE                           |
| `url`        | `text`        | NOT NULL | —                   | Public image URL                                             |
| `public_id`  | `text`        | Nullable | `NULL`              | Cloudinary `public_id` (`NULL` for seeded Unsplash fixtures) |
| `position`   | `integer`     | NOT NULL | —                   | 0..4 display order                                           |
| `alt_text`   | `text`        | Nullable | `NULL`              | —                                                            |
| `created_at` | `timestamptz` | NOT NULL | `now()`             | —                                                            |

**Indexes:**

- `post_media_post_position_uidx` (UNIQUE (`post_id`, `position`)): Prevents duplicate positions within a Post and orders `getMediaByPostIds` batch reads.
- `post_media_post_idx` (`(post_id)`): Supports foreign-key lookups.

## 12. article_media (`src/db/schema/article-media.ts`)

Tracks inline images uploaded from the Article block editor (`POST /api/v1/articles/media/upload`) so ownership is verified before embedding and abandoned uploads (`article_id IS NULL`) can be swept asynchronously.

| Column       | Type          | Nullable   | Default             | Constraints & Foreign Keys                                             |
| :----------- | :------------ | :--------- | :------------------ | :--------------------------------------------------------------------- |
| `id`         | `uuid`        | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`                                                          |
| `user_id`    | `uuid`        | `NOT NULL` | —                   | `FK -> users.id ON DELETE CASCADE`                                     |
| `article_id` | `uuid`        | Nullable   | `NULL`              | `FK -> articles.id ON DELETE SET NULL`                                 |
| `url`        | `text`        | `NOT NULL` | —                   | Public HTTPS delivery URL returned by Cloudinary                       |
| `public_id`  | `text`        | `NOT NULL` | —                   | Cloudinary asset identifier; `UNIQUE` (`article_media_public_id_uidx`) |
| `created_at` | `timestamptz` | `NOT NULL` | `now()`             | —                                                                      |

- **Indexes:**
  - `article_media_public_id_uidx` (`UNIQUE (public_id)`): Prevents duplicate registration of the same Cloudinary asset.
  - `article_media_article_idx` (`(article_id)`): Supports loading or unlinking all inline media attached to an Article.
  - `article_media_user_created_idx` (`(user_id, created_at)`): Supports per-user upload lookups and abandoned-upload cleanup.

## 13. content_reports (`src/db/schema/content-reports.ts`)

Stores user-submitted abuse reports for Comments, Posts, and Articles. Uses `text` + SQL `CHECK` constraints rather than `pgEnum` and omits a foreign key on `target_id` because targets are polymorphic.

| Column                     | Type          | Nullable   | Default             | Constraints & Foreign Keys                                                                                            |
| :------------------------- | :------------ | :--------- | :------------------ | :-------------------------------------------------------------------------------------------------------------------- |
| `id`                       | `uuid`        | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`                                                                                                         |
| `reporter_id`              | `uuid`        | `NOT NULL` | —                   | `FK -> users.id ON DELETE CASCADE`                                                                                    |
| `target_type`              | `text`        | `NOT NULL` | —                   | `CHECK (target_type IN ('CONTENT_ITEM', 'COMMENT'))` (`content_reports_target_type_check`)                            |
| `target_id`                | `uuid`        | `NOT NULL` | —                   | Polymorphic UUID of `content_items.id` or `comments.id` (no FK)                                                       |
| `reason`                   | `text`        | `NOT NULL` | —                   | `CHECK (reason IN ('spam', 'harassment', 'hate_speech', 'misinformation', 'other'))` (`content_reports_reason_check`) |
| `details`                  | `text`        | Nullable   | `NULL`              | Optional context from reporter                                                                                        |
| `status`                   | `text`        | `NOT NULL` | `'open'`            | `CHECK (status IN ('open', 'reviewed', 'dismissed'))` (`content_reports_status_check`)                                |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL` | `now()`             | `$onUpdate` refreshes `updated_at`                                                                                    |

- **Indexes:**
  - `content_reports_reporter_target_uidx` (`UNIQUE (reporter_id, target_type, target_id)`): Prevents duplicate reports from the same user against the same item.
  - `content_reports_status_created_idx` (`(status, created_at)`): Drives the moderation queue sorted by status and age.
  - `content_reports_target_idx` (`(target_type, target_id)`): Supports counting distinct reports on a target.

## 14. content_mentions (`src/db/schema/content-mentions.ts`)

| Column              | Type          | Nullable | Default             | Constraints & Foreign Keys                 |
| ------------------- | ------------- | -------- | ------------------- | ------------------------------------------ |
| `id`                | `uuid`        | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                |
| `content_item_id`   | `uuid`        | NOT NULL | —                   | FK -> `content_items.id` ON DELETE CASCADE |
| `mentioned_user_id` | `uuid`        | NOT NULL | —                   | FK -> `users.id` ON DELETE CASCADE         |
| `created_at`        | `timestamptz` | NOT NULL | `now()`             | —                                          |

**Indexes:**

- `content_mentions_item_user_uidx` (UNIQUE (`content_item_id`, `mentioned_user_id`)): Guarantees at most one mention record (and one notification) per user per content item.
- `content_mentions_user_created_idx` (`(mentioned_user_id, created_at)`): Supports reverse "where was this user mentioned?" lookups.

## 15. comments (`src/db/schema/comments.ts`)

| Column                          | Type            | Nullable   | Default             | Constraints & Foreign Keys                                                                                       |
| ------------------------------- | --------------- | ---------- | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `id`                            | `uuid`          | NOT NULL   | `gen_random_uuid()` | PRIMARY KEY                                                                                                      |
| `content`                       | `varchar(2500)` | NOT NULL   | —                   | Comment text (1–2500 chars)                                                                                      |
| `content_item_id`               | `uuid`          | NOT NULL   | —                   | FK -> `content_items.id` ON DELETE CASCADE                                                                       |
| `author_id`                     | `uuid`          | NOT NULL   | —                   | FK -> `users.id` ON DELETE RESTRICT                                                                              |
| `parent_comment_id`             | `uuid`          | Nullable   | `NULL`              | Self-FK -> `comments.id` ON DELETE CASCADE                                                                       |
| `moderation_status`             | `text`          | `NOT NULL` | `'visible'`         | `CHECK (moderation_status IN ('visible', 'hidden_by_auto_mod', 'removed'))` (`comments_moderation_status_check`) |
| `reaction_count`, `reply_count` | `integer`       | NOT NULL   | `0`                 | CHECK (`reaction_count >= 0 AND reply_count >= 0`)                                                               |
| `is_edited`                     | `boolean`       | NOT NULL   | `false`             | Set to `true` on `updateComment`                                                                                 |
| `created_at`, `updated_at`      | `timestamptz`   | NOT NULL   | `now()`             | —                                                                                                                |

**Indexes:**

- `comments_content_parent_created_id_idx` (`(content_item_id, parent_comment_id, created_at, id)`): Serves top-level comment cursor pagination (`WHERE content_item_id = ? AND parent_comment_id IS NULL`).
- `comments_parent_created_id_idx` (`(parent_comment_id, created_at, id)`): Serves direct reply cursor pagination (`WHERE parent_comment_id = ?`).

## 16–20. content_reactions, comment_reactions, content_saves, content_shares, interaction_events

| Table                | Primary Key                    | Foreign Keys (ON DELETE)                                                             | Additional Columns & Indexes                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content_reactions`  | (`content_item_id`, `user_id`) | `content_item_id` -> `content_items.id` (CASCADE), `user_id` -> `users.id` (CASCADE) | `reaction_type` (`reaction_type` enum), `created_at`, `updated_at`. Index: `content_reactions_user_created_idx` (`(user_id, created_at)`).                                                                                                                                           |
| `comment_reactions`  | (`comment_id`, `user_id`)      | `comment_id` -> `comments.id` (CASCADE), `user_id` -> `users.id` (CASCADE)           | `reaction_type` (`reaction_type` enum), `created_at`, `updated_at`.                                                                                                                                                                                                                  |
| `content_saves`      | (`content_item_id`, `user_id`) | `content_item_id` -> `content_items.id` (CASCADE), `user_id` -> `users.id` (CASCADE) | `created_at`. Index: `content_saves_user_created_idx` (`(user_id, created_at)`) for saved-content cursor pagination.                                                                                                                                                                 |
| `content_shares`     | `id` (`serial`)                | `user_id` -> `users.id` (CASCADE), `content_item_id` -> `content_items.id` (CASCADE) | `platform` (`text`), `created_at`. Indexes: `content_shares_user_item_platform_idx` (`(user_id, content_item_id, platform)`), `content_shares_item_created_idx` (`(content_item_id, created_at)`).                                                                                   |
| `interaction_events` | `id` (`serial`)                | `actor_id` -> `users.id` (CASCADE) (`target_id` has no FK)                           | `event_type` (`interaction_event_type`), `target_type` (`interaction_event_target_type`), `target_id` (`uuid`), `metadata` (`jsonb`), `created_at`. Indexes: `interaction_events_actor_created_idx`, `interaction_events_target_created_idx`, `interaction_events_type_created_idx`. |

## Group 3: Outbox, grouping & notification delivery (10 tables)

**Diagram: Outbox, Grouping & Notification Delivery Schema ER**

```mermaid
erDiagram
  USERS ||--o{ OUTBOX_EVENTS : "actor_id (SET NULL)"
  USERS ||--o{ NOTIFICATIONS : "recipient_user_id (CASCADE)"
  USERS ||--o{ NOTIFICATIONS : "actor_user_id (SET NULL)"
  USERS ||--o{ NOTIFICATION_GROUPS : "recipient_user_id (CASCADE)"
  NOTIFICATION_GROUPS ||--o{ NOTIFICATIONS : "group_id (SET NULL)"
  NOTIFICATION_GROUPS ||--o{ NOTIFICATION_GROUP_EVENTS : "group_id (CASCADE)"
  NOTIFICATIONS ||--o{ NOTIFICATION_GROUP_EVENTS : "notification_id (SET NULL)"
  USERS ||--o{ NOTIFICATION_PREFERENCES : "user_id (CASCADE)"
  USERS ||--|| NOTIFICATION_USER_SETTINGS : "user_id (CASCADE)"
  NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : "notification_id (SET NULL)"
  NOTIFICATION_GROUPS ||--o{ NOTIFICATION_DELIVERIES : "group_id (SET NULL)"
  USERS ||--o{ NOTIFICATION_DELIVERIES : "recipient_user_id (SET NULL)"
  NOTIFICATION_DELIVERIES ||--o{ NOTIFICATION_DELIVERY_ATTEMPTS : "delivery_id (CASCADE)"

  OUTBOX_EVENTS {
    uuid id PK
    text event_name
    outbox_event_status status
    timestamptz available_at
    int attempt_count
    text locked_by
    timestamptz lease_expires_at
  }
  PROCESSED_EVENTS {
    text consumer_name PK
    uuid event_id PK
    text outcome
    timestamptz processed_at
  }
  NOTIFICATIONS {
    uuid id PK
    uuid recipient_user_id FK
    uuid group_id FK
    text notification_type
    text category
    text status
    timestamptz read_at
    timestamptz deleted_at
  }
  NOTIFICATION_GROUPS {
    uuid id PK
    uuid recipient_user_id FK
    text grouping_key
    timestamptz grouping_window_start
    int group_count
    text status
  }
  NOTIFICATION_GROUP_EVENTS {
    uuid id PK
    uuid group_id FK
    uuid source_event_id
    uuid actor_user_id FK
  }
  NOTIFICATION_PREFERENCES {
    uuid user_id PK,FK
    text category PK
    text channel PK
    boolean enabled
  }
  NOTIFICATION_USER_SETTINGS {
    uuid user_id PK,FK
    text timezone
    boolean quiet_hours_enabled
  }
  NOTIFICATION_DELIVERIES {
    uuid id PK
    uuid notification_id FK
    text channel
    text status
    text idempotency_key UK
    int attempt_count
    int reconciliation_attempt_count
  }
  NOTIFICATION_DELIVERY_ATTEMPTS {
    uuid id PK
    uuid delivery_id FK
    int attempt_number
    text outcome
    bigint latency_ms
  }
  NOTIFICATION_SUPPRESSIONS {
    uuid id PK
    text channel
    text destination_fingerprint
  }
```

## 21. outbox_events (`src/db/schema/outbox-events.ts`)

| Column                                                                          | Type                  | Nullable | Default             | Constraints & Foreign Keys                                            |
| ------------------------------------------------------------------------------- | --------------------- | -------- | ------------------- | --------------------------------------------------------------------- |
| `id`                                                                            | `uuid`                | NOT NULL | `gen_random_uuid()` | PRIMARY KEY                                                           |
| `event_name`                                                                    | `text`                | NOT NULL | —                   | Domain event name or `'notification.delivery.requested'`              |
| `event_version`                                                                 | `integer`             | NOT NULL | `1`                 | CHECK (`event_version > 0`)                                           |
| `producer`                                                                      | `text`                | NOT NULL | —                   | Originating subsystem name                                            |
| `aggregate_type`, `aggregate_id`                                                | `text`                | Nullable | `NULL`              | Aggregate identifier                                                  |
| `actor_id`                                                                      | `uuid`                | Nullable | `NULL`              | FK -> `users.id` ON DELETE SET NULL                                   |
| `payload`, `metadata`                                                           | `jsonb`               | NOT NULL | `'{}'::jsonb`       | Validated event payload and tracing metadata                          |
| `correlation_id`, `causation_id`                                                | `text`                | Nullable | `NULL`              | Trace IDs (`causation_id` links delivery event to domain event `.id`) |
| `occurred_at`, `available_at`, `created_at`, `updated_at`                       | `timestamptz`         | NOT NULL | `now()`             | `available_at` controls exponential backoff scheduling                |
| `status`                                                                        | `outbox_event_status` | NOT NULL | `'PENDING'`         | `'PENDING'`, `'PROCESSING'`, `'PUBLISHED'`, `'FAILED'`                |
| `attempt_count`                                                                 | `integer`             | NOT NULL | `0`                 | CHECK (`attempt_count >= 0`)                                          |
| `locked_at`, `lease_expires_at`, `last_attempt_at`, `published_at`, `failed_at` | `timestamptz`         | Nullable | `NULL`              | Dispatcher lease and terminal timestamps                              |
| `locked_by`, `last_error`                                                       | `text`                | Nullable | `NULL`              | Dispatcher worker ID and sanitized error string                       |

**Indexes:**

- `outbox_events_status_available_created_idx` (`(status, available_at, created_at)`): Used by `outboxDispatcherWorker` to claim due `'PENDING'` rows in FIFO order.
- `outbox_events_status_lease_expires_idx` (`(status, lease_expires_at)`): Used to reclaim `'PROCESSING'` rows whose dispatcher lease expired.
- `outbox_events_name_created_idx` (`(event_name, created_at)`) & `outbox_events_aggregate_idx` (`(aggregate_type, aggregate_id, occurred_at)`): Diagnostic and aggregate history lookups.

## 22. processed_events (`src/db/schema/processed-events.ts`)

| Column          | Type          | Nullable | Default        | Constraints & Foreign Keys                                                                                      |
| --------------- | ------------- | -------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| `consumer_name` | `text`        | NOT NULL | —              | Composite PRIMARY KEY (`consumer_name`, `event_id`)                                                             |
| `event_id`      | `uuid`        | NOT NULL | —              | Deliberately no FK to `outbox_events.id` (ADR-0003)                                                             |
| `outcome`       | `text`        | NOT NULL | `'processing'` | CHECK (`outcome IN ('processing', 'notification_created', 'group_updated', 'expired', 'no_delivery_required')`) |
| `processed_at`  | `timestamptz` | NOT NULL | `now()`        | —                                                                                                               |

**Indexes:** `processed_events_event_id_idx` (`(event_id)`) and `processed_events_processed_at_idx` (`(processed_at)`).

## 23–25. notifications, notification_groups, notification_group_events

| Table                                                        | Primary Key   | Key Columns & Check Constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Key Indexes & Why They Exist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------ | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notifications` (`notifications.ts`)                         | `id` (`uuid`) | `recipient_user_id` (FK -> `users.id` CASCADE), `actor_user_id` (FK -> `users.id` SET NULL), `source_event_id` (`uuid`), `notification_type`, `category`, `priority` (CHECK IN (`'critical'`, `'high'`, `'normal'`, `'low'`)), `title`, `body`, `presentation_data` (`jsonb`), `resource_type`, `resource_id`, `action_type`, `dedupe_key`, `group_id` (FK -> `notification_groups.id` SET NULL), `status` (CHECK IN (`'active'`, `'archived'`, `'dismissed'`)), `read_at`, `expires_at`, `deleted_at`, `created_at`, `updated_at`. | `notifications_recipient_created_id_idx` (`(recipient_user_id, created_at DESC, id DESC)`) for inbox cursor pagination; `notifications_active_unread_idx` (partial WHERE `status = 'active' AND read_at IS NULL AND deleted_at IS NULL`) for fast unread bell counts; `notifications_recipient_dedupe_uq` (UNIQUE (`recipient_user_id`, `dedupe_key`) WHERE `dedupe_key IS NOT NULL AND deleted_at IS NULL`); `notifications_group_uq` (UNIQUE (`group_id`) WHERE `group_id IS NOT NULL AND deleted_at IS NULL`). |
| `notification_groups` (`notification-groups.ts`)             | `id` (`uuid`) | `recipient_user_id` (FK -> `users.id` CASCADE), `grouping_key`, `grouping_window_start`, `activity_type`, `resource_type`, `resource_id`, `group_count` (CHECK > 0), `first_activity_at`, `last_activity_at`, `status` (CHECK IN (`'active'`, `'closed'`)).                                                                                                                                                                                                                                                                         | `notification_groups_active_window_uq` (UNIQUE (`recipient_user_id`, `grouping_key`, `grouping_window_start`) WHERE `status = 'active'`) ensures only one active group exists per 5-minute window while allowing a new group if the previous one was closed; `notification_groups_recipient_activity_idx` (`(recipient_user_id, last_activity_at)`).                                                                                                                                                              |
| `notification_group_events` (`notification-group-events.ts`) | `id` (`uuid`) | `group_id` (FK -> `notification_groups.id` CASCADE), `notification_id` (FK -> `notifications.id` SET NULL), `source_event_id` (`uuid`), `actor_user_id` (FK -> `users.id` SET NULL), `occurred_at`.                                                                                                                                                                                                                                                                                                                                 | `notification_group_events_group_source_uq` (UNIQUE (`group_id`, `source_event_id`)) prevents a retried event from incrementing `group_count` twice; `notification_group_events_group_occurred_idx` (`(group_id, occurred_at)`) supports the `ROW_NUMBER()` 3-actor preview query.                                                                                                                                                                                                                                |

## 26-30. notification_preferences, notification_user_settings, notification_deliveries, notification_delivery_attempts, notification_suppressions

| Table                            | Primary Key                        | Key Columns & Check Constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Key Indexes & Why They Exist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notification_preferences`       | (`user_id`, `category`, `channel`) | `user_id` (FK -> `users.id` CASCADE), `channel` (CHECK IN (`'in_app'`, `'email'`, `'browser_push'`)), `enabled` (`boolean`), `frequency` (CHECK IN (`'immediate'`, `'daily_digest'`, `'weekly_digest'`)), `updated_at`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Composite PK serves `findInAppOverride` and `findAllInAppOverrides`.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `notification_user_settings`     | `user_id` (`uuid`)                 | `user_id` (FK -> `users.id` CASCADE), `timezone` (default `'UTC'`), `quiet_hours_enabled` (`boolean`), `quiet_hours_start` (`time`), `quiet_hours_end` (`time`). CHECK requires non-null, distinct start/end times when `quiet_hours_enabled = true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | PK on `user_id`. (Not yet wired to services in v1.)                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `notification_deliveries`        | `id` (`uuid`)                      | `notification_id` (FK SET NULL), `group_id` (FK SET NULL), `recipient_user_id` (FK SET NULL), `source_event_id`, `channel` (`'realtime'`, `'email'`, `'browser_push'`), `status` (9 states), `idempotency_key` (UNIQUE), `attempt_count`, `next_attempt_at`, worker lease (`locked_at`, `locked_by`, `lease_expires_at`), reconciliation lease (`reconciliation_attempt_count`, `next_reconciliation_at`, `reconciliation_locked_at`, `reconciliation_locked_by`, `reconciliation_lease_expires_at`, `reconciliation_last_attempt_at`, `reconciliation_last_error`), `accepted_at`, `confirmed_delivered_at`, `provider_message_id`, `last_error_code`, `expires_at`, `policy_version`, `eligibility_decision` (`'eligible'`, `'deferred'`, `'suppressed'`), `reason_code`, `preference_evaluated_at`, `scheduled_for`, `template_version`, `locale`. | `notification_deliveries_idempotency_key_uq` (UNIQUE); `notification_deliveries_schedule_idx` (`(status, next_attempt_at, created_at)`); `notification_deliveries_processing_lease_idx` (`(status, lease_expires_at)`) for expiring crashed worker leases; `notification_deliveries_reconciliation_schedule_idx` (`(status, eligibility_decision, next_reconciliation_at, created_at)`) for reconciliation scans; `notification_deliveries_reconciliation_lease_idx` (`(reconciliation_lease_expires_at)`). |
| `notification_delivery_attempts` | `id` (`uuid`)                      | `delivery_id` (FK -> `notification_deliveries.id` CASCADE), `attempt_number` (CHECK > 0), `outcome` (`'processing'`, `'accepted'`, `'delivered'`, `'transient_failure'`, `'permanent_failure'`, `'ambiguous'`, `'suppressed'`), `started_at`, `completed_at` (CHECK NULL iff `outcome = 'processing'`), `latency_ms` (`bigint`), `error_code`, `provider_response_code`, `provider_message_id`.                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `notification_delivery_attempts_delivery_number_uq` (UNIQUE (`delivery_id`, `attempt_number`)); `notification_delivery_attempts_delivery_idx` (`(delivery_id, attempt_number)`).                                                                                                                                                                                                                                                                                                                            |
| `notification_suppressions`      | `id` (`uuid`)                      | `channel` (`'email'`, `'browser_push'`), `destination_fingerprint` (PII-derived keyed digest), `reason`, `source`, `created_at`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `notification_suppressions_channel_destination_uq` (UNIQUE (`channel`, `destination_fingerprint`)); `notification_suppressions_created_idx` (`(created_at)`). (Not yet wired to services in v1.)                                                                                                                                                                                                                                                                                                            |

## Key decisions & rationale

**Why enforce lease invariants with PostgreSQL CHECK constraints (`notification_deliveries_lease_state_check`)?**

In `src/db/schema/notification-deliveries.ts`, PostgreSQL rejects any UPDATE where `status = 'processing'` has a NULL `locked_at`, `locked_by`, or `lease_expires_at`, or where `status <> 'processing'` leaves any of those three columns non-null. A bug in worker code cannot leave a non-processing row locked or a processing row unlocked.

**Why use partial unique indexes (`WHERE deleted_at IS NULL` / `WHERE status = 'active'`)?**

Partial unique indexes on `notifications` (`notifications_recipient_dedupe_uq`, `notifications_group_uq`) and `notification_groups` (`notification_groups_active_window_uq`) enforce uniqueness on active records while allowing historical soft-deleted or closed rows to remain in the table without causing constraint collisions.

## Gotchas & edge cases

`users.id` deletion is blocked by ON DELETE RESTRICT when the user has content or comments: Because `content_items.author_id` and `comments.author_id` use ON DELETE RESTRICT, hard-deleting a user who has ever created a Post, Article, or comment will fail with PostgreSQL error 23503. Always use `UserService.deleteUser` (`status = 'suspended'`).

## Related

- [Migrations & Drizzle Kit](./migrations.md)
- [Deterministic Seeding & Fixtures](./seed-and-fixtures.md)
- [Data Retention, Anonymization & PII](./retention-and-pii.md)
- [Domain Model & Entities](../concepts/domain-model.md)

_Last verified against: v1.0.0 (4ebc774, documentation branch, 2026-11-22)_
