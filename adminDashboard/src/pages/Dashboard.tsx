import { useEffect, useState } from 'react';
import {
  Bot,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Plus,
  Star,
  RotateCcw,
  GitBranch,
  Copy,
  Check,
  Sliders,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import StatsCards from '../components/Dashboard/StatsCards';
import { api } from '../api/client';
import { getCompanyVoiceAppUrl, type LiveHealthSummary } from '../data/liveHealth';
import type { CompanyOverviewResponse, RatingsSummary, StatCard } from '../types/api';

interface DashboardProps {
  onRegisterAgent: () => void;
  onNavigateToConversations: () => void;
  onNavigateToAgents: () => void;
  onNavigateToRouting: () => void;
  onNavigateToWorkspace: () => void;
  onRefreshHealth: () => Promise<void> | void;
  onToast?: (message: string) => void;
  health: LiveHealthSummary;
  companyName?: string;
  companySlug?: string;
  companyId?: number;
  isPrimaryTenant?: boolean;
}

export default function Dashboard({
  onRegisterAgent,
  onNavigateToConversations,
  onNavigateToAgents,
  onNavigateToRouting,
  onNavigateToWorkspace,
  onRefreshHealth,
  onToast,
  health,
  companyName = 'Company Workspace',
  companySlug = '',
  companyId = 1,
  isPrimaryTenant = false,
}: DashboardProps) {
  const [overview, setOverview] = useState<CompanyOverviewResponse | null>(null);
  const [ratings, setRatings] = useState<RatingsSummary | null>(null);
  const [agentCount, setAgentCount] = useState<number>(0);
  const [rulesCount, setRulesCount] = useState<number>(0);
  const [activeRulesCount, setActiveRulesCount] = useState<number>(0);
  const [switchingBack, setSwitchingBack] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const effectiveBrand = overview?.workspace?.brand_name || overview?.tenant?.name || companyName;
  const effectiveSlug = overview?.tenant?.slug || companySlug;
  const voiceAppUrl = getCompanyVoiceAppUrl(effectiveSlug, companyId);

  const loadSummaryData = async () => {
    try {
      const [ov, r, res, rules] = await Promise.all([
        api.getCompanyOverview().catch(() => null),
        api.getRatings(30).catch(() => null),
        api.getAgents().catch(() => null),
        api.getRoutingRules().catch(() => []),
      ]);
      if (ov) setOverview(ov);
      if (r) setRatings(r);
      if (res) setAgentCount(res.agents.length);
      setRulesCount(rules.length);
      setActiveRulesCount(rules.filter((rule) => rule.status).length);
    } catch {
      // Ignore partial telemetry failures
    }
  };

  useEffect(() => {
    loadSummaryData();
  }, [companyId]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([onRefreshHealth(), loadSummaryData()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeactivateDefaultBot = async () => {
    setSwitchingBack(true);
    try {
      await api.deactivateAgent();
      await Promise.all([onRefreshHealth(), loadSummaryData()]);
      onToast?.(
        isPrimaryTenant
          ? 'Switched customer replies back to the Built-in Assistant.'
          : `Paused default chatbot. ${effectiveBrand} will use Topic Rules or your fallback message.`
      );
    } catch {
      onToast?.('Could not update the active chatbot.');
    } finally {
      setSwitchingBack(false);
    }
  };

  const handleCopyVoiceLink = async () => {
    try {
      await navigator.clipboard.writeText(voiceAppUrl);
      setCopiedLink(true);
      onToast?.(`Copied ${effectiveBrand} voice link to clipboard.`);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      onToast?.(`Voice link: ${voiceAppUrl}`);
    }
  };

  const fallbackMode =
    overview?.workspace?.fallback_mode ||
    health.fallbackMode ||
    (isPrimaryTenant ? 'builtin_slt' : 'custom_message');

  const fallbackLabel =
    isPrimaryTenant && fallbackMode === 'builtin_slt'
      ? 'Built-in Assistant'
      : health.isNativeLiveActive
      ? `${overview?.workspace?.assistant_name || effectiveBrand} (Native Live)`
      : fallbackMode === 'company_llm'
      ? 'Company Knowledge AI'
      : 'Custom Fallback Message';

  const avgRating =
    ratings?.average !== null && ratings?.average !== undefined ? ratings.average.toFixed(1) : '—';
  const totalReviews = ratings?.count ?? 0;
  const sessions24h = overview
    ? (overview.conversations.verified_24h || 0) + (overview.conversations.guest_24h || 0)
    : 0;
  const callQuota = overview?.tenant?.max_concurrent_sessions ?? 50;

  const stats: StatCard[] = [
    {
      id: 'brain',
      label: 'Active Assistant',
      value: health.isExternalActive ? health.activeBrainName : fallbackLabel,
      sub: `${agentCount} connected chatbot${agentCount === 1 ? '' : 's'}`,
    },
    {
      id: 'routing',
      label: 'Topic Routing',
      value: `${activeRulesCount} active`,
      sub:
        rulesCount > 0
          ? `${rulesCount} total rule${rulesCount === 1 ? '' : 's'} configured`
          : 'Route billing or support to specific bots',
    },
    {
      id: 'capacity',
      label: 'Calls Today (24h)',
      value: `${sessions24h}`,
      sub: `${overview?.tenant?.plan || 'Enterprise'} plan · Up to ${callQuota} live calls`,
    },
    {
      id: 'csat',
      label: 'Customer Rating',
      value: avgRating === '—' ? 'No ratings yet' : `${avgRating} / 5`,
      trend: totalReviews > 0 ? { value: `${totalReviews} reviews`, direction: 'up' } : undefined,
      sub: 'Collected over the last 30 days',
    },
  ];

  const totalDistCount = ratings
    ? Object.values(ratings.distribution || {}).reduce((acc, n) => acc + Number(n || 0), 0)
    : 0;

  return (
    <div className="cc-page">
      {/* Header */}
      <div className="cc-page-header">
        <div>
          <h1 className="cc-page-title">{effectiveBrand}</h1>
          <p className="cc-page-sub">
            See which assistant is answering your customers right now, check recent calls, and share your voice link.
          </p>
        </div>
        <div className="cc-header-actions">
          <button
            type="button"
            className="cc-btn cc-btn-secondary"
            onClick={handleRefreshAll}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button type="button" className="cc-btn cc-btn-primary" onClick={onRegisterAgent}>
            <Plus size={15} />
            <span>Connect Chatbot</span>
          </button>
        </div>
      </div>

      {/* Live Status Hero Banner (Streamlined to 2 primary actions + clean share bar) */}
      <section className="cc-hero-banner" aria-label="Live answering status">
        <div style={{ flex: '1 1 420px', minWidth: 0 }}>
          <div className="cc-hero-eyebrow">
            <Sparkles size={14} />
            <span>{health.online ? 'Live Voice Assistant' : 'Voice Server Offline'}</span>
          </div>
          <h2 className="cc-hero-title">
            {!health.online
              ? 'Voice Server Is Not Reachable'
              : health.isExternalActive
              ? `${health.activeBrainName} is answering customers`
              : health.isNativeLiveActive
              ? `${health.activeBrainName} is live (Native Speech-to-Speech)`
              : isPrimaryTenant && fallbackMode === 'builtin_slt'
              ? `${effectiveBrand} Built-in Assistant is active`
              : `Using ${fallbackLabel} (No default chatbot active)`}
          </h2>
          <p className="cc-hero-desc">
            {!health.online
              ? 'Your voice server is currently offline. Once it reconnects, calls and chats will resume automatically.'
              : health.isExternalActive
              ? 'Customer voice calls and chats are answered by your connected external chatbot via STT and TTS in English, Sinhala, or Tamil.'
              : health.isNativeLiveActive
              ? 'Customers speak directly with your Built-in Native Live Voice Agent (direct audio-in/audio-out) using your company knowledge, voice, and guardrails.'
              : 'Launch a Built-in Native Voice Agent or connect an external chatbot so your own AI answers customer questions automatically.'}
          </p>

          <div className="cc-link-bar">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: '0.72rem', opacity: 0.8, fontWeight: 600 }}>
                Customer Voice App Link
              </span>
              <code>{voiceAppUrl}</code>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button type="button" className="cc-hero-btn-ghost" style={{ padding: '7px 12px' }} onClick={handleCopyVoiceLink}>
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </button>
              <a
                href={voiceAppUrl}
                target="_blank"
                rel="noreferrer"
                className="cc-hero-btn-ghost"
                style={{ padding: '7px 12px' }}
              >
                <ExternalLink size={14} />
                <span>Open</span>
              </a>
            </div>
          </div>
        </div>

        <div className="cc-hero-actions">
          <button type="button" className="cc-hero-btn-light" onClick={onNavigateToWorkspace}>
            <Sparkles size={15} />
            <span>{health.isNativeLiveActive ? 'Configure Native Agent' : 'Native Voice Builder'}</span>
          </button>
          <button type="button" className="cc-hero-btn-ghost" onClick={onNavigateToAgents}>
            <Bot size={15} />
            <span>{health.isExternalActive ? 'Manage Chatbots' : 'External Chatbots'}</span>
          </button>
          {health.isExternalActive && (
            <button
              type="button"
              className="cc-hero-btn-ghost"
              onClick={handleDeactivateDefaultBot}
              disabled={switchingBack}
            >
              <RotateCcw size={15} />
              <span>
                {switchingBack ? 'Updating...' : isPrimaryTenant ? 'Use Built-in AI' : 'Pause External Bot'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* 4 KPI Cards */}
      <StatsCards stats={stats} />

      {/* 2-Column Scannable Readiness + Customer Satisfaction */}
      <div className="cc-two-col">
        <section className="cc-card">
          <div className="cc-card-header">
            <div>
              <h2 className="cc-card-title">Workspace Setup</h2>
              <p className="cc-card-sub">Quick check of your assistant’s core settings</p>
            </div>
            <span className={`cc-badge ${health.online ? 'cc-badge-green' : 'cc-badge-red'}`}>
              {health.online ? 'Ready' : 'Offline'}
            </span>
          </div>

          <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" className="cc-quick-action" onClick={onNavigateToAgents}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className={`cc-check-icon ${health.isExternalActive ? 'green' : ''}`}>
                  <Bot size={16} />
                </div>
                <div>
                  <div className="cc-check-title">Connected Chatbots</div>
                  <div className="cc-check-desc">
                    {health.isExternalActive
                      ? `${health.activeBrainName} is live (${agentCount} connected)`
                      : agentCount > 0
                      ? `${agentCount} chatbot${agentCount === 1 ? '' : 's'} on standby`
                      : 'No external chatbot connected yet'}
                  </div>
                </div>
              </div>
              <ArrowRight size={15} className="cc-muted" />
            </button>

            <button type="button" className="cc-quick-action" onClick={onNavigateToRouting}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className={`cc-check-icon ${activeRulesCount > 0 ? 'green' : ''}`}>
                  <GitBranch size={16} />
                </div>
                <div>
                  <div className="cc-check-title">Topic Routing Rules</div>
                  <div className="cc-check-desc">
                    {activeRulesCount > 0
                      ? `${activeRulesCount} active rule${activeRulesCount === 1 ? '' : 's'} routing customer questions`
                      : 'Optional: send billing, support, or sales to specific bots'}
                  </div>
                </div>
              </div>
              <ArrowRight size={15} className="cc-muted" />
            </button>

            <button type="button" className="cc-quick-action" onClick={onNavigateToWorkspace}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="cc-check-icon green">
                  <Sliders size={16} />
                </div>
                <div>
                  <div className="cc-check-title">Voice, Branding &amp; Greetings</div>
                  <div className="cc-check-desc">
                    Fallback set to {fallbackLabel} · English, Sinhala &amp; Tamil greetings
                  </div>
                </div>
              </div>
              <ArrowRight size={15} className="cc-muted" />
            </button>

            <button type="button" className="cc-quick-action" onClick={onNavigateToConversations}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="cc-check-icon amber">
                  <MessageSquare size={16} />
                </div>
                <div>
                  <div className="cc-check-title">Recent Conversations</div>
                  <div className="cc-check-desc">
                    {sessions24h > 0
                      ? `${sessions24h} customer session${sessions24h === 1 ? '' : 's'} in the last 24 hours`
                      : 'Review call transcripts, AI summaries, and recordings'}
                  </div>
                </div>
              </div>
              <ArrowRight size={15} className="cc-muted" />
            </button>
          </div>
        </section>

        <section className="cc-card">
          <div className="cc-card-header">
            <div>
              <h2 className="cc-card-title">
                <Star size={17} style={{ color: '#f59e0b' }} />
                Customer Satisfaction
              </h2>
              <p className="cc-card-sub">Ratings from {effectiveBrand} voice calls and chats (30 days)</p>
            </div>
            {ratings && ratings.count > 0 && (
              <span className="cc-badge cc-badge-amber">{ratings.average?.toFixed(1)} ★ Average</span>
            )}
          </div>

          <div className="cc-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              <div className="cc-check-item" style={{ flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', fontWeight: 600 }}>
                  Voice Calls
                </span>
                <span style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                  {ratings?.by_channel?.voice?.average !== null &&
                  ratings?.by_channel?.voice?.average !== undefined
                    ? `${ratings.by_channel.voice.average.toFixed(1)} ★`
                    : '—'}
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>
                  {ratings?.by_channel?.voice?.count ?? 0} call ratings
                </span>
              </div>

              <div className="cc-check-item" style={{ flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', fontWeight: 600 }}>
                  Web Chat
                </span>
                <span style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                  {ratings?.by_channel?.chat?.average !== null &&
                  ratings?.by_channel?.chat?.average !== undefined
                    ? `${ratings.by_channel.chat.average.toFixed(1)} ★`
                    : '—'}
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>
                  {ratings?.by_channel?.chat?.count ?? 0} chat ratings
                </span>
              </div>
            </div>

            <div className="cc-csat-bars">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = Number(ratings?.distribution?.[String(star)] || 0);
                const pct = totalDistCount > 0 ? Math.round((count / totalDistCount) * 100) : 0;
                return (
                  <div key={star} className="cc-csat-row">
                    <span style={{ fontWeight: 600 }}>{star} ★</span>
                    <div className="cc-csat-track" aria-label={`${star} star ratings: ${pct}%`}>
                      <div className="cc-csat-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span style={{ textAlign: 'right', color: 'var(--color-text-secondary)' }}>{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
