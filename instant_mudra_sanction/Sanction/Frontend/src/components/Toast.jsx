import React, { useState, useEffect, createContext, useContext } from 'react';
import { CheckCircle2, AlertCircle, Info, X, Bell, ArrowRight, Clock } from 'lucide-react';
import { playSanctionAcceptedSound } from '../utils/notificationSound';

const ToastContext = createContext(null);

let globalToastHandler = null;

export const toast = (msg) => globalToastHandler && globalToastHandler('info', typeof msg === 'string' ? msg : (msg?.message || String(msg)));
toast.success = (msg) => globalToastHandler && globalToastHandler('success', typeof msg === 'string' ? msg : (msg?.message || String(msg)));
toast.error = (msg) => globalToastHandler && globalToastHandler('error', typeof msg === 'string' ? msg : (msg?.message || String(msg)));
toast.info = (msg) => globalToastHandler && globalToastHandler('info', typeof msg === 'string' ? msg : (msg?.message || String(msg)));
toast.sanctionAccepted = ({ name, leadId }) => {
  try {
    playSanctionAcceptedSound();
  } catch {}
  if (globalToastHandler) {
    globalToastHandler(
      'sanction_accepted',
      `Sanction Accepted: ${name || 'Borrower'} (${leadId || 'N/A'})`,
      { name: name || 'Borrower', leadId: leadId || 'N/A' },
      10000
    );
  }
};
toast.holdReminder = ({ name, leadId, holdUntil, notes, id }) => {
  try {
    playSanctionAcceptedSound();
  } catch {}
  if (globalToastHandler) {
    globalToastHandler(
      'hold_reminder',
      `Hold Reminder: ${name || 'Applicant'} (${leadId || 'N/A'})`,
      { name: name || 'Applicant', leadId: leadId || 'N/A', holdUntil, notes, id },
      15000
    );
  }
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    globalToastHandler = (type, message, payload = null, duration = 4000) => {
      if (!message) return;
      const id = Date.now() + Math.random().toString(36).slice(2, 6);
      setToasts((prev) => [...prev, { id, type, message, payload }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    };

    // Replace native window.alert with beautiful UI toast
    if (typeof window !== 'undefined') {
      window.alert = (msg) => {
        if (!msg) return;
        const str = String(msg);
        if (str.includes('✓') || str.toLowerCase().includes('success')) {
          toast.success(str.replace(/^✓\s*/, ''));
        } else if (str.toLowerCase().includes('error') || str.toLowerCase().includes('failed') || str.toLowerCase().includes('invalid')) {
          toast.error(str);
        } else {
          toast.info(str);
        }
      };
    }

    return () => {
      globalToastHandler = null;
    };
  }, []);

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Toast Container Top-Right */}
      <div className="fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm sm:max-w-md w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border shadow-2xl backdrop-blur-md transition-all animate-in slide-in-from-top-4 fade-in duration-200 ${
              t.type === 'sanction_accepted'
                ? 'bg-gradient-to-br from-emerald-950 via-[#064e3b] to-slate-950 border-emerald-400/80 text-white ring-2 ring-emerald-500/30'
                : t.type === 'hold_reminder'
                ? 'bg-gradient-to-br from-amber-950 via-[#451a03] to-slate-950 border-amber-400/80 text-white ring-2 ring-amber-500/40'
                : t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : t.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                : 'bg-slate-900/90 border-slate-700/60 text-slate-100'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {t.type === 'sanction_accepted' && (
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                  <Bell size={16} className="animate-bounce" />
                </div>
              )}
              {t.type === 'hold_reminder' && (
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                  <Clock size={16} className="animate-spin" style={{ animationDuration: '4s' }} />
                </div>
              )}
              {t.type === 'success' && <CheckCircle2 size={17} className="text-emerald-400" />}
              {t.type === 'error' && <AlertCircle size={17} className="text-rose-400" />}
              {t.type === 'info' && <Info size={17} className="text-teal-400" />}
            </div>

            <div className="text-xs font-semibold leading-relaxed flex-1">
              {t.type === 'sanction_accepted' ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-[11px] text-emerald-300 uppercase tracking-wide">
                    <span>Sanction Letter Accepted!</span>
                    <span className="ml-auto text-[9px] font-mono bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 rounded text-emerald-200">
                      LIVE
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-100">
                    Customer <span className="font-bold text-white underline decoration-emerald-400/60">{t.payload?.name || 'Borrower'}</span> has officially accepted the Sanction Letter.
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="font-mono text-[11px] font-bold bg-black/40 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30">
                      {t.payload?.leadId}
                    </span>
                    {t.payload?.leadId && (
                      <a
                        href={`#/leads/${encodeURIComponent(String(t.payload.leadId).replace(/^LEAD-?/i, ''))}`}
                        className="text-[11px] font-bold text-teal-300 hover:text-white flex items-center gap-1 transition-colors underline underline-offset-2"
                      >
                        <span>View Lead</span>
                        <ArrowRight size={11} />
                      </a>
                    )}
                  </div>
                </div>
              ) : t.type === 'hold_reminder' ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-[11px] text-amber-300 uppercase tracking-wide">
                    <Bell size={12} className="animate-bounce" />
                    <span>Hold Period Expired / Reminder Due</span>
                    <span className="ml-auto text-[9px] font-mono bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 rounded text-amber-200">
                      REMINDER
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-100">
                    Hold review time for <span className="font-bold text-white underline decoration-amber-400/60">{t.payload?.name || 'Applicant'}</span> has arrived!
                  </div>
                  {t.payload?.holdUntil && (
                    <div className="text-[10px] text-amber-200/90 font-mono">
                      Scheduled: {String(t.payload.holdUntil).slice(0, 16).replace('T', ' ')}
                    </div>
                  )}
                  {t.payload?.notes && (
                    <div className="text-[11px] text-amber-100/90 bg-black/30 p-1.5 rounded-lg border border-amber-500/20 font-sans">
                      <span className="font-bold text-amber-300">Notes:</span> {t.payload.notes}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <span className="font-mono text-[11px] font-bold bg-black/40 text-amber-300 px-2 py-0.5 rounded border border-amber-500/30">
                      {t.payload?.leadId}
                    </span>
                    {t.payload?.leadId && (
                      <a
                        href={`#/lead-detail/${encodeURIComponent(String(t.payload.leadId))}`}
                        className="text-[11px] font-bold text-amber-300 hover:text-white flex items-center gap-1 transition-colors underline underline-offset-2 ml-auto"
                      >
                        <span>Open Lead</span>
                        <ArrowRight size={11} />
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                t.message
              )}
            </div>

            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer transition-colors"
              title="Close notification"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext) || toast;
}
