import { Loan, ClosedLoan, ReloanItem, ReloanStats } from '../types';
import { API_BASE_URL, getStoredToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface ReloansResponse {
  data: ReloanItem[];
  stats?: ReloanStats;
  total: number;
}

export const loanService = {
  async getLoans(
    status = 'all',
    search = '',
    timeframe: string = 'all',
    startDate: string = '',
    endDate: string = ''
  ): Promise<Loan[]> {
    const token = getStoredToken();
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/loans`);
      if (status !== 'all') url.searchParams.append('status', status);
      if (search) url.searchParams.append('search', search);
      if (timeframe && timeframe !== 'custom') url.searchParams.append('timeframe', timeframe);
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
          return data.data;
        }
      }
      return [];
    } catch (e) {
      console.warn('[loanService getLoans error]:', e);
      return [];
    }
  },

  async getClosedLoans(
    closureType = 'all',
    search = '',
    timeframe: string = 'all',
    startDate: string = '',
    endDate: string = ''
  ): Promise<ClosedLoan[]> {
    const token = getStoredToken();
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/loans/closed`);
      if (closureType !== 'all') url.searchParams.append('closureType', closureType);
      if (search) url.searchParams.append('search', search);
      if (timeframe && timeframe !== 'custom') url.searchParams.append('timeframe', timeframe);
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
          return data.data;
        }
      }
      return [];
    } catch (e) {
      console.warn('[loanService getClosedLoans error]:', e);
      return [];
    }
  },

  async getReloans(
    cycle = 'all',
    status = 'all',
    search = '',
    timeframe: string = 'all',
    startDate: string = '',
    endDate: string = ''
  ): Promise<ReloansResponse> {
    const token = getStoredToken();
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/loans/reloans`);
      if (cycle !== 'all') url.searchParams.append('cycle', cycle);
      if (status !== 'all') url.searchParams.append('status', status);
      if (search) url.searchParams.append('search', search);
      if (timeframe && timeframe !== 'custom') url.searchParams.append('timeframe', timeframe);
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
            total: data.total || data.data.length
          };
        }
      }
      return { data: [], total: 0 };
    } catch (e) {
      console.warn('[loanService getReloans error]:', e);
      return { data: [], total: 0 };
    }
  },

  async closeLoan(
    id: string,
    data: { closureType?: string; settleAmount?: number; remarks?: string }
  ): Promise<{ success: boolean; message?: string; nocNumber?: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/loans/${id}/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(data)
      });
      return await res.json();
    } catch (e) {
      console.warn('[loanService closeLoan error]:', e);
      return { success: false, message: 'Failed to close loan' };
    }
  },

  async updateLoanAudit(id: string, field: string, newVal: string, reason: string): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/loans/${id}/audit`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ field, newVal, reason })
      });
      return res.ok;
    } catch (e) {
      console.warn('[loanService updateLoanAudit error]:', e);
      return false;
    }
  }
};

export default loanService;
