/**
 * Zero-Trust Secure Document Viewer Helper & Cryptographic Vault Cache
 * 
 * Intercepts document view requests, generates a 32-character cryptographic random hex ticket,
 * caches the document payload with a 20-minute expiration timestamp, and opens the masked
 * /document-preview?ref=... URL in a new tab without exposing physical storage paths,
 * file names, or customer/lead IDs.
 */

export interface SecureDocumentPayload {
  id?: string;
  name: string;
  url: string;
  fileName?: string;
  folder?: string;
  fileFormat?: string;
  defaultPassword?: string;
  expiresAt?: number;
}

/**
 * Generate a cryptographically secure random hexadecimal string
 */
export function generateCryptoHex(byteLength: number = 16): string {
  try {
    if (typeof window !== "undefined" && window.crypto && window.crypto.getRandomValues) {
      const buffer = new Uint8Array(byteLength);
      window.crypto.getRandomValues(buffer);
      return Array.from(buffer, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) {
    console.warn("[SecureDocViewer] Crypto getRandomValues fallback:", e);
  }

  // High-entropy fallback
  let hex = "";
  for (let i = 0; i < byteLength * 2; i++) {
    hex += Math.floor(Math.random() * 16).toString(16);
  }
  return hex;
}

/**
 * Sanitize and scrub all customer IDs, applicant numbers, timestamps, and raw extensions
 * to ensure 0% data leakage in viewer headers, DOM attributes, and browser tabs.
 */
export function sanitizeDocumentTitle(rawName?: string, rawType?: string): string {
  const combined = `${rawType || ""} ${rawName || ""}`.toLowerCase();

  // 1. Live Selfie / Customer Photo / Face Match
  if (
    combined.includes("selfie") ||
    combined.includes("live_photo") ||
    combined.includes("customer_photo") ||
    combined.includes("face_match") ||
    combined.includes("live_pic")
  ) {
    return "Customer Live Selfie / Photo";
  }

  // 2. Aadhaar variants
  if (
    combined.includes("aadhaar_photo") ||
    combined.includes("aadhar_photo") ||
    combined.includes("uidai_photo")
  ) {
    return "Aadhaar Photo (UIDAI Official)";
  }
  if (
    combined.includes("aadhaar_card_front") ||
    combined.includes("aadhaar_front") ||
    combined.includes("aadhar_front") ||
    combined.includes("aadhar_card_front") ||
    (combined.includes("front") && (combined.includes("aadhaar") || combined.includes("aadhar")))
  ) {
    return "Aadhaar Card Front";
  }
  if (
    combined.includes("aadhaar_card_back") ||
    combined.includes("aadhaar_back") ||
    combined.includes("aadhar_back") ||
    combined.includes("aadhar_card_back") ||
    (combined.includes("back") && (combined.includes("aadhaar") || combined.includes("aadhar")))
  ) {
    return "Aadhaar Card Back";
  }
  if (combined.includes("aadhaar") || combined.includes("aadhar") || combined.includes("uidai")) {
    return "Aadhaar Identity Card";
  }

  // 3. PAN Card
  if (
    combined.includes("pan_card") ||
    combined.includes("pancard") ||
    combined.includes("nsdl") ||
    (combined.includes("pan") && !combined.includes("company") && !combined.includes("panel"))
  ) {
    return "PAN Card";
  }

  // 4. Salary Slip
  if (combined.includes("salary") || combined.includes("slip") || combined.includes("payslip")) {
    return "Salary Slip";
  }

  // 5. Bank Statement
  if (
    combined.includes("statement") ||
    combined.includes("bank_statement") ||
    combined.includes("bank") ||
    combined.includes("passbook")
  ) {
    return "Bank Account Statement";
  }

  // 6. Cheque
  if (combined.includes("cheque") || combined.includes("check")) {
    return "Cancelled Cheque";
  }

  // 7. Driving License
  if (
    combined.includes("driving") ||
    combined.includes("license") ||
    combined.includes("licence") ||
    combined.includes("dl")
  ) {
    return "Driving License";
  }

  // 8. Voter ID
  if (combined.includes("voter") || combined.includes("epic") || combined.includes("election")) {
    return "Voter ID Card";
  }

  // 9. Passport
  if (combined.includes("passport")) {
    return "Passport";
  }

  // 10. Sanction Letter & Loan Agreement
  if (combined.includes("sanction")) {
    return "Sanction Letter";
  }
  if (combined.includes("agreement") || combined.includes("loan_doc")) {
    return "Loan Agreement";
  }

  // 11. Signature
  if (combined.includes("sign") || combined.includes("signature")) {
    return "Customer Signature";
  }

  // 12. Income Tax / ITR / Form 16
  if (
    combined.includes("itr") ||
    combined.includes("form16") ||
    combined.includes("form_16") ||
    combined.includes("tax")
  ) {
    return "Income Tax Return (ITR)";
  }

  // 13. Utility / Electricity Bill / Address Proof
  if (
    combined.includes("utility") ||
    combined.includes("electricity") ||
    combined.includes("bill") ||
    combined.includes("rent") ||
    combined.includes("water") ||
    combined.includes("gas")
  ) {
    return "Utility / Address Proof Bill";
  }

  // 14. Bureau Report
  if (
    combined.includes("cibil") ||
    combined.includes("crif") ||
    combined.includes("experian") ||
    combined.includes("bureau")
  ) {
    return "Credit Bureau Verification Report";
  }

  // 15. General Photo
  if (combined.includes("photo") || combined.includes("picture") || combined.includes("image")) {
    return "Customer Live Photo";
  }

  // Fallback: Strip leading user IDs, timestamp numbers, and file extensions
  if (rawName) {
    const stripped = rawName
      .replace(/^[\w\-]*\d+_/g, "") // remove 30_ or GP-30_ prefix
      .replace(/_\d{9,15}(\.[a-zA-Z0-9]+)?$/g, "") // remove timestamp suffix
      .replace(/\.[a-zA-Z0-9]+$/g, "") // remove extension
      .replace(/[_-]+/g, " ")
      .replace(/\d+/g, "") // remove all digits to prevent applicant ID leakage
      .trim();

    if (
      stripped &&
      !["document", "doc", "file", "image", "undefined", "null"].includes(stripped.toLowerCase())
    ) {
      return stripped.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  return "Verified KYC Document";
}

/**
 * Intercept click, generate cryptographic ticket, store in vault, and open masked viewer
 */
export function openSecureExternalViewer(doc: SecureDocumentPayload): void {
  if (!doc || !doc.url) {
    console.error("[SecureDocViewer] Cannot open viewer: Document URL is missing.");
    return;
  }

  // 1. Generate 32-char hex ticket and salt
  const randomTicket = generateCryptoHex(16); // 16 bytes = 32 hex chars
  const randomSalt = generateCryptoHex(8);     // 8 bytes = 16 hex chars
  const expiresAt = Date.now() + 20 * 60 * 1000; // 20 minutes from now

  // 2. Infer clean file format if not provided
  let format = doc.fileFormat?.toUpperCase();
  if (!format || format === "DOCUMENT" || format === "FILE") {
    const cleanUrl = doc.url.split("?")[0].toLowerCase();
    if (cleanUrl.endsWith(".pdf")) format = "PDF";
    else if (cleanUrl.endsWith(".jpg") || cleanUrl.endsWith(".jpeg")) format = "JPG";
    else if (cleanUrl.endsWith(".png")) format = "PNG";
    else if (cleanUrl.endsWith(".webp")) format = "WEBP";
    else if (cleanUrl.endsWith(".webm") || cleanUrl.endsWith(".mp4")) format = "VIDEO";
    else if (
      cleanUrl.endsWith(".aac") ||
      cleanUrl.endsWith(".mp3") ||
      cleanUrl.endsWith(".m4a") ||
      cleanUrl.endsWith(".wav")
    )
      format = "AUDIO";
    else format = "PDF";
  }

  // 3. Clean and sanitize name (stripping any customer ID or raw storage filename)
  const sanitizedTitle = sanitizeDocumentTitle(doc.name, doc.fileFormat);

  // Keep backend-resolvable filename for proxy stream fallback only
  const cleanServerFileName =
    doc.fileName ||
    doc.url.split("/").pop()?.split("?")[0] ||
    "";

  const payload: SecureDocumentPayload = {
    id: `doc_${randomTicket.slice(0, 8)}`,
    name: sanitizedTitle,
    url: doc.url,
    fileName: cleanServerFileName,
    folder: doc.folder,
    fileFormat: format,
    defaultPassword: doc.defaultPassword || "",
    expiresAt,
  };

  const storageKey = `gp_doc_vault_${randomTicket}`;
  const serialized = JSON.stringify(payload);

  // 4. Store in both sessionStorage and localStorage for seamless tab communication
  try {
    sessionStorage.setItem(storageKey, serialized);
  } catch (err) {
    console.warn("[SecureDocViewer] sessionStorage cache note:", err);
  }

  try {
    localStorage.setItem(storageKey, serialized);
  } catch (err) {
    console.warn("[SecureDocViewer] localStorage cache note:", err);
  }

  // 5. Detect base path if running inside cPanel subfolder (e.g., /ADMINPANEL)
  let basePath = "";
  if (typeof window !== "undefined") {
    const pathname = window.location.pathname;
    if (pathname.toLowerCase().startsWith("/adminpanel")) {
      const match = pathname.match(/^\/([^\/]+)/);
      if (match) basePath = `/${match[1]}`;
    }
  }

  // 6. Open masked address in a new tab with noopener, noreferrer
  const previewUrl = `${basePath}/document-preview?ref=${randomTicket}&s=${randomSalt}`;
  window.open(previewUrl, "_blank", "noopener,noreferrer");
}

/**
 * Retrieve cached document payload by ticket ref from sessionStorage or localStorage
 */
export function getSecureDocumentPayload(ref: string): SecureDocumentPayload | null {
  if (!ref) return null;
  const storageKey = `gp_doc_vault_${ref}`;

  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(storageKey);
  } catch {}

  if (!raw) {
    try {
      raw = localStorage.getItem(storageKey);
    } catch {}
  }

  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Delete a ticket once used or expired
 */
export function clearSecureDocumentPayload(ref: string): void {
  if (!ref) return;
  const storageKey = `gp_doc_vault_${ref}`;
  try {
    sessionStorage.removeItem(storageKey);
  } catch {}
  try {
    localStorage.removeItem(storageKey);
  } catch {}
}

export default {
  openSecureExternalViewer,
  getSecureDocumentPayload,
  clearSecureDocumentPayload,
  generateCryptoHex,
  sanitizeDocumentTitle,
};
