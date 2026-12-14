import { API_BASE_URL, getStoredToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface AuditStats {
  today: number;
  yesterday: number;
  thisWeek: number;
  activeOfficersToday: number;
  total: number;
}

export interface AuditLogItem {
  id: number | string;
  userId?: number;
  leadId?: number | string;
  customerName?: string;
  mobileNumber?: string;
  leadNumber?: string;
  action: string;
  status: string;
  details?: string;
  detail?: string;
  target?: string;
  module?: string;
  officer?: string;
  officerName?: string;
  role?: string;
  ip?: string;
  time: string;
  timeAgo?: string;
  dateGroup?: string;
  rawTime?: string;
}

export interface AuditResponse {
  data: AuditLogItem[];
  stats?: AuditStats;
  actions?: string[];
  officers?: string[];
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
    const token = getStoredToken();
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

      const res = await fetch(url.toString(), {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          return {
            data: data.data,
            stats: data.stats,
            total: data.total || data.data.length,
            page: data.page || page,
            limit: data.limit || limit
          };
        }
      }
      return { data: [], total: 0, page, limit };
    } catch (e) {
      console.warn('[auditService getLogs error]:', e);
      return { data: [], total: 0, page, limit };
    }
  }
};

export default auditService;
