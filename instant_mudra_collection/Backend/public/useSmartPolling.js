/**
 * Smart Tab Visibility Polling & Debounce Utilities
 * Halts polling across 300+ concurrent staff tabs when minimized/hidden.
 */

if (typeof window !== 'undefined') {
  window.useSmartPolling = function (callback, intervalMs = 20000, enabled = true) {
    if (!enabled || intervalMs <= 0) return () => {};

    const id = setInterval(() => {
      if (!document.hidden) {
        callback();
      }
    }, intervalMs);

    const handleVisibility = () => {
      if (!document.hidden) {
        callback();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  };

  window.createDebouncer = function (delayMs = 300) {
    let timer = null;
    return (callback) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(callback, delayMs);
    };
  };
}

module.exports = {
  useSmartPolling: (callback, intervalMs = 20000, enabled = true) => {
    if (typeof window !== 'undefined' && window.useSmartPolling) {
      return window.useSmartPolling(callback, intervalMs, enabled);
    }
  },
};

