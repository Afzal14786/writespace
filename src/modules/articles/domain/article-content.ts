import type {
  ContentBlock,
  ContentDocument,
  ContentInlineNode,
} from "@db/schema/content-document";

/**
 * Default Article reading speed.
 *
 * This is an estimate for reasonably readable prose.
 * Code blocks are included in the extracted text and can influence
 * the estimate, so treat the result as an approximate reading time.
 */
const WORDS_PER_MINUTE = 200;

/**
 * Default maximum length for an automatically generated excerpt.
 */
const DEFAULT_EXCERPT_LENGTH = 200;

/**
 * Extract visible text from a list of inline nodes.
 *
 * Rules:
 * - Text nodes contribute their text (inline marks are ignored).
 * - Link nodes contribute their visible label, not their destination URL.
 * - Mention nodes are omitted because they store raw user UUIDs rather
 *   than display names.
 */
function extractInlineNodesText(nodes: ContentInlineNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "mention") {
        return "";
      }

      return node.text;
    })
    .join("");
}

/**
 * Count visible characters across a list of inline nodes.
 *
 * Keeps character counting aligned with `extractInlineNodesText`:
 * mention UUIDs and link destination URLs contribute zero characters.
 */
function countInlineNodesCharacters(nodes: ContentInlineNode[]): number {
  return nodes.reduce((total, node) => {
    if (node.type === "mention") {
      return total;
    }

    return total + node.text.length;
  }, 0);
}

/**
 * Append all mentioned user IDs found inside an inline node array into `target`.
 */
function collectInlineNodesMentions(
  nodes: ContentInlineNode[],
  target: Set<string>,
): void {
  for (const node of nodes) {
    if (node.type === "mention") {
      target.add(node.userId);
    }
  }
}

/**
 * Extract readable text from a single Article block.
 */
function extractBlockText(block: ContentBlock): string {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "blockquote":
    case "callout":
      return extractInlineNodesText(block.children);

    case "code":
      return block.code;

    case "bulletList":
    case "orderedList":
      return block.items
        .map((item) => extractInlineNodesText(item.children).trim())
        .filter((itemText) => itemText.length > 0)
        .join("\n");

    case "table": {
      const lines = [
        block.headers.map((cell) => cell.trim()).join(" "),
        ...block.rows.map((row) => row.map((cell) => cell.trim()).join(" ")),
      ];

      return lines
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join("\n");
    }

    case "image":
      // Include human-written captions if present, but omit `altText`, `url`,
      // and `publicId` so technical asset metadata never leaks into excerpts.
      return block.caption?.trim() ?? "";

    case "divider":
      return "";

    default: {
      const exhaustiveCheck: never = block;
      return exhaustiveCheck;
    }
  }
}

/**
 * Count visible textual characters in a single Article block.
 */
function countBlockCharacters(block: ContentBlock): number {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "blockquote":
    case "callout":
      return countInlineNodesCharacters(block.children);

    case "code":
      return block.code.length;

    case "bulletList":
    case "orderedList":
      return block.items.reduce(
        (listTotal, item) =>
          listTotal + countInlineNodesCharacters(item.children),
        0,
      );

    case "table": {
      const headerChars = block.headers.reduce(
        (sum, cell) => sum + cell.length,
        0,
      );
      const rowChars = block.rows.reduce(
        (rowSum, row) =>
          rowSum + row.reduce((cellSum, cell) => cellSum + cell.length, 0),
        0,
      );

      return headerChars + rowChars;
    }

    case "image":
      return block.caption?.length ?? 0;

    case "divider":
      return 0;

    default: {
      const exhaustiveCheck: never = block;
      return exhaustiveCheck;
    }
  }
}

/**
 * Extract readable text from a structured Article document.
 *
 * Rules:
 * - Text-bearing blocks (paragraphs, headings, blockquotes, callouts, lists)
 *   contribute their visible text and link labels, omitting mention UUIDs.
 * - Code blocks contribute their source code.
 * - Tables contribute their header and row cell text.
 * - Image blocks contribute only their optional caption.
 * - Dividers contribute nothing and are omitted before joining.
 *
 * Non-empty blocks are separated by blank lines so the resulting text
 * remains readable for excerpts, word counting, and search indexing.
 */
export function extractArticleText(document: ContentDocument): string {
  return document.blocks
    .map((block) => extractBlockText(block).trim())
    .filter((segment) => segment.length > 0)
    .join("\n\n")
    .trim();
}

/**
 * Count characters that contribute to the Article's textual content.
 *
 * This utility calculates a count; the Article DTO or command service
 * remains responsible for enforcing any configured content limit.
 */
