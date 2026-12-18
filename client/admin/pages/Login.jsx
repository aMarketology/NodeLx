import React, { useEffect, useState } from 'react';
import { useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import Brand from '../components/Brand';
import { api } from '../api';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ghConfig, setGhConfig] = useState({ oauthEnabled: false });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const oauthErr = searchParams.get('error');
    if (oauthErr) {
      setError(`GitHub sign-in error: ${oauthErr.replace(/_/g, ' ')}`);
    }
    api.githubConfig().then(setGhConfig).catch(() => {});
  }, [searchParams]);

  if (user) return <Navigate to="/admin" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await login(email, password);
      navigate(res.role === 'developer' ? '/admin' : '/admin/editor');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <Brand to="/admin/login" showTagline />
        <p className="login-subtitle">Super-Admin Sign In</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="max@amarketology.com"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {ghConfig.oauthEnabled && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '1.1rem 0', opacity: 0.65, fontSize: '0.8rem' }}>
              <span style={{ flex: 1, height: '1px', background: 'currentColor', opacity: 0.25 }} />
              <span>or</span>
              <span style={{ flex: 1, height: '1px', background: 'currentColor', opacity: 0.25 }} />
            </div>
            <a
              href="/api/auth/github"
              className="btn btn-ghost btn-block"
              style={{ textAlign: 'center', textDecoration: 'none' }}
            >
              Sign in with GitHub
            </a>
          </>
        )}
      </div>
    </div>
  );
}
