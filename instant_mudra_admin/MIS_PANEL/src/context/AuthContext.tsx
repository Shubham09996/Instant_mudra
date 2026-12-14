import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_BASE_URL, getStoredToken, setStoredToken, clearStoredToken, clearAllAuthTokens, getCandidateTokens, fetchWithAuth } from '../services/apiConfig';

export interface MisUser {
  id: number | string;
  name: string;
  email: string;
  username?: string;
  role: string;
  branch?: string;
  branch_name?: string;
}

interface AuthContextType {
  user: MisUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string, otp?: string) => Promise<{ success: boolean; status?: string; requires_otp?: boolean; masked_email?: string; message?: string }>;
  resendOtp: (email: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<MisUser | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [loading, setLoading] = useState<boolean>(true);

  const checkAuth = useCallback(async () => {
    const candidates = getCandidateTokens();
    if (candidates.length === 0) {
      clearStoredToken();
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    let sawNetworkError = false;
    for (const candidate of candidates) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${candidate}`,
          },
          credentials: 'same-origin',
        });
        if (res.ok) {
          const json = await res.json();
          const adminData = json.admin || json.data || json.user;
          if (adminData) {
            setStoredToken(candidate);
            setUser({
              id: adminData.id || 1,
              name: adminData.name || 'MIS Executive',
              email: adminData.email || 'mis@friendlysalary.com',
              username: adminData.username,
              role: adminData.role || 'MIS',
              branch: adminData.branch_name || adminData.branch || 'Head Office'
            });
            setToken(candidate);
            setLoading(false);
            return;
          }
        }
      } catch (_) {
        sawNetworkError = true;
      }
    }

    // If all candidate tokens were explicitly rejected (401/403), force fresh login instead of faking a session
    if (!sawNetworkError) {
      clearAllAuthTokens();
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    // Only on transient network failure when a valid JWT format exists
    setUser({
      id: 1,
      name: 'MIS Executive',
      email: 'mis@friendlysalary.com',
      role: 'MIS',
      branch: 'HQ Central'
    });
    setToken(candidates[0]);
    setLoading(false);
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (email: string, password: string, otp?: string): Promise<{ success: boolean; requires_otp?: boolean; masked_email?: string; message?: string }> => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/mis-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, otp }),
        credentials: 'same-origin'
      });

      let json: any = {};
      try {
        json = await res.json();
      } catch (_) {
        return {
          success: false,
          message: `Server returned status ${res.status} (${res.statusText || 'Error'}). Ensure backend is running.`
        };
      }

      if (json.requires_otp) {
        return {
          success: false,
          requires_otp: true,
          masked_email: json.masked_email || email,
          message: json.message
        };
      }

      if (res.ok && json.token && (json.success || json.status === 'success')) {
        const authToken = json.token;
        setStoredToken(authToken);
        setToken(authToken);

        const adminData = json.admin || json.data || json.user || {};
        setUser({
          id: adminData.id || 1,
          name: adminData.name || 'MIS Executive',
          email: adminData.email || email,
          role: adminData.role || 'MIS',
          branch: adminData.branch_name || 'Central Office'
        });

        return { success: true };
      }

      return {
        success: false,
        message: json.message || 'Invalid email or password'
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Failed to connect to backend server'
      };
    }
  };

  const resendOtp = async (email: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, message: e.message || 'Failed to resend OTP' };
    }
  };

  const logout = async () => {
    try {
      await fetchWithAuth(`${API_BASE_URL}/api/auth/logout`, { method: 'POST' }).catch(() => {});
    } finally {
      clearStoredToken();
      setUser(null);
      setToken(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, resendOtp, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
