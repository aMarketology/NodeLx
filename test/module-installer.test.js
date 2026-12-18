const test = require('node:test');
const assert = require('node:assert/strict');
const { getModuleFiles, installModuleForSite } = require('../server/moduleInstaller');

test('getModuleFiles only generates missing files and respects Astro vs Next.js', () => {
  const nextRes = getModuleFiles('blog', {
    site: { id: 'demo', name: 'Demo Site', capabilities: {} },
    framework: 'Next.js',
    existingPaths: ['src/app/page.tsx', 'content/blog.json'],
  });
  assert.equal(nextRes.files['content/blog.json'], undefined, 'Should not overwrite existing content/blog.json');
  assert.ok(nextRes.files['src/app/admin/blog/page.tsx'], 'Should generate Next.js blog editor page');
  assert.equal(nextRes.sitePatch.capabilities.blog, true);

  const astroRes = getModuleFiles('blog', {
    site: { id: 'astro-demo', name: 'Astro Demo', capabilities: {} },
    framework: 'Astro',
    existingPaths: ['astro.config.mjs'],
  });
  assert.ok(astroRes.files['content/blog.json']);
  assert.ok(astroRes.files['src/pages/admin/blog.astro']);
});

test('installModuleForSite rejects invalid PAT and respects blockMainCommits', async () => {
  const badSync = {
    verifyRepo: async () => ({ ok: false, error: 'Bad credentials' }),
  };

  await assert.rejects(
    () => installModuleForSite({
      site: { id: 'spindler', repo: 'ironoak-texas/spindler-constructionv3' },
      moduleKey: 'blog',
      gitSync: badSync,
    }),
    (err) => err.status === 401 && /Invalid or missing PAT/i.test(err.message),
  );

  await assert.rejects(
    () => installModuleForSite({
      site: { id: 'modern', repo: 'ironoak-texas/modernparking-website', blockMainCommits: true },
      moduleKey: 'theme',
      gitSync: badSync,
    }),
    (err) => err.status === 409 && /blocked/i.test(err.message),
  );
});

test('installModuleForSite commits missing files when PAT is valid', async () => {
  const committed = [];
  let updatedPatch = null;

  const mockGitSync = {
    verifyRepo: async () => ({ ok: true }),
    resolveTarget: () => ({ owner: 'ironoak-texas', repo: 'demo-site', branch: 'main' }),
    clientFor: () => ({
      git: {
        getRef: async () => ({ data: { object: { sha: 'ref-sha' } } }),
        getTree: async () => ({ data: { tree: [{ path: 'next.config.mjs' }, { path: 'src/app/page.tsx' }] } }),
      },
    }),
    commitFile: async (_site, filePath) => {
      committed.push(filePath);
    },
  };

  const result = await installModuleForSite({
    site: { id: 'demo-site', name: 'Demo Site', repo: 'ironoak-texas/demo-site', capabilities: {} },
    moduleKey: 'imageEditing',
    gitSync: mockGitSync,
    authorEmail: 'max@amarketology.com',
    updateSiteFn: (id, patch) => {
      updatedPatch = { id, patch };
      return { id, ...patch };
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(committed.sort(), [
    'src/app/api/admin/upload/route.ts',
    'src/components/ImageSwapModal.tsx',
  ]);
  assert.equal(updatedPatch.patch.capabilities.imageEditing, true);
});
