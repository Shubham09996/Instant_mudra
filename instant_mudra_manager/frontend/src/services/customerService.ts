import { Customer, CustomerStats } from '../types';
import { API_BASE_URL, fetchWithAuth } from './apiConfig';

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
  city: string;
  state?: string;
  pincode?: string;
  branchId?: number | null;
  branchName?: string | null;
  branchCode?: string | null;
  branchCity?: string | null;
  employer: string;
  companyType?: string;
  role?: string;
  industry?: string;
  salary: number;
  salaryDate?: string;
  officialEmail?: string;
  workAddress?: string;
  uan?: string;
  uanEmployer?: string;
  uanMemberId?: string;
  uanVerified?: boolean;
  bankName?: string;
  accountNumber?: string;
  accountNumberFull?: string;
  ifscCode?: string;
  branchName?: string;
  accountType?: string;
  bankVerified?: boolean;
  kyc: string;
  risk: string;
  status: string;
  isReloan?: boolean;
  reloanTag?: string | null;
  reloanAmount?: number | null;
  totalLoans?: number;
  rejectionReason?: string | null;
  rejectionRemarks?: string | null;
  rejectionCategory?: string | null;
  coolingPeriodEndsAt?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  outstanding: number;
  joined: string;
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
    product: string;
    disbursed: number;
    outstanding: number;
    tenure: string;
    rate: string;
    dpd: number;
    status: string;
    dueDate: string;
  }[];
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
    try {
      const url = new URL(`${API_URL}/customers`);
      if (search) url.searchParams.append('search', search);
      if (status !== 'all') url.searchParams.append('status', status);
      if (timeframe && timeframe !== 'all') url.searchParams.append('timeframe', timeframe);
      if (startDate) url.searchParams.append('startDate', startDate);
      if (endDate) url.searchParams.append('endDate', endDate);
      url.searchParams.append('limit', '500');

      const res = await fetchWithAuth(url.toString());

      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          return {
            customers: data.data,
            stats: data.stats,
            total: data.total || data.data.length
          };
        }
      }
      return { customers: [], total: 0 };
    } catch (e) {
      console.warn('[customerService getCustomers error]:', e);
      return { customers: [], total: 0 };
    }
  },

  async getCustomer360(id: string): Promise<Customer360Data | null> {
    try {
      const res = await fetchWithAuth(`${API_URL}/customers/${id}/360`);

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.profile) {
          return data.profile;
        }
      }
      return null;
    } catch (e) {
      console.warn('[customerService getCustomer360 error]:', e);
      return null;
    }
  },

  async updateDocumentPassword(docId: string | number, password: string): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_URL}/documents/${docId}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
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
    try {
      const res = await fetchWithAuth(`${API_URL}/customers/${userId}/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount, purpose })
      });
      return res.ok;
    } catch (e) {
      console.warn('[customerService createApplication error]:', e);
      return false;
    }
  },

  async deleteCustomer(userId: string | number): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetchWithAuth(`${API_URL}/customers/${userId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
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
  }
};

export default customerService;
