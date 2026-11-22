---
description: Endpoint reference for /api/v1/users, including username availability, suggested author discovery, user search, public profile reads, profile updates, password changes, account suspension, and dynamic OG images.
---

# User & Follow Endpoints

> **Purpose:** Document the request parameters, multipart upload fields, and response shapes for all 10 `/api/v1/users/*` endpoints (`src/modules/users/user.routes.ts`).
> **Audience:** First-party web/native client developers.
> **Prerequisites:** Read [API Overview & First-Party Scope](./overview.md) and [Users & Social Graph](../../modules/users.md).

## Overview

The `/api/v1/users` router (`src/modules/users/user.routes.ts`) exposes one unauthenticated registration helper (`GET /check-username`), three public-readable endpoints using `optionalAuthenticate` (`GET /suggested`, `GET /profile/:username`, `GET /og/:username`), and six authenticated endpoints for user search, current-user lookup, profile updates, password changes, account suspension, and follow toggling.

---

## 1. `GET /api/v1/users/check-username`

Check whether a username is available during registration, returning up to 3 available suggestions if taken (`UserController.checkUsername`).

- **Auth required:** None (Public)
- **Query parameters:** `username` (`string`, required, normalized with `.trim().toLowerCase()`)

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s "http://localhost:8000/api/v1/users/check-username?username=alexmorgan"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(
  `${SERVER_URL}/users/check-username?username=${encodeURIComponent(username)}`,
);
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK` — username taken)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Username availability checked",
  "data": {
    "available": false,
    "suggestions": ["alexmorgan412", "alexmorgan883", "alexmorgan195"]
  },
  "timestamp": "2026-11-22T07:05:00.000Z"
}
```

When available: `"data": { "available": true }` (`suggestions` is omitted).

### Status codes & errors

| Status | `message`                                | Cause                                  |
| :----- | :--------------------------------------- | :------------------------------------- |
| `200`  | `"Username availability checked"`        | Availability resolved (taken or free). |
| `400`  | `"Username query parameter is required"` | Missing `username` query param.        |

## 2. `GET /api/v1/users/suggested`

Retrieve suggested active authors for discovery widgets (`UserController.getSuggestedUsers`).

- **Auth required:** Optional (`optionalAuthenticate`). Unauthenticated visitors receive the top active authors ordered by `totalFollowers DESC, totalPosts DESC, createdAt ASC`; authenticated callers additionally exclude themselves and any author they already follow.
- **Query parameters:** `limit` (integer `1..20`, default `5`)

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s "http://localhost:8000/api/v1/users/suggested?limit=5" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/users/suggested?limit=5`, {
  headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Suggested users retrieved successfully",
  "data": {
    "users": [
      {
        "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
        "username": "mayachen",
        "fullname": "Maya Chen",
        "headline": "Software Engineer",
        "bio": "Software engineer interested in clean architecture and developer productivity.",
        "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen](https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen)",
        "totalPosts": 10,
        "totalFollowers": 3,
        "isFollowingByMe": false
      }
    ]
  },
  "timestamp": "2026-11-22T07:05:30.000Z"
}
```

### Status codes & errors

| Status | `message`                                     | Cause                               |
| :----- | :-------------------------------------------- | :---------------------------------- |
| `200`  | `"Suggested users retrieved successfully"`    | Active author suggestions returned. |
| `400`  | `"Limit must be an integer between 1 and 20"` | Invalid `limit` query parameter.    |

## 3. `GET /api/v1/users/search`

Search active users (`status = 'active'`) by case-insensitive substring match (`ILIKE %q%`) on `username` or `fullname`, returning at most 5 matches (`UserController.searchUsers`).

