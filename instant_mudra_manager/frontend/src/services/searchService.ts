import { API_BASE_URL, fetchWithAuth } from './apiConfig';

const API_URL = API_BASE_URL;

export interface SearchResults {
  customers: {
    id: string;
    dbId: number;
    userId?: number;
    leadNumber?: string;
    name: string;
    mobile: string;
    email: string;
    city: string;
    pan: string;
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

    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/search`);
      url.searchParams.append('q', query.trim());

      const res = await fetchWithAuth(url.toString());

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          return {
            customers: data.customers || [],
            loans: data.loans || [],
            applications: data.applications || [],
            staff: data.staff || []
          };
        }
      }
      return { customers: [], loans: [], applications: [], staff: [] };
    } catch (e) {
      console.warn('[searchService error]:', e);
      return { customers: [], loans: [], applications: [], staff: [] };
    }
  }
};

export default searchService;
