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
  Calendar,
  History,
  CheckCircle2
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';

interface BreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeBreak: any;
  onBreakChange: (newBreak: any) => void;
  onBreakEnd?: () => void;
}

const BREAK_OPTIONS = [
  { id: 'TEA', label: 'Tea Break', icon: Coffee, duration: '10–15 mins', color: 'amber', desc: 'Quick tea refresh' },
  { id: 'COFFEE', label: 'Coffee Break', icon: Coffee, duration: '10–15 mins', color: 'orange', desc: 'Coffee & quick stretch' },
  { id: 'LUNCH', label: 'Lunch Break', icon: Utensils, duration: '30–45 mins', color: 'emerald', desc: 'Afternoon meal' },
  { id: 'BIO', label: 'Washroom / Bio Break', icon: Activity, duration: '5–10 mins', color: 'blue', desc: 'Quick personal bio break' },
  { id: 'MEETING', label: 'Team Meeting / TL Discussion', icon: Users, duration: '15–30 mins', color: 'purple', desc: 'Internal discussion' },
  { id: 'PERSONAL', label: 'Short Personal Break', icon: Smile, duration: '5–10 mins', color: 'teal', desc: 'Rest eyes / hydration' },
  { id: 'OTHER', label: 'Other Reason (Ticket)', icon: FileText, duration: 'Custom', color: 'slate', desc: 'Specify reason below' }
];

