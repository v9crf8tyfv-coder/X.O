'use client';

import NextImage from 'next/image';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Crown,
  LogIn,
  LogOut,
  Moon,
  Shield,
  Sun,
  UserPlus,
} from 'lucide-react';
import { GradeBadge } from './panel/GradeBadge';

interface Me {
  username: string;
  site_grade: string;
  is_founder_chief: boolean;
}

export default function Accueil() {
  const [me, setMe] = useState<Me | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setMe(data))
      .catch(() => {});

    try {
      const saved = localStorage.getItem('xo_theme');
      const theme = saved === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      setIsDark(theme === 'dark');
    } catch {
      /* ignore */
    }
  }, []);

  function toggleTheme() {
    const next = isDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('xo_theme', next);
    } catch {
      /* ignore */
    }
    setIsDark(next === 'dark');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Une erreur est survenue.');
      } else {
        setMe(data);
        setUsername('');
        setPassword('');
      }
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
  }

  function launch() {
    if (!me) {
      setError('Connecte-toi pour accéder au panel.');
      return;
    }
    setLaunching(true);
    setTimeout(() => {
      window.location.href = '/panel';
    }, 350);
  }

  return (
    <div className="auth-portal">
      <header className="auth-header">
        <div className="auth-brand">
          <NextImage unoptimized className="brand-mark" src="/emeria/logo.png" width={34} height={34} alt="" />
          <span>X.O · EmeriaMC</span>
        </div>
        <div className="auth-header-actions">
          <a
            href="https://emeria-site.com"
            target="_blank"
            rel="noopener noreferrer"
            className="topbar-btn"
          >
            Site EmeriaMC
          </a>
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            title="Changer de thème"
            aria-label="Changer de thème"
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="auth-center">
        <div className="auth-card">
          <div className="auth-card-head">
            <div className="auth-kicker">
              <Shield size={13} />
              <span>Compte EmeriaMC</span>
            </div>
            <h1>Panel X.O</h1>
            <p>
              {me
                ? 'Ta session EmeriaMC est active. Accède directement à ton espace de gestion.'
                : 'Connecte-toi avec ton compte EmeriaMC pour accéder aux outils staff.'}
            </p>
          </div>

          {me ? (
            <div className="auth-connected">
              <div className="auth-user-pill">
                <div className="auth-user-meta">
                  <GradeBadge gk={me.site_grade} />
                  <span>{me.username}</span>
                  {me.is_founder_chief && (
                    <Crown
                      size={15}
                      className="auth-chief-icon"
                      aria-label="Fondateur principal"
                    />
                  )}
                </div>
                <span className="grade-tag">{me.site_grade}</span>
              </div>

              <div className="auth-actions-row">
                <button
                  type="button"
                  className="btn-launch"
                  onClick={launch}
                  disabled={launching}
                >
                  {launching ? (
                    <span className="spinner" />
                  ) : (
                    <>
                      <span>Ouvrir le panel</span>
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn-sec"
                  onClick={logout}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit}>
              <div className="tabs">
                <span className="tab active"><LogIn size={14} /> Connexion</span>
                <a className="tab" href="https://emeria-site.com/compte?inscription=1">
                  <UserPlus size={14} /> Microsoft puis inscription
                </a>
              </div>

              {error && <div className="form-error">{error} <a href="https://emeria-site.com/compte">Gérer la liaison Microsoft</a></div>}

              <div className="field">
                <label htmlFor="xo-user">
                  Pseudo EmeriaMC, Minecraft ou e-mail
                </label>
                <input
                  id="xo-user"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Pseudo ou e-mail"
                  autoComplete="username"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="xo-pass">Mot de passe</label>
                <input
                  id="xo-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
              </div>

              <button type="submit" className="btn-submit" disabled={loading}>
                {loading ? <span className="spinner" /> : 'Se connecter'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
