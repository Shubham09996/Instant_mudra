import React, { useState, useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate
} from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient
} from '@tanstack/react-query';
import {
  ShieldCheck,
  Lock,
  Mail,
  CheckCircle2,
  AlertCircle,
  X,
  Eye,
  EyeOff,
  Building2,
  Sparkles
} from 'lucide-react';
import { tlApi, isTokenValid } from './services/tlApi';
import { TlSidebar } from './components/tl/TlSidebar';
import { TlNavbar, TlTab } from './components/tl/TlNavbar';
import logoDark from './assets/friendlysalary-logo-darktext.png';
import { DateRange } from './components/tl/DateRangePicker';

import { TlDashboardPage } from './pages/tl/TlDashboardPage';
import { TelecallerMatrixPage } from './pages/tl/TelecallerMatrixPage';
import { LeadReassignmentPage } from './pages/tl/LeadReassignmentPage';
import { OnboardingPendingPage } from './pages/tl/OnboardingPendingPage';
import { CreditUnderwritingPage } from './pages/tl/CreditUnderwritingPage';
import { CreditSanctionsPage } from './pages/tl/CreditSanctionsPage';
import { DisbursalSettlementPage } from './pages/tl/DisbursalSettlementPage';
import { CollectionBucketsPage } from './pages/tl/CollectionBucketsPage';
import { AttendanceRegisterPage } from './pages/tl/AttendanceRegisterPage';
import { CallingDispositionPage } from './pages/tl/CallingDispositionPage';
import { TeamDirectoryPage } from './pages/tl/TeamDirectoryPage';
import { StaffAuditLogsPage } from './pages/tl/StaffAuditLogsPage';
import { PerformanceLeaderboardPage } from './pages/tl/PerformanceLeaderboardPage';
import { InactivityTrackerPage } from './pages/tl/InactivityTrackerPage';

import { FloorLeaderboardModal } from './components/tl/FloorLeaderboardModal';
import { InactivityWatchdogModal } from './components/tl/InactivityWatchdogModal';
import { AuditTrailModal } from './components/tl/AuditTrailModal';
import { BreakModal } from './components/breaks/BreakModal';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchIntervalInBackground: false,
      staleTime: 30000,
      gcTime: 300000,
      retry: 1
    }
  }
});

