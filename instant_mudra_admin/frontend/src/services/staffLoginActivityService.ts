import { API_STAFF_LOGINS_URL, fetchWithAuth, getStoredToken } from './apiConfig';

export interface StaffLoginRecord {
  id: number;
  user_id: number;
  staff_name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  role_display: string;
  branch_id: number | null;
  branch_name: string;
  ip_address: string;
  user_agent: string | null;
  device_type: string;
  browser: string;
  os: string;
  login_at: string;
  logout_at: string | null;
  last_seen_at: string;
  session_id: string | null;
  status: string;
  login_status: 'SUCCESS' | 'FAILED';
  failure_reason: string | null;
  live_presence: 'ONLINE' | 'OFFLINE' | 'LOGGED_OUT' | 'FAILED';
  seconds_since_last_seen: number;
}

export interface StaffLoginStats {
  totalLoginsToday: number;
  uniqueIpsToday: number;
  activeStaffToday: number;
  onlineNow: number;
  failedAttemptsToday: number;
}

export interface RoleBreakdownItem {
  role: string;
  role_display: string;
  total_count: number;
  online_count: number;
}

export interface StaffDropdownItem {
  id: number;
  name: string;
  email: string;
  role: string;
  roleDisplay: string;
  branchId: number | null;
  branchName: string;
}

export interface StaffLoginActivitiesResponse {
  records: StaffLoginRecord[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: StaffLoginStats;
  roleBreakdown: RoleBreakdownItem[];
}

export interface StaffLoginFilterParams {
  role?: string;
  staffId?: string | number;
  staffName?: string;
  branchId?: string | number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  quickDate?: string;
  status?: string;
  loginStatus?: string;
  page?: number;
  limit?: number;
}

export const staffLoginActivityService = {
  /**
   * Fetch paginated and filtered staff login audit activities
   */
  async getActivities(params: StaffLoginFilterParams = {}): Promise<StaffLoginActivitiesResponse | null> {
    try {
      const query = new URLSearchParams();
      if (params.role && params.role !== 'ALL') query.set('role', params.role);
      if (params.staffId && params.staffId !== 'ALL') query.set('staffId', String(params.staffId));
      if (params.staffName) query.set('staffName', params.staffName);
      if (params.branchId && params.branchId !== 'ALL') query.set('branchId', String(params.branchId));
      if (params.search) query.set('search', params.search);
      if (params.dateFrom) query.set('dateFrom', params.dateFrom);
      if (params.dateTo) query.set('dateTo', params.dateTo);
      if (params.quickDate) query.set('quickDate', params.quickDate);
      if (params.status && params.status !== 'ALL') query.set('status', params.status);
      if (params.loginStatus && params.loginStatus !== 'ALL') query.set('loginStatus', params.loginStatus);
      if (params.page) query.set('page', String(params.page));
      if (params.limit) query.set('limit', String(params.limit));

      const res = await fetchWithAuth(`${API_STAFF_LOGINS_URL}?${query.toString()}`);
      if (!res.ok) {
        throw new Error(`Failed to load login activities: ${res.statusText}`);
      }
      const json = await res.json();
      return json.data || null;
    } catch (err) {
      console.error('[staffLoginActivityService.getActivities Error]:', err);
      return null;
    }
  },

  /**
   * Fetch distinct staff list for dropdown filtering
   */
  async getStaffDropdown(): Promise<StaffDropdownItem[]> {
    try {
      const res = await fetchWithAuth(`${API_STAFF_LOGINS_URL}/staff-list`);
      if (!res.ok) return [];
      const json = await res.json();
      return json.data || [];
    } catch (err) {
      console.error('[staffLoginActivityService.getStaffDropdown Error]:', err);
      return [];
    }
  },

  /**
   * Build CSV export download link with current active filters
   */
  getExportCsvUrl(params: StaffLoginFilterParams = {}): string {
    const query = new URLSearchParams();
    if (params.role && params.role !== 'ALL') query.set('role', params.role);
    if (params.staffId && params.staffId !== 'ALL') query.set('staffId', String(params.staffId));
    if (params.staffName) query.set('staffName', params.staffName);
    if (params.branchId && params.branchId !== 'ALL') query.set('branchId', String(params.branchId));
    if (params.search) query.set('search', params.search);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);
    if (params.quickDate) query.set('quickDate', params.quickDate);
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    if (params.loginStatus && params.loginStatus !== 'ALL') query.set('loginStatus', params.loginStatus);

    const token = getStoredToken();
    if (token) query.set('token', token);

    return `${API_STAFF_LOGINS_URL}/export-csv?${query.toString()}`;
  },

  /**
   * Send heartbeat to keep status fresh
   */
  async sendHeartbeat(): Promise<void> {
    try {
      await fetchWithAuth(`${API_STAFF_LOGINS_URL}/heartbeat`, { method: 'POST' });
    } catch {
      // silent
    }
  }
};

export default staffLoginActivityService;
