import React, { useState, useEffect, useRef } from 'react';
import { Search, Bell, LogOut, SlidersHorizontal, ShieldCheck, Sparkles, Volume2, Clock, CheckCircle2, Phone, AlertTriangle, Calendar, ExternalLink, X, Coffee, Loader2, ArrowRight } from 'lucide-react';
import logoIcon from '../assets/friendly-salary-icon.png';
import api from '../services/api';
import { playNotificationSound } from '../utils/soundNotification';
import BreakModal from './BreakModal';

export default function TopNav({ user, onLogout, onOpenLead }) {
  const [timeStr, setTimeStr] = useState('');
  const [dueFollowups, setDueFollowups] = useState([]);
  const [allPendingFollowups, setAllPendingFollowups] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [activeBreak, setActiveBreak] = useState(null);
  const [breakModalOpen, setBreakModalOpen] = useState(false);
  const [breakSeconds, setBreakSeconds] = useState(0);
  const soundedIdsRef = useRef(new Set());
  const dropdownRef = useRef(null);

  // Top Search State
  const [topSearchTerm, setTopSearchTerm] = useState('');
  const [topSearchResults, setTopSearchResults] = useState([]);
  const [topSearching, setTopSearching] = useState(false);
  const [showTopResults, setShowTopResults] = useState(false);
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const topSearchDebounceRef = useRef(null);

  // Close top search dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setShowTopResults(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Shortcut: Cmd/Ctrl + K to focus search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        if (topSearchTerm.trim().length >= 2) {
          setShowTopResults(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [topSearchTerm]);

  const handleTopSearchChange = (val) => {
    setTopSearchTerm(val);
    // Broadcast to active queue table for live filtering
    window.dispatchEvent(new CustomEvent('credit:global-search', { detail: { query: val } }));

    if (topSearchDebounceRef.current) clearTimeout(topSearchDebounceRef.current);
    const clean = val.trim();
    if (clean.length < 2) {
      setTopSearchResults([]);
      setShowTopResults(false);
      setTopSearching(false);
      return;
    }

    setTopSearching(true);
    topSearchDebounceRef.current = setTimeout(async () => {
      try {
        const res = await api.get('/leads', {
          params: {
            search: clean,
            tab: 'applications',
          },
        });
        if (res.data?.success && Array.isArray(res.data.data)) {
          setTopSearchResults(res.data.data.slice(0, 8));
          setShowTopResults(true);
        } else {
          setTopSearchResults([]);
        }
      } catch (err) {
        console.warn('TopNav search error:', err.message);
        setTopSearchResults([]);
      } finally {
        setTopSearching(false);
      }
    }, 250);
  };

  const clearTopSearch = () => {
    setTopSearchTerm('');
    setTopSearchResults([]);
    setShowTopResults(false);
    window.dispatchEvent(new CustomEvent('credit:global-search', { detail: { query: '' } }));
    searchInputRef.current?.focus();
  };

  const handleSelectLead = (lead) => {
    setShowTopResults(false);
    if (onOpenLead && (lead?.id || lead?.lead_id || lead?.lead_number)) {
      const leadId = lead.id || lead.lead_id || lead.lead_number;
      onOpenLead(leadId, lead.status || lead.credit_status);
    }
  };

  // Poll break status
  const fetchBreakStatus = async () => {
    try {
      const res = await api.get('/break/status');
      if (res.data?.success || res.data?.status === 'success') {
        if (res.data.onBreak && res.data.currentBreak) {
          setActiveBreak(res.data.currentBreak);
        } else {
          setActiveBreak(null);
        }
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchBreakStatus();
    const interval = setInterval(fetchBreakStatus, 25000);
    const handleBreakEvent = (e) => {
      if (e.detail?.onBreak && e.detail?.break) {
        setActiveBreak(e.detail.break);
      } else {
        setActiveBreak(null);
      }
    };
    window.addEventListener('credit:break-updated', handleBreakEvent);
    return () => {
      clearInterval(interval);
      window.removeEventListener('credit:break-updated', handleBreakEvent);
    };
  }, []);

  // Live ticking timer for active break
  useEffect(() => {
    let t = null;
    if (activeBreak && activeBreak.id) {
      let init = 0;
      if (typeof activeBreak.elapsed_seconds === 'number' && activeBreak.elapsed_seconds >= 0) {
        init = activeBreak.elapsed_seconds;
      } else if (activeBreak.start_time) {
        const startMs = new Date(String(activeBreak.start_time).replace(' ', 'T')).getTime();
        if (!isNaN(startMs)) {
          init = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        }
      }
      setBreakSeconds(init);
      const mount = Date.now();
      t = setInterval(() => {
        setBreakSeconds(init + Math.floor((Date.now() - mount) / 1000));
      }, 1000);
    } else {
      setBreakSeconds(0);
    }
    return () => {
      if (t) clearInterval(t);
    };
  }, [activeBreak?.id, activeBreak?.status]);

  const formatTimer = (sec) => {
    const s = Math.max(0, Number(sec) || 0);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rSec = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rSec).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(rSec).padStart(2, '0')}`;
  };

  // Live ticking clock in IST
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const time = now.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setTimeStr(`${time} IST`);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Poll due follow-ups periodically
  const fetchDueFollowups = async () => {
    try {
      const res = await api.get('/leads/followups/due');
      if (res.data?.success) {
        const rawDue = res.data.due || res.data.data || [];
        const all = res.data.allPending || rawDue;
        const now = Date.now();

        // Strictly verify that the scheduled time has arrived: fTime <= now
        const due = all.filter((f) => {
          const fTime = new Date(f.followup_time).getTime();
          return fTime <= now;
        });

        setDueFollowups(due);
        setAllPendingFollowups(all);

        // Check if there are newly due un-notified follow-ups
        const unnotified = due.filter((f) => !soundedIdsRef.current.has(f.id) && !f.is_notified);
        if (unnotified.length > 0) {
          const firstDue = unnotified[0];
          soundedIdsRef.current.add(firstDue.id);
          setActiveAlarm(firstDue);
          playNotificationSound('followup');

          // Mark notified on backend
          try {
            await api.post(`/leads/followups/${firstDue.id}/mark-notified`);
          } catch {}
        }
      }
    } catch (err) {
      // Ignore background poll errors
    }
  };

  // Local ticker to trigger alarm at the exact second the scheduled time arrives
  useEffect(() => {
    const checkTicker = () => {
      const now = Date.now();
      setAllPendingFollowups((currentAll) => {
        if (!currentAll || currentAll.length === 0) return currentAll;

        const newlyDue = currentAll.filter((f) => {
          if (f.status && f.status !== 'PENDING') return false;
          if (soundedIdsRef.current.has(f.id) || f.is_notified) return false;
          const fTime = new Date(f.followup_time).getTime();
          return fTime <= now;
        });

        if (newlyDue.length > 0) {
          const firstDue = newlyDue[0];
          soundedIdsRef.current.add(firstDue.id);
          setActiveAlarm(firstDue);
          playNotificationSound('followup');

          setDueFollowups((prev) => {
            if (prev.some((p) => p.id === firstDue.id)) return prev;
            return [firstDue, ...prev];
          });

          api.post(`/leads/followups/${firstDue.id}/mark-notified`).catch(() => {});
        }

        return currentAll;
      });
    };

    const tickerInterval = setInterval(checkTicker, 2000);
    return () => clearInterval(tickerInterval);
  }, []);

  useEffect(() => {
    fetchDueFollowups();
    const pollInterval = setInterval(fetchDueFollowups, 25000);

    const handleFollowupUpdate = () => {
      fetchDueFollowups();
    };
    window.addEventListener('credit:followup-updated', handleFollowupUpdate);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('credit:followup-updated', handleFollowupUpdate);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    if (showDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showDropdown]);

  const handleCompleteFollowup = async (followupId, e) => {
    e?.stopPropagation();
    try {
      await api.patch(`/leads/followups/${followupId}`, {
        status: 'COMPLETED',
        remarks: 'Marked completed by officer from notification center',
      });
      setDueFollowups((prev) => prev.filter((f) => f.id !== followupId));
      setAllPendingFollowups((prev) => prev.filter((f) => f.id !== followupId));
      if (activeAlarm?.id === followupId) setActiveAlarm(null);
      playNotificationSound('success');
      window.dispatchEvent(new CustomEvent('credit:followup-updated'));
    } catch (err) {
      console.warn('Error completing followup:', err);
    }
  };

  const handleOpenLeadClick = (leadId, e) => {
    e?.stopPropagation();
    setShowDropdown(false);
    setActiveAlarm(null);
    if (onOpenLead && leadId) {
      onOpenLead(String(leadId).replace(/^FL-+/i, ''));
    }
  };

  const userName = user?.name || user?.email || 'Credit Officer';
  const userRole = user?.role ? `${String(user.role).toUpperCase()} ANALYST` : 'CREDIT OFFICER';
  const initials = userName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'CO';

  return (
    <>
      {/* Persistent On-Break Alert Banner for Credit Staff */}
      {activeBreak && (
        <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-amber-700 text-white px-4 md:px-8 py-2 flex items-center justify-between text-xs font-bold shadow-md sticky top-0 z-50 animate-in slide-in-from-top-2 border-b border-rose-300/40">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-white/20 text-sm shadow-xs">
              ☕
            </span>
            <span>
              You are currently on <span className="uppercase font-black underline tracking-wide">{activeBreak.break_type || 'TEA'} BREAK</span> ({formatTimer(breakSeconds)}).
            </span>
            <span className="hidden md:inline text-rose-100 font-medium">
              Live status is tagged "ON BREAK" for Team Leader (TL) &amp; Management.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBreakModalOpen(true)}
              className="px-3 py-1 rounded-lg bg-white text-rose-900 font-black text-xs hover:bg-rose-50 shadow-xs cursor-pointer transition-all active:scale-95"
            >
              End Break &amp; Resume Desk
            </button>
          </div>
        </div>
      )}

      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 md:px-8 py-2.5 flex items-center justify-between sticky top-0 z-40 shadow-[0_1px_4px_rgba(0,0,0,0.02)] transition-all">
        {/* Left: Brand & Status */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 flex-shrink-0 flex items-center justify-center p-0.5 rounded-xl bg-white shadow-2xs border border-slate-200/60 overflow-hidden">
            {!logoFailed ? (
              <img
                src={logoIcon}
                alt="Friendly Salary"
                className="w-full h-full object-contain"
                onError={(e) => {
                  if (e.currentTarget.src !== './friendly-salary-icon.png') {
                    e.currentTarget.src = './friendly-salary-icon.png';
                  } else {
                    setLogoFailed(true);
                  }
                }}
              />
            ) : (
              <div className="w-full h-full rounded-lg bg-gradient-to-br from-[#064E3B] to-[#0D9488] flex items-center justify-center text-white font-black text-[11px] shadow-inner tracking-tight">
                FS
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-[15px] text-[#064E3B] tracking-tight">
                Friendly Salary
              </span>
              <span className="bg-[#004D40] text-white text-[9px] font-black px-1.5 py-0.5 rounded-md tracking-wider uppercase shadow-2xs">
                CREDIT
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10.5px] font-bold px-2.5 py-0.5 rounded-full shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse"></span>
                Live Credit Queue Active
              </span>
            </div>
            <p className="text-[9px] font-extrabold text-slate-400 tracking-widest uppercase leading-none mt-0.5">
              CREDIT UNDERWRITING &amp; APPRAISAL
            </p>
          </div>
        </div>

        {/* Middle: Live Search Bar */}
        <div className="hidden lg:flex items-center flex-1 max-w-lg mx-6 relative" ref={searchContainerRef}>
          <div className="relative w-full flex items-center bg-[#F8FAFC] border border-slate-200/90 rounded-xl px-3.5 py-1.5 focus-within:border-[#0D9488] focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-100 transition-all shadow-2xs">
            <Search className="w-4 h-4 text-slate-400 mr-2 flex-shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={topSearchTerm}
              onChange={(e) => handleTopSearchChange(e.target.value)}
              onFocus={() => {
                if (topSearchTerm.trim().length >= 2 && topSearchResults.length > 0) {
                  setShowTopResults(true);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (topSearchResults.length > 0) {
                    handleSelectLead(topSearchResults[0]);
                  }
                } else if (e.key === 'Escape') {
                  setShowTopResults(false);
                }
              }}
              placeholder="Search by PAN, Case ID, phone, or name..."
              className="w-full bg-transparent text-[12.5px] text-slate-800 placeholder-slate-400 outline-none font-medium"
            />
            {topSearching ? (
              <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin mr-1.5 flex-shrink-0" />
            ) : topSearchTerm ? (
              <button
                type="button"
                onClick={clearTopSearch}
                className="p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors mr-1.5 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
            <div className="flex items-center gap-1.5 text-slate-400 pl-1">
              <span className="text-[10px] font-mono bg-slate-200/60 text-slate-500 px-1.5 py-0.5 rounded border border-slate-300/40">
                ⌘K
              </span>
            </div>
          </div>

          {/* Live Search Results Dropdown */}
          {showTopResults && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50 max-h-[420px] overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3.5 py-1 text-[10px] font-black uppercase text-slate-400 tracking-wider border-b border-slate-100 flex items-center justify-between">
                <span>Matching Applications ({topSearchResults.length})</span>
                <span className="text-[9px] text-slate-400 font-normal">Press Enter to open first</span>
              </div>

              {topSearchResults.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No matching applications found for "{topSearchTerm}"
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {topSearchResults.map((lead) => (
                    <div
                      key={lead.id || lead.lead_number}
                      onClick={() => handleSelectLead(lead)}
                      className="px-3.5 py-2.5 hover:bg-teal-50/60 transition-colors cursor-pointer flex items-center justify-between group"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900 group-hover:text-teal-900">
                            {lead.lead_number || `LEAD-${lead.id}`}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-100/70 text-teal-800">
                            {lead.status || 'Sent To Credit'}
                          </span>
                          {lead.pan_number && (
                            <span className="text-[10px] font-mono font-bold text-slate-500">
                              {lead.pan_number}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11.5px] text-slate-600 font-medium">
                          <span className="font-bold text-slate-800">{lead.name || 'Applicant'}</span>
                          {lead.mobile && <span>• {lead.mobile}</span>}
                          {lead.city && <span>• {lead.city}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pl-3">
                        {lead.requested_amount && (
                          <span className="text-xs font-black text-slate-800">
                            ₹{Number(lead.requested_amount).toLocaleString('en-IN')}
                          </span>
                        )}
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Clock, Notifications, User Profile & Logout */}
        <div className="flex items-center gap-2.5">
          {/* Credit Officer Break Pill / Button */}
          {activeBreak ? (
            <button
              type="button"
              onClick={() => setBreakModalOpen(true)}
              className="flex items-center gap-2 bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-xs cursor-pointer animate-pulse"
              title="Click to view or end active break"
            >
              <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping"></span>
              <Coffee className="w-3.5 h-3.5 text-rose-600" />
              <span>
                {activeBreak.break_type || 'TEA'} Break ({formatTimer(breakSeconds)})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setBreakModalOpen(true)}
              className="flex items-center gap-1.5 bg-white hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 text-slate-700 hover:text-teal-800 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Take Break (Visible to Team Leader)"
            >
              <Coffee className="w-3.5 h-3.5 text-teal-700" />
              <span className="hidden sm:inline">Take Break</span>
            </button>
          )}

          {/* Live Clock Pill */}
          <div className="hidden md:flex items-center gap-1.5 bg-slate-100/90 border border-slate-200/90 px-3 py-1 rounded-full text-[11px] font-mono font-bold text-slate-700 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
            <span>{timeStr || '23:01:12 IST'}</span>
          </div>

          {/* Interactive Notification Bell */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setShowDropdown(!showDropdown)}
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all cursor-pointer shadow-2xs ${
                dueFollowups.length > 0
                  ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title={`${dueFollowups.length} Due Follow-ups`}
            >
              <Bell className={`w-4 h-4 ${dueFollowups.length > 0 ? 'animate-bounce text-rose-600' : ''}`} />
            </button>

            {dueFollowups.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-[#EF4444] text-white text-[9.5px] font-black w-4 h-4 rounded-full flex items-center justify-center border-2 border-white shadow-xs animate-pulse">
                {dueFollowups.length > 9 ? '9+' : dueFollowups.length}
              </span>
            )}

            {/* Notification Dropdown Panel */}
            {showDropdown && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 py-3 px-3 z-50 animate-in fade-in slide-in-from-top-2 text-slate-800">
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 px-1">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-900 leading-tight">
                        Follow-Up Notifications
                      </h4>
                      <p className="text-[10px] text-slate-400 font-semibold">
                        Scheduled customer callbacks &amp; alarms
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => playNotificationSound('followup')}
                    className="flex items-center gap-1 text-[10.5px] font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                    title="Test audio chime"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Test Sound</span>
                  </button>
                </div>

                {/* Dropdown Content */}
                <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                  {dueFollowups.length === 0 && allPendingFollowups.length === 0 ? (
                    <div className="text-center py-6 px-4">
                      <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">No Pending Follow-ups</p>
                      <p className="text-[10.5px] text-slate-400 mt-0.5">
                        All scheduled customer callbacks are up to date!
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Section: Due / Overdue */}
                      {dueFollowups.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-rose-600 px-1">
                            <span className="flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                              Due Now ({dueFollowups.length})
                            </span>
                          </div>

                          {dueFollowups.map((f) => (
                            <div
                              key={f.id}
                              className="p-2.5 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-50 transition-all space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-extrabold text-[12px] text-slate-900">
                                      {f.customer_name || 'Customer'}
                                    </span>
                                    <span className="font-mono text-[10px] font-bold bg-white px-1.5 py-0.5 rounded border border-rose-200 text-rose-800">
                                      #{String(f.lead_number || f.lead_id).replace(/^FL-+/i, '')}
                                    </span>
                                  </div>
                                  <p className="text-[11px] font-bold text-rose-700 mt-0.5">
                                    {f.purpose || 'Customer Callback'}
                                  </p>
                                </div>
                                <span className="text-[9.5px] font-bold text-rose-600 font-mono bg-white px-1.5 py-0.5 rounded border border-rose-200">
                                  {new Date(f.followup_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>

                              {f.remarks && (
                                <p className="text-[10.5px] text-slate-600 bg-white/80 p-1.5 rounded-lg border border-rose-100 font-medium">
                                  {f.remarks}
                                </p>
                              )}

                              <div className="flex items-center justify-between pt-1 text-[10.5px]">
                                {f.customer_mobile && (
                                  <span className="font-mono font-bold text-slate-600 flex items-center gap-1">
                                    <Phone className="w-3 h-3 text-slate-400" />
                                    {f.customer_mobile}
                                  </span>
                                )}
                                <div className="flex items-center gap-1.5 ml-auto">
                                  <button
                                    type="button"
                                    onClick={(e) => handleCompleteFollowup(f.id, e)}
                                    className="px-2 py-0.5 rounded-lg text-emerald-800 bg-emerald-100 hover:bg-emerald-200 font-bold transition-colors cursor-pointer"
                                  >
                                    ✓ Done
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenLeadClick(f.lead_id, e)}
                                    className="px-2 py-0.5 rounded-lg text-white bg-[#004D40] hover:bg-[#00382E] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <span>Open</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Section: Upcoming Later */}
                      {allPendingFollowups.filter((f) => !dueFollowups.some((df) => df.id === f.id)).length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-slate-100">
                          <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                            Upcoming Callbacks
                          </div>

                          {allPendingFollowups
                            .filter((f) => !dueFollowups.some((df) => df.id === f.id))
                            .map((f) => (
                              <div
                                key={f.id}
                                onClick={(e) => handleOpenLeadClick(f.lead_id, e)}
                                className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white transition-all cursor-pointer space-y-1"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-slate-800">
                                    {f.customer_name} (#{String(f.lead_number || f.lead_id).replace(/^FL-+/i, '')})
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500 font-bold">
                                    {new Date(f.followup_time).toLocaleString('en-IN', {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-teal-800 font-semibold truncate">
                                  {f.purpose}
                                </p>
                              </div>
                            ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Avatar & Info */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200/80">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#004D40] to-[#0D9488] text-white font-black text-[12px] flex items-center justify-center shadow-xs ring-2 ring-teal-100 flex-shrink-0">
              {initials || 'MA'}
            </div>
            <div className="hidden xl:block text-left leading-tight">
              <p className="text-[12.5px] font-extrabold text-slate-800">{userName}</p>
              <p className="text-[9.5px] font-bold text-slate-400 tracking-wider">
                {userRole}
              </p>
            </div>
          </div>

          {/* Logout Button */}
          <button
            onClick={onLogout}
            type="button"
            className="flex items-center gap-1 border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 px-3 py-1.5 rounded-xl text-[11.5px] font-bold text-slate-700 transition-all shadow-2xs cursor-pointer ml-1 active:scale-95"
          >
            <span>Logout</span>
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
          </button>
        </div>
      </header>

      {/* Floating Active Alarm Popup when a follow-up triggers */}
      {activeAlarm && (
        <div className="fixed top-16 right-4 sm:right-8 z-50 max-w-sm w-full bg-gradient-to-r from-[#881337] to-[#BE123C] text-white p-4 rounded-2xl shadow-2xl border-2 border-rose-300/50 animate-in slide-in-from-top-4 duration-300 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-xl shrink-0 animate-bounce">
            ⏰
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                Follow-Up Alarm Due
              </span>
              <button
                type="button"
                onClick={() => setActiveAlarm(null)}
                className="text-white/70 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <h4 className="text-sm font-black mt-1 truncate">
              {activeAlarm.customer_name || 'Customer'}
            </h4>
            <p className="text-xs font-bold text-rose-100 mt-0.5">
              {activeAlarm.purpose || 'Customer Callback'}
            </p>
            {activeAlarm.remarks && (
              <p className="text-[11px] text-white/90 mt-1 line-clamp-2 italic bg-black/20 p-1.5 rounded-lg">
                "{activeAlarm.remarks}"
              </p>
            )}
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={(e) => handleOpenLeadClick(activeAlarm.lead_id, e)}
                className="px-3 py-1 rounded-lg text-xs font-black text-rose-950 bg-white hover:bg-rose-50 transition-colors shadow-xs cursor-pointer flex items-center gap-1"
              >
                <span>Open Lead</span>
                <ExternalLink className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => handleCompleteFollowup(activeAlarm.id, e)}
                className="px-2.5 py-1 rounded-lg text-xs font-bold text-white bg-white/20 hover:bg-white/30 transition-colors cursor-pointer"
              >
                ✓ Mark Done
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Credit Staff Break Modal */}
      <BreakModal
        isOpen={breakModalOpen}
        onClose={() => setBreakModalOpen(false)}
        activeBreak={activeBreak}
        onBreakChange={(b) => {
          setActiveBreak(b);
          fetchBreakStatus();
        }}
      />
    </>
  );
}
