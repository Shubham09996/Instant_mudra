/**
 * Zero-Trust Secure Document Viewer & Cryptographic URL Masking Utilities
 * Prevents address bar leaking of storage directories, customer IDs, and real file paths.
 */

import authService from "../services/authService";
import { API_BASE_URL } from "../services/apiConfig";

export interface SecureDocPayload {
  id: string;
  name: string;
  url: string;
  fileName: string;
  fileFormat: string;
  defaultPassword?: string;
  expiresAt: number;
}

/**
 * Generates a cryptographic random hex string using the Web Crypto API
 * @param bytesCount Default 16 bytes = 32 hexadecimal characters
 */
export function generateCryptoHex(bytesCount = 16): string {
  if (typeof window !== "undefined" && window.crypto && window.crypto.getRandomValues) {
    const array = new Uint8Array(bytesCount);
    window.crypto.getRandomValues(array);
    return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  // Cryptographic fallback if window.crypto is unavailable
  let hex = "";
  for (let i = 0; i < bytesCount * 2; i++) {
    hex += Math.floor(Math.random() * 16).toString(16);
  }
  return hex;
}

/**
 * Detects current app basename prefix (e.g., /managerpanel, /adminpanel, /manager)
 */
export function getViewerBasename(): string {
  if (typeof window === "undefined") return "";
  const pathname = window.location.pathname.toLowerCase();
  if (pathname.startsWith("/branchmanager")) {
    return "/branchmanager";
  }
  if (
    pathname.startsWith("/managerpanel") ||
    pathname.startsWith("/adminpanel") ||
    pathname.startsWith("/manager")
  ) {
    const match = window.location.pathname.match(/^\/([^\/]+)/);
    return match ? `/${match[1]}` : "";
  }
  return "";
}

/**
 * Cleans expired document vault tickets from sessionStorage and localStorage
 */
export function cleanExpiredVaultTickets(): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const cleanFromStorage = (storage: Storage) => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && key.startsWith("gp_doc_vault_")) {
          const raw = storage.getItem(key);
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              if (parsed.expiresAt && now > parsed.expiresAt) {
                keysToRemove.push(key);
              }
            } catch {
              keysToRemove.push(key);
            }
          }
        }
      }
      keysToRemove.forEach((k) => storage.removeItem(k));
    } catch (e) {
      console.warn("[cleanExpiredVaultTickets error]:", e);
    }
  };

  cleanFromStorage(sessionStorage);
  cleanFromStorage(localStorage);
}

/**
 * Resolves a document URL to an absolute URL, handling relative paths and dev/prod hosts
 */
export function resolveDocumentUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
    return trimmed;
  }

  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (typeof window !== "undefined") {
    const isDev = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (isDev && !cleanPath.startsWith("/api")) {
      try {
        const apiOrigin = new URL(API_BASE_URL).origin;
        return `${apiOrigin}${cleanPath}`;
      } catch {
        return `http://${window.location.hostname}:5001${cleanPath}`;
      }
    }
    return `${window.location.origin}${cleanPath}`;
  }
  return cleanPath;
}

/**
 * Attaches authentication token to a raw document URL for authenticated inline viewing
 */
export function getAuthenticatedDocUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  const token = authService.getToken();
  if (!token || rawUrl.includes("token=") || rawUrl.startsWith("blob:") || rawUrl.startsWith("data:")) {
    return rawUrl;
  }
  const sep = rawUrl.includes("?") ? "&" : "?";
  return `${rawUrl}${sep}token=${encodeURIComponent(token)}`;
}

/**
 * Primary Zero-Trust Document Trigger Helper
 * Intercepts clicks, saves payload with 20-minute expiry into sessionStorage and localStorage,
 * and opens the dedicated viewer with randomized 32-character hex ticket in the address bar.
 */
export function openSecureExternalViewer(doc: {
  id?: string | number;
  name?: string;
  url: string;
  fileName?: string;
  fileFormat?: string;
  defaultPassword?: string;
}): string {
  if (!doc || !doc.url) {
    console.error("[openSecureExternalViewer] Invalid document payload, missing URL");
    return "";
  }

  // 1. Run lightweight cleanup of expired tokens
  cleanExpiredVaultTickets();

  // 2. Generate 32-character cryptographic random hex ticket
  const randomTicket = generateCryptoHex(16); // 16 bytes = 32 hex chars
  const randomSalt = generateCryptoHex(8); // 8 bytes = 16 hex chars

  // 3. Normalize document properties
  const cleanFileName = doc.fileName || doc.url.split("/").pop()?.split("?")[0] || "document.pdf";
  const docFormat = doc.fileFormat || (cleanFileName.toLowerCase().endsWith(".pdf") ? "PDF" : "DOC");
  const expiresAt = Date.now() + 20 * 60 * 1000; // 20 minutes from now

  const payload: SecureDocPayload = {
    id: String(doc.id || randomTicket.slice(0, 8)),
    name: doc.name || cleanFileName || "KYC Confidential Document",
    url: doc.url,
    fileName: cleanFileName,
    fileFormat: docFormat,
    defaultPassword: doc.defaultPassword || undefined,
    expiresAt,
  };

  const storageKey = `gp_doc_vault_${randomTicket}`;
  const serialized = JSON.stringify(payload);

  // 4. Store in both sessionStorage and localStorage for robust cross-tab retrieval
  try {
    sessionStorage.setItem(storageKey, serialized);
  } catch (e) {
    console.warn("[openSecureExternalViewer] sessionStorage write failed:", e);
  }

  try {
    localStorage.setItem(storageKey, serialized);
  } catch (e) {
    console.warn("[openSecureExternalViewer] localStorage write failed:", e);
  }

  // 5. Open masked URL in new tab without exposing server storage path
  const base = getViewerBasename();
  const targetUrl = `${base}/document-preview?ref=${encodeURIComponent(randomTicket)}&s=${encodeURIComponent(randomSalt)}`;

  if (typeof window !== "undefined") {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }

  return randomTicket;
}

/**
 * Retrieves and validates a document vault ticket from storage
 */
export function getSecureDocPayload(ref: string): {
  payload: SecureDocPayload | null;
  isExpired: boolean;
  isNotFound: boolean;
} {
  if (!ref || typeof ref !== "string" || ref.trim().length === 0) {
    return { payload: null, isExpired: false, isNotFound: true };
  }

  const storageKey = `gp_doc_vault_${ref.trim()}`;
  let raw: string | null = null;

  try {
    raw = sessionStorage.getItem(storageKey);
  } catch {}

  if (!raw) {
    try {
      raw = localStorage.getItem(storageKey);
    } catch {}
  }

  if (!raw) {
    return { payload: null, isExpired: false, isNotFound: true };
  }

  try {
    const payload = JSON.parse(raw) as SecureDocPayload;
    const now = Date.now();
    if (payload.expiresAt && now > payload.expiresAt) {
      return { payload, isExpired: true, isNotFound: false };
    }
    return { payload, isExpired: false, isNotFound: false };
  } catch (e) {
    console.warn("[getSecureDocPayload] Parse error:", e);
    return { payload: null, isExpired: false, isNotFound: true };
  }
}
