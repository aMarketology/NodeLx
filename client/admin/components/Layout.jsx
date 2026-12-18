import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Brand, { BotanicalCorner } from './Brand';
import { useAuth } from '../AuthContext';

export default function Layout({ children, actions }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  return (
    <div className="admin-shell">
      <BotanicalCorner position="top-left" className="manuscript-corner tl" />
      <BotanicalCorner position="top-right" className="manuscript-corner tr" />
      <BotanicalCorner position="bottom-left" className="manuscript-corner bl" />
      <BotanicalCorner position="bottom-right" className="manuscript-corner br" />
      <header className="topbar">
        <div className="topbar-left">
          <Brand />
        </div>
        <div className="topbar-right">
          {actions}
          <div className="user-chip">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.githubLogin || user.email}
                className="user-avatar"
                style={{ objectFit: 'cover' }}
              />
            ) : (
              <span className="user-avatar">{(user?.githubLogin || user?.email || '?').charAt(0).toUpperCase()}</span>
            )}
            <span>{user?.githubLogin ? `@${user.githubLogin}` : (user?.email || '…')}</span>
          </div>
          <button className="btn btn-ghost" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}