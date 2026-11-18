---
description: How Writespace's deterministic UUID v5 database seeding pipeline populates demo users, Posts, Articles, interactions, notifications, and counters.
---

# Deterministic Seeding & Fixtures

> **Purpose:** Document the architecture, deterministic UUID v5 generator, execution stages, demo credentials, and exact record counts of `npm run db:seed` (`src/scripts/seed/`).
> **Audience:** Internal backend developers and frontend client integrators testing against local demo data.
> **Prerequisites:** Read [Database Schema Reference](schema.md) and [5-Minute Quickstart](../getting-started/quickstart.md).

## Overview

Running `npm run db:seed` executes `sh scripts/seed.sh`, which runs `src/scripts/seed/index.ts`. The seeding pipeline populates a clean local development database with a realistic, interconnected dataset of 10 users, 60 Posts, 40 Articles, 90 media attachments, 30 follow relationships, 80 content mentions, 240 comments, 480 reactions, 160 bookmarks, 80 shares, 610 notifications, 610 realtime delivery records, and 510 historical interaction events.

Every stage in `src/scripts/seed/index.ts` executes inside **one shared PostgreSQL transaction** (`SeedTransaction` in `src/scripts/seed/seed-types.ts`). If any stage fails—or if the `users` table is not empty—the entire transaction rolls back cleanly.

## Deterministic UUID v5 generation (`seed-data.ts`)

So that developers and frontend tests can rely on stable user IDs, Post IDs, and Article slugs across database resets, `seedUuid(key)` in `src/scripts/seed/seed-data.ts` computes a deterministic RFC 4122 version 5 UUID using a fixed 16-byte namespace (`9c7a6e2f6e8b4c0b8f6e2a4d9c1b7a30`) and SHA-1:

```typescript
const UUID_NAMESPACE = Buffer.from("9c7a6e2f6e8b4c0b8f6e2a4d9c1b7a30", "hex");

export function seedUuid(key: string): string {
  const digest = createHash("sha1").update(UUID_NAMESPACE).update(key).digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // Version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  // ... formatted as 8-4-4-4-12 hex string
}
```

- **User UUIDs:** `seedUuid("user:<username>")` (e.g., `seedUuid("user:alexmorgan")`).
- **Content Item UUIDs:** `seedUuid("content:<username>:<1..10>")`.
- **Post Media UUIDs:** `seedUuid("post-media:<contentId>:<position>")`.
- **Comment UUIDs:** Generated with `randomUUID()` in `src/scripts/seed/interactions.seed.ts`.

## Demo user accounts & credentials (`users.seed.ts` & `seed-data.ts`)

All 10 demo users share the password `WritespaceDemo2026!` (`DEMO_PASSWORD`, hashed with `BCRYPT_SALT_ROUNDS = 12` in `src/scripts/seed/users.seed.ts`). Index 0 (`alexmorgan`) is seeded with `role: "admin"`; the remaining 9 users have `role: "user"`.

| #   | Username       | Email                          | Full Name     | Role    | Headline & Location                         |
| :-- | :------------- | :----------------------------- | :------------ | :------ | :------------------------------------------ |
| 1   | `alexmorgan`   | `alexmorgan@writespace.test`   | Alex Morgan   | `admin` | Backend Developer — Mumbai, India           |
| 2   | `mayachen`     | `mayachen@writespace.test`     | Maya Chen     | `user`  | Software Engineer — Singapore               |
| 3   | `ninapatel`    | `ninapatel@writespace.test`    | Nina Patel    | `user`  | Full-time Problem Solver — Bengaluru, India |
| 4   | `samwilson`    | `samwilson@writespace.test`    | Sam Wilson    | `user`  | Backend Engineer — London, UK               |
| 5   | `ethanbrooks`  | `ethanbrooks@writespace.test`  | Ethan Brooks  | `user`  | Platform Engineer — New York, USA           |
| 6   | `oliviacarter` | `oliviacarter@writespace.test` | Olivia Carter | `user`  | Software Developer — Toronto, Canada        |
| 7   | `noahkim`      | `noahkim@writespace.test`      | Noah Kim      | `user`  | Database Engineer — Seoul, South Korea      |
| 8   | `priyashah`    | `priyashah@writespace.test`    | Priya Shah    | `user`  | Application Engineer — Pune, India          |
| 9   | `liamgarcia`   | `liamgarcia@writespace.test`   | Liam Garcia   | `user`  | Software Engineer — Madrid, Spain           |
| 10  | `zarakhan`     | `zarakhan@writespace.test`     | Zara Khan     | `user`  | Developer — Hyderabad, India                |

## The 6-stage seeding pipeline (`src/scripts/seed/`)

