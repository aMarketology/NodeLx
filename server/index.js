require('dotenv').config();
const express      = require('express');
const http         = require('http');
const path         = require('path');
const fs           = require('fs');
const cors         = require('cors');
const cookieParser = require('cookie-parser');
const helmet       = require('helmet');
const ContentStore  = require('./contentStore');
const WebSocketServer = require('./websocket');
const adminRoutes   = require('./routes/admin');
const { createGithubAuthRouter } = require('./routes/githubAuth');
const { createAstroScaffoldRouter } = require('./routes/astroScaffold');
const sitesRoutes   = require('./routes/sites');
const mediaRoutes   = require('./routes/media');
const { ensureMediaBucket } = require('./mediaStore');
const { getSiteByPageId, getSites } = require('./sites');
const { getToken } = require('./siteTokens');
const { callRevalidate } = require('./revalidate');
const { verifyToken, COOKIE_NAME } = require('./auth/jwt');
const GitSync = require('./gitSync');

/**
 * NodeLx 2.0 — headless content backend.
 *
 * Responsibilities:
 *   - Serve the admin SPA (dist/) + auth (cookie/JWT)
 *   - Content store (JSON files) with live WebSocket updates
 *   - Git-backed publishing: commit content/*.json to a client's repo
 *   - ISR revalidation of the live site after each commit
 *   - Media (image) storage via Supabase
 *   - Bridge API for the client site's own admin panel (NODELX_API_KEY)
 */
class NodeLxServer {
  constructor(options = {}) {
    this.port = options.port || process.env.PORT || 9000;
    this.app = express();
    this.server = http.createServer(this.app);

    this.contentStore = new ContentStore('./content');
    this.wsServer = new WebSocketServer(this.server);
    this.gitSync = new GitSync();
  }

