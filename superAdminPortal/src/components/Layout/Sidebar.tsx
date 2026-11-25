import { Building2, Cloud, Globe } from 'lucide-react';

export type SuperTab = 'overview' | 'tenants' | 'providers';

interface NavItem {
  id: SuperTab;
  label: string;
  icon: React.ElementType;
}

const navItems: NavItem[] = [
  { id: 'overview', label: 'Platform Overview', icon: Globe },
  { id: 'tenants', label: 'Companies & Admins', icon: Building2 },
  { id: 'providers', label: 'Cloud Speech Pool', icon: Cloud },
];

interface SidebarProps {
  activeTab: SuperTab;
  onTabChange: (tab: SuperTab) => void;
  backendOnline: boolean;
  cloudOffloadPercent?: number;
}

export default function Sidebar({
  activeTab,
  onTabChange,
  backendOnline,
  cloudOffloadPercent,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="voice-layer-brand">
          <div className="voice-layer-title">
            <span className="word-voice">SLT</span>
            <span className="word-layer" style={{ marginLeft: 6 }}>SUPER ADMIN</span>
          </div>
          <div className="voice-layer-sub">PLATFORM OPERATIONS</div>
        </div>
      </div>

      <div className="sidebar-section-heading">MANAGEMENT</div>

      <nav className="sidebar-nav" aria-label="Super Admin navigation">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onTabChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <item.icon size={18} className="sidebar-nav-icon" />
              <span className="sidebar-nav-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer-card cc-health-card" aria-label="Platform status">
        <div className="sla-row">
          <span className="sla-label bold-dark">Platform</span>
          <span className={backendOnline ? 'cc-health-online' : 'cc-health-offline'}>
            {backendOnline ? 'Online' : 'Offline'}
          </span>
        </div>
        <div className="sla-row">
          <span className="sla-label">Cloud Voice</span>
          <span className="sla-val-dark">
            {backendOnline ? `${Math.round(cloudOffloadPercent ?? 100)}% Cloud` : '—'}
          </span>
        </div>
        <div className="sla-row">
          <span className="sla-label">Access</span>
          <span className="sla-val-dark">SLT Internal</span>
        </div>
      </div>
    </aside>
  );
}
