import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const res = await api.login(email, password);
    const me = await api.me().catch(() => ({ email: res.email, role: res.role }));
    setUser(me);
    return res;
  }, []);

  const loginWithGithubToken = useCallback(async (payload) => {
    const res = await api.loginWithGithubToken(payload);
    setUser({
      id: res.id,
      email: res.email,
      role: res.role,
      name: res.name,
      githubLogin: res.githubLogin,
      avatarUrl: res.avatarUrl,
      hasGithub: true,
    });
    return res;
  }, []);

  const connectGithub = useCallback(async (payload) => {
    const res = await api.connectGithub(payload);
    setUser((prev) => ({
      ...(prev || {}),
      githubLogin: res.githubLogin,
      avatarUrl: res.avatarUrl,
      name: res.name || prev?.name,
      hasGithub: true,
    }));
    return res;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGithubToken, connectGithub, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}