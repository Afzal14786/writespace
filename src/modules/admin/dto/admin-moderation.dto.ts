import { z } from "zod";

import {
  ACCOUNT_APPEAL_STATUSES,
  CONTENT_REPORT_REASONS,
  CONTENT_REPORT_RESOLUTION_ACTIONS,
  CONTENT_REPORT_STATUSES,
  CONTENT_REPORT_TARGET_TYPES,
} from "@db/schema";

import { UUID_REGEX } from "./admin-user.dto";

/** Reusable strict UUID string validator for route parameters. */
const uuidSchema = z.string().trim().regex(UUID_REGEX, "Invalid UUID format");

/**
 * Optional operator note/reason attached to moderation actions.
 * `.optional()` is placed after `.transform()` for Zod v4 `.default({})` compatibility.
 */
const optionalNoteSchema = z
  .string()
  .trim()
  .max(500, "Note cannot exceed 500 characters")
  .transform((value) => (value.length > 0 ? value : undefined))
  .optional();

/** Required justification for destructive or visibility-removing moderation actions. */
const requiredReasonSchema = z
  .string()
  .trim()
  .min(3, "Reason must be at least 3 characters")
  .max(500, "Reason cannot exceed 500 characters");

const optionalReasonBodySchema = z
  .object({
    reason: optionalNoteSchema,
  })
  .optional()
  .default({});


/*  Reports Queue DTOs */

/**
 * Query validation for `GET /api/v1/admin/reports`.
 * Supports filtering by triage status, target type, and abuse category.
 */
export const listAdminReportsQuerySchema = z.object({
  status: z.enum(CONTENT_REPORT_STATUSES).optional(),
  targetType: z.enum(CONTENT_REPORT_TARGET_TYPES).optional(),
  reason: z.enum(CONTENT_REPORT_REASONS).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

/**
 * Request validation for `PATCH /api/v1/admin/reports/:id`.
 *
 * Allows an administrator to dismiss a report or mark it reviewed while
 * optionally executing a compound enforcement action (`hide_target`,
 * `delete_target`, or `hide_and_suspend_author`) in the same transaction.
 */
export const resolveReportSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    status: z.enum(["reviewed", "dismissed"]),
    resolutionAction: z
      .enum(CONTENT_REPORT_RESOLUTION_ACTIONS)
      .optional()
      .default("none"),
    resolutionNote: optionalNoteSchema,
  }),
});


/*  Direct Content & Comment Moderation DTOs */

/** Request validation for hiding a Post, Article, or Comment. */
export const hideModerationTargetSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    reason: requiredReasonSchema,
  }),
});

/** Request validation for restoring a previously hidden Post, Article, or Comment. */
export const restoreModerationTargetSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: optionalReasonBodySchema,
});

/** Request validation for permanently deleting a Post, Article, or Comment. */
export const deleteModerationTargetSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    reason: requiredReasonSchema,
  }),
});


/*  Account Appeals DTOs (Public + Admin) */

/**
 * Request validation for `POST /api/v1/appeals/request-otp`.
 * Initiates email ownership verification for a suspended account.
 */
export const requestAppealOtpSchema = z.object({
  body: z.object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Please provide a valid email address"),
  }),
});

/**
 * Request validation for `POST /api/v1/appeals`.
 * Verifies the 6-digit email OTP and creates a `pending` appeal record.
 */
export const submitAppealSchema = z.object({
  body: z.object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Please provide a valid email address"),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Verification code must be a 6-digit number"),
    message: z
      .string()
      .trim()
      .min(15, "Please explain your appeal in at least 15 characters")
      .max(2000, "Appeal message cannot exceed 2000 characters"),
  }),
});

/**
 * Query validation for `GET /api/v1/admin/appeals`.
 */
export const listAdminAppealsQuerySchema = z.object({
  status: z.enum(ACCOUNT_APPEAL_STATUSES).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

/**
 * Request validation for `PATCH /api/v1/admin/appeals/:id`.
 */
export const reviewAppealSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    decision: z.enum(["approved", "rejected"]),
    reviewNote: optionalNoteSchema,
  }),
});

export type ListAdminReportsQuery = z.infer<typeof listAdminReportsQuerySchema>;
export type ResolveReportBody = z.infer<typeof resolveReportSchema>["body"];
export type HideModerationTargetBody = z.infer<
  typeof hideModerationTargetSchema
>["body"];
export type RestoreModerationTargetBody = z.infer<
  typeof restoreModerationTargetSchema
>["body"];
export type DeleteModerationTargetBody = z.infer<
  typeof deleteModerationTargetSchema
>["body"];
export type RequestAppealOtpBody = z.infer<
  typeof requestAppealOtpSchema
>["body"];
export type SubmitAppealBody = z.infer<typeof submitAppealSchema>["body"];
export type ListAdminAppealsQuery = z.infer<typeof listAdminAppealsQuerySchema>;
export type ReviewAppealBody = z.infer<typeof reviewAppealSchema>["body"];
