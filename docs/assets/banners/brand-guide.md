---
description: Visual identity, color palette, typography, logo specifications, and SVG banner guidelines for the Writespace engineering documentation suite.
---

# Documentation Visual Identity & Brand Guide

> **Purpose:** Establish a consistent, understated visual system for Writespace documentation banners, brand marks, and contributor-generated visuals so future additions match seamlessly across light and dark GitBook themes.
> **Audience:** Internal developers and documentation maintainers adding or updating visual assets under `assets/`.
> **Prerequisites:** Read [Writespace Engineering Documentation](../../README.md) and [Master Diagram Index](../../architecture/diagrams.md).

## Overview

Writespace sits at the intersection of two crafts: **long-form editorial writing** and **backend systems engineering**. Its documentation visual identity reflects both worlds through a restrained, low-saturation palette—deep charcoal-ink surfaces, warm paper typography, architectural hairline grids, and a single muted terracotta accent—rather than loud neon gradients or generic stock art.

Every graphic asset is authored as lightweight, version-controlled inline SVG so contributors can edit text, colors, or labels directly in Git without external design tools.

## 1. Documentation color palette

All SVG banners and brand marks share these nine hex tokens:

| Role                     | Token Name           | Hex Code  | Usage                                                                        |
| :----------------------- | :------------------- | :-------- | :--------------------------------------------------------------------------- |
| **Primary Surface**      | Ink Base             | `#11141B` | Left anchor of banner background gradients and dark icon containers.         |
| **Elevated Surface**     | Slate Carbon         | `#181D27` | Mid-stop gradient surface and nested schematic card fills.                   |
| **Deep Surface**         | Ink Shadow           | `#131720` | Right anchor of banner gradients and inner diagram plates.                   |
| **Structural Hairline**  | Graph Rule           | `#252C38` | Outer 1px banner border, footer divider, and subtle grid lines.              |
| **Schematic Stroke**     | Muted Steel          | `#3A4458` | Technical line-art strokes, directory trees, and container outlines.         |
| **Primary Text**         | Warm Paper           | `#F4F2ED` | Primary headings, wordmark text, and monogram strokes.                       |
| **Secondary Text**       | Cool Slate           | `#A5AEBC` | Subtitles, secondary captions, and descriptive labels.                       |
| **Tertiary / Meta Text** | Graphite Mist        | `#7B8494` | Footer metadata, monospace version stamps, and kicker labels.                |
| **Primary Accent**       | Editorial Terracotta | `#C86A50` | Editor cursor bar in the monogram, 28px kicker rule, and focal accent nodes. |
| **Secondary Accent**     | Muted Slate-Indigo   | `#6E7CA8` | Sparse secondary node highlight in architecture and module schematics.       |

## 2. Typography & hierarchy

To guarantee zero external font-loading failures or broken glyph metrics across GitBook, GitHub, and local Markdown previews, all documentation SVGs use system font stacks:

- **Headings & Wordmark:** `ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif`
  - Banner title: `40px`, weight `600`, fill `#F4F2ED`, tracking `-0.5px`
  - Banner subtitle: `18px`, weight `400`, fill `#A5AEBC`
  - Footer wordmark: `15px`, weight `600`, fill `#D8DCE3`
- **Kickers, Labels & Version Stamps:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
  - Section kicker: `12px`, uppercase, fill `#9BA3B0`, letter-spacing `2px`
  - Footer version stamp: `12px`, fill `#7B8494`

## 3. Logo & monogram assets (`assets/brand/`)

| Asset Path                             | ViewBox      | Description & Usage Rules                                                                                                                                                                                                                                                                                             |
| :------------------------------------- | :----------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assets/brand/writespace-mark.svg`     | `0 0 64 64`  | Compact geometric monogram combining an angular `W` (`#F4F2ED`, stroke `4.8`) and a vertical terracotta editor cursor bar (`#C86A50`) inside a rounded ink container (`#14171F`, `rx="14"`). Tested for clean legibility from `24px` up to `200px`. Used in the footer of every section banner and as a compact icon. |
| `assets/brand/writespace-wordmark.svg` | `0 0 300 64` | Horizontal lockup pairing the `64x64` monogram mark with the `Writespace` wordmark and a subtle `DOCS` badge on a self-contained dark ink plate so it maintains crisp contrast on both light and dark GitBook themes. Used on the documentation Home page.                                                            |

