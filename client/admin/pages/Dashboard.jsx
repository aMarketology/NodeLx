import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../api';

const MODULE_ORDER = [
  { key: 'text', label: 'Text editing' },
  { key: 'imageEditing', label: 'Image swapping' },
  { key: 'blog', label: 'Blog editor' },
  { key: 'theme', label: 'Theme editor (fonts + colors)' },
  { key: 'menu', label: 'Menu / navigation editor' },
  { key: 'speed', label: 'Image speed (resize on upload)' },
];

const STATUS_STYLE = {
  installed: {
    icon: '✓',
    tag: 'Installed',
    color: '#047857',
    bg: 'rgba(5, 150, 105, 0.1)',
    border: 'rgba(5, 150, 105, 0.28)',
  },
  partial: {
    icon: '◐',
    tag: 'Partial',
    color: '#b45309',
    bg: 'rgba(217, 119, 6, 0.1)',
    border: 'rgba(217, 119, 6, 0.28)',
  },
  missing: {
    icon: '✕',
    tag: 'Not installed',
    color: '#991b1b',
    bg: 'rgba(220, 38, 38, 0.06)',
    border: 'rgba(220, 38, 38, 0.2)',
  },
  unverified: {
    icon: '—',
    tag: 'PAT needed',
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.08)',
    border: 'rgba(100, 116, 139, 0.2)',
  },
};

function isUnderConstruction(site) {
  return (
    site.status === 'coming-soon' ||
    site.status === 'under-construction' ||
    site.status === 'draft' ||
    site.environment === 'staging' ||
    site.environment === 'under-construction'
  );
}

function statusLabel(site) {
  if (site.status === 'coming-soon') return 'Coming Soon';
  if (site.status === 'under-construction' || site.environment === 'under-construction') return 'Under Construction';
  if (site.environment === 'staging') return 'Staging';
  if (site.status === 'live' || site.liveUrl) return 'Live';
  return 'Draft';
}

