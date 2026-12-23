import { applyContentOps, getContent, writeLocalContent } from './core.js';

/**
 * Next.js App Router route handler factories for Austin-Web LKX.
 *
 * Usage in app/api/admin/ops/route.ts:
 *   import { createNextOpsHandler } from '@austin-web/lkx/next';
 *   export const POST = createNextOpsHandler({ siteId: process.env.NODELX_SITE_ID });
 */
export function createNextOpsHandler(opts = {}) {
  return async function POST(request) {
    const body = await request.json().catch(() => ({}));
    const page = String(body.page || 'home').replace(/[^a-zA-Z0-9_-]/g, '');
    const ops = body.ops;
    if (!Array.isArray(ops) || ops.length === 0) {
      return Response.json({ error: 'ops must be a non-empty array' }, { status: 400 });
    }

    const nodelxUrl = (opts.nodelxUrl || process.env.NODELX_URL || '').replace(/\/$/, '');
    const siteId = opts.siteId || process.env.NODELX_SITE_ID || '';
    const apiKey = opts.apiKey || process.env.NODELX_API_KEY || '';

    if (nodelxUrl && siteId && apiKey) {
      const upstream = await fetch(
        `${nodelxUrl}/api/sites/${encodeURIComponent(siteId)}/content/${encodeURIComponent(page)}/ops`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ ops, revalidatePaths: body.revalidatePaths || ['/'] }),
        },
      );
      const data = await upstream.json().catch(() => ({}));
      return Response.json(data, { status: upstream.status });
    }

    const current = await getContent(page, { preferLocal: true });
    const updated = applyContentOps(current, ops);
    await writeLocalContent(page, updated);
    return Response.json({ ok: true, mode: 'local', content: updated });
  };
}

export function createNextSaveHandler(opts = {}) {
  const opsHandler = createNextOpsHandler(opts);
  return async function POST(request) {
    const body = await request.json().catch(() => ({}));
    const ops = Object.entries(body.changes || {}).map(([dotPath, value]) => ({
      op: 'set',
      path: dotPath,
      value: String(value),
    }));
    const synthetic = new Request(request.url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify({ page: body.page || 'home', ops, revalidatePaths: body.revalidatePaths }),
    });
    return opsHandler(synthetic);
  };
}