function TlPanelApp() {
  const qc = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  // Authentication State
  const [user, setUser] = useState<{
    id?: number;
    name: string;
    email: string;
    role: string;
    branch_id?: number | null;
    branch_name?: string | null;
    branch_code?: string | null;
  } | null>(() => {
    try {
      const token = localStorage.getItem('tl_token');
      const saved = localStorage.getItem('tl_user');
      if (token && isTokenValid(token) && saved) {
        return JSON.parse(saved);
      }
      return null;
    } catch {
      return null;
    }
  });

  const isCreditTL = Boolean(
    user?.role && (
      user.role.toUpperCase().includes('CREDIT') || 
      user.role.toUpperCase() === 'CREDIT_TEAM_LEADER' || 
      user.role.toUpperCase() === 'CREDIT_TL'
    )
  );

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [authStep, setAuthStep] = useState<'credentials' | 'otp'>('credentials');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    let t: any;
    if (resendTimer > 0) {
      t = setTimeout(() => setResendTimer(r => r - 1), 1000);
    }
    return () => clearTimeout(t);
  }, [resendTimer]);

  // Layout UI State
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [leaderboardModalOpen, setLeaderboardModalOpen] = useState(false);
  const [watchdogModalOpen, setWatchdogModalOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [breakModalOpen, setBreakModalOpen] = useState(false);

  // Staff Break System State
  const [activeBreak, setActiveBreak] = useState<any>(null);
  const [breakTimerString, setBreakTimerString] = useState('00:00');

  useEffect(() => {
    if (!user) return;
    let isMounted = true;
    const checkBreakStatus = async () => {
      try {
        const res = await tlApi.getBreakStatus();
        if (isMounted && (res?.status === 'success' || res?.success)) {
          if (res.onBreak && res.currentBreak) {
            setActiveBreak(res.currentBreak);
          } else {
            setActiveBreak(null);
          }
        }
      } catch {
        // quiet catch
      }
    };
    checkBreakStatus();
    const interval = setInterval(checkBreakStatus, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [user]);

  useEffect(() => {
    let t: any = null;
    if (activeBreak?.start_time) {
      const startMs = new Date(activeBreak.start_time).getTime();
      const updateBannerTimer = () => {
        const totalSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        const hrs = Math.floor(totalSec / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        if (hrs > 0) {
          setBreakTimerString(
            `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
          );
        } else {
          setBreakTimerString(
            `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
          );
        }
      };
      updateBannerTimer();
      t = setInterval(updateBannerTimer, 1000);
    } else {
      setBreakTimerString('00:00');
    }
    return () => {
      if (t) clearInterval(t);
    };
  }, [activeBreak]);

  const handleEndBreakDirect = async () => {
    try {
      const res = await tlApi.endBreak();
      if (res?.status === 'success' || res?.success) {
        const durationMins = Math.ceil((res.data?.duration_seconds || 0) / 60);
        showToast(`Welcome back! Break ended (${durationMins} mins recorded).`, 'success');
        setActiveBreak(null);
        qc.invalidateQueries({ queryKey: ['tl-overview'] });
        qc.invalidateQueries({ queryKey: ['tl-staff'] });
        qc.invalidateQueries({ queryKey: ['tl-attendance'] });
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to end break', 'error');
    }
  };

  // Toast System
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  // Real-Time SSE Status
  const [sseConnected, setSseConnected] = useState(true);

  // Global Period / Date Range state
  const [globalDateRange, setGlobalDateRange] = useState<DateRange>({
    label: 'All Time (Total)',
    startDate: '',
    endDate: ''
  });

  // Filter state for leads desk
  const [leadPage, setLeadPage] = useState(1);
  const [leadsFilter, setLeadsFilter] = useState<any>(() => {
    if (
      typeof window !== 'undefined' &&
      window.location.pathname.includes('/onboarding') &&
      !window.location.pathname.includes('onboarding-pending') &&
      !window.location.pathname.includes('onboarding_pending')
    ) {
      return { category: 'ONBOARDED', telecallerId: 'unassigned' };
    }
    return {};
  });

  // Filter state for onboarding pending desk
  const [onboardingPendingPage, setOnboardingPendingPage] = useState(1);
  const [onboardingPendingFilter, setOnboardingPendingFilter] = useState<any>({
    page: 1,
    limit: 25
  });

  const handleDateRangeChange = (range: DateRange) => {
    setGlobalDateRange(range);
    const isAllTime = range.label.toLowerCase().includes('all time') || (!range.startDate && !range.endDate);
    const start = isAllTime ? undefined : range.startDate;
    const end = isAllTime ? undefined : range.endDate;

    setLeadsFilter((prev: any) => ({
      ...prev,
      startDate: start,
      endDate: end
    }));
    setLeadPage(1);

    setOnboardingPendingFilter((prev: any) => ({
      ...prev,
      startDate: start,
      endDate: end
    }));
    setOnboardingPendingPage(1);
  };

  // Determine active tab from pathname
  const activeTab: TlTab = ((): TlTab => {
    const path = location.pathname.replace(/^\/|[\/?#].*$/g, '');
    const validTabs: TlTab[] = [
      'overview',
      'matrix',
      'telecallers',
      'leads',
      'onboarding',
      'onboarding_pending',
      'credit',
      'sanction',
      'accounts',
      'collections',
      'team',
      'history',
      'leaderboard',
      'inactivity'
    ];
    if (path === 'fcu') return 'credit';
    if (path === 'onboarding-pending' || path === 'onboarding_pending') return 'onboarding_pending';
    if (validTabs.includes(path as TlTab)) return path as TlTab;
    return 'overview';
  })();

  const isAuth = Boolean(user);

  // 1. Overview Query
  const { data: overview, isLoading: overviewLoading, refetch: refetchOverview } = useQuery({
    queryKey: ['tl-overview', globalDateRange.startDate, globalDateRange.endDate],
    queryFn: () => tlApi.getOverview(globalDateRange.startDate || undefined, globalDateRange.endDate || undefined),
    enabled: isAuth,
    refetchInterval: 30000
  });

  // 2. Staff Matrix Query
  const { data: staffList = [], isLoading: staffLoading, refetch: refetchStaff } = useQuery({
    queryKey: ['tl-staff-matrix'],
    queryFn: () => tlApi.getStaffMatrix(),
    enabled: isAuth,
    refetchInterval: 25000
  });

  // 3. Leads Query
  const { data: leadsData, isLoading: leadsLoading, refetch: refetchLeads } = useQuery({
    queryKey: ['tl-leads', leadsFilter, leadPage],
    queryFn: () => {
      return tlApi.getLeads({ ...leadsFilter, page: leadPage });
    },
    enabled: isAuth && (activeTab === 'leads' || activeTab === 'onboarding')
  });

  // 4. Caseload for reassignment target select
  const { data: caseload = [] } = useQuery({
    queryKey: ['tl-caseload'],
    queryFn: () => tlApi.getTelecallerCaseload({ forReassignment: true }),
    enabled: isAuth
  });

  // 5. Watchdog
  const { data: watchdogData, refetch: refetchWatchdog } = useQuery({
    queryKey: ['tl-watchdog'],
    queryFn: () => tlApi.getInactivityWatchdog(),
    enabled: isAuth,
    refetchInterval: 30000
  });

  // 6. Leaderboard
  const { data: leaderboardData } = useQuery({
    queryKey: ['tl-leaderboard'],
    queryFn: () => tlApi.getLeaderboard(),
    enabled: isAuth
  });

  // 7. Onboarding Pending Leads Query
  const {
    data: onboardingPendingData,
    isLoading: onboardingPendingLoading,
    refetch: refetchOnboardingPending
  } = useQuery({
    queryKey: ['tl-onboarding-pending', onboardingPendingFilter, onboardingPendingPage],
    queryFn: () =>
      tlApi.getOnboardingPendingLeads({
        ...onboardingPendingFilter,
        page: onboardingPendingPage
      }),
    enabled: isAuth && activeTab === 'onboarding_pending',
    refetchInterval: 30000
  });

  // 8. TL's Respective Telecallers Query (strictly for this TL)
  const { data: tlTelecallers = [], refetch: refetchTlTelecallers } = useQuery({
    queryKey: ['tl-my-telecallers'],
    queryFn: () => tlApi.getTlTelecallers(),
    enabled: isAuth,
    refetchInterval: 25000,
    staleTime: 5000
  });

  useEffect(() => {
    if (activeTab === 'onboarding_pending' && isAuth) {
      refetchTlTelecallers();
    }
  }, [activeTab, isAuth, refetchTlTelecallers]);

  // Real-time SSE listener
  useEffect(() => {
    if (!user) {
      setSseConnected(false);
      return;
    }

    let es: EventSource | null = null;
    let retryTimer: any = null;

    const connect = () => {
      try {
        es = new EventSource(tlApi.getStreamUrl());

        es.onopen = () => {
          setSseConnected(true);
        };

        es.addEventListener('LEAD_REASSIGNED', (evt: any) => {
          try {
            const data = JSON.parse(evt.data);
            showToast(`⚡ Live Reassignment: ${data.count} lead(s) transferred to ${data.targetTelecaller}!`, 'success');
            qc.invalidateQueries({ queryKey: ['tl-overview'] });
            qc.invalidateQueries({ queryKey: ['tl-staff-matrix'] });
            qc.invalidateQueries({ queryKey: ['tl-leads'] });
            qc.invalidateQueries({ queryKey: ['tl-caseload'] });
          } catch (_) {}
        });

        es.onerror = () => {
          setSseConnected(false);
          es?.close();
          retryTimer = setTimeout(connect, 6000);
        };
      } catch {
        setSseConnected(false);
      }
    };

    connect();

    return () => {
      if (es) es.close();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [user, qc]);

  const handleRefresh = () => {
    qc.invalidateQueries();
    showToast('Data refreshed successfully');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Please enter both your email address and password.');
      return;
    }
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await tlApi.login(loginEmail.trim(), loginPassword);
      if (res.status === 'otp_required' || res.requires_otp) {
        setAuthStep('otp');
        setMaskedEmail(res.masked_email || loginEmail);
        setResendTimer(45);
        showToast(res.message || '6-digit OTP code sent! Please check your email.', 'info');
        return;
      }

      if (res.token && res.user) {
        setUser(res.user);
        setLoginError('');
        qc.invalidateQueries();
        showToast(`Welcome back, ${res.user.name}!`);
      } else {
        setLoginError(res.message || 'Authentication failed. Please verify credentials.');
      }
    } catch (err: any) {
      setLoginError(err.response?.data?.message || err.message || 'Unable to log in. Please check credentials.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginOtp.trim() || loginOtp.trim().length < 4) {
      setLoginError('Please enter the 6-digit OTP code.');
      return;
    }
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await tlApi.login(loginEmail.trim(), loginPassword, loginOtp.trim());
      if (res.token && res.user) {
        setUser(res.user);
        setLoginError('');
        qc.invalidateQueries();
        showToast(`Welcome back, ${res.user.name}!`);
      } else {
        setLoginError(res.message || 'Invalid or expired OTP. Please try again.');
      }
    } catch (err: any) {
      setLoginError(err.response?.data?.message || err.message || 'Unable to verify OTP.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    setLoginError('');
    try {
      const res = await tlApi.resendOtp(loginEmail.trim());
      showToast(res.message || 'A fresh OTP code has been dispatched.', 'success');
      setResendTimer(45);
    } catch (err: any) {
      showToast(err.response?.data?.message || err.message || 'Failed to resend OTP.', 'error');
    }
  };

  const handleLogout = () => {
    tlApi.logout();
    setUser(null);
    qc.clear();
    showToast('You have been logged out.');
  };

  const handleNavigateTab = (tab: TlTab, filters?: any) => {
    const isAllTime =
      globalDateRange.label.toLowerCase().includes('all time') ||
      (!globalDateRange.startDate && !globalDateRange.endDate);
    const dateProps = !isAllTime && globalDateRange.startDate
      ? { startDate: globalDateRange.startDate, endDate: globalDateRange.endDate }
      : {};

    if (tab === 'onboarding') {
      setLeadsFilter({ category: 'ONBOARDED', telecallerId: 'unassigned', ...dateProps, ...filters });
      setLeadPage(1);
      navigate('/onboarding');
      return;
    }
    if (tab === 'onboarding_pending') {
      if (filters) {
        setOnboardingPendingFilter((prev: any) => ({ ...prev, ...filters }));
      }
      setOnboardingPendingPage(1);
      navigate('/onboarding-pending');
      return;
    }
    if (tab === 'leads') {
      if (filters) {
        const normalized = { ...filters };
        if (normalized.assigned_to && !normalized.telecallerId) {
          normalized.telecallerId = String(normalized.assigned_to);
        }
        setLeadsFilter({ ...dateProps, ...normalized });
      } else {
        setLeadsFilter({ ...dateProps });
      }
      setLeadPage(1);
      navigate('/leads');
      return;
    }
    if ((tab === 'sanction' || tab === 'accounts' || tab === 'collections') && isCreditTL) {
      navigate('/leads');
      return;
    }
    if (filters) {
      setLeadsFilter((prev: any) => ({ ...prev, ...filters }));
      setLeadPage(1);
    }
    navigate(`/${tab}`);
  };

  const handleReassign = async (leadUserIds: number[], targetStaffId: number, reason: string) => {
    try {
      const res = await tlApi.reassignLeads({
        leadIds: leadUserIds,
        targetStaffId,
        reason
      });
      showToast(res.message);
      qc.invalidateQueries({ queryKey: ['tl-leads'] });
      qc.invalidateQueries({ queryKey: ['tl-overview'] });
      qc.invalidateQueries({ queryKey: ['tl-staff-matrix'] });
      qc.invalidateQueries({ queryKey: ['tl-caseload'] });
    } catch (err: any) {
      showToast(err.response?.data?.message || err.message || 'Unable to transfer leads.', 'error');
      throw err;
    }
  };

  const handleAssignOnboardingLeads = async (
    leadIds: number[],
    targetTelecallerId: number,
    notes?: string
  ) => {
    try {
      const res = await tlApi.assignOnboardingPendingLeads({
        leadIds,
        targetTelecallerId,
        notes
      });
      showToast(res.message || 'Leads successfully assigned to telecaller!', 'success');
      qc.invalidateQueries({ queryKey: ['tl-onboarding-pending'] });
      qc.invalidateQueries({ queryKey: ['tl-overview'] });
      qc.invalidateQueries({ queryKey: ['tl-my-telecallers'] });
      qc.invalidateQueries({ queryKey: ['tl-leads'] });
      qc.invalidateQueries({ queryKey: ['tl-caseload'] });
    } catch (err: any) {
      showToast(err.response?.data?.message || err.message || 'Failed to assign leads', 'error');
      throw err;
    }
  };

  // If Not Authenticated -> Show Login Portal
  if (!user) {
    return (
      <div className="login-emerald-bg selection:bg-teal-500/30">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/90 p-8 shadow-2xl text-slate-800 relative overflow-hidden animate-fade-in z-10">
          {/* Top Brand Accent */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-teal-500 via-emerald-500 to-amber-400" />

          {/* Logo & Header */}
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <img
                src={logoDark}
                alt="Friendly Salary"
                className="h-10 w-auto object-contain drop-shadow"
              />
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Friendly <span className="text-amber-500">Salary</span>
            </h2>
            <p className="text-xs font-bold text-teal-700 uppercase tracking-wider mt-0.5">
              Team Leader Operations Desk
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Authorized Branch Supervision & Staff Governance Portal
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {authStep === 'credentials' ? (
            <form onSubmit={handleLoginSubmit} autoComplete="off" className="space-y-4">
              <div>
                <label className="text-xs text-slate-700 font-bold block mb-1.5">
                  Official Team Leader Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    autoComplete="off"
                    placeholder="Enter team leader email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-teal-500 focus:bg-white font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-700 font-bold block mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="••••••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-teal-500 focus:bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-teal-600 hover:bg-teal-500 text-white shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                {isLoggingIn ? 'Signing In...' : 'Sign In to TL Portal →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Password verified! A 6-digit OTP code has been dispatched to <strong>{maskedEmail || loginEmail}</strong>.
                </span>
              </div>

              <div>
                <label className="text-xs text-slate-700 font-bold block mb-1.5">
                  6-Digit OTP Code
                </label>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={6}
                    autoFocus
                    required
                    placeholder="• • • • • •"
                    value={loginOtp}
                    onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-slate-50 border border-teal-300 rounded-xl py-3 text-center tracking-[10px] text-lg font-mono font-black text-slate-900 focus:outline-none focus:border-teal-500 focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn || loginOtp.length < 4}
                className="w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                {isLoggingIn ? 'Verifying OTP...' : 'Verify OTP & Enter Desk →'}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthStep('credentials');
                    setLoginOtp('');
                    setLoginError('');
                  }}
                  className="text-slate-500 hover:text-slate-800 underline text-[11px] cursor-pointer"
                >
                  ← Back to Email & Password
                </button>

                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendTimer > 0}
                  className="text-teal-700 hover:text-teal-900 font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend Code'}
                </button>
              </div>
            </form>
          )}



          <div className="mt-3 text-center text-[11px] text-slate-400">
            Protected by Friendly Salary 12-Layer Role &amp; Branch Scoping Isolation Guard
          </div>
        </div>
      </div>
    );
  }

  // Authenticated TL Portal Layout
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8FAFC]">
      {/* Sidebar */}
      <TlSidebar
        activeTab={activeTab}
        onTabChange={(tab) => handleNavigateTab(tab)}
        user={user}
        onLogout={handleLogout}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        onOpenLeaderboard={() => setLeaderboardModalOpen(true)}
        onOpenWatchdog={() => setWatchdogModalOpen(true)}
        idleAlertCount={watchdogData?.idleStaffCount || 0}
        freshOnboardingCount={isCreditTL ? 0 : (overview?.pipeline?.freshOnboardingCount || (overview as any)?.freshOnboardingCount || 0)}
        pendingOnboardingCount={isCreditTL ? 0 : (overview?.pipeline?.onboardingPendingCount || (overview as any)?.onboardingPendingCount || onboardingPendingData?.summary?.totalPending || 0)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Sticky Live Break Notification Banner */}
        {activeBreak && (
          <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-amber-500 text-white px-4 py-2.5 shadow-md flex items-center justify-between z-30 shrink-0 text-xs sm:text-sm font-bold border-b border-amber-600/40">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
              </span>
              <span className="truncate">
                ☕ You are currently on <span className="underline decoration-white/70 font-black">{activeBreak.break_type || ''} Break</span> · Dialing &amp; active lead allocation are temporarily paused.
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-black/25 text-white font-mono text-xs font-black border border-white/20 shrink-0 shadow-inner">
                {breakTimerString}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-3">
              <button
                onClick={() => setBreakModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-black/20 hover:bg-black/30 text-white font-bold text-xs border border-white/30 transition cursor-pointer"
              >
                Break Ticket
              </button>
              <button
                onClick={handleEndBreakDirect}
                className="px-3.5 py-1 rounded-lg bg-white text-amber-900 hover:bg-amber-50 font-black text-xs shadow-xs transition active:scale-95 cursor-pointer"
              >
                End Break &amp; Resume Work
              </button>
            </div>
          </div>
        )}

        {/* Top Navbar */}
        <TlNavbar
          activeTab={activeTab}
          onTabChange={(tab) => handleNavigateTab(tab)}
          dateRange={globalDateRange}
          onDateRangeChange={handleDateRangeChange}
          onRefresh={handleRefresh}
          isFetching={overviewLoading || staffLoading || leadsLoading}
          onLogout={handleLogout}
          user={user}
          onOpenLeaderboard={() => setLeaderboardModalOpen(true)}
          onOpenWatchdog={() => setWatchdogModalOpen(true)}
          idleAlertCount={watchdogData?.idleStaffCount || 0}
          sseConnected={sseConnected}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          activeBreak={activeBreak}
          onOpenBreakModal={() => setBreakModalOpen(true)}
        />

        {/* Page Content Body */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 scrollbar-thin scrollbar-thumb-slate-300">
          <Routes>
            <Route
              path="/"
              element={
                <TlDashboardPage
                  overview={overview}
                  isLoading={overviewLoading}
                  onNavigateTab={handleNavigateTab}
                  onRefresh={handleRefresh}
                  onOpenLeaderboard={() => setLeaderboardModalOpen(true)}
                  onOpenWatchdog={() => setWatchdogModalOpen(true)}
                />
              }
            />
            <Route
              path="/overview"
              element={
                <TlDashboardPage
                  overview={overview}
                  isLoading={overviewLoading}
                  onNavigateTab={handleNavigateTab}
                  onRefresh={handleRefresh}
                  onOpenLeaderboard={() => setLeaderboardModalOpen(true)}
                  onOpenWatchdog={() => setWatchdogModalOpen(true)}
                />
              }
            />
            <Route
              path="/matrix"
              element={
                <TelecallerMatrixPage
                  staff={staffList}
                  isLoading={staffLoading}
                  onSelectTelecallerLeads={(id) => handleNavigateTab('leads', { assigned_to: id })}
                  onNavigateTab={handleNavigateTab}
                />
              }
            />
            <Route
              path="/telecallers"
              element={<AttendanceRegisterPage isCreditTL={isCreditTL} />}
            />
            <Route
              path="/disposition"
              element={<CallingDispositionPage onNavigateTab={handleNavigateTab} />}
            />
            <Route
              path="/leads"
              element={
                <LeadReassignmentPage
                  leads={leadsData?.leads || []}
                  totalCount={leadsData?.pagination?.total || 0}
                  page={leadPage}
                  totalPages={leadsData?.pagination?.totalPages || 1}
                  onPageChange={(p) => setLeadPage(p)}
                  telecallers={
                    caseload && caseload.length > 0
                      ? caseload.map((c: any) => ({
                          id: c.id,
                          name: c.role ? `${c.name} (${c.role})` : c.name,
                          email: c.email,
                          phone: c.phone || '',
                          totalAssigned: c.totalAssigned || 0,
                          activeLeadsCount: c.activeLeadsCount || c.totalAssigned || 0,
                          activeNow: Boolean(c.activeNow || c.isOnline || c.liveStatus === 'ONLINE'),
                          isOnline: Boolean(c.isOnline || c.liveStatus === 'ONLINE'),
                          liveStatus: c.liveStatus || (c.activeNow ? 'ONLINE' : 'OFFLINE'),
                          role: c.role,
                          isMyTeam: c.is_my_team === 1 || c.isMyTeam,
                          caseloadPercentage: 10
                        }))
                      : (staffList || []).map((s: any) => ({
                          id: s.id,
                          name: s.role ? `${s.name} (${s.role})` : s.name,
                          email: s.email,
                          phone: s.phone || '',
                          totalAssigned: s.metrics?.assignedLeads || 0,
                          activeLeadsCount: s.metrics?.assignedLeads || 0,
                          activeNow: s.liveStatus === 'ONLINE',
                          isOnline: s.liveStatus === 'ONLINE',
                          liveStatus: s.liveStatus,
                          role: s.role,
                          isMyTeam: true,
                          caseloadPercentage: 15
                        }))
                  }
                  filterParams={leadsFilter}
                  onFilterChange={(f) => {
                    setLeadsFilter(f);
                    setLeadPage(1);
                  }}
                  dateRange={globalDateRange}
                  onDateRangeChange={handleDateRangeChange}
                  onReassignBatch={handleReassign}
                  isLoading={leadsLoading}
                  isCreditTL={isCreditTL}
                  onRefresh={() => qc.invalidateQueries({ queryKey: ['tl-leads'] })}
                />
              }
            />
            <Route
              path="/onboarding"
              element={
                isCreditTL ? (
                  <Navigate to="/leads" replace />
                ) : (
                  <LeadReassignmentPage
                    isOnboardingIntake={true}
                    leads={leadsData?.leads || []}
                    totalCount={leadsData?.pagination?.total || 0}
                    page={leadPage}
                    totalPages={leadsData?.pagination?.totalPages || 1}
                    onPageChange={(p) => setLeadPage(p)}
                    telecallers={
                      caseload && caseload.length > 0
                        ? caseload.map((c: any) => ({
                            id: c.id,
                            name: c.role ? `${c.name} (${c.role})` : c.name,
                            email: c.email,
                            phone: c.phone || '',
                            totalAssigned: c.totalAssigned || 0,
                            activeLeadsCount: c.activeLeadsCount || c.totalAssigned || 0,
                            activeNow: Boolean(c.activeNow || c.isOnline || c.liveStatus === 'ONLINE'),
                            isOnline: Boolean(c.isOnline || c.liveStatus === 'ONLINE'),
                            liveStatus: c.liveStatus || (c.activeNow ? 'ONLINE' : 'OFFLINE'),
                            role: c.role,
                            isMyTeam: c.is_my_team === 1 || c.isMyTeam,
                            caseloadPercentage: 10
                          }))
                        : (staffList || []).map((s: any) => ({
                            id: s.id,
                            name: s.role ? `${s.name} (${s.role})` : s.name,
                            email: s.email,
                            phone: s.phone || '',
                            totalAssigned: s.metrics?.assignedLeads || 0,
                            activeLeadsCount: s.metrics?.assignedLeads || 0,
                            activeNow: s.liveStatus === 'ONLINE',
                            isOnline: s.liveStatus === 'ONLINE',
                            liveStatus: s.liveStatus,
                            role: s.role,
                            isMyTeam: true,
                            caseloadPercentage: 15
                          }))
                    }
                    filterParams={leadsFilter}
                    onFilterChange={(f) => {
                      setLeadsFilter(f);
                      setLeadPage(1);
                    }}
                    dateRange={globalDateRange}
                    onDateRangeChange={handleDateRangeChange}
                    onReassignBatch={handleReassign}
                    isLoading={leadsLoading}
                    isCreditTL={isCreditTL}
                    onRefresh={() => qc.invalidateQueries({ queryKey: ['tl-leads'] })}
                  />
                )
              }
            />
            <Route
              path="/onboarding-pending"
              element={
                isCreditTL ? (
                  <Navigate to="/leads" replace />
                ) : (
                  <OnboardingPendingPage
                    leads={onboardingPendingData?.leads || []}
                    totalCount={onboardingPendingData?.pagination?.total || 0}
                    page={onboardingPendingPage}
                    limit={25}
                    totalPages={onboardingPendingData?.pagination?.totalPages || 1}
                    onPageChange={(p) => setOnboardingPendingPage(p)}
                    telecallers={tlTelecallers}
                    dateRange={globalDateRange}
                    onDateRangeChange={handleDateRangeChange}
                    filterParams={onboardingPendingFilter}
                    onFilterChange={(f) => {
                      setOnboardingPendingFilter(f);
                      setOnboardingPendingPage(1);
                    }}
                    onAssignLeads={handleAssignOnboardingLeads}
                    isLoading={onboardingPendingLoading}
                    onRefresh={() => {
                      refetchOnboardingPending();
                      refetchTlTelecallers();
                    }}
                    summary={onboardingPendingData?.summary}
                  />
                )
              }
            />
            <Route
              path="/credit"
              element={<CreditUnderwritingPage onNavigateTab={handleNavigateTab} />}
            />
            <Route
              path="/sanction"
              element={
                isCreditTL ? (
                  <Navigate to="/leads" replace />
                ) : (
                  <CreditSanctionsPage onNavigateTab={handleNavigateTab} />
                )
              }
            />
            <Route
              path="/fcu"
              element={<Navigate to="/credit" replace />}
            />
            <Route
              path="/accounts"
              element={<DisbursalSettlementPage onNavigateTab={handleNavigateTab} />}
            />
            <Route
              path="/collections"
              element={<CollectionBucketsPage onNavigateTab={handleNavigateTab} />}
            />
            <Route
              path="/team"
              element={<TeamDirectoryPage isCreditTL={isCreditTL} onNavigateTab={handleNavigateTab} />}
            />
            <Route
              path="/history"
              element={<StaffAuditLogsPage />}
            />
            <Route
              path="/leaderboard"
              element={
                <PerformanceLeaderboardPage
                  data={leaderboardData}
                  isLoading={false}
                  dateRange={globalDateRange}
                  onDateRangeChange={handleDateRangeChange}
                  onRefresh={() => qc.invalidateQueries({ queryKey: ['tl-leaderboard'] })}
                  onInspectCaller={(id) => handleNavigateTab('leads', { assigned_to: id })}
                />
              }
            />
            <Route
              path="/inactivity"
              element={
                <InactivityTrackerPage
                  callers={watchdogData?.idleStaff || []}
                  idleAlertCount={watchdogData?.idleStaffCount || 0}
                  isLoading={false}
                  onRefresh={() => qc.invalidateQueries({ queryKey: ['tl-watchdog'] })}
                  onInspectCaller={(id) => handleNavigateTab('leads', { assigned_to: id })}
                  isCreditTL={isCreditTL}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      {/* Global Toast */}
      {toastMessage && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-bold animate-float-up ${
            toastType === 'success'
              ? 'bg-emerald-900/90 text-white border-emerald-500'
              : toastType === 'error'
              ? 'bg-rose-900/90 text-white border-rose-500'
              : 'bg-slate-900/90 text-white border-slate-700'
          }`}
        >
          {toastType === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400" />
          )}
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-70 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Modals */}
      <FloorLeaderboardModal
        isOpen={leaderboardModalOpen}
        onClose={() => setLeaderboardModalOpen(false)}
        data={leaderboardData}
        isLoading={false}
        isCreditTL={isCreditTL}
      />

      <InactivityWatchdogModal
        isOpen={watchdogModalOpen}
        onClose={() => setWatchdogModalOpen(false)}
        callers={watchdogData?.idleStaff || []}
        idleAlertCount={watchdogData?.idleStaffCount || 0}
        onInspectCaller={(id) => {
          setWatchdogModalOpen(false);
          handleNavigateTab('leads', { assigned_to: id });
        }}
        isCreditTL={isCreditTL}
      />

      {/* Staff Break System Ticket Logging Modal */}
      <BreakModal
        isOpen={breakModalOpen}
        onClose={() => setBreakModalOpen(false)}
        activeBreak={activeBreak}
        onBreakChange={(b) => {
          setActiveBreak(b);
          qc.invalidateQueries({ queryKey: ['tl-overview'] });
          qc.invalidateQueries({ queryKey: ['tl-staff'] });
          qc.invalidateQueries({ queryKey: ['tl-attendance'] });
        }}
        onBreakEnd={() => {
          setActiveBreak(null);
          qc.invalidateQueries({ queryKey: ['tl-overview'] });
          qc.invalidateQueries({ queryKey: ['tl-staff'] });
          qc.invalidateQueries({ queryKey: ['tl-attendance'] });
        }}
      />
    </div>
  );
}

const getBasename = () => {
  if (typeof window === 'undefined') return undefined;
  const pathname = window.location.pathname.toLowerCase();
  if (pathname.startsWith('/tl')) {
    return '/tl';
  }
  return undefined;
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={getBasename()}>
        <TlPanelApp />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
