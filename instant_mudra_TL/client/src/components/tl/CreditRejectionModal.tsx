import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Calendar,
  Lock,
  FileX2,
  Info
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';
import { LeadItem } from '../../types/tl';

interface CreditRejectionModalProps {
  lead: any;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedLead?: any) => void;
}

export const CreditRejectionModal: React.FC<CreditRejectionModalProps> = ({
  lead,
  isOpen,
  onClose,
  onSuccess
}) => {
  const [rejectionType, setRejectionType] = useState<'COOL_OFF_45' | 'PERMANENT'>('COOL_OFF_45');
  const [reason, setReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !lead) return null;

  // Calculate 45 days cooling unlock date
  const cooldownUnlockDate = new Date();
  cooldownUnlockDate.setDate(cooldownUnlockDate.getDate() + 45);
  const formattedUnlockDate = cooldownUnlockDate.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const standard45DayReasons = [
    'Low Credit / CIBIL Score (< 600)',
    'Monthly Salary criteria not met (< ₹25,000)',
    'High Banking Bounces / Cheque returns in last 90 days',
    'High Debt-to-Income (DTI) ratio / Over-leveraged',
    'Recent DPD on other credit cards/loans (< 60 days)',
    'Temporary negative profile / Unserviceable pincode',
    'Insufficient Banking History / Irregular Salary Credit',
    'Employer verification pending / Unreachable HR',
    'Other Eligibility Criterion'
  ];

  const permanentReasons = [
    'Tampered / Forged Bank Statement PDF (edited transactions / metadata mismatch)',
    'Fake / Altered Salary Slip',
    'Fraud PAN / Impersonation / Identity Theft',
    'Face Match Failed / Fraudulent Selfie',
    'Legal Notice / Police Case / Wilful Defaulter',
    'Compromised Device / VPN / Proxy Emulator detected',
    'Multiple Loan Fraud Attempt / Known Defaulter Registry',
    'Other Fraudulent Activity'
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = reason === 'Other Eligibility Criterion' || reason === 'Other Fraudulent Activity'
      ? customReason.trim()
      : reason;

    if (!finalReason) {
      setErrorMsg('Please select or specify a rejection reason.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const res = await tlApi.rejectLead(lead.id, {
        rejectionType,
        reason: finalReason,
        remarks: remarks.trim()
      });

      if (res.status === 'success') {
        onSuccess(res.data);
        onClose();
      } else {
        setErrorMsg(res.message || 'Failed to reject lead.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || err.message || 'An error occurred while rejecting the lead.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
              rejectionType === 'PERMANENT'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-amber-100 text-amber-700'
            }`}>
              {rejectionType === 'PERMANENT' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 leading-tight">
                Reject Lead · TL Authority
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {lead.leadNumber || lead.lead_number || `LEAD-${lead.id}`} · {lead.customerName || lead.name || 'Applicant'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200/60 text-slate-400 hover:text-slate-600 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Type Selector Tabs */}
        <div className="p-4 bg-slate-100/70 border-b border-slate-200/80">
          <div className="grid grid-cols-2 gap-2 bg-slate-200/70 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setRejectionType('COOL_OFF_45');
                setReason('');
                setCustomReason('');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                rejectionType === 'COOL_OFF_45'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>45-Day Cool-off</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRejectionType('PERMANENT');
                setReason('');
                setCustomReason('');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                rejectionType === 'PERMANENT'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-rose-200" />
              <span>Permanent Blacklist</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Context Notice Banner */}
          {rejectionType === 'COOL_OFF_45' ? (
            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/90 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <Calendar className="w-4 h-4 text-amber-700" />
                <span>45-Day Cooling Period Policy</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                The applicant will be placed on temporary cool-off. Reapplication will be blocked until{' '}
                <strong className="font-extrabold underline">{formattedUnlockDate}</strong> (45 days from today).
              </p>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-rose-50/80 border border-rose-200/90 text-xs text-rose-900 space-y-1">
              <div className="flex items-center gap-2 font-bold text-rose-950">
                <Lock className="w-4 h-4 text-rose-700" />
                <span>Permanent Blacklist Policy</span>
              </div>
              <p className="text-[11px] text-rose-800 leading-relaxed">
                This will <strong>permanently ban</strong> the borrower's PAN ({lead.panNumber || '—'}) and Mobile ({lead.mobile}). They will never be eligible to apply again.
              </p>
            </div>
          )}

          {/* Reason Select */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Rejection Reason <span className="text-rose-500">*</span>
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 bg-white"
            >
              <option value="">-- Select Standard Reason --</option>
              {(rejectionType === 'COOL_OFF_45' ? standard45DayReasons : permanentReasons).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Reason Text if 'Other' selected */}
          {(reason === 'Other Eligibility Criterion' || reason === 'Other Fraudulent Activity') && (
            <div className="space-y-1.5 animate-in fade-in duration-100">
              <label className="block text-xs font-bold text-slate-700">
                Specify Custom Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Enter specific rejection reason..."
                required
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
          )}

          {/* Internal Remarks */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Credit Underwriter Remarks & Audit Notes
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="E.g., Bank statement shows 4 ECS bounces in October; salary slip Net salary does not tally with credits..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30 resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason}
              className={`px-5 py-2.5 rounded-xl text-xs font-extrabold text-white transition shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5 ${
                rejectionType === 'PERMANENT'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              <FileX2 className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Processing Rejection...'
                  : rejectionType === 'PERMANENT'
                  ? 'Confirm Permanent Reject'
                  : 'Confirm 45-Day Reject'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
