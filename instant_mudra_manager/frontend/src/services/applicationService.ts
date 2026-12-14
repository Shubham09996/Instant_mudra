import { Application } from '../types';
import { API_BASE_URL, fetchWithAuth } from './apiConfig';

const API_URL = API_BASE_URL;

export const applicationService = {
  async getApplications(stage = 'all', search = ''): Promise<Application[]> {
    try {
      const base = API_URL.startsWith('http') ? API_URL : `${window.location.origin}${API_URL}`;
      const url = new URL(`${base}/applications`);
      if (stage !== 'all') url.searchParams.append('stage', stage);
      if (search) url.searchParams.append('search', search);

      const res = await fetchWithAuth(url.toString());

      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          return data.data;
        }
      }
      return [];
    } catch (e) {
      console.warn('[applicationService getApplications error]:', e);
      return [];
    }
  }
};

export default applicationService;
