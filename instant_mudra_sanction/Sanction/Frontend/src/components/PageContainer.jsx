import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Filter, Users, Building2, Clock, ArrowUpDown, X } from 'lucide-react';
import StatsCards from './StatsCards';
import Charts from './Charts';
import UniversalSearchBar from './UniversalSearchBar';
import LeadsTable from './LeadsTable';
import EmptyState from './EmptyState';
import Pagination from './Pagination';
import { useLeads } from '../context/LeadsContext';
import { fetchSanctionOfficers, fetchBranches } from '../services/api';

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'hold', label: 'Hold' },
  { value: 'approved', label: 'Approved' },
  { value: 'active_loans', label: 'Active Loans' },
  { value: 'closed_loans', label: 'Closed Loans' },
  { value: 'disbursed', label: 'Disbursed' },
  { value: 'rejected', label: 'Rejected' }
];

const timeFilterOptions = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today (IST)' },
  { value: '24h', label: 'Last 24 Hours' },
  { value: '48h', label: 'Last 48 Hours' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'custom', label: 'Custom Date Range' }
];

const istDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

function getLeadTimestampMs(lead) {
  const raw = lead?.sanction_received_at || lead?.sanctionReceivedAt || lead?.sanction_assigned_at || lead?.created_at;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export default function PageContainer({
  title,
  subtitle = "Real-time sanction underwriting pipeline & portfolio risk assessment",
  metrics,
  tableTitle,
  leads = [],
  hasCharts = false,
  showTable = true,
  onReview,
  currentTab
}) {
  const leadsContext = useLeads();
  const loading = leadsContext?.loading ?? false;
  const isHeadUser = Boolean(leadsContext?.isSanctionHead);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [staffFilter, setStaffFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [sortOrder, setSortOrder] = useState('latest');
  const [sanctionOfficers, setSanctionOfficers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!showTable) return;
    let active = true;
    fetchBranches()
      .then((list) => {
        if (active && Array.isArray(list)) setBranches(list);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [showTable]);

  useEffect(() => {
    if (!isHeadUser || !showTable) return;
    let active = true;
    fetchSanctionOfficers()
      .then((list) => {
        if (active && Array.isArray(list)) setSanctionOfficers(list);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isHeadUser, showTable]);

  const branchOptions = useMemo(() => {
    const byName = new Map();
    for (const b of branches) {
      const name = String(b?.name || '').trim();
      if (!name) continue;
      byName.set(name.toLowerCase(), { id: b.id != null ? String(b.id) : null, name });
    }
    for (const l of leads) {
      const name = String(l?.branch_name || l?.lead_branch_name || (l?.branch && l.branch !== 'N/A' ? l.branch : '')).trim();
      if (!name) continue;
      if (!byName.has(name.toLowerCase())) {
        byName.set(name.toLowerCase(), { id: l.branch_id != null ? String(l.branch_id) : null, name });
      }
    }
    return Array.from(byName.values());
  }, [branches, leads]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsStatusDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredLeads = useMemo(() => {
    let list = [...leads];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((lead) =>
        [
          lead.name,
          lead.id,
          lead.leadId,
          lead.mobile,
          lead.email,
          lead.city,
          lead.state,
          lead.status,
          lead.stage,
          lead.sanction_assigned_to_name,
          lead.sanction_worked_by_name,
          lead.sanction_officer_name,
          lead.branch_name,
          lead.lead_branch_name,
          lead.rejected_by,
          lead.rejectedBy,
          lead.rejected_by_role,
          lead.rejection_remarks,
          lead.rejectionRemarks,
          lead.rejection_reasons
        ].some((val) => String(val || '').toLowerCase().includes(q))
      );
    }

    // Branch filter
    if (branchFilter !== 'all') {
      const targetBranch = branchOptions.find((b) => String(b.id || b.name) === String(branchFilter) || b.name.toLowerCase() === String(branchFilter).toLowerCase());
      const targetId = targetBranch?.id ? String(targetBranch.id) : null;
      const targetNameLower = String(targetBranch?.name || branchFilter).trim().toLowerCase();
      list = list.filter((lead) => {
        if (targetId && lead.branch_id != null && String(lead.branch_id) === targetId) return true;
        const candidates = [lead.branch_name, lead.lead_branch_name, lead.branch, lead.rm_branch, lead.credit_branch, lead.sanction_branch];
        return candidates.some((c) => {
          const val = String(c || '').trim().toLowerCase();
          return val && val !== 'n/a' && val === targetNameLower;
        });
      });
    }

    // Time filter (IST aware, prioritizes Sanction arrival time then created_at)
    if (timeFilter !== 'all') {
      const nowMs = Date.now();
      const todayKey = istDateKeyFormatter.format(new Date(nowMs));
      list = list.filter((lead) => {
        const ts = getLeadTimestampMs(lead);
        if (!ts) return false;
        if (timeFilter === 'today') {
          return istDateKeyFormatter.format(new Date(ts)) === todayKey;
        }
        if (timeFilter === '24h') return nowMs - ts <= 24 * 60 * 60 * 1000;
        if (timeFilter === '48h') return nowMs - ts <= 48 * 60 * 60 * 1000;
        if (timeFilter === '7d') return nowMs - ts <= 7 * 24 * 60 * 60 * 1000;
        if (timeFilter === '30d') return nowMs - ts <= 30 * 24 * 60 * 60 * 1000;
        if (timeFilter === 'custom') {
          const dayKey = istDateKeyFormatter.format(new Date(ts));
          if (customStartDate && dayKey < customStartDate) return false;
          if (customEndDate && dayKey > customEndDate) return false;
          return true;
        }
        return true;
      });
    }

    // Sanction Staff filter (Sanction Head only)
    if (isHeadUser && staffFilter !== 'all') {
      if (staffFilter === 'unassigned') {
        list = list.filter((lead) => !lead.sanction_assigned_to && !lead.sanction_manager_id);
      } else {
        const targetStaff = sanctionOfficers.find((o) => String(o.id) === String(staffFilter));
        const targetName = String(targetStaff?.name || '').trim().toLowerCase();
        list = list.filter((lead) => {
          const aId = String(lead.sanction_assigned_to || lead.sanction_manager_id || '');
          const wId = String(lead.sanction_worked_by || '');
          if (aId === String(staffFilter) || wId === String(staffFilter)) return true;
          if (targetName) {
            const n1 = String(lead.sanction_assigned_to_name || '').trim().toLowerCase();
            const n2 = String(lead.sanction_worked_by_name || lead.sanctionWorkedBy || '').trim().toLowerCase();
            const n3 = String(lead.sanction_officer_name || '').trim().toLowerCase();
            return n1 === targetName || n2 === targetName || n3 === targetName;
          }
          return false;
        });
      }
    }

    // Status dropdown filter
    if (statusFilter !== 'all') {
      list = list.filter((lead) => {
        const s = (lead.status || '').toLowerCase();
        const stage = (lead.stage || '').toLowerCase();

        if (statusFilter === 'pending') {
          return s === 'pending';
        }
        if (statusFilter === 'hold') {
          return s.includes('hold') || stage.includes('hold');
        }
        if (statusFilter === 'approved') {
          return s === 'approved' || s === 'sent to account';
        }
        if (statusFilter === 'active_loans') {
          return s === 'disbursed' || s === 'active';
        }
        if (statusFilter === 'closed_loans') {
          return s === 'closed';
        }
        if (statusFilter === 'disbursed') {
          return s === 'disbursed';
        }
        if (statusFilter === 'rejected') {
          return s.includes('reject') || stage.includes('reject') || String(lead.credit_status || '').toLowerCase().includes('reject');
        }
        return true;
      });
    }

    // Sort by latest or oldest arrival time
    list.sort((a, b) => {
      const ta = getLeadTimestampMs(a);
      const tb = getLeadTimestampMs(b);
      if (ta !== tb) {
        return sortOrder === 'oldest' ? ta - tb : tb - ta;
      }
      const ia = Number(a?.leadDbId || 0);
      const ib = Number(b?.leadDbId || 0);
      return sortOrder === 'oldest' ? ia - ib : ib - ia;
    });

    return list;
  }, [leads, searchQuery, statusFilter, staffFilter, branchFilter, branchOptions, timeFilter, customStartDate, customEndDate, sortOrder, isHeadUser, sanctionOfficers]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter !== 'all' || staffFilter !== 'all' || branchFilter !== 'all' || timeFilter !== 'all' || sortOrder !== 'latest'
  );

  const resetAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setStaffFilter('all');
    setBranchFilter('all');
    setTimeFilter('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setSortOrder('latest');
  };

  const totalItems = filteredLeads.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, staffFilter, branchFilter, timeFilter, customStartDate, customEndDate, sortOrder, pageSize, currentTab]);

  const paginatedLeads = useMemo(() => {
    const startIdx = (safeCurrentPage - 1) * pageSize;
    return filteredLeads.slice(startIdx, startIdx + pageSize);
  }, [filteredLeads, safeCurrentPage, pageSize]);

  const currentStatusLabel = statusOptions.find((o) => o.value === statusFilter)?.label || 'All Statuses';

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top Header: Title, Subtitle & Universal Search */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-black text-slate-900 tracking-tight">
            {title}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="w-full lg:w-auto flex-shrink-0">
          <UniversalSearchBar />
        </div>
      </div>

      {/* Dedicated Table Filter Toolbar (Clean wrapping, zero horizontal clipping) */}
      {showTable && (
        <div className="mb-5 bg-white border border-slate-200/80 rounded-2xl p-2.5 shadow-2xs flex flex-wrap items-center gap-2">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[200px] sm:max-w-[260px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search table leads..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50/70 border border-slate-200/90 rounded-full text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0d9488]"
            />
          </div>

          {/* Status Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-teal-600/70 hover:border-teal-600 rounded-full text-xs font-bold text-slate-800 shadow-2xs cursor-pointer transition-all whitespace-nowrap"
            >
              <Filter size={13} className="text-slate-500" />
              <span>{currentStatusLabel}</span>
            </button>

            {isStatusDropdownOpen && (
              <div className="absolute left-0 mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                {statusOptions.map((opt) => {
                  const isSelected = statusFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setStatusFilter(opt.value);
                        setIsStatusDropdownOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-[#1d4ed8] text-white font-bold'
                          : 'text-slate-800 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Branch Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 rounded-full shadow-2xs">
            <Building2 size={13} className="text-teal-700 shrink-0" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by Branch"
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="all">All Branches</option>
              {branchOptions.map((b) => (
                <option key={b.id || b.name} value={b.id || b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Time Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 rounded-full shadow-2xs">
            <Clock size={13} className="text-teal-700 shrink-0" />
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              aria-label="Filter by Time"
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              {timeFilterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Date Range Pickers */}
          {timeFilter === 'custom' && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-teal-300 rounded-full shadow-2xs">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                aria-label="Start Date"
                className="bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none cursor-pointer"
              />
              <span className="text-[10px] font-bold text-slate-400">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                aria-label="End Date"
                className="bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none cursor-pointer"
              />
            </div>
          )}

          {/* Latest / Oldest Sort Toggle */}
          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'latest' ? 'oldest' : 'latest'))}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 hover:border-teal-600 rounded-full text-xs font-bold text-slate-800 shadow-2xs cursor-pointer transition-all whitespace-nowrap"
            title="Toggle Latest vs Oldest order"
          >
            <ArrowUpDown size={13} className="text-teal-700" />
            <span>{sortOrder === 'latest' ? 'Latest First' : 'Oldest First'}</span>
          </button>

          {isHeadUser && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200/90 rounded-full shadow-2xs">
              <Users size={13} className="text-teal-700 shrink-0" />
              <select
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                aria-label="Filter by Sanction Staff"
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="all">All Sanction Staff</option>
                <option value="unassigned">Unassigned Only</option>
                {sanctionOfficers.map((officer) => (
                  <option key={officer.id} value={String(officer.id)}>
                    {officer.name}{officer.isSanctionHead ? ' (Head)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-full text-[11px] font-bold text-rose-700 cursor-pointer transition-all whitespace-nowrap"
            >
              <X size={12} />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}

      {/* 9 Metric Cards */}
      <StatsCards metrics={metrics} loading={loading} />

      {/* Charts (Dashboard only) */}
      {hasCharts && <Charts />}

      {/* Section Table */}
      {showTable && (
        <div className="mt-6">
          <div className="mb-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">
              {tableTitle} ({loading ? '...' : totalItems})
            </h2>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden p-6 animate-pulse space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="h-4 bg-slate-200 rounded w-1/4"></div>
                <div className="h-4 bg-slate-200 rounded w-1/6"></div>
              </div>
              {[1, 2, 3, 4, 5].map((row) => (
                <div key={row} className="flex items-center justify-between py-3 border-b border-slate-50 last:border-0">
                  <div className="flex items-center gap-3 w-1/3">
                    <div className="w-8 h-8 rounded-full bg-slate-200"></div>
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 bg-slate-200 rounded w-3/4"></div>
                      <div className="h-2.5 bg-slate-100 rounded w-1/2"></div>
                    </div>
                  </div>
                  <div className="h-3 bg-slate-200 rounded w-1/6"></div>
                  <div className="h-3 bg-slate-200 rounded w-1/6"></div>
                  <div className="h-6 bg-slate-200 rounded-full w-20"></div>
                </div>
              ))}
            </div>
          ) : totalItems === 0 ? (
            <EmptyState />
          ) : (
            <>
              <LeadsTable
                leads={paginatedLeads}
                onReview={onReview}
                currentTab={currentTab}
                showSanctionStaff={isHeadUser}
              />
              <Pagination
                totalItems={totalItems}
                currentPage={safeCurrentPage}
                pageSize={pageSize}
                onPageChange={(p) => setCurrentPage(Math.min(Math.max(1, p), totalPages))}
                onPageSizeChange={(s) => {
                  setPageSize(s);
                  setCurrentPage(1);
                }}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
