import React, { useState, useMemo } from 'react';
import {
  Trophy,
  Medal,
  ShieldCheck,
  Zap,
  Search,
  RefreshCw,
  Eye,
  TrendingUp,
  Award,
  Sparkles,
  ArrowRight,
  Filter,
  Users,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  PhoneCall,
  Briefcase,
  X,
  Layers,
  ArrowUpDown,
  FileCheck2,
  BadgePercent,
  Wallet,
  Building2,
  ArrowUpRight,
  PhoneForwarded,
  Activity
} from 'lucide-react';
import { FloorLeaderboardResponse, LeaderboardItem } from '../../types/tl';
import { DateRange, PeriodFilterBar } from '../../components/tl/DateRangePicker';

export type DeptFilterTab = 'all' | 'telecalling' | 'credit' | 'sanction' | 'collection' | 'accounts';

interface PerformanceLeaderboardPageProps {
  data: FloorLeaderboardResponse | undefined;
  isLoading: boolean;
  dateRange?: DateRange;
  onDateRangeChange?: (range: DateRange) => void;
  onRefresh?: () => void;
  onInspectCaller?: (telecallerId: number) => void;
}

export const PerformanceLeaderboardPage: React.FC<PerformanceLeaderboardPageProps> = ({
  data,
  isLoading,
  dateRange,
  onDateRangeChange,
  onRefresh,
  onInspectCaller
}) => {
  const [selectedDept, setSelectedDept] = useState<DeptFilterTab>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'PODIUM'>('ALL');
  const [sortBy, setSortBy] = useState<'score' | 'conversions' | 'processed' | 'amount'>('score');

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  // Safe data extraction
  const summary = data?.summary || {
    totalOfficers: 0,
    totalProcessed: 0,
    totalConverted: 0,
    totalDisbursedAmount: 0,
    floorConversionRate: 0,
    activeNowCount: 0
  };

  const champions = data?.champions || {};

  // Extract department lists with fallback to combined list
  const departmentsData = useMemo(() => {
    const rawAll = data?.departments?.all || data?.leaderboard || data?.data || [];
    return {
      all: rawAll,
      telecalling: data?.departments?.telecalling || rawAll.filter((r) => r.role === 'TELECALLER' || r.department === 'telecalling'),
      credit: data?.departments?.credit || rawAll.filter((r) => r.role === 'CREDIT' || r.role === 'UNDERWRITER' || r.department === 'credit'),
      sanction: data?.departments?.sanction || rawAll.filter((r) => r.role === 'SANCTION' || r.department === 'sanction'),
      collection: data?.departments?.collection || rawAll.filter((r) => r.role === 'FIELD' || r.role === 'COLLECTION' || r.department === 'collection'),
      accounts: data?.departments?.accounts || rawAll.filter((r) => r.role === 'ACCOUNTANT' || r.role === 'ACCOUNTS' || r.department === 'accounts')
    };
  }, [data]);

  // Current active list based on department tab
  const activeList = useMemo(() => {
    return departmentsData[selectedDept] || [];
  }, [departmentsData, selectedDept]);

  // Filtered and sorted list
  const filteredRankings = useMemo(() => {
    let list = activeList.filter((r) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.phone && r.phone.includes(q)) ||
        (r.departmentName && r.departmentName.toLowerCase().includes(q));

      if (!matchSearch) return false;

      if (statusFilter === 'ONLINE') return r.liveStatus === 'ONLINE';
      if (statusFilter === 'PODIUM') return (r.deptRank ?? r.rank) <= 3;

      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'conversions') return (b.conversions || 0) - (a.conversions || 0);
      if (sortBy === 'processed') return (b.leadsProcessed || 0) - (a.leadsProcessed || 0);
      if (sortBy === 'amount') return (b.disbursedAmountToday || 0) - (a.disbursedAmountToday || 0);
      return (b.performanceScore ?? b.score ?? 0) - (a.performanceScore ?? a.score ?? 0);
    });
  }, [activeList, search, statusFilter, sortBy]);

  const getRankBadge = (rank: number) => {
    if (rank === 1) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-500 text-white shadow-xs">
          🥇 #1 Champion
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-800">
          🥈 #2 Silver
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
          🥉 #3 Bronze
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl font-bold text-xs bg-slate-100 text-slate-600">
        #{rank}
      </span>
    );
  };

  const getLiveStatusBadge = (status?: string) => {
    if (status === 'ONLINE') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Online
        </span>
      );
    }
    if (status === 'IDLE') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Idle
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-50 text-slate-500 border border-slate-200">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        Offline
      </span>
    );
  };

  const deptTabs: { id: DeptFilterTab; label: string; count: number; icon: any }[] = [
    { id: 'all', label: 'All Floor Staff', count: departmentsData.all.length, icon: Trophy },
    { id: 'telecalling', label: 'Telecalling', count: departmentsData.telecalling.length, icon: PhoneCall },
    { id: 'credit', label: 'Credit Underwriting', count: departmentsData.credit.length, icon: ShieldCheck },
    { id: 'sanction', label: 'Sanction Team', count: departmentsData.sanction.length, icon: BadgePercent },
    { id: 'collection', label: 'Collections & Field', count: departmentsData.collection.length, icon: Wallet },
    { id: 'accounts', label: 'Accounts & Disbursal', count: departmentsData.accounts.length, icon: Building2 }
  ];

  return (
    <div className="space-y-6 pb-24 animate-fade-in text-slate-800">
      {/* 1. Header Banner */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-2xs space-y-4 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-3.5 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white shadow-md shadow-teal-500/20 flex-shrink-0">
              <Trophy className="w-6 h-6 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-display">
                  Department-Wise Staff Performance Leaderboard
                </h1>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-teal-50 text-teal-800 border border-teal-200/90 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
                  <span>Official Friendly Salary Desk</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Real-time performance rankings across Telecalling, Credit Underwriting, Sanction Team, Collections, and Accounts staff in your branch.
              </p>
            </div>
          </div>

          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition shadow-2xs cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-teal-600' : 'text-slate-500'}`} />
              <span>Refresh Standings</span>
            </button>
          )}
        </div>

        {/* Optional Period Filter Bar */}
        {onDateRangeChange && dateRange && (
          <div className="pt-2 border-t border-slate-100">
            <PeriodFilterBar value={dateRange} onChange={onDateRangeChange} />
          </div>
        )}
      </div>

      {/* 2. Executive Floor Summary KPI Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Branch Supervised Staff
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums font-display">
            {summary.totalOfficers || departmentsData.all.length} Employees
          </div>
          <div className="text-[11px] text-teal-600 font-bold mt-1">
            Across 5 Core Departments
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Total Pipeline Touches
          </span>
          <div className="text-2xl font-black text-teal-700 mt-1 tabular-nums font-display">
            {summary.totalProcessed} Cases
          </div>
          <div className="text-[11px] text-teal-600 font-semibold mt-1">
            Assigned &amp; actioned
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Disbursed Volume
          </span>
          <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums font-display">
            {formatInr(summary.totalDisbursedAmount || 0)}
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Total loans disbursed
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Overall Pass Rate
          </span>
          <div className="text-2xl font-black text-purple-700 mt-1 tabular-nums font-display">
            {summary.floorConversionRate ?? 0}%
          </div>
          <div className="text-[11px] text-purple-600 font-semibold mt-1">
            Verification &amp; Sanction accuracy
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Active On Floor Now
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums font-display">
            {summary.activeNowCount || departmentsData.all.filter(s => s.liveStatus === 'ONLINE').length}{' '}
            <span className="text-sm font-bold text-slate-400">/ {departmentsData.all.length}</span>
          </div>
          <div className="text-[11px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Floor active now</span>
          </div>
        </div>
      </div>

      {/* 3. Multi-Department Champion Spotlight Hall of Fame */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            Department Champions &amp; Top Scorers
          </h2>
          <span className="text-[11px] font-semibold text-slate-400">
            Gold Laurels calculated from live operational metrics
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
          {/* Champion 1: Calling Champion */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-teal-50/60 to-white border border-teal-200 shadow-2xs relative">
            <span className="text-[10px] font-black uppercase tracking-wider text-teal-700 bg-teal-100/80 px-2 py-0.5 rounded-full inline-flex items-center gap-1 mb-2">
              <PhoneCall className="w-3 h-3" /> Calling Champion
            </span>
            <div className="font-extrabold text-sm text-slate-900 truncate">
              {champions.callChampion?.name || 'Awaiting Activity'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {champions.callChampion?.email || '-'}
            </div>
            <div className="mt-2.5 pt-2 border-t border-teal-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Conversions</span>
              <span className="font-extrabold text-teal-700">
                {champions.callChampion?.metrics?.primaryStatValue || `${champions.callChampion?.conversions || 0} Converted`}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Cases Completed</span>
              <span className="font-mono font-extrabold text-slate-900">{champions.callChampion?.completedCases ?? 0}/{champions.callChampion?.totalCases ?? 0} ({champions.callChampion?.completionRate ?? 0}%)</span>
            </div>
          </div>

          {/* Champion 2: Credit Sleuth */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-emerald-50/60 to-white border border-emerald-200 shadow-2xs relative">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full inline-flex items-center gap-1 mb-2">
              <ShieldCheck className="w-3 h-3" /> Credit Sleuth
            </span>
            <div className="font-extrabold text-sm text-slate-900 truncate">
              {champions.creditChampion?.name || 'Awaiting Activity'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {champions.creditChampion?.email || '-'}
            </div>
            <div className="mt-2.5 pt-2 border-t border-emerald-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Verifications</span>
              <span className="font-extrabold text-emerald-700">
                {champions.creditChampion?.metrics?.primaryStatValue || '0 Files Clear'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Cases Completed</span>
              <span className="font-mono font-extrabold text-slate-900">{champions.creditChampion?.completedCases ?? 0}/{champions.creditChampion?.totalCases ?? 0} ({champions.creditChampion?.completionRate ?? 0}%)</span>
            </div>
          </div>

          {/* Champion 3: Sanction Maestro */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-purple-50/60 to-white border border-purple-200 shadow-2xs relative">
            <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded-full inline-flex items-center gap-1 mb-2">
              <BadgePercent className="w-3 h-3" /> Sanction Maestro
            </span>
            <div className="font-extrabold text-sm text-slate-900 truncate">
              {champions.sanctionChampion?.name || champions.creditChampion?.name || 'Awaiting Activity'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {champions.sanctionChampion?.email || champions.creditChampion?.email || '-'}
            </div>
            <div className="mt-2.5 pt-2 border-t border-purple-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Sanction Volume</span>
              <span className="font-extrabold text-purple-700">
                {champions.sanctionChampion?.metrics?.secondaryStatValue || champions.creditChampion?.metrics?.secondaryStatValue || '₹0'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Cases Completed</span>
              <span className="font-mono font-extrabold text-slate-900">{champions.sanctionChampion?.completedCases ?? 0}/{champions.sanctionChampion?.totalCases ?? 0} ({champions.sanctionChampion?.completionRate ?? 0}%)</span>
            </div>
          </div>

          {/* Champion 4: Recovery King */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-orange-50/60 to-white border border-orange-200 shadow-2xs relative">
            <span className="text-[10px] font-black uppercase tracking-wider text-orange-700 bg-orange-100/80 px-2 py-0.5 rounded-full inline-flex items-center gap-1 mb-2">
              <Wallet className="w-3 h-3" /> Recovery King
            </span>
            <div className="font-extrabold text-sm text-slate-900 truncate">
              {champions.collectionChampion?.name || 'Awaiting Activity'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {champions.collectionChampion?.email || '-'}
            </div>
            <div className="mt-2.5 pt-2 border-t border-orange-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Recovered</span>
              <span className="font-extrabold text-orange-700">
                {champions.collectionChampion?.metrics?.primaryStatValue || '₹0'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Cases Completed</span>
              <span className="font-mono font-extrabold text-slate-900">{champions.collectionChampion?.completedCases ?? 0}/{champions.collectionChampion?.totalCases ?? 0} ({champions.collectionChampion?.completionRate ?? 0}%)</span>
            </div>
          </div>

          {/* Champion 5: Disbursal Dynamo */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-emerald-50/60 to-white border border-emerald-200 shadow-2xs relative">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full inline-flex items-center gap-1 mb-2">
              <Building2 className="w-3 h-3" /> Disbursal Dynamo
            </span>
            <div className="font-extrabold text-sm text-slate-900 truncate">
              {champions.accountsChampion?.name || 'Awaiting Activity'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {champions.accountsChampion?.email || '-'}
            </div>
            <div className="mt-2.5 pt-2 border-t border-emerald-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Disbursed</span>
              <span className="font-extrabold text-emerald-700">
                {champions.accountsChampion?.metrics?.primaryStatValue || '0 Payouts'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Cases Completed</span>
              <span className="font-mono font-extrabold text-slate-900">{champions.accountsChampion?.completedCases ?? 0}/{champions.accountsChampion?.totalCases ?? 0} ({champions.accountsChampion?.completionRate ?? 0}%)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Department Tabs Bar */}
      <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs flex items-center gap-2 overflow-x-auto scrollbar-none">
        {deptTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = selectedDept === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSelectedDept(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                  isActive ? 'bg-teal-700 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 5. Search & Sub-Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            placeholder="Search staff name, email, or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:bg-white shadow-2xs"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto justify-end flex-wrap">
          {/* Sub-Filter: Status */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                statusFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              All Staff
            </button>
            <button
              onClick={() => setStatusFilter('PODIUM')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                statusFilter === 'PODIUM' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Top 3 Podium
            </button>
            <button
              onClick={() => setStatusFilter('ONLINE')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                statusFilter === 'ONLINE' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              🟢 Online Only
            </button>
          </div>

          {/* Sort By Dropdown */}
          <select
            value={sortBy}
            onChange={(e: any) => setSortBy(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-teal-500 shadow-2xs cursor-pointer"
          >
            <option value="score">Sort: Performance Score</option>
            <option value="conversions">Sort: Conversions / Approvals</option>
            <option value="processed">Sort: Cases Processed</option>
            <option value="amount">Sort: Disbursed / Recovered (₹)</option>
          </select>
        </div>
      </div>

      {/* 6. Dynamic Department Rankings Data Table */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {filteredRankings.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-extrabold text-slate-800">No Staff Found</h3>
            <p className="text-xs text-slate-500">
              No staff members matched your department or search query.
            </p>
            <button
              onClick={() => {
                setSelectedDept('all');
                setSearch('');
                setStatusFilter('ALL');
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-700 hover:bg-teal-100 transition cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4 w-20 text-center">Rank</th>
                  <th className="py-3.5 px-4">Staff Member</th>
                  <th className="py-3.5 px-4">Department / Role</th>
                  {selectedDept === 'telecalling' ? (
                    <>
                      <th className="py-3.5 px-4">Calls Logged</th>
                      <th className="py-3.5 px-4">Talktime</th>
                      <th className="py-3.5 px-4">Assigned Leads</th>
                      <th className="py-3.5 px-4">Credit Conversions</th>
                      <th className="py-3.5 px-4">Conv. Rate</th>
                    </>
                  ) : selectedDept === 'credit' ? (
                    <>
                      <th className="py-3.5 px-4">Files Assigned</th>
                      <th className="py-3.5 px-4">Verified Clear</th>
                      <th className="py-3.5 px-4">Tamper / Fraud</th>
                      <th className="py-3.5 px-4">Accuracy %</th>
                      <th className="py-3.5 px-4">Avg TAT</th>
                    </>
                  ) : selectedDept === 'sanction' ? (
                    <>
                      <th className="py-3.5 px-4">CAM Sheets</th>
                      <th className="py-3.5 px-4">Sanction Approved</th>
                      <th className="py-3.5 px-4">Sanction Rejected</th>
                      <th className="py-3.5 px-4">Sanction Amount</th>
                      <th className="py-3.5 px-4">Approval Rate</th>
                    </>
                  ) : selectedDept === 'collection' ? (
                    <>
                      <th className="py-3.5 px-4">Accounts Handled</th>
                      <th className="py-3.5 px-4">Cash Recovered</th>
                      <th className="py-3.5 px-4">PTP Commitments</th>
                      <th className="py-3.5 px-4">DPD Resolved</th>
                      <th className="py-3.5 px-4">Efficiency</th>
                    </>
                  ) : selectedDept === 'accounts' ? (
                    <>
                      <th className="py-3.5 px-4">Payouts Processed</th>
                      <th className="py-3.5 px-4">Disbursed Volume</th>
                      <th className="py-3.5 px-4">eNACH Success</th>
                      <th className="py-3.5 px-4">Avg Payout TAT</th>
                      <th className="py-3.5 px-4">Reconciled</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3.5 px-4">Pipeline Touches</th>
                      <th className="py-3.5 px-4">Key Department Output</th>
                      <th className="py-3.5 px-4">Efficiency / Rate</th>
                    </>
                  )}
                  <th className="py-3.5 px-4">Live Status</th>
                  <th className="py-3.5 px-4 text-center">Total Cases</th>
                  <th className="py-3.5 px-4 text-center">Completed</th>
                  <th className="py-3.5 px-4 text-center">Completion Rate</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRankings.map((officer, index) => {
                  const displayRank = selectedDept === 'all' ? (officer.rank || index + 1) : (officer.deptRank || index + 1);
                  const isTopPodium = displayRank <= 3;

                  return (
                    <tr
                      key={officer.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        displayRank === 1 ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      {/* Rank */}
                      <td className="py-3.5 px-4 text-center font-bold">
                        {getRankBadge(displayRank)}
                      </td>

                      {/* Staff Member */}
                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <span>{officer.name}</span>
                          {isTopPodium && <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          {officer.email} · {officer.phone || '-'}
                        </div>
                      </td>

                      {/* Department / Role Badge */}
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                          {officer.departmentName || officer.role}
                        </span>
                      </td>

                      {/* Department specific columns */}
                      {selectedDept === 'telecalling' ? (
                        <>
                          <td className="py-3.5 px-4 font-bold text-slate-900">
                            {officer.metrics?.callsLogged ?? officer.callsToday ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {officer.activeMinutes ?? officer.metrics?.talktimeMinutes ?? 0} mins
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-800">
                            {officer.leadsProcessed ?? officer.metrics?.leadsAssigned ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-black text-teal-700">
                            {officer.conversions ?? officer.sentToCreditToday ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-emerald-700">
                            {officer.conversionRate ?? 0}%
                          </td>
                        </>
                      ) : selectedDept === 'credit' ? (
                        <>
                          <td className="py-3.5 px-4 font-bold text-slate-800">
                            {officer.metrics?.filesAssigned ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-black text-indigo-700">
                            {officer.metrics?.verifiedCount ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-rose-700">
                            {officer.metrics?.fraudDetected ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-emerald-700">
                            {officer.metrics?.accuracyScore ?? 100}%
                          </td>
                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {officer.metrics?.avgTatMinutes ?? 0}m
                          </td>
                        </>
                      ) : selectedDept === 'sanction' ? (
                        <>
                          <td className="py-3.5 px-4 font-bold text-slate-800">
                            {officer.metrics?.camsGenerated ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-black text-purple-700">
                            {officer.metrics?.sanctionsApproved ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-500">
                            {officer.metrics?.sanctionsRejected ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-slate-900 tabular-nums">
                            {formatInr(officer.metrics?.totalSanctionedAmount ?? 0)}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-emerald-700">
                            {officer.metrics?.approvalRate ?? 0}%
                          </td>
                        </>
                      ) : selectedDept === 'collection' ? (
                        <>
                          <td className="py-3.5 px-4 font-bold text-slate-800">
                            {officer.metrics?.accountsHandled ?? 0}
                          </td>
                          <td className="py-3.5 px-4 font-black text-orange-700 tabular-nums">
                            {formatInr(officer.metrics?.cashRecovered ?? 0)}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-teal-700">
                            {officer.metrics?.ptpKept ?? 0} PTPs
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-emerald-700">
                            {officer.metrics?.dpdResolved ?? 0} Resolved
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-700">
                            {officer.metrics?.recoveryEfficiency ?? 0}%
                          </td>
                        </>
                      ) : selectedDept === 'accounts' ? (
                        <>
                          <td className="py-3.5 px-4 font-black text-emerald-700">
                            {officer.metrics?.payoutsProcessed ?? 0} Payouts
                          </td>
                          <td className="py-3.5 px-4 font-black text-slate-900 tabular-nums">
                            {formatInr(officer.metrics?.disbursedAmount ?? 0)}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-teal-700">
                            {officer.metrics?.payoutSuccessRate ?? 100}%
                          </td>
                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {officer.metrics?.avgProcessingMinutes ?? 0}m
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Reconciled
                            </span>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3.5 px-4 font-bold text-slate-900">
                            {officer.leadsProcessed ?? 0} Cases
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-teal-700">
                            {officer.metrics?.primaryStatValue || `${officer.conversions ?? 0} Handled`}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-emerald-700">
                            {officer.metrics?.secondaryStatValue || `${officer.conversionRate ?? 0}% Success`}
                          </td>
                        </>
                      )}

                      {/* Live Status */}
                      <td className="py-3.5 px-4">
                        {getLiveStatusBadge(officer.liveStatus)}
                      </td>

                      {/* Total Cases */}
                      <td className="py-3.5 px-4 text-center font-bold text-slate-800 font-mono">
                        {officer.totalCases ?? officer.casesTotal ?? officer.leadsProcessed ?? 0}
                      </td>

                      {/* Completed Cases */}
                      <td className="py-3.5 px-4 text-center font-black text-emerald-700 font-mono">
                        {officer.completedCases ?? officer.casesCompleted ?? officer.conversions ?? 0}
                      </td>

                      {/* Completion Rate */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1 font-black text-xs text-slate-800">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {officer.completionRate ?? officer.conversionRate ?? 0}%
                          </span>
                        </div>
                        <div className="w-16 h-1.5 bg-slate-100 rounded-full mx-auto mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              (officer.completionRate ?? 0) >= 80
                                ? 'bg-emerald-500'
                                : (officer.completionRate ?? 0) >= 50
                                ? 'bg-teal-500'
                                : (officer.completionRate ?? 0) > 0
                                ? 'bg-amber-500'
                                : 'bg-slate-300'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(5, officer.completionRate ?? officer.conversionRate ?? 0))}%` }}
                          />
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => onInspectCaller?.(officer.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition cursor-pointer"
                        >
                          <span>Inspect</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
