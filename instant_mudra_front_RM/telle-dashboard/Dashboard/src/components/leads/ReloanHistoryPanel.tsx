import React from 'react';
import { 
  RotateCcw, 
  Sparkles, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  ArrowRight, 
  IndianRupee, 
  BadgePercent, 
  Layers, 
  FileText 
} from 'lucide-react';
import { Loan } from '../../app/data';

interface ReloanHistoryPanelProps {
  loan: Loan;
}

export const ReloanHistoryPanel: React.FC<ReloanHistoryPanelProps> = ({ loan }) => {
  const reloanCycles = loan.reloan_cycles || [];
  const isReloan = Boolean(loan.is_reloan || loan.reloan_cycle || reloanCycles.length > 0);
  const currentCycleCode = loan.reloan_cycle || (reloanCycles.length > 0 ? reloanCycles[reloanCycles.length - 1].cycle : null);

  const getCycleBadgeClass = (cycle: string) => {
    const c = String(cycle || '').toUpperCase();
    if (c.includes('R1')) return 'from-purple-600 to-indigo-600 text-white';
    if (c.includes('R2')) return 'from-blue-600 to-cyan-600 text-white';
    if (c.includes('R3')) return 'from-emerald-600 to-teal-600 text-white';
    if (c.includes('R4')) return 'from-amber-600 to-orange-600 text-white';
    return 'from-teal-600 to-emerald-700 text-white';
  };

  const getStatusBadge = (status: string) => {
    const s = String(status || '').toUpperCase();
    if (['DISBURSED', 'ACTIVE', 'REPAID', 'CLOSED'].includes(s)) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (['SANCTIONED', 'APPROVED'].includes(s)) {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    if (['REJECTED', 'CANCELLED'].includes(s)) {
      return 'bg-teal-50 text-teal-700 border-teal-200';
    }
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div className="rounded-2xl border border-[#e8e3da]/90 bg-white/95 p-4 md:p-5 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] backdrop-blur-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#e8e3da]/70">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-purple-600 to-pink-600 flex items-center justify-center text-white shadow-xs">
            <RotateCcw size={16} />
          </div>
          <div>
            <h3 className="text-sm font-black text-stone-900 tracking-tight flex items-center gap-2">
              Reloan History & Multi-Cycle Breakdown
              {isReloan ? (
                <span className="rounded-full bg-purple-50 border border-purple-200 text-purple-700 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                  ⚡ Active Reloan: {currentCycleCode || 'R1'}
                </span>
              ) : (
                <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                  🌱 Fresh Loan (Cycle R0)
                </span>
              )}
            </h3>
            <p className="text-[11px] text-stone-500 font-medium">
              Track repeat loan cycles (R1, R2, R3...) across disbursement history, approval values, and repayments
            </p>
          </div>
        </div>

        {isReloan && (
          <div className="flex items-center gap-2 text-xs font-bold text-stone-600 bg-[#fcfbf9] px-3 py-1.5 rounded-xl border border-[#e8e3da]">
            <Layers size={13} className="text-purple-600" />
            <span>Total Repeat Cycles: {reloanCycles.length > 0 ? reloanCycles.length : 1}</span>
          </div>
        )}
      </div>

      {isReloan && reloanCycles.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {reloanCycles.map((cycleItem, index) => {
            const isCurrent = cycleItem.is_current || cycleItem.cycle === currentCycleCode || index === reloanCycles.length - 1;
            const cycleCode = cycleItem.cycle || `R${index + 1}`;
            const amount = Number(cycleItem.approved_amount || cycleItem.principal_amount || cycleItem.requested_amount || 0);

            return (
              <div
                key={cycleItem.id || index}
                className={`relative rounded-2xl border p-4 transition-all duration-200 ${
                  isCurrent
                    ? 'border-purple-300 bg-gradient-to-br from-purple-50/40 via-white to-pink-50/30 shadow-xs ring-2 ring-purple-400/20'
                    : 'border-[#e8e3da]/80 bg-[#fcfbf9] hover:bg-white hover:border-stone-300'
                }`}
              >
                {/* Header with Cycle Badge & Status */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#e8e3da]/60">
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-black shadow-2xs bg-gradient-to-r ${getCycleBadgeClass(cycleCode)}`}>
                      ⚡ {cycleCode}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-purple-100 text-purple-800 text-[10px] font-extrabold px-2 py-0.5 border border-purple-200">
                        Current Active
                      </span>
                    )}
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${getStatusBadge(cycleItem.status)}`}>
                    {cycleItem.status}
                  </span>
                </div>

                {/* Amount & Loan Details */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white border border-[#e8e3da]/70 p-2.5">
                    <p className="text-[10px] font-bold uppercase text-stone-500">Loan Amount</p>
                    <p className="text-base font-black text-stone-900 mt-0.5">
                      ₹{amount > 0 ? amount.toLocaleString('en-IN') : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-[#e8e3da]/70 p-2.5">
                    <p className="text-[10px] font-bold uppercase text-stone-500">Tenure & Rate</p>
                    <p className="text-xs font-black text-stone-900 mt-1">
                      {cycleItem.tenure_days || 30} Days @ {cycleItem.interest_rate || 1.0}%/day
                    </p>
                  </div>
                </div>

                {/* Meta details: Loan No / Reference & Date */}
                <div className="mt-3 space-y-1.5 text-xs text-stone-600 font-medium">
                  {cycleItem.reloan_number && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-stone-400">Account / App Ref:</span>
                      <span className="font-mono font-bold text-stone-800">{cycleItem.reloan_number}</span>
                    </div>
                  )}
                  {cycleItem.applied_on && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-stone-400">Date Recorded:</span>
                      <span className="font-semibold text-stone-800">{cycleItem.applied_on}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : isReloan ? (
        /* Single Reloan Lead without prior history */
        <div className="mt-3.5 rounded-2xl border border-purple-200 bg-gradient-to-r from-purple-50/70 via-white to-pink-50/50 p-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1.5 rounded-xl text-xs font-black shadow-2xs bg-gradient-to-r ${getCycleBadgeClass(currentCycleCode || 'R1')}`}>
                ⚡ RELOAN {currentCycleCode || 'R1'}
              </span>
              <div>
                <p className="text-xs font-extrabold text-stone-900">
                  Current Loan Application is in Reloan Cycle ({currentCycleCode || 'R1'})
                </p>
                <p className="text-[11px] text-stone-500 font-medium mt-0.5">
                  Requested / Approved Amount: ₹{Number(loan.loanAmount || loan.requested_amount || 0).toLocaleString('en-IN')} • Previous Loan ID: {loan.previous_loan_id || 'Ref Disbursed'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-purple-100 text-purple-800 border border-purple-200">
              <Sparkles size={12} /> Active Cycle {currentCycleCode || 'R1'}
            </span>
          </div>
        </div>
      ) : (
        /* Fresh / Initial Loan (R0) */
        <div className="mt-3.5 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/50 via-white to-teal-50/40 p-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                <Sparkles size={18} />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                  First-Time Applicant (Cycle R0 / Initial Application)
                  <span className="rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 border border-emerald-300">
                    Fresh Lead
                  </span>
                </h4>
                <p className="text-[11px] text-stone-500 font-medium mt-0.5">
                  This borrower is on their first loan cycle. When repeat loans are applied after repayment, subsequent cycles (R1, R2, R3...) will automatically appear here with detailed approval values, repayment track, and history.
                </p>
              </div>
            </div>
            <div className="text-right sm:shrink-0">
              <span className="text-[11px] font-mono font-bold text-stone-500 bg-white px-2.5 py-1 rounded-lg border border-stone-200">
                Next Cycle: R1
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

