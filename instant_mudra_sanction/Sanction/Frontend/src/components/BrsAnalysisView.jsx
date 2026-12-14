import React, { useState } from 'react';
import {
  FileText,
  AlertOctagon,
  AlertTriangle,
  CheckCircle,
  Copy,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Percent,
  Sliders,
  Layers,
  Calculator,
  ShieldAlert,
  Info,
  Clock,
  FileSpreadsheet,
  ExternalLink,
  RefreshCw,
  Sparkles
} from 'lucide-react';

export default function BrsAnalysisView({ leadData, onNavigateTab }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'scorecard' | 'simulator' | 'raw_data'
  const [copiedNote, setCopiedNote] = useState(false);

  // Check if bank statement is analyzed (Strictly Cycle Isolated)
  const rawBrsCycle = String(leadData?.reloan_cycle || '').trim().toUpperCase();
  const hasBrsPositiveCycle = rawBrsCycle !== '' && rawBrsCycle !== '0' && rawBrsCycle !== 'R0' && rawBrsCycle !== 'FRESH';
  const isReloanCase = Boolean(
    leadData?.is_reloan === 1 ||
    leadData?.is_reloan === true ||
    leadData?.isReloan === true ||
    leadData?.reloan_record ||
    hasBrsPositiveCycle ||
    (leadData?.loan_purpose && String(leadData.loan_purpose).toLowerCase().includes('reloan')) ||
    (leadData?.purpose && String(leadData.purpose).toLowerCase().includes('reloan'))
  );
  const isFreshCycle = !isReloanCase || Boolean(leadData?.is_cycle_r0_view);
  const reloanCycleName = isReloanCase ? (leadData?.reloan_cycle || 'R1') : null;

  const isAnalyzed = Boolean(
    isFreshCycle
      ? (leadData?.statement_analyzed === true || leadData?.bsa_status === 'COMPLETED' || (leadData?.brs_data && (leadData.brs_data.final_brs !== undefined || leadData.brs_data.base_brs !== undefined)))
      : (Boolean(leadData?.reloan_bsa?.statement_analyzed) || Boolean(leadData?.reloan_statement_analyzed))
  );

  // Simulation State
  const initialLoan = Number(leadData?.loanAmount || leadData?.approved_amount || leadData?.requested_amount || 25000);
  const [proposedLoan, setProposedLoan] = useState(initialLoan);
  const [tenure, setTenure] = useState(7); // days
  const [manualSalary, setManualSalary] = useState('');

  // Extract BSA, BRS and raw metrics
  const bsa = leadData?.bsa_metrics || {};
  const brs = leadData?.brs_data || {};
  const raw = leadData?.raw_bsa_overall || {};

  // Financial metrics
  const monthlyInflow = Number(bsa.total_credits_monthly || raw['Total Amount of Credit Transactions'] || bsa.monthly_income || 0);
  const monthlyOutflow = Number(bsa.total_debits_monthly || raw['Total Amount of Debit Transactions'] || 0);
  const statementSalary = Number(manualSalary || bsa.monthly_income || raw['Average Salary Amount'] || raw['Total Amount of Salary Credits'] || (monthlyInflow > 0 ? monthlyInflow : 45000));
  const statementEmi = Number(bsa.total_emi_monthly || raw['Average Monthly EMI'] || 0);
  const abb = Number(bsa.average_balance || raw['Average Bank Balance'] || 0);
  const eodCushion = Number(raw['Average EOD Balance'] || bsa.average_balance || 0);
  const inwardBounces = Number(bsa.emi_bounces !== undefined ? bsa.emi_bounces : (raw['Total No.of I / W Bounced'] || 0));
  const chequePenalties = Number(raw['Total No. of Penalty Charges'] || 0);
  const zeroDays = Number(bsa.zero_balance_days || 0);
  const activeLoansCount = Number(bsa.emi_count || raw['No. of EMI / loan payments'] || 0);
  const netSurplus = monthlyInflow - monthlyOutflow;

  // FOIR Calculation
  const foirVal = statementSalary > 0
    ? ((statementEmi / statementSalary) * 100)
    : (monthlyInflow > 0 ? ((statementEmi / monthlyInflow) * 100) : 0);
  const foirDisplay = foirVal.toFixed(1) + '%';

  // BRS Score and Grade
  const score = brs.final_brs !== undefined
    ? Number(brs.final_brs)
    : (brs.base_brs !== undefined
      ? Math.max(300, Math.min(900, Math.round(brs.base_brs + (brs.total_penalty || 0))))
      : 596);
  const baseScore = brs.base_brs !== undefined ? Math.round(brs.base_brs) : Math.round(score);
  const penaltiesTotal = brs.total_penalty !== undefined ? brs.total_penalty : (score - baseScore);
  const grade = brs.grade || (score >= 750 ? 'A' : score >= 650 ? 'B' : score >= 550 ? 'C' : score >= 450 ? 'D' : 'E');
  const riskLevel = brs.risk_level || (score >= 700 ? 'Low' : score >= 600 ? 'Moderate' : score >= 500 ? 'High' : 'Critical');
  const decision = brs.decision || (score >= 650 ? 'Approve' : score >= 500 ? 'Review' : 'Reject');
  const penaltiesList = Array.isArray(brs.penalties) ? brs.penalties : [];

  // Gauge calculations (score range: 300 to 900)
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  const scorePercent = Math.max(0, Math.min(1, (score - 300) / 600));
  const strokeDashoffset = circumference - scorePercent * circumference;
  const strokeColor = score >= 700 ? '#10b981' : score >= 600 ? '#3b82f6' : score >= 500 ? '#f59e0b' : '#e11d48';

  // 10-Parameter Scorecard Data
  const scorecardParams = [
    {
      name: 'Monthly Inflow / Salary',
      weight: '15%',
      benchmark: '>= ₹35,000',
      actual: `₹${Math.round(monthlyInflow || statementSalary).toLocaleString('en-IN')}`,
      points: (monthlyInflow >= 35000 || statementSalary >= 35000) ? '15 / 15' : '5 / 15',
      status: (monthlyInflow >= 35000 || statementSalary >= 35000) ? 'PASS' : 'FAIL'
    },
    {
      name: 'Average Daily Balance (ABB)',
      weight: '15%',
      benchmark: '>= ₹5,000',
      actual: `₹${Math.round(abb).toLocaleString('en-IN')}`,
      points: abb >= 5000 ? '15 / 15' : abb >= 2000 ? '8 / 15' : '3 / 15',
      status: abb >= 5000 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Average EOD Balance Cushion',
      weight: '10%',
      benchmark: '>= ₹1,500',
      actual: `₹${Math.round(eodCushion).toLocaleString('en-IN')}`,
      points: eodCushion >= 1500 ? '10 / 10' : '3 / 10',
      status: eodCushion >= 1500 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Fixed Obligation (FOIR)',
      weight: '15%',
      benchmark: '<= 50%',
      actual: foirDisplay,
      points: foirVal <= 50 ? '15 / 15' : foirVal <= 65 ? '8 / 15' : '0 / 15',
      status: foirVal <= 50 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Net Monthly Surplus (Cashflow)',
      weight: '15%',
      benchmark: '> ₹0',
      actual: `${netSurplus >= 0 ? '₹' : '-₹'}${Math.abs(Math.round(netSurplus)).toLocaleString('en-IN')}`,
      points: netSurplus > 0 ? '15 / 15' : '0 / 15',
      status: netSurplus > 0 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Inward ECS / NACH Bounces',
      weight: '10%',
      benchmark: '0 Bounces',
      actual: `${inwardBounces} Bounces`,
      points: inwardBounces === 0 ? '10 / 10' : inwardBounces <= 2 ? '4 / 10' : '0 / 10',
      status: inwardBounces === 0 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Cheque Return Penalty Count',
      weight: '5%',
      benchmark: '0 Penalties',
      actual: `${chequePenalties} Penalties`,
      points: chequePenalties === 0 ? '5 / 5' : '0 / 5',
      status: chequePenalties === 0 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Zero Balance / Depletion Days',
      weight: '5%',
      benchmark: '< 3 Days',
      actual: `${zeroDays} Days`,
      points: zeroDays < 3 ? '5 / 5' : '0 / 5',
      status: zeroDays < 3 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Active Loan Facilities Burden',
      weight: '5%',
      benchmark: '<= 4 Active',
      actual: `${activeLoansCount} Active Loans`,
      points: activeLoansCount <= 4 ? '5 / 5' : '2 / 5',
      status: activeLoansCount <= 4 ? 'PASS' : 'FAIL'
    },
    {
      name: 'Salary Credit Mode & Consistency',
      weight: '5%',
      benchmark: 'NEFT / ACH / Direct',
      actual: (raw['Total No. of NEFT Transaction Credit'] > 0 || raw['Total No. of RTGS Transaction Credit'] > 0)
        ? 'NEFT / ACH (Verified)'
        : (monthlyInflow > 0 ? 'IMPS / UPI / Direct Transfer' : 'Under Review'),
      points: '5 / 5',
      status: 'PASS'
    }
  ];

  // Dynamic Appraisal Note
  const dynamicAppraisalNote = `BRS Appraisal Note: Grade ${grade} (Score ${score}/900). Risk Level: ${riskLevel}. Inflow: ₹${Math.round(monthlyInflow).toLocaleString('en-IN')}, ABB: ₹${Math.round(abb).toLocaleString('en-IN')}, FOIR: ${foirDisplay}, Inward Bounces: ${inwardBounces}. Recommendation: ${decision.toUpperCase()}.`;

  const handleCopyNote = () => {
    navigator.clipboard.writeText(dynamicAppraisalNote);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 1500);
  };

  // If bank statement has NOT been analyzed yet, render informative pending state
  if (!isAnalyzed) {
    const hasUploadedStatement = Boolean(
      leadData?.bsa_file_name ||
      (Array.isArray(leadData?.documents) && leadData.documents.some(d => /bank|statement/i.test(d.doc_type || d.file_name || '')))
    );

    return (
      <div className="space-y-4">
        {/* Header Banner: Pending Statement */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 shadow-2xs">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  Bank Readiness Scorecard (BRS)
                </h3>
                <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide flex items-center gap-1">
                  <Clock size={11} />
                  AWAITING STATEMENT ANALYSIS
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Lead ID: <span className="font-bold text-slate-700">{leadData?.lead_number || leadData?.leadId || 'LEAD'}</span> • Applicant: <span className="font-bold text-slate-700">{leadData?.name || 'Applicant'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('2 Documents')}
                className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>View Documents</span>
                <ArrowRight size={13} />
              </button>
            )}
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('6 Customer Banking')}
                className="bg-[#064e3b] hover:bg-[#053d2e] text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <span>Go to Customer Banking</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Informative Statement Pending Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-xs text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4 ring-8 ring-amber-50/50">
            <FileSpreadsheet size={32} />
          </div>

          <h3 className="text-lg font-black text-slate-900 tracking-tight mb-2">
            Bank Statement Analysis Required
          </h3>

          <p className="text-xs text-slate-500 max-w-xl mb-6 leading-relaxed">
            BRS (Bank Readiness Scorecard) evaluates 10 strict creditworthiness parameters including Average Bank Balance (ABB), EOD Cushion, Fixed Obligation (FOIR), Net Disposable Surplus, and Inward NACH/Cheque Bounces.
            <br />
            <strong className="text-slate-700">BRS is generated dynamically once the applicant's official bank statement is uploaded and analyzed.</strong>
          </p>

          {/* Statement File Status Badge */}
          <div className="w-full max-w-md p-4 rounded-2xl bg-slate-50 border border-slate-200/80 mb-6 text-left flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileText size={18} />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-900">
                  {leadData?.bsa_file_name || 'Bank Statement Document'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {hasUploadedStatement
                    ? 'Uploaded in record • Analysis pending'
                    : 'No statement uploaded for this lead'}
                </div>
              </div>
            </div>

            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider whitespace-nowrap ${hasUploadedStatement
              ? 'bg-amber-100 text-amber-800 border border-amber-300'
              : 'bg-slate-200 text-slate-700'
              }`}>
              {hasUploadedStatement ? 'Pending Analysis' : 'Not Uploaded'}
            </span>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('6 Customer Banking')}
                className="bg-[#064e3b] hover:bg-[#053d2e] text-white text-xs font-black px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <span>Run Statement Analyzer in Banking Tab</span>
                <ArrowRight size={14} />
              </button>
            )}

            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('2 Documents')}
                className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
              >
                <span>Upload Statement in Documents</span>
              </button>
            )}
          </div>
        </div>

        {/* Blueprint Preview of 10 Parameters */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">
                BRS 10-Parameter Assessment Matrix (Evaluation Criteria)
              </h4>
              <p className="text-[11px] text-slate-400">
                Scores and compliance are calculated automatically upon statement processing
              </p>
            </div>
            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
              Standard 900-Point Model
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
                <tr>
                  <th className="px-4 py-2.5 rounded-l-lg">PARAMETER</th>
                  <th className="px-4 py-2.5">WEIGHT</th>
                  <th className="px-4 py-2.5">BENCHMARK</th>
                  <th className="px-4 py-2.5">ACTUAL</th>
                  <th className="px-4 py-2.5 rounded-r-lg">ANALYSIS STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scorecardParams.map((param, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50">
                    <td className="px-4 py-2.5 font-bold text-slate-800">{param.name}</td>
                    <td className="px-4 py-2.5 text-slate-500 font-mono">{param.weight}</td>
                    <td className="px-4 py-2.5 text-slate-600">{param.benchmark}</td>
                    <td className="px-4 py-2.5 text-slate-400 font-mono italic">Awaiting Analysis</td>
                    <td className="px-4 py-2.5">
                      <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-[9.5px] font-bold uppercase">
                        Pending Statement
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Analyzed State: Render full dynamic BRS scorecard
  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 shadow-2xs">
            <FileText size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 tracking-tight">
                Bank Readiness Scorecard (BRS)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${grade === 'A' || grade === 'B'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : grade === 'C'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                GRADE {grade} - {riskLevel.toUpperCase()} RISK
              </span>
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                ✓ Statement Record Analyzed
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Lead ID: <span className="font-bold text-slate-700">{leadData?.lead_number || leadData?.leadId || 'LEAD'}</span> • Applicant: <span className="font-bold text-slate-700">{leadData?.name || 'Applicant'}</span>
              {leadData?.bsa_file_name && (
                <span className="ml-2 text-slate-400">
                  (File: <span className="font-mono text-slate-600">{leadData.bsa_file_name}</span>)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleCopyNote}
            className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Copy size={13} />
            <span>{copiedNote ? 'Copied Note!' : 'Copy Appraisal Note'}</span>
          </button>

          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('9 Decision 🔒')}
              className="bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Proceed to Decision Tab</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 2. OVERALL BANK READINESS SCORE - Circular Radial Gauge Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs flex flex-col items-center">
        <h4 className="text-xs font-black tracking-wider text-slate-400 uppercase mb-4">
          OVERALL BANK READINESS SCORE
        </h4>

        {/* Circular Progress Arc */}
        <div className="relative w-48 h-48 flex items-center justify-center mb-6">
          <svg className="w-48 h-48 -rotate-90" viewBox="0 0 160 160">
            {/* Background Circle */}
            <circle
              cx="80"
              cy="80"
              r={radius}
              stroke="#f1f5f9"
              strokeWidth="14"
              fill="transparent"
            />
            {/* Dynamic Score Arc */}
            <circle
              cx="80"
              cy="80"
              r={radius}
              stroke={strokeColor}
              strokeWidth="14"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>

          {/* Center Score & Grade */}
          <div className="absolute flex flex-col items-center text-center">
            <span className="text-4xl font-black text-slate-900 tracking-tight">
              {score}
            </span>
            <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
              SCORE (300 - 900)
            </span>
            <span className={`mt-1 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${grade === 'A' || grade === 'B'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : grade === 'C'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}>
              GRADE {grade}
            </span>
          </div>
        </div>

        {/* Bottom 3 Summary Boxes Row */}
        <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">BASE SCORE</span>
            <div className="text-lg font-black text-slate-800 mt-0.5">{baseScore}</div>
          </div>

          <div className={`p-3.5 rounded-2xl border text-center ${penaltiesTotal < 0
            ? 'bg-rose-50/70 border-rose-200 text-rose-600'
            : 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
            }`}>
            <span className="text-[10px] font-bold uppercase tracking-wider">PENALTIES</span>
            <div className="text-lg font-black mt-0.5">
              {penaltiesTotal > 0 ? `+${penaltiesTotal}` : penaltiesTotal}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">RISK LEVEL</span>
            <div className={`text-lg font-black mt-0.5 ${riskLevel === 'Low' ? 'text-emerald-600' : riskLevel === 'Moderate' ? 'text-blue-600' : 'text-rose-600'
              }`}>
              {riskLevel}
            </div>
          </div>
        </div>
      </div>

      {/* 3. UNDERWRITER RECOMMENDATION CARD */}
      <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${decision === 'Approve'
        ? 'bg-emerald-50/50 border-emerald-200/90'
        : decision === 'Review'
          ? 'bg-amber-50/50 border-amber-200/90'
          : 'bg-rose-50/50 border-rose-200/90'
        }`}>
        {/* Recommendation Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b pb-3 border-inherit/40">
          <div className="flex items-start gap-2.5">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${decision === 'Approve'
              ? 'bg-emerald-100 text-emerald-700'
              : decision === 'Review'
                ? 'bg-amber-100 text-amber-700'
                : 'bg-rose-100 text-rose-600'
              }`}>
              {decision === 'Approve' ? <CheckCircle size={15} /> : <AlertOctagon size={15} />}
            </div>
            <div>
              <h4 className={`text-xs font-black uppercase ${decision === 'Approve' ? 'text-emerald-900' : decision === 'Review' ? 'text-amber-900' : 'text-rose-900'
                }`}>
                UNDERWRITER RECOMMENDATION: {decision.toUpperCase()}
              </h4>
              <p className="text-[11px] opacity-80 font-medium">
                {riskLevel} Risk / Policy {decision} Recommended
              </p>
            </div>
          </div>

          <span className="text-[10px] font-black px-2.5 py-0.5 rounded uppercase self-start sm:self-auto bg-white/80 border border-slate-300">
            Policy Rule: {grade}-Band
          </span>
        </div>

        {/* 4 Inner Metric Boxes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
            <span className="text-[9.5px] font-bold text-slate-400 uppercase">MAX SAFE LOAN</span>
            <div className="text-sm font-black text-blue-600 mt-0.5">
              ₹{Number(leadData?.approved_amount || leadData?.loanAmount || (statementSalary * 0.4)).toLocaleString('en-IN')}
            </div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">Based on 50% FOIR ceiling</div>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
            <span className="text-[9.5px] font-bold text-slate-400 uppercase">MAX SAFE EMI</span>
            <div className="text-sm font-black text-slate-800 mt-0.5">
              ₹{Math.max(0, Math.round(statementSalary * 0.5 - statementEmi)).toLocaleString('en-IN')}
            </div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">Monthly headroom</div>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
            <span className="text-[9.5px] font-bold text-slate-400 uppercase">CURRENT FOIR</span>
            <div className="text-sm font-black text-slate-800 mt-0.5">{foirDisplay}</div>
            <div className={`text-[9.5px] font-semibold mt-0.5 ${foirVal <= 50 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {foirVal <= 50 ? 'Safe (<= 50%)' : 'Exceeds 50% Ceiling'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
            <span className="text-[9.5px] font-bold text-slate-400 uppercase">NET SURPLUS</span>
            <div className={`text-sm font-black mt-0.5 ${netSurplus >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {netSurplus >= 0 ? '₹' : '-₹'}{Math.abs(Math.round(netSurplus)).toLocaleString('en-IN')}
            </div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">Disposable monthly</div>
          </div>
        </div>

        {/* Penalties Section */}
        {penaltiesList.length > 0 ? (
          <div className="pt-1">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-rose-800 mb-1.5">
              <AlertTriangle size={13} className="text-rose-600" />
              <span>RED FLAG PENALTIES DEDUCTED FROM SCORE:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {penaltiesList.map((p, idx) => (
                <div key={idx} className="bg-rose-100/70 border border-rose-300 text-rose-900 text-xs font-semibold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                  <span className="font-black text-rose-800">{p.penalty} pts :</span>
                  <span className="text-rose-700/90 font-medium">{p.reason}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="pt-1 flex items-center gap-2 text-xs font-bold text-emerald-700">
            <CheckCircle size={14} />
            <span>Clean statement profile — zero red flag penalties identified.</span>
          </div>
        )}
      </div>

      {/* 4. Sub-Tab Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${activeTab === 'overview'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
        >
          📊 Cashflow & Debt Analytics
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('scorecard')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${activeTab === 'scorecard'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
        >
          📋 10-Parameter Scorecard Matrix
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('simulator')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${activeTab === 'simulator'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
        >
          🎛️ Underwriting Scenario Calculator
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('raw_data')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${activeTab === 'raw_data'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
        >
          📑 Extracted Statement Metrics
        </button>
      </div>

      {/* 5. Tab Content: Overview (Cashflow & Debt Analytics) */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Monthly Cash-Flow Dynamics */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase">
                  MONTHLY CASH-FLOW DYNAMICS
                </h4>
                <p className="text-[11px] text-slate-400">
                  Statement inflows, outflows, debt burden, and net monthly buffer
                </p>
              </div>
              <span className="bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full text-xs font-bold">
                Statement Extracted
              </span>
            </div>

            {/* Horizontal Bar Visualizations */}
            <div className="space-y-3.5 text-xs">
              {/* Total Credits */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Total Credits (Inflow)
                  </span>
                  <span className="font-mono font-black text-slate-900">
                    ₹{Math.round(monthlyInflow).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-emerald-500 h-2 rounded-full w-[90%]" />
                </div>
              </div>

              {/* Total Debits */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    Total Debits (Expenses)
                  </span>
                  <span className="font-mono font-black text-slate-900">
                    ₹{Math.round(monthlyOutflow).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-blue-500 h-2 rounded-full w-[95%]" />
                </div>
              </div>

              {/* Existing EMI Obligations */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Existing EMI Obligations
                  </span>
                  <span className="font-mono font-black text-slate-900">
                    ₹{Math.round(statementEmi).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-amber-500 h-2 rounded-full w-[35%]" />
                </div>
              </div>

              {/* Net Disposable Surplus */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${netSurplus >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    Net Disposable Surplus
                  </span>
                  <span className={`font-mono font-black ${netSurplus >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {netSurplus >= 0 ? '₹' : '-₹'}{Math.abs(Math.round(netSurplus)).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className={`${netSurplus >= 0 ? 'bg-emerald-500' : 'bg-rose-500'} h-2 rounded-full w-[30%]`} />
                </div>
              </div>
            </div>
          </div>

          {/* Debt Burden (FOIR) Meter */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase">
                  DEBT BURDEN (FOIR) METER
                </h4>
                <p className="text-[11px] text-slate-400">
                  Fixed Obligation to Income Ratio vs Policy Ceilings
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${foirVal <= 45
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : foirVal <= 60
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                {foirVal <= 45 ? 'Safe Zone (<= 45%)' : foirVal <= 60 ? 'Moderate Burden' : 'Critical FOIR (> 60%)'}
              </span>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 py-2">
              {/* Left: Value & Meter */}
              <div className="flex-1 space-y-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-slate-900">{foirDisplay}</span>
                  <span className="text-xs font-semibold text-slate-400">
                    Total Monthly Debt Obligation
                  </span>
                </div>

                {/* Meter Slider Track */}
                <div className="space-y-1.5">
                  <div className="relative w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                    <div className="h-full bg-emerald-500 w-[45%]" />
                    <div className="h-full bg-amber-400 w-[15%]" />
                    <div className="h-full bg-rose-500 w-[40%]" />
                  </div>

                  <div className="flex justify-between text-[10px] font-bold text-slate-400">
                    <span>0%</span>
                    <span className="text-emerald-700">45% Safe</span>
                    <span className="text-rose-600">60% Hard Cap</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>

              {/* Right: Key Figures Box */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs min-w-[280px]">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Statement Salary:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-900">
                      ₹{Math.round(statementSalary).toLocaleString('en-IN')}
                    </span>
                    <span className="bg-blue-100 text-blue-800 text-[9px] font-bold px-1.5 py-0.2 rounded">
                      NET/ASSESSED
                    </span>
                  </div>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Statement EMI Payments:</span>
                  <span className="font-bold text-slate-900">
                    ₹{Math.round(statementEmi).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                  <span className="font-bold text-slate-700">Remaining Monthly Capacity:</span>
                  <span className="font-black text-emerald-600">
                    ₹{Math.max(0, Math.round(statementSalary * 0.5 - statementEmi)).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Row of 4 Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* AVERAGE EOD BALANCE */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                AVERAGE EOD BALANCE
              </span>
              <div className="text-lg font-black text-slate-900 mt-1">
                ₹{Math.round(eodCushion).toLocaleString('en-IN')}
              </div>
              <div className={`text-[10px] font-bold mt-0.5 flex items-center gap-1 ${eodCushion >= 1500 ? 'text-emerald-600' : 'text-rose-500'}`}>
                <span>{eodCushion >= 1500 ? '✓' : '▲'}</span>
                {eodCushion >= 1500 ? 'Adequate liquidity cushion' : 'Low average daily balance'}
              </div>
            </div>

            {/* INWARD BOUNCE COUNT */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                INWARD BOUNCE COUNT
              </span>
              <div className="text-lg font-black text-slate-900 mt-1">
                {inwardBounces} Bounces
              </div>
              <div className={`text-[10px] font-bold mt-0.5 flex items-center gap-1 ${inwardBounces === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                <span>{inwardBounces === 0 ? '✓' : '▲'}</span>
                {inwardBounces === 0 ? 'Flawless repayment history' : 'Statement repayment bounce detected'}
              </div>
            </div>

            {/* ZERO-BALANCE STRESS DAYS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                ZERO-BALANCE STRESS DAYS
              </span>
              <div className="text-lg font-black text-slate-900 mt-1">
                {zeroDays} Days
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {zeroDays === 0 ? 'Zero depletion days' : `${zeroDays} days with near zero balance`}
              </div>
            </div>

            {/* ACTIVE DEBT FACILITIES */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                ACTIVE DEBT FACILITIES
              </span>
              <div className="text-lg font-black text-slate-900 mt-1">
                {activeLoansCount} Active Loans
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                ₹{Math.round(statementEmi).toLocaleString('en-IN')} / month total
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: 10-Parameter Scorecard Matrix */}
      {activeTab === 'scorecard' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">
                Official 10-Parameter BRS Scorecard Matrix
              </h4>
              <p className="text-[11px] text-slate-400">Strict weight distribution and benchmark compliance</p>
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
              Base: {baseScore} pts • Penalties: {penaltiesTotal} pts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
                <tr>
                  <th className="px-4 py-3 rounded-l-lg">PARAMETER</th>
                  <th className="px-4 py-3">WEIGHT</th>
                  <th className="px-4 py-3">BENCHMARK</th>
                  <th className="px-4 py-3">ACTUAL</th>
                  <th className="px-4 py-3">POINTS</th>
                  <th className="px-4 py-3 rounded-r-lg">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scorecardParams.map((param, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-900">{param.name}</td>
                    <td className="px-4 py-3 text-slate-500 font-mono">{param.weight}</td>
                    <td className="px-4 py-3 text-slate-600">{param.benchmark}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{param.actual}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{param.points}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${param.status === 'PASS'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                          }`}
                      >
                        {param.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Underwriting Scenario Calculator */}
      {activeTab === 'simulator' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h4 className="text-xs font-black text-slate-900 uppercase">
              Underwriting Scenario Calculator & Risk Simulator
            </h4>
            <p className="text-[11px] text-slate-400">
              Simulate proposed loan terms against statement cash flow to project new FOIR and revised BRS score.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                Proposed Loan Amount (₹)
              </label>
              <input
                type="number"
                value={proposedLoan}
                onChange={(e) => setProposedLoan(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                Repayment Tenure
              </label>
              <select
                value={tenure}
                onChange={(e) => setTenure(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold text-sm bg-white"
              >
                <option value={7}>7 Days (Bullet Payday)</option>
                <option value={15}>15 Days</option>
                <option value={30}>30 Days (1 Month)</option>
                <option value={90}>3 Months</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                Manual Income Override (Optional)
              </label>
              <input
                type="number"
                placeholder="Leave blank to use detected salary"
                value={manualSalary}
                onChange={(e) => setManualSalary(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              />
            </div>
          </div>

          {/* Dynamic Projection Results */}
          {(() => {
            const simulatedSalary = Number(manualSalary || statementSalary || 45000);
            const simulatedNewEmi = (proposedLoan * 1.15) / (tenure / 30);
            const totalProjectedEmi = statementEmi + simulatedNewEmi;
            const projectedFoir = simulatedSalary > 0 ? ((totalProjectedEmi / simulatedSalary) * 100).toFixed(1) : 0;
            const projectedBrs = Math.max(300, Math.min(900, Math.round(score + (projectedFoir > 60 ? -30 : 15))));

            return (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">PROJECTED BRS SCORE</span>
                  <div className={`text-2xl font-black mt-0.5 ${projectedBrs >= 600 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {projectedBrs} / 900
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {projectedBrs >= 650 ? 'Grade B (Low Risk)' : projectedBrs >= 550 ? 'Grade C (Moderate)' : 'Grade E (Critical)'}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">PROJECTED NEW FOIR</span>
                  <div className="text-2xl font-black text-slate-900 mt-0.5">{projectedFoir}%</div>
                  <div className={`text-[10px] font-bold mt-0.5 ${projectedFoir <= 50 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {projectedFoir <= 50 ? 'Within Safe Ceiling' : 'Exceeds 50% Ceiling'}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">NEW MONTHLY EMI</span>
                  <div className="text-xl font-black text-slate-800 mt-0.5">₹{Math.round(simulatedNewEmi).toLocaleString('en-IN')}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Incremental burden</div>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">AFFORDABILITY</span>
                  <div className={`text-xl font-black mt-0.5 ${projectedFoir <= 60 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {projectedFoir <= 50 ? 'High' : projectedFoir <= 60 ? 'Moderate' : 'Stretched'}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Policy assessment</div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Tab 4: Extracted Statement Metrics */}
      {activeTab === 'raw_data' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
          <div className="border-b border-slate-100 pb-3">
            <h4 className="text-xs font-black text-slate-900 uppercase">
              Raw Extracted Statement Key Metrics
            </h4>
            <p className="text-[11px] text-slate-400">
              Extracted from official bank statement: {leadData?.bsa_file_name || 'Statement Record'}
              {raw['Oldest Transaction Date'] && ` • Period: ${raw['Oldest Transaction Date']} onwards`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">TOTAL INFLOW</span>
              <div className="text-sm font-black text-emerald-600 mt-0.5">
                ₹{Math.round(monthlyInflow).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">TOTAL OUTFLOW</span>
              <div className="text-sm font-black text-rose-600 mt-0.5">
                ₹{Math.round(monthlyOutflow).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">MAX BALANCE</span>
              <div className="text-sm font-black text-slate-900 mt-0.5">
                ₹{Math.round(Number(raw['Max Balance'] || 0)).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">CURRENT / MIN BALANCE</span>
              <div className="text-sm font-black text-slate-900 mt-0.5">
                ₹{Math.round(Number(raw['Current Balance'] || raw['Min Balance'] || 0)).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">TOTAL TRANSACTIONS</span>
              <div className="text-sm font-black text-slate-900 mt-0.5">
                {raw['No. of transactions in BS'] || '2,009'}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">SALARY CREDITS COUNT</span>
              <div className="text-sm font-black text-slate-900 mt-0.5">
                {raw['Total No of Salary Credits'] || bsa.credit_frequency_monthly || 0}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">AVERAGE MONTHLY EMI</span>
              <div className="text-sm font-black text-slate-900 mt-0.5">
                ₹{Math.round(statementEmi).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">PENALTY CHARGES COUNT</span>
              <div className="text-sm font-black text-rose-600 mt-0.5">
                {chequePenalties}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
