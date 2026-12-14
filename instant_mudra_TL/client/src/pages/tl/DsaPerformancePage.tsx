import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  Search,
  IndianRupee,
  TrendingUp,
  Percent,
  CheckCircle2,
  Users,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Sparkles,
  Repeat,
  ArrowRight,
  Filter,
  UserCheck,
  Building2,
  Globe,
  Share2,
  PhoneCall,
  X,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { DsaPerformanceItem } from '../../types/tl';
import { EmptyState } from '../../components/tl/EmptyState';
import { DateRange, PeriodFilterBar } from '../../components/tl/DateRangePicker';

interface DsaPerformancePageProps {
  dsaData: DsaPerformanceItem[] | undefined;
  isLoading: boolean;
  dateRange?: DateRange;
  onDateRangeChange?: (range: DateRange) => void;
  onInspectDsaLeads?: (dsaName: string) => void;
}

export const DsaPerformancePage: React.FC<DsaPerformancePageProps> = ({
  dsaData = [],
  isLoading,
  dateRange,
  onDateRangeChange,
  onInspectDsaLeads
}) => {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'DSA_PARTNER' | 'REFERRAL' | 'ORGANIC'>('ALL');
  const [expandedPartner, setExpandedPartner] = useState<string | null>(null);

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  // Grand totals across all sourcing channels
  const totals = useMemo(() => {
    return dsaData.reduce(
      (acc, curr) => ({
        sourced: acc.sourced + curr.totalSourced,
        fresh: acc.fresh + curr.freshLeadsCount,
        reloan: acc.reloan + curr.reloanLeadsCount,
        disbursedCount: acc.disbursedCount + curr.disbursedCount,
        disbursedVal: acc.disbursedVal + curr.disbursedTotalValue,
        freshDisbursedVal: acc.freshDisbursedVal + curr.freshMetrics.disbursedValue,
        reloanDisbursedVal: acc.reloanDisbursedVal + curr.reloanMetrics.disbursedValue
      }),
      {
        sourced: 0,
        fresh: 0,
        reloan: 0,
        disbursedCount: 0,
        disbursedVal: 0,
        freshDisbursedVal: 0,
        reloanDisbursedVal: 0
      }
    );
  }, [dsaData]);

  // Filtered DSAs
  const filteredDsa = useMemo(() => {
    return dsaData.filter((d) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        d.dsaPartner.toLowerCase().includes(q) ||
        (d.dsaCode && d.dsaCode.toLowerCase().includes(q)) ||
        d.sourcingMembers?.some(
          (m) =>
            m.agentName.toLowerCase().includes(q) ||
            m.agentCode.toLowerCase().includes(q)
        );

      if (!matchSearch) return false;

      if (channelFilter === 'DSA_PARTNER') {
        return d.channelType === 'DSA_PARTNER' || (d.sourcingMembers && d.sourcingMembers.length > 0 && d.channelType !== 'ORGANIC' && d.channelType !== 'REFERRAL');
      }
      if (channelFilter === 'REFERRAL') {
        return d.channelType === 'REFERRAL' || d.dsaPartner.toLowerCase().includes('referral');
      }
      if (channelFilter === 'ORGANIC') {
        return d.channelType === 'ORGANIC' || d.channelType === 'DIRECT' || d.dsaPartner.toLowerCase().includes('website') || d.dsaPartner.toLowerCase().includes('google');
      }

      return true;
    });
  }, [dsaData, search, channelFilter]);

  const periodLabel = dateRange?.label || 'Today';

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 bg-white rounded-3xl border border-slate-200" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
        <div className="h-96 bg-white rounded-3xl border border-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24 animate-fade-in text-slate-800">
      {/* 1. Header & Period Filter Bar */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-5 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-teal-50/60 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-3.5 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-500/25 flex-shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-display">
                  DSA Partners &amp; Sourcing Channels
                </h1>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-teal-50 text-teal-800 border border-teal-200/90 flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
                  <span>Main DSA Hierarchy Aggregated</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1 leading-relaxed">
                Parent DSA partner intelligence: member codes consolidated into parent agencies, fresh vs reloan split, conversion rate, and floor disbursals.
              </p>
            </div>
          </div>
        </div>

        {/* Date Filter Bar */}
        {onDateRangeChange && dateRange && (
          <div className="pt-2 border-t border-slate-100 relative z-10">
            <PeriodFilterBar value={dateRange} onChange={onDateRangeChange} />
          </div>
        )}
      </div>

      {/* 2. Sourcing KPI Cards (Fresh vs Reloan Totals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Sourced */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider font-display">
              Total Sourced Leads ({periodLabel})
            </span>
            <div className="p-2 rounded-xl bg-teal-50 text-teal-600 border border-teal-100 shadow-2xs">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums tracking-tight font-display">
            {totals.sourced}
          </div>
          <div className="text-[11px] text-slate-500 mt-2 flex items-center justify-between font-medium">
            <span>Across {dsaData.length} Main DSA Partners</span>
            <span className="font-bold text-teal-700">100% Tracked</span>
          </div>
        </div>

        {/* Fresh Leads Breakdown */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-teal-700 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 font-display">
              <Sparkles className="w-3.5 h-3.5" />
              Fresh Customers (First Time)
            </span>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-100">
              {totals.sourced > 0 ? Math.round((totals.fresh / totals.sourced) * 100) : 0}% Share
            </span>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums tracking-tight font-display">
            {totals.fresh}
          </div>
          <div className="text-[11px] text-slate-500 mt-2 flex items-center justify-between font-medium">
            <span>Disbursed Volume:</span>
            <span className="font-extrabold text-slate-900">{formatInr(totals.freshDisbursedVal)}</span>
          </div>
        </div>

        {/* Reloan Leads Breakdown */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 font-display">
              <Repeat className="w-3.5 h-3.5 text-emerald-600" />
              Repeat / Reloan Leads
            </span>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100">
              {totals.sourced > 0 ? Math.round((totals.reloan / totals.sourced) * 100) : 0}% Share
            </span>
          </div>
          <div className="text-3xl font-black text-slate-900 tabular-nums tracking-tight font-display">
            {totals.reloan}
          </div>
          <div className="text-[11px] text-slate-500 mt-2 flex items-center justify-between font-medium">
            <span>Disbursed Volume:</span>
            <span className="font-extrabold text-slate-900">{formatInr(totals.reloanDisbursedVal)}</span>
          </div>
        </div>

        {/* Total Channel Disbursement */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-2xs relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider font-display">
              Total Disbursed Volume
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 shadow-2xs">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-800 tabular-nums tracking-tight font-display">
            {formatInr(totals.disbursedVal)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-2 font-bold">
            {totals.disbursedCount} Loans Disbursed in {periodLabel}
          </div>
        </div>
      </div>

      {/* 3. Main DSA Channels Container */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-sm space-y-6">
        {/* Controls Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-black text-slate-900 tracking-tight font-display flex items-center gap-2">
              <span>Main DSA Sourcing Network</span>
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold border border-teal-200">
                {filteredDsa.length} Active Partners
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              Click any DSA partner card to inspect member agents, sourcing codes, and assigned loan officers
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            {/* Search Box */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Search DSA name, member code (TM-...)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs font-medium"
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Channel Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-2xs w-full sm:w-auto overflow-x-auto">
              <button
                onClick={() => setChannelFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  channelFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setChannelFilter('DSA_PARTNER')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  channelFilter === 'DSA_PARTNER' ? 'bg-teal-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                DSA Partners 🏢
              </button>
              <button
                onClick={() => setChannelFilter('REFERRAL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  channelFilter === 'REFERRAL' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Referrals 👥
              </button>
              <button
                onClick={() => setChannelFilter('ORGANIC')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  channelFilter === 'ORGANIC' ? 'bg-slate-800 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Direct / Web 🌐
              </button>
            </div>
          </div>
        </div>

        {/* DSA Partner Cards List */}
        {filteredDsa.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="w-8 h-8 text-teal-600" />}
            title="No Sourcing Partners Found"
            description="No partner or team member matches the current search query."
          />
        ) : (
          <div className="space-y-3.5">
            {filteredDsa.map((dsa) => {
              const isExpanded = expandedPartner === dsa.dsaPartner;
              const hasMembers = Boolean(dsa.sourcingMembers && dsa.sourcingMembers.length > 0);
              const isOfficialDsa = dsa.channelType === 'DSA_PARTNER';

              return (
                <div
                  key={dsa.dsaPartner}
                  className={`rounded-2xl border transition-all overflow-hidden shadow-2xs ${
                    isExpanded
                      ? 'border-teal-400 bg-white ring-2 ring-teal-500/10'
                      : 'border-slate-200/90 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {/* Partner Header Row */}
                  <div
                    onClick={() => setExpandedPartner(isExpanded ? null : dsa.dsaPartner)}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer select-none"
                  >
                    {/* Left: Partner Title & Identity */}
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div
                        className={`p-2.5 rounded-xl border flex-shrink-0 transition-colors shadow-2xs ${
                          isOfficialDsa
                            ? 'bg-teal-50 text-teal-700 border-teal-200'
                            : dsa.channelType === 'REFERRAL'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {isOfficialDsa ? (
                          <Building2 className="w-5 h-5" />
                        ) : dsa.channelType === 'REFERRAL' ? (
                          <Share2 className="w-5 h-5" />
                        ) : (
                          <Globe className="w-5 h-5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-black text-slate-900 tracking-tight font-display">
                            {dsa.dsaPartner}
                          </h4>

                          {dsa.dsaCode && dsa.dsaCode !== 'DIRECT' && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-bold border border-slate-200">
                              {dsa.dsaCode}
                            </span>
                          )}

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              isOfficialDsa
                                ? 'bg-teal-100 text-teal-800'
                                : dsa.channelType === 'REFERRAL'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {isOfficialDsa ? 'Main DSA Partner' : dsa.channelType === 'REFERRAL' ? 'Referral Channel' : 'Direct Channel'}
                          </span>
                        </div>

                        {/* Members count chip and lead stats */}
                        <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-slate-500 font-medium">
                          {hasMembers && (
                            <span className="inline-flex items-center gap-1 font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-100">
                              <Users className="w-3 h-3" />
                              <span>{dsa.sourcingMembers!.length} Sourcing Members</span>
                            </span>
                          )}
                          <span>Total Sourced: <strong className="text-slate-900 font-bold">{dsa.totalSourced}</strong> leads</span>
                          <span>•</span>
                          <span className="text-emerald-700 font-semibold">Fresh: {dsa.freshLeadsCount}</span>
                          <span>•</span>
                          <span className="text-teal-700 font-semibold">Reloan: {dsa.reloanLeadsCount}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Performance Numbers & Action Chevron */}
                    <div className="flex items-center gap-5 sm:gap-7 justify-between lg:justify-end flex-wrap sm:flex-nowrap pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200">
                      <div className="text-right">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-display">
                          Approved Files
                        </div>
                        <div className="text-xs font-black text-teal-700 tabular-nums">
                          {dsa.approvedCount} cases
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-display">
                          Conversion Rate
                        </div>
                        <div className="text-xs font-black text-emerald-700 tabular-nums">
                          {dsa.conversionRate}% ({dsa.disbursedCount} Disbursed)
                        </div>
                      </div>

                      <div className="text-right min-w-[130px]">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-display">
                          Disbursed Amount (₹)
                        </div>
                        <div className="text-sm font-black text-slate-900 tabular-nums font-display">
                          {formatInr(dsa.disbursedTotalValue)}
                        </div>
                      </div>

                      <div className="p-1 rounded-lg bg-white border border-slate-200 text-slate-400 shadow-2xs">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-teal-600" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Breakdown Drawer */}
                  {isExpanded && (
                    <div className="border-t border-slate-200/90 bg-white p-5 animate-float-up space-y-5">
                      {/* Sub-Section 1: Sourcing Members / Agents Rollup (The User's Core Request) */}
                      {hasMembers && (
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50/40 via-emerald-50/20 to-white border border-teal-200">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="p-1 rounded-md bg-teal-600 text-white">
                                <Users className="w-3.5 h-3.5" />
                              </span>
                              <strong className="text-xs font-black text-slate-900 font-display">
                                Sourcing Team Members &amp; Agent Codes under {dsa.dsaPartner}:
                              </strong>
                            </div>
                            <span className="text-[11px] text-teal-800 font-bold bg-white px-2 py-0.5 rounded-md border border-teal-200 shadow-2xs">
                              {dsa.sourcingMembers!.length} Active Sourcing Codes
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {dsa.sourcingMembers!.map((m) => (
                              <div
                                key={m.agentCode}
                                className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3 hover:border-teal-300 transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-slate-900 truncate font-display flex items-center gap-1.5">
                                    <span>{m.agentName}</span>
                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">
                                      {m.agentCode}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
                                    {m.role}
                                  </div>
                                </div>

                                <div className="text-right flex-shrink-0">
                                  <div className="text-xs font-black text-teal-700 tabular-nums">
                                    {m.leadsCount} leads
                                  </div>
                                  <div className="text-[10px] text-slate-500 font-medium">
                                    {m.freshCount} fresh · {m.reloanCount} reloan
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Sub-Section 2: Fresh vs Reloan Disbursal Metric Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Fresh Split Details */}
                        <div className="p-4 rounded-xl bg-teal-50/40 border border-teal-100">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5 font-display">
                              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                              Fresh Leads Portfolio (New Applications)
                            </span>
                            <span className="text-xs font-extrabold text-teal-700 tabular-nums">
                              {dsa.freshLeadsCount > 0 ? Math.min(100, Math.round((dsa.freshMetrics.disbursedCount / dsa.freshLeadsCount) * 100)) : 0}% Pass Rate
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center text-xs mt-3">
                            <div className="p-2.5 rounded-lg bg-white border border-teal-100 shadow-2xs">
                              <div className="text-[10px] text-slate-500 font-bold">Total Sourced</div>
                              <div className="font-black text-slate-900 tabular-nums mt-0.5">{dsa.freshLeadsCount}</div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-teal-100 shadow-2xs">
                              <div className="text-[10px] text-slate-500 font-bold">Disbursed Count</div>
                              <div className="font-black text-emerald-700 tabular-nums mt-0.5">{dsa.freshMetrics.disbursedCount}</div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-teal-100 shadow-2xs">
                              <div className="text-[10px] text-slate-500 font-bold">Disbursed Volume</div>
                              <div className="font-black text-slate-900 tabular-nums mt-0.5">{formatInr(dsa.freshMetrics.disbursedValue)}</div>
                            </div>
                          </div>
                        </div>

                        {/* Reloan Split Details */}
                        <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-100">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5 font-display">
                              <Repeat className="w-3.5 h-3.5 text-emerald-600" />
                              Repeat / Reloan Leads Portfolio
                            </span>
                            <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                              {dsa.reloanLeadsCount > 0 ? Math.min(100, Math.round((dsa.reloanMetrics.disbursedCount / dsa.reloanLeadsCount) * 100)) : 0}% Pass Rate
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center text-xs mt-3">
                            <div className="p-2.5 rounded-lg bg-white border border-emerald-100 shadow-2xs">
                              <div className="text-[10px] text-slate-500 font-bold">Total Sourced</div>
                              <div className="font-black text-slate-900 tabular-nums mt-0.5">{dsa.reloanLeadsCount}</div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-emerald-100 shadow-2xs">
                              <div className="text-[10px] text-slate-500 font-bold">Disbursed Count</div>
                              <div className="font-black text-emerald-700 tabular-nums mt-0.5">{dsa.reloanMetrics.disbursedCount}</div>
                            </div>
                            <div className="p-2.5 rounded-lg bg-white border border-emerald-100 shadow-2xs">
                              <div className="text-[10px] text-slate-500 font-bold">Disbursed Volume</div>
                              <div className="font-black text-slate-900 tabular-nums mt-0.5">{formatInr(dsa.reloanMetrics.disbursedValue)}</div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Sub-Section 3: Assigned Loan Officers (Telecallers handling this DSA) */}
                      {dsa.assignedTelecallers && dsa.assignedTelecallers.length > 0 && (
                        <div className="pt-2">
                          <div className="text-xs font-bold text-slate-700 mb-2 font-display flex items-center gap-1.5">
                            <PhoneCall className="w-3.5 h-3.5 text-teal-600" />
                            <span>Assigned Loan Officers on Floor:</span>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            {dsa.assignedTelecallers.map((t) => (
                              <div
                                key={t.telecallerId}
                                className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center gap-2 shadow-2xs"
                              >
                                <span className="font-bold text-slate-900">{t.telecallerName}</span>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-600 font-medium">{t.leadsHandled} leads</span>
                                <span className="text-emerald-700 font-bold">({t.leadsDisbursed} disbursed)</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Sub-Section 4: Direct Action to inspect leads */}
                      {onInspectDsaLeads && (
                        <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                          <button
                            onClick={() => onInspectDsaLeads(dsa.dsaPartner)}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer font-display"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Inspect All Leads Sourced by {dsa.dsaPartner}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
