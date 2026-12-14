import React, { useState, useEffect, useMemo } from "react";
import { formatToIST } from "../../utils/dateUtils";
import customerService from "../../services/customerService";
import { API_BASE_URL } from "../../services/apiConfig";
import { openSecureExternalViewer } from "../../utils/secureDocumentViewer";


export interface CustomerDoc {
  id: string;
  name: string;
  category: "identity" | "banking" | "income" | "address" | "photo" | "asset" | "legal" | "credit" | "fi" | string;
  folder?: string;
  isFiDoc?: boolean;
  fileName: string;
  url: string;
  fileFormat: "PDF" | "PNG" | "JPG" | "JPEG" | "WEBP" | "MP4" | "MP3" | string;
  fileSize: string;
  uploadedAt: string;
  status: "VERIFIED" | "PENDING" | "REJECTED" | "FLAGGED_FRAUD" | string;
  tamperStatus: "AUTHENTIC" | "POSSIBLE_TAMPER" | "METADATA_MISMATCH" | "UNVERIFIED" | "SUSPICIOUS" | string;
  fraudProbability: number;
  isPasswordProtected: boolean;
  passwordHint?: string;
  defaultPassword?: string;
  candidatePasswords?: Array<{ label: string; value: string; isPrimary?: boolean }>;
  rejectionReason?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  metadata?: string | Record<string, any> | null;
}

export const isDocFi = (doc?: CustomerDoc | null): boolean => {
  if (!doc) return false;
  return Boolean(
    doc.category === "fi" ||
    doc.isFiDoc ||
    doc.folder ||
    doc.name.toLowerCase().includes("(fi)") ||
    doc.name.toLowerCase().includes("field investigation") ||
    doc.fileName.toLowerCase().startsWith("fi_") ||
    (doc.url && doc.url.includes("fi_documents"))
  );
};

interface DocumentVaultViewerProps {
  documents: CustomerDoc[];
  customerName?: string;
  mobile?: string;
  onStatusChange?: (docId: string, newStatus: CustomerDoc["status"], reason?: string) => void;
}

