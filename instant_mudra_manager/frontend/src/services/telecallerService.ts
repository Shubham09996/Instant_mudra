import { API_BASE_URL, fetchWithAuth, getAuthToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface TelecallerLeadItem {
  id: string;
  workflowId: number | string;
  dbId: number | string;
  userId: number | string;
  leadId: number | string;
  leadNumber: string;
  appNumber: string;
  applicationNumber?: string;
  name: string;
  customerName: string;
  mobile: string;
  phone: string;
  email?: string;
  city: string;
  pan: string;
  panVerified?: boolean;
  aadhaar: string;
  aadhaarVerified?: boolean;
  salary: number;
  monthlyIncome: number;
  employer: string;
  companyName?: string;
  loanAmount: number;
  requestedAmount: number;
  approvedAmount: number;
  purpose?: string;
  stage: string;
  rawStatus: string;
  status: string;
  telecallerId: number | string | null;
  telecallerName: string;
  assignedTo: string;
  lastRemarks: string;
  lastActivity: string;
  source?: string;
  branchId?: number;
  branchName?: string;
  branchCode?: string;
  createdAt: string;
  created_at: string;
}

export interface TelecallerOfficer {
  id: string;
  dbId: number | string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  presenceStatus?: "ONLINE" | "OFFLINE" | "IDLE";
  assigned: number;
  connected?: number;
  qualified?: number;
  rejected?: number;
  closed?: number;
  perf?: number;
  lastActive?: string;
  joined?: string;
  created_at?: string;
}

export interface TelecallerKPIs {
  totalLeads: number;
  freshQueue: number;
  inProgress: number;
  followUp: number;
  docsPending: number;
  sentToFcu: number;
  sentToCredit: number;
  rejected: number;
  activeCallers: number;
  onlineCallers: number;
}

export interface TelecallerCommandCenterData {
  roster: TelecallerOfficer[];
  queue: TelecallerLeadItem[];
  cases?: TelecallerLeadItem[];
  activityLogs: any[];
  summary: {
    totalCases?: number;
    pendingCases?: number;
    currentlyInQueue?: number;
    activeCallers?: number;
    onlineCount?: number;
    unassignedCount?: number;
    connectedCount?: number;
    qualifiedCount?: number;
    rejectedCount?: number;
  };
}

export const telecallerService = {
  async getCommandCenter(): Promise<TelecallerCommandCenterData | null> {
    const token = getAuthToken();
    try {
      const res = await fetchWithAuth(`${API_URL}/staff/telecaller/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const d = json.data;
          const leads = d.queue || d.cases || [];
          return {
            roster: d.roster || [],
            queue: leads,
            cases: leads,
            activityLogs: d.activityLogs || d.activity || [],
            summary: d.summary || {}
          };
        }
      }
      return null;
    } catch (e) {
      console.warn('[telecallerService getCommandCenter error]:', e);
      return null;
    }
  },

  async updateLead(
    leadId: number | string,
    payload: {
      stage?: string;
      telecallerId?: number | string | null;
      disposition?: string;
      remarks?: string;
    }
  ): Promise<boolean> {
    const token = getAuthToken();
    try {
      const cleanId = String(leadId).replace(/\D/g, '') || leadId;
      const res = await fetchWithAuth(`${API_URL}/staff/telecaller/lead/${cleanId}/action`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn('[telecallerService updateLead error]:', e);
      return false;
    }
  },

  async assignLead(leadId: number | string, telecallerId: number | string | null, notes?: string): Promise<boolean> {
    return this.updateLead(leadId, {
      telecallerId: telecallerId === "unassigned" || !telecallerId ? null : Number(telecallerId),
      remarks: notes ? `Assigned by manager. Note: ${notes}` : `Assigned to telecaller #${telecallerId}`
    });
  },

  async logDisposition(
    leadId: number | string,
    disposition: string,
    remarks: string,
    nextCallAt?: string
  ): Promise<boolean> {
    const formattedRemarks = nextCallAt 
      ? `${remarks} [Next Call Scheduled: ${nextCallAt}]` 
      : remarks;
    return this.updateLead(leadId, {
      disposition,
      remarks: formattedRemarks
    });
  },

  async qualifyToFCU(leadId: number | string, officerName?: string, remarks?: string): Promise<boolean> {
    return this.updateLead(leadId, {
      stage: 'FCU',
      disposition: 'SENT_TO_FCU',
      remarks: remarks || `Telecaller Qualified & Sent to FCU by ${officerName || 'Branch Manager'}`
    });
  },

  async qualifyToCredit(leadId: number | string, officerName?: string, remarks?: string): Promise<boolean> {
    return this.updateLead(leadId, {
      stage: 'CREDIT',
      disposition: 'SENT_TO_CREDIT',
      remarks: remarks || `Directly Qualified & Forwarded to Credit Underwriting by ${officerName || 'Branch Manager'}`
    });
  },

  async rejectLead(leadId: number | string, reason: string): Promise<boolean> {
    return this.updateLead(leadId, {
      stage: 'TELECALLER',
      disposition: 'REJECTED',
      remarks: reason || 'Lead rejected during telecalling qualification'
    });
  },

  async autoDistribute(): Promise<{ success: boolean; message: string; distributedCount: number } | null> {
    const token = getAuthToken();
    try {
      const res = await fetchWithAuth(`${API_URL}/staff/telecaller/auto-distribute`, {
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
      console.warn('[telecallerService autoDistribute error]:', e);
      return null;
    }
  },

  async resetPassword(staffId: number | string, newPassword: string): Promise<boolean> {
    const token = getAuthToken();
    try {
      const numId = String(staffId).replace(/[^0-9]/g, '');
      const res = await fetchWithAuth(`${API_URL}/staff/telecaller/${numId || 1}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ newPassword })
      });
      return res.ok;
    } catch (e) {
      console.warn('[telecallerService resetPassword error]:', e);
      return false;
    }
  },

  async forceOffline(staffId: number | string): Promise<boolean> {
    const token = getAuthToken();
    try {
      const numId = String(staffId).replace(/[^0-9]/g, '');
      const res = await fetchWithAuth(`${API_URL}/staff/telecaller-monitoring/force-offline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ telecallerId: numId })
      });
      return res.ok;
    } catch (e) {
      console.warn('[telecallerService forceOffline error]:', e);
      return false;
    }
  }
};

export default telecallerService;

