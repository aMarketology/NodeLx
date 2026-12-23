const express = require('express');
const { getSites, getSiteById, upsertSite, updateSite, deleteSite, idFromRepo } = require('../sites');
const { setToken, removeToken, getToken } = require('../siteTokens');
const { callRevalidate } = require('../revalidate');
const { requireAuth, requireRole } = require('../auth/middleware');
const { filterSitesForUser, requireSiteAccess } = require('../auth/siteAccess');
const { getPageContent, seedPageContent, upsertPageContent, listPageContents, deletePageContent } = require('../pageContent');
const { installModuleForSite } = require('../moduleInstaller');
const { applyContentOps } = require('../contentOps');

const router = express.Router();

/**
 * Sites router — onboarding + per-site Git-backed publishing.
 *
 * Two API surfaces:
 *   1. Developer UI  (cookie auth)     — /api/sites, /api/sites/:id, /api/sites/:id/verify
 *   2. Client bridge (NODELX_API_KEY) — /api/sites/:id/content/:page  (called by the
 *      Next.js admin panel in the client repo via Server Actions)
 */

// ─── API key guard for the client-side bridge ────────────────────────────────
const requireApiKey = (req, res, next) => {
  const configured = req.gitSync && process.env.NODELX_API_KEY;
  const provided = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

  if (!configured) {
    return res.status(503).json({ error: 'NODELX_API_KEY not configured on this NodeLx server' });
  }
  if (provided !== process.env.NODELX_API_KEY) {
    return res.status(401).json({ error: 'Invalid API key' });
  }
  next();
};

/**
 * Middleware that exposes the NodeLx server's GitSync instance on req.gitSync.
 */
const withGitSync = (gitSync) => (req, res, next) => {
  req.gitSync = gitSync;
  next();
};

