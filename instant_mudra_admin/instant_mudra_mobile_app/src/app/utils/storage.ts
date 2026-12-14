/**
 * Authentic Session and Permission Storage for FriendlySalary Mobile App
 * No fallback personas or mock datasets.
 */

const STORAGE_KEYS = {
  TOKEN: 'friendlysalary_mobile_token',
  USER: 'friendlysalary_mobile_user',
  PROFILE: 'friendlysalary_mobile_profile',
  CONTACTS_PERMISSION: 'friendlysalary_contacts_permission_granted',
  SESSION_TIME: 'friendlysalary_mobile_session_time',
};

// Default session validity: 48 Hours (2 Days)
export const DEFAULT_SESSION_MAX_AGE_MS = 48 * 60 * 60 * 1000;

export const storage = {
  getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEYS.TOKEN);
  },

  setToken(token: string): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    this.setSessionTimestamp();
  },

  getUser(): any | null {
    if (typeof window === 'undefined') return null;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USER);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  setUser(user: any): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  },

  getProfile(): any | null {
    if (typeof window === 'undefined') return null;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PROFILE);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  setProfile(profile: any): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  },

  hasContactsPermission(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEYS.CONTACTS_PERMISSION) === 'true';
  },

  setContactsPermission(granted: boolean): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.CONTACTS_PERMISSION, granted ? 'true' : 'false');
  },

  setSessionTimestamp(): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.SESSION_TIME, String(Date.now()));
  },

  clearUser(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.PROFILE);
    localStorage.removeItem(STORAGE_KEYS.CONTACTS_PERMISSION);
    localStorage.removeItem(STORAGE_KEYS.SESSION_TIME);
  },

  isAuthenticated(): boolean {
    return Boolean(this.getToken() && this.getUser());
  },

  /**
   * Checks if session is valid within 2 days (48 hours).
   * Prevents repeated logins when closing app or clearing recents.
   */
  isSessionValid(maxAgeMs: number = DEFAULT_SESSION_MAX_AGE_MS): boolean {
    if (typeof window === 'undefined') return false;
    const token = this.getToken();
    const user = this.getUser();
    if (!token || !user) return false;

    const timeStr = localStorage.getItem(STORAGE_KEYS.SESSION_TIME);
    if (!timeStr) {
      this.setSessionTimestamp();
      return true;
    }

    const savedTime = parseInt(timeStr, 10);
    if (isNaN(savedTime) || (Date.now() - savedTime > maxAgeMs)) {
      this.clearUser();
      return false;
    }

    return true;
  }
};