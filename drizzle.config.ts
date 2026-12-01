import "dotenv/config";
import type { ConnectionOptions as TlsConnectionOptions } from "node:tls";
import { defineConfig } from "drizzle-kit";

import { HTTP_STATUS } from "./src/shared/constants/http-codes";
import { AppError } from "./src/shared/utils/app.error";

/**
 * Drizzle Kit must use a direct PostgreSQL connection for schema
 * migrations and database administration.
 *
 * This connection intentionally bypasses PgBouncer so migration
 * operations do not depend on transaction-pooling behaviour.
 *
 * DATABASE_DIRECT_URL is required rather than falling back to
 * DATABASE_URL. This prevents migrations from accidentally using
 * the application runtime connection through PgBouncer.
 */
const databaseDirectUrl = process.env.DATABASE_DIRECT_URL;

if (!databaseDirectUrl) {
  throw new AppError(
    HTTP_STATUS.INTERNAL_SERVER_ERROR,
    "DATABASE_DIRECT_URL must be configured for Drizzle Kit operations.",
  );
}

/**
 * Decode a PEM certificate supplied either as a raw PEM block (with literal or
 * escaped `\n` newlines) or as a single-line Base64-encoded PEM string.
 */
function decodePemCertificate(rawValue: string, envVarName: string): string {
  const trimmed = rawValue.trim();

  const decoded = trimmed.includes("-----BEGIN ")
    ? trimmed.replace(/\\n/g, "\n")
    : Buffer.from(trimmed, "base64").toString("utf8").trim();

  if (!decoded.includes("-----BEGIN CERTIFICATE-----")) {
    throw new AppError(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      `${envVarName} is not a valid PEM or Base64-encoded PEM certificate.`,
    );
  }

  return decoded;
}

function parseBooleanEnv(
  rawValue: string | undefined,
  defaultValue: boolean,
): boolean {
  if (rawValue === undefined || rawValue.trim() === "") {
    return defaultValue;
  }

  const normalized = rawValue.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;

  return defaultValue;
}

/**
 * Build PostgreSQL credentials for Drizzle Kit.
 *
 * - Local non-TLS setups pass `DATABASE_DIRECT_URL` directly.
 * - Managed TLS databases (e.g., Aiven) parse the URI into discrete fields so
 *   explicit `ssl` options (`ca`, `rejectUnauthorized`) are passed cleanly
 *   without being overridden by `sslmode` query parameters in the URL.
 */
function buildDbCredentials(rawUrl: string):
  | { url: string }
  | {
      host: string;
      port: number;
      user?: string;
      password?: string;
      database: string;
      ssl: TlsConnectionOptions;
    } {
  const rawCa = process.env.DB_SSL_CA?.trim();
  const sslEnabled = parseBooleanEnv(process.env.DB_SSL_ENABLED, false);

  if (!sslEnabled && !rawCa) {
    return { url: rawUrl };
  }

  const parsed = new URL(rawUrl);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));

  if (!database) {
    throw new AppError(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      "DATABASE_DIRECT_URL must specify a target database name.",
    );
  }

  const rejectUnauthorized = parseBooleanEnv(
    process.env.DB_SSL_REJECT_UNAUTHORIZED,
    true,
  );

  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    user: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    database,
    ssl: {
      rejectUnauthorized,
      ...(rawCa ? { ca: decodePemCertificate(rawCa, "DB_SSL_CA") } : {}),
    },
  };
}

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",

  /**
   * Keep migration history separate from application tables.
   * The writespace_migrator role owns this schema.
   */
  migrations: {
    schema: "drizzle",
    table: "__drizzle_migrations",
  },

  dbCredentials: buildDbCredentials(databaseDirectUrl),
});
