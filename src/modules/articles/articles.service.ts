import { AppError } from "@shared/utils/app.error";
import { HTTP_STATUS } from "@shared/constants/http-codes";

import env from "@config/env";

import { interactionsService } from "../interactions/interactions.service";

import {
  articleCommandService,
  type CreateArticleData,
  type UpdateArticleData,
  type UploadedArticleInlineMedia,
} from "./services/article-command.service";

import {
  articleQueryService,
  type ArticleStatusFilter,
  type PopularTag,
} from "./services/article-query.service";

import { articlePreviewService } from "./services/article-preview.service";

/**
 * Platforms supported by the Writespace sharing service.
 *
 * generic represents copying or directly opening the canonical
 * Article URL without using a platform-specific composer.
 */
const SHARE_PLATFORMS = [
  "linkedin",
  "x",
  "twitter",
  "whatsapp",
  "facebook",
  "reddit",
  "telegram",
  "bluesky",
  "pinterest",
  "email",
  "generic",
] as const;

type SharePlatform = (typeof SHARE_PLATFORMS)[number];

/**
 * Normalize the requested platform.
 *
 * Twitter is treated as an alias for X so analytics do not
 * unnecessarily split activity between two names for the same platform.
 */
function normalizePlatform(platform: string): SharePlatform {
  const normalized = platform.trim().toLowerCase();

  if (!SHARE_PLATFORMS.includes(normalized as SharePlatform)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Unsupported sharing platform: ${platform}`,
    );
  }

  return normalized === "twitter" ? "x" : (normalized as SharePlatform);
}

/**
 * Prepare a short text value for sharing interfaces.
 */
function truncateShareText(value: string, maxLength = 240): string {
  const characters = Array.from(value);

  if (characters.length <= maxLength) {
    return value;
  }

  return `${characters
    .slice(0, maxLength - 1)
    .join("")
    .trimEnd()}…`;
}

class ArticleService {
  /**
   * Register an inline Article image uploaded from the block editor
   * (POST /api/v1/articles/media/upload).
   */
  public async uploadInlineImage(
    userId: string,
    url: string,
    publicId: string,
  ): Promise<UploadedArticleInlineMedia> {
    return articleCommandService.registerInlineImage(userId, url, publicId);
  }

  /**
   * Create an Article and return its complete representation immediately.
   */
  public async createArticle(authorId: string, data: CreateArticleData) {
    const articleId = await articleCommandService.createArticle(authorId, data);

    return articleQueryService.getArticleById(articleId, authorId);
  }

  /**
   * Retrieve an Article by its public slug.
   */
  public async getArticleBySlug(slug: string, requesterId?: string) {
    return articleQueryService.getArticleBySlug(slug, requesterId);
  }

  /**
   * Retrieve an Article by its database UUID.
   */
  public async getArticleById(articleId: string, requesterId?: string) {
    return articleQueryService.getArticleById(articleId, requesterId);
  }

  /**
   * Retrieve the paginated public Article feed with optional author and tag filters.
   */
  public async getArticles(
    limit: number,
    cursor?: string,
    requesterId?: string,
    authorIdFilter?: string,
    tagFilter?: string,
  ) {
    return articleQueryService.getArticles(
      limit,
      cursor,
      requesterId,
      authorIdFilter,
      tagFilter,
    );
  }

  /**
   * Retrieve a paginated list of Articles authored by the authenticated user
   * (draft, scheduled, or published), ordered by most recently updated.
   */
  public async getMyArticles(
    authorId: string,
    limit: number,
    statusFilter?: ArticleStatusFilter,
    cursor?: string,
  ) {
    return articleQueryService.getMyArticles(
      authorId,
      limit,
      statusFilter,
      cursor,
    );
  }

  /**
   * Retrieve the top tags across published Articles and Posts.
   */
  public async getPopularTags(limit = 15): Promise<PopularTag[]> {
    return articleQueryService.getPopularTags(limit);
  }

  /**
   * Update an Article and return its latest representation.
   */
  public async updateArticle(
    articleId: string,
    userId: string,
    data: UpdateArticleData,
  ) {
    await articleCommandService.updateArticle(articleId, userId, data);

    return this.getArticleById(articleId, userId);
  }

  /**
   * Permanently delete an Article and enqueue cover/inline media cleanup.
   */
  public async deleteArticle(articleId: string, userId: string): Promise<void> {
    await articleCommandService.deleteArticle(articleId, userId);
  }

  /**
   * Retrieve public social-preview metadata for a published Article.
   */
  public async getPublicArticlePreview(slug: string) {
    return articlePreviewService.getPublicArticlePreview(slug);
  }

  /**
   * Ensure an Article is published before allowing public engagement.
   */
  private async getPublishedArticle(articleId: string, userId: string) {
    const article = await this.getArticleById(articleId, userId);

    if (article.status !== "published") {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Article not found");
    }

    return article;
  }

  /**
   * Toggle Like on a published Article.
   */
  public async likeArticle(
    articleId: string,
    userId: string,
  ): Promise<{
    status: "liked" | "unliked";
  }> {
    const reaction = await interactionsService.toggleContentItemLike(
      userId,
      articleId,
    );

    return {
      status: reaction.isReacted ? "liked" : "unliked",
    };
  }

  /**
   * Generate a platform-specific sharing URL and record the share interaction.
   */
  public async shareArticle(
    articleId: string,
    userId: string,
    platform: string,
  ): Promise<{
    url: string;
    platform: string;
  }> {
    const article = await this.getPublishedArticle(articleId, userId);

    const normalizedPlatform = normalizePlatform(platform);

    const clientUrl = env.CLIENT_URL || "https://writespace.com";

    const canonicalUrl = new URL(
      `/articles/${encodeURIComponent(article.slug)}`,
      `${clientUrl.replace(/\/+$/, "")}/`,
    ).toString();

    const shareTitle = truncateShareText(article.title, 240);

    let shareUrl: string;

    switch (normalizedPlatform) {
      case "linkedin": {
        const url = new URL("https://www.linkedin.com/sharing/share-offsite/");
        url.searchParams.set("url", canonicalUrl);
        shareUrl = url.toString();
        break;
      }

      case "x": {
        const url = new URL("https://twitter.com/intent/tweet");
        url.searchParams.set("text", shareTitle);
        url.searchParams.set("url", canonicalUrl);
        shareUrl = url.toString();
        break;
      }

      case "whatsapp": {
        const message = `${shareTitle}\n${canonicalUrl}`;
        const url = new URL("https://wa.me/");
        url.searchParams.set("text", message);
        shareUrl = url.toString();
        break;
      }

      case "facebook": {
        const url = new URL("https://www.facebook.com/sharer/sharer.php");
        url.searchParams.set("u", canonicalUrl);
        shareUrl = url.toString();
        break;
      }

      case "reddit": {
        const url = new URL("https://www.reddit.com/submit");
        url.searchParams.set("url", canonicalUrl);
        url.searchParams.set("title", shareTitle);
        shareUrl = url.toString();
        break;
      }

      case "telegram": {
        const url = new URL("https://t.me/share/url");
        url.searchParams.set("url", canonicalUrl);
        url.searchParams.set("text", shareTitle);
        shareUrl = url.toString();
        break;
      }

      case "bluesky": {
        const url = new URL("https://bsky.app/intent/compose");
        url.searchParams.set("text", `${shareTitle}\n${canonicalUrl}`);
        shareUrl = url.toString();
        break;
      }

      case "pinterest": {
        const url = new URL("https://www.pinterest.com/pin/create/button/");
        url.searchParams.set("url", canonicalUrl);
        url.searchParams.set("description", shareTitle);

        if (article.coverImage?.url) {
          url.searchParams.set("media", article.coverImage.url);
        }

        shareUrl = url.toString();
        break;
      }

      case "email": {
        const url = new URL("mailto:");
        url.searchParams.set("subject", shareTitle);
        url.searchParams.set("body", canonicalUrl);
        shareUrl = url.toString();
        break;
      }

      case "generic":
      default:
        shareUrl = canonicalUrl;
        break;
    }

    await interactionsService.createContentItemShare({
      actorId: userId,
      contentItemId: articleId,
      platform: normalizedPlatform,
    });

    return {
      url: shareUrl,
      platform: normalizedPlatform,
    };
  }
}

export const articleService = new ArticleService();
