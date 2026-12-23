const test = require('node:test');
const assert = require('node:assert/strict');
const { applyContentOps } = require('../server/contentOps');
const GitSync = require('../server/gitSync');
const { canAccessSite, filterSitesForUser } = require('../server/auth/siteAccess');

test('applyContentOps supports set, add, remove, and reorder safely', () => {
  const base = {
    hero: { title: 'Old' },
    faqs: [
      { question: 'Q1', answer: 'A1' },
      { question: 'Q2', answer: 'A2' },
    ],
  };

  const updated = applyContentOps(base, [
    { op: 'set', path: 'hero.title', value: 'New Title' },
    { op: 'add', path: 'faqs', item: { question: 'Q3', answer: 'A3' } },
    { op: 'reorder', path: 'faqs', fromIndex: 2, toIndex: 0 },
    { op: 'remove', path: 'faqs', index: 1 },
  ]);

  assert.equal(updated.hero.title, 'New Title');
  assert.deepEqual(
    updated.faqs.map((f) => f.question),
    ['Q3', 'Q2'],
  );
  // Original object must not be mutated
  assert.equal(base.faqs.length, 2);
});

test('applyContentOps rejects prototype pollution and unknown keys', () => {
  const base = { faqs: [{ question: 'Q1', answer: 'A1' }] };

  assert.throws(
    () => applyContentOps(base, [{ op: 'set', path: '__proto__.polluted', value: true }]),
    /Forbidden path segment/,
  );
  assert.throws(
    () => applyContentOps(base, [{ op: 'add', path: 'faqs', item: { question: 'Q2', evilKey: 'x' } }]),
    /Unknown key/,
  );
});

test('GitSync serializes concurrent writes per repo and retries once on 409 SHA conflict', async () => {
  const gs = new GitSync();
  const order = [];
  let attempts = 0;

  gs.clientFor = () => ({
    repos: {
      getContent: async () => ({ data: { sha: `sha-${attempts}` } }),
      createOrUpdateFileContents: async ({ path: p }) => {
        order.push(`start:${p}`);
        await new Promise((r) => setTimeout(r, 20));
        attempts += 1;
        if (p === 'content/home.json' && attempts === 1) {
          order.push(`conflict:${p}`);
          const err = new Error('SHA does not match');
          err.status = 409;
          throw err;
        }
        order.push(`done:${p}`);
        return { data: { commit: { sha: `commit-${attempts}`, html_url: 'https://github.com/test' } } };
      },
    },
  });

  const site = { id: 'demo', repo: 'ironoak-texas/demo', branch: 'main' };
  const [r1, r2] = await Promise.all([
    gs.commitFile(site, 'content/home.json', '{}', 'msg1'),
    gs.commitFile(site, 'content/blog.json', '{}', 'msg2'),
  ]);

  assert.equal(r1.sha, 'commit-2');
  assert.equal(r2.sha, 'commit-3');
  // Second write must not start until first write (including retry) finishes
  assert.ok(order.indexOf('done:content/home.json') < order.indexOf('start:content/blog.json'));
});

test('siteAccess enforces super-admin vs per-client site scoping', () => {
  const superAdmin = { role: 'developer', siteIds: ['*'] };
  const client = { role: 'client', siteIds: ['williamb-construction', 'modernparking-website'] };

  assert.equal(canAccessSite(superAdmin, 'any-site', { write: true }), true);
  assert.equal(canAccessSite(client, 'williamb-construction', { write: true }), true);
  assert.equal(canAccessSite(client, 'spindler-construction', { write: false }), false);
  // Modern Parking production has blockMainCommits: true → client cannot write to it
  assert.equal(canAccessSite(client, 'modernparking-website', { write: true }), false);

  const visible = filterSitesForUser(client, [
    { id: 'williamb-construction' },
    { id: 'spindler-construction' },
  ]);
  assert.deepEqual(visible.map((s) => s.id), ['williamb-construction']);
});
