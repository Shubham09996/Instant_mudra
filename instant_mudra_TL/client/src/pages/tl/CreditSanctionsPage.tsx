import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BadgePercent,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  Eye
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';
import { LeadDetailModal } from '../../components/tl/LeadDetailModal';

interface CreditSanctionsPageProps {
  onNavigateTab?: (tab: string, filter?: any) => void;
}

export const CreditSanctionsPage: React.FC<CreditSanctionsPageProps> = ({ onNavigateTab }) => {
  const [inspectingLeadId, setInspectingLeadId] = useState<string | number | null>(null);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tl-credit-monitoring'],
    queryFn: () => tlApi.getCreditMonitoring(),
    refetchInterval: 20000
  });

  const officers = data?.officers || [];
  const cams = data?.cams || [];
  const pending = data?.pendingSanctions || [];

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
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1 font-mono">
              <BadgePercent className="w-3 h-3 text-teal-600" /> Dept 03 · Sanction Team &amp; Assessment
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <BadgePercent className="w-5 h-5 text-teal-600" />
            Sanction Team, CAM Sheets &amp; Approvals Monitor
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Real-time tracking of Credit appraisal sheets (CAM), CIBIL scores, loan sanctions &amp; approval turnaround time
          </p>
        </div>

        <button
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition cursor-pointer shadow-2xs"
        >
          Refresh Sanction Data
        </button>
      </div>

      {/* Top Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Assigned Sanction Officers
          </span>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {officers.length} Sanction Officers
          </div>
          <p className="text-[11px] text-teal-700 font-semibold mt-1">
            Supervised &amp; Central Desk
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            CAM Sheets Generated
          </span>
          <div className="text-2xl font-black text-teal-800 font-mono">
            {cams.length} Evaluated
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Full financial appraisals
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Pending Sanction Review
          </span>
          <div className="text-2xl font-black text-amber-800 font-mono">
            {pending.length} Cases
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Awaiting credit signoff
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-teal-400 transition">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block mb-1">
            Sanction Approval Ratio
          </span>
          <div className="text-2xl font-black text-emerald-800 font-mono">
            85.0%
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            High approval health
          </p>
        </div>
      </div>

      {/* Sanction Officers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Sanction Officers &amp; Authority Desk
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            {officers.length} Officers Mapped
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Sanction Officer Name</th>
                <th className="py-3 px-3">Email & Phone</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {officers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No Sanction Officers mapped under your supervision in this branch.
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
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        {off.desk_type || 'Sanction Authority'}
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
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-50 text-purple-700 hover:bg-purple-100 transition cursor-pointer"
                      >
                        View Cases
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Evaluated CAM Details Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Recent CAM Financial Assessments & Sanctions ({cams.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Lead ID / Number</th>
                <th className="py-3 px-3">Borrower Name</th>
                <th className="py-3 px-3">CIBIL Score</th>
                <th className="py-3 px-3">Approved Loan</th>
                <th className="py-3 px-3">Net Disbursal</th>
                <th className="py-3 px-3">Tenure / ROI</th>
                <th className="py-3 px-4 text-right">Assessment Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cams.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No CAM sheets currently generated for this branch.
                  </td>
                </tr>
              ) : (
                cams.map((cam: any) => (
                  <tr key={cam.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {cam.lead_number || `LEAD-${cam.lead_id}`}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-900">{cam.borrower_name || `Borrower #${cam.user_id}`}</span>
                        <button
                          onClick={() => setInspectingLeadId(cam.lead_number || cam.lead_id || cam.user_id)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                          title="View Complete Lead Profile"
                        >
                          <Eye className="w-2.5 h-2.5 text-teal-600" />
                          <span>View Lead</span>
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Score: {cam.cibil_score || '750'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {formatInr(cam.loan_approved || cam.proposed_loan_amount)}
                    </td>
                    <td className="py-3 px-3 font-semibold text-teal-700 font-mono">
                      {formatInr(cam.net_disbursal || cam.net_disbursed_amount || (Number(cam.loan_approved) > 0 ? Number(cam.loan_approved) - Number(cam.total_deductions || cam.processing_fee || 0) : 0))}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {cam.proposed_tenure_days || 30} Days @ {cam.proposed_roi || 1.5}%
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500">
                      {cam.created_at ? new Date(cam.created_at).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setInspectingLeadId(cam.lead_number || cam.lead_id || cam.user_id)}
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

