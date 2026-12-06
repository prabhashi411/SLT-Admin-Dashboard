import { useState, useEffect, useCallback } from 'react';
import Sidebar from './components/Layout/Sidebar';
import TopBar from './components/Layout/TopBar';
import Dashboard from './pages/Dashboard';
import ConversationsPage from './pages/Conversations';
import ConnectedAgentsPage from './pages/ConnectedAgents';
import RegisterAgent from './pages/RegisterAgent';
import RoutingRulesPage from './pages/RoutingRules';
import WorkspaceSettingsPage from './pages/WorkspaceSettings';
import GatewayAuditPage from './pages/GatewayAudit';
import LoginScreen from './components/Auth/LoginScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { api } from './api/client';
import {
  initialHealth,
  toLiveHealth,
  type LiveHealthSummary,
} from './data/liveHealth';
import type { Agent } from './types/api';

type View =
  | 'dashboard'
  | 'conversations'
  | 'agents'
  | 'routing'
  | 'workspace'
  | 'gateway'
  | 'register';

const POLL_MS = 8000;

function useLiveHealth(enabled: boolean) {
  const [health, setHealth] = useState<LiveHealthSummary>(initialHealth);

  const poll = useCallback(async () => {
    if (!enabled) return;
    try {
      const [body, tier] = await Promise.all([
        api.getHealth(),
        api.getVoiceTier().catch(() => null),
      ]);
      setHealth(toLiveHealth(body, tier));
    } catch {
      setHealth((prev) => ({ ...prev, online: false }));
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    poll();
    const timer = window.setInterval(poll, POLL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [poll, enabled]);

  return { health, refreshHealth: poll };
}

function CompanyWorkspace() {
  const { adminUser, isLoading } = useAuth();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [view, setView] = useState<View>('dashboard');
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [customBrandName, setCustomBrandName] = useState<string | null>(null);

  const scopedTenantId = adminUser?.tenant_id || 1;
  const { health, refreshHealth } = useLiveHealth(Boolean(adminUser));

  useEffect(() => {
    if (!adminUser) {
      api.setScopedTenantId(null);
      setCustomBrandName(null);
      setView('dashboard');
      setActiveNav('dashboard');
      return;
    }
    const ownTid = adminUser.tenant_id || 1;
    api.setScopedTenantId(ownTid);
    refreshHealth();
  }, [adminUser, refreshHealth]);

  const activeCompanyName =
    customBrandName ||
    adminUser?.tenant_name ||
    health.tenantName ||
    'Company Workspace';
  const activeCompanySlug =
    adminUser?.tenant_slug ||
    health.tenantSlug ||
    '';
  const isPrimaryTenant = scopedTenantId === 1;

  useEffect(() => {
    document.title = adminUser
      ? `${activeCompanyName} — Voice Admin Portal`
      : 'Sign In — Company Voice AI Portal';
  }, [adminUser, activeCompanyName]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 5000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--color-bg-secondary)',
          color: 'var(--color-text-secondary)',
          fontSize: '0.95rem',
        }}
      >
        Checking session...
      </div>
    );
  }

  if (!adminUser) {
    return <LoginScreen />;
  }

  const navigateTo = (target: View, navId?: string) => {
    setView(target);
    setActiveNav(navId || (target === 'register' ? 'agents' : target));
  };

  const handleNavChange = (id: string) => {
    setActiveNav(id);
    setEditingAgent(null);
    if (['dashboard', 'conversations', 'agents', 'routing', 'workspace', 'gateway'].includes(id)) {
      setView(id as View);
    }
  };

  const handleOpenCreateAgent = () => {
    setEditingAgent(null);
    navigateTo('register', 'agents');
  };

  const handleOpenEditAgent = (agent: Agent) => {
    setEditingAgent(agent);
    navigateTo('register', 'agents');
  };

  const renderView = () => {
    switch (view) {
      case 'dashboard':
        return (
          <Dashboard
            key={`dash-${scopedTenantId}`}
            onRegisterAgent={handleOpenCreateAgent}
            onNavigateToAgents={() => navigateTo('agents')}
            onNavigateToRouting={() => navigateTo('routing')}
            onNavigateToWorkspace={() => navigateTo('workspace')}
            onNavigateToConversations={() => navigateTo('conversations')}
            onRefreshHealth={refreshHealth}
            onToast={(msg) => setToastMessage(msg)}
            health={health}
            companyName={activeCompanyName}
            companySlug={activeCompanySlug}
            companyId={scopedTenantId}
            isPrimaryTenant={isPrimaryTenant}
          />
        );
      case 'conversations':
        return (
          <ConversationsPage
            key={`conv-${scopedTenantId}`}
            companyName={activeCompanyName}
          />
        );
      case 'agents':
        return (
          <ConnectedAgentsPage
            key={`agents-${scopedTenantId}`}
            onRegisterAgent={handleOpenCreateAgent}
            onEditAgent={handleOpenEditAgent}
            onBrainChanged={refreshHealth}
            companyName={activeCompanyName}
            isPrimaryTenant={isPrimaryTenant}
          />
        );
      case 'register':
        return (
          <RegisterAgent
            key={`reg-${scopedTenantId}-${editingAgent?.id ?? 'new'}`}
            editingAgent={editingAgent}
            onBack={() => {
              setEditingAgent(null);
              navigateTo('agents');
            }}
            onSuccess={(name, isEdit) => {
              setEditingAgent(null);
              refreshHealth();
              setToastMessage(
                isEdit
                  ? `Updated chatbot "${name}".`
                  : `Connected chatbot "${name}".`
              );
              navigateTo('agents');
            }}
          />
        );
      case 'routing':
        return (
          <RoutingRulesPage
            key={`routing-${scopedTenantId}`}
            onNavigateToAgents={() => navigateTo('agents')}
            onRulesChanged={refreshHealth}
            onToast={(msg) => setToastMessage(msg)}
          />
        );
      case 'workspace':
        return (
          <WorkspaceSettingsPage
            key={`ws-${scopedTenantId}`}
            companyName={activeCompanyName}
            companySlug={activeCompanySlug}
            companyId={scopedTenantId}
            isPrimaryTenant={isPrimaryTenant}
            isExternalActive={health.isExternalActive}
            activeExternalName={health.isExternalActive ? health.activeBrainName : null}
            onNavigateToAgents={() => navigateTo('agents')}
            onSaved={(saved) => {
              if (saved.brand_name) setCustomBrandName(saved.brand_name);
              refreshHealth();
            }}
            onToast={(msg) => setToastMessage(msg)}
          />
        );
      case 'gateway':
        return (
          <GatewayAuditPage
            key={`gateway-${scopedTenantId}`}
            companyName={activeCompanyName}
            isPrimaryTenant={isPrimaryTenant}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="app-layout">
      <Sidebar
        activeNav={activeNav}
        onNavChange={handleNavChange}
        health={health}
        companyName={activeCompanyName}
      />
      <div className="main-wrapper">
        <TopBar
          activeNav={activeNav}
          backendOnline={health.online}
          activeBrainName={health.activeBrainName}
          scopedTenantId={scopedTenantId}
          companyName={activeCompanyName}
          companySlug={activeCompanySlug}
        />
        <main className="main-content">
          {toastMessage && (
            <div className="cc-alert cc-alert-success" role="status" style={{ marginBottom: 18 }}>
              <span>{toastMessage}</span>
              <button
                type="button"
                className="cc-btn cc-btn-sm cc-btn-secondary"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss notification"
              >
                Dismiss
              </button>
            </div>
          )}
          {renderView()}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CompanyWorkspace />
      </AuthProvider>
    </ThemeProvider>
  );
}
