import { z } from "zod";

/** Supported rolling time ranges for daily platform trend charts. */
export const ANALYTICS_TREND_RANGES = ["7d", "30d", "90d", "1y"] as const;
export type AnalyticsTrendRange = (typeof ANALYTICS_TREND_RANGES)[number];

/** Supported downloadable report domains for `/api/v1/admin/analytics/export`. */
export const ANALYTICS_EXPORT_TYPES = [
  "users",
  "content",
  "moderation",
] as const;
export type AnalyticsExportType = (typeof ANALYTICS_EXPORT_TYPES)[number];

/** Supported BullMQ queue identifiers exposed for failed-job recovery. */
export const RETRYABLE_QUEUE_NAMES = [
  "email",
  "media",
  "notification-events",
  "notification-delivery-events",
] as const;
export type RetryableQueueName = (typeof RETRYABLE_QUEUE_NAMES)[number];

const optionalIsoDateSchema = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Date filter must be a valid ISO-8601 date or timestamp",
  })
  .optional();

/** Query validation for `GET /api/v1/admin/analytics/trends`. */
export const analyticsTrendsQuerySchema = z.object({
  range: z.enum(ANALYTICS_TREND_RANGES).optional().default("30d"),
});

/** Query validation for `GET /api/v1/admin/analytics/top`. */
export const analyticsTopQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(25).optional().default(10),
});

/** Query validation for `GET /api/v1/admin/analytics/export`. */
export const analyticsExportQuerySchema = z.object({
  type: z.enum(ANALYTICS_EXPORT_TYPES),
  format: z.enum(["csv", "json"]).optional().default("csv"),
  from: optionalIsoDateSchema,
  to: optionalIsoDateSchema,
  limit: z.coerce.number().int().min(1).max(10000).optional().default(5000),
});

/** Request validation for `POST /api/v1/admin/system/queues/:name/retry-failed`. */
export const retryFailedQueueSchema = z.object({
  params: z.object({
    name: z.enum(RETRYABLE_QUEUE_NAMES),
  }),
  body: z
    .object({
      limit: z.coerce.number().int().min(1).max(200).optional(),
    })
    .optional()
    .default({}),
});

/** Request validation for `POST /api/v1/admin/system/outbox/retry-failed`. */
export const retryFailedOutboxSchema = z.object({
  body: z
    .object({
      limit: z.coerce.number().int().min(1).max(200).optional(),
    })
    .optional()
    .default({}),
});

export type AnalyticsTrendsQuery = z.infer<typeof analyticsTrendsQuerySchema>;
export type AnalyticsTopQuery = z.infer<typeof analyticsTopQuerySchema>;
export type AnalyticsExportQuery = z.infer<typeof analyticsExportQuerySchema>;
export type RetryFailedQueueBody = z.infer<
  typeof retryFailedQueueSchema
>["body"];
export type RetryFailedOutboxBody = z.infer<
  typeof retryFailedOutboxSchema
>["body"];
