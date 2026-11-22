---
description: Why Writespace stores Post and Article bodies as structured ContentDocument JSONB blocks while tracking Post images in post_media and Article inline images in article_media.
---

# ADR-0002: Structured JSONB `ContentDocument` & Externalized Media Tracking

- **Status:** Accepted (Amended 2026-11-22 pre-launch to expand `version: 1` blocks for the Plate.js editor and add `article_media`)
- **Date:** 2026-11-17 (amended 2026-11-22 on branch `editor/notion_compatable`)
- **Deciders:** Afzal (single maintainer; all decisions in v1 were made by the sole developer)
- **Related:** [ADR-0001](ADR-0001-shared-content-identity.md), [Database Schema Reference](../data/schema.md), [Posts & Articles (Shared Content)](../modules/content.md), [Media & OG Image Handling](../modules/media.md)

## Context

Developers writing on Writespace mix formatted prose, external hyperlinks, `@user` mentions, headings, callouts, lists, tables, and code snippets. We needed a storage format for `posts.content_document` and `articles.content_document` that satisfied five backend requirements:

1. Short Posts have a hard 6,000-character limit (`MAX_POST_CHARACTERS = 6000` in `src/modules/posts/services/post-command.service.ts`), where visible text, link labels, and code blocks count toward the limit, but link destination URLs and `@mention` UUIDs do not (`src/modules/posts/domain/post-content.ts`).
2. Every `@mention` in a published Post or Article must point to a real row in `users`, populate `content_mentions` (`src/db/schema/content-mentions.ts`), and emit `mention.created` outbox events only for newly added mentions on edits.
3. Preview generators (`bot-interceptor.middleware.ts`, `post-preview.service.ts`, `article-preview.service.ts`) need plain text without leaking raw mention UUIDs.
4. Short Posts attach up to 5 ordered images (`MAX_POST_MEDIA = 5`) managed independently from text edits (`post_media`).
5. Long-form Articles use a Notion-style block editor (Plate.js) where writers need headings (`H1`–`H3`), callouts, quotes, lists, dividers, tables, inline text marks (`bold`, `italic`, `code`, `strikethrough`), and inline figures placed between paragraphs—without leaking orphaned Cloudinary assets when a writer uploads an image and abandons the draft.

## Options considered

| Option                                                                                                                    | Summary                                                                                                                                                                                                              | Why we accepted or rejected it                                                                                                                                                                                                                                                                    |
| :------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A. Raw Markdown or HTML string**                                                                                        | Store a `text` column containing Markdown or HTML and sanitize it with `sanitize-html`.                                                                                                                              | **Rejected.** Extracting `@mention` UUIDs, diffing inline Cloudinary `public_id` references, and counting visible characters excluding URLs and mention IDs via regexes is fragile and requires parsing an AST on every write anyway.                                                             |
| **B. Bump `ContentDocument` to `version: 2` before launch**                                                               | Maintain both `ContentDocumentV1` and `ContentDocumentV2` schemas and dual branches across every DTO and domain helper.                                                                                              | **Rejected.** Writespace is not yet live in production. Expanding `version: 1` in place while `posts.content_document` and `articles.content_document` are already `jsonb` avoids carrying dead dual-version branching into launch while keeping existing `paragraph`/`code` seed fixtures valid. |
| **C. Expanded `version: 1` JSONB `ContentDocument` + `post_media` for Posts + `article_media` for Article inline images** | Store typed blocks in JSONB (a curated `PostContentBlock` subset for Posts; full `ContentBlock` set for Articles), keep Post images relational in `post_media`, and track Article inline uploads in `article_media`. | **Accepted.** Supports a full Notion-style editing experience while preserving strict Cloudinary ownership checks and orphan cleanup.                                                                                                                                                             |

## Decision

We expanded the `version: 1` `ContentDocument` contract in `src/db/schema/content-document.ts` in place:

```typescript
export type InlineMark = "bold" | "italic" | "code" | "strikethrough";

export type PostContentBlock =
  | ContentParagraphBlock
  | ContentCodeBlock
  | ContentBlockquoteBlock
  | ContentBulletListBlock
  | ContentOrderedListBlock
  | ContentDividerBlock;

export type ContentBlock =
  | PostContentBlock
  | ContentHeadingBlock
  | ContentCalloutBlock
  | ContentImageBlock
  | ContentTableBlock;
```

---

_Last verified against: v1.0.0 (4ebc774, documentation branch, 2026-11-22)_
