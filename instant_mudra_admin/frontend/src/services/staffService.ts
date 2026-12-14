import { TeamMember } from '../types';
import { API_BASE_URL, getStoredToken } from './apiConfig';

const API_URL = API_BASE_URL;

export const staffService = {
  async getAllStaff(): Promise<(TeamMember & { panel: string })[]> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff`, {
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
      console.warn('[staffService getAllStaff error]:', e);
      return [];
    }
  },

  async updateStatus(panel: string, id: number | string, status: string): Promise<boolean> {
    const token = getStoredToken();
    try {
      const numericId = String(id).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/${panel}/${numericId || 1}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status })
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateStatus error]:', e);
      return false;
    }
  },

  async resetPassword(panel: string, id: number | string, credential?: string | { password?: string }): Promise<boolean> {
    const token = getStoredToken();
    try {
      const numericId = String(id).replace(/[^0-9]/g, '');
      const body = typeof credential === 'object'
        ? credential
        : { password: credential };

      const res = await fetch(`${API_URL}/staff/${panel}/${numericId || 1}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(body)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService resetPassword error]:', e);
      return false;
    }
  },

  async updateProfile(
    panel: string, 
    id: number | string, 
    profile: { 
      name: string; 
      email: string; 
      phone?: string; 
      role?: string; 
      branch_id?: number | string | null; 
      branch_manager_id?: number | string | null; 
      team_leader_id?: number | string | null; 
    }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const numericId = String(id).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/${panel}/${numericId || 1}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(profile)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateProfile error]:', e);
      return false;
    }
  },

  async reassignQueue(
    panel: string,
    fromOfficer: string | { id: string | number; name: string },
    toOfficer: string | { id: string | number; name: string },
    justification: string,
    caseId?: string | null
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/${panel}/reassign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ fromOfficer, toOfficer, justification, caseId })
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService reassignQueue error]:', e);
      return false;
    }
  },

  async createEmployee(employee: { 
    name: string; 
    email: string; 
    phone: string; 
    panel?: string; 
    role?: string;
    password?: string;
    branch_id?: number | null;
    team_leader_id?: number | null;
    branch_manager_id?: number | null;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(employee)
      });
      const data = await res.json();
      return {
        success: res.ok && data.success,
        message: data.message || (res.ok ? 'Employee created successfully' : 'Failed to create employee'),
        data: data.data
      };
    } catch (e: any) {
      console.warn('[staffService createEmployee error]:', e);
      return { success: false, message: e.message || 'Network error' };
    }
  },

  async bulkImportStaff(staffList: any[]): Promise<{
    success: boolean;
    message: string;
    data?: {
      total: number;
      created: number;
      updated: number;
      skipped: number;
      errors: string[];
      importedRecords: Array<{ id: number; name: string; email: string; role: string; action: string }>;
    };
  }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/bulk-import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-client-signature': 'FS-SEC-2026-LIVE-TOKEN-friendlysalary.in',
          'x-friendlysalary-client-key': 'FS-SEC-2026-LIVE-TOKEN-friendlysalary.in'
        },
        body: JSON.stringify({ staffList }),
      });
      return await res.json();
    } catch (e: any) {
      console.warn('[staffService bulkImportStaff error]:', e);
      return { success: false, message: e.message || 'Network error during bulk staff import' };
    }
  },

  async getPanelCases(panel: string): Promise<{ headers: string[]; rows: string[][] } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/${panel}/cases`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data && data.data.headers) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn(`[staffService getPanelCases error for ${panel}]:`, e);
      return null;
    }
  },

  async getPanelLogs(panel: string): Promise<{ id: string; detail: string; user: string; time: string }[]> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/${panel}/logs`, {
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
      console.warn(`[staffService getPanelLogs error for ${panel}]:`, e);
      return [];
    }
  },

  async getTelecallerCommandCenter(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/telecaller/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[staffService getTelecallerCommandCenter error]:', e);
      return null;
    }
  },

  async updateTelecallerLead(
    userId: number | string,
    payload: { stage?: string; telecallerId?: number | null; disposition?: string; remarks?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/telecaller/lead/${userId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateTelecallerLead error]:', e);
      return false;
    }
  },

  async autoDistributeTelecallerQueue(): Promise<{ success: boolean; message: string; distributedCount: number; assignments: any[] } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/telecaller/auto-distribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch (e) {
      console.warn('[staffService autoDistributeTelecallerQueue error]:', e);
      return null;
    }
  },

  async getTelecallerDistributionPolicy(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/telecaller/distribution-policy`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        return data.data || null;
      }
      return null;
    } catch (e) {
      console.warn('[staffService getTelecallerDistributionPolicy error]:', e);
      return null;
    }
  },

  async getFcuCommandCenter(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/fcu/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[staffService getFcuCommandCenter error]:', e);
      return null;
    }
  },

  async updateFcuCase(
    workflowId: number | string,
    payload: { stage?: string; caseStatus?: string; reviewedBy?: number | string | null; rejectionReason?: string; remarks?: string; notes?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/fcu/case/${workflowId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateFcuCase error]:', e);
      return false;
    }
  },

  async autoDistributeFcuQueue(): Promise<{ success: boolean; message: string; distributedCount: number } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/fcu/auto-distribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch (e) {
      console.warn('[staffService autoDistributeFcuQueue error]:', e);
      return null;
    }
  },

  async getFieldCommandCenter(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/field/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[staffService getFieldCommandCenter error]:', e);
      return null;
    }
  },

  async updateFieldReport(
    reportId: number | string,
    payload: { outcome?: string; fieldUserId?: number | null; rejectionReason?: string; remarks?: string; notes?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/field/report/${reportId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateFieldReport error]:', e);
      return false;
    }
  },

  async getCreditCommandCenter(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/credit/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[staffService getCreditCommandCenter error]:', e);
      return null;
    }
  },

  async updateCreditCase(
    workflowId: number | string,
    payload: { stage?: string; caseStatus?: string; creditManagerId?: number | null; rejectionReason?: string; remarks?: string; notes?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/credit/case/${workflowId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateCreditCase error]:', e);
      return false;
    }
  },

  async sendSanctionDirect(workflowId: number | string): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/credit/case/${workflowId}/send-sanction`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      return { success: res.ok && data.success, message: data.message || (res.ok ? 'Sanction sent successfully' : 'Failed to send sanction') };
    } catch (e: any) {
      console.warn('[staffService sendSanctionDirect error]:', e);
      return { success: false, message: e?.message || 'Error sending sanction' };
    }
  },

  async autoDistributeCreditQueue(): Promise<{ success: boolean; message: string; distributedCount: number; onlineCount?: number; pendingUnassigned?: number; assignments: any[] } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/credit/auto-distribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch (e) {
      console.warn('[staffService autoDistributeCreditQueue error]:', e);
      return null;
    }
  },

  async getCreditDistributionPolicy(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/credit/distribution-policy`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        return data.data || null;
      }
      return null;
    } catch (e) {
      console.warn('[staffService getCreditDistributionPolicy error]:', e);
      return null;
    }
  },

  
  async getSanctionCommandCenter(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/sanction/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[staffService getSanctionCommandCenter error]:', e);
      return null;
    }
  },

  async updateSanctionCase(
    workflowId: number | string,
    payload: { stage?: string; caseStatus?: string; creditManagerId?: number | null; rejectionReason?: string; remarks?: string; notes?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/sanction/case/${workflowId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateSanctionCase error]:', e);
      return false;
    }
  },

  async autoDistributeSanctionQueue(): Promise<{ success: boolean; message: string; distributedCount: number } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/sanction/auto-distribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch (e) {
      console.warn('[staffService autoDistributeSanctionQueue error]:', e);
      return null;
    }
  },

  async getAccountantCommandCenter(): Promise<any> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/accountant/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        return data.data || data;
      }
      return null;
    } catch (e) {
      console.warn('[staffService getAccountantCommandCenter error]:', e);
      return null;
    }
  },

  async updateAccountantCase(
    workflowId: number | string,
    payload: { stage?: string; caseStatus?: string; officerId?: number | null; rejectionReason?: string; remarks?: string; notes?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/accountant/case/${workflowId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService updateAccountantCase error]:', e);
      return false;
    }
  },

  async executeDisbursalDirect(
    workflowId: number | string,
    payload: { bankUtr: string; paymentMode?: string; remarks?: string }
  ): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/accountant/case/${workflowId}/disburse`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[staffService executeDisbursalDirect error]:', e);
      return false;
    }
  },

  async autoDistributeAccountantQueue(): Promise<{ success: boolean; message: string; distributedCount: number } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/accountant/auto-distribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });
      if (res.ok) {
        const data = await res.json();
        return data;
      }
      return null;
    } catch (e) {
      console.warn('[staffService autoDistributeAccountantQueue error]:', e);
      return null;
    }
  },

  async getCollectionCommandCenter(): Promise<{
    roster: any[];
    queue: any[];
    cases: any[];
    activityLogs: any[];
    summary: any;
  } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/collection/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          return data.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[staffService getCollectionCommandCenter error]:', e);
      return null;
    }
  },

  async recordCollectionAction(
    caseId: number | string,
    payload: {
      actionType: 'FOLLOW_UP_CALL' | 'PROMISE_TO_PAY' | 'RECORD_PAYMENT' | 'DEMAND_NOTICE_SENT' | 'WAIVEOFF_RECORDED' | 'UPDATE_STATUS';
      amount?: number;
      paymentMode?: string;
      referenceId?: string;
      nextFollowUpDate?: string | null;
      promiseDate?: string | null;
      status?: string;
      remarks?: string;
      adminName?: string;
    }
  ): Promise<{ success: boolean; message: string; data?: any }> {
    const token = getStoredToken();
    try {
      const numericId = String(caseId).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/collection/case/${numericId || caseId}/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return {
        success: res.ok && data.success !== false,
        message: data.message || (res.ok ? 'Action recorded successfully' : 'Failed to record action'),
        data
      };
    } catch (e: any) {
      console.warn('[staffService recordCollectionAction error]:', e);
      return {
        success: false,
        message: e?.message || 'Network error recording collection action'
      };
    }
  },

  async reassignCollectionCase(
    caseId: number | string,
    targetOfficerId: number | string,
    remarks?: string
  ): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const numericId = String(caseId).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/collection/case/${numericId || caseId}/reassign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ targetOfficerId, remarks })
      });
      const data = await res.json();
      return {
        success: res.ok && data.success !== false,
        message: data.message || (res.ok ? 'Case reassigned successfully' : 'Failed to reassign case')
      };
    } catch (e: any) {
      console.warn('[staffService reassignCollectionCase error]:', e);
      return {
        success: false,
        message: e?.message || 'Network error reassigning case'
      };
    }
  },

  async autoDistributeCollectionQueue(): Promise<{ success: boolean; message: string; distributedCount: number } | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/collection/auto-distribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        return await res.json();
      }
      return null;
    } catch (e) {
      console.warn('[staffService autoDistributeCollectionQueue error]:', e);
      return null;
    }
  },

  async getAllStaffOfficers(): Promise<{
    team_leaders: Array<{ id: number; name: string; phone?: string; status?: string; role?: string; email?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    telecallers: Array<{ id: number; name: string; phone?: string; status?: string; role?: string; email?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    fcu: Array<{ id: number; name: string; email?: string; status?: string; role?: string; phone?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    field: Array<{ id: number; name: string; empId?: string; status?: string; role?: string; phone?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    credit: Array<{ id: number; name: string; email?: string; mobile?: string; status?: string; role?: string; phone?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    sanction?: Array<{ id: number; name: string; email?: string; role?: string; phone?: string; status?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    accountant: Array<{ id: number; name: string; email?: string; role?: string; phone?: string; status?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    collection: Array<{ id: number; name: string; email?: string; role?: string; phone?: string; status?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
    branches: Array<{ id: number; name: string; code: string; city: string; state?: string; status?: string }>;
    all: Array<{ id: number; name: string; email?: string; phone?: string; role?: string; status?: string; branch_id?: number | null; branch_name?: string | null; branch_code?: string | null; branch_city?: string | null }>;
  }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/all-officers`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const json = await res.json();
        const data = json.data;
        if (data) {
          if (Array.isArray(data)) {
            const team_leaders: any[] = [];
            const telecallers: any[] = [];
            const fcu: any[] = [];
            const field: any[] = [];
            const credit: any[] = [];
            const sanction: any[] = [];
            const accountant: any[] = [];
            const collection: any[] = [];
            data.forEach((u: any) => {
              const r = String(u.role || '').toUpperCase();
              if (r === 'TEAM_LEADER' || r === 'TL' || r.includes('LEADER')) team_leaders.push(u);
              else if (r === 'TELECALLER' || r === 'CALLING' || r === 'RM') telecallers.push(u);
              else if (r === 'FCU' || r === 'DOCUMENT_CHECK') fcu.push(u);
              else if (r.includes('COLLECT')) collection.push(u);
              else if (r === 'FIELD' || r === 'FIELD_EXECUTIVE') field.push(u);
              else if (r === 'SANCTION' || r.includes('SANCTION')) sanction.push(u);
              else if (r === 'CREDIT' || r.includes('CREDIT') || r === 'UNDERWRITER') credit.push(u);
              else if (r === 'ACCOUNTANT' || r.includes('ACCOUNT') || r.includes('OPERATION') || r.includes('DISBURS') || r.includes('PAYOUT')) accountant.push(u);
              else telecallers.push(u);
            });
            return {
              team_leaders,
              telecallers,
              fcu,
              field: field.length ? field : data,
              credit,
              sanction,
              accountant,
              collection,
              branches: [],
              all: data
            };
          } else if (typeof data === 'object') {
            return {
              team_leaders: data.team_leaders || [],
              telecallers: data.telecallers || [],
              fcu: data.fcu || [],
              field: data.field || data.all || [],
              credit: data.credit || [],
              sanction: data.sanction || [],
              accountant: data.accountant || [],
              collection: data.collection || [],
              branches: data.branches || [],
              all: data.all || data.raw || []
            };
          }
        }
      }
      return { team_leaders: [], telecallers: [], fcu: [], field: [], credit: [], sanction: [], accountant: [], collection: [], branches: [], all: [] };
    } catch (e) {
      console.warn('[staffService getAllStaffOfficers error]:', e);
      return { team_leaders: [], telecallers: [], fcu: [], field: [], credit: [], sanction: [], accountant: [], collection: [], branches: [], all: [] };
    }
  },

  async executeLeadOmniAction(
    userId: number | string,
    payload: {
      actionType: 'MOVE_PANEL' | 'RESTORE_AND_ROUTE' | 'RESTORE' | 'REJECT_LEAD' | 'REASSIGN_OFFICER';
      targetPanel?: 'team_leader' | 'tl' | 'telecaller' | 'rm' | 'fcu' | 'field' | 'credit' | 'sanction' | 'accountant' | 'disbursal' | 'collection' | 'recovery' | 'rejected' | string;
      targetStage?: string;
      assignedStaffId?: number | string | null;
      rejectionReasons?: string[];
      fraudStatus?: 'NOT_FRAUD' | 'SUSPECTED_FRAUD' | 'REPORT_FRAUD';
      isPermanentBan?: boolean;
      canReapplyAfter?: string | null;
      leadNumber?: string;
      remarks?: string;
    }
  ): Promise<{ success: boolean; message: string; data?: any }> {
    const token = getStoredToken();
    try {
      const numericUserId = String(userId).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/leads/${numericUserId}/omni-action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      return {
        success: res.ok && data.success !== false,
        message: data.message || (res.ok ? 'Action completed successfully' : 'Failed to execute action'),
        data
      };
    } catch (e: any) {
      console.warn('[staffService executeLeadOmniAction error]:', e);
      return {
        success: false,
        message: e?.message || 'Network error executing omni action'
      };
    }
  },

  async deleteEmployee(panel: string, id: number | string): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const numericId = String(id).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/${panel}/${numericId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      return {
        success: res.ok && data.success !== false,
        message: data.message || (res.ok ? 'Employee deleted successfully' : 'Failed to delete employee')
      };
    } catch (e) {
      console.warn('[staffService deleteEmployee error]:', e);
      return {
        success: false,
        message: 'Network error deleting employee'
      };
    }
  }
};

export default staffService;
