import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  PhoneCall,
  Layers,
  Clock,
  CheckCircle2,
  PhoneForwarded,
  XCircle,
  HelpCircle,
  ArrowRight,
  Activity,
  Sparkles
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';

interface CallingDispositionPageProps {
  onNavigateTab?: (tab: string, filter?: any) => void;
}

export const CallingDispositionPage: React.FC<CallingDispositionPageProps> = ({ onNavigateTab }) => {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tl-calling-monitoring'],
    queryFn: () => tlApi.getCallingMonitoring(),
    refetchInterval: 20000
  });

  const agents = data?.agents || [];
  const dispositions = data?.dispositions || [];

  const totalCalls = dispositions.reduce((acc: number, d: any) => acc + Number(d.count || 0), 0);
  const totalSeconds = dispositions.reduce((acc: number, d: any) => acc + Number(d.totalSeconds || 0), 0);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1 font-mono">
              <Activity className="w-3 h-3 text-teal-600" /> Dept 01 · Telecalling Operations
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <Layers className="w-5 h-5 text-teal-600" />
            Telecaller Disposition &amp; Outreach Engagement Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Breakdown of outreach calls logged by your branch telecallers (Interested, Callback, RNR, Not Interested)
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition cursor-pointer shadow-2xs"
        >
          Refresh Dispositions
        </button>
      </div>

      {/* High-level stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Total Calls Logged
          </span>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {totalCalls} Calls
          </div>
          <p className="text-[11px] text-teal-700 font-semibold mt-1">
            Logged across branch agents
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Total Talk Time
          </span>
          <div className="text-2xl font-black text-teal-800 font-mono">
            {Math.round(totalSeconds / 60)} Mins
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Avg {totalCalls > 0 ? Math.round(totalSeconds / totalCalls) : 0}s per call
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Active Calling Agents
          </span>
          <div className="text-2xl font-black text-emerald-700 font-mono">
            {agents.length} Agents
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Supervised under TL
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Conversion Positive
          </span>
          <div className="text-2xl font-black text-teal-800 font-mono">
            {dispositions.find((d: any) => d.call_disposition === 'INTERESTED')?.count || 0}
          </div>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            Interested leads advanced
          </p>
        </div>
      </div>

      {/* Disposition Breakdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-2xs">
          <h3 className="font-extrabold text-sm text-slate-900 mb-4 font-display">
            Disposition Category Distribution
          </h3>
          <div className="space-y-3.5">
            {dispositions.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No call dispositions logged yet.</p>
            ) : (
              dispositions.map((d: any) => {
                const pct = totalCalls > 0 ? Math.round((Number(d.count) / totalCalls) * 100) : 0;
                return (
                  <div key={d.call_disposition} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-slate-800">{d.call_disposition}</span>
                      <span className="font-semibold text-slate-900 font-mono">{d.count} calls ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-teal-500 to-emerald-500 h-2.5 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Assigned Calling Agents Table */}
        <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-2xs">
          <h3 className="font-extrabold text-sm text-slate-900 mb-4 font-display">
            Assigned Telecallers Live Status
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {agents.map((ag: any) => (
              <div key={ag.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900 text-[13px]">{ag.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono">{ag.email}</div>
                </div>
                <div className="text-right">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    ag.live_status === 'ONLINE'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : ag.live_status === 'IDLE'
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {ag.live_status || 'OFFLINE'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