module.exports = function sitesRouter(gitSync) {
  const sync = withGitSync(gitSync);

  // ─── Developer UI (cookie auth) ──────────────────────────────────────────

  // GET /api/sites → list sites visible to the signed-in user (super-admin sees all; clients see assigned only)
  router.get('/api/sites', requireAuth, (req, res) => {
    res.json({ sites: filterSitesForUser(req.user, getSites()) });
  });

  // GET /api/sites/audit → inspect each site's GitHub repo for PAT health, framework, content JSONs, and installed NodeLKX modules
  router.get('/api/sites/audit', requireAuth, requireRole('developer'), sync, async (req, res) => {
    const sites = getSites();
    const audits = await Promise.all(
      sites.map(async (site) => {
        if (!site.repo || !/^[^/]+\/[^/]+$/.test(site.repo)) {
          return {
            id: site.id,
            patOk: false,
            patErr: 'No GitHub repo connected yet',
            framework: site.framework || null,
            contentFiles: [],
            installed: null,
          };
        }

        const verify = await req.gitSync.verifyRepo(site);
        if (!verify.ok) {
          return {
            id: site.id,
            patOk: false,
            patErr: verify.error || 'Repo inaccessible',
            framework: site.framework || null,
            contentFiles: [],
            installed: null,
          };
        }

        const client = req.gitSync.clientFor(site);
        const target = req.gitSync.resolveTarget(site);
        try {
          const { data: ref } = await client.git.getRef({
            owner: target.owner,
            repo: target.repo,
            ref: `heads/${target.branch}`,
          });
          const [{ data: tree }, commitRes, deployRes] = await Promise.all([
            client.git.getTree({
              owner: target.owner,
              repo: target.repo,
              tree_sha: ref.object.sha,
              recursive: '1',
            }),
            client.git.getCommit({
              owner: target.owner,
              repo: target.repo,
              commit_sha: ref.object.sha,
            }).catch(() => null),
            client.repos.listDeployments({
              owner: target.owner,
              repo: target.repo,
              per_page: 5,
            }).catch(() => null),
          ]);

          const lastPushAt =
            commitRes?.data?.committer?.date ||
            commitRes?.data?.author?.date ||
            null;
          const lastCommitMessage = commitRes?.data?.message
            ? String(commitRes.data.message).split('\n')[0]
            : null;

          let lastDeploymentAt = null;
          if (Array.isArray(deployRes?.data) && deployRes.data.length > 0) {
            for (const dep of deployRes.data) {
              try {
                const { data: statuses } = await client.repos.listDeploymentStatuses({
                  owner: target.owner,
                  repo: target.repo,
                  deployment_id: dep.id,
                  per_page: 5,
                });
                const okStatus = (statuses || []).find((st) => st.state === 'success');
                if (okStatus) {
                  lastDeploymentAt = okStatus.created_at || dep.updated_at || dep.created_at;
                  break;
                }
              } catch {
                // Deployment status scope not granted on this PAT; fall back to commit push date.
                break;
              }
            }
          }

          const lastActivityAt = lastDeploymentAt || lastPushAt || site.lastEdited || null;
          const paths = (tree.tree || []).map((t) => t.path);
          const has = (re) => paths.some((p) => re.test(p));
          const framework = has(/astro\.config\./i)
            ? 'Astro'
            : has(/next\.config\./i)
              ? 'Next.js'
              : (site.framework || 'Custom');
          const contentFiles = paths.filter((p) => /^content\/.*\.json$/i.test(p));

          const hasBridge = has(/NodelxBridge|NodelxEditor/i);
          const hasAdminBar = has(/AdminBar|NodelxEditor/i);
          const hasSaveApi = has(/api\/admin\/save/i);
          const hasRevalidateApi = has(/api\/revalidate/i);
          const hasCmsLib = has(/lib\/cms\.(ts|js)/i);
          const hasHomeJson = has(/^content\/home\.json$/i);
          const hasImageModal = has(/ImageSwapModal/i);
          const hasImageApi = has(/api\/admin\/(images|upload)/i);
          const hasBlogUi = has(/admin\/blog|blog-editor/i);
          const hasBlogJson = has(/^content\/blog\.json$/i);
          const hasSiteJson = has(/^content\/(site|theme)\.json$/i);
          const hasThemeUi = has(/theme.*(editor|panel|modal)|admin\/theme/i);
          const hasMenuUi = has(/(menu|nav).*(editor|panel|modal)|admin\/(menu|nav)/i);

          const statusOf = (allOk, anyOk) => (allOk ? 'installed' : anyOk ? 'partial' : 'missing');

          const textMissing = [
            !hasBridge && 'NodelxBridge',
            !hasAdminBar && 'AdminBar',
            !hasSaveApi && '/api/admin/save',
            !hasHomeJson && 'content/home.json',
          ].filter(Boolean);

          const imageMissing = [
            !hasImageModal && 'ImageSwapModal',
            !hasImageApi && '/api/admin/upload',
          ].filter(Boolean);

          const blogMissing = [
            !hasBlogUi && '/admin/blog UI',
            !hasBlogJson && 'content/blog.json',
          ].filter(Boolean);

          const themeEnabled = site.capabilities?.theme === true;
          const themeMissing = [
            !hasSiteJson && 'content/site.json',
            !hasThemeUi && 'Theme editor UI',
            !themeEnabled && 'Disabled in site config',
          ].filter(Boolean);

          const menuEnabled = site.capabilities?.menu === true;
          const menuMissing = [
            !hasSiteJson && 'content/site.json',
            !hasMenuUi && 'Menu editor UI',
            !menuEnabled && 'Disabled in site config',
          ].filter(Boolean);

          const speedConfigured = Boolean(site.speed?.enabled || site.capabilities?.speed);

          const modules = {
            text: {
              label: 'Text editing',
              status: statusOf(textMissing.length === 0, hasBridge || hasSaveApi || hasHomeJson),
              detail: textMissing.length === 0
                ? `Bridge, AdminBar, Save API & ${contentFiles.length} JSONs`
                : `Missing: ${textMissing.join(', ')}`,
            },
            imageEditing: {
              label: 'Image swapping',
              status: statusOf(imageMissing.length === 0, hasImageModal || hasImageApi),
              detail: imageMissing.length === 0
                ? 'ImageSwapModal + upload/browse endpoints'
                : `Missing: ${imageMissing.join(', ')}`,
            },
            blog: {
              label: 'Blog editor',
              status: statusOf(blogMissing.length === 0, hasBlogUi || hasBlogJson),
              detail: blogMissing.length === 0
                ? '/admin/blog + content/blog.json'
                : `Missing: ${blogMissing.join(', ')}`,
            },
            theme: {
              label: 'Theme editor (fonts + colors)',
              status: statusOf(hasSiteJson && (hasThemeUi || themeEnabled), hasSiteJson || themeEnabled),
              detail: hasSiteJson && (hasThemeUi || themeEnabled)
                ? 'content/site.json + theme config active'
                : `Missing: ${themeMissing.join(', ')}`,
            },
            menu: {
              label: 'Menu / navigation editor',
              status: statusOf(hasSiteJson && (hasMenuUi || menuEnabled), hasSiteJson || menuEnabled),
              detail: hasSiteJson && (hasMenuUi || menuEnabled)
                ? 'content/site.json + nav config active'
                : `Missing: ${menuMissing.join(', ')}`,
            },
            speed: {
              label: 'Image speed (resize on upload)',
              status: speedConfigured ? 'installed' : 'missing',
              detail: speedConfigured
                ? `Enabled (${site.speed?.maxWidth || 2400}px, q${site.speed?.quality || 82})`
                : 'Not enabled in site speed settings',
            },
          };

          const installedCount = Object.values(modules).filter((m) => m.status === 'installed').length;

          return {
            id: site.id,
            patOk: true,
            patErr: null,
            framework,
            contentFiles,
            lastPushAt,
            lastDeploymentAt,
            lastActivityAt,
            lastCommitMessage,
            core: {
              revalidateApi: hasRevalidateApi,
              cmsLib: hasCmsLib,
              adminDashboard: has(/(app|src\/app|src\/pages)\/admin\//i),
            },
            modules,
            installedCount,
            totalModules: Object.keys(modules).length,
          };
        } catch (err) {
          return {
            id: site.id,
            patOk: true,
            patErr: `Tree scan failed on branch "${target.branch}": ${err.message}`,
            framework: site.framework || null,
            contentFiles: [],
            installed: null,
          };
        }
      }),
    );

    const byId = Object.fromEntries(audits.map((a) => [a.id, a]));
    res.json({ ok: true, audits: byId, auditedAt: new Date().toISOString() });
  });

  // POST /api/sites → onboard (create) a new site
  router.post('/api/sites', requireAuth, requireRole('developer'), (req, res) => {
      const { repo, name, liveUrl, subtitle, adminUrl, branch, pat } = req.body || {};
    if (!repo || !/^[^/]+\/[^/]+$/.test(repo.trim())) {
      return res.status(400).json({ error: 'A valid GitHub "owner/repo" is required' });
    }

    const id = idFromRepo(repo);
    const site = upsertSite({
      id,
      repo: repo.trim(),
      name: name || id,
      liveUrl: liveUrl || '',
      subtitle: subtitle || '',
      adminUrl: adminUrl || `/admin/editor`,
      branch: branch || 'main',
    });

      // Store the per-site PAT (gitignored) if provided
      if (pat && typeof pat === 'string' && pat.trim()) {
        setToken(id, pat.trim());
      }

      res.status(201).json({ site });
    });

  // GET/POST /api/sites/:id/verify → connectivity check (developer, optional)
    // Accepts an optional { pat } in the body so onboarding can verify a token
    // before it's persisted. (POST is used by the onboarding form; GET kept for
    // backward compatibility.)
    router.post('/api/sites/:id/verify', requireAuth, requireRole('developer'), sync, async (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: 'Site not found' });

      const { pat } = req.body || {};
      const verifySite = { ...site };
      if (pat && typeof pat === 'string' && pat.trim()) {
        // Temporarily use the provided token for verification
        verifySite._pat = pat.trim();
      }

      const result = await req.gitSync.verifyRepo(verifySite);
      res.json({ site: site.id, ...result });
    });

    router.get('/api/sites/:id/verify', requireAuth, requireRole('developer'), sync, async (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: 'Site not found' });
      const result = await req.gitSync.verifyRepo(site);
      res.json({ site: site.id, ...result });
    });

    // POST /api/sites/:id/pat → test a new PAT against GitHub and persist it if valid
    router.post('/api/sites/:id/pat', requireAuth, requireRole('developer'), sync, async (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: 'Site not found' });

      const pat = typeof req.body?.pat === 'string' ? req.body.pat.trim() : '';
      if (!pat) return res.status(400).json({ error: 'A GitHub PAT is required' });

      const check = await req.gitSync.verifyRepo({ ...site, _pat: pat });
      if (!check.ok) {
        return res.status(401).json({
          ok: false,
          error: check.error || 'Token could not access this repository',
        });
      }

      setToken(site.id, pat);
      res.json({ ok: true, site: site.id, fullName: check.fullName, defaultBranch: check.defaultBranch });
    });

    // POST /api/sites/:id/install-module → install a missing/partial NodeLKX module using the site's valid PAT
    router.post('/api/sites/:id/install-module', requireAuth, requireRole('developer'), sync, async (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: 'Site not found' });

      const moduleKey = typeof req.body?.module === 'string' ? req.body.module.trim() : '';
      if (!moduleKey) return res.status(400).json({ error: 'module is required' });

      try {
        const result = await installModuleForSite({
          site,
          moduleKey,
          gitSync: req.gitSync,
          authorEmail: req.user?.email,
        });
        res.json(result);
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      }
    });

  // GET /api/sites/:id → single site
  router.get('/api/sites/:id', requireAuth, requireRole('developer'), (req, res) => {
    const site = getSiteById(req.params.id);
    if (!site) return res.status(404).json({ error: 'Site not found' });
    res.json({ site });
  });

    // PATCH /api/sites/:id → update site fields (e.g. liveUrl, capabilities)
    router.patch('/api/sites/:id', requireAuth, requireRole('developer'), (req, res) => {
      const { liveUrl, name, subtitle, branch, capabilities } = req.body || {};
      const fields = {};
      if (liveUrl !== undefined) fields.liveUrl = liveUrl;
      if (name !== undefined) fields.name = name;
      if (subtitle !== undefined) fields.subtitle = subtitle;
      if (branch !== undefined) fields.branch = branch;
      if (capabilities !== undefined) fields.capabilities = capabilities;

      const site = updateSite(req.params.id, fields);
      if (!site) return res.status(404).json({ error: 'Site not found' });
      res.json({ site });
    });

    // DELETE /api/sites/:id → remove a site
    router.delete('/api/sites/:id', requireAuth, requireRole('developer'), (req, res) => {
      const ok = deleteSite(req.params.id);
      if (!ok) return res.status(404).json({ error: 'Site not found' });
      res.json({ ok: true });
    });

  // ─── Client bridge (NODELX_API_KEY) ──────────────────────────────────────
  // Matches the client repo's saveHome() contract:
  //   PUT /api/sites/:siteId/content/:page
  //   Authorization: Bearer <NODELX_API_KEY>
  //   Body: { content, authorEmail, revalidatePaths }
  // ─── Editor bridge (cookie auth, developer) ──────────────────────────────
    // The NodeLx editor reads/writes the client's content/<page>.json via these
    // cookie-authenticated endpoints (the API-key bridge below is for the
    // client's own admin panel).

    // GET /api/editor/content/:siteId/:page → read current content from GitHub (super-admin or assigned client)
    router.get('/api/editor/content/:siteId/:page', requireAuth, requireSiteAccess('siteId'), sync, async (req, res) => {
      const site = getSiteById(req.params.siteId);
      if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.siteId}` });

      const page = req.params.page.replace(/[^a-zA-Z0-9_-]/g, '');
      try {
        if (req.query.draft === 'true') {
          try {
            const draft = await getPageContent(site.id, page);
            if (draft?.content) {
              return res.json({ ok: true, content: draft.content, draft: true, updatedAt: draft.updated_at });
            }
          } catch {
            // Fall through to published content if draft table isn't initialized yet
          }
        }
        if (usesSupabaseContent(site)) {
          const content = await readStoredPage(site, page, req.gitSync);
          return res.json({ ok: true, content, store: 'supabase' });
        }
        const { content, sha } = await req.gitSync.readFile(site, `content/${page}.json`);
        res.json({ ok: true, content: JSON.parse(content), sha, draft: false });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // PUT /api/editor/content/:siteId/:page → staging writes Supabase; live main commits are refused
    router.put('/api/editor/content/:siteId/:page', requireAuth, requireSiteAccess('siteId', { write: true }), sync, async (req, res) => {
      const site = getSiteById(req.params.siteId);
      if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.siteId}` });

      const page = req.params.page.replace(/[^a-zA-Z0-9_-]/g, '');
      const { content, authorEmail, revalidatePaths = [] } = req.body || {};

      if (content === undefined || content === null) {
        return res.status(400).json({ error: 'content is required' });
      }

      try {
        if (mainCommitBlocked(site) && !req.body?.publishToProduction) {
          return res.status(409).json({
            error: 'This site publishes to the client server. Edit the staging site instead.',
          });
        }
        if (usesSupabaseContent(site)) {
          return res.json(await writeStoredPage(site, page, content, revalidatePaths));
        }
        const repoPath = `content/${page}.json`;
        const body = JSON.stringify(content, null, 2);
        const commit = await req.gitSync.commitFile(
          site,
          repoPath,
          body,
          `content: update ${page}.json${authorEmail ? ` by ${authorEmail}` : ''}`
        );

        const revalidateResults =
          site.liveUrl && Array.isArray(revalidatePaths) && revalidatePaths.length
            ? await callRevalidate(site.liveUrl, revalidatePaths)
            : [];

        res.json({ ok: true, commit, revalidate: revalidateResults });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // Shared handler for structured list/scalar content operations (set, add, remove, reorder)
    const handleContentOps = async (req, res, siteId) => {
      const site = getSiteById(siteId);
      if (!site) return res.status(404).json({ error: `Unknown site: ${siteId}` });

      const page = req.params.page.replace(/[^a-zA-Z0-9_-]/g, '');
      const { ops, authorEmail, revalidatePaths = ['/'] } = req.body || {};

      if (!Array.isArray(ops) || ops.length === 0) {
        return res.status(400).json({ error: 'ops must be a non-empty array' });
      }

      try {
        if (mainCommitBlocked(site) && !req.body?.publishToProduction) {
          return res.status(409).json({
            error: 'This site publishes to the client server. Edit the staging site instead.',
          });
        }

        const current = usesSupabaseContent(site)
          ? await readStoredPage(site, page, req.gitSync)
          : JSON.parse((await req.gitSync.readFile(site, `content/${page}.json`)).content);

        let updated;
        try {
          updated = applyContentOps(current, ops);
        } catch (opErr) {
          return res.status(400).json({ error: opErr.message });
        }

        if (usesSupabaseContent(site)) {
          const stored = await writeStoredPage(site, page, updated, revalidatePaths);
          return res.json({ ...stored, content: updated });
        }

        const commit = await req.gitSync.commitFile(
          site,
          `content/${page}.json`,
          JSON.stringify(updated, null, 2) + '\n',
          `content: apply ${ops.length} op(s) to ${page}.json${authorEmail ? ` by ${authorEmail}` : ''}`,
        );

        const revalidateResults =
          site.liveUrl && Array.isArray(revalidatePaths) && revalidatePaths.length
            ? await callRevalidate(site.liveUrl, revalidatePaths)
            : [];

        return res.json({ ok: true, content: updated, commit, revalidate: revalidateResults });
      } catch (err) {
        return res.status(500).json({ error: err.message });
      }
    };

    // POST /api/editor/content/:siteId/:page/ops (cookie auth — super-admin or assigned client)
    router.post(
      '/api/editor/content/:siteId/:page/ops',
      requireAuth,
      requireSiteAccess('siteId', { write: true }),
      sync,
      (req, res) => handleContentOps(req, res, req.params.siteId),
    );

    // POST /api/sites/:id/content/:page/ops (API key bridge — Next.js & Astro client sites)
    router.post(
      '/api/sites/:id/content/:page/ops',
      sync,
      requireApiKey,
      (req, res) => handleContentOps(req, res, req.params.id),
    );

    // GET /api/sites/:id/content/:page → read current content from GitHub
      // (used by the NodeLx editor to load current values for the sidebar).
      router.get('/api/sites/:id/content/:page', sync, requireApiKey, async (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });

      const page = req.params.page.replace(/[^a-zA-Z0-9_-]/g, '');
      try {
        if (req.query.draft === 'true') {
          try {
            const draft = await getPageContent(site.id, page);
            if (draft?.content) {
              return res.json({ ok: true, content: draft.content, draft: true, updatedAt: draft.updated_at });
            }
          } catch {
            // Fall through to published content if draft table isn't initialized yet
          }
        }
        if (usesSupabaseContent(site)) {
          const content = await readStoredPage(site, page, req.gitSync);
          return res.json({ ok: true, content, store: 'supabase' });
        }
        const { content, sha } = await req.gitSync.readFile(site, `content/${page}.json`);
        res.json({ ok: true, content: JSON.parse(content), sha, draft: false });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    router.put('/api/sites/:id/content/:page', sync, requireApiKey, async (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });

      const page = req.params.page.replace(/[^a-zA-Z0-9_-]/g, '');
      const { content, authorEmail, revalidatePaths = [] } = req.body || {};

    if (content === undefined || content === null) {
      return res.status(400).json({ error: 'content is required' });
    }

    try {
      if (mainCommitBlocked(site) && !req.body?.publishToProduction) {
        const saved = await upsertPageContent(site.id, page, content);
        return res.json({
          ok: true,
          draft: true,
          page,
          siteId: site.id,
          updatedAt: saved.updated_at,
          message: 'Saved to draft sandbox. Review and publish from the NodeLkx dashboard.',
        });
      }
      if (usesSupabaseContent(site)) {
        return res.json(await writeStoredPage(site, page, content, revalidatePaths));
      }
      const repoPath = `content/${page}.json`;
      const body = JSON.stringify(content, null, 2);
      const commit = await req.gitSync.commitFile(
        site,
        repoPath,
        body,
        `content: update ${page}.json${authorEmail ? ` by ${authorEmail}` : ''}`
      );

      // Flush the live site's ISR cache so the edit goes live in seconds.
            const revalidateResults =
              site.liveUrl && Array.isArray(revalidatePaths) && revalidatePaths.length
                ? await callRevalidate(site.liveUrl, revalidatePaths)
                : [];

            res.json({ ok: true, commit, revalidate: revalidateResults });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GET /api/sites/:id/capabilities → per-site feature flags (client bridge).
    // The client's /api/admin/session calls this to learn which editing
    // capabilities are enabled for this site (theme, menu, blog, imageEditing).
    router.get('/api/sites/:id/capabilities', sync, requireApiKey, (req, res) => {
      const site = getSiteById(req.params.id);
      if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });

      const caps = site.capabilities ?? {};
      res.json({
        ok: true,
        capabilities: {
          theme: caps.theme === true,
          menu: caps.menu === true,
          blog: caps.blog !== false,
          imageEditing: caps.imageEditing !== false,
        },
      });
    });

  // ─── Draft Review, Publish-to-Live, History & Rollback (Developer UI) ─────

  // GET /api/sites/:id/drafts → list pending sandbox drafts awaiting review
  router.get('/api/sites/:id/drafts', requireAuth, requireSiteAccess(), async (req, res) => {
    const site = getSiteById(req.params.id);
    if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });
    try {
      const drafts = await listPageContents(site.id);
      res.json({ ok: true, siteId: site.id, drafts });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE /api/sites/:id/drafts/:page → discard one pending draft
  router.delete('/api/sites/:id/drafts/:page', requireAuth, requireSiteAccess(), async (req, res) => {
    const site = getSiteById(req.params.id);
    if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });
    const page = req.params.page.replace(/[^a-zA-Z0-9_-]/g, '');
    try {
      await deletePageContent(site.id, page);
      res.json({ ok: true, discarded: page });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /api/sites/:id/publish → commit reviewed draft(s) to GitHub main using site PAT
  router.post('/api/sites/:id/publish', sync, requireAuth, requireSiteAccess(), async (req, res) => {
    const site = getSiteById(req.params.id);
    if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });

    const { pages, message, revalidatePaths = ['/'] } = req.body || {};
    try {
      const allDrafts = await listPageContents(site.id);
      const targets = Array.isArray(pages) && pages.length
        ? allDrafts.filter((d) => pages.includes(d.page_key))
        : allDrafts;

      if (targets.length === 0) {
        return res.status(400).json({ error: 'No pending drafts to publish.' });
      }

      const commits = [];
      for (const draft of targets) {
        const repoPath = `content/${draft.page_key}.json`;
        const body = JSON.stringify(draft.content, null, 2) + '\n';
        const commitMsg =
          message ||
          `content: publish ${draft.page_key}.json via NodeLkx${req.user?.email ? ` by ${req.user.email}` : ''}`;
        const commit = await req.gitSync.commitFile(site, repoPath, body, commitMsg);
        await deletePageContent(site.id, draft.page_key);
        commits.push({ page: draft.page_key, ...commit });
      }

      const revalidateResults =
        site.liveUrl && Array.isArray(revalidatePaths) && revalidatePaths.length
          ? await callRevalidate(site.liveUrl, revalidatePaths)
          : [];

      res.json({ ok: true, published: commits, revalidate: revalidateResults });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GET /api/sites/:id/history → list recent content/ commits on GitHub via site PAT
  router.get('/api/sites/:id/history', sync, requireAuth, requireSiteAccess(), async (req, res) => {
    const site = getSiteById(req.params.id);
    if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });
    try {
      const commits = await req.gitSync.listContentCommits(site, req.query.limit);
      res.json({ ok: true, siteId: site.id, commits });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /api/sites/:id/rollback/:sha → restore content/*.json from an older commit SHA via site PAT
  router.post('/api/sites/:id/rollback/:sha', sync, requireAuth, requireSiteAccess(), async (req, res) => {
    const site = getSiteById(req.params.id);
    if (!site) return res.status(404).json({ error: `Unknown site: ${req.params.id}` });

    const sha = String(req.params.sha || '').replace(/[^a-fA-F0-9]/g, '');
    if (sha.length < 7) return res.status(400).json({ error: 'Invalid commit SHA' });

    const { revalidatePaths = ['/'] } = req.body || {};
    try {
      const files = await req.gitSync.readContentFilesAtCommit(site, sha);
      const commits = [];
      for (const file of files) {
        const commit = await req.gitSync.commitFile(
          site,
          file.path,
          file.content,
          `revert: restore ${file.path} from ${sha.slice(0, 7)}${req.user?.email ? ` by ${req.user.email}` : ''}`
        );
        const pageKey = file.path.replace(/^content\//, '').replace(/\.json$/, '');
        try { await deletePageContent(site.id, pageKey); } catch {}
        commits.push({ path: file.path, ...commit });
      }

      const revalidateResults =
        site.liveUrl && Array.isArray(revalidatePaths) && revalidatePaths.length
          ? await callRevalidate(site.liveUrl, revalidatePaths)
          : [];

      res.json({ ok: true, restoredFrom: sha, commits, revalidate: revalidateResults });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ─── Supabase content handling ────────────────────────────────────────────
  // For sites using Supabase as the content store, route saves to Supabase
  // and refuse commits that would publish the live Modern Parking site.

  function usesSupabaseContent(site) {
    return site?.contentStore === 'supabase';
  }

  function mainCommitBlocked(site) {
    return site?.blockMainCommits === true;
  }

  async function readStoredPage(site, page, gitSync) {
    const stored = await getPageContent(site.id, page);
    if (stored?.content) return stored.content;

    const { content } = await gitSync.readFile(site, `content/${page}.json`);
    const parsed = JSON.parse(content);
    await seedPageContent(site.id, page, parsed);
    return parsed;
  }

  async function writeStoredPage(site, page, content, revalidatePaths) {
    const saved = await upsertPageContent(site.id, page, content);
    const revalidateResults =
      site.liveUrl && Array.isArray(revalidatePaths) && revalidatePaths.length
        ? await callRevalidate(site.liveUrl, revalidatePaths)
        : [];
    return { ok: true, store: 'supabase', updatedAt: saved?.updated_at, revalidate: revalidateResults };
  }

  return router;
};