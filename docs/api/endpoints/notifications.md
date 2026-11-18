---
description: Endpoint reference for /api/v1/notifications and /api/v1/notification-preferences.
---

# Notification & Preference Endpoints

> **Purpose:** Document the request parameters, payloads, and responses for all 8 `/api/v1/notifications` endpoints (`src/modules/notification/notification.routes.ts`) and both `/api/v1/notification-preferences` endpoints (`notification-preference.routes.ts`).
> **Audience:** First-party web/native client developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md) and [Realtime Socket.IO Contract](./realtime-events.md).

## Overview

All notification and preference endpoints require `authenticate` (`Bearer` access JWT) and set `Cache-Control: private, no-store` on every response (`src/modules/notification/notification.controller.ts`, `notification-preference.controller.ts`). Recipient identity is always taken from `req.user.id`—never from query or body parameters.

---

## 1. `GET /api/v1/notifications`

Retrieve the authenticated user's cursor-paginated notification inbox alongside the current active unread count (`NotificationController.getNotifications`).

- **Auth required:** `Bearer` access JWT (`user` or `admin`)
- **Rate limit:** `apiLimiter` (`300` req / 15m per IP)

### Query parameters (`inboxQuerySchema` — `.strict()`)

| Parameter  | Type               | Required | Default    | Constraints & Description                                                                                                                        |
| :--------- | :----------------- | :------- | :--------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| `limit`    | `string` (integer) | No       | `"20"`     | Must match `/^[1-9]\d*$/` and evaluate to an integer between `1` and `50`.                                                                       |
| `cursor`   | `string`           | No       | —          | Base64URL cursor (`1..512` chars) from `data.page.nextCursor`.                                                                                   |
| `view`     | `string`           | No       | `"active"` | Enum: `"active"`, `"archived"`, `"dismissed"`.                                                                                                   |
| `unread`   | `string`           | No       | —          | Enum: `"true"` (only `readAt IS NULL`) or `"false"` (only `readAt IS NOT NULL`).                                                                 |
| `category` | `string`           | No       | —          | Filter by category (`1..100` trimmed chars, e.g. `"social"`, `"security"`, `"platform"`).                                                        |
| `type`     | `string`           | No       | —          | Filter by `notificationType` (`1..150` trimmed chars, e.g. `"REACTION"`, `"COMMENT"`, `"FOLLOW"`, `"MENTION"`, `"SECURITY_ALERT"`, `"WELCOME"`). |

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s "http://localhost:8000/api/v1/notifications?limit=10&view=active&unread=true" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(
  `${SERVER_URL}/notifications?limit=10&view=active&unread=true`,
  {
    headers: { Authorization: `Bearer ${accessToken}` },
  },
);
const body = await res.json();
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Notifications retrieved successfully.",
  "data": {
    "notifications": [
      {
        "id": "3d6f0a88-5b12-4c90-9f12-8a7b6c5d4e3f",
        "type": "REACTION",
        "category": "social",
        "priority": "normal",
        "title": "New reaction on your content",
        "body": "reacted to your content.",
        "presentationData": {
          "reactionType": "like",
          "targetType": "CONTENT_ITEM"
        },
        "resource": {
          "type": "content_item",
          "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7"
        },
        "action": {
          "type": "open_resource",
          "resourceType": "content_item",
          "resourceId": "7c9e6679-7425-40de-944b-e07fc1f90ae7"
        },
        "actor": {
          "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
          "username": "mayachen",
          "displayName": "Maya Chen",
          "profileImageUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen"
        },
        "group": {
          "count": 3,
          "lastActivityAt": "2026-11-17T06:51:12.000Z"
        },
        "readAt": null,
        "status": "active",
        "expiresAt": null,
        "createdAt": "2026-11-17T06:50:05.000Z"
      }
    ],
    "page": {
      "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTExLTE3VDA2OjUwOjA1LjAwMDAwMFoiLCJpZCI6IjNkNmYwYTg4LTViMTItNGM5MC05ZjEyLThhN2I2YzVkNGUzZiJ9",
      "hasMore": true
    },
    "unreadCount": 4
  },
  "timestamp": "2026-11-17T06:52:00.000Z"
}
```

### Status codes & errors

| Status | `message`                                                       | Cause                                                                      |
| ------ | --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `200`  | `"Notifications retrieved successfully."`                       | Inbox fetched.                                                             |
| `400`  | `"Invalid notification query parameters."`                      | Unknown query param passed (`.strict()`) or invalid `view`/`unread` value. |
| `400`  | `"Notification limit must be between 1 and 50."`                | `limit > 50`.                                                              |
| `400`  | `"Invalid notification pagination cursor."`                     | Malformed Base64URL cursor.                                                |
| `401`  | `"No token provided, authorization denied"` / `"Token expired"` | Unauthenticated or expired JWT.                                            |

## 2. `GET /api/v1/notifications/unread-count`

Return the count of active, unread, non-deleted notifications (`status = 'active' AND read_at IS NULL AND deleted_at IS NULL`).

- **Auth required:** `Bearer` access JWT
- **Parameters:** None

```bash
curl -s http://localhost:8000/api/v1/notifications/unread-count \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Unread notification count retrieved successfully.",
  "data": {
    "unreadCount": 4
  },
  "timestamp": "2026-11-17T06:52:10.000Z"
}
```

## 3. `GET /api/v1/notifications/:notificationId`

Retrieve a single non-deleted notification owned by the authenticated recipient (`NotificationController.getNotification`).

- **Auth required:** `Bearer` access JWT
- **Path parameters:** `notificationId` (`uuid`, required)

**Response (`200 OK`):** Returns the single notification object under `data` (same fields as items in `GET /api/v1/notifications`, plus `"updatedAt"`).

**Errors:** `400` (`"A valid notification ID is required."`), `404` (`"Notification not found."` if missing, soft-deleted, or owned by another user).

## 4. Inbox state mutation endpoints

All five inbox state mutation endpoints require Bearer authentication and scope updates to `recipient_user_id = req.user.id`:

| Method & Path                                        | Purpose & Idempotency                                                                                                                    | Path / Body Params         | `200 OK` `data` Payload                                                                     | Error Codes                                                                                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `PATCH /api/v1/notifications/:notificationId/read`   | Marks one notification as read. Idempotent: repeated calls preserve the original `readAt` timestamp.                                     | `:notificationId` (`uuid`) | `{ "id": "<uuid>", "readAt": "2026-11-17T...", "updatedAt": "2026-11-17T..." }`             | `400` invalid UUID; `404` `"Notification not found."`                                                                          |
| `POST /api/v1/notifications/read-all`                | Marks all active unread notifications for the user as read.                                                                              | None                       | `{ "updatedCount": 4 }`                                                                     | `401` unauthorized                                                                                                             |
| `POST /api/v1/notifications/:notificationId/dismiss` | Transitions an active notification to `status: "dismissed"`. Idempotent if already `"dismissed"`.                                        | `:notificationId` (`uuid`) | `{ "id": "<uuid>", "status": "dismissed", "readAt": null, "updatedAt": "..." }`             | `400` invalid UUID; `404` `"Notification not found."`; `409` `"Only active notifications can be dismissed."` (if `"archived"`) |
| `POST /api/v1/notifications/:notificationId/restore` | Restores a `"dismissed"` or `"archived"` notification to `status: "active"` while preserving `readAt`. Idempotent if already `"active"`. | `:notificationId` (`uuid`) | `{ "id": "<uuid>", "status": "active", "readAt": null, "updatedAt": "..." }`                | `400` invalid UUID; `404` `"Notification not found."`                                                                          |
| `DELETE /api/v1/notifications/:notificationId`       | Soft-deletes a notification (`deletedAt = now`). Idempotent for the owner if already soft-deleted.                                       | `:notificationId` (`uuid`) | `{ "id": "<uuid>", "status": "active", "deletedAt": "2026-11-17T...", "updatedAt": "..." }` | `400` invalid UUID; `404` `"Notification not found."`                                                                          |

### Example: Mark notification as read & dismiss

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X PATCH http://localhost:8000/api/v1/notifications/3d6f0a88-5b12-4c90-9f12-8a7b6c5d4e3f/read \
  -H "Authorization: Bearer <ACCESS_TOKEN>"

curl -s -X POST http://localhost:8000/api/v1/notifications/3d6f0a88-5b12-4c90-9f12-8a7b6c5d4e3f/dismiss \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
await fetch(`${SERVER_URL}/notifications/${notificationId}/read`, {
  method: "PATCH",
  headers: { Authorization: `Bearer ${accessToken}` },
});
```

