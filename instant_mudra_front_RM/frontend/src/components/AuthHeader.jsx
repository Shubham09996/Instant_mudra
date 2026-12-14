import React, { useState, useEffect } from 'react';
import { 
  Menu, 
  X, 
  LayoutDashboard, 
  LogOut, 
  IndianRupee, 
  BriefcaseBusiness, 
  ChevronRight, 
  Zap, 
  ShoppingBag, 
  Calculator, 
  HelpCircle, 
  RotateCcw, 
  Users, 
  ArrowRight,
  Headphones,
  CheckCircle2
} from 'lucide-react';

export default function AuthHeader({ isAuth: propIsAuth, onLogout: propOnLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [internalAuth, setInternalAuth] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');

  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('appToken') || localStorage.getItem('token');
      const userId = localStorage.getItem('appUserId') || localStorage.getItem('userId');
      const name = localStorage.getItem('userName') || localStorage.getItem('borrowerName') || '';
      setInternalAuth(Boolean(token && userId));
      if (name) setBorrowerName(name);
    };
    checkAuth();
    window.addEventListener('storage', checkAuth);
    return () => window.removeEventListener('storage', checkAuth);
  }, []);

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  const isDashboard = pathname === '/loan-dashboard' || pathname === '/user-dashboard';
  const isRepay = pathname === '/repay';
  const isLogin = pathname === '/login' || pathname === '/signin';

  // If user is on dashboard or repay, treat as authenticated
  const isAuth = propIsAuth !== undefined ? propIsAuth : (internalAuth || isDashboard);

  const handleLogout = () => {
    if (propOnLogout) {
      propOnLogout();
      return;
    }
    localStorage.removeItem('appToken');
    localStorage.removeItem('appUserId');
    localStorage.removeItem('userId');
    localStorage.removeItem('token');
    localStorage.removeItem('userName');
    localStorage.removeItem('borrowerName');
    window.location.href = '/login';
  };

  const closeMenuSmoothly = () => {
    setIsClosing(true);
    setTimeout(() => {
      setMenuOpen(false);
      setIsClosing(false);
    }, 280);
  };

  const openMenuSmoothly = () => {
    setIsClosing(false);
    setMenuOpen(true);
  };

  // Prevent background scroll when mobile bottom sheet is open
  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const getApplyHref = () => {
    try {
      const p = new URLSearchParams(window.location.search);
      const cookieMatch = typeof document !== 'undefined' && document.cookie && document.cookie.match(/(?:^|; )Friendly Salary_ref=([^;]*)/);
      const cookieRef = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
      const ref = p.get('ref') || p.get('payday') || (typeof localStorage !== 'undefined' && localStorage.getItem('Friendly Salary_referral_code')) || cookieRef;
      if (ref) {
        return `/apply?ref=${encodeURIComponent(ref.trim())}`;
      }
    } catch (_) {}
    return '/apply';
  };

  // Dynamic Navigation Items
  const guestNavItems = [
    { label: 'Home', href: '/' },
    { label: 'About Us', href: '/about' },
    { label: 'Calculator', href: '/calculator' },
    { label: 'Rates & Terms', href: '/rates-terms' },
    { label: 'FAQ', href: '/faq' },
    { label: 'Repay Loan', href: '/repay' },
    { label: 'Contact', href: '/contact' }
  ];

  const authNavItems = [
    { label: 'Dashboard', href: '/loan-dashboard', active: isDashboard },
    { label: 'Calculator', href: '/calculator', active: pathname === '/calculator' },
    { label: 'Support & FAQs', href: '/faq', active: pathname === '/faq' },
    { label: 'Contact', href: '/contact', active: pathname === '/contact' }
  ];

  const currentNavItems = isAuth ? authNavItems : guestNavItems;

  const guestMenuItems = [
    { title: 'How it works', href: '/loans', icon: <Zap className="w-4.5 h-4.5 text-[#0d9488]" /> },
    { title: 'Eligibility & Rates', href: '/rates-terms', icon: <ShoppingBag className="w-4.5 h-4.5 text-[#0d9488]" /> },
    { title: 'Loan Calculator', href: '/calculator', icon: <Calculator className="w-4.5 h-4.5 text-[#0d9488]" /> },
    { title: 'Repayment Portal', href: '/repay', icon: <RotateCcw className="w-4.5 h-4.5 text-emerald-600" /> },
    { title: 'FAQ & Support', href: '/faq', icon: <HelpCircle className="w-4.5 h-4.5 text-[#0d9488]" /> }
  ];

  const authMenuItems = [
    { title: 'My Loan Dashboard', href: '/loan-dashboard', icon: <LayoutDashboard className="w-4.5 h-4.5 text-[#0d9488]" /> },
    { title: 'Loan Calculator', href: '/calculator', icon: <Calculator className="w-4.5 h-4.5 text-[#0d9488]" /> },
    { title: 'Contact & Support', href: '/contact', icon: <Headphones className="w-4.5 h-4.5 text-[#0d9488]" /> },
    { title: 'Frequently Asked Questions', href: '/faq', icon: <HelpCircle className="w-4.5 h-4.5 text-[#0d9488]" /> }
  ];

  const currentMenuItems = isAuth ? authMenuItems : guestMenuItems;

  return (
    <>
      <header className="sticky top-0 z-40 w-full px-3 py-3 sm:px-6 sm:py-4 bg-[#f8fafc]/90 backdrop-blur-md transition-all">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2.5 shadow-[0_4px_20px_-10px_rgba(15,23,42,0.06)] border border-slate-200/60 sm:px-6">
          
          {/* Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <a href={isAuth ? "/loan-dashboard" : "/"} className="flex items-center gap-2 rounded-lg shrink-0 transition-opacity hover:opacity-90">
              <img 
                src="/assets/friendly-salary-logo.png?v=20261116" 
                width="200" 
                height="53" 
                alt="Friendly Salary" 
                className="h-10 sm:h-11 md:h-12 w-auto object-contain" 
              />
            </a>
            {isAuth && (
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-teal-50 text-[#115e59] border border-teal-200/70 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Customer Portal</span>
              </span>
            )}
          </div>
          
          {/* Primary Dynamic Navigation Links (Desktop) */}
          <nav className="hidden items-center gap-4 lg:gap-6 xl:flex 2xl:gap-7 text-sm font-bold flex-nowrap shrink">
            {currentNavItems.map((item) => (
              <a 
                key={item.label}
                href={item.href} 
                className={`transition-colors shrink-0 ${
                  item.active 
                    ? 'text-[#0d9488] font-black border-b-2 border-[#0d9488] pb-0.5' 
                    : 'text-slate-800 hover:text-[#0d9488]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
          
          {/* CTA & Actions Area (Desktop) */}
          <div className="flex items-center gap-2.5 lg:gap-3 shrink-0 flex-nowrap">
            
            {/* Desktop Navigation Action Buttons */}
            <div className="hidden xl:flex items-center gap-2.5 shrink-0 flex-nowrap">
              
              {isAuth ? (
                <>
                  {/* If on Repay page, show button back to Dashboard */}
                  {isRepay && (
                    <a 
                      href="/loan-dashboard" 
                      className="h-10 inline-flex items-center justify-center gap-2 rounded-full px-5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all bg-[#0d9488] hover:bg-[#0f766e] text-white shadow-md shadow-[#0d9488]/25"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>My Dashboard</span>
                    </a>
                  )}

                  {/* Sign Out Button */}
                  <button
                    onClick={handleLogout}
                    className="h-10 inline-flex items-center justify-center gap-2 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 px-5 text-xs sm:text-sm font-bold text-rose-700 whitespace-nowrap shrink-0 transition-all cursor-pointer shadow-xs active:scale-95"
                    title="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </>
              ) : (
                <>
                  <a 
                    href="/login" 
                    className="nav-btn-signin"
                  >
                    Sign In
                  </a>
                  <a 
                    href={getApplyHref()} 
                    className="nav-btn-apply"
                  >
                    Apply Now
                  </a>
                  <a 
                    href="/repay" 
                    className="nav-btn-repay"
                  >
                    Repay
                  </a>
                </>
              )}
            </div>
            
            {/* Mobile Menu Toggle Button */}
            <button 
              onClick={() => (menuOpen ? closeMenuSmoothly() : openMenuSmoothly())} 
              className="xl:hidden flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 transition-all cursor-pointer shrink-0"
              aria-label="Toggle Navigation Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Sheet Modal */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex flex-col justify-end overflow-hidden">
          
          {/* Backdrop Overlay */}
          <div 
            className={`fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-300 ease-out ${
              isClosing ? 'opacity-0' : 'opacity-100'
            }`}
            onClick={closeMenuSmoothly}
          />

          {/* Bottom Sheet Modal Container */}
          <div 
            className={`relative w-full max-w-lg mx-auto bg-white rounded-t-[28px] shadow-2xl z-50 flex flex-col max-h-[86vh] max-h-[86dvh] overflow-hidden transform transition-transform duration-300 ease-out ${
              isClosing ? 'translate-y-full' : 'translate-y-0'
            }`}
            style={{
              transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
              animation: !isClosing ? 'slideUpDrawer 0.32s cubic-bezier(0.16, 1, 0.3, 1) forwards' : 'none'
            }}
          >
            <style>{`
              @keyframes slideUpDrawer {
                0% { transform: translateY(100%); }
                100% { transform: translateY(0); }
              }
            `}</style>
            
            {/* Top Drag Handle & Close Header */}
            <div className="px-5 pt-3.5 pb-2 shrink-0 border-b border-slate-100/80">
              <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-2 shrink-0" />
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                  {isAuth ? 'Customer Menu' : 'Friendly Salary Menu'}
                </span>
                <button
                  onClick={closeMenuSmoothly}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Menu Rows List (Scrollable if needed) */}
            <div className="px-4 py-2 space-y-2 flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {currentMenuItems.map((item, idx) => (
                <a
                  key={idx}
                  href={item.href}
                  onClick={closeMenuSmoothly}
                  className="w-full rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50/80 px-3.5 py-2.5 flex items-center justify-between transition-all active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-slate-50 flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <span className="font-extrabold text-slate-900 text-xs sm:text-sm">
                      {item.title}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>

            {/* Dual Action Buttons (Always Pinned at Bottom on All Phones) */}
            <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0 border-t border-slate-100 bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.04)]">
              {isAuth ? (
                <button
                  onClick={() => {
                    closeMenuSmoothly();
                    handleLogout();
                  }}
                  className="w-full h-11 rounded-full font-bold text-sm border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <div className="flex items-center gap-2.5">
                  {/* Sign In Button */}
                  <a
                    href="/login"
                    onClick={closeMenuSmoothly}
                    className="flex-1 h-11 rounded-full font-extrabold text-xs sm:text-sm text-white flex items-center justify-center shadow-md shadow-navy-950/25 active:scale-[0.99] transition-all cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, #042f2e 0%, #0c163b 100%)' }}
                  >
                    Sign In
                  </a>
                  {/* Apply Now Button */}
                  <a
                    href={getApplyHref()}
                    onClick={closeMenuSmoothly}
                    className="flex-1 h-11 rounded-full font-extrabold text-xs sm:text-sm text-white flex items-center justify-center gap-1.5 shadow-md shadow-[#0d9488]/25 active:scale-[0.99] transition-all cursor-pointer"
                    style={{ background: 'linear-gradient(135deg, #0d9488 0%, #0f766e 100%)' }}
                  >
                    <span>Apply Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>

          </div>
        </div>
      )}
    </>
  );
}
