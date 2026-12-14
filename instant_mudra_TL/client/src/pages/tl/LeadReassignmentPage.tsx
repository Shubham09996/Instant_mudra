import React, { useState, useEffect } from 'react';
import {
  Layers,
  Search,
  Filter,
  UserCheck,
  Clock,
  Phone,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Sparkles,
  ArrowUpDown,
  X,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  PhoneCall,
  FileCheck2,
  BadgePercent,
  Wallet,
  Coins,
  Users,
  Check,
  Eye,
  Calendar,
  FileX2,
  Lock,
  Building2,
  XCircle,
  CheckCircle2
} from 'lucide-react';
import { LeadItem, TelecallerCaseloadItem } from '../../types/tl';
import { BulkActionBar } from '../../components/tl/BulkActionBar';
import { ReassignModal } from '../../components/tl/ReassignModal';
import { EmptyState } from '../../components/tl/EmptyState';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';
import { CreditRejectionModal } from '../../components/tl/CreditRejectionModal';
import { DateRange, PeriodFilterBar } from '../../components/tl/DateRangePicker';
import { format } from 'date-fns';

interface LeadReassignmentPageProps {
  isOnboardingIntake?: boolean;
  isCreditTL?: boolean;
  leads: LeadItem[];
  totalCount: number;
  page: number;
  limit?: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
  telecallers: TelecallerCaseloadItem[];
  filterParams: {
    telecallerId?: string;
    stage?: string;
    category?: string;
    leadType?: string;
    stagnantOnly?: boolean;
    search?: string;
    dsaAgent?: string;
    startDate?: string;
    endDate?: string;
    periodLabel?: string;
    panel?: string;
  };
  onFilterChange: (filters: any) => void;
  onReassignBatch?: (leadUserIds: number[], targetTelecallerId: number, reason: string) => Promise<void>;
  onReassignConfirm?: (leadUserIds: number[], targetTelecallerId: number, reason: string) => Promise<void>;
  isLoading: boolean;
  dateRange?: DateRange;
  onDateRangeChange?: (range: DateRange) => void;
  onRefresh?: () => void;
}

