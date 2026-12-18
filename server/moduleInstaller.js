const { updateSite } = require('./sites');

/**
 * Framework-aware NodeLKX module file templates.
 * Only creates MISSING files — never overwrites existing client code.
 */
function getModuleFiles(moduleKey, { site, framework, existingPaths = [] }) {
  const isAstro = String(framework || site.framework || '').toLowerCase() === 'astro';
  const has = (re) => existingPaths.some((p) => re.test(p));
  const usesSrcDir = has(/^src\/(app|pages|components|lib)\//i);
  const base = isAstro ? 'src' : (usesSrcDir ? 'src' : '');
  const join = (...parts) => parts.filter(Boolean).join('/');
  const siteId = site.id;
  const siteName = site.name || siteId;

  const files = {};
  const sitePatch = {};

  if (moduleKey === 'text') {
    if (!has(/^content\/home\.json$/i)) {
      files['content/home.json'] = JSON.stringify({
        hero: {
          title: siteName,
          subtitle: site.subtitle || 'Managed with NodeLKX.',
        },
      }, null, 2) + '\n';
    }
    if (!has(/lib\/cms\.(ts|js)$/i)) {
      files[join(base, 'lib/cms.ts')] = `import fs from 'node:fs/promises';
import path from 'node:path';

export async function getContent<T = Record<string, any>>(page: string): Promise<T> {
  const safe = page.replace(/[^a-zA-Z0-9_-]/g, '');
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || '${site.branch || 'main'}';
  const token = process.env.GITHUB_TOKEN;

  if (owner && repo) {
    try {
      const headers: Record<string, string> = { Accept: 'application/vnd.github.raw+json' };
      if (token) headers.Authorization = \`Bearer \${token}\`;
      const res = await fetch(
        \`https://api.github.com/repos/\${owner}/\${repo}/contents/content/\${safe}.json?ref=\${branch}\`,
        { headers, cache: 'no-store' },
      );
      if (res.ok) return (await res.json()) as T;
    } catch {}
  }

  const raw = await fs.readFile(path.resolve(process.cwd(), 'content', \`\${safe}.json\`), 'utf-8');
  return JSON.parse(raw) as T;
}
`;
    }
    if (!has(/api\/admin\/save/i)) {
      if (isAstro) {
        files['src/pages/api/admin/save.ts'] = `import type { APIRoute } from 'astro';
export const prerender = false;
export const POST: APIRoute = async ({ request }) => {
  const { page = 'home', content } = await request.json();
  const url = (process.env.NODELX_URL || '').replace(/\\/$/, '');
  const key = process.env.NODELX_API_KEY || '';
  const res = await fetch(\`\${url}/api/sites/${siteId}/content/\${page}\`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${key}\` },
    body: JSON.stringify({ content, revalidatePaths: ['/'] }),
  });
  return new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json' } });
};
`;
      } else {
        files[join(base, 'app/api/admin/save/route.ts')] = `import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const { page = 'home', content } = await req.json();
  const url = (process.env.NODELX_URL || '').replace(/\\/$/, '');
  const key = process.env.NODELX_API_KEY || '';
  const upstream = await fetch(\`\${url}/api/sites/${siteId}/content/\${page}\`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${key}\` },
    body: JSON.stringify({ content, revalidatePaths: ['/'] }),
  });
  const data = await upstream.json().catch(() => ({}));
  return NextResponse.json(data, { status: upstream.status });
}
`;
      }
    }
    if (!has(/api\/revalidate/i)) {
      if (isAstro) {
        files['src/pages/api/revalidate.ts'] = `import type { APIRoute } from 'astro';
export const prerender = false;
export const POST: APIRoute = async () => new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
`;
      } else {
        files[join(base, 'app/api/revalidate/route.ts')] = `import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const expected = process.env.REVALIDATION_SECRET;
  if (expected && req.headers.get('x-revalidation-secret') !== expected) {
    return NextResponse.json({ error: 'Invalid secret' }, { status: 401 });
  }
  const { paths = ['/'] } = await req.json().catch(() => ({}));
  for (const p of paths) revalidatePath(p);
  return NextResponse.json({ ok: true, revalidated: paths });
}
`;
      }
    }
    if (!has(/NodelxBridge|NodelxEditor/i)) {
      files[join(base, 'components/NodelxBridge.tsx')] = `'use client';
import React from 'react';

/** NodeLKX inline text editing bridge — mount in your root layout. */
export default function NodelxBridge() {
  return null;
}
`;
    }
    if (!has(/AdminBar|NodelxEditor/i)) {
      files[join(base, 'components/AdminBar.tsx')] = `'use client';
import React from 'react';

/** NodeLKX floating AdminBar — mount in your root layout. */
export default function AdminBar() {
  return null;
}
`;
    }
    sitePatch.capabilities = { ...(site.capabilities || {}), text: true };
  } else if (moduleKey === 'imageEditing') {
    if (!has(/ImageSwapModal/i)) {
      files[join(base, 'components/ImageSwapModal.tsx')] = `'use client';
import React from 'react';

export interface ImageSwapModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
}

export default function ImageSwapModal({ open, onClose }: ImageSwapModalProps) {
  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9999, display: 'grid', placeItems: 'center' }}>
      <div style={{ background: '#fff', padding: 24, borderRadius: 12, maxWidth: 480, width: '90%' }}>
        <h3>Swap Image (NodeLKX)</h3>
        <p>Upload or choose an image from /api/admin/upload.</p>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
`;
    }
    if (!has(/api\/admin\/(upload|images)/i)) {
      if (isAstro) {
        files['src/pages/api/admin/upload.ts'] = `import type { APIRoute } from 'astro';
export const prerender = false;
export const POST: APIRoute = async ({ request }) => {
  const body = await request.json();
  const url = (process.env.NODELX_URL || '').replace(/\\/$/, '');
  const key = process.env.NODELX_API_KEY || '';
  const res = await fetch(\`\${url}/api/media/upload\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${key}\` },
    body: JSON.stringify({ ...body, siteId: '${siteId}' }),
  });
  return new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json' } });
};
`;
      } else {
        files[join(base, 'app/api/admin/upload/route.ts')] = `import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const body = await req.json();
  const url = (process.env.NODELX_URL || '').replace(/\\/$/, '');
  const key = process.env.NODELX_API_KEY || '';
  const upstream = await fetch(\`\${url}/api/media/upload\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${key}\` },
    body: JSON.stringify({ ...body, siteId: '${siteId}' }),
  });
  const data = await upstream.json().catch(() => ({}));
  return NextResponse.json(data, { status: upstream.status });
}
`;
      }
    }
    sitePatch.capabilities = { ...(site.capabilities || {}), imageEditing: true };
  } else if (moduleKey === 'blog') {
    if (!has(/^content\/blog\.json$/i)) {
      files['content/blog.json'] = JSON.stringify({
        posts: [
          {
            slug: 'welcome',
            title: `Welcome to ${siteName}`,
            date: new Date().toISOString().slice(0, 10),
            excerpt: 'First post managed through NodeLKX.',
            body: 'Edit or add posts from /admin/blog.',
          },
        ],
      }, null, 2) + '\n';
    }
    if (!has(/admin\/blog|blog-editor/i)) {
      if (isAstro) {
        files['src/pages/admin/blog.astro'] = `---
import { getContent } from '../../lib/cms';
const blog = await getContent<any>('blog').catch(() => ({ posts: [] }));
---
<html><body><h1>${siteName} — Blog Editor (NodeLKX)</h1><p>Posts: {(blog.posts || []).length}</p></body></html>
`;
      } else {
        files[join(base, 'app/admin/blog/page.tsx')] = `export default function AdminBlogPage() {
  return (
    <main style={{ padding: 32, fontFamily: 'system-ui' }}>
      <h1>${siteName} — Blog Editor</h1>
      <p>Connected to content/blog.json via NodeLKX.</p>
    </main>
  );
}
`;
      }
    }
    sitePatch.capabilities = { ...(site.capabilities || {}), blog: true };
  } else if (moduleKey === 'theme') {
    if (!has(/^content\/(site|theme)\.json$/i)) {
      files['content/site.json'] = JSON.stringify({
        brandName: siteName,
        theme: { accent: '#4f46e5', background: '#ffffff', text: '#0f172a', font: 'Inter' },
        nav: [{ label: 'Home', href: '/' }],
      }, null, 2) + '\n';
    }
    if (!has(/theme.*(editor|panel|modal)|admin\/theme/i)) {
      files[join(base, isAstro ? 'pages/admin/theme.astro' : 'app/admin/theme/page.tsx')] = isAstro
        ? `---
---
<html><body><h1>${siteName} — Theme Editor (NodeLKX)</h1></body></html>
`
        : `export default function AdminThemePage() {
  return <main style={{ padding: 32 }}><h1>${siteName} — Theme Editor</h1></main>;
}
`;
    }
    sitePatch.capabilities = { ...(site.capabilities || {}), theme: true };
  } else if (moduleKey === 'menu') {
    if (!has(/^content\/(site|theme)\.json$/i)) {
      files['content/site.json'] = JSON.stringify({
        brandName: siteName,
        theme: { accent: '#4f46e5', background: '#ffffff', text: '#0f172a', font: 'Inter' },
        nav: [{ label: 'Home', href: '/' }],
      }, null, 2) + '\n';
    }
    if (!has(/(menu|nav).*(editor|panel|modal)|admin\/(menu|nav)/i)) {
      files[join(base, isAstro ? 'pages/admin/menu.astro' : 'app/admin/menu/page.tsx')] = isAstro
        ? `---
---
<html><body><h1>${siteName} — Menu Editor (NodeLKX)</h1></body></html>
`
        : `export default function AdminMenuPage() {
  return <main style={{ padding: 32 }}><h1>${siteName} — Menu Editor</h1></main>;
}
`;
    }
    sitePatch.capabilities = { ...(site.capabilities || {}), menu: true };
  } else if (moduleKey === 'speed') {
    sitePatch.capabilities = { ...(site.capabilities || {}), speed: true };
    sitePatch.speed = {
      enabled: true,
      maxWidth: site.speed?.maxWidth || 2400,
      quality: site.speed?.quality || 82,
      format: site.speed?.format || 'original',
    };
  } else {
    throw new Error(`Unknown module: ${moduleKey}`);
  }

  return { files, sitePatch };
}

/**
 * Install a NodeLKX module into a site's GitHub repo (using its validated PAT)
 * and update content/sites.json.
 */
async function installModuleForSite({ site, moduleKey, gitSync, authorEmail, updateSiteFn = updateSite }) {
  if (!site) throw Object.assign(new Error('Site not found'), { status: 404 });

  // Speed module only updates NodeLKX site config (no repo commit required)
  if (moduleKey === 'speed') {
    const { sitePatch } = getModuleFiles('speed', { site, framework: site.framework, existingPaths: [] });
    const updated = updateSiteFn(site.id, sitePatch);
    return { ok: true, module: moduleKey, committedFiles: [], site: updated };
  }

  if (!site.repo || !/^[^/]+\/[^/]+$/.test(site.repo)) {
    throw Object.assign(new Error('This site does not have a GitHub repository connected yet.'), { status: 400 });
  }

  if (site.blockMainCommits) {
    throw Object.assign(
      new Error('Commits to main are blocked on this site (client-managed server). Install on staging instead.'),
      { status: 409 },
    );
  }

  // 1. Validate PAT first
  const verify = await gitSync.verifyRepo(site);
  if (!verify.ok) {
    throw Object.assign(
      new Error(`Invalid or missing PAT for ${site.repo}: ${verify.error || 'access denied'}`),
      { status: 401 },
    );
  }

  // 2. Scan existing repo tree so we never overwrite existing files
  const client = gitSync.clientFor(site);
  const target = gitSync.resolveTarget(site);
  const { data: ref } = await client.git.getRef({
    owner: target.owner,
    repo: target.repo,
    ref: `heads/${target.branch}`,
  });
  const { data: tree } = await client.git.getTree({
    owner: target.owner,
    repo: target.repo,
    tree_sha: ref.object.sha,
    recursive: '1',
  });
  const existingPaths = (tree.tree || []).map((t) => t.path);
  const framework = existingPaths.some((p) => /astro\.config\./i.test(p))
    ? 'Astro'
    : existingPaths.some((p) => /next\.config\./i.test(p))
      ? 'Next.js'
      : (site.framework || 'Next.js');

  const { files, sitePatch } = getModuleFiles(moduleKey, { site, framework, existingPaths });

  const committedFiles = [];
  for (const [filePath, content] of Object.entries(files)) {
    await gitSync.commitFile(
      site,
      filePath,
      content,
      `feat(nodelkx): install ${moduleKey} module (${filePath})${authorEmail ? ` by ${authorEmail}` : ''}`,
    );
    committedFiles.push(filePath);
  }

  const updated = Object.keys(sitePatch).length ? updateSiteFn(site.id, sitePatch) : site;
  return {
    ok: true,
    module: moduleKey,
    framework,
    committedFiles,
    site: updated,
  };
}

module.exports = {
  getModuleFiles,
  installModuleForSite,
};
