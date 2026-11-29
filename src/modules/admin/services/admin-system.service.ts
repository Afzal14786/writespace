import type { Queue } from "bullmq";
import { asc, eq, inArray, sql } from "drizzle-orm";

import env from "@config/env";
import { client as redisClient } from "@config/redis";
import { db, pool } from "../../../db";
import { notificationDeliveries, outboxEvents } from "@db/schema";
import { HTTP_STATUS } from "@shared/constants/http-codes";
import { AppError } from "@shared/utils/app.error";

import type { RetryableQueueName } from "../dto/admin-analytics.dto";
import {
  ADMIN_AUDIT_ACTIONS,
  adminAuditRepository,
} from "../repositories/admin-audit.repository";
import type { AdminActorContext } from "./admin-user.service";

export interface DependencyCheckResult {
  status: "up" | "down";
  latencyMs: number;
  error?: string;
}

export interface ReadinessSnapshot {
  healthy: boolean;
  timestamp: string;
  uptimeSeconds: number;
  dependencies: {
    postgres: DependencyCheckResult;
    redis: DependencyCheckResult;
  };
}

/**
 * Operational system health and background-pipeline recovery service.
 * Powers both public `/health/ready` probes and protected `/api/v1/admin/system/*`
 * queue/outbox inspection and manual retry endpoints.
 */
export class AdminSystemService {
  /**
   * Verify live PostgreSQL and Redis connectivity with millisecond latency
   * measurements. Used by `GET /health/ready` and `GET /api/v1/admin/system/health`.
   */
  public async getReadinessStatus(): Promise<ReadinessSnapshot> {
    const [postgres, redis] = await Promise.all([
      this.checkPostgres(),
      this.checkRedis(),
    ]);

    return {
      healthy: postgres.status === "up" && redis.status === "up",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      dependencies: {
        postgres,
        redis,
      },
    };
  }

