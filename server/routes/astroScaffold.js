const express = require('express');
const { Octokit } = require('@octokit/rest');
const { requireAuth, requireRole } = require('../auth/middleware');
const { resolveUserGithubToken } = require('./githubAuth');
const { generateAstroSiteFiles, sanitizeSlug } = require('../astroTemplate');
const { upsertSite, idFromRepo } = require('../sites');
const { setToken } = require('../siteTokens');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Push a map of files in a single atomic commit using the GitHub Git Data API.
 */
async function commitFileMap(octokit, { owner, repo, branch, files, message }) {
  // auto_init on a brand-new repo can take a moment before heads/<branch> is readable
  let refData = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await octokit.git.getRef({ owner, repo, ref: `heads/${branch}` });
      refData = res.data;
      break;
    } catch (err) {
      if (attempt === 4) throw err;
      await sleep(500 * (attempt + 1));
    }
  }

  const parentCommitSha = refData.object.sha;
  const { data: parentCommit } = await octokit.git.getCommit({
    owner,
    repo,
    commit_sha: parentCommitSha,
  });

  const treeEntries = [];
  for (const [filePath, content] of Object.entries(files)) {
    const { data: blob } = await octokit.git.createBlob({
      owner,
      repo,
      content: Buffer.from(content, 'utf-8').toString('base64'),
      encoding: 'base64',
    });
    treeEntries.push({
      path: filePath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  const { data: newTree } = await octokit.git.createTree({
    owner,
    repo,
    base_tree: parentCommit.tree.sha,
    tree: treeEntries,
  });

  const { data: newCommit } = await octokit.git.createCommit({
    owner,
    repo,
    message,
    tree: newTree.sha,
    parents: [parentCommitSha],
  });

  await octokit.git.updateRef({
    owner,
    repo,
    ref: `heads/${branch}`,
    sha: newCommit.sha,
  });

  return newCommit.sha;
}

function getNodelxPublicUrl(req) {
  if (process.env.NODELX_PUBLIC_URL) {
    return process.env.NODELX_PUBLIC_URL.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return host ? `${proto}://${host}` : 'https://nodelx-production.up.railway.app';
}

function createAstroScaffoldRouter(deps = {}) {
  const router = express.Router();

  // POST /api/sites/scaffold-astro → create a real GitHub repo + push Astro + NodeLKX starter + register site
  router.post('/api/sites/scaffold-astro', requireAuth, requireRole('developer'), async (req, res) => {
    const {
      owner: requestedOwner,
      repoName: rawRepoName,
      siteName,
      subtitle,
      isPrivate = true,
      outputMode = 'server',
      accent = 'indigo',
      capabilities,
      pat,
    } = req.body || {};

    const repoName = sanitizeSlug(rawRepoName);
    if (!repoName || !/^[a-z0-9][a-z0-9._-]{0,99}$/.test(repoName)) {
      return res.status(400).json({
        error: 'Please enter a valid repository name (letters, numbers, hyphens).',
      });
    }

    const explicitPat = typeof pat === 'string' && pat.trim() ? pat.trim() : null;
    const resolved = explicitPat
      ? { token: explicitPat, source: 'explicit' }
      : resolveUserGithubToken(req.user);

    if (!resolved?.token) {
      return res.status(401).json({
        error: 'No GitHub credentials connected. Sign in with GitHub or connect your GitHub PAT first.',
      });
    }

    const OctokitCtor = deps.Octokit || Octokit;
    const octokit = new OctokitCtor({ auth: resolved.token });

    try {
      const { data: ghUser } = await octokit.users.getAuthenticated();
      const targetOwner = (requestedOwner && String(requestedOwner).trim()) || ghUser.login;
      const isPersonal = targetOwner.toLowerCase() === ghUser.login.toLowerCase();

      const description = (subtitle && String(subtitle).trim())
        || `${siteName || repoName} — Astro site powered by NodeLKX`;

      const createPayload = {
        name: repoName,
        description,
        private: Boolean(isPrivate),
        auto_init: true,
      };

      const { data: createdRepo } = isPersonal
        ? await octokit.repos.createForAuthenticatedUser(createPayload)
        : await octokit.repos.createInOrg({ org: targetOwner, ...createPayload });

      const fullName = createdRepo.full_name || `${targetOwner}/${repoName}`;
      const defaultBranch = createdRepo.default_branch || 'main';
      const siteId = idFromRepo(fullName) || repoName;

      const mergedCapabilities = {
        text: true,
        imageEditing: true,
        blog: false,
        theme: true,
        menu: true,
        speed: true,
        ...(capabilities && typeof capabilities === 'object' ? capabilities : {}),
      };

      const files = generateAstroSiteFiles({
        siteId,
        siteName: (siteName && String(siteName).trim()) || repoName,
        subtitle: description,
        owner: targetOwner,
        repo: repoName,
        branch: defaultBranch,
        outputMode: outputMode === 'static' ? 'static' : 'server',
        accent,
        nodelxUrl: getNodelxPublicUrl(req),
        capabilities: mergedCapabilities,
      });

      const commitSha = await commitFileMap(octokit, {
        owner: targetOwner,
        repo: repoName,
        branch: defaultBranch,
        files,
        message: 'feat: scaffold Astro + NodeLKX starter site',
      });

      const persistSite = deps.upsertSite || upsertSite;
      const persistToken = deps.setToken || setToken;

      const site = persistSite({
        id: siteId,
        name: (siteName && String(siteName).trim()) || repoName,
        subtitle: description,
        framework: 'astro',
        outputMode: outputMode === 'static' ? 'static' : 'server',
        repo: fullName,
        branch: defaultBranch,
        liveUrl: '',
        adminUrl: '/admin/editor',
        status: 'draft',
        capabilities: mergedCapabilities,
      });

      persistToken(siteId, resolved.token);

      return res.status(201).json({
        ok: true,
        site,
        repository: {
          owner: targetOwner,
          name: repoName,
          fullName,
          htmlUrl: createdRepo.html_url || `https://github.com/${fullName}`,
          cloneUrl: createdRepo.clone_url || `https://github.com/${fullName}.git`,
          defaultBranch,
          private: Boolean(createdRepo.private),
          commitSha,
        },
        fileCount: Object.keys(files).length,
      });
    } catch (err) {
      const status = err.status === 422 ? 409 : (err.status === 401 || err.status === 403 ? err.status : 500);
      let message = err.message || 'Failed to scaffold Astro repository';
      if (err.status === 422) {
        message = `Repository "${repoName}" already exists under this GitHub owner, or the name is not allowed.`;
      } else if (err.status === 403) {
        message = 'Your GitHub token does not have permission to create repositories (needs "repo" scope or "Administration: Read and write" + "Contents: Read and write").';
      }
      return res.status(status).json({ error: message });
    }
  });

  return router;
}

module.exports = {
  createAstroScaffoldRouter,
  commitFileMap,
};
