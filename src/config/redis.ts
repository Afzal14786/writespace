import { createClient, type RedisClientType } from "redis";
import env from "./env";
import logger from "./logger";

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

/**
 * Normalize Valkey URI schemes (`valkey://`, `valkeys://`) to the Redis
 * equivalents (`redis://`, `rediss://`) expected by `node-redis`.
 */
function normalizeRedisUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);

  if (parsed.protocol === "valkey:") {
    parsed.protocol = "redis:";
  } else if (parsed.protocol === "valkeys:") {
    parsed.protocol = "rediss:";
  }

  if (parsed.protocol !== "redis:" && parsed.protocol !== "rediss:") {
    throw new Error(
      "REDIS_URL must use redis://, rediss://, valkey://, or valkeys://",
    );
  }

  return parsed;
}

const normalizedRedisUrl = normalizeRedisUrl(env.REDIS_URL);
const isTlsConnection = normalizedRedisUrl.protocol === "rediss:";
const redisTlsCa = env.REDIS_TLS_CA
  ? decodePemCertificate(env.REDIS_TLS_CA, "REDIS_TLS_CA")
  : undefined;

const socketOptions = isTlsConnection
  ? {
      connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS,
      tls: true as const,
      // Explicitly pass SNI hostname for managed cloud proxies (e.g., Aiven Valkey).
      servername: normalizedRedisUrl.hostname,
      rejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED,
      ...(redisTlsCa ? { ca: redisTlsCa } : {}),
    }
  : {
      connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS,
    };

export const client: RedisClientType = createClient({
  url: normalizedRedisUrl.toString(),
  // Only supply top-level password when explicitly configured so credentials
  // embedded in REDIS_URL are preserved without being overwritten.
  ...(env.REDIS_PASSWORD ? { password: env.REDIS_PASSWORD } : {}),
  socket: socketOptions,
});

client.on("error", (err: Error) => {
  logger.error("Redis client error", {
    error: err,
  });
});

/**
 * Redis lifecycle event listeners for connection observability.
 */
client.on("connect", () => {
  logger.info("Redis connection process initiated");
});

client.on("ready", () => {
  logger.info("Redis ready and connected successfully");
});

client.on("reconnecting", () => {
  logger.warn("Redis reconnecting...");
});

/**
 * Connect the Redis client and wait for a successful connection.
 * @returns A promise that resolves when the client is connected and ready.
 */
export const connectRedis = async (): Promise<void> => {
  if (client.isOpen) {
    return;
  }

  await client.connect();
};
