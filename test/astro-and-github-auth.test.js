const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const cookieParser = require('cookie-parser');

const { generateAstroSiteFiles, sanitizeSlug } = require('../server/astroTemplate');
const { getUserGithub, setUserGithub, removeUserGithub } = require('../server/auth/githubTokens');
const { createGithubAuthRouter } = require('../server/routes/githubAuth');
const { createAstroScaffoldRouter } = require('../server/routes/astroScaffold');
const { signToken, COOKIE_NAME } = require('../server/auth/jwt');

function startTestApp(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('generateAstroSiteFiles produces valid Astro 5 + NodeLKX starter files', () => {
  const files = generateAstroSiteFiles({
    siteId: 'my-studio',
    siteName: 'My Studio',
    subtitle: 'Clean Astro site',
    owner: 'aMarketology',
    repo: 'my-studio',
    outputMode: 'server',
    accent: 'emerald',
    nodelxUrl: 'https://nodelx-production.up.railway.app',
  });

  const requiredPaths = [
    'package.json',
    'astro.config.mjs',
    'tsconfig.json',
    '.env.example',
    'content/home.json',
    'content/site.json',
    'src/lib/cms.ts',
    'src/components/NodelxEditor.tsx',
    'src/layouts/Layout.astro',
    'src/pages/index.astro',
    'src/pages/admin/login.astro',
    'src/pages/api/admin/session.ts',
    'src/pages/api/admin/login.ts',
    'src/pages/api/admin/logout.ts',
    'src/pages/api/admin/save.ts',
    'src/pages/api/revalidate.ts',
  ];

  for (const p of requiredPaths) {
    assert.ok(files[p], `Expected template to include ${p}`);
  }

  const pkg = JSON.parse(files['package.json']);
  assert.equal(pkg.name, 'my-studio');
  assert.ok(pkg.dependencies.astro);
  assert.ok(pkg.dependencies['@astrojs/react']);
  assert.ok(pkg.dependencies['@astrojs/node']);

  const home = JSON.parse(files['content/home.json']);
  assert.equal(home.hero.title, 'My Studio');
  assert.ok(Array.isArray(home.features) && home.features.length >= 3);

  const site = JSON.parse(files['content/site.json']);
  assert.equal(site.theme.accent, '#059669');
  assert.match(files['astro.config.mjs'], /output:\s*'server'/);
  assert.match(files['src/pages/index.astro'], /data-editable="hero\.title"/);
  assert.match(files['src/layouts/Layout.astro'], /<NodelxEditor client:load/);
  assert.equal(sanitizeSlug('My Cool Site!!'), 'my-cool-site');
});

test('generateAstroSiteFiles supports static SSG output mode', () => {
  const files = generateAstroSiteFiles({
    siteId: 'static-demo',
    siteName: 'Static Demo',
    owner: 'aMarketology',
    repo: 'static-demo',
    outputMode: 'static',
  });
  assert.match(files['astro.config.mjs'], /output:\s*'static'/);
  assert.doesNotMatch(files['astro.config.mjs'], /@astrojs\/node/);
});

test('per-user GitHub token store reads, writes, and removes cleanly', () => {
  const tmpFile = path.join(os.tmpdir(), `nodelx-gh-tokens-${Date.now()}.json`);
  try {
    assert.equal(getUserGithub('gh-123', tmpFile), null);
    setUserGithub('gh-123', { token: 'ghp_test_token', login: 'octocat', email: 'octo@example.com' }, tmpFile);
    const saved = getUserGithub('gh-123', tmpFile);
    assert.equal(saved.token, 'ghp_test_token');
    assert.equal(saved.login, 'octocat');
    removeUserGithub('gh-123', tmpFile);
    assert.equal(getUserGithub('gh-123', tmpFile), null);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test('POST /api/auth/github/token enforces super-admin allowlist and sets auth cookie', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-unit-tests';
  const prevAllowed = process.env.SUPER_ADMIN_EMAILS;
  process.env.SUPER_ADMIN_EMAILS = 'max@amarketology.com';

  class FakeOctokit {
    constructor({ auth }) {
      this.auth = auth;
      this.users = {
        getAuthenticated: async () => {
          if (auth === 'ghp_admin') {
            return {
              data: {
                id: 999999,
                login: 'maxadmin',
                name: 'Max Admin',
                email: 'max@amarketology.com',
                avatar_url: 'https://avatars.githubusercontent.com/u/999999',
              },
            };
          }
          if (auth === 'ghp_stranger') {
            return {
              data: {
                id: 888888,
                login: 'stranger',
                name: 'Random Stranger',
                email: 'stranger@example.com',
                avatar_url: '',
              },
            };
          }
          const err = new Error('Bad credentials');
          err.status = 401;
          throw err;
        },
      };
    }
  }

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(createGithubAuthRouter({ Octokit: FakeOctokit }));

  const { server, baseUrl } = await startTestApp(app);
  try {
    const badRes = await fetch(`${baseUrl}/api/auth/github/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'ghp_bad' }),
    });
    assert.equal(badRes.status, 401);

    const forbiddenRes = await fetch(`${baseUrl}/api/auth/github/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'ghp_stranger' }),
    });
    assert.equal(forbiddenRes.status, 403);

    const okRes = await fetch(`${baseUrl}/api/auth/github/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'ghp_admin' }),
    });
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.ok, true);
    assert.equal(body.githubLogin, 'maxadmin');
    assert.equal(body.role, 'developer');
    const setCookie = okRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${COOKIE_NAME}=`), 'Expected auth cookie to be set');
  } finally {
    if (prevAllowed === undefined) delete process.env.SUPER_ADMIN_EMAILS;
    else process.env.SUPER_ADMIN_EMAILS = prevAllowed;
    removeUserGithub('gh-999999');
    server.close();
  }
});

