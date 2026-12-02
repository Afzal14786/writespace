import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(8000),

    // PostgreSQL

    DATABASE_URL: z.string().url("DATABASE_URL must be a valid URL"),
    DB_POOL_MIN: z.coerce.number().int().min(0).default(2),
    DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
    DB_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
    DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),

    // PostgreSQL TLS configuration for managed cloud databases (e.g., Aiven).
    // Disabled by default so local Docker and PgBouncer setups require no TLS config.
    DB_SSL_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("false"),

    // Optional CA certificate provided either as a single-line Base64-encoded PEM
    // string (recommended for cloud env dashboards) or as a raw PEM certificate.
    DB_SSL_CA: z.string().trim().min(1).optional(),

    // Enforce strict server certificate validation whenever PostgreSQL TLS is active.
    DB_SSL_REJECT_UNAUTHORIZED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("true"),

    // Redis / Valkey

    REDIS_URL: z
      .string()
      .url("REDIS_URL must be a valid URL")
      .default("redis://localhost:6379"),
    REDIS_PASSWORD: z.string().optional(),
    REDIS_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),

    // Optional custom CA certificate (Base64-encoded PEM or raw PEM) for managed
    // Redis/Valkey TLS endpoints that do not use a publicly trusted root CA.
    REDIS_TLS_CA: z.string().trim().min(1).optional(),

    // Enforce strict TLS certificate verification on rediss:// and valkeys:// connections.
    REDIS_TLS_REJECT_UNAUTHORIZED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("true"),

    // BullMQ / Workers

    EMAIL_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),

    MEDIA_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
    EMAIL_QUEUE_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    MEDIA_QUEUE_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    QUEUE_BACKOFF_DELAY_MS: z.coerce.number().int().positive().default(1000),

    // Legacy notification queue.
    NOTIFICATION_WORKER_CONCURRENCY: z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10),

    NOTIFICATION_QUEUE_ATTEMPTS: z.coerce
      .number()
      .int()
      .min(1)
      .max(10)
      .default(2),

    // Durable notification delivery reconciliation.

    // Frequency at which the reconciliation worker inspects deliveries.
    NOTIFICATION_RECONCILIATION_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15000),

    // Keep reconciliation batches bounded to avoid long-running database transactions.
    NOTIFICATION_RECONCILIATION_BATCH_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(250)
      .default(25),

    // Lease prevents multiple reconciliation workers from repairing
    // the same delivery concurrently.
    NOTIFICATION_RECONCILIATION_LEASE_DURATION_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30000),

    // Stop automatic queue recovery after a bounded number of repairs.
    NOTIFICATION_RECONCILIATION_MAX_ATTEMPTS: z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .default(5),

    // Give the normal delivery worker time to process newly published jobs.
    NOTIFICATION_RECONCILIATION_INITIAL_GRACE_PERIOD_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30000),

    // Minimum delay before inspecting a delivery again after reconciliation.
    NOTIFICATION_RECONCILIATION_RETRY_DELAY_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60000),

    // Durable notification event pipeline.
    // Disabled by default until the outbox/processed-events migration has
    // been reviewed and applied to the target PostgreSQL database.
    OUTBOX_PROCESSING_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("false"),

    // How frequently the dispatcher looks for pending outbox events.
    OUTBOX_DISPATCHER_POLL_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(1000),

    // Keep batches bounded so a dispatcher does not claim more rows than
    // it can reasonably hand off before its lease expires.
    OUTBOX_DISPATCHER_BATCH_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(250)
      .default(25),

    // If a dispatcher crashes, another instance can reclaim the event
    // after this lease expires.
    OUTBOX_DISPATCHER_LEASE_DURATION_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60000),

    // Lease duration for an individual notification channel delivery.
    // The delivery worker renews this lease while its handler is running.
    NOTIFICATION_DELIVERY_LEASE_DURATION_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60000),

    // Maximum number of failed queue handoff attempts before an outbox
    // event moves to FAILED for inspection/recovery.
    OUTBOX_DISPATCHER_MAX_ATTEMPTS: z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10),

    // Exponential retry delay for the outbox-to-BullMQ handoff.
    OUTBOX_DISPATCHER_BACKOFF_BASE_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(1000),

    OUTBOX_DISPATCHER_BACKOFF_MAX_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60000),

    // Self keep-alive worker (prevents idle spin-down on PaaS free tiers).
    KEEP_ALIVE_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("false"),

    KEEP_ALIVE_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(60_000)
      .default(14 * 60 * 1000),

    // Optional explicit health URL; defaults to <SERVER_URL origin>/health/live.
    KEEP_ALIVE_URL: z
      .string()
      .trim()
      .url("KEEP_ALIVE_URL must be a valid URL")
      .optional(),

    // HTTP / Application

    CLIENT_URL: z
      .string()
      .trim()
      .url("CLIENT_URL must be a valid URL")
      .default("http://localhost:5173")
      .transform((value) => value.replace(/\/+$/, "")),

    // Optional comma-separated list of additional browser origins allowed by CORS
    // (e.g., landing page: "https://writespace-app.netlify.app").
    // CLIENT_URL's origin is always included automatically.
    CORS_ALLOWED_ORIGINS: z
      .string()
      .optional()
      .transform((value, ctx) => {
        if (!value || !value.trim()) {
          return [] as string[];
        }

        const origins: string[] = [];

        for (const rawEntry of value.split(",")) {
          const entry = rawEntry.trim();
          if (!entry) continue;

          try {
            const parsed = new URL(entry);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
              ctx.addIssue({
                code: "custom",
                message: `CORS_ALLOWED_ORIGINS entry "${entry}" must use http or https`,
              });
              return z.NEVER;
            }
            origins.push(parsed.origin);
          } catch {
            ctx.addIssue({
              code: "custom",
              message: `CORS_ALLOWED_ORIGINS contains invalid URL: "${entry}"`,
            });
            return z.NEVER;
          }
        }

        return origins;
      }),

    SERVER_URL: z
      .string()
      .trim()
      .url("SERVER_URL must be a valid URL")
      .default("http://localhost:8000/api/v1")
      .transform((value) => value.replace(/\/+$/, "")),

    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),

    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),

    // Rate limiting

    // General API: 300 requests per IP per 15 minutes.
    API_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(900000),
    API_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(300),

    // Login: IP-based limit.
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(900000),
    LOGIN_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(10),

    // Login: email-based failed-attempt limit.
    LOGIN_EMAIL_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(900000),
    LOGIN_EMAIL_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(5),

    // Registration: IP-based limit.
    REGISTER_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(3600000),
    REGISTER_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(10),

    // Registration: email-based limit.
    REGISTER_EMAIL_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(3600000),
    REGISTER_EMAIL_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(3),

    // Email verification: IP-based failed-attempt limit.
    EMAIL_VERIFICATION_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(900000),
    EMAIL_VERIFICATION_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(10),

    // Email verification: email-based failed-attempt limit.
    EMAIL_VERIFICATION_EMAIL_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(600000),
    EMAIL_VERIFICATION_EMAIL_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(5),

    // Forgot password: IP-based limit.
    FORGOT_PASSWORD_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(3600000),
    FORGOT_PASSWORD_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(5),

    // Forgot password: email-based limit.
    FORGOT_PASSWORD_EMAIL_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(3600000),
    FORGOT_PASSWORD_EMAIL_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(3),

    // Reset password: IP-based failed-attempt limit.
    RESET_PASSWORD_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(900000),
    RESET_PASSWORD_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(10),

    // Authentication

    JWT_ACCESS_SECRET: z.string().min(1, "JWT_ACCESS_SECRET is required"),
    JWT_REFRESH_SECRET: z.string().min(1, "JWT_REFRESH_SECRET is required"),
    JWT_ACCESS_EXPIRE: z.string().default("15m"),

    // Session lifecycle
    SESSION_IDLE_TIMEOUT_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(7 * 24 * 60 * 60),

    SESSION_ABSOLUTE_TIMEOUT_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(30 * 24 * 60 * 60),

    AUTH_CHALLENGE_SECRET: z
      .string()
      .regex(
        /^[a-fA-F0-9]{64}$/,
        "AUTH_CHALLENGE_SECRET must be a 64-character hexadecimal secret",
      ),

    // Cloudinary

    CLOUDINARY_CLOUD_NAME: z
      .string()
      .min(1, "CLOUDINARY_CLOUD_NAME is required"),
    CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required"),
    CLOUDINARY_API_SECRET: z
      .string()
      .min(1, "CLOUDINARY_API_SECRET is required"),

    // Upload limits

    MAX_FILE_SIZE_MB: z.coerce.number().positive().default(5),
    MAX_FILES_PER_UPLOAD: z.coerce.number().int().positive().default(12),

    // Email Transport
    // Defaults to "smtp" for local development and VPS environments.
    // Set to "brevo" on PaaS hosts that block outbound SMTP ports (e.g., Render Free).
    EMAIL_PROVIDER: z.enum(["smtp", "brevo"]).default("smtp"),
    EMAIL_FROM_NAME: z.string().trim().min(1).default("Writespace"),
    EMAIL_FROM: z
      .string()
      .trim()
      .email("EMAIL_FROM must be a valid email address")
      .optional(),

    // Brevo Transactional Email API (HTTPS over port 443).
    // Required only when EMAIL_PROVIDER=brevo.
    BREVO_API_KEY: z.string().trim().min(1).optional(),
    BREVO_API_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),

    // SMTP Transport (required only when EMAIL_PROVIDER=smtp).
    SMTP_HOST: z.string().trim().min(1).default("smtp.gmail.com"),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_USER: z.string().trim().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),

    SMTP_CONNECTION_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30000),

    SMTP_GREETING_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),

    SMTP_SOCKET_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),

    // OAuth

    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),

    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),

    // AI

    AI_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("false"),

    AI_PROVIDER: z.enum(["gemini", "mock"]).default("gemini"),
    AI_MODEL: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(1000),
    AI_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
    AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
    AI_MAX_INPUT_CHARS: z.coerce.number().int().positive().default(12000),

    // OpenTelemetry / Observability

    OTEL_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .prefault("false"),
    OTEL_SERVICE_NAME: z.string().trim().min(1).default("writespace-backend"),
    OTEL_EXPORTER_OTLP_ENDPOINT: z.string().trim().url().optional(),
    OTEL_EXPORTER_OTLP_HEADERS: z.string().trim().optional(),
    OTEL_METRIC_EXPORT_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(5000)
      .default(30000),
  })
  .refine((data) => data.DB_POOL_MIN <= data.DB_POOL_MAX, {
    message: "DB_POOL_MIN cannot be greater than DB_POOL_MAX",
    path: ["DB_POOL_MIN"],
  })
  .refine(
    (data) =>
      data.OUTBOX_DISPATCHER_BACKOFF_MAX_MS >=
      data.OUTBOX_DISPATCHER_BACKOFF_BASE_MS,
    {
      message:
        "OUTBOX_DISPATCHER_BACKOFF_MAX_MS cannot be smaller than OUTBOX_DISPATCHER_BACKOFF_BASE_MS",
      path: ["OUTBOX_DISPATCHER_BACKOFF_MAX_MS"],
    },
  )
  .superRefine((data, ctx) => {
    if (data.EMAIL_PROVIDER === "smtp") {
      if (!data.SMTP_USER) {
        ctx.addIssue({
          code: "custom",
          message: "SMTP_USER is required when EMAIL_PROVIDER=smtp",
          path: ["SMTP_USER"],
        });
      }

      if (!data.SMTP_PASS) {
        ctx.addIssue({
          code: "custom",
          message: "SMTP_PASS is required when EMAIL_PROVIDER=smtp",
          path: ["SMTP_PASS"],
        });
      }

      return;
    }

    if (data.EMAIL_PROVIDER === "brevo") {
      if (!data.BREVO_API_KEY) {
        ctx.addIssue({
          code: "custom",
          message: "BREVO_API_KEY is required when EMAIL_PROVIDER=brevo",
          path: ["BREVO_API_KEY"],
        });
      }

      if (!data.EMAIL_FROM) {
        ctx.addIssue({
          code: "custom",
          message: "EMAIL_FROM is required when EMAIL_PROVIDER=brevo",
          path: ["EMAIL_FROM"],
        });
      }
    }
  })
  .superRefine((data, ctx) => {
    if (!data.AI_ENABLED) return;
    if (!data.AI_MODEL) {
      ctx.addIssue({
        code: "custom",
        message: "AI_MODEL is required when AI_ENABLED=true",
        path: ["AI_MODEL"],
      });
    }
    if (!data.GEMINI_API_KEY) {
      ctx.addIssue({
        code: "custom",
        message: "GEMINI_API_KEY is required when AI_ENABLED=true",
        path: ["GEMINI_API_KEY"],
      });
    }
  })
  .superRefine((data, ctx) => {
    if (!data.OTEL_ENABLED) return;
    if (!data.OTEL_EXPORTER_OTLP_ENDPOINT) {
      ctx.addIssue({
        code: "custom",
        message:
          "OTEL_EXPORTER_OTLP_ENDPOINT is required when OTEL_ENABLED=true",
        path: ["OTEL_EXPORTER_OTLP_ENDPOINT"],
      });
    }
  });

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error("Invalid environment variables:", _env.error.format());
  process.exit(1);
}

export const env = _env.data;
export const ALLOWED_CORS_ORIGINS: readonly string[] = Array.from(
  new Set([new URL(env.CLIENT_URL).origin, ...env.CORS_ALLOWED_ORIGINS]),
);
export default env;
