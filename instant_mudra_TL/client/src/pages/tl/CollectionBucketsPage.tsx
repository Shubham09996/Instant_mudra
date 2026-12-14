import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Coins,
  Calendar,
  AlertCircle,
  CheckCircle2,
  PhoneCall,
  Clock,
  ArrowRight,
  RefreshCw,
  UserCheck,
  BadgeCheck,
  Eye
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';

interface CollectionBucketsPageProps {
  onNavigateTab?: (tab: string, filter?: any) => void;
}

export const CollectionBucketsPage: React.FC<CollectionBucketsPageProps> = ({ onNavigateTab }) => {
  const [inspectingLeadId, setInspectingLeadId] = useState<string | number | null>(null);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tl-collection-monitoring'],
    queryFn: () => tlApi.getCollectionMonitoring(),
    refetchInterval: 20000
  });

  const officers = data?.officers || [];
  const records = data?.records || [];

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  const dpd1_30 = records.filter((r: any) => ((r.days_overdue >= 1 && r.days_overdue <= 30) || (r.days_overdue === 0 && Number(r.balance_due) > 0)));
  const dpd31_60 = records.filter((r: any) => r.days_overdue >= 31 && r.days_overdue <= 60);
  const dpd60_plus = records.filter((r: any) => r.days_overdue > 60);

  const totalRecovered = Math.max(Number(data?.today_recovered || 0), records.reduce((acc: number, r: any) => acc + Number(r.amount_received || 0), 0));
  const totalDue = records.reduce((acc: number, r: any) => acc + Number(r.balance_due || r.amount || 0), 0);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1 font-mono">
              <Coins className="w-3 h-3 text-amber-600" /> Dept 05 · Collections &amp; Recovery Management
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <Coins className="w-5 h-5 text-amber-600" />
            Collection DPD Buckets &amp; Recovery Reconciliation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Monitor 1–30, 31–60, 60+ DPD buckets, PTP promises, and daily recovered cash under your assigned officers
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 transition cursor-pointer shadow-2xs flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Recovery
        </button>
      </div>

      {/* DPD Buckets Overview Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Bucket 1: 1–30 DPD
          </span>
          <div className="text-2xl font-black text-amber-700">
            {dpd1_30.length} Accounts
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Early delinquency follow-up
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Bucket 2: 31–60 DPD
          </span>
          <div className="text-2xl font-black text-orange-600">
            {dpd31_60.length} Accounts
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Escalated tele-calling &amp; field visits
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Bucket 3: 60+ DPD
          </span>
          <div className="text-2xl font-black text-rose-600">
            {dpd60_plus.length} Accounts
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            High-risk / legal recovery stage
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Cash Recovered Today
          </span>
          <div className="text-2xl font-black text-teal-700">
            {formatInr(totalRecovered)}
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            Balance Due: {formatInr(totalDue)}
          </p>
        </div>
      </div>

      {/* Collection Accounts Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Active Collection Cases &amp; PTP Tracking ({records.length})
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            Assigned to your branch collection officers
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Borrower Customer</th>
                <th className="py-3 px-3">Days Overdue (DPD)</th>
                <th className="py-3 px-3">Balance Due</th>
                <th className="py-3 px-3">Recovered Amount</th>
                <th className="py-3 px-3">Due / PTP Date</th>
                <th className="py-3 px-3">Assigned Agent</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No active collection cases assigned to your branch officers.
                  </td>
                </tr>
              ) : (
                records.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900">{r.customer_name || 'Borrower'}</span>
                        {(r.lead_id || r.lead_number || r.user_id) && (
                          <button
                            onClick={() => setInspectingLeadId(r.lead_number || r.lead_id || r.user_id)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                            title="View Complete Lead Profile"
                          >
                            <Eye className="w-2.5 h-2.5 text-teal-600" />
                            <span>View Lead</span>
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">{r.collection_id || r.invoice_no}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                        r.days_overdue > 60
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : r.days_overdue > 30
                          ? 'bg-orange-50 text-orange-700 border border-orange-200'
                          : r.days_overdue > 0
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {r.days_overdue > 0 ? `${r.days_overdue} DPD` : 'Current (0 DPD)'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {formatInr(r.balance_due || r.amount)}
                    </td>
                    <td className="py-3 px-3 font-semibold text-teal-700 font-mono">
                      {formatInr(r.amount_received || 0)}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-700 font-mono">
                      {r.promise_date 
                        ? new Date(r.promise_date).toLocaleDateString('en-IN') 
                        : (r.due_date ? new Date(r.due_date).toLocaleDateString('en-IN') : 'No Date')}
                    </td>
                    <td className="py-3 px-3 text-slate-700 font-semibold">
                      {r.agent_name || `Agent #${r.assigned_to}`}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.status === 'SETTLED'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}>
                        {r.status || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500 max-w-[200px] truncate">
                      {r.remarks || 'Follow-up logged'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assigned Collection Officers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-amber-600" />
            Assigned Collection Officers &amp; Recovery Desk ({officers.length})
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            Field &amp; Tele-Recovery Staff
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Officer Name</th>
                <th className="py-3 px-3">Email &amp; Phone</th>
                <th className="py-3 px-3">Department Desk</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {officers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No Collection Officers currently mapped under your supervision in this branch.
                  </td>
                </tr>
              ) : (
                officers.map((off: any) => (
                  <tr key={off.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {off.name}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <div>{off.email}</div>
                      <div className="text-[11px] text-slate-400">{off.phone || '—'}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        {off.desk_type || 'Recovery Desk'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700">
                        {off.status || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onNavigateTab?.('leads')}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                      >
                        Assigned Cases
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Comprehensive Lead Detail Modal */}
      {inspectingLeadId && (
        <LeadDetailModal
          leadId={inspectingLeadId}
          onClose={() => setInspectingLeadId(null)}
        />
      )}
    </div>
  );
};


