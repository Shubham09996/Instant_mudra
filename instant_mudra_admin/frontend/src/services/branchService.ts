import { API_BRANCHES_URL, getStoredToken } from './apiConfig';

export interface Branch {
  id: number;
  name: string;
  code: string;
  city: string;
  state: string;
  address?: string;
  phone?: string;
  email?: string;
  lead_percentage: number;
  auto_distribution_enabled: number | boolean;
  manager_id?: number | null;
  manager_name?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  total_staff: number;
  total_tls: number;
  today_leads: number;
  today_achieved_pct: number;
  all_time_leads: number;
  all_time_achieved_pct: number;
  active_open_leads: number;
  created_at?: string;
  updated_at?: string;
}

export interface BranchTL {
  id: number;
  name: string;
  role: string;
  email: string;
  phone: string;
  branch_id: number;
  branch_name: string;
}

export interface BranchResponse {
  success: boolean;
  count: number;
  totalTargetPercentage: number;
  isBalanced100: boolean;
  data: Branch[];
}

export const branchService = {
  async getBranches(): Promise<BranchResponse> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return { success: false, count: 0, totalTargetPercentage: 0, isBalanced100: false, data: [] };
    } catch (e) {
      console.warn('[branchService getBranches error]:', e);
      return { success: false, count: 0, totalTargetPercentage: 0, isBalanced100: false, data: [] };
    }
  },

  async updatePercentages(allocations: Array<{ id?: number; branch_id?: number; lead_percentage?: number; percentage?: number }>): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}/percentages`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ allocations })
      });
      const data = await res.json();
      return { success: res.ok && data.success, message: data.message || 'Updated percentages' };
    } catch (e: any) {
      console.warn('[branchService updatePercentages error]:', e);
      return { success: false, message: e.message || 'Network error' };
    }
  },

  async createBranch(branchData: {
    name: string;
    code: string;
    city: string;
    state?: string;
    address?: string;
    phone?: string;
    email?: string;
    lead_percentage?: number;
    manager_id?: number | null;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(branchData)
      });
      const data = await res.json();
      return { success: res.ok && data.success, message: data.message || 'Created branch', data: data.data };
    } catch (e: any) {
      console.warn('[branchService createBranch error]:', e);
      return { success: false, message: e.message || 'Failed to create branch' };
    }
  },

  async updateBranch(id: number, branchData: Partial<Branch>): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(branchData)
      });
      const data = await res.json();
      return { success: res.ok && data.success, message: data.message || 'Updated branch' };
    } catch (e: any) {
      console.warn('[branchService updateBranch error]:', e);
      return { success: false, message: e.message || 'Failed to update branch' };
    }
  },

  async toggleBranch(id: number, options: { auto_distribution_enabled?: boolean; status?: string }): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}/${id}/toggle`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(options)
      });
      return res.ok;
    } catch (e) {
      console.warn('[branchService toggleBranch error]:', e);
      return false;
    }
  },

  async deleteBranch(id: number): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      return { success: res.ok && data.success, message: data.message || 'Deleted branch' };
    } catch (e: any) {
      console.warn('[branchService deleteBranch error]:', e);
      return { success: false, message: e.message || 'Failed to delete branch' };
    }
  },

  async getBranchTLs(branchId?: number | string): Promise<BranchTL[]> {
    const token = getStoredToken();
    try {
      const url = branchId 
        ? `${API_BRANCHES_URL}/${branchId}/tls` 
        : `${API_BRANCHES_URL}/tls`;
      const res = await fetch(url, {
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
      console.warn('[branchService getBranchTLs error]:', e);
      return [];
    }
  },

  async distributeNow(limit = 100): Promise<{ success: boolean; message: string; distributed: number }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}/distribute-now`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ limit })
      });
      const data = await res.json();
      return {
        success: res.ok && data.success,
        message: data.message || 'Lead distribution completed',
        distributed: data.distributed || 0
      };
    } catch (e: any) {
      console.warn('[branchService distributeNow error]:', e);
      return { success: false, message: e.message || 'Distribution failed', distributed: 0 };
    }
  }
};

export default branchService;

