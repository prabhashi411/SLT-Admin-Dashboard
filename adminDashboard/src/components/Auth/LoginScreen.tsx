import { useState } from 'react';
import { Lock, AlertCircle, Building2, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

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
      const ok = await login(username.trim(), password);
      if (!ok) {
        setError('Invalid username or password. Please check your company administrator credentials.');
      }
    } catch {
      setError('Could not reach the authentication server. Make sure the backend is running.');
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

      <div className="cc-card" style={{ width: '100%', maxWidth: 420, padding: 32 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: 'var(--color-accent-primary-light)',
              color: 'var(--color-accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <Building2 size={26} />
          </div>
          <span className="cc-badge cc-badge-blue" style={{ marginBottom: 8 }}>
            COMPANY ADMIN PORTAL
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: '1.35rem', fontWeight: 800 }}>
            Sign In to Your Company Workspace
          </h1>
          <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>
            Manage your company’s connected chatbots, topic routing rules, voice &amp; 3D avatar branding, and call transcripts.
          </p>
        </div>

        {error && (
          <div className="cc-alert cc-alert-error" style={{ marginBottom: 16 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} />
              {error}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label htmlFor="company-login-user" className="form-label">
              Username
            </label>
            <input
              id="company-login-user"
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your company admin username"
              autoComplete="username"
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="company-login-pass" className="form-label">
              Password
            </label>
            <input
              id="company-login-pass"
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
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
            <span>{loading ? 'Signing in...' : 'Sign In to Workspace'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
