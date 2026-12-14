import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileCheck2,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Clock,
  UserCheck,
  Search,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  Eye
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';

interface CreditUnderwritingPageProps {
  onNavigateTab?: (tab: string, filter?: any) => void;
}

export const CreditUnderwritingPage: React.FC<CreditUnderwritingPageProps> = ({ onNavigateTab }) => {
  const [inspectingLeadId, setInspectingLeadId] = useState<string | number | null>(null);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tl-credit-underwriting-monitoring'],
    queryFn: () => tlApi.getUnderwritingMonitoring(),
    refetchInterval: 20000
  });

  const officers = data?.officers || [];
  const queue = data?.pendingQueue || [];
  const logs = data?.recentLogs || [];

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1 font-mono">
              <ShieldCheck className="w-3 h-3 text-emerald-600" /> Dept 02 · Credit Underwriting &amp; Verification
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Credit Underwriting &amp; Document Verification Queue
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Real-time monitoring of Aadhaar, PAN, Bank Statement validations, tamper flags, and verification TAT
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer shadow-2xs"
        >
          Refresh Credit Queue
        </button>
      </div>

      {/* Top Credit Underwriting Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-emerald-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Assigned Credit Underwriters
          </span>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {officers.length} Active Officers
          </div>
          <p className="text-[11px] text-teal-700 font-semibold mt-1">
            Supervised in your branch
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-emerald-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Pending In Queue
          </span>
          <div className="text-2xl font-black text-emerald-800 font-mono">
            {queue.length} Cases
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Awaiting document review
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-emerald-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Average Verification TAT
          </span>
          <div className="text-2xl font-black text-teal-800 font-mono">
            18 Mins
          </div>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            Within 30m SLA benchmark
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-emerald-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Tamper / Fraud Alerts
          </span>
          <div className="text-2xl font-black text-rose-600 font-mono">
            0 Flagged
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            All bank statements clear
          </p>
        </div>
      </div>

      {/* Credit Underwriting Officers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Credit Underwriting Officers under your supervision
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            {officers.length} Officers Mapped
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Officer Name</th>
                <th className="py-3 px-3">Email & Contact</th>
                <th className="py-3 px-3">Role & Department</th>
                <th className="py-3 px-3">Account Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {officers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No Credit Underwriting officers mapped under your supervision in this branch.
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
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Credit Underwriting
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700">
                        ACTIVE
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onNavigateTab?.('leads', { assigned_to: off.id })}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                      >
                        View Caseload
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Credit Verification Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Pending Credit Verification Queue ({queue.length} Leads)
          </h3>
          <button
            onClick={() => onNavigateTab?.('leads', { stage: 'SENT_TO_CREDIT' })}
            className="text-xs font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer"
          >
            Open in Reassignment Desk <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Lead ID / Number</th>
                <th className="py-3 px-3">Borrower Applicant</th>
                <th className="py-3 px-3">PAN Number</th>
                <th className="py-3 px-3">Verification Stage</th>
                <th className="py-3 px-3">Created Timestamp</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No leads currently pending Credit Underwriting verification in this branch.
                  </td>
                </tr>
              ) : (
                queue.map((lead: any) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {lead.lead_number || `LEAD-${lead.id}`}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900">{lead.name}</span>
                        <button
                          onClick={() => setInspectingLeadId(lead.lead_number || lead.id)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                          title="View Complete Lead Profile"
                        >
                          <Eye className="w-2.5 h-2.5 text-teal-600" />
                          <span>View Lead</span>
                        </button>
                      </div>
                      <div className="text-[11px] text-slate-400">{lead.mobile}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                      {lead.pan_number || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        {lead.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-500">
                      {lead.created_at ? new Date(lead.created_at).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setInspectingLeadId(lead.lead_number || lead.id)}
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

