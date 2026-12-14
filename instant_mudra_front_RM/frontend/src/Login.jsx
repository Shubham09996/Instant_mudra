import React, { useState, useEffect } from 'react';
import { 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  Smartphone,
  Phone,
  Mail,
  MessageSquare,
  ArrowRight, 
  Lock, 
  Clock, 
  RefreshCw, 
  Check, 
  X,
  Send,
  Sparkles
} from 'lucide-react';
import OtpInputGrid from './components/OtpInputGrid';
import AuthInfoCards from './components/AuthInfoCards';

export default function Login() {
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [step, setStep] = useState('input'); // 'input' or 'otp'
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [accountNotFoundError, setAccountNotFoundError] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [toast, setToast] = useState(null); // { message: string, type: 'error' | 'success' | 'info' }

  const sanitizeClientErrorMessage = (rawMsg, fallback = 'Server Error: Authentication service is temporarily busy. Please try again.') => {
    if (!rawMsg || typeof rawMsg !== 'string') return fallback;
    const lower = rawMsg.toLowerCase();
    const technicalKeywords = [
      'wallet', 'balance', 'recharge', 'api_key', 'token', 'http', 'axios',
      '500', '400', '404', '502', '503', 'sql', 'syntax', 'exception', 'stack',
      'gateway', 'bharat', 'idspay', 'surepass', 'sandbox', 'internal',
      'failed to fetch', 'network error', 'undefined', 'null', 'econnrefused',
      'srv2', 'hostinger'
    ];
    for (const kw of technicalKeywords) {
      if (lower.includes(kw)) return fallback;
    }
    return rawMsg;
  };

  const showToast = (message, type = 'error', duration = 4500) => {
    const cleanMsg = type === 'error' ? sanitizeClientErrorMessage(message) : message;
    setToast({ message: cleanMsg, type });
    setTimeout(() => {
      setToast(prev => (prev?.message === cleanMsg ? null : prev));
    }, duration);
  };

  // Read prefilled mobile from URL query params on mount
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const qMob = urlParams.get('mobile') || urlParams.get('phone');
      if (qMob) {
        const cleanQ = qMob.replace(/\D/g, '').slice(-10);
        if (cleanQ) setMobile(cleanQ);
      }
    } catch (_) {}
  }, []);

  // Timer countdown
  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer(prev => prev - 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [resendTimer]);

  const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const injectedApi = (typeof window !== 'undefined' && window.__BACKEND_API_URL__) ? String(window.__BACKEND_API_URL__).replace(/\/+$/, '') : '';
  const CANDIDATE_API_URLS = [injectedApi || (isLocal ? 'http://localhost:5000/api' : '/api')];

  // Initialize global in-flight request deduplication & cooldown maps
  if (typeof window !== 'undefined') {
    if (!window.__fsInFlightRequests) window.__fsInFlightRequests = new Map();
    if (!window.__fsRecentCooldown) window.__fsRecentCooldown = new Map();
  }

  const apiFetch = async (endpoint, options = {}) => {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const method = String(options.method || 'GET').toUpperCase();
    const rawBody = typeof options.body === 'string' ? options.body : (options.body ? JSON.stringify(options.body) : '');
    const reqKey = `${method}:${cleanEndpoint}:${rawBody}`;

    const inFlightMap = (typeof window !== 'undefined' && window.__fsInFlightRequests) || new Map();
    const cooldownMap = (typeof window !== 'undefined' && window.__fsRecentCooldown) || new Map();

    // 1. Check in-flight lock (deduplicate identical concurrent requests)
    if (inFlightMap.has(reqKey)) {
      console.log(`[Login apiFetch In-Flight Lock] Attached to ongoing request for ${cleanEndpoint}`);
      return await inFlightMap.get(reqKey);
    }

    // 2. Rapid click debounce / cooldown guard for state-changing calls (within 1200ms)
    if (method !== 'GET') {
      const lastDone = cooldownMap.get(reqKey);
      if (lastDone && (Date.now() - lastDone.time < 1200) && lastDone.result) {
        console.warn(`[Login apiFetch Cooldown Guard] Blocked rapid duplicate click for ${cleanEndpoint}`);
        return lastDone.result;
      }
    }

    const executeFetch = async () => {
      let lastError = null;

      for (const base of CANDIDATE_API_URLS) {
        try {
          const url = `${base}${cleanEndpoint}`;
          const res = await fetch(url, {
            ...options,
            headers: {
              'Content-Type': 'application/json',
              ...(options.headers || {})
            }
          });

          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await res.json();
            return { ok: res.ok, status: res.status, data };
          }

          const textData = await res.text();
          if (textData.includes('User callback error') || res.status === 404 || res.status === 502 || res.status === 503) {
            console.warn(`[apiFetch] Non-JSON or error response (${res.status}) from ${url}, trying next endpoint...`);
            continue;
          }

          try {
            const parsed = JSON.parse(textData);
            return { ok: res.ok, status: res.status, data: parsed };
          } catch {
            continue;
          }
        } catch (err) {
          lastError = err;
          console.warn(`[apiFetch] Failed on ${base}${cleanEndpoint}:`, err);
        }
      }

      throw lastError || new Error(`Unable to connect to authentication server (${cleanEndpoint})`);
    };

    const runPromise = executeFetch();
    inFlightMap.set(reqKey, runPromise);

    try {
      const result = await runPromise;
      if (method !== 'GET') {
        cooldownMap.set(reqKey, { time: Date.now(), result });
      }
      return result;
    } finally {
      inFlightMap.delete(reqKey);
    }
  };

  // Send OTP simultaneously across WhatsApp, SMS and Email
  const handleSendOtp = async (e, isResend = false) => {
    if (e) e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanDigits = mobile.replace(/\D/g, '').slice(-10);

    if (!cleanDigits || cleanDigits.length !== 10) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    if (isResend) {
      setResending(true);
    } else {
      setLoading(true);
    }
    
    try {
      const payload = { 
        mobile: cleanDigits, 
        identifier: cleanDigits,
        isLogin: true 
      };

      const { ok, data } = await apiFetch('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      
      if (ok && data.status === 'success') {
        setStep('otp');
        setOtp('');
        setResendTimer(30);
        setAccountNotFoundError(false);
        const emailAddr = data.email || data.sentToEmail || '';
        setRegisteredEmail(emailAddr);
        const successMsg = emailAddr
          ? `6-digit verification code sent simultaneously to WhatsApp (+91 ${cleanDigits}), SMS & Email (${emailAddr})!`
          : `6-digit verification code sent simultaneously to WhatsApp (+91 ${cleanDigits}) & SMS!`;
        setSuccessMessage(successMsg);
        showToast(successMsg, 'success');
      } else {
        const isNotFound = data?.code === 'ACCOUNT_NOT_FOUND' || data?.accountExists === false || (data?.message && (data.message.toLowerCase().includes('no registered account') || data.message.toLowerCase().includes('no account') || data.message.toLowerCase().includes('not found') || data.message.toLowerCase().includes('apply for a loan first')));
        setAccountNotFoundError(Boolean(isNotFound));
        const friendlyMsg = isNotFound 
          ? 'No registered loan account found with this mobile number. Please apply for a loan first to create your account.'
          : (data?.message ? sanitizeClientErrorMessage(data.message) : 'Server Error: Unable to send verification code. Please try again.');
        setError(friendlyMsg);
        showToast(friendlyMsg, 'error');
      }
    } catch (err) {
      console.error('Error sending OTP:', err);
      const friendlyMsg = 'Server Error: Unable to reach authentication server. Please try again.';
      setError(friendlyMsg);
      showToast(friendlyMsg, 'error');
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      const msg = 'Please enter the complete 6-digit verification code.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    const cleanDigits = mobile.replace(/\D/g, '').slice(-10);
    if (!cleanDigits || cleanDigits.length !== 10) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    const payload = { 
      mobile: cleanDigits, 
      identifier: cleanDigits, 
      otp: cleanOtp, 
      isLogin: true, 
      isOnboarding: false 
    };

    setError('');
    setLoading(true);
    
    try {
      const { ok, data } = await apiFetch('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      
      if (ok && (data.token || data.status === 'success')) {
        const userId = data.user?.id || data.user?.userId || data.data?.userId || data.userId;
        const token = data.token || data.data?.token;

        if (userId) {
          localStorage.setItem('appUserId', String(userId));
          localStorage.setItem('userId', String(userId));
        }
        if (token) {
          localStorage.setItem('appToken', token);
          localStorage.setItem('token', token);
        }
        
        // Seamless Redirection to Next Onboarding Step or Dashboard
        const nextRoute = data?.data?.nextRoute || data?.nextRoute || '/loan-dashboard';
        window.location.href = nextRoute;
      } else {
        const isNotFound = data?.code === 'ACCOUNT_NOT_FOUND' || data?.accountExists === false || (data?.message && (data.message.toLowerCase().includes('no registered account') || data.message.toLowerCase().includes('no account') || data.message.toLowerCase().includes('not found')));
        setAccountNotFoundError(Boolean(isNotFound));
        const friendlyMsg = isNotFound
          ? 'No registered loan account found with this mobile number. Please apply for a loan first.'
          : (data?.message?.toLowerCase().includes('invalid') ? 'Invalid or expired OTP. Please check the code received on WhatsApp, SMS or Email and try again.' : 'Server Error: Verification service is temporarily busy. Please try again.');
        setError(friendlyMsg);
        showToast(friendlyMsg, 'error');
      }
    } catch (err) {
      console.error('Error verifying OTP:', err);
      const friendlyMsg = 'Server Error: Unable to verify OTP. Please try again.';
      setError(friendlyMsg);
      showToast(friendlyMsg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] bg-[#f8fafc] relative overflow-hidden font-sans py-8 sm:py-12 lg:py-14 px-4 sm:px-6 flex flex-col justify-center items-center">
      
      {/* Dynamic Floating Toast Notification */}
      {toast && (
        <div className={`fixed top-5 left-1/2 -translate-x-1/2 z-[9999] max-w-md w-[92%] sm:w-auto px-4 py-3.5 rounded-2xl shadow-2xl border backdrop-blur-md flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300 ${
          toast.type === 'success' 
            ? 'bg-slate-900/95 border-emerald-500/50 text-white shadow-emerald-950/30' 
            : toast.type === 'info'
            ? 'bg-slate-900/95 border-sky-500/50 text-white shadow-sky-950/30'
            : 'bg-slate-950/95 border-rose-500/60 text-white shadow-rose-950/40'
        }`}>
          <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
            toast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
          }`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
          <div className="flex-1 text-xs sm:text-sm font-semibold tracking-tight text-left pr-1 leading-snug">
            {toast.message}
          </div>
          <button 
            type="button" 
            onClick={() => setToast(null)}
            className="text-white/60 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Background Subtle Gradient Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[650px] h-[400px] rounded-full bg-gradient-to-b from-[#0d9488]/10 via-blue-50/40 to-transparent blur-[100px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-[460px] mx-auto flex flex-col items-center">
        
        {/* Main Card Container */}
        <div className="w-full bg-white rounded-[28px] sm:rounded-[32px] border border-slate-200/80 shadow-[0_12px_40px_rgba(15,23,42,0.06)] p-6 sm:p-9 transition-all text-center">
          
          {/* Friendly Salary Official Brand Header */}
          <div className="mb-4 sm:mb-5 flex justify-center">
            <a href="/" className="inline-block transition-transform hover:scale-[1.02]">
              <img 
                src="/assets/friendly-salary-logo.png?v=20261116" 
                alt="Friendly Salary" 
                className="h-11 sm:h-12 md:h-14 w-auto object-contain mx-auto" 
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = '/assets/friendly-salary-logo.png?v=20261116';
                }}
              />
            </a>
          </div>

          {/* Title & Subtitle */}
          <h1 className="text-2xl sm:text-[26px] font-black text-slate-900 tracking-tight">
            {step === 'input' ? 'Welcome Back' : 'Verify One-Time Password'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
            {step === 'input' 
              ? 'Enter your registered mobile number to sign in' 
              : `Enter the 6-digit verification code sent to your phone`}
          </p>

          {/* Interactive Feedback Banners */}
          {accountNotFoundError ? (
            <div className="mt-4 p-4 bg-gradient-to-br from-blue-50 via-sky-50 to-indigo-50 text-slate-800 rounded-2xl text-xs sm:text-sm font-medium border border-blue-200/90 flex flex-col gap-3 text-left animate-in fade-in duration-200 shadow-sm">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0 mt-0.5 text-blue-600">
                  <AlertCircle className="w-4.5 h-4.5 text-blue-600" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">No Registered Account Found</h4>
                  <p className="text-slate-600 text-xs mt-0.5 leading-relaxed">
                    No registered loan account was found with mobile number <span className="font-bold text-slate-800 font-mono">+91 {mobile}</span>. Please apply for an instant loan first to create your account.
                  </p>
                </div>
              </div>
              <a
                href={`/apply?mobile=${mobile.replace(/\D/g, '').slice(-10)}`}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] active:scale-[0.99] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[#0d9488]/25 cursor-pointer no-underline"
              >
                <span>Apply for Instant Loan</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          ) : error ? (
            <div className="mt-4 p-3 bg-rose-50 text-rose-700 rounded-2xl text-xs sm:text-sm font-semibold border border-rose-200 flex items-start gap-2 text-left animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <p className="leading-relaxed">{error}</p>
            </div>
          ) : null}

          {successMessage && (
            <div className="mt-4 p-3 bg-emerald-50 text-emerald-700 rounded-2xl text-xs sm:text-sm font-semibold border border-emerald-200 flex items-start gap-2 text-left animate-in fade-in duration-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <p className="leading-relaxed">{successMessage}</p>
            </div>
          )}

          {/* STEP 1: MOBILE INPUT (Sends to WhatsApp, SMS, and Email together) */}
          {step === 'input' ? (
            <div className="mt-6">
              <form onSubmit={(e) => handleSendOtp(e, false)} className="space-y-4">
                
                <div className="space-y-1.5 text-left">
                  <label className="text-xs font-bold text-slate-700 block">
                    Registered Mobile Number
                  </label>
                  
                  {/* Pill-Style Input Container */}
                  <div className="relative flex items-center h-[52px] rounded-full bg-[#F1F5F9] border border-slate-200/80 px-4 focus-within:bg-white focus-within:border-[#0d9488] focus-within:ring-4 focus-within:ring-[#0d9488]/15 transition-all">
                    <div className="flex items-center gap-1.5 pr-2 text-slate-600 shrink-0 font-bold text-sm">
                      <Smartphone className="w-4.5 h-4.5 text-[#0d9488]" />
                      <span>+91</span>
                      <span className="text-slate-300">|</span>
                    </div>
                    <input
                      type="tel"
                      required
                      autoFocus
                      autoComplete="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={mobile}
                      onChange={(e) => {
                        setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                        if (error) setError('');
                        if (accountNotFoundError) setAccountNotFoundError(false);
                      }}
                      className="w-full bg-transparent text-sm sm:text-base font-bold tracking-wider text-slate-900 outline-none placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal"
                      placeholder="Enter 10-digit mobile number"
                    />
                    {mobile.replace(/\D/g, '').length === 10 && (
                      <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
                      </div>
                    )}
                  </div>
                </div>

                {/* All-In-One Multi-Channel Dispatch Badge */}
                <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-2.5 text-left">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Instant Simultaneous Delivery</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-white px-2 py-0.5 rounded-md border border-emerald-200/60 shadow-2xs">
                      <MessageSquare className="w-3 h-3 text-emerald-600" />
                      WhatsApp
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 shadow-2xs">
                      <Smartphone className="w-3 h-3 text-[#0d9488]" />
                      SMS
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 shadow-2xs">
                      <Mail className="w-3 h-3 text-[#0d9488]" />
                      Email
                    </span>
                  </div>
                </div>

                {/* Primary Action Button */}
                <button
                  type="submit"
                  disabled={loading || mobile.replace(/\D/g, '').length !== 10}
                  className="w-full h-[50px] sm:h-[52px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] active:scale-[0.99] text-white font-extrabold text-base shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Sending OTP to WhatsApp, SMS & Email...</span>
                    </>
                  ) : (
                    <>
                      <span>Get OTP</span>
                      <ArrowRight className="w-4.5 h-4.5" />
                    </>
                  )}
                </button>

                {/* Inline Data Security Badge Pill */}
                <div className="pt-1">
                  <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#F1F5F9] text-slate-500 text-xs font-semibold">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>OTP code will be delivered simultaneously on WhatsApp, SMS & Email</span>
                  </div>
                </div>

                {/* Secondary Links */}
                <div className="pt-2 text-xs text-slate-500 space-y-1.5">
                  <div className="flex items-center justify-center gap-3">
                    <a href="/contact" className="hover:text-slate-800 font-medium">Need help?</a>
                    <span>|</span>
                    <a href="/privacy" className="hover:text-slate-800 font-medium">Privacy Policy</a>
                  </div>
                  <p>
                    Don't have an account?{' '}
                    <a href="/apply" className="font-extrabold text-[#0d9488] hover:underline">
                      Apply now
                    </a>
                  </p>
                </div>

              </form>
            </div>
          ) : (
            /* STEP 2: 6-DIGIT OTP VERIFICATION */
            <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
              
              {/* Sent To Pill: Shows WhatsApp, SMS, and Email delivery */}
              <div className="p-3.5 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 text-xs text-left space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 text-[10px] font-extrabold uppercase tracking-wider">
                    OTP Dispatched to All Channels
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('input');
                      setError('');
                    }}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#0d9488] hover:bg-[#0d9488]/10 transition-colors cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                <div className={`grid ${registeredEmail ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'} gap-2 pt-0.5`}>
                  <div className="flex items-center gap-2 bg-white border border-emerald-200 rounded-xl px-2.5 py-2 bg-emerald-50/40">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <div className="truncate">
                      <span className="text-emerald-700 block text-[9px] font-bold uppercase">WhatsApp</span>
                      <span className="font-bold text-slate-800 text-xs truncate block font-mono">+91 {mobile}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-slate-200/70 rounded-xl px-2.5 py-2">
                    <Smartphone className="w-3.5 h-3.5 text-[#0d9488] shrink-0" />
                    <div className="truncate">
                      <span className="text-slate-400 block text-[9px] font-bold uppercase">SMS OTP</span>
                      <span className="font-bold text-slate-800 text-xs truncate block font-mono">+91 {mobile}</span>
                    </div>
                  </div>
                  {registeredEmail && (
                    <div className="flex items-center gap-2 bg-white border border-sky-200/80 rounded-xl px-2.5 py-2 bg-sky-50/30">
                      <Mail className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <div className="truncate">
                        <span className="text-sky-700 block text-[9px] font-bold uppercase">Email OTP</span>
                        <span className="font-bold text-slate-800 text-xs truncate block font-mono" title={registeredEmail}>
                          {registeredEmail}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Multi-Digit OTP Input Grid */}
              <div className="space-y-1 text-left">
                <label className="text-xs font-bold text-slate-700 block text-center">
                  Enter 6-Digit Verification Code
                </label>
                
                <OtpInputGrid
                  length={6}
                  value={otp}
                  onChange={(val) => {
                    setOtp(val);
                    if (error) setError('');
                  }}
                  disabled={loading}
                  autoFocus={true}
                />
              </div>

              {/* Verification Tip */}
              <p className="text-[11px] text-slate-500 text-center">
                💬 Please check your WhatsApp messages or SMS inbox for the code.
              </p>

              {/* Friendly Salary Brand Button (#0d9488) */}
              <button
                type="submit"
                disabled={loading || otp.replace(/\D/g, '').length !== 6}
                className="w-full h-[50px] sm:h-[52px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] active:scale-[0.99] text-white font-extrabold text-base shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Verifying Code...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4.5 h-4.5 stroke-[3]" />
                    <span>Verify & Continue</span>
                  </>
                )}
              </button>

              {/* Resend OTP Section: Resends simultaneously to all channels */}
              <div className="pt-2 flex items-center justify-between text-xs border-t border-slate-100">
                <span className="text-slate-500">Didn't receive code?</span>
                {resendTimer > 0 ? (
                  <span className="font-bold text-slate-400 flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    Resend in {resendTimer}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => handleSendOtp(e, true)}
                    disabled={resending}
                    className="font-extrabold text-[#0d9488] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                    <span>{resending ? 'Sending to all...' : 'Resend OTP to All Channels'}</span>
                  </button>
                )}
              </div>

              {/* Inline Data Security Badge Pill */}
              <div className="pt-1">
                <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#F1F5F9] text-slate-500 text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Your data is encrypted & secure</span>
                </div>
              </div>

            </form>
          )}

        </div>

        {/* Modular Trust & Safety Cards Below Floating Card */}
        <AuthInfoCards />

      </div>
    </div>
  );
}
