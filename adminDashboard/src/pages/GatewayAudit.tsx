import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCw,
  Server,
  Key,
  Shield,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  McpClient,
  AuditEntry,
  HubStatus,
  HealthResponse,
  CreateMcpClientResponse,
} from '../types/api';

interface GatewayAuditProps {
  companyName?: string;
  isPrimaryTenant?: boolean;
}

type TabId = 'keys' | 'audit' | 'tools';

const TOOL_CATALOG = [
  {
    name: 'Knowledgebase Search',
    access: 'Public',
    desc: 'Answers general questions on Fiber, Broadband, PeoTV, and 5G packages.',
  },
  {
    name: 'Data Balance & Daily Usage',
    access: 'SMS OTP Required',
    desc: 'Checks remaining gigabytes and daily consumption for a verified subscriber.',
  },
  {
    name: 'Billing History & Last Payment',
    access: 'SMS OTP Required',
    desc: 'Reads monthly invoice amounts and recent payments after SMS verification.',
  },
  {
    name: 'LTE Add-Ons & Fault Reports',
    access: 'SMS OTP Required',
    desc: 'Checks 4G/LTE add-on quotas and open line fault tickets for a customer.',
  },
];

function formatScopeLabel(scope: string): string {
  const map: Record<string, string> = {
    'knowledge:read': 'Read Knowledge',
    'assistant:ask': 'Ask Assistant',
    'account:read': 'Read Account',
  };
  return map[scope] || scope;
}

