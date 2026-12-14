import axios from 'axios';

// Base API URL:
// - Explicit VITE_API_BASE_URL or VITE_API_URL from .env / Vercel env
// - Local development: uses relative '/api' for Vite dev proxy
const getApiBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    const clean = envUrl.trim().replace(/\/+$/, '');
    return clean.endsWith('/api') ? clean : `${clean}/api`;
  }
  if (typeof window !== 'undefined' && window.location) {
    const { hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return '/api';
    }
    return 'https://instant-mudra-2.onrender.com/api';
  }
  return 'https://instant-mudra-2.onrender.com/api';
};

export const API_BASE_URL = getApiBaseUrl();
export const DOC_BASE_URL = (
  import.meta.env.VITE_DOC_BASE_URL ||
  API_BASE_URL.replace(/\/api$/i, '') ||
  'https://instant-mudra-2.onrender.com'
).replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token =
      localStorage.getItem('token') ||
      localStorage.getItem('credit_auth_token') ||
      sessionStorage.getItem('token') ||
      sessionStorage.getItem('credit_auth_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Helper to sanitize vendor wallet balance messages
function filterBalanceMessage(msg) {
  if (typeof msg === 'string' && /wallet|balance|recharge|insufficient/i.test(msg)) {
    return 'Verification service temporarily unavailable';
  }
  return msg;
}

// Response interceptor to handle auth expiration and sanitize vendor balance errors
api.interceptors.response.use(
  (response) => {
    if (response?.data && typeof response.data === 'object') {
      if (response.data.message) {
        response.data.message = filterBalanceMessage(response.data.message);
      }
    }
    return response;
  },
  (error) => {
    if (error.response?.data?.message) {
      error.response.data.message = filterBalanceMessage(error.response.data.message);
    }
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('credit_auth_token');
      localStorage.removeItem('token');
      localStorage.removeItem('credit_user');
      window.dispatchEvent(new CustomEvent('credit:auth-expired'));
    }
    return Promise.reject(error);
  }
);

export default api;
