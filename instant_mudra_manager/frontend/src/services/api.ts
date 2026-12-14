import { 
  DashboardStats, 
  ActivityLog, 
  TelecallerCommandCenterData, 
  FcuCommandCenterData, 
  CreditCommandCenterData 
} from '../types';
import { API_BASE_URL, fetchWithAuth } from './apiConfig';

const API_BASE = API_BASE_URL;

export const api = {
  // 1. Dashboard Stats & Live Metrics
  async getDashboardData(timeframe: string = 'total'): Promise<{
    kpis: DashboardStats;
    timeframeBreakdown: Record<string, DashboardStats>;
    liveActivity: ActivityLog[];
  }> {
    const res = await fetchWithAuth(`${API_BASE}/dashboard/stats?timeframe=${encodeURIComponent(timeframe)}`);
    if (!res.ok) {
      throw new Error(`Failed to load dashboard metrics: ${res.statusText}`);
    }
    const json = await res.json();
    if (!json.success || !json.data) {
      throw new Error(json.message || 'Invalid stats payload received');
    }
    return json.data;
  },

  // 2. Telecaller Command Center
  async getTelecallerData(): Promise<TelecallerCommandCenterData> {
    const res = await fetchWithAuth(`${API_BASE}/staff/telecaller/command-center`);
    if (!res.ok) {
      throw new Error(`Failed to load telecaller data: ${res.statusText}`);
    }
    const json = await res.json();
    if (!json.success || !json.data) {
      throw new Error(json.message || 'Invalid telecaller payload received');
    }
    return json.data;
  },

  // 3. FCU Command Center
  async getFcuData(): Promise<FcuCommandCenterData> {
    const res = await fetchWithAuth(`${API_BASE}/staff/fcu/command-center`);
    if (!res.ok) {
      throw new Error(`Failed to load FCU data: ${res.statusText}`);
    }
    const json = await res.json();
    if (!json.success || !json.data) {
      throw new Error(json.message || 'Invalid FCU payload received');
    }
    return json.data;
  },

  // 4. Credit Command Center
  async getCreditData(): Promise<CreditCommandCenterData> {
    const res = await fetchWithAuth(`${API_BASE}/staff/credit/command-center`);
    if (!res.ok) {
      throw new Error(`Failed to load credit data: ${res.statusText}`);
    }
    const json = await res.json();
    if (!json.success || !json.data) {
      throw new Error(json.message || 'Invalid credit payload received');
    }
    return json.data;
  },

  // 5. Universal Reassign Method (Telecaller, FCU, Credit)
  async reassign(panel: "telecaller" | "fcu" | "credit", payload: {
    fromOfficer?: any;
    toOfficer: any;
    justification: string;
    caseId?: string | null;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetchWithAuth(`${API_BASE}/staff/${panel}/reassign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      throw new Error(`Failed to reassign: ${res.statusText}`);
    }
    const json = await res.json();
    return json;
  },

  // 6. Update Telecaller Lead Action
  async updateTelecallerLead(id: string | number, payload: {
    stage?: string;
    telecallerId?: any;
    disposition?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetchWithAuth(`${API_BASE}/staff/telecaller/lead/${id}/action`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Failed to update telecaller lead: ${res.statusText}`);
    return await res.json();
  },

  // 7. Update FCU Case Action
  async updateFcuCase(id: string | number, payload: {
    stage?: string;
    caseStatus?: string;
    reviewedBy?: any;
    rejectionReason?: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetchWithAuth(`${API_BASE}/staff/fcu/case/${id}/action`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Failed to update FCU case: ${res.statusText}`);
    return await res.json();
  },

  // 8. Update Credit Case Action
  async updateCreditCase(id: string | number, payload: {
    stage?: string;
    caseStatus?: string;
    creditManagerId?: any;
    rejectionReason?: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetchWithAuth(`${API_BASE}/staff/credit/case/${id}/action`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Failed to update Credit case: ${res.statusText}`);
    return await res.json();
  }
};

export default api;
