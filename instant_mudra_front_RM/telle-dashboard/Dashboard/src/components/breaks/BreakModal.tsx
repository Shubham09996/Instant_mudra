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
  Smile
} from 'lucide-react';
import { toast } from 'sonner';

interface BreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeBreak: any;
  onBreakChange: (newBreak: any) => void;
  apiFetch: (url: string, options?: any) => Promise<any>;
}

const BREAK_OPTIONS = [
  { id: 'TEA', label: 'Tea Break', icon: Coffee, duration: '10 - 15 mins', color: 'amber', desc: 'Quick tea refresh' },
  { id: 'COFFEE', label: 'Coffee Break', icon: Coffee, duration: '10 - 15 mins', color: 'orange', desc: 'Coffee & quick stretch' },
  { id: 'LUNCH', label: 'Lunch Break', icon: Utensils, duration: '30 - 45 mins', color: 'emerald', desc: 'Afternoon meal' },
  { id: 'BIO', label: 'Washroom / Bio Break', icon: Activity, duration: '5 - 10 mins', color: 'blue', desc: 'Quick personal bio break' },
  { id: 'MEETING', label: 'Team Meeting / TL Discussion', icon: Users, duration: '15 - 30 mins', color: 'purple', desc: 'Internal discussion' },
  { id: 'PERSONAL', label: 'Short Personal Break', icon: Smile, duration: '5 - 10 mins', color: 'teal', desc: 'Rest eyes / hydration' },
  { id: 'OTHER', label: 'Other Reason (Ticket)', icon: FileText, duration: 'Custom', color: 'slate', desc: 'Specify reason below' },
];

