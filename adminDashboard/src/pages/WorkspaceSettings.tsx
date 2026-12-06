import { useEffect, useRef, useState } from 'react';
import {
  Palette,
  Volume2,
  MessageCircle,
  Save,
  RefreshCw,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  Bot,
  ShieldAlert,
  Phone,
  Lock,
  CheckCircle2,
  Play,
  Globe,
  Search,
  Trash2,
  Database,
} from 'lucide-react';
import { api } from '../api/client';
import { getCompanyVoiceAppUrl } from '../data/liveHealth';
import type { KnowledgeImportJob, WorkspaceConfig } from '../types/api';

interface WorkspaceSettingsProps {
  companyName: string;
  companySlug: string;
  companyId: number;
  isPrimaryTenant: boolean;
  isExternalActive?: boolean;
  activeExternalName?: string | null;
  onNavigateToAgents?: () => void;
  onSaved?: (config: WorkspaceConfig) => void;
  onToast?: (msg: string) => void;
}

type SettingsTab = 'native' | 'branding' | 'voice' | 'greetings';

const ROLE_PROMPT_MAX = 2000;
const KNOWLEDGE_MAX = 12000;
const GUARDRAILS_MAX = 1500;

const NATIVE_VOICE_CHOICES: Array<{ id: string; label: string }> = [
  { id: 'auto', label: 'Automatic (Match Default Voice Style & Language)' },
  { id: 'Kore', label: 'Kore — Clear, warm female voice' },
  { id: 'Aoede', label: 'Aoede — Expressive, friendly female voice' },
  { id: 'Leda', label: 'Leda — Soft, poised female voice' },
  { id: 'Zephyr', label: 'Zephyr — Bright, energetic female voice' },
  { id: 'Puck', label: 'Puck — Friendly, natural male voice' },
  { id: 'Charon', label: 'Charon — Calm, authoritative male voice' },
  { id: 'Fenrir', label: 'Fenrir — Warm, deep male voice' },
  { id: 'Orus', label: 'Orus — Crisp, professional male voice' },
];

