// ==============================================================================
// Friendly Salary Client Runtime Configuration, Global Loader & Session Manager
// ==============================================================================
(function() {
  // ----------------------------------------------------------------------------
  // 1. API Base URL Setup
  // ----------------------------------------------------------------------------
  var isLocal = window.location.hostname === 'localhost' ||
                window.location.hostname === '127.0.0.1' ||
                window.location.hostname.startsWith('192.168.') ||
                window.location.hostname.startsWith('10.') ||
                window.location.hostname.startsWith('172.') ||
                window.location.port === '5173' ||
                window.location.port === '5000';

  if (window.__CUSTOM_API_BASE__) {
    window.__API_BASE__ = window.__CUSTOM_API_BASE__.replace(/\/+$/, '');
  } else if (isLocal) {
    var port = window.location.port || '5001';
    window.__API_BASE__ = window.location.protocol + '//' + window.location.hostname + ':' + port;
  } else {
    // Production Backend API URL: Server deployed at sanction.friendlysalary.site
    window.__API_BASE__ = 'https://sanction.friendlysalary.site';
  }
  // API Base URL configured: window.__API_BASE__

  // ----------------------------------------------------------------------------
  // 2. Inject Styles for Professional Global Loader & Session Dialogs
  // ----------------------------------------------------------------------------
  function injectGlobalStyles() {
    if (document.getElementById('friendlysalary-global-system-styles')) return;
    var style = document.createElement('style');
    style.id = 'friendlysalary-global-system-styles';
    style.textContent = `
      /* Top Progress Bar */
      #friendlysalary-top-progress {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 3.5px;
        z-index: 9999999;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.25s ease;
        background: transparent;
      }
      #friendlysalary-top-progress.active {
        opacity: 1;
      }
      #friendlysalary-top-progress .friendlysalary-progress-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #0d9488 0%, #047857 30%, #0f766e 65%, #14b8a6 90%, #10b981 100%);
        background-size: 200% 100%;
        animation: friendlysalaryGlowShimmer 1.8s linear infinite;
        box-shadow: 0 0 12px rgba(13, 148, 136, 0.7), 0 0 20px rgba(4, 120, 87, 0.4);
        transition: width 0.3s cubic-bezier(0.1, 0.9, 0.2, 1);
      }
      @keyframes friendlysalaryGlowShimmer {
        0% { background-position: 100% 0; }
        100% { background-position: -100% 0; }
      }

      /* Global Floating Glassmorphic Loader */
      #friendlysalary-global-loader {
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 9999998;
        pointer-events: none;
        opacity: 0;
        transform: translateY(16px) scale(0.96);
        transition: opacity 0.28s cubic-bezier(0.16, 1, 0.3, 1), transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #friendlysalary-global-loader.visible {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }
      .friendlysalary-loader-card {
        display: flex;
        align-items: center;
        gap: 14px;
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border: 1px solid rgba(255, 255, 255, 0.12);
        padding: 12px 18px;
        border-radius: 16px;
        box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(13, 148, 136, 0.25);
        min-width: 270px;
        max-width: 420px;
        font-family: var(--font-sans, "Manrope", sans-serif);
      }
      .friendlysalary-spinner-box {
        position: relative;
        width: 38px;
        height: 38px;
        flex-shrink: 0;
      }
      .friendlysalary-spinner-ring {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        border: 2.5px solid transparent;
      }
      .friendlysalary-spinner-ring.outer {
        border-top-color: #0d9488;
        border-right-color: #047857;
        animation: friendlysalarySpin 0.9s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite;
      }
      .friendlysalary-spinner-ring.inner {
        inset: 4px;
        border-bottom-color: #14b8a6;
        border-left-color: #0f766e;
        animation: friendlysalarySpinRev 1.4s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite;
      }
      .friendlysalary-spinner-core {
        position: absolute;
        inset: 8px;
        border-radius: 50%;
        background: #042f2e;
        color: #14b8a6;
        font-size: 8px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        letter-spacing: -0.5px;
      }
      @keyframes friendlysalarySpin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes friendlysalarySpinRev {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(-360deg); }
      }

      .friendlysalary-loader-info {
        display: flex;
        flex-direction: column;
        gap: 3px;
        overflow: hidden;
      }
      .friendlysalary-loader-header {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .friendlysalary-brand-tag {
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.6px;
        color: #FB6C00;
      }
      .friendlysalary-status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #22c55e;
        box-shadow: 0 0 6px #22c55e;
        animation: friendlysalaryPulse 1.5s infinite;
      }
      @keyframes friendlysalaryPulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.4; transform: scale(0.85); }
      }
      .friendlysalary-loader-text {
        font-size: 12px;
        font-weight: 600;
        color: #f1f5f9;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .friendlysalary-slow-network-note {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        color: #f59e0b;
        font-weight: 600;
        margin-top: 2px;
        animation: friendlysalaryFadeIn 0.3s ease-in;
      }
      .friendlysalary-slow-network-note svg {
        flex-shrink: 0;
      }
      @keyframes friendlysalaryFadeIn {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
      }

      /* Inactivity Warning & Session Expired Modals */
      .friendlysalary-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999999;
        background: rgba(15, 23, 42, 0.75);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        font-family: var(--font-sans, "Manrope", sans-serif);
        animation: friendlysalaryFadeIn 0.25s ease-out;
      }
      .friendlysalary-modal-card {
        background: #0f172a;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 24px;
        padding: 28px 24px;
        max-width: 440px;
        width: 100%;
        text-align: center;
        box-shadow: 0 30px 60px -15px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(13, 148, 136, 0.25);
        animation: friendlysalaryModalPop 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes friendlysalaryModalPop {
        from { transform: scale(0.92); opacity: 0; }
        to { transform: scale(1); opacity: 1; }
      }
      .friendlysalary-modal-icon {
        width: 58px;
        height: 58px;
        border-radius: 50%;
        margin: 0 auto 16px auto;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .friendlysalary-modal-icon.warning {
        background: rgba(245, 158, 11, 0.15);
        border: 1.5px solid rgba(245, 158, 11, 0.4);
        color: #f59e0b;
      }
      .friendlysalary-modal-icon.expired {
        background: rgba(239, 68, 68, 0.15);
        border: 1.5px solid rgba(239, 68, 68, 0.4);
        color: #ef4444;
      }
      .friendlysalary-modal-title {
        font-size: 18px;
        font-weight: 800;
        color: #f8fafc;
        margin: 0 0 8px 0;
        letter-spacing: -0.3px;
      }
      .friendlysalary-modal-desc {
        font-size: 13px;
        color: #94a3b8;
        line-height: 1.5;
        margin: 0 0 20px 0;
      }
      .friendlysalary-countdown-box {
        background: rgba(30, 41, 59, 0.8);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px;
        padding: 12px;
        margin-bottom: 24px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
      }
      .friendlysalary-countdown-num {
        font-size: 32px;
        font-weight: 900;
        color: #FB6C00;
        font-family: monospace;
        letter-spacing: -1px;
      }
      .friendlysalary-countdown-label {
        font-size: 11px;
        font-weight: 700;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .friendlysalary-modal-actions {
        display: flex;
        gap: 10px;
        justify-content: center;
      }
      .friendlysalary-btn-primary {
        background: linear-gradient(135deg, #0d9488 0%, #047857 100%);
        color: #ffffff;
        border: none;
        border-radius: 12px;
        padding: 11px 20px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: transform 0.15s ease, filter 0.15s ease;
        box-shadow: 0 6px 18px 0 rgba(13, 148, 136, 0.35);
      }
      .friendlysalary-btn-primary:hover {
        filter: brightness(1.08);
        transform: translateY(-1px);
      }
      .friendlysalary-btn-primary.full {
        width: 100%;
        padding: 13px 20px;
      }
      .friendlysalary-btn-secondary {
        background: rgba(255, 255, 255, 0.08);
        color: #cbd5e1;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 12px;
        padding: 11px 18px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .friendlysalary-btn-secondary:hover {
        background: rgba(255, 255, 255, 0.15);
        color: #ffffff;
      }

      @media (max-width: 640px) {
        #friendlysalary-global-loader {
          bottom: 16px;
          right: 16px;
          left: 16px;
        }
        .friendlysalary-loader-card {
          min-width: 100%;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ----------------------------------------------------------------------------
  // 3. Mount Global Loader DOM
  // ----------------------------------------------------------------------------
  var topProgressEl = null;
  var topProgressFill = null;
  var globalLoaderEl = null;
  var loaderTextEl = null;
  var slowNetworkNoteEl = null;

  function ensureLoaderDOM() {
    if (document.getElementById('friendlysalary-top-progress')) return;
    injectGlobalStyles();

    // Top Progress Line
    topProgressEl = document.createElement('div');
    topProgressEl.id = 'friendlysalary-top-progress';
    topProgressFill = document.createElement('div');
    topProgressFill.className = 'friendlysalary-progress-fill';
    topProgressEl.appendChild(topProgressFill);
    document.body.appendChild(topProgressEl);

    // Floating Glassmorphic Loader Card
    globalLoaderEl = document.createElement('div');
    globalLoaderEl.id = 'friendlysalary-global-loader';
    globalLoaderEl.innerHTML = `
      <div class="friendlysalary-loader-card">
        <div class="friendlysalary-spinner-box">
          <div class="friendlysalary-spinner-ring outer"></div>
          <div class="friendlysalary-spinner-ring inner"></div>
          <div class="friendlysalary-spinner-core">FS</div>
        </div>
        <div class="friendlysalary-loader-info">
          <div class="friendlysalary-loader-header">
            <span class="friendlysalary-brand-tag">Friendly Salary Sanction CRM</span>
            <span class="friendlysalary-status-dot"></span>
          </div>
          <div id="friendlysalary-loader-text" class="friendlysalary-loader-text">Loading data...</div>
          <div id="friendlysalary-slow-network-note" class="friendlysalary-slow-network-note" style="display: none;">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"></path></svg>
            <span>Slow connection detected. Please wait...</span>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(globalLoaderEl);

    loaderTextEl = document.getElementById('friendlysalary-loader-text');
    slowNetworkNoteEl = document.getElementById('friendlysalary-slow-network-note');
  }

  // ----------------------------------------------------------------------------
  // 4. Global Request Tracker & Loader Controller
  // ----------------------------------------------------------------------------
  var activeRequestsCount = 0;
  var loaderCardTimer = null;
  var slowNetworkTimer = null;
  var progressInterval = null;
  var currentProgressWidth = 0;

  function determineContextMessage(url, method) {
    var u = String(url || '').toLowerCase();
    var m = String(method || 'GET').toUpperCase();

    if (u.includes('/leads') && !u.includes('/public/leads/')) {
      return m === 'GET' ? 'Fetching sanction pipeline leads...' : 'Updating lead workflow...';
    }
    if (u.includes('/public/leads/') || u.includes('/leads/')) {
      if (u.includes('/enach')) return 'Loading eNACH mandate details...';
      if (u.includes('/cam-save') || u.includes('/cam')) return 'Saving Sanction Assessment (CAM)...';
      if (u.includes('/documents')) return 'Processing borrower documents...';
      if (u.includes('/status')) return 'Updating application status...';
      return 'Loading applicant & sanction profile...';
    }
    if (u.includes('/sanction')) return 'Generating sanction documentation...';
    if (u.includes('/loan-agreements')) return 'Loading agreement details...';
    if (u.includes('/video-kyc')) return 'Verifying Video KYC records...';
    if (u.includes('/login')) return 'Authenticating secure credentials...';
    if (u.includes('/heartbeat') || u.includes('/session')) return 'Validating session...';

    return m === 'GET' ? 'Loading data from server...' : 'Saving changes...';
  }

  var friendlysalaryLoader = {
    start: function(customMessage, url, method) {
      if (!topProgressEl && document.body) ensureLoaderDOM();
      activeRequestsCount++;

      var msg = customMessage || determineContextMessage(url, method);
      if (loaderTextEl) loaderTextEl.textContent = msg;

      // Start top progress bar
      if (topProgressEl) {
        topProgressEl.classList.add('active');
        if (activeRequestsCount === 1) {
          currentProgressWidth = 15;
          if (topProgressFill) topProgressFill.style.width = currentProgressWidth + '%';

          clearInterval(progressInterval);
          progressInterval = setInterval(function() {
            if (currentProgressWidth < 88) {
              currentProgressWidth += (88 - currentProgressWidth) * 0.15;
              if (topProgressFill) topProgressFill.style.width = currentProgressWidth.toFixed(1) + '%';
            }
          }, 200);
        }
      }

      // Show floating card if request takes > 200ms
      if (!loaderCardTimer && (!globalLoaderEl || !globalLoaderEl.classList.contains('visible'))) {
        loaderCardTimer = setTimeout(function() {
          if (activeRequestsCount > 0 && globalLoaderEl) {
            globalLoaderEl.classList.add('visible');
          }
        }, 200);
      }

      // Slow network detection banner after 3.2s
      if (!slowNetworkTimer) {
        slowNetworkTimer = setTimeout(function() {
          if (activeRequestsCount > 0 && slowNetworkNoteEl) {
            slowNetworkNoteEl.style.display = 'flex';
          }
        }, 3200);
      }
    },

    stop: function() {
      activeRequestsCount = Math.max(0, activeRequestsCount - 1);
      if (activeRequestsCount === 0) {
        clearTimeout(loaderCardTimer);
        clearTimeout(slowNetworkTimer);
        clearInterval(progressInterval);
        loaderCardTimer = null;
        slowNetworkTimer = null;

        // Finish top progress bar to 100%
        if (topProgressFill) topProgressFill.style.width = '100%';
        setTimeout(function() {
          if (activeRequestsCount === 0 && topProgressEl) {
            topProgressEl.classList.remove('active');
            if (topProgressFill) topProgressFill.style.width = '0%';
          }
        }, 280);

        // Hide floating loader
        if (globalLoaderEl) {
          globalLoaderEl.classList.remove('visible');
        }
        if (slowNetworkNoteEl) {
          slowNetworkNoteEl.style.display = 'none';
        }
      }
    }
  };
  window.friendlysalaryLoader = friendlysalaryLoader;

  // ----------------------------------------------------------------------------
  // 5. Automatic Fetch Interceptor
  // ----------------------------------------------------------------------------
  var originalFetch = window.fetch;
  window.fetch = async function() {
    var args = Array.prototype.slice.call(arguments);
    var url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url ? args[0].url : '');
    var opts = args[1] || (typeof args[0] === 'object' ? args[0] : {});
    var method = opts.method || 'GET';

    // Ignore background heartbeat noise from triggering heavy modal
    var isSilentHeartbeat = String(url).includes('/heartbeat');
    if (!isSilentHeartbeat) {
      friendlysalaryLoader.start(null, url, method);
    }

    try {
      var response = await originalFetch.apply(this, args);
      return response;
    } finally {
      if (!isSilentHeartbeat) {
        friendlysalaryLoader.stop();
      }
    }
  };

  // ----------------------------------------------------------------------------
  // 6. Automatic Inactivity Logout (20 Minutes)
  // ----------------------------------------------------------------------------
  var INACTIVITY_LIMIT_MS = 20 * 60 * 1000;    // 20 minutes (1,200,000 ms)
  var WARNING_THRESHOLD_MS = 19 * 60 * 1000;   // 19 minutes (1,140,000 ms)
  var warningModalEl = null;
  var expiredModalEl = null;
  var countdownNumberEl = null;
  var warningCountdownInterval = null;
  var isLoggedOutState = false;

  function getStoredLastActivity() {
    var ts = localStorage.getItem('friendlysalary-last_activity_time');
    return ts ? parseInt(ts, 10) : Date.now();
  }

  function markUserActivity() {
    if (isLoggedOutState) return;
    var now = Date.now();
    var last = getStoredLastActivity();
    // Throttle writing to localStorage to once every 1.5 seconds
    if (now - last > 1500) {
      localStorage.setItem('friendlysalary-last_activity_time', String(now));
    }
    // If warning modal was open, user activity automatically resets & dismisses it
    dismissInactivityWarning();
  }

  function isUserAuthenticated() {
    return Boolean(localStorage.getItem('credit_token') || localStorage.getItem('credit_user'));
  }

  function ensureSessionModals() {
    if (document.getElementById('friendlysalary-inactivity-modal')) return;
    injectGlobalStyles();

    // 1. Inactivity Warning Modal (Shown at 19 min)
    warningModalEl = document.createElement('div');
    warningModalEl.id = 'friendlysalary-inactivity-modal';
    warningModalEl.className = 'friendlysalary-modal-backdrop';
    warningModalEl.style.display = 'none';
    warningModalEl.innerHTML = `
      <div class="friendlysalary-modal-card">
        <div class="friendlysalary-modal-icon warning">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
        </div>
        <h3 class="friendlysalary-modal-title">Session Inactivity Warning</h3>
        <p class="friendlysalary-modal-desc">
          You have been idle for 19 minutes. To safeguard sensitive borrower documents, your session will automatically lock in:
        </p>
        <div class="friendlysalary-countdown-box">
          <span id="friendlysalary-inactivity-countdown" class="friendlysalary-countdown-num">60</span>
          <span class="friendlysalary-countdown-label">seconds remaining</span>
        </div>
        <div class="friendlysalary-modal-actions">
          <button id="friendlysalary-stay-logged-in-btn" class="friendlysalary-btn-primary">Stay Logged In</button>
          <button id="friendlysalary-logout-now-btn" class="friendlysalary-btn-secondary">Log Out</button>
        </div>
      </div>
    `;
    document.body.appendChild(warningModalEl);

    countdownNumberEl = document.getElementById('friendlysalary-inactivity-countdown');

    document.getElementById('friendlysalary-stay-logged-in-btn').addEventListener('click', function(e) {
      e.stopPropagation();
      localStorage.setItem('friendlysalary-last_activity_time', String(Date.now()));
      dismissInactivityWarning();
    });

    document.getElementById('friendlysalary-logout-now-btn').addEventListener('click', function(e) {
      e.stopPropagation();
      performInactivityLogout();
    });

    // 2. Session Expired Modal (Shown at 20 min)
    expiredModalEl = document.createElement('div');
    expiredModalEl.id = 'friendlysalary-expired-modal';
    expiredModalEl.className = 'friendlysalary-modal-backdrop';
    expiredModalEl.style.display = 'none';
    expiredModalEl.innerHTML = `
      <div class="friendlysalary-modal-card">
        <div class="friendlysalary-modal-icon expired">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
        </div>
        <h3 class="friendlysalary-modal-title">Session Expired</h3>
        <p class="friendlysalary-modal-desc">
          Your session was automatically logged out due to <strong>20 minutes of inactivity</strong> to protect applicant privacy and financial compliance.
        </p>
        <div class="friendlysalary-modal-actions">
          <button id="friendlysalary-login-again-btn" class="friendlysalary-btn-primary full">Log In Again</button>
        </div>
      </div>
    `;
    document.body.appendChild(expiredModalEl);

    document.getElementById('friendlysalary-login-again-btn').addEventListener('click', function() {
      window.location.reload();
    });
  }

  function showInactivityWarning(secondsRemaining) {
    if (isLoggedOutState) return;
    ensureSessionModals();
    if (warningModalEl) {
      warningModalEl.style.display = 'flex';
      if (countdownNumberEl) countdownNumberEl.textContent = String(Math.max(0, secondsRemaining));
    }
  }

  function dismissInactivityWarning() {
    if (warningModalEl) {
      warningModalEl.style.display = 'none';
    }
    clearInterval(warningCountdownInterval);
    warningCountdownInterval = null;
  }

  // Universal Panel Logout Function
  window.handlePanelLogout = function() {
    if (typeof window.clearAuthCookies === 'function') {
      try { window.clearAuthCookies(); } catch (e) {}
    }
    var keysToRemove = [
      'telecaller_token', 'telecaller_user', 'telecaller_authenticated', 'friendlysalary-auth',
      'fcu_auth_token', 'fcu_auth_user', 'fcu_last_active',
      'credit_token', 'credit_user', 'friendlysalary-last_activity_time',
      'account_token', 'account_user', 'friendlysalary-auth'
    ];

    keysToRemove.forEach(function(k) {
      try { localStorage.removeItem(k); } catch (e) {}
      try { sessionStorage.removeItem(k); } catch (e) {}
    });

    try {
      var apiBase = window.__API_BASE__ || '';
      originalFetch(apiBase + '/api/credit-management/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      }).catch(function() {});
    } catch (e) {}

    window.location.reload();
  };

  function performInactivityLogout() {
    if (isLoggedOutState) return;
    isLoggedOutState = true;
    dismissInactivityWarning();

    // Call backend logout asynchronously
    try {
      var apiBase = window.__API_BASE__ || '';
      originalFetch(apiBase + '/api/credit-management/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      }).catch(function() {});
    } catch (e) {}

    if (typeof window.clearAuthCookies === 'function') {
      try { window.clearAuthCookies(); } catch (e) {}
    }
    // Clear local authentication tokens across panels
    var keysToRemove = [
      'telecaller_token', 'telecaller_user', 'telecaller_authenticated', 'friendlysalary-auth',
      'fcu_auth_token', 'fcu_auth_user', 'fcu_last_active',
      'credit_token', 'credit_user', 'friendlysalary-last_activity_time',
      'account_token', 'account_user', 'friendlysalary-auth'
    ];
    keysToRemove.forEach(function(k) {
      try { localStorage.removeItem(k); } catch (e) {}
      try { sessionStorage.removeItem(k); } catch (e) {}
    });

    ensureSessionModals();
    if (expiredModalEl) {
      expiredModalEl.style.display = 'flex';
    } else {
      window.location.reload();
    }
  }

  function initInactivityTracker() {
    // Initial activity timestamp
    if (!localStorage.getItem('friendlysalary-last_activity_time')) {
      localStorage.setItem('friendlysalary-last_activity_time', String(Date.now()));
    }

    // Activity listeners
    var events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click', 'wheel'];
    events.forEach(function(evt) {
      window.addEventListener(evt, markUserActivity, { passive: true });
    });

    // Cross-tab sync: if another tab updates last activity, dismiss warning
    window.addEventListener('storage', function(e) {
      if (e.key === 'friendlysalary-last_activity_time') {
        dismissInactivityWarning();
      }
    });

    // Background checker every 2 seconds
    setInterval(function() {
      if (isLoggedOutState || !isUserAuthenticated()) {
        return;
      }

      var lastActive = getStoredLastActivity();
      var idleMs = Date.now() - lastActive;

      // 20 minutes reached -> Log out
      if (idleMs >= INACTIVITY_LIMIT_MS) {
        performInactivityLogout();
        return;
      }

      // 19 minutes reached -> Show warning countdown
      if (idleMs >= WARNING_THRESHOLD_MS) {
        var secondsLeft = Math.ceil((INACTIVITY_LIMIT_MS - idleMs) / 1000);
        showInactivityWarning(secondsLeft);
      } else {
        dismissInactivityWarning();
      }
    }, 2000);
  }

  // Initialize once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      ensureLoaderDOM();
      initInactivityTracker();
    });
  } else {
    ensureLoaderDOM();
    initInactivityTracker();
  }

})();
