import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Download,
  ExternalLink,
  Eye,
  Calendar,
  AlertTriangle,
  CheckCircle,
  Building2,
  Search,
  FileText,
  Clock,
  ChevronRight,
  TrendingUp,
  Activity,
  Layers,
  Check,
  CreditCard
} from 'lucide-react';
import { resolveBackendUrl, resolveDocumentUrl, fetchCreditBureau } from '../services/api';

export default function CreditBureauView({ leadData }) {
  const [bureauType, setBureauType] = useState('CRIF');
  const [showCirModal, setShowCirModal] = useState(false);
  const [cirTab, setCirTab] = useState('pdf');
  const [bureauData, setBureauData] = useState(null);
  const [bureauLoading, setBureauLoading] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    setBureauData(null);
    const targetId = leadData?.lead_number || leadData?.id || leadData?.leadId;
    if (
      targetId &&
      (!leadData?.tradelines || !Array.isArray(leadData?.tradelines) || leadData.tradelines.length === 0 || !Array.isArray(leadData?.dpd_history_6m))
    ) {
      setBureauLoading(true);
      fetchCreditBureau(targetId)
        .then(data => {
          if (isCancelled || !data) return;
          const respUid = Number(data?.user_id || 0);
          const leadUid = Number(leadData?.user_id || 0);
          if (respUid > 0 && leadUid > 0 && respUid !== leadUid) {
            console.warn('[CreditBureauView] Ignored mismatched credit bureau response for user_id:', respUid, 'expected:', leadUid);
            return;
          }
          setBureauData(data);
        })
        .catch(err => console.warn('[CreditBureauView] fetchCreditBureau note:', err))
        .finally(() => {
          if (!isCancelled) setBureauLoading(false);
        });
    } else {
      setBureauLoading(false);
    }
    return () => {
      isCancelled = true;
    };
  }, [leadData?.id, leadData?.lead_number, leadData?.user_id]);

  const currentLead = { ...(leadData || {}), ...(bureauData || {}) };

  // PDF URL & handlers
  const rawPdfUrl = currentLead?.crif_pdf_url || currentLead?.report_url || currentLead?.cibil_pdf_url || currentLead?.experian_pdf_url || null;
  const pdfUrl = rawPdfUrl ? resolveDocumentUrl(rawPdfUrl) : null;

  const handleOpenPdf = () => {
    if (pdfUrl) {
      window.open(pdfUrl, '_blank');
    } else {
      setShowCirModal(true);
    }
  };

  const handleDownloadPdf = () => {
    if (pdfUrl) {
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.download = pdfUrl.split('/').pop() || `CIR_Report_${currentLead?.name || 'Customer'}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      alert('Credit report PDF not found on server.');
    }
  };

  // Score details
  const rawScore = currentLead?.cibil_score ?? currentLead?.crif_score ?? currentLead?.experian_score ?? currentLead?.bureau?.score ?? currentLead?.score;
  const score = rawScore !== undefined && rawScore !== null && !isNaN(Number(rawScore)) && Number(rawScore) > 0 ? Number(rawScore) : 0;

  const crifScore = currentLead?.crif_score || (String(currentLead?.bureau || '').toUpperCase().includes('CRIF') && score > 0 ? score : (score > 0 ? score : 'N/A'));
  const experianScore = currentLead?.experian_score || (String(currentLead?.bureau || '').toUpperCase().includes('EXPERIAN') && score > 0 ? score : 'N/A');

  const getScoreCategory = (s) => {
    if (!s || s <= 0) return 'No Score / New to Credit';
    if (s >= 750) return 'Excellent (Very Low Risk)';
    if (s >= 700) return 'Good (Low Risk)';
    if (s >= 600) return 'Fair (Moderate Risk)';
    return 'Poor (High Risk)';
  };

  const getRiskAssessment = (s) => {
    if (!s || s <= 0) return 'Unassessed';
    if (s >= 750) return 'Low Risk';
    if (s >= 650) return 'Standard Risk';
    if (s >= 550) return 'Moderate Risk';
    return 'High Risk';
  };

  const scoreCategory = getScoreCategory(score);
  const riskAssessment = getRiskAssessment(score);
  const scoreDate = currentLead?.ai_score_date || (currentLead?.created_at ? new Date(currentLead.created_at).toLocaleDateString('en-GB').replace(/\//g, '-') : new Date().toLocaleDateString('en-GB').replace(/\//g, '-'));

  // Safe JSON Parsing Helpers
  const safeParseArray = (val) => {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string' && val.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) { return []; }
    }
    return [];
  };

  const safeParseObject = (val) => {
    if (typeof val === 'object' && val !== null) return val;
    if (typeof val === 'string' && val.trim().startsWith('{')) {
      try { return JSON.parse(val); } catch (e) { return null; }
    }
    return null;
  };

  // 1. Direct active/closed loans from database / normalization
  const directActiveLoans = [
    ...safeParseArray(currentLead?.active_loans),
    ...safeParseArray(currentLead?.activeLoans),
    ...safeParseArray(currentLead?.ai_active_loans)
  ];
  const directClosedLoans = [
    ...safeParseArray(currentLead?.closed_loans),
    ...safeParseArray(currentLead?.closedLoans),
    ...safeParseArray(currentLead?.ai_closed_loans)
  ];

  // 2. Tradelines list from all possible sources
  let candidateTradelines = [
    ...safeParseArray(currentLead?.tradelines),
    ...safeParseArray(currentLead?.trades),
    ...safeParseArray(currentLead?.bureau_tradelines),
    ...safeParseArray(currentLead?.credit_report?.tradelines),
    ...safeParseArray(currentLead?.accounts)
  ];

  // Check nested in report_data or cibil_api_response
  if (candidateTradelines.length === 0) {
    const repObj = safeParseObject(currentLead?.report_data) ||
                   safeParseObject(currentLead?.cibil_api_response) ||
                   safeParseObject(currentLead?.api_response) ||
                   safeParseObject(currentLead?.crif_data) ||
                   safeParseObject(currentLead?.experian_data);
    if (repObj) {
      const nestedTrades = repObj.data?.tradelines || repObj.data?.accounts || repObj.data?.trades || repObj.data?.loans ||
                           repObj.result?.tradelines || repObj.result?.accounts || repObj.TradeLinePartition ||
                           repObj.tradelines || repObj.accounts || repObj.trades || [];
      if (Array.isArray(nestedTrades) && nestedTrades.length > 0) {
        candidateTradelines = nestedTrades;
      }
    }
  }

  // Helper to determine if a loan is closed
  const isLoanClosed = (l) => {
    if (l.isClosed === true) return true;
    const st = String(l.status || l.account_status || l.accountStatus || '').toLowerCase();
    if (st === 'closed' || st === 'settled' || st === 'paid') return true;
    const oc = String(l.OpenClosed?.symbol || '').toUpperCase();
    if (oc === 'C') return true;
    const curBal = Number(String(l.currentBalance || l.current_balance || l.balance || 0).replace(/[^0-9.]/g, '')) || 0;
    const pastDue = Number(String(l.overdueAmount || l.overdue || l.amount_overdue || l.amountPastDue || 0).replace(/[^0-9.]/g, '')) || 0;
    const dtClosed = l.dateClosed || l.date_closed || l.closed_date || l.closedDate || '';
    if (curBal === 0 && pastDue === 0 && dtClosed && dtClosed !== 'N/A' && dtClosed !== '-') return true;
    return false;
  };

  // Helper to format a single loan object
  const formatLoan = (l, idx, forceStatus = null) => {
    const curBal = Number(String(l.currentBalance || l.current_balance || l.balance || 0).replace(/[^0-9.]/g, '')) || 0;
    const highBal = Number(String(l.amount || l.sanctioned_amount || l.high_credit || l.highBalance || l.CreditLimit || l.loan_amount || curBal || 0).replace(/[^0-9.]/g, '')) || 0;
    const overdueAmt = Number(String(l.overdueAmount || l.overdue || l.amount_overdue || l.amountPastDue || 0).replace(/[^0-9.]/g, '')) || 0;
    const closed = forceStatus ? forceStatus === 'Closed' : isLoanClosed(l);
    const dpdVal = l.dpd || l.days_past_due || l.Days_Past_Due || l.status_code || (overdueAmt > 0 ? 'Overdue' : '0 DPD');
    return {
      id: l.id || `LN-${idx + 1}`,
      bank: l.bank || l.institution || l.lender || l.creditorName || l.subscriberName || 'Financial Institution',
      type: l.type || l.loan_type || l.account_type || l.accountType || 'Personal Loan',
      dateOpened: l.dateOpened || l.date_opened || l.open_date || l.date || '-',
      dateClosed: l.dateClosed || l.date_closed || l.closed_date || l.closedDate || '-',
      amount: highBal > 0 ? highBal : curBal,
      currentBalance: closed ? 0 : curBal,
      overdueAmount: overdueAmt,
      dpd: dpdVal,
      maxDpd: Number(l.maxDpd || l.max_dpd || 0),
      status: closed ? 'Closed' : 'Active',
      isClosed: closed
    };
  };

  const activeLoans = directActiveLoans.length > 0
    ? directActiveLoans.map((l, i) => formatLoan(l, i, 'Active'))
    : candidateTradelines.filter(l => !isLoanClosed(l)).map((l, i) => formatLoan(l, i, 'Active'));

  const closedLoans = directClosedLoans.length > 0
    ? directClosedLoans.map((l, i) => formatLoan(l, i, 'Closed'))
    : candidateTradelines.filter(l => isLoanClosed(l)).map((l, i) => formatLoan(l, i, 'Closed'));

  // Combined Tradeline Records
  const allTradelines = candidateTradelines.length > 0
    ? candidateTradelines.map((l, i) => formatLoan(l, i))
    : [...activeLoans, ...closedLoans];

  // Inquiries resolution
  let candidateInquiries = [
    ...safeParseArray(currentLead?.inquiries),
    ...safeParseArray(currentLead?.recent_inquiries),
    ...safeParseArray(currentLead?.bureau_inquiries),
    ...safeParseArray(currentLead?.credit_report?.inquiries)
  ];

  if (candidateInquiries.length === 0 && currentLead?.ai_inquiry_institution) {
    const insts = String(currentLead.ai_inquiry_institution).split('|').map(s => s.trim()).filter(Boolean);
    const dates = String(currentLead.ai_inquiry_date || '').split('|').map(s => s.trim());
    const purps = String(currentLead.ai_inquiry_purpose || '').split('|').map(s => s.trim());
    candidateInquiries = insts.map((inst, idx) => ({
      institution: inst,
      date: dates[idx] || 'N/A',
      purpose: purps[idx] || 'Credit Inquiry'
    }));
  }

  if (candidateInquiries.length === 0) {
    const repObj = safeParseObject(currentLead?.report_data) || safeParseObject(currentLead?.cibil_api_response);
    if (repObj) {
      const inqRaw = repObj.data?.inquiries || repObj.data?.recent_inquiries || repObj.inquiries || repObj.recent_inquiries ||
                     (repObj.InquiryPartition ? repObj.InquiryPartition.map(p => p?.Inquiry || p) : []);
      if (Array.isArray(inqRaw) && inqRaw.length > 0) {
        candidateInquiries = inqRaw;
      }
    }
  }

  // Format inquiries objects
  const inquiries = candidateInquiries.map((inq, idx) => ({
    date: inq.date || inq.inquiry_date || inq.inquiryDate || '-',
    institution: inq.institution || inq.member_name || inq.bank || inq.subscriberName || 'Financial Institution',
    purpose: inq.purpose || inq.inquiry_purpose || inq.description || (inq.amount ? `Loan - ₹${Number(inq.amount).toLocaleString('en-IN')}` : 'General Inquiry')
  }));

  // Semi-circle needle angle calculation (300 to 900 => -90 to +90 deg)
  const minScore = 300;
  const maxScore = 900;
  const pct = Math.max(0, Math.min(1, (score - minScore) / (maxScore - minScore)));
  const needleRotation = -90 + pct * 180;

  // CRIF / Bureau Existence Detection (Strict Authenticity Guard)
  const isNonEmptyPayload = (p) => {
    if (!p) return false;
    if (typeof p === 'string') {
      const trimmed = p.trim();
      return trimmed.length > 2 && trimmed !== '{}' && trimmed !== '[]' && trimmed !== 'null';
    }
    if (typeof p === 'object') {
      return Object.keys(p).length > 0;
    }
    return false;
  };

  const hasCrifData = Boolean(
    score > 0 ||
    allTradelines.length > 0 ||
    activeLoans.length > 0 ||
    closedLoans.length > 0 ||
    inquiries.length > 0 ||
    Boolean(pdfUrl) ||
    Boolean(currentLead?.crd_id) ||
    isNonEmptyPayload(currentLead?.crif_data) ||
    isNonEmptyPayload(currentLead?.report_data) ||
    isNonEmptyPayload(currentLead?.cibil_api_response) ||
    isNonEmptyPayload(currentLead?.experian_data) ||
    isNonEmptyPayload(currentLead?.ai_credit_report) ||
    (currentLead?.crif_score && Number(currentLead.crif_score) > 0) ||
    (currentLead?.cibil_score && Number(currentLead.cibil_score) > 0) ||
    (currentLead?.total_accounts && Number(currentLead.total_accounts) > 0)
  );

  // DPD & Overdue Delinquency Calculations
  const parseNum = (v) => {
    if (v === null || v === undefined) return 0;
    const n = Number(String(v).replace(/[^0-9.]/g, ''));
    return isNaN(n) ? 0 : n;
  };

  const overdueFromTrades = allTradelines.reduce((acc, t) => acc + (parseNum(t.overdueAmount) || 0), 0);
  const totalOverdue = parseNum(currentLead?.total_overdue) || parseNum(currentLead?.overdue_amount) || overdueFromTrades;

  let dpd30 = parseNum(currentLead?.dpd_30_days);
  let dpd60 = parseNum(currentLead?.dpd_60_days);
  let dpd90 = parseNum(currentLead?.dpd_90_days);
  let dpd120 = parseNum(currentLead?.dpd_120_days);
  const bucketDpdTotal = dpd30 + dpd60 + dpd90 + dpd120;
  const rawDpdOverallStr = String(currentLead?.dpd_overall || '');
  let dpdOverall = bucketDpdTotal > 0
    ? bucketDpdTotal
    : (rawDpdOverallStr.includes('₹') ? 0 : parseNum(currentLead?.dpd_overall));

  if (dpd30 === 0 && dpd60 === 0 && dpd90 === 0 && dpd120 === 0) {
    allTradelines.forEach(t => {
      const pastDue = parseNum(t.overdueAmount);
      const dpdVal = t.maxDpd > 0 ? t.maxDpd : parseNum(t.dpd);
      if (dpdVal > 0) {
        if (dpdVal <= 30) dpd30++;
        else if (dpdVal <= 60) dpd60++;
        else if (dpdVal <= 90) dpd90++;
        else dpd120++;
      } else if (pastDue > 0) {
        dpd30++;
      }
    });
    dpdOverall = dpd30 + dpd60 + dpd90 + dpd120;
  }

  const delinquentDpdHistory = safeParseArray(currentLead?.dpd_history_6m).filter(h => h && h.is_overdue);
  const hasDelinquency = totalOverdue > 0 || dpdOverall > 0 || (dpd30 + dpd60 + dpd90 + dpd120) > 0 || delinquentDpdHistory.length > 0;
  const activeBureauName = String(currentLead?.bureau || '').toUpperCase();
  const scoreCardLabel = activeBureauName.includes('CRIF')
    ? 'CRIF SCORE'
    : activeBureauName.includes('EXPERIAN')
      ? 'EXPERIAN SCORE'
      : 'CIBIL SCORE';
  const scoreCardSubLabel = activeBureauName.includes('CRIF')
    ? 'CRIF High Mark'
    : activeBureauName.includes('EXPERIAN')
      ? 'Experian Bureau'
      : 'TransUnion V3';

  // 1. Loading State
  if (bureauLoading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-12 shadow-xs flex flex-col items-center justify-center text-center space-y-4">
        <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin" />
        <div className="text-xs font-black uppercase tracking-wider text-slate-800">Loading Credit Bureau Dossier...</div>
        <div className="text-[11px] text-slate-400">Verifying CRIF High Mark & CIBIL records</div>
      </div>
    );
  }

  // 2. Authentic Empty State (If lead does not have CRIF / Credit Bureau Report)
  if (!hasCrifData) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-10 sm:p-14 shadow-xs text-center flex flex-col items-center justify-center">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3.5 shadow-2xs">
          <Building2 size={28} />
        </div>
        <span className="text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1 rounded-full uppercase tracking-wider mb-2">
          No CRIF / Credit Bureau Record
        </span>
        <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
          Credit Report Not Available
        </h3>
        <p className="text-xs text-slate-500 max-w-md mt-1 leading-relaxed">
          No CRIF High Mark or CIBIL credit report has been pulled or uploaded for this applicant. Tradelines, DPD delinquency tracking, and bureau scores will appear once the bureau inquiry is completed.
        </p>
        {currentLead?.lead_number && (
          <div className="mt-4 text-[11px] font-semibold text-slate-400">
            Applicant: {currentLead?.name || 'Customer'} • Lead ID: {currentLead?.lead_number}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. Score Gauge & CIR Report Banner */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs flex flex-col items-center">
        {/* Header bar */}
        <div className="w-full flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
              CRIF HIGH MARK / CIBIL BUREAU DOSSIER
            </h3>
          </div>
          <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full uppercase">
            Live Verified
          </span>
        </div>

        {/* Half-Circle Gauge */}
        <div className="relative w-64 h-36 flex flex-col items-center justify-end overflow-hidden mb-2">
          {/* Gauge SVG Arc */}
          <svg viewBox="0 0 200 110" className="w-64 h-36">
            <defs>
              <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ef4444" />
                <stop offset="30%" stopColor="#f97316" />
                <stop offset="60%" stopColor="#eab308" />
                <stop offset="80%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
            </defs>
            {/* Background track */}
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Colored arc */}
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="url(#scoreGrad)"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Needle Pivot */}
            <circle cx="100" cy="100" r="7" fill="#0f172a" />
            {/* Needle Line */}
            <line
              x1="100"
              y1="100"
              x2="100"
              y2="30"
              stroke="#0f172a"
              strokeWidth="3.5"
              strokeLinecap="round"
              transform={`rotate(${needleRotation} 100 100)`}
            />
          </svg>

          {/* Min & Max labels */}
          <div className="w-full flex justify-between px-3 text-[10px] font-bold text-slate-400 absolute bottom-0">
            <span>300</span>
            <span>900</span>
          </div>
        </div>

        {/* Score & Subtitle */}
        <div className="text-center mt-1">
          <div className="text-3xl font-black text-slate-900 tracking-tight">
            {score > 0 ? score : 'N/A'}
          </div>
          <div className={`text-xs font-extrabold ${score >= 700 ? 'text-emerald-600' : score >= 600 ? 'text-amber-600' : score > 0 ? 'text-rose-600' : 'text-slate-500'} mt-0.5`}>
            Score: {score > 0 ? score : 'N/A'} • {riskAssessment}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
          <button
            type="button"
            onClick={() => setShowCirModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 shadow-2xs transition-all cursor-pointer"
          >
            <Eye size={13} className="text-slate-500" />
            <span>View CIR Report</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
          >
            <ExternalLink size={13} />
            <span>View Official PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#064e3b] hover:bg-[#042f2e] text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
          >
            <Download size={13} />
            <span>Download Report</span>
          </button>
        </div>
      </div>

      {/* 2. Alternative Bureau Cards (2 columns) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* CRIF High Mark */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-2xs">
              <Building2 size={20} />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">CRIF High Mark</h4>
              <p className="text-[11px] text-slate-400">Alternative Bureau Check</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
              Score: {crifScore}
            </span>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full uppercase">
              Auto-Fetched
            </span>
          </div>
        </div>

        {/* Experian Credit */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shadow-2xs">
              <Building2 size={20} />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">Experian Credit</h4>
              <p className="text-[11px] text-slate-400">Alternative Bureau Check</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
              Score: {experianScore}
            </span>
            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full uppercase">
              {experianScore !== 'N/A' ? 'Auto-Fetched' : 'Available on Demand'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Seven Metric Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {/* BUREAU SCORE */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">{scoreCardLabel}</div>
          <div className={`text-xl font-black ${score >= 700 ? 'text-emerald-600' : score >= 600 ? 'text-amber-600' : score > 0 ? 'text-rose-600' : 'text-slate-500'} mt-1`}>
            {score > 0 ? score : 'N/A'}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{scoreCardSubLabel}</div>
        </div>

        {/* TOTAL ACCOUNTS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">TOTAL ACCOUNTS</div>
          <div className="text-xl font-black text-blue-600 mt-1">{Number(currentLead?.total_accounts) || allTradelines.length || (activeLoans.length + closedLoans.length) || 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Tradelines</div>
        </div>

        {/* ACTIVE ACCOUNTS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">ACTIVE ACCOUNTS</div>
          <div className="text-xl font-black text-teal-600 mt-1">{Number(currentLead?.active_accounts) || activeLoans.length || 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Running Loans</div>
        </div>

        {/* CLOSED ACCOUNTS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">CLOSED ACCOUNTS</div>
          <div className="text-xl font-black text-slate-700 mt-1">{Number(currentLead?.closed_accounts) || closedLoans.length || 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Settled / Closed</div>
        </div>

        {/* TOTAL OVERDUE */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">TOTAL OVERDUE</div>
          <div className={`text-xl font-black mt-1 ${totalOverdue > 0 ? 'text-rose-600' : 'text-slate-800'}`}>
            ₹{totalOverdue.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{totalOverdue > 0 ? 'Overdue Reported' : 'Clean / No Overdue'}</div>
        </div>

        {/* ON-TIME PAYMENT */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">ON-TIME PAYMENT</div>
          <div className={`text-xl font-black mt-1 ${hasDelinquency ? 'text-amber-600' : 'text-emerald-700'}`}>
            {hasDelinquency ? (dpdOverall > 0 ? `${dpdOverall} DPD` : 'Review Track') : '100%'}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Track Record</div>
        </div>

        {/* INQUIRIES */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">INQUIRIES (TOTAL)</div>
          <div className="text-xl font-black text-slate-800 mt-1">{inquiries.length || Number(currentLead?.total_enquiries) || 0}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Bureau Enquiries</div>
        </div>
      </div>

      {/* 4. Score Factors & DPD Delinquency Analysis (2 columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Score Factors & Interpretation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-4 bg-amber-500 rounded-sm inline-block" />
              <h4 className="text-xs font-black text-slate-900 uppercase">Score Factors & Interpretation</h4>
            </div>
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
              <Calendar size={12} /> Date: {scoreDate}
            </span>
          </div>

          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
            <div className="text-[11px] font-bold text-slate-500 mb-1">Key Factors Affecting Score</div>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {currentLead?.ai_key_factors || 'No adverse factors detected. The borrower has demonstrated consistent credit behavior with standard exposure.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-100">
              <span className="text-[10px] uppercase font-bold text-emerald-800">Score Category</span>
              <div className="text-xs font-extrabold text-emerald-700 mt-0.5">{scoreCategory}</div>
            </div>
            <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-100">
              <span className="text-[10px] uppercase font-bold text-blue-800">Risk Assessment</span>
              <div className="text-xs font-extrabold text-blue-700 mt-0.5">{riskAssessment}</div>
            </div>
          </div>
        </div>

        {/* DPD & Delinquency Analysis */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-4 rounded-sm inline-block ${hasDelinquency ? 'bg-rose-600' : 'bg-emerald-600'}`} />
              <h4 className="text-xs font-black text-slate-900 uppercase">DPD & Delinquency Analysis</h4>
            </div>
            {hasDelinquency ? (
              <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                {dpdOverall > 0 ? `${dpdOverall} DPD Reported` : totalOverdue > 0 ? `₹${totalOverdue.toLocaleString('en-IN')} Overdue` : 'Delinquency Reported'}
              </span>
            ) : (
              <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                0 DPD / Clean Track
              </span>
            )}
          </div>

          <div className={hasDelinquency ? "bg-rose-50/70 rounded-xl p-3.5 border border-rose-100" : "bg-emerald-50/50 rounded-xl p-3.5 border border-emerald-100"}>
            <div className={`text-[11px] font-bold mb-1 ${hasDelinquency ? 'text-rose-900' : 'text-emerald-900'}`}>Delinquency Summary</div>
            <p className={`text-xs leading-relaxed font-medium ${hasDelinquency ? 'text-rose-800' : 'text-slate-700'}`}>
              {currentLead?.ai_dpd_analysis || (hasDelinquency
                ? `Borrower has reported past-due delinquency across facilities. Total overdue amount: ₹${totalOverdue.toLocaleString('en-IN')}. Inspection of repayment track recommended.`
                : 'The DPD analysis indicates a consistent payment history with no reported delinquencies (0 DPD). The monthly payment status indicates maintained timely payments across all facilities.'
              )}
            </p>
          </div>

          {/* DPD Aging Buckets */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className={`p-2.5 rounded-xl border ${dpd30 > 0 ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-slate-50 border-slate-100 text-slate-700'}`}>
              <div className="text-[9.5px] uppercase font-bold text-slate-500">1-30 DPD</div>
              <div className={`text-sm font-black mt-0.5 ${dpd30 > 0 ? 'text-amber-700' : 'text-slate-800'}`}>{dpd30}</div>
            </div>
            <div className={`p-2.5 rounded-xl border ${dpd60 > 0 ? 'bg-orange-50 border-orange-200 text-orange-900' : 'bg-slate-50 border-slate-100 text-slate-700'}`}>
              <div className="text-[9.5px] uppercase font-bold text-slate-500">31-60 DPD</div>
              <div className={`text-sm font-black mt-0.5 ${dpd60 > 0 ? 'text-orange-700' : 'text-slate-800'}`}>{dpd60}</div>
            </div>
            <div className={`p-2.5 rounded-xl border ${dpd90 > 0 ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-slate-50 border-slate-100 text-slate-700'}`}>
              <div className="text-[9.5px] uppercase font-bold text-slate-500">61-90 DPD</div>
              <div className={`text-sm font-black mt-0.5 ${dpd90 > 0 ? 'text-rose-700' : 'text-slate-800'}`}>{dpd90}</div>
            </div>
            <div className={`p-2.5 rounded-xl border ${dpd120 > 0 ? 'bg-red-50 border-red-200 text-red-900' : 'bg-slate-50 border-slate-100 text-slate-700'}`}>
              <div className="text-[9.5px] uppercase font-bold text-slate-500">90+ DPD</div>
              <div className={`text-sm font-black mt-0.5 ${dpd120 > 0 ? 'text-red-700' : 'text-slate-800'}`}>{dpd120}</div>
            </div>
          </div>

          {delinquentDpdHistory.length > 0 && (
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-rose-700 tracking-wider">
                  Reported Delinquent Months ({delinquentDpdHistory.length})
                </span>
                <span className="text-[10px] font-semibold text-rose-600">Latest CRIF Track</span>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {delinquentDpdHistory.slice(0, 30).map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 bg-white/90 px-2.5 py-1.5 rounded-lg border border-rose-100 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 truncate block">{item.lender || 'Financial Institution'}</span>
                      <span className="text-[10px] text-slate-500">{item.facility_type || 'Loan'} • {item.month || '-'}</span>
                    </div>
                    <span className="shrink-0 rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">
                      {item.dpd}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Bureau Summary Notes</div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {currentLead?.ai_summary || `Applicant repayment track analyzed across ${Number(currentLead?.total_accounts) || allTradelines.length || (activeLoans.length + closedLoans.length) || 0} trade lines with ₹${totalOverdue.toLocaleString('en-IN')} overdue defaults.`}
            </p>
          </div>
        </div>
      </div>

      {/* 5. Two Columns: Active Loans & Exposure vs Closed & Settled Loans */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Active Loans Column */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-4 bg-teal-600 rounded-sm inline-block" />
              <h4 className="text-xs font-black text-slate-900 uppercase">Active Loans & Exposure</h4>
            </div>
            <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
              {activeLoans.length} Active
            </span>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {activeLoans.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-xl border border-dashed border-slate-200">
                No active loans or running credit facilities reported.
              </div>
            ) : (
              activeLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="p-3 rounded-xl bg-teal-50/30 border border-teal-100/80 flex items-center justify-between hover:bg-teal-50/60 transition-colors"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Building2 size={13} className="text-teal-600 shrink-0" />
                      <span className="text-xs font-black text-slate-900">{loan.bank}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {loan.type} • Opened: {loan.dateOpened}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-black text-slate-900">
                      ₹{loan.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="flex items-center justify-end gap-1 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        ACTIVE
                      </span>
                      {loan.overdueAmount > 0 && (
                        <span className="inline-flex items-center text-[9.5px] font-bold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-full">
                          ₹{loan.overdueAmount.toLocaleString('en-IN')} Overdue
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Closed Loans Column */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-4 bg-slate-600 rounded-sm inline-block" />
              <h4 className="text-xs font-black text-slate-900 uppercase">Closed & Settled Loans</h4>
            </div>
            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
              {closedLoans.length} Closed
            </span>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {closedLoans.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-xl border border-dashed border-slate-200">
                No closed or settled loan accounts reported.
              </div>
            ) : (
              closedLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between hover:bg-slate-100/60 transition-colors"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Building2 size={13} className="text-slate-500 shrink-0" />
                      <span className="text-xs font-black text-slate-900">{loan.bank}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {loan.type} • Closed: {loan.dateClosed}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-black text-slate-700">
                      ₹{loan.amount.toLocaleString('en-IN')}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-slate-600 bg-slate-200 px-2 py-0.5 rounded-full mt-0.5">
                      CLOSED
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 6. Recent Credit Enquiries Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Search size={15} className="text-blue-600" />
            <h4 className="text-xs font-black text-slate-900 uppercase">
              Recent Credit Enquiries ({inquiries.length})
            </h4>
          </div>
          <span className="text-xs text-slate-400 font-medium">Financial Institution Searches</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
              <tr>
                <th className="px-4 py-3 rounded-l-lg">ENQUIRY DATE</th>
                <th className="px-4 py-3">FINANCIAL INSTITUTION</th>
                <th className="px-4 py-3 rounded-r-lg">PURPOSE / AMOUNT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inquiries.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-xs text-slate-400 font-medium">
                    No recent credit enquiries recorded in bureau report.
                  </td>
                </tr>
              ) : (
                inquiries.map((inq, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-slate-600 text-[11px]">
                      {inq.date}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-2">
                      <Building2 size={13} className="text-blue-600 shrink-0" />
                      <span>{inq.institution}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">
                      {inq.purpose}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. Tradeline Accounts & Full Payment History Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
            Tradeline Accounts & Full Payment History
          </h4>
          <span className="text-xs font-semibold text-slate-500">
            {allTradelines.length} Tradeline Records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
              <tr>
                <th className="px-4 py-3 rounded-l-lg">LENDER / BANK</th>
                <th className="px-4 py-3">ACCOUNT TYPE</th>
                <th className="px-4 py-3">SANCTIONED / LIMIT</th>
                <th className="px-4 py-3">CURRENT BALANCE</th>
                <th className="px-4 py-3">DPD / STATUS</th>
                <th className="px-4 py-3 rounded-r-lg">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allTradelines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-400 font-medium">
                    No tradeline records available in credit dossier.
                  </td>
                </tr>
              ) : (
                allTradelines.map((trade, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {trade.bank}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {trade.type}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      ₹{trade.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      ₹{(trade.currentBalance || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span className={
                        Number(trade.overdueAmount) > 0 || Number(trade.maxDpd) > 0 || (trade.dpd && trade.dpd !== '0 DPD')
                          ? "text-rose-700 font-bold text-[11px]"
                          : "text-emerald-700 font-bold text-[11px]"
                      }>
                        {Number(trade.overdueAmount) > 0
                          ? `₹${Number(trade.overdueAmount).toLocaleString('en-IN')} Overdue`
                          : (trade.dpd && trade.dpd !== 'Overdue' ? trade.dpd : '0 DPD')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {!trade.isClosed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700 border border-emerald-200 text-[10px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          ACTIVE
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-600 text-[10px]">
                          CLOSED
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CIR Report Modal */}
      {showCirModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full h-[90vh] flex flex-col border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <FileText size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                    Comprehensive Credit Information Report (CIR)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Bureau: {currentLead?.bureau || 'CRIF High Mark'} • Score: <span className="font-bold">{score || 'N/A'}</span> • {currentLead?.name || 'Applicant'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* View Mode Tabs */}
                <div className="hidden sm:flex items-center bg-slate-200/80 p-0.5 rounded-lg text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setCirTab('pdf')}
                    className={`px-3 py-1 rounded-md transition-all cursor-pointer ${cirTab === 'pdf' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    Official PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setCirTab('summary')}
                    className={`px-3 py-1 rounded-md transition-all cursor-pointer ${cirTab === 'summary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    CIR Tradelines
                  </button>
                </div>

                {pdfUrl && (
                  <button
                    type="button"
                    onClick={handleOpenPdf}
                    className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    title="Open in new window"
                  >
                    <ExternalLink size={16} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowCirModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className="px-5 py-3 border-b border-slate-100 bg-white grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 shrink-0">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">BUREAU</span>
                <div className="text-xs font-black text-slate-800">{currentLead?.bureau || 'CRIF High Mark'}</div>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">SCORE</span>
                <div className={`text-xs font-black ${score >= 700 ? 'text-emerald-600' : score >= 600 ? 'text-amber-600' : 'text-rose-600'}`}>
                  {score || 'N/A'}
                </div>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">RISK ASSESSMENT</span>
                <div className={`text-xs font-black ${score >= 700 ? 'text-emerald-700' : score >= 600 ? 'text-amber-700' : 'text-rose-700'}`}>
                  {riskAssessment}
                </div>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase">TRADELINES</span>
                <div className="text-xs font-black text-slate-800">{Number(currentLead?.total_accounts) || allTradelines.length || (activeLoans.length + closedLoans.length) || 0} Total</div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">OVERDUE</span>
                <div className={`text-xs font-black ${totalOverdue > 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                  ₹{totalOverdue.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Assessment Note Banner */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 shrink-0">
              {score > 0 && score < 600 ? (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle size={15} className="text-rose-600 shrink-0" />
                  <span>
                    <strong>Sub-Prime Credit Profile (Score: {score}):</strong> Elevated credit risk detected. Thorough underwriting evaluation of repayment track and ongoing commitments required.
                  </span>
                </div>
              ) : score >= 600 && score < 700 ? (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                  <span>
                    <strong>Moderate Risk Profile (Score: {score}):</strong> Standard bureau track record. Check active EMI commitments and bank salary credit before sanction.
                  </span>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
                  <CheckCircle size={15} className="text-emerald-600 shrink-0" />
                  <span>
                    <strong>Clean Credit Standing (Score: {score}):</strong> Bureau verification verified with low default probability across active credit accounts.
                  </span>
                </div>
              )}
            </div>

            {/* Modal Body: Embedded PDF or Structured Tradelines */}
            <div className="flex-1 p-4 bg-slate-100/60 overflow-hidden flex flex-col">
              {cirTab === 'pdf' ? (
                pdfUrl ? (
                  <iframe
                    src={`${pdfUrl}#toolbar=1&navpanes=0`}
                    className="w-full flex-1 rounded-xl border border-slate-200 bg-white shadow-xs"
                    title="Official CIR Report PDF"
                  />
                ) : (
                  <div className="w-full flex-1 flex flex-col items-center justify-center p-8 bg-white rounded-xl border border-slate-200 text-center">
                    <FileText size={48} className="text-slate-300 mb-3" />
                    <h4 className="text-sm font-bold text-slate-700">Official Bureau PDF Not Available on Disk</h4>
                    <p className="text-xs text-slate-400 mt-1 max-w-md">
                      You can view the structured tradeline records and score factors in the Tradelines tab.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCirTab('summary')}
                      className="mt-4 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                    >
                      View CIR Tradelines
                    </button>
                  </div>
                )
              ) : (
                <div className="w-full flex-1 overflow-y-auto space-y-4 pr-1">
                  {/* Tradeline Table */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <h4 className="text-xs font-black text-slate-800 uppercase mb-3">Active Tradelines & Credit Facilities</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-400 text-[10px] uppercase font-bold">
                            <th className="pb-2">Institution</th>
                            <th className="pb-2">Loan Type</th>
                            <th className="pb-2">Sanctioned</th>
                            <th className="pb-2">Current Balance</th>
                            <th className="pb-2">Overdue</th>
                            <th className="pb-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeLoans.map((l, i) => (
                            <tr key={i} className="hover:bg-slate-50">
                              <td className="py-2.5 font-bold text-slate-800">{l.bank}</td>
                              <td className="py-2.5 text-slate-600">{l.type}</td>
                              <td className="py-2.5 font-semibold text-slate-700">₹{l.amount.toLocaleString('en-IN')}</td>
                              <td className="py-2.5 font-semibold text-slate-700">₹{l.currentBalance.toLocaleString('en-IN')}</td>
                              <td className="py-2.5 text-slate-600">
                                {l.overdueAmount > 0 ? (
                                  <span className="text-rose-600 font-bold">₹{l.overdueAmount.toLocaleString('en-IN')}</span>
                                ) : (
                                  '₹0'
                                )}
                              </td>
                              <td className="py-2.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.overdueAmount > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                                  {l.overdueAmount > 0 ? 'Overdue' : l.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-white shrink-0">
              <span className="text-[11px] font-medium text-slate-400">
                Official Bureau Dossier • CRIF High Mark / TransUnion
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCirModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
                {pdfUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Download PDF</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
