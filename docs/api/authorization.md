---
description: Account status checks, user vs. admin roles, and resource ownership enforcement matrix across Writespace v1 endpoints.
---

# Authorization & Roles

> **Purpose:** Document how Writespace enforces account status (`active`, `suspended`, `banned`), platform roles (`user`, `admin`), and resource ownership across every API route.
> **Audience:** First-party client developers and internal backend developers.
> **Prerequisites:** Read [Frontend Authentication & Token Flow](./authentication.md).

## Overview

Authorization in Writespace operates across three layers:

1. **Account status check (`users.status`):** Enforced during login (`AuthService.ensureAccountIsActive`), session validation (`SessionService.isSessionValidForAccess`), and token rotation (`RefreshTokenRepository.rotate`). Accounts with `status = "suspended"` or `"banned"` cannot authenticate or use existing sessions.
2. **Role-based access control (`users.role`):** Stored in `users.role` (`"user"` default, or `"admin"`) and encoded in the access JWT payload (`req.user.role`). Checked by `authorize(...allowedRoles)` (`src/shared/middlewares/auth.middleware.ts`) and controller/service ownership guards.
3. **Resource ownership:** Enforced inside controllers, services, and repositories by comparing `req.user.id` against `authorId`, `userId`, or `recipientUserId`.

## Platform roles (`user_role` enum)

`src/db/schema/users.ts` defines two roles: `"user"` and `"admin"`. As noted in [Known Limitations & v1 Deferred Roadmap](../reference/limitations-and-roadmap.md), a dedicated admin dashboard/panel is deferred past v1, but the `"admin"` role already has elevated permissions on three existing endpoints:

| Endpoint                                          | `"user"` Role Permission                                           | `"admin"` Role Permission                                        | Where Enforced                                                                                                                 |
| :------------------------------------------------ | :----------------------------------------------------------------- | :--------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| `PUT /api/v1/users/:id`                           | Can update **only own** profile (`req.params.id === req.user.id`)  | Can update **any** user's profile (`req.user.role === "admin"`)  | `authorizeProfileOwnerOrAdmin` (`src/modules/users/user.routes.ts`) & `UserController.updateProfile`                           |
| `DELETE /api/v1/users/:id`                        | Can suspend **only own** account (`req.params.id === req.user.id`) | Can suspend **any** user's account (`req.user.role === "admin"`) | `authorize("admin", "user")` (`user.routes.ts`) & `UserController.deleteUser` (`user.controller.ts`)                           |
| `DELETE /api/v1/interactions/comments/:commentId` | Can delete **only own** comment (`comment.authorId === userId`)    | Can delete **any** user's comment (`req.user?.role === "admin"`) | `InteractionsController.deleteComment` (`interactions.controllers.ts`) & `CommentService.deleteComment` (`comment.service.ts`) |

## Resource ownership & visibility matrix

All other resource mutations enforce strict owner-only access (even if the caller has `role: "admin"`):

| Resource & Operation               | Endpoint(s)                                                     | Ownership Rule                                                                                                | Failure Status & Message (Non-Owner)                                                             |
| :--------------------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------- |
| **Read Draft / Scheduled Post**    | `GET /api/v1/posts/:id`                                         | Visible only when `requesterId === post.authorId`; other users can only view `status === "published"`.        | `404 Not Found` (`"Post not found"`) — hides private existence                                   |
| **Update / Delete Post**           | `PUT /api/v1/posts/:id`<br>`DELETE /api/v1/posts/:id`           | `contentItem.authorId === userId` (`post-command.service.ts`)                                                 | `403 Forbidden` (`"You are not authorized to edit/delete this Post"`)                            |
| **Read Draft / Scheduled Article** | `GET /api/v1/articles/:slug`<br>`GET /api/v1/articles/id/:id`   | Visible only when `requesterId === article.authorId`; other users can only view `status === "published"`.     | `404 Not Found` (`"Article not found"`) — hides private existence                                |
| **Update / Delete Article**        | `PUT /api/v1/articles/:id`<br>`DELETE /api/v1/articles/:id`     | `contentItem.authorId === userId` (`article-command.service.ts`)                                              | `403 Forbidden` (`"You are not authorized to edit/delete this Article"`)                         |
| **Attach Cloudinary Media**        | `POST / PUT /api/v1/posts/*`<br>`POST / PUT /api/v1/articles/*` | `publicId.startsWith("uploads/users/${userId}/")` (`post-command.service.ts`, `article-command.service.ts`)   | `403 Forbidden` (`"You cannot attach media/a cover image that does not belong to your account"`) |
| **Edit Comment**                   | `PUT /api/v1/interactions/comments/:commentId`                  | `comment.authorId === userId` (admin override does **not** apply to editing comments in `comment.service.ts`) | `403 Forbidden` (`"You are not authorized to edit this comment"`)                                |
| **Read / Revoke Session**          | `GET / DELETE /api/v1/sessions/:sessionId`                      | `WHERE id = :sessionId AND user_id = :userId` (`session.repository.ts`)                                       | `404 Not Found` (`"Session not found."`) — hides ownership                                       |
| **Read / Mutate Notifications**    | `/api/v1/notifications/:notificationId/*`                       | `WHERE id = :notificationId AND recipient_user_id = :recipientId` (`notification.repository.ts`)              | `404 Not Found` (`"Notification not found."`) — hides ownership                                  |

## Key decisions & rationale

- **Returning `404 Not Found` instead of `403 Forbidden` on private reads and ID-scoped user resources:** When an authenticated user requests another user's draft Post (`GET /api/v1/posts/:id`), draft Article (`GET /api/v1/articles/:slug`), session (`GET /api/v1/sessions/:sessionId`), or notification (`GET /api/v1/notifications/:notificationId`), the repository filters by ownership in the SQL `WHERE` clause and returns `404 Not Found`. This prevents callers from probing UUIDs or slugs to discover whether another user owns a private draft or session.

## Gotchas & edge cases

- **Admins cannot edit or delete another user's Post or Article in v1:** `PostCommandService` (`src/modules/posts/services/post-command.service.ts`) and `ArticleCommandService` (`src/modules/articles/services/article-command.service.ts`) check `contentItem.authorId !== userId` without an admin role bypass. Content moderation by admins is limited to deleting comments (`DELETE /api/v1/interactions/comments/:commentId`) and suspending accounts (`DELETE /api/v1/users/:id`).

## Related

- [Frontend Authentication & Token Flow](./authentication.md)
- [Error Envelope & Status Codes](./errors.md)
- [Endpoints Reference](./endpoints/README.md)

---

_Last verified against: v1.0.0 (d23f05b, documentation branch, 2026-11-18)_
