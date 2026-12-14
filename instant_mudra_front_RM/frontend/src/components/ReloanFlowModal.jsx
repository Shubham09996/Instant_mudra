import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  Zap,
  Banknote,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Camera,
  UploadCloud,
  ChevronRight,
  ArrowLeft,
  Loader2,
  Lock,
  ShieldCheck,
  Building2,
  User,
  Phone,
  HeartHandshake,
  MapPin
} from 'lucide-react';

export default function ReloanFlowModal({
  isOpen,
  onClose,
  data,
  onSuccess
}) {
  if (!isOpen) return null;

  const customer = data?.customer || {};
  const app = data?.application || data?.lead || {};
  const loan = data?.loan || {};
  // Disbursed principal amount from previous cycle
  const disbursedAmount = Number(
    loan?.principal_amount ||
    loan?.disbursed_amount ||
    loan?.amount ||
    app?.approved_amount ||
    app?.loan_amount ||
    app?.sanctioned_amount ||
    data?.disbursedAmount ||
    data?.principalAmount ||
    0
  );

  // Exactly disbursed/settled principal amount + 10% boost
  const previousSettledPrincipal = Number(
    data?.closedLoan?.principal_amount ||
    data?.closedLoan?.approved_amount ||
    data?.closedLoan?.principal ||
    loan?.principal_amount ||
    loan?.principal ||
    disbursedAmount ||
    0
  );

  const defaultMaxLimit = Number(
    previousSettledPrincipal > 0
      ? Math.round(previousSettledPrincipal * 1.10)
      : (
        data?.closedLoan?.next_loan_limit ||
        loan?.next_loan_limit ||
        app?.next_loan_limit ||
        data?.preApprovedReloanLimit ||
        data?.nextLoanLimit ||
        10000
      )
  );

  const minLoanLimit = 1;
  const sliderStep = defaultMaxLimit >= 1000 ? 500 : 1;

  const reloanCycle = data?.reloanCycle || 'R1';
  const rawDailyRoi = Number(loan.daily_roi || loan.interest_rate || app.daily_roi || 0.01);
  const dailyRate = rawDailyRoi > 0.05 
    ? (rawDailyRoi >= 10 ? (rawDailyRoi / 365) / 100 : rawDailyRoi / 100) 
    : (rawDailyRoi || 0.01);

  // Flow Step State
  const [step, setStep] = useState(1); // 1: Amount/Tenure, 2: Employment, 3: References, 4: Selfie, 5: Success
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Amount & Tenure (Defaults exactly to pre-approved 10% increased amount)
  const [selectedAmount, setSelectedAmount] = useState(defaultMaxLimit);
  const [selectedTenure, setSelectedTenure] = useState(30);

  // Sync selectedAmount whenever defaultMaxLimit is ready
  useEffect(() => {
    if (defaultMaxLimit > 0) {
      setSelectedAmount(defaultMaxLimit);
    }
  }, [defaultMaxLimit]);

  // Step 2: Employment & Income (Blank by default)
  const [employmentType, setEmploymentType] = useState('Salaried');
  const [employerName, setEmployerName] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');

  // Step 3: Emergency References (Blank by default)
  const [ref1Name, setRef1Name] = useState('');
  const [ref1Phone, setRef1Phone] = useState('');
  const [ref1Relation, setRef1Relation] = useState('Friend');

  const [ref2Name, setRef2Name] = useState('');
  const [ref2Phone, setRef2Phone] = useState('');
  const [ref2Relation, setRef2Relation] = useState('Colleague');

  // Reset all step inputs to blank when modal is opened
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setError('');
      setEmployerName('');
      setMonthlyIncome('');
      setRef1Name('');
      setRef1Phone('');
      setRef1Relation('Friend');
      setRef2Name('');
      setRef2Phone('');
      setRef2Relation('Colleague');
      setSelfieDataUrl('');
      setSubmittedLead(null);
    }
  }, [isOpen]);

  // Step 4: Live Camera & Geolocation
  const videoRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [faceAligned, setFaceAligned] = useState(false);
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [submittedLead, setSubmittedLead] = useState(null);

  // Financial calculations
  const totalInterest = Math.round(selectedAmount * dailyRate * selectedTenure);
  const totalPayable = selectedAmount + totalInterest;

  // Fetch Geolocation on open
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude);
          setLongitude(pos.coords.longitude);
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, []);

  // Camera Management when Step 4 is reached
  useEffect(() => {
    if (step === 4 && !selfieDataUrl) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [step, selfieDataUrl]);

  const startCamera = async () => {
    setCameraError('');
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera API is not supported on this browser. Please use gallery upload.');
        return;
      }
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 720 },
          height: { ideal: 720 }
        },
        audio: false
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play().catch(() => {});
      }
      setTimeout(() => {
        setFaceAligned(true);
      }, 1000);
    } catch (err) {
      console.warn('Camera permission error:', err);
      setCameraError('Camera access required. Please allow camera permission or choose photo from gallery.');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current) return;
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 640;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/webp', 0.85);
        setSelfieDataUrl(dataUrl);
        stopCamera();
      }
    } catch (err) {
      console.error('Selfie capture error:', err);
      setError('Could not capture frame. Please try again.');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result;
      if (base64) {
        setSelfieDataUrl(String(base64));
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
  };

  // Step Validations
  const handleNextFromStep1 = () => {
    if (!selectedAmount || selectedAmount < 1) {
      setError('Please select a valid loan amount');
      return;
    }
    if (selectedAmount > defaultMaxLimit) {
      setError(`Amount cannot exceed pre-approved limit of ₹${defaultMaxLimit.toLocaleString('en-IN')}`);
      return;
    }
    setError('');
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    if (!employerName.trim()) {
      setError('Please enter your employer / company name');
      return;
    }
    const inc = Number(monthlyIncome);
    if (!inc || inc < 70000) {
      setError('Minimum monthly net salary of ₹70,000 is required to apply.');
      return;
    }
    setError('');
    setStep(3);
  };

  const handleNextFromStep3 = () => {
    const cleanPhone1 = ref1Phone.replace(/\D/g, '').slice(-10);
    const cleanPhone2 = ref2Phone.replace(/\D/g, '').slice(-10);

    if (!ref1Name.trim() || cleanPhone1.length !== 10) {
      setError('Please provide a valid name and 10-digit mobile number for Reference 1');
      return;
    }
    if (!ref2Name.trim() || cleanPhone2.length !== 10) {
      setError('Please provide a valid name and 10-digit mobile number for Reference 2');
      return;
    }
    if (cleanPhone1 === cleanPhone2) {
      setError('Reference 1 and Reference 2 must have different phone numbers');
      return;
    }
    setError('');
    setStep(4);
  };

  // Final Submit Handler
  const handleFinalSubmit = async () => {
    if (!selfieDataUrl) {
      setError('Please capture or upload a live selfie to complete verification');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const userId = customer.id || app.user_id || localStorage.getItem('appUserId') || localStorage.getItem('userId');
      const token = localStorage.getItem('appToken') || localStorage.getItem('token');

      const payload = {
        userId,
        loanAmount: Number(selectedAmount),
        requestedAmount: Number(selectedAmount),
        tenureDays: Number(selectedTenure),
        employmentType,
        employerName,
        monthlyIncome: Number(monthlyIncome),
        reference1Name: ref1Name.trim(),
        reference1Phone: ref1Phone.replace(/\D/g, '').slice(-10),
        reference1Relation: ref1Relation,
        reference2Name: ref2Name.trim(),
        reference2Phone: ref2Phone.replace(/\D/g, '').slice(-10),
        reference2Relation: ref2Relation,
        reference1: {
          name: ref1Name.trim(),
          phone: ref1Phone.replace(/\D/g, '').slice(-10),
          relation: ref1Relation
        },
        reference2: {
          name: ref2Name.trim(),
          phone: ref2Phone.replace(/\D/g, '').slice(-10),
          relation: ref2Relation
        },
        selfie: selfieDataUrl,
        selfieBase64: selfieDataUrl,
        latitude: latitude || undefined,
        longitude: longitude || undefined
      };

      const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const injectedApi = (typeof window !== 'undefined' && window.__BACKEND_API_URL__) ? String(window.__BACKEND_API_URL__).replace(/\/+$/, '') : '';
      const API_BASE_URL = injectedApi || (isLocal ? 'http://localhost:5000/api' : '/api');
      const candidateUrls = [API_BASE_URL];

      let success = false;
      let resJson = null;

      for (const base of candidateUrls) {
        try {
          const res = await fetch(`${base}/onboarding/apply-reloan`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              'x-user-id': String(userId),
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify(payload)
          });
          const parsed = await res.json();
          if (res.ok && (parsed.status === 'success' || parsed.data)) {
            success = true;
            resJson = parsed;
            break;
          }
        } catch (_) {}
      }

      if (success) {
        setSubmittedLead(resJson?.data || { lead_number: resJson?.leadNumber || 'RELOAN-SUCCESS' });
        setStep(5);
        if (onSuccess) {
          setTimeout(() => onSuccess(resJson?.data), 2500);
        }
      } else {
        setError(resJson?.message || 'Failed to submit reloan application. Please try again.');
      }
    } catch (err) {
      console.error('Reloan submission error:', err);
      setError('Network connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 font-sans">
      
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Top Header */}
        <div className="relative px-6 py-5 bg-gradient-to-r from-[#170830] via-[#2f0d46] to-[#0c0419] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-400/30 text-amber-300 flex items-center justify-center font-black">
              <Zap className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-white">Instant Reloan Application</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-teal-500/30 border border-purple-400/40 text-purple-200 text-[10px] font-black tracking-wider uppercase">
                  {reloanCycle} Pre-Approved
                </span>
              </div>
              <p className="text-xs text-slate-300">Fast-Track Direct Underwriting Queue</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress Stepper Bar (Steps 1 to 4) */}
        {step <= 4 && (
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-500 shrink-0">
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step === 1 ? 'bg-purple-700 text-white shadow-sm' : step > 1 ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                {step > 1 ? '✓' : '1'}
              </span>
              <span className={step === 1 ? 'text-purple-900 font-extrabold' : ''}>Amount</span>
            </div>
            <div className="flex-1 max-w-[36px] h-[2px] bg-slate-200 mx-1" />
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step === 2 ? 'bg-purple-700 text-white shadow-sm' : step > 2 ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                {step > 2 ? '✓' : '2'}
              </span>
              <span className={step === 2 ? 'text-purple-900 font-extrabold' : ''}>Work</span>
            </div>
            <div className="flex-1 max-w-[36px] h-[2px] bg-slate-200 mx-1" />
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step === 3 ? 'bg-purple-700 text-white shadow-sm' : step > 3 ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                {step > 3 ? '✓' : '3'}
              </span>
              <span className={step === 3 ? 'text-purple-900 font-extrabold' : ''}>References</span>
            </div>
            <div className="flex-1 max-w-[36px] h-[2px] bg-slate-200 mx-1" />
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step === 4 ? 'bg-purple-700 text-white shadow-sm' : 'bg-slate-200 text-slate-600'
              }`}>
                4
              </span>
              <span className={step === 4 ? 'text-purple-900 font-extrabold' : ''}>Live Selfie</span>
            </div>
          </div>
        )}

        {/* Modal Body Container */}
        <div className="p-6 sm:p-7 overflow-y-auto flex-1 space-y-5">
          
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ================= STEP 1: AMOUNT & TENURE ================= */}
          {step === 1 && (
            <div className="space-y-6">
              
              {/* Pre-Approved Limit Highlight Box */}
              <div className="rounded-2xl p-4 bg-gradient-to-r from-purple-50 to-indigo-50 border border-teal-200 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-700">
                    Pre-Approved Maximum Limit
                  </span>
                  <h3 className="text-2xl font-black text-slate-900">
                    ₹{defaultMaxLimit.toLocaleString('en-IN')}
                  </h3>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Zero Re-KYC
                  </span>
                </div>
              </div>

              {/* Amount Slider & Input */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Select Loan Amount
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-slate-400 font-bold text-sm select-none">₹</span>
                    <input
                      type="number"
                      value={selectedAmount}
                      max={defaultMaxLimit}
                      min={1}
                      step={sliderStep}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSelectedAmount(Math.min(defaultMaxLimit, Math.max(1, val)));
                      }}
                      className="w-36 pl-7 pr-3 h-10 rounded-xl border border-slate-300 text-right font-black text-slate-900 text-base focus:border-purple-600 outline-none"
                    />
                  </div>
                </div>

                <input
                  type="range"
                  min={1}
                  max={defaultMaxLimit}
                  step={sliderStep}
                  value={selectedAmount || defaultMaxLimit}
                  onChange={(e) => setSelectedAmount(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-700"
                />

                <div className="flex justify-between text-[11px] text-slate-500 font-bold">
                  <span>Min: ₹1</span>
                  <span className="text-purple-700 font-black">Selected: ₹{Number(selectedAmount || defaultMaxLimit).toLocaleString('en-IN')}</span>
                  <span>Max: ₹{defaultMaxLimit.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Tenure Selection */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Select Loan Tenure
                  </label>
                  <span className="text-xs font-extrabold text-purple-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                    {selectedTenure} Days Selected
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { days: 15, label: '15 Days', tag: 'Fast Pay', sub: 'Short term' },
                    { days: 30, label: '30 Days', tag: 'Popular', sub: 'Standard 1 Mo' },
                    { days: 45, label: '45 Days', tag: 'Flexi', sub: 'Extended term' },
                    { days: 60, label: '60 Days', tag: 'Max Term', sub: '2 Months Flex' }
                  ].map((t) => (
                    <button
                      key={t.days}
                      type="button"
                      onClick={() => setSelectedTenure(t.days)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        selectedTenure === t.days 
                          ? 'border-purple-600 bg-teal-50/80 ring-2 ring-purple-600/20 shadow-sm' 
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-sm font-black text-slate-900">{t.label}</span>
                        {selectedTenure === t.days ? (
                          <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                        ) : (
                          <span className="text-[9px] font-bold text-slate-400 uppercase">{t.tag}</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium">{t.sub}</p>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextFromStep1}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white font-extrabold text-sm shadow-lg shadow-purple-700/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue to Employment Details</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ================= STEP 2: EMPLOYMENT & INCOME ================= */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Employment & Income Details</h3>
                <p className="text-xs text-slate-500 mt-0.5">Please provide your current workplace and income details</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Employment Type</label>
                  <div className="grid grid-cols-2 gap-3">
                    {['Salaried', 'Self-Employed'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setEmploymentType(type)}
                        className={`h-12 px-4 rounded-xl border text-xs sm:text-sm font-bold transition-all flex items-center justify-center cursor-pointer ${
                          employmentType === type
                            ? 'border-teal-600 bg-teal-50 text-teal-900 ring-2 ring-teal-600/20 shadow-sm'
                            : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Employer / Company Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-xl bg-white border border-slate-300 px-3.5 focus-within:border-purple-600 focus-within:ring-2 focus-within:ring-purple-600/20 transition-all">
                    <Building2 className="w-5 h-5 text-slate-400 shrink-0 mr-2.5" />
                    <input
                      type="text"
                      value={employerName}
                      onChange={(e) => setEmployerName(e.target.value)}
                      placeholder="e.g. Tata Consultancy Services"
                      className="w-full h-full bg-transparent text-sm font-bold text-slate-900 outline-none border-none p-0 focus:ring-0 placeholder:text-slate-400 placeholder:font-normal"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Monthly In-hand Salary (₹) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center h-12 rounded-xl bg-white border border-slate-300 px-3.5 focus-within:border-purple-600 focus-within:ring-2 focus-within:ring-purple-600/20 transition-all">
                    <span className="w-5 text-center text-slate-400 font-bold text-base shrink-0 mr-2.5 select-none leading-none">₹</span>
                    <input
                      type="number"
                      value={monthlyIncome}
                      onChange={(e) => setMonthlyIncome(e.target.value)}
                      placeholder="e.g. 75000 (Min ₹70,000)"
                      className="w-full h-full bg-transparent text-sm font-bold text-slate-900 outline-none border-none p-0 focus:ring-0 placeholder:text-slate-400 placeholder:font-normal"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="h-12 w-12 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer transition-all shrink-0 shadow-sm"
                  title="Back"
                >
                  <ArrowLeft className="w-5 h-5 text-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep2}
                  className="flex-1 h-12 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white font-extrabold text-sm shadow-lg shadow-purple-700/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <span>Continue to References</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 3: EMERGENCY REFERENCES ================= */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">2 Emergency Contacts</h3>
                <p className="text-xs text-slate-500 mt-0.5">Please provide 2 active contact references for application verification</p>
              </div>

              {/* Reference 1 */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-purple-700 text-white flex items-center justify-center text-[10px] font-bold">1</span>
                  <span className="text-xs font-extrabold text-slate-900">Reference 1</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={ref1Name}
                      onChange={(e) => setRef1Name(e.target.value)}
                      placeholder="Contact Name"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-purple-600 outline-none bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Mobile Number (10 Digits)</label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={ref1Phone}
                      onChange={(e) => setRef1Phone(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-purple-600 outline-none bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Relationship</label>
                  <select
                    value={ref1Relation}
                    onChange={(e) => setRef1Relation(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-purple-600 outline-none bg-white cursor-pointer"
                  >
                    <option value="Friend">Friend</option>
                    <option value="Colleague">Colleague</option>
                    <option value="Brother">Brother</option>
                    <option value="Sister">Sister</option>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Relative">Relative</option>
                  </select>
                </div>
              </div>

              {/* Reference 2 */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-indigo-700 text-white flex items-center justify-center text-[10px] font-bold">2</span>
                  <span className="text-xs font-extrabold text-slate-900">Reference 2</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={ref2Name}
                      onChange={(e) => setRef2Name(e.target.value)}
                      placeholder="Contact Name"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-purple-600 outline-none bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Mobile Number (10 Digits)</label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={ref2Phone}
                      onChange={(e) => setRef2Phone(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543211"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-purple-600 outline-none bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Relationship</label>
                  <select
                    value={ref2Relation}
                    onChange={(e) => setRef2Relation(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-purple-600 outline-none bg-white cursor-pointer"
                  >
                    <option value="Colleague">Colleague</option>
                    <option value="Friend">Friend</option>
                    <option value="Brother">Brother</option>
                    <option value="Sister">Sister</option>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Relative">Relative</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="h-12 w-12 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer transition-all shrink-0 shadow-sm"
                  title="Back"
                >
                  <ArrowLeft className="w-5 h-5 text-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep3}
                  className="flex-1 h-12 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white font-extrabold text-sm shadow-lg shadow-purple-700/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <span>Continue to Live Selfie</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 4: LIVE SELFIE ================= */}
          {step === 4 && (
            <div className="space-y-4 text-center">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Live Selfie & Liveness Verification</h3>
                <p className="text-xs text-slate-500 mt-0.5">Please look straight into the camera to complete authorization</p>
              </div>

              {/* Video stream container */}
              <div className="relative w-full max-w-[280px] h-[320px] mx-auto rounded-3xl overflow-hidden bg-slate-950 border-4 border-purple-500/30 shadow-2xl flex items-center justify-center">
                {selfieDataUrl ? (
                  <img
                    src={selfieDataUrl}
                    alt="Live Selfie"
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

                    {/* Glowing Viewfinder */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <div className={`w-[180px] h-[220px] rounded-[50%] border-3 transition-all duration-300 ${
                        faceAligned ? 'border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.6)]' : 'border-amber-400 border-dashed'
                      } shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]`} />

                      <div className="absolute bottom-3 left-0 right-0 px-3">
                        <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-extrabold backdrop-blur-md ${
                          faceAligned ? 'bg-emerald-500 text-white' : 'bg-slate-900/80 text-amber-300'
                        }`}>
                          {faceAligned ? '✓ Face Position Good' : 'Align Face in Oval'}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {cameraError && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-semibold text-left">
                  {cameraError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                {!selfieDataUrl ? (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={captureSelfie}
                      className="w-full py-3.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-sm shadow-lg shadow-purple-700/25 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Snap Live Selfie Now</span>
                    </button>

                    <label className="w-full py-2.5 rounded-2xl border border-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 cursor-pointer">
                      <UploadCloud className="w-4 h-4 text-slate-400" />
                      <span>Upload Photo from Device</span>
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
                      className="w-1/3 py-3 rounded-2xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      Retake
                    </button>
                    <button
                      type="button"
                      onClick={handleFinalSubmit}
                      disabled={loading}
                      className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-700 to-indigo-700 text-white font-extrabold text-sm shadow-lg shadow-purple-700/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Submitting Application...</span>
                        </>
                      ) : (
                        <span>Submit Reloan Application 🎉</span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 5: SUCCESS STATE ================= */}
          {step === 5 && (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto animate-bounce">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <span className="inline-block px-3 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-black uppercase tracking-wider mb-2">
                  {reloanCycle} Application Submitted
                </span>
                <h3 className="text-2xl font-black text-slate-900">
                  Reloan Under Credit Review!
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-2 leading-relaxed">
                  Your application for <strong>₹{selectedAmount.toLocaleString('en-IN')}</strong> has been submitted directly to the Credit Underwriting queue. Your background bureau report is being compiled.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-w-sm mx-auto text-left text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Application Number:</span>
                  <span className="font-mono font-bold text-slate-900">{submittedLead?.lead_number || 'LEAD-RELOAN'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Assigned Department:</span>
                  <span className="font-bold text-purple-700">Credit Assessment Team</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Status:</span>
                  <span className="font-bold text-emerald-700">SENT_TO_CREDIT</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onSuccess) onSuccess();
                }}
                className="w-full max-w-sm mx-auto py-3.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-sm shadow-md cursor-pointer"
              >
                Go to Application Tracker →
              </button>
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
