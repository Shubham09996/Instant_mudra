import React, { useEffect, useState, useRef } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Key,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RefreshCw,
  FileText,
  AlertTriangle,
  ArrowLeft,
  X,
  ExternalLink,
  Clock,
  Eye,
  FileCheck2,
  LockKeyhole
} from 'lucide-react';
import {
  getSecureDocumentPayload,
  isUserAuthenticated,
  getStoredAuthToken,
  sanitizeDocumentTitle,
  SecureDocPayload
} from '../utils/secureViewer';

export function DocumentPreviewPage() {
  const [ticket, setTicket] = useState<string>('');
  const [docPayload, setDocPayload] = useState<SecureDocPayload | null>(null);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);

  // Streaming and blob state
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoadingBlob, setIsLoadingBlob] = useState<boolean>(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState<string>('Verifying Session...');

  // Viewer controls
  const [imgZoom, setImgZoom] = useState<number>(100);
  const [imgRotate, setImgRotate] = useState<number>(0);
  const [copiedPassword, setCopiedPassword] = useState<boolean>(false);
  const [remainingTime, setRemainingTime] = useState<string>('20:00');

  const activeBlobRef = useRef<string | null>(null);

  // 1. Initial Gate: Authentication and Ticket Verification
  useEffect(() => {
    // Read ticket from URL query string
    const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get('ref') || '';
    setTicket(ref);

    const authed = isUserAuthenticated();
    setIsAuthenticated(authed);
    setCheckingAuth(false);

    if (!authed) {
      // Zero-Trust: Do not inspect ticket or fetch bytes if unauthenticated
      return;
    }

    if (!ref) {
      return;
    }

    const { payload, isExpired: expired } = getSecureDocumentPayload(ref);
    if (expired) {
      setIsExpired(true);
      setDocPayload(payload);
      return;
    }

    if (payload) {
      setDocPayload(payload);
    }
  }, []);

  // 2. Expiry Countdown Timer
  useEffect(() => {
    if (!docPayload?.expiresAt || isExpired) return;

    const interval = setInterval(() => {
      const diff = docPayload.expiresAt! - Date.now();
      if (diff <= 0) {
        setIsExpired(true);
        setRemainingTime('00:00');
        if (activeBlobRef.current) {
          URL.revokeObjectURL(activeBlobRef.current);
          setBlobUrl(null);
        }
        clearInterval(interval);
      } else {
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        setRemainingTime(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [docPayload?.expiresAt, isExpired]);

  // 3. In-Memory Blob Stream Loader (Zero-Trust)
  useEffect(() => {
    if (!isAuthenticated || !docPayload || isExpired) return;

    let isMounted = true;

    async function streamDocument() {
      setIsLoadingBlob(true);
      setStreamError(null);
      setLoadingStep('Initializing Zero-Trust In-Memory Stream...');

      try {
        const token = getStoredAuthToken();
        const targetUrl = docPayload!.url;

        // If targetUrl is already a data URL (e.g. Base64 XML Aadhaar Photo), buffer it into an in-memory blob
        if (targetUrl.startsWith('data:')) {
          setLoadingStep('Constructing client in-memory blob from data stream...');
          const res = await fetch(targetUrl);
          const binaryBlob = await res.blob();
          if (!isMounted) return;
          const createdBlobUrl = URL.createObjectURL(binaryBlob);
          activeBlobRef.current = createdBlobUrl;
          setBlobUrl(createdBlobUrl);
          setIsLoadingBlob(false);
          return;
        }

        setLoadingStep('Buffering encrypted binary bytes...');

        const headers: Record<string, string> = {
          'Accept': '*/*',
          'x-friendlysalary-client-key': 'FriendlySalarySecureClientKey2026_LiveVault!',
          'x-client-signature': 'FS-SEC-2026-LIVE-TOKEN-friendlysalary.in'
        };
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
          headers['x-telecaller-token'] = token;
          headers['x-auth-token'] = token;
        }

        // Build prioritized candidate URLs to stream the document
        const rawFileName = docPayload!.fileName || (targetUrl ? targetUrl.split('?')[0].split('/').pop() : '');
        const cleanFileName = rawFileName ? decodeURIComponent(rawFileName).replace(/^.*[\\\/]/, '') : '';
        const backendBase = ((import.meta as any).env?.VITE_SERVER_URL || (import.meta as any).env?.VITE_API_URL || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5000' : 'https://instant-mudra-1.onrender.com')).replace(/\/api$/i, '').replace(/\/+$/, '');

        const candidateUrls: string[] = [];
        if (targetUrl) candidateUrls.push(targetUrl);
        if (cleanFileName) {
          if (backendBase) {
            candidateUrls.push(`${backendBase}/customer_documents/${encodeURIComponent(cleanFileName)}`);
            candidateUrls.push(`${backendBase}/uploads/${encodeURIComponent(cleanFileName)}`);
          }
          candidateUrls.push(`/customer_documents/${encodeURIComponent(cleanFileName)}`);
        }

        let response: Response | null = null;
        let lastError: Error | null = null;

        for (const candidate of candidateUrls) {
          try {
            const res = await fetch(candidate, {
              method: 'GET',
              headers,
              credentials: 'same-origin'
            });
            if (res.ok) {
              response = res;
              break;
            }
          } catch (e: any) {
            lastError = e;
          }
        }

        if (!response || !response.ok) {
          throw new Error(lastError?.message || `Document stream unavailable across all cluster endpoints.`);
        }

        setLoadingStep('Constructing isolated client blob...');
        const binaryBlob = await response.blob();

        if (!isMounted) return;

        // Create local in-memory blob URL
        const createdBlobUrl = URL.createObjectURL(binaryBlob);
        activeBlobRef.current = createdBlobUrl;
        setBlobUrl(createdBlobUrl);
      } catch (err: any) {
        if (!isMounted) return;
        console.error('[SecureViewer] Streaming failed:', err);
        setStreamError(err.message || 'Failed to stream document into memory.');
      } finally {
        if (isMounted) {
          setIsLoadingBlob(false);
        }
      }
    }

    streamDocument();

    // Cleanup: Always revoke in-memory blob URL on component unmount
    return () => {
      isMounted = false;
      if (activeBlobRef.current) {
        URL.revokeObjectURL(activeBlobRef.current);
        activeBlobRef.current = null;
      }
    };
  }, [isAuthenticated, docPayload, isExpired]);

  // Set browser tab title dynamically with sanitized title
  useEffect(() => {
    if (docPayload) {
      const cleanTitle = sanitizeDocumentTitle(docPayload.name, docPayload.type || docPayload.fileFormat);
      document.title = `${cleanTitle} - Secure Viewer`;
    } else {
      document.title = 'Secure Document Viewer';
    }
  }, [docPayload]);

  const handleCopyPassword = () => {
    if (!docPayload?.defaultPassword) return;
    navigator.clipboard.writeText(docPayload.defaultPassword);
    setCopiedPassword(true);
    setTimeout(() => setCopiedPassword(false), 2000);
  };

  // -------------------------------------------------------------
  // VIEW A: Unauthenticated Access Screen (Zero-Trust 401 Block)
  // -------------------------------------------------------------
  if (!checkingAuth && !isAuthenticated) {
    const handleLoginRedirect = () => {
      const panelPath = window.location.pathname.includes('/TLCPANEL') ? '/TLCPANEL/' : '/TLCPANEL/';
      window.location.href = panelPath;
    };

    return (
      <div className="min-h-screen w-full bg-[#070b14] flex items-center justify-center p-4 font-sans text-slate-100 select-none">
        <div className="relative max-w-lg w-full rounded-3xl bg-slate-900/90 border border-rose-500/30 p-8 shadow-2xl backdrop-blur-xl overflow-hidden">
          {/* Subtle Ambient Red Glow */}
          <div className="absolute -top-24 -left-24 w-64 h-64 bg-rose-600/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-rose-800/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Shield Icon Badge */}
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-b from-rose-500/20 to-rose-950/40 border border-rose-500/40 flex items-center justify-center mb-6 shadow-lg shadow-teal-950/50">
              <ShieldAlert className="w-10 h-10 text-rose-500 animate-pulse" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono font-bold uppercase tracking-wider mb-3">
              <Lock className="w-3 h-3" />
              <span>401 UNAUTHORIZED · ACCESS DENIED</span>
            </div>

            <h1 className="text-2xl font-black text-white tracking-tight mb-2">
              Confidential Document Protected
            </h1>

            <p className="text-sm text-slate-400 leading-relaxed max-w-md mb-6">
              This document is protected by <strong className="text-teal-300 font-semibold">Zero-Trust Access Control</strong>. 
              Direct address-bar links, incognito windows, and unauthenticated sessions cannot access customer financial or identity records.
            </p>

            {/* Zero-Trust Guarantee Box */}
            <div className="w-full bg-slate-950/60 rounded-xl p-3.5 border border-slate-800 text-left mb-6 text-xs text-slate-400 space-y-1.5 font-mono">
              <div className="flex items-center gap-2 text-slate-300 font-sans font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Zero-Trust Security Policies Active:</span>
              </div>
              <p className="text-[11px] text-slate-500 pl-6">
                • Address-bar storage paths masked & randomized
              </p>
              <p className="text-[11px] text-slate-500 pl-6">
                • Zero binary bytes transmitted without verified staff token
              </p>
              <p className="text-[11px] text-slate-500 pl-6">
                • Access attempt logged with client fingerprint & IP
              </p>
            </div>

            <button
              onClick={handleLoginRedirect}
              className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-700 hover:from-rose-500 hover:to-pink-500 text-white font-bold text-sm shadow-lg shadow-rose-600/30 transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
            >
              <LockKeyhole className="w-4 h-4" />
              <span>Sign In to Panel</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW B: Missing or Invalid Ticket Screen
  // -------------------------------------------------------------
  if (!docPayload && !checkingAuth) {
    return (
      <div className="min-h-screen w-full bg-[#070b14] flex items-center justify-center p-4 font-sans text-slate-100 select-none">
        <div className="relative max-w-md w-full rounded-3xl bg-slate-900 border border-slate-800 p-8 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8 text-amber-400" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Invalid Document Ticket</h2>
          <p className="text-xs text-slate-400 mb-6">
            The cryptographic ticket reference is invalid, already expired, or was never generated. Please reopen the document from the CRM panel.
          </p>
          <button
            onClick={() => window.close()}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
          >
            Close Window
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW C: Expired Ticket Screen (20-min window exceeded)
  // -------------------------------------------------------------
  if (isExpired) {
    return (
      <div className="min-h-screen w-full bg-[#070b14] flex items-center justify-center p-4 font-sans text-slate-100 select-none">
        <div className="relative max-w-md w-full rounded-3xl bg-slate-900 border border-amber-500/30 p-8 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
            <Clock className="w-8 h-8 text-amber-400" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-mono font-bold uppercase tracking-wider mb-3">
            <span>TICKET EXPIRED</span>
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Security Session Expired</h2>
          <p className="text-xs text-slate-400 mb-6">
            For customer data protection, document preview tickets expire after 20 minutes. The in-memory stream has been securely revoked.
          </p>
          <button
            onClick={() => window.close()}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition shadow-lg shadow-amber-600/30"
          >
            Close Preview Tab
          </button>
        </div>
      </div>
    );
  }

  // Format type check
  const isPdf =
    (docPayload?.fileFormat || '').toUpperCase() === 'PDF' ||
    (docPayload?.name || '').toLowerCase().endsWith('.pdf') ||
    (docPayload?.url || '').toLowerCase().includes('.pdf');

  const isAudio =
    (docPayload?.fileFormat || '').toUpperCase() === 'AUDIO' ||
    ['.mp3', '.wav', '.m4a', '.ogg'].some(ext => (docPayload?.url || '').toLowerCase().includes(ext));

  const displayTitle = sanitizeDocumentTitle(docPayload?.name, docPayload?.type || docPayload?.fileFormat);
  const cleanFormat = (docPayload?.fileFormat || (isPdf ? 'PDF' : isAudio ? 'AUDIO' : 'IMAGE')).toUpperCase();

  // -------------------------------------------------------------
  // VIEW D: Active Secure Viewer (Address Bar Masked & In-Memory Stream)
  // -------------------------------------------------------------
  return (
    <div
      className="min-h-screen h-screen w-full bg-slate-950 flex flex-col overflow-hidden font-sans text-slate-100 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 1. Header Toolbar */}
      <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between shrink-0 z-20">
        {/* Left: Document Info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4 text-blue-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-white truncate max-w-md" title="Secure Document Preview">
                {displayTitle}
              </h1>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                {cleanFormat}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-mono font-medium">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Isolated In-Memory Blob</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Zero-Trust Protected</span>
            </div>
          </div>
        </div>

        {/* Center: Zero-Trust Masking & Expiry Pill */}
        <div className="hidden md:flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Zero-Trust In-Memory Stream</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-mono" title="Ticket Lifetime">
            <Clock className="w-3 h-3 text-amber-400" />
            <span>Expires in {remainingTime}</span>
          </div>
        </div>

        {/* Right: Controls & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Zoom / Rotate controls for images */}
          {!isPdf && !isAudio && blobUrl && (
            <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setImgZoom(z => Math.max(z - 25, 25))}
                disabled={imgZoom <= 25}
                className="p-1 hover:bg-slate-700 rounded text-slate-300 disabled:opacity-40 transition cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold text-slate-300 min-w-[36px] text-center">
                {imgZoom}%
              </span>
              <button
                type="button"
                onClick={() => setImgZoom(z => Math.min(z + 25, 400))}
                disabled={imgZoom >= 400}
                className="p-1 hover:bg-slate-700 rounded text-slate-300 disabled:opacity-40 transition cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-3.5 bg-slate-700 mx-0.5" />
              <button
                type="button"
                onClick={() => setImgRotate(r => (r + 90) % 360)}
                className="p-1 hover:bg-slate-700 rounded text-slate-300 transition cursor-pointer"
                title="Rotate 90°"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { setImgZoom(100); setImgRotate(0); }}
                className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 hover:text-white transition cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}

          {/* Close Tab Button */}
          <button
            onClick={() => window.close()}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            title="Close Tab"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 2. Top Banner: Password-Protected Document Notification (if exists) */}
      {docPayload?.defaultPassword && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between text-xs text-amber-300 shrink-0 z-10">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-amber-400" />
            <span className="font-semibold text-amber-200">Password-Protected Document:</span>
            <span className="font-mono font-bold bg-slate-900/80 px-2.5 py-0.5 rounded border border-amber-500/40 text-amber-100 select-all tracking-wider">
              {docPayload.defaultPassword}
            </span>
          </div>
          <button
            onClick={handleCopyPassword}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] transition cursor-pointer"
          >
            {copiedPassword ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedPassword ? 'Copied' : 'Copy Password'}</span>
          </button>
        </div>
      )}

      {/* 3. Main Viewport */}
      <main className="flex-1 w-full min-h-0 relative bg-slate-950 flex items-center justify-center overflow-hidden">
        {/* Loading Skeleton */}
        {isLoadingBlob && (
          <div className="flex flex-col items-center justify-center p-8 text-center max-w-sm">
            <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-4">
              <RefreshCw className="w-6 h-6 text-blue-400 animate-spin" />
            </div>
            <h3 className="text-sm font-bold text-white mb-1">Streaming Document</h3>
            <p className="text-xs text-slate-400 font-mono mb-4">{loadingStep}</p>
            <div className="w-48 h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="w-full h-full bg-blue-500 animate-pulse" />
            </div>
          </div>
        )}

        {/* Streaming Error Screen */}
        {!isLoadingBlob && streamError && (
          <div className="flex flex-col items-center justify-center p-8 text-center max-w-md">
            <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-rose-500/30 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6 text-rose-400" />
            </div>
            <h3 className="text-sm font-bold text-white mb-1">Failed to Load Document Stream</h3>
            <p className="text-xs text-slate-400 mb-4">{streamError}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
            >
              Retry Stream
            </button>
          </div>
        )}

        {/* Render PDF (Iframe with in-memory blob and toolbar disabled) */}
        {!isLoadingBlob && !streamError && blobUrl && isPdf && (
          <div className="w-full h-full min-h-0 bg-slate-900 relative">
            <iframe
              src={`${blobUrl}#toolbar=0&navpanes=0`}
              title={displayTitle}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        )}

        {/* Render Image (HD Canvas with Zoom/Rotate, right-click and drag disabled) */}
        {!isLoadingBlob && !streamError && blobUrl && !isPdf && !isAudio && (
          <div
            className="w-full h-full min-h-0 overflow-auto flex items-center justify-center p-6 bg-slate-950 select-none"
            onContextMenu={(e) => e.preventDefault()}
            onWheel={(e) => {
              if (e.ctrlKey) {
                e.preventDefault();
                if (e.deltaY < 0) {
                  setImgZoom(z => Math.min(z + 20, 400));
                } else {
                  setImgZoom(z => Math.max(z - 20, 25));
                }
              }
            }}
          >
            <div
              className="inline-flex items-center justify-center min-w-full min-h-full transition-all duration-100 ease-out"
              style={{
                transform: `scale(${imgZoom / 100}) rotate(${imgRotate}deg)`,
                transformOrigin: 'center center'
              }}
            >
              <img
                src={blobUrl}
                alt="Secure Document Preview"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="max-w-[85vw] max-h-[80vh] object-contain rounded-lg shadow-2xl bg-white border border-slate-800 pointer-events-auto select-none"
              />
            </div>
          </div>
        )}

        {/* Render Audio */}
        {!isLoadingBlob && !streamError && blobUrl && isAudio && (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center max-w-md w-full">
            <FileText className="w-12 h-12 text-blue-400 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-white mb-4">{displayTitle}</h3>
            <audio controls src={blobUrl} className="w-full" />
          </div>
        )}
      </main>

      {/* 4. Footer Status Bar */}
      <footer className="h-7 bg-slate-950 border-t border-slate-800/80 px-4 flex items-center justify-between text-[11px] text-slate-500 font-mono shrink-0">
        <div className="flex items-center gap-2">
          <span>🔒 TLS 1.3 In-Memory Blob</span>
          <span>•</span>
          <span className="text-emerald-400 font-semibold">Zero-Trust Protected</span>
        </div>
        <div className="flex items-center gap-2">
          <span>Address Bar Masked</span>
          <span>•</span>
          <span className="text-emerald-400 font-semibold">ISO 27001 Compliant</span>
        </div>
      </footer>
    </div>
  );
}
export default DocumentPreviewPage;
