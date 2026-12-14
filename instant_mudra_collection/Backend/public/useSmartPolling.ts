import { useEffect, useRef } from 'react';

/**
 * Smart Tab Visibility Polling Hook
 * When 300+ staff minimize or leave their tabs in the background, halts interval polling
 * to prevent background server request storms and resumes immediately when returning to tab.
 */
export function useSmartPolling(callback: () => void, intervalMs: number = 20000, enabled: boolean = true) {
  const savedCallback = useRef(callback);
  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const tick = () => {
      // Pause polling if user is on another tab or minimized
      if (!document.hidden) {
        savedCallback.current();
      }
    };

    const id = setInterval(tick, intervalMs);

    // Instant refresh when user returns to tab
    const handleVisibility = () => {
      if (!document.hidden) {
        savedCallback.current();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intervalMs, enabled]);
}

/**
 * 300ms Search Bar Debounce Helper
 */
export function useDebouncedSearch(searchQuery: string, delayMs: number = 300, onDebounced: (query: string) => void) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDebounced(searchQuery);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [searchQuery, delayMs]);
}

