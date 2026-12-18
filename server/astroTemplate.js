/**
 * Astro + NodeLKX Starter Template Generator
 *
 * Produces a complete, runnable Astro 5 + React Islands (@astrojs/react)
 * repository pre-wired to NodeLKX:
 *   - content/home.json & content/site.json (framework-agnostic JSON layer)
 *   - src/lib/cms.ts (GitHub live fetch + local disk fallback)
 *   - src/components/NodelxEditor.tsx (React island inline editor + AdminBar)
 *   - src/pages/api/admin/* & src/pages/api/revalidate.ts (Astro endpoints)
 *   - src/layouts/Layout.astro, src/pages/index.astro, src/pages/admin/login.astro
 */

function sanitizeSlug(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const ACCENT_PRESETS = {
  indigo: '#4f46e5',
  emerald: '#059669',
  rose: '#be123c',
  slate: '#0f172a',
  amber: '#d97706',
};

/**
 * Generate all files for a new Astro + NodeLKX repository.
 * @param {object} opts
 * @param {string} opts.siteId         - NodeLKX site id (e.g. "my-astro-site")
 * @param {string} opts.siteName       - Human display name (e.g. "Acme Studio")
 * @param {string} [opts.subtitle]     - Tagline / subtitle
 * @param {string} opts.owner          - GitHub owner or org
 * @param {string} opts.repo           - GitHub repository name
 * @param {string} [opts.branch]       - Git branch (default: "main")
 * @param {string} [opts.outputMode]   - "server" (SSR, default) | "static" (SSG)
 * @param {string} [opts.accent]       - Accent preset key or hex color
 * @param {string} [opts.nodelxUrl]    - NodeLKX backend URL
 * @param {object} [opts.capabilities] - Enabled NodeLKX capability flags
 * @returns {Record<string, string>} map of repo-relative path -> file contents
 */
function generateAstroSiteFiles(opts) {
  const siteId = sanitizeSlug(opts.siteId || opts.repo || 'astro-site');
  const siteName = (opts.siteName || siteId).trim();
  const subtitle = (opts.subtitle || 'A fast, modular Astro site powered by NodeLKX.').trim();
  const owner = String(opts.owner || '').trim();
  const repo = String(opts.repo || siteId).trim();
  const branch = String(opts.branch || 'main').trim() || 'main';
  const outputMode = opts.outputMode === 'static' ? 'static' : 'server';
  const accentColor = ACCENT_PRESETS[opts.accent] || (
    /^#[0-9a-fA-F]{6}$/.test(opts.accent || '') ? opts.accent : ACCENT_PRESETS.indigo
  );
  const nodelxUrl = String(opts.nodelxUrl || 'https://nodelx-production.up.railway.app').replace(/\/$/, '');

  const pkg = {
    name: sanitizeSlug(repo) || 'nodelkx-astro-site',
    type: 'module',
    version: '0.1.0',
    scripts: {
      dev: 'astro dev',
      build: 'astro build',
      preview: 'astro preview',
    },
    dependencies: {
      '@astrojs/node': '^9.0.0',
      '@astrojs/react': '^4.0.0',
      astro: '^5.1.0',
      react: '^19.0.0',
      'react-dom': '^19.0.0',
    },
    devDependencies: {
      '@types/react': '^19.0.0',
      '@types/react-dom': '^19.0.0',
      typescript: '^5.7.0',
    },
  };

  const astroConfig = outputMode === 'server'
    ? `import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
});
`
    : `import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  output: 'static',
  integrations: [react()],
});
`;

  const tsconfig = {
    extends: 'astro/tsconfigs/strict',
    compilerOptions: {
      jsx: 'react-jsx',
      jsxImportSource: 'react',
    },
  };

  const homeJson = {
    hero: {
      badge: 'Austin-Web LKX · Node List of Keys',
      title: siteName,
      subtitle,
      primaryCta: 'Explore the Builder',
      primaryCtaHref: '#features',
      secondaryCta: 'Live Inline Editor',
      secondaryCtaHref: '/admin/login',
    },
    features: [
      {
        title: 'List of Keys Architecture',
        description: 'Every editable region maps cleanly to a JSON key in your GitHub repo. Turn modules on or off per client — text, images, blog, theme, menu, and speed.',
      },
      {
        title: 'Built for Next.js & Astro',
        description: 'Zero-bloat Astro HTML by default with a lightweight React-island inline editor, powered by the exact same Git-backed engine as our Next.js sites.',
      },
      {
        title: 'Git-Backed & Portable',
        description: 'No proprietary builder lock-in. Every client edit commits cleanly to content/*.json in GitHub with full version history and instant live updates.',
      },
    ],
    howItWorks: {
      heading: 'How Austin-Web LKX works',
      steps: [
        {
          step: '01',
          title: 'Drop in your List of Keys',
          description: 'Tag any heading, paragraph, or image with data-editable="key.path" and back it with clean JSON in content/.',
        },
        {
          step: '02',
          title: 'Edit live in context',
          description: 'Clients sign in at /admin/login, toggle Edit Mode on the floating Austin-Web LKX bar, and revise copy or swap images directly on the page.',
        },
        {
          step: '03',
          title: 'Commit & go live in seconds',
          description: 'Saves commit straight to GitHub via scoped PATs and revalidate automatically — soon installable as a single npm package.',
        },
      ],
    },
    cta: {
      heading: `Build faster client sites with ${siteName}`,
      body: 'Sign in to the live inline editor right on this page to see Austin-Web LKX in action.',
      buttonText: 'Try Inline Editor',
      buttonHref: '/admin/login',
    },
  };

  const siteJson = {
    brandName: siteName,
    tagline: subtitle,
    theme: {
      accent: accentColor,
      background: '#ffffff',
      text: '#0f172a',
      muted: '#475569',
    },
    nav: [
      { label: 'Features', href: '#features' },
      { label: 'How It Works', href: '#how-it-works' },
      { label: 'Admin', href: '/admin/login' },
    ],
    footerText: `© ${new Date().getFullYear()} ${siteName}. Managed with NodeLKX.`,
  };

  const envExample = `# NodeLKX Backend Connection
NODELX_URL=${nodelxUrl}
NODELX_SITE_ID=${siteId}
NODELX_API_KEY=REPLACE_WITH_YOUR_NODELX_API_KEY

# GitHub Repository (used by src/lib/cms.ts to fetch live content)
GITHUB_OWNER=${owner}
GITHUB_REPO=${repo}
GITHUB_BRANCH=${branch}
# Required if this repository is private:
GITHUB_TOKEN=

# Client Inline Editor Auth (/admin/login)
ADMIN_PASSWORD=changeme
ADMIN_SECRET=REPLACE_WITH_RANDOM_32_CHAR_SECRET

# Revalidation webhook secret (matches NodeLKX REVALIDATION_SECRET)
REVALIDATION_SECRET=
`;

  const gitignore = `dist/
.astro/
node_modules/
.env
.env.local
.DS_Store
`;

  const cmsTs = `import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Read a JSON content file from GitHub (so edits committed by NodeLKX appear
 * immediately in SSR) and fall back to the local content/ directory on disk.
 */
export async function getContent<T = Record<string, unknown>>(page: string): Promise<T> {
  const safePage = page.replace(/[^a-zA-Z0-9_-]/g, '');
  const owner = import.meta.env.GITHUB_OWNER || process.env.GITHUB_OWNER;
  const repo = import.meta.env.GITHUB_REPO || process.env.GITHUB_REPO;
  const branch = import.meta.env.GITHUB_BRANCH || process.env.GITHUB_BRANCH || '${branch}';
  const token = import.meta.env.GITHUB_TOKEN || process.env.GITHUB_TOKEN;

  if (owner && repo) {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github.raw+json',
        'User-Agent': 'nodelkx-astro-client',
      };
      if (token) headers.Authorization = \`Bearer \${token}\`;

      const apiUrl = \`https://api.github.com/repos/\${owner}/\${repo}/contents/content/\${safePage}.json?ref=\${encodeURIComponent(branch)}\`;
      const res = await fetch(apiUrl, { headers, cache: 'no-store' });
      if (res.ok) {
        return (await res.json()) as T;
      }
    } catch {
      // Fall through to local content/<page>.json
    }
  }

  const localPath = path.resolve(process.cwd(), 'content', \`\${safePage}.json\`);
  const raw = await fs.readFile(localPath, 'utf-8');
  return JSON.parse(raw) as T;
}
`;

  const apiSessionTs = `import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const secret = import.meta.env.ADMIN_SECRET || process.env.ADMIN_SECRET || 'dev-secret';
  const session = cookies.get('nodelx_admin_session')?.value;
  return new Response(
    JSON.stringify({ authenticated: Boolean(session && session === secret) }),
    { headers: { 'Content-Type': 'application/json' } },
  );
};
`;

  const apiLoginTs = `import type { APIRoute } from 'astro';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  const body = await request.json().catch(() => ({}));
  const expected = import.meta.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || 'changeme';
  const secret = import.meta.env.ADMIN_SECRET || process.env.ADMIN_SECRET || 'dev-secret';

  if (!body?.password || body.password !== expected) {
    return new Response(JSON.stringify({ error: 'Invalid password' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  cookies.set('nodelx_admin_session', secret, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: import.meta.env.PROD,
    maxAge: 60 * 60 * 24,
  });

  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
`;

  const apiLogoutTs = `import type { APIRoute } from 'astro';

export const prerender = false;

export const POST: APIRoute = async ({ cookies }) => {
  cookies.delete('nodelx_admin_session', { path: '/' });
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
`;

  const apiSaveTs = `import type { APIRoute } from 'astro';
import { getContent } from '../../../lib/cms';

export const prerender = false;

function setByPath(target: Record<string, any>, dotPath: string, value: string) {
  const parts = dotPath.split('.').filter(Boolean);
  let cur: any = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
    const nextKey = parts[i + 1];
    if (cur[key] === undefined || cur[key] === null) {
      cur[key] = /^\\d+$/.test(nextKey) ? [] : {};
    }
    cur = cur[key];
  }
  const last = parts[parts.length - 1];
  if (!last || last === '__proto__' || last === 'constructor' || last === 'prototype') return;
  cur[last] = value;
}

export const POST: APIRoute = async ({ request, cookies }) => {
  const secret = import.meta.env.ADMIN_SECRET || process.env.ADMIN_SECRET || 'dev-secret';
  if (cookies.get('nodelx_admin_session')?.value !== secret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const nodelxUrl = (import.meta.env.NODELX_URL || process.env.NODELX_URL || '').replace(/\\/$/, '');
  const siteId = import.meta.env.NODELX_SITE_ID || process.env.NODELX_SITE_ID || '${siteId}';
  const apiKey = import.meta.env.NODELX_API_KEY || process.env.NODELX_API_KEY;

  if (!nodelxUrl || !apiKey) {
    return new Response(
      JSON.stringify({ error: 'NODELX_URL and NODELX_API_KEY must be configured in .env' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const body = await request.json().catch(() => ({}));
  const page = String(body.page || 'home').replace(/[^a-zA-Z0-9_-]/g, '');
  const changes: Record<string, string> = body.changes || {};

  const current = await getContent<Record<string, any>>(page);
  const updated = structuredClone(current);
  for (const [dotPath, value] of Object.entries(changes)) {
    setByPath(updated, dotPath, String(value));
  }

  const upstream = await fetch(\`\${nodelxUrl}/api/sites/\${encodeURIComponent(siteId)}/content/\${encodeURIComponent(page)}\`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: \`Bearer \${apiKey}\`,
    },
    body: JSON.stringify({
      content: updated,
      authorEmail: body.authorEmail || 'astro-client@nodelkx.local',
      revalidatePaths: ['/'],
    }),
  });

  const data = await upstream.json().catch(() => ({}));
  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { 'Content-Type': 'application/json' },
  });
};
`;

  const apiRevalidateTs = `import type { APIRoute } from 'astro';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const expected = import.meta.env.REVALIDATION_SECRET || process.env.REVALIDATION_SECRET;
  const provided = request.headers.get('x-revalidation-secret');
  if (expected && provided !== expected) {
    return new Response(JSON.stringify({ error: 'Invalid secret' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify({ ok: true, revalidated: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
`;

  const editorIslandTsx = `import React, { useEffect, useState } from 'react';

export default function NodelxEditor({ page = 'home' }: { page?: string }) {
  const [authed, setAuthed] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/session')
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated) setAuthed(true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-editable]'));
    const listeners: Array<() => void> = [];

    nodes.forEach((el) => {
      const key = el.getAttribute('data-editable');
      if (!key) return;

      if (editMode) {
        el.contentEditable = 'true';
        el.style.outline = '1.5px dashed rgba(79, 70, 229, 0.55)';
        el.style.outlineOffset = '4px';
        el.style.borderRadius = '4px';

        const onInput = () => {
          setChanges((prev) => ({ ...prev, [key]: el.innerText }));
        };
        el.addEventListener('input', onInput);
        listeners.push(() => el.removeEventListener('input', onInput));
      } else {
        el.contentEditable = 'false';
        el.style.outline = '';
        el.style.outlineOffset = '';
      }
    });

    return () => {
      listeners.forEach((off) => off());
    };
  }, [editMode]);

  if (!authed) return null;

  const pendingCount = Object.keys(changes).length;

  const handleSave = async () => {
    if (pendingCount === 0) return;
    setSaving(true);
    setStatus('Saving to GitHub…');
    try {
      const res = await fetch('/api/admin/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page, changes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setChanges({});
      setStatus('Saved & committed!');
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setStatus(\`Error: \${err.message}\`);
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setChanges({});
    window.location.reload();
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setAuthed(false);
    setEditMode(false);
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '20px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 16px',
        borderRadius: '999px',
        background: '#0f172a',
        color: '#f8fafc',
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.28)',
      }}
    >
      <strong style={{ letterSpacing: '0.08em', fontSize: '11px', color: '#a5b4fc' }}>NODELKX</strong>
      <button
        type="button"
        onClick={() => setEditMode((v) => !v)}
        style={{
          padding: '6px 12px',
          borderRadius: '999px',
          border: 'none',
          cursor: 'pointer',
          fontWeight: 600,
          background: editMode ? '#4f46e5' : '#1e293b',
          color: '#fff',
        }}
      >
        {editMode ? 'Editing ON' : 'Edit Page'}
      </button>
      {pendingCount > 0 && (
        <>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            style={{
              padding: '6px 12px',
              borderRadius: '999px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              background: '#10b981',
              color: '#022c22',
            }}
          >
            {saving ? 'Saving…' : \`Save (\${pendingCount})\`}
          </button>
          <button
            type="button"
            onClick={handleDiscard}
            style={{
              padding: '6px 10px',
              borderRadius: '999px',
              border: '1px solid #334155',
              background: 'transparent',
              color: '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            Discard
          </button>
        </>
      )}
      {status && <span style={{ color: '#cbd5e1', fontSize: '12px' }}>{status}</span>}
      <button
        type="button"
        onClick={handleLogout}
        style={{
          padding: '6px 10px',
          borderRadius: '999px',
          border: 'none',
          background: 'transparent',
          color: '#94a3b8',
          cursor: 'pointer',
        }}
      >
        Sign out
      </button>
    </div>
  );
}
`;

  const layoutAstro = `---
import NodelxEditor from '../components/NodelxEditor';

interface Props {
  title: string;
  site: {
    brandName: string;
    tagline?: string;
    theme?: { accent?: string; background?: string; text?: string; muted?: string };
    nav?: Array<{ label: string; href: string }>;
    footerText?: string;
  };
  page?: string;
}

const { title, site, page = 'home' } = Astro.props;
const accent = site.theme?.accent || '${accentColor}';
const bg = site.theme?.background || '#ffffff';
const text = site.theme?.text || '#0f172a';
const muted = site.theme?.muted || '#475569';
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{title}</title>
    <style define:vars={{ accent, bg, text, muted }}>
      :root {
        --accent: var(--accent);
        --bg: var(--bg);
        --text: var(--text);
        --muted: var(--muted);
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif;
        background: var(--bg);
        color: var(--text);
        line-height: 1.6;
        -webkit-font-smoothing: antialiased;
      }
      a { color: inherit; text-decoration: none; }
      .container { max-width: 1040px; margin: 0 auto; padding: 0 24px; }
      header {
        border-bottom: 1px solid #e2e8f0;
        position: sticky;
        top: 0;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(8px);
        z-index: 20;
      }
      .nav-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 68px;
      }
      .brand { font-weight: 700; font-size: 18px; letter-spacing: -0.02em; }
      .nav-links { display: flex; gap: 24px; font-size: 14px; color: var(--muted); }
      .nav-links a:hover { color: var(--accent); }
      footer {
        border-top: 1px solid #e2e8f0;
        padding: 36px 0;
        margin-top: 96px;
        color: var(--muted);
        font-size: 14px;
      }
    </style>
  </head>
  <body>
    <header>
      <div class="container nav-inner">
        <a href="/" class="brand">{site.brandName}</a>
        <nav class="nav-links">
          {(site.nav || []).map((item) => (
            <a href={item.href}>{item.label}</a>
          ))}
        </nav>
      </div>
    </header>
    <main>
      <slot />
    </main>
    <footer>
      <div class="container">
        {site.footerText}
      </div>
    </footer>
    <NodelxEditor client:load page={page} />
  </body>
</html>
`;

  const indexAstro = `---
import Layout from '../layouts/Layout.astro';
import { getContent } from '../lib/cms';

const home = await getContent<any>('home');
const site = await getContent<any>('site');
---
<Layout title={site.brandName} site={site} page="home">
  <section class="hero container">
    <span class="badge" data-editable="hero.badge">{home.hero.badge}</span>
    <h1 data-editable="hero.title">{home.hero.title}</h1>
    <p class="subtitle" data-editable="hero.subtitle">{home.hero.subtitle}</p>
    <div class="actions">
      <a class="btn-primary" href={home.hero.primaryCtaHref} data-editable="hero.primaryCta">
        {home.hero.primaryCta}
      </a>
      <a class="btn-secondary" href={home.hero.secondaryCtaHref} data-editable="hero.secondaryCta">
        {home.hero.secondaryCta}
      </a>
    </div>
  </section>

  <section id="features" class="section container">
    <div class="grid-3">
      {(home.features || []).map((f: any, idx: number) => (
        <article class="card">
          <h3 data-editable={\`features.\${idx}.title\`}>{f.title}</h3>
          <p data-editable={\`features.\${idx}.description\`}>{f.description}</p>
        </article>
      ))}
    </div>
  </section>

  <section id="how-it-works" class="section container">
    <h2 data-editable="howItWorks.heading">{home.howItWorks.heading}</h2>
    <div class="grid-3">
      {(home.howItWorks?.steps || []).map((s: any, idx: number) => (
        <article class="step">
          <span class="step-num">{s.step}</span>
          <h3 data-editable={\`howItWorks.steps.\${idx}.title\`}>{s.title}</h3>
          <p data-editable={\`howItWorks.steps.\${idx}.description\`}>{s.description}</p>
        </article>
      ))}
    </div>
  </section>

  <section class="cta container">
    <h2 data-editable="cta.heading">{home.cta.heading}</h2>
    <p data-editable="cta.body">{home.cta.body}</p>
    <a class="btn-primary" href={home.cta.buttonHref} data-editable="cta.buttonText">
      {home.cta.buttonText}
    </a>
  </section>
</Layout>

<style>
  .hero { padding: 88px 24px 56px; text-align: center; }
  .badge {
    display: inline-block;
    padding: 6px 14px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    background: #f1f5f9;
    color: var(--accent);
    margin-bottom: 20px;
  }
  .hero h1 {
    font-size: clamp(2.25rem, 5vw, 3.75rem);
    line-height: 1.08;
    letter-spacing: -0.03em;
    margin: 0 auto 20px;
    max-width: 760px;
  }
  .subtitle {
    font-size: 18px;
    color: var(--muted);
    max-width: 600px;
    margin: 0 auto 32px;
  }
  .actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
  .btn-primary {
    display: inline-block;
    padding: 12px 22px;
    border-radius: 8px;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    font-size: 15px;
  }
  .btn-secondary {
    display: inline-block;
    padding: 12px 22px;
    border-radius: 8px;
    border: 1px solid #cbd5e1;
    color: var(--text);
    font-weight: 600;
    font-size: 15px;
  }
  .section { padding: 48px 24px; }
  .section h2 { font-size: 28px; letter-spacing: -0.02em; margin-bottom: 28px; }
  .grid-3 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 24px;
  }
  .card, .step {
    padding: 24px;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    background: #fff;
  }
  .card h3, .step h3 { margin: 0 0 8px; font-size: 17px; }
  .card p, .step p { margin: 0; color: var(--muted); font-size: 15px; }
  .step-num {
    display: inline-block;
    font-size: 12px;
    font-weight: 700;
    color: var(--accent);
    margin-bottom: 10px;
  }
  .cta {
    margin-top: 56px;
    padding: 56px 32px;
    border-radius: 16px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    text-align: center;
  }
  .cta h2 { margin: 0 0 12px; font-size: 28px; }
  .cta p { margin: 0 auto 24px; max-width: 520px; color: var(--muted); }
</style>
`;

  const loginAstro = `---
import Layout from '../../layouts/Layout.astro';
import { getContent } from '../../lib/cms';

const site = await getContent<any>('site');
---
<Layout title={\`Sign in · \${site.brandName}\`} site={site}>
  <section class="login-wrap">
    <form id="login-form" class="login-box">
      <h1>Inline Editor Sign In</h1>
      <p>Enter your site admin password to edit text directly on {site.brandName}.</p>
      <div id="login-err" class="err" style="display:none;"></div>
      <label for="pw">Password</label>
      <input id="pw" type="password" required placeholder="••••••••" />
      <button type="submit">Sign in</button>
    </form>
  </section>
</Layout>

<script>
  const form = document.getElementById('login-form') as HTMLFormElement | null;
  const errEl = document.getElementById('login-err') as HTMLDivElement | null;
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errEl) errEl.style.display = 'none';
    const password = (document.getElementById('pw') as HTMLInputElement).value;
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      window.location.href = '/';
    } else {
      const data = await res.json().catch(() => ({}));
      if (errEl) {
        errEl.textContent = data.error || 'Invalid password';
        errEl.style.display = 'block';
      }
    }
  });
</script>

<style>
  .login-wrap { max-width: 420px; margin: 96px auto; padding: 0 24px; }
  .login-box {
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 32px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  h1 { margin: 0; font-size: 22px; }
  p { margin: 0 0 8px; color: var(--muted); font-size: 14px; }
  label { font-size: 13px; font-weight: 600; }
  input {
    padding: 10px 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 15px;
  }
  button {
    margin-top: 8px;
    padding: 11px 16px;
    border: none;
    border-radius: 8px;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    cursor: pointer;
  }
  .err {
    padding: 10px 12px;
    border-radius: 8px;
    background: #fef2f2;
    color: #b91c1c;
    font-size: 13px;
  }
</style>
`;

  const readme = `# ${siteName}

Scaffolded with **NodeLKX** — a modular, Git-backed Astro site.

- **Repository:** \`${owner}/${repo}\`
- **NodeLKX Site ID:** \`${siteId}\`
- **Output Mode:** \`${outputMode}\`

## Local Development

\`\`\`bash
cp .env.example .env
npm install
npm run dev
\`\`\`

Open \`http://localhost:4321\` to view the site, or \`http://localhost:4321/admin/login\` to use the inline **NODELKX** editor.

## How Content Editing Works

1. Editable content lives in \`content/home.json\` and \`content/site.json\`.
2. Elements marked with \`data-editable="..."\` become inline-editable via the \`NodelxEditor\` React island.
3. Saving sends edits to \`PUT ${nodelxUrl}/api/sites/${siteId}/content/home\`, which commits straight back to this GitHub repo.
`;

  return {
    'package.json': JSON.stringify(pkg, null, 2) + '\n',
    'astro.config.mjs': astroConfig,
    'tsconfig.json': JSON.stringify(tsconfig, null, 2) + '\n',
    '.gitignore': gitignore,
    '.env.example': envExample,
    'README.md': readme,
    'content/home.json': JSON.stringify(homeJson, null, 2) + '\n',
    'content/site.json': JSON.stringify(siteJson, null, 2) + '\n',
    'src/lib/cms.ts': cmsTs,
    'src/components/NodelxEditor.tsx': editorIslandTsx,
    'src/layouts/Layout.astro': layoutAstro,
    'src/pages/index.astro': indexAstro,
    'src/pages/admin/login.astro': loginAstro,
    'src/pages/api/admin/session.ts': apiSessionTs,
    'src/pages/api/admin/login.ts': apiLoginTs,
    'src/pages/api/admin/logout.ts': apiLogoutTs,
    'src/pages/api/admin/save.ts': apiSaveTs,
    'src/pages/api/revalidate.ts': apiRevalidateTs,
  };
}

module.exports = {
  generateAstroSiteFiles,
  sanitizeSlug,
  ACCENT_PRESETS,
};
