import axios, { AxiosError, type AxiosInstance } from 'axios';
import type {
  AdminUser,
  CreateTenantRequest,
  GlobalProvidersStatus,
  SuperAdminOverview,
  TenantAdminSummary,
  TenantSummary,
} from '../types/api';

export const CUSTOMER_VOICE_APP_URL = 'http://127.0.0.1:8000/';
export const COMPANY_PORTAL_URL = 'http://localhost:5173/';

export function getCompanyVoiceAppUrl(slug?: string | null, tenantId?: number | null): string {
  const cleanSlug = (slug || '').trim().toLowerCase();
  if (cleanSlug && cleanSlug !== 'slt-mobitel') {
    return `${CUSTOMER_VOICE_APP_URL}?tenant=${encodeURIComponent(cleanSlug)}`;
  }
  if (tenantId && Number(tenantId) > 1) {
    return `${CUSTOMER_VOICE_APP_URL}?tenant_id=${encodeURIComponent(String(tenantId))}`;
  }
  return CUSTOMER_VOICE_APP_URL;
}

class SuperAdminApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: '/super-admin/api',
      withCredentials: true,
      headers: { 'Content-Type': 'application/json' },
      timeout: 15000,
    });

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401 && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth:unauthorized'));
        }
        return Promise.reject(error);
      }
    );
  }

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

  async checkBackendHealth(): Promise<{ online: boolean; cloudOffloadPercent?: number }> {
    try {
      const { data } = await axios.get('/health', { timeout: 5000 });
      return {
        online: data?.status === 'ok',
        cloudOffloadPercent: data?.speech_pool?.metrics?.cloud_offload_percent,
      };
    } catch {
      return { online: false };
    }
  }

  async getOverview(): Promise<SuperAdminOverview> {
    const { data } = await this.client.get<SuperAdminOverview>('/overview');
    return data;
  }

  async getTenants(): Promise<TenantSummary[]> {
    const { data } = await this.client.get<{ tenants: TenantSummary[] }>('/tenants');
    return data.tenants || [];
  }

  async createTenant(body: CreateTenantRequest): Promise<TenantSummary> {
    const { data } = await this.client.post<TenantSummary>('/tenants', body);
    return data;
  }

  async updateTenant(id: number, body: Partial<CreateTenantRequest>): Promise<TenantSummary> {
    const { data } = await this.client.put<TenantSummary>(`/tenants/${id}`, body);
    return data;
  }

  async deleteTenant(id: number): Promise<void> {
    await this.client.delete(`/tenants/${id}`);
  }

  async getTenantAdmins(tenantId: number): Promise<TenantAdminSummary[]> {
    const { data } = await this.client.get<{ admins: TenantAdminSummary[] }>(`/tenants/${tenantId}/admins`);
    return data.admins || [];
  }

  async createTenantAdmin(
    tenantId: number,
    body: { username: string; password: string; role?: string }
  ): Promise<TenantAdminSummary> {
    const { data } = await this.client.post<TenantAdminSummary>(`/tenants/${tenantId}/admins`, body);
    return data;
  }

  async resetTenantAdminPassword(
    tenantId: number,
    adminId: number,
    password: string
  ): Promise<TenantAdminSummary> {
    const { data } = await this.client.put<TenantAdminSummary>(
      `/tenants/${tenantId}/admins/${adminId}`,
      { password }
    );
    return data;
  }

  async deleteTenantAdmin(tenantId: number, adminId: number): Promise<void> {
    await this.client.delete(`/tenants/${tenantId}/admins/${adminId}`);
  }

  async getGlobalProviders(): Promise<GlobalProvidersStatus> {
    const { data } = await this.client.get<GlobalProvidersStatus>('/providers');
    return data;
  }

  async updateGlobalProviders(body: {
    stt_strategy?: string;
    tts_strategy?: string;
    max_concurrent_cloud_stt?: number;
    max_concurrent_cloud_tts?: number;
    max_local_cpu_stt?: number;
  }): Promise<GlobalProvidersStatus> {
    const { data } = await this.client.put<GlobalProvidersStatus>('/providers', body);
    return data;
  }
}

export const superApi = new SuperAdminApiClient();
