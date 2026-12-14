import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import Login from './Login';
import LoanDashboard from './loan-dashboard';
import Repay from './Repay';
import AuthHeader from './components/AuthHeader';

import Apply from './Apply';

const Layout = ({ children, currentRoute }) => {
  const [isAuth, setIsAuth] = useState(false);

  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const ref = urlParams.get('payday') || urlParams.get('ref') || urlParams.get('referralCode') || urlParams.get('dsa') || urlParams.get('source_reference');
      if (ref) {
        const clean = ref.trim();
        localStorage.setItem('Friendly Salary_referral_code', clean);
        sessionStorage.setItem('Friendly Salary_referral_code', clean);
      }
    } catch (_) {}

    const checkAuth = () => {
      const token = localStorage.getItem('appToken') || localStorage.getItem('token');
      const userId = localStorage.getItem('appUserId') || localStorage.getItem('userId');
      setIsAuth(Boolean(token && userId));
    };
    checkAuth();
    window.addEventListener('storage', checkAuth);
    return () => window.removeEventListener('storage', checkAuth);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('appToken');
    localStorage.removeItem('appUserId');
    localStorage.removeItem('userId');
    localStorage.removeItem('token');
    window.location.href = '/login';
  };

  const isAuthPage = currentRoute === '/login' || currentRoute === '/apply' || currentRoute === '/signup' || currentRoute === '/register' || (typeof currentRoute === 'string' && currentRoute.startsWith('/apply'));

  return (
    <div className="flex min-h-screen flex-col font-sans bg-background text-foreground">
      <AuthHeader isAuth={isAuth} onLogout={handleLogout} />

      <main className="flex-1 pb-16 sm:pb-0 bg-background w-full">
        {children}
      </main>

      {/* Hide footer on login and apply/signup pages as requested */}
      {!isAuthPage && (
        <footer className="mt-16 overflow-hidden bg-[#042f2e] text-white z-10 relative">
          <div className="mx-auto max-w-6xl px-5 py-12 sm:py-14">
            <div className="grid gap-12 md:grid-cols-[0.7fr_1.8fr] lg:grid-cols-[0.72fr_2fr] lg:gap-20">
              <div className="text-sm md:pt-1 text-center md:text-left flex flex-col items-center md:items-start">
                <a href="/" className="inline-flex items-center bg-white px-3.5 py-1.5 rounded-xl shadow-md hover:opacity-95 transition-opacity">
                  <img src="/assets/friendly-salary-logo.png?v=20261116" width="200" height="53" alt="Friendly Salary" className="h-10 sm:h-11 w-auto object-contain" />
                </a>
                <p className="mt-4 text-xs font-semibold text-slate-300">© {new Date().getFullYear()} Friendly Salary. All rights reserved.</p>
                <p className="mt-2 text-xs leading-relaxed text-slate-400 max-w-xs text-center md:text-left">
                  RBI-registered NBFC partners<br />
                  Short term personal loans from ₹10,000 to ₹2,00,000, repayable in up to 45 days.
                </p>
              </div>

              <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-y-6 gap-x-6 text-left items-start mx-auto md:mx-0 w-full">
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs font-bold text-white/50 uppercase tracking-wider mb-1">Company</p>
                  <a href="/" className="text-sm text-slate-300 hover:text-white transition-colors">Home</a>
                  <a href="/about" className="text-sm text-slate-300 hover:text-white transition-colors">About Us</a>
                  <a href="/loans" className="text-sm text-slate-300 hover:text-white transition-colors">Our Services</a>
                  <a href="/repay" className="text-sm text-slate-300 hover:text-white transition-colors">Repay Loan</a>
                  <a href="/blog" className="text-sm text-slate-300 hover:text-white transition-colors">Blog</a>
                </div>
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs font-bold text-white/50 uppercase tracking-wider mb-1">Explore</p>
                  <a href="/calculator" className="text-sm text-slate-300 hover:text-white transition-colors">Loan Calculator</a>
                  <a href="/rates-terms" className="text-sm text-slate-300 hover:text-white transition-colors">Rates & Terms</a>
                  <a href="/coverage" className="text-sm text-slate-300 hover:text-white transition-colors">India Coverage</a>
                  <a href="/faq" className="text-sm text-slate-300 hover:text-white transition-colors">FAQs</a>
                </div>
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs font-bold text-white/50 uppercase tracking-wider mb-1">Legal</p>
                  <a href="/privacy" className="text-sm text-slate-300 hover:text-white transition-colors">Privacy Policy</a>
                  <a href="/terms" className="text-sm text-slate-300 hover:text-white transition-colors">Terms & Conditions</a>
                  <a href="/fair-practice-code" className="text-sm text-slate-300 hover:text-white transition-colors">Fair Practice Code</a>
                  <a href="/responsible-lending" className="text-sm text-slate-300 hover:text-white transition-colors">Responsible Lending</a>
                </div>
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs font-bold text-white/50 uppercase tracking-wider mb-1">Support</p>
                  <a href="/contact" className="text-sm text-slate-300 hover:text-white transition-colors">Contact Us</a>
                  <a href="/grievance-redressal" className="text-sm text-slate-300 hover:text-white transition-colors">Grievance Redressal</a>
                  <a href="/refund-policy" className="text-sm text-slate-300 hover:text-white transition-colors">Refund Policy</a>
                  <a href="/disclaimer" className="text-sm text-slate-300 hover:text-white transition-colors">Disclaimer</a>
                </div>
              </nav>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};

const App = () => {
  const [currentRoute, setCurrentRoute] = useState(typeof window !== 'undefined' ? window.location.pathname : '/login');

  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  let Content = null;
  if (currentRoute === '/login' || currentRoute === '/signin') {
    Content = <Login />;
  } else if (currentRoute === '/apply' || currentRoute === '/signup' || currentRoute === '/register' || currentRoute.startsWith('/apply')) {
    Content = <Apply />;
  } else if (currentRoute === '/loan-dashboard') {
    Content = <LoanDashboard />;
  } else if (currentRoute === '/repay') {
    Content = <Repay />;
  } else {
    Content = (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-slate-900">404</h1>
          <p className="text-slate-500 mt-2">Page Not Found</p>
        </div>
      </div>
    );
  }

  return <Layout currentRoute={currentRoute}>{Content}</Layout>;
};

const rootElement = document.getElementById('user-portal-root');
if (rootElement) {
  const root = createRoot(rootElement);
  root.render(<App />);
}