  async initialize() {
    // Middleware
    this.app.use(helmet({
      contentSecurityPolicy: false, // CSP off for iframe previews
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow client sites to load /nodlkx-rose.jpg & /sdk/*
    }));
    this.app.use(cors({
      origin: true,
      credentials: true,
    }));
    this.app.use(express.json({ limit: '50mb' }));
    this.app.use(cookieParser());
    this.app.use(express.static('public'));

    // Serve the built admin SPA (dist/) when present, so /assets/* resolves.
    const distDir = path.resolve(__dirname, '../dist');
    if (fs.existsSync(distDir)) {
      this.app.use(express.static(distDir));
    }

    // Auth + Admin routes (login page, /admin/*, /api/auth/*)
    this.app.use(adminRoutes);
    this.app.use(createGithubAuthRouter());

    // Astro site scaffolding router (create real GitHub repo + push starter + register site)
    this.app.use(createAstroScaffoldRouter());

    // Sites router (onboarding + Git-backed publishing bridge)
    this.app.use(sitesRoutes(this.gitSync));

    // Media router (Supabase image storage + GitHub small-image commits)
    this.app.use(mediaRoutes(this.gitSync));

    // ─── 🔒 API security boundary ───────────────────────────────────────────
    // Public: content reads + health (needed by the live site). Everything else
    // under /api/* requires a valid auth cookie.
    const isPublicGet = (u) =>
      u === '/api/health' ||
      u === '/api/brand' ||
      u === '/api/content' ||
      u.startsWith('/api/content/');

    this.app.use('/api', (req, res, next) => {
      const url = req.originalUrl.split('?')[0];
      if (req.method === 'GET' && isPublicGet(url)) return next();

      const token = req.cookies?.[COOKIE_NAME];
      const user = token ? verifyToken(token) : null;
      if (!user) return res.status(401).json({ error: 'Not authenticated' });
      req.user = user;
      next();
    });

    // Initialize content store
    await this.contentStore.initialize();

    // Ensure the Supabase "media" bucket exists (no-op if Supabase isn't configured/reachable).
    // Never crash startup because of a storage outage — media endpoints will report the cause.
    try {
      const bucket = await ensureMediaBucket();
      console.log(
        bucket.ok
          ? `[Media] Supabase bucket "${'media'}" ${bucket.created ? 'created' : 'ready'}`
          : `[Media] Supabase bucket check failed: ${bucket.error}`,
      );
    } catch (err) {
      console.warn('[Media] Supabase unavailable at startup:', err.message);
    }

    // Ensure each registered client has its own Supabase media bucket (media-<siteId>).
    // No-op if Supabase isn't configured/reachable — media endpoints will report the cause.
    try {
      for (const site of getSites()) {
        if (!site.id) continue;
        const bucket = await ensureMediaBucket(site.id);
        console.log(
          bucket.ok
            ? `[Media] Bucket "media-${site.id}" ${bucket.created ? 'created' : 'ready'}`
            : `[Media] Bucket check failed for ${site.id}: ${bucket.error}`,
        );
      }
    } catch (err) {
      console.warn('[Media] Supabase unavailable at startup:', err.message);
    }

    // Subscribe to content changes and notify WebSocket clients
    this.contentStore.subscribe((event) => {
      this.wsServer.notifyContentChange(event);
    });

    // Setup routes
    this.setupRoutes();

    return this;
  }

  setupRoutes() {
    // Root route → redirect to admin
    this.app.get('/', (req, res) => {
      res.redirect('/admin');
    });

    // Health check
    this.app.get('/api/health', (req, res) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Centralized NODELKX brand tokens + lockup config for connected client sites
    this.app.get('/api/brand', (req, res) => {
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const host = req.get('host');
      const origin = host ? `${proto}://${host}` : '';
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({
        name: 'NODELKX',
        tagline: 'Timeless Elegance · Modern Innovation',
        logoUrl: `${origin}/nodlkx-rose.jpg`,
        colors: {
          roseRed: '#AC3448',
          deepBurgundy: '#782C3C',
          botanicalGreen: '#263E36',
          midnightNavy: '#081430',
          antiqueIvory: '#FAF6F3',
          antiqueBeige: '#E8D8C8',
        },
        fonts: {
          display: "'EB Garamond', Georgia, serif",
          body: "'Lora', Georgia, serif",
        },
        labels: {
          studioEyebrow: 'NODELKX · Editorial Studio',
          mediaEyebrow: 'NODELKX · Media Archive',
        },
      });
    });

    // Shared NODELKX CSS custom properties served directly from NodeLkx
    this.app.get('/sdk/brand.css', (req, res) => {
      res.type('text/css');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(`:root {
  --nodelkx-rose-red: #AC3448;
  --nodelkx-burgundy: #782C3C;
  --nodelkx-green: #263E36;
  --nodelkx-navy: #081430;
  --nodelkx-ivory: #FAF6F3;
  --nodelkx-beige: #E8D8C8;
  --font-nodlkx-display: 'EB Garamond', Georgia, serif;
  --font-nodlkx-body: 'Lora', Georgia, serif;
}
`);
    });

    // Get all content
    this.app.get('/api/content', (req, res) => {
      res.json(this.contentStore.getAllContent());
    });

    // Get content by page ID
    this.app.get('/api/content/:pageId', (req, res) => {
      const { pageId } = req.params;
      const content = this.contentStore.getContent(pageId);
      if (!content) {
        return res.status(404).json({ error: 'Page not found' });
      }
      res.json(content);
    });

    // Editor context: resolve the site + preview URL for a page (any authed role).
    this.app.get('/api/editor/site', (req, res) => {
      const pageId = req.query.page || '';
      const site = pageId ? getSiteByPageId(pageId) : null;
          const hasToken = site ? Boolean(getToken(site.id) || process.env.GITHUB_PAT) : false;
          res.json({
            pageId: pageId || null,
            site: site || null,
            previewUrl: site?.liveUrl || null,
            hasToken,
          });
        });

        // Diagnostic: check the client site's CSP frame-ancestors header to see if
        // it allows NodeLx to iframe it. Returns the raw header + a verdict.
        this.app.get('/api/editor/diagnose', async (req, res) => {
          const pageId = req.query.page || '';
          const site = pageId ? getSiteByPageId(pageId) : null;
          if (!site || !site.liveUrl) {
            return res.json({ ok: false, error: 'No site/liveUrl for this page' });
          }

          const nodelxOrigin = req.headers.origin || `https://${req.headers.host}`;
          try {
            const r = await fetch(site.liveUrl, { redirect: 'follow' });
            const csp = r.headers.get('content-security-policy') || '';
            const xfo = r.headers.get('x-frame-options') || '';
            const frameAncestors = /frame-ancestors\s+([^;]+)/i.exec(csp)?.[1]?.trim() || '';
            const allowed = frameAncestors.split(/\s+/).filter(Boolean);

            // If there is no frame-ancestors directive AND no X-Frame-Options,
            // the site is NOT blocked — it can be iframed by default.
            const hasFrameRestriction = frameAncestors.length > 0 || xfo.length > 0;

            let verdict;
            if (!hasFrameRestriction) {
              verdict = 'OK — no frame-ancestors / X-Frame-Options restriction (iframe allowed)';
            } else {
              const allowsSelf = allowed.includes("'self'");
              const allowsNodelx = allowed.some((o) => nodelxOrigin.includes(o.replace(/^https?:\/\//, '')) || o.includes(nodelxOrigin.replace(/^https?:\/\//, '')));
              const xfoAllows = /allow-from/i.test(xfo) || /sameorigin/i.test(xfo) === false;
              verdict = allowsNodelx
                ? 'OK — NodeLx origin is allowed'
                : `BLOCKED — frame-ancestors does not include NodeLx origin (${nodelxOrigin}). Set NODELX_URL on the client's Vercel deployment and redeploy.`;
            }

            res.json({
              ok: true,
              site: site.id,
              liveUrl: site.liveUrl,
              nodelxOrigin,
              csp,
              xFrameOptions: xfo,
              frameAncestors: allowed,
              verdict,
            });
          } catch (err) {
            res.json({ ok: false, error: err.message });
          }
        });

    // Update content (authenticated client/developer)
    this.app.patch('/api/content/:pageId', async (req, res) => {
      try {
        const { pageId } = req.params;
        const updates = req.body;

        const updated = await this.contentStore.updateContent(pageId, updates);

        // Resolve the owning site (for Git target + live revalidation).
        const site = getSiteByPageId(pageId);

        // Push to GitHub if a token is configured (ignore failures — save should not break)
        if (this.gitSync.isConfigured() || (site && site.id)) {
          try {
            const result = await this.gitSync.commitFile(
              site || {},
              `content/${pageId}.json`,
              JSON.stringify(updated, null, 2),
              `nodelx: update ${pageId} (edited by ${req.user.email})`
            );
            updated._commit = result;
          } catch (err) {
            console.error('[GitSync] commit failed:', err.message);
            updated._gitWarning = err.message;
          }
        }

        // Flush the live site's ISR cache so the edit goes live in seconds.
                if (site && site.liveUrl) {
                  try {
                    updated._revalidate = await callRevalidate(site.liveUrl, ['/']);
                  } catch (err) {
                    updated._revalidate = { error: err.message };
                  }
                }

        res.json(updated);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    });

    // Upload an image (base64 data URL) → saved to public/uploads/, returns a URL.
    this.app.post('/api/uploads', (req, res) => {
      try {
        const { dataUrl, filename } = req.body || {};
        if (!dataUrl || typeof dataUrl !== 'string') {
          return res.status(400).json({ error: 'dataUrl is required' });
        }

        const match = /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,(.+)$/.exec(dataUrl);
        if (!match) {
          return res.status(400).json({ error: 'Unsupported image format (png/jpg/gif/webp/svg only)' });
        }

        const subtype = match[1];
        const ext = subtype === 'jpeg' ? 'jpg' : subtype.replace('svg+xml', 'svg');
        const buffer = Buffer.from(match[2], 'base64');

        if (buffer.length > 10 * 1024 * 1024) {
          return res.status(400).json({ error: 'Image too large (max 10 MB)' });
        }

        const uploadsDir = path.resolve(__dirname, '../public/uploads');
        fs.mkdirSync(uploadsDir, { recursive: true });

        const safeName = (filename || `image-${Date.now()}`)
          .replace(/[^a-zA-Z0-9._-]/g, '-')
          .replace(/\.(png|jpe?g|gif|webp|svg)$/i, '');
        const finalName = `${safeName}-${Date.now()}.${ext}`;
        fs.writeFileSync(path.join(uploadsDir, finalName), buffer);

        res.json({ ok: true, url: `/uploads/${finalName}` });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    });
  }

  start() {
    this.server.listen(this.port, '0.0.0.0', () => {
      console.log('\n==========================================');
      console.log('🚀 NodeLx 2.0 Server');
      console.log('==========================================');
      console.log(`Server running at: http://0.0.0.0:${this.port}`);
      console.log(`Content Store: ${this.contentStore.store.size} pages loaded`);
      console.log('==========================================');
      console.log('API Endpoints:');
      console.log('  Content:  GET/PATCH /api/content/:pageId');
      console.log('  Uploads:  POST /api/uploads');
      console.log('  Sites:    GET/POST /api/sites, PUT /api/sites/:id/content/:page');
      console.log('  Media:    GET/POST/DELETE /api/media');
      console.log('  Auth:     POST /api/auth/login|logout, GET /api/auth/me');
      console.log('==========================================\n');
    });
  }

  async stop() {
    await this.contentStore.destroy();
    this.server.close();
  }
}

// Start server if run directly
if (require.main === module) {
  const port = process.env.PORT || 9000;
  const server = new NodeLxServer({ port });

  server
    .initialize()
    .then(() => server.start())
    .catch((error) => {
      console.error('Failed to start server:', error);
      process.exit(1);
    });

  process.on('SIGTERM', async () => {
    await server.stop();
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    await server.stop();
    process.exit(0);
  });
}

module.exports = NodeLxServer;