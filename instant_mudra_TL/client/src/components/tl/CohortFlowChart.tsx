import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Activity,
  GitFork,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  FileText,
  Ban,
  Sparkles,
  Zap,
  Clock,
  TrendingUp,
  Info,
  PhoneCall,
  Check,
  Layers,
  HelpCircle
} from 'lucide-react';
import { YesterdayCohortData } from '../../types/tl';

interface CohortFlowChartProps {
  data?: YesterdayCohortData['summary'];
  onFilterStagnant?: () => void;
  onSelectStage?: (stageKey: string) => void;
  activeStage?: string | null;
}

export const CohortFlowChart: React.FC<CohortFlowChartProps> = ({
  data,
  onFilterStagnant,
  onSelectStage,
  activeStage
}) => {
  const [showExplanation, setShowExplanation] = useState(false);

  const yesterdayTotalCases = data?.yesterdayTotalCases ?? 0;

  // Breakdown at yesterday's close (Where files were)
  const creditReview = data?.breakdownYesterdayClose?.creditReview ?? 0;
  const accountsPending = data?.breakdownYesterdayClose?.accountsPending ?? 0;
  const pendingAction =
    data?.breakdownYesterdayClose?.pendingAction ?? (data?.breakdownYesterdayClose?.inReview ?? 0);
  const onboardingPending =
    data?.breakdownYesterdayClose?.onboardingPending ??
    (data?.breakdownYesterdayClose?.docsPending ?? 0);
  const rejectedCooling = data?.breakdownYesterdayClose?.rejectedCooling ?? 0;

  // Today's live outcomes (What happened to them today)
  const workedOnToday = data?.todayTransitions?.workedOnToday ?? 0;
  const movedToDisbursed = data?.todayTransitions?.movedToDisbursed ?? 0;
  const departmentProcessing =
    data?.todayTransitions?.departmentProcessing ?? (creditReview + accountsPending);
  const stagnant24h = data?.todayTransitions?.stagnant24h ?? 0;
  const rejectedCooldown =
    data?.todayTransitions?.rejectedCooldown ??
    (rejectedCooling || (data?.todayTransitions?.movedToRejected ?? 0));

  const pct = (val: number, total: number) => {
    if (!total || total === 0) return '0%';
    return `${Math.round((val / total) * 100)}%`;
  };

  return (
    <div className="bg-white p-5 sm:p-7 rounded-3xl border border-slate-200/90 shadow-sm relative overflow-hidden text-slate-800 space-y-6 animate-fade-in">
      {/* Decorative ambient background blur */}
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-teal-50/60 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-emerald-50/40 rounded-full blur-3xl pointer-events-none" />

      {/* 1. Executive Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-5 border-b border-slate-100 gap-4 relative z-10">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3.5 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-500/25 flex-shrink-0">
            <GitFork className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight font-display">
                Carryover Pipeline Migration &amp; Velocity
              </h2>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1.5 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-teal-600 animate-pulse"></span>
                <span>{yesterdayTotalCases} Total Carryover Files</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-1 leading-relaxed">
              Track yesterday's open loan files step-by-step: what got disbursed, what is under review, and what needs immediate action.
            </p>
          </div>
        </div>

        {/* Quick Outcome Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowExplanation(!showExplanation)}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
          >
            <HelpCircle className="w-3.5 h-3.5 text-teal-600" />
            <span>How to Read This</span>
          </button>

          <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Disbursed Today: <strong className="text-emerald-950 font-black">{movedToDisbursed}</strong></span>
          </div>

          <div className="px-3.5 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>Credit / Accounts: <strong className="text-teal-950 font-black">{departmentProcessing}</strong></span>
          </div>

          {stagnant24h > 0 && (
            <button
              onClick={onFilterStagnant}
              className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all animate-pulse"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              <span>Action Required: <strong className="text-rose-950 font-black">{stagnant24h} Leads</strong></span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Simple Explanation Guide (Collapsible) */}
      {showExplanation && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-50/90 via-emerald-50/90 to-teal-50/90 border border-teal-200 text-xs text-slate-700 animate-float-up space-y-2">
          <div className="flex items-center justify-between font-bold text-teal-950 text-xs">
            <span className="flex items-center gap-1.5 font-display">
              <Info className="w-4 h-4 text-teal-600" />
              How the Carryover Flow Works (Simple 2-Step Logic):
            </span>
            <button onClick={() => setShowExplanation(false)} className="text-slate-400 hover:text-slate-600 font-bold p-1">
              ✕
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="bg-white/80 p-3 rounded-xl border border-teal-100">
              <strong className="text-teal-900 block font-bold mb-0.5">Left Box (Step 1): Kal Raat Ko Files Kaha Thi?</strong>
              Shows the status of all {yesterdayTotalCases} unfinished customer applications when the CRM closed yesterday.
            </div>
            <div className="bg-white/80 p-3 rounded-xl border border-teal-100">
              <strong className="text-emerald-900 block font-bold mb-0.5">Right Box (Step 2): Aaj Subah Se Unka Kya Hua?</strong>
              Shows real-time progress today: which loans disbursed, which are being verified by Credit/Accounts, and which are stuck without any call.
            </div>
          </div>
        </div>
      )}

      {/* 3. Executive Storyline Summary Banner (The 10-Second Takeaway) */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-50 via-teal-50/30 to-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xl bg-teal-600 text-white flex items-center justify-center flex-shrink-0 shadow-2xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="text-slate-700 leading-relaxed">
            <span className="font-extrabold text-slate-900 font-display">Today's Story in Short: </span>
            Out of <strong className="text-slate-950 font-black">{yesterdayTotalCases} carried-over files</strong>,{' '}
            <strong className="text-emerald-700 font-bold">{movedToDisbursed} converted to disbursal today</strong>,{' '}
            <strong className="text-teal-800 font-bold">{departmentProcessing} are in Credit/Accounts verification</strong>,{' '}
            <strong className="text-teal-700 font-bold">{workedOnToday} are being actively called</strong>, and{' '}
            {stagnant24h > 0 ? (
              <span className="inline-flex items-center gap-1 font-extrabold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                <AlertTriangle className="w-3 h-3" />
                {stagnant24h} untouched files need immediate reassignment!
              </span>
            ) : (
              <span className="font-bold text-emerald-700">0 files are overdue.</span>
            )}
          </div>
        </div>

        {stagnant24h > 0 && (
          <button
            onClick={onFilterStagnant}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold rounded-xl shadow-xs transition-all flex items-center gap-1.5 self-start md:self-auto flex-shrink-0 cursor-pointer font-display"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span>Reassign {stagnant24h} Now</span>
          </button>
        )}
      </div>

      {/* 4. MAIN FLOW VISUALIZATION (Two Interactive Columns with Central Connecting Flow) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch relative">
        {/* ========================================================= */}
        {/* LEFT COLUMN: STEP 1 - YESTERDAY'S CLOSING (Kal Ka Status) */}
        {/* ========================================================= */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-slate-50/70 p-4.5 rounded-2xl border border-slate-200 space-y-3.5">
          {/* Column Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 font-display flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                STEP 1: YESTERDAY'S CLOSING BALANCE
              </div>
              <div className="text-xs font-extrabold text-slate-800 mt-0.5">
                Where files were when yesterday closed
              </div>
            </div>
            <span className="text-xs font-black text-slate-900 bg-white border border-slate-200 px-3 py-1 rounded-xl shadow-2xs font-display">
              {yesterdayTotalCases} Leads Baseline
            </span>
          </div>

          {/* Stage Cards */}
          <div className="space-y-2.5 flex-1">
            {/* Card 1: Credit Underwriting Queue */}
            <div
              onClick={() => onSelectStage?.('credit')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer group shadow-2xs ${
                activeStage === 'credit'
                  ? 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-500/20'
                  : 'bg-white border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/20'
              }`}
            >
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 flex-shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-extrabold text-slate-900 block group-hover:text-indigo-700 transition-colors">
                      Credit Underwriting Queue
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Document validation &amp; CAM assessment
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-indigo-700 font-black tabular-nums text-sm font-display">
                    {creditReview}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(creditReview, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-indigo-600 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(creditReview, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Card 2: Accounts Payout Pending */}
            <div
              onClick={() => onSelectStage?.('accounts')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer group shadow-2xs ${
                activeStage === 'accounts'
                  ? 'bg-purple-50 border-purple-400 ring-2 ring-purple-500/20'
                  : 'bg-white border-slate-200/90 hover:border-purple-300 hover:bg-purple-50/20'
              }`}
            >
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-100 flex-shrink-0">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-extrabold text-slate-900 block group-hover:text-purple-700 transition-colors">
                      Accounts Payout Pending
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Approved, awaiting NEFT/RTGS disbursal
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-purple-700 font-black tabular-nums text-sm font-display">
                    {accountsPending}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(accountsPending, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-purple-600 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(accountsPending, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Card 3: Pending Officer Outreach */}
            <div
              onClick={() => onSelectStage?.('pending')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer group shadow-2xs ${
                activeStage === 'pending'
                  ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-500/20'
                  : 'bg-white border-slate-200/90 hover:border-sky-300 hover:bg-sky-50/20'
              }`}
            >
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-100 flex-shrink-0">
                    <PhoneCall className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-extrabold text-slate-900 block group-hover:text-sky-700 transition-colors">
                      Pending Officer Outreach
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Customer follow-up or document retrieval
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-sky-700 font-black tabular-nums text-sm font-display">
                    {pendingAction}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(pendingAction, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-sky-600 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(pendingAction, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Card 4: Onboarding / KYC In Progress */}
            <div
              onClick={() => onSelectStage?.('onboarding')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer group shadow-2xs ${
                activeStage === 'onboarding'
                  ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-500/20'
                  : 'bg-white border-slate-200/90 hover:border-amber-300 hover:bg-amber-50/20'
              }`}
            >
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-100 flex-shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-extrabold text-slate-900 block group-hover:text-amber-700 transition-colors">
                      Onboarding &amp; KYC In Progress
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Aadhaar/PAN document upload
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-amber-700 font-black tabular-nums text-sm font-display">
                    {onboardingPending}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(onboardingPending, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-amber-500 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(onboardingPending, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Card 5: Policy Rejected / 45-Day Cooldown */}
            <div
              onClick={() => onSelectStage?.('rejected')}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer group shadow-2xs ${
                activeStage === 'rejected'
                  ? 'bg-slate-100 border-slate-400 ring-2 ring-slate-400/20'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-slate-100 text-slate-500 border border-slate-200 flex-shrink-0">
                    <Ban className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-bold text-slate-600 block">
                      Policy Rejected / 45-Day Cooldown
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Credit score or pincode policy decline
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-slate-600 font-black tabular-nums text-sm font-display">
                    {rejectedCooling}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(rejectedCooling, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-slate-400 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(rejectedCooling, yesterdayTotalCases) }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* CENTER COLUMN: THE FLOW CONDUIT (Floor Movement Arrow)    */}
        {/* ========================================================= */}
        <div className="hidden lg:flex lg:col-span-2 flex-col items-center justify-center text-center px-1">
          <div className="relative flex flex-col items-center">
            {/* Pulsing indicator line */}
            <div className="w-0.5 h-12 bg-gradient-to-b from-teal-400 via-emerald-500 to-teal-600 mb-2 rounded-full" />

            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-600 text-white flex items-center justify-center shadow-lg shadow-teal-500/30 group hover:scale-105 transition-transform">
              <ArrowRight className="w-7 h-7 animate-pulse" />
            </div>

            <div className="mt-3">
              <span className="text-[11px] font-black text-slate-900 uppercase tracking-wider font-display block">
                Today's Movement
              </span>
              <span className="text-[10px] text-teal-800 font-bold block bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200 mt-1">
                Live Migration
              </span>
            </div>

            <div className="w-0.5 h-12 bg-gradient-to-b from-teal-600 via-emerald-500 to-teal-400 mt-2 rounded-full" />
          </div>
        </div>

        {/* ========================================================= */}
        {/* RIGHT COLUMN: STEP 2 - TODAY'S OUTCOMES (Aaj Ka Status)   */}
        {/* ========================================================= */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white p-4.5 rounded-2xl border-2 border-teal-200/80 shadow-xs space-y-3.5">
          {/* Column Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-emerald-800 font-display flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                STEP 2: TODAY'S LIVE OUTCOMES
              </div>
              <div className="text-xs font-extrabold text-slate-800 mt-0.5">
                Where those {yesterdayTotalCases} files stand right now
              </div>
            </div>
            <span className="text-xs font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl shadow-2xs font-display flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Live Real-Time
            </span>
          </div>

          {/* Outcome Cards */}
          <div className="space-y-2.5 flex-1">
            {/* Outcome 1: Disbursed Today (SUCCESS) */}
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-50 to-emerald-50/50 border-2 border-emerald-300 shadow-2xs hover:border-emerald-400 transition-all">
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-xs flex-shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-emerald-950 font-display">
                        1. Loan Disbursed
                      </span>
                      <span className="px-1.5 py-0.2 rounded-md bg-emerald-200/80 text-emerald-900 text-[9px] font-extrabold uppercase">
                        🎉 Success
                      </span>
                    </div>
                    <span className="text-[11px] text-emerald-800 font-medium block">
                      Money successfully transferred to borrower's account
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-emerald-700 font-black tabular-nums text-base font-display">
                    {movedToDisbursed}
                  </span>
                  <span className="text-[10px] text-emerald-700 font-bold ml-1">
                    ({pct(movedToDisbursed, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-emerald-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-emerald-500 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(movedToDisbursed, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Outcome 2: Credit & Accounts Review */}
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-indigo-50/90 to-indigo-50/40 border border-indigo-200/90 shadow-2xs hover:border-indigo-300 transition-all">
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700 border border-indigo-200 flex-shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-indigo-950 font-display">
                        2. Credit &amp; Accounts Review
                      </span>
                      <span className="px-1.5 py-0.2 rounded-md bg-indigo-100 text-indigo-800 text-[9px] font-extrabold uppercase">
                        In Progress
                      </span>
                    </div>
                    <span className="text-[11px] text-indigo-800 font-medium block">
                      Under active verification &amp; banking clearance
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-indigo-700 font-black tabular-nums text-base font-display">
                    {departmentProcessing}
                  </span>
                  <span className="text-[10px] text-indigo-600 font-bold ml-1">
                    ({pct(departmentProcessing, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-indigo-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-indigo-600 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(departmentProcessing, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Outcome 3: Processed in CRM Today */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/90 shadow-2xs hover:border-teal-300 transition-all">
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-teal-100 text-teal-800 border border-teal-200 flex-shrink-0">
                    <Activity className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-extrabold text-slate-900 block">
                      3. Processed in CRM Today
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Loan officer called customer or logged follow-up today
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-teal-800 font-black tabular-nums text-base font-display">
                    {workedOnToday}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(workedOnToday, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-teal-600 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(workedOnToday, yesterdayTotalCases) }}
                />
              </div>
            </div>

            {/* Outcome 4: Overdue Pipeline (>24h Untouched) - CRITICAL CALLOUT */}
            <div
              onClick={onFilterStagnant}
              className="p-3.5 rounded-xl bg-gradient-to-r from-rose-50 via-rose-50/80 to-amber-50/50 border-2 border-rose-300 shadow-2xs hover:border-rose-400 cursor-pointer transition-all group relative overflow-hidden"
            >
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-rose-600 text-white shadow-xs animate-pulse flex-shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-rose-950 font-display">
                        4. Overdue Pipeline (&gt;24h Untouched)
                      </span>
                      <span className="px-1.5 py-0.2 rounded-md bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider animate-pulse">
                        ⚠️ Action Required
                      </span>
                    </div>
                    <span className="text-[11px] text-rose-800 font-bold block mt-0.5">
                      Zero telecaller touch today. High drop-off risk!
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-rose-700 font-black tabular-nums text-base font-display">
                    {stagnant24h}
                  </span>
                  <span className="text-[10px] text-rose-600 font-bold ml-1">
                    ({pct(stagnant24h, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-rose-100 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-rose-500 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(stagnant24h, yesterdayTotalCases) }}
                />
              </div>
              <div className="mt-2.5 pt-2 border-t border-rose-200 flex items-center justify-between text-[11px]">
                <span className="text-rose-900 font-bold">
                  Click to inspect &amp; reassign these {stagnant24h} leads below ↓
                </span>
                <span className="font-extrabold text-rose-700 group-hover:translate-x-1 transition-transform flex items-center gap-0.5">
                  <span>View Leads</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>

            {/* Outcome 5: Policy Cooldown & Closed */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 shadow-2xs">
              <div className="flex justify-between items-start text-xs mb-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-slate-200 text-slate-500 border border-slate-300 flex-shrink-0">
                    <Ban className="w-4 h-4" />
                  </span>
                  <div>
                    <span className="font-bold text-slate-600 block">
                      5. Policy Cooldown &amp; Closed
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      45-day system freeze (No calling permitted)
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-slate-600 font-black tabular-nums text-base font-display">
                    {rejectedCooldown}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold ml-1">
                    ({pct(rejectedCooldown, yesterdayTotalCases)})
                  </span>
                </div>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-slate-400 h-1.5 rounded-full transition-all duration-700"
                  style={{ width: pct(rejectedCooldown, yesterdayTotalCases) }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
