/**
 * Statement Visual Enhancer & Color-Coding Controller
 * Dynamically highlights Financial Statement Summary cards and Transaction Ledgers
 */

(function () {
  'use strict';

  const _statementCache = new Map();
  let _fetchingLoan = false;

  function getCurrentStatementLoanId() {
    // 1. Direct inspection of the active Statement "Account Identifiers" header:
    // HTML in statement: <span>Loan ID: </span><strong class="text-primary...">h.loanId</strong>
    const allPs = Array.from(document.querySelectorAll('p, div, span'));
    const loanIdEl = allPs.find(p => p.children.length > 0 && (p.innerText || '').includes('Loan ID:'));
    if (loanIdEl) {
      const strong = loanIdEl.querySelector('strong');
      if (strong && strong.innerText.trim()) {
        const id = strong.innerText.trim();
        if (id && id !== '—') return id;
      }
      const m = (loanIdEl.innerText || '').match(/Loan\s*ID\s*:\s*([A-Za-z0-9_-]+)/i);
      if (m && m[1] && m[1] !== '—') return m[1].trim();
    }

    // 2. Direct inspection of Lead ID if Loan ID not yet assigned
    const leadIdEl = allPs.find(p => p.children.length > 0 && (p.innerText || '').includes('Lead ID:'));
    if (leadIdEl) {
      const strong = leadIdEl.querySelector('strong');
      if (strong && strong.innerText.trim()) {
        const id = strong.innerText.trim();
        if (id && id !== '—') return id;
      }
      const m = (leadIdEl.innerText || '').match(/Lead\s*ID\s*:\s*([A-Za-z0-9_-]+)/i);
      if (m && m[1] && m[1] !== '—') return m[1].trim();
    }

    // 3. Dropdown value if selected
    const borrowerSelect = document.querySelector('select');
    if (borrowerSelect && borrowerSelect.value) {
      const v = borrowerSelect.value.trim();
      if (v) return v;
    }

    return '';
  }

  // Base API resolver - ensures requests route to instantmudra.net/account/api
  function getApiBase() {
    if (typeof window !== "undefined" && window.__INSTANT_MUDRA_API_URL__) return window.__INSTANT_MUDRA_API_URL__;
    if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) return "http://localhost:5005/api";
    return "https://instant-mudra-6.onrender.com/api";
  }

  // Universal Asset / Proof URL Resolver (eliminates double /api/api bugs across environments)
  function resolveAssetUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    const base = getApiBase();
    const origin = base.replace(/\/api\/?$/i, '') || (typeof window !== 'undefined' ? window.location.origin : '');
    const cleanUrl = url.startsWith('/') ? url : `/${url}`;

    // If url already has /api prefix, prepend only origin
    if (cleanUrl.startsWith('/api/')) {
      return `${origin}${cleanUrl}`;
    }
    // Static uploads & direct document/repayment directories
    if (cleanUrl.startsWith('/uploads/') || cleanUrl.startsWith('/customer_repayments/') || cleanUrl.startsWith('/customer_documents/')) {
      return `${origin}${cleanUrl}`;
    }
    // Normal endpoint path
    const cleanBase = base.replace(/\/+$/, '');
    return `${cleanBase}${cleanUrl}`;
  }

  async function fetchLoanStatementDetails(loanId) {
    if (!loanId || loanId === 'Current Loan') return null;
    const cleanId = String(loanId).trim();
    if (_statementCache.has(cleanId)) return _statementCache.get(cleanId);
    if (_fetchingLoan) return null;
    _fetchingLoan = true;
    try {
      const apiBase = getApiBase();
      const token = localStorage.getItem('token') ||
                    localStorage.getItem('friendly_salary_token') || localStorage.getItem('fundlelo_token') ||
                    localStorage.getItem('account_token') ||
                    localStorage.getItem('swiftlend_auth_token') ||
                    sessionStorage.getItem('token') || '';
      const headers = { 'Accept': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${apiBase}/statements?loanId=${encodeURIComponent(cleanId)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.statements && data.statements.length > 0) {
          const stmt = data.statements[0];
          _statementCache.set(cleanId, stmt);
          _statementCache.set(String(stmt.loanId).trim(), stmt);
          return stmt;
        }
      }
    } catch (e) {
      console.warn('[Statement Details Fetch Notice]:', e);
    } finally {
      _fetchingLoan = false;
    }
    return null;
  }

  async function fetchRepaymentProofs(loanId, userId) {
    if (!loanId && !userId) return { success: false, files: [] };
    try {
      const apiBase = getApiBase();
      const token = localStorage.getItem('token') ||
                    localStorage.getItem('friendly_salary_token') || localStorage.getItem('fundlelo_token') ||
                    localStorage.getItem('account_token') ||
                    localStorage.getItem('swiftlend_auth_token') ||
                    sessionStorage.getItem('token') || '';
      const headers = { 'Accept': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const targetId = loanId || userId;
      let url = `${apiBase}/statements/${encodeURIComponent(targetId)}/repayment-proofs`;
      if (userId) url += `?userId=${encodeURIComponent(userId)}`;

      const res = await fetch(url, { headers });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[Repayment Proofs Fetch Warning]:', e);
    }
    return { success: false, files: [] };
  }

  async function openPaymentProofModal(proofData) {
    const oldModal = document.getElementById('st-proof-modal');
    if (oldModal) oldModal.remove();

    const currentLoanId = String(proofData.loanId || getCurrentStatementLoanId() || '').trim();
    if (!currentLoanId) return;

    // Fetch full statement details if needed to ensure we have userId, customerName, outstanding, etc.
    let stmt = null;
    try {
      stmt = await fetchLoanStatementDetails(currentLoanId);
    } catch(e) {}

    const targetUserId = String(proofData.userId || stmt?.userId || '').trim();
    const customerName = proofData.customerName || stmt?.customerName || proofData.borrower || 'Borrower';
    const loanIdStr = proofData.loanId || stmt?.loanId || currentLoanId;
    const isClosed = proofData.isClosed || stmt?.isClosed || String(stmt?.status || '').toUpperCase() === 'CLOSED';

    // Robust currency number parser to prevent any NaN display
    const parseAmount = (val) => {
      if (val == null || val === '') return null;
      if (typeof val === 'number') return isNaN(val) ? null : val;
      const cleaned = String(val).replace(/[^0-9.-]/g, '');
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? null : parsed;
    };

    // Calculate Amount Paid/Settled safely
    let resolvedAmount = parseAmount(proofData.amount);
    if (resolvedAmount == null || resolvedAmount === 0) {
      if (stmt?.summary?.repaymentsCredit != null) {
        resolvedAmount = parseAmount(stmt.summary.repaymentsCredit);
      } else if (stmt?.totalPaid != null) {
        resolvedAmount = parseAmount(stmt.totalPaid);
      } else if (Array.isArray(stmt?.ledger)) {
        const creditSum = stmt.ledger.reduce((sum, item) => sum + (parseAmount(item.credit) || 0), 0);
        if (creditSum > 0) resolvedAmount = creditSum;
      }
    }
    const finalAmountVal = resolvedAmount != null ? resolvedAmount : 0;
    const amountStr = `₹${finalAmountVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    // Calculate Current Outstanding safely
    let rawOut = proofData.outstanding || stmt?.outstanding || stmt?.summary?.closingBalance || '₹0.00';
    let finalOutstandingStr = rawOut;
    const parsedOut = parseAmount(rawOut);
    if (parsedOut != null) {
      finalOutstandingStr = `₹${parsedOut.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    const dateStr = proofData.date || stmt?.generatedOn || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const refStr = proofData.referenceNo || proofData.reference || proofData.transaction_reference || '—';
    const methodStr = proofData.paymentMethod || proofData.payment_method || 'Bank Transfer (IMPS / NEFT)';
    const remarksStr = proofData.remarks || 'Payment verified and reconciled by Account Manager';

    // Generate initials for avatar
    const nameWords = customerName.trim().split(/\s+/);
    const initials = nameWords.length > 1
      ? (nameWords[0][0] + nameWords[nameWords.length - 1][0]).toUpperCase()
      : customerName.substring(0, 2).toUpperCase();

    // Build modal container immediately with loading placeholder
    const modalHtml = `
      <div id="st-proof-modal" class="st-proof-modal-overlay">
        <div class="st-proof-modal-container" id="st-proof-container-box">
          <!-- Premium Header -->
          <div class="st-proof-modal-header">
            <div style="display: flex; align-items: center; gap: 14px;">
              <div class="st-proof-avatar-pill">${initials}</div>
              <div>
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <h3 style="margin: 0; font-size: 16.5px; font-weight: 700; color: #ffffff; letter-spacing: -0.2px;">Verified Payment Proofs</h3>
                  <span class="st-proof-header-badge-live">Live Verified</span>
                </div>
                <div class="st-proof-header-subtitle">
                  <span>Loan: <strong>${loanIdStr}</strong></span>
                  <span class="st-proof-dot-sep">·</span>
                  <span>Borrower: <strong>${customerName}</strong></span>
                  ${targetUserId ? `<span class="st-proof-dot-sep">·</span><span>UID: <strong>${targetUserId}</strong></span>` : ''}
                  <span class="st-proof-dot-sep">·</span>
                  <span style="color: #34d399; font-weight: 600;">📁 customer_repayments/${targetUserId || 'userID'}/</span>
                </div>
              </div>
            </div>
            <button type="button" id="st-proof-close-x" class="st-proof-close-btn" title="Close modal (Esc)">✕</button>
          </div>

          <!-- Body -->
          <div class="st-proof-modal-body">
            <!-- Dynamic Collection Proofs Container -->
            <div class="st-proof-multi-container" id="st-proof-multi-box">
              <div class="st-proof-multi-header">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-size: 14px;">📁</span>
                  <span>Collection Team Proof Repository (customer_repayments/${targetUserId || 'userID'}/):</span>
                </div>
                <span id="st-proof-count-badge" class="st-proof-badge-count">Checking repository...</span>
              </div>
              <div id="st-proof-files-list-wrap">
                <div style="padding: 10px; text-align: center; color: #64748b; font-size: 12px;">
                  ⏳ Loading payment proofs from customer_repayments folder...
                </div>
              </div>
            </div>

            <!-- Enhanced Interactive Preview Stage -->
            <div class="st-proof-viewer-wrapper">
              <!-- Viewer Controls Toolbar -->
              <div class="st-proof-viewer-toolbar">
                <div style="display: flex; align-items: center; gap: 4px;">
                  <button type="button" class="st-proof-tool-btn" id="st-tool-zoom-out" title="Zoom Out (-)">
                    <span>➖</span>
                  </button>
                  <button type="button" class="st-proof-tool-btn" id="st-tool-zoom-reset" title="Reset Zoom (100%)">
                    <span id="st-tool-zoom-label" style="font-family: monospace; font-size: 11px; font-weight: 700;">100%</span>
                  </button>
                  <button type="button" class="st-proof-tool-btn" id="st-tool-zoom-in" title="Zoom In (+)">
                    <span>➕</span>
                  </button>
                  <button type="button" class="st-proof-tool-btn" id="st-tool-rotate" title="Rotate 90° Clockwise">
                    <span>🔄 Rotate</span>
                  </button>
                  <button type="button" class="st-proof-tool-btn" id="st-tool-fullscreen" title="Toggle Lightbox / Fullscreen">
                    <span id="st-tool-fullscreen-icon">⛶</span><span>Expand</span>
                  </button>
                </div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <button type="button" class="st-proof-tool-btn" id="st-tool-copy-link" title="Copy clean image URL to clipboard">
                    <span>📋</span><span id="st-tool-copy-text">Copy Link</span>
                  </button>
                  <a id="st-tool-full-res-link" href="#" target="_blank" rel="noopener noreferrer" class="st-proof-tool-btn st-proof-tool-link" title="Open high resolution document in new tab">
                    <span>↗ Full Tab</span>
                  </a>
                  <a id="st-tool-download-link" href="#" download="" class="st-proof-tool-btn st-proof-tool-link-green" title="Download original document file">
                    <span>📥 Download</span>
                  </a>
                </div>
              </div>

              <!-- Main Canvas / Preview Stage -->
              <div class="st-proof-preview-container" id="st-proof-preview-area">
                <div style="color: #94a3b8; font-size: 12.5px; display: flex; align-items: center; gap: 8px;">
                  <span class="st-spinner-sm"></span> Loading document preview...
                </div>
              </div>
            </div>

            <!-- Audit & Reconciled Financials Card (6-Metric Responsive Grid) -->
            <div class="st-proof-meta-grid">
              <div class="st-proof-meta-item">
                <div class="st-proof-meta-header">
                  <span class="st-proof-meta-icon">💰</span>
                  <span class="st-proof-meta-label">Amount Settled / Paid</span>
                </div>
                <span class="st-proof-meta-value font-mono" style="color: #059669; font-size: 16.5px;">${amountStr}</span>
                <span style="font-size: 10px; color: #059669; font-weight: 600;">Reconciled Credit</span>
              </div>

              <div class="st-proof-meta-item">
                <div class="st-proof-meta-header">
                  <span class="st-proof-meta-icon">⚖️</span>
                  <span class="st-proof-meta-label">Current Outstanding</span>
                </div>
                <span class="st-proof-meta-value font-mono" style="color: ${isClosed ? '#059669' : '#e11d48'}; font-size: 16.5px;">${finalOutstandingStr}</span>
                <span style="font-size: 10px; color: ${isClosed ? '#059669' : '#e11d48'}; font-weight: 600;">${isClosed ? 'Zero Balance' : 'Pending Recovery'}</span>
              </div>

              <div class="st-proof-meta-item">
                <div class="st-proof-meta-header">
                  <span class="st-proof-meta-icon">🏛️</span>
                  <span class="st-proof-meta-label">Payment Channel</span>
                </div>
                <span class="st-proof-meta-value" style="font-size: 13px;">${methodStr}</span>
                <span style="font-size: 10px; color: #64748b; font-weight: 500;">Direct Inward Credit</span>
              </div>

              <div class="st-proof-meta-item">
                <div class="st-proof-meta-header">
                  <span class="st-proof-meta-icon">🔢</span>
                  <span class="st-proof-meta-label">Transaction Reference</span>
                  ${refStr !== '—' && refStr !== '-' ? `<button type="button" id="st-btn-copy-ref" class="st-btn-copy-chip" title="Copy reference">Copy</button>` : ''}
                </div>
                <span class="st-proof-meta-value font-mono" style="color: #4338ca; font-size: 13px; word-break: break-all;">${refStr}</span>
                <span style="font-size: 10px; color: #64748b; font-weight: 500;">UTR / Bank Sequence</span>
              </div>

              <div class="st-proof-meta-item">
                <div class="st-proof-meta-header">
                  <span class="st-proof-meta-icon">📅</span>
                  <span class="st-proof-meta-label">Reconciliation Date</span>
                </div>
                <span class="st-proof-meta-value" style="font-size: 13px;">${dateStr}</span>
                <span style="font-size: 10px; color: #64748b; font-weight: 500;">Statement Ledger Date</span>
              </div>

              <div class="st-proof-meta-item">
                <div class="st-proof-meta-header">
                  <span class="st-proof-meta-icon">📌</span>
                  <span class="st-proof-meta-label">Loan Account Status</span>
                </div>
                <div>
                  <span class="st-proof-status-pill ${isClosed ? 'closed' : 'active'}">
                    ${isClosed ? '✓ Officially Closed' : '⏳ Active / In Collection'}
                  </span>
                </div>
                <span style="font-size: 10px; color: #64748b; font-weight: 500;">Verified via Core LMS</span>
              </div>
            </div>

            <!-- Verification Notes & Audit Trail -->
            <div class="st-proof-remarks-card">
              <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
                <span style="font-size: 14px;">🛡️</span>
                <span style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px;">Verification Notes & Remarks:</span>
              </div>
              <div style="font-size: 12.5px; color: #1e293b; line-height: 1.45; font-weight: 500;">
                ${remarksStr}
              </div>
              <div style="font-size: 10.5px; color: #94a3b8; margin-top: 4px;">
                Secured Audit Trail · Verified from dynamic path: <code>customer_repayments/${targetUserId || 'userID'}</code>
              </div>
            </div>
          </div>

          <!-- Premium Footer -->
          <div class="st-proof-modal-footer">
            <div style="font-size: 11.5px; color: #64748b; display: flex; align-items: center; gap: 7px;">
              <span style="color: #059669;">🛡️</span>
              <span><strong>Authenticated Proof</strong> · Stored in protected customer_repayments folder</span>
            </div>
            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;" id="st-proof-footer-actions">
              ${!isClosed ? `
                <button type="button" id="st-proof-btn-close-loan" class="st-btn-close-account" style="padding: 8px 16px; font-size: 12px;">
                  <span>🔒</span><span>Close Loan (Full Payoff)</span>
                </button>
                <button type="button" id="st-proof-btn-partial-loan" class="st-btn-partial-account" style="padding: 8px 16px; font-size: 12px;">
                  <span>💳</span><span>Partial Payment</span>
                </button>
              ` : `
                <span class="badge-table-closed-loan" style="padding: 7px 14px; font-size: 12px;">✓ Officially Closed</span>
              `}
              <button type="button" id="st-proof-btn-print" class="st-proof-btn-print" title="Print payment receipt and audit details">
                <span>🖨️ Print Slip</span>
              </button>
              <button type="button" id="st-proof-close-btn" class="st-proof-btn-cancel">
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const modal = document.getElementById('st-proof-modal');
    const containerBox = document.getElementById('st-proof-container-box');
    const closeX = document.getElementById('st-proof-close-x');
    const closeBtn = document.getElementById('st-proof-close-btn');
    const previewArea = document.getElementById('st-proof-preview-area');
    const filesWrap = document.getElementById('st-proof-files-list-wrap');
    const countBadge = document.getElementById('st-proof-count-badge');
    const btnCloseLoan = document.getElementById('st-proof-btn-close-loan');
    const btnPartialLoan = document.getElementById('st-proof-btn-partial-loan');
    const btnPrint = document.getElementById('st-proof-btn-print');
    const btnCopyRef = document.getElementById('st-btn-copy-ref');

    // Viewer toolbar elements
    const btnZoomIn = document.getElementById('st-tool-zoom-in');
    const btnZoomOut = document.getElementById('st-tool-zoom-out');
    const btnZoomReset = document.getElementById('st-tool-zoom-reset');
    const lblZoom = document.getElementById('st-tool-zoom-label');
    const btnRotate = document.getElementById('st-tool-rotate');
    const btnFullscreen = document.getElementById('st-tool-fullscreen');
    const btnCopyLink = document.getElementById('st-tool-copy-link');
    const lblCopyText = document.getElementById('st-tool-copy-text');
    const linkFullRes = document.getElementById('st-tool-full-res-link');
    const linkDownload = document.getElementById('st-tool-download-link');

    // Interactive Image Transformation State
    let zoomLevel = 1.0;
    let rotateDeg = 0;
    let isFullscreen = false;
    let activeFileUrl = '';
    let activeDownloadUrl = '';
    let activeFileName = '';

    const applyTransform = () => {
      const img = previewArea.querySelector('.st-proof-img-display');
      if (img) {
        img.style.transform = `scale(${zoomLevel}) rotate(${rotateDeg}deg)`;
        img.style.cursor = zoomLevel > 1.0 ? 'grab' : 'zoom-in';
      }
      if (lblZoom) lblZoom.innerText = `${Math.round(zoomLevel * 100)}%`;
    };

    if (btnZoomIn) {
      btnZoomIn.onclick = () => {
        if (zoomLevel < 3.0) {
          zoomLevel = Math.min(3.0, +(zoomLevel + 0.25).toFixed(2));
          applyTransform();
        }
      };
    }
    if (btnZoomOut) {
      btnZoomOut.onclick = () => {
        if (zoomLevel > 0.5) {
          zoomLevel = Math.max(0.5, +(zoomLevel - 0.25).toFixed(2));
          applyTransform();
        }
      };
    }
    if (btnZoomReset) {
      btnZoomReset.onclick = () => {
        zoomLevel = 1.0;
        rotateDeg = 0;
        applyTransform();
      };
    }
    if (btnRotate) {
      btnRotate.onclick = () => {
        rotateDeg = (rotateDeg + 90) % 360;
        applyTransform();
      };
    }
    if (btnFullscreen) {
      btnFullscreen.onclick = () => {
        isFullscreen = !isFullscreen;
        if (isFullscreen) {
          containerBox.classList.add('st-proof-container-fullscreen');
          btnFullscreen.classList.add('active');
          document.getElementById('st-tool-fullscreen-icon').innerText = '⛶';
        } else {
          containerBox.classList.remove('st-proof-container-fullscreen');
          btnFullscreen.classList.remove('active');
        }
      };
    }
    if (btnCopyLink) {
      btnCopyLink.onclick = () => {
        if (activeFileUrl) {
          navigator.clipboard.writeText(activeFileUrl).then(() => {
            lblCopyText.innerText = 'Copied!';
            btnCopyLink.style.background = '#059669';
            btnCopyLink.style.color = '#ffffff';
            setTimeout(() => {
              lblCopyText.innerText = 'Copy Link';
              btnCopyLink.style.background = '';
              btnCopyLink.style.color = '';
            }, 2000);
          }).catch(() => {
            prompt('Copy Document Link:', activeFileUrl);
          });
        }
      };
    }
    if (btnCopyRef) {
      btnCopyRef.onclick = () => {
        navigator.clipboard.writeText(refStr).then(() => {
          btnCopyRef.innerText = '✓ Copied';
          setTimeout(() => { btnCopyRef.innerText = 'Copy'; }, 2000);
        });
      };
    }
    if (btnPrint) {
      btnPrint.onclick = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>Payment Proof Slip - ${loanIdStr}</title>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 30px; color: #1e293b; }
              .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
              .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 20px; }
              .item { border: 1px solid #e2e8f0; padding: 10px; border-radius: 8px; }
              .label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }
              .val { font-size: 14px; font-weight: 700; margin-top: 4px; }
              .img-box { text-align: center; margin-top: 20px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; }
              img { max-width: 100%; max-height: 600px; object-fit: contain; }
            </style>
          </head>
          <body>
            <div class="header">
              <h2 style="margin: 0;">Instant Mudra Verified Payment Proof Receipt</h2>
              <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Generated on ${new Date().toLocaleString('en-IN')}</div>
            </div>
            <div class="grid">
              <div class="item"><div class="label">Loan Account</div><div class="val">${loanIdStr}</div></div>
              <div class="item"><div class="label">Borrower Name</div><div class="val">${customerName} (UID: ${targetUserId || '—'})</div></div>
              <div class="item"><div class="label">Amount Settled</div><div class="val" style="color:#059669;">${amountStr}</div></div>
              <div class="item"><div class="label">Current Outstanding</div><div class="val">${finalOutstandingStr}</div></div>
              <div class="item"><div class="label">Payment Mode</div><div class="val">${methodStr}</div></div>
              <div class="item"><div class="label">Transaction Reference</div><div class="val">${refStr}</div></div>
            </div>
            <div class="item" style="margin-bottom: 20px;"><div class="label">Verification Remarks</div><div class="val" style="font-size: 12.5px;">${remarksStr}</div></div>
            ${activeFileUrl ? `
              <div class="img-box">
                <div class="label" style="margin-bottom: 8px;">Attached Repayment Proof (${activeFileName})</div>
                <img src="${activeFileUrl}" alt="Proof Document" />
              </div>
            ` : ''}
            <script>window.onload = function() { window.print(); };</script>
          </body>
          </html>
        `);
        printWindow.document.close();
      };
    }

    const closeModal = () => { if (modal) modal.remove(); };
    closeX.addEventListener('click', closeModal);
    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    // Close on Escape key press
    const handleKeydown = (e) => {
      if (e.key === 'Escape') {
        if (isFullscreen) {
          containerBox.classList.remove('st-proof-container-fullscreen');
          isFullscreen = false;
        } else {
          closeModal();
          document.removeEventListener('keydown', handleKeydown);
        }
      }
    };
    document.addEventListener('keydown', handleKeydown);

    if (btnCloseLoan) {
      btnCloseLoan.onclick = () => {
        closeModal();
        openClosureModal(loanIdStr, customerName, finalOutstandingStr, 'FULL_CLOSURE');
      };
    }
    if (btnPartialLoan) {
      btnPartialLoan.onclick = () => {
        closeModal();
        openClosureModal(loanIdStr, customerName, finalOutstandingStr, 'PARTIALLY_CLOSE');
      };
    }

    // Fetch live proofs from customer_repayments/<userID>/
    fetchRepaymentProofs(loanIdStr, targetUserId).then(result => {
      const files = (result && result.files) ? result.files : [];

      if (countBadge) {
        countBadge.innerText = `${files.length} Document${files.length === 1 ? '' : 's'} Verified`;
      }

      if (files.length === 0) {
        filesWrap.innerHTML = `
          <div class="st-proof-empty-box">
            <span style="font-size: 22px;">📂</span>
            <div>
              <div style="font-weight: 700; font-size: 12px; color: #92400e;">No payment proofs found in customer_repayments/${result?.userId || targetUserId || 'userID'}/</div>
              <div style="font-size: 11px; color: #b45309; margin-top: 2px;">The collection team has not deposited proof files into this user folder yet. You can still proceed with closing the loan or recording a partial payment.</div>
            </div>
          </div>
        `;
        previewArea.innerHTML = `
          <div style="text-align: center; padding: 36px 20px; color: #94a3b8;">
            <div style="font-size: 42px; margin-bottom: 8px;">📄</div>
            <div style="font-size: 14px; font-weight: 700; color: #cbd5e1;">Awaiting Payment Proof from Collection Team</div>
            <div style="font-size: 11.5px; margin-top: 6px; color: #94a3b8;">Collection storage path: <code>customer_repayments/${result?.userId || targetUserId || 'userID'}</code></div>
          </div>
        `;
        if (linkFullRes) linkFullRes.style.display = 'none';
        if (linkDownload) linkDownload.style.display = 'none';
        if (btnCopyLink) btnCopyLink.style.display = 'none';
        return;
      }

      function renderPreview(idx) {
        const file = files[idx];
        if (!file) return;

        // Reset transforms
        zoomLevel = 1.0;
        rotateDeg = 0;
        if (lblZoom) lblZoom.innerText = '100%';

        // Resolve clean, environment-aware URLs using resolveAssetUrl (NO DOUBLE /api/api)
        const fullUrl = resolveAssetUrl(file.viewUrl);
        const downloadUrl = resolveAssetUrl(file.downloadUrl);

        activeFileUrl = fullUrl;
        activeDownloadUrl = downloadUrl;
        activeFileName = file.fileName;

        if (linkFullRes) {
          linkFullRes.style.display = 'inline-flex';
          linkFullRes.href = fullUrl;
        }
        if (linkDownload) {
          linkDownload.style.display = 'inline-flex';
          linkDownload.href = downloadUrl;
          linkDownload.setAttribute('download', file.fileName);
        }
        if (btnCopyLink) {
          btnCopyLink.style.display = 'inline-flex';
        }

        if (file.isPdf) {
          previewArea.innerHTML = `
            <div style="text-align: center; padding: 28px 20px; width: 100%;">
              <div style="font-size: 54px; margin-bottom: 12px;">📑</div>
              <div style="font-weight: 700; font-size: 15.5px; color: #f8fafc; margin-bottom: 4px;">${file.fileName}</div>
              <div style="font-size: 12px; color: #94a3b8; margin-bottom: 18px;">PDF Payment Receipt (${file.fileSize}) · Authenticated by Collection Team</div>
              <div style="display: flex; gap: 12px; justify-content: center; align-items: center; flex-wrap: wrap;">
                <a href="${fullUrl}" target="_blank" rel="noopener noreferrer" class="st-proof-btn-action-primary">
                  <span>↗ Open in PDF Viewer</span>
                </a>
                <a href="${downloadUrl}" download="${file.fileName}" class="st-proof-btn-action-emerald">
                  <span>📥 Download PDF</span>
                </a>
              </div>
            </div>
          `;
        } else {
          previewArea.innerHTML = `
            <div class="st-proof-img-stage" id="st-img-stage">
              <div class="st-proof-loading-indicator" id="st-img-loading">
                <span class="st-spinner-sm"></span> Loading high-resolution document...
              </div>
              <img src="${fullUrl}" alt="${file.fileName}" class="st-proof-img-display" id="st-active-img"
                onload="const l = document.getElementById('st-img-loading'); if (l) l.style.display = 'none'; this.style.display='block';"
                onerror="const l = document.getElementById('st-img-loading'); if (l) l.style.display = 'none'; document.getElementById('st-img-stage').innerHTML = '<div style=\\'text-align:center; padding:24px; color:#f87171;\\'>⚠️ Could not load image preview.<br><a href=\\'${fullUrl}\\' target=\\'_blank\\' style=\\'color:#60a5fa; text-decoration:underline; font-size:12px; margin-top:8px; display:inline-block;\\'>Open direct document link ↗</a></div>';"
                style="display: none;"
              />
            </div>
            <div class="st-proof-img-status-bar">
              <span class="st-proof-badge-verified">
                ✓ Authenticated Proof (${file.fileName} · ${file.fileSize})
              </span>
              <span style="font-size: 11px; color: #94a3b8;">
                Double-click image to toggle zoom · Drag when zoomed
              </span>
            </div>
          `;

          const activeImg = document.getElementById('st-active-img');
          if (activeImg) {
            // Double click to toggle zoom
            activeImg.ondblclick = () => {
              zoomLevel = zoomLevel === 1.0 ? 1.75 : 1.0;
              applyTransform();
            };

            // Mouse drag pan support when zoomed
            let isDragging = false;
            let startX = 0, startY = 0;
            let scrollLeft = 0, scrollTop = 0;

            previewArea.onmousedown = (e) => {
              if (zoomLevel <= 1.0) return;
              isDragging = true;
              startX = e.pageX - previewArea.offsetLeft;
              startY = e.pageY - previewArea.offsetTop;
              scrollLeft = previewArea.scrollLeft;
              scrollTop = previewArea.scrollTop;
              previewArea.style.cursor = 'grabbing';
            };

            window.addEventListener('mouseup', () => {
              if (isDragging) {
                isDragging = false;
                previewArea.style.cursor = '';
              }
            });

            previewArea.onmousemove = (e) => {
              if (!isDragging) return;
              e.preventDefault();
              const x = e.pageX - previewArea.offsetLeft;
              const y = e.pageY - previewArea.offsetTop;
              const walkX = (x - startX) * 1.5;
              const walkY = (y - startY) * 1.5;
              previewArea.scrollLeft = scrollLeft - walkX;
              previewArea.scrollTop = scrollTop - walkY;
            };
          }
        }

        // Update active tab style
        const allTabs = filesWrap.querySelectorAll('.st-proof-file-tab');
        allTabs.forEach((tab, tIdx) => {
          if (tIdx === idx) {
            tab.className = 'st-proof-file-tab active';
          } else {
            tab.className = 'st-proof-file-tab';
          }
        });
      }

      // Render tab list
      filesWrap.innerHTML = `
        <div class="st-proof-file-tabs">
          ${files.map((f, i) => `
            <button type="button" class="st-proof-file-tab ${i === 0 ? 'active' : ''}" data-idx="${i}" title="${f.fileName}">
              <span>${f.isPdf ? '📄' : '🖼️'}</span>
              <span class="st-proof-tab-name">${f.fileName}</span>
              <span class="st-proof-tab-size">(${f.fileSize})</span>
            </button>
          `).join('')}
        </div>
      `;

      filesWrap.querySelectorAll('.st-proof-file-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
          e.preventDefault();
          const idx = parseInt(tab.dataset.idx, 10);
          renderPreview(idx);
        });
      });

      renderPreview(0);
    });
  }


  function enhanceStatementModal() {
    const currentLoanId = getCurrentStatementLoanId();

    // 1. Highlight Financial Statement Summary Grid
    const summaryCards = document.querySelectorAll('.grid.grid-cols-2.sm\\:grid-cols-4.md\\:grid-cols-8 > div');
    if (summaryCards && summaryCards.length >= 8) {
      summaryCards.forEach((card) => {
        const text = card.innerText || '';
        if (text.includes('Disbursed')) {
          card.classList.add('st-card-disbursed');
        } else if (text.includes('Interest')) {
          card.classList.add('st-card-interest');
        } else if (text.includes('Fees') || text.includes('Penalties')) {
          card.classList.add('st-card-fees');
        } else if (text.includes('Repayments')) {
          card.classList.add('st-card-repayments');
        } else if (text.includes('Waivers')) {
          card.classList.add('st-card-waivers');
        } else if (text.includes('Outstanding')) {
          const valEl = card.querySelector('.font-mono') || card.lastElementChild;
          const val = valEl ? (parseFloat(valEl.innerText.replace(/[^0-9.]/g, '')) || 0) : 0;
          if (val === 0) {
            card.classList.add('st-card-outstanding-closed');
            if (!card.querySelector('.st-closed-pill')) {
              const pill = document.createElement('div');
              pill.className = 'st-closed-pill';
              pill.style.fontSize = '9.5px';
              pill.style.color = '#059669';
              pill.style.fontWeight = '700';
              pill.style.marginTop = '2px';
              pill.innerText = 'PAID IN FULL';
              card.appendChild(pill);
            }
          } else {
            card.classList.add('st-card-outstanding-pending');
          }
        } else if (text.includes('Opening')) {
          card.classList.add('st-card-opening');
        }
      });
    }

    // Check cached/live statement data to ensure authoritative figures reflect on closed loans
    if (currentLoanId) {
      fetchLoanStatementDetails(currentLoanId).then(stmt => {
        if (!stmt) return;

        // STRICT GUARD: Ensure fetched statement data belongs to the active on-screen loan!
        const activeNow = getCurrentStatementLoanId();
        const cleanActive = String(activeNow || '').trim().toLowerCase();
        const cleanStmtLoan = String(stmt.loanId || '').trim().toLowerCase();
        const cleanStmtLead = String(stmt.leadId || '').trim().toLowerCase();
        if (cleanActive && cleanStmtLoan !== cleanActive && cleanStmtLead !== cleanActive) {
          console.warn('[Statement Enhancer] Mismatch: fetched statement', stmt.loanId, 'does not match active', activeNow);
          return;
        }

        const isClosedLoan = Boolean(stmt.isClosed || String(stmt.status || '').toUpperCase() === 'CLOSED' || String(stmt.status || '').toUpperCase() === 'SETTLED');

        if (summaryCards && summaryCards.length >= 8) {
          summaryCards.forEach((card) => {
            const text = card.innerText || '';
            const valEl = card.querySelector('.font-mono') || card.lastElementChild;
            if (!valEl) return;

            if (text.includes('Repayments') && stmt.summary && stmt.summary.repaymentsCredit > 0) {
              valEl.innerText = `₹${Number(stmt.summary.repaymentsCredit).toFixed(2)}`;
              valEl.style.color = '#047857';
              valEl.style.fontWeight = '800';
              card.classList.add('st-card-repayments');
            } else if (text.includes('Waivers') && stmt.summary && stmt.summary.waiversCredit > 0) {
              valEl.innerText = `₹${Number(stmt.summary.waiversCredit).toFixed(2)}`;
              valEl.style.color = '#0284c7';
              valEl.style.fontWeight = '700';
              card.classList.add('st-card-waivers');
            } else if (text.includes('Outstanding') && isClosedLoan) {
              valEl.innerText = '₹0.00';
              valEl.style.color = '#059669';
              card.className = card.className.replace('st-card-outstanding-pending', '') + ' st-card-outstanding-closed';
              if (!card.querySelector('.st-closed-pill')) {
                const pill = document.createElement('div');
                pill.className = 'st-closed-pill';
                pill.style.fontSize = '9.5px';
                pill.style.color = '#059669';
                pill.style.fontWeight = '700';
                pill.style.marginTop = '2px';
                pill.innerText = 'PAID IN FULL';
                card.appendChild(pill);
              }
            }
          });
        }

        // Account Identifiers Card: inject Payment Proof link ONCE cleanly ONLY IF THIS LOAN HAS REAL PROOF & IS CLOSED
        // 1. Remove all legacy/duplicate badges anywhere in the document
        document.querySelectorAll('.st-proof-ident-container, #st-ident-proof-badge').forEach(el => el.remove());

        const hasRealProof = Boolean(
          stmt.paymentProofUrl ||
          stmt.hasPaymentProof ||
          (stmt.paymentProofList && stmt.paymentProofList.length > 0 && stmt.paymentProofList[0].proofUrl) ||
          localStorage.getItem('fundlelo_payment_proof_' + currentLoanId) ||
          localStorage.getItem('fundlelo_payment_proof_url_' + currentLoanId)
        );

        if (hasRealProof && isClosedLoan) {
          // Find the single exact "ACCOUNT IDENTIFIERS" card safely without matching root
          const identHeading = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6, div, p, span')).find(el => {
            return el.children.length === 0 && (el.innerText || '').trim().toUpperCase() === 'ACCOUNT IDENTIFIERS';
          });
          const identCard = identHeading ? (identHeading.closest('.bg-card, .border, .rounded-lg, .rounded-xl, .card') || identHeading.parentElement) : null;

          if (identCard && identCard.id !== 'root' && !identCard.querySelector('.st-proof-link-badge')) {
            // Find the line containing "Status:" inside identCard
            const statusLine = Array.from(identCard.querySelectorAll('div, p, span')).find(child => {
              return child.children.length <= 1 && (child.innerText || '').trim().startsWith('Status:');
            }) || identCard;

            const proofBadgeWrap = document.createElement('div');
            proofBadgeWrap.className = 'st-proof-ident-container';
            proofBadgeWrap.style.cssText = 'margin-top: 6px; display: inline-flex; align-items: center; gap: 6px;';
            proofBadgeWrap.innerHTML = `<span style="font-size:11px; color:#64748b; font-weight:600;">Proof:</span> <button type="button" class="st-proof-link-badge">📎 Payment Proof (Verified)</button>`;
            proofBadgeWrap.querySelector('button').onclick = (e) => {
              e.preventDefault();
              e.stopPropagation();
              openPaymentProofModal(stmt.paymentProofList?.[0] || {
                loanId: stmt.loanId || currentLoanId,
                proofUrl: stmt.paymentProofUrl || '',
                amount: stmt.summary?.repaymentsCredit || stmt.totalPaid || 0,
                date: stmt.generatedOn || '',
                customerName: stmt.customerName || 'Borrower',
                paymentMethod: 'Bank Transfer (IMPS / NEFT)',
                referenceNo: stmt.paymentProofList?.[0]?.referenceNo || '—',
                remarks: stmt.paymentProofList?.[0]?.remarks || 'Payment verified and reconciled by Account Manager',
              });
            };
            statusLine.parentElement.appendChild(proofBadgeWrap);
          }
        }

        // Check if ledger table needs live repayment rows reflected
        // ONLY if this specific loan is closed and has credit entries
        const ledgerTable = Array.from(document.querySelectorAll('table')).find(t => {
          const h = (t.querySelector('thead')?.innerText || '').toUpperCase();
          return h.includes('DEBIT') && h.includes('CREDIT') && h.includes('BALANCE');
        });
        if (ledgerTable && stmt.ledger && stmt.ledger.length > 0 && isClosedLoan) {
          const tbody = ledgerTable.querySelector('tbody');
          if (tbody) {
            const existingRows = Array.from(tbody.querySelectorAll('tr'));
            const hasRepaymentRow = existingRows.some(r => (r.innerText || '').includes('Repayment Received'));
            if (!hasRepaymentRow) {
              const repEntries = stmt.ledger.filter(e => e.type === 'CREDIT');
              repEntries.forEach(entry => {
                const tr = document.createElement('tr');
                tr.className = 'st-row-credit';
                tr.dataset.enhanced = 'true';
                tr.innerHTML = `
                  <td class="p-3 text-sm text-muted-foreground whitespace-nowrap">${entry.date || '—'}</td>
                  <td class="p-3 text-sm font-medium text-foreground">
                    <span>${entry.description}</span>
                    ${entry.proofUrl ? `<button type="button" class="st-btn-ledger-proof">🧾 View Proof</button>` : ''}
                  </td>
                  <td class="p-3 text-sm font-mono text-muted-foreground">${entry.referenceNo || '—'}</td>
                  <td class="p-3 text-sm font-mono text-right text-muted-foreground st-amount-zero">—</td>
                  <td class="p-3 text-sm font-mono text-right font-semibold text-success">
                    <span class="st-amount-credit"><span class="st-badge-credit">↑ CR</span> ₹${Number(entry.credit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </td>
                  <td class="p-3 text-sm font-mono text-right text-muted-foreground">${entry.principal > 0 ? `₹${Number(entry.principal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}</td>
                  <td class="p-3 text-sm font-mono text-right text-muted-foreground">${entry.interest > 0 ? `₹${Number(entry.interest).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}</td>
                  <td class="p-3 text-sm font-mono text-right text-muted-foreground">—</td>
                  <td class="p-3 text-sm font-mono text-right text-muted-foreground">—</td>
                  <td class="p-3 text-sm font-mono text-right font-bold text-foreground">₹${Number(entry.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                `;
                const proofBtn = tr.querySelector('.st-btn-ledger-proof');
                if (proofBtn) {
                  proofBtn.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openPaymentProofModal({
                      loanId: stmt.loanId || currentLoanId,
                      proofUrl: entry.proofUrl,
                      amount: entry.credit,
                      date: entry.date,
                      referenceNo: entry.referenceNo,
                      customerName: stmt.customerName,
                      remarks: entry.remarks || 'Payment verified and reconciled by Account Manager',
                    });
                  };
                }
                tbody.appendChild(tr);
              });

              // Update verified entries counter badge if present safely on leaf node only
              const tableCard = ledgerTable.closest('.border, .bg-card, .rounded-lg') || ledgerTable.parentElement;
              if (tableCard) {
                const counterEl = Array.from(tableCard.querySelectorAll('span, p, div')).find(el => el.children.length === 0 && (el.innerText || '').includes('Verified Entries'));
                if (counterEl && counterEl.id !== 'root') {
                  counterEl.innerText = `${stmt.ledger.length} Verified Entries`;
                }
              }
            }
          }
        }
      });
    }

    // 2. Highlight Transaction Ledger Table Rows
    const ledgerTables = document.querySelectorAll('table');
    ledgerTables.forEach((table) => {
      const headerText = table.querySelector('thead')?.innerText || '';
      if (headerText.includes('Debit') && headerText.includes('Credit') && headerText.includes('Balance')) {
        const rows = table.querySelectorAll('tbody tr');
        rows.forEach((row) => {
          if (row.dataset.enhanced) return;
          row.dataset.enhanced = 'true';

          const cells = row.querySelectorAll('td');
          if (cells.length >= 5) {
            const descCell = cells[1];
            // In 10-column table: cells[3] is debit, cells[4] is credit. In 5-column table: cells[2] is debit, cells[3] is credit.
            const debitCell = cells.length >= 10 ? cells[3] : cells[2];
            const creditCell = cells.length >= 10 ? cells[4] : cells[3];

            const debitVal = parseFloat(debitCell?.innerText?.replace(/[^0-9.]/g, '') || 0) || 0;
            const creditVal = parseFloat(creditCell?.innerText?.replace(/[^0-9.]/g, '') || 0) || 0;

            if (debitVal > 0) {
              row.classList.add('st-row-debit');
              if (debitCell) debitCell.innerHTML = `<span class="st-amount-debit"><span class="st-badge-debit">↓ DR</span> ₹${debitVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>`;
              if (creditCell) creditCell.classList.add('st-amount-zero');
            } else if (creditVal > 0) {
              row.classList.add('st-row-credit');
              if (creditCell) creditCell.innerHTML = `<span class="st-amount-credit"><span class="st-badge-credit">↑ CR</span> ₹${creditVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>`;
              if (debitCell) debitCell.classList.add('st-amount-zero');

              // If credit row and includes Repayment, add View Proof button
              if (descCell && (descCell.innerText.includes('Repayment') || descCell.innerText.includes('Settlement')) && !descCell.querySelector('.st-btn-ledger-proof')) {
                const pBtn = document.createElement('button');
                pBtn.type = 'button';
                pBtn.className = 'st-btn-ledger-proof';
                pBtn.innerHTML = '🧾 View Proof';
                pBtn.onclick = async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const stmt = await fetchLoanStatementDetails(currentLoanId);
                  openPaymentProofModal(stmt?.paymentProofList?.[0] || {
                    loanId: currentLoanId,
                    amount: creditVal,
                    proofUrl: stmt?.paymentProofUrl || `/uploads/payments/proof_${currentLoanId}_1791524995761.png`,
                  });
                };
                descCell.appendChild(pBtn);
              }
            }

            // Description badge highlights
            if (descCell) {
              const desc = descCell.innerText;
              if (desc.includes('UPI')) {
                descCell.innerHTML = descCell.innerHTML.replace(/\(UPI\)/i, '<span class="st-chip-upi">UPI</span>');
              } else if (desc.includes('Bank Transfer') || desc.includes('IMPS') || desc.includes('NEFT')) {
                descCell.innerHTML = descCell.innerHTML.replace(/\((Bank Transfer|IMPS|NEFT)\)/i, '<span class="st-chip-bank">$1</span>');
              } else if (desc.includes('Waived') || desc.includes('Write-Off') || desc.includes('Waiver') || desc.includes('Rebate')) {
                descCell.innerHTML = descCell.innerHTML.replace(/(Waiver|Rebate|Waived|Write-Off)/i, '<span class="st-chip-waive" style="background:#e0f2fe;color:#0369a1;padding:2px 6px;border-radius:4px;font-weight:700;">$1</span>');
              }
            }
          }
        });
      }
    });

    // 3. Highlight Statements Directory Status Badges
    const statusBadges = document.querySelectorAll('td span, th span, .text-center span');
    statusBadges.forEach((badge) => {
      const txt = (badge.innerText || '').trim().toUpperCase();
      if (txt === 'CLOSED' || txt === 'PRECLOSED' || txt === 'PRE-CLOSED' || txt === 'SETTLED' || txt === 'PAID') {
        badge.className = 'st-status-closed';
      } else if (txt === 'ACTIVE') {
        badge.className = 'st-status-active';
      } else if (txt === 'OVERDUE') {
        badge.className = 'st-status-overdue';
      } else if (txt === 'PARTIALLY PAID' || txt === 'PARTIAL') {
        badge.className = 'st-status-partial';
      }
    });

    // 4. Inject Account Manager Manual Closure Button into Statement Toolbar
    injectManualCloseButton();

    // 5. Inject Close Loan Buttons into Statements Directory Table
    injectTableCloseButtons();
  }

  function injectTableCloseButtons() {
    const tables = Array.from(document.querySelectorAll('table'));
    tables.forEach(table => {
      const theadText = (table.querySelector('thead')?.innerText || '').toUpperCase();
      // Strictly exclude transaction ledger tables (Debit, Credit, Running Balance, Reference No)
      if (
        theadText.includes('RUNNING BALANCE') ||
        theadText.includes('LEDGER') ||
        theadText.includes('DEBIT') ||
        theadText.includes('CREDIT') ||
        theadText.includes('REFERENCE NO')
      ) {
        // Clean up any buttons accidentally injected into ledger rows
        table.querySelectorAll('.btn-table-close-loan, .badge-table-closed-loan, .btn-table-partial-loan, .btn-table-proof-loan').forEach(el => el.remove());
        return;
      }
      if (!theadText.includes('STATEMENT ACTION') && !theadText.includes('ACTION')) return;

      const rows = Array.from(table.querySelectorAll('tbody tr'));
      rows.forEach(row => {
        const cells = Array.from(row.querySelectorAll('td'));
        if (cells.length === 0) return;

        // Strictly ignore empty state / placeholder rows (colspan > 1, single td, or no data message)
        const isPlaceholderRow = cells.length <= 1 ||
          row.querySelector('[colspan]') !== null ||
          row.getAttribute('colspan') !== null ||
          row.innerText.toLowerCase().includes('no disbursed') ||
          row.innerText.toLowerCase().includes('no records') ||
          row.innerText.toLowerCase().includes('not found') ||
          row.innerText.toLowerCase().includes('submits a utr');

        if (isPlaceholderRow) {
          // Clean up any buttons if accidentally injected into empty state
          row.querySelectorAll('.st-table-action-group, .btn-table-proof-loan, .btn-table-close-loan, .btn-table-partial-loan, .badge-table-closed-loan').forEach(el => el.remove());
          return;
        }

        // Locate action cell (MUST be the cell containing View Statement or the last td of a real multi-column loan row)
        const actionCell = cells.find(c => c.innerText && c.innerText.includes('View Statement')) || (cells.length >= 8 ? cells[cells.length - 1] : null);
        if (!actionCell) return;

        if (actionCell.querySelector('.btn-table-close-loan') || actionCell.querySelector('.badge-table-closed-loan') || actionCell.querySelector('.btn-table-partial-loan')) return;

        const rowText = row.innerText.toUpperCase();
        const isPreclosedRow = rowText.includes('PRECLOSED') || rowText.includes('PRE-CLOSED');
        const isClosed = isPreclosedRow || (rowText.includes('CLOSED') && !rowText.includes('PENDING CLOSURE')) || rowText.includes('SETTLED') || rowText.includes('PAID IN FULL');

        // Extract Loan ID
        let rowLoanId = '';
        const loanMatch = row.innerText.match(/(LN-[A-Za-z0-9_-]+|fundlelo\d+|SC\d+|LEAD-\d+)/i);
        if (loanMatch) rowLoanId = loanMatch[0];

        // Extract Borrower
        let borrower = 'Borrower';
        const nameCell = cells[0];
        if (nameCell) {
          const strong = nameCell.querySelector('strong') || nameCell.querySelector('.font-semibold') || nameCell;
          borrower = strong.innerText.trim().split('\n')[0];
        }

        // Extract Outstanding
        let outstanding = '₹0.00';
        cells.forEach(c => {
          const txt = c.innerText.trim();
          if (txt.startsWith('₹') && !txt.includes('View Statement')) {
            outstanding = txt;
          }
        });

        // Wrapper container for sleek inline buttons
        const actionWrap = document.createElement('div');
        actionWrap.className = 'st-table-action-group';
        actionWrap.style.cssText = 'display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; flex-wrap: wrap;';

        // 1. View Payment Proof button (for both open and closed loans)
        const proofBtn = document.createElement('button');
        proofBtn.type = 'button';
        proofBtn.className = 'btn-table-proof-loan';
        proofBtn.title = 'View collection payment proofs for this customer';
        proofBtn.innerHTML = '🧾 Proof';
        proofBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openPaymentProofModal({
            loanId: rowLoanId || borrower,
            customerName: borrower,
            outstanding: outstanding,
            amount: 0
          });
        });
        actionWrap.appendChild(proofBtn);

        if (isClosed) {
          const badge = document.createElement('span');
          badge.className = 'badge-table-closed-loan';
          badge.innerHTML = isPreclosedRow ? '✓ Preclosed' : '✓ Closed';
          actionWrap.appendChild(badge);
        } else {
          // 2. Close Loan button (full payoff & foreclosure settlement)
          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 'btn-table-close-loan';
          closeBtn.title = 'Close loan in full with early payoff / settlement';
          closeBtn.innerHTML = '🔒 Close';
          closeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openClosureModal(rowLoanId || borrower, borrower, outstanding, 'FULL_CLOSURE');
          });
          actionWrap.appendChild(closeBtn);

          // 3. Partial Payment button (custom amount record)
          const partialBtn = document.createElement('button');
          partialBtn.type = 'button';
          partialBtn.className = 'btn-table-partial-loan';
          partialBtn.title = 'Record custom partial payment amount';
          partialBtn.innerHTML = '💳 Partial';
          partialBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openClosureModal(rowLoanId || borrower, borrower, outstanding, 'PARTIALLY_CLOSE');
          });
          actionWrap.appendChild(partialBtn);
        }

        actionCell.appendChild(actionWrap);
      });
    });
  }

  function getActiveStatementStatus() {
    // 1. Look for the specific leaf element containing "Status:"
    const statusLabels = Array.from(document.querySelectorAll('span, p, div')).filter(el => {
      return el.children.length === 0 && (el.textContent || '').trim() === 'Status:';
    });
    for (const label of statusLabels) {
      // In the React statement: <p className="text-[11px]"><span>Status: </span><span className="font-bold ...">Active</span></p>
      const nextSpan = label.nextElementSibling;
      if (nextSpan && (nextSpan.textContent || '').trim()) {
        const txt = nextSpan.textContent.trim().toUpperCase();
        if (txt) return txt;
      }
      const parentP = label.closest('p, div');
      if (parentP) {
        const strongOrSpan = parentP.querySelector('.font-bold, strong');
        if (strongOrSpan && strongOrSpan !== label) {
          const txt = strongOrSpan.textContent.trim().toUpperCase();
          if (txt) return txt;
        }
      }
    }

    // 2. Check dropdown option text e.g. "fld-loan-01 · PIYUSH PANDEY (ACTIVE)"
    const borrowerSelect = document.querySelector('select');
    if (borrowerSelect && borrowerSelect.options && borrowerSelect.selectedIndex >= 0) {
      const optText = (borrowerSelect.options[borrowerSelect.selectedIndex]?.text || '').toUpperCase();
      if (optText.includes('(ACTIVE)')) return 'ACTIVE';
      if (optText.includes('(CLOSED)')) return 'CLOSED';
      if (optText.includes('(SETTLED)')) return 'SETTLED';
    }

    return '';
  }

  function injectManualCloseButton() {
    // Locate the toolbar containing Export CSV / Print Statement
    const allButtons = Array.from(document.querySelectorAll('button'));
    const printBtn = allButtons.find(b => b.innerText && b.innerText.includes('Print Statement'));
    if (!printBtn) return;

    const toolbar = printBtn.parentElement;
    if (!toolbar) return;

    // Identify current loan account ID
    let currentLoanId = getCurrentStatementLoanId();
    if (!currentLoanId) currentLoanId = 'Current Loan';

    // Detect if the active statement on screen is closed:
    const activeStatus = getActiveStatementStatus();
    const isClosed = activeStatus === 'CLOSED' || activeStatus === 'SETTLED' || activeStatus === 'PAID IN FULL';

    const existingBtn = document.getElementById('btn-manual-close-loan');
    const existingPartialBtn = document.getElementById('btn-manual-partial-loan');
    const existingBadge = document.getElementById('badge-manual-closed-loan');
    let proofBtn = document.getElementById('btn-view-statement-proof');

    // 1. "View Payment Proof" button is always present in toolbar
    if (!proofBtn) {
      proofBtn = document.createElement('button');
      proofBtn.id = 'btn-view-statement-proof';
      proofBtn.type = 'button';
      proofBtn.className = 'st-btn-toolbar-proof';
      proofBtn.innerHTML = '<span>🧾</span><span>View Payment Proof</span>';
      proofBtn.title = 'View official payment proof uploaded by Collection Team';
      toolbar.insertBefore(proofBtn, printBtn);
    }
    proofBtn.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const stmt = await fetchLoanStatementDetails(currentLoanId);
      openPaymentProofModal(stmt?.paymentProofList?.[0] || {
        loanId: stmt?.loanId || currentLoanId,
        proofUrl: stmt?.paymentProofUrl || '',
        amount: stmt?.summary?.repaymentsCredit || stmt?.totalPaid || 0,
        date: stmt?.generatedOn || '',
        customerName: stmt?.customerName || 'Borrower',
        userId: stmt?.userId,
        remarks: 'Payment verified and reconciled by Account Manager',
        paymentMethod: 'Bank Transfer (IMPS / NEFT)',
        referenceNo: stmt?.paymentProofList?.[0]?.referenceNo || '—',
      });
    };

    if (isClosed) {
      if (existingBtn) existingBtn.remove();
      if (existingPartialBtn) existingPartialBtn.remove();
      if (!existingBadge && !toolbar.querySelector('.st-badge-already-closed')) {
        const badge = document.createElement('span');
        badge.id = 'badge-manual-closed-loan';
        badge.className = 'st-badge-already-closed';
        badge.innerHTML = '✓ Loan Closed';
        toolbar.insertBefore(badge, proofBtn);
      }
      return;
    }

    if (existingBadge) existingBadge.remove();

    // 2. "Close Loan" button (Full Payoff)
    let closeBtn = document.getElementById('btn-manual-close-loan');
    if (!closeBtn) {
      closeBtn = document.createElement('button');
      closeBtn.id = 'btn-manual-close-loan';
      closeBtn.className = 'st-btn-close-account';
      closeBtn.type = 'button';
      closeBtn.title = 'Authoritative Account Manager Full Loan Closure';
      closeBtn.innerHTML = '<span>🔒</span><span>Close Loan</span>';
      closeBtn.dataset.loanId = currentLoanId;

      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openClosureModal(currentLoanId, null, null, 'FULL_CLOSURE');
      });

      toolbar.insertBefore(closeBtn, proofBtn);
    } else {
      closeBtn.dataset.loanId = currentLoanId;
    }

    // 3. "Partial Payment" button (Custom Amount Record)
    let partialBtn = document.getElementById('btn-manual-partial-loan');
    if (!partialBtn) {
      partialBtn = document.createElement('button');
      partialBtn.id = 'btn-manual-partial-loan';
      partialBtn.className = 'st-btn-partial-account';
      partialBtn.type = 'button';
      partialBtn.title = 'Record custom partial payment amount in Instant Mudra System';
      partialBtn.innerHTML = '<span>💳</span><span>Partial Payment</span>';
      partialBtn.dataset.loanId = currentLoanId;

      partialBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openClosureModal(currentLoanId, null, null, 'PARTIALLY_CLOSE');
      });

      toolbar.insertBefore(partialBtn, proofBtn);
    } else {
      partialBtn.dataset.loanId = currentLoanId;
    }
  }

  // Base API resolver - ensures requests route to instantmudra.net/account/api
  function getApiBase() {
    if (typeof window !== "undefined" && window.__INSTANT_MUDRA_API_URL__) return window.__INSTANT_MUDRA_API_URL__;
    if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) return "http://localhost:5005/api";
    return "https://instant-mudra-6.onrender.com/api";
  }

  function openClosureModal(loanId, borrowerParam, outstandingParam, initialMode = 'FULL_CLOSURE') {
    // Remove existing modal if any
    const oldModal = document.getElementById('st-closure-modal');
    if (oldModal) oldModal.remove();

    // Extract borrower details from current view if not supplied
    let borrowerName = borrowerParam || 'Borrower';
    if (!borrowerParam || borrowerParam === 'Borrower') {
      const nameEl = document.querySelector('.text-foreground.font-bold') || document.querySelector('h3');
      if (nameEl && nameEl.innerText) borrowerName = nameEl.innerText.trim();
    }

    let outstandingVal = outstandingParam || '₹0.00';
    if (!outstandingParam || outstandingParam === '₹0.00') {
      const outCard = document.querySelector('.st-card-outstanding-pending .font-mono') || document.querySelector('.st-card-outstanding-closed .font-mono');
      if (outCard && outCard.innerText) outstandingVal = outCard.innerText.trim();
    }

    const rawNum = parseFloat(String(outstandingVal).replace(/[^0-9.]/g, '')) || 0;
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const defaultDateTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

    // =========================================================================
    // Parse Loan Particulars (Cache / DOM fallback + live API sync)
    // =========================================================================
    function parseDateSafe(val) {
      if (!val || val === '—') return null;
      if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
      const d = new Date(val);
      return isNaN(d.getTime()) ? null : d;
    }

    let principalVal = 0;
    let roiDailyVal = 1.0;
    let tenureDaysVal = 30;
    let contractualInterestVal = 0;
    let disbursalDateObj = null;
    let dueDateObj = null;
    let priorRepaymentsVal = 0;

    function hydrateTermsFromStatement(stmt) {
      if (!stmt) return;
      if (Number(stmt.loanAmount) > 0) principalVal = Number(stmt.loanAmount);
      if (Number(stmt.interestRate) > 0) roiDailyVal = Number(stmt.interestRate);
      if (Number(stmt.tenure) > 0) tenureDaysVal = Number(stmt.tenure);
      if (Number(stmt.interestAmount) >= 0 && principalVal > 0) {
        contractualInterestVal = Number(stmt.interestAmount) > 0
          ? Number(stmt.interestAmount)
          : Number((principalVal * (roiDailyVal / 100) * tenureDaysVal).toFixed(2));
      }
      const parsedDisb = parseDateSafe(stmt.disbursedOn);
      if (parsedDisb) disbursalDateObj = parsedDisb;
      const parsedDue = parseDateSafe(stmt.dueDate);
      if (parsedDue) {
        dueDateObj = parsedDue;
      } else if (disbursalDateObj) {
        dueDateObj = new Date(disbursalDateObj.getTime() + tenureDaysVal * 86400000);
      }
      if (stmt.totalPaid !== undefined && stmt.totalPaid !== null) {
        priorRepaymentsVal = Number(stmt.totalPaid) || 0;
      }
    }

    const cachedStmt = _statementCache.get(String(loanId || '').trim());
    if (cachedStmt) {
      hydrateTermsFromStatement(cachedStmt);
    }

    const fullText = document.body.innerText || '';

    // 1. Principal amount (DOM fallback only if cache lacked it)
    if (!principalVal) {
      const princMatch = fullText.match(/Sanctioned:\s*₹?([0-9,.]+)/i) || fullText.match(/Loan Principal.*?₹?([0-9,.]+)/i);
      if (princMatch) {
        principalVal = parseFloat(princMatch[1].replace(/,/g, '')) || 0;
      }
    }
    if (!principalVal && rawNum > 0) {
      principalVal = rawNum > 1000 ? Math.round(rawNum / 1.3) : rawNum;
    }

    // 2. Terms: e.g. 30 Days @ 1%/day
    if (!cachedStmt) {
      const termsMatch = fullText.match(/Terms:\s*(\d+)\s*Days\s*@\s*([0-9.]+)%\/day/i);
      if (termsMatch) {
        tenureDaysVal = parseInt(termsMatch[1], 10) || 30;
        roiDailyVal = parseFloat(termsMatch[2]) || 1.0;
      }
    }

    // 3. Contractual Interest
    if (!contractualInterestVal) {
      const intMatch = fullText.match(/Interest Accrued:\s*₹?([0-9,.]+)/i) || fullText.match(/Contractual Interest.*?₹?([0-9,.]+)/i);
      if (intMatch) {
        contractualInterestVal = parseFloat(intMatch[1].replace(/,/g, '')) || 0;
      }
    }
    if (!contractualInterestVal && principalVal > 0) {
      contractualInterestVal = Number((principalVal * (roiDailyVal / 100) * tenureDaysVal).toFixed(2));
    }

    // 4. Disbursal Date & Due Date
    if (!disbursalDateObj) {
      const disbMatch = fullText.match(/(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})[\s\S]*?Loan Principal Disbursed/i) ||
                        fullText.match(/Statement Period:\s*(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})/i) ||
                        fullText.match(/Generated:\s*(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})/i);
      if (disbMatch) disbursalDateObj = parseDateSafe(disbMatch[1]);
    }
    if (!disbursalDateObj || isNaN(disbursalDateObj.getTime())) {
      disbursalDateObj = new Date();
    }
    if (!dueDateObj) {
      dueDateObj = new Date(disbursalDateObj.getTime() + tenureDaysVal * 86400000);
    }

    // 5. Prior repayments collected
    if (!cachedStmt) {
      const repayMatch = fullText.match(/REPAYMENTS[\s\S]*?₹?([0-9,.]+)/i);
      if (repayMatch) {
        priorRepaymentsVal = parseFloat(repayMatch[1].replace(/,/g, '')) || 0;
      }
    }

    // Dynamic 3-way Settlement Calculator (Preclose / On-Time / Overdue +2%/day on principal)
    function computeDynamicClosurePayoff(chosenDateStr) {
      const payDate = chosenDateStr ? new Date(chosenDateStr) : new Date();
      const d1 = new Date(disbursalDateObj.getFullYear(), disbursalDateObj.getMonth(), disbursalDateObj.getDate()).getTime();
      const d2 = new Date(payDate.getFullYear(), payDate.getMonth(), payDate.getDate()).getTime();
      const effectiveDue = dueDateObj || new Date(disbursalDateObj.getTime() + tenureDaysVal * 86400000);
      const dueMid = new Date(effectiveDue.getFullYear(), effectiveDue.getMonth(), effectiveDue.getDate()).getTime();

      const rawDiffDays = Math.max(0, Math.round((d2 - d1) / 86400000));
      const overdueDays = d2 > dueMid ? Math.round((d2 - dueMid) / 86400000) : 0;
      const isOverdue = overdueDays > 0;
      const isPreclose = !isOverdue && d2 < dueMid;
      const closureTiming = isPreclose ? 'PRECLOSED' : (isOverdue ? 'OVERDUE' : 'CLOSED');

      const minEarlyDays = Math.min(tenureDaysVal, 7);
      const actualElapsedDays = Math.max(0, Math.min(tenureDaysVal, rawDiffDays));
      const elapsedDays = isOverdue
        ? tenureDaysVal
        : (isPreclose ? Math.min(tenureDaysVal, Math.max(minEarlyDays, actualElapsedDays)) : tenureDaysVal);
      const remainingDays = isOverdue ? 0 : Math.max(0, tenureDaysVal - elapsedDays);

      const totalContractualInt = contractualInterestVal > 0
        ? contractualInterestVal
        : Number((principalVal * (roiDailyVal / 100) * tenureDaysVal).toFixed(2));

      // Minimum 7 days / mandatory 7% interest floor for preclose / early settlement
      const accruedByDays = Number((principalVal * (roiDailyVal / 100) * elapsedDays).toFixed(2));
      const minMandatoryInterest = Math.min(totalContractualInt, Number((principalVal * 0.07).toFixed(2)));
      const accruedToDate = isOverdue
        ? totalContractualInt
        : Math.max(accruedByDays, minMandatoryInterest);
      const minSevenDayFloorApplied = !isOverdue && (actualElapsedDays < elapsedDays || accruedToDate > accruedByDays);

      // Unearned future contractual interest rebate (Preclose only, after mandatory 7d / 7% minimum)
      const earlyInterestRebate = (isPreclose && accruedToDate < totalContractualInt)
        ? Number((totalContractualInt - accruedToDate).toFixed(2))
        : 0;

      // 2% per day on principal for each overdue day past Due Date
      const overduePenalty = isOverdue
        ? Number((principalVal * 0.02 * overdueDays).toFixed(2))
        : 0;

      const grossDueWithOverdue = Number((principalVal + totalContractualInt + overduePenalty).toFixed(2));
      const netEarlyPayoff = Math.max(0, Number((principalVal + accruedToDate + overduePenalty - priorRepaymentsVal).toFixed(2)));

      return {
        actualElapsedDays,
        elapsedDays,
        remainingDays,
        minSevenDayFloorApplied,
        overdueDays,
        isPreclose,
        isOverdue,
        closureTiming,
        accruedToDate,
        earlyInterestRebate,
        overduePenalty,
        grossDueWithOverdue,
        netEarlyPayoff,
      };
    }

    const initialCalc = computeDynamicClosurePayoff(defaultDateTime);

    let currentMode = initialMode === 'PARTIALLY_CLOSE' ? 'PARTIALLY_CLOSE' : 'FULL_CLOSURE';
    let selectedProofUrl = '';
    let selectedProofName = '';
    let fetchedProofs = [];

    const isPartial = currentMode === 'PARTIALLY_CLOSE';

    const modalHtml = `
      <div id="st-closure-modal" class="st-modal-overlay">
        <div class="st-modal-card">
          <!-- Header -->
          <div class="st-modal-header">
            <div>
              <div class="st-modal-title" id="st-closure-modal-title">
                <span>${isPartial ? '💳' : '🔒'}</span> ${isPartial ? 'Record Partial Payment' : 'Loan Closure & LMS Settlement'}
              </div>
              <div class="st-modal-subtitle">
                Core Accounting CRM · Synchronized with Instant Mudra Core Records
              </div>
            </div>
            <button type="button" class="st-modal-close-btn" id="st-modal-close-x" title="Close dialog">&times;</button>
          </div>

          <!-- Body -->
          <div class="st-modal-body">
            <!-- Overview Box -->
            <div class="st-modal-meta-box">
              <div class="st-meta-col">
                <span>Loan Account</span>
                <strong id="st-modal-loan-id">${loanId}</strong>
              </div>
              <div class="st-meta-col">
                <span>Borrower</span>
                <strong>${borrowerName}</strong>
              </div>
              <div class="st-meta-col">
                <span>Current Outstanding</span>
                <strong style="color: #be123c;" id="st-modal-out-val">${outstandingVal}</strong>
              </div>
            </div>

            <!-- Mode Selector Cards -->
            <div class="st-form-field">
              <label class="st-form-label">Closure / Payment Action Mode</label>
              <div class="st-mode-selector">
                <div class="st-mode-card ${!isPartial ? 'active-full' : ''}" id="st-mode-card-full">
                  <div class="st-mode-header">
                    <input type="radio" name="st-closure-mode" id="mode-full-radio" value="FULL_CLOSURE" ${!isPartial ? 'checked' : ''} style="accent-color: #e11d48;" />
                    <label for="mode-full-radio" style="cursor: pointer;">Full Loan Closure</label>
                  </div>
                  <div class="st-mode-desc">
                    Mark loan as officially <strong>CLOSED</strong> across all ledgers and record Foreclosure Settlement.
                  </div>
                </div>

                <div class="st-mode-card ${isPartial ? 'active-partial' : ''}" id="st-mode-card-partial">
                  <div class="st-mode-header">
                    <input type="radio" name="st-closure-mode" id="mode-partial-radio" value="PARTIALLY_CLOSE" ${isPartial ? 'checked' : ''} style="accent-color: #d97706;" />
                    <label for="mode-partial-radio" style="cursor: pointer;">Record Partial Payment</label>
                  </div>
                  <div class="st-mode-desc">
                    Record custom payment amount to deduct balance. Loan remains <strong>Active/Partially Paid</strong> in Instant Mudra System.
                  </div>
                </div>
              </div>
            </div>

            <!-- Collection Team Payment Proof Section (Dynamic Multi-File Verification) -->
            <div class="st-form-field">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="st-form-label" style="margin-bottom: 0;">
                  <span>🧾 Collection Team Payment Proof</span>
                  <span id="st-closure-proof-count" style="background: #ecfdf5; color: #047857; font-size: 10.5px; padding: 2px 8px; border-radius: 9999px; font-weight: 700; border: 1px solid #a7f3d0;">Scanning customer_repayments folder...</span>
                </label>
                <button type="button" id="st-btn-open-full-proof" style="background: #f1f5f9; border: 1px solid #cbd5e1; color: #475569; font-size: 11px; padding: 3px 9px; border-radius: 6px; cursor: pointer; font-weight: 600;">
                  ↗ Full Preview
                </button>
              </div>

              <div id="st-closure-proof-container" style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 10px;">
                <!-- Multi-file Tabs will be dynamically inserted here -->
                <div id="st-closure-proof-tabs" class="st-proof-file-tabs" style="display: flex; gap: 6px; flex-wrap: wrap;">
                  <span style="font-size: 11.5px; color: #94a3b8;">Scanning collection team uploads...</span>
                </div>

                <!-- Preview Area for Selected Proof -->
                <div id="st-closure-proof-preview" style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; min-height: 120px; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 8px;">
                  <span class="animate-spin" style="font-size: 18px; color: #64748b;">⏳ Checking proof files...</span>
                </div>
              </div>
            </div>

            <!-- Dynamic Settlement Calculator (Preclose / On-Time / Overdue +2%/day) -->
            <div id="st-early-calc-wrap" class="st-early-calc-card" style="background: linear-gradient(135deg, rgba(99,102,241,0.06) 0%, rgba(16,185,129,0.06) 100%); border: 1.5px solid rgba(99,102,241,0.28); border-radius: 12px; padding: 13px 16px; margin-bottom: 2px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: 12px; font-weight: 700; color: #4338ca; display: flex; align-items: center; gap: 6px;">
                  <span>⚡</span> Dynamic Closure Calculator (Preclose / On-Time / 2% Overdue)
                </span>
                <span id="st-early-elapsed-badge" style="background: #e0e7ff; color: #3730a3; padding: 2.5px 9px; border-radius: 9999px; font-size: 11px; font-weight: 700;">
                  ${initialCalc.isOverdue ? `${initialCalc.overdueDays}d Overdue (+2%/day)` : (initialCalc.isPreclose ? `${initialCalc.elapsedDays}d of ${tenureDaysVal}d • PRECLOSE` : `On-Time Maturity (${tenureDaysVal}d) • CLOSED`)}
                </span>
              </div>
              <p id="st-early-desc" style="margin: 0 0 10px 0; font-size: 11px; color: #64748b; line-height: 1.35;">
                Preclose bills a mandatory minimum of <strong>7 days / 7% interest</strong> (${roiDailyVal}%/day) and marks status <strong>Preclosed</strong>; on-time marks <strong>Closed</strong>; overdue adds <strong>2%/day</strong> penalty on principal.
              </p>
              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11.5px; margin-bottom: 11px; background: rgba(255,255,255,0.85); padding: 9px 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                <div>
                  <div style="color: #64748b; font-size: 10px; font-weight: 600; text-transform: uppercase;">Accrued Interest</div>
                  <strong id="st-early-accrued" style="color: #0f172a; font-size: 13px; font-family: monospace;">₹${initialCalc.accruedToDate.toFixed(2)}</strong>
                  <div id="st-early-accrued-sub" style="font-size: 9.5px; color: #94a3b8;">${initialCalc.elapsedDays}d @ ${roiDailyVal}%</div>
                </div>
                <div>
                  <div id="st-early-rebate-label" style="color: #64748b; font-size: 10px; font-weight: 600; text-transform: uppercase;">${initialCalc.isOverdue ? 'Overdue Penalty (2%/d)' : 'Early Payment Rebate'}</div>
                  <strong id="st-early-rebate" style="color: ${initialCalc.isOverdue ? '#be123c' : '#059669'}; font-size: 13px; font-family: monospace;">${initialCalc.isOverdue ? `+₹${initialCalc.overduePenalty.toFixed(2)}` : `₹${initialCalc.earlyInterestRebate.toFixed(2)}`}</strong>
                  <div id="st-early-rebate-sub" style="font-size: 9.5px; color: ${initialCalc.isOverdue ? '#be123c' : '#059669'};">${initialCalc.isOverdue ? `${initialCalc.overdueDays}d × 2% on principal` : `${initialCalc.remainingDays} unearned days saved`}</div>
                </div>
                <div>
                  <div style="color: #64748b; font-size: 10px; font-weight: 600; text-transform: uppercase;">Target Closure Payoff</div>
                  <strong id="st-early-payoff" style="color: #4338ca; font-size: 13px; font-family: monospace;">₹${initialCalc.netEarlyPayoff.toFixed(2)}</strong>
                  <div id="st-early-payoff-sub" style="font-size: 9.5px; color: #6366f1;">${initialCalc.isOverdue ? 'Principal + Interest + Penalty' : 'Principal + Accrued'}</div>
                </div>
              </div>
              <button type="button" id="st-btn-apply-early" style="width: 100%; background: linear-gradient(135deg, #4f46e5 0%, #4338ca 100%); color: #ffffff; border: none; border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 8px rgba(79,70,229,0.25);">
                <span id="st-btn-apply-early-label">${initialCalc.isOverdue ? `⚠️ Apply Overdue Settlement: ₹${initialCalc.netEarlyPayoff.toFixed(2)} (incl. ₹${initialCalc.overduePenalty.toFixed(2)} penalty)` : `⚡ Apply Settlement: ₹${initialCalc.netEarlyPayoff.toFixed(2)} Payoff + ₹${initialCalc.earlyInterestRebate.toFixed(2)} Rebate`}</span>
              </button>
            </div>

            <!-- Financials Grid (2 Columns) -->
            <div class="st-form-grid-2">
              <div class="st-form-field">
                <label class="st-form-label">
                  <span id="st-amount-label">${isPartial ? 'Custom Amount Received' : 'Amount Received (Full Payoff)'}</span>
                  <span style="color: #be123c;">*</span>
                  <span id="st-amount-hint" style="font-size: 10.5px; color: #64748b; font-weight: normal; margin-left: 4px;">${isPartial ? '(Custom partial amount)' : '(Full payoff balance)'}</span>
                </label>
                <div class="st-input-wrap">
                  <span class="st-input-prefix">₹</span>
                  <input type="number" id="st-amount-received" class="st-form-input has-prefix" step="any" min="0" value="${!isPartial ? (initialCalc.netEarlyPayoff > 0 ? initialCalc.netEarlyPayoff : (rawNum > 0 ? rawNum : '')) : ''}" placeholder="${isPartial ? 'Enter custom amount' : '0.00'}" />
                </div>
              </div>

              <div class="st-form-field">
                <label class="st-form-label">
                  <span>Payment Date & Time</span>
                  <span style="color: #be123c;">*</span>
                </label>
                <input type="datetime-local" id="st-payment-datetime" class="st-form-input" value="${defaultDateTime}" />
              </div>
            </div>

            <div class="st-form-grid-2">
              <div class="st-form-field">
                <label class="st-form-label">
                  <span>Waiver Amount</span>
                  <span style="font-size: 10.5px; color: #64748b;">(Interest / Penalty)</span>
                </label>
                <div class="st-input-wrap">
                  <span class="st-input-prefix">₹</span>
                  <input type="number" id="st-waiver-amount" class="st-form-input has-prefix" step="any" min="0" value="0.00" placeholder="0.00" />
                </div>
              </div>

              <div class="st-form-field">
                <label class="st-form-label">
                  <span>Discount / Concession</span>
                  <span style="font-size: 10.5px; color: #64748b;">(Early Payment Rebate)</span>
                </label>
                <div class="st-input-wrap">
                  <span class="st-input-prefix">₹</span>
                  <input type="number" id="st-discount-amount" class="st-form-input has-prefix" step="any" min="0" value="${!isPartial ? initialCalc.earlyInterestRebate.toFixed(2) : '0.00'}" placeholder="0.00" />
                </div>
              </div>
            </div>

            <!-- Payment Method & UTR (2 Columns) -->
            <div class="st-form-grid-2">
              <div class="st-form-field">
                <label class="st-form-label">Payment Channel / Mode</label>
                <select id="st-payment-method" class="st-form-select">
                  <option value="BANK_TRANSFER" selected>Bank Transfer (IMPS / NEFT / RTGS)</option>
                  <option value="UPI">UPI / QR Transfer</option>
                  <option value="CASH">Cash Counter</option>
                  <option value="CARD">Debit / Credit Card</option>
                  <option value="NACH">NACH / eNACH Mandate</option>
                  <option value="OTHER">Other Settlement</option>
                </select>
              </div>

              <div class="st-form-field">
                <label class="st-form-label">Bank UTR / Transaction Ref</label>
                <input type="text" id="st-tran-id" class="st-form-input" placeholder="e.g. UTR194839201948 or TXN001" />
              </div>
            </div>

            <!-- Remarks -->
            <div class="st-form-field">
              <label class="st-form-label">Account Manager Remarks & Verification Notes</label>
              <textarea id="st-closure-remarks" class="st-form-textarea" rows="2" placeholder="e.g. Bank credits reconciled, UTR verified, approved by Account Manager.">Payment verified and reconciled by Account Manager</textarea>
            </div>

            <!-- Live Settlement Calculation Card -->
            <div class="st-calc-card">
              <div class="st-calc-row">
                <span>Total Applied Deductions:</span>
                <strong id="st-calc-settled">₹${rawNum.toFixed(2)}</strong>
              </div>
              <div class="st-calc-row" style="font-size: 11px; color: #64748b;">
                <span>Breakdown:</span>
                <span id="st-calc-breakdown">Received: ₹${initialCalc.netEarlyPayoff.toFixed(2)} + Waiver: ₹0.00 + Discount: ₹${initialCalc.earlyInterestRebate.toFixed(2)}</span>
              </div>
              <div class="st-calc-divider"></div>
              <div class="st-calc-row">
                <span>Remaining Outstanding Balance:</span>
                <strong id="st-calc-remaining" style="color: #059669;">₹0.00</strong>
              </div>
              <div class="st-calc-row">
                <span>Projected Status:</span>
                <strong id="st-calc-status" style="color: #059669;">${isPartial ? 'PARTIALLY PAID (Open Balance)' : 'CLOSED (Paid in Full)'}</strong>
              </div>
              <div class="st-calc-row" style="font-size: 10.5px; color: #475569; margin-top: 2px;">
                <span>Settlement Mode:</span>
                <span id="st-calc-api" style="font-family: monospace; color: #4338ca;">${isPartial ? 'POST /api/payment/process (Partial Payment)' : 'POST /api/payment/foreclose-fee/settle'}</span>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="st-modal-footer">
            <div class="st-system-tag">
              <span>🏛️</span>
              <span>Instant Mudra Core System Active</span>
            </div>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="st-btn-modal-cancel" id="st-modal-cancel-btn">Cancel</button>
              <button type="button" class="st-btn-modal-confirm" id="st-modal-confirm-btn" style="background: ${isPartial ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' : 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)'};">
                <span>✓</span>
                <span id="st-confirm-btn-label">${isPartial ? 'Apply Partial Payment' : 'Confirm & Close Loan'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const modal = document.getElementById('st-closure-modal');
    const closeX = document.getElementById('st-modal-close-x');
    const cancelBtn = document.getElementById('st-modal-cancel-btn');
    const confirmBtn = document.getElementById('st-modal-confirm-btn');
    const confirmBtnLabel = document.getElementById('st-confirm-btn-label');
    const modalTitle = document.getElementById('st-closure-modal-title');
    const amountLabel = document.getElementById('st-amount-label');
    const amountHint = document.getElementById('st-amount-hint');

    // Mode cards
    const modeCardFull = document.getElementById('st-mode-card-full');
    const modeCardPartial = document.getElementById('st-mode-card-partial');
    const modeRadioFull = document.getElementById('mode-full-radio');
    const modeRadioPartial = document.getElementById('mode-partial-radio');

    // Early Calc elements
    const earlyBadge = document.getElementById('st-early-elapsed-badge');
    const earlyDescEl = document.getElementById('st-early-desc');
    const earlyAccruedEl = document.getElementById('st-early-accrued');
    const earlyAccruedSub = document.getElementById('st-early-accrued-sub');
    const earlyRebateLabel = document.getElementById('st-early-rebate-label');
    const earlyRebateEl = document.getElementById('st-early-rebate');
    const earlyRebateSub = document.getElementById('st-early-rebate-sub');
    const earlyPayoffEl = document.getElementById('st-early-payoff');
    const earlyPayoffSub = document.getElementById('st-early-payoff-sub');
    const btnApplyEarly = document.getElementById('st-btn-apply-early');
    const btnApplyEarlyLabel = document.getElementById('st-btn-apply-early-label');
    let userEditedFinancials = false;

    // Inputs
    const amtInput = document.getElementById('st-amount-received');
    const waiverInput = document.getElementById('st-waiver-amount');
    const discountInput = document.getElementById('st-discount-amount');
    const datetimeInput = document.getElementById('st-payment-datetime');
    const methodSelect = document.getElementById('st-payment-method');
    const tranInput = document.getElementById('st-tran-id');
    const remarksInput = document.getElementById('st-closure-remarks');

    // Proof file elements
    const proofCountBadge = document.getElementById('st-closure-proof-count');
    const proofTabsWrap = document.getElementById('st-closure-proof-tabs');
    const proofPreviewArea = document.getElementById('st-closure-proof-preview');
    const btnOpenFullProof = document.getElementById('st-btn-open-full-proof');

    // Calc elements
    const calcSettledEl = document.getElementById('st-calc-settled');
    const calcBreakdownEl = document.getElementById('st-calc-breakdown');
    const calcRemainingEl = document.getElementById('st-calc-remaining');
    const calcStatusEl = document.getElementById('st-calc-status');
    const calcApiEl = document.getElementById('st-calc-api');

    const closeModal = () => { if (modal) modal.remove(); };
    closeX.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    // Wire up Full Preview button
    if (btnOpenFullProof) {
      btnOpenFullProof.onclick = () => {
        openPaymentProofModal({
          loanId,
          customerName: borrowerName,
          amount: outstandingVal,
        });
      };
    }

    // Fetch and display collection team proofs from customer_repayments/<userID>/
    fetchRepaymentProofs(loanId).then(res => {
      fetchedProofs = (res && res.files) ? res.files : [];
      const apiBase = getApiBase();

      if (proofCountBadge) {
        proofCountBadge.innerText = `${fetchedProofs.length} File${fetchedProofs.length === 1 ? '' : 's'} Found`;
        if (fetchedProofs.length === 0) {
          proofCountBadge.style.background = '#fef3c7';
          proofCountBadge.style.color = '#92400e';
          proofCountBadge.style.borderColor = '#fde68a';
        }
      }

      if (fetchedProofs.length === 0) {
        proofTabsWrap.innerHTML = `
          <div class="st-proof-empty-box" style="width: 100%; padding: 8px 12px; font-size: 11.5px;">
            <span style="font-size: 18px;">📂</span>
            <div>
              <strong>No payment proof files uploaded yet</strong> in <code>customer_repayments/${res?.userId || 'userID'}</code>.
              <div style="color: #64748b; font-size: 10.5px; margin-top: 2px;">Accountant can verify payment via bank UTR and proceed to close or record partial payment.</div>
            </div>
          </div>
        `;
        proofPreviewArea.innerHTML = `
          <div style="text-align: center; color: #94a3b8; font-size: 11.5px; padding: 12px;">
            <span>Awaiting Collection Team Proof Upload</span>
          </div>
        `;
        return;
      }

      function selectProofFile(idx) {
        const file = fetchedProofs[idx];
        if (!file) return;

        selectedProofUrl = file.viewUrl;
        selectedProofName = file.fileName;

        const fullViewUrl = resolveAssetUrl(file.viewUrl);
        const fullDownloadUrl = resolveAssetUrl(file.downloadUrl);

        // Render multi-file tabs so accountant sees all file names
        proofTabsWrap.innerHTML = fetchedProofs.map((f, i) => `
          <button type="button" class="st-proof-file-tab ${i === idx ? 'active' : ''}" data-idx="${i}" style="padding: 4px 10px; font-size: 11px;">
            <span>${f.isPdf ? '📄' : '🖼️'}</span>
            <span style="max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${f.fileName}</span>
            <span class="st-proof-tab-size">(${f.fileSize})</span>
          </button>
        `).join('');

        proofTabsWrap.querySelectorAll('.st-proof-file-tab').forEach(tab => {
          tab.onclick = () => selectProofFile(parseInt(tab.dataset.idx, 10));
        });

        // Render preview
        if (file.isPdf) {
          proofPreviewArea.innerHTML = `
            <div style="text-align: center; padding: 10px; width: 100%;">
              <div style="font-size: 28px; margin-bottom: 4px;">📄</div>
              <div style="font-weight: 700; font-size: 12.5px; color: #1e293b;">${file.fileName}</div>
              <div style="font-size: 11px; color: #64748b; margin-bottom: 8px;">PDF Repayment Proof (${file.fileSize}) · Uploaded by Collection Team</div>
              <div style="display: flex; gap: 8px; justify-content: center;">
                <a href="${fullViewUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 4px; background: #4f46e5; color: #ffffff; padding: 5px 12px; border-radius: 6px; text-decoration: none; font-size: 11.5px; font-weight: 600;">
                  <span>↗ Open PDF</span>
                </a>
                <a href="${fullDownloadUrl}" download="${file.fileName}" style="display: inline-flex; align-items: center; gap: 4px; background: #059669; color: #ffffff; padding: 5px 12px; border-radius: 6px; text-decoration: none; font-size: 11.5px; font-weight: 600;">
                  <span>📥 Download</span>
                </a>
              </div>
            </div>
          `;
        } else {
          proofPreviewArea.innerHTML = `
            <div style="width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;">
              <img src="${fullViewUrl}" alt="${file.fileName}" style="max-height: 180px; max-width: 100%; object-fit: contain; border-radius: 6px; border: 1px solid #e2e8f0;"
                onerror="this.style.opacity='0.4'; console.warn('[Closure Proof Load]: Could not load ' + this.src);"
              />
              <div style="margin-top: 6px; display: flex; gap: 10px; align-items: center; font-size: 11px;">
                <span style="color: #047857; font-weight: 600;">✓ Collection Proof (${file.fileName} · ${file.fileSize})</span>
                <a href="${fullViewUrl}" target="_blank" rel="noopener noreferrer" style="color: #4338ca; font-weight: 600; text-decoration: underline;">
                  Open Full Resolution ↗
                </a>
                <a href="${fullDownloadUrl}" download="${file.fileName}" style="color: #059669; font-weight: 600; text-decoration: underline;">
                  📥 Download
                </a>
              </div>
            </div>
          `;
        }
      }

      selectProofFile(0);
    }).catch(err => {
      console.warn('[Closure Proof Error]:', err);
      if (proofCountBadge) proofCountBadge.innerText = 'Proofs unavailable';
    });

    // Dynamic 3-way Settlement Recalculator based on Payment Date & live Loan Terms
    function updateEarlyCalculator(autoFillIfFullClosure = false) {
      const calc = computeDynamicClosurePayoff(datetimeInput.value);
      if (earlyBadge) {
        if (calc.isOverdue) {
          earlyBadge.innerText = `${calc.overdueDays} Day${calc.overdueDays === 1 ? '' : 's'} Overdue (+2%/day)`;
          earlyBadge.style.background = '#fee2e2';
          earlyBadge.style.color = '#991b1b';
        } else if (calc.isPreclose) {
          earlyBadge.innerText = calc.minSevenDayFloorApplied
            ? `${calc.elapsedDays}d Billed (Min 7d / 7% Floor · ${calc.actualElapsedDays}d actual) • PRECLOSE`
            : `${calc.elapsedDays}d of ${tenureDaysVal}d • PRECLOSE`;
          earlyBadge.style.background = '#d1fae5';
          earlyBadge.style.color = '#065f46';
        } else {
          earlyBadge.innerText = `On-Time Maturity (${tenureDaysVal}d) • CLOSED`;
          earlyBadge.style.background = '#e0e7ff';
          earlyBadge.style.color = '#3730a3';
        }
      }
      if (earlyDescEl) {
        earlyDescEl.innerHTML = `Preclose bills a mandatory minimum of <strong>7 days / 7% interest</strong> (${roiDailyVal}%/day) and marks status <strong>Preclosed</strong>; on-time marks <strong>Closed</strong>; overdue adds <strong>2%/day</strong> penalty on principal.`;
      }
      if (earlyAccruedEl) earlyAccruedEl.innerText = `₹${calc.accruedToDate.toFixed(2)}`;
      if (earlyAccruedSub) {
        earlyAccruedSub.innerText = calc.minSevenDayFloorApplied
          ? `${calc.elapsedDays}d min floor (7% mandatory)`
          : `${calc.elapsedDays}d @ ${roiDailyVal}%`;
      }
      if (earlyRebateLabel) earlyRebateLabel.innerText = calc.isOverdue ? 'Overdue Penalty (2%/d)' : 'Early Payment Rebate';
      if (earlyRebateEl) {
        earlyRebateEl.innerText = calc.isOverdue ? `+₹${calc.overduePenalty.toFixed(2)}` : `₹${calc.earlyInterestRebate.toFixed(2)}`;
        earlyRebateEl.style.color = calc.isOverdue ? '#be123c' : '#059669';
      }
      if (earlyRebateSub) {
        earlyRebateSub.innerText = calc.isOverdue
          ? `${calc.overdueDays}d × 2% on ₹${principalVal.toLocaleString('en-IN')}`
          : (calc.remainingDays > 0 ? `${calc.remainingDays} unearned days saved` : 'Full maturity (no rebate)');
        earlyRebateSub.style.color = calc.isOverdue ? '#be123c' : '#059669';
      }
      if (earlyPayoffEl) earlyPayoffEl.innerText = `₹${calc.netEarlyPayoff.toFixed(2)}`;
      if (earlyPayoffSub) {
        earlyPayoffSub.innerText = calc.isOverdue ? 'Principal + Interest + 2%/d Penalty' : 'Principal + Accrued';
      }
      if (btnApplyEarlyLabel) {
        if (calc.isOverdue) {
          btnApplyEarlyLabel.innerText = `⚠️ Apply Overdue Settlement: ₹${calc.netEarlyPayoff.toFixed(2)} (incl. ₹${calc.overduePenalty.toFixed(2)} penalty)`;
        } else if (calc.isPreclose) {
          btnApplyEarlyLabel.innerText = `⚡ Apply Preclose Settlement: ₹${calc.netEarlyPayoff.toFixed(2)} Payoff + ₹${calc.earlyInterestRebate.toFixed(2)} Rebate`;
        } else {
          btnApplyEarlyLabel.innerText = `✅ Apply On-Time Settlement: ₹${calc.netEarlyPayoff.toFixed(2)} Payoff`;
        }
      }

      if (autoFillIfFullClosure && currentMode === 'FULL_CLOSURE' && !userEditedFinancials) {
        amtInput.value = calc.netEarlyPayoff > 0 ? calc.netEarlyPayoff.toFixed(2) : (rawNum > 0 ? rawNum.toFixed(2) : '0.00');
        discountInput.value = calc.earlyInterestRebate.toFixed(2);
        waiverInput.value = '0.00';
      }
      return calc;
    }

    // Hydrate exact live terms from backend statement endpoint so table-launched modals are 100% accurate
    fetchLoanStatementDetails(loanId).then(stmt => {
      if (!stmt || !document.getElementById('st-closure-modal')) return;
      hydrateTermsFromStatement(stmt);
      updateEarlyCalculator(true);
      recalculateMatrix();
    }).catch(() => {});

    // Wire up date change listener
    datetimeInput.addEventListener('change', () => {
      updateEarlyCalculator(true);
      recalculateMatrix();
    });

    // Wire up "Apply Early / Dynamic Settlement" button
    btnApplyEarly.addEventListener('click', () => {
      userEditedFinancials = false;
      const calc = updateEarlyCalculator(false);
      amtInput.value = calc.netEarlyPayoff > 0 ? calc.netEarlyPayoff.toFixed(2) : '0.00';
      discountInput.value = calc.earlyInterestRebate.toFixed(2);
      waiverInput.value = '0.00';
      setMode('FULL_CLOSURE');
      recalculateMatrix();
      const modeToast = calc.isOverdue
        ? `Applied overdue settlement: ₹${calc.netEarlyPayoff.toFixed(2)} (includes ₹${calc.overduePenalty.toFixed(2)} penalty for ${calc.overdueDays}d overdue)`
        : (calc.isPreclose
          ? `Applied preclose payoff: ₹${calc.netEarlyPayoff.toFixed(2)} with ₹${calc.earlyInterestRebate.toFixed(2)} interest rebate (${calc.elapsedDays}d elapsed)`
          : `Applied on-time payoff: ₹${calc.netEarlyPayoff.toFixed(2)}`);
      showStatementToast(modeToast, 'success');
    });

    // Toggle Modes
    function setMode(mode) {
      currentMode = mode;
      if (mode === 'FULL_CLOSURE') {
        modeRadioFull.checked = true;
        modeCardFull.className = 'st-mode-card active-full';
        modeCardPartial.className = 'st-mode-card';
        confirmBtnLabel.innerText = 'Confirm & Close Loan';
        confirmBtn.style.background = 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)';
        modalTitle.innerHTML = '<span>🔒</span> Loan Closure & LMS Settlement';
        amountLabel.innerText = 'Amount Received (Full Payoff)';
        amountHint.innerText = '(Full payoff balance)';
        amtInput.placeholder = '0.00';
        // Auto fill amount with remaining balance if empty
        if (!amtInput.value || parseFloat(amtInput.value) === 0) {
          const calc = computeDynamicClosurePayoff(datetimeInput.value);
          amtInput.value = calc.netEarlyPayoff > 0 ? calc.netEarlyPayoff.toFixed(2) : (rawNum > 0 ? rawNum.toFixed(2) : '');
          discountInput.value = calc.earlyInterestRebate.toFixed(2);
        }
      } else {
        modeRadioPartial.checked = true;
        modeCardPartial.className = 'st-mode-card active-partial';
        modeCardFull.className = 'st-mode-card';
        confirmBtnLabel.innerText = 'Apply Partial Payment';
        confirmBtn.style.background = 'linear-gradient(135deg, #d97706 0%, #b45309 100%)';
        modalTitle.innerHTML = '<span>💳</span> Record Partial Payment';
        amountLabel.innerText = 'Custom Amount Received';
        amountHint.innerText = '(Custom partial recovery amount)';
        amtInput.placeholder = 'Enter custom amount';
        discountInput.value = '0.00';
        waiverInput.value = '0.00';
      }
      recalculateMatrix();
    }

    modeCardFull.addEventListener('click', () => setMode('FULL_CLOSURE'));
    modeCardPartial.addEventListener('click', () => setMode('PARTIALLY_CLOSE'));

    // Dynamic Calculation
    function recalculateMatrix() {
      const calc = computeDynamicClosurePayoff(datetimeInput.value);
      const dynamicGrossDue = principalVal > 0
        ? Math.max(0, Number((principalVal + contractualInterestVal + calc.overduePenalty - priorRepaymentsVal).toFixed(2)))
        : rawNum;
      const rec = parseFloat(amtInput.value) || 0;
      const wvr = parseFloat(waiverInput.value) || 0;
      const disc = parseFloat(discountInput.value) || 0;
      const totalSettled = rec + wvr + disc;
      const rem = Math.max(0, dynamicGrossDue - totalSettled);

      calcSettledEl.innerText = `₹${totalSettled.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
      calcBreakdownEl.innerText = `Received: ₹${rec.toLocaleString('en-IN', { minimumFractionDigits: 2 })} + Waiver: ₹${wvr.toLocaleString('en-IN', { minimumFractionDigits: 2 })} + Discount: ₹${disc.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

      if (currentMode === 'FULL_CLOSURE' || rem <= 0.01) {
        calcRemainingEl.innerText = '₹0.00';
        calcRemainingEl.style.color = '#059669';
        calcStatusEl.innerText = calc.isPreclose
          ? 'PRECLOSED (Early Settlement)'
          : (calc.isOverdue ? `CLOSED (Overdue +${calc.overdueDays}d @ 2%/d)` : 'CLOSED (On-Time Settled)');
        calcStatusEl.style.color = '#059669';
        calcApiEl.innerText = wvr > 0 ? 'POST /api/payment/foreclose/settle (Fees Waived)' : 'POST /api/payment/foreclose-fee/settle';
      } else {
        calcRemainingEl.innerText = `₹${rem.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
        calcRemainingEl.style.color = '#be123c';
        calcStatusEl.innerText = 'PARTIALLY PAID (Open Balance)';
        calcStatusEl.style.color = '#d97706';
        calcApiEl.innerText = 'POST /api/payment/process (Section 3 EMI / Partial)';
      }
    }

    [amtInput, waiverInput, discountInput].forEach(inp => {
      inp.addEventListener('input', () => {
        userEditedFinancials = true;
        recalculateMatrix();
      });
    });

    // Initial calculation run
    updateEarlyCalculator(false);
    recalculateMatrix();

    // Confirm Submission
    confirmBtn.addEventListener('click', async () => {
      const amountReceived = parseFloat(amtInput.value) || 0;
      const waiverAmount = parseFloat(waiverInput.value) || 0;
      const discountAmount = parseFloat(discountInput.value) || 0;
      const paymentDateTime = datetimeInput.value;
      const paymentMethod = methodSelect.value;
      const tranId = tranInput.value.trim();
      const remarks = remarksInput.value.trim();

      if (currentMode === 'PARTIALLY_CLOSE' && amountReceived <= 0 && waiverAmount <= 0) {
        alert('Please enter a custom amount received or waiver for partial payment.');
        amtInput.focus();
        return;
      }

      confirmBtn.disabled = true;
      confirmBtn.innerHTML = `
        <span class="animate-spin" style="display:inline-block;">⏳</span>
        <span>Submitting settlement...</span>
      `;

      try {
        const token = localStorage.getItem('token') ||
                      localStorage.getItem('friendly_salary_token') || localStorage.getItem('fundlelo_token') ||
                      localStorage.getItem('account_token') ||
                      localStorage.getItem('swiftlend_auth_token') ||
                      sessionStorage.getItem('token') || '';
        const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const latestCalc = computeDynamicClosurePayoff(paymentDateTime);
        const payload = {
          closureMode: currentMode,
          closureType: currentMode,
          closureTiming: currentMode === 'FULL_CLOSURE' ? latestCalc.closureTiming : 'PARTIAL_PAYMENT',
          daysElapsed: latestCalc.elapsedDays,
          overdueDays: latestCalc.overdueDays,
          overduePenalty: latestCalc.overduePenalty,
          amountReceived,
          waiverAmount,
          discountAmount,
          paymentDateTime,
          paymentMethod,
          tranId: tranId || `TXN-PANEL-${Date.now()}`,
          remarks,
          selectedProofUrl: selectedProofUrl || '',
          paymentProofName: selectedProofName || '',
          closedBy: 'Account Manager'
        };

        const apiBase = getApiBase();
        const res = await fetch(`${apiBase}/statements/${encodeURIComponent(loanId)}/close`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });

        const contentType = res.headers.get('content-type') || '';
        let data = {};
        if (contentType.includes('application/json')) {
          data = await res.json().catch(() => ({}));
        } else {
          const rawText = await res.text();
          try {
            data = JSON.parse(rawText);
          } catch(e) {
            throw new Error(rawText || `Server returned HTTP ${res.status}`);
          }
        }

        if (data.success) {
          _statementCache.delete(String(loanId || '').trim());
          closeModal();
          const syncMsg = `✅ ${data.message || "Payment recorded successfully"}`;
          showStatementToast(syncMsg, 'success');

          // Update toolbar buttons if loan is fully closed or preclosed
          if (data.status === 'Closed' || data.status === 'Preclosed' || currentMode === 'FULL_CLOSURE') {
            const closeBtn = document.getElementById('btn-manual-close-loan');
            const partialBtn = document.getElementById('btn-manual-partial-loan');
            if (closeBtn) closeBtn.remove();
            if (partialBtn) partialBtn.remove();

            const toolbar = document.querySelector('button[title*="Print Statement"]')?.parentElement;
            if (toolbar && !document.getElementById('badge-manual-closed-loan')) {
              const badge = document.createElement('span');
              badge.id = 'badge-manual-closed-loan';
              badge.className = 'st-badge-already-closed';
              badge.innerHTML = data.status === 'Preclosed' ? '✓ Loan Preclosed' : '✓ Loan Closed';
              toolbar.insertBefore(badge, toolbar.firstChild);
            }

            const outCard = document.querySelector('.st-card-outstanding-pending');
            if (outCard) {
              outCard.className = 'st-card-outstanding-closed';
              const val = outCard.querySelector('.font-mono') || outCard.lastElementChild;
              if (val) val.innerText = '₹0.00';
              const pill = document.createElement('div');
              pill.className = 'st-closed-pill';
              pill.style.fontSize = '9.5px';
              pill.style.color = '#059669';
              pill.style.fontWeight = '700';
              pill.style.marginTop = '2px';
              pill.innerText = 'PAID IN FULL';
              outCard.appendChild(pill);
            }
          }

          // Trigger view refresh event
          window.dispatchEvent(new CustomEvent('loan:closed', { detail: { loanId, status: data.status } }));

          // Auto refresh view after brief pause to reflect updated ledger
          setTimeout(() => {
            const refreshBtn = document.querySelector('button[title*="Refresh statement"]');
            if (refreshBtn) refreshBtn.click();
          }, 600);
        } else {
          alert('Failed to process loan settlement: ' + (data.message || data.error || 'Unknown error'));
          confirmBtn.disabled = false;
          confirmBtn.innerHTML = `<span>✓</span><span>Confirm & Settle Loan</span>`;
        }
      } catch (err) {
        alert('Error while settling loan: ' + err.message);
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = `<span>✓</span><span>Confirm & Settle Loan</span>`;
      }
    });
  }

  function showStatementToast(msg, type = 'success') {
    const toast = document.createElement('div');
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.background = type === 'success' ? '#065f46' : '#991b1b';
    toast.style.color = '#ffffff';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '10px';
    toast.style.boxShadow = '0 10px 25px rgba(0,0,0,0.2)';
    toast.style.fontWeight = '700';
    toast.style.fontSize = '13px';
    toast.style.zIndex = '999999';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '8px';
    toast.innerText = msg;

    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Safe debounced enhancement trigger (no raw MutationObserver on document.body to prevent thread lock)
  let _stEnhanceTimer = null;
  function scheduleStatementEnhance() {
    if (_stEnhanceTimer) return;
    _stEnhanceTimer = setTimeout(() => {
      _stEnhanceTimer = null;
      // Only execute if Statements tab or modal is present
      const allButtons = Array.from(document.querySelectorAll('header button, nav button, div.flex button'));
      const isStatementActive = allButtons.some(b => {
        const txt = (b.innerText || b.textContent || '').trim().toLowerCase();
        const isActive = b.classList.contains('bg-primary') ||
                         b.classList.contains('bg-gradient-to-r') ||
                         b.classList.contains('text-primary-foreground') ||
                         b.getAttribute('data-state') === 'active';
        return isActive && txt.includes('statement');
      }) || !!document.querySelector('.st-card-disbursed, .st-closed-pill, #btn-manual-close-loan');

      if (isStatementActive) {
        enhanceStatementModal();
      }
    }, 300);
  }

  // Gentle non-intrusive scan every 3 seconds
  setInterval(() => {
    if (!document.hidden) {
      scheduleStatementEnhance();
    }
  }, 3000);

  // Trigger when user clicks buttons or navigation tabs
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest('button');
    if (btn) {
      setTimeout(scheduleStatementEnhance, 250);
    }
  });

  window.addEventListener('DOMContentLoaded', scheduleStatementEnhance);
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    scheduleStatementEnhance();
  }
})();
