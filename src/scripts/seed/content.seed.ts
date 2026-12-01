import {
  articleMedia,
  articles,
  contentItems,
  postMedia,
  posts,
} from "@db/schema";

import { CONTENT_FIXTURES, DEMO_USERS, seedUuid } from "./seed-data";
import { LIFECYCLE_CONTENT_FIXTURES } from "./seed-lifecycle-data";
import type { SeedTransaction } from "./seed-types";

const POST_MEDIA_IMAGES = [
  {
    url: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200",
    altText: "Electronic circuit board closeup",
  },
  {
    url: "https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=1200",
    altText: "Developer analyzing application architecture",
  },
  {
    url: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=1200",
    altText: "TypeScript code displayed on a monitor",
  },
  {
    url: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200",
    altText: "Minimalist technical writing desk",
  },
];

/**
 * Seeds shared `content_items` identities, subtype records (`posts` and
 * `articles`), media attachments (`post_media`, `article_media`), and
 * moderation/masking fixtures owned by non-active accounts.
 */
export async function seedContent(tx: SeedTransaction): Promise<void> {
  console.info("Seeding content...");

  // Step 1: Shared content identities (active fixtures + lifecycle/moderated fixtures)
  const standardContentRows = CONTENT_FIXTURES.map((content) => ({
    id: content.id,
    contentType: content.contentType,
    authorId: content.authorId,
    status: content.status,
    scheduledAt: content.scheduledAt,
    publishDate: content.publishDate,
    moderationStatus: "visible" as const,
    moderationReason: null,
    moderatedAt: null,
    moderatedBy: null,
    viewCount: content.viewCount,
    reactionCount: 0,
    commentCount: 0,
    shareCount: 0,
    version: 1,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
  }));

  const lifecycleContentRows = LIFECYCLE_CONTENT_FIXTURES.map((content) => ({
    id: content.id,
    contentType: content.contentType,
    authorId: content.authorId,
    status: content.status,
    scheduledAt: null,
    publishDate: content.publishDate,
    moderationStatus: content.moderationStatus,
    moderationReason: content.moderationReason,
    moderatedAt: content.moderatedAt,
    moderatedBy: content.moderatedBy,
    viewCount: content.viewCount,
    reactionCount: 0,
    commentCount: 0,
    shareCount: 0,
    version: 1,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
  }));

  const allContentItemRows = [...standardContentRows, ...lifecycleContentRows];

  await tx.insert(contentItems).values(allContentItemRows).onConflictDoNothing({
    target: contentItems.id,
  });

  // Step 2: Posts (standard + lifecycle)
  const postRows = [
    ...CONTENT_FIXTURES.filter((content) => content.contentType === "post"),
    ...LIFECYCLE_CONTENT_FIXTURES.filter(
      (content) => content.contentType === "post",
    ),
  ].map((content) => ({
    id: content.id,
    contentDocument: content.contentDocument,
    tags: content.tags,
  }));

  await tx.insert(posts).values(postRows).onConflictDoNothing({
    target: posts.id,
  });

  // Step 3: Articles (standard + moderated lifecycle article)
  const articleRows = [
    ...CONTENT_FIXTURES.filter((content) => content.contentType === "article"),
    ...LIFECYCLE_CONTENT_FIXTURES.filter(
      (content) => content.contentType === "article",
    ),
  ].map((content) => ({
    id: content.id,
    title: content.title,
    slug: content.slug,
    subtitle: content.subtitle,
    contentDocument: content.contentDocument,
    excerpt: content.excerpt,
    tags: content.tags,
    readTime: content.readTime,
    coverImageUrl: content.coverImageUrl,
    coverImagePublicId: null,
    coverImageAltText: content.coverImageAltText,
    coverImageCredit: content.coverImageCredit,
  }));

  await tx.insert(articles).values(articleRows).onConflictDoNothing({
    target: articles.id,
  });

  // Step 4: Post media attachments (varied 0, 1, 2, or 3 images so UI grids are all exercised)
  const postMediaRows = CONTENT_FIXTURES.filter(
    (content) => content.contentType === "post",
  ).flatMap((content) => {
    const countPattern = [2, 1, 3, 0];
    const attachmentCount =
      countPattern[
        (content.authorIndex + content.itemIndex) % countPattern.length
      ];

    return Array.from({ length: attachmentCount }, (_, position) => {
      const image =
        POST_MEDIA_IMAGES[
          (content.authorIndex + content.itemIndex + position) %
            POST_MEDIA_IMAGES.length
        ];

      return {
        id: seedUuid(`post-media:${content.id}:${position}`),
        postId: content.id,
        url: image.url,
        publicId: null,
        position,
        altText: image.altText,
        createdAt: new Date(
          content.createdAt.getTime() + (position + 1) * 60_000,
        ),
      };
    });
  });

  if (postMediaRows.length > 0) {
    await tx.insert(postMedia).values(postMediaRows).onConflictDoNothing({
      target: postMedia.id,
    });
  }

  // Step 5: Article inline media (`article_media`) matching every inline image block + 4 unattached draft uploads
  const attachedArticleMediaRows = CONTENT_FIXTURES.filter(
    (content) => content.contentType === "article",
  ).flatMap((content) =>
    content.contentDocument.blocks
      .filter((block) => block.type === "image")
      .map((block, idx) => ({
        id: seedUuid(`article-media:${content.id}:${idx}`),
        userId: content.authorId,
        articleId: content.id,
        url: block.url,
        publicId: block.publicId,
        createdAt: content.createdAt,
      })),
  );

  const orphanArticleMediaRows = DEMO_USERS.slice(0, 4).map((user, idx) => ({
    id: seedUuid(`article-media:orphan:${user.id}`),
    userId: user.id,
    articleId: null,
    url: POST_MEDIA_IMAGES[idx % POST_MEDIA_IMAGES.length].url,
    publicId: `uploads/users/${user.id}/seed-draft-orphan-${idx + 1}`,
    createdAt: new Date(Date.now() - (idx + 2) * 60 * 60 * 1000),
  }));

  const allArticleMediaRows = [
    ...attachedArticleMediaRows,
    ...orphanArticleMediaRows,
  ];

  await tx
    .insert(articleMedia)
    .values(allArticleMediaRows)
    .onConflictDoNothing();

  console.info(`Content items seeded: ${allContentItemRows.length}`);
  console.info(`Posts seeded: ${postRows.length}`);
  console.info(`Articles seeded: ${articleRows.length}`);
  console.info(`Post media seeded: ${postMediaRows.length}`);
  console.info(`Article media seeded: ${allArticleMediaRows.length}`);
}