  /**
   * Full operational snapshot for the `/admin` System Health tab:
   * - PostgreSQL & Redis readiness/latency
   * - Node.js heap/RSS memory & uptime
   * - Transactional outbox status distribution & oldest pending event age
   * - Notification delivery status distribution
   * - BullMQ queue counts (`waiting`, `active`, `delayed`, `failed`, `completed`)
   */
  public async getSystemHealth() {
    const [readiness, outboxRows, [oldestPendingRow], deliveryRows, queues] =
      await Promise.all([
        this.getReadinessStatus(),

        db
          .select({
            status: outboxEvents.status,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(outboxEvents)
          .groupBy(outboxEvents.status),

        db
          .select({
            oldestCreatedAt: outboxEvents.createdAt,
          })
          .from(outboxEvents)
          .where(eq(outboxEvents.status, "PENDING"))
          .orderBy(asc(outboxEvents.createdAt))
          .limit(1),

        db
          .select({
            status: notificationDeliveries.status,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(notificationDeliveries)
          .groupBy(notificationDeliveries.status),

        this.collectQueueStats(),
      ]);

    const outboxCounts: Record<string, number> = {
      PENDING: 0,
      PROCESSING: 0,
      PUBLISHED: 0,
      FAILED: 0,
    };

    for (const row of outboxRows) {
      outboxCounts[row.status] = Number(row.count ?? 0);
    }

    const deliveryCounts: Record<string, number> = {};
    for (const row of deliveryRows) {
      deliveryCounts[row.status] = Number(row.count ?? 0);
    }

    const mem = process.memoryUsage();
    const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10;

    return {
      ...readiness,
      environment: env.NODE_ENV,
      outboxProcessingEnabled: env.OUTBOX_PROCESSING_ENABLED,
      telemetryEnabled: env.OTEL_ENABLED,
      memory: {
        rssMb: toMb(mem.rss),
        heapUsedMb: toMb(mem.heapUsed),
        heapTotalMb: toMb(mem.heapTotal),
      },
      outbox: {
        counts: outboxCounts,
        oldestPendingAt: oldestPendingRow?.oldestCreatedAt ?? null,
      },
      notificationDeliveries: deliveryCounts,
      queues,
    };
  }

  /**
   * Manually re-enqueue failed BullMQ jobs (e.g., after an SMTP outage) and
   * record the recovery action in `admin_audit_logs`.
   */
  public async retryFailedQueueJobs(
    queueName: RetryableQueueName,
    limit: number,
    actor: AdminActorContext,
  ) {
    const queue = await this.resolveQueue(queueName);
    const failedJobs = await queue.getFailed(0, limit - 1);

    let retriedCount = 0;
    let errorCount = 0;

    for (const job of failedJobs) {
      try {
        await job.retry();
        retriedCount += 1;
      } catch {
        errorCount += 1;
      }
    }

    await adminAuditRepository.create(db, {
      adminId: actor.adminId,
      action: ADMIN_AUDIT_ACTIONS.SYSTEM_QUEUE_FAILED_RETRIED,
      targetType: "queue",
      targetId: actor.adminId,
      reason: `Retried failed jobs in ${queueName} queue`,
      metadata: {
        queueName,
        requestedLimit: limit,
        inspectedCount: failedJobs.length,
        retriedCount,
        errorCount,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return {
      queue: queueName,
      inspectedCount: failedJobs.length,
      retriedCount,
      errorCount,
    };
  }

  /**
   * Reset up to `limit` `FAILED` transactional outbox rows back to `PENDING`
   * so the outbox dispatcher can re-deliver them.
   */
  public async retryFailedOutboxEvents(
    limit: number,
    actor: AdminActorContext,
  ) {
    const now = new Date();

    const retriedIds = await db.transaction(async (tx) => {
      const failedRows = await tx
        .select({ id: outboxEvents.id })
        .from(outboxEvents)
        .where(eq(outboxEvents.status, "FAILED"))
        .orderBy(asc(outboxEvents.failedAt), asc(outboxEvents.createdAt))
        .limit(limit)
        .for("update");

      if (failedRows.length === 0) {
        return [] as string[];
      }

      const ids = failedRows.map((row) => row.id);

      await tx
        .update(outboxEvents)
        .set({
          status: "PENDING",
          availableAt: now,
          attemptCount: 0,
          lockedAt: null,
          lockedBy: null,
          leaseExpiresAt: null,
          failedAt: null,
          lastError: null,
        })
        .where(inArray(outboxEvents.id, ids));

      await adminAuditRepository.create(tx, {
        adminId: actor.adminId,
        action: ADMIN_AUDIT_ACTIONS.SYSTEM_OUTBOX_FAILED_RETRIED,
        targetType: "outbox",
        targetId: actor.adminId,
        reason: `Re-queued ${ids.length} failed outbox event(s)`,
        metadata: {
          retriedCount: ids.length,
          requestedLimit: limit,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return ids;
    });

    return {
      retriedCount: retriedIds.length,
    };
  }

  private async checkPostgres(): Promise<DependencyCheckResult> {
    const start = performance.now();
    try {
      await pool.query("SELECT 1");
      return {
        status: "up",
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    } catch (error: unknown) {
      return {
        status: "down",
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        error:
          error instanceof Error ? error.message : "PostgreSQL check failed",
      };
    }
  }

  private async checkRedis(): Promise<DependencyCheckResult> {
    const start = performance.now();
    try {
      if (!redisClient.isOpen) {
        throw new Error("Redis client is disconnected");
      }
      await redisClient.ping();
      return {
        status: "up",
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
      };
    } catch (error: unknown) {
      return {
        status: "down",
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        error: error instanceof Error ? error.message : "Redis check failed",
      };
    }
  }

  private async resolveQueue(name: RetryableQueueName): Promise<Queue> {
    switch (name) {
      case "email": {
        const { emailQueue } = await import("@shared/queues/email.queue");
        return emailQueue;
      }
      case "media": {
        const { mediaQueue } = await import("@shared/queues/media.queue");
        return mediaQueue;
      }
      case "notification-events": {
        if (!env.OUTBOX_PROCESSING_ENABLED) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            "Notification events queue is disabled (OUTBOX_PROCESSING_ENABLED=false)",
          );
        }
        const { notificationEventsQueue } =
          await import("@shared/queues/notification-events.queue");
        return notificationEventsQueue;
      }
      case "notification-delivery-events": {
        if (!env.OUTBOX_PROCESSING_ENABLED) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            "Notification delivery queue is disabled (OUTBOX_PROCESSING_ENABLED=false)",
          );
        }
        const { notificationDeliveryEventsQueue } =
          await import("@shared/queues/notification-delivery-events.queue");
        return notificationDeliveryEventsQueue;
      }
    }
  }

  private async collectQueueStats() {
    const queueNames: RetryableQueueName[] = env.OUTBOX_PROCESSING_ENABLED
      ? [
          "email",
          "media",
          "notification-events",
          "notification-delivery-events",
        ]
      : ["email", "media"];

    return Promise.all(
      queueNames.map(async (name) => {
        try {
          const queue = await this.resolveQueue(name);
          const counts = await queue.getJobCounts(
            "waiting",
            "active",
            "delayed",
            "failed",
            "completed",
          );
          return {
            name,
            status: "ok" as const,
            counts,
          };
        } catch (error: unknown) {
          return {
            name,
            status: "error" as const,
            error:
              error instanceof Error
                ? error.message
                : "Queue inspection failed",
          };
        }
      }),
    );
  }
}

export const adminSystemService = new AdminSystemService();
