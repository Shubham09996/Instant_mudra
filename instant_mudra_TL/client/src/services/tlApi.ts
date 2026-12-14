import axios from 'axios';
import {
  TlOverviewData,
  StaffMember,
  AttendanceRecord,
  LeadsPaginationResponse,
  LeaderboardItem,
  AuditLogItem,
  UnderwritingMonitoringData,
  CreditMonitoringData,
  CollectionMonitoringData,
  AccountsMonitoringData,
  OnboardingPendingResponse,
  TlTelecallerItem,
  ComprehensiveLeadDetail
} from '../types/tl';

const getApiBase = () => {
  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return '';
    }
    return 'https://instant-mudra-5.onrender.com';
  }
  return 'https://instant-mudra-5.onrender.com';
};

export const API_BASE = getApiBase();

const api = axios.create({
  baseURL: `${API_BASE}/api/v1/tl`,
  headers: {
    'Content-Type': 'application/json',
    'x-client-signature': 'FS-SEC-2026-LIVE-TOKEN-friendlysalary.in',
    'x-friendlysalary-client-key': 'FS-SEC-2026-LIVE-TOKEN-friendlysalary.in'
  },
  withCredentials: false,
});

export function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1]));
    if (!payload.exp) return true;
    return payload.exp * 1000 > Date.now() + 10000;
  } catch {
    return false;
  }
}

// Inject JWT Bearer token into requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('tl_token');
  if (token && isTokenValid(token)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor to handle session expiration
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('tl_token');
      localStorage.removeItem('tl_user');
      window.dispatchEvent(new Event('tl_auth_invalid'));
    }
    return Promise.reject(error);
  }
);