- **Auth required:** `Bearer` access JWT (`authenticate`)
- **Query parameters:** `q` (`string`, optional; empty or omitted `q` returns `data: []`)

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s "http://localhost:8000/api/v1/users/search?q=maya" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/users/search?q=maya`, {
  headers: { Authorization: `Bearer ${accessToken}` },
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Search results retrieved",
  "data": [
    {
      "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
      "username": "mayachen",
      "fullname": "Maya Chen",
      "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen](https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen)",
      "headline": "Software Engineer"
    }
  ],
  "timestamp": "2026-11-22T07:06:00.000Z"
}
```

### Status codes & errors

| Status | `message`                                                       | Cause                                |
| :----- | :-------------------------------------------------------------- | :----------------------------------- |
| `200`  | `"Search results retrieved"`                                    | Query executed (`data` may be `[]`). |
| `401`  | `"No token provided, authorization denied"` / `"Token expired"` | Unauthenticated or expired JWT.      |

## 4. `GET /api/v1/users/me` & `GET /api/v1/users/profile/:username`

| Endpoint                              | Auth                              | Purpose                                                                                                                                                                                                 | Path Params                        | Response `data` Shape                                                                          | Error Codes                                                                           |
| :------------------------------------ | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------- | :--------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| `GET /api/v1/users/me`                | Required (`authenticate`)         | Retrieve the authenticated caller's own `PublicUser` record (includes `email`, `role`, `status`, `profileImagePublicId`, `bannerImagePublicId`, `updatedAt`).                                           | None                               | `PublicUser` (see `POST /auth/verify-email` response in [Auth & Session Endpoints](./auth.md)) | `401` unauthorized; `404` `"User session invalid"`                                    |
| `GET /api/v1/users/profile/:username` | Optional (`optionalAuthenticate`) | Retrieve an active user's `PublicProfile` plus `isFollowingByMe` (`false` for unauthenticated visitors or when viewing own profile). Omits `email`, `role`, `status`, and Cloudinary `publicId` fields. | `:username` (`string`, lowercased) | `PublicProfile & { isFollowingByMe: boolean }` (example below)                                 | `400` `"Username parameter is required"`; `404` `"User not found"` (inactive/missing) |

### Example: `GET /api/v1/users/profile/:username`

{% tabs %}
{% tab title="curl" %}

