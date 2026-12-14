import React, { useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import Header from './components/Header';
import { LeadsProvider } from './context/LeadsContext';
import { getAuthToken, clearAuthToken } from './services/api';

import DashboardPage from './pages/DashboardPage';
import AllLeadsPage from './pages/AllLeadsPage';
import PendingLeadsPage from './pages/PendingLeadsPage';
import ApplicationsPage from './pages/ApplicationsPage';
import ApprovedPage from './pages/ApprovedPage';
import ActiveLoansPage from './pages/ActiveLoansPage';
import ClosedLoansPage from './pages/ClosedLoansPage';
import RejectedPage from './pages/RejectedPage';
import HoldPage from './pages/HoldPage';
import AuthPage from './pages/AuthPage';
import LeadDetailPage from './pages/LeadDetailPage';

const routeToTabMap = {
  '/': 'dashboard',
  '/dashboard': 'dashboard',
  '/leads': 'leads',
  '/applications': 'applications',
  '/approved': 'approved',
  '/active-loans': 'active_loans',
  '/active_loans': 'active_loans',
  '/closed-loans': 'closed_loans',
  '/closed_loans': 'closed_loans',
  '/rejected': 'rejected',
  '/hold': 'hold'
};

const tabToRouteMap = {
  dashboard: '/dashboard',
  leads: '/leads',
  applications: '/applications',
  approved: '/approved',
  active_loans: '/active-loans',
  closed_loans: '/closed-loans',
  rejected: '/rejected',
  hold: '/hold'
};

function CustomerPublicRedirect() {
  const location = useLocation();

  useEffect(() => {
    const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const envUrl = String(import.meta.env.VITE_BACKEND_URL || '').trim();
    const usableEnvUrl = !isLocal && /localhost|127\.0\.0\.1/i.test(envUrl) ? '' : envUrl;
    const backendBase = (usableEnvUrl || (isLocal ? 'http://localhost:5001' : 'https://instant-mudra-4.onrender.com')).replace(/\/+$/, '');
    let path = location.pathname;
    if (path.startsWith('/sanction/')) {
      path = path.replace('/sanction/', '/');
    }
    const targetUrl = `${backendBase}${path.startsWith('/') ? '' : '/'}${path}${location.search}`;
    if (backendBase) {
      window.location.replace(targetUrl);
    }
  }, [location]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center p-8 bg-white rounded-2xl shadow-lg border border-slate-200 max-w-sm mx-4">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600 mx-auto mb-4"></div>
        <h3 className="text-base font-bold text-slate-800 mb-1">Instant Mudra</h3>
        <p className="text-xs text-slate-500">Redirecting to secure verification page...</p>
      </div>
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const isPublicCustomerRoute =
    location.pathname.startsWith('/video-kyc') ||
    location.pathname.startsWith('/vkyc') ||
    location.pathname.startsWith('/loan-action') ||
    location.pathname.startsWith('/sanction-letter') ||
    location.pathname.startsWith('/sanction/accept') ||
    location.pathname.startsWith('/sanction/review');

  const isAuthPage = location.pathname === '/login' || location.pathname === '/auth';
  const isDetailPage = location.pathname.startsWith('/lead-detail');

  const sectionLabelRoute = routeToTabMap[location.pathname];
  useEffect(() => {
    if (sectionLabelRoute && typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('fs_last_section_route', location.pathname);
      } catch {}
    }
  }, [sectionLabelRoute, location.pathname]);

  const savedSectionRoute = typeof window !== 'undefined'
    ? (() => {
        try {
          return sessionStorage.getItem('fs_last_section_route') || '';
        } catch {
          return '';
        }
      })()
    : '';

  const currentTab =
    sectionLabelRoute ||
    (isDetailPage
      ? (location.state?.fromTab || routeToTabMap[location.state?.fromSection] || routeToTabMap[savedSectionRoute] || 'leads')
      : 'dashboard');

  const handleTabChange = (tabId) => {
    const route = tabToRouteMap[tabId] || '/dashboard';
    navigate(route);
  };

  useEffect(() => {
    if (isPublicCustomerRoute) return;
    const token = getAuthToken();
    if (!token && !isAuthPage) {
      navigate('/login');
    }
  }, [location.pathname, isAuthPage, isPublicCustomerRoute, navigate]);

  const handleReview = (lead) => {
    const targetId = lead?.lead_number || lead?.leadId || (lead?.id ? `LEAD-${lead.id}` : '');
    if (targetId) {
      const originPath = routeToTabMap[location.pathname] ? location.pathname : (savedSectionRoute || '/leads');
      try {
        sessionStorage.setItem('fs_last_section_route', originPath);
      } catch {}
      navigate(`/lead-detail/${targetId}`, {
        state: {
          fromSection: originPath,
          fromTab: routeToTabMap[originPath] || currentTab
        }
      });
    }
  };

  const handleLogout = () => {
    clearAuthToken();
    navigate('/login');
    window.location.reload();
  };

  const handleLoginSuccess = (user) => {
    navigate('/dashboard');
    window.location.reload();
  };

  return (
    <LeadsProvider>
      <div className="min-h-screen bg-[#f8faff] text-slate-900 flex flex-col">
        {/* Top Navbar (Hidden on Auth/Login page) */}
        {!isAuthPage && (
          <Header
            activeTab={currentTab}
            onTabChange={handleTabChange}
            onLogout={handleLogout}
          />
        )}

        {/* Main Pages Content via Routes */}
        <main className="flex-1 w-full">
          <Routes>
            <Route path="/login" element={<AuthPage onLoginSuccess={handleLoginSuccess} />} />
            <Route path="/auth" element={<AuthPage onLoginSuccess={handleLoginSuccess} />} />

            <Route path="/" element={<DashboardPage onReview={handleReview} />} />
            <Route path="/dashboard" element={<DashboardPage onReview={handleReview} />} />
            <Route path="/all-leads" element={<Navigate to="/dashboard" replace />} />
            <Route path="/all_leads" element={<Navigate to="/dashboard" replace />} />
            <Route path="/leads" element={<PendingLeadsPage onReview={handleReview} />} />
            <Route path="/applications" element={<ApplicationsPage onReview={handleReview} />} />
            <Route path="/approved" element={<ApprovedPage onReview={handleReview} />} />
            <Route path="/active-loans" element={<ActiveLoansPage onReview={handleReview} />} />
            <Route path="/active_loans" element={<ActiveLoansPage onReview={handleReview} />} />
            <Route path="/closed-loans" element={<ClosedLoansPage onReview={handleReview} />} />
            <Route path="/closed_loans" element={<ClosedLoansPage onReview={handleReview} />} />
            <Route path="/rejected" element={<RejectedPage onReview={handleReview} />} />
            <Route path="/hold" element={<HoldPage onReview={handleReview} />} />

            {/* Full Lead Review / Detail View */}
            <Route path="/lead-detail/:leadId" element={<LeadDetailPage />} />
            <Route path="/lead-detail" element={<LeadDetailPage />} />

            {/* Public Customer Verification & Acceptance Redirect Routes */}
            <Route path="/video-kyc/:token" element={<CustomerPublicRedirect />} />
            <Route path="/vkyc/:token" element={<CustomerPublicRedirect />} />
            <Route path="/video-kyc/token/:token" element={<CustomerPublicRedirect />} />
            <Route path="/loan-action/approve/:token" element={<CustomerPublicRedirect />} />
            <Route path="/loan-action/reject/:token" element={<CustomerPublicRedirect />} />
            <Route path="/loan-action/agreement/:token" element={<CustomerPublicRedirect />} />
            <Route path="/loan-action/:action/:token" element={<CustomerPublicRedirect />} />
            <Route path="/sanction/accept/:token" element={<CustomerPublicRedirect />} />
            <Route path="/sanction/review/:token" element={<CustomerPublicRedirect />} />
            <Route path="/sanction-letter/accept/:token" element={<CustomerPublicRedirect />} />
            <Route path="/sanction-letter/review/:token" element={<CustomerPublicRedirect />} />

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </LeadsProvider>
  );
}