{% endtab %}
{% endtabs %}

## 5. `GET /api/v1/notification-preferences` & `PATCH /api/v1/notification-preferences`

Retrieve or update the authenticated user's effective in-app notification preferences (`NotificationPreferenceController`).

- **Auth required:** `Bearer` access JWT

### `PATCH` request body (`updatePreferencesSchema` — `.strict()`)

| Field     | Type                                            | Required | Constraints & Description                                                                                                                                                                                                    |
| --------- | ----------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `updates` | `Array<{ category: string, enabled: boolean }>` | Yes      | 1..50 items. Each item is `.strict()`. In v1, supported categories are `"social"` (`editable: true`) and `"security"` (`editable: false`, `required: true`). Duplicate categories in the same batch are rejected with `400`. |

### Request & response examples

{% tabs %}
{% tab title="curl (GET & PATCH)" %}

```bash
# Get effective preferences
curl -s http://localhost:8000/api/v1/notification-preferences \
  -H "Authorization: Bearer <ACCESS_TOKEN>"

# Disable in-app social notifications
curl -s -X PATCH http://localhost:8000/api/v1/notification-preferences \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "updates": [
      { "category": "social", "enabled": false }
    ]
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/notification-preferences`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    updates: [{ category: "social", enabled: false }],
  }),
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Notification preferences updated successfully.",
  "data": {
    "preferences": [
      {
        "category": "security",
        "channel": "in_app",
        "enabled": true,
        "frequency": "immediate",
        "source": "default",
        "editable": false,
        "required": true
      },
      {
        "category": "social",
        "channel": "in_app",
        "enabled": false,
        "frequency": "immediate",
        "source": "user_override",
        "editable": true,
        "required": false
      }
    ]
  },
  "timestamp": "2026-11-17T06:55:00.000Z"
}
```

### Status codes & errors (`PATCH /api/v1/notification-preferences`)

| Status | `message`                                                                         | Cause                                                                            |
| ------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `200`  | `"Notification preferences updated successfully."`                                | Overrides persisted and effective preferences returned.                          |
| `400`  | `"Invalid notification preference payload."`                                      | Extra properties in body (`.strict()`), empty `updates` array, or invalid types. |
| `400`  | `"Duplicate preference category \"<category>\"."`                                 | Same category listed twice in `updates`.                                         |
| `400`  | `"Unsupported in-app notification category \"<category>\"."`                      | Category not in `["security", "social"]`.                                        |
| `422`  | `"In-app notifications for category \"security\" cannot be disabled or changed."` | Attempted to modify a non-editable (`editable: false`) category.                 |

## Key decisions & rationale

- **Why return `source: "default" | "user_override"` and `editable: boolean` on `GET /api/v1/notification-preferences`?** The frontend settings UI can render toggle switches and lock mandatory categories (`editable: false`, `required: true`) directly from the server's policy registry (`src/modules/notification/domain/notification-policy.registry.ts`) without hardcoding category rules in client code.

## Gotchas & edge cases

- **Preference changes are prospective only:** Disabling `"social"` stops `NotificationProcessorService` from creating new inbox notifications for future social events, but does not delete or hide historical `"social"` notifications already in the user's inbox.

## Related

- [Authentication Endpoint](./auth.md)
- [Interaction Endpoint](./interactions.md)
- [User Endpoint](./users.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
