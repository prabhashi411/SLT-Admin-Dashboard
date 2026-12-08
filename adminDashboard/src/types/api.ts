// API Response & Request Types

export interface Agent {
  id: number;
  name: string;
  url: string;
  method: 'GET' | 'POST';
  auth_header_name: string | null;
  has_auth_header: boolean;
  body_template: string;
  response_path: string;
  timeout_seconds: number;
  streaming: boolean;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
  last_status: string | null;
  last_latency_ms: number | null;
  last_error: string | null;
}

export interface AgentListResponse {
  agents: Agent[];
  active_agent_id: number | null;
}

export interface CreateAgentRequest {
  name: string;
  url: string;
  method: 'GET' | 'POST';
  auth_header_name?: string | null;
  auth_header_value?: string | null;
  clear_auth_header?: boolean;
  body_template?: string;
  response_path?: string;
  timeout_seconds?: number | null;
  streaming?: boolean;
}

export interface DraftTestRequest extends CreateAgentRequest {
  id?: number;
  message?: string | null;
  language?: string;
}

export interface TestResult {
  ok: boolean;
  reply: string | null;
  latency_ms: number | null;
  error: string | null;
  raw_preview: string | null;
  suggested_path: string | null;
}

export interface McpClient {
  id: number;
  client_id: string;
  name: string;
  scopes: string[];
  created_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  active: boolean;
}

export interface CreateMcpClientRequest {
  name: string;
  scopes: string[];
}

export interface CreateMcpClientResponse {
  client: McpClient;
  client_secret: string;
}

export interface AuditEntry {
  id: number;
  created_at: string;
  actor_type: string;
  actor_id: string;
  client_name: string | null;
  action: string;
  outcome: string;
  detail: string | null;
  duration_ms: number | null;
}

export interface HubStatus {
  gateway: {
    sessions: number;
    open_connections?: number;
    last_error: string | null;
  };
  tool_latency_classes: Array<{ tool: string; latency_class: string; avg_ms: number }> | null;
  tool_agent: {
    turns: number;
    avg_tool_ms: number;
    sessions: number;
  };
  recent_calls: Array<{ tool: string; outcome: string; duration_ms: number; timestamp: string }>;
}

export interface RatingsSummary {
  days: number;
  count: number;
  average: number | null;
  distribution: Record<string, number>;
  by_channel: {
    chat: { count: number; average: number | null };
    voice: { count: number; average: number | null };
  };
  verified_count: number;
  recent: Array<{ rating: number; channel: string; timestamp: string; verified: boolean }>;
}

export interface ConversationSessionItem {
  id: string;
  channel: 'voice' | 'chat';
  language: string;
  provider: string;
  model: string | null;
  avatar: string | null;
  started_at: string | null;
  ended_at: string | null;
  recording_consent: boolean;
}

export interface ConversationMessageItem {
  role: 'user' | 'assistant';
  text: string;
  at: string;
}

