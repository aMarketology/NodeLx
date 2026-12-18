/**
 * NodeLx Admin API client.
 * All requests use `credentials: 'include'` so the auth cookie set by the
 * Express backend (http://localhost:9000) is sent automatically.
 */
 const BASE = ''; // same-origin; Vite dev proxies /api to :9000

import { logRequest, logResponse } from './debugLog';

async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const url = BASE + path;
  const started = Date.now();

  let body;
  try {
    body = options.body ? JSON.parse(options.body) : undefined;
  } catch {
    body = options.body;
  }

  logRequest({ method, url, body });

  let res;
  try {
    res = await fetch(BASE + path, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
  } catch (err) {
    logResponse({ method, url, status: 0, error: err.message, durationMs: Date.now() - started });
    throw err;
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  logResponse({
    method,
    url,
    status: res.status,
    body: data,
    durationMs: Date.now() - started,
  });

  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  // ── Auth ──────────────────────────────────────────────
  me: () => request('/api/auth/me'),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  githubConfig: () => request('/api/auth/github/config'),
  loginWithGithubToken: (payload) =>
    request('/api/auth/github/token', { method: 'POST', body: JSON.stringify(payload) }),
  connectGithub: (payload) =>
    request('/api/auth/github/connect', { method: 'POST', body: JSON.stringify(payload) }),
  listGithubOwners: () => request('/api/github/owners'),

  // ── Sites ─────────────────────────────────────────────
  listSites: () => request('/api/sites'),
  auditSites: () => request('/api/sites/audit'),
  createSite: (payload) => request('/api/sites', { method: 'POST', body: JSON.stringify(payload) }),
  scaffoldAstroSite: (payload) =>
    request('/api/sites/scaffold-astro', { method: 'POST', body: JSON.stringify(payload) }),
    verifySite: (id, pat) =>
      request(`/api/sites/${encodeURIComponent(id)}/verify`, {
        method: 'POST',
        body: JSON.stringify({ pat }),
      }),
    saveSitePat: (id, pat) =>
      request(`/api/sites/${encodeURIComponent(id)}/pat`, {
        method: 'POST',
        body: JSON.stringify({ pat }),
      }),
    installSiteModule: (id, module) =>
      request(`/api/sites/${encodeURIComponent(id)}/install-module`, {
        method: 'POST',
        body: JSON.stringify({ module }),
      }),
    updateSite: (id, fields) =>
      request(`/api/sites/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(fields),
      }),
    deleteSite: (id) => request(`/api/sites/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // ── Editor ────────────────────────────────────────────
    editorContext: (pageId) => request(`/api/editor/site?page=${encodeURIComponent(pageId)}`),
    saveContent: (pageId, payload) =>
      request(`/api/content/${encodeURIComponent(pageId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),

    // ── Editor bridge (cookie auth) — read/write the client's GitHub content ──
    // Diagnose the client site's CSP (frame-ancestors) to see if NodeLx can iframe it.
    diagnoseEditor: (pageId) => request(`/api/editor/diagnose?page=${encodeURIComponent(pageId)}`),
    // Read the client's content/<page>.json from GitHub (for the editor sidebar).
    readEditorContent: (siteId, page) =>
      request(`/api/editor/content/${encodeURIComponent(siteId)}/${encodeURIComponent(page)}`),
    // Publish the full content object back to the client repo (commit + revalidate).
    publishEditorContent: (siteId, page, content, authorEmail) =>
      request(`/api/editor/content/${encodeURIComponent(siteId)}/${encodeURIComponent(page)}`, {
        method: 'PUT',
        body: JSON.stringify({ content, authorEmail, revalidatePaths: ['/'] }),
      }),
  };