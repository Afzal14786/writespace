import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9._-]{8,128}$/;

/**
 * Attaches a stable correlation ID (`req.requestId`) to every incoming request
 * and echoes it in the `X-Request-Id` response header.
 *
 * Accepts a caller-supplied `X-Request-Id` only if it matches a safe character
 * set; otherwise generates a fresh RFC-4122 UUID.
 */
export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.get("x-request-id")?.trim();
  const requestId =
    incoming && SAFE_REQUEST_ID_REGEX.test(incoming) ? incoming : randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  next();
}
