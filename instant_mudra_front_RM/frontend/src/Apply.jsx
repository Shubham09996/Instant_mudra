import React, { useState, useEffect, useRef } from 'react';
import { 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  ArrowRight, 
  Lock, 
  Clock, 
  RefreshCw, 
  Inbox,
  Check,
  User,
  Mail,
  Phone,
  MessageSquare,
  CreditCard,
  Building2,
  Landmark,
  MapPin,
  IndianRupee,
  Briefcase,
  Home,
  Users,
  ShieldCheck,
  Sparkles,
  Camera,
  UploadCloud,
  ChevronRight,
  Shield,
  FileCheck,
  ExternalLink,
  Award,
  Zap,
  X,
  Calendar
} from 'lucide-react';
import OtpInputGrid from './components/OtpInputGrid';
import AuthInfoCards from './components/AuthInfoCards';

export default function Apply() {
  // Navigation & Step State
  // Step 1: Email Input (Level 0)
  // Step 2: 6-Digit Email OTP Verification (Level 0)
  // Step 3: Dedicated PAN Card Verification & Confirm (Level 1)
  // Step 4: Dedicated Aadhaar DigiLocker eKYC & Preview (Level 2)
  // Step 5: Profile Confirmation (Locked Name, Father Name) & Loan Request (Level 3)
  // Step 6: Employment Details with UAN Auto-Discovery at Top (Level 4)
  // Step 7: Bank Account & Penny-less Matching (Level 5)
  // Step 8: 2 Emergency Contact References (Level 6)
  // Step 9: Smart Live Selfie Auto-Capture & GPS/IP Permissions (Level 7)
  // Step 10: Application Submitted & BRE Dashboard (Level 8)
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [accountExistsError, setAccountExistsError] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  // Authentication State
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [userId, setUserId] = useState('');
  const [token, setToken] = useState('');

  // Step 3: Dedicated PAN Verification
  const [panNumber, setPanNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [panFetching, setPanFetching] = useState(false);
  const [panVerified, setPanVerified] = useState(false);
  const [panFetchError, setPanFetchError] = useState('');

  // Step 4: Dedicated Aadhaar DigiLocker eKYC
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarMasked, setAadhaarMasked] = useState('');
  const [aadhaarName, setAadhaarName] = useState('');
  const [aadhaarFetching, setAadhaarFetching] = useState(false);
  const [aadhaarVerified, setAadhaarVerified] = useState(false);
  const [aadhaarError, setAadhaarError] = useState('');
  const [digiLockerUrl, setDigiLockerUrl] = useState('');
  const [digiClientId, setDigiClientId] = useState('');

  // Step 5: Personal Profile, Address & Loan Request
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [isWhatsapp, setIsWhatsapp] = useState(true);
  const [fatherName, setFatherName] = useState('');
  const [fatherLocked, setFatherLocked] = useState(false);
  const [motherName, setMotherName] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('Single');
  const [residenceType, setResidenceType] = useState('Own home');
  const [residenceSince, setResidenceSince] = useState('');
  const [address, setAddress] = useState('');
  const [addressLocked, setAddressLocked] = useState(false);
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincodeFetching, setPincodeFetching] = useState(false);
  const [loanAmount, setLoanAmount] = useState('');
  const [loanPurpose, setLoanPurpose] = useState('Personal Use');

  // Step 6: Employment & UAN (at the very top)
  const [uanNumber, setUanNumber] = useState('');
  const [uanFetching, setUanFetching] = useState(false);
  const [uanVerified, setUanVerified] = useState(false);
  const [employmentType, setEmploymentType] = useState('Salaried');
  const [companyName, setCompanyName] = useState('');
  const [designation, setDesignation] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [salaryMode, setSalaryMode] = useState('online');
  const [officialEmail, setOfficialEmail] = useState('');
  const [officialEmailWarning, setOfficialEmailWarning] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [workAddress, setWorkAddress] = useState('');
  const [workPincode, setWorkPincode] = useState('');
  const [workCity, setWorkCity] = useState('');
  const [workState, setWorkState] = useState('');
  const [workPincodeFetching, setWorkPincodeFetching] = useState(false);

  // Step 7: Bank Account Details
  const [bankName, setBankName] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [ifscFetching, setIfscFetching] = useState(false);

  // Step 8: Emergency References
  const [ref1Name, setRef1Name] = useState('');
  const [ref1Phone, setRef1Phone] = useState('');
  const [ref1Relation, setRef1Relation] = useState('Father');
  const [ref2Name, setRef2Name] = useState('');
  const [ref2Phone, setRef2Phone] = useState('');
  const [ref2Relation, setRef2Relation] = useState('Friend');

  // Step 3 Document: Physical PAN Card Upload
  const [panCardPreview, setPanCardPreview] = useState('');
  const [panCardUploading, setPanCardUploading] = useState(false);

  // Step 4 Document: Physical Aadhaar Card Upload (Front & Back)
  const [aadhaarFrontPreview, setAadhaarFrontPreview] = useState('');
  const [aadhaarBackPreview, setAadhaarBackPreview] = useState('');
  const [aadhaarUploading, setAadhaarUploading] = useState(false);

  // Step 8: Reference 1 Blood Relative OTP State
  const [ref1OtpSent, setRef1OtpSent] = useState(false);
  const [ref1Otp, setRef1Otp] = useState('');
  const [ref1OtpVerified, setRef1OtpVerified] = useState(false);
  const [isSendingRef1Otp, setIsSendingRef1Otp] = useState(false);
  const [isVerifyingRef1Otp, setIsVerifyingRef1Otp] = useState(false);
  const [ref1OtpTimer, setRef1OtpTimer] = useState(0);

  // Step 9: Smart Live Camera Selfie & Geolocation/IP
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [latitude, setLatitude] = useState(() => (typeof localStorage !== 'undefined' ? (localStorage.getItem('Friendly Salary_lat') || '') : ''));
  const [longitude, setLongitude] = useState(() => (typeof localStorage !== 'undefined' ? (localStorage.getItem('Friendly Salary_lon') || '') : ''));
  const [locationStatus, setLocationStatus] = useState('Detecting GPS...');
  const [ipAddress, setIpAddress] = useState('');
  const [faceAligned, setFaceAligned] = useState(false);
  const [autoCaptureTimer, setAutoCaptureTimer] = useState(null);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    fetch('https://api.ipify.org?format=json')
      .then(res => res.json())
      .then(data => { if (data?.ip) setIpAddress(data.ip); })
      .catch(() => {});
  }, []);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);

  const normalizeDobForInput = (rawDob) => {
    if (!rawDob) return '';
    const str = String(rawDob).trim();
    if (!str || str === '—' || str.startsWith('0000-00-00') || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') return '';
    if (/^\d{4}[\/\-]\d{2}[\/\-]\d{2}/.test(str)) {
      return str.replace(/\//g, '-').split('T')[0].slice(0, 10);
    }
    const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (ddmmyyyy) {
      return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    }
    return '';
  };

  // Load existing draft & resume if available
  useEffect(() => {
    try {
      const savedToken = localStorage.getItem('appToken') || localStorage.getItem('token');
      const savedUserId = localStorage.getItem('appUserId') || localStorage.getItem('userId');
      if (savedToken && savedUserId) {
        setToken(savedToken);
        setUserId(savedUserId);
      }
      const rawDraft = localStorage.getItem('Friendly Salary_onboarding_draft');
      if (rawDraft) {
        const draft = JSON.parse(rawDraft);
        if (draft.email) setEmail(draft.email);
        if (draft.mobile) setMobile(draft.mobile);
        if (draft.alternateMobile || draft.alternate_mobile) setAlternateMobile(draft.alternateMobile || draft.alternate_mobile);
        if (draft.isWhatsapp !== undefined) setIsWhatsapp(Boolean(draft.isWhatsapp));
        if (draft.fullName) setFullName(draft.fullName);
        if (draft.panNumber) {
          setPanNumber(draft.panNumber);
          setPanVerified(true);
        }
        if (draft.dob) setDob(normalizeDobForInput(draft.dob) || draft.dob);
        if (draft.gender) setGender(draft.gender);
        if (draft.aadhaarNumber) {
          setAadhaarNumber(draft.aadhaarNumber);
          setAadhaarVerified(true);
          setAadhaarMasked(`XXXX XXXX ${draft.aadhaarNumber.slice(-4)}`);
        }
        if (draft.fatherName) {
          setFatherName(draft.fatherName);
          setFatherLocked(draft.fatherLocked ?? Boolean(draft.aadhaarVerified || draft.panVerified));
        }
        if (draft.address) {
          setAddress(draft.address);
          setAddressLocked(false);
        }
        if (draft.pincode) setPincode(draft.pincode);
        if (draft.city) setCity(draft.city);
        if (draft.state) setState(draft.state);
        if (draft.residenceType) setResidenceType(draft.residenceType);
        if (draft.residenceSince) setResidenceSince(draft.residenceSince);
        else if (draft.residence_since) setResidenceSince(draft.residence_since);
        if (draft.uanNumber) {
          setUanNumber(draft.uanNumber);
          setUanVerified(true);
        }
        if (draft.companyName) setCompanyName(draft.companyName);
        if (draft.designation) setDesignation(draft.designation);
        if (draft.officialEmail) setOfficialEmail(draft.officialEmail);
        if (draft.workAddress || draft.work_address) setWorkAddress(draft.workAddress || draft.work_address);
        if (draft.workPincode || draft.work_pincode) setWorkPincode(draft.workPincode || draft.work_pincode);
        if (draft.workCity || draft.work_city) setWorkCity(draft.workCity || draft.work_city);
        if (draft.workState || draft.work_state) setWorkState(draft.workState || draft.work_state);
        if (draft.income) setMonthlyIncome(String(draft.income));
        if (draft.loan) setLoanAmount(String(draft.loan));
        if (draft.step && draft.step > 1 && savedUserId) {
          setStep(draft.step);
        }
      }

      // Check for returning from DigiLocker URL query param or prefilled mobile
      const urlParams = new URLSearchParams(window.location.search);
      const cookieMatch = typeof document !== 'undefined' && document.cookie && document.cookie.match(/(?:^|; )Friendly Salary_ref=([^;]*)/);
      const cookieRef = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
      const refParam = urlParams.get('payday') || urlParams.get('ref') || urlParams.get('referralCode') || urlParams.get('dsa') || urlParams.get('source_reference') || cookieRef || localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code');
      if (refParam) {
        const cleanRef = refParam.trim();
        localStorage.setItem('Friendly Salary_referral_code', cleanRef);
        sessionStorage.setItem('Friendly Salary_referral_code', cleanRef);
        try {
          document.cookie = `Friendly Salary_ref=${encodeURIComponent(cleanRef)}; path=/; max-age=2592000; SameSite=Lax`;
          if (!urlParams.get('ref') && !urlParams.get('payday')) {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.set('ref', cleanRef);
            window.history.replaceState({}, '', nextUrl.toString());
          }
        } catch (_) {}
      }
      const qMob = urlParams.get('mobile') || urlParams.get('phone');
      if (qMob) {
        const cleanQ = qMob.replace(/\D/g, '').slice(-10);
        if (cleanQ) setMobile(cleanQ);
      }
      const returnedClientId = urlParams.get('digi_client_id') || urlParams.get('client_id') || localStorage.getItem('Friendly Salary_digi_client_id');
      const paramStep = urlParams.get('step');
      if (paramStep && !isNaN(Number(paramStep))) {
        setStep(Number(paramStep));
      }

      if (savedUserId) {
        // Automatically check user's onboarding & application status
        apiFetch(`/onboarding/status/${savedUserId}`).then(({ ok, data }) => {
          if (ok && data?.data) {
            const nr = data.data.nextRoute;
            const appStatus = data.data.applicationStatus;
            // Only redirect to dashboard if onboarding was fully completed
            if (nr === '/loan-dashboard') {
              window.location.href = '/loan-dashboard';
              return;
            }
            if (!paramStep && nr && nr.includes('step=')) {
              const match = nr.match(/step=(\d+)/);
              if (match && match[1]) {
                const targetStep = Number(match[1]);
                setStep(targetStep);
                saveDraftLocally({ step: targetStep });
              }
            }
          }
        }).catch(() => {});
      }
      if (returnedClientId) {
        setDigiClientId(returnedClientId);
        fetchDigiLockerDetails(returnedClientId);
      } else if (savedUserId) {
        fetchSavedUserData(savedUserId);
      }
    } catch (e) {
      console.warn('Error reading saved onboarding state:', e);
    }
  }, []);

  // Timer countdown for OTP resend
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

  // Timer countdown for Reference 1 OTP
  useEffect(() => {
    let interval = null;
    if (ref1OtpTimer > 0) {
      interval = setInterval(() => {
        setRef1OtpTimer(prev => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [ref1OtpTimer]);

  // Request Location with High-Accuracy GPS + Fast Wi-Fi/Network Fallback
  const requestLocationPermission = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationStatus('📍 GPS Not Supported');
      return;
    }

    const onGeoSuccess = (pos) => {
      const lat = String(pos.coords.latitude);
      const lon = String(pos.coords.longitude);
      setLatitude(lat);
      setLongitude(lon);
      try {
        localStorage.setItem('Friendly Salary_lat', lat);
        localStorage.setItem('Friendly Salary_lon', lon);
      } catch (_) {}
      setLocationStatus(`📍 GPS Location Verified (${Number(lat).toFixed(4)}°, ${Number(lon).toFixed(4)}°)`);

      // Immediately sync with backend in background if user ID exists
      const effId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      if (effId) {
        apiFetch('/onboarding/metadata', {
          method: 'POST',
          body: JSON.stringify({
            userId: effId,
            latitude: lat,
            longitude: lon,
            lat,
            lng: lon
          })
        }).catch(() => {});
      }
    };

    const onGeoError = (err) => {
      console.warn('High accuracy GPS unavailable, retrying with network/wifi location:', err.message);
      // Fallback without highAccuracy for PCs/laptops and weak signals
      navigator.geolocation.getCurrentPosition(
        onGeoSuccess,
        (err2) => {
          console.warn('Network location also unavailable:', err2.message);
          setLocationStatus('📍 GPS Location Not Captured');
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
      );
    };

    setLocationStatus('📍 Requesting GPS Location...');
    navigator.geolocation.getCurrentPosition(
      onGeoSuccess,
      onGeoError,
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 }
    );
  };

  useEffect(() => {
    // Trigger location capture early from Step 2 onwards
    if (step >= 2) {
      requestLocationPermission();
    }
    if (step === 9) {
      requestLocationPermission();
      startCamera();
    } else {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
    }
  }, [step]);

  // Single Direct API endpoint (env-driven via window.__BACKEND_API_URL__ or relative /api proxy)
  const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const injectedApi = (typeof window !== 'undefined' && window.__BACKEND_API_URL__) ? String(window.__BACKEND_API_URL__).replace(/\/+$/, '') : '';
  const API_BASE_URL = injectedApi || (isLocal ? 'http://localhost:5000/api' : '/api');
  const CANDIDATE_API_URLS = [API_BASE_URL];

  // Universal In-Flight Request Deduplication, Cooldown Guard & Verification Cache
  if (typeof window !== 'undefined' && !window.__fsInFlightRequests) {
    window.__fsInFlightRequests = new Map();
    window.__fsRecentCooldown = new Map();
    window.__fsPersistentCache = new Map();
  }

  const isCacheableEnrichmentEndpoint = (ep) => {
    const e = String(ep || '').toLowerCase();
    return (
      e.includes('/enrichment/uan-mobile') ||
      e.includes('/enrichment/pan') ||
      e.includes('/enrichment/validate-pan') ||
      e.includes('/enrichment/ifsc') ||
      e.includes('/enrichment/domain-age') ||
      e.includes('/pincode/')
    );
  };

  const apiFetch = async (endpoint, options = {}) => {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const method = String(options.method || 'GET').toUpperCase();
    const rawBody = typeof options.body === 'string' ? options.body : (options.body ? JSON.stringify(options.body) : '');
    const reqKey = `${method}:${cleanEndpoint}:${rawBody}`;

    const inFlightMap = (typeof window !== 'undefined' && window.__fsInFlightRequests) || new Map();
    const cooldownMap = (typeof window !== 'undefined' && window.__fsRecentCooldown) || new Map();
    const cacheMap = (typeof window !== 'undefined' && window.__fsPersistentCache) || new Map();

    // 1. Check persistent cache for idempotent verification APIs
    if (isCacheableEnrichmentEndpoint(cleanEndpoint) && cacheMap.has(reqKey)) {
      console.log(`[apiFetch Cache Hit] Returning cached response for ${cleanEndpoint}`);
      return cacheMap.get(reqKey);
    }

    // 2. Check in-flight lock (deduplicate identical concurrent requests)
    if (inFlightMap.has(reqKey)) {
      console.log(`[apiFetch In-Flight Lock] Attached to ongoing request for ${cleanEndpoint}`);
      return await inFlightMap.get(reqKey);
    }

    // 3. Rapid click debounce / cooldown guard for state-changing calls (within 1200ms)
    if (method !== 'GET') {
      const lastDone = cooldownMap.get(reqKey);
      if (lastDone && (Date.now() - lastDone.time < 1200) && lastDone.result) {
        console.warn(`[apiFetch Cooldown Guard] Blocked rapid duplicate click for ${cleanEndpoint}`);
        return lastDone.result;
      }
    }

    const executeFetch = async () => {
      let lastError = null;

      const currentToken = token || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appToken') || localStorage.getItem('token')) : '');
      const currentUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');

      const headers = {
        'Content-Type': 'application/json',
        ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
        ...(currentUserId ? { 'x-user-id': String(currentUserId) } : {}),
        ...(options.headers || {})
      };

      for (const base of CANDIDATE_API_URLS) {
        try {
          const url = `${base}${cleanEndpoint}`;
          const res = await fetch(url, {
            ...options,
            headers,
            credentials: 'include'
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

      throw lastError || new Error(`Unable to connect to server (${cleanEndpoint})`);
    };

    const runPromise = executeFetch();
    inFlightMap.set(reqKey, runPromise);

    try {
      const result = await runPromise;
      if (method !== 'GET') {
        cooldownMap.set(reqKey, { time: Date.now(), result });
      }
      if (result && result.ok && isCacheableEnrichmentEndpoint(cleanEndpoint)) {
        cacheMap.set(reqKey, result);
      }
      return result;
    } finally {
      inFlightMap.delete(reqKey);
    }
  };

  // Toast Notification State & Sanitization Helper
  const [toast, setToast] = useState(null); // { message: string, type: 'error' | 'success' | 'info' }

  const sanitizeClientErrorMessage = (rawMsg, fallback = 'Server Error: Verification service is temporarily busy. Please try again.') => {
    if (!rawMsg || typeof rawMsg !== 'string') return fallback;
    const lower = rawMsg.toLowerCase();
    const technicalKeywords = [
      'wallet', 'balance', 'recharge', 'api_key', 'token', 'http', 'axios',
      '500', '400', '404', '502', '503', 'sql', 'syntax', 'exception', 'stack',
      'gateway', 'bharat', 'idspay', 'surepass', 'sandbox', 'internal',
      'failed to fetch', 'network error', 'undefined', 'null', 'econnrefused',
      'srv2', 'hostinger', 'api error', 'api response', 'bad request'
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

  const saveDraftLocally = (patch) => {
    try {
      const cur = JSON.parse(localStorage.getItem('Friendly Salary_onboarding_draft') || '{}');
      const upd = { ...cur, ...patch };
      localStorage.setItem('Friendly Salary_onboarding_draft', JSON.stringify(upd));
    } catch (_) {}
  };

  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // STEP 1: Send OTP via SMS & Email
  // -------------------------------------------------------------
  const handleSendOtp = async (e, isResend = false) => {
    if (e) e.preventDefault();
    setError('');
    setSuccessMessage('');

    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (!cleanMobile || cleanMobile.length !== 10) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid personal email address.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    saveDraftLocally({ mobile: cleanMobile, email: cleanEmail, step: 2 });
    if (isResend) setResending(true);
    else setLoading(true);

    try {
      const { ok, data } = await apiFetch('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          mobile: cleanMobile,
          email: cleanEmail,
          personalEmail: cleanEmail,
          isLogin: false,
          isOnboarding: true,
          leadSource: (() => {
            const r = localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code');
            return r ? (/^TC-/i.test(r) ? 'Telecaller Referral' : 'Website (Direct Application)') : 'Website (Direct Application)';
          })(),
          referralCode: localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code') || null,
          payday: localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code') || null,
          sourceReference: localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code') || null
        })
      });

      if (ok && data.status === 'success') {
        setStep(2);
        setOtp('');
        setResendTimer(30);
        setAccountExistsError(false);
        const successMsg = isResend
          ? `New 6-digit OTP sent to WhatsApp (+91 ${cleanMobile}), SMS and Email (${cleanEmail})!`
          : `6-digit OTP sent to WhatsApp (+91 ${cleanMobile}), SMS and Email (${cleanEmail})!`;
        setSuccessMessage(successMsg);
        showToast(successMsg, 'success');
      } else {
        const isAlreadyRegistered = data?.code === 'ACCOUNT_ALREADY_EXISTS' || data?.accountExists === true || (data?.message && (data.message.toLowerCase().includes('already registered') || data.message.toLowerCase().includes('already exist')));
        setAccountExistsError(Boolean(isAlreadyRegistered));
        const friendlyMsg = isAlreadyRegistered 
          ? (data?.message || 'An account already exists with this mobile number or email. Please log in to view your dashboard.')
          : (data?.message ? sanitizeClientErrorMessage(data.message) : 'Server Error: Verification service is temporarily busy. Please try again.');
        setError(friendlyMsg);
        showToast(friendlyMsg, 'error');
      }
    } catch (err) {
      console.error('Error sending OTP:', err);
      const friendlyMsg = 'Server Error: Unable to reach verification server. Please try again.';
      setError(friendlyMsg);
      showToast(friendlyMsg, 'error');
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  // -------------------------------------------------------------
  // STEP 2: Verify SMS & Email OTP
  // -------------------------------------------------------------
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      const msg = 'Please enter the complete 6-digit verification code.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (!cleanMobile || cleanMobile.length !== 10) {
      const msg = 'Please provide a valid 10-digit mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const { ok, data } = await apiFetch('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          mobile: cleanMobile,
          email: cleanEmail,
          personalEmail: cleanEmail,
          otp: cleanOtp,
          isLogin: false,
          isOnboarding: true,
          leadSource: (() => {
            const r = localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code');
            return r ? (/^TC-/i.test(r) ? 'Telecaller Referral' : 'Website (Direct Application)') : 'Website (Direct Application)';
          })(),
          referralCode: localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code') || null,
          payday: localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code') || null,
          sourceReference: localStorage.getItem('Friendly Salary_referral_code') || sessionStorage.getItem('Friendly Salary_referral_code') || null
        })
      });

      if (ok && (data.token || data.status === 'success')) {
        const newUserId = data.user?.id || data.user?.userId || data.data?.userId || data.userId;
        const newToken = data.token || data.data?.token;

        if (newUserId) {
          setUserId(String(newUserId));
          localStorage.setItem('appUserId', String(newUserId));
          localStorage.setItem('userId', String(newUserId));
        }
        if (newToken) {
          setToken(newToken);
          localStorage.setItem('appToken', newToken);
          localStorage.setItem('token', newToken);
        }

        saveDraftLocally({ step: 3, userId: newUserId, token: newToken, mobile: cleanMobile, email: cleanEmail });
        setStep(3);
        setError('');
        setAccountExistsError(false);
      } else {
        const isAlreadyRegistered = data?.code === 'ACCOUNT_ALREADY_EXISTS' || data?.accountExists === true || (data?.message && (data.message.toLowerCase().includes('already registered') || data.message.toLowerCase().includes('already exist')));
        setAccountExistsError(Boolean(isAlreadyRegistered));
        const friendlyMsg = isAlreadyRegistered
          ? 'An account already exists with this mobile number or email. Please log in to view your dashboard.'
          : (data?.message?.toLowerCase().includes('invalid') ? 'Invalid or expired OTP. Please check the code sent to your mobile SMS or email and try again.' : (data?.message ? sanitizeClientErrorMessage(data.message) : 'Server Error: Verification service is temporarily busy. Please try again.'));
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

  // -------------------------------------------------------------
  // STEP 3: Dedicated PAN Verification
  // -------------------------------------------------------------
  const triggerPanAutofill = async (cleanPan) => {
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(cleanPan)) return;
    setPanFetching(true);
    setPanFetchError('');
    setError('');

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      const { ok, data } = await apiFetch('/enrichment/pan', {
        method: 'POST',
        body: JSON.stringify({
          panNumber: cleanPan.toUpperCase(),
          pan: cleanPan.toUpperCase(),
          userId: effectiveUserId,
          name: fullName || ''
        })
      });

      if (ok && (data?.data || data?.fullName || data?.fullname || data?.full_name || data?.name)) {
        const panData = data.data || data;
        const fetchedName = panData.fullname || panData.fullName || panData.full_name || panData.name || panData.rawApiResponse?.data?.fullname || panData.rawApiResponse?.data?.fullName || panData.rawApiResponse?.data?.full_name || panData.rawApiResponse?.data?.name || '';
        if (fetchedName) {
          setFullName(fetchedName.toUpperCase());
          setPanVerified(true);
        }
        const rawDob = panData.dob || panData.dateOfBirth || panData.rawApiResponse?.data?.dob;
        const normalizedPanDob = normalizeDobForInput(rawDob);
        if (normalizedPanDob) {
          setDob(normalizedPanDob);
        }
        const rawGender = panData.gender || panData.rawApiResponse?.data?.gender;
        if (rawGender) {
          const g = String(rawGender).toLowerCase();
          setGender(g.startsWith('f') ? 'Female' : 'Male');
        }
        const fetchedFather = panData.father_name || panData.fatherName || panData.rawApiResponse?.data?.father_name || panData.rawApiResponse?.data?.fatherName || '';
        const isValidPanFather = Boolean(fetchedFather && typeof fetchedFather === 'string' && !['null', 'undefined', 'n/a', 'na', '—', '-', 'none'].includes(fetchedFather.trim().toLowerCase()) && fetchedFather.trim().length > 0);
        if (isValidPanFather) {
          setFatherName(fetchedFather.trim().toUpperCase());
          setFatherLocked(true);
        }
        saveDraftLocally({
          panNumber: cleanPan.toUpperCase(),
          fullName: fetchedName,
          dob: normalizedPanDob || dob,
          gender,
          ...(isValidPanFather ? { fatherName: fetchedFather.trim().toUpperCase(), fatherLocked: true } : {})
        });
      } else {
        // Backend or Provider verification temporarily unavailable
        const defaultPanMsg = 'Server Error: Verification service is temporarily busy. Please enter your name below to proceed.';
        const errMsg = data?.message ? sanitizeClientErrorMessage(data.message, defaultPanMsg) : defaultPanMsg;
        showToast(errMsg, 'error');
        setPanFetchError('Verification server is temporarily busy. Please enter your full name below.');
      }
    } catch (err) {
      console.warn('[PAN Verification]:', err?.message);
      showToast('Server Error: Verification service is temporarily busy. Please enter your name below to proceed.', 'error');
      setPanFetchError('Verification server is temporarily busy. Please enter your full name below.');
    } finally {
      setPanFetching(false);
    }
  };

  const handlePanChange = (val) => {
    const clean = val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    setPanNumber(clean);
    if (error) setError('');
    setPanFetchError('');
    if (clean.length === 10 && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(clean)) {
      triggerPanAutofill(clean);
    } else {
      setPanVerified(false);
    }
  };

  const handleResetPan = () => {
    setPanNumber('');
    setPanVerified(false);
    setFullName('');
    setDob('');
    setFatherName('');
    setFatherLocked(false);
    setPanFetchError('');
    setPanCardPreview('');
    setError('');
  };

  const handlePanCardFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('File size must be under 10MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      setPanCardPreview(evt.target.result);
      if (error) setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleAadhaarFrontFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('File size must be under 10MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      setAadhaarFrontPreview(evt.target.result);
      if (error) setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleAadhaarBackFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('File size must be under 10MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      setAadhaarBackPreview(evt.target.result);
      if (error) setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmPan = async (e) => {
    if (e) e.preventDefault();
    const cleanPan = panNumber.trim().toUpperCase();
    if (!cleanPan || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
      const msg = 'Please enter a valid 10-digit PAN card number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!panVerified && (!fullName || !fullName.trim())) {
      const msg = 'Please enter your full legal name as per your PAN card.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!panCardPreview) {
      const msg = 'Please upload a clear front photo or PDF of your physical PAN Card to proceed.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setPanCardUploading(true);

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      await apiFetch('/onboarding/upload-pan-card', {
        method: 'POST',
        body: JSON.stringify({
          userId: effectiveUserId,
          image: panCardPreview,
          panNumber: cleanPan
        })
      });
    } catch (uploadErr) {
      console.warn('[uploadPanCard]:', uploadErr?.message);
    } finally {
      setPanCardUploading(false);
    }

    saveDraftLocally({ step: 4, panNumber: cleanPan, fullName: (fullName || '').trim(), dob, gender });
    setStep(4);
  };

  // -------------------------------------------------------------
  // STEP 4: Dedicated Aadhaar DigiLocker eKYC
  // -------------------------------------------------------------
  const fetchSavedUserData = async (targetUserId) => {
    const effId = targetUserId || userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
    if (!effId) return;
    try {
      const { ok, data } = await apiFetch(`/onboarding/user-data/${effId}`);
      if (ok && data?.data) {
        const u = data.data;
        const appSt = String(u.application?.current_status || u.application?.status || '').toUpperCase();
        const isAdvancedPostOnboarding = Boolean(
          u.application?.id && 
          !['DRAFT', 'ONBOARDING_PENDING', 'NEW', 'NEW_LEAD'].includes(appSt)
        );
        const isAppCompleted = Boolean(
          Number(u.onboarding_completed) === 1 || 
          u.onboardingCompleted === true ||
          u.status === 'COMPLETED' || 
          isAdvancedPostOnboarding
        );
        if (isAppCompleted) {
          window.location.href = '/loan-dashboard';
          return;
        }
        const isStrictValid = (val) => Boolean(val && typeof val === 'string' && !['null', 'undefined', 'n/a', 'na', '—', '-', 'none'].includes(val.trim().toLowerCase()) && val.trim().length > 0);
        
        // PAN Card State
        if (isStrictValid(u.panNumber || u.pan_number)) {
          setPanNumber((u.panNumber || u.pan_number).trim().toUpperCase());
          setPanVerified(true);
        }
        if (isStrictValid(u.name || u.fullName)) {
          setFullName((u.name || u.fullName).trim().toUpperCase());
        }
        if (u.dob || u.date_of_birth) {
          const rawDob = u.dob || u.date_of_birth;
          setDob(normalizeDobForInput(rawDob) || (typeof rawDob === 'string' ? rawDob.split('T')[0] : rawDob));
        }
        if (isStrictValid(u.gender)) setGender(u.gender.trim());

        // Aadhaar State
        if (isStrictValid(u.aadhaarNumber || u.aadhaar_number)) {
          setAadhaarNumber(String(u.aadhaarNumber || u.aadhaar_number).replace(/\D/g, '').slice(-12));
        }
        if (isStrictValid(u.aadhaarName || u.aadhaar_name)) {
          setAadhaarName((u.aadhaarName || u.aadhaar_name).trim());
          setAadhaarVerified(true);
        }

        // Contact info
        if (isStrictValid(u.mobile || u.mobile_number || u.phone)) {
          setMobile(String(u.mobile || u.mobile_number || u.phone).replace(/\D/g, '').slice(-10));
        }
        if (isStrictValid(u.email)) {
          setEmail(u.email.trim());
        }
        if (isStrictValid(u.alternate_mobile || u.alternateMobile || u.alternateNumber || u.alternate_number)) {
          setAlternateMobile(String(u.alternate_mobile || u.alternateMobile || u.alternateNumber || u.alternate_number).replace(/\D/g, '').slice(-10));
        }
        if (u.is_whatsapp !== undefined || u.isWhatsapp !== undefined) {
          setIsWhatsapp(Boolean(u.is_whatsapp ?? u.isWhatsapp));
        }

        // Loan details
        if (u.loanAmount || u.loan_amount) {
          setLoanAmount(String(u.loanAmount || u.loan_amount));
        }
        if (u.loanPurpose || u.loan_purpose) {
          setLoanPurpose(u.loanPurpose || u.loan_purpose);
        }

        // Personal details
        if (isStrictValid(u.fatherName || u.father_name)) {
          setFatherName((u.fatherName || u.father_name).trim().toUpperCase());
          setFatherLocked(true);
        }
        if (isStrictValid(u.motherName || u.mother_name)) {
          setMotherName((u.motherName || u.mother_name).trim().toUpperCase());
        }
        if (isStrictValid(u.maritalStatus || u.marital_status)) {
          setMaritalStatus((u.maritalStatus || u.marital_status).trim());
        }
        if (isStrictValid(u.address || u.current_address)) {
          setAddress((u.address || u.current_address).trim());
          setAddressLocked(false);
        }
        if (isStrictValid(u.city)) setCity(u.city.trim());
        if (isStrictValid(u.state)) setState(u.state.trim());
        if (isStrictValid(u.pincode)) setPincode(u.pincode.trim());
        if (isStrictValid(u.residenceType || u.residence_type)) setResidenceType((u.residenceType || u.residence_type).trim());
        if (isStrictValid(u.residenceSince || u.residence_since)) setResidenceSince((u.residenceSince || u.residence_since).trim());

        // Employment details
        if (isStrictValid(u.companyName || u.employerName || u.company || u.employer_name)) {
          setCompanyName((u.companyName || u.employerName || u.company || u.employer_name).trim());
        }
        if (isStrictValid(u.employmentType || u.employment_type)) {
          setEmploymentType((u.employmentType || u.employment_type).trim());
        }
        if (isStrictValid(u.salaryMode || u.salary_mode)) {
          setSalaryMode((u.salaryMode || u.salary_mode).trim());
        }
        if (u.monthlyIncome || u.monthly_income) {
          setMonthlyIncome(String(u.monthlyIncome || u.monthly_income));
        }
        if (isStrictValid(u.designation)) setDesignation(u.designation.trim());
        if (isStrictValid(u.officialEmail || u.official_email)) setOfficialEmail((u.officialEmail || u.official_email).trim());
        if (isStrictValid(u.workAddress || u.work_address)) setWorkAddress((u.workAddress || u.work_address).trim());
        if (isStrictValid(u.workPincode || u.work_pincode)) setWorkPincode((u.workPincode || u.work_pincode).trim());
        if (isStrictValid(u.workCity || u.work_city)) setWorkCity((u.workCity || u.work_city).trim());
        if (isStrictValid(u.workState || u.work_state)) setWorkState((u.workState || u.work_state).trim());

        // Bank details
        if (isStrictValid(u.bankName || u.bank_name)) setBankName((u.bankName || u.bank_name).trim());
        if (isStrictValid(u.accountNumber || u.account_number)) {
          setAccountNumber((u.accountNumber || u.account_number).trim());
          setConfirmAccountNumber((u.accountNumber || u.account_number).trim());
        }
        if (isStrictValid(u.accountHolderName || u.account_holder_name)) {
          setAccountHolderName((u.accountHolderName || u.account_holder_name).trim());
        }
        if (isStrictValid(u.ifscCode || u.ifsc_code)) setIfscCode((u.ifscCode || u.ifsc_code).trim().toUpperCase());

        // Reference details
        if (isStrictValid(u.reference1_name || u.ref1_name)) setRef1Name((u.reference1_name || u.ref1_name).trim());
        if (isStrictValid(u.reference1_phone || u.ref1_phone)) setRef1Phone(String(u.reference1_phone || u.ref1_phone).replace(/\D/g, '').slice(-10));
        if (isStrictValid(u.reference1_relation || u.ref1_relation)) setRef1Relation(u.reference1_relation || u.ref1_relation);
        if (isStrictValid(u.reference2_name || u.ref2_name)) setRef2Name((u.reference2_name || u.ref2_name).trim());
        if (isStrictValid(u.reference2_phone || u.ref2_phone)) setRef2Phone(String(u.reference2_phone || u.ref2_phone).replace(/\D/g, '').slice(-10));
        if (isStrictValid(u.reference2_relation || u.ref2_relation)) setRef2Relation(u.reference2_relation || u.ref2_relation);

        // Resume application at the exact unfinished step if no URL step override
        const urlParams = new URLSearchParams(window.location.search);
        const curParamStep = urlParams.get('step');
        if (!curParamStep && !isAppCompleted) {
          let resumeStep = 3;
          if (!isStrictValid(u.panNumber || u.pan_number)) {
            resumeStep = 3;
          } else if (!isStrictValid(u.aadhaarNumber || u.aadhaar_number)) {
            resumeStep = 4;
          } else if (!isStrictValid(u.fatherName || u.father_name) || !isStrictValid(u.motherName || u.mother_name) || !isStrictValid(u.current_address || u.address) || !isStrictValid(u.pincode) || !isStrictValid(u.city) || !isStrictValid(u.state) || !isStrictValid(u.residenceType || u.residence_type) || !isStrictValid(u.residenceSince || u.residence_since) || !isStrictValid(u.alternate_mobile || u.alternateMobile)) {
            resumeStep = 5;
          } else if (!isStrictValid(u.companyName || u.employer_name) || !u.monthly_income || Number(u.monthlyIncome || u.monthly_income) < 70000 || !isStrictValid(u.designation) || !isStrictValid(u.officialEmail || u.official_email) || !isStrictValid(u.workAddress || u.workAddress) || !isStrictValid(u.workPincode || u.work_pincode) || !isStrictValid(u.workCity || u.work_city) || !isStrictValid(u.workState || u.work_state)) {
            resumeStep = 6;
          } else if (!isStrictValid(u.accountNumber || u.account_number) || !isStrictValid(u.ifscCode || u.ifsc_code) || !isStrictValid(u.bankName || u.bank_name)) {
            resumeStep = 7;
          } else if (!isStrictValid(u.reference1_name || u.ref1_name) || !isStrictValid(u.reference1_phone || u.ref1_phone) || !isStrictValid(u.reference2_name || u.ref2_name) || !isStrictValid(u.reference2_phone || u.ref2_phone)) {
            resumeStep = 8;
          } else if (!isStrictValid(u.selfie_url)) {
            resumeStep = 9;
          } else {
            resumeStep = 10;
          }
          if (resumeStep >= 3 && resumeStep <= 9) {
            setStep(resumeStep);
            saveDraftLocally({ step: resumeStep });
          }
        }
      }
    } catch (_) {}
  };

  const fetchDigiLockerDetails = async (targetClientId, retries = 3) => {
    const cId = targetClientId || digiClientId || (typeof localStorage !== 'undefined' ? localStorage.getItem('Friendly Salary_digi_client_id') : '');
    if (!cId) return false;

    setAadhaarFetching(true);
    setAadhaarError('');

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      const fetchRes = await apiFetch('/onboarding/aadhaar-fetch-details', {
        method: 'POST',
        body: JSON.stringify({
          userId: effectiveUserId,
          client_id: cId
        })
      });

      if (fetchRes.ok && fetchRes.data) {
        const aData = fetchRes.data.data || fetchRes.data;
        if (aData.name || aData.full_name || aData.aadhaar_number || aData.masked_aadhaar || fetchRes.data.fatherName || aData.aadhaar_xml_data) {
          applyFetchedAadhaar(aData);
          if (typeof localStorage !== 'undefined') localStorage.removeItem('Friendly Salary_digi_client_id');
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            const cleanUrl = window.location.protocol + '//' + window.location.host + window.location.pathname;
            window.history.replaceState({ path: cleanUrl }, '', cleanUrl);
          }
          setAadhaarFetching(false);
          return true;
        } else if (fetchRes.data.status === 'pending') {
          if (retries > 0) {
            setTimeout(() => {
              fetchDigiLockerDetails(cId, retries - 1);
            }, 3000);
            return false;
          }
          setAadhaarError('DigiLocker verification is in progress. Please complete OTP authentication on DigiLocker, then click Check Status.');
        }
      }
    } catch (err) {
      console.warn('[fetchDigiLockerDetails error]:', err);
      if (retries > 0) {
        setTimeout(() => {
          fetchDigiLockerDetails(cId, retries - 1);
        }, 3000);
        return false;
      }
      showToast('Server Error: Verification service is temporarily busy. Please try again.', 'error');
    } finally {
      if (retries <= 0) {
        setAadhaarFetching(false);
      }
    }
    return false;
  };

  const handleInitiateDigiLocker = async () => {
    setError('');
    setAadhaarError('');
    setAadhaarFetching(true);

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      const returnUrl = typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?step=4`
        : '/apply?step=4';

      const { ok, data } = await apiFetch('/onboarding/aadhaar-generate-url', {
        method: 'POST',
        body: JSON.stringify({
          userId: effectiveUserId,
          mobile: mobile || '',
          aadhaarNumber: aadhaarNumber || '',
          redirectUrl: returnUrl
        })
      });

      if (ok && (data?.url || data?.redirect_url)) {
        const digiUrl = data.url || data.redirect_url;
        const clientId = data.client_id || data.clientId;
        setDigiLockerUrl(digiUrl);
        if (clientId) {
          setDigiClientId(clientId);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('Friendly Salary_digi_client_id', clientId);
          }
        }

        saveDraftLocally({
          step: 4,
          panNumber,
          fullName,
          dob,
          gender,
          aadhaarNumber,
          digiClientId: clientId
        });

        // Direct redirection to DigiLocker page
        if (typeof window !== 'undefined') {
          window.location.href = digiUrl;
        }
      } else {
        const friendlyMsg = 'Server Error: DigiLocker service is temporarily busy. Please try again.';
        setAadhaarError(friendlyMsg);
        showToast(friendlyMsg, 'error');
        setAadhaarFetching(false);
      }
    } catch (err) {
      console.warn('[DigiLocker Generation]:', err);
      const friendlyMsg = 'Server Error: Verification service is temporarily unavailable. Please try again.';
      setAadhaarError(friendlyMsg);
      showToast(friendlyMsg, 'error');
      setAadhaarFetching(false);
    }
  };

  const applyFetchedAadhaar = (data) => {
    setAadhaarVerified(true);
    const extName = data.name || data.fullName || data.full_name || fullName;
    const extDob = data.dob || data.dateOfBirth || dob;
    const extGender = data.gender || gender;
    
    // Comprehensive Care Of / Father Name Detection
    let extCareOf = data.fatherName || data.father_name || data.care_of || data.careOf || data.co || 
                    data.data?.fatherName || data.data?.father_name || data.data?.care_of || data.data?.careOf || data.data?.co ||
                    data.aadhaar_xml_data?.care_of || data.aadhaar_xml_data?.co || data.aadhaar_xml_data?.father_name ||
                    data.user_details?.care_of || data.user_details?.father_name || '';

    const extAddress = data.full_address || data.address || data.data?.address || '';
    if (!extCareOf && extAddress) {
      const match = String(extAddress).match(/(?:s\/o|d\/o|w\/o|c\/o|care of|so|do|wo|co)[\s:\.\-]+([^,]+)/i);
      if (match && match[1]) {
        extCareOf = match[1].trim();
      }
    }

    let cleanFather = '';
    if (extCareOf) {
      cleanFather = String(extCareOf).replace(/^(s\/o|d\/o|w\/o|c\/o|so|do|wo|co)[\s:\.\-]+/i, '').replace(/,\s*$/, '').trim();
    }

    const extCity = data.city || data.dist || data.district || city;
    const extState = data.state || state;
    const extPincode = data.pincode || data.zip || pincode;
    const extAadhaar = data.aadhaar_number || data.masked_aadhaar || (aadhaarNumber ? `XXXX XXXX ${aadhaarNumber.slice(-4)}` : 'XXXX XXXX 8831');

    const isStrictValid = (val) => Boolean(val && typeof val === 'string' && !['null', 'undefined', 'n/a', 'na', '—', '-', 'none'].includes(val.trim().toLowerCase()) && val.trim().length > 0);
    const validFather = isStrictValid(cleanFather) ? cleanFather.trim() : (isStrictValid(extCareOf) ? extCareOf.trim() : '');
    const validAddress = isStrictValid(extAddress) ? extAddress.trim() : '';

    if (extName) {
      setFullName(extName.toUpperCase());
      setAadhaarName(extName.toUpperCase());
    }
    if (extDob) setDob(normalizeDobForInput(extDob) || extDob);
    if (extGender) setGender(extGender.toLowerCase().startsWith('f') ? 'Female' : 'Male');
    if (validFather) {
      setFatherName(validFather.toUpperCase());
      setFatherLocked(true);
    }
    if (extAadhaar) setAadhaarMasked(extAadhaar);

    saveDraftLocally({
      aadhaarVerified: true,
      aadhaarMasked: extAadhaar,
      ...(extDob ? { dob: normalizeDobForInput(extDob) || extDob } : {}),
      fatherName: validFather ? validFather.toUpperCase() : fatherName,
      fatherLocked: Boolean(validFather || fatherLocked)
    });
  };

  const handleConfirmAadhaar = async (e) => {
    if (e) e.preventDefault();
    if (!aadhaarFrontPreview) {
      const msg = 'Please upload a clear photo or PDF of your Aadhaar Card Front Side.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!aadhaarBackPreview) {
      const msg = 'Please upload a clear photo or PDF of your Aadhaar Card Back Side.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setAadhaarUploading(true);

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      await apiFetch('/onboarding/upload-aadhaar-card', {
        method: 'POST',
        body: JSON.stringify({
          userId: effectiveUserId,
          frontImage: aadhaarFrontPreview,
          backImage: aadhaarBackPreview
        })
      });
    } catch (uploadErr) {
      console.warn('[uploadAadhaarCard]:', uploadErr?.message);
    } finally {
      setAadhaarUploading(false);
    }

    saveDraftLocally({ step: 5, fatherLocked: Boolean(fatherName) });
    setStep(5);
  };

  // -------------------------------------------------------------
  // Live Pincode City/State Auto-Lookup
  // -------------------------------------------------------------
  const triggerPincodeLookup = async (cleanPin) => {
    if (cleanPin.length !== 6) {
      setPincodeFetching(false);
      return;
    }
    setPincodeFetching(true);
    try {
      let foundCity = '';
      let foundState = '';
      try {
        const { ok, data } = await apiFetch(`/pincode/${cleanPin}`);
        if (ok && data?.data && (data.data.city || data.data.district)) {
          foundCity = data.data.city || data.data.district;
          foundState = data.data.state || '';
        }
      } catch (_) {}

      if (!foundCity) {
        try {
          const res2 = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
          if (res2.ok) {
            const d2 = await res2.json();
            if (Array.isArray(d2) && d2[0]?.Status === 'Success' && d2[0]?.PostOffice?.length) {
              const po = d2[0].PostOffice[0];
              foundCity = po.District || po.Block || po.Circle || po.Name || '';
              foundState = po.State || '';
            }
          }
        } catch (_) {}
      }

      if (foundCity) setCity(foundCity);
      if (foundState) setState(foundState);
    } finally {
      setPincodeFetching(false);
    }
  };

  const handlePincodeChange = (eOrVal) => {
    const raw = typeof eOrVal === 'string' ? eOrVal : (eOrVal?.target?.value ?? '');
    const clean = String(raw).replace(/\D/g, '').slice(0, 6);
    setPincode(clean);
    if (clean.length === 6) {
      triggerPincodeLookup(clean);
    } else {
      setPincodeFetching(false);
    }
  };

  // -------------------------------------------------------------
  // STEP 5: Save Personal & Profile Details
  // -------------------------------------------------------------
  const handleSavePersonalProfile = async (e) => {
    if (e) e.preventDefault();
    if (!fullName || !fullName.trim()) {
      const msg = 'Full Name is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (!cleanMobile || cleanMobile.length !== 10) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid personal email address.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!dob) {
      const msg = 'Date of Birth is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!gender) {
      const msg = 'Gender is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!maritalStatus) {
      const msg = 'Marital Status is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!fatherName || !fatherName.trim()) {
      const msg = "Father's / Husband's Name is required.";
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!motherName || !motherName.trim()) {
      const msg = "Mother's Name is required.";
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanAlt = alternateMobile ? alternateMobile.replace(/\D/g, '').slice(-10) : '';
    if (!cleanAlt || cleanAlt.length !== 10) {
      const msg = 'Please enter a valid 10-digit alternate mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!address || !address.trim()) {
      const msg = 'Please enter your complete residential address.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!pincode || pincode.length !== 6) {
      const msg = 'Please enter a valid 6-digit pincode.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!city || !city.trim()) {
      const msg = 'City is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!state || !state.trim()) {
      const msg = 'State is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!residenceType) {
      const msg = 'Residence Type is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!residenceSince || !String(residenceSince).trim()) {
      const msg = 'Residence Since (living since) is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!loanAmount || Number(loanAmount) < 10000) {
      const msg = 'Please enter a valid loan amount (minimum ₹10,000).';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const cleanPan = panNumber.trim().toUpperCase();
      saveDraftLocally({
        step: 6,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        mobile: cleanMobile,
        panNumber: cleanPan,
        dob,
        gender,
        fatherName,
        fatherLocked: Boolean(fatherLocked),
        motherName,
        maritalStatus,
        residenceType,
        residenceSince,
        address,
        addressLocked: false,
        pincode,
        city,
        state,
        alternateMobile,
        alternate_mobile: alternateMobile,
        isWhatsapp,
        loan: loanAmount,
        purpose: loanPurpose
      });

      const cleanAltMobile = alternateMobile ? alternateMobile.replace(/\D/g, '').slice(-10) : undefined;
      const wpNumber = (isWhatsapp && cleanAltMobile) ? cleanAltMobile : (cleanMobile || undefined);

      // Save basic details
      const bRes = await apiFetch('/onboarding/basic-details', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          fullName: fullName.trim(),
          name: fullName.trim(),
          email: email.trim().toLowerCase(),
          personalEmail: email.trim().toLowerCase(),
          mobile: cleanMobile,
          alternateMobile: cleanAltMobile,
          alternate_mobile: cleanAltMobile,
          isWhatsapp: Boolean(isWhatsapp),
          is_whatsapp: isWhatsapp ? 1 : 0,
          whatsappNumber: wpNumber,
          city,
          state,
          pincode,
          monthlyIncome: Number(monthlyIncome || 70000),
          salary: Number(monthlyIncome || 70000),
          loanAmount: Number(loanAmount || 50000),
          purpose: loanPurpose
        })
      });

      if (!bRes.ok) {
        const msg = bRes.data?.message || 'Failed to save basic profile details. Please check all fields.';
        setError(msg);
        showToast(msg, 'error');
        setLoading(false);
        return;
      }

      // Save personal details
      const pRes = await apiFetch('/onboarding/personal-details', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          fullName: fullName.trim(),
          panNumber: cleanPan,
          dob,
          gender,
          fatherName,
          motherName,
          maritalStatus,
          residenceType,
          residenceSince,
          currentAddress: address.trim(),
          address: address.trim(),
          city,
          state,
          pincode,
          alternateMobile: cleanAltMobile,
          alternate_mobile: cleanAltMobile,
          isWhatsapp: Boolean(isWhatsapp),
          is_whatsapp: isWhatsapp ? 1 : 0,
          whatsappNumber: wpNumber
        })
      });

      if (!pRes.ok) {
        const msg = pRes.data?.message || 'Failed to save personal details. Please check all fields.';
        setError(msg);
        showToast(msg, 'error');
        setLoading(false);
        return;
      }

      if (bRes.data?.isRejected || bRes.data?.nextRoute === '/loan-dashboard' || pRes.data?.isRejected || pRes.data?.nextRoute === '/loan-dashboard') {
        localStorage.removeItem('Friendly Salary_onboarding_draft');
        window.location.href = '/loan-dashboard';
        return;
      }

      // Trigger automatic UAN discovery for Step 6
      triggerUanDiscovery(cleanMobile);

      setStep(6);
    } catch (err) {
      console.error('Error saving profile details:', err);
      const msg = err.message || 'Error saving personal details. Please try again.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // -------------------------------------------------------------
  // STEP 6: UAN Auto-Discovery & Employment Details
  // -------------------------------------------------------------
  const triggerUanDiscovery = async (mobNum) => {
    // Prevent duplicate firing if already discovering or already discovered
    if (uanFetching) return;
    if (uanNumber && uanNumber !== 'Not Available' && uanNumber.length >= 8) return;

    const targetMobile = mobNum || mobile;
    const cleanMob = String(targetMobile).replace(/\D/g, '').slice(-10);
    if (cleanMob.length !== 10) return;

    setUanFetching(true);
    try {
      const { ok, data } = await apiFetch('/enrichment/uan-mobile', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleanMob })
      });

      if (ok && data?.data) {
        const rawUan = data.data.uan || data.data.uan_list || data.data.uan_data || data.data.result?.uan;
        let foundUan = '';
        if (Array.isArray(rawUan) && rawUan.length > 0) {
          foundUan = String(rawUan[0]?.uan || rawUan[0]);
        } else if (rawUan && typeof rawUan === 'string') {
          foundUan = rawUan;
        }

        if (foundUan) {
          setUanNumber(foundUan);
          setUanVerified(true);
        }

        const employer = data.data.establishment_name || data.data.employer_name || data.data.summary?.recent_employer_data?.establishment_name || '';
        if (employer && !companyName) {
          setCompanyName(employer);
        }
      }
    } catch (err) {
      console.warn('[UAN Discovery]:', err);
    } finally {
      setUanFetching(false);
    }
  };

  const PUBLIC_EMAIL_DOMAINS = [
    'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'rediffmail.com', 'icloud.com',
    'yahoo.in', 'yahoo.co.in', 'live.com', 'proton.me', 'protonmail.com', 'zoho.com',
    'aol.com', 'yandex.com', 'mail.com', 'gmx.com', 'msn.com'
  ];

  const handleOfficialEmailChange = (val) => {
    setOfficialEmail(val);
    const domain = val.split('@')[1]?.toLowerCase().trim();
    if (domain && PUBLIC_EMAIL_DOMAINS.includes(domain)) {
      setOfficialEmailWarning('Personal email domains (Gmail, Yahoo, Outlook, etc.) are not allowed. Please enter your official corporate work email (e.g. name@company.com).');
    } else {
      setOfficialEmailWarning('');
    }
  };

  // Live Office Pincode Auto-Lookup
  const triggerWorkPincodeLookup = async (cleanPin) => {
    if (cleanPin.length !== 6) {
      setWorkPincodeFetching(false);
      return;
    }
    setWorkPincodeFetching(true);
    try {
      let foundCity = '';
      let foundState = '';
      try {
        const { ok, data } = await apiFetch(`/pincode/${cleanPin}`);
        if (ok && data?.data && (data.data.city || data.data.district)) {
          foundCity = data.data.city || data.data.district;
          foundState = data.data.state || '';
        }
      } catch (_) {}

      if (!foundCity) {
        try {
          const res2 = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
          if (res2.ok) {
            const d2 = await res2.json();
            if (Array.isArray(d2) && d2[0]?.Status === 'Success' && d2[0]?.PostOffice?.length) {
              const po = d2[0].PostOffice[0];
              foundCity = po.District || po.Block || po.Circle || po.Name || '';
              foundState = po.State || '';
            }
          }
        } catch (_) {}
      }

      if (foundCity) setWorkCity(foundCity);
      if (foundState) setWorkState(foundState);
    } finally {
      setWorkPincodeFetching(false);
    }
  };

  const handleWorkPincodeChange = (eOrVal) => {
    const raw = typeof eOrVal === 'string' ? eOrVal : (eOrVal?.target?.value ?? '');
    const clean = String(raw).replace(/\D/g, '').slice(0, 6);
    setWorkPincode(clean);
    if (clean.length === 6) {
      triggerWorkPincodeLookup(clean);
    } else {
      setWorkPincodeFetching(false);
    }
  };

  const handleSaveEmploymentDetails = async (e) => {
    if (e) e.preventDefault();
    if (!employmentType) {
      const msg = 'Please select your Employment Type.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!salaryMode) {
      const msg = 'Please select your Salary Mode.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!monthlyIncome || isNaN(Number(monthlyIncome)) || Number(monthlyIncome) <= 0) {
      const msg = 'Please enter your monthly net salary.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!companyName || !companyName.trim()) {
      const msg = 'Please enter your company or employer name.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!designation || !designation.trim()) {
      const msg = 'Please enter your designation or job role.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!officialEmail || !officialEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail.trim())) {
      const msg = 'Please enter a valid official corporate work email address.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const offDomain = officialEmail.trim().split('@')[1]?.toLowerCase().trim();
    if (offDomain && PUBLIC_EMAIL_DOMAINS.includes(offDomain)) {
      const msg = 'Personal email domains (Gmail, Yahoo, Outlook, etc.) are not allowed for Official Work Email. Please enter your official corporate email (e.g. name@company.com).';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!workAddress || !workAddress.trim()) {
      const msg = 'Please enter your complete official workplace / office address.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanWorkPin = (workPincode || '').replace(/\D/g, '').slice(0, 6);
    if (!cleanWorkPin || cleanWorkPin.length !== 6) {
      const msg = 'Please enter a valid 6-digit office pincode.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!workCity || !workCity.trim()) {
      const msg = 'Office City is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!workState || !workState.trim()) {
      const msg = 'Office State is required.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!experienceYears) {
      const msg = 'Please select your total work experience.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setLoading(true);

    try {
      saveDraftLocally({
        step: 7,
        uanNumber: uanNumber.trim(),
        employmentType,
        companyName: companyName.trim(),
        designation: designation.trim(),
        income: monthlyIncome,
        salaryMode,
        officialEmail: officialEmail.trim(),
        workAddress: workAddress.trim(),
        workPincode: cleanWorkPin,
        workCity: workCity.trim(),
        workState: workState.trim(),
        experienceYears
      });

      const eRes = await apiFetch('/onboarding/employment-details', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          companyName: companyName.trim(),
          company: companyName.trim(),
          designation: designation.trim(),
          employmentType,
          monthlyIncome: Number(monthlyIncome || 70000),
          salary: Number(monthlyIncome || 70000),
          salaryMode,
          officialEmail: officialEmail.trim(),
          uanNumber: uanNumber.trim(),
          workAddress: workAddress.trim(),
          work_address: workAddress.trim(),
          workPincode: cleanWorkPin,
          work_pincode: cleanWorkPin,
          workCity: workCity.trim(),
          work_city: workCity.trim(),
          workState: workState.trim(),
          work_state: workState.trim(),
          experienceYears
        })
      });

      if (!eRes.ok) {
        const msg = eRes.data?.message || 'Failed to save employment details. Please check all fields.';
        setError(msg);
        showToast(msg, 'error');
        setLoading(false);
        return;
      }

      if (eRes.data?.isRejected || eRes.data?.nextRoute === '/loan-dashboard') {
        localStorage.removeItem('Friendly Salary_onboarding_draft');
        window.location.href = '/loan-dashboard';
        return;
      }

      setStep(7);
    } catch (err) {
      console.error('Error saving employment details:', err);
      const msg = err.message || 'Error saving employment details. Please try again.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // -------------------------------------------------------------
  // STEP 7: Bank Account & IFSC Lookup
  // -------------------------------------------------------------
  const triggerIfscLookup = async (cleanIfsc) => {
    if (cleanIfsc.length !== 11) {
      setIfscFetching(false);
      return;
    }
    setIfscFetching(true);
    try {
      let foundBank = '';
      let foundBranch = '';
      try {
        const res = await fetch(`https://ifsc.razorpay.com/${cleanIfsc}`);
        if (res.ok) {
          const d = await res.json();
          if (d.BANK) foundBank = d.BANK;
          if (d.BRANCH) foundBranch = d.BRANCH;
        }
      } catch (_) {}

      if (!foundBank) {
        try {
          const { ok, data } = await apiFetch(`/enrichment/ifsc/${cleanIfsc}`);
          if (ok && data?.data?.bank) {
            foundBank = data.data.bank;
            if (data.data.branch) foundBranch = data.data.branch;
          }
        } catch (_) {}
      }

      if (foundBank) setBankName(foundBank);
      if (foundBranch) setBankBranch(foundBranch);
    } finally {
      setIfscFetching(false);
    }
  };

  const handleIfscChange = (val) => {
    const clean = val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
    setIfscCode(clean);
    if (clean.length === 11) {
      triggerIfscLookup(clean);
    } else {
      setIfscFetching(false);
    }
  };

  const handleSaveBankDetails = async (e) => {
    if (e) e.preventDefault();
    if (!accountNumber || !accountNumber.trim()) {
      const msg = 'Please enter your bank account number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!confirmAccountNumber || !confirmAccountNumber.trim()) {
      const msg = 'Please confirm your bank account number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (accountNumber.trim() !== confirmAccountNumber.trim()) {
      const msg = 'Account numbers do not match. Please verify.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanIfsc = (ifscCode || '').trim().toUpperCase();
    if (!cleanIfsc || cleanIfsc.length !== 11) {
      const msg = 'Please enter a valid 11-digit IFSC code (e.g. HDFC0001234).';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!bankName || !bankName.trim()) {
      const msg = 'Bank Name is required. Please enter or verify your IFSC code.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setLoading(true);

    try {
      saveDraftLocally({
        step: 8,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        ifscCode: cleanIfsc,
        accountHolderName: accountHolderName.trim() || fullName.trim()
      });

      const bkRes = await apiFetch('/onboarding/bank-details', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          bankName: bankName.trim(),
          bank: bankName.trim(),
          accountNumber: accountNumber.trim(),
          account: accountNumber.trim(),
          ifscCode: cleanIfsc,
          ifsc: cleanIfsc,
          accountHolderName: accountHolderName.trim() || fullName.trim(),
          holder: accountHolderName.trim() || fullName.trim()
        })
      });

      if (!bkRes.ok) {
        const msg = bkRes.data?.message || 'Failed to save bank details. Please check all fields.';
        setError(msg);
        showToast(msg, 'error');
        setLoading(false);
        return;
      }

      setStep(8);
    } catch (err) {
      console.error('Error saving bank details:', err);
      const msg = err.message || 'Error saving bank details. Please try again.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // -------------------------------------------------------------
  // STEP 8: Emergency References & Blood Relative OTP
  // -------------------------------------------------------------
  const handleSendRef1Otp = async () => {
    const cleanRef1 = ref1Phone.replace(/\D/g, '').slice(-10);
    if (!cleanRef1 || cleanRef1.length !== 10) {
      const msg = 'Please enter a valid 10-digit mobile number for Reference 1 before requesting OTP.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanUserMobile = mobile.replace(/\D/g, '').slice(-10);
    if (cleanRef1 === cleanUserMobile) {
      const msg = 'Reference mobile number cannot be your own mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setIsSendingRef1Otp(true);
    setError('');

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      const { ok, data } = await apiFetch('/onboarding/send-reference-otp', {
        method: 'POST',
        body: JSON.stringify({
          userId: effectiveUserId,
          mobile: cleanRef1,
          name: ref1Name || 'Family Relative',
          relationship: ref1Relation || 'Father'
        })
      });

      if (ok) {
        setRef1OtpSent(true);
        setRef1OtpTimer(60);
        showToast(`Verification code sent to Reference 1 (+91 ${cleanRef1})`, 'info');
      } else {
        const msg = data?.message || 'Failed to send OTP to Reference 1. Please try again.';
        setError(msg);
        showToast(msg, 'error');
      }
    } catch (err) {
      console.warn('[sendReferenceOtp]:', err?.message);
      showToast('Error sending OTP. Please try again.', 'error');
    } finally {
      setIsSendingRef1Otp(false);
    }
  };

  const handleVerifyRef1Otp = async () => {
    const cleanRef1 = ref1Phone.replace(/\D/g, '').slice(-10);
    if (!ref1Otp || ref1Otp.trim().length < 4) {
      const msg = 'Please enter the 6-digit verification code sent to Reference 1.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setIsVerifyingRef1Otp(true);
    setError('');

    try {
      const effectiveUserId = userId || (typeof localStorage !== 'undefined' ? (localStorage.getItem('appUserId') || localStorage.getItem('userId')) : '');
      const { ok, data } = await apiFetch('/onboarding/verify-reference-otp', {
        method: 'POST',
        body: JSON.stringify({
          userId: effectiveUserId,
          mobile: cleanRef1,
          otp: ref1Otp.trim()
        })
      });

      if (ok && (data?.verified || data?.status === 'success')) {
        setRef1OtpVerified(true);
        showToast('Reference 1 mobile number verified successfully! ✓', 'info');
      } else {
        const msg = data?.message || 'Invalid verification code. Please check the SMS and try again.';
        setError(msg);
        showToast(msg, 'error');
      }
    } catch (err) {
      console.warn('[verifyReferenceOtp]:', err?.message);
      showToast('Error verifying OTP. Please try again.', 'error');
    } finally {
      setIsVerifyingRef1Otp(false);
    }
  };

  const handleSaveReferences = async (e) => {
    if (e) e.preventDefault();
    if (!ref1Name || !ref1Name.trim()) {
      const msg = 'Please provide Reference 1 full name.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!ref1Phone || !ref1Phone.trim()) {
      const msg = 'Please provide Reference 1 mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!ref1Relation) {
      const msg = 'Please select Reference 1 relationship.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!ref2Name || !ref2Name.trim()) {
      const msg = 'Please provide Reference 2 full name.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!ref2Phone || !ref2Phone.trim()) {
      const msg = 'Please provide Reference 2 mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!ref2Relation) {
      const msg = 'Please select Reference 2 relationship.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    const cleanRef1 = ref1Phone.replace(/\D/g, '').slice(-10);
    const cleanRef2 = ref2Phone.replace(/\D/g, '').slice(-10);
    const cleanUserMobile = mobile.replace(/\D/g, '').slice(-10);

    if (cleanRef1.length !== 10 || cleanRef2.length !== 10) {
      const msg = 'Please provide valid 10-digit mobile numbers for both references.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (cleanRef1 === cleanRef2) {
      const msg = 'Reference 1 and Reference 2 cannot have the same mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }
    if (cleanRef1 === cleanUserMobile || cleanRef2 === cleanUserMobile) {
      const msg = 'Reference mobile number cannot be your own mobile number.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const rRes = await apiFetch('/onboarding/reference-details', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          reference1: {
            name: ref1Name.trim(),
            mobile: cleanRef1,
            phone: cleanRef1,
            relationship: ref1Relation
          },
          reference2: {
            name: ref2Name.trim(),
            mobile: cleanRef2,
            phone: cleanRef2,
            relationship: ref2Relation
          },
          references: [
            { name: ref1Name.trim(), mobile: cleanRef1, phone: cleanRef1, relationship: ref1Relation },
            { name: ref2Name.trim(), mobile: cleanRef2, phone: cleanRef2, relationship: ref2Relation }
          ]
        })
      });

      if (!rRes.ok) {
        const msg = rRes.data?.message || 'Failed to save references. Please check all fields.';
        setError(msg);
        showToast(msg, 'error');
        setLoading(false);
        return;
      }

      setStep(9);
    } catch (err) {
      console.error('Error saving references:', err);
      const msg = err.message || 'Error saving references. Please try again.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // -------------------------------------------------------------
  // STEP 9: Smart Live Selfie Auto-Capture
  // -------------------------------------------------------------
  const startCamera = async () => {
    setCameraError('');
    setCameraActive(true);
    setFaceAligned(false);
    setCountdown(0);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 }
          }
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }

        // Simulate smart face alignment auto-capture after steady stream
        setTimeout(() => {
          setFaceAligned(true);
          setCountdown(3);
          const interval = setInterval(() => {
            setCountdown(prev => {
              if (prev <= 1) {
                clearInterval(interval);
                captureSelfie();
                return 0;
              }
              return prev - 1;
            });
          }, 1000);
        }, 2200);
      } else {
        setCameraError('Live camera not supported on this browser. You can upload a photo directly.');
      }
    } catch (err) {
      console.warn('Camera access denied or failed:', err);
      setCameraError('Camera access required. Please allow camera permissions or upload a clear selfie photo.');
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setSelfieDataUrl(dataUrl);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    setCameraActive(false);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setSelfieDataUrl(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSelfie = async () => {
    if (!selfieDataUrl) {
      setError('Please capture or upload a clear live selfie to continue.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const effectiveLat = latitude || (typeof localStorage !== 'undefined' ? (localStorage.getItem('Friendly Salary_lat') || '') : '') || undefined;
      const effectiveLng = longitude || (typeof localStorage !== 'undefined' ? (localStorage.getItem('Friendly Salary_lon') || '') : '') || undefined;

      const sRes = await apiFetch('/onboarding/upload-selfie', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          selfie: selfieDataUrl,
          selfieBase64: selfieDataUrl,
          documentType: 'selfie',
          latitude: effectiveLat,
          longitude: effectiveLng,
          lat: effectiveLat,
          lng: effectiveLng
        })
      });

      if (!sRes.ok) {
        const msg = sRes.data?.message || 'Failed to upload selfie. Please ensure face is clearly visible.';
        setError(msg);
        showToast(msg, 'error');
        setLoading(false);
        return;
      }

      // Save complete metadata
      await apiFetch('/onboarding/metadata', {
        method: 'POST',
        body: JSON.stringify({
          userId,
          latitude: effectiveLat,
          longitude: effectiveLng,
          lat: effectiveLat,
          lng: effectiveLng,
          ipAddress: ipAddress || undefined
        })
      }).catch(() => {});

      localStorage.removeItem('Friendly Salary_onboarding_draft');
      setStep(10);
    } catch (err) {
      console.error('Error uploading selfie:', err);
      const msg = err.message || 'Error uploading selfie. Please try again.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] bg-[#f8fafc] relative overflow-hidden font-sans py-8 sm:py-12 lg:py-14 px-4 sm:px-6 flex flex-col justify-center items-center">
      {/* Suppress native browser number spinners globally */}
      <style>{`
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type=number] {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      `}</style>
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

      {/* Background ambient lighting */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[650px] h-[400px] rounded-full bg-gradient-to-b from-[#0d9488]/10 via-blue-50/40 to-transparent blur-[100px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-[500px] mx-auto flex flex-col items-center">
        {/* Main Application Container */}
        <div className="w-full bg-white rounded-[24px] sm:rounded-[32px] border border-slate-200/80 shadow-[0_12px_40px_rgba(15,23,42,0.06)] px-4 py-5 sm:p-9 transition-all text-center">
          
          {/* Logo */}
          <div className="mb-4 sm:mb-5 flex justify-center">
            <a href="/" className="inline-block transition-transform hover:scale-[1.02]">
              <img 
                src="/assets/friendly-salary-logo.png?v=20261116" 
                alt="Friendly Salary" 
                className="h-11 sm:h-12 md:h-14 w-auto object-contain mx-auto" 
              />
            </a>
          </div>

          {/* Headings by Step */}
          {step === 1 && (
            <>
              <h1 className="text-2xl sm:text-[26px] font-black text-slate-900 tracking-tight">
                Apply for Instant Loan
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                Fast, 100% paperless loan application in minutes
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="text-2xl sm:text-[26px] font-black text-slate-900 tracking-tight">
                Verify OTP
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                Enter the 6-digit verification code sent to your WhatsApp, SMS & Email
              </p>
            </>
          )}

          {step >= 3 && step <= 9 && (
            <div className="mb-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0d9488]/10 text-[#0d9488] text-[11px] font-extrabold uppercase tracking-wider mb-2">
                <Sparkles className="w-3 h-3" />
                <span>Step {step - 2} of 7: KYC & Application</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {step === 3 && "PAN Card Verification"}
                {step === 4 && "Aadhaar DigiLocker eKYC"}
                {step === 5 && "Personal & Loan Details"}
                {step === 6 && "Employment & Workplace"}
                {step === 7 && "Bank Account Details"}
                {step === 8 && "Emergency References"}
                {step === 9 && "Live Selfie & Liveness Check"}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {step === 3 && "Enter PAN to instantly verify and view your official PAN card"}
                {step === 4 && "Secure 100% digital verification via DigiLocker Government of India"}
                {step === 5 && "Review your verified profile and choose loan amount"}
                {step === 6 && "Universal Account Number (EPFO) and salary information"}
                {step === 7 && "Enter disbursal bank account for automated transfer"}
                {step === 8 && "Add 2 emergency contacts for identity verification"}
                {step === 9 && "Live web camera capture with automated face alignment"}
              </p>
            </div>
          )}

          {step === 10 && (
            <>
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3 shadow-inner">
                <Check className="w-8 h-8 stroke-[2.5]" />
              </div>
              <h1 className="text-2xl sm:text-[26px] font-black text-slate-900 tracking-tight">
                Application Submitted!
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                Your loan application has been registered successfully and is now under automated underwriting review.
              </p>
            </>
          )}

          {/* Feedback alerts */}
          {accountExistsError ? (
            <div className="mt-4 p-4 bg-gradient-to-br from-purple-50 via-pink-50 to-rose-50 text-slate-800 rounded-2xl text-xs sm:text-sm font-medium border border-teal-200/90 flex flex-col gap-3 text-left animate-in fade-in duration-200 shadow-sm">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#0d9488]/15 flex items-center justify-center shrink-0 mt-0.5 text-[#0d9488]">
                  <AlertCircle className="w-4.5 h-4.5 text-[#0d9488]" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Account Already Registered</h4>
                  <p className="text-slate-600 text-xs mt-0.5 leading-relaxed">
                    An account is already registered with mobile number <span className="font-bold text-slate-800 font-mono">+91 {mobile}</span> or email <span className="font-bold text-slate-800">{email}</span>. Please sign in to access your dashboard or track your application.
                  </p>
                </div>
              </div>
              <a
                href={`/login?mobile=${mobile.replace(/\D/g, '').slice(-10)}`}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] active:scale-[0.99] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[#0d9488]/25 cursor-pointer no-underline"
              >
                <span>Sign In to Your Account</span>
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
              <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <p className="leading-relaxed">{successMessage}</p>
            </div>
          )}

          {/* STEP 1: MOBILE & PERSONAL EMAIL INPUT */}
          {step === 1 && (
            <form onSubmit={(e) => handleSendOtp(e, false)} className="mt-6 space-y-4">
              <div className="space-y-1.5 text-left">
                <label className="text-xs font-bold text-slate-700 block">
                  Mobile Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center h-[52px] rounded-full bg-[#F1F5F9] border border-slate-200/80 px-4 focus-within:bg-white focus-within:border-[#0d9488] focus-within:ring-4 focus-within:ring-[#0d9488]/15 transition-all">
                  <div className="flex items-center gap-1.5 pr-2 text-slate-700 font-bold text-sm select-none shrink-0">
                    <Phone className="w-4 h-4 text-[#0d9488]" />
                    <span>+91</span>
                    <span className="text-slate-300 font-normal">|</span>
                  </div>
                  <input
                    type="tel"
                    required
                    autoFocus
                    maxLength={10}
                    autoComplete="tel"
                    inputMode="numeric"
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                      if (error) setError('');
                      if (accountExistsError) setAccountExistsError(false);
                    }}
                    className="w-full bg-transparent text-sm sm:text-base font-semibold text-slate-900 outline-none placeholder:text-slate-400 font-mono tracking-wider"
                    placeholder="98765 43210"
                  />
                </div>
                <p className="text-[11px] text-emerald-700 font-semibold px-2 pt-0.5 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>OTP code will be sent to WhatsApp & SMS</span>
                </p>
              </div>

              <div className="space-y-1.5 text-left">
                <label className="text-xs font-bold text-slate-700 block">
                  Personal Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center h-[52px] rounded-full bg-[#F1F5F9] border border-slate-200/80 px-4 focus-within:bg-white focus-within:border-[#0d9488] focus-within:ring-4 focus-within:ring-[#0d9488]/15 transition-all">
                  <div className="flex items-center gap-1.5 pr-2 text-slate-700 font-bold text-sm select-none shrink-0">
                    <Mail className="w-4 h-4 text-[#0d9488]" />
                    <span className="text-slate-300 font-normal">|</span>
                  </div>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full bg-transparent text-sm sm:text-base font-semibold text-slate-900 outline-none placeholder:text-slate-400 font-sans"
                    placeholder="e.g. rahul.sharma@gmail.com"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || mobile.replace(/\D/g, '').length !== 10 || !email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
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

              <div className="pt-1">
                <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#F1F5F9] text-slate-500 text-xs font-semibold">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Your data is encrypted & secure</span>
                </div>
              </div>

              <div className="pt-2 text-xs text-slate-500 space-y-1.5">
                <div className="flex items-center justify-center gap-3">
                  <a href="/contact" className="hover:text-slate-800 font-medium">Need help?</a>
                  <span>|</span>
                  <a href="/privacy" className="hover:text-slate-800 font-medium">Privacy Policy</a>
                </div>
                <p>
                  Already registered?{' '}
                  <a href="/login" className="font-extrabold text-[#0d9488] hover:underline">
                    Sign in
                  </a>
                </p>
              </div>
            </form>
          )}

          {/* STEP 2: 6-DIGIT OTP VERIFICATION */}
          {step === 2 && (
            <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 text-xs text-left space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 text-[10px] font-extrabold uppercase tracking-wider">
                    OTP Sent To Both Channels
                  </span>
                  <button
                    type="button"
                    onClick={() => { setStep(1); setError(''); }}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#0d9488] hover:bg-[#0d9488]/10 transition-colors cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                  <div className="flex items-center gap-2 bg-white/80 border border-emerald-200/80 rounded-xl px-2.5 py-2 bg-emerald-50/30">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <div className="truncate">
                      <span className="text-emerald-700 block text-[9px] font-bold uppercase">WhatsApp</span>
                      <span className="font-bold text-slate-800 text-xs truncate block font-mono">+91 {mobile}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-white/80 border border-slate-200/60 rounded-xl px-2.5 py-2">
                    <Phone className="w-3.5 h-3.5 text-[#0d9488] shrink-0" />
                    <div className="truncate">
                      <span className="text-slate-400 block text-[9px] font-bold uppercase">SMS OTP</span>
                      <span className="font-bold text-slate-800 text-xs truncate block font-mono">+91 {mobile}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-white/80 border border-slate-200/60 rounded-xl px-2.5 py-2">
                    <Mail className="w-3.5 h-3.5 text-[#0d9488] shrink-0" />
                    <div className="truncate">
                      <span className="text-slate-400 block text-[9px] font-bold uppercase">Email OTP</span>
                      <span className="font-bold text-slate-800 text-xs truncate block">{email}</span>
                    </div>
                  </div>
                </div>
              </div>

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
                  autoFocus
                />
              </div>

              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                💬 Please check your WhatsApp messages on +91 {mobile}, SMS, or Email inbox.
              </p>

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
                    <CheckCircle2 className="w-4.5 h-4.5 stroke-[3]" />
                    <span>Verify & Continue</span>
                  </>
                )}
              </button>

              <div className="pt-2 flex items-center justify-between text-xs border-t border-slate-100">
                <span className="text-slate-500">Didn't receive code?</span>
                {resendTimer > 0 ? (
                  <span className="font-bold text-slate-400 flex items-center gap-1">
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
                    <span>{resending ? 'Sending...' : 'Resend OTP (SMS & Email)'}</span>
                  </button>
                )}
              </div>
            </form>
          )}

          {/* STEP 3: DEDICATED PAN CARD VERIFICATION & PREVIEW */}
          {step === 3 && (
            <div className="mt-5 space-y-4 text-left">
              {/* PAN Number Input */}
              {!panVerified && (
                <div className="space-y-3.5">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Enter 10-Digit PAN Card Number
                    </label>
                    <div className="relative flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                      <CreditCard className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        required
                        maxLength={10}
                        autoFocus
                        disabled={panFetching}
                        value={panNumber}
                        onChange={(e) => handlePanChange(e.target.value)}
                        placeholder="ABCDE1234F"
                        className="w-full bg-transparent text-sm font-bold uppercase text-slate-900 outline-none placeholder:normal-case placeholder:font-normal"
                      />
                      {panFetching && (
                        <Loader2 className="w-4 h-4 text-[#0d9488] animate-spin shrink-0 ml-1" />
                      )}
                    </div>
                  </div>

                  {panFetching ? (
                    <div className="p-4 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center gap-3 text-sky-800 text-xs font-bold animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                      <span>Verifying PAN with Income Tax Department...</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerPanAutofill(panNumber)}
                      disabled={panNumber.length !== 10}
                      className="w-full h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span>Fetch & Verify PAN Details</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}

                  {/* Fallback Manual Name Entry ONLY when third-party verification fails/busy */}
                  {panFetchError && (
                    <div className="space-y-3 pt-3 border-t border-slate-100 animate-in fade-in duration-200">
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                        {panFetchError}
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          Full Name as per PAN Card <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                          <User className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                          <input
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value.toUpperCase())}
                            placeholder="Full name matching PAN"
                            className="w-full bg-transparent text-sm font-bold uppercase text-slate-900 outline-none"
                          />
                        </div>
                      </div>

                      {/* Fallback PAN Document Upload Box */}
                      <div className="p-3.5 bg-sky-50/70 border border-sky-200/90 rounded-2xl space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                            <UploadCloud className="w-4 h-4 text-[#0d9488]" />
                            <span>Upload PAN Card (Photo or PDF) <span className="text-rose-500">*</span></span>
                          </div>
                          {panCardPreview && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Attached
                            </span>
                          )}
                        </div>
                        {!panCardPreview ? (
                          <label className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-sky-300 rounded-xl bg-white hover:bg-sky-50/50 cursor-pointer transition-all">
                            <Camera className="w-5 h-5 text-[#0d9488] mb-1" />
                            <span className="text-xs font-bold text-slate-700">Click to Upload / Take Photo</span>
                            <span className="text-[10px] text-slate-400">JPG, PNG or PDF</span>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              capture="environment"
                              onChange={handlePanCardFileUpload}
                              className="hidden"
                            />
                          </label>
                        ) : (
                          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-2">
                            <div className="flex items-center gap-2 overflow-hidden">
                              {panCardPreview.startsWith('data:image') ? (
                                <img
                                  src={panCardPreview}
                                  alt="PAN Card"
                                  className="w-10 h-8 object-cover rounded-md border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-8 bg-sky-100 text-[#0d9488] rounded-md flex items-center justify-center font-bold text-xs shrink-0">
                                  PDF
                                </div>
                              )}
                              <span className="text-xs font-bold text-slate-800 truncate">PAN Card Attached</span>
                            </div>
                            <label className="text-xs font-bold text-[#0d9488] hover:underline cursor-pointer shrink-0">
                              Change
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                capture="environment"
                                onChange={handlePanCardFileUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmPan}
                        disabled={!fullName.trim() || !panCardPreview || panCardUploading}
                        className="w-full h-[50px] rounded-full bg-slate-900 hover:bg-black text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {panCardUploading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                            <span>Uploading Document...</span>
                          </>
                        ) : (
                          <>
                            <span>Continue to Next Step</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Verified Indian PAN Card Display */}
              {panVerified && (
                <div className="space-y-4 animate-in fade-in zoom-in-95 duration-300">
                  <div 
                    className="relative w-full rounded-2xl overflow-hidden shadow-xl border border-sky-300/40 p-4 sm:p-5 text-slate-900"
                    style={{
                      background: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 50%, #7dd3fc 100%)',
                      boxShadow: '0 16px 32px -8px rgba(14, 116, 144, 0.22)'
                    }}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-sky-400/40 pb-2 mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-white/90 p-0.5 flex items-center justify-center shadow-xs">
                          <ShieldCheck className="w-4 h-4 text-sky-800" />
                        </div>
                        <div className="text-left font-sans">
                          <p className="text-[9px] font-bold text-sky-950 uppercase tracking-tight leading-none">आयकर विभाग</p>
                          <p className="text-[10px] font-extrabold text-sky-900 tracking-tight leading-tight">INCOME TAX DEPARTMENT</p>
                        </div>
                      </div>
                      <div className="text-right font-sans">
                        <p className="text-[9px] font-bold text-sky-950 uppercase leading-none">भारत सरकार</p>
                        <p className="text-[9px] font-extrabold text-sky-900 leading-tight">GOVT. OF INDIA</p>
                      </div>
                    </div>

                    {/* Chip & Badge */}
                    <div className="flex items-center justify-between mb-3 px-1">
                      <div className="w-9 h-6 rounded-md bg-gradient-to-tr from-amber-400 via-amber-200 to-amber-500 border border-amber-600/50 shadow-inner flex items-center justify-center">
                        <div className="w-5 h-3 border border-amber-700/40 rounded-xs grid grid-cols-2 gap-0.5" />
                      </div>
                      <div className="flex items-center gap-1 bg-emerald-600/15 border border-emerald-500/40 px-2.5 py-0.5 rounded-full font-sans text-[10px] font-extrabold text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>PAN VERIFIED</span>
                      </div>
                    </div>

                    {/* PAN Details */}
                    <div className="space-y-2 text-left font-sans text-xs">
                      <div>
                        <span className="text-[9px] font-bold text-sky-900/70 uppercase block">Name / नाम</span>
                        <p className="font-extrabold text-slate-900 text-sm tracking-wide uppercase">{fullName || '—'}</p>
                      </div>
                      {dob && (
                        <div>
                          <span className="text-[9px] font-bold text-sky-900/70 uppercase block">Date of Birth / जन्म तिथि</span>
                          <p className="font-bold text-slate-800 text-xs font-mono">{dob}</p>
                        </div>
                      )}
                      {gender && (
                        <div>
                          <span className="text-[9px] font-bold text-sky-900/70 uppercase block">Gender / लिंग</span>
                          <p className="font-bold text-slate-800 text-xs uppercase">{gender}</p>
                        </div>
                      )}
                      <div className="pt-1">
                        <span className="text-[9px] font-bold text-sky-900/70 uppercase block">Permanent Account Number / स्थायी लेखा संख्या</span>
                        <p className="font-mono font-black text-sky-950 text-base sm:text-lg tracking-widest uppercase">{panNumber}</p>
                      </div>
                    </div>
                  </div>

                  {/* Physical PAN Card Upload Box */}
                  <div className="p-3.5 bg-sky-50/70 border border-sky-200/90 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <UploadCloud className="w-4 h-4 text-[#0d9488]" />
                        <span>Upload Physical PAN Card (Photo or PDF) <span className="text-rose-500">*</span></span>
                      </div>
                      {panCardPreview && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Attached
                        </span>
                      )}
                    </div>

                    {!panCardPreview ? (
                      <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-sky-300 rounded-xl bg-white hover:bg-sky-50/50 cursor-pointer transition-all">
                        <Camera className="w-6 h-6 text-[#0d9488] mb-1" />
                        <span className="text-xs font-bold text-slate-700">Click to Upload / Take Photo</span>
                        <span className="text-[10px] text-slate-400">JPG, PNG or PDF (Max 10MB)</span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          capture="environment"
                          onChange={handlePanCardFileUpload}
                          className="hidden"
                        />
                      </label>
                    ) : (
                      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="flex items-center gap-2.5 overflow-hidden">
                          {panCardPreview.startsWith('data:image') ? (
                            <img
                              src={panCardPreview}
                              alt="PAN Card"
                              className="w-12 h-10 object-cover rounded-lg border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-10 bg-sky-100 text-[#0d9488] rounded-lg flex items-center justify-center font-bold text-xs shrink-0">
                              PDF
                            </div>
                          )}
                          <div className="truncate">
                            <p className="text-xs font-bold text-slate-800 truncate">PAN Card Document</p>
                            <p className="text-[10px] text-emerald-600 font-medium">Ready for upload</p>
                          </div>
                        </div>
                        <label className="text-xs font-bold text-[#0d9488] hover:underline cursor-pointer shrink-0 ml-2">
                          Change
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            capture="environment"
                            onChange={handlePanCardFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* 2 User Action Buttons: Confirm vs Not You */}
                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleResetPan}
                      className="w-1/3 h-[50px] rounded-full border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-all cursor-pointer"
                    >
                      Not You?
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmPan}
                      disabled={panCardUploading || !panCardPreview}
                      className="flex-1 h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {panCardUploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                          <span>Uploading Document...</span>
                        </>
                      ) : (
                        <>
                          <span>Confirm & Continue</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 4: DEDICATED AADHAAR DIGILOCKER eKYC */}
          {step === 4 && (
            <div className="mt-5 space-y-4 text-left">
              {!aadhaarVerified ? (
                <div className="space-y-4">
                  {/* DigiLocker Official Card */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/60 to-purple-50/60 border border-indigo-100 text-left space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-white shadow-md p-2 flex items-center justify-center shrink-0">
                        <Shield className="w-6 h-6 text-indigo-600" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Government DigiLocker eKYC</h3>
                        <p className="text-xs text-slate-500">100% paperless digital verification</p>
                      </div>
                    </div>
                    <ul className="text-xs text-slate-600 space-y-1 pl-4 list-disc">
                      <li>Instant address & identity verification via UIDAI</li>
                      <li>Encrypted & officially verified under IT Act 2000</li>
                    </ul>
                  </div>

                  {/* Aadhaar Number Optional Input for prefill */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Aadhaar Card Number (12 Digits)
                    </label>
                    <div className="relative flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                      <CreditCard className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={12}
                        value={aadhaarNumber}
                        onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                        placeholder="12 digit Aadhaar number"
                        className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleInitiateDigiLocker}
                      disabled={aadhaarFetching}
                      className="w-full h-[52px] rounded-full bg-gradient-to-r from-[#0d9488] to-indigo-600 hover:opacity-95 text-white font-extrabold text-sm shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {aadhaarFetching ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Redirecting to DigiLocker...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4.5 h-4.5" />
                          <span>Verify with DigiLocker →</span>
                        </>
                      )}
                    </button>

                    {digiClientId && (
                      <button
                        type="button"
                        onClick={() => fetchDigiLockerDetails()}
                        disabled={aadhaarFetching}
                        className="w-full h-[46px] rounded-full border-2 border-indigo-500/40 hover:bg-indigo-50/50 text-indigo-700 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {aadhaarFetching ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                            <span>Checking DigiLocker Status...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-4 h-4 text-indigo-600" />
                            <span>Already Authorized? Check Status</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* Verified Aadhaar Card Preview */
                <div className="space-y-4 animate-in fade-in zoom-in-95 duration-300">
                  <div 
                    className="relative w-full rounded-2xl overflow-hidden shadow-xl border border-amber-300/40 p-4 sm:p-5 text-slate-900"
                    style={{
                      background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 40%, #fed7aa 100%)',
                      boxShadow: '0 16px 32px -8px rgba(217, 119, 6, 0.18)'
                    }}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-amber-400/40 pb-2 mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-white/90 p-0.5 flex items-center justify-center shadow-xs">
                          <Award className="w-4 h-4 text-amber-700" />
                        </div>
                        <div className="text-left font-sans">
                          <p className="text-[9px] font-extrabold text-amber-950 tracking-tight leading-none">भारत सरकार</p>
                          <p className="text-[9px] font-bold text-amber-900 tracking-tight leading-tight">GOVERNMENT OF INDIA</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 bg-emerald-600/15 border border-emerald-500/40 px-2 py-0.5 rounded-full text-[10px] font-extrabold text-emerald-800">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>DigiLocker Verified</span>
                      </div>
                    </div>

                    {/* Aadhaar Details */}
                    <div className="space-y-2 text-left text-xs">
                      <div>
                        <span className="text-[9px] font-bold text-amber-900/70 uppercase block">Full Name</span>
                        <p className="font-black text-slate-900 text-sm uppercase">{fullName || aadhaarName || '—'}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[9px] font-bold text-amber-900/70 uppercase block">DOB</span>
                          <p className="font-bold text-slate-800 text-xs font-mono">{dob || '—'}</p>
                        </div>
                        <div>
                          <span className="text-[9px] font-bold text-amber-900/70 uppercase block">Gender</span>
                          <p className="font-bold text-slate-800 text-xs uppercase">{gender || '—'}</p>
                        </div>
                      </div>
                      {fatherName && (
                        <div>
                          <span className="text-[9px] font-bold text-amber-900/70 uppercase block">Father's / Husband's Name</span>
                          <p className="font-bold text-slate-800 text-xs uppercase">{fatherName}</p>
                        </div>
                      )}
                      {address && (
                        <div>
                          <span className="text-[9px] font-bold text-amber-900/70 uppercase block">Address</span>
                          <p className="font-medium text-slate-700 text-[11px] leading-tight line-clamp-2">{address}</p>
                        </div>
                      )}
                      <div className="pt-2 text-center border-t border-amber-300/40">
                        <p className="font-mono font-black text-slate-950 text-base sm:text-lg tracking-[0.25em]">
                          {aadhaarMasked || 'XXXX XXXX 8831'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Physical Aadhaar Card Upload (Mandatory Front & Back) */}
                  <div className="p-3.5 bg-amber-50/70 border border-amber-200/90 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                        <UploadCloud className="w-4 h-4 text-amber-700" />
                        <span>Upload Physical Aadhaar Card <span className="text-rose-500">*</span></span>
                      </div>
                      {aadhaarFrontPreview && aadhaarBackPreview ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Both Sides Attached
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-800 font-bold bg-amber-100/70 px-2 py-0.5 rounded-full">
                          Front & Back Mandatory
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Front Side */}
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">
                          Front Side <span className="text-rose-500">*</span>
                        </span>
                        {!aadhaarFrontPreview ? (
                          <label className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-amber-300 rounded-xl bg-white hover:bg-amber-50/50 cursor-pointer transition-all">
                            <Camera className="w-5 h-5 text-amber-600 mb-1" />
                            <span className="text-[11px] font-bold text-slate-700">Upload Front Side</span>
                            <span className="text-[9px] text-slate-400">Photo / PDF</span>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              capture="environment"
                              onChange={handleAadhaarFrontFileUpload}
                              className="hidden"
                            />
                          </label>
                        ) : (
                          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-2">
                            <div className="flex items-center gap-2 overflow-hidden">
                              {aadhaarFrontPreview.startsWith('data:image') ? (
                                <img
                                  src={aadhaarFrontPreview}
                                  alt="Aadhaar Front"
                                  className="w-10 h-8 object-cover rounded-md border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-8 bg-amber-100 text-amber-700 rounded-md flex items-center justify-center font-bold text-[10px] shrink-0">
                                  PDF
                                </div>
                              )}
                              <span className="text-[11px] font-bold text-slate-800 truncate">Front Ready</span>
                            </div>
                            <label className="text-[11px] font-bold text-[#0d9488] hover:underline cursor-pointer shrink-0">
                              Change
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                capture="environment"
                                onChange={handleAadhaarFrontFileUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Back Side */}
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">
                          Back Side (Address) <span className="text-rose-500">*</span>
                        </span>
                        {!aadhaarBackPreview ? (
                          <label className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-amber-300 rounded-xl bg-white hover:bg-amber-50/50 cursor-pointer transition-all">
                            <Camera className="w-5 h-5 text-amber-600 mb-1" />
                            <span className="text-[11px] font-bold text-slate-700">Upload Back Side</span>
                            <span className="text-[9px] text-slate-400">Photo / PDF</span>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              capture="environment"
                              onChange={handleAadhaarBackFileUpload}
                              className="hidden"
                            />
                          </label>
                        ) : (
                          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-2">
                            <div className="flex items-center gap-2 overflow-hidden">
                              {aadhaarBackPreview.startsWith('data:image') ? (
                                <img
                                  src={aadhaarBackPreview}
                                  alt="Aadhaar Back"
                                  className="w-10 h-8 object-cover rounded-md border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-8 bg-amber-100 text-amber-700 rounded-md flex items-center justify-center font-bold text-[10px] shrink-0">
                                  PDF
                                </div>
                              )}
                              <span className="text-[11px] font-bold text-slate-800 truncate">Back Ready</span>
                            </div>
                            <label className="text-[11px] font-bold text-[#0d9488] hover:underline cursor-pointer shrink-0">
                              Change
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                capture="environment"
                                onChange={handleAadhaarBackFileUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmAadhaar}
                    disabled={aadhaarUploading || !aadhaarFrontPreview || !aadhaarBackPreview}
                    className="w-full h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {aadhaarUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>Uploading Documents...</span>
                      </>
                    ) : (
                      <>
                        <span>Confirm & Continue to Profile</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 5: PERSONAL PROFILE CONFIRMATION & LOAN REQUEST */}
          {step === 5 && (
            <form onSubmit={handleSavePersonalProfile} className="mt-4 space-y-3.5 text-left">
              
              {/* 1. Full Name (Locked from PAN) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    Verified from PAN
                  </span>
                </div>
                <div className="flex items-center h-12 rounded-2xl bg-slate-100/90 border border-slate-200 px-3.5 text-slate-800 cursor-not-allowed select-none">
                  <User className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    readOnly
                    required
                    value={fullName}
                    className="w-full bg-transparent text-sm font-bold uppercase text-slate-800 outline-none cursor-not-allowed"
                  />
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                </div>
              </div>

              {/* 2. Mobile Number & Personal Email Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                    <div className="flex items-center gap-1.5 pr-2 text-slate-700 font-bold text-sm select-none shrink-0">
                      <span>+91</span>
                      <span className="text-slate-300 font-normal">|</span>
                    </div>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10 digit number"
                      className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Personal Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                    <Mail className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="personal@email.com"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 2.1 Alternate Mobile Number & WhatsApp Availability */}
              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/90 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block">
                      Alternate Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                      Backup Contact
                    </span>
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200 px-3.5 focus-within:border-[#0d9488] focus-within:ring-2 focus-within:ring-[#0d9488]/10 transition-all">
                    <div className="flex items-center gap-1.5 pr-2 text-slate-700 font-bold text-sm select-none shrink-0">
                      <span>+91</span>
                      <span className="text-slate-300 font-normal">|</span>
                    </div>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={alternateMobile}
                      onChange={(e) => setAlternateMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="Enter 10-digit alternate number"
                      className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none"
                    />
                    {alternateMobile && alternateMobile.length === 10 && (
                      <span className="text-[11px] font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 shrink-0">
                        Valid
                      </span>
                    )}
                  </div>
                </div>

                {/* WhatsApp Checkbox / Toggle with Icon */}
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200/80 cursor-pointer hover:border-emerald-400 transition-all select-none">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center shrink-0 shadow-xs">
                      <svg className="w-4 h-4 fill-white" viewBox="0 0 24 24">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                      </svg>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        This number is available on WhatsApp
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Receive instant status updates and sanction letter on WhatsApp
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isWhatsapp}
                    onChange={(e) => setIsWhatsapp(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* 3. Date of Birth, Gender & Marital Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Date of Birth <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                    <Calendar className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="date"
                      required
                      value={normalizeDobForInput(dob)}
                      onChange={(e) => setDob(e.target.value)}
                      max={new Date().toISOString().split('T')[0]}
                      className="w-full bg-transparent text-sm font-bold font-mono text-slate-900 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block">
                      Gender <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200 flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-slate-400" />
                      Auto
                    </span>
                  </div>
                  <div className="relative flex items-center h-12 rounded-2xl bg-slate-100/90 border border-slate-200 px-3.5 text-slate-800 cursor-not-allowed select-none">
                    <input
                      type="text"
                      readOnly
                      required
                      value={gender || 'Male'}
                      className="w-full bg-transparent text-sm font-bold text-slate-800 outline-none cursor-not-allowed select-none uppercase"
                    />
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Marital Status <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={maritalStatus}
                    onChange={(e) => setMaritalStatus(e.target.value)}
                    className="w-full h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3 text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-[#0d9488]"
                  >
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {/* 4. Father's / Husband's Name & Mother's Name (Together) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block">
                      Father's / Husband's Name <span className="text-rose-500">*</span>
                    </label>
                    {aadhaarFetching ? (
                      <span className="text-[10px] font-bold text-[#0d9488] bg-pink-50 px-2 py-0.5 rounded-full border border-pink-200 flex items-center gap-1 animate-pulse">
                        <Loader2 className="w-2.5 h-2.5 animate-spin text-[#0d9488]" />
                        Fetching from Aadhaar...
                      </span>
                    ) : fatherLocked && fatherName ? (
                      <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        From Aadhaar (Locked)
                      </span>
                    ) : null}
                  </div>
                  {aadhaarFetching ? (
                    <div className="flex items-center h-12 rounded-2xl bg-pink-50/40 border border-pink-200/70 px-3.5 text-slate-500 transition-all">
                      <Loader2 className="w-4 h-4 text-[#0d9488] animate-spin mr-2 shrink-0" />
                      <span className="text-xs font-medium text-slate-500 truncate">Fetching Father's / Husband's Name...</span>
                      <span className="text-[10px] font-bold text-[#0d9488] ml-auto shrink-0 animate-pulse">Loading</span>
                    </div>
                  ) : (
                    <div className={`flex items-center h-12 rounded-2xl border px-3.5 transition-all ${
                      fatherLocked && fatherName
                        ? 'bg-slate-100/90 border-slate-200 text-slate-800 cursor-not-allowed select-none'
                        : 'bg-[#F1F5F9] border-slate-200/80 focus-within:bg-white focus-within:border-[#0d9488]'
                    }`}>
                      <input
                        type="text"
                        required
                        readOnly={Boolean(fatherLocked && fatherName)}
                        value={fatherName}
                        onChange={(e) => setFatherName(e.target.value.toUpperCase())}
                        placeholder="Father's full name"
                        className={`w-full bg-transparent text-sm font-bold outline-none uppercase ${
                          fatherLocked && fatherName ? 'cursor-not-allowed text-slate-800' : 'text-slate-900'
                        }`}
                      />
                      {fatherLocked && fatherName && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Mother's Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={motherName}
                    onChange={(e) => setMotherName(e.target.value)}
                    placeholder="Mother's full name"
                    className="w-full h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-[#0d9488]"
                  />
                </div>
              </div>

              {/* 5. Residential Address */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Residential Address <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                  <MapPin className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House / Flat No, Street, Locality"
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* 6. Pincode, City & State with Live Auto-Lookup */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block whitespace-nowrap">
                      Pincode <span className="text-rose-500">*</span>
                    </label>
                    {pincodeFetching && <Loader2 className="w-3 h-3 text-[#0d9488] animate-spin" />}
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={pincode}
                      onChange={(e) => handlePincodeChange(e.target.value)}
                      placeholder="e.g. 110001"
                      className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400 tracking-wider"
                    />
                    {pincodeFetching && <Loader2 className="w-4 h-4 text-[#0d9488] animate-spin shrink-0 ml-1" />}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block whitespace-nowrap">
                      City <span className="text-rose-500">*</span>
                    </label>
                    {pincodeFetching && <Loader2 className="w-2.5 h-2.5 text-[#0d9488] animate-spin" />}
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder={pincodeFetching ? 'Auto-fetching City...' : 'Enter City'}
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block whitespace-nowrap">
                      State <span className="text-rose-500">*</span>
                    </label>
                    {pincodeFetching && <Loader2 className="w-2.5 h-2.5 text-[#0d9488] animate-spin" />}
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <input
                      type="text"
                      required
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      placeholder={pincodeFetching ? 'Auto-fetching State...' : 'Enter State'}
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* 7. Residence Type & Residence Since */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Residence Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={residenceType}
                    onChange={(e) => setResidenceType(e.target.value)}
                    className="w-full h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3 text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-[#0d9488]"
                  >
                    <option value="Own home">Own Home</option>
                    <option value="Rented home">Rented</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Residence Since <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                    <Calendar className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="month"
                      required
                      value={residenceSince}
                      onChange={(e) => setResidenceSince(e.target.value)}
                      max={new Date().toISOString().slice(0, 7)}
                      placeholder="YYYY-MM"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* 8. Required Loan Amount */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Required Loan Amount (₹) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                  <IndianRupee className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 50000"
                    className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="w-1/3 h-[50px] rounded-full border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm hover:bg-slate-50 transition-all cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading || aadhaarFetching}
                  className="flex-1 h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : aadhaarFetching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying Aadhaar...</span>
                    </>
                  ) : (
                    <span>Continue to Employment →</span>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 6: EMPLOYMENT WITH UAN AT THE VERY TOP (STRICTLY NON-EDITABLE) */}
          {step === 6 && (
            <form onSubmit={handleSaveEmploymentDetails} className="mt-4 space-y-3.5 text-left">
              
              {/* UAN NUMBER (AT THE VERY TOP - STRICTLY NON-EDITABLE) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Universal Account Number (UAN / EPFO)
                  </label>
                  <span className="text-[10px] font-extrabold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    {uanNumber && uanNumber !== 'Not Available' ? 'EPFO Auto-Fetched' : 'EPFO Checked'} (Non-Editable)
                  </span>
                </div>
                <div className="relative flex items-center h-12 rounded-2xl bg-slate-100/90 border border-slate-200 px-3.5 text-slate-800 cursor-not-allowed select-none">
                  <Award className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={uanNumber || 'Not Available'}
                    placeholder={uanFetching ? 'Discovering UAN from EPFO...' : 'Not Available'}
                    className="w-full bg-transparent text-sm font-bold font-mono text-slate-800 outline-none cursor-not-allowed select-none"
                  />
                  {uanFetching ? (
                    <Loader2 className="w-4 h-4 text-[#0d9488] animate-spin shrink-0 ml-1" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  🔒 Auto-fetched from EPFO database (Non-Editable)
                </p>
              </div>

              {/* Employment Type & Salary Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Employment Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="w-full h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3 text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-[#0d9488]"
                  >
                    <option value="Salaried">Salaried</option>
                    <option value="Self Employed">Self Employed</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Salary Mode <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={salaryMode}
                    onChange={(e) => setSalaryMode(e.target.value)}
                    className="w-full h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3 text-sm font-semibold text-slate-900 outline-none focus:bg-white focus:border-[#0d9488]"
                  >
                    <option value="online">Bank Transfer / Online</option>
                    <option value="cheque">Cheque</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              {/* Monthly Net Salary */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Monthly Net Salary (₹) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488]">
                  <IndianRupee className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 75000"
                    className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </div>

              {/* Company / Employer Name */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Company / Employer Name <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488]">
                  <Building2 className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Tata Consultancy Services"
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              {/* Designation / Role */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Designation / Role <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488]">
                  <Briefcase className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Software Engineer / Executive"
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              {/* Official Corporate Email */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Official Work Email <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488]">
                  <Mail className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="email"
                    required
                    value={officialEmail}
                    onChange={(e) => handleOfficialEmailChange(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
                {officialEmailWarning && (
                  <p className="text-[11px] text-amber-600 font-medium mt-1">
                    ℹ️ {officialEmailWarning}
                  </p>
                )}
              </div>

              {/* Official Workplace / Office Address */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Official Workplace / Office Address <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-start rounded-2xl bg-[#F1F5F9] border border-slate-200/80 p-3.5 focus-within:bg-white focus-within:border-[#0d9488]">
                  <MapPin className="w-4 h-4 text-slate-400 mr-2 mt-0.5 shrink-0" />
                  <textarea
                    required
                    rows={2}
                    value={workAddress}
                    onChange={(e) => setWorkAddress(e.target.value)}
                    placeholder="Building / Tech Park name, Unit / Floor No., Street / Road, Area"
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none resize-none placeholder:font-normal placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Office Pincode, City & State (with Live Auto-Lookup) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block whitespace-nowrap">
                      Office Pincode <span className="text-rose-500">*</span>
                    </label>
                    {workPincodeFetching && <Loader2 className="w-3 h-3 text-[#0d9488] animate-spin" />}
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={workPincode}
                      onChange={handleWorkPincodeChange}
                      placeholder="e.g. 122011"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                    />
                    {workPincodeFetching && (
                      <Loader2 className="w-4 h-4 text-[#0d9488] animate-spin shrink-0 ml-1" />
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1 whitespace-nowrap">
                    Office City <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <input
                      type="text"
                      required
                      value={workCity}
                      onChange={(e) => setWorkCity(e.target.value)}
                      placeholder="Enter Office City"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1 whitespace-nowrap">
                    Office State <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <input
                      type="text"
                      required
                      value={workState}
                      onChange={(e) => setWorkState(e.target.value)}
                      placeholder="Enter Office State"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="w-1/3 h-[50px] rounded-full border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm hover:bg-slate-50 transition-all cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Continue to Bank Details →</span>}
                </button>
              </div>
            </form>
          )}

          {/* STEP 7: BANK ACCOUNT & PENNY-LESS MATCHING */}
          {step === 7 && (
            <form onSubmit={handleSaveBankDetails} className="mt-4 space-y-3.5 text-left">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Account Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                  <Landmark className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="password"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\s+/g, ''))}
                    placeholder="Enter bank account number"
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 font-mono tracking-wider"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Confirm Account Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488] transition-all">
                  <Landmark className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    required
                    value={confirmAccountNumber}
                    onChange={(e) => setConfirmAccountNumber(e.target.value.replace(/\s+/g, ''))}
                    placeholder="Re-enter bank account number"
                    className="w-full bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 font-mono tracking-wider"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    IFSC Code <span className="text-rose-500">*</span>
                  </label>
                  {bankName && (
                    <span className="text-[10px] font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      {bankName}
                    </span>
                  )}
                </div>
                <div className="relative flex items-center h-12 rounded-2xl bg-[#F1F5F9] border border-slate-200/80 px-3.5 focus-within:bg-white focus-within:border-[#0d9488]">
                  <Building2 className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    required
                    maxLength={11}
                    value={ifscCode}
                    onChange={(e) => handleIfscChange(e.target.value)}
                    placeholder="HDFC0001234"
                    className="w-full bg-transparent text-sm font-bold uppercase text-slate-900 outline-none"
                  />
                  {ifscFetching && <Loader2 className="w-4 h-4 text-[#0d9488] animate-spin shrink-0 ml-1" />}
                </div>
              </div>

              {bankBranch && (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600">
                  <span className="font-bold text-slate-800">Branch: </span>{bankBranch}
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(6)}
                  className="w-1/3 h-[50px] rounded-full border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm hover:bg-slate-50 transition-all cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Continue to References →</span>}
                </button>
              </div>
            </form>
          )}

          {/* STEP 8: 2 EMERGENCY REFERENCES */}
          {step === 8 && (
            <form onSubmit={handleSaveReferences} className="mt-4 space-y-4 text-left">
              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Reference 1 (Blood Relative) <span className="text-rose-500">*</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <User className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="text"
                      required
                      value={ref1Name}
                      onChange={(e) => setRef1Name(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                    />
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <Phone className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={ref1Phone}
                      onChange={(e) => setRef1Phone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number *"
                      className="w-full bg-transparent text-sm font-semibold outline-none placeholder:font-normal placeholder:text-slate-400 font-mono tracking-wider text-slate-900"
                    />
                  </div>
                </div>

                <select
                  required
                  value={ref1Relation}
                  onChange={(e) => setRef1Relation(e.target.value)}
                  className="w-full h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-[#0d9488]"
                >
                  <option value="Father">Relationship: Father (Blood Relative)</option>
                  <option value="Mother">Relationship: Mother (Blood Relative)</option>
                  <option value="Brother">Relationship: Brother (Blood Relative)</option>
                  <option value="Sister">Relationship: Sister (Blood Relative)</option>
                  <option value="Spouse">Relationship: Spouse</option>
                </select>
              </div>

              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Reference 2 (Friend / Colleague) <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <User className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="text"
                      required
                      value={ref2Name}
                      onChange={(e) => setRef2Name(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                    />
                  </div>
                  <div className="flex items-center h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 focus-within:border-[#0d9488] transition-all">
                    <Phone className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={ref2Phone}
                      onChange={(e) => setRef2Phone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit mobile number *"
                      className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 font-mono tracking-wider"
                    />
                  </div>
                </div>
                <select
                  required
                  value={ref2Relation}
                  onChange={(e) => setRef2Relation(e.target.value)}
                  className="w-full h-12 rounded-2xl bg-white border border-slate-200/90 px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-[#0d9488]"
                >
                  <option value="Friend">Relationship: Friend</option>
                  <option value="Colleague">Relationship: Colleague</option>
                  <option value="Family">Relationship: Family / Sibling</option>
                </select>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(7)}
                  className="w-1/3 h-[50px] rounded-full border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm hover:bg-slate-50 transition-all cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Continue to Live Selfie →</span>}
                </button>
              </div>
            </form>
          )}

          {/* STEP 9: SMART LIVE CAMERA SELFIE AUTO-CAPTURE */}
          {step === 9 && (
            <div className="mt-4 space-y-4 text-center">
              {/* Camera Video Stream / Captured Image */}
              <div className="relative w-full max-w-[300px] h-[340px] mx-auto rounded-3xl overflow-hidden bg-slate-950 border-4 border-[#0d9488]/40 shadow-2xl flex items-center justify-center">
                {selfieDataUrl ? (
                  <img
                    src={selfieDataUrl}
                    alt="Captured Selfie"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover transform -scale-x-100"
                    />
                    
                    {/* Glowing Oval Face Viewfinder with alignment feedback */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <div className={`w-[190px] h-[240px] rounded-[50%] border-3 transition-all duration-300 ${
                        faceAligned ? 'border-emerald-400 shadow-[0_0_25px_rgba(52,211,153,0.6)]' : 'border-amber-400 border-dashed shadow-[0_0_15px_rgba(251,191,36,0.4)]'
                      } shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]`} />
                      
                      {/* Alignment instruction overlay */}
                      <div className="absolute bottom-4 left-0 right-0 px-3">
                        <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-extrabold backdrop-blur-md transition-all ${
                          faceAligned ? 'bg-emerald-500 text-white' : 'bg-slate-900/80 text-amber-300'
                        }`}>
                          {countdown > 0 ? `Capturing in ${countdown}s... Hold Still!` : faceAligned ? '✓ Face Aligned' : 'Align Face Inside Oval'}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {cameraError && (
                <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl text-xs font-semibold border border-amber-200 text-left">
                  <p>{cameraError}</p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                {!selfieDataUrl ? (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={captureSelfie}
                      className="w-full h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-sm shadow-lg shadow-[#0d9488]/25 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4.5 h-4.5" />
                      <span>Snap Live Selfie Now</span>
                    </button>
                    <label className="w-full h-11 rounded-full border border-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 cursor-pointer">
                      <UploadCloud className="w-4 h-4 text-slate-400" />
                      <span>Upload Photo from Gallery</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelfieDataUrl('');
                        startCamera();
                      }}
                      className="w-1/3 h-[50px] rounded-full border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm hover:bg-slate-50 transition-all cursor-pointer"
                    >
                      Retake
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSelfie}
                      disabled={loading}
                      className="flex-1 h-[50px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Submit Application 🎉</span>}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 10: SUCCESS STATE */}
          {step === 10 && (
            <div className="mt-6 space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-left space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Real-Time Underwriting & BRE Status</span>
                </div>
                <ul className="text-xs text-emerald-700/90 space-y-1.5 pl-5 list-disc">
                  <li>Your application is running through our instant automated BRE scoring engine.</li>
                  <li>Our verification officer is reviewing your KYC and bank statement.</li>
                  <li>Track live sanction letter & disbursal status inside your Customer Portal.</li>
                </ul>
              </div>

              <a
                href="/loan-dashboard"
                className="w-full h-[52px] rounded-full bg-[#0d9488] hover:bg-[#0f766e] active:scale-[0.99] text-white font-extrabold text-base shadow-lg shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-2"
              >
                <span>Go to Loan Dashboard</span>
                <ArrowRight className="w-4.5 h-4.5" />
              </a>
            </div>
          )}

        </div>

        {/* Dynamic Security & Trust Cards */}
        <div className="w-full mt-6">
          <AuthInfoCards />
        </div>
      </div>
    </div>
  );
}
