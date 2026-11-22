/**
 * Shared structured-content contract for short Posts and long-form Articles.
 *
 * The editor (Plate.js / Notion-style block editor) stores content as an
 * ordered list of typed blocks in PostgreSQL JSONB (`posts.content_document`
 * and `articles.content_document`).
 *
 * Block scope by content type:
 * - Short Posts (`PostContentBlock`): support rich paragraphs, code blocks,
 *   blockquotes, bullet/ordered lists, and dividers. Post images are
 *   deliberately NOT stored here—they live as ordered rows in `post_media` so
 *   reordering and the 5-image limit are enforced relationally.
 * - Long-form Articles (`ContentBlock`): support all Post blocks PLUS
 *   headings, callouts, tables, and inline images. Inline image uploads are
 *   tracked in `article_media` for ownership checks and orphan cleanup, while
 *   the top-level cover image remains on `articles.cover_image_*`.
 *
 * This is a TypeScript compile-time shape, NOT runtime validation. API DTOs
 * and command services must still validate block types, `http:`/`https:` URLs,
 * mention user existence, Cloudinary `uploads/users/<userId>/` ownership, and
 * the 6,000-character Post limit before writing JSONB.
 */

/** Allowed inline text formatting marks rendered by the editor and reader. */
export const INLINE_MARKS = [
  "bold",
  "italic",
  "code",
  "strikethrough",
] as const;

export type InlineMark = (typeof INLINE_MARKS)[number];

/** Allowed heading levels inside Articles (H1 is reserved for the Article title in UI, H1-H3 supported in AST). */
export const HEADING_LEVELS = [1, 2, 3] as const;

export type HeadingLevel = (typeof HEADING_LEVELS)[number];

/** Visual semantic tones for Notion-style callout boxes inside Articles. */
export const CALLOUT_TONES = ["info", "tip", "warning", "danger"] as const;

export type CalloutTone = (typeof CALLOUT_TONES)[number];

/** Plain or formatted text span inside a paragraph, heading, quote, callout, or list item. */
export interface ContentTextNode {
  type: "text";
  text: string;
  /** Optional inline formatting marks applied to this text span. */
  marks?: InlineMark[];
}

/** Inline hyperlink node; DTO validation restricts `url` to `http:` or `https:`. */
export interface ContentLinkNode {
  type: "link";
  /** Visible link label (counts toward character limits and excerpts). */
  text: string;
  /** Destination URL (excluded from visible character counts). */
  url: string;
  marks?: InlineMark[];
}

/** Inline `@mention` referencing a registered user by UUID (`users.id`). */
export interface ContentMentionNode {
  type: "mention";
  /** Target `users.id` UUID synced into `content_mentions` on save. */
  userId: string;
}

/** Union of all inline nodes allowed inside text-bearing blocks. */
export type ContentInlineNode =
  | ContentTextNode
  | ContentLinkNode
  | ContentMentionNode;

/** Single item within a bulleted or numbered list block. */
export interface ContentListItem {
  children: ContentInlineNode[];
}

/** Standard prose paragraph block. */
export interface ContentParagraphBlock {
  type: "paragraph";
  /** Optional stable block ID for editor drag-and-drop and AI review anchors. */
  id?: string;
  children: ContentInlineNode[];
}

/** Section heading block (Articles only; disallowed in short Posts). */
export interface ContentHeadingBlock {
  type: "heading";
  id?: string;
  level: HeadingLevel;
  children: ContentInlineNode[];
}

/** Syntax-highlighted source code block with language and optional filename header. */
export interface ContentCodeBlock {
  type: "code";
  id?: string;
  /** Programming language identifier (e.g. `"typescript"`, `"sql"`, `"bash"`). */
  language: string;
  /** Optional file path or tab label shown in the code block header (e.g. `"src/server.ts"`). */
  filename?: string;
  /** Raw source code text (counts toward character limits). */
  code: string;
}

/** Indented pull-quote or citation block. */
export interface ContentBlockquoteBlock {
  type: "blockquote";
  id?: string;
  children: ContentInlineNode[];
}

/** Highlighted note/warning box (Articles only; disallowed in short Posts). */
export interface ContentCalloutBlock {
  type: "callout";
  id?: string;
  tone: CalloutTone;
  children: ContentInlineNode[];
}

/** Unordered bullet list block. */
export interface ContentBulletListBlock {
  type: "bulletList";
  id?: string;
  items: ContentListItem[];
}

/** Numbered ordered list block. */
export interface ContentOrderedListBlock {
  type: "orderedList";
  id?: string;
  items: ContentListItem[];
}

/** Horizontal visual section break. */
export interface ContentDividerBlock {
  type: "divider";
  id?: string;
}

/**
 * Inline image figure embedded between Article paragraphs (Articles only).
 * Short Posts attach images via `post_media` instead of this block.
 */
export interface ContentImageBlock {
  type: "image";
  id?: string;
  /** Cloudinary `secure_url` returned by `POST /api/v1/articles/media/upload`. */
  url: string;
  /** Cloudinary `public_id` owned by `uploads/users/<userId>/`, tracked in `article_media`. */
  publicId: string;
  /** Accessible alt text describing the image. */
  altText?: string;
  /** Optional figure caption displayed below the image. */
  caption?: string;
}

/** Simple structured data table (Articles only; disallowed in short Posts). */
export interface ContentTableBlock {
  type: "table";
  id?: string;
  /** Column header cells. */
  headers: string[];
  /** Body rows; each inner array length should match `headers.length`. */
  rows: string[][];
}

/** Subset of blocks permitted inside short-form Posts (`posts.content_document`). */
export type PostContentBlock =
  | ContentParagraphBlock
  | ContentCodeBlock
  | ContentBlockquoteBlock
  | ContentBulletListBlock
  | ContentOrderedListBlock
  | ContentDividerBlock;

/** Full set of blocks permitted inside long-form Articles (`articles.content_document`). */
export type ContentBlock =
  | PostContentBlock
  | ContentHeadingBlock
  | ContentCalloutBlock
  | ContentImageBlock
  | ContentTableBlock;

/** Top-level JSONB document stored in `posts.content_document` and `articles.content_document`. */
export interface ContentDocument {
  /** Increment only when an incompatible breaking schema change is introduced after production launch. */
  version: 1;
  blocks: ContentBlock[];
}

/** Default empty document used for new drafts and database column defaults. */
export const EMPTY_CONTENT_DOCUMENT: ContentDocument = {
  version: 1,
  blocks: [],
};
