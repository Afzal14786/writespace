---
description: Complete Socket.IO real-time notification contract, covering handshake authentication, room assignment, and server-to-client event payloads.
---

# Realtime Socket.IO Contract

> **Purpose:** Specify the exact Socket.IO handshake authentication contract, room naming convention, reconnection sync behavior, and server-to-client event payloads defined in `src/modules/notification/realtime/notification-socket.server.ts`.
> **Audience:** First-party web and native client developers and internal backend developers.
> **Prerequisites:** Read [Frontend Authentication & Token Flow](./authentication.md) and [Notifications, Outbox & Realtime](../modules/notifications.md).

## Overview

Writespace attaches a Socket.IO server (`socket.io` `^4.8.4`) to the main Node.js HTTP server (`src/server.ts`, `src/modules/notification/realtime/notification-socket.server.ts`). The Socket.IO channel is **unidirectional (server-to-client only)** in v1 (`NoSocketEvents` for client-to-server events) and is used exclusively to push real-time inbox notifications and unread badge counts to authenticated users.

PostgreSQL (`GET /api/v1/notifications` and `GET /api/v1/notifications/unread-count`) remains the authoritative source of truth; Socket.IO delivery is best-effort.

## Connection & authentication lifecycle

**Diagram: Socket.IO Handshake, Room Assignment & Sync Flow**

```mermaid
sequenceDiagram
  autonumber
  actor Client as Writespace Client (socket.io-client)
  participant IO as Socket.IO Server (notification-socket.server.ts)
  participant Sess as SessionService (PostgreSQL)
  participant Handler as NotificationRealtimeHandler
  participant REST as REST API (/api/v1/notifications)

  Client->>IO: Connect with auth: { token: "<accessToken>" }
  IO->>IO: Verify JWT signature (HS256) & UUID claims (id, sid, role)
  IO->>Sess: sessionService.isSessionValidForAccess(sid, id)
  alt Token Missing, Expired, or Session Revoked
    Sess-->>IO: false / error
    IO-->>Client: connect_error (401 Unauthorized AppError)
  else Session Valid & Active
    Sess-->>IO: true
    IO->>IO: socket.join("user:<user.id>")
    IO-->>Client: Emit "notification.connection.ready" { syncRequired: true }
    Client->>REST: GET /api/v1/notifications & GET /api/v1/notifications/unread-count
    REST-->>Client: Authoritative inbox & unreadCount state
    Note over Handler,Client: Later, when a new or grouped notification is delivered:
    Handler->>IO: to("user:<recipientUserId>").emit("notification.created" | "notification.updated", { notification })
    IO-->>Client: "notification.created" or "notification.updated"
    Handler->>IO: to("user:<recipientUserId>").emit("notification.unread-count.updated", { unreadCount })
    IO-->>Client: "notification.unread-count.updated"
  end
```

### Client connection example (`socket.io-client`)

Pass the short-lived `accessToken` JWT in `auth.token` (not in query parameters or headers):

```typescript
import { io } from "socket.io-client";

const socket = io("http://localhost:8000", {
  withCredentials: true,
  auth: {
    token: currentAccessToken,
  },
});

socket.on("notification.connection.ready", async ({ syncRequired }) => {
  if (syncRequired) {
    // Always sync via REST upon initial connect or reconnect
    await syncNotificationsFromRest();
  }
});

socket.on("notification.created", ({ notification }) => {
  prependNotificationToInbox(notification);
});

socket.on("notification.updated", ({ notification }) => {
  upsertGroupedNotificationInInbox(notification);
});

socket.on("notification.unread-count.updated", ({ unreadCount }) => {
  setBellBadgeCount(unreadCount);
});
```

## Handshake authentication errors (`connect_error`)

The `io.use(...)` middleware in `src/modules/notification/realtime/notification-socket.server.ts` rejects unauthenticated connections before accepting the WebSocket handshake:

| Failure Condition                                         | Error `message` Passed to `next(err)`        | Client Recovery Action                                                                                            |
| --------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `socket.handshake.auth.token` missing or blank            | `"No token provided, authorization denied."` | Obtain an `accessToken` before connecting.                                                                        |
| JWT signature invalid or `exp` expired                    | `"Invalid or expired access token."`         | Call `POST /api/v1/auth/refresh-token`, update `socket.auth.token = newAccessToken`, and call `socket.connect()`. |
| JWT payload missing valid UUID `id`/`sid` or valid `role` | `"Invalid access token payload."`            | Sign in again.                                                                                                    |
| Session revoked, expired, or account suspended/banned     | `"Session expired or revoked."`              | Clear auth state and redirect to sign-in.                                                                         |

## Server-to-client events reference (`NotificationServerToClientEvents`)

All events are emitted to the recipient's private room `user:<userId>` (`getNotificationUserRoom(userId)`). No client-to-server events are accepted in v1.

