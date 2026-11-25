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
} from 'lucide-react';
import { api } from '../api/client';
import { getCompanyVoiceAppUrl } from '../data/liveHealth';
import type { WorkspaceConfig } from '../types/api';

interface WorkspaceSettingsProps {
  companyName: string;
  companySlug: string;
  companyId: number;
  isPrimaryTenant: boolean;
  onSaved?: (config: WorkspaceConfig) => void;
  onToast?: (msg: string) => void;
}

type SettingsTab = 'branding' | 'voice' | 'greetings';

export default function WorkspaceSettings({
  companyName,
  companySlug,
  companyId,
  isPrimaryTenant,
  onSaved,
  onToast,
}: WorkspaceSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('branding');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [form, setForm] = useState<WorkspaceConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const voiceAppUrl = getCompanyVoiceAppUrl(companySlug, companyId);
  const embedSnippet = `<iframe src="${voiceAppUrl}" allow="microphone; autoplay" width="420" height="680" style="border:0;border-radius:16px;" title="${form?.brand_name || companyName} Voice Assistant"></iframe>`;

  const loadConfig = async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await api.getWorkspaceConfig();
      setForm(cfg);
    } catch {
      setError('Could not load voice and branding settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, [companyId]);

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
      onToast?.(`Saved voice and branding settings for ${saved.brand_name}.`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not save settings.');
    } finally {
      setSaving(false);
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
    const order: SettingsTab[] = ['branding', 'voice', 'greetings'];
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

  return (
    <div className="cc-page">
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">Voice &amp; Branding</h1>
          <p className="cc-page-sub">
            Customize {companyName}’s appearance, 3D avatar voice, spoken greetings, and fallback replies.
          </p>
        </div>
        <div className="cc-header-actions">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={loadConfig} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
          <a href={voiceAppUrl} target="_blank" rel="noreferrer" className="cc-btn cc-btn-secondary">
            <ExternalLink size={15} />
            <span>Preview App</span>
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
        <form id="workspace-settings-form" onSubmit={handleSave}>
          {/* WAI-ARIA Tablist (modern-web-guidance tabs pattern) */}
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
                tabRefs.current[1] = el;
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
                tabRefs.current[2] = el;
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

          {/* TAB 1: BRANDING & SHARE LINK */}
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

          {/* TAB 2: VOICE & 3D AVATAR */}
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
                        Default Voice Style
                      </label>
                      <select
                        id="ws-voice"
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
                        className="form-select"
                        value={form.avatar_gender}
                        onChange={(e) => updateField('avatar_gender', e.target.value as 'male' | 'female')}
                        disabled={!form.avatar_enabled}
                      >
                        <option value="male">Luma 3D Avatar (Male)</option>
                        <option value="female">Female 3D Avatar</option>
                      </select>
                    </div>
                  </div>

                  <label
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
                      type="checkbox"
                      checked={form.avatar_enabled}
                      onChange={(e) => updateField('avatar_enabled', e.target.checked)}
                      style={{ width: 16, height: 16 }}
                    />
                    <span>Show interactive lip-synced 3D avatar during customer voice calls</span>
                  </label>
                </div>
              </section>
            </div>
          </div>

          {/* TAB 3: GREETINGS & FALLBACK */}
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
                      Spoken when a customer begins a call. Use <code>{'{name}'}</code> to include the caller’s name.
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
                      className="form-textarea"
                      rows={2}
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
                        className="form-textarea"
                        rows={2}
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
                        className="form-textarea"
                        rows={2}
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
                    <h2 className="cc-card-title">Fallback Behavior &amp; Company Info</h2>
                    <p className="cc-card-sub">
                      What happens if no connected chatbot is active or your chatbot is temporarily unreachable
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="form-group">
                    <label htmlFor="ws-fallback-mode" className="form-label">
                      When No Chatbot Is Available
                    </label>
                    <select
                      id="ws-fallback-mode"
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
                        Answer using our company knowledge notes below (Private AI)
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
                      className="form-textarea"
                      rows={2}
                      value={form.fallback_message}
                      onChange={(e) => updateField('fallback_message', e.target.value)}
                      placeholder="I'm sorry, our assistant is temporarily unavailable. Please try again shortly."
                    />
                  </div>

                  <div className="form-group">
                    <label
                      htmlFor="ws-knowledge"
                      className="form-label"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Sparkles size={14} />
                      <span>Company Knowledge Notes (Private to {form.brand_name})</span>
                    </label>
                    <textarea
                      id="ws-knowledge"
                      className="form-textarea"
                      rows={4}
                      value={form.knowledge_context}
                      onChange={(e) => updateField('knowledge_context', e.target.value)}
                      placeholder="Add business hours, support phone numbers, products, or helpful answers for your private fallback AI..."
                    />
                    <span className="cc-form-hint">
                      Used only for {form.brand_name} and never shared with other companies.
                    </span>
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