```bash
curl -s http://localhost:8000/api/v1/users/profile/mayachen \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/users/profile/mayachen`, {
  headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "User profile retrieved successfully",
  "data": {
    "id": "6f9619ff-8b86-d011-b42d-00c04fc964ff",
    "fullname": "Maya Chen",
    "username": "mayachen",
    "bio": "Software engineer interested in clean architecture and developer productivity.",
    "headline": "Software Engineer",
    "location": "Singapore",
    "profileImageUrl": "[https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen](https://api.dicebear.com/9.x/avataaars/svg?seed=mayachen)",
    "bannerImageUrl": "[https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1400](https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1400)",
    "youtube": null,
    "instagram": null,
    "facebook": null,
    "twitter": null,
    "github": null,
    "website": "[https://example.com/profiles/mayachen](https://example.com/profiles/mayachen)",
    "linkedin": null,
    "leetcode": null,
    "geeksforgeeks": null,
    "codeforces": null,
    "totalPosts": 10,
    "totalReads": 2450,
    "totalFollowers": 3,
    "totalFollowing": 3,
    "createdAt": "2025-01-02T00:00:00.000Z",
    "isFollowingByMe": true
  },
  "timestamp": "2026-11-22T07:07:00.000Z"
}
```

## 5. `PUT /api/v1/users/:id`

Update profile fields (`personal_info`, `social_links`) and/or upload a new `profileImage` or `bannerImage` (`UserController.updateProfile`).

- **Auth required:** `Bearer` access JWT. Caller must be the account owner (`req.params.id === req.user.id`) or have `role === "admin"` (`authorizeProfileOwnerOrAdmin`).
- **Content types:** `application/json` (for text/link updates) or `multipart/form-data` (for `profileImage` and `bannerImage` uploads).
- **Cloudinary cleanup:** `UserService.updateUser` locks the user row inside a transaction to capture replaced `profileImagePublicId` / `bannerImagePublicId` values and enqueues them to `media-cleanup` after commit. If the update fails after Multer uploaded new files, those newly uploaded `publicId`s are enqueued for cleanup so failed requests do not leak assets.

### Request body & multipart fields (`UpdateProfileSchema`)

| Field / Path             | Type                       | Constraints & Description                                                                                                                                                         |
| :----------------------- | :------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `personal_info.fullname` | `string` (optional)        | Min `3` chars. Updating `fullname` triggers a confirmation email (`Profile Information Updated`).                                                                                 |
| `personal_info.headline` | `string` (optional)        | Max `200` chars.                                                                                                                                                                  |
| `personal_info.location` | `string` (optional)        | Max `100` chars.                                                                                                                                                                  |
| `personal_info.bio`      | `string` (optional)        | Max `500` chars.                                                                                                                                                                  |
| `social_links.*`         | `string` (optional)        | Keys: `twitter`, `github`, `website`, `linkedin`, `instagram`, `youtube`, `facebook`, `leetcode`, `geeksforgeeks`, `codeforces`. Each must be a valid URL or `""` (empty string). |
| `profileImage`           | File (multipart, optional) | Max 1 file (`<= 5 MB`, `.jpg`/`.jpeg`/`.png`/`.gif`/`.webp`).                                                                                                                     |
| `bannerImage`            | File (multipart, optional) | Max 1 file (`<= 5 MB`, `.jpg`/`.jpeg`/`.png`/`.gif`/`.webp`).                                                                                                                     |

### Request example

{% tabs %}
{% tab title="curl (JSON Update)" %}

```bash
curl -s -X PUT http://localhost:8000/api/v1/users/5b7c8232-0251-5341-8911-d6d56f3641b1 \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "personal_info": {
      "headline": "Staff Backend Engineer",
      "location": "Mumbai, India"
    },
    "social_links": {
      "github": "[https://github.com/Afzal14786](https://github.com/Afzal14786)",
      "website": ""
    }
  }'
```

{% endtab %}
{% tab title="Fetch (Multipart Image Upload)" %}

```typescript
const formData = new FormData();
formData.append("profileImage", avatarFile);
formData.append("bannerImage", bannerFile);

const res = await fetch(`${SERVER_URL}/users/${userId}`, {
  method: "PUT",
  headers: { Authorization: `Bearer ${accessToken}` },
  body: formData,
});
```

{% endtab %}
{% endtabs %}

### Response example (`200 OK`)

`"message": "Profile updated successfully"`, `data: PublicUser`.

### Status codes & errors

| Status | `message`                                             | Cause                                       |
| :----- | :---------------------------------------------------- | :------------------------------------------ |
| `200`  | `"Profile updated successfully"`                      | Update persisted.                           |
| `400`  | `"No valid fields provided for update"`               | Request body contains no recognized fields. |
| `400`  | `"Validation failed"`                                 | Zod schema failure (`UpdateProfileSchema`). |
| `403`  | `"You do not have permission to update this profile"` | Caller is neither owner nor admin.          |
| `404`  | `"User not found during update"`                      | Target `:id` does not exist.                |

## 6. `PUT /api/v1/users/me/password`

Change the authenticated user's password and atomically revoke all other active sessions while keeping `currentSessionId` signed in (`UserController.updatePassword`). Also mounted at `PUT /api/v1/auth/update-password`.

- **Auth required:** `Bearer` access JWT

### Request body (`updatePasswordSchema`)

| Field             | Type     | Required | Constraints                                                   |
| :---------------- | :------- | :------- | :------------------------------------------------------------ |
| `currentPassword` | `string` | Yes      | Min `1` char.                                                 |
| `newPassword`     | `string` | Yes      | Min `8` chars; must contain uppercase, lowercase, and number. |

### Request example

{% tabs %}
{% tab title="curl" %}

```bash
curl -s -X PUT http://localhost:8000/api/v1/users/me/password \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "currentPassword": "WritespaceDemo2026!",
    "newPassword": "NewSecurePassword2026!"
  }'
