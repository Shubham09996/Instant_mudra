import { API_BASE_URL, getStoredToken } from './apiConfig';
import { LiveTrackerData, LiveTrackerSummary } from '../types';
const API_URL = API_BASE_URL;

export interface CreditSlabInfo {
  micro: { label: string; count: number; amount: number };
  mid: { label: string; count: number; amount: number };
  high: { label: string; count: number; amount: number };
  totalSanctioned: number;
  avgTicket: number;
  totalCams: number;
  activeManagers: number;
}

export interface TimeframeMetric {
  totalLeads: number;
  totalDisbursed: number;
  totalPrincipal?: number;
  totalOutstanding?: number;
  totalRepayable: number;
  totalCollected: number;
  activeLoansCount: number;
}

export type TimeframeKey =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'total';

export interface DashboardData {
  currentMonth?: string;
  efficiency?: string;
  selectedTimeframe?: TimeframeKey | string;
  timeframeBreakdown?: Record<string, TimeframeMetric>;
  kpis: {
    totalCustomers: number;
    totalCustomersAllTime?: number;
    totalLeads?: number;
    totalApplications?: number;
    creditPending?: number;
    creditApprovedCount?: number;
    readyDisbursalCount?: number;
    readyDisbursalAmount?: number;
    totalSanctionedAmount?: number;
    avgSanctionedTicket?: number;
    creditSlabs?: CreditSlabInfo;
    totalLoans: number;
    totalDisbursed: number;
    totalPrincipal?: number;
    monthlyDisbursed?: number;
    totalOutstanding: number;
    totalRepayable?: number;
    totalOverdue: number;
    overdueAccountsCount: number;
    totalCollected: number;
    monthlyCollected?: number;
    npaAccountsCount: number;
    npaAtRiskAmount: number;
    fcuPending: number;
    fieldCases: number;
    telecallerCallsToday: number;
    dsaLeads: number;
    liveTrackerSummary?: LiveTrackerSummary;
    totalHolds?: number;
    dueFollowups?: number;
    totalDocsRequired?: number;
  };
  liveTrackerSummary?: LiveTrackerSummary;
  creditSlabs?: CreditSlabInfo;
  disbursementTrend: { m: string; v: number }[];
  collectionTrend: { m: string; tgt: number; col: number }[];
  portfolioMix: { name: string; value: number; color: string }[];
  funnel: { name: string; v: number }[];
  cibilDistribution?: { name: string; value: number; color: string }[];
  ticketSizeDistribution?: { name: string; count: number; amount: number; color: string }[];
  tatMetrics?: {
    avgLeadToDisbursalHours: number;
    avgFcuVerificationHours: number;
    avgCreditApprovalHours: number;
  };
  teamPanels: Record<
    string,
    {
      label: string;
      icon: string;
      count: number;
      stat: string;
      color: string;
    }
  >;
  liveActivity: {
    id: string;
    action: string;
    detail: string;
    user: string;
    time: string;
  }[];
}

export const dashboardService = {
  async getDashboardData(timeframe: string = 'today'): Promise<DashboardData | null> {
    const token = getStoredToken();

    try {
      const response = await fetch(`${API_URL}/dashboard?timeframe=${encodeURIComponent(timeframe)}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          return result.data;
        }
      }

      // Fallback to public endpoint
      const pubRes = await fetch(`${API_URL}/dashboard/public?timeframe=${encodeURIComponent(timeframe)}`);
      if (pubRes.ok) {
        const pubResult = await pubRes.json();
        if (pubResult.success && pubResult.data) {
          return pubResult.data;
        }
      }

      return null;
    } catch (error) {
      console.warn('[DashboardService Error]:', error);
      return null;
    }
  },

  async getDrilldownData(metric: string, timeframe: string = 'today'): Promise<any[]> {
    const token = getStoredToken();

    try {
      const response = await fetch(`${API_URL}/dashboard/drilldown?metric=${encodeURIComponent(metric)}&timeframe=${encodeURIComponent(timeframe)}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && Array.isArray(result.data)) {
          return result.data;
        }
      }
      return [];
    } catch (error) {
      console.warn('[DashboardService Drilldown Error]:', error);
      return [];
    }
  },

  async getLiveTrackerData(): Promise<LiveTrackerData | null> {
    const token = getStoredToken();

    try {
      const response = await fetch(`${API_URL}/dashboard/live-tracker`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          return result.data;
        }
      }
      return null;
    } catch (error) {
      console.warn('[DashboardService getLiveTrackerData Error]:', error);
      return null;
    }
  },

  async updateFollowupStatus(followupId: string, status: string = 'COMPLETED', note: string = ''): Promise<boolean> {
    const token = getStoredToken();

    try {
      const response = await fetch(`${API_URL}/dashboard/live-tracker/followup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ followupId, status, note })
      });

      return response.ok;
    } catch (error) {
      console.warn('[DashboardService updateFollowupStatus Error]:', error);
      return false;
    }
  },

  async updateHoldStatus(leadId: string | number, action: string = 'RELEASE_HOLD', remarks: string = ''): Promise<boolean> {
    const token = getStoredToken();

    try {
      const response = await fetch(`${API_URL}/dashboard/live-tracker/hold`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ leadId, action, remarks })
      });

      return response.ok;
    } catch (error) {
      console.warn('[DashboardService updateHoldStatus Error]:', error);
      return false;
    }
  },
};

export default dashboardService;

