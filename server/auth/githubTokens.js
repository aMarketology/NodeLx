const fs = require('fs');
const path = require('path');

/**
 * Per-user GitHub token store.
 *
 * Stored in content/.user-github-tokens.json (gitignored) so user OAuth/PAT
 * tokens never enter JWT cookies or Git version control.
 *
 * Shape:
 * {
 *   "<userId>": {
 *     "token": "gho_... | github_pat_...",
 *     "login": "octocat",
 *     "name": "The Octocat",
 *     "email": "octocat@github.com",
 *     "avatarUrl": "https://...",
 *     "updatedAt": "2026-..."
 *   }
 * }
 */
const DEFAULT_STORE_PATH = path.resolve(__dirname, '../../content/.user-github-tokens.json');

function readStore(storePath = DEFAULT_STORE_PATH) {
  try {
    const raw = JSON.parse(fs.readFileSync(storePath, 'utf-8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeStore(data, storePath = DEFAULT_STORE_PATH) {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(data, null, 2), 'utf-8');
}

function getUserGithub(userId, storePath = DEFAULT_STORE_PATH) {
  if (!userId) return null;
  const entry = readStore(storePath)[userId];
  return entry && entry.token ? entry : null;
}

function setUserGithub(userId, profile, storePath = DEFAULT_STORE_PATH) {
  if (!userId || !profile?.token) {
    throw new Error('userId and token are required');
  }
  const store = readStore(storePath);
  store[userId] = {
    token: profile.token,
    login: profile.login || '',
    name: profile.name || '',
    email: profile.email || '',
    avatarUrl: profile.avatarUrl || '',
    updatedAt: new Date().toISOString(),
  };
  writeStore(store, storePath);
  return store[userId];
}

function removeUserGithub(userId, storePath = DEFAULT_STORE_PATH) {
  if (!userId) return;
  const store = readStore(storePath);
  if (store[userId]) {
    delete store[userId];
    writeStore(store, storePath);
  }
}

module.exports = {
  getUserGithub,
  setUserGithub,
  removeUserGithub,
};
