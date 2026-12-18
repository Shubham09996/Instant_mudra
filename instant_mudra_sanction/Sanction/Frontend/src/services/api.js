// Frontend API Service - Connected to Instant Mudra Sanction Backend Server
export const BACKEND_URL = (
  typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? (import.meta.env.VITE_BACKEND_URL && import.meta.env.VITE_BACKEND_URL.includes('localhost') ? '' : (import.meta.env.VITE_BACKEND_URL || ''))
    : (import.meta.env.VITE_BACKEND_URL || 'https://instant-mudra-4.onrender.com')
).replace(/\/+$/, '');

export const API_BASE = `${BACKEND_URL}/api`;

export function resolveBackendUrl(urlOrPath) {
  if (!urlOrPath) return '';
  if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://') || urlOrPath.startsWith('data:') || urlOrPath.startsWith('blob:')) {
    return urlOrPath;
  }
  const clean = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${BACKEND_URL}${clean}`;
}

export function resolveDocumentUrl(urlOrPath) {
  if (!urlOrPath) return '';
  if (urlOrPath.startsWith('data:') || urlOrPath.startsWith('blob:')) return urlOrPath;
  const raw = String(urlOrPath).trim();
  const lowerRaw = raw.toLowerCase();
  const isRemoteHost =
    lowerRaw.includes('res.cloudinary.com') ||
    lowerRaw.includes('geetpay.in') ||
    lowerRaw.includes('amazonaws.com');
  const isProxiedPdf = isRemoteHost && (
    /\.pdf(\?|$)/i.test(raw) ||
    raw.includes('/raw/') ||
    lowerRaw.includes('bsa_report') ||
    lowerRaw.includes('crif_report') ||
    lowerRaw.includes('cibil_report') ||
    lowerRaw.includes('bankstatement') ||
    lowerRaw.includes('sanction') ||
    lowerRaw.includes('agreement')
  );
  const base = isProxiedPdf
    ? `${BACKEND_URL}/api/documents/proxy?url=${encodeURIComponent(raw)}`
    : resolveBackendUrl(raw);
  const delim = base.includes('?') ? '&' : '?';
  const token = getAuthToken();
  let full = `${base}${delim}client_key=FriendlySalarySecureClient2026!`;
  if (token) {
    full += `&token=${encodeURIComponent(token)}`;
  }
  return full;
}

const CLIENT_SECURITY_KEY = 'FriendlySalarySecureClient2026!';

export function getAuthToken() {
  return localStorage.getItem('friendly_salary_token') || localStorage.getItem('credit_token') || '';
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('friendly_salary_token', token);
    localStorage.setItem('credit_token', token);
  }
}

export function clearAuthToken() {
  localStorage.removeItem('friendly_salary_token');
  localStorage.removeItem('credit_token');
  localStorage.removeItem('friendly_salary_user');
}

export function getStoredUser() {
  try {
    const u = localStorage.getItem('friendly_salary_user');
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  if (user) {
    localStorage.setItem('friendly_salary_user', JSON.stringify(user));
  }
}

async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Accept': 'application/json',
    'x-client-key': CLIENT_SECURITY_KEY,
    ...(options.headers || {})
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  try {
    const res = await fetch(url, {
      credentials: 'include',
      ...options,
      headers
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      if (res.status === 401 && !endpoint.includes('/login') && !endpoint.includes('/verify-otp')) {
        clearAuthToken();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('fs:unauthorized'));
        }
      }
      const errMessage = data?.message || `Request failed with status ${res.status}`;
      return { success: false, error: errMessage, status: res.status, data };
    }

    return { success: true, data };
  } catch (err) {
    console.error(`[API Error] ${endpoint}:`, err);
    return { success: false, error: err.message || 'Network connection failed' };
  }
}

// 1. Authentication
export async function loginUser(email, password) {
  const res = await apiRequest('/credit-management/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });

  if (res.success && res.data?.token) {
    setAuthToken(res.data.token);
    if (res.data.user || res.data.data) {
      setStoredUser(res.data.user || res.data.data);
    }
  }
  return res;
}

export async function logoutUser() {
  clearAuthToken();
  return apiRequest('/auth/logout', { method: 'POST' });
}

export async function checkSession() {
  return apiRequest('/credit-management/session');
}

// 2. Leads Management
export async function fetchAllLeads() {
  const res = await apiRequest('/credit-management/leads?type=all');
  if (res && res.success) {
    if (Array.isArray(res.data?.data)) return res.data.data;
    if (Array.isArray(res.data?.leads)) return res.data.leads;
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.leads)) return res.leads;
  }
  return [];
}

export async function fetchRejectedLeads() {
  const res = await apiRequest('/credit-management/leads?type=rejected');
  if (res && res.success) {
    if (Array.isArray(res.data?.data)) return res.data.data;
    if (Array.isArray(res.data?.leads)) return res.data.leads;
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.leads)) return res.leads;
  }
  return [];
}

export async function fetchBranches() {
  const res = await apiRequest('/credit-management/branches');
  if (res && res.success) {
    if (Array.isArray(res.data?.data)) return res.data.data;
    if (Array.isArray(res.data)) return res.data;
  }
  return [];
}

export async function fetchLeadDetail(leadId, forceRefresh = false) {
  if (!leadId || leadId === 'undefined' || leadId === 'null') {
    return null;
  }
  const cleanId = String(leadId).trim();
  const res = await apiRequest(
    `/credit-management/leads/${cleanId}${forceRefresh ? `?refresh=true&_t=${Date.now()}` : ''}`
  );
  if (!res.success && res.status === 403) {
    return { __forbidden: true, message: res.error || 'Access Denied: This lead is not assigned to you.' };
  }
  if (res.success && res.data?.data && typeof res.data.data === 'object') {
    return res.data.data;
  }
  if (res.success && res.data && typeof res.data === 'object' && (res.data.id || res.data.name)) {
    return res.data;
  }
  return null;
}

export async function universalSearchLeads(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const res = await apiRequest(`/credit-management/universal-search?q=${encodeURIComponent(q)}`);
  if (!res.success) {
    throw new Error(res.error || 'Universal search failed');
  }
  if (Array.isArray(res.data?.data)) return res.data.data;
  if (Array.isArray(res.data)) return res.data;
  return [];
}

export async function updateLeadStatus(leadId, status, remarks = '', extraData = {}) {
  const payload = typeof remarks === 'object' && remarks !== null
    ? { status, ...remarks }
    : { status, remarks, ...extraData };
  return apiRequest(`/credit-management/leads/${leadId}/status`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function updateLeadField(leadId, field, value) {
  return apiRequest(`/credit-management/leads/${leadId}/update-field`, {
    method: 'POST',
    body: JSON.stringify({ field, value })
  });
}

export async function updateLeadFields(leadId, fields) {
  return apiRequest(`/credit-management/leads/${leadId}/update-field`, {
    method: 'POST',
    body: JSON.stringify({ fields })
  });
}

// 3. Documents
export async function fetchLeadDocuments(userId) {
  const res = await apiRequest(`/credit-management/leads/${encodeURIComponent(userId)}/documents?refresh=true&_t=${Date.now()}`);
  if (res.success) {
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.data?.data)) return res.data.data;
    if (Array.isArray(res.data?.documents)) return res.data.documents;
    if (Array.isArray(res.data?.data?.documents)) return res.data.data.documents;
  }
  return [];
}

export async function verifyLeadDocument(userId, documentId, status, remarks = '', verifierName = null) {
  const actorName = verifierName || getStoredUser()?.name || 'Sanction Officer';
  return apiRequest(`/credit-management/leads/${userId}/documents/${documentId}/verify`, {
    method: 'POST',
    body: JSON.stringify({ status, remarks, verifierName: actorName })
  });
}

export async function fetchSanctionOfficers() {
  const res = await apiRequest('/credit-management/sanction-officers');
  if (res.success) {
    return Array.isArray(res.data?.officers) ? res.data.officers : (Array.isArray(res.data?.data) ? res.data.data : []);
  }
  return [];
}

export async function uploadLeadDocument(leadId, formData) {
  return apiRequest(`/credit-management/leads/${encodeURIComponent(leadId)}/documents/upload`, {
    method: 'POST',
    body: formData
  });
}

export async function updateLeadDocumentPassword(leadId, documentId, password) {
  const numericId = String(documentId || '').replace(/[^\d]/g, '') || encodeURIComponent(String(documentId || ''));
  return apiRequest(`/credit-management/leads/${encodeURIComponent(leadId)}/documents/${numericId}/password`, {
    method: 'POST',
    body: JSON.stringify({ password })
  });
}

// 4. Credit Bureau
export async function fetchCreditBureau(leadId) {
  const res = await apiRequest(`/credit-management/leads/${leadId}/credit-bureau`);
  return res.success ? (res.data?.data || res.data) : null;
}

// 5. Customer Banking & eNACH
export async function fetchBankAccounts(leadId) {
  const res = await apiRequest(`/credit-management/leads/${leadId}/bank-accounts`);
  return res.success ? (res.data?.data || res.data) : [];
}

export async function fetchEnachDetails(leadId) {
  const res = await apiRequest(`/credit-management/leads/${leadId}/enach`);
  return res.success ? (res.data?.data || res.data) : null;
}

export async function createEnachMandate(leadId, payload = {}) {
  return apiRequest(`/credit-management/leads/${leadId}/enach/create`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function syncEnachStatus(leadId, payload = {}) {
  return apiRequest(`/credit-management/leads/${leadId}/enach/sync`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function resendEnachNotification(leadId, payload = {}) {
  return apiRequest(`/credit-management/leads/${leadId}/enach/resend`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function cancelEnachSubscription(leadId, payload = {}) {
  return apiRequest(`/credit-management/leads/${leadId}/enach/cancel-subscription`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function addEnachBankAccount(leadId, payload = {}) {
  return apiRequest(`/credit-management/leads/${leadId}/enach/bank-accounts`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function deleteEnachBankAccount(leadId, accountId) {
  return apiRequest(`/credit-management/leads/${leadId}/bank-accounts/${accountId}/delete`, {
    method: 'POST'
  });
}

export async function fetchCustomerContacts(leadId) {
  const res = await apiRequest(`/credit-management/leads/${leadId}/customer-contacts`);
  return res.success ? (res.data?.data || res.data) : [];
}

// Reference Contacts Management
export async function addLeadReference(leadId, refData) {
  return await apiRequest(`/credit-management/leads/${encodeURIComponent(leadId)}/references`, {
    method: 'POST',
    body: JSON.stringify(refData)
  });
}

export async function deleteLeadReference(leadId, refId) {
  return await apiRequest(`/credit-management/leads/${encodeURIComponent(leadId)}/references/${encodeURIComponent(refId)}`, {
    method: 'DELETE'
  });
}

// 6. CAM & Decision
export async function saveCamDetails(leadId, camData) {
  return apiRequest(`/credit-management/leads/${leadId}/cam-save`, {
    method: 'POST',
    body: JSON.stringify(camData)
  });
}

// 7. Sanction Letter & Legal Agreements
export async function sendSanctionLetter(loanId, payload = {}) {
  return apiRequest('/notifications/send-sanction', {
    method: 'POST',
    body: JSON.stringify({ loanId, ...payload })
  });
}

export async function fetchSanctionStatus(leadId, cycle = null) {
  if (!leadId) return null;
  const query = cycle ? `?cycle=${encodeURIComponent(cycle)}` : '';
  const res = await apiRequest(`/sanction-letter/status/${encodeURIComponent(leadId)}${query}`);
  return res.success ? res.data : null;
}

export async function syncDigioSanctionStatus(leadId, documentId = null, cycle = null) {
  if (!leadId) return null;
  const query = cycle ? `?cycle=${encodeURIComponent(cycle)}` : '';
  const res = await apiRequest(`/sanction-letter/sync-digio/${encodeURIComponent(leadId)}${query}`, {
    method: 'POST',
    body: JSON.stringify({ leadId, documentId, cycle })
  });
  if (res.success && res.data) {
    return res.data;
  }
  return {
    success: false,
    message: res.error || res.data?.message || 'Failed to sync with Digio.'
  };
}

export async function sendLoanAgreement(leadId, payload = {}) {
  return apiRequest('/loan-agreements/send', {
    method: 'POST',
    body: JSON.stringify({ leadId, ...payload })
  });
}

export async function fetchAgreementStatus(leadId, cycle = null) {
  if (!leadId) return null;
  const query = cycle ? `?cycle=${encodeURIComponent(cycle)}` : '';
  const res = await apiRequest(`/loan-agreements/status/${encodeURIComponent(leadId)}${query}`);
  return res.success ? res.data : null;
}

export async function sendVideoKycLink(leadId, payload = {}) {
  return apiRequest('/video-kyc/send-link', {
    method: 'POST',
    body: JSON.stringify({ leadId, ...payload })
  });
}

export async function fetchVideoKycStatus(leadId, cycle) {
  if (!leadId) return null;
  const cleanId = String(leadId).trim();
  const query = cycle ? `?cycle=${encodeURIComponent(cycle)}` : '';
  const res = await apiRequest(`/video-kyc/status/${encodeURIComponent(cleanId)}${query}`);
  return res.success ? res.data : null;
}

export async function reviewVideoKyc(payload) {
  return apiRequest('/video-kyc/review', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function uploadManualVideoKycFile(leadId, formData) {
  const cleanId = String(leadId).replace(/^LEAD-?/i, '');
  return apiRequest(`/video-kyc/manual-upload/${cleanId}`, {
    method: 'POST',
    body: formData
  });
}

// 8. Application Logs History
export async function fetchLeadLogs(userId) {
  const res = await apiRequest(`/credit-management/leads/${userId}/logs`);
  return res.success ? (res.data?.data || res.data?.logs || res.data) : [];
}

// 9. Bank Statement Analyzer
export async function fetchBankStatementSource(leadId) {
  return apiRequest(`/credit-management/bank-statement/source/${leadId}`);
}

export async function uploadBankStatementFile(leadId, formData) {
  return apiRequest(`/credit-management/bank-statement/upload/${leadId}`, {
    method: 'POST',
    body: formData
  });
}

export async function analyzeBankStatement(leadId, payload = {}) {
  return apiRequest(`/credit-management/bank-statement/analyze/${leadId}`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function checkBankStatementStatus(requestId) {
  return apiRequest(`/credit-management/bank-statement/status/${requestId}`);
}

export async function getLatestBankStatementAnalysis(leadId) {
  return apiRequest(`/credit-management/bank-statement/latest/${leadId}`);
}

// 10. Referral & Reference Call Recordings
export async function fetchReferralRecordings(leadId) {
  const res = await apiRequest(`/credit-management/leads/${leadId}/referral-recordings`);
  if (res.success && Array.isArray(res.data?.data)) return res.data.data;
  if (res.success && Array.isArray(res.data)) return res.data;
  return [];
}

export async function uploadReferralRecording(leadId, formData) {
  return apiRequest(`/credit-management/leads/${leadId}/referral-recordings`, {
    method: 'POST',
    body: formData
  });
}

export async function deleteReferralRecording(leadId, recordingId) {
  return apiRequest(`/credit-management/leads/${leadId}/referral-recordings/${recordingId}`, {
    method: 'DELETE'
  });
}

