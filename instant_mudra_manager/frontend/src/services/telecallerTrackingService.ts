import { API_BASE_URL, getHeaders, fetchWithAuth } from './apiConfig';

export interface LiveTelecaller {
  id: number;
  empId: string;
  name: string;
  email: string;
  phone: string;
  currentStatus: 'ONLINE' | 'IDLE' | 'OFFLINE' | string;
  lastLoginIst: string;
  lastLogoutIst: string;
  lastActiveIst: string;
  currentSessionActiveMins: number;
  currentSessionIdleMins: number;
  ipAddress: string;
  deviceInfo: string;
  currentSessionId: string | null;
}

export interface AttendanceSession {
  id: number;
  sessionId: string;
  telecallerId: number;
  empId: string;
  telecallerName: string;
  telecallerEmail: string;
  telecallerPhone: string;
  dateKey: string;
  loginTimeIst: string;
  logoutTimeIst: string;
  logoutReason: string;
  activeDurationMinutes: number;
  idleDurationMinutes: number;
  totalSessionMinutes: number;
  ipAddress: string;
  deviceInfo: string;
}

export interface ActivityLogItem {
  id: number;
  logCode: string;
  telecallerId: number | null;
  empId: string;
  telecallerName: string;
  actionType: string;
  leadId: number | null;
  leadNumber: string;
  description: string;
  ipAddress: string;
  actionTimeIst: string;
  dateKey: string;
}

export interface DateActiveTelecaller {
  id: number;
  empId: string;
  name: string;
  email: string;
  phone: string;
  currentStatus: 'ONLINE' | 'IDLE' | 'OFFLINE' | string;
  accountStatus: string;
  wasActiveOnDate: boolean;
  sessionsCountToday: number;
  totalActiveMinutesToday: number;
  totalIdleMinutesToday: number;
  totalMinutesToday: number;
  activeHoursFormatted: string;
  firstLoginIst: string;
  lastActiveIst: string;
  hasOpenSession: boolean;
}

export interface MonitoringSummary {
  dateKey: string;
  totalTeam: number;
  onlineCount: number;
  idleCount: number;
  offlineCount: number;
  activeTodayCount: number;
  activeTodayRatio: string;
  activeTodayPercentage: number;
  totalSessions: number;
  openSessions: number;
  totalActiveMinutes: number;
  totalIdleMinutes: number;
  totalWorkingHours: number;
  totalWorkingHoursFormatted: string;
  autoLogoutsCount: number;
  totalLogs: number;
}

export interface TelecallerOption {
  id: number;
  empId: string;
  name: string;
  email: string;
  phone: string;
  currentStatus: string;
}

export interface MonitoringDashboardData {
  dateKey: string;
  summary: MonitoringSummary;
  liveTelecallers: LiveTelecaller[];
  dateActiveTelecallers: DateActiveTelecaller[];
  attendance: AttendanceSession[];
  activityLogs: ActivityLogItem[];
  telecallers: TelecallerOption[];
}

export const telecallerTrackingService = {
  /**
   * Fetch unified dashboard dataset for selected date & telecaller filter
   */
  async getDashboardData(dateKey: string, telecallerId: string = 'all'): Promise<MonitoringDashboardData | null> {
    try {
      const url = `${API_BASE_URL}/telecaller-monitoring?date=${encodeURIComponent(dateKey)}&telecallerId=${encodeURIComponent(telecallerId)}`;
      const res = await fetchWithAuth(url, {
        headers: getHeaders()
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          return json.data;
        }
      }
      return null;
    } catch (err) {
      console.warn('[telecallerTrackingService getDashboardData error]:', err);
      return null;
    }
  },

  /**
   * Fetch Live Telecallers Monitor only (View 1)
   */
  async getLiveMonitor(): Promise<LiveTelecaller[]> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/telecaller-monitoring/live`, {
        headers: getHeaders()
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          return json.data;
        }
      }
      return [];
    } catch (err) {
      console.warn('[telecallerTrackingService getLiveMonitor error]:', err);
      return [];
    }
  },

  /**
   * Fetch Attendance Report (View 2)
   */
  async getAttendance(dateKey: string, telecallerId: string = 'all'): Promise<AttendanceSession[]> {
    try {
      const url = `${API_BASE_URL}/telecaller-monitoring/attendance?date=${encodeURIComponent(dateKey)}&telecallerId=${encodeURIComponent(telecallerId)}`;
      const res = await fetchWithAuth(url, {
        headers: getHeaders()
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          return json.data;
        }
      }
      return [];
    } catch (err) {
      console.warn('[telecallerTrackingService getAttendance error]:', err);
      return [];
    }
  },

  /**
   * Fetch Activity Trail (View 3)
   */
  async getActivityLogs(dateKey: string, telecallerId: string = 'all', limit: number = 200): Promise<ActivityLogItem[]> {
    try {
      const url = `${API_BASE_URL}/telecaller-monitoring/activity?date=${encodeURIComponent(dateKey)}&telecallerId=${encodeURIComponent(telecallerId)}&limit=${limit}`;
      const res = await fetchWithAuth(url, {
        headers: getHeaders()
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          return json.data;
        }
      }
      return [];
    } catch (err) {
      console.warn('[telecallerTrackingService getActivityLogs error]:', err);
      return [];
    }
  },

  /**
   * Force Telecaller Offline (Admin Action)
   */
  async forceOffline(telecallerId: number | string): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/telecaller-monitoring/force-offline/${telecallerId}`, {
        method: "POST",
        headers: getHeaders()
      });
      return res.ok;
    } catch (err) {
      console.warn('[telecallerTrackingService forceOffline error]:', err);
      return false;
    }
  },

  /**
   * Reconcile Stale Sessions
   */
  async reconcile(): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/telecaller-monitoring/reconcile`, {
        method: "POST",
        headers: getHeaders()
      });
      return res.ok;
    } catch (err) {
      console.warn('[telecallerTrackingService reconcile error]:', err);
      return false;
    }
  }
};

export default telecallerTrackingService;
