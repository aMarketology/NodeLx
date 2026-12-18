# astro_nodelkx.md — NodeLKX Official Site (Astro) + Branding Plan

> **Status:** Planning · **Owner:** NodeLKX team · **Last updated:** 2026-11-18

---

## 1. Vision

NodeLKX is a **Duda-like headless CMS for Next.js and Astro websites**. The
official site is the showcase: a clean, simple, white-background Astro site that
demonstrates the **full NodeLKX builder** — inline text editing, image swapping,
blog, theme, and menu — all powered by the same Git-backed content layer.

The official site is also the **first Astro client**, proving that NodeLKX works
beyond Next.js.

---

## 2. Branding — rename to "NodeLKX" everywhere

### Current state (inconsistent)
| Variant | Count | Where |
|---------|-------|-------|
| `NodeLx` / `nodelx` | ~495 | package.json, README, server, libs |
| `NODELKX` | ~26 | AdminBar logo, some UI |

### Target state
- **Product name:** `NodeLKX` (capital N, capital LKX)
- **Package name:** `nodelkx` (lowercase, for npm)
- **Logo text:** `NODELKX` (all caps, as currently in the admin bar)

### Rename checklist
- [ ] `package.json` → `"name": "nodelkx"`
- [ ] `README.md` → title + all references
- [ ] Server logs (`server/index.js` startup banner)
- [ ] Admin UI (Login, Layout, Dashboard, Editor, Onboarding)
- [ ] Client-side `AdminBar` logo (already `NODELKX` — keep)
- [ ] `.env.example` comments
- [ ] `zAll.md` + docs
- [ ] GitHub repo rename (optional, but recommended: `aMarketology/NodeLkx` → `aMarketology/nodelkx`)

### Branding assets (for the official site)
- [ ] Logo (wordmark: "NodeLKX" — clean, modern, monospace or geometric sans)
- [ ] Color palette (white background, one accent color — suggest a deep indigo/blue or emerald)
- [ ] Tagline: *"The headless CMS for Next.js & Astro"* (or similar)

---

## 3. The official Astro site

### Design brief
- **Clean, simple, white background**
- Minimal, editorial layout (think Linear / Vercel / Astro's own site)
- Sections: Hero, Features, How it works, Pricing (optional), CTA, Footer
- Every section **editable via NodeLKX** (this is the demo)

### Site structure (content-driven)
```
content/
  home.json        # hero, features, how-it-works, cta
  blog.json        # blog posts (optional for launch)
  site.json        # nav + theme
```

### Pages
- `/` — landing page (editable)
- `/blog` — blog (optional for launch)
- `/admin/login` — client login (the inline editor)

---

## 4. Build stages

### Stage 1 — The Astro site (clean, white, simple)
**Goal:** A beautiful static Astro site with content structure ready for NodeLKX.

- [ ] `npm create astro@latest` → minimal template
- [ ] White background, clean typography (Inter or similar)
- [ ] Sections: Hero, Features, How it works, CTA, Footer
- [ ] `content/home.json` with the same schema NodeLx expects
- [ ] `content/site.json` (nav + theme)
- [ ] Deploy to a host (Vercel/Netlify/Cloudflare Pages)

### Stage 2 — The inline editor (React islands)
**Goal:** The NodeLKX builder works on the Astro site.

- [ ] Mount the existing React `AdminBar` + `NodelxBridge` as **Astro islands**
  (Astro supports React islands via `@astrojs/react`)
- [ ] Port the `/api/admin/*` routes to **Astro endpoints**
  (`/api/admin/session`, `/api/admin/save`, `/api/admin/login`, `/api/admin/logout`, `/api/admin/images`, `/api/admin/upload`)
- [ ] Wire the save loop: edit → POST → NodeLx commits → revalidate → live
- [ ] `lib/cms.ts` equivalent (GitHub fetch + local fallback)

### Stage 3 — Register in NodeLKX
**Goal:** The Astro site is a first-class NodeLKX client.

- [ ] Add to `content/sites.json` with full capabilities:
  ```json
  {
    "id": "nodelkx-site",
    "name": "NodeLKX",
    "repo": "aMarketology/nodelkx-site",
    "liveUrl": "https://nodelkx.com",
    "capabilities": {
      "text": true,
      "imageEditing": true,
      "blog": true,
      "theme": true,
      "menu": true
    }
  }
  ```
- [ ] Per-site PAT (`NODELKX_PAT` env var)
- [ ] Test the full save loop end-to-end

### Stage 4 — Launch
- [ ] Final branding pass (NodeLKX everywhere)
- [ ] SEO + OG images
- [ ] Analytics (optional)
- [ ] Announce / share

---

## 5. Astro-specific technical notes

### Why Astro islands work for NodeLKX
Astro renders static HTML by default, but supports **islands** — interactive
components (React, Vue, Svelte) that hydrate on the client. The NodeLKX editor
(`AdminBar` + `NodelxBridge`) is already React, so it can be mounted as a React
island with minimal changes.

### Key differences from Next.js
| Concern | Next.js | Astro |
|---------|---------|-------|
| API routes | `app/api/*/route.ts` | `src/pages/api/*.ts` (endpoints) |
| Layout | `app/layout.tsx` | `src/layouts/*.astro` |
| Client components | `'use client'` | `client:*` directives on islands |
| Content fetch | `next/cache` revalidate | Astro's own fetch + `set:html` |

### The content layer stays identical
`content/*.json` + GitHub commit + revalidate is **framework-agnostic**. The
NodeLKX server doesn't care if the client is Next.js or Astro — it just commits
files and revalidates.

---

## 6. Open questions / decisions needed

1. **Where does the Astro site repo live?**
   - New repo `aMarketology/nodelkx-site` (recommended)
   - Or inside the existing `NodeLkx` repo as a subfolder

2. **Hosting** — Vercel, Netlify, or Cloudflare Pages? (Astro works on all)

3. **Domain** — `nodelkx.com`? `nodelkx.dev`? (check availability)

4. **Copy** — do we have marketing copy, or should I draft it?

5. **Scope for first pass** — Stage 1 only (site + content), or Stage 1+2 (site + editor)?

---

## 7. Immediate next steps

1. Confirm the repo location + hosting + domain
2. Scaffold the Astro site (Stage 1)
3. Draft the landing copy + content structure
4. Build the React-island editor (Stage 2)
5. Register in NodeLKX + test (Stage 3)
6. Branding pass + launch (Stage 4)
