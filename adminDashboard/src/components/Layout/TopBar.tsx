import { User, ExternalLink, LogOut, Sun, Moon } from 'lucide-react';
import { getCompanyVoiceAppUrl } from '../../data/liveHealth';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

interface TopBarProps {
  activeNav?: string;
  backendOnline?: boolean;
  activeBrainName?: string;
  scopedTenantId: number;
  companyName: string;
  companySlug: string;
}

const SECTION_META: Record<string, { title: string; subtitle: string }> = {
  dashboard: { title: 'Overview', subtitle: 'Live status, call minutes, and satisfaction' },
  agents: { title: 'Connected Chatbots', subtitle: 'Link your existing webhook or chatbot' },
  routing: { title: 'Topic Routing', subtitle: 'Send billing or support questions to the right bot' },
  workspace: { title: 'Voice & Agent Setup', subtitle: 'Role, knowledge, FAQs, voice style, and branding' },
  conversations: { title: 'Call Logs & Transcripts', subtitle: 'Customer call recordings and summaries' },
  gateway: { title: 'Activity & Security', subtitle: 'Partner access and change history' },
};

export default function TopBar({
  activeNav = 'dashboard',
  backendOnline = false,
  activeBrainName = 'Assistant',
  scopedTenantId,
  companyName,
  companySlug,
}: TopBarProps) {
  const { adminUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const voiceAppUrl = getCompanyVoiceAppUrl(companySlug, scopedTenantId);
  const meta = SECTION_META[activeNav] || SECTION_META.dashboard;

  return (
    <header className="topbar cc-topbar">
      <div className="cc-topbar-context">
        <span className="cc-topbar-title">{meta.title}</span>
        <span className="cc-topbar-sub" aria-hidden="true">·</span>
        <span className="cc-topbar-sub">{meta.subtitle}</span>
      </div>

      <div className="cc-topbar-right">
        <div
          className="cc-status-pill"
          role="status"
          title={backendOnline ? `Voice server online · Answering: ${activeBrainName}` : 'Voice server is offline'}
        >
          <span className={`cc-dot ${backendOnline ? 'cc-dot-ok' : 'cc-dot-err'}`} aria-hidden="true" />
          <span>{backendOnline ? activeBrainName : 'Offline'}</span>
        </div>

        <a
          href={voiceAppUrl}
          target="_blank"
          rel="noreferrer"
          className="cc-btn cc-btn-secondary cc-btn-sm"
          title={`Open ${companyName}'s customer Voice & 3D Avatar App`}
        >
          <ExternalLink size={14} aria-hidden="true" />
          <span>Open Voice App</span>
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

        {adminUser && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="cc-badge cc-badge-green" title={`Signed in as ${adminUser.username} (${companyName})`}>
              <User size={13} />
              {adminUser.username}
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
