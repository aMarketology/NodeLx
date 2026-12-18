const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { Octokit } = require('@octokit/rest');
const { setAuthCookie } = require('../auth/jwt');
const { requireAuth } = require('../auth/middleware');
const { getUserGithub, setUserGithub } = require('../auth/githubTokens');

const OAUTH_STATE_COOKIE = 'nodelx_gh_state';

const tokenLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: 'Too many GitHub sign-in attempts. Please wait and try again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

function isOAuthConfigured() {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
}

/**
 * Enforce super-admin allowlist for GitHub sign-in.
 * Matches against SUPER_ADMIN_EMAILS (defaults to ADMIN_EMAIL / max@amarketology.com)
 * or GITHUB_ADMIN_LOGINS (comma-separated GitHub usernames).
 */
function isAllowedGithubAdmin(profile) {
  const allowedEmails = (process.env.SUPER_ADMIN_EMAILS || process.env.ADMIN_EMAIL || 'max@amarketology.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const allowedLogins = (process.env.GITHUB_ADMIN_LOGINS || '')
    .split(',')
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);

  if (profile.email && allowedEmails.includes(profile.email.toLowerCase())) return true;
  if (profile.login && allowedLogins.includes(profile.login.toLowerCase())) return true;
  return false;
}

function getCallbackUrl(req) {
  if (process.env.GITHUB_OAUTH_CALLBACK_URL) {
    return process.env.GITHUB_OAUTH_CALLBACK_URL;
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${proto}://${host}/api/auth/github/callback`;
}

/**
 * Verify a GitHub token (OAuth or PAT) and return normalized user profile.
 * @param {string} token
 * @param {object} [deps] optional Octokit constructor override for testing
 */
async function fetchGithubProfile(token, deps = {}) {
  const OctokitCtor = deps.Octokit || Octokit;
  const octokit = new OctokitCtor({ auth: token });
  const { data: ghUser } = await octokit.users.getAuthenticated();

  let email = ghUser.email || '';
  if (!email) {
    try {
      const { data: emails } = await octokit.users.listEmailsForAuthenticatedUser();
      const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
      if (primary?.email) email = primary.email;
    } catch {
      // Fine-grained PATs may not have user:email scope; fall back to noreply.
    }
  }
  if (!email) {
    email = `${ghUser.login}@users.noreply.github.com`;
  }

  return {
    githubId: String(ghUser.id),
    login: ghUser.login,
    name: ghUser.name || ghUser.login,
    email,
    avatarUrl: ghUser.avatar_url || '',
  };
}

/**
 * Resolve the effective GitHub token for a logged-in user:
 * 1. User's own OAuth/PAT stored in content/.user-github-tokens.json
 * 2. Server-level GITHUB_PAT (for developers using the shared agency workspace)
 */
function resolveUserGithubToken(user) {
  if (!user) return null;
  const saved = getUserGithub(user.id);
  if (saved?.token) {
    return { token: saved.token, source: 'user', profile: saved };
  }
  if (user.role === 'developer' && process.env.GITHUB_PAT) {
    return { token: process.env.GITHUB_PAT, source: 'server-env', profile: null };
  }
  return null;
}

function createGithubAuthRouter(deps = {}) {
  const router = express.Router();

  // Public: check whether GitHub OAuth is configured (never expose server PAT status publicly)
  router.get('/api/auth/github/config', (req, res) => {
    res.json({
      oauthEnabled: isOAuthConfigured(),
    });
  });

  // Public: start GitHub OAuth flow
  router.get('/api/auth/github', (req, res) => {
    if (!isOAuthConfigured()) {
      return res.redirect('/admin/login?error=github_oauth_not_configured');
    }

    const state = crypto.randomBytes(24).toString('hex');
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID,
      redirect_uri: getCallbackUrl(req),
      scope: 'repo read:user user:email',
      state,
    });

    res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
  });

  // Public: GitHub OAuth callback
  router.get('/api/auth/github/callback', async (req, res) => {
    const { code, state, error } = req.query || {};
    if (error) {
      return res.redirect(`/admin/login?error=${encodeURIComponent(String(error))}`);
    }
    if (!isOAuthConfigured()) {
      return res.redirect('/admin/login?error=github_oauth_not_configured');
    }

    const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];
    res.clearCookie(OAUTH_STATE_COOKIE, { httpOnly: true, sameSite: 'lax', path: '/' });
    if (!code || !state || !expectedState || state !== expectedState) {
      return res.redirect('/admin/login?error=invalid_oauth_state');
    }

    try {
      const fetchFn = deps.fetch || global.fetch;
      const tokenRes = await fetchFn('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: getCallbackUrl(req),
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        return res.redirect('/admin/login?error=github_token_exchange_failed');
      }

      const profile = await fetchGithubProfile(tokenData.access_token, deps);
      if (!isAllowedGithubAdmin(profile)) {
        return res.redirect('/admin/login?error=github_user_not_authorized');
      }
      const userId = `gh-${profile.githubId}`;
      setUserGithub(userId, { ...profile, token: tokenData.access_token });

      setAuthCookie(res, {
        id: userId,
        email: profile.email,
        role: 'developer',
        authProvider: 'github',
        githubLogin: profile.login,
        avatarUrl: profile.avatarUrl,
        name: profile.name,
      });

      return res.redirect('/admin');
    } catch (err) {
      console.error('[GitHub OAuth] Callback failed:', err.message);
      return res.redirect('/admin/login?error=github_auth_failed');
    }
  });

  // Public: Sign in with a personal GitHub PAT (allowlist-gated; never accepts useServerToken)
  router.post('/api/auth/github/token', tokenLoginLimiter, async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';

    if (!token) {
      return res.status(400).json({ error: 'A GitHub Personal Access Token is required.' });
    }

    try {
      const profile = await fetchGithubProfile(token, deps);
      if (!isAllowedGithubAdmin(profile)) {
        return res.status(403).json({
          error: 'Access restricted — this GitHub account is not authorized as a NodeLKX super-admin.',
        });
      }

      const userId = `gh-${profile.githubId}`;
      setUserGithub(userId, { ...profile, token });

      const payload = {
        id: userId,
        email: profile.email,
        role: 'developer',
        authProvider: 'github',
        githubLogin: profile.login,
        avatarUrl: profile.avatarUrl,
        name: profile.name,
      };
      setAuthCookie(res, payload);

      return res.json({
        ok: true,
        ...payload,
        hasGithub: true,
      });
    } catch (err) {
      const status = err.status === 401 ? 401 : 400;
      return res.status(status).json({
        error: err.status === 401
          ? 'Invalid or expired GitHub token. Please check your PAT and try again.'
          : `GitHub verification failed: ${err.message}`,
      });
    }
  });

  // Authenticated: connect or update a GitHub token for the current logged-in user
  router.post('/api/auth/github/connect', requireAuth, async (req, res) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const useServerToken = Boolean(req.body?.useServerToken);

    let token = rawToken;
    if (!token && useServerToken && req.user.role === 'developer' && process.env.GITHUB_PAT) {
      token = process.env.GITHUB_PAT.trim();
    }

    if (!token) {
      return res.status(400).json({ error: 'A GitHub Personal Access Token is required.' });
    }

    try {
      const profile = await fetchGithubProfile(token, deps);
      setUserGithub(req.user.id, { ...profile, token });

      const payload = {
        id: req.user.id,
        email: req.user.email,
        role: req.user.role,
        githubLogin: profile.login,
        avatarUrl: profile.avatarUrl,
        name: profile.name,
      };
      setAuthCookie(res, payload);

      return res.json({ ok: true, ...payload, hasGithub: true });
    } catch (err) {
      return res.status(401).json({
        error: err.status === 401
          ? 'Invalid or expired GitHub token.'
          : `GitHub verification failed: ${err.message}`,
      });
    }
  });

  // Authenticated: list GitHub account + organizations the user can create repos in
  router.get('/api/github/owners', requireAuth, async (req, res) => {
    const resolved = resolveUserGithubToken(req.user);
    if (!resolved) {
      return res.json({
        connected: false,
        oauthEnabled: isOAuthConfigured(),
        serverPatConfigured: Boolean(process.env.GITHUB_PAT),
        owners: [],
      });
    }

    try {
      const OctokitCtor = deps.Octokit || Octokit;
      const octokit = new OctokitCtor({ auth: resolved.token });
      const { data: ghUser } = await octokit.users.getAuthenticated();

      const owners = [
        {
          login: ghUser.login,
          name: ghUser.name || ghUser.login,
          type: 'user',
          avatarUrl: ghUser.avatar_url || '',
        },
      ];

      try {
        const { data: orgs } = await octokit.orgs.listForAuthenticatedUser({ per_page: 50 });
        for (const org of orgs) {
          owners.push({
            login: org.login,
            name: org.description || org.login,
            type: 'org',
            avatarUrl: org.avatar_url || '',
          });
        }
      } catch {
        // Fine-grained PATs may not have read:org permission; personal account still works.
      }

      return res.json({
        connected: true,
        source: resolved.source,
        user: {
          login: ghUser.login,
          name: ghUser.name || ghUser.login,
          avatarUrl: ghUser.avatar_url || '',
        },
        owners,
      });
    } catch (err) {
      return res.status(401).json({
        connected: false,
        error: 'Stored GitHub credentials are no longer valid. Please reconnect GitHub.',
        owners: [],
      });
    }
  });

  return router;
}

module.exports = {
  createGithubAuthRouter,
  resolveUserGithubToken,
  fetchGithubProfile,
};
