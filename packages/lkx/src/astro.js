import { applyContentOps, getContent, writeLocalContent } from './core.js';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const getSecret = () => process.env.ADMIN_SECRET || 'lkx-dev-secret';
const getPassword = () => process.env.ADMIN_PASSWORD || '123456md';

export function createAstroSessionHandler() {
  return async ({ cookies }) => {
    const val = cookies.get('lkx_admin_session')?.value;
    return json({ authenticated: Boolean(val && val === getSecret()) });
  };
}

export function createAstroLoginHandler() {
  return async ({ request, cookies }) => {
    const body = await request.json().catch(() => ({}));
    if (!body?.password || body.password !== getPassword()) {
      return json({ error: 'Invalid password' }, 401);
    }
    cookies.set('lkx_admin_session', getSecret(), {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24,
    });
    return json({ ok: true });
  };
}

export function createAstroLogoutHandler() {
  return async ({ cookies }) => {
    cookies.delete('lkx_admin_session', { path: '/' });
    return json({ ok: true });
  };
}

/**
 * Handles inline text saves ({ page, changes: { 'hero.title': '...' } }).
 * Commits to NodeLKX when NODELX_URL + NODELX_API_KEY + NODELX_SITE_ID are set,
 * or writes directly to local content/<page>.json for instant local testing.
 */
export function createAstroSaveHandler(opts = {}) {
  return async ({ request, cookies }) => {
    if (cookies.get('lkx_admin_session')?.value !== getSecret()) {
      return json({ error: 'Unauthorized' }, 401);
    }
    const body = await request.json().catch(() => ({}));
    const page = String(body.page || 'home').replace(/[^a-zA-Z0-9_-]/g, '');
    const changes = body.changes || {};
    const ops = Object.entries(changes).map(([dotPath, value]) => ({
      op: 'set',
      path: dotPath,
      value: String(value),
    }));
    if (ops.length === 0) return json({ error: 'No changes provided' }, 400);

    const nodelxUrl = (opts.nodelxUrl || process.env.NODELX_URL || '').replace(/\/$/, '');
    const siteId = opts.siteId || process.env.NODELX_SITE_ID || '';
    const apiKey = opts.apiKey || process.env.NODELX_API_KEY || '';

    if (nodelxUrl && siteId && apiKey && opts.mode !== 'local') {
      const upstream = await fetch(
        `${nodelxUrl}/api/sites/${encodeURIComponent(siteId)}/content/${encodeURIComponent(page)}/ops`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ ops, revalidatePaths: ['/'] }),
        },
      );
      const data = await upstream.json().catch(() => ({}));
      return json(data, upstream.status);
    }

    const current = await getContent(page, { preferLocal: true });
    const updated = applyContentOps(current, ops);
    await writeLocalContent(page, updated);
    return json({ ok: true, mode: 'local', content: updated });
  };
}

/**
 * Handles structured list operations ({ page, ops: [{ op: 'add'|'remove'|'reorder', ... }] }).
 */
export function createAstroOpsHandler(opts = {}) {
  return async ({ request, cookies }) => {
    if (cookies.get('lkx_admin_session')?.value !== getSecret()) {
      return json({ error: 'Unauthorized' }, 401);
    }
    const body = await request.json().catch(() => ({}));
    const page = String(body.page || 'home').replace(/[^a-zA-Z0-9_-]/g, '');
    const ops = body.ops;
    if (!Array.isArray(ops) || ops.length === 0) {
      return json({ error: 'ops must be a non-empty array' }, 400);
    }

    const nodelxUrl = (opts.nodelxUrl || process.env.NODELX_URL || '').replace(/\/$/, '');
    const siteId = opts.siteId || process.env.NODELX_SITE_ID || '';
    const apiKey = opts.apiKey || process.env.NODELX_API_KEY || '';

    if (nodelxUrl && siteId && apiKey && opts.mode !== 'local') {
      const upstream = await fetch(
        `${nodelxUrl}/api/sites/${encodeURIComponent(siteId)}/content/${encodeURIComponent(page)}/ops`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ ops, revalidatePaths: ['/'] }),
        },
      );
      const data = await upstream.json().catch(() => ({}));
      return json(data, upstream.status);
    }

    try {
      const current = await getContent(page, { preferLocal: true });
      const updated = applyContentOps(current, ops);
      await writeLocalContent(page, updated);
      return json({ ok: true, mode: 'local', content: updated });
    } catch (err) {
      return json({ error: err.message }, 400);
    }
  };
}

export function createAstroRevalidateHandler() {
  return async ({ request }) => {
    const expected = process.env.REVALIDATION_SECRET;
    if (expected && request.headers.get('x-revalidation-secret') !== expected) {
      return json({ error: 'Invalid secret' }, 401);
    }
    return json({ ok: true, revalidated: true });
  };
}
