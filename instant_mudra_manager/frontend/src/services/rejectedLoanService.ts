import { RejectedLoan, RejectedLoanStats } from '../types';
import { API_BASE_URL, fetchWithAuth } from './apiConfig';

const API_URL = API_BASE_URL;

export interface RejectedLoansResponse {
  stats: RejectedLoanStats;
  distinctEmployees: string[];
  data: RejectedLoan[];
  total: number;
  page: number;
  limit: number;
}

export const rejectedLoanService = {
  async getRejectedLoans({
    category = 'all',
    panel = 'all',
    employee = 'all',
    fraudStatus = 'all',
    search = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 100
  }: {
    category?: string;
    panel?: string;
    employee?: string;
    fraudStatus?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<RejectedLoansResponse> {
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/loans/rejected`);
      
      if (category && category !== 'all') url.searchParams.append('category', category);
      if (panel && panel !== 'all') url.searchParams.append('panel', panel);
      if (employee && employee !== 'all') url.searchParams.append('employee', employee);
      if (fraudStatus && fraudStatus !== 'all') url.searchParams.append('fraudStatus', fraudStatus);
      if (search) url.searchParams.append('search', search);
      if (startDate) url.searchParams.append('startDate', startDate);
      if (endDate) url.searchParams.append('endDate', endDate);
      url.searchParams.append('page', String(page));
      url.searchParams.append('limit', String(limit));

      const res = await fetchWithAuth(url.toString());

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          const rawStats = data.stats || {};
          const panelVal = Number(rawStats.panelCount ?? rawStats.officerCount ?? 0);
          const officerVal = Number(rawStats.officerCount ?? rawStats.panelCount ?? 0);
          return {
            stats: {
              total: Number(rawStats.total || 0),
              systemCount: Number(rawStats.systemCount || 0),
              panelCount: panelVal,
              officerCount: officerVal,
              fraudCount: Number(rawStats.fraudCount || 0),
              permanentBanCount: Number(rawStats.permanentBanCount || 0),
            },
            distinctEmployees: data.distinctEmployees || [],
            data: data.data || [],
            total: data.total || 0,
            page: data.page || 1,
            limit: data.limit || 50
          };
        }
      }
      return {
        stats: { total: 0, systemCount: 0, panelCount: 0, officerCount: 0, fraudCount: 0, permanentBanCount: 0 },
        distinctEmployees: [],
        data: [],
        total: 0,
        page: 1,
        limit: 50
      };
    } catch (e) {
      console.warn('[rejectedLoanService getRejectedLoans error]:', e);
      return {
        stats: { total: 0, systemCount: 0, panelCount: 0, officerCount: 0, fraudCount: 0, permanentBanCount: 0 },
        distinctEmployees: [],
        data: [],
        total: 0,
        page: 1,
        limit: 50
      };
    }
  },

  async getRejectedLoanById(id: string): Promise<any> {
    try {
      const res = await fetchWithAuth(`${API_URL}/loans/rejected/${id}`);
      if (res.ok) {
        const data = await res.json();
        return data.data;
      }
      return null;
    } catch (e) {
      console.warn('[rejectedLoanService getRejectedLoanById error]:', e);
      return null;
    }
  },

  async updateRejectedLoan(id: string, updates: { fraudStatus?: string; isPermanentBan?: boolean; canReapplyAfter?: string; remarks?: string }): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_URL}/loans/rejected/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });
      return res.ok;
    } catch (e) {
      console.warn('[rejectedLoanService updateRejectedLoan error]:', e);
      return false;
    }
  },

  async restoreRejectedLoan(
    id: string | number,
    payload: {
      targetPanel?: string;
      targetStage?: string;
      assignedStaffId?: number | string | null;
      remarks?: string;
    } = {}
  ): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetchWithAuth(`${API_URL}/loans/rejected/${id}/restore`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return {
        success: res.ok && data.success !== false,
        message: data.message || (res.ok ? 'Lead restored successfully' : 'Failed to restore lead')
      };
    } catch (e: any) {
      console.warn('[rejectedLoanService restoreRejectedLoan error]:', e);
      return { success: false, message: e?.message || 'Network error restoring lead' };
    }
  }
};

export default rejectedLoanService;
