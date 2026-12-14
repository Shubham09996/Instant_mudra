import { API_AUTH_URL, getStoredToken } from './apiConfig';
const API_URL = API_AUTH_URL;

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  username: string;
  role: string;
  status: string;
  last_login?: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  token?: string;
  admin?: AdminUser;
  requires_otp?: boolean;
  status?: string;
  masked_email?: string;
}

export const ADMIN_ALLOWED_ROLES = ['ADMIN', 'SUPERADMIN', 'SUPER_ADMIN'];

export function isAdminRole(role?: string | null): boolean {
  const normalized = String(role || '').toUpperCase().trim();
  return ADMIN_ALLOWED_ROLES.includes(normalized);
}

export const authService = {
  /**
   * Direct Admin / Staff Login via Backend API (Instant, Multi-User Concurrent)
   */
  async login(emailOrUsername: string, password: string, otp?: string): Promise<LoginResponse> {
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: emailOrUsername,
          password: password,
          ...(otp ? { otp } : {})
        }),
      });

      let data: any = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        try {
          data = JSON.parse(text);
        } catch {
          if (response.status === 500 || response.status === 502 || response.status === 503) {
            return {
              success: false,
              message: 'Admin API backend is currently restarting or unavailable on server. Please check backend status.',
            };
          }
          return {
            success: false,
            message: `Server returned error (${response.status}). Please check backend status.`,
          };
        }
      }

      if (response.ok && data.success && data.token) {
        if (!isAdminRole(data.admin?.role)) {
          this.logout();
          return {
            success: false,
            message: `Access Denied: Only authorized Admin accounts can log in to the Admin Portal (${data.admin?.role || 'Staff'} accounts are restricted).`,
          };
        }
        sessionStorage.setItem('friendly_salary_admin_token', data.token);
        sessionStorage.setItem('token', data.token);
        localStorage.setItem('friendly_salary_admin_token', data.token);
        localStorage.setItem('token', data.token);
        if (data.admin) {
          sessionStorage.setItem('friendly_salary_admin_user', JSON.stringify(data.admin));
          localStorage.setItem('friendly_salary_admin_user', JSON.stringify(data.admin));
        }
      }

      return data;
    } catch (error: any) {
      return {
        success: false,
        message: error.message || 'Cannot connect to backend server. Please ensure backend is running.',
      };
    }
  },

  /**
   * Resend Admin 2FA OTP (Backward Compatibility)
   */
  async resendOtp(email: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${API_URL}/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      return await response.json();
    } catch (e: any) {
      return { success: false, message: e.message || 'Failed to resend OTP' };
    }
  },

  /**
   * Verify Session / Get Admin Profile from Token
   * Zero-disruption: Transient errors will NEVER kick the user out
   */
  async getProfile(): Promise<AdminUser | null> {
    const token = this.getToken();
    if (!token) return null;

    try {
      const response = await fetch(`${API_URL}/me`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        // ONLY clear session if server explicitly rejects token with 401 or 403 Forbidden Role
        if (response.status === 401 || response.status === 403) {
          this.logout();
          return null;
        }
        // Retain existing session on any transient server hiccup (500, 502, 503, 429)
        const cached = this.getCurrentUser();
        return cached && isAdminRole(cached.role) ? cached : null;
      }

      const data = await response.json();
      if (data.success && data.admin) {
        if (!isAdminRole(data.admin.role)) {
          this.logout();
          return null;
        }
        sessionStorage.setItem('friendly_salary_admin_user', JSON.stringify(data.admin));
        localStorage.setItem('friendly_salary_admin_user', JSON.stringify(data.admin));
        return data.admin;
      }
      const cached = this.getCurrentUser();
      return cached && isAdminRole(cached.role) ? cached : null;
    } catch {
      return this.getCurrentUser();
    }
  },

  /**
   * Clear session on logout
   */
  logout() {
    sessionStorage.removeItem('friendly_salary_admin_token');
    sessionStorage.removeItem('friendly_salary_admin_user');
    sessionStorage.removeItem('token');
    localStorage.removeItem('friendly_salary_admin_token');
    localStorage.removeItem('friendly_salary_admin_user');
    localStorage.removeItem('token');
    sessionStorage.clear();
  },

  /**
   * Get stored JWT Token (prioritizes active tab session)
   */
  getToken(): string | null {
    return getStoredToken();
  },

  /**
   * Get cached Admin User from sessionStorage or localStorage
   */
  getCurrentUser(): AdminUser | null {
    const userStr =
      sessionStorage.getItem('friendly_salary_admin_user') ||
      localStorage.getItem('friendly_salary_admin_user') ||
      sessionStorage.getItem('admin_user') ||
      localStorage.getItem('admin_user');
    if (!userStr) return null;
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  },

  /**
   * Change Admin Password
   */
  async changePassword(currentPassword?: string, newPassword?: string): Promise<{ success: boolean; message: string }> {
    const token = this.getToken();
    try {
      const response = await fetch(`${API_URL}/change-password`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      return data;
    } catch (e: any) {
      return { success: false, message: e.message || 'Error updating password' };
    }
  },

  /**
   * Update Admin Profile
   */
  async updateProfile(payload: { name?: string; username?: string; phone?: string }): Promise<{ success: boolean; message: string; admin?: AdminUser }> {
    const token = this.getToken();
    try {
      const response = await fetch(`${API_URL}/profile`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (data.success && data.admin) {
        sessionStorage.setItem('friendly_salary_admin_user', JSON.stringify(data.admin));
        localStorage.setItem('friendly_salary_admin_user', JSON.stringify(data.admin));
      }
      return data;
    } catch (e: any) {
      return { success: false, message: e.message || 'Error updating profile' };
    }
  },

  /**
   * Check if Admin is authenticated with a valid Admin role
   */
  isAuthenticated(): boolean {
    const token = this.getToken();
    const user = this.getCurrentUser();
    if (!token) return false;
    if (user && !isAdminRole(user.role)) {
      this.logout();
      return false;
    }
    return true;
  }
};

export default authService;