function formatRelativeTime(iso) {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

function SiteCard({ site, audit, auditing, onRefresh }) {
  const pageId = site.pageId || `${site.id}-home`;
  const initial = (site.name || '?').charAt(0).toUpperCase();
  const isLive = !isUnderConstruction(site) && (site.status === 'live' || Boolean(site.liveUrl));
  const editUrl = site.adminUrl || (site.liveUrl ? `${site.liveUrl.replace(/\/$/, '')}/admin` : null);
  const isExternalAdmin = Boolean(editUrl && /^https?:\/\//i.test(editUrl));
  const framework = audit?.framework || site.framework || null;

  const [showPatForm, setShowPatForm] = useState(false);
  const [patInput, setPatInput] = useState('');
  const [patBusy, setPatBusy] = useState(false);
  const [installingKey, setInstallingKey] = useState(null);
  const [notice, setNotice] = useState(null); // { kind: 'success' | 'error', msg }

  const handleSavePat = async (e) => {
    e.preventDefault();
    if (!patInput.trim()) return;
    setPatBusy(true);
    setNotice(null);
    try {
      const res = await api.saveSitePat(site.id, patInput.trim());
      setPatInput('');
      setShowPatForm(false);
      setNotice({ kind: 'success', msg: `PAT verified & saved for ${res.fullName}. Re-scanning…` });
      await onRefresh();
    } catch (err) {
      setNotice({ kind: 'error', msg: err.message });
    } finally {
      setPatBusy(false);
    }
  };

  const handleInstall = async (moduleKey, label) => {
    setInstallingKey(moduleKey);
    setNotice(null);
    try {
      const res = await api.installSiteModule(site.id, moduleKey);
      const count = res.committedFiles?.length || 0;
      setNotice({
        kind: 'success',
        msg: count > 0
          ? `Installed ${label} (${count} file${count === 1 ? '' : 's'} committed: ${res.committedFiles.join(', ')})`
          : `Enabled ${label} in NodeLKX config.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({ kind: 'error', msg: err.message });
    } finally {
      setInstallingKey(null);
    }
  };

  const patValid = Boolean(audit?.patOk);

  const cardHeaderContent = (
    <>
      <div className="site-thumb">
        {site.thumbnail ? (
          <img src={site.thumbnail} alt="" />
        ) : (
          <span>{initial}</span>
        )}
      </div>
      <div className="site-body">
        <div className="site-name">{site.name}</div>
        <div className="site-subtitle">{site.subtitle || site.repo || 'Repo not connected yet'}</div>
        <div className="site-meta">
          <span className={`status-badge ${isLive ? 'status-live' : 'status-draft'}`}>
            {statusLabel(site)}
          </span>
          {framework ? (
            <span className="status-badge status-live" style={{ textTransform: 'capitalize' }}>
              {framework}
            </span>
          ) : null}
          {site.blockMainCommits ? (
            <span className="status-badge status-draft">Client server (protected)</span>
          ) : null}
          {site.contentStore === 'supabase' ? (
            <span className="status-badge status-live">Supabase store</span>
          ) : null}
          <span className="site-repo">{site.repo || ''}</span>
        </div>
      </div>
    </>
  );

  return (
    <div className="site-card">
      {isExternalAdmin ? (
        <a
          className="site-card-link"
          href={editUrl}
          target="_blank"
          rel="noreferrer"
          title={`Open ${site.name} admin panel (${editUrl})`}
        >
          {cardHeaderContent}
        </a>
      ) : (
        <Link
          className="site-card-link"
          to={site.repo ? `/admin/editor?page=${encodeURIComponent(pageId)}` : '/admin/new-astro'}
        >
          {cardHeaderContent}
        </Link>
      )}

      {/* PAT Verification + NodeLKX Installation Debugger */}
      <div
        style={{
          padding: '0.75rem 1rem',
          borderTop: '1px solid rgba(100, 116, 139, 0.14)',
          fontSize: '0.78rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
        }}
      >
        {/* PAT Health Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            flexWrap: 'wrap',
            padding: '0.45rem 0.6rem',
            borderRadius: '6px',
            background: patValid ? 'rgba(5, 150, 105, 0.09)' : 'rgba(220, 38, 38, 0.08)',
            border: patValid ? '1px solid rgba(5, 150, 105, 0.25)' : '1px solid rgba(220, 38, 38, 0.25)',
          }}
        >
          {auditing && !audit ? (
            <span style={{ opacity: 0.7 }}>Checking PAT &amp; scanning repo…</span>
          ) : patValid ? (
            <span style={{ color: '#047857', fontWeight: 700 }}>
              ✓ PAT Valid · {audit.contentFiles?.length || 0} JSONs · {audit.installedCount}/{audit.totalModules} ready
            </span>
          ) : (
            <span style={{ color: '#991b1b', fontWeight: 700 }}>
              ✕ PAT Invalid — {audit?.patErr || (site.repo ? 'Token cannot read repo' : 'No repo connected')}
            </span>
          )}

          {site.repo ? (
            <button
              type="button"
              onClick={() => setShowPatForm((v) => !v)}
              style={{
                padding: '3px 9px',
                borderRadius: '5px',
                border: '1px solid currentColor',
                background: 'transparent',
                color: patValid ? '#047857' : '#991b1b',
                fontSize: '0.7rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {showPatForm ? 'Cancel' : patValid ? 'Rotate PAT' : 'Fix PAT'}
            </button>
          ) : null}
        </div>

        {/* Inline PAT Fix Form */}
        {showPatForm && site.repo && (
          <form onSubmit={handleSavePat} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <input
              type="password"
              value={patInput}
              onChange={(e) => setPatInput(e.target.value)}
              placeholder="Paste GitHub PAT (github_pat_… or ghp_…)"
              autoComplete="off"
              style={{
                flex: 1,
                padding: '0.4rem 0.55rem',
                borderRadius: '6px',
                border: '1px solid rgba(100,116,139,0.35)',
                fontSize: '0.76rem',
                background: 'transparent',
                color: 'inherit',
              }}
            />
            <button
              type="submit"
              disabled={patBusy}
              style={{
                padding: '0.42rem 0.7rem',
                borderRadius: '6px',
                border: 'none',
                background: '#0f172a',
                color: '#fff',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {patBusy ? 'Verifying…' : 'Verify & Save'}
            </button>
          </form>
        )}

        {notice && (
          <div
            style={{
              padding: '0.4rem 0.6rem',
              borderRadius: '6px',
              fontSize: '0.74rem',
              background: notice.kind === 'success' ? 'rgba(5, 150, 105, 0.12)' : 'rgba(220, 38, 38, 0.1)',
              color: notice.kind === 'success' ? '#047857' : '#991b1b',
              wordBreak: 'break-word',
            }}
          >
            {notice.msg}
          </div>
        )}

        {audit?.core ? (
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.71rem', opacity: 0.85, alignItems: 'center' }}>
            <span>{audit.core.cmsLib ? '✓' : '✕'} lib/cms</span>
            <span>{audit.core.revalidateApi ? '✓' : '✕'} /api/revalidate</span>
            <span>{audit.core.adminDashboard ? '✓' : '✕'} /admin routes</span>
            {audit.lastActivityAt ? (
              <span
                style={{ marginLeft: 'auto', fontWeight: 600 }}
                title={audit.lastCommitMessage || audit.lastActivityAt}
              >
                {audit.lastDeploymentAt ? 'Deployed' : 'Pushed'} {formatRelativeTime(audit.lastActivityAt)}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Per-Module Diagnostics + Install Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {MODULE_ORDER.map(({ key, label }) => {
            const mod = audit?.modules?.[key];
            const st = mod?.status || (patValid ? 'missing' : 'unverified');
            const style = STATUS_STYLE[st] || STATUS_STYLE.unverified;
            const detail = mod?.detail || (
              !site.repo
                ? 'Waiting for repository scaffold'
                : audit?.patErr
                  ? 'Fix PAT above to verify & install'
                  : auditing
                    ? 'Checking…'
                    : 'Not verified'
            );

            const needsInstall = st !== 'installed';
            const canInstall =
              needsInstall &&
              (key === 'speed' || (patValid && !site.blockMainCommits));
            const disabledReason = !patValid && key !== 'speed'
              ? 'Valid PAT required to install'
              : site.blockMainCommits && key !== 'speed'
                ? 'Protected client server (install on staging)'
                : '';

            return (
              <div
                key={key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                  padding: '0.38rem 0.55rem',
                  borderRadius: '6px',
                  background: style.bg,
                  border: `1px solid ${style.border}`,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                    <span style={{ color: style.color }}>{style.icon}</span>
                    <span>{label}</span>
                  </div>
                  <div style={{ fontSize: '0.7rem', opacity: 0.8, wordBreak: 'break-word' }}>{detail}</div>
                </div>

                {st === 'installed' ? (
                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: style.color,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Installed
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!canInstall || installingKey === key}
                    title={disabledReason || `Install ${label} to ${site.repo || site.name}`}
                    onClick={() => handleInstall(key, label)}
                    style={{
                      flexShrink: 0,
                      padding: '4px 10px',
                      borderRadius: '5px',
                      border: 'none',
                      background: canInstall ? '#0f172a' : 'rgba(100, 116, 139, 0.25)',
                      color: canInstall ? '#ffffff' : 'rgba(100, 116, 139, 0.85)',
                      fontSize: '0.71rem',
                      fontWeight: 600,
                      cursor: canInstall ? 'pointer' : 'not-allowed',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {installingKey === key ? 'Installing…' : 'Install'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {!site.repo ? (
          <div>
            <Link to="/admin/new-astro" style={{ fontWeight: 600, fontSize: '0.78rem' }}>
              → Spin up Astro repo on GitHub
            </Link>
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          padding: '0.6rem 1rem',
          borderTop: '1px solid rgba(100, 116, 139, 0.14)',
          fontSize: '0.76rem',
          flexWrap: 'wrap',
        }}
      >
        {isExternalAdmin ? (
          <a
            href={editUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary"
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem', textDecoration: 'none' }}
          >
            Open /admin ↗
          </a>
        ) : site.repo ? (
          <Link
            to={`/admin/editor?page=${encodeURIComponent(pageId)}`}
            className="btn btn-primary"
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem', textDecoration: 'none' }}
          >
            Open Editor
          </Link>
        ) : (
          <Link
            to="/admin/new-astro"
            className="btn btn-primary"
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem', textDecoration: 'none' }}
          >
            Spin Up Repo
          </Link>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {site.liveUrl ? (
            <a
              href={site.liveUrl}
              target="_blank"
              rel="noreferrer"
              style={{ fontWeight: 600, opacity: 0.85 }}
            >
              Live ↗
            </a>
          ) : null}
          {site.repo ? (
            <Link
              to={`/admin/editor?page=${encodeURIComponent(pageId)}`}
              style={{ fontWeight: 600, opacity: 0.7 }}
              title="Open inside NodeLKX JSON/iframe debugger"
            >
              Debug
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [sites, setSites] = useState(null);
  const [audits, setAudits] = useState({});
  const [auditing, setAuditing] = useState(false);
  const [sortMode, setSortMode] = useState('recent'); // 'recent' | 'az'
  const [error, setError] = useState('');

  const runAudit = async () => {
    setAuditing(true);
    try {
      const data = await api.auditSites();
      if (data?.audits) setAudits(data.audits);
    } catch (err) {
      console.warn('Site audit failed:', err.message);
    } finally {
      setAuditing(false);
    }
  };

  const load = async () => {
    try {
      const { sites: list } = await api.listSites();
      setSites(list);
    } catch (err) {
      setError(err.message);
    }
  };

  const refreshAll = async () => {
    await Promise.all([load(), runAudit()]);
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const sortSites = (list) => {
    const copy = [...list];
    if (sortMode === 'az') {
      return copy.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    const tsOf = (s) => {
      const raw = audits[s.id]?.lastActivityAt || audits[s.id]?.lastPushAt || s.lastEdited || '';
      const t = Date.parse(raw);
      return Number.isNaN(t) ? 0 : t;
    };
    return copy.sort((a, b) => {
      const diff = tsOf(b) - tsOf(a);
      return diff !== 0 ? diff : (a.name || '').localeCompare(b.name || '');
    });
  };

  const liveSites = sortSites((sites || []).filter((s) => !isUnderConstruction(s)));
  const upcomingSites = sortSites((sites || []).filter((s) => isUnderConstruction(s)));

  return (
    <Layout
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setSortMode((m) => (m === 'az' ? 'recent' : 'az'))}
            title="Toggle sort between A–Z and most recent successful GitHub deployment/push"
          >
            {sortMode === 'az' ? 'Sort: A–Z' : 'Sort: Recent Deploy ↓'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={runAudit}
            disabled={auditing}
          >
            {auditing ? 'Scanning Repos…' : '↻ Audit Repos'}
          </button>
          <Link to="/admin/speed" className="btn btn-ghost">Image Speed</Link>
          <Link to="/admin/email" className="btn btn-ghost">Email campaigns</Link>
          <Link to="/admin/onboarding" className="btn btn-ghost">+ Connect Repo</Link>
          <Link to="/admin/new-astro" className="btn btn-primary">+ New Astro Site</Link>
        </>
      }
    >
      <div className="page-header">
        <h1 className="page-title">Your Websites</h1>
        <p className="page-subtitle">
          PAT health debugger, installation status, and one-click module installer for all active &amp; upcoming NodeLKX sites.
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {sites === null ? (
        <div className="loading">
          <div className="spinner" />
          <div>Loading sites…</div>
        </div>
      ) : sites.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🌐</div>
          <div className="empty-title">No websites yet</div>
          <div className="empty-text">Connect an existing repo or spin up a new Astro site.</div>
          <Link to="/admin/new-astro" className="btn btn-primary" style={{ marginTop: '1.25rem' }}>
            + Spin Up Astro Site
          </Link>
        </div>
      ) : (
        <>
          <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.85rem', opacity: 0.85 }}>
            Live Client Sites ({liveSites.length})
          </h2>
          <div className="grid" style={{ marginBottom: '2rem' }}>
            {liveSites.map((site) => (
              <SiteCard
                key={site.id}
                site={site}
                audit={audits[site.id]}
                auditing={auditing}
                onRefresh={refreshAll}
              />
            ))}
          </div>

          <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.85rem', opacity: 0.85 }}>
            Under Construction · Staging · Coming Soon ({upcomingSites.length})
          </h2>
          <div className="grid">
            {upcomingSites.map((site) => (
              <SiteCard
                key={site.id}
                site={site}
                audit={audits[site.id]}
                auditing={auditing}
                onRefresh={refreshAll}
              />
            ))}
            <Link to="/admin/new-astro" className="add-card">
              <div className="add-icon">+</div>
              <div>New Astro Site</div>
            </Link>
          </div>
        </>
      )}
    </Layout>
  );
}