```

{% endtab %}
{% tab title="Fetch (TypeScript)" %}

```typescript
const res = await fetch(`${SERVER_URL}/users/me/password`, {
  method: "PUT",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    currentPassword: "WritespaceDemo2026!",
    newPassword: "NewSecurePassword2026!",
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
  "message": "Password updated successfully. Other sessions have been signed out.",
  "data": null,
  "timestamp": "2026-11-22T07:08:00.000Z"
}
```

### Status codes & errors

| Status | `message`                                                               | Cause                                       |
| :----- | :---------------------------------------------------------------------- | :------------------------------------------ |
| `200`  | `"Password updated successfully. Other sessions have been signed out."` | Password changed; other sessions revoked.   |
| `400`  | `"User not found or uses social login without a password."`             | OAuth-only account with no `password_hash`. |
| `401`  | `"Incorrect current password"`                                          | `currentPassword` mismatch.                 |
| `409`  | `"Your password has changed. Please try again."`                        | Concurrent password-change race.            |

## 7. `DELETE /api/v1/users/:id`, `POST /api/v1/users/:id/follow` & `GET /api/v1/users/og/:username`

| Method & Path                    | Auth                              | Purpose & Behavior                                                                                                                                                                                                                                    | `200 OK` Response                                                                                                                           | Error Codes                                                                           |
| :------------------------------- | :-------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------ |
| `DELETE /api/v1/users/:id`       | `Bearer` JWT (Owner or admin)     | Soft-deletes/suspends the account (`status = 'suspended'`), revokes all active sessions, and emits `account.suspended` security alert.                                                                                                                | `{ "success": true, "statusCode": 200, "message": "Account has been successfully suspended", "data": null }`                                | `403` `"You do not have permission to delete this account"`; `404` `"User not found"` |
| `POST /api/v1/users/:id/follow`  | `Bearer` JWT (`authenticate`)     | Toggles the follow relationship between `req.user.id` and `:id` via `followService.toggleFollow`. (For idempotent explicit follow/unfollow, see `/api/v1/interactions/users/:userId/follow` in [Interaction & Comment Endpoints](./interactions.md).) | `{ "success": true, "statusCode": 200, "message": "Follow status updated successfully", "data": { "status": "followed" \| "unfollowed" } }` | `400` `"You cannot follow yourself"`; `404` `"User not found"`                        |
| `GET /api/v1/users/og/:username` | Optional (`optionalAuthenticate`) | Renders and streams a 1200x630 PNG profile card (`Content-Type: image/png`, `Cache-Control: public, max-age=86400`) via `generateProfileOgImage` for active accounts (`status = 'active'`).                                                           | Raw binary PNG buffer (not JSON)                                                                                                            | `404` plain text `"Image generation failed"`                                          |

## Key decisions & rationale

- **Why keep `POST /api/v1/users/:id/follow` alongside `/api/v1/interactions/users/:userId/follow`?** `UserController.toggleFollow` preserves backward compatibility with UI buttons that expect a single toggle endpoint returning `{ status: "followed" | "unfollowed" }`, while delegating the actual transaction and outbox event recording to `followService.toggleFollow` (`src/modules/interactions/services/follow.service.ts`).

## Gotchas & edge cases

- **Separate JSON and multipart calls recommended on `PUT /api/v1/users/:id`:** Because `parseFormDataJson` (`src/shared/middlewares/parse-form-data.middleware.ts`) does not parse `personal_info` or `social_links` from JSON strings in `multipart/form-data`, send text/link updates as `application/json` and avatar/banner file uploads as `multipart/form-data`.

## Related

- [Posts Endpoints](./posts.md)
- [Interaction & Comment Endpoints](./interactions.md)
- [Auth & Session Endpoints](./auth.md)

---

_Last verified against: v1.0.0 (editor/notion_compatable, 2026-11-22)_