export const BreakModal: React.FC<BreakModalProps> = ({
  isOpen,
  onClose,
  activeBreak,
  onBreakChange,
  onBreakEnd
}) => {
  const [selectedType, setSelectedType] = useState<string>('TEA');
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [todayStats, setTodayStats] = useState<{ totalCount: number; totalMinutes: number }>({ totalCount: 0, totalMinutes: 0 });
  const [activeSeconds, setActiveSeconds] = useState<number>(0);

  // Live timer for active break
  useEffect(() => {
    let timer: any = null;
    if (activeBreak?.start_time) {
      const startMs = new Date(activeBreak.start_time).getTime();
      const updateElapsed = () => {
        const nowMs = Date.now();
        setActiveSeconds(Math.max(0, Math.floor((nowMs - startMs) / 1000)));
      };
      updateElapsed();
      timer = setInterval(updateElapsed, 1000);
    } else {
      setActiveSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeBreak]);

  // Load status and history when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    loadStatus();
    loadHistory();
  }, [isOpen]);

  const loadStatus = async () => {
    try {
      const res = await tlApi.getBreakStatus();
      if (res?.status === 'success' || res?.success) {
        if (res.onBreak && res.currentBreak) {
          onBreakChange(res.currentBreak);
        } else {
          onBreakChange(null);
        }
        if (res.todayStats) {
          setTodayStats({
            totalCount: res.todayStats.totalCount || 0,
            totalMinutes: res.todayStats.totalMinutes || 0
          });
        }
      }
    } catch (err) {
      console.warn('[BreakModal] loadStatus error:', err);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await tlApi.getBreakHistory();
      if (res?.status === 'success' && Array.isArray(res.data)) {
        setHistory(res.data);
      } else if (Array.isArray(res)) {
        setHistory(res);
      }
    } catch (err) {
      console.warn('[BreakModal] loadHistory error:', err);
    }
  };

  const handleStartBreak = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (selectedType === 'OTHER' && !reason.trim()) {
      setErrorMsg('Please enter a note / reason for your Other Reason break ticket.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await tlApi.startBreak({
        break_type: selectedType,
        reason: reason.trim()
      });

      if (res?.status === 'success' || res?.success) {
        setSuccessMsg(`Break started: ${selectedType}! Leads are paused.`);
        onBreakChange(res.data || res.currentBreak);
        setReason('');
        loadStatus();
        loadHistory();
      } else {
        setErrorMsg(res?.message || 'Failed to start break ticket');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to record break in database');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndBreak = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const res = await tlApi.endBreak();
      if (res?.status === 'success' || res?.success) {
        const durationMins = Math.ceil((res.data?.duration_seconds || 0) / 60);
        setSuccessMsg(`Welcome back! Break ended (${durationMins} mins recorded).`);
        onBreakChange(null);
        if (onBreakEnd) onBreakEnd();
        loadStatus();
        loadHistory();
      } else {
        setErrorMsg(res?.message || 'Failed to end break');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to end break');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTimer = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-inner">
              <Coffee size={20} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2 font-display">
                Staff Break System
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40">
                  Ticket Logging
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                Log your break ticket in database so Team Leaders know your live floor status.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 scrollbar-thin scrollbar-thumb-slate-200">
          {/* Notifications */}
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* ACTIVE BREAK BANNER (IF CURRENTLY ON BREAK) */}
          {activeBreak ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-amber-50/80 to-amber-100/50 border-2 border-amber-400/90 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                    Currently On Break
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-950 bg-amber-200/80 px-3 py-1 rounded-xl border border-amber-300 shadow-2xs">
                  <Timer size={14} className="text-amber-700 animate-spin" />
                  <span>{formatTimer(activeSeconds)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-white/95 p-3.5 border border-amber-200/90 shadow-2xs">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Coffee size={15} className="text-amber-600" />
                    {activeBreak.break_type} Break
                  </span>
                  <span className="text-slate-500 text-[11px] font-mono">
                    Started:{' '}
                    {new Date(activeBreak.start_time).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </span>
                </div>
                {activeBreak.reason && (
                  <p className="text-xs text-slate-600 mt-1.5 italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                    "{activeBreak.reason}"
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleEndBreak}
                disabled={isSubmitting}
                className="w-full py-3 px-4 rounded-2xl font-black text-xs text-white bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:brightness-110 active:scale-98 transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Square size={14} className="fill-white" />
                <span>{isSubmitting ? 'Ending Break...' : 'End Break & Resume Work'}</span>
              </button>
            </div>
          ) : (
            /* START BREAK FORM */
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  Select Break Option / Ticket Reason:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BREAK_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const isSelected = selectedType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedType(opt.id)}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          isSelected
                            ? 'bg-amber-50 border-amber-500 shadow-xs ring-2 ring-amber-500/20'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        <div
                          className={`p-2 rounded-xl shrink-0 ${
                            isSelected
                              ? 'bg-amber-500 text-white shadow-2xs'
                              : 'bg-slate-200/80 text-slate-600'
                          }`}
                        >
                          <Icon size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {opt.label}
                            </span>
                            {isSelected && (
                              <CheckCircle size={14} className="text-amber-600 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-[10px] text-slate-500">{opt.desc}</span>
                            <span className="text-[10px] font-bold text-slate-600 font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200/60">
                              {opt.duration}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Note / Reason Box */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    Note / Ticket Reason:
                  </label>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {selectedType === 'OTHER' ? (
                      <span className="text-rose-600 font-bold">* Mandatory</span>
                    ) : (
                      'Optional'
                    )}
                  </span>
                </div>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    selectedType === 'OTHER'
                      ? 'Please specify your exact reason for taking a break...'
                      : 'e.g. Going for tea with floor team, lunch break, personal stretch...'
                  }
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 font-medium"
                />
              </div>

              <button
                type="button"
                onClick={handleStartBreak}
                disabled={isSubmitting}
                className="w-full py-3 px-4 rounded-2xl font-black text-xs text-white bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:brightness-105 active:scale-98 transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Play size={14} className="fill-white" />
                <span>{isSubmitting ? 'Logging Break Ticket...' : 'Start Break Ticket'}</span>
              </button>
            </div>
          )}

          {/* Today's Break Summary */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <History size={14} className="text-teal-600" />
                Today's Break Summary
              </h4>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700">
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                  {todayStats.totalCount} Breaks
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                  {todayStats.totalMinutes} mins spent
                </span>
              </div>
            </div>

            {/* History Table */}
            {history.length > 0 ? (
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <div className="max-h-40 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="px-3 py-2">Break Type</th>
                        <th className="px-3 py-2">Time (IST)</th>
                        <th className="px-3 py-2">Duration</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {history.map((h, idx) => {
                        const mins = Math.ceil((h.duration_seconds || 0) / 60);
                        const isHActive = h.status === 'ACTIVE';
                        return (
                          <tr key={h.id || idx} className="hover:bg-slate-50/70 transition">
                            <td className="px-3 py-2 font-bold text-slate-900">
                              <div className="flex items-center gap-1.5">
                                <span>{h.break_type}</span>
                                {h.reason && (
                                  <span className="text-[10px] text-slate-400 font-normal truncate max-w-[120px]" title={h.reason}>
                                    · {h.reason}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-slate-500 font-mono">
                              {h.start_time
                                ? new Date(h.start_time).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : '—'}
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-700">
                              {isHActive ? 'Ongoing' : `${mins} min${mins === 1 ? '' : 's'}`}
                            </td>
                            <td className="px-3 py-2">
                              {isHActive ? (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                                  ACTIVE
                                </span>
                              ) : (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                  COMPLETED
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="py-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400">
                No break tickets recorded for today yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
