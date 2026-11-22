import { z } from "zod";
import {
  CONTENT_REPORT_REASONS,
  CONTENT_REPORT_TARGET_TYPES,
} from "@db/schema/content-reports";

/**
 * Validation schema for POST /api/v1/interactions/reports.
 *
 * Allows authenticated users to report abusive or policy-violating
 * Posts, Articles (CONTENT_ITEM), or Comments (COMMENT).
 */
export const createReportSchema = z.object({
  body: z.object({
    targetType: z.enum(CONTENT_REPORT_TARGET_TYPES),
    targetId: z.string().uuid("Target ID must be a valid UUID"),
    reason: z.enum(CONTENT_REPORT_REASONS),
    details: z
      .string()
      .trim()
      .max(1000, "Report details cannot exceed 1,000 characters")
      .optional(),
  }),
});

export type CreateReportInput = z.infer<typeof createReportSchema>["body"];
