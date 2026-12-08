import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Cloud,
  Cpu,
  Plus,
  RefreshCw,
  Users,
  AlertCircle,
  CheckCircle2,
  Pencil,
  Trash2,
  KeyRound,
  Copy,
  Check,
  ExternalLink,
  X,
  Search,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import { getCompanyVoiceAppUrl, superApi } from '../api/client';
import type {
  GlobalProvidersStatus,
  SuperAdminOverview,
  TenantAdminSummary,
  TenantSummary,
} from '../types/api';
import type { SuperTab } from '../components/Layout/Sidebar';

interface SuperAdminPortalProps {
  activeTab: SuperTab;
  onTabChange: (tab: SuperTab) => void;
  onToast: (message: string) => void;
}

const STT_STRATEGY_LABELS: Record<string, string> = {
  cloud_first: 'Automatic Cloud Pool (Google / Azure + Local Backup)',
  google_cloud: 'Google Cloud Speech Recognition',
  azure_cloud: 'Microsoft Azure Speech Recognition',
  local_whisper: 'Local Server Only (On-Premise)',
};

const TTS_STRATEGY_LABELS: Record<string, string> = {
  cloud_first: 'Automatic Cloud Pool (Google / Edge / Azure)',
  google_chirp3: 'Google Cloud Natural Voice',
  edge_cloud: 'Microsoft Edge Neural Voice (EN · SI · TA)',
  azure_cloud: 'Microsoft Azure Neural Voice',
};

const PROVIDER_LABELS: Record<string, string> = {
  shared_cloud: 'Shared Cloud Pool',
  google_cloud: 'Google Cloud',
  azure_cloud: 'Azure Speech',
  edge_cloud: 'Edge Neural',
};

function useNativeDialog(
  ref: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void
) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [ref, open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      return () => {
        dialog.removeEventListener('close', handleClose);
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => dialog.removeEventListener('close', handleClose);
  }, [ref, onClose]);
}