export const LeadReassignmentPage: React.FC<LeadReassignmentPageProps> = ({
  isOnboardingIntake = false,
  isCreditTL = false,
  leads = [],
  totalCount,
  page,
  limit = 25,
  totalPages,
  onPageChange,
  telecallers,
  filterParams,
  onFilterChange,
  onReassignBatch,
  onReassignConfirm,
  isLoading,
  dateRange,
  onDateRangeChange,
  onRefresh
}) => {
  const handleBatch = onReassignBatch || onReassignConfirm || (async () => {});
  const [selectedLeads, setSelectedLeads] = useState<number[]>([]);
  const [lastSelectedIdx, setLastSelectedIdx] = useState<number | null>(null);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [activeModalLeadIds, setActiveModalLeadIds] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inspectingLead, setInspectingLead] = useState<LeadItem | null>(null);
  const [rejectingLead, setRejectingLead] = useState<LeadItem | null>(null);
  const [searchInput, setSearchInput] = useState(filterParams.search || '');

  const filteredStaffForDropdown = React.useMemo(() => {
    const p = String(filterParams.panel || '').toUpperCase().trim();
    if (!p || p === 'ALL' || p === 'UNASSIGNED') return telecallers;
    const filtered = telecallers.filter((tc) => {
      const r = String(tc.role || '').toUpperCase();
      if (p === 'TELECALLER') {
        return r.includes('TELECALLER') || r.includes('CALLER') || r === 'RM' || r === 'EXECUTIVE';
      }
      if (p === 'CREDIT') {
        return r.includes('CREDIT') || r.includes('UNDERWRITER');
      }
      if (p === 'SANCTION') {
        return r.includes('SANCTION');
      }
      if (p === 'ACCOUNTS' || p === 'DISBURSAL') {
        return r.includes('ACCOUNT') || r.includes('DISBURS') || r.includes('OPERAT');
      }
      if (p === 'COLLECTION') {
        return r.includes('COLLECT') || r.includes('FIELD');
      }
      return true;
    });
    return filtered.length > 0 ? filtered : telecallers;
  }, [telecallers, filterParams.panel]);

  const handleResetAllFilters = () => {
    setSearchInput('');
    onFilterChange({});
    if (onDateRangeChange && dateRange && (dateRange.startDate || dateRange.endDate)) {
      onDateRangeChange({ label: 'All Time (Total)', startDate: '', endDate: '' });
    }
  };

  // Keep search input in sync if filterParams.search changes externally
  useEffect(() => {
    setSearchInput(filterParams.search || '');
  }, [filterParams.search]);

  // Debounced filter propagation
  useEffect(() => {
    const timer = setTimeout(() => {
      const currentParam = (filterParams.search || '').trim();
      const currentInput = searchInput.trim();
      if (currentParam !== currentInput) {
        onFilterChange({
          ...filterParams,
          search: currentInput || undefined
        });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const getCooloffRemainingDays = (canReapplyAfter?: string | null) => {
    if (!canReapplyAfter) return null;
    const target = new Date(canReapplyAfter).getTime();
    const now = Date.now();
    const diffDays = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
  };

  const getStageBadgeClass = (stageStr?: string | null, lead?: LeadItem) => {
    if (lead?.isPermanentBan || (stageStr && stageStr.includes('PERMANENT'))) {
      return 'bg-rose-100 text-rose-800 border-rose-300 font-extrabold';
    }
    if (lead?.canReapplyAfter || (stageStr && (stageStr.includes('45') || stageStr.includes('COOL') || stageStr.includes('CREDIT_REJECTED')))) {
      return 'bg-amber-100 text-amber-800 border-amber-300 font-extrabold';
    }
    if (!stageStr) return 'bg-slate-50 text-slate-600 border-slate-200';
    const s = stageStr.toLowerCase();
    if (s.includes('disburs')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s.includes('credit')) return 'bg-sky-50 text-sky-700 border-sky-200';
    if (s.includes('sanction')) return 'bg-purple-50 text-purple-700 border-purple-200';
    if (s.includes('account')) return 'bg-violet-50 text-violet-700 border-violet-200';
    if (s.includes('reject') || s.includes('cooling')) return 'bg-rose-50 text-rose-700 border-rose-200';
    if (s.includes('collect')) return 'bg-orange-50 text-orange-700 border-orange-200';
    if (s.includes('onboarding')) return 'bg-cyan-50 text-cyan-700 border-cyan-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  // Shift-click range selection
  const handleToggleLead = (index: number, userId: number, shiftKey: boolean) => {
    if (shiftKey && lastSelectedIdx !== null) {
      const start = Math.min(lastSelectedIdx, index);
      const end = Math.max(lastSelectedIdx, index);
      const rangeIds = leads.slice(start, end + 1).map((l) => l.userId);
      setSelectedLeads((prev) => Array.from(new Set([...prev, ...rangeIds])));
    } else {
      setSelectedLeads((prev) =>
        prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
      );
    }
    setLastSelectedIdx(index);
  };

  const handleSelectAll = () => {
    if (selectedLeads.length === leads.length && leads.length > 0) {
      setSelectedLeads([]);
    } else {
      setSelectedLeads(leads.map((l) => l.userId));
    }
  };

  const handleOpenBulkReassign = () => {
    if (selectedLeads.length === 0) return;
    setActiveModalLeadIds(selectedLeads);
    setReassignModalOpen(true);
  };

  const handleOpenSingleReassign = (userId: number) => {
    setActiveModalLeadIds([userId]);
    setReassignModalOpen(true);
  };

  const handleQuickReassign = async (targetTelecallerId: number) => {
    if (selectedLeads.length === 0) return;
    setIsSubmitting(true);
    try {
      await handleBatch(selectedLeads, targetTelecallerId, 'Quick Floor Allocation');
      setSelectedLeads([]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleModalSubmit = async (targetTelecallerId: number, reason: string) => {
    setIsSubmitting(true);
    try {
      await handleBatch(activeModalLeadIds, targetTelecallerId, reason);
      setSelectedLeads((prev) => prev.filter((id) => !activeModalLeadIds.includes(id)));
      setReassignModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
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

  const formatTouchTime = (dateStr?: string | null) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    const diffMs = Date.now() - d.getTime();
    if (isNaN(diffMs)) return '—';
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    try {
      return format(d, 'dd MMM, hh:mm a');
    } catch {
      return `${diffDays}d ago`;
    }
  };

  const checkIsTrulyUntouched = (lead: LeadItem) => {
    const isAssigned = Boolean(
      (lead.assignedTelecallerId && Number(lead.assignedTelecallerId) > 0) ||
      (lead.assignedTo && Number(lead.assignedTo) > 0) ||
      (lead.assignedTelecallerName && lead.assignedTelecallerName !== 'Unassigned') ||
      (lead.creditAssignedTo && Number(lead.creditAssignedTo) > 0) ||
      (lead.panelAssignments?.credit?.name && lead.panelAssignments.credit.name !== 'Unassigned') ||
      (lead.panelAssignments?.sanction?.name && lead.panelAssignments.sanction.name !== 'Unassigned')
    );

    const stageStr = String(lead.status || lead.currentStage || '').toUpperCase().trim();
    const isAdvancedStage = Boolean(stageStr && !['NEW', 'NEW_LEAD', 'UNASSIGNED', 'TELECALLER_PENDING'].includes(stageStr));

    return !isAssigned && !isAdvancedStage && !lead.lastContact && !lead.lastAction && Boolean(lead.isTrulyUntouched);
  };

  const renderLastUpdateFollowup = (lead: LeadItem) => {
    // 0. Rejected Leads: Never show overdue or pending timers
    const isRejected = ['REJECTED', 'CREDIT_REJECTED', 'SANCTION_REJECTED', 'REJECT'].includes(String(lead.status || lead.currentStage || '').toUpperCase()) ||
      Boolean(lead.isPermanentBan || lead.canReapplyAfter || lead.rejectionReason || (lead as any).coolingInfo?.isCooling || lead.rejectedAt);

    if (isRejected) {
      return (
        <div className="flex flex-col items-end">
          <span className="inline-flex items-center gap-1 font-bold text-rose-700 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-xs">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            <span>Rejected</span>
          </span>
          <span
            className="text-[10px] text-slate-500 max-w-[140px] truncate mt-0.5"
            title={lead.rejectionReason || (lead.rejectedAt ? `Rejected on ${format(new Date(lead.rejectedAt), 'dd MMM, hh:mm a')}` : 'Lead Rejected')}
          >
            {lead.isPermanentBan
              ? 'Permanent Blacklist'
              : (lead.canReapplyAfter
                  ? `Cooling (${getCooloffRemainingDays(lead.canReapplyAfter)}d left)`
                  : (lead.rejectedAt ? `On ${format(new Date(lead.rejectedAt), 'dd MMM, hh:mm a')}` : (lead.rejectionReason ? `Reason: ${lead.rejectionReason}` : 'Case Closed')))}
          </span>
        </div>
      );
    }

    // 0b. Disbursed / Closed Leads
    if (['DISBURSED', 'ACTIVE', 'CLOSED', 'COMPLETED'].includes(String(lead.status || lead.currentStage || '').toUpperCase())) {
      return (
        <div className="flex flex-col items-end">
          <span className="inline-flex items-center gap-1 font-bold text-emerald-700 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Disbursed</span>
          </span>
          <span className="text-[10px] text-slate-500 max-w-[140px] truncate mt-0.5">
            Disbursal Completed
          </span>
        </div>
      );
    }

    // 1. Next scheduled follow-up
    if (lead.nextFollowupAt) {
      const fuDate = new Date(lead.nextFollowupAt);
      const isPast = fuDate.getTime() < Date.now();
      return (
        <div className="flex flex-col items-end gap-0.5">
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md ${
              isPast
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <Calendar className="w-2.5 h-2.5 shrink-0" />
            <span>{isPast ? 'Overdue Follow-up' : 'Follow-up'}</span>
          </span>
          <span className="text-[11px] font-semibold text-slate-700">
            {format(fuDate, 'dd MMM, hh:mm a')}
          </span>
          {lead.nextFollowupRemarks && (
            <span className="text-[10px] text-slate-400 max-w-[130px] truncate" title={lead.nextFollowupRemarks}>
              {lead.nextFollowupRemarks}
            </span>
          )}
        </div>
      );
    }

    // 2. Truly untouched: newly registered, no RM/Credit assignment, no touch
    const isTrulyUntouched = checkIsTrulyUntouched(lead);

    if (isTrulyUntouched) {
      const hoursInQueue = lead.createdAt
        ? Math.max(0, Math.round((Date.now() - new Date(lead.createdAt).getTime()) / 3600000))
        : 0;
      return (
        <div className="flex flex-col items-end">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-600" />
            <span>Untouched</span>
          </span>
          <span className="text-[10px] text-slate-400 mt-0.5">
            {hoursInQueue > 0 ? `${hoursInQueue}h in queue` : 'Just joined'}
          </span>
        </div>
      );
    }

    // 3. Stagnant (> 24 hours without touch)
    if (lead.isStagnant) {
      return (
        <div className="flex flex-col items-end">
          <span className="inline-flex items-center gap-1 font-bold text-rose-700 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-xs">
            <Clock className="w-3 h-3 text-rose-600" />
            <span>{lead.hoursUntouched || 24}h overdue</span>
          </span>
          <span
            className="text-[10px] text-slate-500 max-w-[140px] truncate mt-0.5"
            title={lead.lastAction || lead.lastDisposition || undefined}
          >
            {lead.lastAction || lead.lastDisposition || (lead.lastContact ? formatTouchTime(lead.lastContact) : 'No recent action')}
          </span>
        </div>
      );
    }

    // 4. Actively touched / worked on
    const touchTime = lead.lastContact || lead.lastContactAt || lead.updatedAt || lead.createdAt;
    return (
      <div className="flex flex-col items-end">
        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
          <span>{formatTouchTime(touchTime)}</span>
        </span>
        <span
          className="text-[10px] text-slate-500 font-medium max-w-[140px] truncate mt-0.5"
          title={lead.lastAction || lead.lastDisposition || `Stage: ${lead.status || lead.currentStage}`}
        >
          {lead.lastAction || lead.lastDisposition || `Stage: ${lead.status || lead.currentStage}`}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-24 animate-fade-in text-slate-800">
      {/* Banner: Credit Desk vs Onboarding Intake */}
      {isCreditTL ? (
        <div className="bg-gradient-to-r from-[#032e2c] via-[#043b38] to-[#022220] text-white p-5 md:p-6 rounded-3xl shadow-md border border-teal-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-teal-400 text-slate-950 font-mono tracking-wider flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-slate-950" /> Dept 02 · Credit Desk
              </span>
              <span className="text-xs text-teal-300 font-bold">
                100% Real-Time File Synchronization
              </span>
            </div>
            <h2 className="text-base md:text-lg font-black tracking-tight flex items-center gap-2 font-display">
              <ShieldCheck className="w-5 h-5 text-teal-300" />
              Credit Underwriting Caseload &amp; Verification Desk
            </h2>
            <p className="text-xs text-teal-100 font-medium max-w-2xl leading-relaxed">
              Real-time monitoring of all borrower files in your branch credit queue. View assigned underwriters, monitor KYC &amp; banking review TAT, and execute 45-day temporary cooling or permanent blacklist rejections.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-xs px-4 py-2.5 rounded-2xl text-right border border-white/10">
              <span className="text-[10px] text-teal-200 block font-bold uppercase tracking-wider">Credit Caseload</span>
              <span className="text-2xl font-black text-white font-mono">{totalCount} Leads</span>
            </div>
          </div>
        </div>
      ) : (filterParams.category === 'ONBOARDED' || (isOnboardingIntake && !filterParams.stage && !filterParams.panel && !filterParams.stagnantOnly && (!filterParams.telecallerId || filterParams.telecallerId === 'unassigned'))) && (
        <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-900 text-white p-5 rounded-3xl shadow-md border border-emerald-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-400 text-slate-950 font-mono tracking-wider">
                🌟 Intake Desk
              </span>
              <span className="text-xs text-emerald-300 font-bold">
                Direct Telecaller Auto-Assignment Disabled
              </span>
            </div>
            <h2 className="text-base md:text-lg font-black tracking-tight flex items-center gap-2 font-display">
              <Sparkles className="w-5 h-5 text-emerald-300" />
              Fresh Onboarded Leads (Unassigned Pool)
            </h2>
            <p className="text-xs text-emerald-100 font-medium max-w-2xl leading-relaxed">
              Customer dwara apply karne ke baad lead direct telecaller ko assign nahi hoti — pehle aapke (TL) intake desk par <strong className="text-white underline decoration-rose-400">Unassigned</strong> aati hai. Yaha se aap kisi bhi lead ko apni team ke telecaller ko allocate karein.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-xs px-4 py-2.5 rounded-2xl text-right border border-white/10">
              <span className="text-[10px] text-emerald-200 block font-bold uppercase tracking-wider">Awaiting Allocation</span>
              <span className="text-2xl font-black text-white font-mono">{totalCount} Leads</span>
            </div>
          </div>
        </div>
      )}

      {/* Executive Query & Filter Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        {/* Period Filter Bar (Today, Yesterday, This Week, This Month, etc.) */}
        {onDateRangeChange && dateRange && (
          <div className="pb-3 border-b border-slate-100">
            <PeriodFilterBar value={dateRange} onChange={onDateRangeChange} />
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          {/* Keyword Search & Reset Button */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Search customer name, mobile, loan ID..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-9 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:bg-white shadow-2xs transition-all font-medium"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    onFilterChange({ ...filterParams, search: undefined });
                  }}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer transition-colors"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {([filterParams.category, filterParams.stage && filterParams.stage !== 'ALL' ? filterParams.stage : undefined, filterParams.telecallerId, filterParams.leadType, filterParams.panel, filterParams.stagnantOnly, filterParams.dsaAgent, filterParams.search, filterParams.startDate].filter(Boolean).length > 0) && (
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-2xs"
                title="Reset all active filters"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          {/* Multi-Panel Department Queue Tabs */}
          {isCreditTL ? (
            <div className="flex items-center gap-1.5 overflow-x-auto w-full pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => {
                  onFilterChange({
                    ...filterParams,
                    category: undefined,
                    stagnantOnly: undefined,
                    stage: undefined,
                    telecallerId: undefined,
                    leadType: undefined,
                    panel: undefined,
                    dsaAgent: undefined
                  });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  !filterParams.stage && !filterParams.telecallerId
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                <span>All Credit Leads {!filterParams.stage && !filterParams.telecallerId ? `(${totalCount})` : ''}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'CREDIT_UNASSIGNED',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'CREDIT_UNASSIGNED'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>⚠️ Unassigned Credit Queue</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'SENT_TO_CREDIT',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'SENT_TO_CREDIT'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>📑 Underwriting Review</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'CREDIT_IN_PROGRESS',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'CREDIT_IN_PROGRESS'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Verification In Progress</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'CREDIT_APPROVED',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'CREDIT_APPROVED'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>✅ Credit Approved (Ready for Sanction)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'REJECTED_45_DAYS',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'REJECTED_45_DAYS'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>⏳ Rejected (45-Day Cool-off)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'PERMANENT_REJECTED',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'PERMANENT_REJECTED'
                    ? 'bg-rose-700 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                <span>🚫 Permanent Blacklist</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto w-full pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => {
                  onFilterChange({
                    ...filterParams,
                    category: undefined,
                    stagnantOnly: undefined,
                    stage: undefined,
                    telecallerId: undefined,
                    leadType: undefined,
                    panel: undefined,
                    dsaAgent: undefined
                  });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  !filterParams.category &&
                  !filterParams.stagnantOnly &&
                  (!filterParams.stage || filterParams.stage === 'ALL') &&
                  !filterParams.telecallerId &&
                  !filterParams.leadType &&
                  (!filterParams.panel || filterParams.panel === 'ALL')
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  All Pipelines{' '}
                  {!filterParams.category &&
                  !filterParams.stagnantOnly &&
                  (!filterParams.stage || filterParams.stage === 'ALL') &&
                  !filterParams.telecallerId &&
                  !filterParams.leadType &&
                  (!filterParams.panel || filterParams.panel === 'ALL')
                    ? `(${totalCount})`
                    : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onFilterChange({
                    ...filterParams,
                    category: 'ONBOARDED',
                    telecallerId: 'unassigned',
                    leadType: undefined,
                    stagnantOnly: undefined,
                    stage: undefined,
                    panel: undefined,
                    dsaAgent: undefined
                  });
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.category === 'ONBOARDED'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md ring-2 ring-emerald-400/40'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                <span>🌟 Fresh Onboarded Leads {filterParams.category === 'ONBOARDED' ? `(${totalCount})` : ''}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'TELECALLER_PENDING',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    leadType: filterParams.category === 'ONBOARDED' ? undefined : filterParams.leadType,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'TELECALLER_PENDING'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200'
                }`}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Calling Desk</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'SENT_TO_CREDIT',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'SENT_TO_CREDIT'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Credit Underwriting</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'SENT_TO_SANCTION',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'SENT_TO_SANCTION'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200'
                }`}
              >
                <BadgePercent className="w-3.5 h-3.5" />
                <span>Sanction Desk</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'SENT_TO_ACCOUNTS',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'SENT_TO_ACCOUNTS'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Disbursal Desk</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    stage: 'COLLECTION',
                    category: undefined,
                    stagnantOnly: undefined,
                    telecallerId: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stage === 'COLLECTION'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Collections</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    telecallerId: filterParams.telecallerId === 'unassigned' ? undefined : 'unassigned',
                    category: undefined,
                    stagnantOnly: undefined,
                    panel: undefined
                  })
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.telecallerId === 'unassigned'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Unassigned Pool</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextStagnant = !filterParams.stagnantOnly;
                  onFilterChange({
                    ...filterParams,
                    stagnantOnly: nextStagnant ? true : undefined,
                    category: undefined,
                    stage: undefined
                  });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  filterParams.stagnantOnly
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Overdue (&gt;24h)</span>
              </button>
            </div>
          )}
        </div>

        {/* Multi-parameter Dropdowns */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isCreditTL ? 'lg:grid-cols-4' : 'lg:grid-cols-5'} gap-2.5 sm:gap-3 pt-3 border-t border-slate-100`}>
          {/* Panel Ownership Filter (hidden for Credit TL since strictly credit) */}
          {!isCreditTL && (
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Assigned Panel Filter
              </label>
              <select
                value={filterParams.panel || ''}
                onChange={(e) => {
                  const nextPanel = e.target.value || undefined;
                  onFilterChange({
                    ...filterParams,
                    panel: nextPanel,
                    category: undefined,
                    telecallerId: nextPanel === 'UNASSIGNED' ? undefined : filterParams.telecallerId
                  });
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-500 shadow-2xs cursor-pointer"
              >
                <option value="">All My Team Panels</option>
                <option value="TELECALLER">📞 In Telecaller Panel</option>
                <option value="CREDIT">📑 In Credit Underwriting Panel</option>
                <option value="SANCTION">🛡️ In Sanction Desk Panel</option>
                <option value="ACCOUNTS">💰 In Accounts / Disbursal Panel</option>
                <option value="COLLECTION">📍 In Collection &amp; Recovery Panel</option>
                <option value="UNASSIGNED">⚠️ Unassigned Queue Only</option>
              </select>
            </div>
          )}

          {/* Staff Assignee Filter */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              {isCreditTL ? 'Assigned Credit Underwriter' : 'Assigned Staff / Loan Officer'}
            </label>
            <select
              value={filterParams.telecallerId ? String(filterParams.telecallerId) : ''}
              onChange={(e) => {
                const val = e.target.value || undefined;
                onFilterChange({
                  ...filterParams,
                  telecallerId: val,
                  category: val !== 'unassigned' ? undefined : filterParams.category
                });
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-500 shadow-2xs cursor-pointer"
            >
              <option value="">
                {isCreditTL
                  ? `All My Underwriters (${filteredStaffForDropdown.length})`
                  : filterParams.panel === 'TELECALLER'
                  ? `All My Team Telecallers (${filteredStaffForDropdown.length})`
                  : `All My Team Staff (${filteredStaffForDropdown.length})`}
              </option>
              <option value="unassigned">⚠️ Unassigned Leads Only</option>
              {filteredStaffForDropdown.map((tc) => (
                <option key={tc.id} value={String(tc.id)}>
                  {tc.name} ({tc.activeLeadsCount ?? tc.totalAssigned ?? 0} active)
                </option>
              ))}
            </select>
          </div>

          {/* Current Stage */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              {isCreditTL ? 'Credit Verification Stage' : 'Loan Pipeline Stage'}
            </label>
            <select
              value={filterParams.stage && filterParams.stage !== 'ALL' ? filterParams.stage : ''}
              onChange={(e) => {
                const val = e.target.value || undefined;
                onFilterChange({
                  ...filterParams,
                  stage: val,
                  category: val ? undefined : filterParams.category
                });
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-500 shadow-2xs cursor-pointer"
            >
              {isCreditTL ? (
                <>
                  <option value="">All Credit Stages</option>
                  <option value="CREDIT_UNASSIGNED">⚠️ Unassigned in Credit</option>
                  <option value="SENT_TO_CREDIT">🛡️ Sent to Credit Underwriting</option>
                  <option value="CREDIT_PENDING">🛡️ Document Verification Pending</option>
                  <option value="CREDIT_IN_PROGRESS">🔍 Verification In Progress</option>
                  <option value="CREDIT_APPROVED">✅ Credit Approved (Ready for Sanction)</option>
                  <option value="REJECTED_45_DAYS">⏳ Rejected (45-Day Cooling Period)</option>
                  <option value="PERMANENT_REJECTED">🚫 Permanent Blacklist (Fraud / Defaulter)</option>
                </>
              ) : (
                <>
                  <option value="">All Loan Stages</option>
                  <option value="PENDING">⚡ Action Required (All Queues)</option>
                  <option value="TELECALLER_PENDING">📞 Telecalling Pending</option>
                  <option value="TELECALLER_IN_PROGRESS">📞 Telecaller In-Progress</option>
                  <option value="FOLLOW_UP">🔄 Follow-Up Scheduled</option>
                  <option value="SENT_TO_CREDIT">🛡️ Sent to Credit Underwriting</option>
                  <option value="CREDIT_PENDING">🛡️ Credit Review Pending</option>
                  <option value="CREDIT_APPROVED">✅ Credit Verified &amp; Cleared</option>
                  <option value="SENT_TO_SANCTION">🏦 Sent to Sanction Team</option>
                  <option value="SANCTION_HOLD">⏸️ Sanction On Hold</option>
                  <option value="SANCTION_APPROVED">🎉 Sanction Approved</option>
                  <option value="SENT_TO_ACCOUNTS">🧾 Sent to Accounts</option>
                  <option value="DISBURSEMENT_INITIATED">⚡ Payout Initiated</option>
                  <option value="DISBURSED">💰 Disbursed Successfully</option>
                  <option value="COLLECTION">💼 Active Servicing / Collection</option>
                  <option value="REJECTED">❌ Rejected</option>
                </>
              )}
            </select>
          </div>

          {/* Lead Type */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Lead Type (Fresh / Reloan)
            </label>
            <select
              value={filterParams.leadType || ''}
              onChange={(e) =>
                onFilterChange({ ...filterParams, leadType: e.target.value || undefined })
              }
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-500 shadow-2xs cursor-pointer"
            >
              <option value="">Fresh &amp; Reloan Leads</option>
              <option value="FRESH">Fresh Acquisition Only</option>
              <option value="RELOAN">Reloan Only</option>
            </select>
          </div>

          {/* Sourcing Channel Filter */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Sourcing Channel / DSA
            </label>
            <div className="relative">
              <input
                type="text"
                list="sourcingChannelsList"
                placeholder="e.g. DIRECT, DSA code, Website"
                value={filterParams.dsaAgent || ''}
                onChange={(e) =>
                  onFilterChange({ ...filterParams, dsaAgent: e.target.value || undefined })
                }
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 pr-7 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs font-medium"
              />
              {filterParams.dsaAgent && (
                <button
                  type="button"
                  onClick={() => onFilterChange({ ...filterParams, dsaAgent: undefined })}
                  className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer transition-colors"
                  title="Clear sourcing channel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <datalist id="sourcingChannelsList">
                <option value="DIRECT" />
                <option value="WEBSITE" />
                <option value="DSA" />
                <option value="Telecaller Referral" />
                <option value="Website - Mobile" />
                <option value="Google - Mobile" />
                <option value="Customer Master Excel" />
                <option value="TM-DEEP45" />
                <option value="DSA Referral" />
                <option value="RTK" />
                <option value="YKD" />
              </datalist>
            </div>
          </div>
        </div>
      </div>

      {/* Main Leads Data Grid */}
      {isLoading ? (
        <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={filterParams.category === 'ONBOARDED' ? <Sparkles className="w-8 h-8 text-emerald-500" /> : <Layers className="w-8 h-8 text-blue-600" />}
          title={filterParams.category === 'ONBOARDED' ? "No Fresh Unassigned Leads Awaiting Allocation" : "No Leads Found in Queue"}
          description={filterParams.category === 'ONBOARDED' ? "All fresh onboarded applicants have already been allocated to your telecallers. Check 'Calling Desk' or 'All Pipelines' to view in-progress leads." : "Zero leads matched the selected executive, stage, or acquisition criteria."}
          actionText="View All Pipelines"
          onAction={handleResetAllFilters}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
          {/* Mobile Select-All Bar (< md) */}
          <div className="md:hidden p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={selectedLeads.length === leads.length && leads.length > 0}
                onChange={handleSelectAll}
                className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
              />
              <span>Select All ({leads.length})</span>
            </label>
            {selectedLeads.length > 0 && (
              <span className="text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                {selectedLeads.length} Selected
              </span>
            )}
          </div>

          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {leads.map((lead, idx) => {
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
                        onChange={(e) => handleToggleLead(idx, lead.userId, (e.nativeEvent as any).shiftKey)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4 mt-0.5"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            onClick={() => setInspectingLead(lead)}
                            className="font-mono text-xs font-bold text-teal-700 hover:underline cursor-pointer"
                          >
                            {lead.leadNumber || `GP-${lead.userId}`}
                          </span>
                          <button
                            onClick={() => setInspectingLead(lead)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                          >
                            <Eye className="w-2.5 h-2.5 text-teal-600" />
                            <span>View Lead</span>
                          </button>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStageBadgeClass(lead.currentStage)}`}>
                            {lead.currentStage || 'NEW'}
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
                        {formatInr(lead.loanAmount)}
                      </div>
                      <div className="mt-1">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          lead.isReloan ? 'bg-purple-50 text-purple-700 border border-purple-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          {lead.isReloan ? 'RELOAN' : 'FRESH'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {isCreditTL ? 'Credit Desk Status' : 'Panels Assigned'}
                      </span>
                      {lead.isStagnant ? (
                        <span className="text-rose-600 font-bold flex items-center gap-1 text-[10px]">
                          <Clock className="w-3 h-3" />
                          Overdue ({lead.hoursUntouched || 24}h)
                        </span>
                      ) : checkIsTrulyUntouched(lead) ? (
                        <span className="text-[10px] text-amber-600 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          Untouched ({lead.hoursUntouched || 0}h)
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-700 font-medium flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                          <span>{formatTouchTime(lead.lastContact || lead.lastContactAt || lead.updatedAt)}</span>
                        </span>
                      )}
                    </div>

                    {isCreditTL ? (
                      <div className="space-y-2">
                        {/* Underwriter Card */}
                        <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 flex items-center justify-between">
                          <div>
                            <span className="text-slate-500 font-medium block text-[9px] uppercase flex items-center gap-1">
                              <FileCheck2 className="w-3 h-3 text-indigo-600" />
                              <span>Credit Underwriter</span>
                            </span>
                            <span className="font-bold text-slate-900 text-xs block mt-0.5">
                              {lead.panelAssignments?.credit?.name || lead.creditAssignedToName || '⚠️ Unassigned Queue'}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] font-semibold text-slate-400 block">Stage</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStageBadgeClass(lead.currentStage, lead)}`}>
                              {lead.currentStage || 'Credit Review'}
                            </span>
                          </div>
                        </div>

                        {/* Rejection / Cooling Banner if rejected */}
                        {lead.isPermanentBan ? (
                          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-2 text-[11px] font-bold flex items-start gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-600 mt-0.5 shrink-0" />
                            <div>
                              <div>🚫 Permanent Rejection (Blacklisted)</div>
                              {lead.rejectionReason && <div className="text-[10px] text-rose-600 font-normal">{lead.rejectionReason}</div>}
                            </div>
                          </div>
                        ) : lead.canReapplyAfter ? (
                          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2 text-[11px] font-bold flex items-start gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
                            <div>
                              <div>⏳ 45-Day Cool-off ({getCooloffRemainingDays(lead.canReapplyAfter)}d left)</div>
                              {lead.rejectionReason && <div className="text-[10px] text-amber-700 font-normal">{lead.rejectionReason}</div>}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                          <span className="text-slate-500 font-medium block text-[9px] uppercase flex items-center gap-1">
                            <PhoneCall className="w-2.5 h-2.5 text-teal-600" />
                            <span>Telecaller</span>
                          </span>
                          <span className="font-bold text-slate-900 truncate block mt-0.5">
                            {lead.panelAssignments?.telecaller?.name || lead.assignedTelecallerName || '⚠️ Unassigned'}
                          </span>
                        </div>
                        <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                          <span className="text-slate-500 font-medium block text-[9px] uppercase flex items-center gap-1">
                            <FileCheck2 className="w-2.5 h-2.5 text-indigo-600" />
                            <span>Credit</span>
                          </span>
                          <span className="font-bold text-slate-900 truncate block mt-0.5">
                            {lead.panelAssignments?.credit?.name || lead.creditAssignedToName || '—'}
                          </span>
                        </div>
                        <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                          <span className="text-slate-500 font-medium block text-[9px] uppercase flex items-center gap-1">
                            <BadgePercent className="w-2.5 h-2.5 text-purple-600" />
                            <span>Sanction</span>
                          </span>
                          <span className="font-bold text-slate-900 truncate block mt-0.5">
                            {lead.panelAssignments?.sanction?.name || lead.sanctionAssignedToName || '—'}
                          </span>
                        </div>
                        <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                          <span className="text-slate-500 font-medium block text-[9px] uppercase flex items-center gap-1">
                            <Wallet className="w-2.5 h-2.5 text-emerald-600" />
                            <span>Accounts</span>
                          </span>
                          <span className="font-bold text-slate-900 truncate block mt-0.5">
                            {lead.panelAssignments?.accounts?.status === 'DISBURSED' || lead.disbursedAmount > 0
                              ? 'Disbursed'
                              : (lead.currentStage?.includes('ACCOUNTS') ? 'In Payout' : '—')}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <button
                        onClick={() => setInspectingLead(lead)}
                        className="px-2.5 py-1 text-teal-800 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5 text-teal-600" />
                        <span>View Lead</span>
                      </button>

                      {isCreditTL && (
                        <button
                          onClick={() => setRejectingLead(lead)}
                          className="px-2.5 py-1 text-rose-700 hover:text-white hover:bg-rose-600 bg-rose-50 border border-rose-200 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleOpenSingleReassign(lead.userId)}
                        className={`px-3 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95 ${
                          (!lead.assignedTelecallerId && !isCreditTL) || (isCreditTL && !lead.creditAssignedToId)
                            ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black shadow-xs'
                            : 'bg-teal-50 hover:bg-teal-600 text-teal-800 hover:text-white border border-teal-200'
                        }`}
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>
                          {isCreditTL
                            ? !lead.creditAssignedToId
                              ? 'Assign'
                              : 'Reassign'
                            : !lead.assignedTelecallerId
                            ? 'Assign Telecaller'
                            : 'Reassign'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                {isCreditTL ? (
                  <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3.5 px-4 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={selectedLeads.length === leads.length && leads.length > 0}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                      />
                    </th>
                    <th className="py-3.5 px-3">Lead ID</th>
                    <th className="py-3.5 px-5">Customer Profile</th>
                    <th className="py-3.5 px-4">Verification Stage</th>
                    <th className="py-3.5 px-4 text-right">Loan Amount</th>
                    <th className="py-3.5 px-4 min-w-[210px]">Credit Underwriter (Kiske Pass Hai)</th>
                    <th className="py-3.5 px-4 min-w-[200px]">Rejection / Cooling Status</th>
                    <th className="py-3.5 px-4 text-right">Activity / TAT</th>
                    <th className="py-3.5 px-4 text-center">Credit Actions</th>
                  </tr>
                ) : (
                  <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3.5 px-4 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={selectedLeads.length === leads.length && leads.length > 0}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                      />
                    </th>
                    <th className="py-3.5 px-3">Lead ID</th>
                    <th className="py-3.5 px-5">Customer Details</th>
                    <th className="py-3.5 px-4">Loan Stage</th>
                    <th className="py-3.5 px-4">Source / Type</th>
                    <th className="py-3.5 px-4 text-right">Loan Amount</th>
                    <th className="py-3.5 px-4 min-w-[270px]">Panels Assigned (Telecaller · Credit · Sanction · Accounts)</th>
                    <th className="py-3.5 px-4 text-right">Last Update / Follow-up</th>
                    <th className="py-3.5 px-4 text-center">Action</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {leads.map((lead, idx) => {
                  const isSelected = selectedLeads.includes(lead.userId);

                  if (isCreditTL) {
                    return (
                      <tr
                        key={lead.userId}
                        className={`hover:bg-teal-50/20 transition-colors ${
                          isSelected ? 'bg-teal-50/40' : ''
                        }`}
                      >
                        {/* Checkbox with shift-click */}
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) =>
                              handleToggleLead(idx, lead.userId, (e.nativeEvent as MouseEvent).shiftKey)
                            }
                            className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                          />
                        </td>

                        {/* Lead Ref */}
                        <td className="py-3.5 px-3">
                          <span
                            onClick={() => setInspectingLead(lead)}
                            className="font-mono text-xs font-bold text-teal-800 hover:text-teal-900 cursor-pointer transition-colors bg-teal-50 px-2 py-0.5 rounded border border-teal-200"
                          >
                            {lead.leadNumber || `ID-${lead.userId}`}
                          </span>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">UID: {lead.userId}</div>
                        </td>

                        {/* Customer Profile */}
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              onClick={() => setInspectingLead(lead)}
                              className="font-bold text-slate-900 hover:text-teal-700 cursor-pointer transition-colors"
                              title="Click to view full lead details"
                            >
                              {lead.customerName || '—'}
                            </span>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              lead.isReloan ? 'bg-purple-50 text-purple-700 border border-purple-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}>
                              {lead.isReloan ? 'RELOAN' : 'FRESH'}
                            </span>
                            {(lead.isOnboarded || lead.onboardingCompleted || lead.isFreshOnboarding) && (
                              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                                KYC Done
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{lead.mobileNumber}</span>
                            {lead.panNumber && <span className="text-slate-500 font-mono uppercase">• PAN: {lead.panNumber}</span>}
                            {lead.city && <span className="text-slate-400">• {lead.city}</span>}
                          </div>
                        </td>

                        {/* Verification Stage */}
                        <td className="py-3.5 px-4">
                          {lead.currentStage ? (
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStageBadgeClass(
                                lead.currentStage,
                                lead
                              )}`}
                            >
                              {lead.currentStage}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px]">—</span>
                          )}
                        </td>

                        {/* Loan Amount */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="font-extrabold text-slate-900 tabular-nums">
                            {formatInr(lead.loanAmount)}
                          </div>
                          {lead.disbursedAmount > 0 && (
                            <div className="text-[10px] font-bold text-emerald-600 tabular-nums">
                              Disb: {formatInr(lead.disbursedAmount)}
                            </div>
                          )}
                        </td>

                        {/* Assigned Credit Underwriter (Kiske Pass Hai) */}
                        <td className="py-3.5 px-4">
                          {lead.panelAssignments?.credit?.name || lead.creditAssignedToName ? (
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                                {(lead.panelAssignments?.credit?.name || lead.creditAssignedToName || 'U')[0].toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900 text-xs truncate block" title={lead.panelAssignments?.credit?.name || lead.creditAssignedToName}>
                                  {lead.panelAssignments?.credit?.name || lead.creditAssignedToName}
                                </span>
                                <span className="text-[10px] text-indigo-600 font-medium block">
                                  Credit Underwriter
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span>⚠️ Unassigned Queue</span>
                            </div>
                          )}
                        </td>

                        {/* Rejection / Cooling Status */}
                        <td className="py-3.5 px-4">
                          {lead.isPermanentBan ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300">
                                <ShieldAlert className="w-3 h-3 text-rose-600" />
                                <span>Permanent Blacklist</span>
                              </span>
                              {lead.rejectionReason && (
                                <div className="text-[10px] text-slate-500 font-medium truncate max-w-[190px]" title={lead.rejectionReason}>
                                  {lead.rejectionReason}
                                </div>
                              )}
                            </div>
                          ) : lead.canReapplyAfter ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300">
                                <Clock className="w-3 h-3 text-amber-700" />
                                <span>Cool-off ({getCooloffRemainingDays(lead.canReapplyAfter)}d left)</span>
                              </span>
                              {lead.rejectionReason && (
                                <div className="text-[10px] text-slate-500 font-medium truncate max-w-[190px]" title={lead.rejectionReason}>
                                  {lead.rejectionReason}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              <span>Active Review</span>
                            </span>
                          )}
                        </td>

                        {/* Activity / TAT */}
                        <td className="py-3.5 px-4 text-right">
                          {renderLastUpdateFollowup(lead)}
                        </td>

                        {/* Credit Actions */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => setInspectingLead(lead)}
                              title="Inspect Full Lead Details (All 8 Sub-Tabs)"
                              className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                            >
                              <Eye className="w-3.5 h-3.5 text-teal-600" />
                              <span>View</span>
                            </button>
                            
                            <button
                              onClick={() => setRejectingLead(lead)}
                              title="Reject Loan (45-Day Cooling or Permanent)"
                              className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 transition-all flex items-center gap-1 cursor-pointer shadow-2xs active:scale-95"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>

                            <button
                              onClick={() => handleOpenSingleReassign(lead.userId)}
                              className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                              title="Assign or reassign to Credit Underwriter"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Assign</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={lead.userId}
                      className={`hover:bg-teal-50/20 transition-colors ${
                        isSelected ? 'bg-teal-50/40' : ''
                      }`}
                    >
                      {/* Checkbox with shift-click */}
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) =>
                            handleToggleLead(idx, lead.userId, (e.nativeEvent as MouseEvent).shiftKey)
                          }
                          className="rounded border-slate-300 text-teal-600 focus:ring-0 cursor-pointer h-4 w-4"
                        />
                      </td>

                      {/* Lead Ref */}
                      <td className="py-3.5 px-3">
                        <span
                          onClick={() => setInspectingLead(lead)}
                          className="font-mono text-xs font-bold text-teal-800 hover:text-teal-900 cursor-pointer transition-colors bg-teal-50 px-2 py-0.5 rounded border border-teal-200"
                        >
                          {lead.leadNumber || `ID-${lead.userId}`}
                        </span>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">UID: {lead.userId}</div>
                      </td>

                      {/* Customer Profile */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            onClick={() => setInspectingLead(lead)}
                            className="font-bold text-slate-900 hover:text-teal-700 cursor-pointer transition-colors"
                            title="Click to view full lead details"
                          >
                            {lead.customerName || '—'}
                          </span>
                          <button
                            onClick={() => setInspectingLead(lead)}
                            title="View complete 8-tab lead profile & documentation"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-teal-600" />
                            <span>View Lead</span>
                          </button>
                          {(lead.isOnboarded || lead.onboardingCompleted || lead.isFreshOnboarding) && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                              KYC Done
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{lead.mobileNumber}</span>
                          {lead.panNumber && <span className="text-slate-500 font-mono uppercase">• PAN: {lead.panNumber}</span>}
                          {lead.city && <span className="text-slate-400">• {lead.city}</span>}
                        </div>
                      </td>

                      {/* Current Stage */}
                      <td className="py-3.5 px-4">
                        {lead.currentStage ? (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStageBadgeClass(
                              lead.currentStage,
                              lead
                            )}`}
                          >
                            {lead.currentStage}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[10px]">—</span>
                        )}
                      </td>

                      {/* Channel & Reloan Tag */}
                      <td className="py-3.5 px-4">
                        <div className="text-slate-800 font-semibold truncate max-w-[130px]">
                          {lead.dsaAgent || 'DIRECT'}
                        </div>
                        <div className="mt-1">
                          {lead.isReloan ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200">
                              <Repeat className="w-2.5 h-2.5" />
                              <span>Reloan{lead.reloanTag ? ` (${lead.reloanTag})` : ''}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200">
                              <Sparkles className="w-2.5 h-2.5 text-emerald-600" />
                              <span>Fresh</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Loan Amount */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-extrabold text-slate-900 tabular-nums">
                          {formatInr(lead.loanAmount)}
                        </div>
                        {lead.disbursedAmount > 0 && (
                          <div className="text-[10px] font-bold text-emerald-600 tabular-nums">
                            Disb: {formatInr(lead.disbursedAmount)}
                          </div>
                        )}
                      </td>

                      {/* Panels Assigned Desk */}
                      <td className="py-2.5 px-4">
                        <div className="space-y-1 min-w-[260px]">
                          {/* 1. Telecaller Panel */}
                          <div className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-50 hover:bg-slate-100/80 px-2 py-0.5 rounded-lg border border-slate-200/70 transition-colors">
                            <span className="flex items-center gap-1 font-semibold text-slate-600">
                              <PhoneCall className="w-3 h-3 text-teal-600 shrink-0" />
                              <span>Telecaller:</span>
                            </span>
                            {lead.panelAssignments?.telecaller?.name && lead.panelAssignments.telecaller.name !== 'Unassigned' ? (
                              <span className="font-bold text-slate-900 truncate max-w-[135px]" title={lead.panelAssignments.telecaller.name}>
                                {lead.panelAssignments.telecaller.name}
                              </span>
                            ) : lead.assignedTelecallerName && lead.assignedTelecallerName !== 'Unassigned' ? (
                              <span className="font-bold text-slate-900 truncate max-w-[135px]" title={lead.assignedTelecallerName}>
                                {lead.assignedTelecallerName}
                              </span>
                            ) : (
                              <span className="text-[9px] font-black text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                Unassigned
                              </span>
                            )}
                          </div>

                          {/* 2. Credit Panel */}
                          <div className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-50 hover:bg-slate-100/80 px-2 py-0.5 rounded-lg border border-slate-200/70 transition-colors">
                            <span className="flex items-center gap-1 font-semibold text-slate-600">
                              <FileCheck2 className="w-3 h-3 text-indigo-600 shrink-0" />
                              <span>Credit:</span>
                            </span>
                            {lead.panelAssignments?.credit?.name && lead.panelAssignments.credit.name !== 'Unassigned' ? (
                              <span className="font-bold text-indigo-950 truncate max-w-[135px]" title={lead.panelAssignments.credit.name}>
                                {lead.panelAssignments.credit.name}
                              </span>
                            ) : lead.creditAssignedToName && lead.creditAssignedToName !== 'Unassigned' ? (
                              <span className="font-bold text-indigo-950 truncate max-w-[135px]" title={lead.creditAssignedToName}>
                                {lead.creditAssignedToName}
                              </span>
                            ) : (
                              <span className="text-[9px] text-slate-400 font-medium">
                                Not in Credit
                              </span>
                            )}
                          </div>

                          {/* 3. Sanction Panel */}
                          <div className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-50 hover:bg-slate-100/80 px-2 py-0.5 rounded-lg border border-slate-200/70 transition-colors">
                            <span className="flex items-center gap-1 font-semibold text-slate-600">
                              <BadgePercent className="w-3 h-3 text-purple-600 shrink-0" />
                              <span>Sanction:</span>
                            </span>
                            {lead.panelAssignments?.sanction?.name && lead.panelAssignments.sanction.name !== 'Unassigned' ? (
                              <span className="font-bold text-purple-950 truncate max-w-[135px]" title={lead.panelAssignments.sanction.name}>
                                {lead.panelAssignments.sanction.name}
                              </span>
                            ) : lead.sanctionAssignedToName && lead.sanctionAssignedToName !== 'Unassigned' ? (
                              <span className="font-bold text-purple-950 truncate max-w-[135px]" title={lead.sanctionAssignedToName}>
                                {lead.sanctionAssignedToName}
                              </span>
                            ) : (
                              <span className="text-[9px] text-slate-400 font-medium">
                                Not in Sanction
                              </span>
                            )}
                          </div>

                          {/* 4. Accounts / Disbursal Panel */}
                          <div className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-50 hover:bg-slate-100/80 px-2 py-0.5 rounded-lg border border-slate-200/70 transition-colors">
                            <span className="flex items-center gap-1 font-semibold text-slate-600">
                              <Wallet className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>Accounts:</span>
                            </span>
                            {lead.panelAssignments?.accounts?.status === 'DISBURSED' || lead.disbursedAmount > 0 || lead.actualDisbursedAmount > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-black text-emerald-800 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                <Check className="w-2.5 h-2.5" />
                                <span>Disbursed</span>
                              </span>
                            ) : lead.currentStage?.includes('ACCOUNTS') || lead.status?.includes('ACCOUNTS') ? (
                              <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                                In Payout
                              </span>
                            ) : (
                              <span className="text-[9px] text-slate-400 font-medium">
                                Pending
                              </span>
                            )}
                          </div>

                          {/* 5. Collection Panel (if assigned or stage is collection) */}
                          {((lead.panelAssignments?.collection?.name && lead.panelAssignments.collection.name !== 'Unassigned') ||
                            (lead.collectionOfficerName && lead.collectionOfficerName !== 'Unassigned') ||
                            lead.currentStage === 'COLLECTION' ||
                            lead.status === 'COLLECTION') && (
                            <div className="flex items-center justify-between gap-1.5 text-[11px] bg-amber-50/60 px-2 py-0.5 rounded-lg border border-amber-200/70 transition-colors">
                              <span className="flex items-center gap-1 font-semibold text-amber-800">
                                <Coins className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>Collection:</span>
                              </span>
                              <span className="font-bold text-amber-950 truncate max-w-[135px]">
                                {lead.panelAssignments?.collection?.name || lead.collectionOfficerName || 'Collection Queue'}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Last Touch / Stagnant */}
                      <td className="py-3.5 px-4 text-right">
                        {renderLastUpdateFollowup(lead)}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setInspectingLead(lead)}
                            title="Inspect Full Lead Details (All Sub-Tabs)"
                            className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-teal-600" />
                            <span>View</span>
                          </button>
                          <button
                            onClick={() => setRejectingLead(lead)}
                            title="Reject Loan (45-Day Cooling or Permanent)"
                            className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 transition-all flex items-center gap-1 cursor-pointer shadow-2xs active:scale-95"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                          <button
                            onClick={() => handleOpenSingleReassign(lead.userId)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1 shadow-2xs cursor-pointer ${
                              !lead.assignedTelecallerId
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{!lead.assignedTelecallerId ? 'Assign' : 'Reassign'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="p-4 sm:px-6 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              Showing <strong className="text-slate-900 tabular-nums">{leads.length > 0 ? (page - 1) * limit + 1 : 0}</strong> to{' '}
              <strong className="text-slate-900 tabular-nums">{Math.min(page * limit, totalCount)}</strong> of{' '}
              <strong className="text-slate-900 tabular-nums">{totalCount}</strong> total leads
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed text-slate-700 transition-colors shadow-2xs"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 tabular-nums shadow-2xs">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => onPageChange(page + 1)}
                disabled={page >= totalPages}
                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed text-slate-700 transition-colors shadow-2xs"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Dock */}
      <BulkActionBar
        selectedCount={selectedLeads.length}
        onClear={() => setSelectedLeads([])}
        onOpenReassignModal={handleOpenBulkReassign}
        telecallers={telecallers}
        onQuickReassign={handleQuickReassign}
        isReassigning={isSubmitting}
      />

      {/* Reassign Modal */}
      <ReassignModal
        isOpen={reassignModalOpen}
        onClose={() => setReassignModalOpen(false)}
        leadUserIds={activeModalLeadIds}
        telecallers={telecallers}
        onConfirm={handleModalSubmit}
        isSubmitting={isSubmitting}
        isCreditTL={isCreditTL}
      />

      {/* Comprehensive Lead Detail Modal with all 8 sub-tabs */}
      {inspectingLead && (
        <LeadDetailModal
          leadId={inspectingLead.leadNumber || inspectingLead.userId}
          onClose={() => setInspectingLead(null)}
          onReassigned={() => {
            onFilterChange({ ...filterParams });
            setInspectingLead(null);
          }}
        />
      )}

      {/* Credit Rejection Modal (45-Day Cooling vs Permanent Blacklist) */}
      {rejectingLead && (
        <CreditRejectionModal
          isOpen={Boolean(rejectingLead)}
          lead={rejectingLead}
          onClose={() => setRejectingLead(null)}
          onSuccess={() => {
            setRejectingLead(null);
            onRefresh?.();
          }}
        />
      )}
    </div>
  );
};
