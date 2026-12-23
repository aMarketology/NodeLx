# NODELKX — Brand Guidelines & Design Reference

**Version:** 1.0  
**Aesthetic Direction:** Heritage Luxury  
**Tagline:** *Timeless Elegance · Modern Innovation*

---

## 1. Brand Identity & Naming

### Official Name
- **Display / Wordmark:** `NODELKX` (always uppercase in wordmarks, headers, and badges)
- **Prose / Inline:** `NodeLkx` or `NODELKX`
- **Do not use:** `NODLKX` (missing the `E`), `NodeLx` (legacy shorthand), `Node-LKX`, or `nodelkx` in user-facing copy.

### Brand Essence
NODELKX is an embedded visual CMS and editorial studio engineered to feel like a bespoke heritage atelier rather than a generic SaaS dashboard. Every surface pairs warm, tactile ivory paper tones and editorial serifs with crisp modern publishing workflows (live inline editing, media curation, theme controls, and SEO management).

### Brand Pillars
| Pillar | Expression |
| :--- | :--- |
| **Heritage Craft** | Editorial serif typography (`EB Garamond` + `Lora`), botanical corner ornaments, restrained hairline borders |
| **Modern Precision** | Instant live preview, zero-clutter admin bar, clean Git-backed publishing |
| **Editorial Calm** | Warm ivory paper canvas (`#FAF6F3`) with deep navy ink (`#081430`)—never harsh neon or sterile flat grey |
| **Signature Warmth** | Rose Red (`#AC3448`) and Deep Burgundy (`#782C3C`) accents paired with Botanical Green (`#263E36`) |

---

## 2. Color System

### Core Palette
| Token / Name | Hex | Role & Usage |
| :--- | :--- | :--- |
| **Rose Red** | `#AC3448` | Signature brand accent, primary CTAs, active indicators, focus rings |
| **Deep Burgundy** | `#782C3C` | Hover state for Rose Red buttons, taglines, subtle ornamental hairlines |
| **Botanical Green** | `#263E36` | Secondary brand accent, success/published states, botanical flourishes |
| **Midnight Navy** | `#081430` | Primary ink for headings, wordmark, and high-contrast body text |
| **Antique Ivory** | `#FAF6F3` | Primary page, modal, and panel canvas background |
| **Antique Beige** | `#E8D8C8` | Supporting surfaces, card borders, hairlines, and muted dividers |

### Usage Rules
- **Canvas first:** Use Antique Ivory (`#FAF6F3`) as the default background for admin pages, drawers, and modals.
- **Ink contrast:** Set headings and primary copy in Midnight Navy (`#081430`) on light ivory/beige surfaces for crisp readability.
- **Restrained accents:** Reserve Rose Red (`#AC3448`) for primary actions (Save, Publish, Sign In) and active navigation states; transition to Deep Burgundy (`#782C3C`) on hover.
- **Secondary status:** Use Botanical Green (`#263E36`) for positive/live indicators, secondary badges, and subtle decorative accents.

---

## 3. Typography

NODELKX uses a dual-serif editorial pairing loaded via Google Fonts:

| Role | Font Family | Weights | Tracking / Case |
| :--- | :--- | :--- | :--- |
| **Display & Headings** | `EB Garamond`, Georgia, serif | `600`, `700` | Wordmark: uppercase, `0.12em` tracking; Headings: normal case, tight leading |
| **Body & UI Copy** | `Lora`, Georgia, serif | `400`, `500`, `600` | Body: normal case, relaxed leading; Eyebrows/Taglines: uppercase, `0.18em`–`0.25em` tracking |

### CSS Tokens
```css
:root {
  --font-nodlkx-display: 'EB Garamond', Georgia, serif;
  --font-nodlkx-body:    'Lora', Georgia, serif;
}
```
- **Wordmark sizing:** `1.35rem` (standard) / `1.15rem` (compact admin bar), bold, uppercase, `letter-spacing: 0.12em`, color `#081430`.
- **Tagline sizing:** `9px`, uppercase, `letter-spacing: 0.18em`, color `#782C3C`.

---

## 4. Logo, Emblem & Ornaments

### Wordmark Lockup
The NODELKX lockup combines two elements side-by-side (`gap: 0.5rem`):
1. **NODELKX Rose Emblem** (`/nodlkx-rose.jpg`): Rendered at `30×30px` (standard) or `24×24px` (compact) with `mix-blend-mode: multiply` so the illustration blends seamlessly into Antique Ivory (`#FAF6F3`) backgrounds without a rectangular box.
2. **NODELKX Wordmark**: Set in `EB Garamond` Bold, uppercase, Midnight Navy (`#081430`).

### Lockup Variants
- **Full Lockup (`showTagline`):** Used on login screens, splash headers, and brand documentation. Displays *Timeless Elegance · Modern Innovation* underneath in Deep Burgundy (`#782C3C`).
- **Compact Lockup (`compact`):** Used in the sticky top Admin Bar, sidebars, and drawers where vertical height is constrained (`3rem` bar).

### Botanical Corner Ornaments
Cards, login panels, and studio containers may be framed with subtle `32×32px` SVG botanical corner flourishes (`BotanicalCorner`) using:
- Outer frame hairlines: Deep Burgundy (`#782C3C`, `45%` opacity)
- Inner accent frame: Antique Beige (`#E8D8C8`)
- Botanical leaf stems: Botanical Green (`#263E36`, `40–45%` opacity)
- Corner bud dot: Rose Red (`#AC3448`, `70%` opacity)

### Do's & Don'ts
- **Do** place the rose emblem on light `#FAF6F3` or `#FFFFFF` surfaces with `mix-blend-multiply`.
- **Do** maintain at least `12px` clear space around the full wordmark lockup.
- **Don't** drop the `E` (`NODLKX`), stretch the rose emblem, or recolor the wordmark to neon/pure black.

---

## 5. UI Surface & Component Patterns

| Component | Styling Standard |
| :--- | :--- |
| **Top Admin Bar** | Fixed `3rem` height, `#FAF6F3` background, `1px solid #E8D8C8` bottom border, compact `NODELKX` wordmark on left, mode toggles in center, Save/Publish in `#AC3448` on right |
| **Studio Headers** | Eyebrow label (`NODELKX · Editorial Studio`, `NODELKX · Media Archive`) in uppercase `#782C3C`, main title in `EB Garamond` `#081430` |
| **Primary Button** | Background `#AC3448`, hover `#782C3C`, white text, subtle rounded corners (`rounded`) |
| **Secondary Button** | Transparent or `#FAF6F3` fill, `1px solid #E8D8C8` border, `#081430` text, hover border `#782C3C` |
| **Cards & Drawers** | `#FAF6F3` or `#FFFFFF` surface, `1px solid #E8D8C8` border, optional `BotanicalCorner` accents on hero/login cards |

---

## 6. Voice & Tone

- **Confident & quiet:** Keep microcopy short, clear, and free of technical jargon (`Save Changes`, `Media Archive`, `Editorial Studio`, `Image Mode`).
- **Respectful of client work:** Frame the editor as a studio for curating the client's brand, never competing visually with the client's live website.
- **Consistent product naming:** Always refer to the platform as **NODELKX** in UI labels, tooltips, and documentation.
