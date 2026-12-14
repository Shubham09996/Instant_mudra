import { API_BASE_URL, fetchWithAuth, getAuthToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface CreditLeadItem {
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
  cibilScore?: string | number | null;
  cibilGrade?: string;
  experianScore?: number | null;
  crifScore?: number | null;
  creditManagerId?: number | null;
  creditManagerName?: string;
  underwriterName?: string;
  reviewedBy?: string | null;
  stage: string;
  stageKey:
    | 'sent_to_credit'
    | 'cam_saved'
    | 'sanction_sent'
    | 'sanction_accepted'
    | 'agreement_sent'
    | 'agreement_accepted'
    | 'video_kyc_sent'
    | 'video_kyc_submitted'
    | 'video_kyc_approved'
    | 'enach_pending'
    | 'enach_active'
    | 'sent_to_account'
    | 'disbursed'
    | 'credit_hold'
    | 'rejected';
  stageDisplay: string;
  category: 'PENDING' | 'APPROVED' | 'HOLD' | 'REJECTED';
  rawStatus: string;
  currentStage?: string;
  camDetails?: {
    id: number;
    loanApproved: number | string;
    roi: number | string;
    tenure: number | string;
    riskProfile: string;
    createdAt: string;
  } | null;
  sanctionDetails?: {
    id: number;
    status: string;
    sentAt: string;
    acceptedAt: string;
  } | null;
  agreementDetails?: {
    id: number;
    status: string;
    sentAt: string;
    signedAt: string;
  } | null;
  videoKycDetails?: {
    id: number;
    status: string;
    sentAt: string;
    submittedAt: string;
    reviewedAt: string;
    videoUrl: string;
  } | null;
  enachDetails?: {
    id: number;
    status: string;
    mandateId: string;
    createdAt: string;
    updatedAt: string;
  } | null;
  lastRemarks?: string;
  lastActivity?: string;
  creditAssignedAt?: string;
  stageDate?: string;
  stageDateFormatted?: string;
  disbursedAt?: string | null;
  createdAt: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreditUnderwriter {
  id: string;
  dbId: number | string;
  name: string;
  role: string;
  email: string;
  phone: string;
  status: string;
  currentStatus: string;
  presenceStatus?: string;
  isOnline: boolean;
  isIdle: boolean;
  isOffline: boolean;
  assigned: number;
  sentToCredit: number;
  hold: number;
  camSaved: number;
  closed: number;
  pending: number;
  perf: number;
  lastActive: string;
  joined: string;
}

export interface CreditKPIs {
  total: number;
  sent_to_credit: number;
  cam_saved: number;
  sanction_sent: number;
  sanction_accepted: number;
  agreement_sent: number;
  agreement_accepted: number;
  video_kyc_sent: number;
  video_kyc_submitted: number;
  video_kyc_approved: number;
  enach_pending: number;
  enach_active: number;
  sent_to_account: number;
  disbursed: number;
  credit_hold: number;
  rejected: number;
}

export interface CreditCommandCenterData {
  roster: CreditUnderwriter[];
  queue: CreditLeadItem[];
  kpis: CreditKPIs;
  stageCounts?: Record<string, number>;
  activityLogs: any[];
  summary: {
    totalCases: number;
    pendingUnderwriter: number;
    creditHold: number;
    pendingApprovals: number;
    sentToAccounts: number;
    disbursedCases: number;
    approvedTotal: number;
    rejectedCases: number;
    avgTicket: number;
    avgDailyRoi: string;
    conversionRate: number;
    rejectionRate: number;
    sanctionedBook: number;
    activeManagers: number;
    onlineManagers: number;
    idleManagers: number;
    offlineManagers: number;
    unassignedCases: number;
  };
}

export const creditService = {
  async getCommandCenter(): Promise<CreditCommandCenterData | null> {
    const token = getAuthToken();
    try {
      const res = await fetchWithAuth(`${API_URL}/staff/credit/command-center`, {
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
      console.warn('[creditService getCommandCenter error]:', e);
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
      creditManagerId?: number | string;
    }
  ): Promise<boolean> {
    const token = getAuthToken();
    try {
      const res = await fetchWithAuth(`${API_URL}/staff/credit/update-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ workflowId, ...payload })
      });
      return res.ok;
    } catch (e) {
      console.warn('[creditService updateCase error]:', e);
      return false;
    }
  },

  async reassignOfficer(
    caseId: number | string,
    targetOfficerId: number | string,
    notes?: string
  ): Promise<boolean> {
    const token = getAuthToken();
    try {
      const res = await fetchWithAuth(`${API_URL}/staff/credit/reassign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          caseId,
          targetOfficerId,
          notes: notes || 'Manager reassigned underwriter'
        })
      });
      return res.ok;
    } catch (e) {
      console.warn('[creditService reassignOfficer error]:', e);
      return false;
    }
  },

  async resetPassword(id: number | string, newPassword?: string): Promise<boolean> {
    const token = getAuthToken();
    try {
      const numericId = String(id).replace(/[^0-9]/g, '');
      const res = await fetchWithAuth(`${API_URL}/staff/credit/${numericId || 1}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ password: newPassword || 'FriendlySalary@2026' })
      });
      return res.ok;
    } catch (e) {
      console.warn('[creditService resetPassword error]:', e);
      return false;
    }
  }
};