export const BreakModal: React.FC<BreakModalProps> = ({
  isOpen,
  onClose,
  activeBreak,
  onBreakChange,
  apiFetch
}) => {
  const [selectedType, setSelectedType] = useState<string>('TEA');
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [history, setHistory] = useState<any[]>([]);
  const [todayStats, setTodayStats] = useState<{ totalCount: number; totalMinutes: number }>({ totalCount: 0, totalMinutes: 0 });
  const [activeSeconds, setActiveSeconds] = useState<number>(0);

  // Timer for active break
  useEffect(() => {
    let timer: any = null;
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
            // Slight clock skew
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

  // Fetch status and history when modal opens
  useEffect(() => {
    if (!isOpen) return;
    loadStatus();
    loadHistory();
  }, [isOpen]);

  const parseResponse = async (res: any) => {
    if (!res) return null;
    if (typeof res.json === 'function') {
      try {
        return await res.json();
      } catch (_) {
        return null;
      }
    }
    return res;
  };

  const loadStatus = async () => {
    try {
      const res = await apiFetch('/telecaller/break/status');
      const data = await parseResponse(res);
      if (data?.status === 'success') {
        if (data.onBreak && data.currentBreak) {
          onBreakChange(data.currentBreak);
        } else {
          onBreakChange(null);
        }
        if (data.todayStats) {
          setTodayStats({
            totalCount: data.todayStats.totalCount || 0,
            totalMinutes: data.todayStats.totalMinutes || 0
          });
        }
      }
    } catch (err) {
      console.warn('[BreakModal] loadStatus error:', err);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await apiFetch('/telecaller/break/history');
      const data = await parseResponse(res);
      if (data?.status === 'success' && Array.isArray(data.data)) {
        setHistory(data.data);
      }
    } catch (err) {
      console.warn('[BreakModal] loadHistory error:', err);
    }
  };

  const handleStartBreak = async () => {
    if (selectedType === 'OTHER' && !reason.trim()) {
      toast.error('Please enter a note / reason for your break ticket.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch('/telecaller/break/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          break_type: selectedType,
          reason: reason.trim()
        })
      });

      const data = await parseResponse(res);

      if (data?.status === 'success') {
        toast.success(`Break started: ${selectedType}! Leads are paused.`);
        onBreakChange(data.data);
        setReason('');
        loadStatus();
        loadHistory();
      } else {
        toast.error(data?.message || 'Failed to start break');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record break in database');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndBreak = async () => {
    setIsSubmitting(true);
    try {
      const res = await apiFetch('/telecaller/break/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });

      const data = await parseResponse(res);

      if (data?.status === 'success') {
        const durationMins = Math.ceil((data.data?.duration_seconds || 0) / 60);
        toast.success(`Welcome back! Break ended (${durationMins} mins recorded).`);
        onBreakChange(null);
        loadStatus();
        loadHistory();
      } else {
        toast.error(data?.message || 'Failed to end break');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to end break');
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
        className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-b border-slate-700/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Coffee size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                Staff Break System
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40">
                  Ticket Logging
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">Log your break ticket in DB so supervisors know your availability.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-5 no-scrollbar flex-1">
          {/* ACTIVE BREAK BANNER (IF CURRENTLY ON BREAK) */}
          {activeBreak ? (
            <div className="p-4 rounded-xl bg-amber-50 border-2 border-amber-400/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                    Currently On Break
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-950 bg-amber-200/70 px-2.5 py-1 rounded-lg border border-amber-300">
                  <Timer size={14} className="text-amber-700 animate-spin" />
                  <span>{formatTimer(activeSeconds)}</span>
                </div>
              </div>

              <div className="rounded-lg bg-white/90 p-3 border border-amber-200/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">
                    {activeBreak.break_type} Break
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Started at: {activeBreak.start_time_formatted || (activeBreak.start_time ? (() => {
                      let d = new Date(activeBreak.start_time);
                      if (d.getTime() > Date.now()) {
                        d = new Date(d.getTime() - 5.5 * 60 * 60 * 1000);
                      }
                      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                    })() : '--:--:--')}
                  </span>
                </div>
                {activeBreak.reason && (
                  <p className="text-xs text-slate-600 mt-1 italic">
                    "{activeBreak.reason}"
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleEndBreak}
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:brightness-110 active:scale-98 transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                  Select Break Reason / Ticket:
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
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          isSelected
                            ? 'bg-amber-50/80 border-amber-500 shadow-xs ring-1 ring-amber-500/30'
                            : 'bg-slate-50/80 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className={`p-1.5 rounded-lg shrink-0 ${
                          isSelected ? 'bg-amber-500 text-white shadow-2xs' : 'bg-slate-200 text-slate-600'
                        }`}>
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
                          <div className="flex items-center justify-between mt-0.5">
                            <span className="text-[10px] text-slate-500">{opt.desc}</span>
                            <span className="text-[10px] font-bold text-slate-600 font-mono">{opt.duration}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional / Mandatory Note Input */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Break Ticket Note {selectedType === 'OTHER' ? <span className="text-rose-500">*</span> : <span className="text-slate-400 font-normal">(Optional)</span>}:
                </label>
                <input
                  type="text"
                  placeholder={selectedType === 'OTHER' ? 'Specify break reason (Required)...' : 'Add custom note for team leader (e.g. heading for tea with team)...'}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500 focus:bg-white transition"
                />
              </div>

              <button
                type="button"
                onClick={handleStartBreak}
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700 hover:brightness-110 active:scale-98 transition shadow-md shadow-amber-900/10 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Play size={14} className="fill-white" />
                <span>{isSubmitting ? 'Starting Break...' : `Start ${selectedType} Break`}</span>
              </button>
            </div>
          )}

          {/* TODAY'S BREAK SUMMARY & RECENT LOGS */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Clock size={14} className="text-slate-500" />
                Today's Break Summary
              </span>
              <div className="flex items-center gap-2 text-xs">
                <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-md border border-slate-200 text-[11px]">
                  Total Breaks: <strong>{todayStats.totalCount}</strong>
                </span>
                <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-md border border-slate-200 text-[11px]">
                  Duration: <strong>{todayStats.totalMinutes} mins</strong>
                </span>
              </div>
            </div>

            {history.length > 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600">
                      <th className="px-3 py-1.5 text-left font-bold">TYPE</th>
                      <th className="px-3 py-1.5 text-left font-bold">START</th>
                      <th className="px-3 py-1.5 text-left font-bold">END</th>
                      <th className="px-3 py-1.5 text-right font-bold">DURATION</th>
                      <th className="px-3 py-1.5 text-center font-bold">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.slice(0, 5).map((h) => {
                      const mins = Math.ceil((h.duration_seconds || 0) / 60);
                      const isAct = h.status === 'ACTIVE';
                      return (
                        <tr key={h.id} className="hover:bg-slate-100/50">
                          <td className="px-3 py-1.5 font-bold text-slate-800">
                            {h.break_type}
                            {h.reason && <span className="block text-[10px] text-slate-400 font-normal italic truncate max-w-[120px]">{h.reason}</span>}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">
                            {h.start_formatted || (() => {
                              let d = new Date(h.start_time);
                              if (d.getTime() > Date.now()) d = new Date(d.getTime() - 5.5 * 60 * 60 * 1000);
                              return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
                            })()}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">
                            {h.end_formatted || (h.end_time ? (() => {
                              let d = new Date(h.end_time);
                              if (d.getTime() > Date.now()) d = new Date(d.getTime() - 5.5 * 60 * 60 * 1000);
                              return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
                            })() : '—')}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-slate-700">
                            {isAct ? 'Running...' : `${mins} min${mins === 1 ? '' : 's'}`}
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <span className={`px-2 py-0.2 rounded-full text-[9px] font-black uppercase ${
                              isAct ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {h.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic text-center py-2">No break records yet for today.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