export default function SuperAdminPortal({
  activeTab,
  onTabChange,
  onToast,
}: SuperAdminPortalProps) {
  const [overview, setOverview] = useState<SuperAdminOverview | null>(null);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [providers, setProviders] = useState<GlobalProvidersStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedTenantId, setCopiedTenantId] = useState<number | null>(null);

  // Companies tab filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Trial' | 'Suspended'>('all');

  // Onboard New Company modal
  const [showOnboard, setShowOnboard] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [slug, setSlug] = useState('');
  const [plan, setPlan] = useState<'Starter' | 'Growth' | 'Enterprise'>('Enterprise');
  const [contactEmail, setContactEmail] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState(50);
  const [allowNativeLive, setAllowNativeLive] = useState(false);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [savingTenant, setSavingTenant] = useState(false);

  // Edit Company modal
  const [editingTenant, setEditingTenant] = useState<TenantSummary | null>(null);
  const [editName, setEditName] = useState('');
  const [editPlan, setEditPlan] = useState<'Starter' | 'Growth' | 'Enterprise'>('Enterprise');
  const [editStatus, setEditStatus] = useState<'Active' | 'Suspended' | 'Trial'>('Active');
  const [editEmail, setEditEmail] = useState('');
  const [editMaxCalls, setEditMaxCalls] = useState(50);
  const [editSpeechProvider, setEditSpeechProvider] = useState('shared_cloud');
  const [editAllowNativeLive, setEditAllowNativeLive] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<TenantSummary | null>(null);

  // Manage Company Admins modal
  const [adminModalTenant, setAdminModalTenant] = useState<TenantSummary | null>(null);
  const [tenantAdmins, setTenantAdmins] = useState<TenantAdminSummary[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminUser, setNewAdminUser] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [resetAdminId, setResetAdminId] = useState<number | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  // Shared Cloud Speech Pool controls
  const [sttStrategy, setSttStrategy] = useState('cloud_first');
  const [ttsStrategy, setTtsStrategy] = useState('cloud_first');
  const [maxCloudStt, setMaxCloudStt] = useState(64);
  const [maxCloudTts, setMaxCloudTts] = useState(64);
  const [maxLocalCpu, setMaxLocalCpu] = useState(2);
  const [savingPool, setSavingPool] = useState(false);

  const onboardDialogRef = useRef<HTMLDialogElement>(null);
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const adminsDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  useNativeDialog(onboardDialogRef, showOnboard, () => setShowOnboard(false));
  useNativeDialog(editDialogRef, Boolean(editingTenant), () => setEditingTenant(null));
  useNativeDialog(adminsDialogRef, Boolean(adminModalTenant), () => {
    setAdminModalTenant(null);
    setAdminError(null);
    setResetAdminId(null);
    setResetPasswordValue('');
  });
  useNativeDialog(deleteDialogRef, Boolean(deleteTarget), () => setDeleteTarget(null));

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, tList, prov] = await Promise.all([
        superApi.getOverview(),
        superApi.getTenants(),
        superApi.getGlobalProviders(),
      ]);
      setOverview(ov);
      setTenants(tList);
      setProviders(prov);
      setSttStrategy(prov.stt_strategy);
      setTtsStrategy(prov.tts_strategy);
      setMaxCloudStt(prov.limits.max_concurrent_cloud_stt);
      setMaxCloudTts(prov.limits.max_concurrent_cloud_tts);
      setMaxLocalCpu(prov.limits.max_local_cpu_stt);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Failed to load platform data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openOnboardModal = () => {
    setError(null);
    setCompanyName('');
    setSlug('');
    setPlan('Enterprise');
    setContactEmail('');
    setMaxConcurrent(50);
    setAllowNativeLive(false);
    setAdminUsername('');
    setAdminPassword('');
    setShowOnboard(true);
  };

  const openEditTenant = (tenant: TenantSummary) => {
    setError(null);
    setEditName(tenant.name);
    setEditPlan(tenant.plan);
    setEditStatus(tenant.status);
    setEditEmail(tenant.contact_email || '');
    setEditMaxCalls(tenant.max_concurrent_sessions || 50);
    setEditSpeechProvider(tenant.stt_provider || 'shared_cloud');
    setEditAllowNativeLive(Boolean(tenant.allow_native_live_voice));
    setEditingTenant(tenant);
  };

  const loadAdminsForTenant = async (tenant: TenantSummary) => {
    setAdminModalTenant(tenant);
    setResetAdminId(null);
    setResetPasswordValue('');
    setAdminError(null);
    setLoadingAdmins(true);
    try {
      const list = await superApi.getTenantAdmins(tenant.id);
      setTenantAdmins(list);
    } catch {
      setTenantAdmins([]);
      setAdminError(`Could not load administrators for ${tenant.name}.`);
    } finally {
      setLoadingAdmins(false);
    }
  };

  const handleCopyVoiceLink = async (tenant: TenantSummary) => {
    const link = getCompanyVoiceAppUrl(tenant.slug, tenant.id);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedTenantId(tenant.id);
      onToast(`Copied customer voice link for ${tenant.name}.`);
      window.setTimeout(() => setCopiedTenantId(null), 2200);
    } catch {
      onToast(`Voice link: ${link}`);
    }
  };

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSavingTenant(true);
    setError(null);
    try {
      await superApi.createTenant({
        name: companyName.trim(),
        slug: slug.trim() || undefined,
        plan,
        contact_email: contactEmail.trim() || null,
        max_concurrent_sessions: Number(maxConcurrent || 50),
        allow_native_live_voice: allowNativeLive,
        stt_provider: 'shared_cloud',
        tts_provider: 'shared_cloud',
        admin_username: adminUsername.trim() || undefined,
        admin_password: adminPassword || undefined,
      });
      setShowOnboard(false);
      onToast(`Onboarded "${companyName.trim()}" with a dedicated workspace.`);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not onboard company.');
    } finally {
      setSavingTenant(false);
    }
  };

  const handleSaveEditTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant || !editName.trim()) return;
    setSavingEdit(true);
    setError(null);
    try {
      await superApi.updateTenant(editingTenant.id, {
        name: editName.trim(),
        plan: editPlan,
        status: editStatus,
        contact_email: editEmail.trim() || null,
        max_concurrent_sessions: Number(editMaxCalls || 50),
        allow_native_live_voice: editAllowNativeLive,
        stt_provider: editSpeechProvider,
        tts_provider: editSpeechProvider,
      });
      onToast(`Saved changes for ${editName.trim()}.`);
      setEditingTenant(null);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not update company settings.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteTenant = async () => {
    if (!deleteTarget || deleteTarget.id === 1) return;
    setSavingEdit(true);
    setError(null);
    try {
      await superApi.deleteTenant(deleteTarget.id);
      onToast(`Removed "${deleteTarget.name}" and its workspace.`);
      setDeleteTarget(null);
      setEditingTenant(null);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not remove company.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleTenantStatus = async (tenant: TenantSummary) => {
    const next = tenant.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await superApi.updateTenant(tenant.id, { status: next });
      onToast(`${tenant.name} is now ${next}.`);
      await loadAll();
    } catch {
      setError('Could not update company status.');
    }
  };

  const handleToggleNativeLiveVoice = async (tenant: TenantSummary) => {
    const next = !tenant.allow_native_live_voice;
    try {
      await superApi.updateTenant(tenant.id, { allow_native_live_voice: next });
      onToast(
        next
          ? `Enabled Native Live Voice for ${tenant.name}.`
          : `Disabled Native Live Voice for ${tenant.name} (STT/TTS only).`
      );
      await loadAll();
    } catch {
      setError(`Could not update Native Live Voice permission for ${tenant.name}.`);
    }
  };

  const handleCreateTenantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminModalTenant) return;
    setAdminError(null);
    try {
      await superApi.createTenantAdmin(adminModalTenant.id, {
        username: newAdminUser.trim(),
        password: newAdminPass,
        role: 'company_admin',
      });
      onToast(`Created admin account "${newAdminUser.trim()}" for ${adminModalTenant.name}.`);
      setNewAdminUser('');
      setNewAdminPass('');
      const list = await superApi.getTenantAdmins(adminModalTenant.id);
      setTenantAdmins(list);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setAdminError(msg || 'Could not create Company Admin.');
    }
  };

  const handleResetAdminPassword = async (admin: TenantAdminSummary) => {
    if (!adminModalTenant || !resetPasswordValue) return;
    setAdminError(null);
    try {
      await superApi.resetTenantAdminPassword(adminModalTenant.id, admin.id, resetPasswordValue);
      onToast(`Updated password for "${admin.username}".`);
      setResetAdminId(null);
      setResetPasswordValue('');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setAdminError(msg || 'Could not reset password.');
    }
  };

  const handleDeleteAdmin = async (admin: TenantAdminSummary) => {
    if (!adminModalTenant) return;
    setAdminError(null);
    try {
      await superApi.deleteTenantAdmin(adminModalTenant.id, admin.id);
      onToast(`Removed administrator "${admin.username}".`);
      const list = await superApi.getTenantAdmins(adminModalTenant.id);
      setTenantAdmins(list);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setAdminError(msg || 'Could not remove administrator.');
    }
  };

  const handleSavePool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPool(true);
    setError(null);
    try {
      const updated = await superApi.updateGlobalProviders({
        stt_strategy: sttStrategy,
        tts_strategy: ttsStrategy,
        max_concurrent_cloud_stt: Number(maxCloudStt),
        max_concurrent_cloud_tts: Number(maxCloudTts),
        max_local_cpu_stt: Number(maxLocalCpu),
      });
      setProviders(updated);
      onToast('Saved Cloud Speech Pool settings.');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Failed to update speech pool settings.');
    } finally {
      setSavingPool(false);
    }
  };

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.plan.toLowerCase().includes(q)
      );
    });
  }, [tenants, searchQuery, statusFilter]);

  const poolMetrics = providers?.metrics;
  const activeStt = poolMetrics?.active_stt_streams ?? 0;
  const activeTts = poolMetrics?.active_tts_streams ?? 0;
  const limitStt = providers?.limits.max_concurrent_cloud_stt ?? 64;
  const limitTts = providers?.limits.max_concurrent_cloud_tts ?? 64;
  const peakCalls = Math.max(poolMetrics?.peak_stt_streams ?? 0, poolMetrics?.peak_tts_streams ?? 0);

  return (
    <div className="cc-page">
      {/* Page Header */}
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">
            {activeTab === 'tenants'
              ? 'Companies & Admins'
              : activeTab === 'providers'
              ? 'Cloud Speech Pool'
              : 'Platform Overview'}
          </h1>
          <p className="cc-page-sub">
            {activeTab === 'tenants'
              ? 'Onboard client companies, adjust plans and call limits, and manage Company Admin accounts.'
              : activeTab === 'providers'
              ? 'Control shared cloud speech providers and simultaneous call limits across all client companies.'
              : 'Monitor active client workspaces, live chatbots, and shared cloud voice capacity.'}
          </p>
        </div>
        <div className="cc-header-actions">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={loadAll} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
          {activeTab !== 'providers' && (
            <button type="button" className="cc-btn cc-btn-primary" onClick={openOnboardModal}>
              <Plus size={15} />
              <span>Onboard Company</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="cc-alert cc-alert-error" role="alert">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} />
            {error}
          </span>
          <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* ================================================================
          TAB 1: PLATFORM OVERVIEW (Executive Summary + Quick Actions)
         ================================================================ */}
      {activeTab === 'overview' && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-label">
                <Building2 size={15} />
                <span>Active Companies</span>
              </div>
              <div className="stat-card-value">
                {overview ? `${overview.active_tenants} of ${overview.total_tenants}` : '—'}
              </div>
              <div className="stat-card-sub">Dedicated client workspaces live</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <CheckCircle2 size={15} />
                <span>Platform Call Usage</span>
              </div>
              <div className="stat-card-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {overview ? `${(overview.total_minutes_all_tenants ?? 0).toFixed(1)} min` : '—'}
              </div>
              <div className="stat-card-sub">
                {overview
                  ? `${overview.total_sessions ?? 0} total calls · ${overview.sessions_24h} in last 24h`
                  : 'Across all companies'}
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Cloud size={15} />
                <span>Live Calls &amp; Capacity</span>
              </div>
              <div className="stat-card-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {poolMetrics
                  ? `${Object.values(poolMetrics.active_by_tenant || {}).reduce((a, b) => a + Number(b || 0), 0)} live`
                  : '0 live'}
              </div>
              <div className="stat-card-sub">
                {Math.round(poolMetrics?.cloud_offload_percent ?? 100)}% cloud offload ·{' '}
                {(overview?.quota_rejections ?? 0) > 0
                  ? `${overview?.quota_rejections} quota limit hits`
                  : `${activeStt} listening / ${activeTts} speaking`}
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Cpu size={15} />
                <span>Safety &amp; Connected Bots</span>
              </div>
              <div className="stat-card-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {overview ? `${overview.live_bots} / ${overview.total_bots} bots` : '—'}
              </div>
              <div className="stat-card-sub">
                Local CPU cap: {providers?.limits.max_local_cpu_stt ?? 2} · Peak calls: {peakCalls}
              </div>
            </div>
          </div>

          <div className="cc-two-col">
            {/* Compact Workspaces Snapshot */}
            <section className="cc-card">
              <div className="cc-card-header">
                <div>
                  <h2 className="cc-card-title">Client Workspaces</h2>
                  <p className="cc-card-sub">Status and call limits across onboarded companies</p>
                </div>
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  onClick={() => onTabChange('tenants')}
                >
                  <span>Manage All</span>
                  <ArrowRight size={13} />
                </button>
              </div>
              <div className="cc-summary-list">
                {tenants.length === 0 ? (
                  <div style={{ padding: 28, textAlign: 'center' }} className="cc-muted">
                    No client companies onboarded yet.
                  </div>
                ) : (
                  tenants.slice(0, 6).map((tenant) => {
                    const activeStreams = poolMetrics?.active_by_tenant?.[String(tenant.id)] ?? 0;
                    return (
                      <div key={tenant.id} className="cc-summary-row">
                        <div className="cc-cell-stack">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <strong>{tenant.name}</strong>
                            <span
                              className={`cc-badge ${
                                tenant.status === 'Active'
                                  ? 'cc-badge-green'
                                  : tenant.status === 'Trial'
                                  ? 'cc-badge-amber'
                                  : 'cc-badge-red'
                              }`}
                            >
                              {tenant.status}
                            </span>
                          </div>
                          <span className="cc-cell-meta">
                            <span>{tenant.plan} plan</span>
                            <span>·</span>
                            <span>
                              {activeStreams} / {tenant.max_concurrent_sessions} calls
                            </span>
                            <span>·</span>
                            <span>
                              {tenant.admins_count} admin{tenant.admins_count === 1 ? '' : 's'}
                            </span>
                          </span>
                        </div>
                        <div className="cc-actions-row">
                          <button
                            type="button"
                            className="cc-btn cc-btn-sm cc-btn-secondary"
                            onClick={() => loadAdminsForTenant(tenant)}
                          >
                            <Users size={13} />
                            <span>Admins</span>
                          </button>
                          <button
                            type="button"
                            className="cc-btn cc-btn-sm cc-btn-secondary"
                            onClick={() => openEditTenant(tenant)}
                          >
                            <Pencil size={13} />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Quick Actions & Cloud Health */}
            <section className="cc-card">
              <div className="cc-card-header">
                <div>
                  <h2 className="cc-card-title">Platform Operations</h2>
                  <p className="cc-card-sub">Common daily actions for SLT platform operators</p>
                </div>
              </div>
              <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <button type="button" className="cc-quick-action" onClick={openOnboardModal}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="cc-check-icon">
                      <Plus size={16} />
                    </div>
                    <div>
                      <div className="cc-check-title">Onboard a New Client Company</div>
                      <div className="cc-check-desc">
                        Create an isolated workspace, set a call limit, and issue their first admin login.
                      </div>
                    </div>
                  </div>
                  <ArrowRight size={16} className="cc-muted" />
                </button>

                <button type="button" className="cc-quick-action" onClick={() => onTabChange('tenants')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="cc-check-icon green">
                      <Users size={16} />
                    </div>
                    <div>
                      <div className="cc-check-title">Manage Company Admins &amp; Plans</div>
                      <div className="cc-check-desc">
                        Add or reset client passwords, suspend accounts, or copy customer voice links.
                      </div>
                    </div>
                  </div>
                  <ArrowRight size={16} className="cc-muted" />
                </button>

                <button type="button" className="cc-quick-action" onClick={() => onTabChange('providers')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="cc-check-icon amber">
                      <Sliders size={16} />
                    </div>
                    <div>
                      <div className="cc-check-title">Configure Cloud Speech Pool</div>
                      <div className="cc-check-desc">
                        Adjust global listening/speaking providers ({activeStt}/{limitStt} listening · {activeTts}/{limitTts} speaking).
                      </div>
                    </div>
                  </div>
                  <ArrowRight size={16} className="cc-muted" />
                </button>
              </div>
            </section>
          </div>
        </>
      )}

      {/* ================================================================
          TAB 2: COMPANIES & ADMINS (Dedicated Directory & Management)
         ================================================================ */}
      {activeTab === 'tenants' && (
        <>
          <search>
            <div className="cc-toolbar">
              <div style={{ flex: '1 1 260px', maxWidth: 380 }}>
                <div className="topbar-search" style={{ width: '100%' }}>
                  <Search size={15} className="topbar-search-icon" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search companies by name or plan..."
                    aria-label="Search client companies"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
              </div>

              <div className="cc-segmented" role="group" aria-label="Filter companies by status">
                {(['all', 'Active', 'Trial', 'Suspended'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={statusFilter === status ? 'active' : ''}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status === 'all' ? `All (${tenants.length})` : status}
                  </button>
                ))}
              </div>
            </div>
          </search>

          {filteredTenants.length === 0 ? (
            <div className="cc-empty-state">
              <div className="cc-empty-icon">
                <Building2 size={22} />
              </div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                {tenants.length === 0 ? 'No Companies Onboarded Yet' : 'No Matching Companies'}
              </h2>
              <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem', maxWidth: 420 }}>
                {tenants.length === 0
                  ? 'Onboard your first client company to give them an isolated voice assistant and admin portal.'
                  : 'Try clearing your search or selecting a different status filter.'}
              </p>
              {tenants.length === 0 && (
                <button type="button" className="cc-btn cc-btn-primary" onClick={openOnboardModal}>
                  <Plus size={15} />
                  <span>Onboard Company</span>
                </button>
              )}
            </div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="companies-table-caption">
              <table>
                <caption id="companies-table-caption" className="visually-hidden">
                  Onboarded client companies
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Company</th>
                    <th scope="col">Plan &amp; Quota Load</th>
                    <th scope="col">Usage &amp; Connected Bots</th>
                    <th scope="col">Live Voice Permission</th>
                    <th scope="col">Status</th>
                    <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTenants.map((tenant) => {
                    const voiceUrl = getCompanyVoiceAppUrl(tenant.slug, tenant.id);
                    const activeStreams = poolMetrics?.active_by_tenant?.[String(tenant.id)] ?? 0;
                    const quotaPct = Math.min(100, Math.round((activeStreams / Math.max(1, tenant.max_concurrent_sessions)) * 100));
                    const rejections = poolMetrics?.quota_rejections_by_tenant?.[String(tenant.id)] ?? 0;
                    const totalBots = tenant.agents_count + tenant.portal_agents_count;
                    return (
                      <tr key={tenant.id}>
                        <th scope="row">
                          <div className="cc-cell-stack">
                            <span>{tenant.name}</span>
                            <div className="cc-cell-meta">
                              <a
                                href={voiceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="cc-inline-link"
                                title={`Open ${tenant.name}'s customer voice app (${voiceUrl})`}
                              >
                                <ExternalLink size={12} />
                                <span>Open Voice App</span>
                              </a>
                            </div>
                          </div>
                        </th>

                        <td>
                          <div className="cc-cell-stack" style={{ minWidth: 155 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span className={`cc-badge ${tenant.plan === 'Enterprise' ? 'cc-badge-blue' : tenant.plan === 'Growth' ? 'cc-badge-green' : 'cc-badge-neutral'}`}>
                                {tenant.plan}
                              </span>
                              <span className="cc-cell-meta" style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {activeStreams} / {tenant.max_concurrent_sessions} live
                              </span>
                            </div>
                            <div className="cc-meter-track" aria-hidden="true" style={{ maxWidth: 145 }}>
                              <div
                                className="cc-meter-fill"
                                style={{
                                  width: `${quotaPct}%`,
                                  background: quotaPct >= 90 ? '#ef4444' : quotaPct >= 70 ? '#f59e0b' : 'var(--primary)',
                                }}
                              />
                            </div>
                            {rejections > 0 && (
                              <span style={{ fontSize: '0.71rem', color: '#dc2626', fontWeight: 600 }}>
                                {rejections} call{rejections === 1 ? '' : 's'} hit limit (upgrade fit)
                              </span>
                            )}
                          </div>
                        </td>

                        <td>
                          <div className="cc-cell-stack">
                            <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                              {(tenant.total_sessions ?? tenant.sessions_24h).toLocaleString()} calls · {(tenant.total_minutes ?? 0).toFixed(1)} min
                            </span>
                            <span className="cc-cell-meta">
                              {tenant.sessions_24h} today · {totalBots} bot{totalBots === 1 ? '' : 's'} ({tenant.live_agents_count} live)
                            </span>
                          </div>
                        </td>

                        <td>
                          <div className="cc-cell-stack" style={{ gap: 6 }}>
                            <span className="cc-badge cc-badge-blue">
                              {PROVIDER_LABELS[tenant.stt_provider] || tenant.stt_provider}
                            </span>
                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                color: tenant.allow_native_live_voice
                                  ? 'var(--color-accent-green, #059669)'
                                  : 'var(--color-text-secondary)',
                              }}
                              title="Control whether this company can launch a direct speech-to-speech Native Live Voice agent"
                            >
                              <input
                                type="checkbox"
                                {...({ switch: '' } as Record<string, string>)}
                                checked={Boolean(tenant.allow_native_live_voice)}
                                onChange={() => handleToggleNativeLiveVoice(tenant)}
                                style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                              />
                              <span>
                                {!tenant.allow_native_live_voice
                                  ? 'Locked (STT/TTS Only)'
                                  : tenant.agent_paused
                                  ? 'Allowed (Company Paused)'
                                  : tenant.native_voice_enabled
                                  ? 'Direct Live Enabled'
                                  : 'Allowed (Company Standby)'}
                              </span>
                            </label>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`cc-badge ${
                              tenant.status === 'Active'
                                ? 'cc-badge-green'
                                : tenant.status === 'Trial'
                                ? 'cc-badge-amber'
                                : 'cc-badge-red'
                            }`}
                          >
                            {tenant.status}
                          </span>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div className="cc-actions-row">
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm cc-btn-secondary cc-btn-icon-only"
                              onClick={() => handleCopyVoiceLink(tenant)}
                              title={`Copy ${tenant.name} customer voice link`}
                              aria-label={`Copy voice link for ${tenant.name}`}
                            >
                              {copiedTenantId === tenant.id ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm cc-btn-secondary"
                              onClick={() => loadAdminsForTenant(tenant)}
                              title="Manage Company Admin accounts"
                            >
                              <Users size={13} />
                              <span>Admins ({tenant.admins_count})</span>
                            </button>
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm cc-btn-secondary"
                              onClick={() => openEditTenant(tenant)}
                              title="Edit company details and call quota"
                            >
                              <Pencil size={13} />
                              <span>Edit</span>
                            </button>
                            {tenant.id !== 1 && (
                              <button
                                type="button"
                                className="cc-btn cc-btn-sm cc-btn-secondary"
                                onClick={() => handleToggleTenantStatus(tenant)}
                              >
                                {tenant.status === 'Active' ? 'Suspend' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ================================================================
          TAB 3: CLOUD SPEECH POOL (Dedicated Voice Capacity & Usage)
         ================================================================ */}
      {activeTab === 'providers' && (
        <>
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <div className="stat-card">
              <div className="stat-card-label">
                <Cloud size={15} />
                <span>Listening Capacity</span>
              </div>
              <div className="stat-card-value">
                {activeStt} / {limitStt}
              </div>
              <div className="cc-meter-track" aria-hidden="true">
                <div
                  className="cc-meter-fill"
                  style={{ width: `${Math.min(100, Math.round((activeStt / Math.max(1, limitStt)) * 100))}%` }}
                />
              </div>
              <div className="stat-card-sub">
                {poolMetrics?.total_stt_requests ?? 0} total spoken requests processed
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Cloud size={15} />
                <span>Speaking Capacity</span>
              </div>
              <div className="stat-card-value">
                {activeTts} / {limitTts}
              </div>
              <div className="cc-meter-track" aria-hidden="true">
                <div
                  className="cc-meter-fill"
                  style={{ width: `${Math.min(100, Math.round((activeTts / Math.max(1, limitTts)) * 100))}%` }}
                />
              </div>
              <div className="stat-card-sub">
                {poolMetrics?.total_tts_requests ?? 0} total voice replies delivered
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-card-label">
                <Cpu size={15} />
                <span>Cloud Offload Rate</span>
              </div>
              <div className="stat-card-value">
                {poolMetrics ? `${Math.round(poolMetrics.cloud_offload_percent)}%` : '100%'}
              </div>
              <div className="stat-card-sub">
                Local server backup capped at {providers?.limits.max_local_cpu_stt ?? 2} simultaneous jobs
              </div>
            </div>
          </div>

          {providers && (
            <form className="cc-card" onSubmit={handleSavePool} aria-labelledby="pool-settings-heading">
              <div className="cc-card-header">
                <div>
                  <h2 id="pool-settings-heading" className="cc-card-title">
                    Shared Cloud Speech &amp; Capacity Settings
                  </h2>
                  <p className="cc-card-sub">
                    Applies to all companies using the Shared Cloud Pool while protecting the host server CPU.
                  </p>
                </div>
                <button type="submit" className="cc-btn cc-btn-primary" disabled={savingPool}>
                  {savingPool ? 'Saving...' : 'Save Pool Settings'}
                </button>
              </div>
              <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <fieldset className="cc-fieldset">
                  <legend className="cc-legend">Cloud Providers</legend>
                  <div className="cc-form-grid">
                    <div className="form-group">
                      <label htmlFor="pool-stt" className="form-label">
                        Hearing Customers (Speech-to-Text)
                      </label>
                      <select
                        id="pool-stt"
                        className="form-select"
                        value={sttStrategy}
                        onChange={(e) => setSttStrategy(e.target.value)}
                      >
                        {providers.allowed_stt_strategies.map((s) => (
                          <option key={s} value={s}>
                            {STT_STRATEGY_LABELS[s] || s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="pool-tts" className="form-label">
                        Speaking Replies (Text-to-Speech)
                      </label>
                      <select
                        id="pool-tts"
                        className="form-select"
                        value={ttsStrategy}
                        onChange={(e) => setTtsStrategy(e.target.value)}
                      >
                        {providers.allowed_tts_strategies.map((s) => (
                          <option key={s} value={s}>
                            {TTS_STRATEGY_LABELS[s] || s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </fieldset>

                <fieldset className="cc-fieldset">
                  <legend className="cc-legend">Simultaneous Capacity Limits</legend>
                  <div className="cc-form-grid-3">
                    <div className="form-group">
                      <label htmlFor="pool-max-stt" className="form-label">
                        Max Cloud Listening Streams
                      </label>
                      <input
                        id="pool-max-stt"
                        type="number"
                        className="form-input"
                        value={maxCloudStt}
                        onChange={(e) => setMaxCloudStt(Number(e.target.value))}
                        min={1}
                        max={500}
                      />
                      <span className="cc-form-hint">Shared across all active callers.</span>
                    </div>
                    <div className="form-group">
                      <label htmlFor="pool-max-tts" className="form-label">
                        Max Cloud Speaking Streams
                      </label>
                      <input
                        id="pool-max-tts"
                        type="number"
                        className="form-input"
                        value={maxCloudTts}
                        onChange={(e) => setMaxCloudTts(Number(e.target.value))}
                        min={1}
                        max={500}
                      />
                      <span className="cc-form-hint">Concurrent neural voice responses.</span>
                    </div>
                    <div className="form-group">
                      <label htmlFor="pool-max-cpu" className="form-label">
                        Local Server Backup Cap
                      </label>
                      <input
                        id="pool-max-cpu"
                        type="number"
                        className="form-input"
                        value={maxLocalCpu}
                        onChange={(e) => setMaxLocalCpu(Number(e.target.value))}
                        min={1}
                        max={16}
                      />
                      <span className="cc-form-hint">Prevents CPU overload if cloud fails over.</span>
                    </div>
                  </div>
                </fieldset>
              </div>
            </form>
          )}

          {/* Compact Usage by Company table */}
          <section className="cc-card">
            <div className="cc-card-header">
              <div>
                <h2 className="cc-card-title">Voice Usage by Company</h2>
                <p className="cc-card-sub">Live call utilization and assigned speech engine per workspace</p>
              </div>
            </div>
            <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="usage-table-caption">
              <table>
                <caption id="usage-table-caption" className="visually-hidden">
                  Voice usage by company
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Company</th>
                    <th scope="col">Assigned Engine</th>
                    <th scope="col">Live Calls / Limit</th>
                    <th scope="col">Total Voice Turns</th>
                    <th scope="col" style={{ textAlign: 'right' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tenants.map((tenant) => {
                    const activeStreams = poolMetrics?.active_by_tenant?.[String(tenant.id)] ?? 0;
                    const totalReqs = poolMetrics?.requests_by_tenant?.[String(tenant.id)] ?? 0;
                    return (
                      <tr key={tenant.id}>
                        <th scope="row">{tenant.name}</th>
                        <td>
                          <div className="cc-cell-stack" style={{ gap: 6 }}>
                            <span className="cc-badge cc-badge-blue">
                              {PROVIDER_LABELS[tenant.stt_provider] || tenant.stt_provider}
                            </span>
                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                color: tenant.allow_native_live_voice
                                  ? 'var(--color-accent-green, #059669)'
                                  : 'var(--color-text-secondary)',
                              }}
                              title="Control whether this company can launch a direct speech-to-speech Native Live Voice agent"
                            >
                              <input
                                type="checkbox"
                                {...({ switch: '' } as Record<string, string>)}
                                checked={Boolean(tenant.allow_native_live_voice)}
                                onChange={() => handleToggleNativeLiveVoice(tenant)}
                                style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                              />
                              <span>
                                {tenant.allow_native_live_voice ? 'Native Live Voice' : 'STT/TTS Only'}
                              </span>
                            </label>
                          </div>
                        </td>
                        <td>
                          {activeStreams} / {tenant.max_concurrent_sessions}
                        </td>
                        <td>{totalReqs}</td>
                        <td style={{ textAlign: 'right' }}>
                          <span
                            className={`cc-badge ${
                              tenant.status === 'Active'
                                ? 'cc-badge-green'
                                : tenant.status === 'Trial'
                                ? 'cc-badge-amber'
                                : 'cc-badge-red'
                            }`}
                          >
                            {tenant.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ================================================================
          MODAL 1: ONBOARD NEW COMPANY
         ================================================================ */}
      <dialog
        ref={onboardDialogRef}
        className="cc-dialog"
        aria-labelledby="onboard-dialog-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <div>
            <h2 id="onboard-dialog-title" className="cc-dialog-title">
              <Building2 size={18} style={{ color: 'var(--primary)' }} />
              Onboard New Company
            </h2>
            <p className="cc-dialog-sub">
              Creates a private workspace for the company’s chatbots, routing rules, branding, and call logs.
            </p>
          </div>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setShowOnboard(false)}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleOnboard} method="POST">
          <div className="cc-dialog-body">
            <fieldset className="cc-fieldset">
              <legend className="cc-legend">Company Workspace</legend>
              <div className="cc-form-grid">
                <div className="form-group">
                  <label htmlFor="ob-name" className="form-label">
                    Company Name <span className="required">*</span>
                  </label>
                  <input
                    id="ob-name"
                    className="form-input"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g., Ceylon Bank"
                    required
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="ob-slug" className="form-label">
                    Custom Link Name (Optional)
                  </label>
                  <input
                    id="ob-slug"
                    className="form-input"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="ceylon-bank (auto-created)"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="ob-plan" className="form-label">
                    Subscription Plan
                  </label>
                  <select
                    id="ob-plan"
                    className="form-select"
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as 'Starter' | 'Growth' | 'Enterprise')}
                  >
                    <option value="Enterprise">Enterprise</option>
                    <option value="Growth">Growth</option>
                    <option value="Starter">Starter</option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="ob-quota" className="form-label">
                    Simultaneous Call Limit
                  </label>
                  <input
                    id="ob-quota"
                    type="number"
                    className="form-input"
                    value={maxConcurrent}
                    onChange={(e) => setMaxConcurrent(Number(e.target.value))}
                    min={1}
                    max={5000}
                  />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="ob-email" className="form-label">
                  Contact Email (Optional)
                </label>
                <input
                  id="ob-email"
                  name="contact_email"
                  type="email"
                  className="form-input"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="ops@company.lk"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              <div className="form-group" style={{ marginTop: 4 }}>
                <label
                  htmlFor="ob-native-live"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.86rem', fontWeight: 600 }}
                >
                  <input
                    id="ob-native-live"
                    name="allow_native_live_voice"
                    type="checkbox"
                    {...({ switch: '' } as Record<string, string>)}
                    checked={allowNativeLive}
                    onChange={(e) => setAllowNativeLive(e.target.checked)}
                    aria-describedby="ob-native-live-hint"
                    style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                  />
                  <span>Allow Native Live Voice (Direct Speech-to-Speech)</span>
                </label>
                <span id="ob-native-live-hint" className="cc-form-hint">
                  Lets this company build a direct audio-in/audio-out Gemini Live agent (billed under its concurrent call quota). Leave off for external STT/TTS chatbots only.
                </span>
              </div>
            </fieldset>

            <fieldset className="cc-fieldset">
              <legend className="cc-legend">First Company Admin Login (Optional)</legend>
              <div className="cc-form-grid">
                <div className="form-group">
                  <label htmlFor="ob-user" className="form-label">
                    Admin Username
                  </label>
                  <input
                    id="ob-user"
                    className="form-input"
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="e.g., ceylon_admin"
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="ob-pass" className="form-label">
                    Password (10+ characters)
                  </label>
                  <input
                    id="ob-pass"
                    type="password"
                    className="form-input"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 10 characters"
                    autoComplete="new-password"
                    minLength={adminUsername.trim() ? 10 : undefined}
                  />
                </div>
              </div>
            </fieldset>
          </div>

          <div className="cc-dialog-footer">
            <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setShowOnboard(false)}>
              Cancel
            </button>
            <button type="submit" className="cc-btn cc-btn-primary" disabled={savingTenant}>
              {savingTenant ? 'Creating...' : 'Create Company Workspace'}
            </button>
          </div>
        </form>
      </dialog>

      {/* ================================================================
          MODAL 2: EDIT COMPANY
         ================================================================ */}
      <dialog
        ref={editDialogRef}
        className="cc-dialog"
        aria-labelledby="edit-tenant-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <div>
            <h2 id="edit-tenant-title" className="cc-dialog-title">
              <Pencil size={17} style={{ color: 'var(--primary)' }} />
              Edit Company: {editingTenant?.name}
            </h2>
            {editingTenant && (
              <p className="cc-dialog-sub">
                Voice App Link: <code>{getCompanyVoiceAppUrl(editingTenant.slug, editingTenant.id)}</code>
              </p>
            )}
          </div>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setEditingTenant(null)}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSaveEditTenant} method="POST">
          <div className="cc-dialog-body">
            <div className="cc-form-grid">
              <div className="form-group">
                <label htmlFor="ed-name" className="form-label">
                  Company Name <span className="required">*</span>
                </label>
                <input
                  id="ed-name"
                  className="form-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label htmlFor="ed-plan" className="form-label">
                  Subscription Plan
                </label>
                <select
                  id="ed-plan"
                  className="form-select"
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value as 'Starter' | 'Growth' | 'Enterprise')}
                >
                  <option value="Enterprise">Enterprise</option>
                  <option value="Growth">Growth</option>
                  <option value="Starter">Starter</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="ed-status" className="form-label">
                  Account Status
                </label>
                <select
                  id="ed-status"
                  className="form-select"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'Active' | 'Suspended' | 'Trial')}
                  disabled={editingTenant?.id === 1}
                >
                  <option value="Active">Active (Accepting Calls)</option>
                  <option value="Trial">Trial</option>
                  <option value="Suspended">Suspended (Calls Paused)</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="ed-calls" className="form-label">
                  Simultaneous Call Limit
                </label>
                <input
                  id="ed-calls"
                  type="number"
                  className="form-input"
                  value={editMaxCalls}
                  onChange={(e) => setEditMaxCalls(Number(e.target.value))}
                  min={1}
                  max={5000}
                />
              </div>
              <div className="form-group">
                <label htmlFor="ed-speech" className="form-label">
                  Voice Engine
                </label>
                <select
                  id="ed-speech"
                  className="form-select"
                  value={editSpeechProvider}
                  onChange={(e) => setEditSpeechProvider(e.target.value)}
                >
                  <option value="shared_cloud">Shared Cloud Pool (Recommended)</option>
                  <option value="google_cloud">Google Cloud Speech</option>
                  <option value="azure_cloud">Microsoft Azure Speech</option>
                  <option value="edge_cloud">Microsoft Edge Neural</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="ed-email" className="form-label">
                  Contact Email
                </label>
                <input
                  id="ed-email"
                  name="contact_email"
                  type="email"
                  className="form-input"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="ops@company.lk"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginTop: 8 }}>
              <label
                htmlFor="ed-native-live"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.86rem', fontWeight: 600 }}
              >
                <input
                  id="ed-native-live"
                  name="allow_native_live_voice"
                  type="checkbox"
                  {...({ switch: '' } as Record<string, string>)}
                  checked={editAllowNativeLive}
                  onChange={(e) => setEditAllowNativeLive(e.target.checked)}
                  aria-describedby="ed-native-live-hint"
                  style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <span>Allow Native Live Voice (Direct Speech-to-Speech)</span>
              </label>
              <span id="ed-native-live-hint" className="cc-form-hint">
                Enables direct Gemini Live speech-to-speech sessions for this company, subject to its Simultaneous Call Limit.
              </span>
            </div>
          </div>

          <div className="cc-dialog-footer" style={{ justifyContent: 'space-between' }}>
            <div>
              {editingTenant && editingTenant.id !== 1 && (
                <button
                  type="button"
                  className="cc-btn cc-btn-danger"
                  onClick={() => setDeleteTarget(editingTenant)}
                  disabled={savingEdit}
                >
                  <Trash2 size={14} />
                  <span>Delete Company</span>
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setEditingTenant(null)}>
                Cancel
              </button>
              <button type="submit" className="cc-btn cc-btn-primary" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </dialog>

      {/* ================================================================
          MODAL 3: MANAGE COMPANY ADMINS
         ================================================================ */}
      <dialog
        ref={adminsDialogRef}
        className="cc-dialog"
        aria-labelledby="admins-dialog-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <div>
            <h2 id="admins-dialog-title" className="cc-dialog-title">
              <Users size={18} style={{ color: 'var(--primary)' }} />
              Administrators: {adminModalTenant?.name}
            </h2>
            <p className="cc-dialog-sub">
              Company Admins sign in at the Client Portal and can only view and manage {adminModalTenant?.name}.
            </p>
          </div>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setAdminModalTenant(null)}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cc-dialog-body">
          {adminError && (
            <div className="cc-alert cc-alert-error" role="alert">
              <span>{adminError}</span>
              <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={() => setAdminError(null)}>
                Dismiss
              </button>
            </div>
          )}

          {loadingAdmins ? (
            <p className="cc-muted" style={{ margin: 0 }}>Loading administrators...</p>
          ) : tenantAdmins.length === 0 ? (
            <div className="cc-empty-state" style={{ padding: 24 }}>
              <p className="cc-muted" style={{ margin: 0 }}>
                No administrator logins created for {adminModalTenant?.name} yet.
              </p>
            </div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="admins-table-caption">
              <table>
                <caption id="admins-table-caption" className="visually-hidden">
                  Company administrator accounts
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Username</th>
                    <th scope="col">Role</th>
                    <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tenantAdmins.map((adm) => (
                    <tr key={adm.id}>
                      <th scope="row">{adm.username}</th>
                      <td>
                        <span className="cc-badge cc-badge-blue">
                          {adm.role === 'super_admin' ? 'SLT Super Admin' : 'Company Admin'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {resetAdminId === adm.id ? (
                          <div className="cc-actions-row">
                            <input
                              type="password"
                              className="form-input"
                              style={{ width: 175, height: 32, padding: '4px 10px' }}
                              placeholder="New password (10+ chars)"
                              value={resetPasswordValue}
                              onChange={(e) => setResetPasswordValue(e.target.value)}
                              autoComplete="new-password"
                              aria-label={`New password for ${adm.username}`}
                            />
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm cc-btn-primary"
                              onClick={() => handleResetAdminPassword(adm)}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm cc-btn-secondary"
                              onClick={() => {
                                setResetAdminId(null);
                                setResetPasswordValue('');
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="cc-actions-row">
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm cc-btn-secondary"
                              onClick={() => {
                                setResetAdminId(adm.id);
                                setResetPasswordValue('');
                              }}
                            >
                              <KeyRound size={13} />
                              <span>Reset Password</span>
                            </button>
                            {adminModalTenant && !(adminModalTenant.id === 1 && adm.role === 'super_admin') && (
                              <button
                                type="button"
                                className="cc-btn cc-btn-sm cc-btn-danger"
                                onClick={() => handleDeleteAdmin(adm)}
                                aria-label={`Remove ${adm.username}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <form
            onSubmit={handleCreateTenantAdmin}
            style={{ borderTop: '1px solid var(--color-border-light)', paddingTop: 16 }}
          >
            <fieldset className="cc-fieldset">
              <legend className="cc-legend">Add Company Admin</legend>
              <div className="cc-form-grid">
                <div className="form-group">
                  <label htmlFor="new-adm-user" className="form-label">
                    Username <span className="required">*</span>
                  </label>
                  <input
                    id="new-adm-user"
                    className="form-input"
                    value={newAdminUser}
                    onChange={(e) => setNewAdminUser(e.target.value)}
                    placeholder="e.g., ceylon_ops"
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="new-adm-pass" className="form-label">
                    Password (10+ characters) <span className="required">*</span>
                  </label>
                  <input
                    id="new-adm-pass"
                    type="password"
                    className="form-input"
                    value={newAdminPass}
                    onChange={(e) => setNewAdminPass(e.target.value)}
                    placeholder="Minimum 10 characters"
                    autoComplete="new-password"
                    required
                    minLength={10}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="cc-btn cc-btn-primary">
                  <Plus size={14} />
                  <span>Add Admin Account</span>
                </button>
              </div>
            </fieldset>
          </form>
        </div>

        <div className="cc-dialog-footer">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setAdminModalTenant(null)}>
            Done
          </button>
        </div>
      </dialog>

      {/* ================================================================
          MODAL 4: CONFIRM DELETE COMPANY (Safe action autofocused)
         ================================================================ */}
      <dialog
        ref={deleteDialogRef}
        className="cc-dialog cc-dialog-sm"
        aria-labelledby="delete-tenant-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <h2 id="delete-tenant-title" className="cc-dialog-title">
            Delete Company Workspace?
          </h2>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setDeleteTarget(null)}
            aria-label="Close confirmation"
          >
            <X size={18} />
          </button>
        </div>
        <div className="cc-dialog-body">
          <p className="cc-muted" style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.5 }}>
            Are you sure you want to permanently remove <strong>{deleteTarget?.name}</strong> and its isolated chatbots,
            routing rules, and administrator accounts? This cannot be undone.
          </p>
        </div>
        <div className="cc-dialog-footer">
          <button
            type="button"
            className="cc-btn cc-btn-secondary"
            onClick={() => setDeleteTarget(null)}
            autoFocus
          >
            Keep Company
          </button>
          <button
            type="button"
            className="cc-btn cc-btn-danger-solid"
            onClick={handleConfirmDeleteTenant}
            disabled={savingEdit}
          >
            {savingEdit ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
