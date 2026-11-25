import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GitBranch,
  Plus,
  Trash2,
  RefreshCw,
  AlertCircle,
  Pencil,
  Sparkles,
  Bot,
  X,
  Search,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Agent, RoutingRuleItem } from '../types/api';

interface RoutingRulesPageProps {
  onNavigateToAgents?: () => void;
  onRulesChanged?: () => void;
  onToast?: (msg: string) => void;
}

const TOPIC_PRESETS = [
  {
    label: 'Billing & Payments',
    ruleName: 'Billing & Invoice Inquiries',
    topic: 'billing, bill, invoice, payment, balance',
    priority: 'High' as const,
  },
  {
    label: 'Technical Support',
    ruleName: 'Technical & Service Support',
    topic: 'fiber, broadband, internet, outage, router, fault',
    priority: 'High' as const,
  },
  {
    label: 'Sales & Packages',
    ruleName: 'Packages & New Connections',
    topic: 'package, plan, upgrade, price, offer',
    priority: 'Normal' as const,
  },
  {
    label: 'All Other Questions',
    ruleName: 'General Catch-All Route',
    topic: '*',
    priority: 'Normal' as const,
  },
];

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

export default function RoutingRulesPage({
  onNavigateToAgents,
  onRulesChanged,
  onToast,
}: RoutingRulesPageProps) {
  const { adminUser } = useAuth();
  const [rules, setRules] = useState<RoutingRuleItem[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');

  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState<RoutingRuleItem | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [topic, setTopic] = useState('');
  const [targetAgent, setTargetAgent] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'High' | 'Emergency'>('Normal');
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RoutingRuleItem | null>(null);

  const formDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  useModalDialog(formDialogRef, showForm, () => setShowForm(false));
  useModalDialog(deleteDialogRef, Boolean(deleteTarget), () => setDeleteTarget(null));

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rList, aRes] = await Promise.all([
        api.getRoutingRules(),
        api.getAgents().catch(() => ({ agents: [], active_agent_id: null })),
      ]);
      setRules(rList);
      const botList = aRes.agents || [];
      setAgents(botList);
      if (!targetAgent && botList.length > 0) {
        setTargetAgent(botList[0].name);
      }
    } catch {
      setError('Could not load topic routing rules.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [adminUser?.tenant_id]);

  const openCreateForm = () => {
    setEditingRule(null);
    setRuleName('');
    setTopic('');
    setTargetAgent(agents[0]?.name || '');
    setPriority('Normal');
    setError(null);
    setShowForm(true);
  };

  const openEditForm = (rule: RoutingRuleItem) => {
    setEditingRule(rule);
    setRuleName(rule.rule_name);
    setTopic(rule.topic);
    setTargetAgent(rule.target_agent || agents[0]?.name || '');
    setPriority(rule.priority || 'Normal');
    setError(null);
    setShowForm(true);
  };

  const applyPreset = (preset: (typeof TOPIC_PRESETS)[number]) => {
    if (!ruleName.trim() || TOPIC_PRESETS.some((p) => p.ruleName === ruleName)) {
      setRuleName(preset.ruleName);
    }
    setTopic(preset.topic);
    setPriority(preset.priority);
    if (!targetAgent && agents.length > 0) {
      setTargetAgent(agents[0].name);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !topic.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      if (editingRule) {
        await api.updateRoutingRule(editingRule.id, {
          rule_name: ruleName.trim(),
          topic: topic.trim(),
          target_agent: targetAgent.trim(),
          priority,
        });
        onToast?.(`Updated rule "${ruleName.trim()}".`);
      } else {
        await api.createRoutingRule({
          rule_name: ruleName.trim(),
          topic: topic.trim(),
          target_agent: targetAgent.trim(),
          priority,
        });
        onToast?.(`Created rule "${ruleName.trim()}".`);
      }
      setEditingRule(null);
      setShowForm(false);
      await loadData();
      onRulesChanged?.();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not save routing rule.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (rule: RoutingRuleItem) => {
    try {
      const updated = await api.toggleRoutingRule(rule.id, !rule.status);
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      onRulesChanged?.();
    } catch {
      setError('Could not update routing rule status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteRoutingRule(deleteTarget.id);
      setRules((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      onToast?.(`Removed rule "${deleteTarget.rule_name}".`);
      setDeleteTarget(null);
      onRulesChanged?.();
    } catch {
      setError('Could not remove routing rule.');
    }
  };

  const filtered = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    return rules.filter((r) => {
      if (statusFilter === 'active' && !r.status) return false;
      if (statusFilter === 'paused' && r.status) return false;
      if (!q) return true;
      return (
        r.rule_name.toLowerCase().includes(q) ||
        r.topic.toLowerCase().includes(q) ||
        (r.target_agent || '').toLowerCase().includes(q)
      );
    });
  }, [rules, localSearch, statusFilter]);

  return (
    <div className="cc-page">
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">Topic Routing</h1>
          <p className="cc-page-sub">
            Send specific customer questions (such as billing, support, or sales) to the right chatbot automatically.
          </p>
        </div>
        <div className="cc-header-actions">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={loadData} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
          <button type="button" className="cc-btn cc-btn-primary" onClick={openCreateForm}>
            <Plus size={15} />
            <span>Add Routing Rule</span>
          </button>
        </div>
      </div>

      {agents.length === 0 && !loading && (
        <div className="cc-alert cc-alert-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Bot size={18} />
            <div>
              <strong>Connect a Chatbot First</strong>
              <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                Connect at least one chatbot in Chatbots so you can assign customer topics to it here.
              </div>
            </div>
          </div>
          {onNavigateToAgents && (
            <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={onNavigateToAgents}>
              <span>Go to Chatbots</span>
            </button>
          )}
        </div>
      )}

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

      {/* Search & Status Filter */}
      <search>
        <div className="cc-toolbar">
          <div style={{ flex: '1 1 260px', maxWidth: 360 }}>
            <div className="topbar-search" style={{ width: '100%' }}>
              <Search size={15} className="topbar-search-icon" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search rules by name, topic, or chatbot..."
                aria-label="Search topic routing rules"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="cc-segmented" role="group" aria-label="Filter rules by status">
            {(['all', 'active', 'paused'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={statusFilter === tab ? 'active' : ''}
                onClick={() => setStatusFilter(tab)}
              >
                {tab === 'all' ? `All (${rules.length})` : tab === 'active' ? 'Active' : 'Paused'}
              </button>
            ))}
          </div>
        </div>
      </search>

      {filtered.length === 0 ? (
        <div className="cc-empty-state">
          <div className="cc-empty-icon">
            <GitBranch size={22} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
            {rules.length === 0 ? 'No Topic Routing Rules Yet' : 'No Matching Rules'}
          </h2>
          <p className="cc-muted" style={{ margin: 0, fontSize: '0.86rem', maxWidth: 420 }}>
            {rules.length === 0
              ? 'Create a rule to send billing, technical support, or sales questions directly to a specialized chatbot.'
              : 'Try clearing your search or changing the status filter.'}
          </p>
          {rules.length === 0 && (
            <button type="button" className="cc-btn cc-btn-primary" onClick={openCreateForm} style={{ marginTop: 6 }}>
              <Plus size={15} />
              <span>Add First Routing Rule</span>
            </button>
          )}
        </div>
      ) : (
        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="routing-table-caption">
          <table>
            <caption id="routing-table-caption" className="visually-hidden">
              Topic routing rules
            </caption>
            <thead>
              <tr>
                <th scope="col">Rule</th>
                <th scope="col">Customer Topics</th>
                <th scope="col">Assigned Chatbot</th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
                <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((rule) => {
                const keywords =
                  rule.topic === '*'
                    ? ['All Questions']
                    : rule.topic
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                return (
                  <tr key={rule.id}>
                    <th scope="row">{rule.rule_name}</th>
                    <td>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        {keywords.slice(0, 4).map((kw, idx) => (
                          <span key={idx} className="cc-badge cc-badge-neutral">
                            {kw}
                          </span>
                        ))}
                        {keywords.length > 4 && (
                          <span className="cc-badge cc-badge-neutral">+{keywords.length - 4} more</span>
                        )}
                      </div>
                    </td>
                    <td>
                      {rule.target_agent ? (
                        <span className="cc-badge cc-badge-blue">{rule.target_agent}</span>
                      ) : (
                        <span className="cc-muted">Default Assistant</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`cc-badge ${
                          rule.priority === 'Emergency'
                            ? 'cc-badge-red'
                            : rule.priority === 'High'
                            ? 'cc-badge-amber'
                            : 'cc-badge-neutral'
                        }`}
                      >
                        {rule.priority === 'Emergency' ? 'Urgent' : rule.priority}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`cc-badge ${rule.status ? 'cc-badge-green' : 'cc-badge-neutral'}`}
                        style={{ cursor: 'pointer', border: 'none' }}
                        onClick={() => handleToggle(rule)}
                        title="Click to switch between Active and Paused"
                      >
                        {rule.status ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="cc-actions-row">
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm cc-btn-secondary"
                          onClick={() => openEditForm(rule)}
                        >
                          <Pencil size={13} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm cc-btn-danger"
                          onClick={() => setDeleteTarget(rule)}
                          aria-label={`Delete ${rule.rule_name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Native <dialog>: Create / Edit Routing Rule */}
      <dialog
        ref={formDialogRef}
        className="cc-dialog"
        aria-labelledby="rule-dialog-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <div>
            <h2 id="rule-dialog-title" className="cc-dialog-title">
              <GitBranch size={17} style={{ color: 'var(--primary)' }} />
              {editingRule ? `Edit Rule: ${editingRule.rule_name}` : 'Add Topic Routing Rule'}
            </h2>
            <p className="cc-dialog-sub">
              Pick a preset or list keywords separated by commas to route matching calls and chats.
            </p>
          </div>
          <button
            type="button"
            className="cc-dialog-close"
            onClick={() => setShowForm(false)}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} method="POST">
          <div className="cc-dialog-body">
            <div>
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--color-text-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  marginBottom: 8,
                }}
              >
                <Sparkles size={13} /> Quick Topic Presets
              </span>
              <div className="cc-chip-row">
                {TOPIC_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="cc-chip"
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="cc-form-grid">
              <div className="form-group">
                <label htmlFor="rule-name" className="form-label">
                  Rule Name <span className="required">*</span>
                </label>
                <input
                  id="rule-name"
                  className="form-input"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g., Billing Inquiries"
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label htmlFor="rule-priority" className="form-label">
                  Priority
                </label>
                <select
                  id="rule-priority"
                  className="form-select"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'Normal' | 'High' | 'Emergency')}
                >
                  <option value="High">High (Checked First)</option>
                  <option value="Normal">Normal</option>
                  <option value="Emergency">Urgent Override</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="rule-topic" className="form-label">
                Keywords to Match <span className="required">*</span>
              </label>
              <input
                id="rule-topic"
                className="form-input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="billing, invoice, payment (or * for all questions)"
                required
              />
              <span className="cc-form-hint">Separate multiple words with commas.</span>
            </div>

            <div className="form-group">
              <label htmlFor="rule-agent" className="form-label">
                Send Matching Questions To
              </label>
              {agents.length > 0 ? (
                <select
                  id="rule-agent"
                  className="form-select"
                  value={targetAgent}
                  onChange={(e) => setTargetAgent(e.target.value)}
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name} ({a.is_active ? 'Default' : 'Standby'})
                    </option>
                  ))}
                  {targetAgent && !agents.some((a) => a.name === targetAgent) && (
                    <option value={targetAgent}>{targetAgent}</option>
                  )}
                </select>
              ) : (
                <input
                  id="rule-agent"
                  className="form-input"
                  value={targetAgent}
                  onChange={(e) => setTargetAgent(e.target.value)}
                  placeholder="Chatbot name"
                />
              )}
            </div>
          </div>

          <div className="cc-dialog-footer">
            <button type="button" className="cc-btn cc-btn-secondary" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="cc-btn cc-btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingRule ? 'Save Changes' : 'Create Rule'}
            </button>
          </div>
        </form>
      </dialog>

      {/* Native <dialog>: Delete Rule Confirmation */}
      <dialog
        ref={deleteDialogRef}
        className="cc-dialog cc-dialog-sm"
        aria-labelledby="delete-rule-title"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="cc-dialog-header">
          <h2 id="delete-rule-title" className="cc-dialog-title">
            Delete Routing Rule?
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
            Remove <strong>{deleteTarget?.rule_name}</strong>? Future customer questions matching those keywords will
            go to your default assistant instead.
          </p>
        </div>
        <div className="cc-dialog-footer">
          <button
            type="button"
            className="cc-btn cc-btn-secondary"
            onClick={() => setDeleteTarget(null)}
            autoFocus
          >
            Keep Rule
          </button>
          <button type="button" className="cc-btn cc-btn-danger-solid" onClick={handleConfirmDelete}>
            Delete Rule
          </button>
        </div>
      </dialog>
    </div>
  );
}
