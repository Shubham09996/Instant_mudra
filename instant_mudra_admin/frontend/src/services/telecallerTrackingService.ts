import { API_BASE_URL, getHeaders } from './apiConfig';

export interface LiveTelecaller {
  id: number;
  empId: string;
  name: string;
  email: string;
  phone: string;
  role?: string;
  branchName?: string;
  branchCode?: string | null;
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
  staffId?: number;
  empId: string;
  telecallerName: string;
  staffName?: string;
  telecallerEmail: string;
  staffEmail?: string;
  telecallerPhone: string;
  staffRole?: string;
  branchName?: string;
  branchCode?: string | null;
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
  staffId?: number | null;
  empId: string;
  telecallerName: string;
  staffName?: string;
  panelName?: string;
  actionType: string;
  leadId: number | null;
  leadNumber: string;
  description: string;
  ipAddress: string;
  actionTimeIst: string;
  dateKey?: string;
}

export interface DateActiveTelecaller {
  id: number;
  empId: string;
  name: string;
  email: string;
  phone: string;
  role?: string;
  branchName?: string;
  branchCode?: string | null;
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
  role?: string;
  branchName?: string;
  currentStatus: string;
}

export interface MonitoringDashboardData {
  dateKey: string;
  role?: string;
  summary: MonitoringSummary;
  liveTelecallers: LiveTelecaller[];
  dateActiveTelecallers: DateActiveTelecaller[];
  attendance: AttendanceSession[];
  activityLogs: ActivityLogItem[];
  telecallers: TelecallerOption[];
}

export const telecallerTrackingService = {
  /**
   * Fetch unified dashboard dataset for selected date, staff filter, and role
   */
  async getDashboardData(dateKey: string, telecallerId: string = 'all', role: string = 'all'): Promise<MonitoringDashboardData | null> {
    try {
      const url = `${API_BASE_URL}/telecaller-monitoring?date=${encodeURIComponent(dateKey)}&telecallerId=${encodeURIComponent(telecallerId)}&role=${encodeURIComponent(role)}`;
      const res = await fetch(url, {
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
   * Fetch Live Staff Monitor only (View 1)
   */
  async getLiveMonitor(role: string = 'all'): Promise<LiveTelecaller[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/telecaller-monitoring/live?role=${encodeURIComponent(role)}`, {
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
  async getAttendance(dateKey: string, telecallerId: string = 'all', role: string = 'all'): Promise<AttendanceSession[]> {
    try {
      const url = `${API_BASE_URL}/telecaller-monitoring/attendance?date=${encodeURIComponent(dateKey)}&telecallerId=${encodeURIComponent(telecallerId)}&role=${encodeURIComponent(role)}`;
      const res = await fetch(url, {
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
  async getActivityLogs(dateKey: string, telecallerId: string = 'all', limit: number = 200, role: string = 'all'): Promise<ActivityLogItem[]> {
    try {
      const url = `${API_BASE_URL}/telecaller-monitoring/activity?date=${encodeURIComponent(dateKey)}&telecallerId=${encodeURIComponent(telecallerId)}&limit=${limit}&role=${encodeURIComponent(role)}`;
      const res = await fetch(url, {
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
   * Send heartbeat to keep online status active in real-time
   */
  async sendHeartbeat(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/telecaller-monitoring/heartbeat`, {
        method: 'POST',
        headers: getHeaders()
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Reconcile stale sessions
   */
  async reconcile(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/telecaller-monitoring/reconcile`, {
        method: 'POST',
        headers: getHeaders()
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Force staff member OFFLINE (Admin Action)
   */
  async forceOffline(staffId: number | string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/telecaller-monitoring/force-offline/${staffId}`, {
        method: 'POST',
        headers: getHeaders()
      });
      return res.ok;
    } catch (err) {
      console.warn('[telecallerTrackingService forceOffline error]:', err);
      return false;
    }
  }
};

export default telecallerTrackingService;
