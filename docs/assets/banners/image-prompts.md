---
description: Optional ready-to-paste image generation prompts for contributors creating editorial hero art or README visuals consistent with Writespace's understated visual identity.
--- 

# Image-Generation Prompts (Optional Upgrade Path)

> **Purpose:** Provide ready-to-paste prompts for Midjourney, DALL·E, or Canva if a contributor wants to generate realistic, understated raster hero imagery alongside the default inline SVG banners.
> **Audience:** Internal developers and documentation maintainers.
> **Prerequisites:** Read [Documentation Visual Identity & Brand Guide](brand-guide.md).

## Overview

Writespace v1 documentation renders entirely with version-controlled inline SVGs (`assets/banners/*.svg`) and native Mermaid diagrams—no generated raster images are required. Use the prompts below only if you want an optional hero visual for the repository root `README.md`, release announcements, or social cards while staying faithful to the muted editorial-engineering palette (`#11141B`, `#181D27`, `#F4F2ED`, `#C86A50`, `#6E7CA8`).

## Shared palette & negative prompt baseline

- **Color palette hex codes:** Ink Base `#11141B`, Slate Carbon `#181D27`, Warm Paper `#F4F2ED`, Cool Slate `#A5AEBC`, Editorial Terracotta `#C86A50`, Muted Slate-Indigo `#6E7CA8`.
- **Standard negative prompt (paste into Midjourney `--no` or negative prompt box):**
  `neon glow, cyberpunk, rainbow gradient, glossy 3D plastic, floating holographic UI, cartoonish robots, overly saturated purple and cyan, cluttered stock icons, unreadable fake text, watermarks`

## 1. Repository & Documentation Home Hero

- **Suggested filename:** `assets/banners/hero-editorial-desk.png`
- **Aspect ratio:** `21:9` (`--ar 21:9` or `1600x685`)
- **Style:** Understated editorial photography, natural directional side lighting, matte textures, human-made aesthetic.
- **Prompt:**
  > Overhead editorial photograph of a quiet software engineer's matte charcoal desk in soft natural morning light, an open minimal cloth-bound notebook with hand-drawn pencil database schema boxes and arrows, a brushed aluminum mechanical keyboard, a matte ceramic mug in muted terracotta (#C86A50), subtle warm paper notes (#F4F2ED) against a dark slate surface (#11141B, #181D27), realistic film grain, low color saturation, generous clean negative space on the left for typography, shot on 50mm lens, calm and authentic --ar 21:9 --style raw --no neon glow, cyberpunk, rainbow gradient, glossy 3D, holographic screens, fake text, watermark

## 2. Architecture & Systems Engineering Cover

- **Suggested filename:** `assets/banners/hero-architecture-blueprint.png`
- **Aspect ratio:** `16:5` (`--ar 16:5` or `1280x400`)
- **Style:** Minimalist architectural drafting print, technical ink drawing on textured dark paper.
- **Prompt:**
  > Minimalist architectural technical print on deep charcoal-ink textured cotton paper (#11141B), fine warm off-white ink (#F4F2ED) and muted steel (#3A4458) isometric blueprint lines showing modular server blocks connected by delicate dashed flow paths, one subtle terracotta accent line (#C86A50) and one muted slate-indigo highlight (#6E7CA8), tactile paper grain, understated Swiss editorial graphic design, clean empty space on left side --ar 16:5 --style raw --no neon, glowing lasers, 3D renders, vibrant colors, text labels, futuristic sci-fi

## 3. Database & Transactional Outbox Illustration

- **Suggested filename:** `assets/banners/hero-outbox-ledger.png`
- **Aspect ratio:** `16:9` (`--ar 16:9` or `1280x720`)
- **Style:** Tactile editorial printmaking / risograph-inspired muted technical diagram aesthetic.
- **Prompt:**
  > Understated editorial illustration of an archival ledger book and clean geometric index cards arranged in an orderly sequence on a dark matte slate surface (#181D27), fine ink linework in warm paper (#F4F2ED) with a single restrained terracotta bookmark ribbon (#C86A50), subtle halftone paper texture, realistic studio lighting, human-crafted bookbinding feel, muted low-saturation palette --ar 16:9 --style raw --no neon, 3D glossy icons, cartoons, bright gradients, legible text

## 4. Social Open Graph Card Background (1200x630)

- **Suggested filename:** `assets/banners/og-docs-backdrop.png`
- **Aspect ratio:** `1200x630` (`--ar 40:21`)
- **Style:** Ultra-clean textured matte paper gradient suitable for overlaying typography in Canva or Figma.
- **Prompt:**
  > Ultra-minimal dark matte charcoal-slate textured paper backdrop (#11141B blending subtly into #181D27), faint architectural dot grid in muted steel (#2A3242) fading out toward the left edge, delicate thin terracotta hairline accent (#C86A50) near the bottom margin, subtle paper fiber grain, completely clean center area for text overlay --ar 40:21 --style raw --no objects, people, text, logos, bright colors, glow effects

## Key decisions & rationale

- **Why keep generated raster images optional in v1?** Inline SVGs load instantaneously, diff cleanly in Git pull requests, and never bloat the repository with multi-megabyte `.png` binaries.

## Gotchas & edge cases

- **Always compress raster assets before committing:** If you add a generated `.png` or `.webp` under `assets/banners/`, optimize it to `< 250 KB` (`cwebp` or `pngquant`) so cloning the repository remains fast.

## Related

- [Documentation Visual Identity & Brand Guide](brand-guide.md)
- [Screenshot Capture Specification](../screenshots/screenshot-spec.md)

---

_Last verified against: v1.0.0 (55b583f, documentation branch, 2026-11-21)_
