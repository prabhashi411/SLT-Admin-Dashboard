import { useCallback, useEffect, useState } from 'react';
import Sidebar, { type SuperTab } from './components/Layout/Sidebar';
import TopBar from './components/Layout/TopBar';
import SuperAdminPortal from './pages/SuperAdminPortal';
import LoginScreen from './pages/LoginScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { superApi } from './api/client';

function SuperAdminShell() {
  const { superUser, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<SuperTab>('overview');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [cloudOffloadPercent, setCloudOffloadPercent] = useState<number | undefined>(undefined);

  const pollHealth = useCallback(async () => {
    const res = await superApi.checkBackendHealth();
    setBackendOnline(res.online);
    setCloudOffloadPercent(res.cloudOffloadPercent);
  }, []);

  useEffect(() => {
    pollHealth();
    const timer = window.setInterval(pollHealth, 8000);
    return () => window.clearInterval(timer);
  }, [pollHealth]);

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
        Verifying SLT Super Admin session...
      </div>
    );
  }

  if (!superUser) {
    return <LoginScreen />;
  }

  return (
    <div className="app-layout">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        backendOnline={backendOnline}
        cloudOffloadPercent={cloudOffloadPercent}
      />
      <div className="main-wrapper">
        <TopBar activeTab={activeTab} backendOnline={backendOnline} />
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
          <SuperAdminPortal
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onToast={(msg) => setToastMessage(msg)}
          />
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SuperAdminShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
