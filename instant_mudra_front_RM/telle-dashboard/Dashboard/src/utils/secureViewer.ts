/**
 * Zero-Trust Secure Document Viewer Helper
 * 
 * Implements address bar URL masking, cryptographic ticket generation, 
 * in-memory blob streaming, and unauthorized access blocking.
 */

export interface SecureDocPayload {
  id?: string | number;
  name: string;
  url: string;
  fileName?: string;
  fileFormat?: string;
  defaultPassword?: string;
  expiresAt?: number;
  type?: string;
  uploadedBy?: string;
  uploadedOn?: string;
  isModifiedOrEdited?: boolean;
  metaSoftware?: string;
  metaCreator?: string;
}

/**
 * Generate a 32-character cryptographic random hex ticket
 */
export function generateSecureTicket(byteCount = 16): string {
  const arr = new Uint8Array(byteCount);
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < byteCount; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generate a 16-character random hex salt for URL obfuscation
 */
export function generateRandomSalt(): string {
  return generateSecureTicket(8);
}

/**
 * Get active authentication token from session or local storage
 */
export function getStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    sessionStorage.getItem('telecaller_token') ||
    localStorage.getItem('telecaller_token') ||
    sessionStorage.getItem('token') ||
    localStorage.getItem('token') ||
    sessionStorage.getItem('friendlysalary-auth') ||
    localStorage.getItem('friendlysalary-auth') ||
    sessionStorage.getItem('fcu_auth_token') ||
    localStorage.getItem('fcu_auth_token') ||
    sessionStorage.getItem('credit_token') ||
    localStorage.getItem('credit_token') ||
    sessionStorage.getItem('account_token') ||
    localStorage.getItem('account_token') ||
    null
  );
}

/**
 * Check if the current browser session has an active authenticated staff token
 */
export function isUserAuthenticated(): boolean {
  return Boolean(getStoredAuthToken());
}

/**
 * Sanitize and mask raw storage filenames (e.g. 30_selfie_1792390431537.webp)
 * into professional, clean KYC document titles without leaking applicant IDs or storage timestamps.
 */
export function sanitizeDocumentTitle(rawName?: string, rawType?: string): string {
  const combined = `${rawType || ''} ${rawName || ''}`.toLowerCase();

  // 1. Live Selfie / Customer Photo / Face Match
  if (combined.includes('selfie') || combined.includes('live_photo') || combined.includes('customer_photo') || combined.includes('face_match') || combined.includes('live_pic')) {
    return 'Customer Live Selfie / Photo';
  }

  // 2. Aadhaar variants
  if (combined.includes('aadhaar_photo') || combined.includes('aadhar_photo') || combined.includes('uidai_photo') || combined.includes('uidai_selfie') || combined.includes('aadhar uidai selfie')) {
    return 'Aadhar UIDAI Selfie';
  }
  if (combined.includes('aadhaar_card_front') || combined.includes('aadhaar_front') || combined.includes('aadhar_front') || combined.includes('aadhar_card_front') || combined.includes('front')) {
    if (combined.includes('aadhaar') || combined.includes('aadhar')) {
      return 'Aadhaar Card Front';
    }
  }
  if (combined.includes('aadhaar_card_back') || combined.includes('aadhaar_back') || combined.includes('aadhar_back') || combined.includes('aadhar_card_back') || combined.includes('back')) {
    if (combined.includes('aadhaar') || combined.includes('aadhar')) {
      return 'Aadhaar Card Back';
    }
  }
  if (combined.includes('aadhaar') || combined.includes('aadhar') || combined.includes('uidai')) {
    return 'Aadhaar Identity Card';
  }

  // 3. PAN Card
  if (combined.includes('pan_card') || combined.includes('pancard') || combined.includes('nsdl') || (combined.includes('pan') && !combined.includes('company') && !combined.includes('panel'))) {
    return 'PAN Card';
  }

  // 4. Salary Slip
  if (combined.includes('salary') || combined.includes('slip') || combined.includes('payslip')) {
    return 'Salary Slip';
  }

  // 5. Bank Statement
  if (combined.includes('statement') || combined.includes('bank_statement') || combined.includes('bank') || combined.includes('passbook')) {
    return 'Bank Account Statement';
  }

  // 6. Cheque
  if (combined.includes('cheque') || combined.includes('check')) {
    return 'Cancelled Cheque';
  }

  // 7. Driving License
  if (combined.includes('driving') || combined.includes('license') || combined.includes('licence') || combined.includes('dl')) {
    return 'Driving License';
  }

  // 8. Voter ID
  if (combined.includes('voter') || combined.includes('epic') || combined.includes('election')) {
    return 'Voter ID Card';
  }

  // 9. Passport
  if (combined.includes('passport')) {
    return 'Passport';
  }

  // 10. Sanction Letter & Loan Agreement
  if (combined.includes('sanction')) {
    return 'Sanction Letter';
  }
  if (combined.includes('agreement') || combined.includes('loan_doc')) {
    return 'Loan Agreement';
  }

  // 11. Signature
  if (combined.includes('sign') || combined.includes('signature')) {
    return 'Customer Signature';
  }

  // 12. Income Tax / ITR / Form 16
  if (combined.includes('itr') || combined.includes('form16') || combined.includes('form_16') || combined.includes('tax')) {
    return 'Income Tax Return (ITR)';
  }

  // 13. Utility / Electricity Bill / Address Proof
  if (combined.includes('utility') || combined.includes('electricity') || combined.includes('bill') || combined.includes('rent') || combined.includes('water') || combined.includes('gas')) {
    return 'Utility / Address Proof Bill';
  }

  // 14. Bureau Report
  if (combined.includes('cibil') || combined.includes('crif') || combined.includes('experian') || combined.includes('bureau')) {
    return 'Credit Bureau Verification Report';
  }

  // 15. General Photo
  if (combined.includes('photo') || combined.includes('picture') || combined.includes('image')) {
    return 'Customer Live Photo';
  }

  // Fallback: Strip leading user ID, timestamp numbers, and file extensions
  if (rawName) {
    const stripped = rawName
      .replace(/^[\w\-]*\d+_/g, '') // remove 30_ or GP-30_ prefix
      .replace(/_\d{9,15}(\.[a-zA-Z0-9]+)?$/g, '') // remove timestamp suffix
      .replace(/\.[a-zA-Z0-9]+$/g, '') // remove extension
      .replace(/[_-]+/g, ' ')
      .replace(/\d+/g, '')
      .trim();

    if (stripped && !['document', 'doc', 'file', 'image', 'undefined', 'null'].includes(stripped.toLowerCase())) {
      return stripped.replace(/\b\w/g, c => c.toUpperCase());
    }
  }

  return 'Verified KYC Document';
}

