/**
 * Centralized API Configuration for Friendly Salary Branch Manager Panel
 */

const getApiBaseUrl = (): string => {
  // 1. If explicitly specified in environment variable (e.g., Vercel VITE_API_URL)
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  // 2. If running locally or on LAN
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('10.') ||
      hostname.startsWith('172.') ||
      import.meta.env.DEV
    ) {
      return `http://${hostname}:5000/api`;
    }
    return `${window.location.origin}/api`;
  }

  return '/api';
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

export const getAppBasename = (): string => {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname.toLowerCase();
  if (pathname.startsWith('/branchmanager')) {
    return '/branchmanager';
  }
  if (
    pathname.startsWith('/managerpanel') ||
    pathname.startsWith('/adminpanel') ||
    pathname.startsWith('/manager')
  ) {
    const match = window.location.pathname.match(/^\/([^\/]+)/);
    return match ? `/${match[1]}` : '/branchmanager';
  }
  return '';
};

export const getAuthToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('friendly_salary_manager_token') ||
    localStorage.getItem('token') ||
    sessionStorage.getItem('token')
  );
};

export const getStoredToken = getAuthToken;

export const getHeaders = (): HeadersInit => {
  const token = getAuthToken();

  return {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
};

interface CachedResponse {
  bodyText: string;
  status: number;
  statusText: string;
  headers: [string, string][];
  timestamp: number;
}

const clientApiCache = new Map<string, CachedResponse>();
const inFlightRequests = new Map<string, Promise<Response>>();

/**
 * Universal Zero-Trust Authenticated Fetch Interceptor with In-Flight Deduplication & Micro-Caching
 * Automatically attaches Bearer token, deduplicates simultaneous calls, and provides sub-millisecond local cache hits.
 * If server responds with 401 on session verification, securely redirects to the manager panel's own /login.
 */
export const fetchWithAuth = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const method = (init?.method || 'GET').toUpperCase();
  const urlKey = typeof input === 'string' ? input : (input instanceof URL ? input.toString() : input.url);

  // For non-GET mutations (POST, PUT, PATCH, DELETE), clear client-side cache
  if (method !== 'GET') {
    clientApiCache.clear();
  }

  // Check client-side micro-cache for idempotent GET calls (TTL: 4 seconds)
  const isCacheBypassed = init?.headers && ((init.headers as any)['Cache-Control']?.includes('no-cache') || (init.headers as any)['x-refresh']);
  if (method === 'GET' && !isCacheBypassed) {
    const cached = clientApiCache.get(urlKey);
    if (cached && (Date.now() - cached.timestamp) < 4000) {
      return new Response(cached.bodyText, {
        status: cached.status,
        statusText: cached.statusText,
        headers: new Headers(cached.headers)
      });
    }

    // In-Flight Deduplication: If this exact URL is already being requested, piggyback on existing promise
    if (inFlightRequests.has(urlKey)) {
      const pendingResponse = await inFlightRequests.get(urlKey)!;
      return pendingResponse.clone();
    }
  }

  const headers = new Headers(init?.headers || {});
  const authHeaders = getHeaders() as Record<string, string>;
  for (const [key, val] of Object.entries(authHeaders)) {
    if (key === 'Authorization') {
      const existing = headers.get('Authorization');
      if (!existing || existing.includes('undefined') || existing.includes('null') || !existing.startsWith('Bearer ') || (val && existing !== val)) {
        headers.set(key, val);
      }
    } else if (!headers.has(key)) {
      headers.set(key, val);
    }
  }

  const fetchPromise = (async () => {
    try {
      const response = await fetch(input, {
        ...init,
        headers,
      });

      if (response.status === 401) {
        if (typeof window !== 'undefined') {
          console.warn('[Zero-Trust Security Gate] 401 Unauthorized encountered on:', urlKey);

          // Only if this was a session validation check (/auth/me or /auth/verify) do we clear and redirect
          const isSessionVerification = urlKey.includes('/auth/me') || urlKey.includes('/auth/verify');
          if (isSessionVerification) {
            localStorage.removeItem('friendly_salary_manager_token');
            localStorage.removeItem('token');
            localStorage.removeItem('friendly_salary_manager_user');
            sessionStorage.clear();

            const base = getAppBasename();
            const loginPath = `${base}/login`;
            if (!window.location.pathname.toLowerCase().includes('/login')) {
              console.warn('[Zero-Trust Security Gate] Session expired. Redirecting to manager login:', loginPath);
              window.location.href = loginPath;
            }
          }
        }
      }

      // Cache successful GET responses in memory
      if (method === 'GET' && response.ok && !isCacheBypassed) {
        const cloned = response.clone();
        cloned.text().then(text => {
          clientApiCache.set(urlKey, {
            bodyText: text,
            status: response.status,
            statusText: response.statusText,
            headers: Array.from(response.headers.entries()),
            timestamp: Date.now()
          });
        }).catch(() => {});
      }

      return response;
    } finally {
      inFlightRequests.delete(urlKey);
    }
  })();

  if (method === 'GET') {
    inFlightRequests.set(urlKey, fetchPromise);
  }

  return fetchPromise;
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
  API_ACCOUNTANT_URL,
  API_TELECALLER_MONITORING_URL,
  API_API_LOGS_URL,
  API_BRANCHES_URL,
  getHeaders,
  fetchWithAuth
};
