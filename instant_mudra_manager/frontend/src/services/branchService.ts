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
  manager_email?: string | null;
  manager_phone?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  total_staff: number;
  total_tls: number;
  today_leads: number;
  today_total_leads?: number;
  today_achieved_pct: number;
  all_time_leads: number;
  all_time_total_leads?: number;
  all_time_achieved_pct: number;
  active_open_leads: number;
  team_leaders?: any[];
  staff_members?: any[];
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
  team_member_count?: number;
  total_leads_routed?: number;
}

export interface BranchResponse {
  success: boolean;
  count: number;
  totalTargetPercentage?: number;
  isBalanced100?: boolean;
  data: Branch[];
}

export interface MyBranchResponse {
  success: boolean;
  hasSpecificBranch: boolean;
  branch?: Branch;
  summary?: any;
  branches?: Branch[];
  message?: string;
}

export const branchService = {
  async getMyBranch(): Promise<MyBranchResponse> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_BRANCHES_URL}/my-branch`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return { success: false, hasSpecificBranch: false, message: 'Failed to fetch branch details' };
    } catch (e: any) {
      console.warn('[branchService getMyBranch error]:', e);
      return { success: false, hasSpecificBranch: false, message: e.message || 'Network error' };
    }
  },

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
      return { success: false, count: 0, data: [] };
    } catch (e) {
      console.warn('[branchService getBranches error]:', e);
      return { success: false, count: 0, data: [] };
    }
  },

  async getBranchTLs(branchId?: number): Promise<{ success: boolean; data: BranchTL[] }> {
    const token = getStoredToken();
    try {
      const url = branchId ? `${API_BRANCHES_URL}/${branchId}/tls` : `${API_BRANCHES_URL}/tls`;
      const res = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return { success: false, data: [] };
    } catch (e) {
      console.warn('[branchService getBranchTLs error]:', e);
      return { success: false, data: [] };
    }
  }
};

export default branchService;

