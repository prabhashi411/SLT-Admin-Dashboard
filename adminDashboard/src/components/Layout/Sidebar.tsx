import {
  LayoutDashboard,
  MessageSquare,
  Bot,
  ShieldCheck,
  GitBranch,
  Sliders,
} from 'lucide-react';
import type { LiveHealthSummary } from '../../data/liveHealth';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
}

const companyNavItems: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'workspace', label: 'Voice & Agent Setup', icon: Sliders },
  { id: 'agents', label: 'Connected Chatbots', icon: Bot },
  { id: 'routing', label: 'Topic Routing', icon: GitBranch },
  { id: 'conversations', label: 'Call Logs & Transcripts', icon: MessageSquare },
  { id: 'gateway', label: 'Activity & Security', icon: ShieldCheck },
];

interface SidebarProps {
  activeNav: string;
  onNavChange: (id: string) => void;
  health: LiveHealthSummary;
  companyName: string;
}

function voiceEngineLabel(health: LiveHealthSummary): string {
  if (health.voiceTier === 'gemini_live') return 'Direct Live Voice';
  return health.isExternalActive ? 'External Chatbot' : 'Voice Ready';
}

export default function Sidebar({
  activeNav,
  onNavChange,
  health,
  companyName,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="voice-layer-brand">
          <div className="voice-layer-title">
            <span
              className="word-voice"
              style={{
                display: 'block',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: 196,
              }}
              title={companyName}
            >
              {companyName}
            </span>
          </div>
          <div className="voice-layer-sub">VOICE ADMIN PORTAL</div>
        </div>
      </div>

      <div className="sidebar-section-heading">WORKSPACE</div>

      <nav className="sidebar-nav" aria-label="Company workspace navigation">
        {companyNavItems.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onNavChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <item.icon size={18} className="sidebar-nav-icon" />
              <span className="sidebar-nav-label">{item.label}</span>
              {item.id === 'agents' && health.isExternalActive && (
                <span className="cc-nav-live" title="External chatbot is live">
                  Live
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer-card cc-health-card" aria-label="Voice server status">
        <div className="sla-row">
          <span className="sla-label bold-dark">Voice Server</span>
          <span className={health.online ? 'cc-health-online' : 'cc-health-offline'}>
            {health.online ? 'Online' : 'Offline'}
          </span>
        </div>
        <div className="sla-row">
          <span className="sla-label">Active Bot</span>
          <span className="sla-val-dark" title={health.activeBrainName}>
            {health.online ? health.activeBrainName : '—'}
          </span>
        </div>
        <div className="sla-row">
          <span className="sla-label">Voice Engine</span>
          <span className="sla-val-dark">{health.online ? voiceEngineLabel(health) : '—'}</span>
        </div>
      </div>
    </aside>
  );
}
