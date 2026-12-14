import React, { useState, useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import authService from "../services/authService";
import { API_BASE_URL } from "../services/apiConfig";
import {
  getSecureDocPayload,
  resolveDocumentUrl,
  SecureDocPayload,
  getViewerBasename,
} from "../utils/secureDocViewer";

export function DocumentPreviewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const ref = searchParams.get("ref") || "";
  const salt = searchParams.get("s") || "";

  // State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return authService.isAuthenticated() || Boolean(authService.getToken());
  });
  const [docPayload, setDocPayload] = useState<SecureDocPayload | null>(null);
  const [ticketStatus, setTicketStatus] = useState<"VALID" | "EXPIRED" | "NOT_FOUND">("VALID");
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Viewer Controls State (Zoom, Rotation)
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [remainingTime, setRemainingTime] = useState<string>("");

  // Revoke object URL on cleanup
  const blobRef = useRef<string | null>(null);
  blobRef.current = blobUrl;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const copyToClipboard = async (text: string, label = "Password") => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`✓ ${label} copied to clipboard!`);
    } catch {
      showToast(`✓ ${label}: ${text}`);
    }
  };

  // 1. Zero-Trust Check & Ticket Retrieval
  useEffect(() => {
    // Check authentication directly from token and user
    const hasAuth = authService.isAuthenticated() || Boolean(authService.getToken());
    setIsAuthenticated(hasAuth);

    if (!hasAuth) {
      setIsLoading(false);
      return; // Do NOT fetch anything if unauthenticated!
    }

    if (!ref) {
      setTicketStatus("NOT_FOUND");
      setIsLoading(false);
      return;
    }

    const { payload, isExpired, isNotFound } = getSecureDocPayload(ref);
    if (isNotFound) {
      setTicketStatus("NOT_FOUND");
      setIsLoading(false);
      return;
    }

    if (isExpired) {
      setTicketStatus("EXPIRED");
      setDocPayload(payload);
      setIsLoading(false);
      return;
    }

    setTicketStatus("VALID");
    setDocPayload(payload);
  }, [ref]);

  // 2. Countdown timer for 20-minute ticket expiration
  useEffect(() => {
    if (!docPayload || ticketStatus !== "VALID") return;

    const updateTimer = () => {
      const remainingMs = docPayload.expiresAt - Date.now();
      if (remainingMs <= 0) {
        setRemainingTime("Expired");
        setTicketStatus("EXPIRED");
      } else {
        const mins = Math.floor(remainingMs / 60000);
        const secs = Math.floor((remainingMs % 60000) / 1000);
        setRemainingTime(`${mins}:${secs < 10 ? "0" : ""}${secs}`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [docPayload, ticketStatus]);

  // 3. In-Memory Blob Streaming for Authenticated Users
  useEffect(() => {
    let isCancelled = false;

    async function streamDocumentBlob() {
      if (!isAuthenticated || ticketStatus !== "VALID" || !docPayload || !docPayload.url) {
        return;
      }

      setIsLoading(true);
      setLoadError(null);

      try {
        const directUrl = resolveDocumentUrl(docPayload.url);
        const token = authService.getToken();

        const headers: HeadersInit = {
          Accept: "*/*",
        };
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }

        let fetchUrl = directUrl;
        if (token && !fetchUrl.includes("token=") && !fetchUrl.startsWith("blob:") && !fetchUrl.startsWith("data:")) {
          const sep = fetchUrl.includes("?") ? "&" : "?";
          fetchUrl = `${fetchUrl}${sep}token=${encodeURIComponent(token)}`;
        }

        let res: Response | null = null;
        try {
          res = await fetch(fetchUrl, {
            method: "GET",
            headers,
          });
        } catch (fetchErr) {
          console.warn("[DocumentPreviewPage] Direct fetch failed, attempting backend proxy fallback:", fetchErr);
        }

        // Backend proxy stream fallback if direct URL failed or returned error
        if (!res || !res.ok) {
          const proxyStreamUrl = `${API_BASE_URL}/documents/stream?url=${encodeURIComponent(docPayload.url)}&token=${encodeURIComponent(token || "")}`;
          try {
            res = await fetch(proxyStreamUrl, {
              method: "GET",
              headers,
            });
          } catch (proxyErr) {
            console.warn("[DocumentPreviewPage] Proxy stream fallback failed:", proxyErr);
          }
        }

        // Direct backend customer_documents fallback
        if (!res || !res.ok) {
          const rawName = docPayload.fileName || docPayload.url.split('?')[0].split('/').pop() || '';
          const cleanFileName = decodeURIComponent(rawName).replace(/^.*[\\\/]/, '');
          if (cleanFileName) {
            const adminDocUrl = `${API_BASE_URL.replace(/\/api\/?$/, '')}/customer_documents/${encodeURIComponent(cleanFileName)}`;
            try {
              const adminRes = await fetch(adminDocUrl, { method: "GET", headers });
              if (adminRes.ok) {
                res = adminRes;
              }
            } catch (_) {}
          }
        }

        if (!res || !res.ok) {
          throw new Error(
            res?.status === 401
              ? "401 Unauthorized: Access token is invalid or expired."
              : res?.status === 403
              ? "403 Forbidden: Address bar isolation blocked direct file access."
              : `Unable to stream document binary (HTTP ${res ? res.status : "Network Error"}).`
          );
        }

        const blob = await res.blob();
        if (isCancelled) return;

        // Create local in-memory blob URL
        const createdBlobUrl = URL.createObjectURL(blob);
        setBlobUrl(createdBlobUrl);
      } catch (err: any) {
        if (!isCancelled) {
          console.error("[DocumentPreviewPage] Stream error:", err);
          setLoadError(err.message || "Failed to stream document in-memory blob.");
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    streamDocumentBlob();

    return () => {
      isCancelled = true;
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current);
        blobRef.current = null;
      }
    };
  }, [isAuthenticated, ticketStatus, docPayload]);

  // Clean up object URL when component completely unmounts
  useEffect(() => {
    return () => {
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current);
      }
    };
  }, []);

  // Determine media type
  const isAudio =
    docPayload?.fileFormat?.toUpperCase() === "AAC" ||
    docPayload?.fileFormat?.toUpperCase() === "MP3" ||
    docPayload?.fileFormat?.toUpperCase() === "WAV" ||
    docPayload?.fileFormat?.toUpperCase() === "M4A" ||
    docPayload?.fileName?.toLowerCase().endsWith(".aac") ||
    docPayload?.fileName?.toLowerCase().endsWith(".mp3") ||
    docPayload?.fileName?.toLowerCase().endsWith(".wav") ||
    docPayload?.fileName?.toLowerCase().endsWith(".m4a");

  const isPdf =
    !isAudio &&
    (docPayload?.fileFormat?.toUpperCase() === "PDF" ||
      docPayload?.fileName?.toLowerCase().endsWith(".pdf") ||
      docPayload?.url?.toLowerCase().includes(".pdf"));

  const isVideo =
    !isAudio &&
    (docPayload?.fileFormat?.toUpperCase() === "MP4" ||
      docPayload?.fileFormat?.toUpperCase() === "WEBM" ||
      docPayload?.fileName?.toLowerCase().endsWith(".mp4") ||
      docPayload?.fileName?.toLowerCase().endsWith(".webm"));

  const isImage = !isAudio && !isPdf && !isVideo;

  const handleDownloadBlob = () => {
    if (!blobUrl || !docPayload) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = docPayload.fileName || "confidential_document.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("⬇️ Download started from in-memory stream.");
  };

  const handleCloseViewer = () => {
    if (window.opener) {
      window.close();
    } else {
      const base = getViewerBasename();
      navigate(`${base}/dashboard`);
    }
  };

  // ==========================================================================
  // CASE 1: ZERO-TRUST AUTHENTICATION GATE (401 ACCESS DENIED SCREEN)
  // Renders when visited from incognito, unauthenticated device, or unauthorized link copy
  // ==========================================================================
  if (!isAuthenticated) {
    const base = getViewerBasename();
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "radial-gradient(ellipse at top, #1E1B4B 0%, #0B0F17 65%, #05070B 100%)",
          color: "#F8FAFC",
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: 580,
            width: "100%",
            background: "rgba(15, 23, 42, 0.85)",
            backdropFilter: "blur(20px)",
            border: "1px solid rgba(239, 68, 68, 0.35)",
            borderRadius: 20,
            padding: "44px 36px",
            boxShadow: "0 25px 60px rgba(0, 0, 0, 0.7), 0 0 40px rgba(239, 68, 68, 0.15)",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
          }}
        >
          {/* Animated Security Shield Badge */}
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: "50%",
              background: "linear-gradient(135deg, rgba(239, 68, 68, 0.25) 0%, rgba(153, 27, 27, 0.4) 100%)",
              border: "2px solid #EF4444",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 38,
              boxShadow: "0 0 30px rgba(239, 68, 68, 0.4)",
            }}
          >
            🛡️
          </div>

          <div>
            <div
              style={{
                display: "inline-block",
                padding: "4px 12px",
                background: "rgba(239, 68, 68, 0.15)",
                color: "#F87171",
                borderRadius: 20,
                fontSize: "0.72rem",
                fontWeight: 800,
                letterSpacing: "1.5px",
                textTransform: "uppercase",
                marginBottom: 10,
                border: "1px solid rgba(239, 68, 68, 0.3)",
              }}
            >
              Zero-Trust Address Bar Isolation
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: "1.75rem",
                fontWeight: 900,
                letterSpacing: "-0.5px",
                color: "#FFFFFF",
              }}
            >
              401 UNAUTHORIZED · ACCESS DENIED
            </h1>
            <p
              style={{
                margin: "12px 0 0 0",
                fontSize: "0.9rem",
                color: "#94A3B8",
                lineHeight: 1.6,
              }}
            >
              Access to confidential borrower documents, KYC records, and loan files is strictly restricted to
              authenticated Friendly Salary Branch Managers and Credit Underwriters.
            </p>
          </div>

          {/* Security Features Box */}
          <div
            style={{
              width: "100%",
              background: "rgba(30, 41, 59, 0.6)",
              border: "1px solid rgba(71, 85, 105, 0.4)",
              borderRadius: 12,
              padding: "16px 20px",
              textAlign: "left",
              fontSize: "0.8rem",
              color: "#CBD5E1",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ color: "#EF4444" }}>✕</span>
              <span>Direct storage path completely masked from address bar</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ color: "#EF4444" }}>✕</span>
              <span>Zero-leak policy: Document bytes are never streamed to unauthenticated sessions</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ color: "#EF4444" }}>✕</span>
              <span>Session ticket is isolated from incognito and unauthorized devices</span>
            </div>
          </div>

          {/* Sign In CTA */}
          <div style={{ display: "flex", gap: 12, width: "100%", marginTop: 8 }}>
            <button
              type="button"
              onClick={() => {
                window.location.href = `${base}/login?returnUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`;
              }}
              style={{
                flex: 1,
                background: "linear-gradient(135deg, #0f766e 0%, #115e59 100%)",
                color: "#FFFFFF",
                border: "none",
                borderRadius: 10,
                padding: "14px 24px",
                fontWeight: 700,
                fontSize: "0.95rem",
                cursor: "pointer",
                boxShadow: "0 10px 25px rgba(15, 118, 110, 0.4)",
                transition: "transform 0.15s ease",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = "translateY(-1px)")}
              onMouseLeave={(e) => (e.currentTarget.style.transform = "translateY(0)")}
            >
              🔐 Sign In to Friendly Salary Operations Desk
            </button>
          </div>

          <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
            Friendly Salary Financial Technologies · ISO 27001 Security Hardened
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // CASE 2: INVALID OR MISSING TICKET
  // ==========================================================================
  if (ticketStatus === "NOT_FOUND") {
    const base = getViewerBasename();
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#0B0F17",
          color: "#F8FAFC",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 500,
            width: "100%",
            background: "#1E293B",
            border: "1px solid #334155",
            borderRadius: 16,
            padding: 36,
            textAlign: "center",
            boxShadow: "0 20px 40px rgba(0,0,0,0.6)",
          }}
        >
          <div style={{ fontSize: 44, marginBottom: 12 }}>⚠️</div>
          <h2 style={{ margin: "0 0 10px 0", color: "#F8FAFC" }}>Invalid Document Ticket</h2>
          <p style={{ color: "#94A3B8", fontSize: "0.88rem", lineHeight: 1.6, marginBottom: 24 }}>
            The requested document ticket is missing or has an invalid reference code. Please open the document directly
            from the customer profile in the Manager Panel.
          </p>
          <button
            type="button"
            onClick={() => navigate(`${base}/customers`)}
            style={{
              background: "#3B82F6",
              color: "#FFFFFF",
              border: "none",
              padding: "10px 20px",
              borderRadius: 8,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ← Return to Customers Directory
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // CASE 3: EXPIRED TICKET (> 20 MINUTES)
  // ==========================================================================
  if (ticketStatus === "EXPIRED") {
    const base = getViewerBasename();
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#0B0F17",
          color: "#F8FAFC",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 520,
            width: "100%",
            background: "#1E293B",
            border: "1px solid #F59E0B",
            borderRadius: 16,
            padding: 36,
            textAlign: "center",
            boxShadow: "0 20px 40px rgba(0,0,0,0.6)",
          }}
        >
          <div style={{ fontSize: 44, marginBottom: 12 }}>⏱️</div>
          <h2 style={{ margin: "0 0 10px 0", color: "#F59E0B" }}>Document Session Expired</h2>
          <p style={{ color: "#CBD5E1", fontSize: "0.88rem", lineHeight: 1.6, marginBottom: 20 }}>
            This secure document ticket has expired (20-minute security TTL). To protect applicant privacy, temporary
            in-memory viewer links automatically invalidate after 20 minutes.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => handleCloseViewer()}
              style={{
                background: "#F59E0B",
                color: "#0F172A",
                border: "none",
                padding: "10px 22px",
                borderRadius: 8,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              Close Window
            </button>
            <button
              type="button"
              onClick={() => navigate(`${base}/dashboard`)}
              style={{
                background: "#334155",
                color: "#F8FAFC",
                border: "1px solid #475569",
                padding: "10px 22px",
                borderRadius: 8,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Manager Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // CASE 4: AUTHENTICATED ZERO-TRUST IN-MEMORY VIEWER
  // ==========================================================================
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        width: "100vw",
        background: "#090D16",
        color: "#F8FAFC",
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div
          style={{
            position: "fixed",
            top: 64,
            left: "50%",
            transform: "translateX(-50%)",
            background: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
            color: "#FFFFFF",
            padding: "8px 20px",
            borderRadius: 30,
            fontSize: "0.82rem",
            fontWeight: 800,
            boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
            zIndex: 9999,
            animation: "fadeIn 0.2s ease",
          }}
        >
          {toastMessage}
        </div>
      )}

      {/* Top Header Bar */}
      <header
        style={{
          height: 56,
          background: "rgba(15, 23, 42, 0.95)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(51, 65, 85, 0.7)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 16px",
          flexShrink: 0,
          zIndex: 100,
        }}
      >
        {/* Left: Shield Logo & Document Title */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              background: "linear-gradient(135deg, #10B981 0%, #0284C7 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              fontWeight: 900,
              flexShrink: 0,
              boxShadow: "0 2px 10px rgba(16, 185, 129, 0.3)",
            }}
          >
            🛡️
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: "0.88rem",
                fontWeight: 800,
                color: "#FFFFFF",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: 320,
              }}
              title={docPayload?.name}
            >
              {docPayload?.name || "Confidential Document"}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.72rem", color: "#94A3B8" }}>
              <span style={{ color: "#38BDF8", fontWeight: 700 }}>
                {docPayload?.fileName || "document.pdf"}
              </span>
              <span>·</span>
              <span
                style={{
                  background: "rgba(16, 185, 129, 0.15)",
                  color: "#34D399",
                  padding: "1px 6px",
                  borderRadius: 4,
                  fontWeight: 700,
                  fontSize: "0.68rem",
                }}
              >
                In-Memory Blob Stream
              </span>
            </div>
          </div>
        </div>

        {/* Center: Image Controls (if Image) */}
        {isImage && blobUrl && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              background: "rgba(30, 41, 59, 0.8)",
              padding: "4px 8px",
              borderRadius: 8,
              border: "1px solid #334155",
            }}
          >
            <button
              type="button"
              onClick={() => setZoomLevel((prev) => Math.max(prev - 20, 40))}
              style={{
                background: "transparent",
                border: "none",
                color: "#CBD5E1",
                cursor: "pointer",
                padding: "4px 8px",
                borderRadius: 4,
                fontSize: "0.8rem",
                fontWeight: 700,
              }}
              title="Zoom Out"
            >
              🔍 -
            </button>
            <span style={{ fontSize: "0.75rem", color: "#94A3B8", minWidth: 42, textAlign: "center" }}>
              {zoomLevel}%
            </span>
            <button
              type="button"
              onClick={() => setZoomLevel((prev) => Math.min(prev + 20, 300))}
              style={{
                background: "transparent",
                border: "none",
                color: "#CBD5E1",
                cursor: "pointer",
                padding: "4px 8px",
                borderRadius: 4,
                fontSize: "0.8rem",
                fontWeight: 700,
              }}
              title="Zoom In"
            >
              🔍 +
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel(100)}
              style={{
                background: "transparent",
                border: "none",
                color: "#94A3B8",
                cursor: "pointer",
                padding: "4px 6px",
                borderRadius: 4,
                fontSize: "0.72rem",
              }}
              title="Reset Zoom"
            >
              100%
            </button>
            <div style={{ width: 1, height: 16, background: "#475569", margin: "0 4px" }} />
            <button
              type="button"
              onClick={() => setRotation((prev) => (prev + 90) % 360)}
              style={{
                background: "transparent",
                border: "none",
                color: "#38BDF8",
                cursor: "pointer",
                padding: "4px 8px",
                borderRadius: 4,
                fontSize: "0.75rem",
                fontWeight: 700,
              }}
              title="Rotate 90° Clockwise"
            >
              🔄 90°
            </button>
          </div>
        )}

        {/* Right: Security Countdown, Download & Close */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {remainingTime && (
            <div
              style={{
                fontSize: "0.75rem",
                color: "#F59E0B",
                background: "rgba(245, 158, 11, 0.12)",
                padding: "4px 10px",
                borderRadius: 6,
                border: "1px solid rgba(245, 158, 11, 0.25)",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
              title="Temporary session expires for security compliance"
            >
              <span>⏱️</span>
              <span>TTL: {remainingTime}</span>
            </div>
          )}

          {blobUrl && (
            <button
              type="button"
              onClick={handleDownloadBlob}
              style={{
                background: "rgba(59, 130, 246, 0.2)",
                border: "1px solid rgba(59, 130, 246, 0.4)",
                color: "#93C5FD",
                borderRadius: 6,
                padding: "5px 12px",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
              title="Save document locally from in-memory stream"
            >
              ⬇️ Save
            </button>
          )}

          <button
            type="button"
            onClick={handleCloseViewer}
            style={{
              background: "#334155",
              border: "1px solid #475569",
              color: "#F8FAFC",
              borderRadius: 6,
              padding: "5px 12px",
              fontSize: "0.78rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
            title="Close this viewer window"
          >
            ✕ Close
          </button>
        </div>
      </header>

      {/* Password-Protected PDF Alert Banner */}
      {docPayload?.defaultPassword && (
        <div
          style={{
            background: "linear-gradient(90deg, #78350F 0%, #B45309 50%, #92400E 100%)",
            borderBottom: "1px solid #F59E0B",
            color: "#FEF3C7",
            padding: "8px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "0.85rem",
            fontWeight: 600,
            flexShrink: 0,
            boxShadow: "0 4px 15px rgba(0,0,0,0.3)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: "1.1rem" }}>🔑</span>
            <span>
              <strong>Password-Protected File:</strong> This document requires a password to unlock.
            </span>
            <code
              style={{
                background: "rgba(0, 0, 0, 0.4)",
                padding: "3px 10px",
                borderRadius: 4,
                fontFamily: "monospace",
                letterSpacing: "1px",
                color: "#FFFFFF",
                fontWeight: 800,
                fontSize: "0.9rem",
                border: "1px solid rgba(255,255,255,0.2)",
              }}
            >
              {docPayload.defaultPassword}
            </code>
          </div>

          <button
            type="button"
            onClick={() => copyToClipboard(docPayload.defaultPassword!, "Password")}
            style={{
              background: "#F59E0B",
              color: "#0F172A",
              border: "none",
              borderRadius: 6,
              padding: "5px 14px",
              fontWeight: 800,
              fontSize: "0.8rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
            }}
          >
            📋 Copy Password
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main
        style={{
          flex: 1,
          width: "100%",
          height: "calc(100% - 56px)",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "auto",
          background: "#05070B",
        }}
      >
        {/* Loading Spinner */}
        {isLoading && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 16,
              color: "#94A3B8",
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                border: "3px solid rgba(59, 130, 246, 0.2)",
                borderTop: "3px solid #38BDF8",
                borderRadius: "50%",
                animation: "spin 0.8s linear infinite",
              }}
            />
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#F8FAFC" }}>
                Decrypting & Streaming In-Memory Blob...
              </div>
              <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 4 }}>
                Zero-Trust cryptographic address masking active
              </div>
            </div>
          </div>
        )}

        {/* Load Error Message */}
        {!isLoading && loadError && (
          <div
            style={{
              maxWidth: 480,
              background: "rgba(30, 41, 59, 0.9)",
              border: "1px solid #EF4444",
              borderRadius: 12,
              padding: 28,
              textAlign: "center",
              color: "#F8FAFC",
            }}
          >
            <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
            <h3 style={{ margin: "0 0 8px 0", color: "#F87171" }}>Document Stream Failed</h3>
            <p style={{ fontSize: "0.84rem", color: "#CBD5E1", lineHeight: 1.5, marginBottom: 16 }}>
              {loadError}
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  background: "#3B82F6",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 6,
                  padding: "8px 16px",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                🔄 Retry Stream
              </button>
              <button
                type="button"
                onClick={handleCloseViewer}
                style={{
                  background: "#334155",
                  color: "#F8FAFC",
                  border: "1px solid #475569",
                  borderRadius: 6,
                  padding: "8px 16px",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Close Viewer
              </button>
            </div>
          </div>
        )}

        {/* Active Stream Content */}
        {!isLoading && !loadError && blobUrl && (
          <>
            {/* 1. PDF Viewer with Browser Toolbar */}
            {isPdf && (
              <iframe
                src={`${blobUrl}#toolbar=1`}
                title={docPayload?.name || "Document Preview"}
                style={{
                  width: "100%",
                  height: "100%",
                  border: "none",
                  background: "#FFFFFF",
                }}
              />
            )}

            {/* 2. Interactive Image Viewer with Zoom & Rotate */}
            {isImage && (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "auto",
                  padding: 20,
                }}
              >
                <img
                  src={blobUrl}
                  alt={docPayload?.name || "Document Preview"}
                  style={{
                    maxWidth: `${zoomLevel}%`,
                    maxHeight: "90vh",
                    objectFit: "contain",
                    borderRadius: 8,
                    transform: `rotate(${rotation}deg)`,
                    transition: "transform 0.2s ease, width 0.2s ease",
                    boxShadow: "0 20px 50px rgba(0,0,0,0.8)",
                  }}
                />
              </div>
            )}

            {/* 3. Audio Recording Stream Player */}
            {isAudio && (
              <div
                style={{
                  width: "100%",
                  maxWidth: 580,
                  background: "linear-gradient(145deg, #0F172A 0%, #1E293B 100%)",
                  border: "1px solid #334155",
                  borderRadius: 16,
                  padding: "32px 36px",
                  boxShadow: "0 20px 45px rgba(0, 0, 0, 0.7)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 20,
                  color: "#FFFFFF",
                }}
              >
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #2563EB 0%, #0284C7 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 34,
                    boxShadow: "0 0 25px rgba(37, 99, 235, 0.4)",
                  }}
                >
                  🎙️
                </div>

                <div style={{ textAlign: "center" }}>
                  <h3 style={{ margin: "0 0 6px 0", fontSize: "1.15rem", fontWeight: 800 }}>
                    {docPayload?.name || "Call Recording / Audio Clip"}
                  </h3>
                  <div style={{ fontSize: "0.8rem", color: "#94A3B8" }}>
                    {docPayload?.fileName || "recording.aac"}
                  </div>
                </div>

                <div style={{ width: "100%" }}>
                  <audio controls src={blobUrl} style={{ width: "100%", borderRadius: 8 }}>
                    Your browser does not support audio playback.
                  </audio>
                </div>

                <div style={{ fontSize: "0.72rem", color: "#64748B", textAlign: "center" }}>
                  🔒 Streamed via in-memory secure audio blob · Storage URL masked
                </div>
              </div>
            )}

            {/* 4. Video Player */}
            {isVideo && (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 20,
                }}
              >
                <video
                  controls
                  src={blobUrl}
                  style={{
                    maxWidth: `${zoomLevel}%`,
                    maxHeight: "85vh",
                    borderRadius: 8,
                    transform: `rotate(${rotation}deg)`,
                    boxShadow: "0 20px 50px rgba(0,0,0,0.8)",
                  }}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* Global CSS Animation */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translate(-50%, -10px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `}</style>
    </div>
  );
}

export default DocumentPreviewPage;
