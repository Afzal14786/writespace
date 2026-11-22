import type {
  ContentBlock,
  ContentDocument,
  ContentInlineNode,
} from "../../../db/schema/content-document";

/**
 * Extract visible text from inline nodes, omitting mention UUIDs
 * and link destination URLs.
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
 * Count visible characters across inline nodes.
 * Mention nodes contribute zero characters; links count only their visible label.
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
 * Count visible characters contributed by a single block toward a Post's
 * 6,000-character limit.
 *
 * Note: Post DTOs (`create-post.dto.ts` / `update-post.dto.ts`) restrict Posts
 * to `PostContentBlock` (`paragraph`, `code`, `blockquote`, `bulletList`,
 * `orderedList`, `divider`). Article-only blocks are still handled exhaustively
 * here so this utility remains type-safe over any `ContentDocument`.
 */
function countBlockCharacters(block: ContentBlock): number {
  switch (block.type) {
    case "paragraph":
    case "blockquote":
    case "heading":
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
 * Extract readable text from a single block for Post previews and search indexing.
 */
function extractBlockText(block: ContentBlock): string {
  switch (block.type) {
    case "paragraph":
    case "blockquote":
    case "heading":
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
 * Returns the number of characters that contribute to a Post's character limit.
 *
 * Rules:
 * - Text nodes: count their visible text (inline marks excluded).
 * - Link nodes: count their visible label, not their URL.
 * - Mention nodes: count zero characters.
 * - Code blocks: count their source code.
 * - Blockquotes & list items: count their inline text and link labels.
 * - Dividers: count zero characters.
 *
 * Keep this consistent with the validation rules in `create-post.dto.ts`.
 */
export function countContentDocumentCharacters(
  document: ContentDocument,
): number {
  return document.blocks.reduce(
    (total, block) => total + countBlockCharacters(block),
    0,
  );
}

/**
 * Extracts readable text from a structured Post document.
 *
 * This is useful for previews, search indexing, and Open Graph metadata.
 * Mention nodes are omitted because they store user IDs rather than
 * display names. Resolve those separately when a display name is needed.
 */
export function extractContentText(document: ContentDocument): string {
  return document.blocks
    .map((block) => extractBlockText(block).trim())
    .filter((segment) => segment.length > 0)
    .join("\n");
}

/**
 * Returns unique mentioned user IDs in document order.
 *
 * Walks all inline-text-bearing blocks (paragraphs, blockquotes, and lists).
 * A user mentioned multiple times in the same Post is returned only once.
 * This matches the uniqueness requirement of the `content_mentions` table.
 */
export function collectMentionedUserIds(document: ContentDocument): string[] {
  const mentionedUserIds = new Set<string>();

  for (const block of document.blocks) {
    switch (block.type) {
      case "paragraph":
      case "blockquote":
      case "heading":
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
