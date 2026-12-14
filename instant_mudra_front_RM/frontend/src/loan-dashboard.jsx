import React, { useState, useEffect } from 'react';
import UserActiveLoanDashboard from './UserActiveLoanDashboard';
import BankLogo from './BankLogo';
import { 
  FileText, 
  PhoneCall, 
  FileSearch, 
  ShieldCheck, 
  MapPin, 
  Landmark, 
  CheckCircle2, 
  LogOut, 
  HelpCircle, 
  AlertCircle, 
  Loader2,
  Clock,
  Check,
  Building2,
  CreditCard,
  User,
  Phone,
  Mail,
  RefreshCw,
  Sparkles,
  Banknote,
  Calendar,
  Copy,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  ArrowRight,
  Zap
} from 'lucide-react';

const STEPS_CONFIG = [
  { 
    id: 'submitted', 
    title: 'Application Received', 
    department: 'System Intake', 
    desc: 'Application and primary documents successfully received in system.', 
    statuses: ['NEW_LEAD', 'NEW', 'APPLICATION_SUBMITTED', 'SUBMITTED', 'PENDING'],
    icon: FileText 
  },
  { 
    id: 'telecaller', 
    title: 'Document & Profile Screening', 
    department: 'RM Team', 
    desc: 'PAN, Aadhaar eKYC, and basic eligibility reviewed by executive.', 
    statuses: ['TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_REVIEW', 'IN_PROCESS', 'PROCESSING', 'CONTACTED', 'IN_REVIEW', 'FOLLOW_UP_SCHEDULED', 'DOCUMENT_PENDING', 'DOCUMENTS_VERIFIED', 'ON_HOLD'],
    icon: PhoneCall 
  },
  { 
    id: 'credit', 
    title: 'Credit Limit Assessment', 
    department: 'Credit Team', 
    desc: 'Credit score, monthly income capacity, and banking evaluation.', 
    statuses: ['SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_REVIEW_1', 'CREDIT_EVALUATION', 'CREDIT_CHECK', 'CREDIT_REVIEW', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SENT_TO_FCU', 'FCU_APPROVED', 'SENT_TO_FCU_BY_CREDIT', 'FCU_CHECK', 'FCU_REVIEW', 'FCU_PENDING', 'FCU_VERIFIED', 'RISK_COMPLIANCE_CHECK', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE', 'FIELD_VERIFICATION', 'FIELD_CHECK', 'FIELD_PENDING', 'FIELD_ASSIGNED'],
    icon: FileSearch 
  },
  { 
    id: 'sanction', 
    title: 'Sanctioning & Offer Generation', 
    department: 'Sanction Team', 
    desc: 'Final loan sanction letter and agreement preparation.', 
    statuses: ['SANCTION_SENT', 'SANCTION_ACCEPTED', 'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_IN_PROGRESS', 'SANCTION_REVIEW', 'CREDIT_REVIEW_2', 'SENT_TO_ACCOUNTS', 'SANCTIONING', 'SANCTION_LETTER_ISSUED', 'ACCOUNTS_REVIEW'],
    icon: Landmark 
  },
  { 
    id: 'approved', 
    title: 'Loan Approved', 
    department: 'Sanction Team', 
    desc: 'Loan agreement ready for digital signing and disbursal.', 
    statuses: ['APPROVED', 'OFFER_GENERATED', 'OFFER_ACCEPTED', 'SANCTIONED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'READY_FOR_DISBURSAL', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'ENACH_PENDING', 'ENACH_ACTIVE'],
    icon: CheckCircle2 
  },
  { 
    id: 'disbursed', 
    title: 'Funds Disbursed', 
    department: 'Banking Operations', 
    desc: 'Approved amount transferred directly to your bank account via IMPS/NEFT.', 
    statuses: ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'],
    icon: Banknote 
  }
];

export function getStageIndex(rawStatus) {
  if (!rawStatus) return 0;
  const s = String(rawStatus).toUpperCase().trim().replace(/[\s_-]+/g, '_');
  
  if (['REJECTED', 'REJECT', 'DECLINED', 'CANCELLED'].includes(s) || s.includes('REJECT')) return -1;
  if (['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(s) || s.includes('DISBURSE')) return 5;
  if (['APPROVED', 'OFFER_GENERATED', 'OFFER_ACCEPTED', 'READY_FOR_DISBURSAL', 'SANCTIONED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'ENACH_PENDING', 'ENACH_ACTIVE'].includes(s) || s.includes('AGREEMENT') || s.includes('VKYC') || s.includes('VIDEO_KYC') || s.includes('ENACH')) return 4;
  if (['SANCTION_SENT', 'SANCTION_ACCEPTED', 'CREDIT_REVIEW_2', 'SENT_TO_ACCOUNTS', 'SANCTIONING', 'SANCTION_LETTER_ISSUED', 'ACCOUNTS_REVIEW', 'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_IN_PROGRESS', 'SANCTION_REVIEW'].includes(s) || s.includes('SANCTION') || s.includes('ACCOUNT')) return 3;
  if (['SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_REVIEW_1', 'CREDIT_EVALUATION', 'CREDIT_CHECK', 'CREDIT_REVIEW', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SENT_TO_FCU', 'FCU_APPROVED', 'FCU_CHECK', 'FCU_REVIEW', 'FCU_PENDING', 'FCU_VERIFIED', 'RISK_COMPLIANCE_CHECK', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE', 'FIELD_VERIFICATION', 'FIELD_CHECK', 'FIELD_PENDING', 'FIELD_ASSIGNED'].includes(s) || s.includes('CREDIT') || s.includes('CAM') || s.includes('FCU') || s.includes('FIELD') || s.includes('WAIVE')) return 2;
  if (['TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_REVIEW', 'IN_PROCESS', 'PROCESSING', 'CONTACTED', 'IN_REVIEW', 'FOLLOW_UP_SCHEDULED', 'DOCUMENT_PENDING', 'DOCUMENTS_VERIFIED', 'ON_HOLD'].includes(s) || s.includes('TELE') || s.includes('CALL')) return 1;
  
  return 0; // Default Stage 0: Application Received (NEW_LEAD)
}

export default function LoanDashboard() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [activeLoanViewMode, setActiveLoanViewMode] = useState(null); // 'dashboard' | 'tracker' | null (auto)

  const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const injectedApi = (typeof window !== 'undefined' && window.__BACKEND_API_URL__) ? String(window.__BACKEND_API_URL__).replace(/\/+$/, '') : '';
  const API_BASE_URL = injectedApi || (isLocal ? 'http://localhost:5000/api' : '/api');
  const CANDIDATE_API_URLS = [API_BASE_URL];

  const fetchDashboardData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const userId = localStorage.getItem('appUserId') || localStorage.getItem('userId');
      const token = localStorage.getItem('appToken') || localStorage.getItem('token');

      if (!userId) {
        if (!isManual && loading) {
          window.location.href = '/login';
        }
        return;
      }

      const authHeaders = {
        'Accept': 'application/json',
        'x-user-id': String(userId)
      };
      if (token) {
        authHeaders['Authorization'] = `Bearer ${token}`;
      }

      let json = null;
      let ok = false;

      for (const base of CANDIDATE_API_URLS) {
        try {
          const res = await fetch(`${base}/onboarding/dashboard/${userId}?t=${Date.now()}`, {
            headers: authHeaders
          });
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const parsed = await res.json();
            if (res.ok && parsed && (parsed.status === 'success' || parsed.data)) {
              json = parsed;
              ok = true;
              break;
            }
          }
        } catch (_) {}
      }

      if (ok && json?.data) {
        setData(json.data);
        const name = json.data.customer?.full_name || json.data.customer?.name || json.data.lead?.name || json.data.borrowerName || '';
        if (name) {
          localStorage.setItem('userName', name);
          localStorage.setItem('borrowerName', name);
        }
        setError(null);
        setLastUpdated(new Date());
      } else {
        // Fallback: try user-data endpoint
        let uJson = null;
        let uOk = false;

        for (const base of CANDIDATE_API_URLS) {
          try {
            const uRes = await fetch(`${base}/onboarding/user-data/${userId}?t=${Date.now()}`, {
              headers: authHeaders
            });
            const ct = uRes.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              const uParsed = await uRes.json();
              if (uRes.ok && uParsed && (uParsed.status === 'success' || uParsed.data)) {
                uJson = uParsed;
                uOk = true;
                break;
              }
            }
          } catch (_) {}
        }

        if (uOk && uJson?.data) {
          setData(prev => ({
            ...(prev || {}),
            customer: uJson.data,
            application: uJson.data.application || null,
            applicationStatus: uJson.data.application?.current_status || uJson.data.application?.status || 'NEW_LEAD'
          }));
          const name = uJson.data.full_name || uJson.data.name || '';
          if (name) {
            localStorage.setItem('userName', name);
            localStorage.setItem('borrowerName', name);
          }
          setError(null);
          setLastUpdated(new Date());
        } else if (!data) {
          setError(json?.message || uJson?.message || 'Failed to load application status.');
        }
      }
    } catch (err) {
      console.error('Error fetching dashboard status:', err);
      if (!data) {
        setError('Network issue. Unable to connect to server.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    // Initial fetch
    fetchDashboardData(false);

    // Dynamic Live Polling every 6 seconds to fetch lead status updates in real-time
    const interval = setInterval(() => {
      fetchDashboardData(false);
    }, 6000);

    // Instant update when tab gains focus or becomes visible
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchDashboardData(false);
      }
    };
    const handleFocus = () => {
      fetchDashboardData(false);
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocus);
    }

    return () => {
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocus);
      }
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('appToken');
    localStorage.removeItem('appUserId');
    localStorage.removeItem('userId');
    localStorage.removeItem('token');
    window.location.href = '/login';
  };

  const handleCopyAppId = (id) => {
    if (!id) return;
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center py-20 px-4">
        <div className="w-16 h-16 rounded-3xl bg-[#0d9488]/10 flex items-center justify-center text-[#0d9488] mb-4 shadow-sm animate-pulse">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <h3 className="text-xl font-black text-ink">Loading Application Status...</h3>
        <p className="text-sm text-muted-foreground mt-1 text-center">Connecting to live Friendly Salary verification server</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center py-20 px-4">
        <div className="bg-card rounded-3xl border border-border shadow-lift p-8 max-w-md w-full text-center">
          <div className="w-14 h-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-ink">Unable to Load Dashboard</h2>
          <p className="text-sm text-muted-foreground mt-2 mb-6 leading-relaxed">{error}</p>
          <div className="flex flex-col gap-2.5">
            <a 
              href="/apply"
              className="w-full py-3 px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[#0d9488]/25 cursor-pointer no-underline"
            >
              <span>Continue / Resume Application</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <div className="flex gap-2">
              <button 
                onClick={() => fetchDashboardData(true)} 
                className="btn-saffron flex-1 justify-center min-h-11 font-bold cursor-pointer text-xs"
              >
                Try Again
              </button>
              <button 
                onClick={handleLogout} 
                className="flex-1 justify-center min-h-11 font-bold rounded-xl border border-border hover:bg-secondary transition-colors text-xs cursor-pointer"
              >
                Sign In Again
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const app = data?.application || data?.lead || {};
  const cust = data?.customer || {};
  const loan = data?.loan || null;
  const currentStatus = String(app.status || app.current_status || app.lead_status || data?.applicationStatus || 'NEW_LEAD').toUpperCase();
  const isRejected = ['REJECTED', 'REJECT', 'DECLINED', 'CANCELLED'].includes(currentStatus.replace(/[\s_-]+/g, '_')) || currentStatus.includes('REJECT');
  const activeStageIndex = getStageIndex(currentStatus);

  const appNumber = app.lead_number || app.application_number || (app.id ? `LEAD-${app.id}` : (cust.id ? `FL-${String(cust.id).padStart(6, '0')}` : '2026'));
  const reqAmount = Number(app.requested_amount || app.loan_amount || cust.loan_amount || 50000);
  const appAmount = app.approved_amount ? Number(app.approved_amount) : (loan?.loan_amount ? Number(loan.loan_amount) : null);
  const applicantName = cust.name || `${cust.first_name || ''} ${cust.last_name || ''}`.trim() || app.name || 'Valued Customer';
  const applicantMobile = cust.mobile || cust.mobile_number || cust.phone || app.mobile || '—';
  const appliedDate = app.created_at ? new Date(app.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent';

  const currentStep = !isRejected && STEPS_CONFIG[activeStageIndex] ? STEPS_CONFIG[activeStageIndex] : STEPS_CONFIG[0];
  const progressPercent = isRejected ? 100 : Math.round(((activeStageIndex + 1) / STEPS_CONFIG.length) * 100);

  // 45-day cooling status for rejected applicants
  const cooling = data?.cooling || data?.coolingInfo || null;
  const isCoolingCompleted = Boolean(cooling?.cooldownCompleted || cooling?.canReapply || data?.isCoolingCompleted);
  const rejTimestamp = app.rejected_at || app.updated_at || app.created_at;
  const daysSinceRej = cooling?.daysSinceRejection ?? (rejTimestamp ? Math.floor((Date.now() - new Date(rejTimestamp).getTime()) / 86400000) : 0);
  const daysRemaining = cooling?.daysRemaining ?? Math.max(0, 45 - daysSinceRej);
  const effectiveCoolingCompleted = isCoolingCompleted || daysSinceRej >= 45;

  // Reloan / repeat applicant detection:
  // If user applied for a reloan, is in repeat cycle, or has an active/closed loan, NEVER show fresh applicant 8-step live journey tracker!
  const isReloanApplication = Boolean(
    app.is_reloan === 1 ||
    app.is_reloan === true ||
    app.is_reloan === '1' ||
    Boolean(app.reloan_cycle) ||
    Boolean(app.previous_loan_id) ||
    Boolean(app.current_reloan_id) ||
    Boolean(data?.isReloan) ||
    Boolean(data?.is_reloan) ||
    Boolean(data?.reloanApplication) ||
    Boolean(data?.closedLoan) ||
    Boolean(data?.isEligibleForReloan) ||
    (Boolean(loan?.id) && String(loan?.status).toUpperCase() === 'CLOSED') ||
    (Boolean(loan?.id) && String(loan?.status).toUpperCase() === 'ACTIVE')
  );

  const isLoanClosed = currentStatus === 'CLOSED' || Boolean(data?.closedLoan) || Boolean(data?.isEligibleForReloan) || (Boolean(loan?.id) && String(loan?.status).toUpperCase() === 'CLOSED');
  const isDisbursed = ['DISBURSED', 'FUNDS_TRANSFERRED'].includes(currentStatus) || (Boolean(loan?.id) && String(loan?.status).toUpperCase() === 'ACTIVE' && currentStatus === 'DISBURSED') || isLoanClosed;
  
  // Application Completion / Processing Check:
  // If the lead was already completely processed / submitted into the system, or KYC completed,
  // NEVER show the "Application Incomplete" banner!
  const isLeadProcessed = Boolean(
    cust.onboarding_completed ||
    cust.onboardingCompleted ||
    cust.selfie_url ||
    data?.isOnboardingCompleted ||
    data?.onboardingCompleted ||
    (app.id && !['ONBOARDING_PENDING', 'DRAFT'].includes(currentStatus)) ||
    activeStageIndex > 0 ||
    isDisbursed ||
    isRejected
  );

  // For any reloan applicant, repeat user, or disbursed loan, always show UserActiveLoanDashboard.
  // The 6-stage "Live Journey Tracker" is strictly for fresh first-time applicants only!
  const showActiveLoanDashboard = isReloanApplication || isDisbursed || activeLoanViewMode === 'dashboard';

  if (showActiveLoanDashboard) {
    return (
      <UserActiveLoanDashboard
        data={data}
        onRefresh={() => fetchDashboardData(true)}
      />
    );
  }

  // Masking helpers
  const maskPan = (pan) => {
    if (!pan || pan.length < 10) return 'Verified ✓';
    return `${pan.slice(0, 5)}••••${pan.slice(-1)}`;
  };

  const maskAadhaar = (aadhaar) => {
    if (!aadhaar || aadhaar.length < 4) return 'Verified eKYC ✓';
    return `•••• •••• ${aadhaar.slice(-4)}`;
  };

  const maskAccount = (acc) => {
    if (!acc || String(acc).length < 4) return '•••• ••••';
    return `•••• •••• ${String(acc).slice(-4)}`;
  };

  const formatApplicantName = (name) => {
    if (!name || name === 'Valued Customer') return 'Valued Customer';
    return name
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const displayName = formatApplicantName(applicantName);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 font-sans">
      
      {/* Top Welcome Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-bold mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            LIVE APPLICATION TRACKING
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-ink tracking-tight">
            Welcome, {displayName}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 font-medium">
            Track your real-time verification and loan sanction status below.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          {isDisbursed && (
            <button
              onClick={() => setActiveLoanViewMode('dashboard')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-[#0d9488] text-white text-xs font-bold shadow-md hover:opacity-95 transition-all cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Active Loan Dashboard</span>
            </button>
          )}

          <button
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border bg-card hover:bg-secondary text-ink text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
            title="Refresh application status"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#0d9488]' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Status'}</span>
          </button>
        </div>
      </div>

      {/* Resume Incomplete Application Banner - only shown when application is truly incomplete and unsubmitted */}
      {!isLeadProcessed && (!app.id || ['ONBOARDING_PENDING', 'DRAFT'].includes(currentStatus)) && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">Application Incomplete</h4>
              <p className="text-xs text-slate-600">You have unfinished steps in your loan application.</p>
            </div>
          </div>
          <a
            href="/apply"
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md no-underline whitespace-nowrap"
          >
            <span>Resume Application</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Main Status Hero Banner */}
      <div className={`rounded-3xl p-6 sm:p-8 mb-8 relative overflow-hidden text-white shadow-xl transition-all ${
        isRejected 
          ? 'bg-gradient-to-br from-rose-950 via-rose-900 to-slate-900 border border-rose-700/50' 
          : 'bg-gradient-to-br from-[#0c163b] via-[#1f0d3d] to-[#0f766e] border border-white/10'
      }`}>
        <div className="absolute top-0 right-0 w-80 h-80 rounded-full bg-white/10 blur-[100px] pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-white/80 text-xs font-bold tracking-wide uppercase">
              <div 
                onClick={() => handleCopyAppId(appNumber)}
                className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg cursor-pointer transition-colors border border-white/10"
                title="Click to copy Application ID"
              >
                <Clock className="w-3.5 h-3.5 text-amber-300" />
                <span className="font-mono">App ID: {appNumber}</span>
                <Copy className="w-3 h-3 text-white/70" />
                {copied && <span className="text-[10px] text-emerald-300">Copied!</span>}
              </div>
              <span>•</span>
              <span>Applied: {appliedDate}</span>
            </div>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight">
              {isRejected 
                ? 'Application Not Approved' 
                : currentStatus === 'APPROVED' 
                ? '🎉 Congratulations! Your Loan is Approved'
                : currentStatus === 'DISBURSED'
                ? '💸 Loan Disbursed to Bank Account'
                : activeStageIndex === 0
                ? 'Application Submitted Successfully'
                : activeStageIndex === 1
                ? 'Profile & Document Screening in Progress'
                : activeStageIndex === 2
                ? 'Credit Limit & Capacity Assessment'
                : activeStageIndex === 3
                ? 'Sanction Letter & Offer Preparation'
                : activeStageIndex === 4
                ? (currentStatus.includes('VIDEO_KYC') ? '📹 Video KYC Verification in Progress' : '🎉 Loan Approved & Verification in Progress')
                : activeStageIndex === 5
                ? '💸 Funds Disbursed to Bank Account'
                : 'Your Application is Being Processed'}
            </h2>

            <p className="text-white/85 text-xs sm:text-sm max-w-2xl leading-relaxed font-normal">
              {isRejected 
                ? 'Thank you for your interest in Friendly Salary. Unfortunately, your application could not be approved at this time. You may re-apply once the cooling period concludes.' 
                : currentStatus === 'APPROVED'
                ? 'Your loan sanction limit has been approved. Please review your agreement and complete e-sign for instant disbursal.'
                : currentStatus === 'DISBURSED'
                ? 'Funds have been successfully sent to your verified bank account via IMPS transfer.'
                : currentStatus.includes('VIDEO_KYC')
                ? 'Your loan has passed credit appraisal! Please check your SMS/Email to complete your quick Video KYC verification.'
                : `Currently undergoing: ${currentStep.title} (${currentStep.department}). We are reviewing your details. Please keep an eye on this page for real-time updates regarding your loan approval.`}
            </p>

            {/* 45-Day Cooling Period Notice & Action */}
            {isRejected && (
              <div className="pt-2">
                {effectiveCoolingCompleted ? (
                  <div className="inline-flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-emerald-950/60 border border-emerald-500/40 rounded-2xl p-3.5 backdrop-blur-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      <span className="text-xs font-bold text-emerald-200">
                        45-Day Cooling Period Completed ({daysSinceRej} Days Ago)
                      </span>
                    </div>
                    <a
                      href="/apply?reapply=true"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-all shadow-md active:scale-95"
                    >
                      <span>Re-Apply Now</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 bg-black/40 border border-rose-500/30 rounded-2xl px-3.5 py-2 text-xs text-rose-200">
                    <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      Cooling Period Active: Re-application will unlock in <strong className="text-white font-extrabold">{daysRemaining} day(s)</strong> (45-day mandatory cooling period).
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 min-w-[260px] shrink-0 text-left">
            <p className="text-white/70 text-[11px] font-bold uppercase tracking-wider mb-1.5">
              Current Status
            </p>
            <div className="flex items-center gap-2.5 text-white font-bold text-base">
              {isRejected ? (
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
              )}
              <span className="truncate">{isRejected ? 'Application Closed' : currentStep.title}</span>
            </div>
            
            <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between text-xs text-white/80">
              <span className="font-medium">Department:</span>
              <span className="font-bold text-amber-300">{isRejected ? 'Credit Review' : currentStep.department}</span>
            </div>

            {!isRejected && (
              <div className="mt-2.5">
                <div className="flex justify-between text-[11px] text-white/70 mb-1">
                  <span>Overall Progress</span>
                  <span className="font-bold">{progressPercent}%</span>
                </div>
                <div className="w-full bg-white/20 rounded-full h-1.5 overflow-hidden">
                  <div 
                    className="bg-emerald-400 h-full rounded-full transition-all duration-500" 
                    style={{ width: `${progressPercent}%` }} 
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Grid: Live Tracking Timeline + Application Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        
        {/* LEFT 2-COLS: Live Timeline Tracking */}
        <div className="lg:col-span-2 bg-card rounded-3xl p-6 sm:p-8 border border-border shadow-xs">
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-border">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#0d9488]/10 text-[#0d9488] flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-extrabold text-ink">Live Journey Tracker</h3>
                <p className="text-xs text-muted-foreground font-medium">End-to-end operational verification workflow</p>
              </div>
            </div>
            
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              {isRejected ? 'Status Closed' : `Stage ${activeStageIndex + 1} of ${STEPS_CONFIG.length}`}
            </span>
          </div>

          <div className="space-y-0 pl-1 sm:pl-2">
            {STEPS_CONFIG.map((step, idx) => {
              const isCompleted = !isRejected && idx < activeStageIndex;
              const isActive = !isRejected && idx === activeStageIndex;
              const isPending = !isRejected && idx > activeStageIndex;
              const isLast = idx === STEPS_CONFIG.length - 1;
              const Icon = step.icon;

              return (
                <div key={step.id} className="flex relative group">
                  {/* Connecting Vertical Line */}
                  {!isLast && (
                    <div 
                      className={`absolute left-[1.125rem] top-10 bottom-[-10px] w-[2px] transition-colors duration-500 ${
                        isCompleted ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                      }`} 
                    />
                  )}

                  {/* Icon Circle */}
                  <div className="relative z-10 shrink-0">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 border-2 ${
                      isCompleted 
                        ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs' 
                        : isActive 
                        ? 'bg-[#0d9488] border-[#0d9488] text-white ring-4 ring-[#0d9488]/20 shadow-md scale-105' 
                        : isRejected && idx === activeStageIndex
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-secondary border-border text-muted-foreground/60'
                    }`}>
                      {isCompleted ? (
                        <Check className="w-4 h-4 stroke-[3]" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </div>
                  </div>

                  {/* Content Info */}
                  <div className="ml-5 pb-8 pt-0.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h4 className={`text-sm sm:text-base font-bold transition-colors ${
                        isActive 
                          ? 'text-[#0d9488]' 
                          : isCompleted 
                          ? 'text-ink' 
                          : 'text-muted-foreground/70'
                      }`}>
                        {step.title}
                      </h4>

                      <span className={`text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-md ${
                        isActive 
                          ? 'bg-[#0d9488]/15 text-[#0f766e] border border-[#0d9488]/25' 
                          : isCompleted 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                          : 'bg-secondary text-muted-foreground/70 border border-border'
                      }`}>
                        {step.department}
                      </span>

                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full animate-pulse">
                          ● IN PROGRESS
                        </span>
                      )}

                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                          ✓ Completed
                        </span>
                      )}
                    </div>

                    <p className={`text-xs sm:text-sm leading-relaxed font-normal ${
                      isActive ? 'text-ink font-medium' : 'text-muted-foreground'
                    }`}>
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT 1-COL: Application & Bank Details */}
        <div className="space-y-6">
          
          {/* Application Summary Card */}
          <div className="bg-card rounded-3xl p-6 border border-border shadow-xs">
            <h3 className="text-base font-extrabold text-ink mb-4 flex items-center gap-2 pb-3 border-b border-border">
              <CreditCard className="w-4 h-4 text-[#0d9488]" />
              <span>Application Summary</span>
            </h3>

            <div className="space-y-3.5 text-sm">
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground text-xs font-semibold">Required Amount</span>
                <span className="font-extrabold text-ink text-base text-[#0d9488]">
                  ₹{reqAmount.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground text-xs font-semibold">Approved Limit</span>
                <span className="font-extrabold text-emerald-700 text-sm sm:text-base">
                  {appAmount ? `₹${appAmount.toLocaleString('en-IN')}` : 'Evaluating...'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground text-xs font-semibold">Preferred Tenure</span>
                <span className="font-bold text-ink">1 to 45 Days</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground text-xs font-semibold">Registered Mobile</span>
                <span className="font-bold text-ink">+91 {applicantMobile}</span>
              </div>

              {cust.pan_number && (
                <div className="flex items-center justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground text-xs font-semibold">PAN Card</span>
                  <span className="font-mono font-bold text-ink">{maskPan(cust.pan_number)}</span>
                </div>
              )}

              {cust.aadhaar_number && (
                <div className="flex items-center justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground text-xs font-semibold">Aadhaar eKYC</span>
                  <span className="font-mono font-bold text-ink">{maskAadhaar(cust.aadhaar_number)}</span>
                </div>
              )}

              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground text-xs font-semibold">Partner NBFC</span>
                <span className="font-bold text-ink text-xs bg-secondary px-2.5 py-1 rounded-md">
                  RBI Reg. Partner
                </span>
              </div>
            </div>
          </div>

          {/* Bank Account Verification Card */}
          <div className="bg-card rounded-3xl p-6 border border-border shadow-xs">
            <h3 className="text-base font-extrabold text-ink mb-4 flex items-center justify-between pb-3 border-b border-border">
              <span className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-emerald-600" />
                <span>Disbursal Bank Account</span>
              </span>
              {(cust.bank_name || app.bank_name || cust.ifsc_code || app.ifsc_code) && (
                <BankLogo 
                  bankName={cust.bank_name || app.bank_name} 
                  ifscCode={cust.ifsc_code || app.ifsc_code} 
                  variant="icon" 
                />
              )}
            </h3>

            {cust.account_number || app.account_number ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-semibold">Bank Name</span>
                  <div className="flex items-center gap-2">
                    <BankLogo 
                      bankName={cust.bank_name || app.bank_name} 
                      ifscCode={cust.ifsc_code || app.ifsc_code} 
                      variant="icon" 
                    />
                    <span className="font-bold text-ink">{cust.bank_name || app.bank_name || 'Linked Bank Account'}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-semibold">Account No</span>
                  <span className="font-mono font-bold text-ink">
                    {maskAccount(cust.account_number || app.account_number)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-xs font-semibold">IFSC Code</span>
                  <span className="font-mono font-bold text-ink">{cust.ifsc_code || app.ifsc_code || '—'}</span>
                </div>
                {Boolean(
                  isDisbursed || 
                  currentStatus === 'APPROVED' || 
                  activeStageIndex >= 6 ||
                  cust.bank_verification_status === 'VERIFIED' || 
                  cust.bank_verified === 1 || 
                  cust.bank_verified === true ||
                  app.bank_verified === 1 ||
                  app.bank_verified === true ||
                  app.bank_verification_status === 'VERIFIED' ||
                  data?.bankDetails?.status === 'VERIFIED' ||
                  data?.bankDetails?.is_verified
                ) ? (
                  <div className="mt-2 pt-2 border-t border-border flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Bank Account Verified</span>
                  </div>
                ) : (
                  <div className="mt-2 pt-2 border-t border-border flex items-center gap-2 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Verification in Progress</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground leading-relaxed font-normal">
                Bank account linked during application will be verified before final loan disbursal.
              </div>
            )}
          </div>

          {/* Help & Support Card */}
          <div className="rounded-3xl p-6 bg-gradient-to-br from-secondary to-card border border-border shadow-xs">
            <div className="w-10 h-10 rounded-2xl bg-[#0d9488]/10 text-[#0d9488] flex items-center justify-center mb-3">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h4 className="text-base font-bold text-ink">Need assistance?</h4>
            <p className="text-xs text-muted-foreground mt-1 mb-4 leading-relaxed font-normal">
              Our dedicated loan support advisors are available Monday to Sunday, 10:00 AM to 07:00 PM.
            </p>
            <div className="space-y-2 text-xs font-bold">
              <a 
                href="mailto:support@friendlysalary.com" 
                className="flex items-center gap-2.5 text-ink hover:text-[#0d9488] transition-colors p-2.5 rounded-xl bg-card border border-border"
              >
                <Mail className="w-4 h-4 text-[#0d9488]" />
                <span>support@friendlysalary.com</span>
              </a>
              <a 
                href="tel:+917669100120" 
                className="flex items-center gap-2.5 text-ink hover:text-[#0d9488] transition-colors p-2.5 rounded-xl bg-card border border-border"
              >
                <Phone className="w-4 h-4 text-[#0d9488]" />
                <span>+91 7669100120</span>
              </a>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
