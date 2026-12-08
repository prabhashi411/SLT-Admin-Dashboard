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
  PauseCircle,
  PlayCircle,
  Clock,
  PhoneCall,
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
  const [togglingPause, setTogglingPause] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const effectiveBrand = overview?.workspace?.brand_name || overview?.tenant?.name || companyName;
  const effectiveSlug = overview?.tenant?.slug || companySlug;
  const voiceAppUrl = getCompanyVoiceAppUrl(effectiveSlug, companyId);
  const testVoiceAppUrl = `${voiceAppUrl}${voiceAppUrl.includes('?') ? '&' : '?'}autostart=1`;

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

  const handleToggleAgentPaused = async () => {
    if (!overview?.workspace) return;
    const nextPaused = !overview.workspace.agent_paused;
    setTogglingPause(true);
    try {
      await api.saveWorkspaceConfig({ agent_paused: nextPaused });
      await Promise.all([onRefreshHealth(), loadSummaryData()]);
      onToast?.(
        nextPaused
          ? `${effectiveBrand} voice agent is paused. New callers will hear your custom paused message.`
          : `${effectiveBrand} voice agent is live and answering customers.`
      );
    } catch {
      onToast?.('Could not update agent live status.');
    } finally {
      setTogglingPause(false);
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

  const usage = overview?.usage;
  const agentPaused = Boolean(usage?.agent_paused ?? overview?.workspace?.agent_paused);
  const avgRating =
    ratings?.average !== null && ratings?.average !== undefined ? ratings.average.toFixed(1) : '—';
  const totalReviews = ratings?.count ?? 0;
  const sessions24h = usage?.sessions_24h ?? (overview
    ? (overview.conversations.verified_24h || 0) + (overview.conversations.guest_24h || 0)
    : 0);
  const totalSessions = usage?.total_sessions ?? sessions24h;
  const totalMinutes = usage?.total_minutes ?? 0;
  const minutes24h = usage?.minutes_24h ?? 0;
  const callQuota = usage?.max_concurrent_sessions ?? overview?.tenant?.max_concurrent_sessions ?? 50;
  const activeCallsNow = usage?.active_concurrent_sessions ?? overview?.conversations?.open ?? 0;
  const remainingCapacity = usage?.remaining_concurrent_capacity ?? Math.max(0, callQuota - activeCallsNow);
  const recentSessions = usage?.recent_sessions ?? [];

  const stats: StatCard[] = [
    {
      id: 'brain',
      label: 'Agent Status',
      value: agentPaused
        ? 'Paused by You'
        : health.isExternalActive
        ? health.activeBrainName
        : health.isNativeLiveActive
        ? overview?.workspace?.assistant_name || effectiveBrand
        : fallbackLabel,
      sub: agentPaused
        ? 'Click Resume Live Calls when ready'
        : health.isNativeLiveActive
        ? 'Direct Live Voice · Ready for customers'
        : `${agentCount} connected chatbot${agentCount === 1 ? '' : 's'}`,
    },
    {
      id: 'usage-calls',
      label: 'Total Calls & Chats',
      value: `${totalSessions.toLocaleString()}`,
      sub: `${sessions24h} in last 24h · ${usage?.voice_sessions ?? 0} voice / ${usage?.chat_sessions ?? 0} chat`,
    },
    {
      id: 'usage-minutes',
      label: 'Voice Time Used',
      value: `${totalMinutes.toFixed(1)} min`,
      sub: `${minutes24h.toFixed(1)} min today · Max ${Math.round((usage?.max_session_duration_seconds ?? 900) / 60)} min per call`,
    },
    {
      id: 'capacity',
      label: 'Live Call Capacity',
      value: `${activeCallsNow} / ${callQuota}`,
      sub: `${remainingCapacity} concurrent slots free · ${avgRating === '—' ? 'No ratings yet' : `${avgRating} ★ (${totalReviews})`}`,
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
            <span>
              {!health.online
                ? 'Voice Server Offline'
                : agentPaused
                ? 'Paused by Company Admin'
                : health.isNativeLiveActive
                ? 'Live & Taking Customer Calls'
                : 'Live Voice Assistant'}
            </span>
          </div>
          <h2 className="cc-hero-title">
            {!health.online
              ? 'Voice Server Is Not Reachable'
              : agentPaused
              ? `${effectiveBrand} Voice Agent is Temporarily Paused`
              : health.isExternalActive
              ? `${health.activeBrainName} is answering customers`
              : health.isNativeLiveActive
              ? `${health.activeBrainName} is live (Direct AI Voice)`
              : isPrimaryTenant && fallbackMode === 'builtin_slt'
              ? `${effectiveBrand} Built-in Assistant is active`
              : `Using ${fallbackLabel}`}
          </h2>
          <p className="cc-hero-desc">
            {!health.online
              ? 'Your voice server is currently offline. Once it reconnects, calls and chats will resume automatically.'
              : agentPaused
              ? 'New callers and chats currently see your custom paused notice while active calls finish safely. Resume anytime in one click.'
              : health.isExternalActive
              ? 'Customer voice calls and chats are being answered by your connected chatbot in English, Sinhala, or Tamil.'
              : health.isNativeLiveActive
              ? 'Customers speak naturally with your AI Voice Agent using your company background, Quick-Answer FAQs, chosen voice, and boundaries.'
              : 'Set up your AI Voice Agent or connect an external chatbot so customers get instant voice and chat answers.'}
          </p>

          <div className="cc-link-bar">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: '0.72rem', opacity: 0.8, fontWeight: 600 }}>
                Customer Voice &amp; 3D Avatar Link
              </span>
              <code>{voiceAppUrl}</code>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
              <button type="button" className="cc-hero-btn-ghost" style={{ padding: '7px 12px' }} onClick={handleCopyVoiceLink}>
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedLink ? 'Copied!' : 'Copy Customer Link'}</span>
              </button>
              <a
                href={testVoiceAppUrl}
                target="_blank"
                rel="noreferrer"
                className="cc-hero-btn-ghost"
                style={{ padding: '7px 12px' }}
              >
                <ExternalLink size={14} />
                <span>Test My Voice Agent</span>
              </a>
            </div>
          </div>
        </div>

        <div className="cc-hero-actions">
          <button type="button" className="cc-hero-btn-light" onClick={onNavigateToWorkspace}>
            <Sparkles size={15} />
            <span>Voice &amp; Agent Setup</span>
          </button>
          <button
            type="button"
            className="cc-hero-btn-ghost"
            onClick={handleToggleAgentPaused}
            disabled={togglingPause || !overview?.workspace}
          >
            {agentPaused ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
            <span>
              {togglingPause ? 'Updating...' : agentPaused ? 'Resume Live Calls' : 'Pause Voice Agent'}
            </span>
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
                      ? `${activeRulesCount} of ${rulesCount} rule${rulesCount === 1 ? '' : 's'} routing customer questions`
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
                  <div className="cc-check-title">Knowledge, FAQs &amp; Voice Style</div>
                  <div className="cc-check-desc">
                    {usage?.faq_count ?? overview?.workspace?.faq_items?.length ?? 0} quick-answer FAQ{(usage?.faq_count ?? 0) === 1 ? '' : 's'} · Fallback: {fallbackLabel}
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
                  <div className="cc-check-title">Call Logs &amp; Transcripts</div>
                  <div className="cc-check-desc">
                    {totalSessions > 0
                      ? `${totalSessions} recorded conversation${totalSessions === 1 ? '' : 's'} (${totalMinutes.toFixed(1)} total mins)`
                      : 'Review call transcripts, AI summaries, and recordings'}
                  </div>
                </div>
              </div>
              <ArrowRight size={15} className="cc-muted" />
            </button>

            <div className="cc-check-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, marginTop: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 600 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <PhoneCall size={14} style={{ color: 'var(--primary)' }} />
                  Live Call Capacity Usage
                </span>
                <span className="cc-tabular">{activeCallsNow} / {callQuota} lines busy</span>
              </div>
              <div className="cc-meter-track" aria-hidden="true">
                <div
                  className={`cc-meter-fill ${activeCallsNow >= callQuota ? 'danger' : activeCallsNow >= callQuota * 0.8 ? 'warn' : 'good'}`}
                  style={{ width: `${Math.min(100, Math.round((activeCallsNow / Math.max(1, callQuota)) * 100))}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="cc-card">
          <div className="cc-card-header">
            <div>
              <h2 className="cc-card-title">
                <Star size={17} style={{ color: '#f59e0b' }} />
                Recent Activity &amp; Satisfaction
              </h2>
              <p className="cc-card-sub">Ratings and latest customer calls for {effectiveBrand}</p>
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

            {recentSessions.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.84rem' }}>Latest Customer Calls</strong>
                  <button
                    type="button"
                    className="cc-btn cc-btn-secondary cc-btn-sm"
                    onClick={onNavigateToConversations}
                  >
                    <span>View All Logs</span>
                  </button>
                </div>
                {recentSessions.slice(0, 4).map((sess) => (
                  <div key={sess.id} className="cc-check-item" style={{ justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Clock size={14} style={{ color: 'var(--color-text-secondary)' }} />
                      <div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                          {sess.channel} · {sess.language.toUpperCase()}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--color-text-secondary)' }}>
                          {sess.duration_seconds !== null ? `${sess.duration_seconds}s` : 'In progress'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`cc-badge ${
                        sess.status === 'Failed'
                          ? 'cc-badge-red'
                          : sess.status === 'Connected'
                          ? 'cc-badge-blue'
                          : 'cc-badge-green'
                      }`}
                    >
                      {sess.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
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
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
