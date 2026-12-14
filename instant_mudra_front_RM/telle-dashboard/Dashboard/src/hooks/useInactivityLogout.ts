import { useEffect, useRef } from 'react';
import { API_BASE_URL } from '../utils/api';

const INACTIVITY_TIMEOUT_MS = 20 * 60 * 1000; // 20 minutes in milliseconds
const HEARTBEAT_INTERVAL_MS = 60 * 1000; // 1 minute heartbeat

interface UseInactivityLogoutOptions {
  isAuthenticated: boolean;
  onAutoLogout: (reason: string) => void;
}

export function useInactivityLogout({ isAuthenticated, onAutoLogout }: UseInactivityLogoutOptions) {
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityTimeRef = useRef<number>(Date.now());
  const isIdleRef = useRef<boolean>(false);

  // Send auto-logout event to backend
  const triggerAutoLogout = async () => {
    const token = sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token');
    const userRaw = sessionStorage.getItem('telecaller_user') || localStorage.getItem('telecaller_user');
    let telecallerId: any = null;
    let sessionId: any = null;

    try {
      if (userRaw) {
        const u = JSON.parse(userRaw);
        telecallerId = u.id;
        sessionId = u.sessionId;
      }
    } catch (_) {}

    try {
      // Notify backend of auto-logout due to inactivity
      await fetch(`${API_BASE_URL}/telecaller/auth/auto-logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({
          telecallerId,
          sessionId,
          reason: 'AUTO_LOGOUT_INACTIVITY'
        }),
        credentials: 'include'
      });
    } catch (e) {
      console.warn('Auto-logout notification failed:', e);
    }

    // Call frontend logout handler
    onAutoLogout('You have been automatically logged out due to 20 minutes of screen inactivity.');
  };

  // Reset timer on user activity
  const resetInactivityTimer = () => {
    lastActivityTimeRef.current = Date.now();
    isIdleRef.current = false;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (isAuthenticated) {
      timerRef.current = setTimeout(() => {
        isIdleRef.current = true;
        triggerAutoLogout();
      }, INACTIVITY_TIMEOUT_MS);
    }
  };

  // Periodic heartbeat
  useEffect(() => {
    if (!isAuthenticated) {
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      return;
    }

    const sendHeartbeat = async () => {
      const token = sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token');
      const userRaw = sessionStorage.getItem('telecaller_user') || localStorage.getItem('telecaller_user');
      if (!token) return;

      let telecallerId: any = null;
      let sessionId: any = null;
      try {
        if (userRaw) {
          const u = JSON.parse(userRaw);
          telecallerId = u.id;
          sessionId = u.sessionId;
        }
      } catch (_) {}

      // If inactive for > 5 mins, mark idle
      const idleTime = Date.now() - lastActivityTimeRef.current;
      const isIdle = idleTime > 10 * 60 * 1000;

      try {
        await fetch(`${API_BASE_URL}/telecaller/activity/heartbeat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            telecallerId,
            sessionId,
            isIdle,
            secondsDelta: 60
          }),
          credentials: 'include'
        });
      } catch (_) {}
    };

    heartbeatRef.current = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
    return () => {
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    };
  }, [isAuthenticated]);

  // Attach DOM interaction listeners
  useEffect(() => {
    if (!isAuthenticated) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click', 'wheel'];

    // Throttle listener to avoid high CPU usage
    let lastHandled = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastHandled > 2000) { // reset at most once every 2 seconds
        lastHandled = now;
        resetInactivityTimer();
      }
    };

    events.forEach(evt => window.addEventListener(evt, handleUserActivity, { passive: true }));
    resetInactivityTimer();

    return () => {
      events.forEach(evt => window.removeEventListener(evt, handleUserActivity));
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isAuthenticated]);
}
