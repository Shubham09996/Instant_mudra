import React, { useState } from 'react';
import {
  Lock,
  Unlock,
  CheckCircle,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Check,
  Building,
  User,
  Calendar,
  IndianRupee,
  Save,
  Loader2,
  Clock
} from 'lucide-react';
import { updateLeadField, saveCamDetails, updateLeadStatus } from '../services/api';
import { useLeads } from '../context/LeadsContext';
import { toast } from './Toast';
import { isLeadReadOnly } from '../utils/leadLock';

export default function DecisionView({ leadData, onProceedToCam, onRefreshLead, isReadOnly: isReadOnlyProp }) {
  const isReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData));
  const leadsContext = useLeads();
  const refreshLeadsList = leadsContext?.loadLeads || leadsContext?.refreshLeads;

  const [isLocked, setIsLocked] = useState(true);
  const [decisionOutcome, setDecisionOutcome] = useState('approved'); // 'approved' | 'hold' | 'rejected'
  const [approvedAmount, setApprovedAmount] = useState(() => String(leadData?.approved_amount || leadData?.loanAmount || ''));
  const [decisionDate, setDecisionDate] = useState(() => new Date().toLocaleDateString('en-GB'));
  const [remarks, setRemarks] = useState('');
  const [holdDate, setHoldDate] = useState(() => {
    if (leadData?.hold_until) {
      const d = new Date(leadData.hold_until);
      if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [holdTime, setHoldTime] = useState(() => {
    if (leadData?.hold_until) {
      const d = new Date(leadData.hold_until);
      if (!isNaN(d.getTime())) {
        const hh = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        return `${hh}:${min}`;
      }
    }
    return '11:00';
  });
  const [holdNotes, setHoldNotes] = useState(() => leadData?.hold_notes || leadData?.holdNotes || leadData?.notes || '');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const applyHoldPreset = (hours) => {
    const d = new Date(Date.now() + hours * 3600 * 1000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    setHoldDate(`${yyyy}-${mm}-${dd}`);
    setHoldTime(`${hh}:${min}`);
  };

  const leadId = leadData?.lead_number || leadData?.leadId || '—';
  const currentStatus = leadData?.status || leadData?.lead_status || '—';
  const requestedAmount = leadData?.loanAmount ? `₹${Number(leadData.loanAmount).toLocaleString('en-IN')}` : '—';
  const recommendedAction = 'Approve';

  React.useEffect(() => {
    if (leadData?.approved_amount || leadData?.loanAmount) {
      setApprovedAmount(String(leadData.approved_amount || leadData.loanAmount));
    }
    if (leadData?.hold_until) {
      const d = new Date(leadData.hold_until);
      if (!isNaN(d.getTime())) {
        setHoldDate(d.toISOString().slice(0, 10));
        setHoldTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
      }
    }
    if (leadData?.hold_notes || leadData?.holdNotes || leadData?.notes) {
      setHoldNotes(leadData.hold_notes || leadData.holdNotes || leadData.notes);
    }
  }, [leadData]);

  const saveDecisionToDb = async (proceed = false) => {
    if (isReadOnly) {
      toast.error('Rejected/Disbursed cases are read-only and cannot be modified.');
      return false;
    }
    const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.userId || leadData?.user_id;
    if (!targetId) {
      toast.error('Unable to identify target lead ID.');
      return false;
    }

    const numAmount = parseFloat(String(approvedAmount).replace(/[^0-9.]/g, '')) || 0;
    if (decisionOutcome === 'approved' && numAmount <= 0) {
      toast.error('Please enter a valid approved loan amount greater than ₹0.');
      return false;
    }

    setSaving(true);
    try {
      // 1. Direct update in leads table and cam_details
      await updateLeadField(targetId, 'approved_amount', numAmount);

      // 2. Synchronize CAM underwriting record
      const holdUntilStr = holdDate && holdTime ? `${holdDate} ${holdTime}:00` : null;
      const combinedHoldRemarks = holdNotes || remarks || 'Put on hold in Decision Tab';
      await saveCamDetails(targetId, {
        loanAmount: numAmount,
        loanApproved: numAmount,
        approved_amount: numAmount,
        processingFeePercent: 10,
        roiDaily: 1.0,
        disbursalDate: new Date().toISOString().slice(0, 10),
        tenure: Number(leadData?.tenure || leadData?.cam?.tenure_days || 30),
        tenureDays: Number(leadData?.tenure || leadData?.cam?.tenure_days || 30),
        decisionOutcome,
        decisionDate,
        holdUntil: decisionOutcome === 'hold' ? holdUntilStr : null,
        holdNotes: decisionOutcome === 'hold' ? combinedHoldRemarks : null,
        remarks: decisionOutcome === 'hold'
          ? `HOLD until ${holdDate} ${holdTime}: ${combinedHoldRemarks}`
          : (remarks || `Decision recorded as ${decisionOutcome.toUpperCase()} for ₹${numAmount.toLocaleString('en-IN')}`)
      });

      // 3. Status update if rejected or on hold
      if (decisionOutcome === 'rejected') {
        await updateLeadStatus(targetId, 'REJECTED', remarks || 'Rejected in Decision Tab');
      } else if (decisionOutcome === 'hold') {
        await updateLeadStatus(targetId, 'HOLD', combinedHoldRemarks, {
          holdUntil: holdUntilStr,
          holdDate,
          holdTime,
          holdNotes: combinedHoldRemarks
        });
      }

      setSaveSuccess(true);
      setIsLocked(true);

      // 4. Refresh parent lead state and global leads list so all tabs reflect new status
      if (onRefreshLead) {
        await onRefreshLead();
      }
      if (refreshLeadsList) {
        await refreshLeadsList();
      }

      setTimeout(() => setSaveSuccess(false), 3000);

      if (proceed && onProceedToCam) {
        onProceedToCam();
      } else {
        if (decisionOutcome === 'hold') {
          toast.success(`✓ Lead placed on HOLD until ${holdDate} ${holdTime}`);
        } else if (decisionOutcome === 'rejected') {
          toast.success('✓ Lead REJECTED successfully.');
        } else {
          toast.success(`✓ Decision saved: Approved Amount set to ₹${numAmount.toLocaleString('en-IN')}`);
        }
      }
      return true;
    } catch (err) {
      console.error('[DecisionView] Error saving decision:', err);
      toast.error('Error saving decision: ' + (err.message || 'Server error'));
      return false;
    } finally {
      setTimeout(() => setSaving(false), 1200);
    }
  };

  const toggleLock = async () => {
    if (isReadOnly) {
      toast.error('Disbursed cases are permanently locked and cannot be unlocked for editing.');
      return;
    }
    if (!isLocked) {
      // If currently unlocked, clicking saves and re-locks
      await saveDecisionToDb(false);
    } else {
      setIsLocked(false);
    }
  };

  const handleSaveAndProceed = async (e) => {
    e.preventDefault();
    await saveDecisionToDb(true);
  };

  return (
    <div className="space-y-4">
      {/* 1. Decision Lock State Banner */}
      <div
        className={`rounded-2xl p-4 transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
          isLocked
            ? 'bg-[#064e3b] text-white border border-emerald-900 shadow-sm'
            : 'bg-amber-900 text-white border border-amber-800 shadow-sm'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isLocked ? 'bg-emerald-600/30 text-emerald-300' : 'bg-amber-700/30 text-amber-300'
            }`}
          >
            {isLocked ? <Lock size={18} /> : <Unlock size={18} />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-emerald-300">
                {isLocked
                  ? 'DECISION PARAMETERS CONFIRMED (LOCKED)'
                  : 'DECISION PARAMETERS UNLOCKED (EDITING)'}
              </h3>
            </div>
            <p className="text-[11px] text-emerald-100/70 mt-0.5">
              {isLocked
                ? "Parameters are currently locked. Click 'Unlock / Edit Decision' to make modifications."
                : 'Editing enabled. Modify approved amount, outcome or date below, then click Re-Lock or Save.'}
            </p>
          </div>
        </div>

        {!isReadOnly && (
          <button
            type="button"
            disabled={saving}
            onClick={toggleLock}
            style={{
              background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)'
            }}
            className="text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all self-start sm:self-auto cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : isLocked ? <Unlock size={13} /> : <Save size={13} />}
            <span>{saving ? 'Saving...' : isLocked ? '🔓 Unlock / Edit Decision' : '💾 Save & Re-Lock Decision'}</span>
          </button>
        )}
      </div>

      {/* 2. Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column (8 cols): Approval / Rejection Decision Form */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-tight">
                APPROVAL / REJECTION DECISION
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Record the final outcome and sanction parameters for this lead.
              </p>
            </div>

            <span className="bg-emerald-50 text-emerald-700 border border-emerald-300 px-3 py-1 rounded-full text-xs font-bold self-start sm:self-auto flex items-center gap-1">
              <span>✓ Decision Recorded</span>
            </span>
          </div>

          <form onSubmit={handleSaveAndProceed} className="space-y-4">
            {/* Outcome Selection Cards */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-2">
                DECISION OUTCOME
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Approve Option */}
                <div
                  onClick={() => !isLocked && setDecisionOutcome('approved')}
                  className={`rounded-xl p-3 border transition-all ${
                    isLocked ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    decisionOutcome === 'approved'
                      ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-200'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        decisionOutcome === 'approved'
                          ? 'border-emerald-600 bg-emerald-600'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {decisionOutcome === 'approved' && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <span className="text-xs font-black text-slate-900">Approve</span>
                  </div>
                  <p className="text-[10px] text-slate-500 pl-5.5">Sanction & advance case.</p>
                </div>

                {/* Hold Option */}
                <div
                  onClick={() => !isLocked && setDecisionOutcome('hold')}
                  className={`rounded-xl p-3 border transition-all ${
                    isLocked ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    decisionOutcome === 'hold'
                      ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-200'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        decisionOutcome === 'hold'
                          ? 'border-amber-600 bg-amber-600'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {decisionOutcome === 'hold' && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <span className="text-xs font-black text-amber-700">Hold (Sanction Hold)</span>
                  </div>
                  <p className="text-[10px] text-slate-500 pl-5.5">Put on hold pending checks.</p>
                </div>

                {/* Reject Option */}
                <div
                  onClick={() => !isLocked && setDecisionOutcome('rejected')}
                  className={`rounded-xl p-3 border transition-all ${
                    isLocked ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    decisionOutcome === 'rejected'
                      ? 'bg-rose-50/70 border-rose-500 ring-2 ring-rose-200'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        decisionOutcome === 'rejected'
                          ? 'border-rose-600 bg-rose-600'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {decisionOutcome === 'rejected' && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <span className="text-xs font-black text-rose-600">Reject</span>
                  </div>
                  <p className="text-[10px] text-slate-500 pl-5.5">Close with remarks.</p>
                </div>
              </div>
            </div>

            {/* Inputs Row: Approved Amount & Decision Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  APPROVED AMOUNT (₹)
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  placeholder="0"
                  value={approvedAmount === 0 || approvedAmount === '0' || approvedAmount === '' ? '' : approvedAmount}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                    setApprovedAmount(clean === '' ? '0' : clean);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-black transition-all ${
                    isLocked
                      ? 'bg-slate-50 border-slate-200 text-slate-800'
                      : 'bg-white border-slate-300 focus:ring-2 focus:ring-emerald-500 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  DECISION DATE
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={decisionDate}
                  onChange={(e) => setDecisionDate(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
                    isLocked
                      ? 'bg-slate-50 border-slate-200 text-slate-800'
                      : 'bg-white border-slate-300 focus:ring-2 focus:ring-emerald-500 text-slate-900'
                  }`}
                />
              </div>
            </div>

            {/* Hold Details & Reminder Schedule if on hold */}
            {decisionOutcome === 'hold' && (
              <div className="bg-amber-50/70 border border-amber-300/80 rounded-2xl p-4 space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-800 flex items-center justify-center font-bold">
                    <Clock size={13} />
                  </div>
                  <div>
                    <h5 className="text-xs font-black text-amber-900 uppercase tracking-wide">
                      Hold Schedule & Reminder Notification
                    </h5>
                    <p className="text-[10px] text-amber-700 font-medium">
                      Specify hold until date and time. An automated notification alert with audio chime will trigger when this time arrives.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-amber-900 mb-1">
                      HOLD UNTIL DATE
                    </label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={holdDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setHoldDate(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                        isLocked
                          ? 'bg-amber-100/50 border-amber-200 text-slate-800'
                          : 'bg-white border-amber-300 focus:ring-2 focus:ring-amber-500 text-slate-900'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-amber-900 mb-1">
                      HOLD UNTIL TIME
                    </label>
                    <input
                      type="time"
                      disabled={isLocked}
                      value={holdTime}
                      onChange={(e) => setHoldTime(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                        isLocked
                          ? 'bg-amber-100/50 border-amber-200 text-slate-800'
                          : 'bg-white border-amber-300 focus:ring-2 focus:ring-amber-500 text-slate-900'
                      }`}
                    />
                  </div>
                </div>

                {/* Quick Presets */}
                {!isLocked && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[9.5px] font-bold text-amber-800 mr-1">Quick Presets:</span>
                    {[
                      { label: '+2 Hours', hours: 2 },
                      { label: '+4 Hours', hours: 4 },
                      { label: '+1 Day (Tomorrow)', hours: 24 },
                      { label: '+2 Days', hours: 48 },
                      { label: '+3 Days', hours: 72 }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyHoldPreset(preset.hours)}
                        className="px-2 py-0.5 text-[10px] font-bold bg-white/90 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg cursor-pointer transition-colors shadow-2xs"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-amber-900 mb-1">
                    HOLD NOTES & REMARKS (REASON)
                  </label>
                  <textarea
                    disabled={isLocked}
                    rows={2}
                    placeholder="Enter reason for hold and any notes (e.g. pending borrower document confirmation, callback scheduled)..."
                    value={holdNotes}
                    onChange={(e) => setHoldNotes(e.target.value)}
                    className={`w-full px-3.5 py-2 rounded-xl border text-xs font-medium transition-all ${
                      isLocked
                        ? 'bg-amber-100/50 border-amber-200 text-slate-800'
                        : 'bg-white border-amber-300 focus:ring-2 focus:ring-amber-500 text-slate-900'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Reject remarks if rejected */}
            {decisionOutcome === 'rejected' && (
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  REJECTION REMARKS
                </label>
                <textarea
                  disabled={isLocked}
                  rows={2}
                  placeholder="Enter rejection reasons..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                />
              </div>
            )}

            {/* Action Button & Instructions */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => saveDecisionToDb(false)}
                className="bg-[#064e3b] hover:bg-[#042f2e] text-white text-xs font-black px-5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm hover:brightness-105 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                <span>{saving ? 'Saving...' : 'Save Decision'}</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-black px-5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm hover:brightness-105 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                <span>Proceed to CAM →</span>
              </button>

              {saveSuccess && (
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1">
                  <CheckCircle size={13} />
                  <span>Saved to Database!</span>
                </span>
              )}
            </div>

            <p className="text-[11px] text-slate-500 mt-2">
              Parameters are confirmed. Click 'Save Decision' to update approved amount, or 'Proceed to CAM →' to save and view CAM underwriting.
            </p>
          </form>
        </div>

        {/* Right Column (4 cols): Decision Summary Card */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-tight">
                DECISION SUMMARY
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Overview of recorded parameters
              </p>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  LEAD ID
                </span>
                <span className="font-mono font-bold text-slate-800">
                  {leadId}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  CURRENT STATUS
                </span>
                <span className="font-black text-amber-600 uppercase">
                  {currentStatus}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-slate-50">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  REQUESTED AMOUNT
                </span>
                <span className="font-black text-slate-900">
                  {requestedAmount}
                </span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  RECOMMENDED ACTION
                </span>
                <span className="font-black text-emerald-600">
                  {recommendedAction}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[10.5px] text-slate-400">
            Recorded by {leadData?.sanctionWorkedBy || leadData?.sanction_worked_by_name || leadsContext?.currentUser?.name || 'Sanction Officer'} on {decisionDate}.
          </div>
        </div>
      </div>
    </div>
  );
}
