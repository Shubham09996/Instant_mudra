import { API_BASE_URL, fetchWithAuth } from './apiConfig';

const API_URL = API_BASE_URL;

export interface AuditLogItem {
  id: string;
  dbId: number;
  userId?: number | string | null;
  leadId?: string | null;
  appId?: string | null;
  action: string;
  module: string;
  target: string;
  customerName?: string | null;
  mobileNumber?: string | null;
  detail: string;
  officer: string;
  role?: string;
  status: string;
  ip: string;
  time: string;
  timeAgo?: string;
  dateGroup?: string;
  dateKey?: string;
  rawTime?: string;
}

export interface AuditStats {
  today: number;
  yesterday: number;
  thisWeek: number;
  activeOfficersToday: number;
  total: number;
}

export interface AuditResponse {
  data: AuditLogItem[];
  actions: string[];
  officers?: string[];
  stats?: AuditStats;
  total: number;
  page: number;
  limit: number;
}

export const auditService = {
  async getLogs(
    page = 1,
    limit = 50,
    search = '',
    action = 'all',
    role = 'all',
    officer = 'all',
    timeframe = 'all',
    startDate = '',
    endDate = ''
  ): Promise<AuditResponse> {
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/audit`);
      url.searchParams.append('page', String(page));
      url.searchParams.append('limit', String(limit));
      if (search) url.searchParams.append('search', search);
      if (action !== 'all') url.searchParams.append('action', action);
      if (role !== 'all') url.searchParams.append('role', role);
      if (officer !== 'all') url.searchParams.append('officer', officer);
      if (timeframe !== 'all') url.searchParams.append('timeframe', timeframe);
      if (startDate) url.searchParams.append('startDate', startDate);
      if (endDate) url.searchParams.append('endDate', endDate);

      const res = await fetchWithAuth(url.toString());

      if (res.ok) {
        const result = await res.json();
        if (result.success) {
          return {
            data: result.data || [],
            actions: result.actions || [],
            officers: result.officers || [],
            stats: result.stats,
            total: result.total || 0,
            page: result.page || 1,
            limit: result.limit || 50
          };
        }
      }
      return { data: [], actions: [], total: 0, page: 1, limit: 50 };
    } catch (e) {
      console.warn('[auditService getLogs error]:', e);
      return { data: [], actions: [], total: 0, page: 1, limit: 50 };
    }
  }
};

export default auditService;
