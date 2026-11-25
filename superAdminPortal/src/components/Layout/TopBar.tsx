import { Shield, ExternalLink, LogOut, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { COMPANY_PORTAL_URL } from '../../api/client';
import type { SuperTab } from './Sidebar';

interface TopBarProps {
  activeTab: SuperTab;
  backendOnline: boolean;
}

const TAB_TITLES: Record<SuperTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Platform Overview',
    subtitle: 'Live health and company workspaces',
  },
  tenants: {
    title: 'Companies & Admins',
    subtitle: 'Onboard clients, plans, and admin logins',
  },
  providers: {
    title: 'Cloud Speech Pool',
    subtitle: 'Shared voice providers and call limits',
  },
};

export default function TopBar({ activeTab, backendOnline }: TopBarProps) {
  const { superUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const section = TAB_TITLES[activeTab];

  return (
    <header className="topbar cc-topbar">
      <div className="cc-topbar-context">
        <span className="cc-topbar-title">{section.title}</span>
        <span className="cc-topbar-sub" aria-hidden="true">·</span>
        <span className="cc-topbar-sub">{section.subtitle}</span>
      </div>

      <div className="cc-topbar-right">
        <div
          className="cc-status-pill"
          role="status"
          title={backendOnline ? 'Voice platform server is online' : 'Voice platform server is offline'}
        >
          <span className={`cc-dot ${backendOnline ? 'cc-dot-ok' : 'cc-dot-err'}`} aria-hidden="true" />
          <span>{backendOnline ? 'Online' : 'Offline'}</span>
        </div>

        <a
          href={COMPANY_PORTAL_URL}
          target="_blank"
          rel="noreferrer"
          className="cc-btn cc-btn-secondary cc-btn-sm"
          title="Open the Client Company Portal"
        >
          <ExternalLink size={14} aria-hidden="true" />
          <span>Client Portal</span>
        </a>

        <button
          type="button"
          className="cc-icon-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
          aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {superUser && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="cc-badge cc-badge-blue" title="Signed-in SLT Super Admin">
              <Shield size={13} />
              {superUser.username}
            </span>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              aria-label="Sign out"
              className="cc-icon-btn"
            >
              <LogOut size={15} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