/**
 * Store document payload under gp_doc_vault_${randomTicket} in both sessionStorage and localStorage
 * with a 20-minute expiration timestamp
 */
export function storeSecureDocumentPayload(ticket: string, doc: SecureDocPayload): SecureDocPayload {
  const expiresAt = Date.now() + 20 * 60 * 1000; // 20 minutes from now

  const rawUrl = doc.url || '';
  const cleanExt = rawUrl.split('?')[0].split('#')[0].split('.').pop()?.toUpperCase() || 
    (doc.name.toLowerCase().includes('.pdf') ? 'PDF' : 'IMAGE');

  const fileFormat = doc.fileFormat || 
    (cleanExt === 'PDF' ? 'PDF' : ['JPG', 'JPEG', 'PNG', 'WEBP', 'SVG'].includes(cleanExt) ? cleanExt : 'DOCUMENT');

  const maskedTitle = sanitizeDocumentTitle(doc.name, doc.type);
  const cleanFormat = fileFormat.toUpperCase();

  const payload: SecureDocPayload = {
    id: doc.id || ticket.substring(0, 8),
    name: maskedTitle,
    url: doc.url,
    fileName: `${maskedTitle} (${cleanFormat})`,
    fileFormat: cleanFormat,
    defaultPassword: doc.defaultPassword || (doc as any).filePassword || '',
    expiresAt,
    type: maskedTitle,
    uploadedBy: doc.uploadedBy,
    uploadedOn: doc.uploadedOn,
    isModifiedOrEdited: doc.isModifiedOrEdited,
    metaSoftware: doc.metaSoftware,
    metaCreator: doc.metaCreator
  };

  const key = `gp_doc_vault_${ticket}`;
  const serialized = JSON.stringify(payload);

  try {
    sessionStorage.setItem(key, serialized);
  } catch (_) {}
  try {
    localStorage.setItem(key, serialized);
  } catch (_) {}

  return payload;
}

/**
 * Retrieve cached document payload by ticket, checking expiration
 */
export function getSecureDocumentPayload(ticket: string): { payload: SecureDocPayload | null; isExpired: boolean } {
  if (!ticket) return { payload: null, isExpired: false };
  const key = `gp_doc_vault_${ticket}`;

  let raw = '';
  try {
    raw = sessionStorage.getItem(key) || localStorage.getItem(key) || '';
  } catch (_) {}

  if (!raw) return { payload: null, isExpired: false };

  try {
    const payload: SecureDocPayload = JSON.parse(raw);
    if (!payload || !payload.expiresAt) return { payload: null, isExpired: false };

    if (Date.now() > payload.expiresAt) {
      // Clean up expired ticket
      try { sessionStorage.removeItem(key); } catch (_) {}
      try { localStorage.removeItem(key); } catch (_) {}
      return { payload, isExpired: true };
    }

    return { payload, isExpired: false };
  } catch (_) {
    return { payload: null, isExpired: false };
  }
}

/**
 * Intercept document opening and open in a new tab with address bar masking:
 * domain.com/document-preview?ref=<random32CharHex>&s=<randomSalt>
 */
export function openSecureExternalViewer(doc: SecureDocPayload): void {
  if (!doc || !doc.url) return;

  const ticket = generateSecureTicket(16); // 32 hex chars
  const salt = generateRandomSalt();       // 16 hex chars

  storeSecureDocumentPayload(ticket, doc);

  // Determine current path prefix (handles /TLCPANEL/ or root /)
  const currentPath = typeof window !== 'undefined' ? (window.location.pathname || '') : '';
  let previewPath = '/document-preview';
  if (currentPath.includes('/TLCPANEL')) {
    previewPath = '/TLCPANEL/document-preview';
  }

  const queryParams = new URLSearchParams();
  queryParams.set('ref', ticket);
  queryParams.set('s', salt);

  const targetUrl = `${window.location.origin}${previewPath}?${queryParams.toString()}`;

  window.open(targetUrl, '_blank', 'noopener,noreferrer');
}

/**
 * Download a file in-memory as a blob without exposing server URL in address bar or downloads
 */
export async function downloadSecureBlob(url: string, fileName: string): Promise<void> {
  const token = getStoredAuthToken();
  const res = await fetch(url, {
    headers: {
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      'x-telecaller-token': token || '',
      'x-auth-token': token || ''
    },
    credentials: 'same-origin'
  });

  if (!res.ok) {
    throw new Error(`Failed to download file (HTTP ${res.status})`);
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName || 'document.pdf';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}
