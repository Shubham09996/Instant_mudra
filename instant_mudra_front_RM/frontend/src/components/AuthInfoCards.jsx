import React from 'react';
import { Clock, Zap, ShieldCheck, AlertCircle } from 'lucide-react';

export default function AuthInfoCards() {
  return (
    <div className="w-full max-w-[460px] mx-auto mt-6 space-y-3.5">
      
      {/* 3-Column Unified Metric Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_4px_20px_-10px_rgba(15,23,42,0.04)] px-3 py-3.5 sm:px-4 sm:py-4 grid grid-cols-3 divide-x divide-slate-100 text-center">
        
        {/* Col 1: Avg Approval */}
        <div className="flex flex-col items-center justify-center px-1">
          <div className="flex items-center gap-1.5 text-slate-800 font-extrabold text-xs sm:text-sm">
            <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>4 min</span>
          </div>
          <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
            AVG APPROVAL
          </span>
        </div>

        {/* Col 2: Paperless */}
        <div className="flex flex-col items-center justify-center px-1">
          <div className="flex items-center gap-1.5 text-slate-800 font-extrabold text-xs sm:text-sm">
            <Zap className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500 shrink-0" />
            <span>100%</span>
          </div>
          <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
            PAPERLESS
          </span>
        </div>

        {/* Col 3: RBI Partner */}
        <div className="flex flex-col items-center justify-center px-1">
          <div className="flex items-center gap-1.5 text-slate-800 font-extrabold text-xs sm:text-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>RBI Partner</span>
          </div>
          <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
            REGULATED
          </span>
        </div>

      </div>

      {/* Safety Note Alert Box */}
      <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3 sm:p-3.5 flex items-start gap-2.5 text-[11px] sm:text-xs text-[#92400E] leading-relaxed">
        <div className="w-4 h-4 rounded-full border border-[#D97706] text-[#D97706] flex items-center justify-center shrink-0 mt-0.5 font-bold text-[10px]">
          !
        </div>
        <div>
          <span className="font-extrabold text-[#78350F]">Safety Note: </span>
          <span className="text-[#92400E]">
            Never pay cash or transfer funds to personal accounts. Friendly Salary never charges upfront approval fees.
          </span>
        </div>
      </div>

    </div>
  );
}
