const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const envApiRaw = (import.meta as any).env?.VITE_API_URL ? String((import.meta as any).env.VITE_API_URL).trim().replace(/\/+$/, '') : '';
const envServerRaw = (import.meta as any).env?.VITE_SERVER_URL ? String((import.meta as any).env.VITE_SERVER_URL).trim().replace(/\/+$/, '') : '';
const HEALTHY_API_SERVER = 'https://instant-mudra-1.onrender.com';
const isUnavailableServrixApi = (value: string) => {
  try {
    return new URL(value).hostname.toLowerCase() === 'im-front-api.servrix.cloud';
  } catch {
    return false;
  }
};
const hasUnavailableApiOverride = isUnavailableServrixApi(envApiRaw) || isUnavailableServrixApi(envServerRaw);
const configuredApi = envApiRaw && !hasUnavailableApiOverride ? envApiRaw : '';
const configuredServer = envServerRaw && !hasUnavailableApiOverride ? envServerRaw : '';
const resolvedServerBase = configuredServer || (configuredApi ? configuredApi.replace(/\/api$/i, '') : '') || (isLocalhost ? 'http://localhost:5000' : HEALTHY_API_SERVER);
const resolvedApiBase = configuredApi
  ? (configuredApi.endsWith('/api') ? configuredApi : `${configuredApi}/api`)
  : `${resolvedServerBase}/api`;

export const API_BASE_URL = resolvedApiBase;
export const SERVER_BASE_URL = resolvedServerBase;
export const DOCS_BASE_URL = resolvedServerBase;

export const CLIENT_BASE_URL = (
  isLocalhost && typeof window !== 'undefined'
    ? window.location.origin
    : ((import.meta as any).env?.VITE_CLIENT_URL || 'https://instant-mudra.onrender.com')
).replace(/\/+$/, '');

export const PUBLIC_SITE_URL = (
  (import.meta as any).env?.VITE_PUBLIC_SITE_URL ||
  (isLocalhost && typeof window !== 'undefined' ? window.location.origin : 'https://instant-mudra.onrender.com')
).replace(/\/+$/, '');

export const CANDIDATE_API_URLS = Array.from(new Set([
  API_BASE_URL,
  typeof window !== 'undefined' && !envApiRaw ? `${window.location.origin}/api` : ''
])).filter(Boolean);

/**
 * Returns full URL for uploaded customer documents (served directly from cPanel /customer_documents/)
 */