test('POST /api/sites/scaffold-astro creates repo, commits Astro files, and registers site', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-unit-tests';

  const calls = { createdInOrg: null, blobs: 0, updatedRef: null, upserted: null, savedToken: null };

  class FakeOctokit {
    constructor() {
      this.users = {
        getAuthenticated: async () => ({ data: { login: 'testdev' } }),
      };
      this.repos = {
        createForAuthenticatedUser: async (p) => ({
          data: {
            full_name: `testdev/${p.name}`,
            html_url: `https://github.com/testdev/${p.name}`,
            clone_url: `https://github.com/testdev/${p.name}.git`,
            default_branch: 'main',
            private: p.private,
          },
        }),
        createInOrg: async (p) => {
          calls.createdInOrg = p;
          return {
            data: {
              full_name: `${p.org}/${p.name}`,
              html_url: `https://github.com/${p.org}/${p.name}`,
              clone_url: `https://github.com/${p.org}/${p.name}.git`,
              default_branch: 'main',
              private: p.private,
            },
          };
        },
      };
      this.git = {
        getRef: async () => ({ data: { object: { sha: 'parent-sha-1' } } }),
        getCommit: async () => ({ data: { tree: { sha: 'base-tree-sha' } } }),
        createBlob: async () => {
          calls.blobs += 1;
          return { data: { sha: `blob-${calls.blobs}` } };
        },
        createTree: async () => ({ data: { sha: 'new-tree-sha' } }),
        createCommit: async () => ({ data: { sha: 'new-commit-sha' } }),
        updateRef: async (p) => {
          calls.updatedRef = p;
          return { data: {} };
        },
      };
    }
  }

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(createAstroScaffoldRouter({
    Octokit: FakeOctokit,
    upsertSite: (site) => {
      calls.upserted = site;
      return site;
    },
    setToken: (id, token) => {
      calls.savedToken = { id, token };
    },
  }));

  const jwt = signToken({ id: 'dev-test', email: 'dev@test.com', role: 'developer' });
  const { server, baseUrl } = await startTestApp(app);
  try {
    const res = await fetch(`${baseUrl}/api/sites/scaffold-astro`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${COOKIE_NAME}=${jwt}`,
      },
      body: JSON.stringify({
        owner: 'aMarketology',
        repoName: 'nodelkx-astro-demo',
        siteName: 'NodeLKX Demo',
        isPrivate: true,
        outputMode: 'server',
        accent: 'indigo',
        pat: 'ghp_explicit_test',
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.repository.fullName, 'aMarketology/nodelkx-astro-demo');
    assert.equal(body.site.framework, 'astro');
    assert.ok(calls.blobs >= 16);
    assert.equal(calls.updatedRef.sha, 'new-commit-sha');
    assert.equal(calls.createdInOrg.org, 'aMarketology');
    assert.equal(calls.savedToken.id, 'nodelkx-astro-demo');
  } finally {
    server.close();
  }
});
