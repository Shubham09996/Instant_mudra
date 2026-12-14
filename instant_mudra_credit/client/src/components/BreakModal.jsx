import React, { useState, useEffect } from 'react';
import {
  Coffee,
  Utensils,
  Clock,
  Timer,
  Play,
  Square,
  X,
  FileText,
  Activity,
  CheckCircle,
  AlertCircle,
  Users,
  Smile,
  Loader2,
  Calendar,
  History,
  ShieldAlert,
} from 'lucide-react';
import api from '../services/api';

const BREAK_OPTIONS = [
  {
    id: 'TEA',
    label: 'Tea Break',
    icon: Coffee,
    duration: '10 - 15 mins',
    color: 'amber',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-800',
    desc: 'Quick tea refresh',
  },
  {
    id: 'COFFEE',
    label: 'Coffee Break',
    icon: Coffee,
    duration: '10 - 15 mins',
    color: 'orange',
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    text: 'text-orange-800',
    desc: 'Coffee & quick stretch',
  },
  {
    id: 'LUNCH',
    label: 'Lunch Break',
    icon: Utensils,
    duration: '30 - 45 mins',
    color: 'emerald',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-800',
    desc: 'Afternoon meal',
  },
  {
    id: 'BIO',
    label: 'Washroom / Bio Break',
    icon: Activity,
    duration: '5 - 10 mins',
    color: 'blue',
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    text: 'text-blue-800',
    desc: 'Quick personal bio break',
  },
  {
    id: 'MEETING',
    label: 'Team Meeting / TL Discussion',
    icon: Users,
    duration: '15 - 30 mins',
    color: 'purple',
    bg: 'bg-purple-50',
    border: 'border-purple-200',
    text: 'text-purple-800',
    desc: 'Internal discussion with TL',
  },
  {
    id: 'PERSONAL',
    label: 'Short Personal Break',
    icon: Smile,
    duration: '5 - 10 mins',
    color: 'teal',
    bg: 'bg-teal-50',
    border: 'border-teal-200',
    text: 'text-teal-800',
    desc: 'Rest eyes / hydration',
  },
  {
    id: 'OTHER',
    label: 'Other Reason (Ticket)',
    icon: FileText,
    duration: 'Custom',
    color: 'slate',
    bg: 'bg-slate-50',
    border: 'border-slate-300',
    text: 'text-slate-800',
    desc: 'Specify ticket reason below',
  },
];

