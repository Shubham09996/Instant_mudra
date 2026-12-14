import { API_BASE_URL, getStoredToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface FCULeadItem {
  workflowId: number;
  applicationId: number;
  appNumber: string;
  userId: number;
  leadNumber: string;
  name: string;
  mobile: string;
  email?: string;
  city: string;
  pan: string;
  panVerified: boolean;
  aadhaar: string;
  aadhaarVerified: boolean;
  employer: string;
  salary: number;
  loanAmount: number;
  loanPurpose?: string;
  cibilScore?: number | null;
  fieldStatus: string;
  reviewedBy: string | null;
  officerName: string;
  stage: string;
  source?: string;
  createdAt: string;
  lastActivity: string;
}

export interface FCUOfficer {
  id: string;
  dbId: number | string;
  name: string;
  email: string;
  phone: string;
  status: string;
  currentStatus?: string;
  presenceStatus?: string;
  isOnline?: boolean;
  isIdle?: boolean;
  isOffline?: boolean;
  assigned: number;
  toCredit: number;
  rejected: number;
  hold: number;
  pending: number;
  disbursed: number;
  closed: number;
  perf: number;
  lastActive: string;
  joined: string;
}

export interface FCUKPIs {
  totalLeads: number;
  mtdCases: number;
  pendingVerification: number;
  approvedCount: number;
  holdCount: number;
  disbursedCount: number;
  rejectedCount: number;
  tabs: {
    applications: number;
    fcuHold: number;
    fcuApproved: number;
    disbursed: number;
    rejectedClosed: number;
    allLeads: number;
  };
}

export interface FCUCommandCenterData {
  roster: FCUOfficer[];
  queue: FCULeadItem[];
  activityLogs: any[];
  leadMetrics: FCUKPIs;
  summary: {
    totalCases: number;
    pendingCases: number;
    sentToCredit: number;
    fcuApproved: number;
    disbursed: number;
    rejected: number;
    hold: number;
    activeOfficers: number;
  };
}

export const fcuService = {
  async getCommandCenter(): Promise<FCUCommandCenterData | null> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/staff/fcu/command-center`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          return json.data;
        }
      }
      return null;
    } catch (e) {
      console.warn('[fcuService getCommandCenter error]:', e);
      return null;
    }
  },

  async updateCase(
    workflowId: number | string,
    payload: {
      stage?: string;
      caseStatus?: string;
      reviewedBy?: string | null;
      rejectionReason?: string;
      remarks?: string;
      notes?: string;
    }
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
      console.warn('[fcuService updateCase error]:', e);
      return false;
    }
  },

  async approveToCredit(workflowId: number | string, officerName?: string): Promise<boolean> {
    return this.updateCase(workflowId, {
      caseStatus: 'SENT_TO_SANCTION',
      remarks: `Credit Verified & Forwarded to Sanction Team by ${officerName || 'Master Admin'}`
    });
  },

  async putOnHold(workflowId: number | string, holdReason?: string): Promise<boolean> {
    return this.updateCase(workflowId, {
      caseStatus: 'SANCTION_HOLD',
      remarks: holdReason || 'Placed on Sanction Hold for document verification / appraisal'
    });
  },

  async rejectCase(workflowId: number | string, rejectionReason: string): Promise<boolean> {
    return this.updateCase(workflowId, {
      caseStatus: 'CREDIT_REJECTED',
      rejectionReason: rejectionReason || 'Credit Underwriting declined - Ineligible / verification failed'
    });
  },

  async assignOfficer(workflowId: number | string, officerName: string | null, notes?: string): Promise<boolean> {
    return this.updateCase(workflowId, {
      reviewedBy: officerName,
      remarks: notes ? `Assigned to ${officerName || 'Unassigned'}. Note: ${notes}` : `Assigned to ${officerName || 'Unassigned'}`
    });
  },

  async resetPassword(staffId: number | string, newPassword: string): Promise<boolean> {
    const token = getStoredToken();
    try {
      const numId = String(staffId).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/fcu/${numId || 1}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ newPassword })
      });
      return res.ok;
    } catch (e) {
      console.warn('[fcuService resetPassword error]:', e);
      return false;
    }
  },

  async updateStaffStatus(staffId: number | string, status: string): Promise<boolean> {
    const token = getStoredToken();
    try {
      const numId = String(staffId).replace(/[^0-9]/g, '');
      const res = await fetch(`${API_URL}/staff/fcu/${numId || 1}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status })
      });
      return res.ok;
    } catch (e) {
      console.warn('[fcuService updateStaffStatus error]:', e);
      return false;
    }
  }
};

export default fcuService;
