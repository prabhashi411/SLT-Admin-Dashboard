import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Plus,
  Play,
  Pencil,
  Trash2,
  Power,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
  Search,
  Lock,
} from 'lucide-react';
import { api } from '../api/client';
import type { Agent, TestResult } from '../types/api';

interface ConnectedAgentsProps {
  onRegisterAgent: () => void;
  onEditAgent: (agent: Agent) => void;
  onBrainChanged?: () => void;
  companyName?: string;
  isPrimaryTenant?: boolean;
}

function useModalDialog(
  ref: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void
) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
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

export default function ConnectedAgents({
  onRegisterAgent,
  onEditAgent,
  onBrainChanged,
  companyName = 'Company',
  isPrimaryTenant = false,
}: ConnectedAgentsProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'standby'>('all');
  const [busyId, setBusyId] = useState<number | 'deactivate' | null>(null);

  // Live Test Modal state
  const [testingAgent, setTestingAgent] = useState<Agent | null>(null);
  const [testMessage, setTestMessage] = useState('Hello, how can you help me today?');
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  // Delete Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const testDialogRef = useRef<HTMLDialogElement>(null);

  useModalDialog(deleteDialogRef, Boolean(deleteTarget), () => setDeleteTarget(null));
  useModalDialog(testDialogRef, Boolean(testingAgent), () => {
    setTestingAgent(null);
    setTestResult(null);
  });

  const loadAgents = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAgents();
      setAgents(res.agents || []);
      setActiveAgentId(res.active_agent_id);
    } catch {
      setError('Could not load connected chatbots. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAgents();
  }, []);

  const filteredAgents = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    return agents.filter((agent) => {
      if (statusFilter === 'active' && !agent.is_active) return false;
      if (statusFilter === 'standby' && agent.is_active) return false;
      if (!q) return true;
      return (
        agent.name.toLowerCase().includes(q) ||
        agent.url.toLowerCase().includes(q)
      );
    });
  }, [agents, statusFilter, localSearch]);

  const activeAgent = agents.find((a) => a.id === activeAgentId || a.is_active) || null;

  const handleToggleActive = async (agent: Agent) => {
    setBusyId(agent.id);
    setError(null);
    try {
      if (agent.is_active) {
        await api.deactivateAgent();
      } else {
        await api.activateAgent(agent.id);
      }
      await loadAgents();
      onBrainChanged?.();
    } catch {
      setError(`Could not update status for "${agent.name}".`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeactivateAll = async () => {
    setBusyId('deactivate');
    setError(null);
    try {
      await api.deactivateAgent();
      await loadAgents();
      onBrainChanged?.();
    } catch {
      setError(
        isPrimaryTenant
          ? 'Could not switch back to the Built-in Assistant.'
          : 'Could not pause the default chatbot.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setBusyId(id);
    try {
      await api.deleteAgent(id);
      setDeleteTarget(null);
      await loadAgents();
      onBrainChanged?.();
    } catch {
      setError(`Could not remove "${deleteTarget.name}".`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRunTest = async (agent: Agent) => {
    setTestingAgent(agent);
    setTestRunning(true);
    setTestResult(null);
    try {
      const res = await api.testAgent({
        id: agent.id,
        name: agent.name,
        url: agent.url,
        method: agent.method,
        auth_header_name: agent.auth_header_name,
        body_template: agent.body_template,
        response_path: agent.response_path,
        timeout_seconds: agent.timeout_seconds,
        streaming: agent.streaming,
        message: testMessage,
        language: 'en',
      });
      setTestResult(res);
      await loadAgents();
    } catch {
      setTestResult({
        ok: false,
        reply: null,
        latency_ms: null,
        error: 'Could not reach the chatbot endpoint.',
        raw_preview: null,
        suggested_path: null,
      });
    } finally {
      setTestRunning(false);
    }
  };

  return (
    <div className="cc-page">
      {/* Page Header */}
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">Connected Chatbots</h1>
          <p className="cc-page-sub">
            Connect your own AI chatbots to {companyName}’s voice assistant. Set one as the default responder or assign standby bots in Topic Routing.
          </p>
        </div>
        <div className="cc-header-actions">
          {activeAgent && (
            <button
              type="button"
              className="cc-btn cc-btn-secondary"
              onClick={handleDeactivateAll}
              disabled={busyId === 'deactivate'}
            >
              <RotateCcw size={15} />
              <span>
                {busyId === 'deactivate'
                  ? 'Updating...'
                  : isPrimaryTenant
                  ? 'Use Built-in AI'
                  : 'Pause Default Bot'}
              </span>
            </button>
          )}
          <button type="button" className="cc-btn cc-btn-primary" onClick={onRegisterAgent}>
            <Plus size={15} />
            <span>Connect Chatbot</span>
          </button>
        </div>
      </div>

      {/* Clear Current Responder Banner */}
      <div className={`cc-alert ${activeAgent ? 'cc-alert-success' : 'cc-alert-info'}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Bot size={18} />
          <div>
            <strong>
              {activeAgent
                ? `Default Answering Bot: ${activeAgent.name}`
                : isPrimaryTenant
                ? 'Currently Answering: Built-in Assistant'
                : `No Default Bot Active — Using Topic Rules or ${companyName} Fallback`}
            </strong>
            <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
              {activeAgent
                ? 'Customer questions that do not match a specific Topic Rule go to this chatbot.'
                : 'Click Activate on any chatbot below to make it your default responder.'}
            </div>
          </div>
        </div>
        {activeAgent && (
          <button
            type="button"
            className="cc-btn cc-btn-secondary cc-btn-sm"
            onClick={() => handleRunTest(activeAgent)}
          >
            <Play size={13} />
            <span>Test Bot</span>
          </button>
        )}
      </div>

      {error && (
        <div className="cc-alert cc-alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <search>
        <div className="cc-toolbar">
          <div style={{ flex: '1 1 260px', maxWidth: 360 }}>
            <div className="topbar-search" style={{ width: '100%' }}>
              <Search size={15} className="topbar-search-icon" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search chatbots by name or URL..."
                aria-label="Search connected chatbots"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="cc-segmented" role="group" aria-label="Filter chatbots by status">
            {(['all', 'active', 'standby'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={statusFilter === tab ? 'active' : ''}
                onClick={() => setStatusFilter(tab)}
              >
                {tab === 'all' ? `All (${agents.length})` : tab === 'active' ? 'Default' : 'Standby'}
              </button>
            ))}
          </div>
        </div>
      </search>

      {/* Table or Empty State */}
      {loading ? (
        <div className="cc-empty-state">
          <Clock size={24} className="spin" style={{ color: 'var(--color-accent-primary)' }} />
          <p className="cc-muted" style={{ margin: 0 }}>Loading connected chatbots...</p>
        </div>
      ) : filteredAgents.length === 0 ? (
        <div className="cc-empty-state">
          <div className="cc-empty-icon">
            <Bot size={22} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
            {agents.length === 0 ? 'No Chatbots Connected Yet' : 'No Matching Chatbots'}
          </h2>
          <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem', maxWidth: 420 }}>
            {agents.length === 0
              ? 'Connect an OpenAI-compatible assistant, Rasa bot, or custom webhook in under a minute using our templates.'
              : 'Try clearing your search or switching status filters.'}
          </p>
          {agents.length === 0 && (
            <button type="button" className="cc-btn cc-btn-primary" onClick={onRegisterAgent} style={{ marginTop: 6 }}>
              <Plus size={15} />
              <span>Connect Your First Chatbot</span>
            </button>
          )}
        </div>
      ) : (
        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="agents-table-caption">
          <table>
            <caption id="agents-table-caption" className="visually-hidden">
              Connected external chatbots
            </caption>
            <thead>
              <tr>
                <th scope="col">Chatbot</th>
                <th scope="col">Connection URL</th>
                <th scope="col">Last Check</th>
                <th scope="col">Status</th>
                <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAgents.map((agent) => (
                <tr key={agent.id}>
                  <th scope="row">
                    <div className="cc-cell-stack">
                      <span>{agent.name}</span>
                      {(agent.streaming || agent.has_auth_header) && (
                        <div className="cc-cell-meta">
                          {agent.streaming && <span className="cc-badge cc-badge-blue">Live Stream</span>}
                          {agent.has_auth_header && (
                            <span className="cc-badge cc-badge-neutral">
                              <Lock size={11} /> Secured
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </th>

                  <td>
                    <div className="cc-cell-stack">
                      <span
                        style={{
                          fontSize: '0.82rem',
                          fontFamily: "'JetBrains Mono', monospace",
                          wordBreak: 'break-all',
                        }}
                      >
                        {agent.url}
                      </span>
                      <span className="cc-cell-meta">Timeout {agent.timeout_seconds}s</span>
                    </div>
                  </td>

                  <td>
                    {agent.last_status === 'ok' ? (
                      <span className="cc-badge cc-badge-green">
                        <CheckCircle2 size={12} />
                        Healthy {agent.last_latency_ms ? `· ${agent.last_latency_ms} ms` : ''}
                      </span>
                    ) : agent.last_status ? (
                      <div className="cc-cell-stack">
                        <span className="cc-badge cc-badge-red" style={{ width: 'fit-content' }}>
                          <AlertCircle size={12} />
                          Check Failed
                        </span>
                        {agent.last_error && (
                          <span
                            style={{
                              fontSize: '0.74rem',
                              color: 'var(--color-accent-red)',
                              maxWidth: 220,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={agent.last_error}
                          >
                            {agent.last_error}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="cc-badge cc-badge-neutral">Not tested</span>
                    )}
                  </td>

                  <td>
                    {agent.is_active ? (
                      <span className="cc-badge cc-badge-green">
                        <span className="cc-dot cc-dot-ok" />
                        Default Bot
                      </span>
                    ) : (
                      <span className="cc-badge cc-badge-neutral">Standby</span>
                    )}
                  </td>

                  <td style={{ textAlign: 'right' }}>
                    <div className="cc-actions-row">
                      <button
                        type="button"
                        className={`cc-btn cc-btn-sm ${agent.is_active ? 'cc-btn-secondary' : 'cc-btn-success'}`}
                        onClick={() => handleToggleActive(agent)}
                        disabled={busyId === agent.id}
                      >
                        <Power size={13} />
                        <span>{agent.is_active ? 'Pause' : 'Activate'}</span>
                      </button>

                      <button
                        type="button"
                        className="cc-btn cc-btn-sm cc-btn-secondary"
                        onClick={() => handleRunTest(agent)}
                        title="Send a live test message"
                      >
                        <Play size={13} />
                        <span>Test</span>
                      </button>

                      <button
                        type="button"
                        className="cc-btn cc-btn-sm cc-btn-secondary"
                        onClick={() => onEditAgent(agent)}
                        title="Edit chatbot settings"
                      >
                        <Pencil size={13} />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        className="cc-btn cc-btn-sm cc-btn-danger"
                        onClick={() => setDeleteTarget(agent)}
                        aria-label={`Delete ${agent.name}`}
                        title="Remove chatbot"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Native <dialog>: Live Test Chatbot */}
      <dialog
        ref={testDialogRef}
        className="cc-dialog"
        aria-labelledby="test-agent-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <div>
            <h2 id="test-agent-title" className="cc-dialog-title">
              <Play size={17} style={{ color: 'var(--primary)' }} />
              Test Chatbot: {testingAgent?.name}
            </h2>
            <p className="cc-dialog-sub">Send a sample customer question to check speed and reply quality.</p>
          </div>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setTestingAgent(null)}
            aria-label="Close test dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cc-dialog-body">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="form-input"
              style={{ flex: '1 1 260px' }}
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              placeholder="Type a sample customer question..."
              aria-label="Sample customer question"
            />
            <button
              type="button"
              className="cc-btn cc-btn-primary"
              onClick={() => testingAgent && handleRunTest(testingAgent)}
              disabled={testRunning}
            >
              <Play size={14} />
              <span>{testRunning ? 'Sending...' : 'Send Test'}</span>
            </button>
          </div>

          {testResult && (
            <div
              className={`cc-alert ${testResult.ok ? 'cc-alert-success' : 'cc-alert-error'}`}
              style={{ flexDirection: 'column', alignItems: 'flex-start' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                {testResult.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>
                  {testResult.ok
                    ? `Reply received in ${testResult.latency_ms ?? 0} ms`
                    : testResult.error || 'Connection test failed'}
                </span>
              </div>
              {testResult.reply && (
                <div style={{ marginTop: 4, fontSize: '0.88rem', lineHeight: 1.5 }}>
                  <strong>Bot replied:</strong> “{testResult.reply}”
                </div>
              )}
              {testResult.suggested_path && (
                <div style={{ fontSize: '0.78rem' }}>
                  Detected reply field: <code>{testResult.suggested_path}</code> (Click Edit to apply it.)
                </div>
              )}
            </div>
          )}
        </div>

        <div className="cc-dialog-footer">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setTestingAgent(null)}>
            Close
          </button>
        </div>
      </dialog>

      {/* Native <dialog>: Delete Confirmation (safe action autofocused) */}
      <dialog
        ref={deleteDialogRef}
        className="cc-dialog cc-dialog-sm"
        aria-labelledby="delete-agent-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <h2 id="delete-agent-title" className="cc-dialog-title">
            Remove Chatbot?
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
            Are you sure you want to remove <strong>{deleteTarget?.name}</strong>?
            {deleteTarget?.is_active &&
              (isPrimaryTenant
                ? ' Since it is currently active, replies will switch back to the Built-in Assistant.'
                : ` Since it is currently active, ${companyName} will fall back to Topic Rules or your fallback message.`)}
          </p>
        </div>

        <div className="cc-dialog-footer">
          <button
            type="button"
            className="cc-btn cc-btn-secondary"
            onClick={() => setDeleteTarget(null)}
            autoFocus
          >
            Keep Chatbot
          </button>
          <button
            type="button"
            className="cc-btn cc-btn-danger-solid"
            onClick={handleConfirmDelete}
            disabled={busyId === deleteTarget?.id}
          >
            {busyId === deleteTarget?.id ? 'Removing...' : 'Remove Chatbot'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
