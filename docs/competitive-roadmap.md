# NodeLx competitive roadmap

Last reviewed: November 23, 2026, against NodeLx (`server/`) and Modern Parking (`ironoak-texas/modernparking-website`).

Goal: keep the Git-backed, low-bloat editor, and add the two things Sanity and Duda already give non-technical clients: safe structured content, and visual editing that can add, remove, and reorder sections.

Do not rebuild a full studio or a drag-and-drop page builder.

## Verdict on the proposed plan

The plan is directionally true. The gap is real. A few items are already partly built, so they should not be started from zero.

| Claim | True? | What the code actually does |
|---|---|---|
| Clients can edit existing text and swap one image, but cannot add, remove, or reorder cards, FAQs, sectors, or team members | Yes | `editorStore` stores `id → string` or a full array overwrite. There is no add, remove, or move operation. Repeating items only render the array already in JSON. |
| Save writes straight to `content/*.json` and revalidates. There is no draft. | Yes for page content | `PUT /api/sites/:id/content/:page` commits the live file. Email campaigns have drafts. Page content does not. |
| Uploads do not keep useful image metadata | Mostly true | `media.js` already runs `optimizeImage` and records width, height, and bytes in the upload response. Alt text, crop, and a media record are not stored or required. |
| `/services`, `/careers`, `/faq`, and the About story are dead zones | Yes on Modern Parking | Editable today: home, projects, about-us team, about story photo, blog dashboard. Registry lists `page-services` and `page-about`, but those pages still read `data.ts`. |
| Slideshows should use `next/image` | True, and currently false on the live homepage | `HeroSlideshow` uses CSS `background-image`. Next.js never resizes those files. |
| Save and discard feedback is unclear | Partly true | Admin bar has save and discard. Blog editor says "Saved — live in ~5 seconds." There is no validation error state, no required-alt check, and no unsaved-changes warning on navigation. |
| Parallel GitHub writes can 409 | True, not handled | `gitSync.commitFile` reads the blob SHA, then writes. No per-repo lock. No retry after a SHA mismatch. A speed-optimize commit during an editor save can fail. |
| Content routes need schema and path checks | Partly true | Media upload already rejects bad path segments and `__proto__`-style names. Content PUT accepts a JSON body and commits it. It does not validate the page shape. |
| Auth and secrets need tightening | Partly true | Mutating site routes use `requireAuth` or the site API key. Speed routes are developer-only. CORS is already configured. Still audit logs and error bodies so `GITHUB_PAT` cannot leak. Do not treat this as unbuilt. |
| Windows deploy deletes the running app | Yes | Checkout wipes `C:\Users\Administrator\actions-runner\_work\modernparking-website\modernparking-website`, which is also the folder the `ModernParking` service runs. A deploy stops the live site. |
| `/api/revalidate` and CMS fallback | Partly true | Revalidate is POST plus shared secret. `cms.ts` falls back to the local `content/` file, then GitHub. It does not yet treat a rate-limit response as "keep the last good copy" in a running server. |

## Already built — do not redo

- Click-to-edit text through `data-editable`.
- Image mode, `ImageSwapModal` (browse + upload), hero slide list modal.
- Blog dashboard with WYSIWYG, author, FAQ, and CTA. This is the one place a client can add and delete a whole item.
- Upload compression on the NodeLx media route.
- Speed panel: settings, audit, optimize-repo, video audit. Developer-only, at NodeLx `/admin/speed`.
- Modern Parking Windows service `ModernParking` (Automatic). It survives logoff. It does not survive a deploy that deletes its folder.
- Uptime check on GitHub-hosted runners. Emails `max@amarketology.com` and `joel@modernparking.com` if `modernparking.com` is down.

## Work order

Ship one step, test it on Modern Parking, then start the next. Do not batch these into one deploy.

### Step 1 — List controls on one page

Pick homepage FAQs or project sectors. Not every page.

NodeLx:

- Accept array ops on the content write: `add`, `remove`, `reorder`.
- Validate the item shape before commit. Reject unknown keys and `__proto__`, `constructor`, `prototype`.
- Keep scalar edits working. Do not replace the current mutation format until the new one is proven.

Client:

- Add, delete-with-confirm, move up, move down on that one list.
- Empty required fields block save.
- Admin bar states: local only, saving, saved to Git and revalidated, error, discarded.

Test: add an FAQ, reorder it, delete it, refresh in a private window, confirm `content/home.json` matches.

### Step 2 — Stop deploys from taking the site down

Modern Parking only.

- Build in a staging directory.
- Swap the built app into the service directory, or point the service at a new folder and restart.
- Never `actions/checkout` into the folder `ModernParking` is running from.

Test: push a one-line content change and confirm `https://modernparking.com` stays 200 during the run.

### Step 3 — Serialize Git writes

NodeLx `gitSync.js`.

- One in-flight write per repo.
- On SHA mismatch, re-read the file SHA and retry once.
- Speed optimize-repo must use the same lock.

Test: save a page while an image optimize commit is running. One should wait. Neither should 409.

### Step 4 — Cover the dead-zone pages

Modern Parking, one page per push: `/services`, then `/careers`, then `/faq`, then the About story text.

Each page gets `content/page-<name>.json`, a registry entry, and `data-editable` on text the client should change. Layout, nav, phone, and brand colors stay in code.

### Step 5 — Image delivery

- Homepage slideshow through `next/image`, with the slide list still editable.
- Require alt text on newly uploaded images.
- Run the existing Speed audit on `modernparking-website` outside a deploy window. Optimize only after the audit output is reviewed.
- Do not build a second optimizer. `imageOptimizer.js` and `/admin/speed` already exist.

### Step 6 — Drafts, only after 1–5

A draft file or draft commit is the Sanity-like publishing gate. It is not the first step. Until list edits and deploys are safe, a draft system just adds a second copy to get wrong.

When built: draft is local or a non-live JSON path. Publish is the only write to the live `content/*.json`. Discard drops the draft. The bar must say which one the user is looking at.

## Rule for every new client site

If the client should change it without a developer, it gets a JSON key and a `data-editable` id. If changing it could break layout or branding, it stays in code.

Id format stays `page::path` for page files and dot paths for `home.json`.

## Out of scope

- Drag-and-drop page building.
- A Sanity-style studio that replaces the live-site editor.
- Rewriting email-campaign drafts. That system is separate and already has revisions.
