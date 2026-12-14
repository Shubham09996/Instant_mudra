import React, { useMemo } from 'react';
import { X, Clock, AlertTriangle, Eye, CheckCircle2 } from 'lucide-react';
import { InactivityWatchdogCaller } from '../../types/tl';
import { TelecallerLiveBadge } from './TelecallerLiveBadge';

interface InactivityWatchdogModalProps {
  isOpen: boolean;
  onClose: () => void;
  callers: InactivityWatchdogCaller[];
  idleAlertCount: number;
  onInspectCaller: (telecallerId: number) => void;
  isCreditTL?: boolean;
}

const formatInactivity = (mins: number) => {
  if (mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

export const InactivityWatchdogModal: React.FC<InactivityWatchdogModalProps> = ({
  isOpen,
  onClose,
  callers = [],
  idleAlertCount,
  onInspectCaller,
  isCreditTL = false
}) => {
  if (!isOpen) return null;

  // Deduplicate and filter out supervisors/TLs to only show actual floor loan officers
  const uniqueCallers = useMemo(() => {
    const map = new Map<number, InactivityWatchdogCaller>();
    for (const c of callers) {
      if (!c || !c.id) continue;
      const role = String(c.role || '').toUpperCase();
      if (role.includes('LEADER') || role === 'TL' || role === 'ADMIN' || role === 'SUPERADMIN' || role.includes('MANAGER')) {
        continue;
      }
      if (isCreditTL && !role.includes('CREDIT') && role !== 'UNDERWRITER') {
        continue;
      }
      if (!map.has(c.id)) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values());
  }, [callers, isCreditTL]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in text-slate-800">
      <div className="bg-white w-full max-w-3xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-float-up max-h-[92vh] sm:max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 bg-slate-50/90 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-100 flex-shrink-0 shadow-2xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="truncate">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black text-slate-900 font-display truncate">
                  {isCreditTL ? 'Credit Underwriter Inactivity Watchdog' : 'Floor Inactivity Watchdog'}
                </h3>
                {idleAlertCount > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                    {idleAlertCount} Inactive &gt; 45m
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    All Officers Active
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate hidden sm:block font-medium">
                {isCreditTL
                  ? 'Real-time tracking of credit underwriters with no CAM calculations, document reviews, or lead status updates'
                  : 'Real-time tracking of loan officers with no CRM status updates, credit submissions, or lead notes'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content list */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-3 flex-1 scrollbar-thin scrollbar-thumb-slate-200">
          {uniqueCallers.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3 border border-emerald-100">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                {isCreditTL ? 'No Inactive Credit Underwriters Found' : 'No Inactive Loan Officers Found'}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {isCreditTL
                  ? 'All supervised credit underwriters are actively reviewing loan files on the floor.'
                  : 'All branch telecallers and loan officers are actively engaged with leads on the floor.'}
              </p>
            </div>
          ) : (
            uniqueCallers.map((tc) => {
              const idleMins = Math.max(0, Number(tc.idleMinutes ?? tc.minutes_since_touch ?? (tc.idle_seconds ? Math.round(tc.idle_seconds / 60) : 0)));
              const isCritical = tc.isIdleAlert || idleMins >= 45;
              const isWarning = !isCritical && idleMins >= 30;
              const completedCount = tc.leadsCompletedToday ?? tc.completedCallsToday ?? 0;
              const liveStatus = tc.liveStatus || (tc.status === 'ONLINE' ? 'ONLINE' : tc.status === 'IDLE' ? 'IDLE' : 'OFFLINE');

              return (
                <div
                  key={tc.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isCritical
                      ? 'bg-rose-50/50 border-rose-200/80 shadow-2xs'
                      : isWarning
                      ? 'bg-amber-50/50 border-amber-200/80'
                      : 'bg-slate-50/60 border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-slate-900 text-sm font-display truncate">{tc.name}</span>
                      <TelecallerLiveBadge status={liveStatus} />
                      {tc.role && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                          {tc.role === 'CREDIT' ? 'Credit Officer' : tc.role}
                        </span>
                      )}
                      <span className="text-xs text-slate-400 font-mono">ID: {tc.id}</span>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center gap-3">
                      <span>{tc.phone || '—'}</span>
                      <span>•</span>
                      <span>
                        {isCreditTL ? 'Files Cleared Today' : 'Leads Completed Today'}:{' '}
                        <strong className="text-slate-800 font-bold">{completedCount}</strong>
                      </span>
                    </div>

                    {tc.lastNote ? (
                      <div className="text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded-md border border-slate-200 mt-1 max-w-md truncate">
                        Last CRM Action {tc.lastMode ? `(${tc.lastMode})` : ''}:{' '}
                        <span className="text-slate-700 italic font-medium">{tc.lastNote}</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic">No notes or status updates logged today</div>
                    )}
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-auto shrink-0">
                    <div className="text-right">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        {isCreditTL ? 'Credit Inactivity' : 'CRM Inactivity'}
                      </div>
                      <div
                        className={`text-lg font-black tabular-nums flex items-center justify-end gap-1 ${
                          isCritical
                            ? 'text-rose-600'
                            : isWarning
                            ? 'text-amber-600'
                            : 'text-slate-700'
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>{formatInactivity(idleMins)}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium">
                        {idleMins > 0 ? `${formatInactivity(idleMins)} since last CRM action` : 'Active just now'}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        onInspectCaller(tc.id);
                        onClose();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect Leads</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
