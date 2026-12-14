import { API_BASE_URL, fetchWithAuth } from './apiConfig';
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

export interface BranchDistributionMetric {
  branchId?: number;
  branch_id?: number;
  branchName?: string;
  branch_name?: string;
  branchCode?: string;
  branch_code?: string;
  city?: string;
  state?: string;
  targetPercentage?: number;
  target_allocation_pct?: number;
  active_tls_count?: number;
  active_staff_count?: number;
  todayBranchLeads?: number;
  leads_today_count?: number;
  todayTotalLeads?: number;
  leads_total_today_all_branches?: number;
  todayAchievedPercentage?: number;
  achieved_allocation_pct?: number;
  isAutoEnabled?: boolean;
}

export interface DashboardData {
  currentMonth?: string;
  efficiency?: string;
  selectedTimeframe?: TimeframeKey | string;
  timeframeBreakdown?: Record<string, TimeframeMetric>;
  branchDistribution?: BranchDistributionMetric;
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
  };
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
    try {
      const response = await fetchWithAuth(`${API_URL}/dashboard?timeframe=${encodeURIComponent(timeframe)}`);

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          return result.data;
        }
      }

      return null;
    } catch (error) {
      console.warn('[DashboardService Error]:', error);
      return null;
    }
  },

  async getDrilldownData(metric: string, timeframe: string = 'today'): Promise<any[]> {
    try {
      const response = await fetchWithAuth(`${API_URL}/dashboard/drilldown?metric=${encodeURIComponent(metric)}&timeframe=${encodeURIComponent(timeframe)}`);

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
};

export default dashboardService;