### 1. `notification.connection.ready`

Emitted immediately after the socket joins room `user:<userId>` on initial connection and on every reconnection.

```json
{
  "syncRequired": true
}
```

- **Why `syncRequired: true` is always sent:** While a client was disconnected (or between page loads), notifications may have arrived, been dismissed on another tab, or been grouped. The client must re-fetch `GET /api/v1/notifications` (or `/unread-count`) whenever it receives `notification.connection.ready`.

### 2. `notification.created`

Emitted by `NotificationRealtimeHandler.deliver` (`src/modules/notification/handlers/notification-realtime.handler.ts`) when a brand-new inbox notification is created (`notification.sourceEventId === delivery.sourceEventId`). The `notification` object uses the exact same shape returned by `GET /api/v1/notifications/:notificationId` (`NotificationInboxService.getNotification`):

```json
{
  "notification": {
    "id": "0f8fad5b-d9cb-469f-a165-70867728950e",
    "type": "COMMENT",
    "category": "social",
    "priority": "normal",
    "title": "New comment",
    "body": "commented on your content.",
    "presentationData": {
      "contentItemId": "7c9e6679-7425-40de-944b-e07fc1f90ae7"
    },
    "resource": {
      "type": "comment",
      "id": "11a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c"
    },
    "action": {
      "type": "open_resource",
      "resourceType": "comment",
      "resourceId": "11a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c"
    },
    "actor": {
      "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
      "username": "mayachen",
      "displayName": "Maya Chen",
      "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen](https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen)"
    },
    "group": null,
    "readAt": null,
    "status": "active",
    "expiresAt": null,
    "createdAt": "2026-11-17T06:50:00.000Z",
    "updatedAt": "2026-11-17T06:50:00.000Z"
  }
}
```

### 3. `notification.updated`

Emitted by `NotificationRealtimeHandler.deliver` when an existing grouped Post reaction notification receives a new reaction within its active 5-minute UTC window (`notification.sourceEventId !== delivery.sourceEventId`). The payload has the identical `{ notification }` structure as `notification.created`, with populated `group` and `presentationData.groupedActivity` fields:

```json
{
  "notification": {
    "id": "3d6f0a88-5b12-4c90-9f12-8a7b6c5d4e3f",
    "type": "REACTION",
    "category": "social",
    "priority": "normal",
    "title": "New reaction on your content",
    "body": "reacted to your content.",
    "presentationData": {
      "reactionType": "like",
      "targetType": "CONTENT_ITEM",
      "groupedActivity": {
        "activityType": "post.reaction",
        "actors": [
          {
            "id": "8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
            "username": "samwilson",
            "displayName": "Sam Wilson"
          },
          {
            "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
            "username": "mayachen",
            "displayName": "Maya Chen"
          }
        ]
      }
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
      "count": 2,
      "lastActivityAt": "2026-11-17T06:51:12.000Z"
    },
    "readAt": null,
    "status": "active",
    "expiresAt": null,
    "createdAt": "2026-11-17T06:50:05.000Z",
    "updatedAt": "2026-11-17T06:51:12.000Z"
  }
}
```

### 4. `notification.unread-count.updated`

Emitted immediately after every `notification.created` or `notification.updated` event to the same `user:<recipientUserId>` room:

```json
{
  "unreadCount": 4
}
```

### Key decisions & rationale

- **Why derive the room name exclusively from `socket.data.authenticatedUser.id`?** Clients cannot send a `"join-room"` event or choose which user ID to subscribe to. `io.on("connection")` joins `user:${user.id}` using the verified JWT identity (`src/modules/notification/realtime/notification-socket.server.ts`), and `NotificationRealtimeHandler.deliver` double-checks `notification.recipientUserId === delivery.recipientUserId` before emitting.

### Gotchas & edge cases

- **REST inbox mutations (`PATCH /:id/read`, `POST /read-all`, `POST /:id/dismiss`, `DELETE /:id`) do NOT emit Socket.IO events:** `NotificationInboxService` (`src/modules/notification/services/notification-inbox.service.ts`) mutates PostgreSQL and returns the updated state in the HTTP response without emitting a Socket.IO event. The client tab performing the mutation should update its local state from the REST response.

- **Token expiration on long-lived connections:** `io.use(...)` validates the JWT and session at handshake time. If the socket disconnects and reconnects after 15 minutes (`JWT_ACCESS_EXPIRE`), the reconnection handshake will fail with `"Invalid or expired access token."` unless the client updates `socket.auth = { token: latestAccessToken }` whenever it refreshes its access token.

## Related

- [Notification & Preference Endpoints](./endpoints/notifications.md)
- [Authorization](./authorization.md)
- [Frontend Authentication & Token Flow](./authentication.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
