import { API_API_LOGS_URL, getHeaders, fetchWithAuth } from './apiConfig';
import { ApiLogItem, ApiSummaryStats, ApiRateCardItem, ApiServiceBreakdown } from '../types';

export interface ApiLogsResponse {
  success: boolean;
  data: ApiLogItem[];
  pagination: {
    total: number;
    totalCost: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  filterOptions: {
    apiNames: string[];
    serviceProviders: string[];
  };
}

export const apiLogService = {
  /**
   * Get KPI Summary Stats across all timeframes & module expense breakdowns
   */
  async getStats(
    timeframe: string = 'today',
    startDate: string = '',
    endDate: string = ''
  ): Promise<ApiSummaryStats | null> {
    try {
      const params = new URLSearchParams();
      if (timeframe) params.append('timeframe', timeframe);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const res = await fetchWithAuth(`${API_API_LOGS_URL}/stats?${params.toString()}`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      return json.success ? json.data : null;
    } catch (err) {
      console.error('[apiLogService.getStats Error]:', err);
      return null;
    }
  },

  /**
   * Get Paginated & Filtered API Logs List
   */
  async getLogs(
    page: number = 1,
    limit: number = 50,
    search: string = '',
    module: string = 'all',
    apiName: string = 'all',
    serviceProvider: string = 'all',
    status: string = 'all',
    timeframe: string = 'today',
    startDate: string = '',
    endDate: string = '',
    sortBy: string = 'id',
    sortOrder: string = 'DESC'
  ): Promise<ApiLogsResponse | null> {
    try {
      const params = new URLSearchParams();
      params.append('page', String(page));
      params.append('limit', String(limit));
      if (search) params.append('search', search);
      if (module && module !== 'all') params.append('module', module);
      if (apiName && apiName !== 'all') params.append('apiName', apiName);
      if (serviceProvider && serviceProvider !== 'all') params.append('serviceProvider', serviceProvider);
      if (status && status !== 'all') params.append('status', status);
      if (timeframe) params.append('timeframe', timeframe);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (sortBy) params.append('sortBy', sortBy);
      if (sortOrder) params.append('sortOrder', sortOrder);

      const res = await fetchWithAuth(`${API_API_LOGS_URL}?${params.toString()}`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      return json.success ? json : null;
    } catch (err) {
      console.error('[apiLogService.getLogs Error]:', err);
      return null;
    }
  },

  /**
   * Get Service Provider Breakdown Matrix
   */
  async getServices(
    timeframe: string = 'today',
    startDate: string = '',
    endDate: string = ''
  ): Promise<ApiServiceBreakdown[]> {
    try {
      const params = new URLSearchParams();
      if (timeframe) params.append('timeframe', timeframe);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const res = await fetchWithAuth(`${API_API_LOGS_URL}/services?${params.toString()}`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      return json.success ? json.data : [];
    } catch (err) {
      console.error('[apiLogService.getServices Error]:', err);
      return [];
    }
  },

  /**
   * Get Single Log Detailed Payload Info
   */
  async getLogDetails(id: string | number): Promise<ApiLogItem | null> {
    try {
      const res = await fetchWithAuth(`${API_API_LOGS_URL}/${id}`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      return json.success ? json.data : null;
    } catch (err) {
      console.error('[apiLogService.getLogDetails Error]:', err);
      return null;
    }
  },

  /**
   * Get API Rate Card Catalog
   */
  async getRateCard(): Promise<ApiRateCardItem[]> {
    try {
      const res = await fetchWithAuth(`${API_API_LOGS_URL}/rate-card`, {
        method: 'GET',
        headers: getHeaders(),
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      return json.success ? json.data : [];
    } catch (err) {
      console.error('[apiLogService.getRateCard Error]:', err);
      return [];
    }
  },

  /**
   * Update API Rate Card Items
   */
  async updateRateCard(rates: Partial<ApiRateCardItem>[]): Promise<boolean> {
    try {
      const res = await fetchWithAuth(`${API_API_LOGS_URL}/rate-card`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ rates }),
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      return Boolean(json.success);
    } catch (err) {
      console.error('[apiLogService.updateRateCard Error]:', err);
      return false;
    }
  },
};

export default apiLogService;
