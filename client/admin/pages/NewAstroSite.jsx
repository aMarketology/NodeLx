import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../AuthContext';
import { api } from '../api';

const ACCENT_OPTIONS = [
  { key: 'indigo', label: 'Indigo', hex: '#4f46e5' },
  { key: 'emerald', label: 'Emerald', hex: '#059669' },
  { key: 'rose', label: 'Rose', hex: '#be123c' },
  { key: 'slate', label: 'Slate', hex: '#0f172a' },
  { key: 'amber', label: 'Amber', hex: '#d97706' },
];

const MODULE_OPTIONS = [
  { key: 'text', label: 'Inline text editing' },
  { key: 'imageEditing', label: 'Image swapping' },
  { key: 'theme', label: 'Theme controls' },
  { key: 'menu', label: 'Navigation / menu' },
  { key: 'blog', label: 'Blog editor' },
  { key: 'speed', label: 'Image speed optimizer' },
];

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export default function NewAstroSite() {
  const { connectGithub } = useAuth();

  const [ghState, setGhState] = useState({ loading: true, connected: false, owners: [], user: null, oauthEnabled: false, serverPatConfigured: false });
  const [connectPat, setConnectPat] = useState('');
  const [connecting, setConnecting] = useState(false);

  const [owner, setOwner] = useState('');
  const [siteName, setSiteName] = useState('');
  const [repoName, setRepoName] = useState('');
  const [repoTouched, setRepoTouched] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [outputMode, setOutputMode] = useState('server');
  const [accent, setAccent] = useState('indigo');
  const [capabilities, setCapabilities] = useState({
    text: true,
    imageEditing: true,
    theme: true,
    menu: true,
    blog: false,
    speed: true,
  });

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { kind, msg }
  const [result, setResult] = useState(null);

  const loadOwners = async () => {
    setGhState((s) => ({ ...s, loading: true }));
    try {
      const data = await api.listGithubOwners();
      setGhState({
        loading: false,
        connected: Boolean(data.connected),
        owners: data.owners || [],
        user: data.user || null,
        oauthEnabled: Boolean(data.oauthEnabled),
        serverPatConfigured: Boolean(data.serverPatConfigured),
      });
      if (data.owners?.length && !owner) {
        setOwner(data.owners[0].login);
      }
    } catch (err) {
      setGhState({
        loading: false,
        connected: false,
        owners: [],
        user: null,
        oauthEnabled: false,
        serverPatConfigured: false,
      });
      setStatus({ kind: 'error', msg: err.message });
    }
  };

  useEffect(() => {
    loadOwners();
  }, []);

  const handleSiteNameChange = (val) => {
    setSiteName(val);
    if (!repoTouched) {
      setRepoName(slugify(val));
    }
  };

  const handleConnectPat = async (e) => {
    e.preventDefault();
    if (!connectPat.trim()) return;
    setConnecting(true);
    setStatus(null);
    try {
      await connectGithub({ token: connectPat.trim() });
      setConnectPat('');
      await loadOwners();
      setStatus({ kind: 'success', msg: 'GitHub connected! Choose a repo name below to spin up your Astro site.' });
    } catch (err) {
      setStatus({ kind: 'error', msg: err.message });
    } finally {
      setConnecting(false);
    }
  };

  const handleConnectServer = async () => {
    setConnecting(true);
    setStatus(null);
    try {
      await connectGithub({ useServerToken: true });
      await loadOwners();
    } catch (err) {
      setStatus({ kind: 'error', msg: err.message });
    } finally {
      setConnecting(false);
    }
  };

  const toggleCap = (key) => {
    setCapabilities((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleScaffold = async (e) => {
    e.preventDefault();
    const cleanRepo = slugify(repoName);
    if (!cleanRepo) {
      return setStatus({ kind: 'error', msg: 'Please enter a valid repository name.' });
    }
    setBusy(true);
    setStatus({ kind: 'info', msg: `Creating GitHub repo ${owner ? `${owner}/` : ''}${cleanRepo} and pushing Astro + NodeLKX starter…` });
    try {
      const res = await api.scaffoldAstroSite({
        owner: owner || undefined,
        repoName: cleanRepo,
        siteName: siteName.trim() || cleanRepo,
        subtitle: subtitle.trim() || undefined,
        isPrivate,
        outputMode,
        accent,
        capabilities,
      });
      setResult(res);
      setStatus({ kind: 'success', msg: `Created ${res.repository.fullName} (${res.fileCount} files committed) and registered in NodeLKX.` });
    } catch (err) {
      setStatus({ kind: 'error', msg: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout
      actions={
        <Link to="/admin" className="btn btn-ghost">← Back to Dashboard</Link>
      }
    >
      <div className="page-header">
        <h1 className="page-title">Spin Up a New Astro Site</h1>
        <p className="page-subtitle">
          Creates a real GitHub repository pre-wired with Astro 5, React-island inline editing (<code>NodelxEditor</code>), and Git-backed <code>content/*.json</code>.
        </p>
      </div>

      <div className="card form-card" style={{ maxWidth: '720px' }}>
        {status && <div className={`alert alert-${status.kind}`}>{status.msg}</div>}

        {ghState.loading ? (
          <div className="loading">
            <div className="spinner" />
            <div>Checking GitHub credentials…</div>
          </div>
        ) : !ghState.connected ? (
          <div>
            <h3 style={{ marginTop: 0 }}>Connect GitHub to create repositories</h3>
            <p className="hint" style={{ marginBottom: '1rem' }}>
              Sign in with GitHub or paste a GitHub Personal Access Token with repository creation &amp; contents write access.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {ghState.oauthEnabled && (
                <a href="/api/auth/github" className="btn btn-primary btn-block" style={{ textAlign: 'center', textDecoration: 'none' }}>
                  Connect with GitHub OAuth
                </a>
              )}
              {ghState.serverPatConfigured && (
                <button type="button" className="btn btn-primary btn-block" onClick={handleConnectServer} disabled={connecting}>
                  {connecting ? 'Connecting…' : 'Use Workspace GitHub Credentials'}
                </button>
              )}
              <form onSubmit={handleConnectPat} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="connect-pat">GitHub Personal Access Token</label>
                  <input
                    id="connect-pat"
                    type="password"
                    value={connectPat}
                    onChange={(e) => setConnectPat(e.target.value)}
                    placeholder="ghp_… or github_pat_…"
                    autoComplete="off"
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-block" disabled={connecting}>
                  {connecting ? 'Verifying…' : 'Connect GitHub Token'}
                </button>
              </form>
            </div>
          </div>
        ) : result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <h2 style={{ margin: '0 0 0.25rem' }}>{result.site.name} is live on GitHub</h2>
              <p className="hint" style={{ margin: 0 }}>
                Committed {result.fileCount} Astro + NodeLKX files to <code>{result.repository.fullName}</code> ({result.repository.defaultBranch}).
              </p>
            </div>

            <div style={{ padding: '1rem', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.05)', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div>
                <strong>GitHub Repo:</strong>{' '}
                <a href={result.repository.htmlUrl} target="_blank" rel="noreferrer">
                  {result.repository.htmlUrl} ↗
                </a>
              </div>
              <div>
                <strong>Clone &amp; run locally:</strong>
                <pre style={{ margin: '0.4rem 0 0', padding: '0.6rem 0.8rem', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0', overflowX: 'auto', fontSize: '0.8rem' }}>
{`git clone ${result.repository.cloneUrl}
cd ${result.repository.name}
cp .env.example .env && npm install && npm run dev`}
                </pre>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Link
                to={`/admin/editor?page=${encodeURIComponent(`${result.site.id}-home`)}`}
                className="btn btn-primary"
              >
                Open in NodeLKX Editor
              </Link>
              <a
                href={result.repository.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-ghost"
              >
                View Repo on GitHub ↗
              </a>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setResult(null);
                  setStatus(null);
                  setSiteName('');
                  setRepoName('');
                  setRepoTouched(false);
                  setSubtitle('');
                }}
              >
                Create Another
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleScaffold}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', padding: '0.6rem 0.85rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.08)', fontSize: '0.85rem' }}>
              <span>
                Connected to GitHub as <strong>@{ghState.user?.login}</strong>
              </span>
              <span className="status-badge status-live">Ready</span>
            </div>

            <div className="field">
              <label htmlFor="siteName">Site Name</label>
              <input
                id="siteName"
                value={siteName}
                onChange={(e) => handleSiteNameChange(e.target.value)}
                placeholder="NodeLKX Official Site"
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '0.75rem' }}>
              <div className="field">
                <label htmlFor="owner">GitHub Owner / Org</label>
                <select
                  id="owner"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border, #d4c5b9)', background: 'transparent', color: 'inherit' }}
                >
                  {ghState.owners.map((o) => (
                    <option key={o.login} value={o.login}>
                      {o.login} ({o.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="repoName">Repository Name</label>
                <input
                  id="repoName"
                  value={repoName}
                  onChange={(e) => {
                    setRepoTouched(true);
                    setRepoName(e.target.value);
                  }}
                  placeholder="nodelkx-astro-site"
                  required
                />
                <div className="hint">
                  Will create <code>{owner || 'owner'}/{slugify(repoName) || 'repo-name'}</code>
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="subtitle">Tagline / Description</label>
              <input
                id="subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Clean, fast Astro site with inline NodeLKX editing"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="field">
                <label htmlFor="outputMode">Astro Rendering Mode</label>
                <select
                  id="outputMode"
                  value={outputMode}
                  onChange={(e) => setOutputMode(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border, #d4c5b9)', background: 'transparent', color: 'inherit' }}
                >
                  <option value="server">SSR (server) — instant live edits (Recommended)</option>
                  <option value="static">SSG (static) — rebuild on commit</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="visibility">Repository Visibility</label>
                <select
                  id="visibility"
                  value={isPrivate ? 'private' : 'public'}
                  onChange={(e) => setIsPrivate(e.target.value === 'private')}
                  style={{ width: '100%', padding: '0.65rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border, #d4c5b9)', background: 'transparent', color: 'inherit' }}
                >
                  <option value="private">Private repository</option>
                  <option value="public">Public repository</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>Accent Color</label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAccent(opt.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.4rem 0.75rem',
                      borderRadius: '999px',
                      border: accent === opt.key ? `2px solid ${opt.hex}` : '1px solid rgba(100,116,139,0.35)',
                      background: 'transparent',
                      color: 'inherit',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: accent === opt.key ? 700 : 500,
                    }}
                  >
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: opt.hex }} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Modular NodeLKX Capabilities</label>
              <div className="site-caps" style={{ marginTop: '0.35rem', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(100,116,139,0.2)' }}>
                {MODULE_OPTIONS.map((m) => (
                  <label key={m.key} className="cap-toggle">
                    <input
                      type="checkbox"
                      checked={Boolean(capabilities[m.key])}
                      onChange={() => toggleCap(m.key)}
                    />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? 'Creating Repo & Scaffolding Astro Site…' : 'Spin Up Astro Site on GitHub'}
            </button>
          </form>
        )}
      </div>
    </Layout>
  );
}
