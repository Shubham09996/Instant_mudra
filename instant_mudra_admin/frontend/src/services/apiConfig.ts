/**
 * Centralized API Configuration for Instant Mudra Master Admin
 */

const getApiBaseUrl = (): string => {
  // If explicitly specified in .env (e.g., Vercel VITE_API_URL -> Render backend)
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  // If running locally in development mode
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000';
    }
    return 'https://instant-mudra-3.onrender.com';
  }

  return 'https://instant-mudra-3.onrender.com';
};

export const API_BASE_URL = getApiBaseUrl();
export const API_AUTH_URL = `${API_BASE_URL}/auth`;
export const API_DASHBOARD_URL = `${API_BASE_URL}/dashboard`;
export const API_CUSTOMERS_URL = `${API_BASE_URL}/customers`;
export const API_STAFF_URL = `${API_BASE_URL}/staff`;
export const API_APPLICATIONS_URL = `${API_BASE_URL}/applications`;
export const API_LOANS_URL = `${API_BASE_URL}/loans`;
export const API_AUDIT_URL = `${API_BASE_URL}/audit`;
export const API_SEARCH_URL = `${API_BASE_URL}/search`;
export const API_SYSTEM_URL = `${API_BASE_URL}/system`;
export const API_DSA_URL = `${API_BASE_URL}/dsa`;
export const API_ACCOUNTANT_URL = `${API_BASE_URL}/accountant`;
export const API_TELECALLER_MONITORING_URL = `${API_BASE_URL}/telecaller-monitoring`;
export const API_API_LOGS_URL = `${API_BASE_URL}/api-logs`;
export const API_BRANCHES_URL = `${API_BASE_URL}/branches`;
export const API_STAFF_LOGINS_URL = `${API_BASE_URL}/staff-logins`;

export const getStoredToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return (
    sessionStorage.getItem('friendly_salary_admin_token') ||
    sessionStorage.getItem('token') ||
    localStorage.getItem('friendly_salary_admin_token') ||
    localStorage.getItem('token')
  );
};

export const getAuthToken = getStoredToken;

export const fetchWithAuth = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const token = getStoredToken();
  const headers = new Headers(init?.headers || {});
  if (!headers.has('Content-Type') && !(init?.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
};

export const getHeaders = (): HeadersInit => {
  const token = getStoredToken();
  return {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
};

export default {
  API_BASE_URL,
  API_AUTH_URL,
  API_DASHBOARD_URL,
  API_CUSTOMERS_URL,
  API_STAFF_URL,
  API_APPLICATIONS_URL,
  API_LOANS_URL,
  API_AUDIT_URL,
  API_SEARCH_URL,
  API_SYSTEM_URL,
  API_DSA_URL,
  API_API_LOGS_URL,
  API_BRANCHES_URL,
  getStoredToken,
  getHeaders,
};
