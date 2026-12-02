import { env } from "@config/env";
import logger from "@config/logger";

const PING_TIMEOUT_MS = 10_000;

function resolveKeepAliveUrl(): string {
  if (env.KEEP_ALIVE_URL) {
    return env.KEEP_ALIVE_URL;
  }

  return new URL("/health/live", env.SERVER_URL).toString();
}

/**
 * Periodically pings the public `/health/live` endpoint so PaaS free tiers
 * (such as Render) do not spin the service down due to inactivity.
 *
 * Lifecycle mirrors ScheduledContentPublisherWorker:
 * - start() schedules a non-blocking interval when KEEP_ALIVE_ENABLED=true.
 * - close() clears the timer, aborts any in-flight ping, and awaits completion.
 */
export class KeepAliveWorker {
  private isRunning = false;

  private timer: ReturnType<typeof setInterval> | undefined;

  private activeAbortController: AbortController | undefined;

  private activePing: Promise<void> | undefined;

  public start(): void {
    if (!env.KEEP_ALIVE_ENABLED) {
      return;
    }

    if (this.isRunning) {
      logger.warn("Keep-alive worker is already running");
      return;
    }

    const targetUrl = resolveKeepAliveUrl();
    const { hostname } = new URL(targetUrl);

    if (hostname === "localhost" || hostname === "127.0.0.1") {
      logger.warn("Keep-alive worker skipped for localhost URL", {
        targetUrl,
      });
      return;
    }

    this.isRunning = true;

    logger.info("Keep-alive worker started", {
      targetUrl,
      intervalMs: env.KEEP_ALIVE_INTERVAL_MS,
    });

    this.timer = setInterval(() => {
      this.activePing = this.ping(targetUrl);
    }, env.KEEP_ALIVE_INTERVAL_MS);

    this.timer.unref();
  }

  public async close(): Promise<void> {
    if (!this.isRunning && !this.activePing) {
      return;
    }

    this.isRunning = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }

    this.activeAbortController?.abort();

    if (this.activePing) {
      await this.activePing;
      this.activePing = undefined;
    }

    logger.info("Keep-alive worker stopped");
  }

  private async ping(targetUrl: string): Promise<void> {
    if (this.activeAbortController || !this.isRunning) {
      return;
    }

    const controller = new AbortController();
    this.activeAbortController = controller;

    const timeout = setTimeout(() => {
      controller.abort();
    }, PING_TIMEOUT_MS);
    timeout.unref();

    try {
      const response = await fetch(targetUrl, {
        method: "GET",
        headers: {
          "User-Agent": "Writespace-KeepAlive/1.0",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        logger.warn("Keep-alive ping returned non-2xx status", {
          targetUrl,
          status: response.status,
        });
      }
    } catch (error) {
      if (this.isRunning) {
        logger.warn("Keep-alive ping failed", {
          targetUrl,
          error,
        });
      }
    } finally {
      clearTimeout(timeout);
      this.activeAbortController = undefined;
    }
  }
}

export const keepAliveWorker = new KeepAliveWorker();
