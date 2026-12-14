import React, { useState, useMemo } from 'react';
import {
  GitFork,
  AlertTriangle,
  Clock,
  Phone,
  UserCheck,
  Calendar,
  History,
  Filter,
  Search,
  X,
  Zap,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  Copy,
  Check,
  Eye
} from 'lucide-react';
import { YesterdayCohortData, StagnantLeadItem } from '../../types/tl';
import { CohortFlowChart } from '../../components/tl/CohortFlowChart';
import { EmptyState } from '../../components/tl/EmptyState';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';

interface YesterdayCohortPageProps {
  cohortData: YesterdayCohortData | undefined;
  isLoading: boolean;
  onReassignSingle: (userId: number) => void;
  onReassignBatch: (userIds: number[]) => void;
}

type CategoryType = 'ALL' | '1_DAY_AGO' | '2_DAYS_AGO' | 'OLDER_BACKLOG';

export const YesterdayCohortPage: React.FC<YesterdayCohortPageProps> = ({
  cohortData,
  isLoading,
  onReassignSingle,
  onReassignBatch
}) => {
  const [selectedLeads, setSelectedLeads] = useState<number[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<CategoryType>('ALL');
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspectingLeadId, setInspectingLeadId] = useState<string | number | null>(null);

  const summary = cohortData?.summary;
  const stagnantLeads = useMemo(() => cohortData?.stagnantLeads || [], [cohortData?.stagnantLeads]);

  // Group leads by creation age category
  const yesterdayLeads = useMemo(
    () => stagnantLeads.filter((l) => l.ageCategory === '1_DAY_AGO' || l.daysSinceCreated === 1),
    [stagnantLeads]
  );

  const twoDaysLeads = useMemo(
    () => stagnantLeads.filter((l) => l.ageCategory === '2_DAYS_AGO' || l.daysSinceCreated === 2),
    [stagnantLeads]
  );

  const olderLeads = useMemo(
    () =>
      stagnantLeads.filter(
        (l) => l.ageCategory === 'OLDER_BACKLOG' || (l.daysSinceCreated && l.daysSinceCreated > 2)
      ),
    [stagnantLeads]
  );

  // Active filtered list with search and interactive flowchart stage selection
  const filteredLeads = useMemo(() => {
    let list = stagnantLeads;
    if (categoryFilter === '1_DAY_AGO') list = yesterdayLeads;
    else if (categoryFilter === '2_DAYS_AGO') list = twoDaysLeads;
    else if (categoryFilter === 'OLDER_BACKLOG') list = olderLeads;

    if (activeStage) {
      if (activeStage === 'credit') {
        list = list.filter((l) => (l.currentStage || '').toLowerCase().includes('credit'));
      } else if (activeStage === 'accounts') {
        list = list.filter(
          (l) =>
            (l.currentStage || '').toLowerCase().includes('account') ||
            (l.currentStage || '').toLowerCase().includes('payout')
        );
      } else if (activeStage === 'pending') {
        list = list.filter(
          (l) =>
            (l.currentStage || '').toLowerCase().includes('pending') ||
            (l.currentStage || '').toLowerCase().includes('review')
        );
      } else if (activeStage === 'onboarding') {
        list = list.filter(
          (l) =>
            (l.currentStage || '').toLowerCase().includes('onboard') ||
            (l.currentStage || '').toLowerCase().includes('doc') ||
            (l.currentStage || '').toLowerCase().includes('kyc')
        );
      } else if (activeStage === 'rejected') {
        list = list.filter(
          (l) =>
            (l.currentStage || '').toLowerCase().includes('reject') ||
            (l.currentStage || '').toLowerCase().includes('cool')
        );
      }
    }

    if (!search.trim()) return list;

    const q = search.toLowerCase().trim();
    return list.filter(
      (l) =>
        (l.customerName && l.customerName.toLowerCase().includes(q)) ||
        (l.mobileNumber && l.mobileNumber.includes(q)) ||
        (l.leadNumber && l.leadNumber.toLowerCase().includes(q)) ||
        String(l.userId).includes(q) ||
        (l.telecallerName && l.telecallerName.toLowerCase().includes(q)) ||
        (l.city && l.city.toLowerCase().includes(q))
    );
  }, [categoryFilter, activeStage, stagnantLeads, yesterdayLeads, twoDaysLeads, olderLeads, search]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (isLoading || !cohortData || !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-72 bg-white rounded-2xl border border-slate-200" />
        <div className="h-96 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedLeads(filteredLeads.map((l) => l.userId));
    } else {
      setSelectedLeads([]);
    }
  };

  const handleToggleLead = (userId: number) => {
    setSelectedLeads((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  const formatLeadDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    } catch {
      return '—';
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name || name === 'Customer') return 'CU';
    return name
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <div className="space-y-6 pb-20 animate-fade-in text-slate-800">
      {/* Visual Cohort Transition Dynamics Chart */}
      <CohortFlowChart
        data={summary}
        activeStage={activeStage}
        onSelectStage={(stageKey) => {
          setActiveStage(activeStage === stageKey ? null : stageKey);
          const el = document.getElementById('stagnant-table-anchor');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }}
        onFilterStagnant={() => {
          setActiveStage(null);
          setCategoryFilter('ALL');
          const el = document.getElementById('stagnant-table-anchor');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }}
      />

      {/* Categorized Stagnant Leads Section */}
      <div id="stagnant-table-anchor" className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
        {activeStage && (
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 animate-float-up">
            <span className="font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
              <span>Filtered by flowchart stage:</span>
              <strong className="uppercase font-extrabold tracking-wide font-display text-blue-800">
                {activeStage === 'credit' ? 'Credit Underwriting' : activeStage === 'accounts' ? 'Accounts Payout' : activeStage === 'pending' ? 'Pending Outreach' : activeStage === 'onboarding' ? 'Onboarding & KYC' : 'Policy Rejected'}
              </strong>
              <span>({filteredLeads.length} leads matching)</span>
            </span>
            <button
              onClick={() => setActiveStage(null)}
              className="text-xs font-bold text-blue-700 hover:text-blue-950 px-2.5 py-1 rounded-lg bg-white border border-blue-200 shadow-2xs cursor-pointer flex items-center gap-1 transition-all"
            >
              <span>Show All Overdue Leads</span>
              <span>✕</span>
            </button>
          </div>
        )}
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 shadow-2xs">
                <AlertTriangle className="w-5 h-5 animate-pulse" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight font-display">
                  Overdue Leads Queue (Action Pending)
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Review carryover and aged backlog cases untouched today (&gt;24 hours), and reassign them to active loan officers.
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {selectedLeads.length > 0 ? (
              <button
                onClick={() => onReassignBatch(selectedLeads)}
                className="px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Reassign ({selectedLeads.length}) Selected Leads</span>
              </button>
            ) : stagnantLeads.length > 0 ? (
              <button
                onClick={() => onReassignBatch(stagnantLeads.map((l) => l.userId))}
                className="px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-2 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-amber-300" />
                <span>Reassign All ({stagnantLeads.length}) Overdue Leads</span>
              </button>
            ) : null}

            <div className="px-3.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold shadow-2xs flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping"></span>
              <span>{stagnantLeads.length} Total Overdue Leads</span>
            </div>
          </div>
        </div>

        {/* Category Breakdown Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Card 1: Yesterday's Cohort */}
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === '1_DAY_AGO' ? 'ALL' : '1_DAY_AGO')}
            className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden cursor-pointer ${
              categoryFilter === '1_DAY_AGO'
                ? 'bg-teal-50/90 border-teal-400 ring-2 ring-teal-500/20 shadow-xs'
                : 'bg-slate-50/70 border-slate-200/90 hover:border-teal-300 hover:bg-teal-50/30 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5 font-display">
                <Calendar className="w-3.5 h-3.5 text-teal-600" />
                Yesterday's Cohort (1 Day Old)
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-900">
                24h - 48h
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 tabular-nums font-display">
              {yesterdayLeads.length}
            </div>
            <div className="text-xs text-slate-500 mt-1 flex items-center justify-between font-medium">
              <span>Carryover leads awaiting first follow-up</span>
              {categoryFilter === '1_DAY_AGO' && (
                <span className="text-[10px] font-bold text-teal-700 bg-white px-2 py-0.5 rounded-full border border-teal-200">
                  Active Filter ✓
                </span>
              )}
            </div>
          </button>

          {/* Card 2: 2 Days Old Carryover */}
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === '2_DAYS_AGO' ? 'ALL' : '2_DAYS_AGO')}
            className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden cursor-pointer ${
              categoryFilter === '2_DAYS_AGO'
                ? 'bg-amber-50/90 border-amber-400 ring-2 ring-amber-500/20 shadow-xs'
                : 'bg-slate-50/70 border-slate-200/90 hover:border-amber-300 hover:bg-amber-50/30 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1.5 font-display">
                <History className="w-3.5 h-3.5" />
                2 Days Old Carryover
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                48h - 72h
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 tabular-nums font-display">
              {twoDaysLeads.length}
            </div>
            <div className="text-xs text-slate-500 mt-1 flex items-center justify-between font-medium">
              <span>Carryover cases pending for 48 hours</span>
              {categoryFilter === '2_DAYS_AGO' && (
                <span className="text-[10px] font-bold text-amber-600 bg-white px-2 py-0.5 rounded-full border border-amber-200">
                  Active Filter ✓
                </span>
              )}
            </div>
          </button>

          {/* Card 3: Aged Backlog */}
          <button
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === 'OLDER_BACKLOG' ? 'ALL' : 'OLDER_BACKLOG')}
            className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden cursor-pointer ${
              categoryFilter === 'OLDER_BACKLOG'
                ? 'bg-rose-50/90 border-rose-400 ring-2 ring-rose-500/20 shadow-xs'
                : 'bg-slate-50/70 border-slate-200/90 hover:border-rose-300 hover:bg-rose-50/30 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5 font-display">
                <AlertTriangle className="w-3.5 h-3.5" />
                Aged Backlog (3+ Days)
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                &gt;72h
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 tabular-nums font-display">
              {olderLeads.length}
            </div>
            <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
              <span>Critical stalled customer files</span>
              {categoryFilter === 'OLDER_BACKLOG' && (
                <span className="text-[10px] font-bold text-rose-600 bg-white px-2 py-0.5 rounded-full border border-rose-200">
                  Active Filter ✓
                </span>
              )}
            </div>
          </button>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80">
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                categoryFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
              }`}
            >
              All Stagnant ({stagnantLeads.length})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('1_DAY_AGO')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                categoryFilter === '1_DAY_AGO'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'bg-white text-teal-800 hover:bg-teal-50 border border-teal-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-teal-500"></span>
              Yesterday (1 Day Old) ({yesterdayLeads.length})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('2_DAYS_AGO')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                categoryFilter === '2_DAYS_AGO'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-white text-amber-700 hover:bg-amber-50 border border-amber-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              2 Days Ago ({twoDaysLeads.length})
            </button>

            {olderLeads.length > 0 && (
              <button
                type="button"
                onClick={() => setCategoryFilter('OLDER_BACKLOG')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  categoryFilter === 'OLDER_BACKLOG'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'bg-white text-rose-700 hover:bg-rose-50 border border-rose-200'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                3+ Days Old ({olderLeads.length})
              </button>
            )}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search customer, mobile, ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all shadow-2xs font-medium"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Leads Table */}
        {filteredLeads.length === 0 ? (
          <EmptyState
            icon={<Clock className="w-8 h-8 text-emerald-600" />}
            title="Zero Cases in this Category"
            description="No untouched leads found in the selected category. Switch filters to view all active cases."
          />
        ) : (
          <div className="rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            {/* Mobile Select-All Bar (< md) */}
            <div className="md:hidden p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={
                    selectedLeads.length === filteredLeads.length && filteredLeads.length > 0
                  }
                  onChange={handleSelectAll}
                  className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                />
                <span>Select All ({filteredLeads.length})</span>
              </label>
              {selectedLeads.length > 0 && (
                <span className="text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                  {selectedLeads.length} Selected
                </span>
              )}
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredLeads.map((lead) => {
                const isSelected = selectedLeads.includes(lead.userId);
                return (
                  <div
                    key={lead.userId}
                    className={`p-3.5 sm:p-4 transition-colors ${isSelected ? 'bg-teal-50/40' : 'bg-white'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleLead(lead.userId)}
                          className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4 mt-0.5"
                        />
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                              {lead.leadNumber || `ID-${lead.userId}`}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">
                              {lead.currentStage || 'PENDING'}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-1">
                            {lead.customerName || 'Customer'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {lead.mobileNumber}
                          </div>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <div className="text-sm font-black text-slate-900 tabular-nums">
                          {lead.loanAmount > 0 ? formatInr(lead.loanAmount) : 'Pending'}
                        </div>
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 font-extrabold text-rose-700 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px]">
                            <Clock className="w-2.5 h-2.5 text-rose-600" />
                            {lead.hoursUntouched}h
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          Officer: <strong className="text-slate-800">{lead.telecallerName || 'Unassigned'}</strong>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Age: {lead.daysSinceCreated ? `${lead.daysSinceCreated}d ago` : 'Yesterday'}
                        </div>
                      </div>

                      <button
                        onClick={() => onReassignSingle(lead.userId)}
                        className="px-3 py-1 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>Reassign</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3.5 px-4 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={
                          selectedLeads.length === filteredLeads.length && filteredLeads.length > 0
                        }
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                      />
                    </th>
                  <th className="py-3.5 px-4">Lead Ref</th>
                  <th className="py-3.5 px-5">Customer Profile</th>
                  <th className="py-3.5 px-4">Cohort Origin</th>
                  <th className="py-3.5 px-4">Current Stage</th>
                  <th className="py-3.5 px-4 text-right">Loan Amount</th>
                  <th className="py-3.5 px-4">Assigned Officer</th>
                  <th className="py-3.5 px-4 text-right">Inactivity</th>
                  <th className="py-3.5 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLeads.map((lead) => {
                  const isSelected = selectedLeads.includes(lead.userId);
                  const isYesterday = lead.ageCategory === '1_DAY_AGO' || lead.daysSinceCreated === 1;
                  const is2Days = lead.ageCategory === '2_DAYS_AGO' || lead.daysSinceCreated === 2;

                  return (
                    <tr
                      key={lead.userId}
                      className={`hover:bg-teal-50/20 transition-colors ${
                        isSelected ? 'bg-teal-50/40' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleLead(lead.userId)}
                          className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                        />
                      </td>

                      {/* Lead Ref */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                            {lead.leadNumber || `ID-${lead.userId}`}
                          </span>
                          <button
                            onClick={() => handleCopy(lead.leadNumber || String(lead.userId))}
                            title="Copy Lead Number"
                            className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                          >
                            {copiedId === (lead.leadNumber || String(lead.userId)) ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">UID: {lead.userId}</div>
                      </td>

                      {/* Customer Profile */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-600 to-emerald-700 text-white font-black text-xs flex items-center justify-center flex-shrink-0 shadow-2xs font-display">
                            {getInitials(lead.customerName)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <div className="font-extrabold text-slate-900 font-display">
                                {lead.customerName || 'Customer'}
                              </div>
                              <button
                                onClick={() => setInspectingLeadId(lead.leadNumber || lead.userId)}
                                title="View Complete Lead Profile"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-teal-600" />
                                <span>View Lead</span>
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 mt-0.5">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{lead.mobileNumber}</span>
                              {lead.city && lead.city !== '—' && (
                                <span className="text-slate-400 font-sans">• {lead.city}</span>
                              )}
                            </div>
                            {(lead.leadSource || lead.referredBy) && (
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                {lead.leadSource || 'Source'}: <span className="text-slate-700 font-bold">{lead.referredBy || 'Direct'}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Cohort Origin Badge Column */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isYesterday ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                            Yesterday (D-1)
                          </span>
                        ) : is2Days ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                            2 Days Old (D-2)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            {lead.daysSinceCreated || '3+'}d Old Backlog
                          </span>
                        )}
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          Created: {formatLeadDate(lead.createdAt)}
                        </div>
                      </td>

                      {/* Current Stage */}
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                          {lead.currentStage || 'PENDING'}
                        </span>
                      </td>

                      {/* Loan Amount */}
                      <td className="py-3.5 px-4 text-right">
                        {lead.loanAmount > 0 ? (
                          <span className="font-extrabold text-slate-900 tabular-nums text-sm">
                            {formatInr(lead.loanAmount)}
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                            Pending Assessment
                          </span>
                        )}
                      </td>

                      {/* Assigned Loan Officer */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{lead.telecallerName || 'Unassigned'}</span>
                        </div>
                        {lead.telecallerId && (
                          <div className="text-[10px] text-slate-400 font-mono">TC-ID: {lead.telecallerId}</div>
                        )}
                      </td>

                      {/* Inactivity Hours */}
                      <td className="py-3.5 px-4 text-right">
                        <span className="inline-flex items-center gap-1 font-extrabold text-rose-700 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 shadow-2xs">
                          <Clock className="w-3 h-3 text-rose-600 animate-spin" />
                          <span>{lead.hoursUntouched}h</span>
                        </span>
                      </td>

                      {/* Action: View Lead & Reassign */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setInspectingLeadId(lead.leadNumber || lead.userId)}
                            className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold rounded-xl transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                            title="View Complete Lead Profile"
                          >
                            <Eye className="w-3.5 h-3.5 text-teal-600" />
                            <span>View Lead</span>
                          </button>
                          <button
                            onClick={() => onReassignSingle(lead.userId)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Reassign</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Comprehensive Lead Detail Modal */}
      {inspectingLeadId && (
        <LeadDetailModal
          leadId={inspectingLeadId}
          onClose={() => setInspectingLeadId(null)}
        />
      )}
    </div>
  </div>
);
};