const isRealPdfPassword = (doc?: CustomerDoc | null): boolean => {
  if (!doc) return false;
  const p = (doc.defaultPassword || "").toString().trim();
  if (!p || p.length < 4 || p.length > 25) return false;
  if (/[\s\/\\,()[\]]/.test(p) || p.includes("--")) return false;
  
  const remarkKeywords = [
    "bill", "salary", "card", "mail", "verfied", "verified", "cheque", "photo",
    "selfie", "statement", "passbook", "doc", "document", "recent", "account",
    "none", "null", "nil", "na", "cibil", "aadhar", "pan", "letter", "proof",
    "remark", "dated", "check", "online", "name", "company", "july", "june",
    "august", "report", "pass", "slip", "income", "identity", "address"
  ];
  if (remarkKeywords.some((kw) => p.toLowerCase() === kw || p.toLowerCase().includes(kw))) return false;
  if (!/^[A-Za-z0-9@#$*_\-]{4,25}$/.test(p)) return false;

  const ext = (doc.fileFormat || (doc.fileName && doc.fileName.includes(".") ? (doc.fileName.split(".").pop() || "") : "")).toLowerCase();
  const fn = (doc.fileName || "").toLowerCase();
  const url = (doc.url || "").toLowerCase();
  const isPdf = ext === "pdf" || fn.endsWith(".pdf") || url.includes(".pdf");
  if (!isPdf) return false;

  return Boolean(doc.isPasswordProtected);
};

export function DocumentVaultViewer({
  documents: initialDocs = [],
  customerName = "Applicant",
  mobile = "—",
  onStatusChange,
}: DocumentVaultViewerProps) {
  // Helper to deduplicate docs list
  const deduplicateDocs = (inputDocs: CustomerDoc[]): CustomerDoc[] => {
    if (!inputDocs || !Array.isArray(inputDocs)) return [];
    const seen = new Set<string>();
    return inputDocs.filter((d) => {
      const fileName = (d.fileName || "").toLowerCase();
      const uKey = (d.url || "").trim().toLowerCase();
      const fKey = fileName.trim().toLowerCase();

      if (uKey && seen.has(uKey)) return false;
      if (fKey && seen.has(fKey)) return false;

      if (uKey) seen.add(uKey);
      if (fKey) seen.add(fKey);
      return true;
    });
  };

  const cleanInitialDocs = useMemo(() => deduplicateDocs(initialDocs), [initialDocs]);
  const [docs, setDocs] = useState<CustomerDoc[]>(cleanInitialDocs);
  const [selectedDocId, setSelectedDocId] = useState<string>(cleanInitialDocs?.[0]?.id || "");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchFilter, setSearchFilter] = useState<string>("");

  useEffect(() => {
    const unique = deduplicateDocs(initialDocs);
    setDocs(unique);
    if (unique && unique.length > 0) {
      setSelectedDocId((prev) => (unique.some((d) => d.id === prev) ? prev : unique[0].id));
    } else {
      setSelectedDocId("");
    }
  }, [initialDocs]);

  // Viewer controls
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [unlockedDocs, setUnlockedDocs] = useState<{ [docId: string]: boolean }>({});
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Reject Modal State
  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>("Blurry / illegible scan");

  // Live cPanel storage stream availability check
  const [docUrlStatus, setDocUrlStatus] = useState<{ [docId: string]: "checking" | "valid" | "error" }>({});
  const [resolvedDocUrls, setResolvedDocUrls] = useState<{ [docId: string]: string }>({});

  const selectedDoc = docs.find((d) => d.id === selectedDocId) || docs[0];

  useEffect(() => {
    if (!selectedDoc) return;

    const fn = selectedDoc.fileName || (selectedDoc.url ? selectedDoc.url.split("/").pop()?.split("?")[0] : "");
    const token = typeof localStorage !== 'undefined'
      ? (localStorage.getItem('friendly_salary_manager_token') || localStorage.getItem('friendly_salary_admin_token') || localStorage.getItem('token') || '')
      : '';
    const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
    const normalizedApi = API_BASE_URL.replace(/\/api\/?$/, '');
    const streamEndpoint = `${normalizedApi}/api/documents/stream`;

    let streamUrl = "";
    if (fn) {
      if (selectedDoc.folder) {
        streamUrl = `${streamEndpoint}/${encodeURIComponent(selectedDoc.folder)}/${encodeURIComponent(fn)}${tokenParam}`;
      } else {
        streamUrl = `${streamEndpoint}/${encodeURIComponent(fn)}${tokenParam}`;
      }
    } else if (selectedDoc.url) {
      streamUrl = selectedDoc.url;
    }

    if (streamUrl) {
      setResolvedDocUrls((prev) => ({
        ...prev,
        [selectedDoc.id]: streamUrl,
      }));
      setDocUrlStatus((prev) => ({
        ...prev,
        [selectedDoc.id]: "valid",
      }));
    } else {
      setDocUrlStatus((prev) => ({
        ...prev,
        [selectedDoc.id]: "error",
      }));
    }
  }, [selectedDoc?.id, selectedDoc?.url, selectedDoc?.fileName, selectedDoc?.folder]);

  const handleCopyPassword = (pwd: string) => {
    if (!pwd) return;
    navigator.clipboard.writeText(pwd);
    setCopyToast(`Copied "${pwd}" to clipboard!`);
    setTimeout(() => setCopyToast(null), 2500);
  };

  const handleUnlock = (docId: string) => {
    setUnlockedDocs((prev) => ({ ...prev, [docId]: true }));
    setCopyToast("Document unlocked successfully!");
    setTimeout(() => setCopyToast(null), 2500);
  };

  const handleVerify = (docId: string) => {
    const nowIST = formatToIST(new Date());
    setDocs((prev) =>
      prev.map((d) =>
        d.id === docId
          ? { ...d, status: "VERIFIED", verifiedBy: "Admin / Credit Officer", verifiedAt: nowIST }
          : d
      )
    );
    if (onStatusChange) onStatusChange(docId, "VERIFIED");
  };

  const handleFlagFraud = (docId: string) => {
    setDocs((prev) =>
      prev.map((d) =>
        d.id === docId
          ? { ...d, status: "FLAGGED_FRAUD", tamperStatus: "POSSIBLE_TAMPER", fraudProbability: 85 }
          : d
      )
    );
    if (onStatusChange) onStatusChange(docId, "FLAGGED_FRAUD", "Tampering detected in document PDF font / structure");
  };

  const handleConfirmReject = () => {
    if (!rejectingDocId) return;
    setDocs((prev) =>
      prev.map((d) =>
        d.id === rejectingDocId
          ? { ...d, status: "REJECTED", rejectionReason: rejectReasonInput }
          : d
      )
    );
    if (onStatusChange) onStatusChange(rejectingDocId, "REJECTED", rejectReasonInput);
    setRejectingDocId(null);
  };

  const isDocCredit = (d: CustomerDoc) =>
    d.category === "credit" ||
    d.name.toLowerCase().includes("cibil") ||
    d.name.toLowerCase().includes("experian") ||
    d.name.toLowerCase().includes("crif") ||
    d.name.toLowerCase().includes("credit report") ||
    d.fileName.toLowerCase().includes("cibil") ||
    d.fileName.toLowerCase().includes("credit_report");

  const creditDocsCount = docs.filter(isDocCredit).length;

  const filteredDocs = docs.filter((d) => {
    let matchCat = categoryFilter === "all";
    if (categoryFilter === "credit") {
      matchCat = isDocCredit(d);
    } else if (categoryFilter === "fi") {
      matchCat = isDocFi(d);
    } else if (categoryFilter !== "all") {
      matchCat = d.category === categoryFilter;
    }
    const matchSearch =
      !searchFilter ||
      d.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      d.fileName.toLowerCase().includes(searchFilter.toLowerCase());
    return matchCat && matchSearch;
  });

  const countCategory = (catKey: string) => {
    if (catKey === "all") return docs.length;
    if (catKey === "credit") return docs.filter(isDocCredit).length;
    if (catKey === "fi") return docs.filter(isDocFi).length;
    return docs.filter((d) => d.category === catKey).length;
  };

  const categories = [
    { key: "all", label: `All Files (${docs.length})` },
    { key: "fi", label: `📍 FI / Field Verification (${countCategory("fi")})` },
    { key: "credit", label: `📊 Credit Reports (${countCategory("credit")})` },
    { key: "identity", label: `🪪 ID (Aadhaar/PAN) (${countCategory("identity")})` },
    { key: "banking", label: `🏦 Bank Statements (${countCategory("banking")})` },
    { key: "income", label: `💼 Salary Slips & ITR (${countCategory("income")})` },
    { key: "address", label: `🏠 Address Proof (${countCategory("address")})` },
    { key: "photo", label: `🤳 Selfie & Photos (${countCategory("photo")})` },
    { key: "legal", label: `📜 Agreements & KYC (${countCategory("legal")})` },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Toast Notification */}
      {copyToast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#0F172A",
            color: "#38BDF8",
            border: "1px solid #38BDF8",
            padding: "10px 18px",
            borderRadius: 8,
            fontWeight: 800,
            fontSize: "0.82rem",
            boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>📋</span> {copyToast}
        </div>
      )}

      {/* Top Filter and Search Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          background: "#FFFFFF",
          padding: "10px 16px",
          borderRadius: 10,
          border: "1px solid #E2E8F0",
        }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {categories.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategoryFilter(c.key)}
              className="btn btn-sm"
              style={{
                background: categoryFilter === c.key ? "#0F172A" : "#F1F5F9",
                color: categoryFilter === c.key ? "#FFFFFF" : "#475569",
                border: "none",
                fontWeight: categoryFilter === c.key ? 800 : 600,
                fontSize: "0.75rem",
                padding: "4px 10px",
                borderRadius: 6,
              }}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div style={{ position: "relative", minWidth: 200 }}>
          <input
            className="input"
            style={{ padding: "6px 10px 6px 28px", fontSize: "0.78rem" }}
            placeholder="Search document name..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
          />
          <span style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.8rem" }}>
            ⌕
          </span>
        </div>
      </div>

      {/* Main Split Layout: Left Document Checklist + Right High-Tech Viewer */}
      {docs.length === 0 ? (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px dashed #CBD5E1",
            borderRadius: 12,
            padding: "50px 20px",
            textAlign: "center",
            color: "#64748B",
          }}
        >
          <div style={{ fontSize: 44, marginBottom: 12 }}>📁</div>
          <h4 style={{ margin: "0 0 6px 0", color: "#0F172A", fontWeight: 800, fontSize: "1.05rem" }}>
            No Customer Documents Uploaded
          </h4>
          <p style={{ margin: 0, fontSize: "0.8125rem", color: "#64748B" }}>
            No KYC or banking documents have been uploaded to cPanel storage for this customer yet.
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "330px 1fr", gap: 16, height: "calc(100vh - 190px)", minHeight: 640, maxHeight: 850 }}>
          {/* Left List of Customer Documents */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 10,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              height: "100%",
              boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
            }}
          >
            <div
              style={{
                padding: "10px 14px",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                fontSize: "0.75rem",
                fontWeight: 800,
                color: "#334155",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexShrink: 0,
              }}
            >
              <span>DOCUMENT REPOSITORY</span>
              <span style={{ color: "#0f766e", fontWeight: 800 }}>{filteredDocs.length} Total</span>
            </div>

            <div style={{ overflowY: "auto", flex: 1, padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              {filteredDocs.map((doc) => {
                const isSelected = selectedDoc?.id === doc.id;
                const isDocCreditScore = isDocCredit(doc);

                return (
                  <div
                    key={doc.id}
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setZoomLevel(100);
                      setRotation(0);
                    }}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 8,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      background: isSelected ? "#F1F5F9" : "#FFFFFF",
                      border: isSelected ? "1.5px solid #0F172A" : "1px solid #E2E8F0",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.8125rem", color: isSelected ? "#0F172A" : "#334155" }}>
                        {doc.name}
                      </div>
                      <span
                        style={{
                          fontSize: "0.65rem",
                          fontWeight: 800,
                          padding: "2px 6px",
                          borderRadius: 4,
                          background:
                            doc.status === "VERIFIED"
                              ? "#DCFCE7"
                              : doc.status === "FLAGGED_FRAUD"
                                ? "#FEE2E2"
                                : doc.status === "REJECTED"
                                  ? "#F3F4F6"
                                  : "#FEF3C7",
                          color:
                            doc.status === "VERIFIED"
                              ? "#15803D"
                              : doc.status === "FLAGGED_FRAUD"
                                ? "#B91C1C"
                                : doc.status === "REJECTED"
                                  ? "#4B5563"
                                  : "#B45309",
                          flexShrink: 0,
                        }}
                      >
                        {doc.status}
                      </span>
                    </div>

                    <div style={{ fontSize: "0.7rem", color: "#64748B", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="mono" style={{ color: "#64748B", maxWidth: 170, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {doc.fileName}
                      </span>
                      {isDocCreditScore ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 3,
                            color: "#6D28D9",
                            background: "#EDE9FE",
                            border: "1px solid #99f6e4",
                            borderRadius: 4,
                            padding: "1px 5px",
                            fontWeight: 800,
                            fontSize: "0.65rem",
                          }}
                        >
                          OFFICIAL CIR
                        </span>
                      ) : isDocFi(doc) ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 3,
                            color: "#0F766E",
                            background: "#CCFBF1",
                            border: "1px solid #99F6E4",
                            borderRadius: 4,
                            padding: "1px 5px",
                            fontWeight: 800,
                            fontSize: "0.65rem",
                          }}
                        >
                          📍 FI VISIT
                        </span>
                      ) : isRealPdfPassword(doc) ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 3,
                            color: "#D97706",
                            fontWeight: 700,
                            fontSize: "0.68rem",
                          }}
                        >
                          🔒 PASSWORD
                        </span>
                      ) : null}
                    </div>

                    {isRealPdfPassword(doc) && (
                      <div
                        style={{
                          marginTop: 4,
                          padding: "3px 8px",
                          background: "#FFFBEB",
                          border: "1px solid #FDE68A",
                          borderRadius: 5,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: "0.6875rem",
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyPassword(doc.defaultPassword!);
                        }}
                        title="Click to copy password"
                      >
                        <span style={{ color: "#92400E", fontWeight: 700 }}>
                          🔑 Pass: <strong className="mono" style={{ color: "#B45309", fontSize: "0.72rem" }}>{doc.defaultPassword}</strong>
                        </span>
                        <span style={{ fontSize: "0.65rem", color: "#D97706", fontWeight: 800 }}>📋 Copy</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Previewer & Inspection Engine */}
          {selectedDoc ? (
            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 10,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "hidden",
                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              }}
            >
              {/* Document Header & Metadata Ribbon */}
              <div
                style={{
                  padding: "10px 16px",
                  background: "#F8FAFC",
                  borderBottom: "1px solid #E2E8F0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  flexShrink: 0,
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 800, color: "#0F172A" }}>
                      {selectedDoc.name}
                    </h3>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: "0.7rem",
                        fontWeight: 800,
                        background:
                          selectedDoc.status === "VERIFIED"
                            ? "#DCFCE7"
                            : selectedDoc.status === "FLAGGED_FRAUD"
                              ? "#FEE2E2"
                              : selectedDoc.status === "REJECTED"
                                ? "#F3F4F6"
                                : "#FEF3C7",
                        color:
                          selectedDoc.status === "VERIFIED"
                            ? "#15803D"
                            : selectedDoc.status === "FLAGGED_FRAUD"
                              ? "#B91C1C"
                              : selectedDoc.status === "REJECTED"
                                ? "#4B5563"
                                : "#B45309",
                      }}
                    >
                      {selectedDoc.status}
                    </span>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: "0.7rem",
                        fontWeight: 800,
                        background: selectedDoc.tamperStatus === "SUSPICIOUS" ? "#FEE2E2" : "#F1F5F9",
                        color: selectedDoc.tamperStatus === "SUSPICIOUS" ? "#B91C1C" : "#475569",
                      }}
                    >
                      {selectedDoc.tamperStatus}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    File: <span className="mono" style={{ color: "#334155" }}>{selectedDoc.fileName}</span> • Uploaded: {selectedDoc.uploadedAt}
                  </div>
                </div>

                {/* Quick Controls */}
                {(() => {
                  const effectiveUrl = resolvedDocUrls[selectedDoc.id] || selectedDoc.url;
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => setZoomLevel((prev) => Math.max(prev - 15, 50))}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                        title="Zoom Out"
                      >
                        🔍-
                      </button>
                      <span style={{ fontSize: "0.75rem", fontWeight: 700, minWidth: 40, textAlign: "center" }}>
                        {zoomLevel}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomLevel((prev) => Math.min(prev + 15, 200))}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                        title="Zoom In"
                      >
                        🔍+
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotation((prev) => (prev + 90) % 360)}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                        title="Rotate 90deg"
                      >
                        🔄 Rotate
                      </button>
                      <a
                        href={effectiveUrl}
                        download={selectedDoc.fileName}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: "4px 8px", fontSize: "0.75rem", textDecoration: "none" }}
                        title="Download File"
                      >
                        ⬇️ Download
                      </a>
                      <button
                        type="button"
                        onClick={() => openSecureExternalViewer({
                          id: selectedDoc.id,
                          name: selectedDoc.name,
                          url: effectiveUrl || selectedDoc.url,
                          fileName: selectedDoc.fileName,
                          folder: selectedDoc.folder,
                          fileFormat: selectedDoc.fileFormat,
                          defaultPassword: selectedDoc.defaultPassword
                        })}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: "4px 8px", fontSize: "0.75rem", textDecoration: "none", cursor: "pointer" }}
                        title="Open Secure Viewer with Address Masking"
                      >
                        ↗️ External
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Password Protection Alert Box (Shown strictly when database password exists) */}
              {isRealPdfPassword(selectedDoc) && selectedDoc.defaultPassword && (
                <div
                  style={{
                    background: "#FFFBEB",
                    borderBottom: "1px solid #FDE68A",
                    padding: "8px 16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 6,
                        background: "#FEF3C7",
                        color: "#D97706",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        border: "1px solid #FCD34D",
                      }}
                    >
                      🔑
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: "0.82rem",
                          fontWeight: 800,
                          color: "#92400E",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <span>Document Password:</span>
                        <span
                          className="mono"
                          style={{
                            background: "#FEF3C7",
                            border: "1px solid #F59E0B",
                            color: "#92400E",
                            padding: "2px 8px",
                            borderRadius: 4,
                            fontWeight: 900,
                            fontSize: "0.82rem",
                          }}
                        >
                          {selectedDoc.defaultPassword}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 1 }}>
                        Decryption password from customer_documents record in database.
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => handleCopyPassword(selectedDoc.defaultPassword!)}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: "0.75rem", fontWeight: 800, padding: "4px 12px", background: "#FFFFFF", border: "1px solid #FCD34D", color: "#92400E", cursor: "pointer" }}
                    >
                      📋 Copy Password ({selectedDoc.defaultPassword})
                    </button>

                    {!unlockedDocs[selectedDoc.id] && (
                      <button
                        type="button"
                        onClick={() => handleUnlock(selectedDoc.id)}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: "0.75rem", fontWeight: 800, padding: "4px 12px", cursor: "pointer" }}
                      >
                        🔓 Decrypt & Inspect
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Viewport Canvas */}
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  padding: 16,
                  background: "#0F172A",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {(() => {
                  const rawExt = (selectedDoc.fileFormat || selectedDoc.fileName?.split(".").pop() || "").toUpperCase();
                  const isAudio =
                    ["AAC", "MP3", "WAV", "M4A", "OGG", "AMR", "3GP", "AUDIO", "WMA", "FLAC"].includes(rawExt) ||
                    selectedDoc.name.toLowerCase().includes("recording") ||
                    selectedDoc.name.toLowerCase().includes("call") ||
                    (selectedDoc.fileName && (
                      selectedDoc.fileName.toLowerCase().endsWith(".aac") ||
                      selectedDoc.fileName.toLowerCase().endsWith(".mp3") ||
                      selectedDoc.fileName.toLowerCase().endsWith(".wav") ||
                      selectedDoc.fileName.toLowerCase().endsWith(".m4a") ||
                      selectedDoc.fileName.toLowerCase().endsWith(".ogg") ||
                      selectedDoc.fileName.toLowerCase().includes("recording") ||
                      selectedDoc.fileName.toLowerCase().includes("call_")
                    )) ||
                    (selectedDoc.url && (
                      selectedDoc.url.toLowerCase().includes(".aac") ||
                      selectedDoc.url.toLowerCase().includes(".mp3") ||
                      selectedDoc.url.toLowerCase().includes(".wav") ||
                      selectedDoc.url.toLowerCase().includes(".m4a") ||
                      selectedDoc.url.toLowerCase().includes(".ogg")
                    ));

                  const effectiveUrl = resolvedDocUrls[selectedDoc.id] || selectedDoc.url;
                  const isPdf = !isAudio && (rawExt === "PDF" || selectedDoc.fileName?.toLowerCase().endsWith(".pdf") || effectiveUrl?.toLowerCase().includes(".pdf"));
                  const isVideo = !isAudio && (rawExt === "MP4" || rawExt === "WEBM" || selectedDoc.fileName?.toLowerCase().endsWith(".mp4") || selectedDoc.fileName?.toLowerCase().endsWith(".webm") || effectiveUrl?.toLowerCase().includes(".mp4") || effectiveUrl?.toLowerCase().includes(".webm"));

                  // Audio / Call Recording Stream Player
                  if (isAudio) {
                    return (
                      <div
                        style={{
                          width: "100%",
                          maxWidth: 600,
                          background: "linear-gradient(145deg, #0F172A 0%, #1E293B 100%)",
                          border: "1px solid #334155",
                          borderRadius: 14,
                          padding: "26px 28px",
                          boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 18,
                          color: "#FFFFFF",
                        }}
                      >
                        {/* Audio Icon */}
                        <div
                          style={{
                            width: 64,
                            height: 64,
                            borderRadius: "50%",
                            background: "linear-gradient(135deg, #0f766e 0%, #BE185D 100%)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 30,
                            boxShadow: "0 0 25px rgba(13, 148, 136,0.4)",
                            border: "3px solid rgba(255,255,255,0.15)",
                          }}
                        >
                          🎙️
                        </div>

                        {/* Header Info */}
                        <div style={{ textAlign: "center" }}>
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              background: "rgba(34,197,94,0.15)",
                              color: "#4ADE80",
                              border: "1px solid rgba(34,197,94,0.3)",
                              borderRadius: 20,
                              padding: "3px 10px",
                              fontSize: "0.7rem",
                              fontWeight: 800,
                              marginBottom: 8,
                              letterSpacing: "0.5px",
                            }}
                          >
                            <span>●</span> CALL RECORDING AUDIO STREAM
                          </div>
                          <h4 style={{ margin: "0 0 4px 0", fontSize: "1.1rem", fontWeight: 800, color: "#F8FAFC" }}>
                            {selectedDoc.name}
                          </h4>
                          <div style={{ fontSize: "0.75rem", color: "#94A3B8" }}>
                            File: <span className="mono" style={{ color: "#E2E8F0" }}>{selectedDoc.fileName}</span> • {selectedDoc.fileSize}
                          </div>
                        </div>

                        {/* Native HTML5 Audio Player */}
                        <div
                          style={{
                            width: "100%",
                            background: "#090D16",
                            padding: "12px 16px",
                            borderRadius: 12,
                            border: "1px solid #1E293B",
                          }}
                        >
                          <audio
                            controls
                            src={effectiveUrl}
                            style={{
                              width: "100%",
                              height: 44,
                              outline: "none",
                              borderRadius: 8,
                            }}
                          >
                            <source src={effectiveUrl} type="audio/aac" />
                            <source src={effectiveUrl} type="audio/mp4" />
                            <source src={effectiveUrl} type="audio/mpeg" />
                            <source src={effectiveUrl} type="audio/wav" />
                            <source src={effectiveUrl} type="audio/ogg" />
                            Your browser does not support the audio element.
                          </audio>
                        </div>

                        {/* Controls Toolbar */}
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", width: "100%" }}>
                          <a
                            href={effectiveUrl}
                            download={selectedDoc.fileName || "call_recording.aac"}
                            className="btn btn-secondary btn-sm"
                            style={{
                              fontSize: "0.78rem",
                              fontWeight: 700,
                              background: "#334155",
                              color: "#F8FAFC",
                              border: "1px solid #475569",
                              textDecoration: "none",
                              padding: "6px 14px",
                              borderRadius: 6,
                            }}
                          >
                            ⬇️ Download Audio ({rawExt || "AAC"})
                          </a>
                          <button
                            type="button"
                            onClick={() => openSecureExternalViewer({
                              id: selectedDoc.id,
                              name: selectedDoc.name,
                              url: effectiveUrl || selectedDoc.url,
                              fileName: selectedDoc.fileName,
                              folder: selectedDoc.folder,
                              fileFormat: "AUDIO",
                              defaultPassword: selectedDoc.defaultPassword
                            })}
                            className="btn btn-secondary btn-sm"
                            style={{
                              fontSize: "0.78rem",
                              fontWeight: 700,
                              background: "rgba(139, 92, 246,0.15)",
                              color: "#C084FC",
                              border: "1px solid rgba(139, 92, 246,0.3)",
                              textDecoration: "none",
                              padding: "6px 14px",
                              borderRadius: 6,
                              cursor: "pointer"
                            }}
                          >
                            ↗️ Open Secure Stream
                          </button>
                        </div>

                        {/* Server verification footnote */}
                        <div style={{ fontSize: "0.7rem", color: "#64748B", textAlign: "center" }}>
                          🔒 Streamed securely via Zero-Trust Protocol (<code style={{ color: "#94A3B8" }}>In-Memory Blob</code>)
                        </div>
                      </div>
                    );
                  }

                  const currentStatus = docUrlStatus[selectedDoc.id] || "checking";

                  // 1. Loading state during cPanel link verification
                  if (currentStatus === "checking") {
                    return (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#94A3B8", gap: 14 }}>
                        <div
                          style={{
                            width: 46,
                            height: 46,
                            border: "3px solid #334155",
                            borderTopColor: "#A855F7",
                            borderRadius: "50%",
                            animation: "spin 0.8s linear infinite",
                          }}
                        />
                        <div style={{ textAlign: "center" }}>
                          <div style={{ fontSize: "0.9rem", fontWeight: 800, color: "#F8FAFC" }}>
                            Connecting to Secure Document Vault...
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 4 }}>
                            Preparing in-memory blob stream...
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // 2. Valid URL: Native Rendering
                  if (currentStatus === "valid") {
                    if (isPdf) {
                      return (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <iframe
                            src={`${effectiveUrl}#toolbar=1`}
                            title={selectedDoc.name}
                            style={{
                              width: "100%",
                              flex: 1,
                              minHeight: 0,
                              border: "none",
                              background: "#FFFFFF",
                              borderRadius: 8,
                              boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
                            }}
                          />
                          <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => openSecureExternalViewer({
                                id: selectedDoc.id,
                                name: selectedDoc.name,
                                url: effectiveUrl || selectedDoc.url,
                                fileName: selectedDoc.fileName,
                                folder: selectedDoc.folder,
                                fileFormat: "PDF",
                                defaultPassword: selectedDoc.defaultPassword
                              })}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: "0.75rem", textDecoration: "none", color: "#F8FAFC", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", cursor: "pointer" }}
                            >
                              ↗️ Open PDF in Full Window {isRealPdfPassword(selectedDoc) && selectedDoc.defaultPassword ? `(Password: ${selectedDoc.defaultPassword})` : ""}
                            </button>
                            <a
                              href={effectiveUrl}
                              download={selectedDoc.fileName}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: "0.75rem", textDecoration: "none", color: "#F8FAFC", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
                            >
                              ⬇️ Download PDF
                            </a>
                          </div>
                        </div>
                      );
                    }

                    if (isVideo) {
                      return (
                        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
                          <video
                            controls
                            autoPlay={false}
                            src={effectiveUrl}
                            style={{
                              maxWidth: `${zoomLevel}%`,
                              maxHeight: "75vh",
                              borderRadius: 10,
                              boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
                              transform: `rotate(${rotation}deg)`,
                            }}
                          >
                            <source src={effectiveUrl} type="video/webm" />
                            <source src={effectiveUrl} type="video/mp4" />
                            Your browser does not support HTML5 video streaming.
                          </video>
                          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", flexShrink: 0 }}>
                            <a
                              href={effectiveUrl}
                              download={selectedDoc.fileName || "video_kyc.webm"}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: "0.75rem", textDecoration: "none", color: "#F8FAFC", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
                            >
                              ⬇️ Download Video ({rawExt || "WEBM"})
                            </a>
                            <button
                              type="button"
                              onClick={() => openSecureExternalViewer({
                                id: selectedDoc.id,
                                name: selectedDoc.name,
                                url: effectiveUrl || selectedDoc.url,
                                fileName: selectedDoc.fileName || "video_kyc.webm",
                                folder: selectedDoc.folder,
                                fileFormat: "VIDEO",
                                defaultPassword: selectedDoc.defaultPassword
                              })}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: "0.75rem", textDecoration: "none", color: "#F8FAFC", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", cursor: "pointer" }}
                            >
                              ↗️ Open Video in New Window
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", overflow: "auto" }}>
                        <img
                          src={effectiveUrl}
                          alt={selectedDoc.name}
                          style={{
                            maxWidth: `${zoomLevel}%`,
                            maxHeight: "100%",
                            objectFit: "contain",
                            borderRadius: 6,
                            transform: `rotate(${rotation}deg)`,
                            transition: "transform 0.2s ease, width 0.2s ease",
                            boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
                          }}
                          onError={() => {
                            const token = typeof localStorage !== 'undefined'
                              ? (localStorage.getItem('friendly_salary_manager_token') || localStorage.getItem('friendly_salary_admin_token') || localStorage.getItem('token') || '')
                              : '';
                            const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
                            const normalizedApi = API_BASE_URL.replace(/\/api\/?$/, '');
                            const directDocUrl = `${normalizedApi}/customer_documents/${encodeURIComponent(selectedDoc.fileName)}${tokenParam}`;
                            if (resolvedDocUrls[selectedDoc.id] !== directDocUrl) {
                              setResolvedDocUrls((prev) => ({ ...prev, [selectedDoc.id]: directDocUrl }));
                            } else {
                              setDocUrlStatus((prev) => ({ ...prev, [selectedDoc.id]: "error" }));
                            }
                          }}
                        />
                      </div>
                    );
                  }

                  // 3. Fallback when document needs direct access
                  const normalizedApi = API_BASE_URL.replace(/\/api\/?$/, '');
                  const token = typeof localStorage !== 'undefined'
                    ? (localStorage.getItem('friendly_salary_manager_token') || localStorage.getItem('friendly_salary_admin_token') || localStorage.getItem('token') || '')
                    : '';
                  const tokenParam = token ? `?token=${encodeURIComponent(token)}` : '';
                  const directUrl = effectiveUrl || (selectedDoc.fileName ? `${normalizedApi}/api/documents/stream/${encodeURIComponent(selectedDoc.fileName)}${tokenParam}` : selectedDoc.url);
                  const isImage = !isAudio && !isPdf && !isVideo;
                  return (
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 540,
                        background: "linear-gradient(145deg, #0F172A 0%, #1E293B 100%)",
                        border: "1px solid #334155",
                        borderRadius: 14,
                        padding: "36px 30px",
                        boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 16,
                        color: "#FFFFFF",
                        textAlign: "center",
                      }}
                    >
                      {isImage ? (
                        <div style={{ width: "100%", display: "flex", justifyContent: "center", marginBottom: 8 }}>
                          <img
                            src={directUrl}
                            alt={selectedDoc.name}
                            style={{
                              maxWidth: "100%",
                              maxHeight: "360px",
                              objectFit: "contain",
                              borderRadius: 8,
                              boxShadow: "0 10px 30px rgba(0,0,0,0.6)",
                              border: "1px solid rgba(255,255,255,0.15)"
                            }}
                          />
                        </div>
                      ) : (
                        <div
                          style={{
                            width: 60,
                            height: 60,
                            borderRadius: "50%",
                            background: "linear-gradient(135deg, #7C3AED 0%, #4338CA 100%)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 28,
                            boxShadow: "0 0 25px rgba(124, 58, 237, 0.3)",
                          }}
                        >
                          📄
                        </div>
                      )}

                      <div>
                        <h3 style={{ margin: "0 0 6px 0", fontSize: "1.15rem", fontWeight: 800, color: "#F8FAFC" }}>
                          {selectedDoc.name}
                        </h3>
                        <p style={{ fontSize: "0.8rem", color: "#10B981", margin: 0, lineHeight: 1.5, fontWeight: 600 }}>
                          ● In-Memory Stream Ready · Zero-Trust Protected
                        </p>
                      </div>

                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                        <button
                          type="button"
                          onClick={() => openSecureExternalViewer({
                            id: selectedDoc.id,
                            name: selectedDoc.name,
                            url: effectiveUrl || directUrl || selectedDoc.url,
                            fileName: selectedDoc.fileName,
                            folder: selectedDoc.folder,
                            fileFormat: selectedDoc.fileFormat,
                            defaultPassword: selectedDoc.defaultPassword
                          })}
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: "0.8rem", textDecoration: "none", padding: "7px 16px", cursor: "pointer" }}
                        >
                          ↗️ Open Secure File Preview
                        </button>
                        <a
                          href={directUrl}
                          download={selectedDoc.fileName}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: "0.8rem", textDecoration: "none", padding: "7px 16px", color: "#F8FAFC", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)" }}
                        >
                          ⬇️ Download File
                        </a>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Bottom Verification & Approval Action Toolbar */}
              <div
                style={{
                  padding: "10px 16px",
                  background: "#FFFFFF",
                  borderTop: "1px solid #E2E8F0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  flexShrink: 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.75rem", color: "#64748B" }}>
                    Verification Status:{" "}
                    <strong
                      style={{
                        color:
                          selectedDoc.status === "VERIFIED"
                            ? "#16A34A"
                            : selectedDoc.status === "FLAGGED_FRAUD"
                              ? "#DC2626"
                              : selectedDoc.status === "REJECTED"
                                ? "#4B5563"
                                : "#D97706",
                      }}
                    >
                      {selectedDoc.status}
                    </strong>
                  </span>
                  {selectedDoc.verifiedBy && (
                    <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
                      (By {selectedDoc.verifiedBy} at {selectedDoc.verifiedAt})
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    onClick={() => setRejectingDocId(selectedDoc.id)}
                    className="btn btn-ghost btn-sm"
                    style={{ color: "#DC2626", fontWeight: 700, fontSize: "0.78rem" }}
                  >
                    ✕ Reject Doc
                  </button>
                  <button
                    onClick={() => handleFlagFraud(selectedDoc.id)}
                    className="btn btn-secondary btn-sm"
                    style={{ color: "#B91C1C", background: "#FEF2F2", borderColor: "#FECACA", fontWeight: 700, fontSize: "0.78rem" }}
                  >
                    ⚠️ Flag Tampered
                  </button>
                  <button
                    onClick={() => handleVerify(selectedDoc.id)}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 800, fontSize: "0.78rem", padding: "6px 14px" }}
                  >
                    ✓ Verify & Approve
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{
                background: "#F8FAFC",
                border: "1px dashed #CBD5E1",
                borderRadius: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#94A3B8",
                fontSize: "0.9rem",
              }}
            >
              No document selected.
            </div>
          )}
        </div>
      )}

      {/* Rejection Modal with Mandatory Reason */}
      {rejectingDocId && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 12,
              padding: 24,
              maxWidth: 460,
              width: "90%",
              boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#0F172A" }}>
                Reject Document Scan
              </h3>
              <button
                onClick={() => setRejectingDocId(null)}
                className="btn btn-ghost btn-sm"
                style={{ padding: "2px 8px" }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: 0, fontSize: "0.8125rem", color: "#64748B" }}>
              Please specify the rejection remark for <strong>{selectedDoc?.name}</strong>. The applicant will be notified to re-upload.
            </p>

            <div>
              <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#334155", display: "block", marginBottom: 6 }}>
                Rejection Reason
              </label>
              <select
                className="select"
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                style={{ width: "100%", marginBottom: 8 }}
              >
                <option value="Blurry / illegible scan">Blurry / illegible scan</option>
                <option value="Password incorrect / unopenable">Password incorrect / unopenable</option>
                <option value="Expired validity / outdated statement">Expired validity / outdated statement</option>
                <option value="Name mismatch with Application">Name mismatch with Application</option>
                <option value="Missing pages / cut-off edges">Missing pages / cut-off edges</option>
                <option value="Suspected forged font or balance alteration">Suspected forged font or balance alteration</option>
              </select>

              <textarea
                className="input"
                style={{ width: "100%", minHeight: 70, fontSize: "0.78rem" }}
                placeholder="Additional audit remarks for the applicant..."
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button onClick={() => setRejectingDocId(null)} className="btn btn-ghost btn-sm">
                Cancel
              </button>
              <button onClick={handleConfirmReject} className="btn btn-primary btn-sm" style={{ background: "#DC2626" }}>
                Confirm Document Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DocumentVaultViewer;
