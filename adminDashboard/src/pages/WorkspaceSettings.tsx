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
  Plus,
  PauseCircle,
  PlayCircle,
  Square,
  HelpCircle,
  Clock,
} from 'lucide-react';
import { api } from '../api/client';
import { getCompanyVoiceAppUrl } from '../data/liveHealth';
import type { FaqItem, KnowledgeImportJob, WorkspaceConfig } from '../types/api';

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

const NATIVE_VOICE_CHOICES: Array<{
  id: string;
  label: string;
  tone: string;
  bestFor: string;
  style: 'female_natural' | 'male';
}> = [
  { id: 'auto', label: 'Automatic Voice', tone: 'Adaptive Match', bestFor: 'Automatically matches language & style', style: 'female_natural' },
  { id: 'Kore', label: 'Kore', tone: 'Warm & Professional', bestFor: 'Customer support, healthcare & hospitality', style: 'female_natural' },
  { id: 'Aoede', label: 'Aoede', tone: 'Friendly & Expressive', bestFor: 'Retail, concierge & welcoming greetings', style: 'female_natural' },
  { id: 'Leda', label: 'Leda', tone: 'Soft & Poised', bestFor: 'Calm, attentive troubleshooting & care', style: 'female_natural' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Bright & Upbeat', bestFor: 'Bookings, events & product recommendations', style: 'female_natural' },
  { id: 'Puck', label: 'Puck', tone: 'Friendly & Conversational', bestFor: 'Approachable everyday service questions', style: 'male' },
  { id: 'Charon', label: 'Charon', tone: 'Calm & Reassuring', bestFor: 'Banking, finance & step-by-step guidance', style: 'male' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Warm & Steady', bestFor: 'Orders, logistics & enterprise accounts', style: 'male' },
  { id: 'Orus', label: 'Orus', tone: 'Crisp & Executive', bestFor: 'Quick policy answers & corporate desks', style: 'male' },
];

interface IndustryTemplate {
  id: string;
  title: string;
  subtitle: string;
  build: (brand: string) => {
    native_role_prompt: string;
    native_guardrails: string;
    greeting_en: string;
    faq_items: FaqItem[];
  };
}

const INDUSTRY_TEMPLATES: IndustryTemplate[] = [
  {
    id: 'support',
    title: 'Customer Support Desk',
    subtitle: 'Hours, order/service help & escalation',
    build: (brand) => ({
      native_role_prompt: `You are a warm, patient customer support specialist for ${brand}. Answer clearly in 1 to 3 concise sentences, confirm what the caller needs, and guide them politely.`,
      native_guardrails: `Never invent prices, warranty terms, or account balances. Never ask callers for passwords or card PINs. If a billing dispute or urgent technical issue cannot be resolved from our FAQs, share our official support phone or email.`,
      greeting_en: `Welcome to ${brand} Support, {name}! I can help with questions, service updates, and general inquiries. How can I assist you today?`,
      faq_items: [
        { question: 'What are your customer support hours?', answer: 'Our support desk is open Monday to Saturday from 8:30 AM to 6:00 PM.' },
        { question: 'How can I speak with a human representative?', answer: 'Please call our official support phone number or email our care team for specialized account assistance.' },
        { question: 'What languages do you support?', answer: 'We can assist you in English, Sinhala, or Tamil.' },
      ],
    }),
  },
  {
    id: 'bookings',
    title: 'Bookings & Appointments',
    subtitle: 'Scheduling, locations & prep rules',
    build: (brand) => ({
      native_role_prompt: `You are the friendly booking and reservations coordinator for ${brand}. Help callers understand available services, preparation requirements, locations, and cancellation rules.`,
      native_guardrails: `Do not confirm guaranteed slot times unless listed in our knowledge notes. Direct final booking changes or group reservations to our booking desk phone or email.`,
      greeting_en: `Hello {name}, welcome to ${brand}! I can help with service hours, locations, and booking questions. What would you like to plan today?`,
      faq_items: [
        { question: 'How do I book or reschedule an appointment?', answer: 'You can schedule or reschedule up to 24 hours before your visit through our website or by contacting our booking desk.' },
        { question: 'Is there a cancellation fee?', answer: 'Cancellations made at least 24 hours in advance are free of charge.' },
        { question: 'What should I bring to my appointment?', answer: 'Please bring your booking reference and a valid photo ID when you arrive.' },
      ],
    }),
  },
  {
    id: 'sales',
    title: 'Sales & Product Advisor',
    subtitle: 'Plans, pricing & product comparisons',
    build: (brand) => ({
      native_role_prompt: `You are an enthusiastic, helpful product advisor for ${brand}. Explain plans, key benefits, and pricing clearly without sounding pushy.`,
      native_guardrails: `Never promise unapproved custom discounts or contractual terms not written in our product FAQs. Route enterprise or bulk quote requests to our sales email.`,
      greeting_en: `Hi {name}, thanks for contacting ${brand}! I would love to help you find the right product or plan. What are you looking for today?`,
      faq_items: [
        { question: 'Which plans or packages do you offer?', answer: 'We offer Starter, Business, and Enterprise packages tailored to team size and monthly usage.' },
        { question: 'Do you offer a free trial or demo?', answer: 'Yes, new business customers can request a guided product walkthrough with our team before subscribing.' },
      ],
    }),
  },
  {
    id: 'finance',
    title: 'Banking & Financial Desk',
    subtitle: 'Secure general FAQs & escalation',
    build: (brand) => ({
      native_role_prompt: `You are a calm, trustworthy virtual desk representative for ${brand}. Provide accurate general guidance on branch services, cards, and digital onboarding.`,
      native_guardrails: `Strictly never ask for PINs, CVV codes, OTPs, or full card numbers. Never guess interest rates or account balances; direct account-specific requests to our verified hotline.`,
      greeting_en: `Welcome to ${brand}, {name}. I can answer general questions about our branches, digital services, and applications. How may I help you?`,
      faq_items: [
        { question: 'What do I need to open a new account?', answer: 'You will need your valid National Identity Card or passport along with proof of current address.' },
        { question: 'How do I report a lost card immediately?', answer: 'Please call our 24/7 security hotline listed in our support contact details right away to freeze your card.' },
      ],
    }),
  },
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
  const [togglingPause, setTogglingPause] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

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
  const testVoiceAppUrl = `${voiceAppUrl}${voiceAppUrl.includes('?') ? '&' : '?'}autostart=1`;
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
        faq_items: Array.isArray(cfg.faq_items) ? cfg.faq_items : [],
        agent_paused: Boolean(cfg.agent_paused),
        max_session_duration_seconds: Number(cfg.max_session_duration_seconds || 900),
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

  const handleToggleAgentPaused = async () => {
    if (!form) return;
    const nextPaused = !form.agent_paused;
    setTogglingPause(true);
    setError(null);
    try {
      const saved = await api.saveWorkspaceConfig({ agent_paused: nextPaused });
      setForm(saved);
      onSaved?.(saved);
      onToast?.(
        nextPaused
          ? `${saved.brand_name} voice assistant is paused. New visitors will see your paused message.`
          : `${saved.brand_name} voice assistant is live and taking calls!`
      );
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg || 'Could not update live status.');
    } finally {
      setTogglingPause(false);
    }
  };

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPreviewingVoice(null);
  };

  const handlePreviewVoice = async (voiceId: string, style: 'female_natural' | 'male') => {
    if (previewingVoice === voiceId) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewingVoice(voiceId);
    const sampleText = `Hello! I am ${form?.assistant_name || 'your AI assistant'} for ${form?.brand_name || companyName}. How can I help you today?`;
    try {
      const res = await api.previewVoice({
        voice_name: voiceId,
        voice_style: style,
        language: form?.default_language || 'en',
        sample_text: sampleText,
      });
      if (res.audioBlobUrl) {
        const audio = new Audio(res.audioBlobUrl);
        previewAudioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(res.audioBlobUrl!);
          setPreviewingVoice(null);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(res.audioBlobUrl!);
          setPreviewingVoice(null);
        };
        await audio.play();
        return;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(res.sampleText || sampleText);
        const voices = window.speechSynthesis.getVoices();
        const preferFemale = style !== 'male';
        const picked = voices.find((v) =>
          v.lang.startsWith('en') && (preferFemale ? /female|samantha|karen|zira|aria/i : /male|daniel|alex|david|guy/i).test(v.name)
        );
        if (picked) utter.voice = picked;
        utter.onend = () => setPreviewingVoice(null);
        utter.onerror = () => setPreviewingVoice(null);
        window.speechSynthesis.speak(utter);
        return;
      }
      setPreviewingVoice(null);
      onToast?.('Audio preview generated.');
    } catch {
      setPreviewingVoice(null);
      onToast?.('Could not play voice preview right now.');
    }
  };

  const applyIndustryTemplate = (tpl: IndustryTemplate) => {
    if (!form) return;
    const built = tpl.build(form.brand_name || companyName);
    setForm((prev) =>
      prev
        ? {
            ...prev,
            native_role_prompt: built.native_role_prompt,
            native_guardrails: built.native_guardrails,
            greeting_en: built.greeting_en,
            faq_items: built.faq_items,
          }
        : prev
    );
    onToast?.(`Applied "${tpl.title}" starter template. Review details and click Save Changes.`);
  };

  const addFaqItem = () => {
    if (!form) return;
    if ((form.faq_items || []).length >= 50) return;
    updateField('faq_items', [...(form.faq_items || []), { question: '', answer: '' }]);
  };

  const updateFaqItem = (index: number, field: 'question' | 'answer', value: string) => {
    if (!form) return;
    const next = [...(form.faq_items || [])];
    next[index] = { ...next[index], [field]: value };
    updateField('faq_items', next);
  };

  const removeFaqItem = (index: number) => {
    if (!form) return;
    const next = (form.faq_items || []).filter((_, i) => i !== index);
    updateField('faq_items', next);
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
  const nativeLiveRunning = nativeAllowed && Boolean(form?.native_voice_enabled) && !isExternalActive && !form?.agent_paused;
  const selectedAgentMode: 'native' | 'external' = isExternalActive ? 'external' : 'native';

  const identityReady = Boolean((form?.brand_name || '').trim() && (form?.assistant_name || '').trim() && (form?.greeting_en || '').trim());
  const faqList = form?.faq_items || [];
  const faqChars = faqList.reduce((acc, item) => acc + (item.question || '').length + (item.answer || '').length, 0);
  const combinedKnowledgeChars = (form?.knowledge_context || '').length + faqChars;
  const knowledgeReady = combinedKnowledgeChars > 30 || indexedChunks > 0;
  const voiceReady = Boolean(form?.default_voice_style);
  const isLiveNow = !form?.agent_paused && (nativeLiveRunning || isExternalActive);
  const readinessScore = [identityReady, knowledgeReady, voiceReady, nativeAllowed || isExternalActive, isLiveNow].filter(Boolean).length;

  return (
    <div className="cc-page">
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">Voice &amp; Agent Setup</h1>
          <p className="cc-page-sub">
            Configure {companyName}’s AI voice agent, business FAQs, speaking voice, 3D avatar, and branding.
          </p>
        </div>
        <div className="cc-header-actions">
          <button type="button" className="cc-btn cc-btn-secondary" onClick={() => handleCopy(voiceAppUrl, 'link')}>
            {copiedLink ? <Check size={15} /> : <Copy size={15} />}
            <span>{copiedLink ? 'Copied!' : 'Copy Customer Link'}</span>
          </button>
          <a href={testVoiceAppUrl} target="_blank" rel="noreferrer" className="cc-btn cc-btn-secondary">
            <Play size={15} />
            <span>Test My Voice Agent</span>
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

      {/* Launch Readiness & Quick Pause Summary Card */}
      {!loading && form && (
        <section className="cc-readiness-card" aria-label="Agent readiness and live status">
          <div className="cc-readiness-top">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 className="cc-card-title" style={{ margin: 0 }}>
                  Agent Readiness &amp; Live Status
                </h2>
                <span className={`cc-badge ${readinessScore >= 5 ? 'cc-badge-green' : 'cc-badge-amber'}`}>
                  {readinessScore} / 5 Ready
                </span>
                {form.agent_paused ? (
                  <span className="cc-badge cc-badge-red">Paused by You</span>
                ) : nativeLiveRunning ? (
                  <span className="cc-badge cc-badge-green">Live &amp; Taking Calls</span>
                ) : isExternalActive ? (
                  <span className="cc-badge cc-badge-blue">External Chatbot Live</span>
                ) : (
                  <span className="cc-badge cc-badge-amber">Setup Incomplete</span>
                )}
              </div>
              <p className="cc-card-sub" style={{ marginTop: 4 }}>
                {form.agent_paused
                  ? 'Inbound calls are paused without affecting your settings. Click Resume when ready to go live.'
                  : !nativeAllowed && !isExternalActive
                  ? 'Waiting for platform approval of Direct AI Live Voice, or connect an external chatbot instead.'
                  : 'Everything is isolated to your company. You can save draft changes anytime or pause/resume instantly.'}
              </p>
            </div>
            <button
              type="button"
              className={`cc-btn ${form.agent_paused ? 'cc-btn-success' : 'cc-btn-secondary'}`}
              onClick={handleToggleAgentPaused}
              disabled={togglingPause}
            >
              {form.agent_paused ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
              <span>
                {togglingPause ? 'Updating...' : form.agent_paused ? 'Resume Live Calls' : 'Pause Voice Agent'}
              </span>
            </button>
          </div>

          <div className="cc-readiness-steps">
            <div className={`cc-readiness-step ${identityReady ? 'done' : 'warn'}`}>
              <CheckCircle2 size={15} style={{ color: identityReady ? '#059669' : '#d97706', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>1. Identity</strong>
                <div className="cc-muted">{identityReady ? form.assistant_name : 'Add greeting & name'}</div>
              </div>
            </div>
            <div className={`cc-readiness-step ${knowledgeReady ? 'done' : 'warn'}`}>
              <CheckCircle2 size={15} style={{ color: knowledgeReady ? '#059669' : '#d97706', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>2. Knowledge</strong>
                <div className="cc-muted">
                  {knowledgeReady ? `${faqList.length} FAQs + notes` : 'Add FAQs or scan site'}
                </div>
              </div>
            </div>
            <div className={`cc-readiness-step ${voiceReady ? 'done' : ''}`}>
              <CheckCircle2 size={15} style={{ color: '#059669', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>3. Voice &amp; Avatar</strong>
                <div className="cc-muted">
                  {form.native_voice_name === 'auto' ? form.default_voice_style.replace('_', ' ') : form.native_voice_name}
                </div>
              </div>
            </div>
            <div className={`cc-readiness-step ${nativeAllowed || isExternalActive ? 'done' : 'warn'}`}>
              {nativeAllowed || isExternalActive ? (
                <CheckCircle2 size={15} style={{ color: '#059669', flexShrink: 0, marginTop: 2 }} />
              ) : (
                <Lock size={15} style={{ color: '#d97706', flexShrink: 0, marginTop: 2 }} />
              )}
              <div>
                <strong>4. Approval</strong>
                <div className="cc-muted">{nativeAllowed ? 'Direct Live Approved' : 'Awaiting approval'}</div>
              </div>
            </div>
            <div className={`cc-readiness-step ${isLiveNow ? 'done' : 'warn'}`}>
              <CheckCircle2 size={15} style={{ color: isLiveNow ? '#059669' : '#d97706', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>5. Live Status</strong>
                <div className="cc-muted">{form.agent_paused ? 'Paused' : isLiveNow ? 'Active now' : 'Standby'}</div>
              </div>
            </div>
          </div>
        </section>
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
              <span>Agent Role &amp; Knowledge</span>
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
              <span>Brand &amp; Customer Link</span>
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
              <span>Greetings &amp; Escalation</span>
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
                      <span>How Your Voice Agent Answers</span>
                    </h2>
                    <p className="cc-card-sub">
                      Use our fast Built-in Direct AI Voice, or connect your company’s own existing chatbot webhook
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
                            <span>Connected External Chatbot</span>
                          </strong>
                          <span className="cc-form-hint" style={{ margin: 0 }}>
                            Use your own Rasa, OpenAI, or HTTP webhook chatbot. Whenever an external chatbot is active, customer speech is transcribed, sent to your bot, and spoken back automatically.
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
                    <h2 className="cc-card-title">Agent Role, Speaking Tone &amp; Templates</h2>
                    <p className="cc-card-sub">
                      Name your voice assistant, pick an industry quick-start template, or customize how it speaks
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <span className="form-label" style={{ display: 'block', marginBottom: 8 }}>
                      Quick-Start Business Templates
                    </span>
                    <div className="cc-template-pills">
                      {INDUSTRY_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          className="cc-btn cc-btn-secondary cc-btn-sm"
                          onClick={() => applyIndustryTemplate(tpl)}
                          title={tpl.subtitle}
                        >
                          <Sparkles size={13} />
                          <span>{tpl.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="cc-form-grid">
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
                      <label htmlFor="ws-native-lang" className="form-label">
                        Primary Language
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
                        Agent Role &amp; Speaking Tone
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
                      placeholder={`Describe your agent's role and tone (e.g., "You are a warm, knowledgeable customer support specialist for ${form.brand_name}. Help callers with branch hours, pricing, and bookings in clear, friendly language.")`}
                    />
                    <span id="ws-role-prompt-hint" className="cc-form-hint">
                      Used strictly for {form.brand_name} only — zero outside brand references or tools.
                    </span>
                  </div>
                </div>
              </section>

              {/* Company Knowledge & FAQ Context */}
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Business Knowledge &amp; Quick-Answer FAQs</h2>
                    <p className="cc-card-sub">
                      Scan your public website, add structured Q&amp;A pairs, or paste business policies — strictly private to {form.brand_name}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {indexedChunks > 0 && (
                      <span
                        className="cc-badge cc-badge-green"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <Database size={12} />
                        {indexedChunks} pages ready for instant answers
                      </span>
                    )}
                    <span
                      className={`cc-badge ${
                        combinedKnowledgeChars > KNOWLEDGE_MAX * 0.9
                          ? 'cc-badge-red'
                          : combinedKnowledgeChars > KNOWLEDGE_MAX * 0.7
                          ? 'cc-badge-amber'
                          : 'cc-badge-blue'
                      } cc-tabular`}
                    >
                      {combinedKnowledgeChars.toLocaleString()} / {KNOWLEDGE_MAX.toLocaleString()} chars ·{' '}
                      {combinedKnowledgeChars > KNOWLEDGE_MAX * 0.9
                        ? 'Near Limit'
                        : combinedKnowledgeChars > KNOWLEDGE_MAX * 0.7
                        ? 'Good'
                        : 'Fastest Response'}
                    </span>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div aria-label="Knowledge size meter">
                    <div className="cc-meter-track" style={{ marginTop: 0 }}>
                      <div
                        className={`cc-meter-fill ${
                          combinedKnowledgeChars > KNOWLEDGE_MAX * 0.9
                            ? 'danger'
                            : combinedKnowledgeChars > KNOWLEDGE_MAX * 0.7
                            ? 'warn'
                            : 'good'
                        }`}
                        style={{ width: `${Math.min(100, Math.round((combinedKnowledgeChars / KNOWLEDGE_MAX) * 100))}%` }}
                      />
                    </div>
                  </div>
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

                  {/* Structured FAQ Builder */}
                  <div
                    style={{
                      border: '1px solid var(--color-border)',
                      borderRadius: 12,
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <strong style={{ fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <HelpCircle size={15} style={{ color: 'var(--primary)' }} />
                          <span>Quick-Answer FAQs ({faqList.length} / 50)</span>
                        </strong>
                        <p className="cc-form-hint" style={{ margin: '2px 0 0' }}>
                          Add your most common customer questions and official answers so your voice agent responds accurately in seconds.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="cc-btn cc-btn-secondary cc-btn-sm"
                        onClick={addFaqItem}
                        disabled={faqList.length >= 50}
                      >
                        <Plus size={14} />
                        <span>Add Question &amp; Answer</span>
                      </button>
                    </div>

                    {faqList.length === 0 ? (
                      <p className="cc-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                        No Q&amp;A pairs added yet. Click &ldquo;Add Question &amp; Answer&rdquo; or choose a Quick-Start Template above.
                      </p>
                    ) : (
                      <div className="cc-faq-list">
                        {faqList.map((faq, idx) => (
                          <div key={idx} className="cc-faq-row">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <strong style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                                FAQ #{idx + 1}
                              </strong>
                              <button
                                type="button"
                                className="cc-btn cc-btn-secondary cc-btn-sm"
                                onClick={() => removeFaqItem(idx)}
                                aria-label={`Remove FAQ ${idx + 1}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                            <div className="form-group">
                              <label htmlFor={`faq-q-${idx}`} className="form-label">
                                Customer Question
                              </label>
                              <input
                                id={`faq-q-${idx}`}
                                className="form-input"
                                maxLength={240}
                                value={faq.question}
                                onChange={(e) => updateFaqItem(idx, 'question', e.target.value)}
                                placeholder="e.g., What are your opening hours on weekends?"
                              />
                            </div>
                            <div className="form-group">
                              <label htmlFor={`faq-a-${idx}`} className="form-label">
                                Official Voice Answer
                              </label>
                              <textarea
                                id={`faq-a-${idx}`}
                                className="form-textarea"
                                rows={2}
                                maxLength={600}
                                value={faq.answer}
                                onChange={(e) => updateFaqItem(idx, 'answer', e.target.value)}
                                placeholder="Keep answers concise (1 to 3 sentences) so they sound natural over voice."
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="ws-native-knowledge" className="form-label">
                      Business Background &amp; Policies (Private to {form.brand_name})
                    </label>
                    <textarea
                      id="ws-native-knowledge"
                      name="knowledge_context"
                      className="form-textarea"
                      rows={6}
                      maxLength={KNOWLEDGE_MAX}
                      aria-describedby="ws-native-knowledge-hint"
                      value={form.knowledge_context || ''}
                      onChange={(e) => updateField('knowledge_context', e.target.value)}
                      placeholder="Paste general company background, branch addresses, pricing notes, and policies here..."
                    />
                    <span id="ws-native-knowledge-hint" className="cc-form-hint">
                      Combined Background + FAQs must stay under {KNOWLEDGE_MAX.toLocaleString()} characters for fastest response latency.
                    </span>
                  </div>
                </div>
              </section>

              {/* Boundaries & Human Escalation Contact */}
              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">
                      <ShieldAlert size={16} />
                      <span>Boundaries &amp; Human Escalation Contact</span>
                    </h2>
                    <p className="cc-card-sub">
                      Rules your agent must follow and your official phone/email to share when a caller needs a human specialist
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <label htmlFor="ws-guardrails" className="form-label">
                        Boundaries &amp; Things Not to Say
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
                    <h2 className="cc-card-title">Choose Speaking Voice &amp; Hear Preview</h2>
                    <p className="cc-card-sub">
                      Select your AI agent’s voice personality and click &ldquo;Hear Sample&rdquo; to preview it live
                    </p>
                  </div>
                </div>
                <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div className="cc-voice-cards" role="radiogroup" aria-label="Choose AI speaking voice">
                    {NATIVE_VOICE_CHOICES.map((v) => {
                      const isSelected = (form.native_voice_name || 'auto') === v.id;
                      const isPlaying = previewingVoice === v.id;
                      return (
                        <div
                          key={v.id}
                          className={`cc-voice-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => updateField('native_voice_name', v.id)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }}>
                              <input
                                type="radio"
                                name="native_voice_name"
                                value={v.id}
                                checked={isSelected}
                                onChange={() => updateField('native_voice_name', v.id)}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>{v.label}</span>
                            </label>
                            <span className="cc-badge cc-badge-blue">{v.tone}</span>
                          </div>
                          <p className="cc-form-hint" style={{ margin: 0 }}>{v.bestFor}</p>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                            <button
                              type="button"
                              className="cc-btn cc-btn-secondary cc-btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePreviewVoice(v.id, v.style);
                              }}
                            >
                              {isPlaying ? <Square size={12} /> : <Volume2 size={12} />}
                              <span>{isPlaying ? 'Stop' : 'Hear Sample'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="cc-card">
                <div className="cc-card-header">
                  <div>
                    <h2 className="cc-card-title">Voice, 3D Avatar &amp; Cost Controls</h2>
                    <p className="cc-card-sub">
                      Default voice experience and maximum call length protection for {form.brand_name}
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
                        Fallback Voice Style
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
                      <label htmlFor="ws-max-duration" className="form-label">
                        <Clock size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                        Maximum Call Length
                      </label>
                      <select
                        id="ws-max-duration"
                        name="max_session_duration_seconds"
                        className="form-select"
                        value={Number(form.max_session_duration_seconds || 900)}
                        onChange={(e) => updateField('max_session_duration_seconds', Number(e.target.value))}
                      >
                        <option value={300}>5 minutes (Quick Inquiries)</option>
                        <option value={600}>10 minutes</option>
                        <option value={900}>15 minutes (Recommended)</option>
                        <option value={1800}>30 minutes</option>
                        <option value={3600}>60 minutes (Extended Support)</option>
                      </select>
                    </div>
                  </div>

                  <div className="cc-form-grid">
                    <div className="form-group">
                      <label htmlFor="ws-avatar" className="form-label">
                        3D Avatar Style
                      </label>
                      <select
                        id="ws-avatar"
                        name="avatar_gender"
                        className="form-select"
                        value={form.avatar_gender}
                        onChange={(e) => updateField('avatar_gender', e.target.value as 'male' | 'female')}
                        disabled={!form.avatar_enabled}
                      >
                        <option value="female">Female 3D Avatar</option>
                        <option value="male">Male 3D Avatar</option>
                      </select>
                    </div>

                    <div className="form-group" style={{ justifyContent: 'center' }}>
                      <label
                        htmlFor="ws-avatar-enabled"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 10,
                          cursor: 'pointer',
                          fontSize: '0.88rem',
                          fontWeight: 600,
                          marginTop: 18,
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
                        <span>Show interactive 3D avatar (or audio orb if off)</span>
                      </label>
                    </div>
                  </div>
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