export interface ConversationDetail extends ConversationSessionItem {
  messages: ConversationMessageItem[];
  summary: {
    status: string;
    text: string | null;
    provider: string | null;
  } | null;
  recordings: Array<{
    role: 'user' | 'assistant';
    duration_ms: number;
    sample_rate: number;
  }>;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface WorkspaceConfig {
  brand_name: string;
  assistant_name: string;
  tagline: string;
  accent_color: string;
  greeting_en: string;
  greeting_si: string;
  greeting_ta: string;
  fallback_mode: 'builtin_slt' | 'custom_message' | 'company_llm';
  fallback_message: string;
  knowledge_context: string;
  default_language: 'en' | 'si' | 'ta';
  default_voice_style: 'female_natural' | 'male';
  avatar_enabled: boolean;
  avatar_gender: 'male' | 'female';
  native_voice_enabled: boolean;
  allow_native_live_voice?: boolean;
  native_voice_name: string;
  native_role_prompt: string;
  native_guardrails: string;
  support_phone: string;
  support_email: string;
  faq_items: FaqItem[];
  agent_paused: boolean;
  max_session_duration_seconds: number;
}

export interface RecentUsageSession {
  id: string;
  session_id: string;
  channel: 'Voice' | 'Chat';
  timestamp: string | null;
  customer: string;
  assistant: string;
  language: string;
  duration_seconds: number | null;
  status: string;
  end_reason: string | null;
}

export interface WorkspaceUsageSummary {
  total_sessions: number;
  voice_sessions: number;
  chat_sessions: number;
  sessions_24h: number;
  total_minutes: number;
  minutes_24h: number;
  active_concurrent_sessions: number;
  max_concurrent_sessions: number;
  remaining_concurrent_capacity: number;
  max_session_duration_seconds: number;
  agent_paused: boolean;
  faq_count: number;
  recent_sessions: RecentUsageSession[];
}

export interface CompanyOverviewResponse {
  tenant: {
    id: number;
    slug: string;
    name: string;
    status: string;
    plan: string;
    contact_email?: string | null;
    stt_provider: string;
    tts_provider: string;
    max_concurrent_sessions: number;
    allow_native_live_voice?: boolean;
    is_primary: boolean;
  };
  workspace: WorkspaceConfig;
  agents: { total: number; live: number; standby: number; offline: number };
  external_agents?: { total: number; active: number; active_name: string | null };
  routing_rules?: { total: number; active: number };
  conversations: { open: number; verified_24h: number; guest_24h: number };
  usage?: WorkspaceUsageSummary;
  failed_sessions_24h: number;
  voice_latency_ms: number | null;
  assistant_name: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'down';
  tenant?: {
    id: number;
    slug: string;
    name: string;
    status: string;
    plan: string;
    allow_native_live_voice?: boolean;
    is_primary: boolean;
  };
  workspace?: Partial<WorkspaceConfig>;
  cloud_llm_configured: boolean;
  cloud_llm_provider: string;
  cloud_llm_model: string;
  external_agent?: { id: number; name: string; usable: boolean } | null;
  answers?: {
    source: string;
    gateway?: { sessions: number; pending_logins: number; last_error: string | null; matrix_loaded: boolean };
    warm_connections?: { size: number; open: number; opened: number; dropped: number };
    tool_agent?: { turns: number; avg_tool_ms: number; p95_tool_ms: number; by_tool: Record<string, number> };
  };
  speech_engine?: { engine: string; last_error: string | null };
  supported_languages: Record<string, string>;
  voice_router?: {
    order: string[];
    active: string;
    tiers: Record<string, { state: string; last_error: string | null }>;
  };
  mcp_hub?: {
    configured: boolean;
    enabled: boolean;
    transport: string;
    reachable: boolean;
    breaker_open: boolean;
    breaker_seconds_left: number;
  };
}

export interface VoiceTierResponse {
  tier: 'gemini_live' | 'local';
  model: string | null;
  native_voice_allowed?: boolean;
  native_voice_enabled?: boolean;
  reason?: string;
}

export interface AdminUser {
  username: string;
  expires_at?: number;
  role?: 'super_admin' | 'company_admin';
  tenant_id?: number;
  tenant_name?: string;
  tenant_slug?: string;
}

export interface RoutingRuleItem {
  id: number;
  tenant_id?: number;
  rule_name: string;
  topic: string;
  target_agent: string;
  status: boolean;
  priority: 'Normal' | 'High' | 'Emergency';
  fallback_destination: string | null;
  description: string | null;
}

export interface StatCard {
  id: string;
  label: string;
  value: string;
  suffix?: string;
  trend?: {
    value: string;
    direction: 'up' | 'down';
  };
  sub: string;
}

export interface KnowledgeImportPage {
  url: string;
  title: string;
  chars: number;
  rendered_with_browser?: boolean;
}

export interface KnowledgeImportJob {
  id: number;
  tenant_id: number;
  source_url: string;
  domain: string;
  status: 'pending' | 'crawling' | 'extracting' | 'ready' | 'approved' | 'failed';
  max_pages: number;
  pages_discovered: number;
  pages_crawled: number;
  pages_skipped: number;
  rendered_with_browser: boolean;
  progress_message: string;
  error_message: string | null;
  suggested_support_phone: string | null;
  suggested_support_email: string | null;
  chunks_ready: number;
  extracted_pages: KnowledgeImportPage[];
  generated_knowledge?: string;
  created_at: string | null;
  updated_at: string | null;
  approved_at: string | null;
}

export interface KnowledgeImportListResponse {
  imports: KnowledgeImportJob[];
  indexed_chunks: number;
}

export interface ApproveKnowledgeImportRequest {
  knowledge_context: string;
  mode: 'replace' | 'append';
  apply_contacts?: boolean;
  support_phone?: string | null;
  support_email?: string | null;
}

export interface ApproveKnowledgeImportResponse {
  import: KnowledgeImportJob;
  workspace: WorkspaceConfig;
  indexed_chunks: number;
}
