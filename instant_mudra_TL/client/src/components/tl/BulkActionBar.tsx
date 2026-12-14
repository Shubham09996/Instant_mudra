import React from 'react';
import { CheckSquare, UserCheck, X } from 'lucide-react';
import { TelecallerCaseloadItem } from '../../types/tl';

interface BulkActionBarProps {
  selectedCount: number;
  onClear: () => void;
  onOpenReassignModal: () => void;
  telecallers: TelecallerCaseloadItem[];
  onQuickReassign: (targetTelecallerId: number) => void;
  isReassigning?: boolean;
}

export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  selectedCount,
  onClear,
  onOpenReassignModal,
  telecallers,
  onQuickReassign,
  isReassigning = false
}) => {
  if (selectedCount === 0) return null;

  // Sort telecallers: online first, then idle, then offline
  const isStaffOnline = (tc: TelecallerCaseloadItem) =>
    Boolean(tc.activeNow || tc.isOnline || tc.liveStatus === 'ONLINE' || (tc as any).live_status === 'ONLINE');
  const isStaffIdle = (tc: TelecallerCaseloadItem) =>
    Boolean(tc.liveStatus === 'IDLE' || (tc as any).live_status === 'IDLE');

  const onlineCount = telecallers.filter(isStaffOnline).length;
  const sortedTelecallers = [...telecallers].sort((a, b) => {
    const aVal = isStaffOnline(a) ? 2 : isStaffIdle(a) ? 1 : 0;
    const bVal = isStaffOnline(b) ? 2 : isStaffIdle(b) ? 1 : 0;
    if (bVal !== aVal) return bVal - aVal;
    return a.name.localeCompare(b.name);
  });

  return (
    <div className="fixed bottom-3 left-3 right-3 sm:bottom-7 sm:left-1/2 sm:-translate-x-1/2 z-50 animate-float-up w-auto sm:w-full sm:max-w-2xl px-0 sm:px-4">
      <div className="bg-white border border-teal-500/30 shadow-2xl rounded-2xl p-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ring-1 ring-teal-500/10">
        {/* Count display & mobile close button */}
        <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 sm:p-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white font-black text-xs shadow-md shadow-teal-900/20 flex items-center gap-1.5 font-display">
              <CheckSquare className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
              <span>{selectedCount}</span>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 font-display">
                <span>{selectedCount} Lead{selectedCount > 1 ? 's' : ''} Selected</span>
                <span className="text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                  Batch
                </span>
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium hidden xs:block">
                Reassign to any panel / department officer for instant processing
              </div>
            </div>
          </div>

          {/* Close button on mobile top right */}
          <button
            onClick={onClear}
            className="p-1.5 sm:hidden text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Clear Selection"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick action controls */}
        <div className="flex items-center gap-2">
          {/* Quick Staff Dropdown */}
          <select
            onChange={(e) => {
              const val = Number(e.target.value);
              if (val) onQuickReassign(val);
            }}
            defaultValue=""
            disabled={isReassigning || telecallers.length === 0}
            className="flex-1 sm:flex-initial bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-medium text-slate-700 focus:outline-none focus:border-teal-500 max-w-full sm:max-w-[220px] cursor-pointer shadow-2xs disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {telecallers.length === 0 ? (
              <option value="" disabled>⚠️ No staff available</option>
            ) : (
              <>
                <option value="" disabled>⚡ Quick Assign ({onlineCount} Online)...</option>
                {sortedTelecallers.map((tc) => {
                  const isOnline = isStaffOnline(tc);
                  const isIdle = isStaffIdle(tc);
                  const icon = isOnline ? '🟢' : isIdle ? '🟡' : '⚪';
                  return (
                    <option key={tc.id} value={tc.id}>
                      {icon} {tc.name} ({tc.role || 'Staff'}) · {tc.activeLeadsCount ?? tc.totalAssigned ?? 0}
                    </option>
                  );
                })}
              </>
            )}
          </select>

          {/* Full Reassign Modal Button */}
          <button
            onClick={onOpenReassignModal}
            disabled={isReassigning}
            className="px-3 sm:px-4 py-1.5 sm:py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-95"
          >
            <UserCheck className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
            <span>Reassign</span>
          </button>

          {/* Clear selection (desktop) */}
          <button
            onClick={onClear}
            className="hidden sm:inline-flex p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Clear Selection"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