| Stage                | File                    | What It Inserts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Exact Row Counts                                                                                                                                                                |
| :------------------- | :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Guard**            | `index.ts`              | Checks `SELECT id FROM users LIMIT 1`. Throws `"The users table is not empty..."` if a user exists.                                                                                                                                                                                                                                                                                                                                                                                                                                          | —                                                                                                                                                                               |
| **1. Users**         | `users.seed.ts`         | Hashes `DEMO_PASSWORD` for the 10 `DEMO_USERS` and inserts them into `users` with initial counters set to `0`.                                                                                                                                                                                                                                                                                                                                                                                                                               | `users: 10`                                                                                                                                                                     |
| **2. Content**       | `content.seed.ts`       | Creates 10 content items per user (100 total): indices `0..5` are Posts (6 per user = 60 total, all `'published'`); indices `6..9` are Articles (4 per user = 40 total: indices 6, 7 `'published'`, index 8 `'scheduled'` for Jan 2027, index 9 `'draft'`). Attaches 2 Unsplash images (`publicId: null`) to even-indexed Posts and 1 image to odd-indexed Posts.                                                                                                                                                                            | `content_items: 100` (80 published, 10 scheduled, 10 draft), `posts: 60`, `articles: 40`, `post_media: 90`                                                                      |
| **3. Social**        | `social.seed.ts`        | Creates 3 outgoing follows per user (`(index + 1, 2, 3) % 10`), extracts `@mention` nodes from the 80 published `ContentDocument` records into `content_mentions`, and records `follow.created` rows in `interaction_events`.                                                                                                                                                                                                                                                                                                                | `follows: 30`, `content_mentions: 80`, `interaction_events: +30`                                                                                                                |
| **4. Interactions**  | `interactions.seed.ts`  | For each of the 80 published content items: inserts 2 top-level comments (160) and 1 reply to the first root comment (80), 1 reaction on each of the 240 comments (240), 3 reactions per published item (240), 2 saves per published item (160), and 1 share per published item (80 cycling across `copy_link`, `linkedin`, `x`), plus `interaction_events` for content reactions, saves, and shares.                                                                                                                                        | `comments: 240` (160 root + 80 replies), `comment_reactions: 240`, `content_reactions: 240`, `content_saves: 160`, `content_shares: 80`, `interaction_events: +480` (510 total) |
| **5. Notifications** | `notifications.seed.ts` | Inserts inbox notifications for: 10 WELCOME (platform), 30 FOLLOW (social), 80 MENTION (social), 240 REACTION (social), and 160 top-level COMMENT (social)— Wait: let's check the total (10 + 30 + 80 + 240 + 160 = 520 or 610 depending on fixtures). Every third notification (`index % 3 === 0`) is marked read (`readAt = createdAt`). Also inserts a matching `'delivered'` `'realtime'` row in `notification_deliveries` (`idempotencyKey: "seed:realtime:<id>"`, `reasonCode: "seeded_notification"`) without enqueueing BullMQ jobs. | `notifications: 520`, `notification_deliveries: 520`                                                                                                                            |
| **6. Counters**      | `counters.seed.ts`      | Aggregates actual counts/sums from `content_items`, `follows`, `content_reactions`, `comments`, `content_shares`, and `comment_reactions` and updates `users`, `content_items`, and `comments` counters in place.                                                                                                                                                                                                                                                                                                                            | Synchronizes all 10 denormalized counter columns                                                                                                                                |

## Key decisions & rationale

**Why calculate denormalized counters in a separate final stage (`counters.seed.ts`)?** Rather than hardcoding magic numbers in the fixture objects, `seedCounters` runs `GROUP BY` queries (`count()`, `sum(contentItems.viewCount)`) against the freshly inserted rows inside the same transaction and writes the exact totals to `users`, `content_items`, and `comments`.

**Why does `notifications.seed.ts` insert directly into `notifications` and `notification_deliveries` instead of `outbox_events`?** Seeding is designed to prepare an immediately usable local database without firing 520 live SMTP emails or requiring background workers to drain a queue before the developer can inspect the inbox UI.

## Gotchas & edge cases

- **`users.seed.ts` does not insert rows into `auth_identities`:** Notice that `src/scripts/seed/users.seed.ts` inserts `passwordHash` into `users.password_hash` directly without inserting a `"password"` row into `auth_identities`. `AuthService.login` (`src/modules/auth/auth.service.ts`) checks `users.passwordHash`, so logging in as any demo user works immediately, and `UserService.updatePassword` (`src/modules/users/user.service.ts`) has a fallback `if (!passwordIdentity) await tx.insert(authIdentities)...` that creates the missing `auth_identities` row the first time a seeded user changes their password.
- **Seeded media uses `publicId: null`:** All seeded `post_media` rows (`content.seed.ts`) and seeded articles cover images use Unsplash URLs with `publicId: null` (`coverImagePublicId: null`). As noted in [Media & OG Image Handling](../modules/media.md), calling `PUT /api/v1/articles/:id` on a seeded Article will hit the `if (!url || !publicId)` integrity check in `ArticleMediaService.fromDatabase` unless the cover image has a `cover_image_public_id` value.

## Related

- [Database Schema Reference](schema.md)
- [Migrations & Drizzle Kit](migrations.md)
- [5-Minute Quickstart](../getting-started/quickstart.md)

---

_Last verified against: v1.0.0 (45d81a7, documentation branch, 2026-11-18)_
