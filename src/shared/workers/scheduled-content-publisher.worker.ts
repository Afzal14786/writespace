import logger from "@config/logger";

import { scheduledContentPublisherService } from "./scheduled-content-publisher.service";

const DEFAULT_POLL_INTERVAL_MS = 15_000;
const DEFAULT_BATCH_SIZE = 50;

/**
 * Polls PostgreSQL for scheduled Posts and Articles whose `scheduled_at`
 * timestamp has arrived and transitions them to `published`.
 *
 * Lifecycle mirrors OutboxDispatcherWorker:
 * - start() runs an immediate sweep on boot, then polls sequentially.
 * - close() wakes any pending sleep timer and awaits the active batch.
 */
export class ScheduledContentPublisherWorker {
  private isRunning = false;

  private loopPromise: Promise<void> | undefined;

  private pollTimer: ReturnType<typeof setTimeout> | undefined;

  private resolvePendingPoll: (() => void) | undefined;

  public start(): void {
    if (this.isRunning) {
      logger.warn("Scheduled content publisher is already running");
      return;
    }

    this.isRunning = true;

    logger.info("Scheduled content publisher started", {
      pollIntervalMs: DEFAULT_POLL_INTERVAL_MS,
      batchSize: DEFAULT_BATCH_SIZE,
    });

    this.loopPromise = this.runLoop().catch((error: unknown) => {
      this.isRunning = false;

      logger.error("Scheduled content publisher loop stopped unexpectedly", {
        error,
      });
    });
  }

  public async close(): Promise<void> {
    if (!this.isRunning && !this.loopPromise) {
      return;
    }

    this.isRunning = false;

    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = undefined;
    }

    const resolvePendingPoll = this.resolvePendingPoll;
    this.resolvePendingPoll = undefined;
    resolvePendingPoll?.();

    await this.loopPromise;

    this.loopPromise = undefined;

    logger.info("Scheduled content publisher stopped");
  }

  private async runLoop(): Promise<void> {
    while (this.isRunning) {
      let publishedCount = 0;

      try {
        const published =
          await scheduledContentPublisherService.publishDueBatch({
            batchSize: DEFAULT_BATCH_SIZE,
          });
        publishedCount = published.length;
      } catch (error) {
        logger.error("Scheduled content publisher batch failed", {
          error,
        });
      }

      if (!this.isRunning) {
        break;
      }

      // If a full batch was published, sweep again immediately to drain backlog.
      if (publishedCount >= DEFAULT_BATCH_SIZE) {
        continue;
      }

      await this.waitForNextPoll();
    }
  }

  private waitForNextPoll(): Promise<void> {
    return new Promise((resolve) => {
      this.resolvePendingPoll = resolve;

      this.pollTimer = setTimeout(() => {
        this.pollTimer = undefined;
        this.resolvePendingPoll = undefined;
        resolve();
      }, DEFAULT_POLL_INTERVAL_MS);
    });
  }
}

export const scheduledContentPublisherWorker =
  new ScheduledContentPublisherWorker();