export default function WorkspaceSettings({
  companyName,
  companySlug,
  companyId,
  isPrimaryTenant,
  isExternalActive = false,
  activeExternalName = null,
  onNavigateToAgents,
  onSaved,
  onToast,
}: WorkspaceSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('native');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [form, setForm] = useState<WorkspaceConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  // Website Knowledge Importer state
  const [importUrl, setImportUrl] = useState('');
  const [importMaxPages, setImportMaxPages] = useState<number>(15);
  const [startingImport, setStartingImport] = useState(false);
  const [activeJob, setActiveJob] = useState<KnowledgeImportJob | null>(null);
  const [importHistory, setImportHistory] = useState<KnowledgeImportJob[]>([]);
  const [indexedChunks, setIndexedChunks] = useState<number>(0);
  const [importError, setImportError] = useState<string | null>(null);
  const [reviewText, setReviewText] = useState('');
  const [approveMode, setApproveMode] = useState<'replace' | 'append'>('replace');
  const [applyContacts, setApplyContacts] = useState(true);
  const [approvingImport, setApprovingImport] = useState(false);
  const importUrlInputRef = useRef<HTMLInputElement | null>(null);

  const voiceAppUrl = getCompanyVoiceAppUrl(companySlug, companyId);
  const embedSnippet = `<iframe src="${voiceAppUrl}" allow="microphone; autoplay" width="420" height="680" style="border:0;border-radius:16px;" title="${form?.brand_name || companyName} Voice Assistant"></iframe>`;

  const loadConfig = async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await api.getWorkspaceConfig();
      setForm({
        ...cfg,
        native_voice_enabled: Boolean(cfg.native_voice_enabled),
        allow_native_live_voice: Boolean(cfg.allow_native_live_voice ?? isPrimaryTenant),
        native_voice_name: cfg.native_voice_name || 'auto',
        native_role_prompt: cfg.native_role_prompt || '',
        native_guardrails: cfg.native_guardrails || '',
        support_phone: cfg.support_phone || '',
        support_email: cfg.support_email || '',
      });
    } catch {
      setError('Could not load voice and branding settings.');
    } finally {
      setLoading(false);
    }
  };

  const loadImports = async () => {
    try {
      const res = await api.getKnowledgeImports();
      setImportHistory(res.imports || []);
      setIndexedChunks(res.indexed_chunks || 0);
      const pending = (res.imports || []).find((j) =>
        j.status === 'pending' || j.status === 'crawling' || j.status === 'extracting'
      );
      if (pending) {
        setActiveJob(pending);
      }
    } catch {
      // Non-fatal: importer history is optional if endpoint is unreachable
    }
  };

  useEffect(() => {
    setActiveJob(null);
    setReviewText('');
    setImportError(null);
    loadConfig();
    loadImports();
  }, [companyId]);

  const isJobRunning =
    activeJob !== null &&
    (activeJob.status === 'pending' || activeJob.status === 'crawling' || activeJob.status === 'extracting');

  useEffect(() => {
    if (!activeJob || !isJobRunning) return;
    let cancelled = false;
    const jobId = activeJob.id;
    const poll = async () => {
      try {
        const latest = await api.getKnowledgeImportJob(jobId);
        if (cancelled) return;
        setActiveJob(latest);
        if (latest.status === 'ready') {
          setReviewText(latest.generated_knowledge || '');
          setApplyContacts(Boolean(latest.suggested_support_phone || latest.suggested_support_email));
          setImportError(null);
          loadImports();
        } else if (latest.status === 'failed') {
          setImportError(latest.error_message || 'Website scan failed.');
          loadImports();
        }
      } catch {
        // Retry on next tick
      }
    };
    const timer = window.setInterval(poll, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJob?.id, isJobRunning]);

  const handleStartImport = async () => {
    const trimmed = importUrl.trim();
    if (!trimmed) {
      setImportError('Enter your public company website URL (for example https://yourcompany.com).');
      importUrlInputRef.current?.focus();
      return;
    }
    setStartingImport(true);
    setImportError(null);
    try {
      const job = await api.startKnowledgeImport(trimmed, importMaxPages);
      setActiveJob(job);
      setReviewText('');
      onToast?.(`Started scanning ${job.domain} in the background...`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setImportError(msg || 'Could not start website scan.');
      importUrlInputRef.current?.focus();
    } finally {
      setStartingImport(false);
    }
  };

  const handleOpenReviewJob = async (jobId: number) => {
    setImportError(null);
    try {
      const detail = await api.getKnowledgeImportJob(jobId);
      setActiveJob(detail);
      setReviewText(detail.generated_knowledge || '');
      setApplyContacts(Boolean(detail.suggested_support_phone || detail.suggested_support_email));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setImportError(msg || 'Could not load website scan preview.');
    }
  };

  const handleApproveImport = async () => {
    if (!activeJob) return;
    if (!reviewText.trim()) {
      setImportError('Knowledge preview cannot be empty before approving.');
      return;
    }
    setApprovingImport(true);
    setImportError(null);
    try {
      const res = await api.approveKnowledgeImport(activeJob.id, {
        knowledge_context: reviewText,
        mode: approveMode,
        apply_contacts: applyContacts,
        support_phone: activeJob.suggested_support_phone,
        support_email: activeJob.suggested_support_email,
      });
      setForm(res.workspace);
      setIndexedChunks(res.indexed_chunks);
      setActiveJob(null);
      setReviewText('');
      onSaved?.(res.workspace);
      onToast?.(
        `Saved website knowledge for ${res.workspace.brand_name} (${res.indexed_chunks} searchable chunks indexed).`
      );
      loadImports();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setImportError(msg || 'Could not approve and save website knowledge.');
    } finally {
      setApprovingImport(false);
    }
  };

  const handleDiscardImport = async (jobId: number) => {
    try {
      await api.deleteKnowledgeImport(jobId);
      if (activeJob?.id === jobId) {
        setActiveJob(null);
        setReviewText('');
      }
      onToast?.('Removed website import.');
      loadImports();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setImportError(msg || 'Could not delete website import.');
    }
  };

  const updateField = <K extends keyof WorkspaceConfig>(key: K, value: WorkspaceConfig[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api.saveWorkspaceConfig(form);
      setForm(saved);
      onSaved?.(saved);
      onToast?.(`Saved Native Voice Agent & workspace settings for ${saved.brand_name}.`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchToNativeLive = async () => {
    if (!form || !form.allow_native_live_voice) return;
    setSwitchingMode(true);
    setError(null);
    try {
      if (isExternalActive) {
        await api.deactivateAgent();
      }
      const next = { ...form, native_voice_enabled: true };
      const saved = await api.saveWorkspaceConfig(next);
      setForm(saved);
      onSaved?.(saved);
      onToast?.(`Switched ${saved.brand_name} to Built-in Native Voice Agent.`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not switch to Native Live Voice.');
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleCopy = async (text: string, kind: 'link' | 'embed') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'link') {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
        onToast?.('Copied customer voice link.');
      } else {
        setCopiedEmbed(true);
        window.setTimeout(() => setCopiedEmbed(false), 2000);
        onToast?.('Copied website widget embed code.');
      }
    } catch {
      onToast?.(text);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const order: SettingsTab[] = ['native', 'branding', 'voice', 'greetings'];
    const current = order.indexOf(activeTab);
    let next = -1;
    if (e.key === 'ArrowRight') next = (current + 1) % order.length;
    else if (e.key === 'ArrowLeft') next = (current - 1 + order.length) % order.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = order.length - 1;

    if (next !== -1) {
      e.preventDefault();
      setActiveTab(order[next]);
      const btn = tabRefs.current[next];
      btn?.focus();
      btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const nativeAllowed = Boolean(form?.allow_native_live_voice ?? isPrimaryTenant);
  const nativeLiveRunning = nativeAllowed && Boolean(form?.native_voice_enabled) && !isExternalActive;
  const selectedAgentMode: 'native' | 'external' = isExternalActive ? 'external' : 'native';

  return (
    <div className="cc-page">
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">Voice &amp; Branding</h1>
          <p className="cc-page-sub">
            Build {companyName}’s Native Speech-to-Speech Voice Agent, or customize branding, 3D avatar, and fallback replies.
          </p>
        </div>
        <div className="cc-header-actions">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={loadConfig} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
          <a href={voiceAppUrl} target="_blank" rel="noreferrer" className="cc-btn cc-btn-secondary">
            <Play size={15} />
            <span>Test Voice Agent</span>
          </a>
          <button
            type="submit"
            form="workspace-settings-form"
            className="cc-btn cc-btn-primary"
            disabled={saving || loading || !form}
          >
            <Save size={15} />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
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

      {loading || !form ? (
        <div className="cc-empty-state">
          <p className="cc-muted" style={{ margin: 0 }}>Loading workspace settings...</p>
        </div>
      ) : (
        <form id="workspace-settings-form" method="POST" onSubmit={handleSave} aria-label="Voice and branding settings">
          {/* WAI-ARIA Tablist */}
          <div
            role="tablist"
            aria-label="Voice and branding categories"
            className="cc-tablist"
            onKeyDown={handleTabKeyDown}
          >
            <button
              ref={(el) => {
                tabRefs.current[0] = el;
              }}
              type="button"
              role="tab"
              id="ws-tab-native"
              aria-selected={activeTab === 'native'}
              tabIndex={activeTab === 'native' ? 0 : -1}
              onClick={() => setActiveTab('native')}
            >
              <Sparkles size={16} />
              <span>Native Voice Agent</span>
            </button>

            <button
              ref={(el) => {
                tabRefs.current[1] = el;
              }}
              type="button"
              role="tab"
              id="ws-tab-branding"
              aria-selected={activeTab === 'branding'}
              tabIndex={activeTab === 'branding' ? 0 : -1}
              onClick={() => setActiveTab('branding')}
            >
              <Palette size={16} />
              <span>Branding &amp; Share Link</span>
            </button>

            <button
              ref={(el) => {
                tabRefs.current[2] = el;
              }}
              type="button"
              role="tab"
              id="ws-tab-voice"
              aria-selected={activeTab === 'voice'}
              tabIndex={activeTab === 'voice' ? 0 : -1}
              onClick={() => setActiveTab('voice')}
            >
              <Volume2 size={16} />
              <span>Voice &amp; 3D Avatar</span>
            </button>

            <button
              ref={(el) => {
                tabRefs.current[3] = el;
              }}
              type="button"
              role="tab"
              id="ws-tab-greetings"
              aria-selected={activeTab === 'greetings'}
              tabIndex={activeTab === 'greetings' ? 0 : -1}
              onClick={() => setActiveTab('greetings')}
            >
              <MessageCircle size={16} />
              <span>Greetings &amp; Fallback</span>
            </button>
          </div>

          {/* ================================================================
              TAB 1: NATIVE VOICE AGENT BUILDER
             ================================================================ */}
          <div
            role="tabpanel"
            aria-labelledby="ws-tab-native"
            hidden={activeTab !== 'native'}
            tabIndex={activeTab === 'native' ? 0 : undefined}
          >
            <div className="cc-tabpanel-inner">
              {/* Agent Mode Selector: Built-in Native Voice Agent vs External Chatbot */}
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">
                      <Sparkles size={17} style={{ color: 'var(--primary)' }} />
                      <span>Voice Pipeline Mode</span>
                    </h2>
                    <p className="cc-card-sub">
                      Choose between our direct speech-to-speech Native Voice Agent or an external text chatbot on the STT/TTS pipeline
                    </p>
                  </div>
                  <span
                    className={`cc-badge ${
                      nativeLiveRunning
                        ? 'cc-badge-green'
                        : isExternalActive
                        ? 'cc-badge-blue'
                        : 'cc-badge-amber'
                    }`}
                  >
                    {nativeLiveRunning
                      ? 'Native Live Active'
                      : isExternalActive
                      ? `External Bot: ${activeExternalName || 'Live'}`
                      : nativeAllowed
                      ? 'Native Live Standby'
                      : 'STT/TTS Plan'}
                  </span>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <fieldset className="cc-fieldset" style={{ border: 'none', padding: 0, margin: 0 }}>
                    <legend className="visually-hidden">Choose agent pipeline mode</legend>
                    <div className="cc-form-grid">
                      <label
                        htmlFor="mode-native"
                        className="cc-check-item"
                        style={{
                          cursor: nativeAllowed ? 'pointer' : 'not-allowed',
                          border:
                            selectedAgentMode === 'native' && form.native_voice_enabled && nativeAllowed
                              ? '2px solid var(--primary)'
                              : '1px solid var(--color-border)',
                          padding: 14,
                          borderRadius: 12,
                          alignItems: 'flex-start',
                          gap: 12,
                          opacity: nativeAllowed ? 1 : 0.72,
                        }}
                      >
                        <input
                          id="mode-native"
                          name="agent_pipeline_mode"
                          type="radio"
                          checked={selectedAgentMode === 'native'}
                          disabled={!nativeAllowed}
                          onChange={() => {
                            if (isExternalActive) {
                              handleSwitchToNativeLive();
                            } else {
                              updateField('native_voice_enabled', true);
                            }
                          }}
                          style={{ marginTop: 3, accentColor: 'var(--primary)' }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <strong style={{ fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Sparkles size={14} />
                            <span>Built-in Native Voice Agent</span>
                          </strong>
                          <span className="cc-form-hint" style={{ margin: 0 }}>
                            Direct audio-in/audio-out with ultra-low latency. Uses your personality, company knowledge, guardrails, and chosen native voice — no separate STT/TTS or webhook needed.
                          </span>
                        </div>
                      </label>

                      <label
                        htmlFor="mode-external"
                        className="cc-check-item"
                        style={{
                          cursor: 'pointer',
                          border:
                            selectedAgentMode === 'external'
                              ? '2px solid var(--primary)'
                              : '1px solid var(--color-border)',
                          padding: 14,
                          borderRadius: 12,
                          alignItems: 'flex-start',
                          gap: 12,
                        }}
                      >
                        <input
                          id="mode-external"
                          name="agent_pipeline_mode"
                          type="radio"
                          checked={selectedAgentMode === 'external'}
                          onChange={() => {
                            onNavigateToAgents?.();
                          }}
                          style={{ marginTop: 3, accentColor: 'var(--primary)' }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <strong style={{ fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Bot size={14} />
                            <span>External Text Chatbot (STT → Bot → TTS)</span>
                          </strong>
                          <span className="cc-form-hint" style={{ margin: 0 }}>
                            Connect your own HTTP webhook, Rasa, or OpenAI-compatible chatbot. Active external chatbots automatically route through the shared Cloud STT/TTS pipeline.
                          </span>
                        </div>
                      </label>
                    </div>
                  </fieldset>

                  {!nativeAllowed && (
                    <div
                      className="cc-check-item"
                      role="status"
                      style={{
                        background: 'var(--color-accent-amber-light, rgba(245, 158, 11, 0.1))',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        padding: '12px 14px',
                        borderRadius: 10,
                        gap: 10,
                      }}
                    >
                      <Lock size={16} style={{ flexShrink: 0, color: '#d97706' }} />
                      <div style={{ fontSize: '0.84rem' }}>
                        <strong>Native Live Voice is not enabled on your plan yet.</strong> Ask your platform Super Admin to enable{' '}
                        <em>Allow Native Live Voice</em> for {form.brand_name}. You can still draft your agent prompt, knowledge, and contacts below and save them for later.
                      </div>
                    </div>
                  )}

                  {nativeAllowed && isExternalActive && (
                    <div
                      className="cc-check-item"
                      role="status"
                      style={{
                        background: 'var(--color-accent-primary-light, rgba(14, 165, 233, 0.1))',
                        border: '1px solid rgba(14, 165, 233, 0.35)',
                        padding: '12px 14px',
                        borderRadius: 10,
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <span style={{ fontSize: '0.84rem' }}>
                        <strong>External chatbot “{activeExternalName}” is currently active</strong> and takes priority on the STT/TTS pipeline.
                      </span>
                      <button
                        type="button"
                        className="cc-btn cc-btn-primary cc-btn-sm"
                        onClick={handleSwitchToNativeLive}
                        disabled={switchingMode}
                      >
                        <Sparkles size={13} />
                        <span>{switchingMode ? 'Switching...' : 'Pause External Bot & Launch Native Voice'}</span>
                      </button>
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                      paddingTop: 6,
                      borderTop: '1px solid var(--color-border-light)',
                    }}
                  >
                    <label
                      htmlFor="ws-native-enabled"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 10,
                        cursor: nativeAllowed ? 'pointer' : 'not-allowed',
                        fontSize: '0.9rem',
                        fontWeight: 700,
                      }}
                    >
                      <input
                        id="ws-native-enabled"
                        name="native_voice_enabled"
                        type="checkbox"
                        {...({ switch: '' } as Record<string, string>)}
                        checked={Boolean(form.native_voice_enabled) && nativeAllowed}
                        disabled={!nativeAllowed}
                        onChange={(e) => updateField('native_voice_enabled', e.target.checked)}
                        style={{ accentColor: 'var(--primary)', cursor: nativeAllowed ? 'pointer' : 'not-allowed' }}
                      />
                      <span>Enable Built-in Native Live Voice Agent</span>
                      {nativeLiveRunning && (
                        <span className="cc-badge cc-badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle2 size={12} />
                          Live
                        </span>
                      )}
                    </label>

                    <a href={voiceAppUrl} target="_blank" rel="noreferrer" className="cc-btn cc-btn-secondary cc-btn-sm">
                      <ExternalLink size={14} />
                      <span>Test Voice Agent</span>
                    </a>
                  </div>
                </div>
              </section>

              {/* Identity, Personality & Native Voice */}
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Agent Identity, Role &amp; Voice</h2>
                    <p className="cc-card-sub">
                      Defines who your agent is, how it speaks, and which native live voice model it uses
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="cc-form-grid-3">
                    <div className="form-group">
                      <label htmlFor="ws-native-name" className="form-label">
                        Agent Name <span className="required">*</span>
                      </label>
                      <input
                        id="ws-native-name"
                        name="assistant_name"
                        className="form-input"
                        maxLength={80}
                        value={form.assistant_name}
                        onChange={(e) => updateField('assistant_name', e.target.value)}
                        placeholder={`e.g., ${form.brand_name} Concierge`}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="ws-native-voice" className="form-label">
                        Native Live Voice
                      </label>
                      <select
                        id="ws-native-voice"
                        name="native_voice_name"
                        className="form-select"
                        value={form.native_voice_name || 'auto'}
                        onChange={(e) => updateField('native_voice_name', e.target.value)}
                      >
                        {NATIVE_VOICE_CHOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="ws-native-lang" className="form-label">
                        Default Language
                      </label>
                      <select
                        id="ws-native-lang"
                        name="default_language"
                        className="form-select"
                        value={form.default_language}
                        onChange={(e) => updateField('default_language', e.target.value as 'en' | 'si' | 'ta')}
                      >
                        <option value="en">English</option>
                        <option value="si">Sinhala (සිංහල)</option>
                        <option value="ta">Tamil (தமிழ்)</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <label htmlFor="ws-role-prompt" className="form-label">
                        Role &amp; Personality Prompt
                      </label>
                      <span className="cc-form-hint" style={{ margin: 0 }}>
                        {(form.native_role_prompt || '').length} / {ROLE_PROMPT_MAX}
                      </span>
                    </div>
                    <textarea
                      id="ws-role-prompt"
                      name="native_role_prompt"
                      className="form-textarea"
                      rows={3}
                      maxLength={ROLE_PROMPT_MAX}
                      aria-describedby="ws-role-prompt-hint"
                      value={form.native_role_prompt || ''}
                      onChange={(e) => updateField('native_role_prompt', e.target.value)}
                      placeholder={`Describe your agent's tone, role, and speaking style (e.g., "You are a warm, knowledgeable customer support specialist for ${form.brand_name}. Help callers check branch hours, account opening steps, and card services clearly and concisely.")`}
                    />
                    <span id="ws-role-prompt-hint" className="cc-form-hint">
                      Isolated exclusively to {form.brand_name}. Never includes any primary-platform instructions or tools.
                    </span>
                  </div>
                </div>
              </section>

              {/* Company Knowledge & FAQ Context */}
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Company Knowledge &amp; FAQs</h2>
                    <p className="cc-card-sub">
                      Import directly from your public website or edit manually — strictly private to {form.brand_name}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {indexedChunks > 0 && (
                      <span
                        className="cc-badge cc-badge-green"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <Database size={12} />
                        {indexedChunks} search chunks indexed
                      </span>
                    )}
                    <span className="cc-badge cc-badge-blue">
                      {(form.knowledge_context || '').length.toLocaleString()} / {KNOWLEDGE_MAX.toLocaleString()} chars
                    </span>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Website Knowledge Importer Box */}
                  <div
                    style={{
                      background: 'var(--color-bg-secondary)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 12,
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div>
                        <strong style={{ fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <Globe size={15} style={{ color: 'var(--primary)' }} />
                          <span>Import Knowledge from Your Website</span>
                        </strong>
                        <p className="cc-form-hint" style={{ margin: '3px 0 0' }}>
                          Safely scans your public domain (obeys robots.txt, strips menus &amp; cookie banners, skips login/cart pages), then lets you review and edit before saving.
                        </p>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1fr) 140px auto',
                        gap: 10,
                        alignItems: 'end',
                      }}
                    >
                      <div className="form-group">
                        <label htmlFor="ws-import-url" className="form-label">
                          Public Website URL
                        </label>
                        <input
                          ref={importUrlInputRef}
                          id="ws-import-url"
                          name="import_website_url"
                          type="url"
                          className="form-input"
                          maxLength={500}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          enterKeyHint="go"
                          aria-invalid={importError ? 'true' : undefined}
                          aria-describedby="ws-import-url-hint"
                          value={importUrl}
                          disabled={startingImport || isJobRunning}
                          onChange={(e) => {
                            setImportUrl(e.target.value);
                            if (importError) setImportError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              handleStartImport();
                            }
                          }}
                          placeholder="https://www.yourcompany.com"
                        />
                      </div>

                      <div className="form-group">
                        <label htmlFor="ws-import-max-pages" className="form-label">
                          Page Limit
                        </label>
                        <select
                          id="ws-import-max-pages"
                          name="import_max_pages"
                          className="form-select"
                          value={importMaxPages}
                          disabled={startingImport || isJobRunning}
                          onChange={(e) => setImportMaxPages(Number(e.target.value))}
                        >
                          <option value={5}>Up to 5 pages</option>
                          <option value={10}>Up to 10 pages</option>
                          <option value={15}>Up to 15 pages</option>
                          <option value={25}>Up to 25 pages</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        className="cc-btn cc-btn-primary"
                        onClick={handleStartImport}
                        disabled={startingImport || isJobRunning}
                        style={{ height: 38 }}
                      >
                        {startingImport || isJobRunning ? (
                          <RefreshCw size={14} className="spin" />
                        ) : (
                          <Search size={14} />
                        )}
                        <span>{startingImport ? 'Starting...' : isJobRunning ? 'Scanning...' : 'Scan Website'}</span>
                      </button>
                    </div>
                    <span id="ws-import-url-hint" className="cc-form-hint" style={{ margin: 0 }}>
                      Only public HTTP/HTTPS websites on your domain are crawled. Larger sites are also indexed for instant live-voice search.
                    </span>

                    {importError && (
                      <div className="cc-alert cc-alert-error" role="alert" style={{ margin: 0 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <AlertCircle size={15} />
                          {importError}
                        </span>
                        <button
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => setImportError(null)}
                        >
                          Dismiss
                        </button>
                      </div>
                    )}

                    {/* Async Crawl Progress */}
                    {isJobRunning && activeJob && (
                      <div
                        style={{
                          background: 'var(--color-bg-card)',
                          border: '1px solid var(--color-border)',
                          borderRadius: 10,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <label
                            htmlFor="ws-import-progress"
                            role="status"
                            aria-live="polite"
                            style={{ fontSize: '0.84rem', fontWeight: 600 }}
                          >
                            {activeJob.progress_message || `Scanning ${activeJob.domain}...`}
                          </label>
                          <span className="cc-badge cc-badge-blue">
                            {activeJob.pages_crawled} / {activeJob.max_pages} pages
                          </span>
                        </div>
                        <progress
                          id="ws-import-progress"
                          className="cc-progress"
                          max={activeJob.max_pages}
                          value={
                            activeJob.status === 'crawling' && activeJob.pages_crawled > 0
                              ? Math.min(activeJob.pages_crawled, activeJob.max_pages)
                              : undefined
                          }
                        />
                        <span className="cc-form-hint" style={{ margin: 0 }}>
                          Running asynchronously in the background — you can continue editing other settings while it finishes.
                        </span>
                      </div>
                    )}

                    {/* Human Review & Approval Preview Panel */}
                    {activeJob && (activeJob.status === 'ready' || activeJob.status === 'approved') && (
                      <div
                        style={{
                          background: 'var(--color-bg-card)',
                          border: '2px solid var(--primary)',
                          borderRadius: 12,
                          padding: 14,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <div role="status" aria-live="polite">
                            <strong style={{ fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <CheckCircle2 size={15} style={{ color: 'var(--color-accent-green)' }} />
                              <span>Review Imported Knowledge from {activeJob.domain}</span>
                            </strong>
                            <p className="cc-form-hint" style={{ margin: '2px 0 0' }}>
                              Verify and edit the distilled facts below before approving them into {form.brand_name}’s voice agent.
                            </p>
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <span className="cc-badge cc-badge-green">{activeJob.pages_crawled} pages scanned</span>
                            {activeJob.pages_skipped > 0 && (
                              <span className="cc-badge cc-badge-amber">{activeJob.pages_skipped} skipped</span>
                            )}
                            <span className="cc-badge cc-badge-blue">{activeJob.chunks_ready} search chunks ready</span>
                          </div>
                        </div>

                        {activeJob.extracted_pages && activeJob.extracted_pages.length > 0 && (
                          <details className="cc-disclosure">
                            <summary>
                              <span>Scanned Pages ({activeJob.extracted_pages.length})</span>
                            </summary>
                            <ul
                              style={{
                                margin: '8px 0 0',
                                paddingLeft: 18,
                                fontSize: '0.8rem',
                                color: 'var(--color-text-secondary)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 4,
                              }}
                            >
                              {activeJob.extracted_pages.map((p, idx) => (
                                <li key={`${p.url}-${idx}`}>
                                  <strong style={{ color: 'var(--color-text-primary)' }}>{p.title || p.url}</strong>{' '}
                                  <span style={{ opacity: 0.8 }}>({p.url})</span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}

                        <div className="form-group">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <label htmlFor="ws-import-preview" className="form-label">
                              Editable Knowledge Preview
                            </label>
                            <span className="cc-form-hint" style={{ margin: 0 }}>
                              {reviewText.length.toLocaleString()} / {KNOWLEDGE_MAX.toLocaleString()} chars
                            </span>
                          </div>
                          <textarea
                            id="ws-import-preview"
                            name="import_preview_text"
                            className="form-textarea"
                            rows={9}
                            maxLength={KNOWLEDGE_MAX}
                            value={reviewText}
                            onChange={(e) => setReviewText(e.target.value)}
                          />
                        </div>

                        {(activeJob.suggested_support_phone || activeJob.suggested_support_email) && (
                          <label
                            htmlFor="ws-import-apply-contacts"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: '0.84rem',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              id="ws-import-apply-contacts"
                              name="apply_detected_contacts"
                              type="checkbox"
                              checked={applyContacts}
                              onChange={(e) => setApplyContacts(e.target.checked)}
                              style={{ accentColor: 'var(--primary)' }}
                            />
                            <span>
                              Also fill detected support contacts:{' '}
                              <strong>
                                {[activeJob.suggested_support_phone, activeJob.suggested_support_email]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </strong>
                            </span>
                          </label>
                        )}

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 12,
                            paddingTop: 8,
                            borderTop: '1px solid var(--color-border-light)',
                          }}
                        >
                          <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', gap: 14, alignItems: 'center' }}>
                            <legend className="visually-hidden">How to apply imported knowledge</legend>
                            <label
                              htmlFor="ws-import-mode-replace"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}
                            >
                              <input
                                id="ws-import-mode-replace"
                                name="import_apply_mode"
                                type="radio"
                                checked={approveMode === 'replace'}
                                onChange={() => setApproveMode('replace')}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>Replace existing knowledge</span>
                            </label>
                            <label
                              htmlFor="ws-import-mode-append"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}
                            >
                              <input
                                id="ws-import-mode-append"
                                name="import_apply_mode"
                                type="radio"
                                checked={approveMode === 'append'}
                                onChange={() => setApproveMode('append')}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>Append to existing knowledge</span>
                            </label>
                          </fieldset>

                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              className="cc-btn cc-btn-secondary cc-btn-sm"
                              onClick={() => {
                                setActiveJob(null);
                                setReviewText('');
                              }}
                              disabled={approvingImport}
                            >
                              Close Preview
                            </button>
                            <button
                              type="button"
                              className="cc-btn cc-btn-primary cc-btn-sm"
                              onClick={handleApproveImport}
                              disabled={approvingImport || !reviewText.trim()}
                            >
                              <Check size={14} />
                              <span>{approvingImport ? 'Saving...' : 'Approve & Save Knowledge'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Recent Website Scans */}
                    {importHistory.length > 0 && !isJobRunning && (
                      <details className="cc-disclosure">
                        <summary>
                          <span>Recent Website Scans ({importHistory.length})</span>
                        </summary>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                          {importHistory.slice(0, 5).map((item) => (
                            <div
                              key={item.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                                flexWrap: 'wrap',
                                padding: '6px 8px',
                                borderRadius: 8,
                                background: 'var(--color-bg-secondary)',
                                fontSize: '0.8rem',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <strong>{item.domain}</strong>
                                <span
                                  className={`cc-badge ${
                                    item.status === 'approved'
                                      ? 'cc-badge-green'
                                      : item.status === 'ready'
                                      ? 'cc-badge-blue'
                                      : item.status === 'failed'
                                      ? 'cc-badge-red'
                                      : 'cc-badge-amber'
                                  }`}
                                >
                                  {item.status}
                                </span>
                                <span className="cc-muted">
                                  {item.pages_crawled} page(s)
                                  {item.error_message ? ` · ${item.error_message}` : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: 6 }}>
                                {(item.status === 'ready' || item.status === 'approved') && (
                                  <button
                                    type="button"
                                    className="cc-btn cc-btn-secondary cc-btn-sm"
                                    onClick={() => handleOpenReviewJob(item.id)}
                                  >
                                    Review
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="cc-btn cc-btn-secondary cc-btn-sm"
                                  onClick={() => handleDiscardImport(item.id)}
                                  aria-label={`Delete import from ${item.domain}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="ws-native-knowledge" className="form-label">
                      Knowledge Base / FAQ Context (Private to {form.brand_name})
                    </label>
                    <textarea
                      id="ws-native-knowledge"
                      name="knowledge_context"
                      className="form-textarea"
                      rows={7}
                      maxLength={KNOWLEDGE_MAX}
                      aria-describedby="ws-native-knowledge-hint"
                      value={form.knowledge_context || ''}
                      onChange={(e) => updateField('knowledge_context', e.target.value)}
                      placeholder="Paste business hours, branch locations, product plans & pricing, return/support policies, and common Q&A pairs here..."
                    />
                    <span id="ws-native-knowledge-hint" className="cc-form-hint">
                      Keep entries clear and concise (up to {KNOWLEDGE_MAX.toLocaleString()} characters) for fast voice response latency. Used only for {form.brand_name}.
                    </span>
                  </div>
                </div>
              </section>

              {/* Guardrails & Support Contact Info */}
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">
                      <ShieldAlert size={16} />
                      <span>Guardrails &amp; Support Contacts</span>
                    </h2>
                    <p className="cc-card-sub">
                      Out-of-scope boundaries and the official contact details your agent should share when it cannot help
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <label htmlFor="ws-guardrails" className="form-label">
                        Guardrails &amp; Out-of-Scope Boundaries
                      </label>
                      <span className="cc-form-hint" style={{ margin: 0 }}>
                        {(form.native_guardrails || '').length} / {GUARDRAILS_MAX}
                      </span>
                    </div>
                    <textarea
                      id="ws-guardrails"
                      name="native_guardrails"
                      className="form-textarea"
                      rows={3}
                      maxLength={GUARDRAILS_MAX}
                      aria-describedby="ws-guardrails-hint"
                      value={form.native_guardrails || ''}
                      onChange={(e) => updateField('native_guardrails', e.target.value)}
                      placeholder="e.g., Never quote unconfirmed custom discounts, never collect card PINs or passwords, and refer billing disputes to our support desk."
                    />
                    <span id="ws-guardrails-hint" className="cc-form-hint">
                      Rules your agent must always respect during live calls.
                    </span>
                  </div>

                  <div className="cc-form-grid">
                    <div className="form-group">
                      <label htmlFor="ws-support-phone" className="form-label">
                        <Phone size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                        Support Phone / Hotline
                      </label>
                      <input
                        id="ws-support-phone"
                        name="support_phone"
                        type="tel"
                        className="form-input"
                        maxLength={40}
                        autoComplete="tel"
                        value={form.support_phone || ''}
                        onChange={(e) => updateField('support_phone', e.target.value)}
                        placeholder="e.g., +94 11 234 5678"
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="ws-support-email" className="form-label">
                        Support Email
                      </label>
                      <input
                        id="ws-support-email"
                        name="support_email"
                        type="email"
                        className="form-input"
                        maxLength={120}
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={form.support_email || ''}
                        onChange={(e) => updateField('support_email', e.target.value)}
                        placeholder="e.g., support@company.lk"
                      />
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* ================================================================
              TAB 2: BRANDING & SHARE LINK
             ================================================================ */}
          <div
            role="tabpanel"
            aria-labelledby="ws-tab-branding"
            hidden={activeTab !== 'branding'}
            tabIndex={activeTab === 'branding' ? 0 : undefined}
          >
            <div className="cc-tabpanel-inner">
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Company Identity</h2>
                    <p className="cc-card-sub">Displayed at the top of your customer-facing voice assistant</p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="cc-form-grid-3">
                    <div className="form-group">
                      <label htmlFor="ws-brand" className="form-label">
                        Company Display Name <span className="required">*</span>
                      </label>
                      <input
                        id="ws-brand"
                        name="brand_name"
                        className="form-input"
                        value={form.brand_name}
                        onChange={(e) => updateField('brand_name', e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="ws-assistant" className="form-label">
                        Assistant Name <span className="required">*</span>
                      </label>
                      <input
                        id="ws-assistant"
                        name="assistant_name_branding"
                        className="form-input"
                        value={form.assistant_name}
                        onChange={(e) => updateField('assistant_name', e.target.value)}
                        placeholder="e.g., Care Assistant"
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="ws-accent" className="form-label">
                        Brand Color
                      </label>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input
                          type="color"
                          value={/^#[0-9a-fA-F]{6}$/.test(form.accent_color) ? form.accent_color : '#0ea5e9'}
                          onChange={(e) => updateField('accent_color', e.target.value)}
                          style={{
                            width: 42,
                            height: 38,
                            borderRadius: 8,
                            border: '1px solid var(--color-border)',
                            padding: 2,
                            cursor: 'pointer',
                          }}
                          aria-label="Pick brand accent color"
                        />
                        <input
                          id="ws-accent"
                          name="accent_color"
                          className="form-input font-mono"
                          value={form.accent_color}
                          onChange={(e) => updateField('accent_color', e.target.value)}
                          placeholder="#0ea5e9"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="ws-tagline" className="form-label">
                      Welcome Subtitle
                    </label>
                    <input
                      id="ws-tagline"
                      name="tagline"
                      className="form-input"
                      value={form.tagline}
                      onChange={(e) => updateField('tagline', e.target.value)}
                      placeholder="Voice & Chat Support in English, Sinhala, and Tamil"
                    />
                  </div>
                </div>
              </section>

              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Share &amp; Embed</h2>
                    <p className="cc-card-sub">Send this link directly to customers or embed the assistant on your website</p>
                  </div>
                </div>
                <div className="cc-card-body">
                  <div className="cc-form-grid">
                    <div className="cc-check-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Direct Customer Voice Link</strong>
                        <button
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => handleCopy(voiceAppUrl, 'link')}
                        >
                          {copiedLink ? <Check size={13} /> : <Copy size={13} />}
                          <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                        </button>
                      </div>
                      <code style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>{voiceAppUrl}</code>
                    </div>

                    <div className="cc-check-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Website Widget Code</strong>
                        <button
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => handleCopy(embedSnippet, 'embed')}
                        >
                          {copiedEmbed ? <Check size={13} /> : <Copy size={13} />}
                          <span>{copiedEmbed ? 'Copied' : 'Copy HTML'}</span>
                        </button>
                      </div>
                      <code style={{ fontSize: '0.74rem', wordBreak: 'break-all', opacity: 0.85 }}>{embedSnippet}</code>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* ================================================================
              TAB 3: VOICE & 3D AVATAR
             ================================================================ */}
          <div
            role="tabpanel"
            aria-labelledby="ws-tab-voice"
            hidden={activeTab !== 'voice'}
            tabIndex={activeTab === 'voice' ? 0 : undefined}
          >
            <div className="cc-tabpanel-inner">
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Voice, Language &amp; 3D Avatar</h2>
                    <p className="cc-card-sub">
                      Default voice experience when a customer opens {form.brand_name}’s assistant
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div className="cc-form-grid-3">
                    <div className="form-group">
                      <label htmlFor="ws-lang" className="form-label">
                        Default Language
                      </label>
                      <select
                        id="ws-lang"
                        name="default_language_voice"
                        className="form-select"
                        value={form.default_language}
                        onChange={(e) => updateField('default_language', e.target.value as 'en' | 'si' | 'ta')}
                      >
                        <option value="en">English</option>
                        <option value="si">Sinhala (සිංහල)</option>
                        <option value="ta">Tamil (தமிழ்)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="ws-voice" className="form-label">
                        Default Voice Style (STT/TTS &amp; Auto)
                      </label>
                      <select
                        id="ws-voice"
                        name="default_voice_style"
                        className="form-select"
                        value={form.default_voice_style}
                        onChange={(e) =>
                          updateField('default_voice_style', e.target.value as 'female_natural' | 'male')
                        }
                      >
                        <option value="female_natural">Natural Female Voice</option>
                        <option value="male">Natural Male Voice</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="ws-avatar" className="form-label">
                        3D Avatar Character
                      </label>
                      <select
                        id="ws-avatar"
                        name="avatar_gender"
                        className="form-select"
                        value={form.avatar_gender}
                        onChange={(e) => updateField('avatar_gender', e.target.value as 'male' | 'female')}
                        disabled={!form.avatar_enabled}
                      >
                        <option value="male">Male 3D Avatar</option>
                        <option value="female">Female 3D Avatar</option>
                      </select>
                    </div>
                  </div>

                  <label
                    htmlFor="ws-avatar-enabled"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      fontSize: '0.88rem',
                      fontWeight: 600,
                    }}
                  >
                    <input
                      id="ws-avatar-enabled"
                      name="avatar_enabled"
                      type="checkbox"
                      {...({ switch: '' } as Record<string, string>)}
                      checked={form.avatar_enabled}
                      onChange={(e) => updateField('avatar_enabled', e.target.checked)}
                      style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                    />
                    <span>Show interactive lip-synced 3D avatar during customer voice calls</span>
                  </label>
                </div>
              </section>
            </div>
          </div>

          {/* ================================================================
              TAB 4: GREETINGS & FALLBACK
             ================================================================ */}
          <div
            role="tabpanel"
            aria-labelledby="ws-tab-greetings"
            hidden={activeTab !== 'greetings'}
            tabIndex={activeTab === 'greetings' ? 0 : undefined}
          >
            <div className="cc-tabpanel-inner">
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Spoken Welcome Greetings</h2>
                    <p className="cc-card-sub">
                      Spoken when a customer begins a call (used by both Native Live Voice and STT/TTS). Use <code>{'{name}'}</code> to include the caller’s name.
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="form-group">
                    <label htmlFor="ws-greet-en" className="form-label">
                      English Greeting
                    </label>
                    <textarea
                      id="ws-greet-en"
                      name="greeting_en"
                      className="form-textarea"
                      rows={2}
                      maxLength={400}
                      value={form.greeting_en}
                      onChange={(e) => updateField('greeting_en', e.target.value)}
                    />
                  </div>
                  <div className="cc-form-grid">
                    <div className="form-group">
                      <label htmlFor="ws-greet-si" className="form-label">
                        Sinhala Greeting (සිංහල)
                      </label>
                      <textarea
                        id="ws-greet-si"
                        name="greeting_si"
                        className="form-textarea"
                        rows={2}
                        maxLength={400}
                        value={form.greeting_si}
                        onChange={(e) => updateField('greeting_si', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="ws-greet-ta" className="form-label">
                        Tamil Greeting (தமிழ்)
                      </label>
                      <textarea
                        id="ws-greet-ta"
                        name="greeting_ta"
                        className="form-textarea"
                        rows={2}
                        maxLength={400}
                        value={form.greeting_ta}
                        onChange={(e) => updateField('greeting_ta', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </section>

              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Fallback Behavior</h2>
                    <p className="cc-card-sub">
                      What happens on the STT/TTS path if Native Live Voice or your external chatbot is temporarily unavailable
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="form-group">
                    <label htmlFor="ws-fallback-mode" className="form-label">
                      When Primary Voice Agent or Chatbot Is Unavailable
                    </label>
                    <select
                      id="ws-fallback-mode"
                      name="fallback_mode"
                      className="form-select"
                      value={form.fallback_mode}
                      onChange={(e) =>
                        updateField('fallback_mode', e.target.value as WorkspaceConfig['fallback_mode'])
                      }
                    >
                      <option value="custom_message">
                        Speak our custom fallback message (Recommended)
                      </option>
                      <option value="company_llm">
                        Answer using our company knowledge notes (Private AI)
                      </option>
                      {isPrimaryTenant && (
                        <option value="builtin_slt">Use Built-in Assistant &amp; Account Tools</option>
                      )}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="ws-fallback-msg" className="form-label">
                      Custom Fallback Message
                    </label>
                    <textarea
                      id="ws-fallback-msg"
                      name="fallback_message"
                      className="form-textarea"
                      rows={2}
                      maxLength={500}
                      value={form.fallback_message}
                      onChange={(e) => updateField('fallback_message', e.target.value)}
                      placeholder="I'm sorry, our assistant is temporarily unavailable. Please try again shortly."
                    />
                  </div>
                </div>
              </section>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="submit" className="cc-btn cc-btn-primary" disabled={saving}>
              <Save size={15} />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
