import { z } from "zod";

/**
 * Standard RFC-4122 UUID v1–v5 pattern shared across admin DTOs and
 * service-layer parameter guards.
 */
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reusable strict UUID string validator for route params and query filters. */
const uuidSchema = z.string().trim().regex(UUID_REGEX, "Invalid UUID format");

/**
 * Optional operator note/reason attached to moderation actions.
 *
 * `.optional()` is placed after `.transform()` so Zod v4 infers the field
 * as an optional object property (`reason?: string | undefined`), allowing
 * empty request bodies (`{}`) to satisfy `.default({})`.
 */
const optionalReasonSchema = z
  .string()
  .trim()
  .max(500, "Reason cannot exceed 500 characters")
  .transform((value) => (value.length > 0 ? value : undefined))
  .optional();

/**
 * Reusable optional body wrapper for endpoints where the admin may omit
 * the JSON body altogether (e.g., restore user or force-revoke sessions).
 */
const optionalReasonBodySchema = z
  .object({
    reason: optionalReasonSchema,
  })
  .optional()
  .default({});

/**
 * Query validation for `GET /api/v1/admin/users`.
 * Supports case-insensitive search, status/role filtering, deterministic
 * sorting, and bounded pagination.
 */
export const listAdminUsersQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(120, "Search query cannot exceed 120 characters")
    .transform((value) => (value.length > 0 ? value : undefined))
    .optional(),
  status: z.enum(["active", "suspended", "banned", "deleted"]).optional(),
  role: z.enum(["user", "admin"]).optional(),
  sort: z
    .enum(["newest", "oldest", "followers", "posts"])
    .optional()
    .default("newest"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

/**
 * Request validation for `POST /api/v1/admin/users/:id/suspend`.
 * Requires a human-readable reason for audit accountability and optionally
 * accepts a future ISO-8601 `suspendedUntil` timestamp for temporary timeouts.
 */
export const suspendUserSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    reason: z
      .string()
      .trim()
      .min(3, "Suspension reason must be at least 3 characters")
      .max(500, "Suspension reason cannot exceed 500 characters"),
    suspendedUntil: z
      .string()
      .trim()
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: "suspendedUntil must be a valid ISO-8601 timestamp",
      })
      .nullable()
      .optional(),
  }),
});

/**
 * Request validation for `POST /api/v1/admin/users/:id/ban`.
 * Bans are permanent until explicitly restored by an admin, so a reason
 * is mandatory.
 */
export const banUserSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    reason: z
      .string()
      .trim()
      .min(3, "Ban reason must be at least 3 characters")
      .max(500, "Ban reason cannot exceed 500 characters"),
  }),
});

/**
 * Request validation for `POST /api/v1/admin/users/:id/restore`.
 */
export const restoreUserSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: optionalReasonBodySchema,
});

/**
 * Query validation for `GET /api/v1/admin/users/:id/sessions`.
 * Defaults to active sessions only unless `?includeRevoked=true` is passed.
 */
export const listUserSessionsQuerySchema = z.object({
  includeRevoked: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((value) => value === "true"),
});

/**
 * Request validation for `DELETE /api/v1/admin/users/:id/sessions/:sessionId`.
 */
export const revokeSingleSessionSchema = z.object({
  params: z.object({
    id: uuidSchema,
    sessionId: uuidSchema,
  }),
  body: optionalReasonBodySchema,
});

/**
 * Request validation for `POST /api/v1/admin/users/:id/sessions/revoke-all`.
 */
export const revokeAllUserSessionsSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: optionalReasonBodySchema,
});

/**
 * Query validation for `GET /api/v1/admin/audit-logs`.
 * Supports filtering by dot-delimited action, target entity, target UUID,
 * or acting administrator UUID.
 */
export const listAdminAuditLogsQuerySchema = z.object({
  action: z
    .string()
    .trim()
    .max(100)
    .transform((value) => (value.length > 0 ? value : undefined))
    .optional(),
  targetType: z
    .string()
    .trim()
    .max(50)
    .transform((value) => (value.length > 0 ? value : undefined))
    .optional(),
  targetId: uuidSchema.optional(),
  adminId: uuidSchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export type ListAdminUsersQuery = z.infer<typeof listAdminUsersQuerySchema>;
export type SuspendUserBody = z.infer<typeof suspendUserSchema>["body"];
export type BanUserBody = z.infer<typeof banUserSchema>["body"];
export type RestoreUserBody = z.infer<typeof restoreUserSchema>["body"];
export type RevokeSessionBody = z.infer<
  typeof revokeSingleSessionSchema
>["body"];
export type ListUserSessionsQuery = z.infer<typeof listUserSessionsQuerySchema>;
export type ListAdminAuditLogsQuery = z.infer<
  typeof listAdminAuditLogsQuerySchema
>;