export const tlApi = {
  // Authentication
  login: async (email: string, password: string, otp?: string): Promise<any> => {
    const res = await api.post('/auth/login', { email, password, otp });
    if (res.data?.token) {
      localStorage.setItem('tl_token', res.data.token);
      localStorage.setItem('tl_user', JSON.stringify(res.data.user));
    }
    return res.data;
  },

  resendOtp: async (email: string): Promise<any> => {
    const res = await api.post('/auth/resend-otp', { email });
    return res.data;
  },

  getMe: async (): Promise<any> => {
    const res = await api.get('/auth/me');
    return res.data.user;
  },

  logout: async (): Promise<void> => {
    try {
      await api.post('/auth/logout');
    } catch (_) {}
    localStorage.removeItem('tl_token');
    localStorage.removeItem('tl_user');
  },

  // Overview Dashboard
  getOverview: async (startDate?: string, endDate?: string): Promise<TlOverviewData> => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const res = await api.get(`/overview?${params.toString()}`);
    return res.data.data;
  },

  // Multi-Department Staff Matrix
  getStaffMatrix: async (params?: {
    department?: string;
    search?: string;
    period?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<StaffMember[]> => {
    const q = new URLSearchParams();
    if (params?.department) q.append('department', params.department);
    if (params?.search) q.append('search', params.search);
    if (params?.period) q.append('period', params.period);
    if (params?.startDate) q.append('startDate', params.startDate);
    if (params?.endDate) q.append('endDate', params.endDate);
    const res = await api.get(`/staff-matrix?${q.toString()}`);
    const staff = res.data.data?.staff || [];
    (staff as any).funnelSummary = res.data.data?.funnelSummary;
    (staff as any).fullData = res.data.data;
    return staff;
  },

  // Backward compatibility alias
  getTelecallersPerformance: async (startDate?: string, endDate?: string, telecallerId?: number): Promise<any> => {
    const res = await api.get('/staff-matrix');
    return res.data.data?.staff || [];
  },

  // Calling Team Monitoring
  getCallingMonitoring: async (): Promise<any> => {
    const res = await api.get('/calling-monitoring');
    return res.data.data;
  },

  // Credit Underwriting Document Verification Monitoring
  getUnderwritingMonitoring: async (): Promise<UnderwritingMonitoringData> => {
    const res = await api.get('/underwriting-monitoring');
    return res.data.data;
  },
  getFcuMonitoring: async (): Promise<UnderwritingMonitoringData> => {
    const res = await api.get('/underwriting-monitoring');
    return res.data.data;
  },

  // Credit Underwriting Monitoring
  getCreditMonitoring: async (): Promise<CreditMonitoringData> => {
    const res = await api.get('/credit-monitoring');
    return res.data.data;
  },

  // Collection Monitoring
  getCollectionMonitoring: async (): Promise<CollectionMonitoringData> => {
    const res = await api.get('/collection-monitoring');
    return res.data.data;
  },

  // Accounts Monitoring
  getAccountsMonitoring: async (): Promise<AccountsMonitoringData> => {
    const res = await api.get('/accounts-monitoring');
    return res.data.data;
  },

  // Attendance Register & Activity Tracker
  getAttendance: async (date?: string): Promise<{ date: string; totalStaff: number; records: AttendanceRecord[] }> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    const res = await api.get(`/attendance?${params.toString()}`);
    return res.data.data;
  },

  getAttendanceExportUrl: (date?: string): string => {
    const token = localStorage.getItem('tl_token');
    return `${API_BASE}/api/v1/tl/attendance/export?token=${token || ''}${date ? `&date=${date}` : ''}`;
  },

  getInactivityWatchdog: async (): Promise<any> => {
    const res = await api.get('/watchdog');
    return res.data.data;
  },

  // Lead Allocation Desk
  getLeads: async (params?: {
    page?: number;
    limit?: number;
    stage?: string;
    category?: string;
    search?: string;
    telecallerId?: string;
    assignedTo?: string;
    priority?: string;
    stagnantOnly?: boolean;
    leadType?: string;
    dsaAgent?: string;
    startDate?: string;
    endDate?: string;
    panel?: string;
  }): Promise<LeadsPaginationResponse> => {
    const q = new URLSearchParams();
    if (params?.page) q.append('page', String(params.page));
    if (params?.limit) q.append('limit', String(params.limit));
    if (params?.stage) q.append('stage', params.stage);
    if (params?.category) q.append('category', params.category);
    if (params?.panel) q.append('panel', params.panel);
    if (params?.search) q.append('search', params.search);
    if (params?.telecallerId) q.append('telecallerId', params.telecallerId);
    if (params?.assignedTo) q.append('assignedTo', params.assignedTo);
    if (params?.priority) q.append('priority', params.priority);
    if (params?.stagnantOnly) q.append('stagnantOnly', 'true');
    if (params?.leadType) q.append('leadType', params.leadType);
    if (params?.dsaAgent) q.append('dsaAgent', params.dsaAgent);
    if (params?.startDate) q.append('startDate', params.startDate);
    if (params?.endDate) q.append('endDate', params.endDate);
    const res = await api.get(`/leads?${q.toString()}`);
    return res.data.data;
  },

  reassignLeads: async (payload: {
    leadIds?: number[];
    leadUserIds?: number[];
    targetStaffId?: number;
    targetTelecallerId?: number;
    reason?: string;
  }): Promise<any> => {
    const res = await api.post('/leads/reassign', payload);
    return res.data;
  },

  rejectLead: async (leadId: number | string, payload: {
    rejectionType: 'COOL_OFF_45' | 'PERMANENT';
    reason: string;
    remarks?: string;
  }): Promise<any> => {
    const res = await api.post(`/leads/${leadId}/reject`, payload);
    return res.data;
  },

  getTelecallerCaseload: async (params?: { onlineOnly?: boolean; forReassignment?: boolean }): Promise<any> => {
    const q = new URLSearchParams();
    if (params?.onlineOnly) q.append('onlineOnly', 'true');
    if (params?.forReassignment) q.append('forReassignment', 'true');
    const queryString = q.toString() ? `?${q.toString()}` : '';
    const res = await api.get(`/telecallers/caseload${queryString}`);
    return res.data.data;
  },

  // Quota & Department-Wise Leaderboard
  getLeaderboard: async (params?: { department?: string; period?: string }): Promise<any> => {
    const q = new URLSearchParams();
    if (params?.department) q.append('department', params.department);
    if (params?.period) q.append('period', params.period);
    const res = await api.get(`/leaderboard?${q.toString()}`);
    return res.data.data;
  },

  getYesterdayCohort: async (): Promise<any> => {
    const res = await api.get('/yesterday-cohort-analysis');
    return res.data.data;
  },

  getDsaAnalytics: async (): Promise<any> => {
    const res = await api.get('/dsa-analytics');
    return res.data.data;
  },

  // Audit Logs
  getAuditTrail: async (page = 1, limit = 30): Promise<{ logs: AuditLogItem[]; pagination: any }> => {
    const res = await api.get(`/reassignments/audit?page=${page}&limit=${limit}`);
    return res.data.data;
  },

  // Onboarding Pending & Incomplete Desk
  getOnboardingPendingLeads: async (params?: {
    page?: number;
    limit?: number;
    step?: number | string;
    assignedStatus?: 'ALL' | 'UNASSIGNED' | 'ASSIGNED';
    telecallerId?: string | number;
    search?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<OnboardingPendingResponse> => {
    const q = new URLSearchParams();
    if (params?.page) q.append('page', String(params.page));
    if (params?.limit) q.append('limit', String(params.limit));
    if (params?.step && params.step !== 'ALL') q.append('step', String(params.step));
    if (params?.assignedStatus && params.assignedStatus !== 'ALL') q.append('assignedStatus', params.assignedStatus);
    if (params?.telecallerId && params.telecallerId !== 'ALL') q.append('telecallerId', String(params.telecallerId));
    if (params?.search) q.append('search', params.search);
    if (params?.startDate) q.append('startDate', params.startDate);
    if (params?.endDate) q.append('endDate', params.endDate);
    const res = await api.get(`/onboarding-pending/leads?${q.toString()}`);
    return res.data.data;
  },

  getTlTelecallers: async (params?: { onlineOnly?: boolean; forReassignment?: boolean }): Promise<TlTelecallerItem[]> => {
    const q = new URLSearchParams();
    if (params?.onlineOnly) q.append('onlineOnly', 'true');
    if (params?.forReassignment) q.append('forReassignment', 'true');
    const queryString = q.toString() ? `?${q.toString()}` : '';
    const res = await api.get(`/onboarding-pending/telecallers${queryString}`);
    return res.data.data || [];
  },

  assignOnboardingPendingLeads: async (payload: {
    leadIds: number[];
    targetTelecallerId: number;
    notes?: string;
  }): Promise<any> => {
    const res = await api.post('/onboarding-pending/assign', payload);
    return res.data;
  },

  getOnboardingLeadDetails: async (id: number): Promise<any> => {
    const res = await api.get(`/onboarding-pending/leads/${id}`);
    return res.data.data;
  },

  getLeadComprehensiveDetails: async (id: number | string): Promise<ComprehensiveLeadDetail> => {
    const res = await api.get(`/leads/${id}/details`);
    return res.data.data;
  },

  reverseGeocode: async (lat: number, lon: number, leadId?: number | string): Promise<any> => {
    const res = await api.post('/lead/reverse-geocode', { lat, lon, leadId, lead_id: leadId });
    return res.data;
  },

  ipGeolocation: async (payload: { ip?: string; leadId?: number | string; userId?: number | string }): Promise<any> => {
    const res = await api.post('/lead/ip-geolocation', payload);
    return res.data;
  },

  domainAge: async (domain: string): Promise<any> => {
    const res = await api.post('/lead/domain-age', { domain });
    return res.data;
  },

  // --------------------------------------------------------------------------
  // Staff Break System (Ticket Logging & Live Telemetry)
  // --------------------------------------------------------------------------
  getBreakStatus: async (): Promise<any> => {
    const res = await api.get('/break/status');
    return res.data;
  },

  startBreak: async (payload: { break_type: string; reason?: string }): Promise<any> => {
    const res = await api.post('/break/start', payload);
    return res.data;
  },

  endBreak: async (): Promise<any> => {
    const res = await api.post('/break/end', {});
    return res.data;
  },

  getBreakHistory: async (): Promise<any> => {
    const res = await api.get('/break/history');
    return res.data;
  },

  getStaffActiveBreaks: async (): Promise<any> => {
    const res = await api.get('/break/staff-active');
    return res.data;
  },

  // Real-Time SSE Stream URL
  getStreamUrl: (): string => {
    const token = localStorage.getItem('tl_token') || '';
    return `${API_BASE}/api/v1/tl/stream?token=${encodeURIComponent(token)}`;
  }
};

export default api;
