import React, { useState, useEffect, useRef } from 'react';
import { Eye, Search, AlertCircle, RefreshCw, ArrowUpRight, Loader2, X } from 'lucide-react';
import api from '../services/api';

export default function ApplicationsQueue({ onViewApplication, activeTab = 'applications' }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [leads, setLeads] = useState([]);
  const [badges, setBadges] = useState({
    ingested: 0,
    cleared: 0,
    fraudFlags: 0,
    slaTat: '—',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const inFlightRef = useRef(false);
  const searchDebounceRef = useRef(null);

  const fetchLeads = async (searchParam = searchQuery) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const q = typeof searchParam === 'string' ? searchParam.trim() : '';
      const [leadsRes, sumRes] = await Promise.allSettled([
        api.get('/leads', {
          params: {
            tab: activeTab === 'applications' ? 'applications' : activeTab,
            search: q || undefined,
          },
        }),
        api.get('/dashboard/summary'),
      ]);

      if (leadsRes.status === 'fulfilled' && leadsRes.value?.data?.success) {
        setLeads(leadsRes.value.data.data || []);
      } else if (leadsRes.status === 'rejected') {
        const msg = leadsRes.reason?.response?.data?.message || 'Failed to load leads from database.';
        setError(msg);
      }

      if (sumRes.status === 'fulfilled' && sumRes.value?.data?.data?.topBadges) {
        setBadges(sumRes.value.data.data.topBadges);
      }
    } catch (err) {
      setError(err.message || 'Error fetching leads');
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  };

  // Fetch when active tab changes
  useEffect(() => {
    fetchLeads(searchQuery);
  }, [activeTab]);

  // Debounced backend search when user types in search bar
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      fetchLeads(searchQuery);
    }, 350);
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [searchQuery]);

  // Sync with global top navigation search bar
  useEffect(() => {
    const handleGlobalSearch = (e) => {
      if (typeof e.detail?.query === 'string') {
        setSearchQuery(e.detail.query);
      }
    };
    window.addEventListener('credit:global-search', handleGlobalSearch);
    return () => {
      window.removeEventListener('credit:global-search', handleGlobalSearch);
    };
  }, []);

  // Debounced real-time synchronization when any lead action (Hold, Sanction, Reject, etc.) is taken
  useEffect(() => {
    let timer = null;
    const handleLeadUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fetchLeads(searchQuery);
      }, 400);
    };
    window.addEventListener('credit:lead-updated', handleLeadUpdate);
    return () => {
      window.removeEventListener('credit:lead-updated', handleLeadUpdate);
      if (timer) clearTimeout(timer);
    };
  }, [activeTab, searchQuery]);

  const queueMeta = {
    applications: {
      title: 'All Applications Queue',
      desc: 'All loan applications assigned to this Credit Specialist across all stages',
    },
    only_leads: {
      title: 'Only Leads Queue (Fresh & Pending)',
      desc: 'Newly arrived leads from RM team and cases pending underwriting appraisal',
    },
    pending: {
      title: 'Pending / On Hold Applications Queue',
      desc: 'Applications placed on Hold pending customer documents, clarifications or verification',
    },
    approved: {
      title: 'Approved Applications Queue',
      desc: 'Underwritten applications cleared and forwarded to Sanction Desk',
    },
    disbursed: {
      title: 'Disbursed Loans Queue',
      desc: 'Applications successfully disbursed and active',
    },
    rejected: {
      title: 'Rejected / Cool-Off Applications Queue',
      desc: 'Applications rejected under policy cool-off or permanent blacklist',
    },
  };
  const currentMeta = queueMeta[activeTab] || {
    title: 'Applications Queue',
    desc: 'Credit Underwriting & Appraisal Queue',
  };

  // Client-side instant filter for instantaneous keystroke responsiveness
  const filteredApps = leads.filter((app) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    const idStr = String(app.id || '');
    const leadNum = String(app.lead_number || app.lead_id || '').toLowerCase();
    const name = String(app.name || app.pan_name || '').toLowerCase();
    const phone = String(app.mobile || app.phone || app.mobile_number || '').toLowerCase();
    const pan = String(app.pan_number || app.pan || '').toLowerCase();
    const city = String(app.city || '').toLowerCase();
    const loanAmt = String(app.requested_amount || app.approved_amount || app.amount || '').toLowerCase();
    return (
      leadNum.includes(q) ||
      idStr.includes(q) ||
      name.includes(q) ||
      phone.includes(q) ||
      pan.includes(q) ||
      city.includes(q) ||
      loanAmt.includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Title & Badges */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-black text-[#0B3B34] tracking-tight">
            {currentMeta.title}
          </h2>
          <p className="text-[12px] font-medium text-slate-500 mt-0.5">
            {currentMeta.desc}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-black px-3 py-1 rounded-xl shadow-2xs">
            {badges.ingested} Ingested
          </span>
          <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[11px] font-black px-3 py-1 rounded-xl shadow-2xs">
            {badges.cleared} Cleared
          </span>
          <span className="bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3] text-[11px] font-black px-3 py-1 rounded-xl shadow-2xs">
            {badges.fraudFlags} Fraud Flags
          </span>
          <span className="bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px] font-black px-3 py-1 rounded-xl shadow-2xs">
            {badges.slaTat} SLA TAT
          </span>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
        {/* Table Header: Title + Risk Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div>
              <h3 className="text-[16px] font-black text-slate-900 tracking-tight">
                {currentMeta.title} ({filteredApps.length})
              </h3>
              <p className="text-[12px] font-medium text-slate-500 mt-0.5">
                {currentMeta.desc}
              </p>
            </div>
            {loading && <Loader2 className="w-4 h-4 text-[#0D9488] animate-spin" />}
          </div>

          {/* Table Search Bar & Refresh */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchLeads(searchQuery)}
              disabled={loading}
              title="Refresh queue"
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <div className="relative flex items-center w-64 sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search phone, lead ID, name, PAN..."
                className="w-full pl-9 pr-8 py-2 text-xs font-semibold bg-slate-50/80 border border-slate-200/90 rounded-xl focus:bg-white focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 outline-none transition-all placeholder:text-slate-400 text-slate-800 shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Error notice if any */}
        {error && (
          <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/70 text-[10.5px] font-black text-slate-400 uppercase tracking-widest bg-slate-50/70">
                <th className="py-3.5 px-4 rounded-l-xl">LEAD ID</th>
                <th className="py-3.5 px-4">APPLICANT NAME</th>
                <th className="py-3.5 px-4">PAN</th>
                <th className="py-3.5 px-4">LOAN AMOUNT</th>
                <th className="py-3.5 px-4">RISK ASSESSMENT</th>
                <th className="py-3.5 px-4">STAGE / STATUS</th>
                <th className="py-3.5 px-4">CITY</th>
                <th className="py-3.5 px-4 text-center rounded-r-xl">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {loading && filteredApps.length === 0 ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-4 px-4"><div className="h-4 bg-slate-200/80 rounded-md w-20"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-slate-200/80 rounded-md w-32"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-slate-200/80 rounded-md w-24"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-slate-200/80 rounded-md w-20"></div></td>
                    <td className="py-4 px-4"><div className="h-5 bg-slate-200/80 rounded-full w-16"></div></td>
                    <td className="py-4 px-4"><div className="h-5 bg-slate-200/80 rounded-full w-24"></div></td>
                    <td className="py-4 px-4"><div className="h-4 bg-slate-200/80 rounded-md w-16"></div></td>
                    <td className="py-4 px-4 text-center"><div className="h-7 bg-slate-200/80 rounded-xl w-20 mx-auto"></div></td>
                  </tr>
                ))
              ) : filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <span className="font-semibold text-xs">
                      {searchQuery ? `No applications found matching "${searchQuery}". Try searching by phone, ID, or name.` : 'No pending applications found in this queue.'}
                    </span>
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => (
                  <tr
                    key={app.id || app.leadId}
                    onClick={() => onViewApplication(app)}
                    className="hover:bg-slate-50/90 transition-all cursor-pointer group"
                  >
                    {/* Lead ID */}
                    <td className="py-4 px-4 font-black font-mono text-[#004D40] group-hover:underline">
                      {app.leadId || app.lead_number || `LEAD-${app.id}`}
                    </td>

                    {/* Applicant Name & Phone */}
                    <td className="py-4 px-4">
                      <div className="font-extrabold text-slate-900 uppercase">
                        {app.name || app.firstName || '—'}
                      </div>
                      {(app.mobile || app.phone) && (
                        <div className="text-[11px] font-semibold text-slate-400 font-mono mt-0.5">
                          {app.mobile || app.phone}
                        </div>
                      )}
                    </td>

                    {/* PAN */}
                    <td className="py-4 px-4 font-bold font-mono text-slate-600">
                      {app.pan || app.pan_number || '—'}
                    </td>

                    {/* Loan Amount */}
                    <td className="py-4 px-4 font-black font-mono text-slate-900 text-[14px]">
                      {app.amount || (app.requested_amount ? `₹${Number(app.requested_amount).toLocaleString('en-IN')}` : '—')}
                    </td>

                    {/* Risk Assessment */}
                    <td className="py-4 px-4">
                      <span className="inline-block px-2.5 py-0.5 rounded-md text-[10.5px] font-black uppercase tracking-wider bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                        {app.risk || app.priority || 'NORMAL'}
                      </span>
                    </td>

                    {/* Stage / Status */}
                    <td className="py-4 px-4">
                      <div className="flex flex-col gap-1.5 items-start">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-bold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse"></span>
                          <span className="capitalize">{app.status || '—'}</span>
                        </span>
                        {app.next_followup_time && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-teal-50 text-teal-800 border border-teal-200"
                            title={`Scheduled Follow-up: ${new Date(app.next_followup_time).toLocaleString('en-IN')}`}
                          >
                            <span>⏰</span>
                            <span>
                              {new Date(app.next_followup_time).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}{' '}
                              {new Date(app.next_followup_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>

                    {/* City */}
                    <td className="py-4 px-4 font-semibold text-slate-600">
                      {app.city || app.work_city || '—'}
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onViewApplication(app)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl font-black text-[12px] text-white bg-gradient-to-r from-[#0D9488] to-[#047857] hover:from-[#0B7268] hover:to-[#035941] transition-all shadow-xs cursor-pointer active:scale-95"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
