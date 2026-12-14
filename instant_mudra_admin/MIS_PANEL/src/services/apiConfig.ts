/**
 * Centralized API Configuration for Instant Mudra Enterprise MIS Portal
 * Connects directly to Instant Mudra Master Admin Backend
 */

export const getApiBaseUrl = (): string => {
  // 1. Explicit env override (set VITE_API_URL on Vercel)
  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  // 2. Local development: use relative path to leverage Vite proxy and eliminate CORS issues
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return '';
    }
    return 'https://instant-mudra-3.onrender.com';
  }

  return 'https://instant-mudra-3.onrender.com';
};

export const API_BASE_URL = getApiBaseUrl();

export const getStoredToken = (): string | null => {
  try {
    return (
      localStorage.getItem('friendly_salary_mis_token') ||
      localStorage.getItem('friendly_salary_admin_token') ||
      localStorage.getItem('token') ||
      sessionStorage.getItem('friendly_salary_mis_token') ||
      sessionStorage.getItem('token')
    );
  } catch {
    return null;
  }
};

export const setStoredToken = (token: string): void => {
  try {
    localStorage.setItem('friendly_salary_mis_token', token);
    sessionStorage.setItem('friendly_salary_mis_token', token);
  } catch (_) {}
};

export const clearStoredToken = (): void => {
  try {
    localStorage.removeItem('friendly_salary_mis_token');
    sessionStorage.removeItem('friendly_salary_mis_token');
  } catch (_) {}
};

export const clearAllAuthTokens = (): void => {
  try {
    localStorage.removeItem('friendly_salary_mis_token');
    localStorage.removeItem('friendly_salary_admin_token');
    localStorage.removeItem('token');
    sessionStorage.removeItem('friendly_salary_mis_token');
    sessionStorage.removeItem('friendly_salary_admin_token');
    sessionStorage.removeItem('token');
  } catch (_) {}
};

export const getCandidateTokens = (): string[] => {
  try {
    const raw = [
      localStorage.getItem('friendly_salary_mis_token'),
      sessionStorage.getItem('friendly_salary_mis_token'),
      localStorage.getItem('friendly_salary_admin_token'),
      sessionStorage.getItem('friendly_salary_admin_token'),
      localStorage.getItem('token'),
      sessionStorage.getItem('token'),
    ].filter((t): t is string => Boolean(t && t.trim() && t !== 'fs_auth_token_active' && t.includes('.')));
    return Array.from(new Set(raw));
  } catch {
    return [];
  }
};

export const getHeaders = (customHeaders: Record<string, string> = {}): HeadersInit => {
  const token = getStoredToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  };
};

export const fetchWithAuth = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const headers = new Headers(options.headers || {});
  const token = getStoredToken();

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });
};
