import { API_AUTH_URL, fetchWithAuth } from './apiConfig';
const API_URL = API_AUTH_URL;

export interface BranchInfo {
  id: number;
  name: string;
  code: string;
  city?: string;
  state?: string;
  lead_percentage?: number;
  target_percentage?: number;
  auto_distribution_enabled?: boolean;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  username: string;
  phone?: string | null;
  role: string;
  status: string;
  branch_id?: number | null;
  branch_name?: string | null;
  branch_code?: string | null;
  branch?: BranchInfo | null;
  last_login?: string;
  created_at?: string;
}

export type ManagerUser = AdminUser;

export interface LoginResponse {
  success: boolean;
  message: string;
  token?: string;
  admin?: AdminUser;
  requires_otp?: boolean;
  status?: string;
  masked_email?: string;
}

export const authService = {
  /**
   * Manager / Branch Manager Login via Backend API (supports 2FA OTP)
   */
  async login(emailOrUsername: string, password: string, otp?: string): Promise<LoginResponse> {
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          email: emailOrUsername.trim(),
          username: emailOrUsername.trim(),
          identifier: emailOrUsername.trim(),
          password: password,
          otp: otp,
        }),
      });

      const data: LoginResponse = await response.json();

      if (response.ok && data.success && data.token) {
        localStorage.setItem('friendly_salary_manager_token', data.token);
        localStorage.setItem('token', data.token);
        
        if (data.admin) {
          localStorage.setItem('friendly_salary_manager_user', JSON.stringify(data.admin));
        }
      }

      return data;
    } catch (error: any) {
      console.error('[AuthService login error]:', error);
      return {
        success: false,
        message: error.message || 'Cannot connect to backend server. Please verify the API is running.',
      };
    }
  },

  /**
   * Resend 2FA OTP for Branch Manager
   */
  async resendOtp(emailOrUsername: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${API_URL}/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: emailOrUsername.trim(), email: emailOrUsername.trim() })
      });
      return await response.json();
    } catch (e: any) {
      return { success: false, message: e.message || 'Failed to resend OTP' };
    }
  },

  /**
   * Verify Session / Get Authenticated Manager Profile from Token
   */
  async getProfile(): Promise<ManagerUser | null> {
    const token = this.getToken();
    if (!token) return null;

    try {
      const response = await fetchWithAuth(`${API_URL}/me`, {
        method: 'GET'
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          this.logout();
        }
        return null;
      }

      const data = await response.json();
      if (data.success && data.admin) {
        localStorage.setItem('friendly_salary_manager_user', JSON.stringify(data.admin));
        return data.admin;
      }
      return null;
    } catch (e) {
      console.warn('[AuthService getProfile notice]:', e);
      return this.getCurrentUser();
    }
  },

  /**
   * Clear session on logout
   */
  logout() {
    localStorage.removeItem('friendly_salary_manager_token');
    localStorage.removeItem('token');
    localStorage.removeItem('friendly_salary_manager_user');
  },

  /**
   * Get stored JWT Token
   */
  getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('friendly_salary_manager_token') || 
           localStorage.getItem('token');
  },

  /**
   * Get cached Manager User from localStorage
   */
  getCurrentUser(): ManagerUser | null {
    if (typeof window === 'undefined') return null;
    const userStr = localStorage.getItem('friendly_salary_manager_user');
    if (userStr) {
      try {
        return JSON.parse(userStr);
      } catch {
        return null;
      }
    }
    return null;
  },

  /**
   * Check if Manager has active token session
   */
  isAuthenticated(): boolean {
    const token = this.getToken();
    const user = this.getCurrentUser();
    return Boolean(token && user);
  },

  /**
   * Change Manager Password
   */
  async changePassword(currentPassword?: string, newPassword?: string): Promise<{ success: boolean; message: string }> {
    const token = this.getToken();
    if (!token) return { success: false, message: 'Not authenticated' };

    try {
      const response = await fetchWithAuth(`${API_URL}/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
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
   * Update Manager Profile Details
   */
  async updateProfile(payload: { name?: string; username?: string; phone?: string }): Promise<{ success: boolean; message: string; admin?: ManagerUser }> {
    const token = this.getToken();
    if (!token) return { success: false, message: 'Not authenticated' };

    try {
      const response = await fetchWithAuth(`${API_URL}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (data.success && data.admin) {
        localStorage.setItem('friendly_salary_manager_user', JSON.stringify(data.admin));
      }
      return data;
    } catch (e: any) {
      return { success: false, message: e.message || 'Error updating profile' };
    }
  }
};

export default authService;
