import { metrics } from "@opentelemetry/api";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { NodeSDK } from "@opentelemetry/sdk-node";

import env from "./env";
import logger from "./logger";

let telemetrySdk: NodeSDK | null = null;

/**
 * Parse a comma-separated `OTEL_EXPORTER_OTLP_HEADERS` string
 * (e.g., `Authorization=Basic <token>`) into a key-value header map.
 */
function parseOtlpHeaders(
  rawHeaders: string | undefined,
): Record<string, string> {
  if (!rawHeaders) {
    return {};
  }

  const headers: Record<string, string> = {};

  for (const segment of rawHeaders.split(",")) {
    const separatorIndex = segment.indexOf("=");
    if (separatorIndex <= 0) continue;

    const key = segment.slice(0, separatorIndex).trim();
    const value = segment.slice(separatorIndex + 1).trim();

    if (key && value) {
      headers[key] = value;
    }
  }

  return headers;
}

/**
 * Start the OpenTelemetry NodeSDK for Grafana Cloud Free OTLP ingestion.
 *
 * Must be invoked as early as possible during server startup so HTTP,
 * Express, PostgreSQL (`pg`), and Redis auto-instrumentations can wrap
 * module imports cleanly.
 */
export function startTelemetry(): void {
  if (!env.OTEL_ENABLED || !env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    logger.debug("OpenTelemetry disabled (set OTEL_ENABLED=true to enable)");
    return;
  }

  if (telemetrySdk) {
    return;
  }

  const baseEndpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT.replace(/\/+$/, "");
  const headers = parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_HEADERS);

  const traceExporter = new OTLPTraceExporter({
    url: `${baseEndpoint}/v1/traces`,
    headers,
  });

  const metricExporter = new OTLPMetricExporter({
    url: `${baseEndpoint}/v1/metrics`,
    headers,
  });

  const metricReader = new PeriodicExportingMetricReader({
    exporter: metricExporter,
    exportIntervalMillis: env.OTEL_METRIC_EXPORT_INTERVAL_MS,
  });

  telemetrySdk = new NodeSDK({
    serviceName: env.OTEL_SERVICE_NAME,
    traceExporter,
    metricReaders: [metricReader],
    instrumentations: [
      getNodeAutoInstrumentations({
        // Disable noisy filesystem spans to stay well inside Grafana Cloud Free quotas.
        "@opentelemetry/instrumentation-fs": { enabled: false },
      }),
    ],
  });

  telemetrySdk.start();

  logger.info("OpenTelemetry OTLP telemetry initialized", {
    serviceName: env.OTEL_SERVICE_NAME,
    endpoint: baseEndpoint,
    metricExportIntervalMs: env.OTEL_METRIC_EXPORT_INTERVAL_MS,
  });
}

/**
 * Flush pending spans and metrics before process exit during graceful shutdown.
 */
export async function shutdownTelemetry(): Promise<void> {
  if (!telemetrySdk) {
    return;
  }

  const sdk = telemetrySdk;
  telemetrySdk = null;
  await sdk.shutdown();
}

/**
 * Shared low-cardinality HTTP metrics meter.
 *
 * Cardinality rule: NEVER attach unbounded labels (`userId`, `postId`, raw URLs
 * with UUIDs) to metric attributes — use normalized Express route templates and
 * status classes (`2xx`, `4xx`, `5xx`) only.
 */
const meter = metrics.getMeter("writespace-backend", "1.0.0");

const httpRequestCounter = meter.createCounter(
  "writespace_http_requests_total",
  {
    description: "Total HTTP requests handled by Writespace API",
  },
);

const httpRequestDurationHistogram = meter.createHistogram(
  "writespace_http_request_duration_ms",
  {
    description: "HTTP request processing latency in milliseconds",
    unit: "ms",
  },
);

export function recordHttpRequestMetric(input: {
  method: string;
  route: string;
  statusCode: number;
  durationMs: number;
}): void {
  const statusClass = `${Math.floor(input.statusCode / 100)}xx`;
  const attributes = {
    method: input.method,
    route: input.route,
    status_class: statusClass,
  };

  httpRequestCounter.add(1, attributes);
  httpRequestDurationHistogram.record(input.durationMs, attributes);
}