export default function GatewayAudit({
  companyName = 'Company',
  isPrimaryTenant = false,
}: GatewayAuditProps) {
  const [activeTab, setActiveTab] = useState<TabId>('keys');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [hubStatus, setHubStatus] = useState<HubStatus | null>(null);
  const [healthData, setHealthData] = useState<HealthResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [clients, setClients] = useState<McpClient[]>([]);
  const [newClientName, setNewClientName] = useState('');
  const [newClientScopes, setNewClientScopes] = useState('knowledge:read assistant:ask');
  const [createOpen, setCreateOpen] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<CreateMcpClientResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<McpClient | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [localSearch, setLocalSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'ok' | 'error'>('all');
  const [error, setError] = useState<string | null>(null);

  const createDialogRef = useRef<HTMLDialogElement>(null);
  const revokeDialogRef = useRef<HTMLDialogElement>(null);

  const loadAll = async () => {
    setRefreshing(true);
    try {
      const [hStatus, hData, cList, aLogs] = await Promise.all([
        api.getHubStatus().catch(() => null),
        api.getHealth().catch(() => null),
        api.getMcpClients().catch(() => []),
        api.getAuditLog(100).catch(() => []),
      ]);
      if (hStatus) setHubStatus(hStatus);
      if (hData) setHealthData(hData);
      setClients(cList);
      setAuditLogs(aLogs);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const dialog = createDialogRef.current;
    if (!dialog) return;
    if (createOpen && !dialog.open) dialog.showModal();
    else if (!createOpen && dialog.open) dialog.close();
  }, [createOpen]);

  useEffect(() => {
    const dialog = revokeDialogRef.current;
    if (!dialog) return;
    if (revokeTarget && !dialog.open) dialog.showModal();
    else if (!revokeTarget && dialog.open) dialog.close();
  }, [revokeTarget]);

  useEffect(() => {
    const cleanups: Array<() => void> = [];

    const bindDialog = (dialog: HTMLDialogElement | null, closeFn: () => void) => {
      if (!dialog) return;
      const onClose = () => {
        dialog.returnValue = '';
        closeFn();
      };
      dialog.addEventListener('close', onClose);
      cleanups.push(() => dialog.removeEventListener('close', onClose));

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
        cleanups.push(() => {
          dialog.removeEventListener('pointerdown', onDown);
          dialog.removeEventListener('pointerup', onUp);
        });
      }
    };

    bindDialog(createDialogRef.current, () => {
      setCreateOpen(false);
      setCreatedSecret(null);
    });
    bindDialog(revokeDialogRef.current, () => setRevokeTarget(null));

    return () => cleanups.forEach((fn) => fn());
  }, []);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const order: TabId[] = isPrimaryTenant ? ['keys', 'audit', 'tools'] : ['keys', 'audit'];
    const currentIndex = order.indexOf(activeTab);
    let nextIndex = -1;

    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % order.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + order.length) % order.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = order.length - 1;

    if (nextIndex !== -1) {
      e.preventDefault();
      const nextId = order[nextIndex];
      setActiveTab(nextId);
      const nextBtn = tabRefs.current[nextIndex];
      nextBtn?.focus();
      nextBtn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    setError(null);
    try {
      const scopes = newClientScopes.split(/\s+/).filter(Boolean);
      const res = await api.createMcpClient({ name: newClientName.trim(), scopes });
      setCreatedSecret(res);
      setNewClientName('');
      const refreshed = await api.getMcpClients();
      setClients(refreshed);
    } catch {
      setError('Could not create API key.');
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setError(null);
    try {
      await api.revokeMcpClient(revokeTarget.id);
      setRevokeTarget(null);
      const refreshed = await api.getMcpClients();
      setClients(refreshed);
    } catch {
      setError('Could not revoke API key.');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const q = localSearch.trim().toLowerCase();

  const filteredClients = useMemo(() => {
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.client_id.toLowerCase().includes(q)
    );
  }, [clients, q]);

  const filteredAudit = useMemo(() => {
    return auditLogs.filter((entry) => {
      if (outcomeFilter === 'ok' && entry.outcome !== 'ok') return false;
      if (outcomeFilter === 'error' && entry.outcome === 'ok') return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.actor_id.toLowerCase().includes(q) ||
        (entry.detail || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, outcomeFilter, q]);

  const filteredTools = useMemo(() => {
    if (!q) return TOOL_CATALOG;
    return TOOL_CATALOG.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q)
    );
  }, [q]);

  return (
    <div className="cc-page">
      {/* Header */}
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">API Keys &amp; Activity Log</h1>
          <p className="cc-page-sub">
            Manage partner access keys for {companyName} and review administrator and security activity.
          </p>
        </div>
        <div className="cc-header-actions">
          <button
            type="button"
            className="cc-btn cc-btn-secondary"
            onClick={loadAll}
            disabled={refreshing}
          >
            <RotateCw size={15} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          {activeTab === 'keys' && (
            <button
              type="button"
              className="cc-btn cc-btn-primary"
              onClick={() => {
                setCreatedSecret(null);
                setCreateOpen(true);
              }}
            >
              <Plus size={15} />
              <span>Create API Key</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="cc-alert cc-alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* WAI-ARIA Tablist */}
      <div>
        <div
          role="tablist"
          aria-label="API keys and activity sections"
          className="cc-tablist"
          onKeyDown={handleTabKeyDown}
        >
          <button
            ref={(el) => {
              tabRefs.current[0] = el;
            }}
            type="button"
            role="tab"
            id="keys-tab"
            aria-selected={activeTab === 'keys'}
            tabIndex={activeTab === 'keys' ? 0 : -1}
            onClick={() => setActiveTab('keys')}
          >
            <Key size={16} />
            <span>Partner API Keys ({clients.length})</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current[1] = el;
            }}
            type="button"
            role="tab"
            id="audit-tab"
            aria-selected={activeTab === 'audit'}
            tabIndex={activeTab === 'audit' ? 0 : -1}
            onClick={() => setActiveTab('audit')}
          >
            <Shield size={16} />
            <span>Activity Log ({auditLogs.length})</span>
          </button>

          {isPrimaryTenant && (
            <button
              ref={(el) => {
                tabRefs.current[2] = el;
              }}
              type="button"
              role="tab"
              id="tools-tab"
              aria-selected={activeTab === 'tools'}
              tabIndex={activeTab === 'tools' ? 0 : -1}
              onClick={() => setActiveTab('tools')}
            >
              <Server size={16} />
              <span>Account Tools</span>
            </button>
          )}
        </div>

        {/* Shared Contextual Search Bar */}
        <search style={{ marginBottom: 16 }}>
          <div className="cc-toolbar">
            <div style={{ flex: '1 1 260px', maxWidth: 360 }}>
              <div className="topbar-search" style={{ width: '100%' }}>
                <Search size={15} className="topbar-search-icon" />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder={
                    activeTab === 'keys'
                      ? 'Search API keys by app name...'
                      : activeTab === 'audit'
                      ? 'Search activity by user or action...'
                      : 'Search account tools...'
                  }
                  aria-label="Filter current section"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
            </div>

            {activeTab === 'audit' && (
              <div className="cc-segmented" role="group" aria-label="Filter activity outcome">
                {([
                  { id: 'all', label: 'All Events' },
                  { id: 'ok', label: 'Allowed' },
                  { id: 'error', label: 'Blocked' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={outcomeFilter === f.id ? 'active' : ''}
                    onClick={() => setOutcomeFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </search>

        {/* TAB 1: PARTNER API KEYS */}
        <div
          role="tabpanel"
          aria-labelledby="keys-tab"
          hidden={activeTab !== 'keys'}
          tabIndex={activeTab === 'keys' ? 0 : undefined}
        >
          <div className="cc-tabpanel-inner">
            {filteredClients.length === 0 ? (
              <div className="cc-empty-state">
                <div className="cc-empty-icon">
                  <Key size={22} />
                </div>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                  {clients.length === 0 ? 'No Partner API Keys Yet' : 'No Matching API Keys'}
                </h2>
                <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem', maxWidth: 420 }}>
                  {clients.length === 0
                    ? `Create an access key when a mobile app, CRM, or partner system needs to connect to ${companyName}’s assistant.`
                    : 'Try clearing your search filter.'}
                </p>
                {clients.length === 0 && (
                  <button
                    type="button"
                    className="cc-btn cc-btn-primary"
                    onClick={() => {
                      setCreatedSecret(null);
                      setCreateOpen(true);
                    }}
                    style={{ marginTop: 6 }}
                  >
                    <Plus size={15} />
                    <span>Create API Key</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="keys-table-caption">
                <table>
                  <caption id="keys-table-caption" className="visually-hidden">
                    Partner API keys
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Application</th>
                      <th scope="col">Key ID</th>
                      <th scope="col">Access Permissions</th>
                      <th scope="col">Created</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClients.map((c) => (
                      <tr key={c.id}>
                        <th scope="row">{c.name}</th>
                        <td>
                          <code style={{ fontSize: '0.8rem' }}>{c.client_id}</code>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {c.scopes.map((s, idx) => (
                              <span key={idx} className="cc-badge cc-badge-neutral">
                                {formatScopeLabel(s)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>{c.created_at ? new Date(c.created_at).toLocaleDateString() : '—'}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="cc-btn cc-btn-sm cc-btn-danger"
                            onClick={() => setRevokeTarget(c)}
                            aria-label={`Revoke key for ${c.name}`}
                          >
                            <Trash2 size={13} />
                            <span>Revoke</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* TAB 2: ACTIVITY & SECURITY LOG */}
        <div
          role="tabpanel"
          aria-labelledby="audit-tab"
          hidden={activeTab !== 'audit'}
          tabIndex={activeTab === 'audit' ? 0 : undefined}
        >
          <div className="cc-tabpanel-inner">
            {filteredAudit.length === 0 ? (
              <div className="cc-empty-state">
                <div className="cc-empty-icon">
                  <Shield size={22} />
                </div>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>No Activity Recorded</h2>
                <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem' }}>
                  No recent events match your current filters.
                </p>
              </div>
            ) : (
              <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="audit-table-caption">
                <table>
                  <caption id="audit-table-caption" className="visually-hidden">
                    Activity and security log
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Time</th>
                      <th scope="col">User / App</th>
                      <th scope="col">Action</th>
                      <th scope="col">Result</th>
                      <th scope="col">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudit.map((entry) => (
                      <tr key={entry.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                          {new Date(entry.created_at).toLocaleString()}
                        </td>
                        <th scope="row">
                          <span>{entry.actor_id}</span>
                        </th>
                        <td>
                          <span style={{ fontSize: '0.84rem' }}>{entry.action}</span>
                        </td>
                        <td>
                          <span className={`cc-badge ${entry.outcome === 'ok' ? 'cc-badge-green' : 'cc-badge-red'}`}>
                            {entry.outcome === 'ok' ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                            {entry.outcome === 'ok' ? 'Allowed' : 'Blocked'}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                          {entry.detail || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* TAB 3: ACCOUNT TOOLS (Primary tenant only) */}
        {isPrimaryTenant && (
          <div
            role="tabpanel"
            aria-labelledby="tools-tab"
            hidden={activeTab !== 'tools'}
            tabIndex={activeTab === 'tools' ? 0 : undefined}
          >
            <div className="cc-tabpanel-inner">
              <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <div className="stat-card">
                  <div className="stat-card-label">Service Connection</div>
                  <div className="stat-card-value">
                    {healthData?.mcp_hub?.breaker_open
                      ? `Paused (${healthData.mcp_hub.breaker_seconds_left}s)`
                      : healthData?.mcp_hub?.reachable
                      ? 'Connected'
                      : 'Standby'}
                  </div>
                  <div className="stat-card-sub">Billing and broadband lookup service</div>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Verified Callers</div>
                  <div className="stat-card-value">{hubStatus?.gateway.sessions ?? 0}</div>
                  <div className="stat-card-sub">Customers currently verified via SMS OTP</div>
                </div>

                <div className="stat-card">
                  <div className="stat-card-label">Average Lookup Speed</div>
                  <div className="stat-card-value">
                    {hubStatus?.tool_agent.turns ? `${hubStatus.tool_agent.avg_tool_ms} ms` : '—'}
                  </div>
                  <div className="stat-card-sub">{hubStatus?.tool_agent.turns ?? 0} total lookups</div>
                </div>
              </div>

              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Built-in Account Capabilities</h2>
                    <p className="cc-card-sub">
                      Which account lookups are open vs. protected by customer SMS verification
                    </p>
                  </div>
                </div>
                <div className="cc-card-body">
                  <div className="cc-two-col">
                    {filteredTools.map((tool) => (
                      <div key={tool.name} className="cc-check-item" style={{ justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="cc-check-title">{tool.name}</span>
                            <span className={`cc-badge ${tool.access === 'Public' ? 'cc-badge-blue' : 'cc-badge-green'}`}>
                              {tool.access}
                            </span>
                          </div>
                          <div className="cc-check-desc">{tool.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Native <dialog>: Create API Key */}
      <dialog
        ref={createDialogRef}
        className="cc-dialog cc-dialog-sm"
        aria-labelledby="create-key-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <h2 id="create-key-title" className="cc-dialog-title">
            <Key size={18} style={{ color: 'var(--primary)' }} />
            Create Partner API Key
          </h2>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => {
              setCreateOpen(false);
              setCreatedSecret(null);
            }}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {createdSecret ? (
          <>
            <div className="cc-dialog-body">
              <div className="cc-alert cc-alert-success">
                <span>Copy this secret key now — for security, it will not be shown again.</span>
              </div>

              <div className="form-group">
                <label className="form-label">Key ID</label>
                <input type="text" readOnly className="form-input font-mono" value={createdSecret.client.client_id} />
              </div>

              <div className="form-group">
                <label className="form-label">Secret Key</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input type="text" readOnly className="form-input font-mono" value={createdSecret.client_secret} />
                  <button
                    type="button"
                    className="cc-btn cc-btn-secondary"
                    onClick={() => copyToClipboard(createdSecret.client_secret)}
                  >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>
            <div className="cc-dialog-footer">
              <button
                type="button"
                className="cc-btn cc-btn-primary"
                onClick={() => {
                  setCreateOpen(false);
                  setCreatedSecret(null);
                }}
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleCreateClient} method="POST">
            <div className="cc-dialog-body">
              <div className="form-group">
                <label htmlFor="client-name" className="form-label">
                  Application Name <span className="required">*</span>
                </label>
                <input
                  id="client-name"
                  type="text"
                  className="form-input"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="e.g., Mobile App or CRM"
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label htmlFor="client-scopes" className="form-label">
                  Access Permissions
                </label>
                <input
                  id="client-scopes"
                  type="text"
                  className="form-input font-mono"
                  value={newClientScopes}
                  onChange={(e) => setNewClientScopes(e.target.value)}
                />
                <span className="cc-form-hint">Default allows reading knowledge and asking the assistant.</span>
              </div>
            </div>

            <div className="cc-dialog-footer">
              <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="cc-btn cc-btn-primary">
                Generate Key
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Native <dialog>: Confirm Revoke API Key */}
      <dialog
        ref={revokeDialogRef}
        className="cc-dialog cc-dialog-sm"
        aria-labelledby="revoke-key-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <h2 id="revoke-key-title" className="cc-dialog-title">
            Revoke API Key?
          </h2>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setRevokeTarget(null)}
            aria-label="Close confirmation"
          >
            <X size={18} />
          </button>
        </div>
        <div className="cc-dialog-body">
          <p className="cc-muted" style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.5 }}>
            Revoking <strong>{revokeTarget?.name}</strong> will immediately disconnect any partner app using this key.
          </p>
        </div>
        <div className="cc-dialog-footer">
          <button
            type="button"
            className="cc-btn cc-btn-secondary"
            onClick={() => setRevokeTarget(null)}
            autoFocus
          >
            Keep Key
          </button>
          <button type="button" className="cc-btn cc-btn-danger-solid" onClick={handleConfirmRevoke}>
            Revoke Key
          </button>
        </div>
      </dialog>
    </div>
  );
}
