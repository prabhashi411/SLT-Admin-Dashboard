import { useState } from 'react';
import { Shield, Lock, AlertCircle, Sun, Moon, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { COMPANY_PORTAL_URL } from '../api/client';

export default function LoginScreen() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setError(null);
    setLoading(true);
    try {
      const outcome = await login(username.trim(), password);
      if (!outcome.ok) {
        setError(outcome.error || 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'var(--color-bg-secondary)',
      }}
    >
      <div style={{ position: 'fixed', top: 20, right: 20 }}>
        <button
          type="button"
          className="cc-icon-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
          aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div className="cc-card" style={{ width: '100%', maxWidth: 440, padding: 32 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 14,
              background: 'var(--color-accent-primary-light)',
              color: 'var(--color-accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <Shield size={28} />
          </div>
          <span className="cc-badge cc-badge-blue" style={{ marginBottom: 8 }}>
            SLT INTERNAL OPERATIONS
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.38rem', fontWeight: 800 }}>
            Platform Super Admin Portal
          </h1>
          <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>
            Restricted to SLT platform operators for onboarding client companies, provisioning Company Admins, setting call quotas, and tuning the shared Cloud Speech Pool.
          </p>
        </div>

        {error && (
          <div className="cc-alert cc-alert-error" style={{ marginBottom: 16 }}>
            <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 8 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label htmlFor="super-login-user" className="form-label">
              SLT Super Admin Username
            </label>
            <input
              id="super-login-user"
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter Super Admin username"
              autoComplete="username"
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="super-login-pass" className="form-label">
              Password
            </label>
            <input
              id="super-login-pass"
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
            />
          </div>

          <button
            type="submit"
            className="cc-btn cc-btn-primary"
            disabled={loading}
            style={{ width: '100%', justifyContent: 'center', marginTop: 6, height: 42 }}
          >
            <Lock size={15} />
            <span>{loading ? 'Verifying SLT Operator...' : 'Sign In as Super Admin'}</span>
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--color-border-light)',
            textAlign: 'center',
            fontSize: '0.8rem',
            color: 'var(--color-text-secondary)',
          }}
        >
          Looking for a client company workspace?{' '}
          <a
            href={COMPANY_PORTAL_URL}
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--color-accent-primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}
          >
            Open Company Portal <ExternalLink size={12} />
          </a>
        </div>
      </div>
    </div>
  );
}
