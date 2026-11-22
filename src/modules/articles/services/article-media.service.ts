import type { ArticleCoverImage } from "../interfaces/article.interface";

import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

/**
 * Application representation of an Article's cover image.
 *
 * A cover image is optional. Uploaded Cloudinary covers always carry both a
 * valid HTTPS URL and a `publicId`; external seeded fixtures may have a URL
 * with an empty `publicId` (`""` in memory, `null` in PostgreSQL).
 */
export interface ArticleMediaState {
  coverImage: ArticleCoverImage | null;
}

/**
 * Database representation of an Article's cover image.
 *
 * These fields map to the corresponding nullable columns
 * in the `articles` table.
 */
export interface ArticleMediaDbState {
  coverImageUrl: string | null;
  coverImagePublicId: string | null;
  coverImageAltText: string | null;
  coverImageCredit: string | null;
}

/**
 * Describes the difference between the previous and new
 * cover-image states.
 */
export interface ArticleMediaDiff {
  oldCoverImage: ArticleCoverImage | null;
  newCoverImage: ArticleCoverImage | null;

  /** Whether the database representation needs to change. */
  changed: boolean;

  /** Whether the underlying image asset has changed. */
  assetChanged: boolean;
}

interface CoverImageValidationOptions {
  /**
   * Permit an empty `publicId` for externally hosted cover images (such as
   * seeded fixtures stored with `cover_image_public_id = NULL`).
   * New Cloudinary uploads must always keep this `false`.
   */
  allowEmptyPublicId?: boolean;
}

class ArticleMediaService {
  /**
   * Reconstruct the application representation from database fields.
   *
   * - All fields empty => Article has no cover image.
   * - `url` present with `publicId = null` => externally hosted/seeded cover
   *   image; represented with `publicId: ""` in memory so updates do not crash
   *   and Cloudinary cleanup is safely skipped if removed or replaced.
   * - `publicId` present without `url` => inconsistent server-side state (`500`).
   */
  public fromDatabase(
    coverImageUrl: string | null | undefined,
    coverImagePublicId: string | null | undefined,
    coverImageAltText: string | null | undefined,
    coverImageCredit: string | null | undefined,
  ): ArticleMediaState {
    const url = coverImageUrl?.trim() || null;
    const publicId = coverImagePublicId?.trim() || null;

    if (!url && !publicId) {
      // Metadata should not remain populated when there is no image.
      if (coverImageAltText || coverImageCredit) {
        throw new AppError(
          HTTP_STATUS.INTERNAL_SERVER_ERROR,
          "Article cover-image metadata exists without a cover image",
        );
      }

      return {
        coverImage: null,
      };
    }

    // A Cloudinary publicId without a delivery URL is an invalid DB state.
    if (!url) {
      throw new AppError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        "Article cover image is inconsistent: URL is required when publicId is present",
      );
    }

    const coverImage: ArticleCoverImage = {
      url,
      publicId: publicId ?? "",
      altText: coverImageAltText ?? null,
      credit: coverImageCredit ?? null,
    };

    this.assertValidCoverImage(coverImage, {
      allowEmptyPublicId: publicId === null,
    });

    return {
      coverImage,
    };
  }

  /**
   * Convert the application representation into database fields.
   *
   * Passing `null` removes the cover-image information from the Article record.
   * An empty `publicId` (external/seeded cover) is persisted back as `null`.
   * The command service queues removed Cloudinary assets after transaction commit.
   */
  public toDatabase(state: ArticleMediaState): ArticleMediaDbState {
    if (!state.coverImage) {
      return {
        coverImageUrl: null,
        coverImagePublicId: null,
        coverImageAltText: null,
        coverImageCredit: null,
      };
    }

    const normalizedPublicId = state.coverImage.publicId.trim() || null;

    this.assertValidCoverImage(state.coverImage, {
      allowEmptyPublicId: normalizedPublicId === null,
    });

    return {
      coverImageUrl: state.coverImage.url,
      coverImagePublicId: normalizedPublicId,
      coverImageAltText: state.coverImage.altText ?? null,
      coverImageCredit: state.coverImage.credit ?? null,
    };
  }

  /**
   * Create a cover-image object from a successful Cloudinary upload result.
   *
   * Enforces strict non-empty `publicId` validation because every newly
   * uploaded cover comes from the authenticated Cloudinary middleware.
   */
  public createCoverImage(
    url: string,
    publicId: string,
    altText?: string | null,
    credit?: string | null,
  ): ArticleCoverImage {
    const coverImage: ArticleCoverImage = {
      url,
      publicId,
      altText,
      credit,
    };

    this.assertValidCoverImage(coverImage, { allowEmptyPublicId: false });

    return coverImage;
  }

  /**
   * Compare the previous and next cover-image states.
   *
   * Metadata changes require a database update without requiring Cloudinary
   * deletion. The `assetChanged` flag distinguishes these cases.
   */
  public diff(
    previous: ArticleCoverImage | null,
    next: ArticleCoverImage | null,
  ): ArticleMediaDiff {
    const changed = !this.areSameCoverImage(previous, next);

    const assetChanged =
      (previous?.publicId !== next?.publicId || previous?.url !== next?.url) &&
      (previous !== null || next !== null);

    return {
      oldCoverImage: previous,
      newCoverImage: next,
      changed,
      assetChanged,
    };
  }

  /**
   * Determine whether two cover-image representations are equivalent.
   *
   * Compares metadata as well as the asset identifier so changing alt text
   * or attribution is not silently ignored.
   */
  public areSameCoverImage(
    first: ArticleCoverImage | null,
    second: ArticleCoverImage | null,
  ): boolean {
    if (!first && !second) {
      return true;
    }

    if (!first || !second) {
      return false;
    }

    return (
      first.publicId === second.publicId &&
      first.url === second.url &&
      (first.altText ?? null) === (second.altText ?? null) &&
      (first.credit ?? null) === (second.credit ?? null)
    );
  }

  /**
   * Return the Cloudinary public ID that should be removed after
   * the database successfully references the new cover-image state.
   *
   * - Replacing or removing a Cloudinary cover returns `[oldCoverImage.publicId]`.
   * - Replacing or removing a seeded external cover (`publicId === ""`) returns `[]`.
   * - Updating only alt text or attribution returns `[]`.
   */
  public getRemovedPublicIds(diff: ArticleMediaDiff): string[] {
    const oldPublicId = diff.oldCoverImage?.publicId?.trim();

    if (!diff.assetChanged || !oldPublicId) {
      return [];
    }

    return [oldPublicId];
  }

  /**
   * Validate a cover-image object's URL protocol and Cloudinary public ID shape.
   */
  private assertValidCoverImage(
    coverImage: ArticleCoverImage,
    options: CoverImageValidationOptions = {},
  ): void {
    const { allowEmptyPublicId = false } = options;

    if (!coverImage.url?.trim()) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article cover image URL is required",
      );
    }

    const normalizedPublicId = coverImage.publicId?.trim() ?? "";

    if (!allowEmptyPublicId && !normalizedPublicId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article cover image publicId is required",
      );
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(coverImage.url);
    } catch {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article cover image URL must be valid",
      );
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article cover image URL must use HTTP or HTTPS",
      );
    }

    if (
      normalizedPublicId &&
      (normalizedPublicId.startsWith("http://") ||
        normalizedPublicId.startsWith("https://"))
    ) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Article cover image publicId must not be a URL",
      );
    }
  }
}

export const articleMediaService = new ArticleMediaService();
