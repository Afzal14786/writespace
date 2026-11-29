import { and, eq } from "drizzle-orm";

import { db } from "../../../db";
import { comments, contentItems, contentReports } from "@db/schema";

import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

import type { CreateReportInput } from "../dtos/create-report.dto";

/**
 * Returned when a user successfully submits a content or comment abuse report.
 */
export interface CreatedContentReport {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: string;
  createdAt: Date;
}

/**
 * Check whether a PostgreSQL error represents a unique-constraint violation
 * (23505 on content_reports_reporter_target_uidx).
 */
function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("code" in error && error.code === "23505") {
    return true;
  }

  if (
    "cause" in error &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "code" in error.cause &&
    error.cause.code === "23505"
  ) {
    return true;
  }

  return false;
}

class ReportService {
  /**
   * Submit a user abuse report against a published ContentItem or visible Comment.
   *
   * Rules:
   * - Target must exist and be publicly visible (404 otherwise).
   * - Users cannot report their own content or comments (400).
   * - One report per (reporterId, targetType, targetId); duplicates return 409.
   */
  public async createReport(
    reporterId: string,
    input: CreateReportInput,
  ): Promise<CreatedContentReport> {
    const { targetType, targetId, reason, details } = input;

    if (targetType === "CONTENT_ITEM") {
      const [item] = await db
        .select({
          id: contentItems.id,
          authorId: contentItems.authorId,
        })
        .from(contentItems)
        .where(
          and(
            eq(contentItems.id, targetId),
            eq(contentItems.status, "published"),
            eq(contentItems.moderationStatus, "visible"),
          ),
        )
        .limit(1);

      if (!item) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Content not found");
      }

      if (item.authorId === reporterId) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "You cannot report your own content",
        );
      }
    } else {
      const [comment] = await db
        .select({
          id: comments.id,
          authorId: comments.authorId,
        })
        .from(comments)
        .innerJoin(contentItems, eq(comments.contentItemId, contentItems.id))
        .where(
          and(
            eq(comments.id, targetId),
            eq(comments.moderationStatus, "visible"),
            eq(contentItems.status, "published"),
            eq(contentItems.moderationStatus, "visible"),
          ),
        )
        .limit(1);

      if (!comment) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, "Comment not found");
      }

      if (comment.authorId === reporterId) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "You cannot report your own comment",
        );
      }
    }

    try {
      const [created] = await db
        .insert(contentReports)
        .values({
          reporterId,
          targetType,
          targetId,
          reason,
          details: details && details.length > 0 ? details : null,
        })
        .returning({
          id: contentReports.id,
          targetType: contentReports.targetType,
          targetId: contentReports.targetId,
          reason: contentReports.reason,
          status: contentReports.status,
          createdAt: contentReports.createdAt,
        });

      if (!created) {
        throw new AppError(
          HTTP_STATUS.INTERNAL_SERVER_ERROR,
          "Failed to submit report",
        );
      }

      return created;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          "You have already reported this item",
        );
      }

      throw error;
    }
  }
}

export const reportService = new ReportService();
