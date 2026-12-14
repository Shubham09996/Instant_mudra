import { API_BASE_URL, getStoredToken } from './apiConfig';

const API_URL = API_BASE_URL;

export interface UniversalMatchItem {
  type: 'LEAD' | 'USER';
  leadId: number | null;
  userId: number;
  customerId?: string | null;
  leadNumber: string;
  loanAccountNumber?: string | null;
  name: string;
  mobile: string;
  email: string;
  pan: string;
  city: string;
  branchId?: number | null;
  branchName: string;
  branchCode?: string | null;
  status: string;
  currentStage: string;
  requestedAmount?: number;
  approvedAmount?: number;
  activeDesk?: {
    department: string;
    department_label: string;
    officer_name: string;
    officer_id?: number | string | null;
    status?: string;
    stage?: string;
  } | null;
}

export interface SearchResults {
  matches?: UniversalMatchItem[];
  customers: {
    id: string;
    dbId: number;
    userId?: number;
    leadId?: number | null;
    leadNumber?: string;
    loanAccountNumber?: string | null;
    name: string;
    mobile: string;
    email: string;
    city: string;
    pan: string;
    branchName?: string;
    branchCode?: string | null;
    activeDesk?: UniversalMatchItem['activeDesk'];
    status: string;
  }[];
  loans: {
    id: string;
    dbId: number;
    userId?: number;
    mobile?: string;
    customer: string;
    product: string;
    applied: number;
    outstanding: number;
    status: string;
  }[];
  applications: {
    id: string;
    dbId?: number;
    userId?: number;
    mobile?: string;
    customer: string;
    product: string;
    amount: number;
    stage: string;
  }[];
  staff: {
    id: string;
    name: string;
    role: string;
    contact: string;
  }[];
}

export const searchService = {
  async search(query: string): Promise<SearchResults> {
    if (!query || query.trim().length < 2) {
      return { customers: [], loans: [], applications: [], staff: [] };
    }

    const token = getStoredToken();
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/search`);
      url.searchParams.append('q', query.trim());

      const res = await fetch(url.toString(), {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          return {
            matches: data.matches || [],
            customers: data.customers || [],
            loans: data.loans || [],
            applications: data.applications || [],
            staff: data.staff || []
          };
        }
      }
      return { matches: [], customers: [], loans: [], applications: [], staff: [] };
    } catch (e) {
      console.warn('[searchService error]:', e);
      return { matches: [], customers: [], loans: [], applications: [], staff: [] };
    }
  }
};

export default searchService;
