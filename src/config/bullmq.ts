import type { ConnectionOptions as TlsConnectionOptions } from "node:tls";
import env from "./env";

/**
 * Decode a PEM certificate supplied either as a raw PEM block or as a
 * single-line Base64-encoded PEM string.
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

const redisUrl = new URL(env.REDIS_URL);
const redisProtocol = redisUrl.protocol;

const SUPPORTED_PROTOCOLS = new Set([
  "redis:",
  "rediss:",
  "valkey:",
  "valkeys:",
]);

if (!SUPPORTED_PROTOCOLS.has(redisProtocol)) {
  throw new Error(
    "REDIS_URL must use redis://, rediss://, valkey://, or valkeys://",
  );
}

const databasePath = redisUrl.pathname.replace(/^\//, "");
const redisDatabase = databasePath ? Number(databasePath) : 0;

if (!Number.isSafeInteger(redisDatabase) || redisDatabase < 0) {
  throw new Error("REDIS_URL contains an invalid database number");
}

const isTlsConnection =
  redisProtocol === "rediss:" || redisProtocol === "valkeys:";

/**
 * Build ioredis TLS options when connecting over rediss:// or valkeys://.
 * Explicitly sets SNI (`servername`) and optional custom CA verification.
 */
function buildRedisTlsOptions(): TlsConnectionOptions | undefined {
  if (!isTlsConnection) {
    return undefined;
  }

  return {
    servername: redisUrl.hostname,
    rejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED,
    ...(env.REDIS_TLS_CA
      ? { ca: decodePemCertificate(env.REDIS_TLS_CA, "REDIS_TLS_CA") }
      : {}),
  };
}

const tlsOptions = buildRedisTlsOptions();

export const bullmqRedisConnection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),

  username: redisUrl.username
    ? decodeURIComponent(redisUrl.username)
    : undefined,

  password:
    env.REDIS_PASSWORD ||
    (redisUrl.password ? decodeURIComponent(redisUrl.password) : undefined),

  db: redisDatabase,

  ...(tlsOptions ? { tls: tlsOptions } : {}),

  connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS,
};
