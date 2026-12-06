// Live status read from the voice backend (:8000) through the Vite proxy.
// Only GET /health and GET /api/voice/tier are used; both need no sign in
// and return no secrets.

export interface LiveHealthSummary {
  online: boolean;
  checkedAt: number | null;
  tenantId: number;
  tenantName: string;
  tenantSlug: string;
  isPrimaryTenant: boolean;
  activeBrainName: string;
  isExternalActive: boolean;
  nativeVoiceAllowed: boolean;
  nativeVoiceEnabled: boolean;
  isNativeLiveActive: boolean;
  fallbackMode: string;
  voiceTier: string;
  cloudModel: string;
  avatarRenderer: string;
  languages: string[];
  hubSessions: number;
  hubTurns: number;
  hubAvgToolMs: number;
  voiceRouter?: {
    active: string;
    tiers: Record<string, { state: string; last_error: string | null; retry_in?: number }>;
  };
  llmChain?: {
    order: string[];
    last_mode: string;
    tiers: Record<string, { label: string; state: string; last_error: string | null; retry_in?: number }>;
  };
  mcpHub?: {
    configured: boolean;
    reachable: boolean;
    breaker_open: boolean;
    breaker_seconds_left: number;
    transport: string;
    auth: string;
    warmPoolSize: number;
  };
  speechEngine?: {
    engine: string;
    last_error: string | null;
  };
}

export const DEFAULT_FALLBACK_LABEL = 'Company Fallback';
export const LIVE_ASSISTANT_URL = 'http://127.0.0.1:8000/';

export function getCompanyVoiceAppUrl(slug?: string | null, tenantId?: number | null): string {
  const cleanSlug = (slug || '').trim().toLowerCase();
  if (cleanSlug && cleanSlug !== 'slt-mobitel') {
    return `${LIVE_ASSISTANT_URL}?tenant=${encodeURIComponent(cleanSlug)}`;
  }
  if (tenantId && Number(tenantId) > 1) {
    return `${LIVE_ASSISTANT_URL}?tenant_id=${encodeURIComponent(String(tenantId))}`;
  }
  return LIVE_ASSISTANT_URL;
}

export const initialHealth: LiveHealthSummary = {
  online: false,
  checkedAt: null,
  tenantId: 1,
  tenantName: '',
  tenantSlug: '',
  isPrimaryTenant: true,
  activeBrainName: 'Connecting...',
  isExternalActive: false,
  nativeVoiceAllowed: false,
  nativeVoiceEnabled: false,
  isNativeLiveActive: false,
  fallbackMode: 'custom_message',
  voiceTier: 'local',
  cloudModel: '',
  avatarRenderer: 'talkinghead',
  languages: [],
  hubSessions: 0,
  hubTurns: 0,
  hubAvgToolMs: 0,
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toLiveHealth(health: any, tier: any): LiveHealthSummary {
  const external = health?.external_agent;
  const tenant = health?.tenant;
  const workspace = health?.workspace;
  const answers = health?.answers ?? {};
  const gateway = answers.gateway ?? {};
  const toolAgent = answers.tool_agent ?? {};
  const warmConns = answers.warm_connections ?? {};
  const mcpHub = health?.mcp_hub;
  const langs = health?.supported_languages;
  const languages = Array.isArray(langs)
    ? langs.map(String)
    : langs && typeof langs === 'object'
    ? Object.values(langs).map(String)
    : [];

  const isPrimary = tenant ? Boolean(tenant.is_primary) : true;
  const fallbackMode = String(workspace?.fallback_mode || (isPrimary ? 'builtin_slt' : 'custom_message'));
  const nativeVoiceAllowed = Boolean(
    tier?.native_voice_allowed ?? tenant?.allow_native_live_voice ?? workspace?.allow_native_live_voice ?? isPrimary
  );
  const nativeVoiceEnabled = Boolean(
    tier?.native_voice_enabled ?? workspace?.native_voice_enabled ?? isPrimary
  );
  const isExternalActive = Boolean(external?.name);
  const isNativeLiveActive = !isExternalActive && nativeVoiceAllowed && nativeVoiceEnabled;
  const defaultBrainLabel = isPrimary
    ? String(workspace?.assistant_name || 'Built-in Assistant')
    : isNativeLiveActive
    ? String(workspace?.assistant_name || `${workspace?.brand_name || tenant?.name || 'Company'} Voice Agent`)
    : fallbackMode === 'company_llm'
    ? `${workspace?.brand_name || tenant?.name || 'Company'} Knowledge AI`
    : 'Standby (Custom Fallback)';

  return {
    online: true,
    checkedAt: Date.now(),
    tenantId: Number(tenant?.id || 1),
    tenantName: String(tenant?.name || ''),
    tenantSlug: String(tenant?.slug || ''),
    isPrimaryTenant: isPrimary,
    activeBrainName: external?.name ? String(external.name) : defaultBrainLabel,
    isExternalActive,
    nativeVoiceAllowed,
    nativeVoiceEnabled,
    isNativeLiveActive,
    fallbackMode,
    voiceTier: tier?.tier ? String(tier.tier) : 'local',
    cloudModel: health?.cloud_llm_model ? String(health.cloud_llm_model) : '',
    avatarRenderer: health?.avatar_renderer ? String(health.avatar_renderer) : 'talkinghead',
    languages,
    hubSessions: Number(gateway.sessions || 0),
    hubTurns: Number(toolAgent.turns || 0),
    hubAvgToolMs: Number(toolAgent.avg_tool_ms || 0),
    voiceRouter: health?.voice_router ? {
      active: String(health.voice_router.active || 'local'),
      tiers: health.voice_router.tiers || {},
    } : undefined,
    llmChain: health?.llm_chain ? {
      order: Array.isArray(health.llm_chain.order) ? health.llm_chain.order : [],
      last_mode: String(health.llm_chain.last_mode || 'unknown'),
      tiers: health.llm_chain.tiers || {},
    } : undefined,
    mcpHub: mcpHub ? {
      configured: Boolean(mcpHub.configured),
      reachable: Boolean(mcpHub.reachable),
      breaker_open: Boolean(mcpHub.breaker_open),
      breaker_seconds_left: Number(mcpHub.breaker_seconds_left || 0),
      transport: String(mcpHub.transport || 'sse'),
      auth: String(mcpHub.auth || 'none'),
      warmPoolSize: Number(warmConns.size || 0),
    } : undefined,
    speechEngine: health?.speech_engine ? {
      engine: String(health.speech_engine.engine || 'unknown'),
      last_error: health.speech_engine.last_error ? String(health.speech_engine.last_error) : null,
    } : undefined,
  };
}