export default function BreakModal({
  isOpen,
  onClose,
  activeBreak,
  onBreakChange,
}) {
  const [selectedType, setSelectedType] = useState('TEA');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [history, setHistory] = useState([]);
  const [todayStats, setTodayStats] = useState({ totalCount: 0, totalMinutes: 0 });
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [notice, setNotice] = useState(null);

  // Live ticking timer for active break
  useEffect(() => {
    let timer = null;
    if (activeBreak && activeBreak.id) {
      let initialSec = 0;
      if (typeof activeBreak.elapsed_seconds === 'number' && activeBreak.elapsed_seconds >= 0) {
        initialSec = activeBreak.elapsed_seconds;
      } else if (activeBreak.start_time) {
        const startStr = String(activeBreak.start_time).replace(' ', 'T');
        const startMs = new Date(startStr).getTime();
        const nowMs = Date.now();
        if (!isNaN(startMs)) {
          let diffMs = nowMs - startMs;
          if (diffMs < 0 && Math.abs(diffMs) <= 6 * 3600 * 1000) {
            diffMs = 0;
          }
          initialSec = Math.max(0, Math.floor(diffMs / 1000));
        }
      }
      setActiveSeconds(initialSec);

      const baseSec = initialSec;
      const mountTime = Date.now();
      timer = setInterval(() => {
        const added = Math.floor((Date.now() - mountTime) / 1000);
        setActiveSeconds(baseSec + added);
      }, 1000);
    } else {
      setActiveSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeBreak?.id, activeBreak?.status]);

  // Fetch status and history on open
  useEffect(() => {
    if (!isOpen) return;
    loadStatus();
    loadHistory();
  }, [isOpen]);

  const loadStatus = async () => {
    try {
      const res = await api.get('/break/status');
      if (res.data?.success || res.data?.status === 'success') {
        const data = res.data;
        if (data.onBreak && data.currentBreak) {
          onBreakChange(data.currentBreak);
        } else {
          onBreakChange(null);
        }
        if (data.todayStats) {
          setTodayStats({
            totalCount: data.todayStats.totalCount || 0,
            totalMinutes: data.todayStats.totalMinutes || 0,
          });
        }
      }
    } catch (err) {
      console.warn('[BreakModal] loadStatus error:', err);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await api.get('/break/history');
      if (res.data?.success || res.data?.status === 'success') {
        setHistory(res.data.data || []);
      }
    } catch (err) {
      console.warn('[BreakModal] loadHistory error:', err);
    }
  };

  const handleStartBreak = async () => {
    if (selectedType === 'OTHER' && !reason.trim()) {
      setNotice({ type: 'error', text: 'Please enter a note / reason for your break ticket.' });
      setTimeout(() => setNotice(null), 3500);
      return;
    }

    setIsSubmitting(true);
    setNotice(null);
    try {
      const res = await api.post('/break/start', {
        break_type: selectedType,
        reason: reason.trim(),
      });
      if (res.data?.success || res.data?.status === 'success') {
        const createdBreak = res.data.data || res.data.currentBreak;
        onBreakChange(createdBreak);
        setNotice({ type: 'success', text: `Break started: ${selectedType}. Tagged ON BREAK for TL.` });
        window.dispatchEvent(new CustomEvent('credit:break-updated', { detail: { onBreak: true, break: createdBreak } }));
        setTimeout(() => {
          setNotice(null);
          onClose();
        }, 1200);
      } else {
        setNotice({ type: 'error', text: res.data?.message || 'Failed to start break' });
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Network error starting break' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndBreak = async () => {
    setIsSubmitting(true);
    setNotice(null);
    try {
      const res = await api.post('/break/end');
      if (res.data?.success || res.data?.status === 'success') {
        onBreakChange(null);
        setNotice({ type: 'success', text: 'Break ended. Welcome back to Credit Desk!' });
        window.dispatchEvent(new CustomEvent('credit:break-updated', { detail: { onBreak: false, break: null } }));
        loadStatus();
        loadHistory();
        setTimeout(() => {
          setNotice(null);
          onClose();
        }, 1200);
      } else {
        setNotice({ type: 'error', text: res.data?.message || 'Failed to end break' });
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.message || 'Network error ending break' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatSeconds = (sec) => {
    const s = Math.max(0, Number(sec) || 0);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const remSec = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const currentOption = BREAK_OPTIONS.find((b) => b.id === (activeBreak?.break_type || selectedType)) || BREAK_OPTIONS[0];
  const CurrentIcon = currentOption.icon;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-slate-200 space-y-5 text-slate-800 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs ${
                activeBreak ? 'bg-rose-500 text-white animate-pulse' : 'bg-[#004D40] text-white'
              }`}
            >
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-base text-slate-900 tracking-tight">
                  {activeBreak ? 'Staff On Break' : 'Credit Staff Break Desk'}
                </h3>
                {activeBreak ? (
                  <span className="bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-black px-2 py-0.5 rounded-full uppercase flex items-center gap-1 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                    ON BREAK (TL TAGGED)
                  </span>
                ) : (
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                    AVAILABLE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                {activeBreak
                  ? 'Your active break is visible to Team Leader (TL) & Credit Head.'
                  : 'Select your break reason. This updates your live status on TL monitoring dashboard.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice alert */}
        {notice && (
          <div
            className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in ${
              notice.type === 'error'
                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            {notice.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* ── Active Break Display ── */}
        {activeBreak ? (
          <div className="bg-gradient-to-br from-rose-50 to-amber-50 rounded-2xl p-5 border border-rose-200/80 space-y-4 shadow-sm text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-rose-500 text-white shadow-md mx-auto">
              <CurrentIcon className="w-7 h-7" />
            </div>

            <div>
              <span className="text-[11px] font-extrabold text-rose-700 uppercase tracking-wider block">
                CURRENT BREAK TYPE
              </span>
              <h2 className="text-xl font-black text-slate-900 mt-0.5">
                {currentOption.label}
              </h2>
              {activeBreak.reason && (
                <p className="text-xs text-slate-600 mt-1 italic font-medium">
                  "{activeBreak.reason}"
                </p>
              )}
            </div>

            {/* Live Timer Counter */}
            <div className="bg-white rounded-2xl p-4 border border-rose-200 shadow-inner max-w-xs mx-auto">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                ELAPSED TIME
              </span>
              <div className="text-3xl font-black font-mono text-rose-600 tracking-tight mt-1 flex items-center justify-center gap-2">
                <Timer className="w-6 h-6 text-rose-500 animate-spin" />
                <span>{formatSeconds(activeSeconds)}</span>
              </div>
              <span className="text-[10px] text-slate-400 font-semibold block mt-1">
                Started at {activeBreak.start_time_formatted || new Date(activeBreak.start_time).toLocaleTimeString()}
              </span>
            </div>

            {/* End Break CTA */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleEndBreak}
                disabled={isSubmitting}
                className="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-sm shadow-md transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Square className="w-4 h-4 fill-white" />
                )}
                <span>End Break &amp; Resume Work</span>
              </button>
            </div>
          </div>
        ) : (
          /* ── Start Break Form ── */
          <div className="space-y-4">
            {/* Break Type Grid */}
            <div>
              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-2">
                Select Break Reason
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {BREAK_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = selectedType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedType(opt.id)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                        isSelected
                          ? 'border-[#004D40] bg-teal-50/70 ring-2 ring-[#004D40]/20 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-[#004D40] text-white' : `${opt.bg} ${opt.text}`
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-xs text-slate-900 truncate">
                            {opt.label}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                          {opt.desc} ({opt.duration})
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional / Required Reason Text */}
            <div>
              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                Note / Ticket Reason {selectedType === 'OTHER' ? <span className="text-rose-500">*</span> : <span className="text-slate-400 font-normal lowercase">(optional)</span>}
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={selectedType === 'OTHER' ? 'Enter detailed reason for ticket...' : 'e.g. Quick tea with colleague, TL alignment...'}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-[#004D40] focus:ring-2 focus:ring-teal-100 outline-none transition-all"
              />
            </div>

            {/* Today's Break Summary Card */}
            <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200/80 flex items-center justify-around text-center text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Today's Breaks
                </span>
                <span className="font-black text-slate-800 text-sm">
                  {todayStats.totalCount} taken
                </span>
              </div>
              <div className="w-px h-6 bg-slate-200"></div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Break Time
                </span>
                <span className="font-black text-teal-800 text-sm">
                  {todayStats.totalMinutes} mins
                </span>
              </div>
            </div>

            {/* Start Break Button */}
            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={handleStartBreak}
                disabled={isSubmitting}
                className="flex-1 py-3 rounded-2xl bg-[#004D40] hover:bg-[#00382E] text-white font-extrabold text-xs shadow-md transition-all active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 fill-white" />
                )}
                <span>Start {currentOption.label}</span>
              </button>
            </div>
          </div>
        )}

        {/* ── Today's History Toggle Accordion ── */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-600 hover:text-slate-900 py-1 cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>Recent Break Log History ({history.length})</span>
            </span>
            <span className="text-[10px] text-teal-700 font-extrabold">
              {showHistory ? 'Hide ▲' : 'View ▼'}
            </span>
          </button>

          {showHistory && (
            <div className="mt-2.5 space-y-2 max-h-48 overflow-y-auto pr-1 animate-in fade-in">
              {history.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic text-center py-2">
                  No breaks recorded yet today.
                </p>
              ) : (
                history.map((h) => {
                  const opt = BREAK_OPTIONS.find((b) => b.id === h.break_type) || BREAK_OPTIONS[0];
                  const HIcon = opt.icon;
                  const durMins = Math.max(1, Math.round((h.duration_seconds || 0) / 60));
                  return (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${opt.bg} ${opt.text}`}>
                          <HIcon className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <span className="font-extrabold text-slate-800 text-[11px] block">
                            {opt.label}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {h.start_formatted || new Date(h.start_time).toLocaleTimeString()}
                            {h.end_formatted ? ` - ${h.end_formatted}` : ' (In Progress)'}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-bold text-slate-700 text-[11px] block">
                          {h.status === 'ACTIVE' ? 'Active' : `${durMins} mins`}
                        </span>
                        {h.status === 'ACTIVE' ? (
                          <span className="text-[9.5px] font-black text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
                            ACTIVE
                          </span>
                        ) : (
                          <span className="text-[9.5px] font-bold text-emerald-600">
                            Completed
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
