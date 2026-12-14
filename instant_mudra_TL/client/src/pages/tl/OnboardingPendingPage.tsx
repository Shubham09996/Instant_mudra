import React, { useState, useEffect } from 'react';
import { API_BASE } from '../../services/tlApi';
import {
  Search,
  Filter,
  UserCheck,
  UserX,
  Clock,
  Phone,
  Mail,
  FileText,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowUpDown,
  X,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Building2,
  Calendar,
  Layers,
  ArrowRight,
  Info,
  Check,
  Briefcase,
  Landmark,
  Camera,
  MapPin,
  RefreshCw,
  SendHorizontal,
  Eye
} from 'lucide-react';
import { OnboardingPendingLeadItem, TlTelecallerItem, OnboardingProgress } from '../../types/tl';
import { DateRange, PeriodFilterBar } from '../../components/tl/DateRangePicker';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';
import { tlApi } from '../../services/tlApi';
import { format } from 'date-fns';

interface OnboardingPendingPageProps {
  leads: OnboardingPendingLeadItem[];
  totalCount: number;
  page: number;
  limit?: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
  telecallers: TlTelecallerItem[];
  dateRange?: DateRange;
  onDateRangeChange?: (range: DateRange) => void;
  filterParams: {
    telecallerId?: string;
    step?: string;
    assignedStatus?: 'ALL' | 'UNASSIGNED' | 'ASSIGNED';
    search?: string;
    startDate?: string;
    endDate?: string;
  };
  onFilterChange: (filters: any) => void;
  onAssignLeads: (leadIds: number[], targetTelecallerId: number, notes?: string) => Promise<void>;
  isLoading: boolean;
  onRefresh?: () => void;
  summary?: {
    totalPending: number;
    unassignedCount: number;
    assignedCount: number;
    stepCounts: {
      step3: number;
      step4: number;
      step5: number;
      step6: number;
      step7: number;
      step8: number;
      step9: number;
    };
  };
}

