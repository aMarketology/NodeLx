const express    = require('express');
const rateLimit  = require('express-rate-limit');
const path       = require('path');
const fs         = require('fs');
const { findByEmail } = require('../auth/users');
const { verifyPassword }  = require('../auth/hash');
const { setAuthCookie, clearAuthCookie, verifyToken, COOKIE_NAME } = require('../auth/jwt');
const { requireAuth, requireRole } = require('../auth/middleware');
const { getUserGithub } = require('../auth/githubTokens');
const { getSupabaseClient } = require('../supabase');
const { getAssignedSiteIds } = require('../auth/siteAccess');

const getSuperAdminEmails = () =>
  (process.env.SUPER_ADMIN_EMAILS || process.env.ADMIN_EMAIL || 'max@amarketology.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);


const router = express.Router();

// ─── SPA serving ─────────────────────────────────────────────────────────────
// The admin panel is a Vite-built React SPA. In production it lives in dist/;
// in development it's served by the Vite dev server (port 5173). We serve the
// built SPA when it exists, and fall back to the legacy static HTML otherwise.
const DIST_ADMIN = path.resolve(__dirname, '../../dist/admin.html');
const LEGACY_ADMIN = path.resolve(__dirname, '../../public/admin');

const serveAdminSpa = (req, res) => {
  if (fs.existsSync(DIST_ADMIN)) {
    return res.sendFile(DIST_ADMIN);
  }
  // Legacy fallback: map to the old static HTML pages.
  const legacyMap = {
    '/admin/login': 'login.html',
    '/admin/onboarding': 'onboarding.html',
    '/admin/editor': 'client-editor.html',
    '/admin/dev': 'dashboard.html',
    '/admin': 'dashboard.html',
  };
  const file = legacyMap[req.path] || 'dashboard.html';
  return res.sendFile(path.join(LEGACY_ADMIN, file));
};

// ─── Rate Limiter ────────────────────────────────────────────────────────────
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Helper: resolve current user from cookie ────────────────────────────────
const getCurrentUser = (req) => {
  const token = req.cookies?.[COOKIE_NAME];
  return token ? verifyToken(token) : null;
};

// ─── Admin Pages ─────────────────────────────────────────────────────────────

// GET /admin → serve the SPA (client-side auth handles redirects)
router.get('/admin', (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/login → login page
router.get('/admin/login', (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/dev → Developer dashboard (developer only)
router.get('/admin/dev', requireAuth, requireRole('developer'), (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/onboarding → onboard a new client site (developer only)
router.get('/admin/onboarding', requireAuth, requireRole('developer'), (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/new-astro → spin up a new Astro site into a real GitHub repo (developer only)
router.get('/admin/new-astro', requireAuth, requireRole('developer'), (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/email → developer email campaign workspace
router.get('/admin/email', requireAuth, requireRole('developer'), (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/editor → Client Mode editor (client or developer)
router.get('/admin/editor', requireAuth, (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/speed → image speed panel (developer only)
router.get('/admin/speed', requireAuth, requireRole('developer'), (req, res) => {
  serveAdminSpa(req, res);
});

// GET /admin/logout → clear cookie + redirect
router.get('/admin/logout', (req, res) => {
  clearAuthCookie(res);
  res.redirect('/admin/login');
});

// ─── Auth API ─────────────────────────────────────────────────────────────────

// POST /api/auth/login — Supabase Auth primary (super-admin + scoped clients)
router.post('/api/auth/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const superAdminEmails = getSuperAdminEmails();

  // ── Primary: Authenticate live against Supabase Auth ──
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const sb = getSupabaseClient();
      const { data, error } = await sb.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error || !data?.user) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const sbUser = data.user;
      const metaRole = sbUser.app_metadata?.role;
      const isSuperAdmin =
        metaRole === 'super_admin' ||
        superAdminEmails.includes((sbUser.email || '').toLowerCase());

      if (isSuperAdmin) {
        setAuthCookie(res, {
          id: sbUser.id,
          email: sbUser.email.toLowerCase(),
          role: 'developer',
          authProvider: 'supabase',
          siteIds: ['*'],
        });
        return res.json({
          ok: true,
          role: 'developer',
          email: sbUser.email.toLowerCase(),
          authProvider: 'supabase',
          siteIds: ['*'],
        });
      }

      // Non-super-admin: check per-client site assignments in public.user_site_access
      const siteIds = await getAssignedSiteIds(sbUser.id);
      if (siteIds.length === 0) {
        return res.status(403).json({
          error: 'Access restricted — no sites are assigned to this account yet.',
        });
      }

      setAuthCookie(res, {
        id: sbUser.id,
        email: sbUser.email.toLowerCase(),
        role: 'client',
        authProvider: 'supabase',
        siteIds,
      });
      return res.json({
        ok: true,
        role: 'client',
        email: sbUser.email.toLowerCase(),
        authProvider: 'supabase',
        siteIds,
      });
    } catch (err) {
      console.error('[Auth] Supabase login error:', err.message);
      return res.status(503).json({ error: 'Authentication service temporarily unavailable.' });
    }
  }

  // ── Offline fallback (only when Supabase env vars are absent) ──
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPass = process.env.ADMIN_PASSWORD || '';
  if (adminEmail && adminPass && normalizedEmail === adminEmail && password === adminPass) {
    setAuthCookie(res, {
      id: 'super-admin-001',
      email: adminEmail,
      role: 'developer',
      authProvider: 'env',
      siteIds: ['*'],
    });
    return res.json({ ok: true, role: 'developer', email: adminEmail, authProvider: 'env' });
  }

  const user = findByEmail(normalizedEmail);
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  setAuthCookie(res, { id: user.id, email: user.email, role: user.role, authProvider: 'local', siteIds: user.siteIds || [] });
  return res.json({ ok: true, role: user.role, email: user.email, authProvider: 'local' });
});

// POST /api/auth/logout
router.post('/api/auth/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// GET /api/auth/me → return current user (no password or token)
router.get('/api/auth/me', requireAuth, (req, res) => {
  const { id, email, role, githubLogin, avatarUrl, name, authProvider, siteIds } = req.user;
  const savedGh = getUserGithub(id);
  const hasGithub = Boolean(savedGh?.token || (role === 'developer' && process.env.GITHUB_PAT));
  res.json({
    id,
    email,
    role,
    isSuperAdmin: role === 'developer',
    authProvider: authProvider || 'supabase',
    siteIds: role === 'developer' ? ['*'] : (siteIds || []),
    name: name || savedGh?.name || '',
    githubLogin: githubLogin || savedGh?.login || '',
    avatarUrl: avatarUrl || savedGh?.avatarUrl || '',
    hasGithub,
  });
});

module.exports = router;
