import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Wallet,
  Landmark,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  FileText,
  Activity,
  Layers,
  CheckCircle,
  XCircle,
  HelpCircle,
  ArrowUpRight,
  ArrowDownLeft,
  Smartphone,
  Banknote,
  Calendar,
  Check,
  Clock,
  FileSpreadsheet,
  ArrowRight
} from 'lucide-react';

export default function FiuAnalyticsView({ leadData, onNavigateTab }) {
  const [activeFiuSubTab, setActiveFiuSubTab] = useState('overview'); // 'overview' | 'fraud' | 'loans' | 'salary'
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 800);
  };

  // Check if bank statement is analyzed (Strictly Cycle Isolated)
  const isReloanCase = Boolean(
    leadData?.is_reloan || 
    leadData?.isReloan || 
    leadData?.reloan_record || 
    (leadData?.reloan_cycle && String(leadData?.reloan_cycle).toUpperCase().startsWith('R')) ||
    (leadData?.previous_loans && leadData.previous_loans.length > 0) ||
    (leadData?.loan_purpose && String(leadData.loan_purpose).toLowerCase().includes('reloan')) ||
    (leadData?.purpose && String(leadData.purpose).toLowerCase().includes('reloan'))
  );
  const isFreshCycle = !isReloanCase || Boolean(leadData?.is_cycle_r0_view);
  const reloanCycleName = isReloanCase ? (leadData?.reloan_cycle || 'R1') : null;

  const isAnalyzed = Boolean(
    isFreshCycle
      ? (leadData?.statement_analyzed === true || leadData?.bsa_status === 'COMPLETED' || (leadData?.raw_bsa_overall && Object.keys(leadData.raw_bsa_overall).length > 0))
      : (Boolean(leadData?.reloan_bsa?.statement_analyzed) || Boolean(leadData?.reloan_statement_analyzed))
  );

  // Extract BSA, BRS, raw metrics, fraud, salary, loans
  const bsa = leadData?.bsa_metrics || {};
  const brs = leadData?.brs_data || {};
  const raw = leadData?.raw_bsa_overall || {};
  const fraudList = Array.isArray(leadData?.raw_bsa_fraud) ? leadData.raw_bsa_fraud : [];
  const salaryList = Array.isArray(leadData?.raw_bsa_salary) ? leadData.raw_bsa_salary : [];
  const loanList = Array.isArray(leadData?.raw_bsa_loan) ? leadData.raw_bsa_loan : [];
  const categoriesList = Array.isArray(leadData?.raw_bsa_categories) ? leadData.raw_bsa_categories : [];

  // Key Financial Values
  const monthlyInflow = Number(raw['Total Amount of Credit Transactions'] || bsa.total_credits_monthly || bsa.monthly_income || 0);
  const monthlyOutflow = Number(raw['Total Amount of Debit Transactions'] || bsa.total_debits_monthly || 0);
  const statementSalary = Number(bsa.monthly_income || raw['Average Salary Amount'] || raw['Total Amount of Salary Credits'] || monthlyInflow || 0);
  const statementEmi = Number(raw['Average Monthly EMI'] || bsa.total_emi_monthly || 0);
  const abb = Number(raw['Average Bank Balance'] || bsa.average_balance || 0);
  const eodBalance = Number(raw['Average EOD Balance'] || bsa.average_balance || 0);
  const mab = Number(raw['Monthly Average Balance'] || raw['Average Bank Balance'] || abb || 0);
  const medianBalance = Number(raw['Median Balance'] || raw['Median EOD Balance'] || 0);
  const minBalance = Number(raw['Min Balance'] || 0);
  const maxBalance = Number(raw['Max Balance'] || 0);
  const closingBalance = Number(raw['Closing Balance'] || raw['Current Balance'] || 0);

  // Inward Bounces & Penalties
  const totalBounces = Number(bsa.emi_bounces !== undefined ? bsa.emi_bounces : (raw['Total No.of I / W Bounced'] || 0));
  const bounceAmount = Number(raw['Total amount of I / W Bounced'] || 0);
  const bounces1M = Number(raw['No. of I/W Cheque Bounces 1M'] || 0);
  const bounces3M = Number(raw['No. of I/W Cheque Bounces 3M'] || 0);
  const chqBounces = Number(raw['Total No. of I/W Chq Bounced'] || raw['Total Number of Outward Cheque Bounces'] || 0);
  const ecsBounces = Number(raw['Total No. of I/W ECS Bounced'] || 0);
  const penaltyCharges = Number(raw['Total Amount of Penalty Charges'] || 0);

  // FOIR & Surplus
  const netSurplus = monthlyInflow - monthlyOutflow;
  const foirVal = statementSalary > 0 
    ? ((statementEmi / statementSalary) * 100) 
    : (monthlyInflow > 0 ? ((statementEmi / monthlyInflow) * 100) : 0);
  const foirDisplay = foirVal.toFixed(1) + '%';

  // Banking Risk Score
  const bankingScore = brs.base_brs 
    ? Math.round(brs.base_brs) 
    : (brs.final_brs !== undefined ? Number(brs.final_brs) : 750);
  const riskBand = bankingScore >= 700 ? 'LOW RISK' : bankingScore >= 600 ? 'MODERATE RISK' : 'HIGH RISK';

  // Warnings count from fraud analysis
  const warningCount = fraudList.filter(f => f.result === 'applicable').length;
  const passedCount = fraudList.length > 0 ? (fraudList.length - warningCount) : 22;

  // Format date helper
  const formatDateStr = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB');
    } catch (e) {
      return dateStr;
    }
  };

  // If Bank Statement has NOT been analyzed yet, show clean Pending State
  if (!isAnalyzed) {
    const hasUploadedStatement = Boolean(
      leadData?.bsa_file_name ||
      (Array.isArray(leadData?.documents) && leadData.documents.some(d => /bank|statement/i.test(d.doc_type || d.file_name || '')))
    );

    return (
      <div className="space-y-4">
        {/* Header Banner: Pending */}
        <div
          style={{ background: 'linear-gradient(135deg, #064e3b 0%, #042f2e 100%)' }}
          className="rounded-2xl p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-emerald-900/40"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <Activity size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black tracking-tight uppercase">
                  FIU Bank Statement Intelligence & Risk Telemetry
                </h3>
                <span className="bg-amber-400/20 text-amber-200 border border-amber-300/30 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                  <Clock size={11} />
                  AWAITING STATEMENT ANALYSIS
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/70 mt-1">
                Lead ID: <span className="font-bold text-white">{leadData?.lead_number || leadData?.leadId || 'LEAD'}</span> • Applicant: <span className="font-bold text-white">{leadData?.name || 'Applicant'}</span> • Statement Telemetry Pending
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('2 Documents')}
                className="bg-emerald-900/60 hover:bg-emerald-800 text-emerald-100 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 border border-emerald-700/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>View Documents</span>
                <ArrowRight size={13} />
              </button>
            )}
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('6 Customer Banking')}
                className="bg-white hover:bg-emerald-50 text-emerald-950 text-xs font-black px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <span>Go to Banking Analyzer</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Center Pending State Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 shadow-xs text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4 ring-8 ring-emerald-50/50">
            <ShieldAlert size={32} />
          </div>

          <h3 className="text-lg font-black text-slate-900 tracking-tight mb-2">
            Statement Telemetry Not Generated Yet
          </h3>

          <p className="text-xs text-slate-500 max-w-xl mb-6 leading-relaxed">
            FIU Bank Statement Intelligence scans 12-month transaction histories to compute 23 underwriting risk indicators, detected recurring loan lines, payroll salary trails, and cashflow turnover metrics.
            <br />
            <strong className="text-slate-700">This report is generated dynamically once the applicant's bank statement is analyzed.</strong>
          </p>

          {/* Statement File Status Box */}
          <div className="w-full max-w-md p-4 rounded-2xl bg-slate-50 border border-slate-200/80 mb-6 text-left flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <FileText size={18} />
              </div>
              <div className="text-xs">
                <div className="font-bold text-slate-900">
                  {leadData?.bsa_file_name || 'Bank Statement File'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {hasUploadedStatement 
                    ? 'Statement uploaded • Ready for analysis' 
                    : 'No bank statement document uploaded'}
                </div>
              </div>
            </div>

            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider whitespace-nowrap ${
              hasUploadedStatement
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

        {/* 23 Risk Indicators Blueprint Preview */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">
                Underwriting Risk Indicators (23 Algorithmic Scans)
              </h4>
              <p className="text-[11px] text-slate-400">
                Rule-based checks executed upon bank statement ingestion
              </p>
            </div>
            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
              Standard 23 Checks Model
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {[
              'Negative Balance Occurrences', 'High Frequency Debit Velocity', 'Circular Fund Routing',
              'Sudden Inflow Spikes', 'Frequent Overdraft Usage', 'Gambling / Betting Keywords',
              'Late Night ATM Cash Dips', 'Cheque Bounce Counter', 'NACH Mandate Returns',
              'Salary Credit Irregularity', 'Multiple P2P Micro Transfers', 'Rapid Balance Depletion',
              'Loan Repayment Sinking Fund', 'Salary Provider Mismatch', 'Weekend Cash Hoarding',
              'Foreign Inward Remittance', 'Shell Company Narrative', 'Tax / GST Irregularity',
              'High Value Cash Deposits', 'Dormancy Recovery Spurts', 'ATM Velocity Violations',
              'Crypto Exchange Traces', 'Repeated Micro-Loan Debits'
            ].map((title, idx) => (
              <div key={idx} className="p-2.5 rounded-xl border border-slate-200/70 bg-slate-50/50 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">{idx + 1}. {title}</span>
                <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[9.5px] font-bold px-2 py-0.5 rounded uppercase">
                  Pending Statement
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Analyzed State: Render full dynamic FIU telemetry
  const statementPeriod = leadData?.bsa_start_date 
    ? `${formatDateStr(leadData.bsa_start_date)} to ${formatDateStr(leadData.bsa_end_date || 'Present')}`
    : (raw['Oldest Transaction Date'] ? `${raw['Oldest Transaction Date']} onwards` : 'Full Transaction Period');

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div
        style={{ background: 'linear-gradient(135deg, #064e3b 0%, #042f2e 100%)' }}
        className="rounded-2xl p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-emerald-900/40"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0 border border-emerald-500/30">
            <Activity size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black tracking-tight uppercase">
                FIU Bank Statement Intelligence & Risk Telemetry
              </h3>
              <span className="bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                ANALYSIS COMPLETED
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/70 mt-1">
              File: <span className="font-mono text-emerald-200 font-bold">{leadData?.bsa_file_name || 'bank_statement.pdf'}</span> • Period: {statementPeriod} • Completed: {formatDateStr(leadData?.bsa_completed_at) || 'Verified'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="bg-emerald-800/80 hover:bg-emerald-700/80 text-emerald-100 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 border border-emerald-600/40 transition-colors self-start sm:self-auto cursor-pointer whitespace-nowrap"
        >
          <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
          <span>Refresh Analytics</span>
        </button>
      </div>

      {/* 2. Top 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Banking Risk Score */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              <span>BANKING RISK SCORE</span>
              <span className={`w-2 h-2 rounded-full ${bankingScore >= 700 ? 'bg-emerald-500' : bankingScore >= 600 ? 'bg-blue-500' : 'bg-rose-500'}`} />
            </div>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-slate-900">{bankingScore}</span>
              <span className="text-xs font-bold text-slate-400">/ 900</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
              bankingScore >= 700
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : bankingScore >= 600
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}>
              {riskBand}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {warningCount} flags triggered
            </span>
          </div>
        </div>

        {/* Card 2: Income Stability */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              <span>INCOME STABILITY</span>
              <span className="w-2 h-2 rounded-full bg-blue-500" />
            </div>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-slate-900">
                {salaryList.length >= 6 ? '95%' : salaryList.length >= 3 ? '60%' : '35%'}
              </span>
              <span className="text-xs font-bold text-slate-400">Rating</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
              salaryList.length >= 5
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-indigo-50 text-indigo-700 border-indigo-200'
            }`}>
              {salaryList.length >= 5 ? 'HIGH STABILITY' : salaryList.length >= 2 ? 'MODERATE' : 'LOW STABILITY'}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {raw['Total No of Salary Credits'] || salaryList.length || 0} salary credits
            </span>
          </div>
        </div>

        {/* Card 3: Disposal Income */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              <span>DISPOSAL INCOME</span>
              <span className={`w-2 h-2 rounded-full ${netSurplus >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            </div>
            <div className={`text-2xl font-black mt-1 ${netSurplus >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
              {netSurplus >= 0 ? '₹' : '-₹'}{Math.abs(Math.round(netSurplus)).toLocaleString('en-IN')}
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
            <span className="text-[10px] font-semibold text-slate-500">
              Monthly Surplus
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              netSurplus >= 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}>
              {statementSalary > 0 ? ((netSurplus / statementSalary) * 100).toFixed(0) : 0}% of salary
            </span>
          </div>
        </div>

        {/* Card 4: FOIR Analytics */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              <span>FOIR ANALYTICS</span>
              <span className="w-2 h-2 rounded-full bg-teal-500" />
            </div>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-slate-900">{foirDisplay}</span>
              <span className="text-xs font-bold text-slate-400">Obligation</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
              foirVal <= 50
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}>
              {foirVal <= 50 ? 'SAFE (<= 50%)' : 'EXCEEDS 50%'}
            </span>
            <span className="text-[10px] font-bold text-slate-600">
              EMI: ₹{Math.round(statementEmi).toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Sub-Tab Toggle Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveFiuSubTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
            activeFiuSubTab === 'overview'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Overview & Telemetry
        </button>

        <button
          type="button"
          onClick={() => setActiveFiuSubTab('fraud')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            activeFiuSubTab === 'fraud'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <span>Risk Indicators ({fraudList.length || 23} Checks)</span>
          <span className={`px-1.5 py-0.2 text-[9.5px] font-black rounded-full ${
            warningCount > 0 ? 'bg-rose-500 text-white' : 'bg-emerald-600 text-white'
          }`}>
            {warningCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveFiuSubTab('loans')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            activeFiuSubTab === 'loans'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <span>Existing Loans & EMIs</span>
          <span className="px-1.5 py-0.2 text-[9.5px] bg-slate-200 text-slate-700 font-bold rounded-full">
            {loanList.length || Number(raw['No. of EMI / loan payments'] || 0)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveFiuSubTab('salary')}
          className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
            activeFiuSubTab === 'salary'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <span>Salary Credits History ({salaryList.length})</span>
          <HelpCircle size={12} className="text-slate-400" />
        </button>
      </div>

      {/* 4. Tab Content: Overview */}
      {activeFiuSubTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Balance Analytics */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Wallet size={16} className="text-slate-500" />
              <div>
                <h4 className="text-xs font-black text-slate-900">Balance Analytics</h4>
                <p className="text-[10px] text-slate-400">Liquidity & daily balance dynamics</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Average Bank Balance (ABB)</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(abb).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Monthly Average Balance (MAB)</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(mab).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Average EOD Balance</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(eodBalance).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Median Balance Cushion</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(medianBalance).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Minimum Balance Recorded</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(minBalance).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Maximum Balance Recorded</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(maxBalance).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500 font-medium text-[11px]">Closing Liquid Balance</span>
                <span className="font-black text-slate-900">₹{Math.round(closingBalance).toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Financial Obligation & Total EMI */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Landmark size={16} className="text-blue-600" />
              <div>
                <h4 className="text-xs font-black text-slate-900">Financial Obligation & Total EMI</h4>
                <p className="text-[10px] text-slate-400">Active loan deductions & run-rate</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Average Monthly EMI Run-Rate</span>
                <span className="font-black text-rose-600">₹{Math.round(statementEmi).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total EMI Payments (Tenure)</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Amount of Loan(EMI) Payments Last 1 Month'] || statementEmi)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total EMI Transactions Count</span>
                <span className="font-extrabold text-slate-900">{raw['No. of EMI / loan payments'] || loanList.length || 0} debits</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Loan Payments Last 1 Month</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Amount of Loan(EMI) Payments Last 1 Month'] || statementEmi)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Loan Payments Last 3 Months</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Amount of Loan(EMI) Payments Last 3 Month'] || (statementEmi * 3))).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Detected Active Loan Lines</span>
                <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-bold text-[10px]">
                  {loanList.length || Number(raw['No. of EMI / loan payments'] || 0)} records
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500 font-medium text-[11px]">ABB Times of EMI</span>
                <span className="font-black text-slate-900">
                  {raw['Avg Bank Balance Times of EMI'] ? `${raw['Avg Bank Balance Times of EMI']}x` : (statementEmi > 0 ? `${(abb / statementEmi).toFixed(2)}x` : 'N/A')}
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: EMI Bounce & Return Analytics */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <AlertTriangle size={16} className="text-amber-500" />
              <div>
                <h4 className="text-xs font-black text-slate-900">EMI Bounce & Return Analytics</h4>
                <p className="text-[10px] text-slate-400">NACH, ECS & Cheque return tracking</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total EMI Bounces</span>
                <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                  totalBounces === 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {totalBounces}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total Amount of EMI Bounces</span>
                <span className="font-extrabold text-slate-900">₹{Math.round(bounceAmount).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Bounces in Last 1 Month</span>
                <span className="font-extrabold text-slate-900">{bounces1M}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Bounces in Last 3 Months</span>
                <span className="font-extrabold text-slate-900">{bounces3M}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Inward Cheque Bounces</span>
                <span className="font-extrabold text-slate-900">{chqBounces}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Inward ECS / NACH Bounces</span>
                <span className="font-extrabold text-slate-900">{ecsBounces}</span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500 font-medium text-[11px]">Cheque Return Penalty Charges</span>
                <span className={`font-black ${penaltyCharges > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  ₹{Math.round(penaltyCharges).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Debit / Credit Turnover */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <TrendingUp size={16} className="text-blue-500" />
              <div>
                <h4 className="text-xs font-black text-slate-900">Debit / Credit Turnover</h4>
                <p className="text-[10px] text-slate-400">Cashflow velocity & turnover volume</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total Inflow (Credits)</span>
                <span className="font-black text-emerald-600">₹{Math.round(monthlyInflow).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total Outflow (Debits)</span>
                <span className="font-black text-rose-600">₹{Math.round(monthlyOutflow).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Debit / Credit Ratio</span>
                <span className="font-extrabold text-slate-900">
                  {raw['Debit/Credit Ratio'] ? `${Number(raw['Debit/Credit Ratio']).toFixed(3)}x` : '1.000x'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total Credit Transactions</span>
                <span className="font-extrabold text-slate-900">{raw['Total No. of Credit Transactions'] || '0'} txns</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total Debit Transactions</span>
                <span className="font-extrabold text-slate-900">{raw['Total No. of Debit Transactions'] || '0'} txns</span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500 font-medium text-[11px]">Average Credit Amount</span>
                <span className="font-black text-slate-900">
                  ₹{Math.round(Number(raw['Average Credit Amount'] || (monthlyInflow / Math.max(1, raw['Total No. of Credit Transactions'] || 1)))).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Card 5: UPI Analytics & Activity */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Smartphone size={16} className="text-indigo-600" />
              <div>
                <h4 className="text-xs font-black text-slate-900">UPI Analytics & Activity</h4>
                <p className="text-[10px] text-slate-400">Digital payments & peer transfers</p>
              </div>
            </div>

            {(() => {
              const upiDrVol = Number(raw['Total Amount of UPI Transaction Debit'] || 0);
              const upiDrCount = Number(raw['Total No. of UPI Transaction Debit'] || 0);
              const upiCrVol = Number(raw['Total Amount of UPI Transaction Credit'] || 0);
              const upiCrCount = Number(raw['Total No. of UPI Transaction Credit'] || 0);
              const upiNet = upiCrVol - upiDrVol;

              return (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-slate-50">
                    <span className="text-slate-500 font-medium text-[11px]">UPI Debits (Volume)</span>
                    <span className="font-black text-rose-600">₹{Math.round(upiDrVol).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-50">
                    <span className="text-slate-500 font-medium text-[11px]">UPI Debits (Count)</span>
                    <span className="font-extrabold text-slate-900">{upiDrCount} payments</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-50">
                    <span className="text-slate-500 font-medium text-[11px]">UPI Credits (Volume)</span>
                    <span className="font-black text-emerald-600">₹{Math.round(upiCrVol).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-50">
                    <span className="text-slate-500 font-medium text-[11px]">UPI Credits (Count)</span>
                    <span className="font-extrabold text-slate-900">{upiCrCount} receipts</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-50">
                    <span className="text-slate-500 font-medium text-[11px]">Total UPI Transactions</span>
                    <span className="font-extrabold text-slate-900">{upiDrCount + upiCrCount} total</span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-500 font-medium text-[11px]">Net UPI Flow</span>
                    <span className={`font-black ${upiNet >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {upiNet >= 0 ? '₹' : '-₹'}{Math.abs(Math.round(upiNet)).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Card 6: Cash & Consistency Analytics */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Banknote size={16} className="text-emerald-600" />
              <div>
                <h4 className="text-xs font-black text-slate-900">Cash & Consistency Analytics</h4>
                <p className="text-[10px] text-slate-400">Branch cash flow & salary velocity</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Average Monthly Salary</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Average Salary Amount'] || statementSalary)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Total Salary Deposited</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Total Amount of Salary Credits'] || statementSalary)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Salary Credited (Last 1 Month)</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Amount of Salary Credited Last 1 Month'] || statementSalary)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Salary Credited (Last 3 Months)</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Amount of Salary Credited Last 3 Months'] || (statementSalary * 3))).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Cash Deposits Amount</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Total Amount of Cash Deposits'] || 0)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500 font-medium text-[11px]">Cash Withdrawals Amount</span>
                <span className="font-extrabold text-slate-900">
                  ₹{Math.round(Number(raw['Amount of Cash Withdrawal Last 12 Months'] || 0)).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500 font-medium text-[11px]">Cash Velocity Rate</span>
                <span className="font-black text-slate-900">
                  {raw['Average Velocity'] ? `${raw['Average Velocity']} pts` : '0.00 pts'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Risk Indicators (23 Checks) */}
      {activeFiuSubTab === 'fraud' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">
                Underwriting Risk Indicators ({fraudList.length || 23} Checks)
              </h4>
              <p className="text-[11px] text-slate-400">
                Algorithmic heuristic anomaly scans across statement transaction logs
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
              {passedCount} Passed • {warningCount} Warning{warningCount === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {fraudList.length > 0 ? (
              fraudList.map((check, idx) => {
                const isWarning = check.result === 'applicable';
                const txnCount = Array.isArray(check.transactions) ? check.transactions.length : 0;

                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
                      isWarning
                        ? 'bg-amber-50/40 border-amber-200'
                        : 'bg-slate-50/70 border-slate-200/70'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black text-slate-800">
                        {idx + 1}. {check.type}
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">
                        {isWarning
                          ? `${txnCount > 0 ? txnCount : 1} suspicious instance(s) detected during statement analysis`
                          : 'No anomalous transaction behavior detected'}
                      </div>
                      {check.dg_bdtin_code && (
                        <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                          Code: {check.dg_bdtin_code}
                        </div>
                      )}
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0 ${
                        isWarning
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {isWarning ? 'WARNING' : 'PASS'}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="col-span-2 p-6 text-center text-slate-500 text-xs">
                No fraud checks data found in statement payload.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Existing Loans & EMIs */}
      {activeFiuSubTab === 'loans' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">
                Detected Recurring Loan & EMI Transactions
              </h4>
              <p className="text-[11px] text-slate-400">
                Loan debits and disbursements identified from statement narrations
              </p>
            </div>
            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">
              {loanList.length} Records Identified
            </span>
          </div>

          {loanList.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
                  <tr>
                    <th className="px-4 py-3 rounded-l-lg">DATE</th>
                    <th className="px-4 py-3">LENDER / NARRATION</th>
                    <th className="px-4 py-3">CATEGORY</th>
                    <th className="px-4 py-3">MODE</th>
                    <th className="px-4 py-3 rounded-r-lg">AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loanList.map((loan, idx) => {
                    const isDebit = loan.amount < 0;
                    return (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {formatDateStr(loan.date)}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900 max-w-md truncate">
                          {loan.narration}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            isDebit ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {loan.category || (isDebit ? 'Loan EMI' : 'Disbursal')}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {loan.payment_mode || 'DIRECT'}
                        </td>
                        <td className={`px-4 py-3 font-black whitespace-nowrap ${
                          isDebit ? 'text-rose-600' : 'text-emerald-600'
                        }`}>
                          {isDebit ? '-₹' : '+₹'}{Math.abs(Math.round(loan.amount)).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
              <CheckCircle size={28} className="mx-auto text-emerald-600 mb-2" />
              <div className="text-xs font-black text-slate-800">
                No Recurring Loan / EMI Debits Detected
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Zero active private EMI deductions identified in statement logs.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Salary Credits History */}
      {activeFiuSubTab === 'salary' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase">
                Salary Credits History & Narration Trail
              </h4>
              <p className="text-[11px] text-slate-400">Employer deposit frequency and payroll consistency</p>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              {salaryList.length} Credits Recorded • Avg: ₹{Math.round(Number(raw['Average Salary Amount'] || statementSalary)).toLocaleString('en-IN')}
            </span>
          </div>

          {salaryList.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
                  <tr>
                    <th className="px-4 py-3 rounded-l-lg">DATE</th>
                    <th className="px-4 py-3">EMPLOYER / NARRATION</th>
                    <th className="px-4 py-3">CATEGORY</th>
                    <th className="px-4 py-3">BALANCE AFTER</th>
                    <th className="px-4 py-3 rounded-r-lg">CREDIT AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salaryList.map((sal, idx) => {
                    const isCredit = sal.amount > 0;
                    return (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {formatDateStr(sal.date)}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900 max-w-md truncate">
                          {sal.narration}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-[10px] font-bold">
                            {sal.category || 'Salary'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                          {sal.balance ? `₹${Math.round(Number(sal.balance)).toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className={`px-4 py-3 font-black whitespace-nowrap ${
                          isCredit ? 'text-emerald-600' : 'text-slate-700'
                        }`}>
                          {isCredit ? '+₹' : '₹'}{Math.abs(Math.round(sal.amount)).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
              <HelpCircle size={28} className="mx-auto text-slate-400 mb-2" />
              <div className="text-xs font-black text-slate-800">
                No Corporate Salary Credits Identified
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Statement credits correspond to non-salary peer UPI or direct account transfers.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
