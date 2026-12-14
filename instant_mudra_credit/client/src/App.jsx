import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import OfficerSignIn from './components/OfficerSignIn';
import Dashboard from './components/Dashboard';
import CustomerUploadPortal from './components/CustomerUploadPortal';
import { Loader2 } from 'lucide-react';

function getUploadTokenFromUrl() {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const hashMatch = hash.match(/#\/upload\/([a-zA-Z0-9_-]+)/);
  if (hashMatch && hashMatch[1]) return hashMatch[1];
  const pathMatch = window.location.pathname.match(/\/upload\/([a-zA-Z0-9_-]+)/);
  if (pathMatch && pathMatch[1]) return pathMatch[1];
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || params.get('uploadToken') || params.get('customer_upload_token');
  // Avoid confusing staff JWT auth tokens with document upload tokens
  if (token && !(token.startsWith('eyJ') || token.split('.').length === 3)) {
    return token;
  }
  return null;
}

function MainApp() {
  const [uploadToken, setUploadToken] = useState(() => getUploadTokenFromUrl());
  const { user, isAuthenticated, loading, logout } = useAuth();

  useEffect(() => {
    const handleUrlChange = () => {
      setUploadToken(getUploadTokenFromUrl());
    };
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);

  // 1. If public customer document upload route is accessed, render Customer Upload Portal immediately
  if (uploadToken) {
    return (
      <CustomerUploadPortal
        token={uploadToken}
        onBackToPanel={() => {
          window.location.hash = '';
          setUploadToken(null);
        }}
      />
    );
  }

  // 2. Staff Session Verification
  if (loading) {
    return (
      <div className="min-h-screen bg-[#EDF7F5] flex flex-col items-center justify-center">
        <div className="w-16 h-16 rounded-2xl bg-white shadow-xl flex items-center justify-center mb-4 border border-teal-100">
          <Loader2 className="w-8 h-8 text-[#0D9488] animate-spin" />
        </div>
        <p className="text-xs font-bold text-slate-600">Verifying Credit Staff Session...</p>
      </div>
    );
  }

  // 3. Officer Authentication
  if (!isAuthenticated || !user) {
    return <OfficerSignIn />;
  }

  // 4. Authenticated Credit Officer Dashboard
  return <Dashboard user={user} onLogout={logout} />;
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
