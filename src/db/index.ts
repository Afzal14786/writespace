import type { ConnectionOptions as TlsConnectionOptions } from "node:tls";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import env from "@config/env";
import logger from "@config/logger";
import * as schema from "./schema";

const SSL_QUERY_PARAMS = [
  "sslmode",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "sslcrl",
] as const;

/**
 * Decode a PEM certificate supplied via environment variables.
 *
 * Cloud platforms often corrupt multi-line PEM values, so certificates may be
 * provided either as a single-line Base64-encoded PEM string or as a raw PEM
 * block (optionally using escaped `\n` sequences).
 */
function decodePemCertificate(rawValue: string, envVarName: string): string {
  const trimmed = rawValue.trim();

  const decoded = trimmed.includes("-----BEGIN ")
    ? trimmed.replace(/\\n/g, "\n")
    : Buffer.from(trimmed, "base64").toString("utf8").trim();

  if (!decoded.includes("-----BEGIN CERTIFICATE-----")) {
    throw new Error(
      `${envVarName} is not a valid PEM or Base64-encoded PEM certificate`,
    );
  }

  return decoded;
}

/**
 * Strip libpq SSL query parameters from a PostgreSQL connection URI.
 *
 * `pg-connection-string` translates `sslmode=*` into its own `ssl` object,
 * which can override custom CA certificates passed to `new Pool({ ssl })`.
 * Removing those query params ensures the explicit TLS config below wins.
 */
function stripSslQueryParams(rawUrl: string): string {
  const parsed = new URL(rawUrl);

  for (const param of SSL_QUERY_PARAMS) {
    parsed.searchParams.delete(param);
  }

  return parsed.toString();
}

/**
 * Build the Node TLS options for managed PostgreSQL deployments (e.g., Aiven).
 * Returns `undefined` for local Docker / PgBouncer setups where TLS is off.
 */
function buildPostgresSslConfig(): TlsConnectionOptions | undefined {
  if (!env.DB_SSL_ENABLED && !env.DB_SSL_CA) {
    return undefined;
  }

  return {
    rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED,
    ...(env.DB_SSL_CA
      ? { ca: decodePemCertificate(env.DB_SSL_CA, "DB_SSL_CA") }
      : {}),
  };
}

const sslConfig = buildPostgresSslConfig();
const connectionString = sslConfig
  ? stripSslQueryParams(env.DATABASE_URL)
  : env.DATABASE_URL;

export const pool = new Pool({
  connectionString,
  max: env.DB_POOL_MAX,
  min: env.DB_POOL_MIN,
  idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
  ...(sslConfig ? { ssl: sslConfig } : {}),
});

pool.on("error", (error) => {
  logger.error("Unexpected PostgreSQL pool error", {
    error,
  });
});

export const db = drizzle(pool, {
  schema,
});

/**
 * Transaction type inferred from this project's configured Drizzle database.
 *
 * Repositories can accept this type when they need to participate in a
 * transaction started by a feature-level operation. Deriving it from `db`
 * keeps the type aligned with the actual Node PostgreSQL driver and schema.
 */
export type DatabaseTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];