## 4. Section banner specification (`assets/banners/`)

Section banners are placed **only on section-level top pages** (13 pages total)—never on every leaf page. Every banner follows the same layout blueprint:

- **Dimensions:** `viewBox="0 0 1200 260"`, outer corner radius `rx="12"`.
- **Left Column (`x="56"`):** 28px terracotta rule + uppercase monospace section kicker, 40px section title, and single-line subtitle.
- **Right Column (`x="820..1144"`):** Subtle 40px architectural dot grid plus a restrained, section-specific schematic illustration (thin `#3A4458` linework with 1–2 muted accent nodes).
- **Footer Strip (`y="196..260"`):** Separated by a 1px `#232A36` hairline, showing the `24x24` Writespace monogram + `Writespace` wordmark on the left and the documentation baseline tag (`v1.0.0 · 12bc4d7`) on the right.
- **Accessibility:** Every `<svg>` includes `<title>` and `<desc>` elements, and every Markdown image embed includes descriptive alt text (`![<alt>](<relative-path> "<title>")`).

### Complete section banner registry (13 files)

| Banner Filename                      | Target Section Landing Page        | Section Kicker                |
| :----------------------------------- | :--------------------------------- | :---------------------------- |
| `assets/banners/home.svg`            | `README.md`                        | `ENGINEERING DOCUMENTATION`   |
| `assets/banners/getting-started.svg` | `getting-started/prerequisites.md` | `01 / GETTING STARTED`        |
| `assets/banners/concepts.svg`        | `concepts/overview.md`             | `02 / CORE CONCEPTS`          |
| `assets/banners/architecture.svg`    | `architecture/overview.md`         | `03 / ARCHITECTURE`           |
| `assets/banners/codebase.svg`        | `codebase/repository-structure.md` | `04 / CODEBASE GUIDE`         |
| `assets/banners/modules.svg`         | `modules/auth.md`                  | `05 / APPLICATION MODULES`    |
| `assets/banners/data.svg`            | `data/schema.md`                   | `06 / DATA & STORAGE`         |
| `assets/banners/api.svg`             | `api/overview.md`                  | `07 / FIRST-PARTY API`        |
| `assets/banners/backend.svg`         | `backend/overview.md`              | `08 / BACKEND INFRASTRUCTURE` |
| `assets/banners/security.svg`        | `security/threat-model.md`         | `09 / SECURITY`               |
| `assets/banners/operations.svg`      | `operations/environments.md`       | `10 / OPERATIONS (PATH A)`    |
| `assets/banners/decisions.svg`       | `decisions/README.md`              | `11 / ARCHITECTURE DECISIONS` |
| `assets/banners/reference.svg`       | `reference/env-vars.md`            | `12 / REFERENCE`              |

## Key decisions & rationale

- **Self-contained dark plates on SVGs:** GitBook readers switch freely between Light Mode and Dark Mode. Giving every SVG banner and wordmark its own rounded dark-ink container (`#11141B`–`#181D27`) with a `1px` border (`#252C38`) guarantees readable contrast regardless of the viewer's theme without requiring CSS media queries that Markdown sanitizers strip.
- **System font stacks inside SVGs:** Embedding `@import` web fonts inside standalone `.svg` files fails in `<img>` tags (browsers block external subresource requests inside SVG images for security). Using system sans-serif and monospace stacks ensures consistent rendering in GitBook, GitHub, and VS Code previews.

## Gotchas & edge cases

- **Always escape `&` as `&amp;` inside SVG XML:** When editing banner titles or `<title>`/`<desc>` text (such as `Data &amp; Storage`), an unescaped `&` causes browsers and GitBook to fail XML parsing and render a broken image icon.
- **Keep banners on section entry pages only:** Adding banners to all 60+ pages slows down scanning and adds visual fatigue. Restrict headers strictly to the 13 top-level section pages listed above.

## Related

- [Writespace Engineering Documentation](../../README.md)
- [Master Diagram Index](../../architecture/diagrams.md)
- [Image Generation Prompts](image-prompts.md)
- [Screenshot Capture Specification](../screenshots/screenshot-spec.md)

---

_Last verified against: v1.0.0 (55b583f, documentation branch, 2026-11-21)_
