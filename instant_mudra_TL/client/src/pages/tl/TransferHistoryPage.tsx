import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Download,
  X,
  Copy,
  Check,
  Eye,
  Bot,
  UserCheck,
  FileCheck,
  Share2,
  AlertTriangle,
  LogIn,
  LogOut,
  ShieldCheck,
  Users,
  Zap,
  Activity,
  Layers,
  Clock,
  History,
  FolderOpen
} from 'lucide-react';
import {
  ReassignmentAuditResponse,
  ReassignmentAuditItem,
  TelecallerTransferCardItem
} from '../../types/tl';
import { DateRange, PeriodFilterBar } from '../../components/tl/DateRangePicker';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';

interface TransferHistoryPageProps {
  auditData: ReassignmentAuditResponse | undefined;
  isLoading: boolean;
  dateRange?: DateRange;
  onDateRangeChange?: (range: DateRange) => void;
  page: number;
  onPageChange: (newPage: number) => void;
  limit?: number;
  onLimitChange?: (newLimit: number) => void;
  search: string;
  onSearchChange: (newSearch: string) => void;
  telecallerFilter: number | null;
  onTelecallerFilterChange: (telecallerId: number | null) => void;
  categoryFilter?: string;
  onCategoryFilterChange?: (newCategory: string) => void;
  onRefresh?: () => void;
  onInspectLead?: (leadRef: string | number) => void;
}

