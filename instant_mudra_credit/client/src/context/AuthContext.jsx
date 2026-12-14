import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('credit_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || localStorage.getItem('credit_auth_token') || null);
  const [loading, setLoading] = useState(true);

  // Verify current session with backend
  useEffect(() => {
    const verifySession = async () => {
      const savedToken = localStorage.getItem('token') || localStorage.getItem('credit_auth_token');
      if (!savedToken) {
        setUser(null);
        setToken(null);
        setLoading(false);
        return;
      }

      try {
        const res = await api.get('/auth/me');
        if (res.data?.success && res.data?.user) {
          setUser(res.data.user);
          localStorage.setItem('credit_user', JSON.stringify(res.data.user));
        } else {
          throw new Error('Session invalid');
        }
      } catch (err) {
        console.warn('Session verification failed, requiring officer login:', err.message);
        setUser(null);
        setToken(null);
        localStorage.removeItem('token');
        localStorage.removeItem('credit_auth_token');
        localStorage.removeItem('credit_user');
      } finally {
        setLoading(false);
      }
    };

    verifySession();

    const handleAuthExpired = () => {
      setUser(null);
      setToken(null);
      localStorage.removeItem('token');
      localStorage.removeItem('credit_auth_token');
      localStorage.removeItem('credit_user');
    };

    window.addEventListener('credit:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('credit:auth-expired', handleAuthExpired);
  }, []);

  const login = async (email, password, keepActive = true) => {
    try {
      const res = await api.post('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });

      if (res.data && res.data.success) {
        const receivedToken = res.data.token;
        const receivedUser = res.data.user;

        setToken(receivedToken);
        setUser(receivedUser);

        if (keepActive) {
          localStorage.setItem('token', receivedToken);
          localStorage.setItem('credit_auth_token', receivedToken);
          localStorage.setItem('credit_user', JSON.stringify(receivedUser));
        } else {
          sessionStorage.setItem('token', receivedToken);
          sessionStorage.setItem('credit_auth_token', receivedToken);
          sessionStorage.setItem('credit_user', JSON.stringify(receivedUser));
        }

        return { success: true, user: receivedUser };
      } else {
        return {
          success: false,
          message: res.data?.message || 'Login failed. Please check your staff credentials.',
        };
      }
    } catch (err) {
      const message =
        err.response?.data?.message ||
        (err.response?.status === 401
          ? 'Invalid staff email or password.'
          : err.response?.status === 403
          ? 'Access denied: Your account is not authorized for the Credit Underwriting Panel.'
          : 'Failed to connect to authentication server.');
      return { success: false, message };
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {}
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('credit_auth_token');
    localStorage.removeItem('credit_user');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('credit_auth_token');
    sessionStorage.removeItem('credit_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
