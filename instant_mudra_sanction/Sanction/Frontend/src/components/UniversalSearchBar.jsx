import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  X,
  Building2,
  User,
  Loader2,
  ArrowUpRight,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { universalSearchLeads } from '../services/api';
import { isSanctionHeadOfficer } from '../utils/permissions';
import { formatSanctionDateTime } from '../utils/dateFormat';

const DEPT_BADGE_STYLES = {
  TELECALLER: { bg: '#ecfeff', text: '#0e7490', border: '#a5f3fc' },
  CREDIT: { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' },
  SANCTION: { bg: '#f0fdf4', text: '#047857', border: '#a7f3d0' },
  ACCOUNTS: { bg: '#fff7ed', text: '#c2410c', border: '#fed7aa' },
  ACTIVE_LOAN: { bg: '#f5f3ff', text: '#6d28d9', border: '#ddd6fe' },
  COLLECTION: { bg: '#eef2ff', text: '#4338ca', border: '#c7d2fe' },
  CLOSED: { bg: '#f8fafc', text: '#475569', border: '#cbd5e1' },
  HOLD: { bg: '#fefce8', text: '#a16207', border: '#fde047' },
  REJECTED: { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' }
};

export default function UniversalSearchBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [uQuery, setUQuery] = useState('');
  const [uResults, setUResults] = useState([]);
  const [uLoading, setULoading] = useState(false);
  const [uOpen, setUOpen] = useState(false);
  const [uError, setUError] = useState('');
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setUOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setUOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    const trimmed = uQuery.trim();
    if (trimmed.length < 2) {
      setUResults([]);
      setULoading(false);
      setUError('');
      return;
    }

    let cancelled = false;
    setULoading(true);
    setUError('');
    const timer = setTimeout(async () => {
      try {
        const list = await universalSearchLeads(trimmed);
        if (!cancelled) {
          setUResults(Array.isArray(list) ? list : []);
          setUOpen(true);
        }
      } catch (err) {
        if (!cancelled) {
          setUResults([]);
          setUError(err?.message || 'Search failed');
        }
      } finally {
        if (!cancelled) setULoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [uQuery]);

  const handleSelectLead = (item) => {
    const targetId = item?.lead_number || item?.leadId || item?.id;
    if (!targetId) return;
    setUOpen(false);
    const sectionRoutes = new Set(['/', '/dashboard', '/leads', '/applications', '/approved', '/active-loans', '/active_loans', '/closed-loans', '/closed_loans', '/rejected', '/hold']);
    const originPath = sectionRoutes.has(location.pathname)
      ? location.pathname
      : (typeof window !== 'undefined' ? sessionStorage.getItem('fs_last_section_route') || '/dashboard' : '/dashboard');
    try {
      sessionStorage.setItem('fs_last_section_route', originPath);
    } catch {}
    navigate(`/lead-detail/${targetId}`, { state: { fromSection: originPath } });
  };

  return (
    <div ref={searchBoxRef} className="relative w-full md:w-[360px] lg:w-[420px]">
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200/90 bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100 transition-all shadow-2xs">
        <Search className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
        <input
          type="text"
          value={uQuery}
          onFocus={() => {
            if (uQuery.trim().length >= 2) setUOpen(true);
          }}
          onChange={(e) => {
            setUQuery(e.target.value);
            if (e.target.value.trim().length >= 2) setUOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && uResults.length > 0) {
              e.preventDefault();
              handleSelectLead(uResults[0]);
            }
          }}
          placeholder="Universal Search (Lead ID, Name, Mobile, PAN)..."
          aria-label="Universal Lead Search"
          className="w-full bg-transparent text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {uLoading ? (
          <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin flex-shrink-0" />
        ) : uQuery ? (
          <button
            type="button"
            onClick={() => {
              setUQuery('');
              setUResults([]);
              setUOpen(false);
            }}
            title="Clear search"
            className="text-slate-400 hover:text-slate-700 cursor-pointer flex-shrink-0 p-0.5 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="hidden sm:inline-flex text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md flex-shrink-0">
            All Depts
          </span>
        )}
      </div>

      {uOpen && uQuery.trim().length >= 2 && (
        <div
          className="absolute right-0 mt-1.5 w-full sm:w-[490px] max-w-[92vw] max-h-[70vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200 z-[90]"
          style={{ boxShadow: '0 20px 50px rgba(2, 44, 34, 0.22)' }}
        >
              <div className="sticky top-0 z-10 px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  Universal Search — All Departments
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  {uLoading ? 'Searching...' : `${uResults.length} lead${uResults.length === 1 ? '' : 's'} found`}
                </span>
              </div>

              {uError ? (
                <div className="p-4 text-xs font-semibold text-rose-600">{uError}</div>
              ) : uLoading && uResults.length === 0 ? (
                <div className="p-6 text-center text-xs font-semibold text-slate-500">
                  Searching across Telecaller, Credit, Sanction, Accounts & Loans...
                </div>
              ) : uResults.length === 0 ? (
                <div className="p-6 text-center text-xs font-semibold text-slate-500">
                  No lead found matching "<span className="text-slate-800">{uQuery.trim()}</span>".
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {uResults.map((item) => {
                    const deptStyle = DEPT_BADGE_STYLES[item.departmentKey] || DEPT_BADGE_STYLES.CLOSED;
                    const isInSanction = typeof item.inSanction === 'boolean'
                      ? item.inSanction
                      : (item.departmentKey === 'SANCTION' || String(item.department || '').toUpperCase().includes('SANCTION DESK'));
                    const formattedAmount = item.loan_amount
                      ? `Rs. ${Number(item.loan_amount).toLocaleString('en-IN')}`
                      : null;
                    return (
                      <button
                        key={item.id || item.leadId}
                        type="button"
                        onClick={() => handleSelectLead(item)}
                        className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer block ${
                          isInSanction ? 'hover:bg-emerald-50/60' : 'bg-rose-50/25 hover:bg-rose-50/60'
                        }`}
                      >
                        {!isInSanction && (
                          <div className="mb-2 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-300 text-rose-800">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>NOT IN SANCTION</span>
                            </span>
                            <span className="text-[10px] font-bold text-rose-700 truncate">
                              Currently in {item.department || 'Other Department'}
                            </span>
                          </div>
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-emerald-800">
                                {item.leadId || item.lead_number}
                              </span>
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {item.name}
                              </span>
                              {item.is_reloan ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                                  {item.reloan_cycle || 'RELOAN'}
                                </span>
                              ) : null}
                              {item.loan_id ? (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  {item.loan_id}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium text-slate-500 flex items-center gap-2 flex-wrap">
                              {item.mobile && <span>Mob: {item.mobile}</span>}
                              {item.pan_number && <span>PAN: {item.pan_number}</span>}
                              {formattedAmount && <span className="font-bold text-slate-700">{formattedAmount}</span>}
                            </div>
                          </div>
                          <span
                            style={{
                              backgroundColor: deptStyle.bg,
                              color: deptStyle.text,
                              border: `1px solid ${deptStyle.border}`
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap flex items-center gap-1 flex-shrink-0"
                          >
                            <Building2 className="w-3 h-3" />
                            {item.department}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                            <User className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                            <span className="text-slate-500 font-semibold">With:</span>
                            <span className="font-extrabold text-slate-900 truncate">
                              {item.currentHolderName || 'Unassigned'}
                            </span>
                            {item.currentHolderRole && (
                              <span className="text-slate-500 font-semibold whitespace-nowrap hidden sm:inline">
                                ({item.currentHolderRole})
                              </span>
                            )}
                            {!isSanctionHeadOfficer(item.currentHolderName, item.currentHolderId, item.currentHolderRole) &&
                              (item.currentHolderBranch || item.leadBranchName) && (
                              <span className="text-slate-500 font-semibold truncate">
                                • {item.currentHolderBranch || item.leadBranchName}
                              </span>
                            )}
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-extrabold text-slate-700 whitespace-nowrap flex-shrink-0">
                            {item.status || item.current_stage || 'N/A'}
                          </span>
                        </div>

                        {item.custody && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <div className="flex items-center gap-2 flex-wrap truncate">
                              {item.custody.rm?.name && <span>RM: <strong className="text-slate-700">{item.custody.rm.name}</strong></span>}
                              {item.custody.credit?.name && <span>• Credit: <strong className="text-slate-700">{item.custody.credit.name}</strong></span>}
                              {item.custody.sanction?.name && <span>• Sanction: <strong className="text-slate-700">{item.custody.sanction.name}</strong></span>}
                              {item.custody.accounts?.name && <span>• Accounts: <strong className="text-slate-700">{item.custody.accounts.name}</strong></span>}
                              {item.sanction_received_at && (
                                <span className="inline-flex items-center gap-0.5 text-teal-700 font-bold">
                                  • <Clock className="w-2.5 h-2.5" /> In Sanction: {formatSanctionDateTime(item.sanction_received_at)}
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 flex-shrink-0">
                              Open <ArrowUpRight className="w-3 h-3" />
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
    </div>
  );
}