export function getFileUrl(filePath?: string | null): string {
  if (!filePath) return '';
  const trimmed = filePath.trim();
  if (trimmed.startsWith('data:')) {
    return trimmed;
  }
  // Check if raw base64 JPEG/PNG/WebP string (e.g. from DigiLocker Aadhaar XML photo or camera canvas)
  if (trimmed.startsWith('/9j/') || trimmed.startsWith('iVBOR') || trimmed.startsWith('UklGR') || (/^[A-Za-z0-9+/=]{100,}$/.test(trimmed) && !trimmed.includes('/'))) {
    const isPng = trimmed.startsWith('iVBOR');
    const isWebp = trimmed.startsWith('UklGR');
    const mime = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${trimmed}`;
  }

  let token = '';
  try {
    token = sessionStorage.getItem("telecaller_token") || localStorage.getItem("telecaller_token") || localStorage.getItem("appToken") || '';
  } catch (_) {}
  const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (trimmed.includes('customer_documents/')) {
      const fileName = trimmed.split('/').pop() || '';
      return `${DOCS_BASE_URL}/customer_documents/${fileName}${tokenQuery}`;
    }
    return trimmed.includes('?') ? trimmed : `${trimmed}${tokenQuery}`;
  }
  const clean = trimmed.replace(/^\/+/, '').replace(/^customer_documents\//, '').replace(/^uploads\//, '');
  return `${DOCS_BASE_URL}/customer_documents/${clean}${tokenQuery}`;
}

/**
 * Returns browser-renderable preview URL directly from cPanel server /customer_documents/
 */
export function getFilePreviewUrl(filePath?: string | null): string {
  if (!filePath) return '';
  return getFileUrl(filePath);
}

/**
 * Normalizes customer-upload share URLs to use configured PUBLIC_SITE_URL or current origin.
 */
export function normalizeCustomerUploadShareUrl(rawUrl?: string | null): string {
  const canonicalBase = PUBLIC_SITE_URL || 'https://instant-mudra.onrender.com';
  const raw = String(rawUrl || '').trim();
  if (!raw) return '';
  let clean = raw.replace(/\/(?:TLCPANEL|TELECALLER|FCUPANEL|CRDPANEL|ACCPANEL)\/customer-upload\//gi, '/customer-upload/');
  if (clean.startsWith('/customer-upload/')) {
    clean = `${canonicalBase}${clean}`;
  }
  return clean;
}

/**
 * Generates customer upload share link
 */
export function getCustomerUploadShareUrl(leadId: string | number, shareId: string): string {
  const cleanLeadId = String(leadId || '').replace(/^\/+|\/+$/g, '').replace(/\/+/g, '-').trim();
  const cleanShareId = String(shareId || '').replace(/^\/+|\/+$/g, '').trim();
  const base = PUBLIC_SITE_URL || 'https://instant-mudra.onrender.com';
  return `${base}/customer-upload/${cleanLeadId}/${cleanShareId}`;
}

// In-flight requests map and rapid-click cooldown map
const inFlightRequests = new Map<string, Promise<Response>>();
const recentCooldown = new Map<string, { time: number; response: Response }>();

/**
 * Helper to fetch directly with API_BASE_URL and authentication headers (No fallback URLs)
 */
export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const method = String(options.method || 'GET').toUpperCase();
  const rawBody = typeof options.body === 'string' ? options.body : (options.body ? JSON.stringify(options.body) : '');
  const reqKey = `${method}:${endpoint}:${rawBody}`;

  // 1. In-flight request deduplication for concurrent GET calls
  if (method === 'GET' && inFlightRequests.has(reqKey)) {
    const activePromise = inFlightRequests.get(reqKey)!;
    const res = await activePromise;
    return res.clone();
  }

  // 2. Rapid click debounce / cooldown guard for state-changing calls (within 1000ms)
  if (method !== 'GET') {
    const lastDone = recentCooldown.get(reqKey);
    if (lastDone && (Date.now() - lastDone.time < 1000)) {
      return lastDone.response.clone();
    }
  }

  let token = typeof window !== 'undefined'
    ? (
      sessionStorage.getItem('telecaller_token') ||
      localStorage.getItem('telecaller_token') ||
      sessionStorage.getItem('fcu_auth_token') ||
      localStorage.getItem('fcu_auth_token') ||
      sessionStorage.getItem('credit_token') ||
      localStorage.getItem('credit_token') ||
      sessionStorage.getItem('account_token') ||
      localStorage.getItem('account_token') ||
      sessionStorage.getItem('friendlysalary-auth') ||
      localStorage.getItem('friendlysalary-auth')
    )
    : null;

  if ((!token || token === 'pending') && typeof window !== 'undefined') {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      let urlToken = urlParams.get('telecaller_token') ||
        urlParams.get('fcu_auth_token') ||
        urlParams.get('credit_token') ||
        urlParams.get('account_token') ||
        urlParams.get('token') ||
        urlParams.get('auth_token') ||
        urlParams.get('access_token');

      if (!urlToken) {
        const rawUser = urlParams.get('telecaller_user') ||
          urlParams.get('fcu_auth_user') ||
          urlParams.get('credit_user') ||
          urlParams.get('account_user') ||
          urlParams.get('user') ||
          urlParams.get('data');
        if (rawUser) {
          try {
            const userObj = JSON.parse(rawUser);
            if (userObj && userObj.token) {
              urlToken = userObj.token;
              const uStr = JSON.stringify(userObj);
              localStorage.setItem('telecaller_user', uStr);
              sessionStorage.setItem('telecaller_user', uStr);
            }
          } catch (_) { }
        }
      }

      if (urlToken) {
        token = urlToken;
        sessionStorage.setItem('telecaller_token', urlToken);
        localStorage.setItem('telecaller_token', urlToken);
        sessionStorage.setItem('telecaller_authenticated', 'true');
        localStorage.setItem('telecaller_authenticated', 'true');
      }
    } catch (_) { }
  }

  let cleanEndpoint = (endpoint || '').trim();

  // If full URL passed (e.g. http://localhost:5000/api/... or https://friendlysalary.site/telecaller/api/...)
  if (cleanEndpoint.startsWith('http://') || cleanEndpoint.startsWith('https://')) {
    try {
      const parsed = new URL(cleanEndpoint);
      cleanEndpoint = parsed.pathname + parsed.search;
    } catch (_) {
      cleanEndpoint = cleanEndpoint.replace(/^https?:\/\/[^\/]+/, '');
    }
  }

  // Strip redundant base prefixes if present in cleanEndpoint
  cleanEndpoint = cleanEndpoint
    .replace(/^\/telecaller\/api/, '')
    .replace(/^\/api/, '');

  cleanEndpoint = cleanEndpoint.startsWith('/') ? cleanEndpoint : `/${cleanEndpoint}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token && token !== 'pending' ? {
      'Authorization': `Bearer ${token}`,
      'x-auth-token': token,
      'x-telecaller-token': token
    } : {}),
    ...(options.headers as Record<string, string> || {}),
  };

  const fetchOptions: RequestInit = {
    ...options,
    headers,
    credentials: 'include',
  };

  const executeFetch = async (): Promise<Response> => {
    let lastError: any = null;
    let lastResponse: Response | null = null;

    for (let i = 0; i < CANDIDATE_API_URLS.length; i++) {
      const baseUrl = CANDIDATE_API_URLS[i];
      const separator = cleanEndpoint.includes('?') ? '&' : '?';
      const finalUrl = (token && token !== 'pending' && !cleanEndpoint.includes('telecaller_token='))
        ? `${baseUrl}${cleanEndpoint}${separator}telecaller_token=${encodeURIComponent(token)}`
        : `${baseUrl}${cleanEndpoint}`;

      const controller = new AbortController();
      const isLongRunning = /\/(?:check-crif|check-cibil|check-experian|analyze-|bank-statement|upload|digilocker)/i.test(cleanEndpoint);
      const isTelecallerRequest = /\/telecaller(?:\/|$)/i.test(cleanEndpoint);
      const reqTimeoutMs = Number((options as any)?.timeoutMs) || (isLongRunning || isTelecallerRequest ? 90000 : 30000);
      const timeoutId = setTimeout(() => controller.abort(), reqTimeoutMs);
      const externalSignal = fetchOptions.signal;
      if (externalSignal) {
        if (externalSignal.aborted) controller.abort();
        else externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
      }

      try {
        const res = await fetch(finalUrl, { ...fetchOptions, signal: controller.signal });
        clearTimeout(timeoutId);

        // The staff JWT expires after eight hours. If a protected request returns
        // 401, discard the stale session and let the app return to the login screen
        // instead of leaving every data view stuck in an empty/loading state.
        if (res.status === 401 && token && token !== 'pending' && typeof window !== 'undefined') {
          [sessionStorage, localStorage].forEach((storage) => {
            [
              'telecaller_token', 'telecaller_user', 'telecaller_authenticated',
              'fcu_auth_token', 'fcu_auth_user', 'credit_token', 'credit_user',
              'account_token', 'account_user', 'friendlysalary-auth'
            ].forEach((key) => storage.removeItem(key));
          });
          window.dispatchEvent(new Event('friendlysalary-auth-expired'));
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();

        // If response is JSON (2xx or application-level 4xx/500 JSON error), verify it isn't HTML and return immediately
        if (contentType.includes('application/json')) {
          const jsonCheckText = await res.clone().text().catch(() => '');
          const isValidJsonStart = jsonCheckText.trim().length > 0 && !jsonCheckText.trim().startsWith('<');
          const hasCallbackErr = jsonCheckText.includes('User callback error') || jsonCheckText.includes('Callback error');
          if (isValidJsonStart && !hasCallbackErr && res.status !== 404 && res.status !== 502 && res.status !== 503) {
            return res;
          }
        }

        // Clone to inspect text for "User callback error", HTML error pages, or non-JSON payloads
        const textClone = await res.clone().text().catch(() => '');
        const trimmedLower = textClone.trim().toLowerCase();
        const isUserCallbackError = textClone.includes('User callback error') || textClone.includes('Callback error');
        const isHtmlPage =
          contentType.includes('text/html') ||
          trimmedLower.startsWith('<!doctype') ||
          trimmedLower.startsWith('<html') ||
          trimmedLower.startsWith('<') ||
          textClone.includes('Cannot GET') ||
          textClone.includes('Cannot POST');

        if (
          isUserCallbackError ||
          isHtmlPage ||
          res.status === 404 ||
          res.status === 502 ||
          res.status === 503 ||
          (!contentType.includes('application/json') && (res.status < 200 || res.status >= 400))
        ) {
          lastResponse = res;
          console.warn(`[apiFetch] Candidate ${baseUrl}${cleanEndpoint} returned non-JSON/error (status ${res.status}): ${textClone.slice(0, 80)}. Trying next candidate...`);
          continue;
        }

        // For legitimate application responses (e.g. 401 Unauthorized, 400 with valid JSON errors), return directly
        return res;
      } catch (err: any) {
        clearTimeout(timeoutId);
        lastError = err?.name === 'AbortError' ? new Error(`Request timed out after ${Math.round(reqTimeoutMs / 1000)}s (${baseUrl}${cleanEndpoint})`) : err;
        console.warn(`[apiFetch] Candidate ${baseUrl}${cleanEndpoint} failed:`, lastError?.message || err);
      }
    }

    if (lastResponse) {
      const isHtml = lastResponse.headers.get('content-type')?.includes('text/html') ||
                     (await lastResponse.clone().text().catch(() => '')).trim().startsWith('<');
      if (isHtml || !lastResponse.headers.get('content-type')?.includes('application/json')) {
        return new Response(
          JSON.stringify({
            status: 'error',
            success: false,
            message: `Server returned error (${lastResponse.status}). Please try again.`
          }),
          {
            status: lastResponse.status || 500,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }
      return lastResponse;
    }
    throw lastError || new Error(`Unable to connect to server (${cleanEndpoint})`);
  };

  const runPromise = executeFetch();
  if (method === 'GET') {
    inFlightRequests.set(reqKey, runPromise);
  }

  try {
    const res = await runPromise;
    if (method !== 'GET') {
      recentCooldown.set(reqKey, { time: Date.now(), response: res.clone() });
    }
    return res;
  } finally {
    if (method === 'GET') {
      inFlightRequests.delete(reqKey);
    }
  }
}
