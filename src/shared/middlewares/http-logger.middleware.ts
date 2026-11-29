import type { NextFunction, Request, Response } from "express";

import logger from "@config/logger";
import { recordHttpRequestMetric } from "@config/telemetry";

/**
 * Resolve a low-cardinality Express route pattern (e.g., `/api/v1/posts/:id`)
 * instead of raw URLs containing UUIDs or slugs, preventing metric series
 * explosion in Grafana Cloud Free.
 */
function resolveNormalizedRoute(req: Request): string {
  const routeObj: unknown = req.route;

  if (
    typeof routeObj === "object" &&
    routeObj !== null &&
    "path" in routeObj &&
    typeof (routeObj as { path?: unknown }).path === "string"
  ) {
    const routePath = (routeObj as { path: string }).path;
    return `${req.baseUrl}${routePath}` || "/";
  }

  // Collapse unmatched paths (404 scans/bots) into a single low-cardinality bucket.
  if (req.path === "/health" || req.path.startsWith("/health/")) {
    return req.path;
  }

  return "unmatched";
}

/**
 * Structured HTTP request logger and OpenTelemetry metric recorder.
 *
 * Emits one structured log event per completed HTTP response including:
 * `requestId`, `method`, `path`, `route`, `statusCode`, `durationMs`,
 * `contentLength`, `userId`, and client IP — never logging Authorization
 * headers, cookies, or request bodies.
 */
export function httpLogger(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startNs = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs =
      Math.round(Number(process.hrtime.bigint() - startNs) / 1e4) / 100;
    const statusCode = res.statusCode;
    const route = resolveNormalizedRoute(req);

    recordHttpRequestMetric({
      method: req.method,
      route,
      statusCode,
      durationMs,
    });

    // Keep liveness probe pings out of info-level logs unless they fail.
    if (req.path === "/health/live" && statusCode < 400) {
      return;
    }

    const meta = {
      requestId: req.requestId ?? null,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      route,
      statusCode,
      durationMs,
      contentLength: res.getHeader("content-length") ?? null,
      userId: req.user?.id ?? null,
      ip: req.ip ?? null,
    };

    const summary = `${req.method} ${meta.path} ${statusCode} - ${durationMs} ms`;

    if (statusCode >= 500) {
      logger.error(summary, meta);
    } else if (statusCode >= 400) {
      logger.warn(summary, meta);
    } else {
      logger.info(summary, meta);
    }
  });

  next();
}

export default httpLogger;