export function countArticleCharacters(document: ContentDocument): number {
  return document.blocks.reduce(
    (total, block) => total + countBlockCharacters(block),
    0,
  );
}

/**
 * Count readable words in Article content.
 *
 * Unicode-aware matching supports English and other languages
 * containing Unicode letters and numbers.
 */
export function countArticleWords(document: ContentDocument): number {
  const text = extractArticleText(document);

  const words = text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu);

  return words?.length ?? 0;
}

/**
 * Calculate estimated Article reading time in minutes.
 *
 * Reading time is rounded up and never falls below one minute.
 * An empty document therefore returns one minute until the Article
 * contains enough content to produce a meaningful estimate.
 */
export function calculateArticleReadTime(document: ContentDocument): number {
  const wordCount = countArticleWords(document);

  return Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
}

/**
 * Truncate text without splitting Unicode characters.
 *
 * Array.from() handles Unicode code points, avoiding malformed
 * strings when content contains emoji or other supplementary characters.
 */
function truncateText(value: string, maxLength: number): string {
  if (!Number.isInteger(maxLength) || maxLength < 1) {
    throw new RangeError("Excerpt maximum length must be a positive integer");
  }

  const characters = Array.from(value);

  if (characters.length <= maxLength) {
    return value;
  }

  return `${characters
    .slice(0, maxLength - 1)
    .join("")
    .trimEnd()}…`;
}

/**
 * Generate an excerpt from the Article's structured document.
 *
 * The excerpt is intended for feed cards, search results,
 * social previews, and other compact content representations.
 *
 * An explicitly supplied Article excerpt should take precedence
 * over this generated value in the command service.
 */
export function generateArticleExcerpt(
  document: ContentDocument,
  maxLength = DEFAULT_EXCERPT_LENGTH,
): string {
  const readableText = extractArticleText(document);

  // Normalize whitespace so blocks do not produce awkward gaps
  // in compact previews.
  const normalizedText = readableText.replace(/\s+/g, " ").trim();

  if (!normalizedText) {
    return "";
  }

  return truncateText(normalizedText, maxLength);
}

/**
 * Collect unique mentioned user IDs from an Article document in document order.
 *
 * Walks all inline-text-bearing blocks (paragraphs, headings, blockquotes,
 * callouts, bullet lists, and ordered lists). A user mentioned multiple times
 * in one Article is returned only once to match `content_mentions` uniqueness.
 */
export function collectArticleMentionedUserIds(
  document: ContentDocument,
): string[] {
  const mentionedUserIds = new Set<string>();

  for (const block of document.blocks) {
    switch (block.type) {
      case "paragraph":
      case "heading":
      case "blockquote":
      case "callout":
        collectInlineNodesMentions(block.children, mentionedUserIds);
        break;

      case "bulletList":
      case "orderedList":
        for (const item of block.items) {
          collectInlineNodesMentions(item.children, mentionedUserIds);
        }
        break;

      case "code":
      case "divider":
      case "image":
      case "table":
        break;

      default: {
        const exhaustiveCheck: never = block;
        return exhaustiveCheck;
      }
    }
  }

  return [...mentionedUserIds];
}

/**
 * Collect unique Cloudinary `publicId` values referenced by inline `image`
 * blocks inside an Article document, preserving document order.
 *
 * Used by `ArticleCommandService` to:
 * - Verify every embedded image belongs to `uploads/users/<userId>/`.
 * - Link `article_media.articleId` on create/update.
 * - Diff removed inline images on update/delete for async `media-cleanup`.
 */
export function collectArticleInlineImagePublicIds(
  document: ContentDocument,
): string[] {
  const publicIds = new Set<string>();

  for (const block of document.blocks) {
    if (block.type === "image") {
      const normalizedPublicId = block.publicId.trim();
      if (normalizedPublicId.length > 0) {
        publicIds.add(normalizedPublicId);
      }
    }
  }

  return [...publicIds];
}

/**
 * Determine whether an Article document contains enough real content to be
 * scheduled or published.
 *
 * Returns `true` if the document contains any readable text/code/table content
 * OR at least one valid inline `image` block. Empty documents and divider-only
 * documents return `false`.
 */
export function hasPublishableArticleContent(
  document: ContentDocument,
): boolean {
  if (extractArticleText(document).length > 0) {
    return true;
  }

  return document.blocks.some(
    (block) =>
      block.type === "image" &&
      block.url.trim().length > 0 &&
      block.publicId.trim().length > 0,
  );
}
