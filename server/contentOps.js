/**
 * Safe, schema-aware content mutation engine for Austin-Web LKX.
 *
 * Supports:
 *   - { op: 'set',     path: 'hero.title', value: 'New Title' }
 *   - { op: 'add',     path: 'features',   item: { title: '...', description: '...' }, index?: number }
 *   - { op: 'remove',  path: 'features',   index: 1 }
 *   - { op: 'reorder', path: 'features',   fromIndex: 2, toIndex: 0 }
 *
 * Rejects prototype-pollution keys (__proto__, constructor, prototype),
 * unknown keys on typed objects when template keys exist, and out-of-bounds indices.
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parsePath(dotPath) {
  if (typeof dotPath !== 'string' || !dotPath.trim()) {
    throw new Error('Operation path must be a non-empty string');
  }
  const parts = dotPath.split('.').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (FORBIDDEN_KEYS.has(part)) {
      throw new Error(`Forbidden path segment: ${part}`);
    }
  }
  return parts;
}

function sanitizeValue(val) {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sanitizeValue);
  const clean = {};
  for (const [k, v] of Object.entries(val)) {
    if (FORBIDDEN_KEYS.has(k)) {
      throw new Error(`Forbidden key in payload: ${k}`);
    }
    clean[k] = sanitizeValue(v);
  }
  return clean;
}

function getContainer(root, parts) {
  let cur = root;
  for (let i = 0; i < parts.length; i++) {
    const key = parts[i];
    if (cur === null || cur === undefined || typeof cur !== 'object') {
      throw new Error(`Path "${parts.slice(0, i + 1).join('.')}" does not resolve to an object`);
    }
    cur = cur[key];
  }
  return cur;
}

/**
 * Apply an ordered array of content operations to a deep clone of `content`.
 * @param {object} content
 * @param {Array<object>} ops
 * @returns {object} updated content object
 */
function applyContentOps(content, ops) {
  if (!content || typeof content !== 'object') {
    throw new Error('Base content must be a JSON object');
  }
  if (!Array.isArray(ops) || ops.length === 0) {
    throw new Error('ops must be a non-empty array');
  }

  const next = structuredClone(content);

  for (const op of ops) {
    if (!op || typeof op !== 'object') {
      throw new Error('Each operation must be an object');
    }
    const parts = parsePath(op.path);

    if (op.op === 'set') {
      const parent = getContainer(next, parts.slice(0, -1));
      const last = parts[parts.length - 1];
      if (!parent || typeof parent !== 'object') {
        throw new Error(`Cannot set "${op.path}": parent is not an object`);
      }
      parent[last] = sanitizeValue(op.value);
      continue;
    }

    const list = getContainer(next, parts);
    if (!Array.isArray(list)) {
      throw new Error(`Path "${op.path}" is not an array (required for "${op.op}")`);
    }

    if (op.op === 'add') {
      if (op.item === undefined) {
        throw new Error(`"add" on "${op.path}" requires an item`);
      }
      const cleanItem = sanitizeValue(op.item);
      // If existing items are plain objects, reject unknown keys to protect layout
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
          if (!allowedKeys.has(k)) {
            throw new Error(`Unknown key "${k}" for item in "${op.path}"`);
          }
        }
      }
      if (typeof op.index === 'number' && Number.isInteger(op.index)) {
        const idx = Math.max(0, Math.min(list.length, op.index));
        list.splice(idx, 0, cleanItem);
      } else {
        list.push(cleanItem);
      }
    } else if (op.op === 'remove') {
      if (!Number.isInteger(op.index) || op.index < 0 || op.index >= list.length) {
        throw new Error(`"remove" index ${op.index} out of bounds for "${op.path}" (length ${list.length})`);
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
        throw new Error(`"reorder" indices (${fromIndex} -> ${toIndex}) out of bounds for "${op.path}"`);
      }
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
    } else {
      throw new Error(`Unsupported operation: ${op.op}`);
    }
  }

  return next;
}

module.exports = {
  applyContentOps,
  parsePath,
};
