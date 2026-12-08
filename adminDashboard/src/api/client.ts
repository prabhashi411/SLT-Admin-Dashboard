import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type {
  Agent,
  AgentListResponse,
  CreateAgentRequest,
  DraftTestRequest,
  TestResult,
  McpClient,
  CreateMcpClientRequest,
  CreateMcpClientResponse,
  AuditEntry,
  HubStatus,
  RatingsSummary,
  ConversationSessionItem,
  ConversationDetail,
  HealthResponse,
  VoiceTierResponse,
  AdminUser,
  RoutingRuleItem,
  WorkspaceConfig,
  CompanyOverviewResponse,
  KnowledgeImportJob,
  KnowledgeImportListResponse,
  ApproveKnowledgeImportRequest,
  ApproveKnowledgeImportResponse,
} from '../types/api';

const API_BASE = import.meta.env.VITE_API_BASE || '/admin/api';
const SCOPED_TENANT_KEY = 'slt_scoped_tenant_id';

class ApiClient {
  private client: AxiosInstance;
  private scopedTenantId: number | null = null;

  constructor() {
    try {
      const saved = typeof window !== 'undefined' ? sessionStorage.getItem(SCOPED_TENANT_KEY) : null;
      if (saved && /^\d+$/.test(saved)) this.scopedTenantId = Number(saved);
    } catch {
      this.scopedTenantId = null;
    }

    this.client = axios.create({
      baseURL: API_BASE,
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    });

    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        if (this.scopedTenantId !== null) {
          config.headers.set('X-Tenant-Id', String(this.scopedTenantId));
        }
        return config;
      },
      (error: AxiosError) => Promise.reject(error)
    );

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('auth:unauthorized'));
          }
        }
        return Promise.reject(error);
      }
    );
  }

  getScopedTenantId(): number | null {
    return this.scopedTenantId;
  }

  setScopedTenantId(id: number | null): void {
    this.scopedTenantId = id;
    try {
      if (typeof window !== 'undefined') {
        if (id === null) sessionStorage.removeItem(SCOPED_TENANT_KEY);
        else sessionStorage.setItem(SCOPED_TENANT_KEY, String(id));
      }
    } catch {
      // ignore storage errors
    }
  }

  private tenantHeaders(): Record<string, string> {
    return this.scopedTenantId !== null ? { 'X-Tenant-Id': String(this.scopedTenantId) } : {};
  }

  // Admin Auth
  async login(username: string, password: string): Promise<AdminUser> {
    const { data } = await axios.post<AdminUser>(
      '/auth/admin/login',
      { username, password },
      { withCredentials: true }
    );
    return data;
  }

  async logout(): Promise<void> {
    await axios.post('/auth/admin/logout', {}, { withCredentials: true });
  }

  async getMe(): Promise<AdminUser | null> {
    try {
      const { data } = await axios.get<AdminUser>('/auth/admin/me', { withCredentials: true });
      return data;
    } catch {
      return null;
    }
  }

  // External Chat Agents
  async getAgents(): Promise<AgentListResponse> {
    const { data } = await this.client.get<AgentListResponse>('/agents');
    return data;
  }

  async getAgent(id: number): Promise<Agent> {
    const { data } = await this.client.get<Agent>(`/agents/${id}`);
    return data;
  }

  async createAgent(agent: CreateAgentRequest): Promise<Agent> {
    const { data } = await this.client.post<Agent>('/agents', agent);
    return data;
  }

  async updateAgent(id: number, agent: Partial<CreateAgentRequest>): Promise<Agent> {
    const { data } = await this.client.put<Agent>(`/agents/${id}`, agent);
    return data;
  }

  async deleteAgent(id: number): Promise<void> {
    await this.client.delete(`/agents/${id}`);
  }

  async activateAgent(id: number): Promise<Agent> {
    const { data } = await this.client.post<Agent>(`/agents/${id}/activate`);
    return data;
  }

  async deactivateAgent(): Promise<void> {
    await this.client.post('/agents/deactivate');
  }

  async testAgent(draft: DraftTestRequest): Promise<TestResult> {
    const { data } = await this.client.post<TestResult>('/agents/test', draft);
    return data;
  }

  // MCP Machine Clients
  async getMcpClients(): Promise<McpClient[]> {
    const { data } = await this.client.get<McpClient[]>('/mcp-clients');
    return data;
  }

  async createMcpClient(client: CreateMcpClientRequest): Promise<CreateMcpClientResponse> {
    const { data } = await this.client.post<CreateMcpClientResponse>('/mcp-clients', client);
    return data;
  }

  async revokeMcpClient(id: number): Promise<void> {
    await this.client.delete(`/mcp-clients/${id}`);
  }

  // Security Audit Log
  async getAuditLog(limit = 100): Promise<AuditEntry[]> {
    const { data } = await this.client.get<AuditEntry[]>(`/audit?limit=${limit}`);
    return data;
  }

  // Gateway & Central Hub Status
  async getHubStatus(): Promise<HubStatus> {
    try {
      const { data } = await this.client.get<HubStatus>('/hub');
      return data;
    } catch {
      const health = await this.getHealth().catch(() => null);
      const gw = health?.answers?.gateway;
      const ta = health?.answers?.tool_agent;
      return {
        gateway: {
          sessions: gw?.sessions ?? 0,
          open_connections: gw?.sessions ?? 0,
          last_error: gw?.last_error ?? null,
        },
        tool_latency_classes: null,
        tool_agent: {
          turns: ta?.turns ?? 0,
          avg_tool_ms: ta?.avg_tool_ms ?? 0,
          sessions: gw?.sessions ?? 0,
        },
        recent_calls: [],
      };
    }
  }

  // Ratings
  async getRatings(days = 30): Promise<RatingsSummary> {
    const { data } = await this.client.get<RatingsSummary>(`/ratings?days=${days}`);
    return data;
  }

  // Conversations (Root level endpoint /conversations)
  async getConversations(limit = 50): Promise<ConversationSessionItem[]> {
    const { data } = await axios.get<{ conversations: ConversationSessionItem[] }>('/conversations', {
      params: { limit },
      headers: this.tenantHeaders(),
      withCredentials: true,
    });
    return data.conversations || [];
  }

  async getConversation(id: string): Promise<ConversationDetail> {
    const { data } = await axios.get<ConversationDetail>(`/conversations/${id}`, {
      headers: this.tenantHeaders(),
      withCredentials: true,
    });
    return data;
  }

  // Public Telemetry & Health
  async getHealth(): Promise<HealthResponse> {
    const { data } = await axios.get<HealthResponse>('/health', {
      headers: this.tenantHeaders(),
      withCredentials: true,
    });
    return data;
  }

  async getVoiceTier(): Promise<VoiceTierResponse> {
    const { data } = await axios.get<VoiceTierResponse>('/api/voice/tier', {
      headers: this.tenantHeaders(),
      withCredentials: true,
    });
    return data;
  }

  // Scoped Routing Rules
  async getRoutingRules(): Promise<RoutingRuleItem[]> {
    const { data } = await this.client.get<{ rules: RoutingRuleItem[] }>('/routing-rules');
    return data.rules || [];
  }

  async createRoutingRule(rule: Partial<RoutingRuleItem>): Promise<RoutingRuleItem> {
    const { data } = await this.client.post<RoutingRuleItem>('/routing-rules', rule);
    return data;
  }

  async updateRoutingRule(id: number, rule: Partial<RoutingRuleItem>): Promise<RoutingRuleItem> {
    const { data } = await this.client.put<RoutingRuleItem>(`/routing-rules/${id}`, rule);
    return data;
  }

  async toggleRoutingRule(id: number, status: boolean): Promise<RoutingRuleItem> {
    const { data } = await this.client.post<RoutingRuleItem>(`/routing-rules/${id}/enabled`, { status });
    return data;
  }

  async deleteRoutingRule(id: number): Promise<void> {
    await this.client.delete(`/routing-rules/${id}`);
  }

  // Scoped Company Overview & Workspace Customization
  async getCompanyOverview(): Promise<CompanyOverviewResponse> {
    const { data } = await this.client.get<CompanyOverviewResponse>('/overview');
    return data;
  }

  async getWorkspaceConfig(): Promise<WorkspaceConfig> {
    const { data } = await this.client.get<WorkspaceConfig>('/workspace');
    return data;
  }

  async saveWorkspaceConfig(body: Partial<WorkspaceConfig>): Promise<WorkspaceConfig> {
    const { data } = await this.client.put<WorkspaceConfig>('/workspace', body);
    return data;
  }

  async previewVoice(payload: {
    voice_name?: string;
    voice_style?: string;
    language?: string;
    sample_text?: string;
  }): Promise<{ audioBlobUrl?: string; sampleText?: string }> {
    const res = await this.client.post('/workspace/voice-preview', payload, {
      responseType: 'blob',
    });
    const contentType = String(res.headers['content-type'] || '').toLowerCase();
    const blob = res.data as Blob;
    if (contentType.includes('audio/') || contentType.includes('wav')) {
      return { audioBlobUrl: URL.createObjectURL(blob) };
    }
    const text = await blob.text();
    try {
      const parsed = JSON.parse(text) as { sample_text?: string };
      return { sampleText: parsed.sample_text };
    } catch {
      return {};
    }
  }

  // Website Knowledge Importer (strictly tenant-scoped)
  async startKnowledgeImport(url: string, maxPages = 15): Promise<KnowledgeImportJob> {
    const { data } = await this.client.post<KnowledgeImportJob>('/workspace/knowledge/import', {
      url,
      max_pages: maxPages,
    });
    return data;
  }

  async getKnowledgeImports(): Promise<KnowledgeImportListResponse> {
    const { data } = await this.client.get<KnowledgeImportListResponse>('/workspace/knowledge/imports');
    return data;
  }

  async getKnowledgeImportJob(id: number): Promise<KnowledgeImportJob> {
    const { data } = await this.client.get<KnowledgeImportJob>(`/workspace/knowledge/imports/${id}`);
    return data;
  }

  async approveKnowledgeImport(
    id: number,
    body: ApproveKnowledgeImportRequest
  ): Promise<ApproveKnowledgeImportResponse> {
    const { data } = await this.client.post<ApproveKnowledgeImportResponse>(
      `/workspace/knowledge/imports/${id}/approve`,
      body
    );
    return data;
  }

  async deleteKnowledgeImport(id: number): Promise<void> {
    await this.client.delete(`/workspace/knowledge/imports/${id}`);
  }
}

export const api = new ApiClient();
