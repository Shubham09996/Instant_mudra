import { API_BASE_URL, getHeaders } from './apiConfig';
const API_URL = API_BASE_URL;

export interface LoanProduct {
  id: string;
  name: string;
  min: number;
  max: number;
  tenure: string;
  rate: string;
  processing: string;
  status: string;
  activeLoans?: number;
  avgTicket?: number;
}

export interface WorkflowStage {
  n: number;
  name: string;
  m: boolean;
  tat: string;
  next: string;
  count?: number;
}

export interface IntegrationItem {
  id: string;
  name: string;
  type: string;
  status: string;
  latency: string;
  ping: string;
  endpoint: string;
}

export interface SecurityData {
  policies: { key: string; val: string; desc: string; status: string }[];
  accessLogs: { id: string; event: string; user: string; time: string; status: string }[];
  totalProtectedUsers: number;
}

export interface SystemSettings {
  appName: string;
  companyName: string;
  nbfcPartner: string;
  nbfcCrn: string;
  gstin: string;
  supportEmail: string;
  supportPhone: string;
  defaultCurrency: string;
  timezone: string;
  environment: string;
  dbConnected: boolean;
}

export const systemService = {
  async getProducts(): Promise<LoanProduct[]> {
    try {
      const res = await fetch(`${API_URL}/system/products`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || [];
    } catch {
      return [];
    }
  },

  async getWorkflow(): Promise<WorkflowStage[]> {
    try {
      const res = await fetch(`${API_URL}/system/workflow`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || [];
    } catch {
      return [];
    }
  },

  async getIntegrations(): Promise<IntegrationItem[]> {
    try {
      const res = await fetch(`${API_URL}/system/integrations`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || [];
    } catch {
      return [];
    }
  },

  async testIntegration(id: string): Promise<string> {
    try {
      const res = await fetch(`${API_URL}/system/integrations/test/${id}`, { method: 'POST', headers: getHeaders() });
      const data = await res.json();
      return data.message || 'Connected successfully';
    } catch {
      return 'Test ping failed';
    }
  },

  async getSecurity(): Promise<SecurityData | null> {
    try {
      const res = await fetch(`${API_URL}/system/security`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || null;
    } catch {
      return null;
    }
  },

  async getSettings(): Promise<SystemSettings | null> {
    try {
      const res = await fetch(`${API_URL}/system/settings`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || null;
    } catch {
      return null;
    }
  },

  async getReportsCatalog(): Promise<any> {
    try {
      const res = await fetch(`${API_URL}/system/reports/catalog`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || {};
    } catch {
      return {};
    }
  },

  async getReportPreview(type: string): Promise<{ headers: string[]; rows: any[][] }> {
    try {
      const res = await fetch(`${API_URL}/system/reports/preview/${type}`, { headers: getHeaders() });
      const data = await res.json();
      return data.data || { headers: [], rows: [] };
    } catch {
      return { headers: [], rows: [] };
    }
  },

  exportReportUrl(type: string): string {
    return `${API_URL}/system/reports/export/${type}`;
  }
};

export default systemService;
