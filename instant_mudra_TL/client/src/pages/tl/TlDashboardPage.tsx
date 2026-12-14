import React, { useState } from 'react';
import {
  Users,
  PhoneCall,
  FileCheck2,
  BadgePercent,
  Wallet,
  Coins,
  ArrowRight,
  RefreshCw,
  Trophy,
  AlertTriangle,
  Building2,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowUpRight,
  Layers,
  UserCheck,
  Activity,
  Zap
} from 'lucide-react';
import { TlOverviewData } from '../../types/tl';
import { DateRange } from '../../components/tl/DateRangePicker';

export type DeptTab = 'telecalling' | 'credit' | 'sanction' | 'accounts' | 'collections';

interface TlDashboardPageProps {
  overview: TlOverviewData | undefined;
  isLoading: boolean;
  onNavigateTab: (tab: any, filters?: any) => void;
  dateRange?: DateRange;
  onDateRangeChange?: (range: DateRange) => void;
  onRefresh?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenWatchdog?: () => void;
}

export const TlDashboardPage: React.FC<TlDashboardPageProps> = ({
  overview,
  isLoading,
  onNavigateTab,
  onRefresh,
  onOpenLeaderboard,
  onOpenWatchdog
}) => {
  const [selectedDept, setSelectedDept] = useState<DeptTab>('telecalling');

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  const wf = overview?.workforce;
  const pl = overview?.pipeline;
  const cl = overview?.collections;
  const br = overview?.branch;

  const totalStaff = wf?.totalStaff || 0;
  const onlineStaff = wf?.online || 0;
  const idleStaff = wf?.idle || 0;
  const activeStaffRatio = totalStaff > 0 ? Math.round((onlineStaff / totalStaff) * 100) : 0;
  const totalQueueCases =
    (pl?.callingQueue || 0) +
    (pl?.creditQueue || 0) +
    (pl?.sanctionQueue || 0) +
    (pl?.accountsQueue || 0);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 select-none animate-fade-in text-slate-800">
      {/* ── 1. Clean, Breathable Operations Header ── */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs relative overflow-hidden">
        {/* Subtle decorative emerald gradient bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-500 via-emerald-500 to-amber-400" />

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1.5 font-mono">
                <Building2 className="w-3 h-3 text-teal-600" />
                {br?.name || 'Assigned Branch'} ({br?.code || 'BR'})
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                LIVE FLOOR RADAR
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight font-display">
              Operations Control &amp; Floor Monitoring
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Real-time branch telemetry across Telecalling, Credit Underwriting, Sanctions, Disbursals, and Recovery.
            </p>
          </div>

          {/* Quick Action Tools */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => onNavigateTab('leads')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Reassign Desk</span>
            </button>
            <button
              onClick={onOpenLeaderboard}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Leaderboard</span>
            </button>
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={isLoading}
                title="Refresh Live Data"
                className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-teal-600' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── 1.5. Fresh Onboarded Applications (Actionable TL Allocation Banner) ── */}
      <div className="bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 rounded-3xl p-5 text-white border border-emerald-500/30 shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-emerald-500/10 to-transparent pointer-events-none" />
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1.5 font-mono">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                CUSTOMER SELF-ONBOARDING QUEUE
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                Awaiting Telecaller Assignment
              </span>
            </div>
            <h2 className="text-lg md:text-xl font-black text-white tracking-tight flex items-center gap-2">
              <span>Fresh Onboarded Applications</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500 text-slate-950">
                {pl?.freshOnboardingCount || 0} Leads
              </span>
            </h2>
            <p className="text-xs text-slate-300 font-medium max-w-2xl">
              Applicants who have finished registration, PAN verification, selfie KYC &amp; loan selection. These leads are held by the Team Leader and will NOT auto-distribute to telecallers until you manually assign them.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
            <div className="text-right px-4 py-2 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Unassigned Cases</div>
              <div className="text-xl font-black text-amber-400 tabular-nums">
                {pl?.unassignedOnboardingCount ?? pl?.freshOnboardingCount ?? 0}
              </div>
            </div>
            <button
              onClick={() => onNavigateTab('leads', { category: 'ONBOARDED' })}
              className="px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 shadow-lg hover:shadow-emerald-500/25 transition cursor-pointer flex items-center gap-2"
            >
              <span>Allocate Onboarded Leads ({pl?.freshOnboardingCount || 0})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. Primary 4-Metric Command Cards (Airy & High-Impact) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Staff Floor */}
        <div
          onClick={() => onNavigateTab('matrix')}
          className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs hover:border-teal-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider font-display">Floor Workforce</span>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-100 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 tracking-tight font-display tabular-nums">
            {isLoading ? '...' : totalStaff} <span className="text-sm font-semibold text-slate-400">staff</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
            <span className="flex items-center gap-1.5 text-emerald-700 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {onlineStaff} Active Online
            </span>
            {(wf as any)?.onBreak > 0 ? (
              <span className="flex items-center gap-1 text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                ☕ {(wf as any).onBreak} On Break
              </span>
            ) : (
              <span className="text-slate-400 font-mono">{activeStaffRatio}% Capacity</span>
            )}
          </div>
        </div>

        {/* Card 2: Active Pipeline Queue */}
        <div
          onClick={() => onNavigateTab('leads')}
          className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs hover:border-teal-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider font-display">Pipeline in Flight</span>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-100 group-hover:scale-105 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 tracking-tight font-display tabular-nums">
            {isLoading ? '...' : totalQueueCases} <span className="text-sm font-semibold text-slate-400">cases</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Telecall + Credit + Sanction + Disbursal</span>
            <span className="text-teal-700 font-bold">View Desk →</span>
          </div>
        </div>

        {/* Card 3: Disbursed Volume */}
        <div
          onClick={() => onNavigateTab('accounts')}
          className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs hover:border-emerald-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider font-display">Disbursed Capital</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 group-hover:scale-105 transition-transform">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-800 tracking-tight font-display tabular-nums truncate">
            {formatInr(pl?.totalDisbursedAmount || 0)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span className="font-bold text-emerald-700">{pl?.disbursedCount || 0} Loans Disbursed</span>
            <span>Settled Today</span>
          </div>
        </div>

        {/* Card 4: Floor Conversion Rate */}
        <div
          onClick={() => onNavigateTab('yesterday')}
          className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs hover:border-teal-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider font-display">Conversion Rate</span>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-100 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 tracking-tight font-display tabular-nums">
            {(pl as any)?.conversionRate ?? (pl?.totalLeads && pl.totalLeads > 0 ? Math.round(((pl.disbursedCount || 0) / pl.totalLeads) * 100) : 0)}%
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
            <span className="text-teal-700 font-bold">24-Hour TAT Speed</span>
            <span>Live Floor Quality</span>
          </div>
        </div>
      </div>

      {/* ── 3. Streamlined 5-Stage Loan Pipeline Velocity Track ── */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              <span>Branch Loan Pipeline Throughput</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              Click any stage to filter leads or review queue bottlenecks
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('leads')}
            className="text-xs font-bold text-teal-700 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
          >
            Open All Leads <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {/* Stage 1 */}
          <div
            onClick={() => onNavigateTab('telecallers')}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-teal-50/60 border border-slate-200/80 hover:border-teal-300 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
              <span>1. Telecalling</span>
              <PhoneCall className="w-3.5 h-3.5 text-teal-600" />
            </div>
            <div className="text-xl font-black text-slate-900 tabular-nums">
              {pl?.callingQueue || 0}
            </div>
            <span className="text-[10px] text-slate-400 block mt-1">Pending Outreach</span>
          </div>

          {/* Stage 2 */}
          <div
            onClick={() => onNavigateTab('credit')}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-emerald-50/60 border border-slate-200/80 hover:border-emerald-300 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
              <span>2. Credit Underwriting</span>
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-xl font-black text-slate-900 tabular-nums">
              {pl?.creditQueue || 0}
            </div>
            <span className="text-[10px] text-slate-400 block mt-1">KYC / Doc Check</span>
          </div>

          {/* Stage 3 */}
          <div
            onClick={() => onNavigateTab('sanction')}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-teal-50/60 border border-slate-200/80 hover:border-teal-300 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
              <span>3. Sanctions</span>
              <BadgePercent className="w-3.5 h-3.5 text-teal-600" />
            </div>
            <div className="text-xl font-black text-slate-900 tabular-nums">
              {pl?.sanctionQueue || 0}
            </div>
            <span className="text-[10px] text-slate-400 block mt-1">CAM Appraisals</span>
          </div>

          {/* Stage 4 */}
          <div
            onClick={() => onNavigateTab('accounts')}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-emerald-50/60 border border-slate-200/80 hover:border-emerald-300 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
              <span>4. Disbursals</span>
              <Wallet className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-xl font-black text-emerald-800 tabular-nums">
              {pl?.accountsQueue || 0}
            </div>
            <span className="text-[10px] text-slate-400 block mt-1">Payout Settlement</span>
          </div>

          {/* Stage 5 */}
          <div
            onClick={() => onNavigateTab('collections')}
            className="p-3.5 rounded-2xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 hover:border-amber-300 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
              <span>5. Collections</span>
              <Coins className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="text-xl font-black text-amber-800 tabular-nums">
              {cl?.totalCases || 0}
            </div>
            <span className="text-[10px] text-slate-400 block mt-1">Active Servicing</span>
          </div>
        </div>
      </div>

      {/* ── 4. Focused Department Monitoring Spotlight (Interactive Tab Switcher) ── */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
              <Zap className="w-4 h-4 text-teal-600" />
              <span>Department Telemetry Deep Dive</span>
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Select a department below to focus on its real-time operational capacity
            </p>
          </div>

          {/* Switcher Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 overflow-x-auto w-full sm:w-auto">
            <button
              onClick={() => setSelectedDept('telecalling')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                selectedDept === 'telecalling'
                  ? 'bg-white text-teal-900 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Telecalling</span>
            </button>
            <button
              onClick={() => setSelectedDept('credit')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                selectedDept === 'credit'
                  ? 'bg-white text-emerald-900 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Credit Underwriting</span>
            </button>
            <button
              onClick={() => setSelectedDept('sanction')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                selectedDept === 'sanction'
                  ? 'bg-white text-teal-900 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BadgePercent className="w-3.5 h-3.5" />
              <span>Sanction Desk</span>
            </button>
            <button
              onClick={() => setSelectedDept('accounts')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                selectedDept === 'accounts'
                  ? 'bg-white text-emerald-900 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Disbursals</span>
            </button>
            <button
              onClick={() => setSelectedDept('collections')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                selectedDept === 'collections'
                  ? 'bg-white text-amber-900 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Collections</span>
            </button>
          </div>
        </div>

        {/* Dynamic Department Content Box */}
        {selectedDept === 'telecalling' && (
          <div className="p-5 rounded-2xl bg-teal-50/40 border border-teal-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-fade-in">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-teal-600 text-white">
                  <PhoneCall className="w-4 h-4" />
                </span>
                <h3 className="font-extrabold text-sm text-slate-900 font-display">
                  Telecaller Floor Operations
                </h3>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Active telecallers logged in: <strong className="text-slate-900">{wf?.departments?.telecalling || 1}</strong> · Pending lead queue: <strong className="text-teal-800">{pl?.callingQueue || 0}</strong>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Uncontacted Leads</div>
                <div className="text-base font-black text-teal-800">{pl?.callingQueue || 0} Leads</div>
              </div>
              <button
                onClick={() => onNavigateTab('telecallers')}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                Inspect Telecallers →
              </button>
            </div>
          </div>
        )}

        {selectedDept === 'credit' && (
          <div className="p-5 rounded-2xl bg-emerald-50/40 border border-emerald-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-fade-in">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-emerald-600 text-white">
                  <FileCheck2 className="w-4 h-4" />
                </span>
                <h3 className="font-extrabold text-sm text-slate-900 font-display">
                  Credit Underwriting Desk
                </h3>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Pending underwriter queue: <strong className="text-emerald-800">{pl?.creditQueue || 0} files</strong> · Verification accuracy rate: <strong className="text-slate-900">100%</strong>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Queue Status</div>
                <div className="text-base font-black text-emerald-800">{pl?.creditQueue || 0} Files</div>
              </div>
              <button
                onClick={() => onNavigateTab('credit')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                Inspect Credit Queue →
              </button>
            </div>
          </div>
        )}

        {selectedDept === 'sanction' && (
          <div className="p-5 rounded-2xl bg-teal-50/40 border border-teal-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-fade-in">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-teal-600 text-white">
                  <BadgePercent className="w-4 h-4" />
                </span>
                <h3 className="font-extrabold text-sm text-slate-900 font-display">
                  Sanction Desk &amp; CAM Appraisal
                </h3>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Sanction queue: <strong className="text-teal-800">{pl?.sanctionQueue || 0} CAM files</strong> · Branch Requested Volume: <strong className="text-slate-900">{formatInr(pl?.totalRequestedAmount || 0)}</strong>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Sanctions</div>
                <div className="text-base font-black text-teal-800">{pl?.sanctionQueue || 0} Cases</div>
              </div>
              <button
                onClick={() => onNavigateTab('sanction')}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                Inspect Sanctions →
              </button>
            </div>
          </div>
        )}

        {selectedDept === 'accounts' && (
          <div className="p-5 rounded-2xl bg-emerald-50/40 border border-emerald-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-fade-in">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-emerald-600 text-white">
                  <Wallet className="w-4 h-4" />
                </span>
                <h3 className="font-extrabold text-sm text-slate-900 font-display">
                  Disbursal &amp; Accounts Settlement
                </h3>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Disbursed today: <strong className="text-emerald-800">{formatInr(pl?.totalDisbursedAmount || 0)}</strong> across <strong className="text-slate-900">{pl?.disbursedCount || 0} loans</strong>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Payout Queue</div>
                <div className="text-base font-black text-emerald-800">{pl?.accountsQueue || 0} Pending</div>
              </div>
              <button
                onClick={() => onNavigateTab('accounts')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                Inspect Disbursals →
              </button>
            </div>
          </div>
        )}

        {selectedDept === 'collections' && (
          <div className="p-5 rounded-2xl bg-amber-50/40 border border-amber-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 animate-fade-in">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-600 text-white">
                  <Coins className="w-4 h-4" />
                </span>
                <h3 className="font-extrabold text-sm text-slate-900 font-display">
                  Collections &amp; Recovery Desk
                </h3>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Total active delinquent cases: <strong className="text-amber-800">{cl?.totalCases || 0}</strong> · Total cash collected: <strong className="text-slate-900">{formatInr(cl?.totalRecovered || 0)}</strong>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">PTP Commitments</div>
                <div className="text-base font-black text-amber-800">{cl?.ptpTodayCount || 0} Cases</div>
              </div>
              <button
                onClick={() => onNavigateTab('collections')}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                Inspect Collections →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
