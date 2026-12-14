import { API_BASE_URL, getHeaders, fetchWithAuth } from "./apiConfig";
import { DSAPartner, DSAStats } from "../types";

export interface DSAListResponse {
  stats: DSAStats;
  data: DSAPartner[];
  total: number;
  page: number;
  limit: number;
}

export interface DSADossierResponse {
  partner: DSAPartner;
  leads: any[];
  auditTimeline: any[];
}

export interface IFSCResponse {
  valid: boolean;
  ifsc?: string;
  bank?: string;
  branch?: string;
  city?: string;
  state?: string;
  address?: string;
  message?: string;
}

export const dsaService = {
  /**
   * Get all DSAs with filters
   */
  async getDSAs(params: {
    status?: "all" | "PENDING" | "ACTIVE" | "REJECTED" | "LOCKED";
    search?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<DSAListResponse> {
    try {
      const qs = new URLSearchParams();
      if (params.status && params.status !== "all") qs.append("status", params.status);
      if (params.search) qs.append("search", params.search);
      if (params.startDate) qs.append("startDate", params.startDate);
      if (params.endDate) qs.append("endDate", params.endDate);
      if (params.page) qs.append("page", String(params.page));
      if (params.limit) qs.append("limit", String(params.limit));

      const res = await fetchWithAuth(`${API_BASE_URL}/dsa?${qs.toString()}`, {
        headers: getHeaders(),
      });

      if (!res.ok) throw new Error("Failed to fetch DSA partner list");
      const json = await res.json();
      return json;
    } catch (err) {
      console.error("[dsaService.getDSAs error]:", err);
      return {
        stats: {
          total: 0,
          pendingCount: 0,
          activeCount: 0,
          rejectedCount: 0,
          lockedCount: 0,
          totalSourcedBook: 0,
          totalDisbursedBook: 0,
          totalCommissionEarned: 0,
        },
        data: [],
        total: 0,
        page: 1,
        limit: 50,
      };
    }
  },

  /**
   * Get single DSA 360° dossier
   */
  async getDSAById(id: string): Promise<DSADossierResponse | null> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/${id}`, {
        headers: getHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch DSA dossier");
      const json = await res.json();
      return json.data;
    } catch (err) {
      console.error("[dsaService.getDSAById error]:", err);
      return null;
    }
  },

  /**
   * Approve a pending DSA partner with bank details & commercial agreement
   */
  async approveDSA(
    id: string,
    payload: {
      bank_account_number: string;
      bank_ifsc: string;
      bank_name: string;
      bank_branch: string;
      bank_account_holder: string;
      bank_account_type?: "Savings" | "Current";
      billing_cycle_days: number;
      commission_percentage: number;
    }
  ): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/approve/${id}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch (err) {
      console.error("[dsaService.approveDSA error]:", err);
      return false;
    }
  },

  /**
   * Reject a DSA registration with reason and remarks
   */
  async rejectDSA(
    id: string,
    payload: {
      reason: string;
      remarks?: string;
    }
  ): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/reject/${id}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch (err) {
      console.error("[dsaService.rejectDSA error]:", err);
      return false;
    }
  },

  /**
   * Update commercial agreement (Billing Days & Commission %)
   */
  async updateCommercials(
    id: string,
    payload: {
      billing_cycle_days: number;
      commission_percentage: number;
    }
  ): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/${id}/commercials`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch (err) {
      console.error("[dsaService.updateCommercials error]:", err);
      return false;
    }
  },

  /**
   * Toggle partner status (ACTIVE / LOCKED / SUSPENDED)
   */
  async updateStatus(id: string, status: string): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/${id}/status`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ status }),
      });
      return res.ok;
    } catch (err) {
      console.error("[dsaService.updateStatus error]:", err);
      return false;
    }
  },

  /**
   * Reset DSA login password
   */
  async resetPassword(id: string, newPassword: string): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/${id}/reset-password`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ newPassword }),
      });
      return res.ok;
    } catch (err) {
      console.error("[dsaService.resetPassword error]:", err);
      return false;
    }
  },

  /**
   * Instant IFSC auto-lookup
   */
  async lookupIFSC(code: string): Promise<IFSCResponse> {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(clean)) {
      return { valid: false, message: "Enter valid 11-character IFSC (e.g. HDFC0000001)" };
    }

    try {
      // First try backend proxy
      const res = await fetchWithAuth(`${API_BASE_URL}/dsa/ifsc/${clean}`, {
        headers: getHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data && json.data.valid) return json.data;
      }

      // Fallback direct fetch
      const directRes = await fetch(`https://ifsc.razorpay.com/${clean}`);
      if (directRes.ok) {
        const data = await directRes.json();
        return {
          valid: true,
          ifsc: data.IFSC || clean,
          bank: data.BANK || "Bank",
          branch: data.BRANCH || "Branch",
          city: data.CITY || "",
          state: data.STATE || "",
          address: data.ADDRESS || "",
        };
      }
      return { valid: false, message: "IFSC Code not found." };
    } catch {
      return { valid: false, message: "Could not connect to IFSC registry." };
    }
  },
};

export default dsaService;
