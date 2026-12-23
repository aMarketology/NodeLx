import fs from 'node:fs/promises';
import path from 'node:path';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function parsePath(dotPath) {
  if (typeof dotPath !== 'string' || !dotPath.trim()) {
    throw new Error('Operation path must be a non-empty string');
  }
  const parts = dotPath.split('.').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (FORBIDDEN_KEYS.has(part)) throw new Error(`Forbidden path segment: ${part}`);
  }
  return parts;
}

function sanitizeValue(val) {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sanitizeValue);
  const clean = {};
  for (const [k, v] of Object.entries(val)) {
    if (FORBIDDEN_KEYS.has(k)) throw new Error(`Forbidden key: ${k}`);
    clean[k] = sanitizeValue(v);
  }
  return clean;
}

function getContainer(root, parts) {
  let cur = root;
  for (let i = 0; i < parts.length; i++) {
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      throw new Error(`Path "${parts.slice(0, i + 1).join('.')}" does not resolve to an object`);
    }
    cur = cur[parts[i]];
  }
  return cur;
}

/**
 * Apply ordered scalar/list operations (set, add, remove, reorder) safely.
 */
export function applyContentOps(content, ops) {
  if (!content || typeof content !== 'object') throw new Error('Base content must be an object');
  if (!Array.isArray(ops) || ops.length === 0) throw new Error('ops must be a non-empty array');

  const next = structuredClone(content);
  for (const op of ops) {
    const parts = parsePath(op.path);
    if (op.op === 'set') {
      const parent = getContainer(next, parts.slice(0, -1));
      const last = parts[parts.length - 1];
      parent[last] = sanitizeValue(op.value);
      continue;
    }

    const list = getContainer(next, parts);
    if (!Array.isArray(list)) {
      throw new Error(`Path "${op.path}" is not an array`);
    }

    if (op.op === 'add') {
      const cleanItem = sanitizeValue(op.item);
      if (
        list.length > 0 &&
        list[0] &&
        typeof list[0] === 'object' &&
        !Array.isArray(list[0]) &&
        cleanItem &&
        typeof cleanItem === 'object' &&
        !Array.isArray(cleanItem)
      ) {
        const allowedKeys = new Set(Object.keys(list[0]));
        for (const k of Object.keys(cleanItem)) {
          if (!allowedKeys.has(k)) throw new Error(`Unknown key "${k}" for item in "${op.path}"`);
        }
      }
      if (typeof op.index === 'number' && Number.isInteger(op.index)) {
        list.splice(Math.max(0, Math.min(list.length, op.index)), 0, cleanItem);
      } else {
        list.push(cleanItem);
      }
    } else if (op.op === 'remove') {
      if (!Number.isInteger(op.index) || op.index < 0 || op.index >= list.length) {
        throw new Error(`Remove index ${op.index} out of bounds`);
      }
      list.splice(op.index, 1);
    } else if (op.op === 'reorder') {
      const { fromIndex, toIndex } = op;
      if (
        !Number.isInteger(fromIndex) ||
        !Number.isInteger(toIndex) ||
        fromIndex < 0 ||
        fromIndex >= list.length ||
        toIndex < 0 ||
        toIndex >= list.length
      ) {
        throw new Error(`Reorder indices (${fromIndex} -> ${toIndex}) out of bounds`);
      }
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
    } else {
      throw new Error(`Unsupported op: ${op.op}`);
    }
  }
  return next;
}

/**
 * Load content/<page>.json — tries GitHub API when owner/repo are configured,
 * falls back to local disk content/<page>.json for instant local dev.
 */
export async function getContent(page, opts = {}) {
  const safePage = String(page || 'home').replace(/[^a-zA-Z0-9_-]/g, '');
  const owner = opts.owner ?? process.env.GITHUB_OWNER;
  const repo = opts.repo ?? process.env.GITHUB_REPO;
  const branch = opts.branch ?? process.env.GITHUB_BRANCH ?? 'main';
  const token = opts.token ?? process.env.GITHUB_TOKEN;
  const preferLocal = opts.preferLocal ?? (!owner || !repo);

  if (!preferLocal && owner && repo) {
    try {
      const headers = { Accept: 'application/vnd.github.raw+json', 'User-Agent': 'austin-web-lkx' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/contents/content/${safePage}.json?ref=${encodeURIComponent(branch)}`,
        { headers, cache: 'no-store' },
      );
      if (res.ok) return await res.json();
    } catch {
      // Fall back to local disk
    }
  }

  const contentDir = opts.contentDir || path.resolve(process.cwd(), 'content');
  const raw = await fs.readFile(path.join(contentDir, `${safePage}.json`), 'utf-8');
  return JSON.parse(raw);
}

/**
 * Write content/<page>.json locally (used in local dev when no remote repo is connected yet).
 */
export async function writeLocalContent(page, content, opts = {}) {
  const safePage = String(page || 'home').replace(/[^a-zA-Z0-9_-]/g, '');
  const contentDir = opts.contentDir || path.resolve(process.cwd(), 'content');
  await fs.mkdir(contentDir, { recursive: true });
  await fs.writeFile(
    path.join(contentDir, `${safePage}.json`),
    JSON.stringify(content, null, 2) + '\n',
    'utf-8',
  );
  return { ok: true, mode: 'local', page: safePage };
}