export const TransferHistoryPage: React.FC<TransferHistoryPageProps> = ({
  auditData,
  isLoading,
  dateRange,
  onDateRangeChange,
  page,
  onPageChange,
  limit = 20,
  search,
  onSearchChange,
  telecallerFilter,
  onTelecallerFilterChange,
  categoryFilter = 'ALL',
  onCategoryFilterChange,
  onRefresh,
  onInspectLead
}) => {
  const [searchInput, setSearchInput] = useState(search);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<ReassignmentAuditItem | null>(null);
  const [inspectingLeadModalId, setInspectingLeadModalId] = useState<string | number | null>(null);

  // Sync external search prop
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== search) {
        onSearchChange(searchInput);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, search, onSearchChange]);

  const logs = useMemo(() => auditData?.logs || [], [auditData?.logs]);
  const telecallerCards = useMemo(
    () => auditData?.telecallerCards || [],
    [auditData?.telecallerCards]
  );
  const pagination = useMemo(
    () => auditData?.pagination || { totalCount: 0, totalPages: 1, limit: 20, page: 1 },
    [auditData?.pagination]
  );
  const summary = useMemo(
    () =>
      auditData?.summary || {
        totalLogs: pagination.totalCount,
        logsToday: 0,
        logsYesterday: 0,
        transfersCount: 0,
        actionsCount: 0,
        docCount: 0,
        sessionCount: 0,
        inactivityCount: 0,
        totalFloorCaseload: 0,
        activeTelecallers: telecallerCards.length
      },
    [auditData?.summary, pagination.totalCount, telecallerCards.length]
  );

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const activeTelecaller = useMemo(() => {
    if (!telecallerFilter) return null;
    return telecallerCards.find((tc) => tc.id === telecallerFilter) || null;
  }, [telecallerFilter, telecallerCards]);

  // Export CSV
  const handleExportCsv = () => {
    if (!logs.length) return;
    const headers = [
      'Log ID',
      'Timestamp (IST)',
      'Telecaller',
      'Action',
      'Lead Reference',
      'Borrower Name',
      'Mobile',
      'Amount',
      'Details'
    ];
    const rows = logs.map((l) => [
      `"${l.id || ''}"`,
      `"${l.createdAt || l.assignedAt || ''}"`,
      `"${(l.targetOfficerName || l.targetTelecallerName || '').replace(/"/g, '""')}"`,
      `"${l.action || ''}"`,
      `"${l.leadId || ''}"`,
      `"${(l.customerName || '').replace(/"/g, '""')}"`,
      `"${l.customerMobile || ''}"`,
      l.loanAmount || '',
      `"${(l.reason || '').replace(/"/g, '""')}"`
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const suffix = activeTelecaller ? activeTelecaller.name.toLowerCase() : 'all_telecallers';
    link.setAttribute('download', `telecaller_logs_${suffix}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Format IST
  const formatIstTime = (isoString?: string) => {
    if (!isoString) return 'Just now';
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(date);
    } catch {
      return isoString;
    }
  };

  const getRelativeTime = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const diffSecs = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
      if (diffSecs < 60) return `${diffSecs}s ago`;
      const diffMins = Math.floor(diffSecs / 60);
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return `${Math.floor(diffHours / 24)}d ago`;
    } catch {
      return '';
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'TC';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getActionBadge = (action: string) => {
    const act = (action || '').toUpperCase();
    if (act.includes('AUTO_LEAD_DISTRIBUTED') || act.includes('ALLOCAT')) {
      return {
        label: 'Auto Distributed',
        classes: 'bg-sky-50 text-sky-700 border-sky-200',
        icon: <Bot className="w-3 h-3 text-sky-600" />
      };
    }
    if (act.includes('REASSIGN')) {
      return {
        label: 'TL Reassigned',
        classes: 'bg-amber-50 text-amber-700 border-amber-200',
        icon: <UserCheck className="w-3 h-3 text-amber-600" />
      };
    }
    if (act.includes('DOCUMENT')) {
      return {
        label: 'Doc Uploaded',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: <FileCheck className="w-3 h-3 text-emerald-600" />
      };
    }
    if (act.includes('SHARE LINK')) {
      return {
        label: 'Share Link',
        classes: 'bg-teal-50 text-teal-700 border-teal-200',
        icon: <Share2 className="w-3 h-3 text-teal-600" />
      };
    }
    if (act.includes('INACTIVITY') || act.includes('AUTO_LOGOUT')) {
      return {
        label: 'Inactivity Watchdog',
        classes: 'bg-rose-50 text-rose-700 border-rose-200',
        icon: <AlertTriangle className="w-3 h-3 text-rose-600" />
      };
    }
    if (act.includes('LOGIN')) {
      return {
        label: 'Desk Login',
        classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        icon: <LogIn className="w-3 h-3 text-indigo-600" />
      };
    }
    if (act.includes('LOGOUT')) {
      return {
        label: 'Desk Logout',
        classes: 'bg-slate-100 text-slate-700 border-slate-300',
        icon: <LogOut className="w-3 h-3 text-slate-600" />
      };
    }
    if (act.includes('UNDERWRITING') || act.includes('CREDIT_REVIEW')) {
      return {
        label: 'Credit Review',
        classes: 'bg-purple-50 text-purple-700 border-purple-200',
        icon: <ShieldCheck className="w-3 h-3 text-purple-600" />
      };
    }
    if (act.includes('REFERENCE')) {
      return {
        label: 'Reference Added',
        classes: 'bg-cyan-50 text-cyan-700 border-cyan-200',
        icon: <Users className="w-3 h-3 text-cyan-600" />
      };
    }
    if (act.includes('CREDIT') || act.includes('BUREAU')) {
      return {
        label: 'Credit Check',
        classes: 'bg-blue-50 text-blue-700 border-blue-200',
        icon: <Zap className="w-3 h-3 text-blue-600" />
      };
    }
    return {
      label: action,
      classes: 'bg-slate-50 text-slate-700 border-slate-200',
      icon: <Activity className="w-3 h-3 text-slate-500" />
    };
  };

  return (
    <div className="space-y-6 pb-20 animate-fade-in text-slate-800 font-sans">
      {/* 1. Header with Last Synced & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-extrabold text-slate-900 tracking-tight text-sm font-display">
            Operational &amp; Transfer History
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-500 font-mono text-xs">
            Live Database Synced
          </span>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-blue-600 shadow-2xs transition-colors hover:border-slate-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Data</span>
            </button>
          )}

          <button
            onClick={handleExportCsv}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs transition-colors hover:border-slate-300 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Unified Period Filter Bar (Standard App Design) */}
      {onDateRangeChange && dateRange && (
        <div className="px-1">
          <PeriodFilterBar value={dateRange} onChange={onDateRangeChange} />
        </div>
      )}

      {/* 3. Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Floor Logs */}
        <div
          onClick={() => {
            if (onCategoryFilterChange) onCategoryFilterChange('ALL');
            if (onTelecallerFilterChange) onTelecallerFilterChange(null);
          }}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between group cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase block font-display">
                Total Operational Logs
              </span>
              <span className="text-xs text-slate-500 font-medium mt-0.5 block">
                All-time recorded activity
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 tracking-tight font-display font-mono">
              {summary.totalLogs.toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
              Total Stream
            </span>
          </div>
        </div>

        {/* Card 2: Today's Actions */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between group">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase block font-display">
                Today's Operations
              </span>
              <span className="text-xs text-slate-500 font-medium mt-0.5 block">
                Live recorded in IST
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-700 tracking-tight font-display font-mono flex items-center gap-1.5">
              {summary.logsToday.toLocaleString()}
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block" />
            </span>
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
              Live Today
            </span>
          </div>
        </div>

        {/* Card 3: Yesterday's Actions */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between group">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase block font-display">
                Yesterday's Volume
              </span>
              <span className="text-xs text-slate-500 font-medium mt-0.5 block">
                Completed previous day
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-black text-indigo-900 tracking-tight font-display font-mono">
              {(summary.logsYesterday || 0).toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
              Previous Day
            </span>
          </div>
        </div>

        {/* Card 4: Lead Transfers */}
        <div
          onClick={() => {
            if (onCategoryFilterChange) onCategoryFilterChange('TRANSFERS');
          }}
          className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between group cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase block font-display">
                Lead Transfers
              </span>
              <span className="text-xs text-slate-500 font-medium mt-0.5 block">
                Workload reassignments
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 border border-sky-200/70 flex items-center justify-center group-hover:scale-105 transition-transform shadow-2xs">
              <Bot className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-black text-sky-900 tracking-tight font-display font-mono">
              {summary.transfersCount.toLocaleString()}
            </span>
            <span className="text-xs font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-100">
              Total Transfers
            </span>
          </div>
        </div>
      </div>

      {/* 4. Section Card Container: Filters, Table, Pagination */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        {/* Section Header: Title & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="font-extrabold text-slate-900 tracking-tight text-sm font-display">
              Operational Logs &amp; Audit Trail
            </span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              {pagination.totalCount.toLocaleString()} Records
            </span>
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search customer, mobile, ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium shadow-2xs"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  onSearchChange('');
                }}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Filter Controls: 2 sleek, well-aligned rows */}
        <div className="space-y-2.5 pt-1">
          {/* Row 1: Telecaller Filter */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 w-20">
              Telecaller:
            </span>

            <button
              onClick={() => onTelecallerFilterChange(null)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                telecallerFilter === null
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-semibold'
              }`}
            >
              All Floor ({summary.totalLogs.toLocaleString()})
            </button>

            {telecallerCards.map((tc) => {
              const isSelected = telecallerFilter === tc.id;
              return (
                <button
                  key={tc.id}
                  onClick={() => onTelecallerFilterChange(isSelected ? null : tc.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-semibold'
                  }`}
                >
                  <span>{tc.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    {tc.totalLogs.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Row 2: Category Filter */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 w-20">
              Activity:
            </span>

            <button
              onClick={() => onCategoryFilterChange && onCategoryFilterChange('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-semibold'
              }`}
            >
              All Operations ({summary.totalLogs.toLocaleString()})
            </button>

            <button
              onClick={() => onCategoryFilterChange && onCategoryFilterChange('TRANSFERS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                categoryFilter === 'TRANSFERS'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 font-semibold'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Transfers ({summary.transfersCount.toLocaleString()})
            </button>

            <button
              onClick={() => onCategoryFilterChange && onCategoryFilterChange('LEAD_ACTIONS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                categoryFilter === 'LEAD_ACTIONS'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 font-semibold'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-purple-500" />
              Case Updates ({summary.actionsCount.toLocaleString()})
            </button>

            <button
              onClick={() => onCategoryFilterChange && onCategoryFilterChange('DOCS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                categoryFilter === 'DOCS'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white hover:bg-teal-50 text-teal-700 border border-teal-200 font-semibold'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-teal-500" />
              Docs &amp; Links ({summary.docCount.toLocaleString()})
            </button>

            <button
              onClick={() => onCategoryFilterChange && onCategoryFilterChange('SESSION')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                categoryFilter === 'SESSION' || categoryFilter === 'INACTIVITY'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white hover:bg-amber-50 text-amber-700 border border-amber-200 font-semibold'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Inactivity ({summary.sessionCount.toLocaleString()})
            </button>
          </div>
        </div>

        {/* 5. Logs Table (Clean rounded border table matching YesterdayCohortPage) */}
        {logs.length === 0 && !isLoading ? (
          <div className="py-16 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
            <FolderOpen className="w-10 h-10 mx-auto text-slate-400 mb-2 opacity-60" />
            <div className="text-sm font-bold text-slate-700">No Operations Found</div>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              No activity logs matched the selected time range or telecaller desk filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-2xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3.5 px-4">Timestamp (IST)</th>
                  <th className="py-3.5 px-5">Telecaller Desk</th>
                  <th className="py-3.5 px-4">Action &amp; Event</th>
                  <th className="py-3.5 px-4">Lead Reference</th>
                  <th className="py-3.5 px-5">Customer Profile</th>
                  <th className="py-3.5 px-5">Operational Details</th>
                  <th className="py-3.5 px-4 text-center">Inspect</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-xs">
                {isLoading && logs.length === 0 ? (
                  Array.from({ length: 7 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-24" /></td>
                      <td className="py-3.5 px-5"><div className="h-4 bg-slate-200 rounded w-28" /></td>
                      <td className="py-3.5 px-4"><div className="h-5 bg-slate-200 rounded-full w-28" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 bg-slate-200 rounded w-24" /></td>
                      <td className="py-3.5 px-5"><div className="h-4 bg-slate-200 rounded w-32" /></td>
                      <td className="py-3.5 px-5"><div className="h-4 bg-slate-200 rounded w-48" /></td>
                      <td className="py-3.5 px-4 text-center"><div className="h-6 w-14 bg-slate-200 rounded mx-auto" /></td>
                    </tr>
                  ))
                ) : (
                  logs.map((log) => {
                    const badge = getActionBadge(log.action);
                    const officerName = log.targetOfficerName || log.targetTelecallerName || 'Floor Desk';
                    const leadRef = log.leadId || (log.leadPk ? `GP-LEAD-${log.leadPk}` : null);
                    const isCopied = copiedId === String(log.id);

                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-blue-50/30 transition-colors cursor-pointer"
                        onClick={() => setSelectedLog(log)}
                      >
                        {/* Timestamp */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono text-xs font-bold text-slate-800">
                            {formatIstTime(log.createdAt || log.assignedAt)}
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                            {getRelativeTime(log.createdAt || log.assignedAt)}
                          </div>
                        </td>

                        {/* Telecaller Desk */}
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-2xs font-display">
                              {getInitials(officerName)}
                            </div>
                            <div>
                              <div className="font-extrabold text-slate-900 text-xs">
                                {officerName}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {log.targetOfficerEmail || 'Desk Officer'}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Action Badge */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border leading-tight shadow-2xs whitespace-nowrap ${badge.classes}`}>
                            {badge.icon}
                            <span>{badge.label}</span>
                          </span>
                        </td>

                        {/* Lead Reference */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {leadRef ? (
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                  {leadRef}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCopy(String(leadRef), String(log.id));
                                  }}
                                  title="Copy Lead Number"
                                  className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                >
                                  {isCopied ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                UID: {log.userId || log.leadPk || '—'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-mono text-[11px]">Desk Session</span>
                          )}
                        </td>

                        {/* Customer Profile */}
                        <td className="py-3.5 px-5">
                          {log.customerName ? (
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-900 text-xs truncate max-w-[150px]">
                                  {log.customerName}
                                </span>
                                {(log.leadNumber || log.leadId || log.userId) && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const target = log.leadNumber || log.leadId || log.userId;
                                      if (onInspectLead) {
                                        onInspectLead(target);
                                      } else {
                                        setInspectingLeadModalId(target);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer transition-colors"
                                    title="View Complete Lead Profile"
                                  >
                                    <Eye className="w-2.5 h-2.5 text-teal-600" />
                                    <span>View Lead</span>
                                  </button>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                {log.customerMobile || 'No Phone'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </td>

                        {/* Operational Details */}
                        <td className="py-3.5 px-5 max-w-sm">
                          <div className="text-xs text-slate-700 font-medium line-clamp-2 leading-relaxed">
                            {log.reason || 'Operation logged successfully.'}
                          </div>
                          {log.loanAmount && (
                            <div className="mt-1 text-[11px] font-bold text-emerald-700 font-mono">
                              ₹{Number(log.loanAmount).toLocaleString()}
                            </div>
                          )}
                        </td>

                        {/* Inspect */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLog(log);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-700 font-semibold text-xs border border-slate-200 hover:border-blue-300 shadow-2xs flex items-center gap-1 mx-auto transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 6. Pagination Footer */}
        <div className="px-4 py-3 bg-slate-50 rounded-xl border border-slate-200/90 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            Showing <strong className="font-bold text-slate-900">{logs.length > 0 ? (page - 1) * limit + 1 : 0}</strong> to{' '}
            <strong className="font-bold text-slate-900">{Math.min(page * limit, pagination.totalCount)}</strong> of{' '}
            <strong className="font-bold text-slate-900">{pagination.totalCount.toLocaleString()}</strong> entries
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1 || isLoading}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 shadow-2xs transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <span className="px-3 py-1.5 font-mono font-bold text-xs bg-white border border-slate-200 rounded-xl text-slate-800 shadow-2xs">
              {page} / {pagination.totalPages || 1}
            </span>

            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= pagination.totalPages || isLoading}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 shadow-2xs transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 7. Forensic Deep Inspection Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wider font-display">
                  Record ID: {selectedLog.id}
                </span>
                <h3 className="text-base font-extrabold text-slate-900 mt-1 font-display">
                  {selectedLog.action}
                </h3>
                <div className="text-xs text-slate-500 font-mono mt-0.5">
                  {formatIstTime(selectedLog.createdAt || selectedLog.assignedAt)} ({getRelativeTime(selectedLog.createdAt || selectedLog.assignedAt)})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block font-display">
                    Telecaller Desk
                  </span>
                  <div className="font-extrabold text-slate-900 mt-0.5">
                    {selectedLog.targetOfficerName || selectedLog.targetTelecallerName || 'Floor Desk'}
                  </div>
                  {selectedLog.targetOfficerEmail && (
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {selectedLog.targetOfficerEmail}
                    </div>
                  )}
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block font-display">
                    Initiator / Role
                  </span>
                  <div className="font-extrabold text-slate-900 mt-0.5">
                    {selectedLog.assignedByName || selectedLog.reassignedBy || selectedLog.targetOfficerName || 'System'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {selectedLog.performedByRole || 'Telecaller'}
                  </div>
                </div>
              </div>

              {(selectedLog.leadId || selectedLog.leadPk) && (
                <div className="bg-blue-50/50 p-3.5 rounded-xl border border-blue-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-blue-900 font-mono">
                      {selectedLog.leadId || `GP-LEAD-${selectedLog.leadPk}`}
                    </span>
                    {onInspectLead && (
                      <button
                        type="button"
                        onClick={() => {
                          onInspectLead(selectedLog.leadId || selectedLog.leadPk!);
                          setSelectedLog(null);
                        }}
                        className="text-xs text-blue-700 hover:text-blue-900 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open Lead Dossier</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {selectedLog.customerName && (
                    <div className="text-slate-800 font-medium">Borrower: {selectedLog.customerName}</div>
                  )}
                  {selectedLog.customerMobile && (
                    <div className="text-slate-500 font-mono text-[11px]">Phone: {selectedLog.customerMobile}</div>
                  )}
                  {selectedLog.loanAmount && (
                    <div className="text-emerald-700 font-bold font-mono">
                      Amount: ₹{Number(selectedLog.loanAmount).toLocaleString()}
                    </div>
                  )}
                </div>
              )}

              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block font-display mb-1">
                  Operational Payload &amp; Remarks
                </span>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 font-mono text-slate-800 text-[11px] leading-relaxed break-words">
                  {selectedLog.reason || 'No additional details provided.'}
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Comprehensive Lead Detail Modal */}
      {inspectingLeadModalId && (
        <LeadDetailModal
          leadId={inspectingLeadModalId}
          onClose={() => setInspectingLeadModalId(null)}
        />
      )}
    </div>
  );
};
