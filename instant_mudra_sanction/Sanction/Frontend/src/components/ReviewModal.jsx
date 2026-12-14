import React, { useState } from 'react';
import {
  X,
  User,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Building,
  CheckCircle,
  AlertTriangle,
  XCircle,
  FileText,
  Calendar,
  Percent,
  IndianRupee,
  ShieldCheck,
  Download
} from 'lucide-react';

export default function ReviewModal({ lead, onClose, onActionSuccess }) {
  if (!lead) return null;

  const [sanctionAmount, setSanctionAmount] = useState(lead.loanAmount || 50000);
  const [tenure, setTenure] = useState(lead.tenure || 7);
  const [dailyRoi, setDailyRoi] = useState(1.0);
  const [holdReason, setHoldReason] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [activeTab, setActiveTab] = useState('overview'); // overview | documents | cam

  const totalRepayment = Math.round(sanctionAmount + (sanctionAmount * (dailyRoi / 100) * tenure));

  const handleApprove = () => {
    alert(`Application ${lead.id} Approved for ₹${sanctionAmount.toLocaleString('en-IN')}!`);
    if (onActionSuccess) onActionSuccess(lead.id, 'APPROVED');
    onClose();
  };

  const handleHold = () => {
    alert(`Application ${lead.id} Put on Sanction Hold!`);
    if (onActionSuccess) onActionSuccess(lead.id, 'HOLD');
    onClose();
  };

  const handleReject = () => {
    alert(`Application ${lead.id} Rejected!`);
    if (onActionSuccess) onActionSuccess(lead.id, 'REJECTED');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #022c22 0%, #064e3b 50%, #042f2e 100%)',
            borderBottom: '1px solid rgba(13, 148, 136, 0.35)'
          }}
          className="p-5 text-white flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-teal-300 font-bold">
              <User size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black tracking-tight">{lead.name}</h3>
                <span className="font-mono text-xs font-bold text-teal-300 bg-white/10 px-2 py-0.5 rounded-md border border-white/15">
                  {lead.id}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Underwriting & Sanction Review Portal • Friendly Salary
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50/50">
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Requested Amount</span>
              <div className="text-lg font-black text-slate-900 mt-1">{lead.amount}</div>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Tenure</span>
              <div className="text-lg font-black text-teal-700 mt-1">{lead.tenure} Days</div>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Current Stage</span>
              <div className="text-lg font-black text-slate-800 mt-1">{lead.stage || 'SANCTION'}</div>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase">CIBIL Score</span>
              {(() => {
                const rawScore = lead.cibil_score ?? lead.score ?? lead.cibilScore ?? lead.crif_score ?? lead.experian_score ?? (lead.bureau && (lead.bureau.score || lead.bureau.cibil_score));
                const numScore = Number(rawScore);
                const hasValidScore = rawScore !== null && rawScore !== undefined && rawScore !== '' && rawScore !== 'N/A' && rawScore !== '—' && (!isNaN(numScore) ? numScore > 0 : true);
                return (
                  <div className={`text-lg font-black mt-1 ${
                    hasValidScore
                      ? (!isNaN(numScore) && numScore >= 650 ? 'text-teal-700' : 'text-amber-600')
                      : 'text-slate-400'
                  }`}>
                    {hasValidScore ? (numScore > 0 ? numScore : rawScore) : 'N/A'}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Underwriting Controls */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-4 flex items-center gap-2">
              <ShieldCheck size={16} className="text-teal-600" />
              Underwriter Decision & CAM Parameters
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Sanction Amount (₹)
                </label>
                <div className="relative">
                  <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="number"
                    value={sanctionAmount}
                    onChange={(e) => setSanctionAmount(Number(e.target.value))}
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Tenure (Days)
                </label>
                <div className="relative">
                  <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="number"
                    value={tenure}
                    onChange={(e) => setTenure(Number(e.target.value))}
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Daily ROI (%)
                </label>
                <div className="relative">
                  <Percent size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="number"
                    step="0.1"
                    value={dailyRoi}
                    onChange={(e) => setDailyRoi(Number(e.target.value))}
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-teal-50/70 border border-teal-200 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-teal-800">Total Calculated Repayment:</span>
                <div className="text-base font-black text-teal-900">₹{totalRepayment.toLocaleString('en-IN')}</div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-teal-600 font-medium">Interest Accrued</span>
                <div className="text-xs font-bold text-teal-800">
                  ₹{Math.round(sanctionAmount * (dailyRoi / 100) * tenure).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>

          {/* Applicant & Employment Profile */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-1.5">
                <User size={14} className="text-slate-500" /> Personal Details
              </h5>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Mobile:</span>
                  <span className="font-bold text-slate-800">{lead.mobile || '—'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Email:</span>
                  <span className="font-bold text-slate-800">{lead.email || '—'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">City & State:</span>
                  <span className="font-bold text-slate-800">{lead.city}, {lead.state}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">PAN Number:</span>
                  <span className="font-mono font-bold text-slate-800">{lead.pan || 'ABCPK1234F'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Aadhaar:</span>
                  <span className="font-mono font-bold text-slate-800">{lead.aadhaar || 'XXXX-XXXX-4821'}</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-3 flex items-center gap-1.5">
                <Building size={14} className="text-slate-500" /> Employment & Bank Info
              </h5>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Employment Type:</span>
                  <span className="font-bold text-slate-800">{lead.employment || 'Salaried'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Monthly Net Salary:</span>
                  <span className="font-bold text-emerald-700">{lead.monthlySalary || '₹45,000'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Loan Purpose:</span>
                  <span className="font-bold text-slate-800">{lead.purpose || 'Personal'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-400">Bank Verification:</span>
                  <span className="font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle size={12} /> Verified
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">FCU Status:</span>
                  <span className="font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle size={12} /> Passed
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleHold}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
            >
              <AlertTriangle size={14} />
              Put On Hold
            </button>

            <button
              onClick={handleReject}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
            >
              <XCircle size={14} />
              Reject Lead
            </button>

            <button
              onClick={handleApprove}
              style={{
                background: 'linear-gradient(135deg, #0d9488 0%, #047857 100%)'
              }}
              className="px-5 py-2 rounded-xl text-white text-xs font-extrabold shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5"
            >
              <CheckCircle size={14} />
              Approve & Sanction
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
