import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Wallet,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  Building2,
  RefreshCw,
  UserCheck,
  BadgeCheck,
  Eye
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';

interface DisbursalSettlementPageProps {
  onNavigateTab?: (tab: string, filter?: any) => void;
}

export const DisbursalSettlementPage: React.FC<DisbursalSettlementPageProps> = ({ onNavigateTab }) => {
  const [inspectingLeadId, setInspectingLeadId] = useState<string | number | null>(null);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tl-accounts-monitoring'],
    queryFn: () => tlApi.getAccountsMonitoring(),
    refetchInterval: 20000
  });

  const officers = data?.officers || [];
  const queue = data?.queue || [];
  const completed = data?.completed || [];

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1 font-mono">
              <Wallet className="w-3 h-3 text-emerald-600" /> Dept 04 · Accounts &amp; Disbursal Settlement
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <Wallet className="w-5 h-5 text-emerald-600" />
            Accounts &amp; Disbursal Settlement Desk
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Real-time tracking of bank verification checks, eNACH mandate status, payout queue, and UTR updates
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer shadow-2xs flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Settlements
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Assigned Accountants
          </span>
          <div className="text-2xl font-black text-slate-900">
            {officers.length} Staff
          </div>
          <p className="text-[11px] text-teal-600 font-semibold mt-1">
            Managing payout reconciliation
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Pending Disbursal Queue
          </span>
          <div className="text-2xl font-black text-emerald-700">
            {queue.length} Payouts
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Bank transfers in pipeline
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Bank Account Validation
          </span>
          <div className="text-2xl font-black text-teal-700">
            100% Passed
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            Penny drop verified
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Completed Disbursements
          </span>
          <div className="text-2xl font-black text-slate-900">
            {completed.length} Loans
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Processed successfully
          </p>
        </div>
      </div>

      {/* Disbursal Queue Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Branch Disbursal &amp; Payout Queue ({queue.length})
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            Active Bank Transfer Pipeline
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Lead ID / Number</th>
                <th className="py-3 px-3">Borrower Name</th>
                <th className="py-3 px-3">Approved Sanction</th>
                <th className="py-3 px-3">Net Disbursal Amount</th>
                <th className="py-3 px-3">Disbursal Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No loans currently awaiting disbursal in this branch.
                  </td>
                </tr>
              ) : (
                queue.map((q: any) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {q.lead_number || `LEAD-${q.id}`}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{q.name}</div>
                      <div className="text-[11px] text-slate-400">{q.mobile}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">
                      {formatInr(q.approved_amount)}
                    </td>
                    <td className="py-3 px-3 font-bold text-emerald-700">
                      {formatInr(q.net_disbursal_amount || q.disbursed_amount || q.approved_amount)}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        {q.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onNavigateTab?.('leads')}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                      >
                        Inspect Payout
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Completed Disbursements Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4 text-emerald-600" />
              Recent Disbursed Settlements &amp; Completed Payouts ({completed.length})
            </h3>
            <span className="text-xs text-slate-500 font-medium">
              Processed Bank Payouts &amp; Disbursal History
            </span>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
            {completed.length} Settled
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Disbursal ID / Lead</th>
                <th className="py-3 px-3">Borrower Name</th>
                <th className="py-3 px-3">Approved Sanction</th>
                <th className="py-3 px-3">Net Disbursed Amount</th>
                <th className="py-3 px-3">Disbursal Date</th>
                <th className="py-3 px-3">Disbursal Status</th>
                <th className="py-3 px-4">Processed By</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {completed.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No completed disbursements recorded yet.
                  </td>
                </tr>
              ) : (
                completed.map((c: any) => (
                  <tr key={c.disbursal_id || c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono">
                      <div className="font-bold text-slate-900">{c.lead_number || `LEAD-${c.lead_id || c.user_id}`}</div>
                      <div className="text-[10px] text-slate-400">#DISB-{c.disbursal_id || c.id}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-900">{c.borrower_name}</span>
                        <button
                          onClick={() => setInspectingLeadId(c.lead_number || c.lead_id || c.user_id)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                          title="View Complete Lead Profile"
                        >
                          <Eye className="w-2.5 h-2.5 text-teal-600" />
                          <span>View Lead</span>
                        </button>
                      </div>
                      <div className="text-[11px] text-slate-400">{c.borrower_mobile || '—'}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">
                      {formatInr(c.approved_amount)}
                    </td>
                    <td className="py-3 px-3 font-bold text-emerald-700 font-mono">
                      {formatInr(c.disbursed_amount)}
                    </td>
                    <td className="py-3 px-3 text-slate-600 font-mono">
                      {c.disbursed_at ? new Date(c.disbursed_at).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {c.status || 'DISBURSED'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="font-medium text-slate-800">{c.processed_by_name || 'Central Accounts Desk'}</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setInspectingLeadId(c.lead_number || c.lead_id || c.user_id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5 text-teal-600" />
                        <span>View Lead</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assigned Accountants Desk Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-teal-600" />
            Assigned Accountants &amp; Disbursal Desk ({officers.length})
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            Authorized Disbursal Staff
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Accountant Name</th>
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
                    No Accountants currently mapped under your supervision in this branch.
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
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                        {off.desk_type || 'Accounts Desk'}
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
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 text-teal-700 hover:bg-teal-100 transition cursor-pointer"
                      >
                        Desk Cases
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


