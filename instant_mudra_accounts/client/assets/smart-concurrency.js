/**
 * ==============================================================================
 * Instant Mudra - Smart Concurrency & Frontend Performance Architecture
 * 1. Smart Tab Visibility Polling (Halts background storm when 300+ staff minimize tabs)
 * 2. 300ms Search Bar Debouncing (Eliminates request flood on typing)
 * 3. 2-Step (2FA) OTP Authentication UI Helpers & Styles
 * ==============================================================================
 */

(function () {
  'use strict';

  // 1. Smart Tab Visibility State
  window.isTabActive = !document.hidden;

  document.addEventListener('visibilitychange', function () {
    window.isTabActive = !document.hidden;
    if (window.isTabActive) {
      // Trigger immediate calm refresh on tab focus
      if (window.refreshDisbursals) {
        try { window.refreshDisbursals(); } catch (e) {}
      }
      if (window.JuspayDisbursalPortal && window.JuspayDisbursalPortal.scheduleEnhance) {
        try { window.JuspayDisbursalPortal.scheduleEnhance(); } catch (e) {}
      }
    }
  });

  /**
   * Smart Polling Utility:
   * Only executes callback when tab is actively visible
   */
  window.smartInterval = function (callback, intervalMs) {
    return setInterval(function () {
      if (!document.hidden && window.isTabActive) {
        callback();
      }
    }, intervalMs);
  };

  /**
   * 300ms Global Search Input Debouncer
   */
  window.debounce = function (fn, delayMs = 300) {
    let timer = null;
    return function (...args) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fn.apply(this, args);
      }, delayMs);
    };
  };

  // Auto-attach debouncing on dynamically mounted search inputs
  document.addEventListener('input', function (e) {
    const target = e.target;
    if (!target || target.tagName !== 'INPUT') return;
    const placeholder = (target.placeholder || '').toLowerCase();
    const isSearch = target.type === 'search' || placeholder.includes('search') || placeholder.includes('filter');

    if (isSearch && !target._isDebounced) {
      target._isDebounced = true;
      let lastVal = target.value;
      const debouncedDispatcher = window.debounce(function (val) {
        if (target.value !== val) return;
        // Dispatch synthetic change event for React bindings
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }, 300);

      target.addEventListener('keyup', function () {
        debouncedDispatcher(target.value);
      });
    }
  }, true);

  // Inject 2FA OTP and Concurrency Design Styles
  const style = document.createElement('style');
  style.id = 'fs-smart-concurrency-styles';
  style.textContent = `
    .fs-otp-input-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      margin: 10px 0;
    }
    .fs-otp-input {
      font-family: 'JetBrains Mono', 'Fira Code', 'Roboto Mono', monospace !important;
      font-size: 24px !important;
      font-weight: 800 !important;
      letter-spacing: 12px !important;
      text-align: center !important;
      padding: 12px 16px !important;
      border-radius: 14px !important;
      background: #f0fdfa !important;
      border: 2px solid #0d9488 !important;
      color: #042f2e !important;
      width: 100% !important;
      max-width: 280px !important;
      box-shadow: 0 4px 14px rgba(13, 148, 136, 0.15) !important;
      transition: all 0.2s ease !important;
    }
    .fs-otp-input:focus {
      outline: none !important;
      border-color: #047857 !important;
      box-shadow: 0 0 0 4px rgba(13, 148, 136, 0.25) !important;
    }
    .fs-otp-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(13, 148, 136, 0.1);
      border: 1px solid rgba(13, 148, 136, 0.3);
      color: #0f766e;
      padding: 6px 14px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .fs-otp-actions-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      margin-top: 14px;
      font-size: 12px;
    }
    .fs-otp-back-link {
      color: #64748b;
      cursor: pointer;
      text-decoration: none;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: color 0.15s;
    }
    .fs-otp-back-link:hover {
      color: #0d9488;
    }
    .fs-otp-resend-btn {
      background: transparent;
      border: none;
      color: #0d9488;
      font-weight: 700;
      cursor: pointer;
      padding: 4px 8px;
      border-radius: 6px;
      transition: opacity 0.2s;
    }
    .fs-otp-resend-btn:disabled {
      color: #94a3b8;
      cursor: not-allowed;
      opacity: 0.7;
    }
  `;
  document.head.appendChild(style);
})();