export const OnboardingPendingPage: React.FC<OnboardingPendingPageProps> = ({
  leads = [],
  totalCount,
  page,
  limit = 25,
  totalPages,
  onPageChange,
  telecallers = [],
  dateRange,
  onDateRangeChange,
  filterParams,
  onFilterChange,
  onAssignLeads,
  isLoading,
  onRefresh,
  summary
}) => {
  const [selectedLeadIds, setSelectedLeadIds] = useState<number[]>([]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [modalTargetLeads, setModalTargetLeads] = useState<number[]>([]);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState<number | null>(null);
  const [assignNotes, setAssignNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inspectingLead, setInspectingLead] = useState<OnboardingPendingLeadItem | null>(null);
  const [comprehensiveLeadId, setComprehensiveLeadId] = useState<number | string | null>(null);
  const [searchInput, setSearchInput] = useState(filterParams.search || '');
  const [internalStaff, setInternalStaff] = useState<TlTelecallerItem[]>(telecallers || []);
  const [isRefreshingStaff, setIsRefreshingStaff] = useState(false);
  const [modalSearch, setModalSearch] = useState('');

  // Keep internal staff in sync with prop updates
  useEffect(() => {
    if (telecallers && telecallers.length > 0) {
      setInternalStaff(telecallers);
    }
  }, [telecallers]);

  // Fetch fresh respective telecallers dynamically
  const fetchFreshStaff = async () => {
    setIsRefreshingStaff(true);
    try {
      const data = await tlApi.getTlTelecallers();
      if (Array.isArray(data) && data.length > 0) {
        setInternalStaff(data);
      }
    } catch (e) {
      console.error('Failed to load fresh telecallers:', e);
    } finally {
      setIsRefreshingStaff(false);
    }
  };

  useEffect(() => {
    if (!telecallers || telecallers.length === 0) {
      fetchFreshStaff();
    }
  }, []);

  // Keep search input synchronized
  useEffect(() => {
    setSearchInput(filterParams.search || '');
  }, [filterParams.search]);

  // Debounced search filter
  useEffect(() => {
    const timer = setTimeout(() => {
      const curParam = (filterParams.search || '').trim();
      const curInput = searchInput.trim();
      if (curParam !== curInput) {
        onFilterChange({
          ...filterParams,
          search: curInput || undefined
        });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Lead selection helpers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedLeadIds(leads.map((l) => l.id));
    } else {
      setSelectedLeadIds([]);
    }
  };

  const handleToggleLead = (id: number) => {
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openAssignModalForSingle = (leadId: number) => {
    setModalTargetLeads([leadId]);
    setSelectedTelecallerId(null);
    setAssignNotes('');
    setModalSearch('');
    setAssignModalOpen(true);
    fetchFreshStaff();
    if (onRefresh) onRefresh();
  };

  const openAssignModalForBulk = () => {
    if (selectedLeadIds.length === 0) return;
    setModalTargetLeads([...selectedLeadIds]);
    setSelectedTelecallerId(null);
    setAssignNotes('');
    setModalSearch('');
    setAssignModalOpen(true);
    fetchFreshStaff();
    if (onRefresh) onRefresh();
  };

  const handleConfirmAssignment = async () => {
    if (!selectedTelecallerId || modalTargetLeads.length === 0) return;
    setIsSubmitting(true);
    try {
      await onAssignLeads(modalTargetLeads, selectedTelecallerId, assignNotes);
      setAssignModalOpen(false);
      setSelectedLeadIds((prev) => prev.filter((id) => !modalTargetLeads.includes(id)));
      if (inspectingLead && modalTargetLeads.includes(inspectingLead.id)) {
        const targetStaff = telecallers.find((t) => t.id === selectedTelecallerId);
        setInspectingLead({
          ...inspectingLead,
          assignedTo: selectedTelecallerId,
          assignedToName: targetStaff?.name || 'Assigned Telecaller',
          isMyTeam: true
        });
      }
    } catch (err) {
      console.error('Assignment error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStepBadgeInfo = (stepNum: number) => {
    switch (stepNum) {
      case 1:
      case 2:
        return {
          title: 'Step 1-2: Registration',
          color: 'bg-rose-50 text-rose-700 border-rose-200',
          icon: Mail
        };
      case 3:
        return {
          title: 'Step 3: PAN Verification',
          color: 'bg-orange-50 text-orange-700 border-orange-200',
          icon: FileText
        };
      case 4:
        return {
          title: 'Step 4: Aadhaar DigiLocker',
          color: 'bg-amber-50 text-amber-800 border-amber-300',
          icon: ShieldAlert
        };
      case 5:
        return {
          title: 'Step 5: Personal Details',
          color: 'bg-blue-50 text-blue-700 border-blue-200',
          icon: UserCheck
        };
      case 6:
        return {
          title: 'Step 6: Employment & Salary',
          color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
          icon: Briefcase
        };
      case 7:
        return {
          title: 'Step 7: Bank Details',
          color: 'bg-purple-50 text-purple-700 border-purple-200',
          icon: Landmark
        };
      case 8:
        return {
          title: 'Step 8: References',
          color: 'bg-pink-50 text-pink-700 border-pink-200',
          icon: Phone
        };
      case 9:
        return {
          title: 'Step 9: Selfie KYC',
          color: 'bg-teal-50 text-teal-700 border-teal-200',
          icon: Camera
        };
      default:
        return {
          title: 'Step 10: Underwriting',
          color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          icon: CheckCircle2
        };
    }
  };

  const totalPendingDisplay = summary?.totalPending ?? totalCount;
  const unassignedCountDisplay = summary?.unassignedCount ?? leads.filter((l) => !l.assignedTo).length;
  const assignedCountDisplay = summary?.assignedCount ?? leads.filter((l) => Boolean(l.assignedTo)).length;

  return (
    <div className="space-y-6 pb-24">
      {/* 1. Header Banner & High-Level KPIs */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="absolute right-0 top-0 bottom-0 w-96 bg-radial-gradient from-indigo-500/10 via-transparent to-transparent pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Assisted Onboarding Intake Desk</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white font-display">
              Onboarding Incomplete Leads
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Real-time monitoring of applicants who abandoned or paused during application registration. Inspect exact bottleneck steps and allocate to your respective team telecallers for telephone onboarding assistance.
            </p>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-xl p-3.5 text-center sm:text-left">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Total Incomplete
              </span>
              <span className="text-2xl font-black text-amber-300 font-display">
                {totalPendingDisplay}
              </span>
            </div>

            <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-xl p-3.5 text-center sm:text-left">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Unassigned Queue
              </span>
              <span className="text-2xl font-black text-rose-400 font-display">
                {unassignedCountDisplay}
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-white/5 backdrop-blur-md border border-white/10 rounded-xl p-3.5 text-center sm:text-left">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Assigned Telecallers
              </span>
              <span className="text-2xl font-black text-emerald-400 font-display">
                {assignedCountDisplay}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Step Funnel Quick Filter Pills */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600" />
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Filter by Drop-off Step
            </h2>
          </div>
          {filterParams.step && filterParams.step !== 'ALL' && (
            <button
              onClick={() => onFilterChange({ ...filterParams, step: undefined })}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition cursor-pointer"
            >
              Clear Step Filter
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
          <button
            onClick={() => onFilterChange({ ...filterParams, step: undefined })}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
              !filterParams.step || filterParams.step === 'ALL'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Pending ({totalPendingDisplay})
          </button>

          {[
            { step: '3', label: 'Step 3: PAN Card', count: summary?.stepCounts.step3 ?? 0 },
            { step: '4', label: 'Step 4: Aadhaar eKYC', count: summary?.stepCounts.step4 ?? 0 },
            { step: '5', label: 'Step 5: Personal Profile', count: summary?.stepCounts.step5 ?? 0 },
            { step: '6', label: 'Step 6: Employment & Salary', count: summary?.stepCounts.step6 ?? 0 },
            { step: '7', label: 'Step 7: Bank Details', count: summary?.stepCounts.step7 ?? 0 },
            { step: '8', label: 'Step 8: Emergency References', count: summary?.stepCounts.step8 ?? 0 },
            { step: '9', label: 'Step 9: Selfie KYC', count: summary?.stepCounts.step9 ?? 0 }
          ].map((item) => {
            const isSelected = filterParams.step === item.step;
            return (
              <button
                key={item.step}
                onClick={() =>
                  onFilterChange({
                    ...filterParams,
                    step: isSelected ? undefined : item.step
                  })
                }
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 transition cursor-pointer border ${
                  isSelected
                    ? 'bg-indigo-900 text-white border-indigo-900 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200/90 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                    isSelected ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Date Range Preset Bar */}
      {onDateRangeChange && dateRange && (
        <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-xs">
          <PeriodFilterBar value={dateRange} onChange={onDateRangeChange} />
        </div>
      )}

      {/* 3. Filter Toolbar & Search */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Lead Number, Applicant Name, Mobile, PAN..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition"
          />
          {searchInput && (
            <button
              onClick={() => setSearchInput('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status & Telecaller Filters */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Assignment Status Filter */}
          <select
            value={filterParams.assignedStatus || 'ALL'}
            onChange={(e) =>
              onFilterChange({
                ...filterParams,
                assignedStatus: e.target.value as any
              })
            }
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 cursor-pointer"
          >
            <option value="ALL">All Allocations</option>
            <option value="UNASSIGNED">Unassigned Only ({unassignedCountDisplay})</option>
            <option value="ASSIGNED">Assigned Only ({assignedCountDisplay})</option>
          </select>

          {/* Respective TL Telecaller Filter */}
          <select
            value={filterParams.telecallerId || 'ALL'}
            onChange={(e) =>
              onFilterChange({
                ...filterParams,
                telecallerId: e.target.value
              })
            }
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 cursor-pointer"
          >
            <option value="ALL">All Team Telecallers</option>
            <option value="unassigned">Unassigned</option>
            {(internalStaff.length > 0 ? internalStaff : telecallers).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.totalAssigned} assigned)
              </option>
            ))}
          </select>

          {/* Refresh Button */}
          {onRefresh && (
            <button
              onClick={onRefresh}
              title="Refresh leads list"
              disabled={isLoading}
              className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* 4. Leads Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={leads.length > 0 && selectedLeadIds.length === leads.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">Borrower & Application</th>
                <th className="py-3 px-4">Loan Request & Salary</th>
                <th className="py-3 px-4 min-w-[260px]">Onboarding Stage & Pending Data</th>
                <th className="py-3 px-4">Assigned Telecaller</th>
                <th className="py-3 px-4">Registered Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && leads.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
                      <span>Loading onboarding incomplete leads...</span>
                    </div>
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                      <span className="text-sm font-bold text-slate-700">
                        No Incomplete Onboarding Leads Found
                      </span>
                      <span className="text-xs text-slate-500">
                        All applicants in this scope have completed registration or match current filters.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                leads.map((lead) => {
                  const isChecked = selectedLeadIds.includes(lead.id);
                  const stepBadge = getStepBadgeInfo(lead.onboarding.currentStep);
                  const StepIcon = stepBadge.icon;

                  return (
                    <tr
                      key={lead.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isChecked ? 'bg-indigo-50/40' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleLead(lead.id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </td>

                      {/* Borrower & Contact */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              onClick={() => setComprehensiveLeadId(lead.id)}
                              className="font-black text-slate-900 font-display hover:text-teal-700 hover:underline cursor-pointer"
                              title="Click to view full lead details"
                            >
                              {lead.customerName}
                            </span>
                            <span
                              onClick={() => setComprehensiveLeadId(lead.id)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:border-teal-400 hover:text-teal-800 cursor-pointer transition-colors"
                              title="Click to view full lead details"
                            >
                              {lead.leadNumber}
                            </span>
                            <button
                              onClick={() => setComprehensiveLeadId(lead.id)}
                              title="Click to view full lead details"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3 h-3 text-teal-600" />
                              <span>View Lead</span>
                            </button>
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                            <span className="flex items-center gap-1 font-medium text-slate-600">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {lead.mobile}
                            </span>
                            {lead.panNumber && (
                              <span className="font-mono text-slate-600">
                                PAN: {lead.panNumber}
                              </span>
                            )}
                          </div>
                          {lead.email && lead.email !== '—' && (
                            <span className="text-[10px] text-slate-400 truncate max-w-[200px] mt-0.5">
                              {lead.email}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Requested Amount & Income */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-800">
                            ₹{lead.requestedAmount > 0 ? lead.requestedAmount.toLocaleString('en-IN') : '—'}
                          </span>
                          <span className="text-[11px] text-slate-500 mt-0.5">
                            Salary: {lead.monthlyIncome > 0 ? `₹${lead.monthlyIncome.toLocaleString('en-IN')}` : 'Not filled'}
                          </span>
                        </div>
                      </td>

                      {/* Drop-off Step & Progress */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${stepBadge.color}`}
                            >
                              <StepIcon className="w-3.5 h-3.5" />
                              <span>{lead.onboarding.currentStepName}</span>
                            </span>
                            <span className="text-[11px] font-black text-indigo-700">
                              {lead.onboarding.completionPercentage}% Done
                            </span>
                          </div>

                          {/* Progress Track */}
                          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-indigo-600 h-full rounded-full transition-all duration-300"
                              style={{ width: `${lead.onboarding.completionPercentage}%` }}
                            />
                          </div>

                          {/* Missing Fields Chips */}
                          <div className="flex items-center gap-1 flex-wrap pt-0.5">
                            <span className="text-[10px] font-bold text-slate-400">Missing:</span>
                            {lead.onboarding.pendingFields.slice(0, 3).map((f, i) => (
                              <span
                                key={i}
                                className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                              >
                                {f}
                              </span>
                            ))}
                            {lead.onboarding.pendingFields.length > 3 && (
                              <span className="text-[10px] text-slate-400 font-semibold">
                                +{lead.onboarding.pendingFields.length - 3} more
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Assigned Telecaller */}
                      <td className="py-3.5 px-4">
                        {lead.assignedTo ? (
                          <div className="flex flex-col">
                            <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                              {lead.assignedToName}
                            </span>
                            {lead.isMyTeam && (
                              <span className="text-[10px] font-extrabold text-teal-700">
                                My Team Telecaller
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <UserX className="w-3 h-3" />
                            Unallocated
                          </span>
                        )}
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                        <div>{format(new Date(lead.createdAt), 'dd MMM yyyy')}</div>
                        <div className="text-[10px] text-slate-400">{format(new Date(lead.createdAt), 'hh:mm a')}</div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setComprehensiveLeadId(lead.id)}
                            title="Inspect Full Lead Details (Tab by Tab)"
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-teal-50 text-teal-800 hover:bg-teal-100 hover:text-teal-950 border border-teal-200 transition cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lead View</span>
                          </button>

                          <button
                            onClick={() => openAssignModalForSingle(lead.id)}
                            title="Assign to Telecaller"
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-900 border border-indigo-200 transition cursor-pointer flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Assign</span>
                          </button>

                          <button
                            onClick={() => setInspectingLead(lead)}
                            title="Inspect Onboarding Details"
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer flex items-center gap-1"
                          >
                            <Info className="w-3.5 h-3.5" />
                            <span>Steps</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="px-4 py-3 border-t border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-slate-500 font-medium">
            Showing <span className="font-bold text-slate-800">{leads.length}</span> of{' '}
            <span className="font-bold text-slate-800">{totalCount}</span> incomplete leads
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-700 px-2">
              Page {page} of {totalPages || 1}
            </span>
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 5. Sticky Bottom Bulk Action Bar */}
      {selectedLeadIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 bg-slate-900 text-white px-6 py-3.5 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse" />
            <span className="text-sm font-bold">
              {selectedLeadIds.length} lead{selectedLeadIds.length > 1 ? 's' : ''} selected
            </span>
          </div>

          <div className="h-4 w-px bg-slate-700" />

          <button
            onClick={openAssignModalForBulk}
            className="px-4 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Assign Selected to Telecaller</span>
          </button>

          <button
            onClick={() => setSelectedLeadIds([])}
            className="text-xs text-slate-400 hover:text-white transition cursor-pointer"
          >
            Deselect All
          </button>
        </div>
      )}

      {/* 6. Assignment Modal (Only Telecallers of this TL) */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 font-display">
                    Assign Onboarding Leads
                  </h3>
                  <p className="text-xs text-slate-500">
                    Allocating {modalTargetLeads.length} lead{modalTargetLeads.length > 1 ? 's' : ''} to your team telecaller
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAssignModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            {(() => {
              const staffSource = internalStaff.length > 0 ? internalStaff : telecallers;
              const isStaffOnline = (t: any) =>
                Boolean(t.isOnline || t.activeNow || t.liveStatus === 'ONLINE' || (t as any).live_status === 'ONLINE');
              const isStaffIdle = (t: any) =>
                Boolean(t.liveStatus === 'IDLE' || (t as any).live_status === 'IDLE');

              const onlineCount = staffSource.filter(isStaffOnline).length;

              // Prioritize online staff first, then idle, then offline
              const sortedStaff = [...staffSource].sort((a, b) => {
                const aVal = isStaffOnline(a) ? 2 : isStaffIdle(a) ? 1 : 0;
                const bVal = isStaffOnline(b) ? 2 : isStaffIdle(b) ? 1 : 0;
                if (bVal !== aVal) return bVal - aVal;
                return a.name.localeCompare(b.name);
              });

              const filteredTelecallers = sortedStaff.filter((t) => {
                if (!modalSearch.trim()) return true;
                const q = modalSearch.toLowerCase();
                return (
                  t.name.toLowerCase().includes(q) ||
                  (t.email && t.email.toLowerCase().includes(q)) ||
                  (t.phone && t.phone.toLowerCase().includes(q))
                );
              });

              return (
                <div className="p-6 space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                        Select Team Telecaller <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={fetchFreshStaff}
                          disabled={isRefreshingStaff}
                          className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          title="Refresh active staff list"
                        >
                          <RefreshCw className={`w-3 h-3 ${isRefreshingStaff ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          {onlineCount} Online / {staffSource.length} Total
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 mb-2.5">
                      Assign onboarding leads to your team telecallers (active online telecallers are prioritized at top):
                    </p>

                    {staffSource.length === 0 ? (
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium space-y-2">
                        <div className="font-bold flex items-center justify-between text-amber-900">
                          <div className="flex items-center gap-1.5">
                            <UserX className="w-4 h-4 text-amber-600" />
                            No Telecallers Mapped to Team
                          </div>
                          <button
                            type="button"
                            onClick={fetchFreshStaff}
                            disabled={isRefreshingStaff}
                            className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isRefreshingStaff ? 'animate-spin' : ''}`} />
                            Refresh Team List
                          </button>
                        </div>
                        <p className="text-[11px] text-amber-700">
                          No telecallers are currently mapped to your team. Please click Refresh or check your team hierarchy.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {/* Quick filter input */}
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Search telecaller by name, email or phone..."
                            value={modalSearch}
                            onChange={(e) => setModalSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>

                        <div className="max-h-56 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2 bg-slate-50/50">
                          {filteredTelecallers.length === 0 ? (
                            <div className="p-3 text-center text-xs text-slate-400">
                              No telecaller matches "{modalSearch}"
                            </div>
                          ) : (
                            filteredTelecallers.map((t) => {
                              const isSelected = selectedTelecallerId === t.id;
                              const isOnline = isStaffOnline(t);
                              const isIdle = isStaffIdle(t);
                              return (
                                <div
                                  key={t.id}
                                  onClick={() => setSelectedTelecallerId(t.id)}
                                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                                    isSelected
                                      ? 'bg-indigo-50 border-indigo-500 shadow-xs'
                                      : 'bg-white border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div
                                      className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                        isSelected
                                          ? 'border-indigo-600 bg-indigo-600 text-white'
                                          : 'border-slate-300 bg-white'
                                      }`}
                                    >
                                      {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                    </div>
                                    <div>
                                      <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                                        <span>{t.name}</span>
                                        {isOnline ? (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            Online
                                          </span>
                                        ) : isIdle ? (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                                            Idle
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                            Offline
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500">{t.email}</div>
                                    </div>
                                  </div>

                                  <div className="text-right">
                                    <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-black bg-slate-100 text-slate-700">
                                      {t.totalAssigned} Assigned
                                    </span>
                                    <div className="text-[10px] text-amber-600 font-semibold mt-0.5">
                                      {t.pendingCount} Pending
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Assignment Notes */}
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-1.5">
                      Caller Notes / Telephony Instructions (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Call borrower to help verify Aadhaar DigiLocker and upload selfie..."
                      value={assignNotes}
                      onChange={(e) => setAssignNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                    />
                  </div>
                </div>
              );
            })()}

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedTelecallerId || isSubmitting}
                onClick={handleConfirmAssignment}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Allocating...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Confirm Allocation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Detailed Onboarding Inspection Drawer / Modal */}
      {inspectingLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-slate-900 font-display">
                    {inspectingLead.customerName}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {inspectingLead.leadNumber}
                  </span>
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                  <span>Phone: {inspectingLead.mobile}</span>
                  <span>•</span>
                  <span>PAN: {inspectingLead.panNumber || '—'}</span>
                  <span>•</span>
                  <span>Req: ₹{inspectingLead.requestedAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>
              <button
                onClick={() => setInspectingLead(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body: All 9 Steps Detailed Breakdown */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Progress Summary Card */}
              <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider block">
                    Current Bottleneck Step
                  </span>
                  <h4 className="text-base font-black text-indigo-950 mt-0.5">
                    {inspectingLead.onboarding.currentStepName}
                  </h4>
                  <p className="text-xs text-indigo-700 mt-1">
                    {inspectingLead.onboarding.completedStepsCount} of {inspectingLead.onboarding.totalSteps} steps completed.
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-3xl font-black text-indigo-700 font-display">
                    {inspectingLead.onboarding.completionPercentage}%
                  </span>
                </div>
              </div>

              {/* Step By Step Checklist */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-3">
                  Comprehensive 9-Step Onboarding Status
                </h4>

                <div className="space-y-2.5">
                  {inspectingLead.onboarding.steps.map((st) => (
                    <div
                      key={st.step}
                      className={`p-3.5 rounded-xl border flex items-start gap-3 transition ${
                        st.completed
                          ? 'bg-emerald-50/40 border-emerald-200/80 text-emerald-900'
                          : st.step === inspectingLead.onboarding.currentStep
                          ? 'bg-amber-50/60 border-amber-300 text-amber-950 shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <div className="shrink-0 mt-0.5">
                        {st.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : st.step === inspectingLead.onboarding.currentStep ? (
                          <AlertTriangle className="w-5 h-5 text-amber-600" />
                        ) : (
                          <XCircle className="w-5 h-5 text-slate-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-xs">
                            Step {st.step}: {st.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              st.completed
                                ? 'bg-emerald-100 text-emerald-800'
                                : st.step === inspectingLead.onboarding.currentStep
                                ? 'bg-amber-200 text-amber-900'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {st.completed ? 'Completed' : st.step === inspectingLead.onboarding.currentStep ? 'Current Drop-off' : 'Pending'}
                          </span>
                        </div>

                        {!st.completed && st.missing.length > 0 && (
                          <div className="mt-2 text-xs">
                            <span className="font-bold text-[11px] text-rose-700 block mb-1">
                              Missing Data to Collect:
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {st.missing.map((item, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-rose-200 text-rose-700"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Uploaded Documents */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                  Uploaded Customer Documents ({inspectingLead.onboarding.uploadedDocuments?.length || 0})
                </h4>
                {inspectingLead.onboarding.uploadedDocuments &&
                inspectingLead.onboarding.uploadedDocuments.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {inspectingLead.onboarding.uploadedDocuments.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="truncate">
                          <div className="font-bold text-slate-800 truncate">{doc.doc_type}</div>
                          <div className="text-[10px] text-slate-400 truncate">{doc.file_name}</div>
                        </div>
                        {doc.file_path && (
                          <a
                            href={doc.file_path.startsWith('http') ? doc.file_path : `${API_BASE}${doc.file_path.startsWith('/') ? '' : '/'}${doc.file_path}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded text-indigo-600 hover:bg-indigo-50 shrink-0"
                            title="View Document"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No physical documents uploaded yet.</p>
                )}
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="text-xs text-slate-500">
                Assigned to:{' '}
                <span className="font-bold text-slate-800">
                  {inspectingLead.assignedToName}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAssignModalForSingle(inspectingLead.id)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Assign Telecaller</span>
                </button>
                <button
                  onClick={() => setInspectingLead(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Full Comprehensive 8-Tab Lead Detail Modal */}
      {comprehensiveLeadId && (
        <LeadDetailModal
          leadId={comprehensiveLeadId}
          onClose={() => setComprehensiveLeadId(null)}
          onReassigned={() => {
            if (onRefresh) onRefresh();
            setComprehensiveLeadId(null);
          }}
        />
      )}
    </div>
  );
};
export default OnboardingPendingPage;
