import { Customer, CustomerStats } from '../types';
import { API_BASE_URL, getStoredToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface CustomerResponse {
  customers: Customer[];
  stats?: CustomerStats;
  total: number;
}

export interface Customer360Data {
  id: string;
  dbId: number;
  name: string;
  mobile: string;
  email: string;
  pan: string;
  panName?: string;
  panVerified?: boolean;
  aadhaar: string;
  aadhaarFull?: string;
  aadhaarVerified?: boolean;
  aadhaarCareOf?: string;
  aadhaarAddress?: string;
  profileImage?: string | null;
  selfieImage?: string | null;
  faceMatchScore?: string;
  dob: string;
  gender?: string;
  maritalStatus?: string;
  fatherName?: string;
  motherName?: string;
  address?: string;
  currentAddress?: string | null;
  city: string;
  state?: string;
  pincode?: string;
  branchId?: number | null;
  branchName?: string | null;
  branchCode?: string | null;
  branchCity?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  ipAddress?: string | null;
  deviceModel?: string | null;
  deviceType?: string | null;
  browser?: string | null;
  userAgent?: string | null;
  locationTimestamp?: string | null;
  employer: string;
  companyType?: string;
  role?: string;
  industry?: string;
  salary: number;
  salaryDate?: string;
  officialEmail?: string | null;
  professionalEmail?: string | null;
  emailDomain?: string | null;
  domainAge?: string | null;
  domainAgeYears?: number | null;
  domainCreationDate?: string | null;
  workAddress?: string;
  uan?: string;
  uanEmployer?: string;
  uanMemberId?: string;
  uanVerified?: boolean;
  bankName?: string;
  accountNumber?: string;
  accountNumberFull?: string;
  ifscCode?: string;
  bankBranchName?: string;
  accountHolderName?: string;
  branchName?: string;
  accountType?: string;
  bankVerified?: boolean;
  bankVerificationStatus?: string;
  pennyDropStatus?: string;
  enachStatus?: string;
  kyc: string;
  risk: string;
  status: string;
  telecallerStage?: string;
  rejectionReason?: string | null;
  loans: number;
  outstanding: number;
  joined: string;
  apiSpent?: number;
  apiChecksCount?: number;
  isEligibleForApiTracking?: boolean;
  apiExpenseBreakdown?: {
    totalSpent: number;
    totalBaseSpent: number;
    totalGstSpent: number;
    apiChecksCount: number;
    isEligibleForApiTracking: boolean;
    logs: Array<{
      id: string | number;
      requestId: string;
      moduleStage: string;
      apiCategory: string;
      apiName: string;
      serviceProvider: string;
      status: string;
      baseCost: number;
      unitCost: number;
      executionTimeMs: number;
      createdAt: string;
      rawCreatedAt?: string;
    }>;
  };
  leadNumber?: string;
  appNumber?: string | null;
  loanId?: string | null;
  leadSource?: string;
  referralChannel?: 'Direct' | 'Telecaller' | 'DSA';
  referredByName?: string;
  referralCode?: string | null;
  dsaPartnerName?: string | null;
  dsaAgencyName?: string | null;
  telecallerName?: string | null;
  assignedTelecaller?: string | null;
  current_active_desk?: {
    department: string;
    department_label: string;
    officer_name: string;
    officer_id?: number | string | null;
    status?: string;
    stage?: string;
    stage_description?: string;
  } | null;
  active_custodian?: any;
  current_stage?: string;
  tl_name?: string;
  tl_branch_name?: string;
  tl_branch_code?: string;
  tl_branch_id?: number | null;
  team_leader_name?: string;
  team_leader_id?: number | null;
  team_leader_branch_name?: string;
  team_leader_branch_code?: string;
  officers?: {
    tl?: string;
    rm?: string;
    credit?: string;
    sanction?: string;
    fcu?: string;
    accounts?: string;
    collection?: string;
    tl_id?: number | string | null;
    rm_id?: number | string | null;
    credit_id?: number | string | null;
    sanction_id?: number | string | null;
    fcu_id?: number | string | null;
    accounts_id?: number | string | null;
    collection_id?: number | string | null;
  };
  rm_name?: string;
  credit_officer_name?: string;
  sanction_officer_name?: string;
  sanction_officer?: string;
  fcu_officer_name?: string;
  accounts_officer_name?: string;
  collection_officer_name?: string;
  is_reloan?: number | boolean;
  reloan_cycle?: string;
  reloan_cycles?: Array<{
    cycle: string;
    reloan_number?: string;
    requested_amount?: number;
    approved_amount?: number;
    tenure_days?: number;
    interest_rate?: number;
    status: string;
    applied_on?: string;
    is_current?: boolean;
  }>;
  reloanCycles?: Array<{
    cycle: string;
    reloan_number?: string;
    requested_amount?: number;
    approved_amount?: number;
    tenure_days?: number;
    interest_rate?: number;
    status: string;
    applied_on?: string;
    is_current?: boolean;
  }>;
  references?: {
    id: number;
    name: string;
    mobile: string;
    relationship: string;
    address?: string;
  }[];
  documents?: {
    id: number | string;
    name: string;
    docType?: string;
    fileName?: string;
    type: string;
    url: string;
    downloadUrl?: string;
    filePassword?: string | null;
    isPasswordProtected?: boolean;
    defaultPassword?: string | null;
    candidatePasswords?: Array<{ label: string; value: string; isPrimary?: boolean }>;
    passwordHint?: string | null;
    uploadedBy?: string;
    tamperStatus?: string;
    tamperAnalysis?: string;
    panelStatus?: string;
    isVerified: boolean;
    isImage?: boolean;
    isPdf?: boolean;
    isVideo?: boolean;
    isAudio?: boolean;
    fileFormat?: string;
    uploadedAt: string;
    uploadedTime?: string;
  }[];
  loansList: {
    id: string;
    dbId?: number;
    leadNumber?: string;
    product: string;
    cycleIndex?: number;
    cycleNumber?: number;
    cycleTag?: string;
    isReloan?: boolean;
    reloanCycle?: string | null;
    principal?: number;
    disbursed: number;
    processingFee?: number;
    gst?: number;
    interestAmount?: number;
    totalPayable?: number;
    tenurePayable?: number;
    accruedDue?: number;
    accruedInterest?: number;
    daysElapsed?: number;
    totalPaid?: number;
    outstanding: number;
    tenure: string;
    rate: string;
    dpd: number;
    isOverdue?: boolean;
    daysRemaining?: number;
    overduePenalty?: number;
    status: string;
    disbursedOn?: string;
    disbursedTime?: string;
    dueDate: string;
    dueDateTime?: string;
    repaymentTrack?: string;
    createdAt?: string;
  }[];
  loanSummary?: {
    totalDisbursed: number;
    totalSanctioned: number;
    totalPayable: number;
    totalPaid: number;
    totalOutstanding: number;
    currentOutstanding: number;
    totalOverdue: number;
    maxDpd: number;
    hasOverdue: boolean;
    totalLoansCount: number;
    closedLoansCount: number;
    activeLoansCount: number;
    reloansCount: number;
    currentCycleTag: string;
    reloanEligibility: string;
  };
  timeline: {
    id: string;
    panel: string;
    icon: string;
    color: string;
    action: string;
    note: string;
    officer: string;
    empId: string;
    ts: string;
    status: string;
  }[];
  [key: string]: any;
}

export const customerService = {
  async getCustomers(
    search = '',
    status = 'all',
    timeframe = 'all',
    startDate = '',
    endDate = ''
  ): Promise<CustomerResponse> {
    const token = getStoredToken();
    try {
      const url = new URL(`${API_URL}/customers`);
      if (search) url.searchParams.append('search', search);
      if (status !== 'all') url.searchParams.append('status', status);
      if (timeframe && timeframe !== 'all') url.searchParams.append('timeframe', timeframe);
      if (startDate) url.searchParams.append('startDate', startDate);
      if (endDate) url.searchParams.append('endDate', endDate);
      url.searchParams.append('limit', '500');

      const res = await fetch(url.toString(), {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });

      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data.customers) ? data.customers : (Array.isArray(data.data) ? data.data : []);
        if (data.success !== false && Array.isArray(list)) {
          return {
            customers: list,
            stats: data.stats,
            total: data.total ?? list.length
          };
        }
      }
      return { customers: [], total: 0 };
    } catch (e) {
      console.warn('[customerService getCustomers error]:', e);
      return { customers: [], total: 0 };
    }
  },

  async getCustomer360(id: string, leadId?: string | number | null): Promise<Customer360Data | null> {
    const token = getStoredToken();
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const q = leadId ? `?leadId=${encodeURIComponent(String(leadId))}` : '';
      let res = await fetch(`${API_URL}/customers/${encodeURIComponent(id)}/360${q}`, { headers });
      if (!res.ok && res.status === 404) {
        res = await fetch(`${API_URL}/api/customers/${encodeURIComponent(id)}/360${q}`, { headers }).catch(() => res);
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.profile) {
          return data.profile;
        }
      } else {
        console.warn(`[customerService getCustomer360] Server responded with status ${res.status}`);
      }
      return null;
    } catch (e) {
      console.warn('[customerService getCustomer360 error]:', e);
      return null;
    }
  },

  async updateDocumentPassword(docId: string | number, password: string): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/documents/${docId}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ password })
      });
      return res.ok;
    } catch (e) {
      console.warn('[customerService updateDocumentPassword error]:', e);
      return false;
    }
  },

  async createApplication(userId: string | number, amount: number, purpose: string): Promise<boolean> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/customers/${userId}/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ amount, purpose })
      });
      return res.ok;
    } catch (e) {
      console.warn('[customerService createApplication error]:', e);
      return false;
    }
  },

  async updateCustomerBankAccount(
    userId: string | number,
    payload: {
      bankName: string;
      accountNumber: string;
      ifscCode: string;
      branchName?: string;
      accountHolderName?: string;
      accountType?: string;
      verificationStatus?: string;
      pennyDropStatus?: string;
      isSalaryAccount?: boolean;
    }
  ): Promise<{ success: boolean; message: string; data?: any }> {
    const token = getStoredToken();
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };
      let res = await fetch(`${API_URL}/customers/${userId}/bank-account`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload)
      });
      if (!res.ok && res.status === 404) {
        res = await fetch(`${API_URL}/api/customers/${userId}/bank-account`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(payload)
        }).catch(() => res);
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success !== false) {
        return {
          success: true,
          message: data?.message || 'Customer bank account updated successfully',
          data: data?.data
        };
      }
      return {
        success: false,
        message: data?.message || 'Failed to update customer bank account'
      };
    } catch (e: any) {
      console.warn('[customerService updateCustomerBankAccount error]:', e);
      return {
        success: false,
        message: e.message || 'Network error while updating bank account'
      };
    }
  },

  async deleteCustomer(userId: string | number): Promise<{ success: boolean; message: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/customers/${userId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success !== false) {
        return { success: true, message: data?.message || 'Customer and all records completely deleted successfully' };
      }
      return { success: false, message: data?.message || 'Failed to delete customer' };
    } catch (e: any) {
      console.warn('[customerService deleteCustomer error]:', e);
      return { success: false, message: e.message || 'Network error while deleting customer' };
    }
  },

  async bulkDeleteCustomers(customerIds: (string | number)[]): Promise<{ success: boolean; deletedCount: number; message: string }> {
    const token = getStoredToken();
    try {
      const res = await fetch(`${API_URL}/customers/bulk-delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ ids: customerIds })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success !== false) {
        return {
          success: true,
          deletedCount: data?.deletedCount ?? customerIds.length,
          message: data?.message || `Successfully deleted ${customerIds.length} customer(s)`
        };
      }
      return { success: false, deletedCount: 0, message: data?.message || 'Failed to delete selected customers' };
    } catch (e: any) {
      console.warn('[customerService bulkDeleteCustomers error]:', e);
      return { success: false, deletedCount: 0, message: e.message || 'Network error while deleting customers' };
    }
  }
};

export default customerService;
