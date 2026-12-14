import React, { useState } from 'react';
import {
  History,
  CheckCircle2,
  Clock,
  AlertCircle,
  CreditCard,
  Calendar,
  DollarSign,
  TrendingUp,
  ShieldCheck,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Receipt,
  ArrowRight,
  BadgePercent,
  Sparkles,
  Edit2,
} from 'lucide-react';

export default function LoanHistoryTab({ lead, rawLead, liveDetail, onReload, onEditField }) {
  const [expandedLoanId, setExpandedLoanId] = useState(null);

  // 1. Resolve raw loan records passed from API / cache
  const rawLoanList = Array.isArray(liveDetail?.loanHistory) && liveDetail.loanHistory.length > 0
    ? liveDetail.loanHistory
    : Array.isArray(lead?.loanHistory) && lead.loanHistory.length > 0
    ? lead.loanHistory
    : Array.isArray(liveDetail?.previousLoans) && liveDetail.previousLoans.length > 0
    ? liveDetail.previousLoans
    : Array.isArray(lead?.previousLoans) && lead.previousLoans.length > 0
    ? lead.previousLoans
    : [];

  // FILTER: Only genuine executed loans that were disbursed, active, closed, or settled.
  // Pending applications (SENT_TO_CREDIT, SENT_TO_SANCTION, PENDING, DRAFT, REJECTED) are NOT loans!
  const loanHistory = rawLoanList.filter((l) => {
    if (!l) return false;
    const st = String(l.status || '').toUpperCase();
    const hasDisbursedStatus = ['CLOSED', 'SETTLED', 'ACTIVE', 'DISBURSED', 'OVERDUE'].includes(st);
    const hasDisbursementDate = Boolean(l.disbursementDate || l.disbursement_date);
    // Explicitly reject synthetic or in-progress application records
    if (String(l.id || '').startsWith('pending-')) return false;
    if (['SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'PENDING', 'DRAFT', 'REJECTED', 'IN_VERIFICATION'].includes(st) && !hasDisbursementDate) {
      return false;
    }
    return hasDisbursedStatus || hasDisbursementDate;
  });

  const previousLoans = Array.isArray(liveDetail?.previousLoans) ? liveDetail.previousLoans : (lead?.previousLoans || []);
  const priorLeads = Array.isArray(liveDetail?.priorLeads) ? liveDetail.priorLeads : (lead?.priorLeads || []);
  const collectionsHistory = Array.isArray(liveDetail?.collectionsHistory) ? liveDetail.collectionsHistory : (lead?.collectionsHistory || []);

  // Summary statistics
  const closedLoans = loanHistory.filter((l) => ['CLOSED', 'SETTLED'].includes(String(l.status || '').toUpperCase()));
  const activeLoans = loanHistory.filter((l) => ['ACTIVE', 'DISBURSED', 'OVERDUE'].includes(String(l.status || '').toUpperCase()));

  const totalDisbursed = loanHistory.reduce((sum, l) => {
    return sum + Number(l.principalAmount || l.approved_amount || l.principal_amount || 0);
  }, 0);

  const totalRepaid = loanHistory.reduce((sum, l) => sum + Number(l.totalRepaid || 0), 0);

  const isRepeatCustomer = closedLoans.length > 0 || (loanHistory.length > 0 && (lead.isReloan || liveDetail?.isReloan));
  const currentCycleNumber = closedLoans.length + 1;

  // Max DPD from collections
  const maxDpd = collectionsHistory.reduce((max, c) => Math.max(max, Number(c.days_overdue || 0)), 0);

  const formatCurrency = (amt) => {
    const n = Number(amt || 0);
    return `₹${n.toLocaleString('en-IN')}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr || dateStr === '—') return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return String(dateStr);
    }
  };

  const toggleExpand = (id) => {
    setExpandedLoanId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-4">
      {/* ── 1. HEADER & CUSTOMER REPEAT LIFECYCLE SUMMARY ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-teal-900 text-white flex items-center justify-center font-bold text-lg shadow-sm">
              <History className="w-5 h-5 text-teal-300" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-[16px] text-slate-900 tracking-tight">
                  Customer Loan History &amp; Reloan Track
                </h3>
                {isRepeatCustomer ? (
                  <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    <span>Repeat Customer • Cycle #{currentCycleNumber}</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-black text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300">
                    Fresh Customer • Cycle #1
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-slate-500 mt-0.5">
                Complete chronological repayment and disbursement track across all loan cycles (from Fresh Loan to Reloans).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {onReload && (
              <button
                onClick={onReload}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-bold"
                title="Refresh Loan History"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync</span>
              </button>
            )}
          </div>
        </div>

        {/* Top 4 KPI Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {/* Total Loans Taken */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Total Loans Recorded</span>
              <CreditCard className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-slate-900">{loanHistory.length}</span>
              <span className="text-[11px] font-semibold text-slate-500">
                ({closedLoans.length} closed, {activeLoans.length} active)
              </span>
            </div>
          </div>

          {/* Total Disbursed Volume */}
          <div className="bg-teal-50/60 p-3.5 rounded-xl border border-teal-200/80">
            <div className="flex items-center justify-between text-teal-800 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Total Disbursed Volume</span>
              <DollarSign className="w-3.5 h-3.5 text-teal-600" />
            </div>
            <div className="text-xl font-black text-teal-950">
              {formatCurrency(totalDisbursed)}
            </div>
          </div>

          {/* Clean Repayment & DPD Track */}
          <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-200/80">
            <div className="flex items-center justify-between text-emerald-800 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Repayment Performance</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-black text-emerald-950">
                {maxDpd === 0 ? '0 DPD' : `${maxDpd} DPD`}
              </span>
              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded">
                {maxDpd === 0 ? 'CLEAN TRACK' : 'OVERDUE'}
              </span>
            </div>
          </div>

          {/* Reloan Eligibility */}
          <div className="bg-indigo-50/60 p-3.5 rounded-xl border border-indigo-200/80">
            <div className="flex items-center justify-between text-indigo-800 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Underwriting Tier</span>
              <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
            </div>
            <div className="text-[13px] font-black text-indigo-950">
              {closedLoans.length > 0 ? 'Fast-Track Eligible' : 'Fresh Applicant'}
            </div>
            <p className="text-[10px] text-indigo-700 mt-0.5">
              {closedLoans.length > 0
                ? `${closedLoans.length} clean loan closures on file`
                : 'No prior loans on record'}
            </p>
          </div>
        </div>

        {/* Underwriting Loan History Assessment & Officer Notes */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-1.5">
              <span>📝</span>
              <span>Underwriting Assessment &amp; Historical Notes</span>
            </span>
            {onEditField && (
              <button
                type="button"
                onClick={() => onEditField('notes', 'Officer Appraisal Notes', lead?.notes || liveDetail?.lead?.notes || '', 'textarea')}
                className="flex items-center gap-1 text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer"
                title="Edit Underwriting Assessment in database"
              >
                <Edit2 className="w-3 h-3" />
                <span>Edit Appraisal Note</span>
              </button>
            )}
          </div>
          <p className="text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-200/70 font-medium whitespace-pre-wrap">
            {lead?.notes || liveDetail?.lead?.notes || 'No appraisal notes recorded yet for this customer profile.'}
          </p>
        </div>
      </div>

      {/* ── 2. LOAN JOURNEY TIMELINE / CARDS ── */}
      {loanHistory.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200/90 shadow-xs text-center space-y-3">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-700 rounded-2xl mx-auto flex items-center justify-center text-2xl border border-emerald-100">
            🌱
          </div>
          <div>
            <h4 className="font-extrabold text-base text-slate-800">
              No Prior Loans on Record • Fresh Applicant
            </h4>
            <p className="text-xs text-slate-500 max-w-lg mx-auto mt-1 leading-relaxed">
              No active or closed loans have been disbursed yet for this customer. This is a fresh application currently under review at the{' '}
              <strong className="text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {lead?.status || liveDetail?.status || 'SENT_TO_CREDIT'}
              </strong>{' '}
              desk.
            </p>
            <p className="text-[11.5px] text-slate-400 max-w-md mx-auto mt-2">
              Once sanctioned and disbursed by the accounts payout desk, loan disbursement amount, UTR, and repayment lifecycle records will be automatically tracked here.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">
              Chronological Loan Cycle Breakdown ({loanHistory.length} Cycles)
            </h4>
            <span className="text-[11px] text-slate-400 font-medium">Sorted from Oldest to Latest</span>
          </div>

          {loanHistory.map((l, idx) => {
            const isClosed = String(l.status || '').toUpperCase() === 'CLOSED';
            const isActive = String(l.status || '').toUpperCase() === 'ACTIVE' || String(l.status || '').toUpperCase() === 'DISBURSED';
            const isCurrent = Boolean(l.isCurrent);
            const isExpanded = expandedLoanId === (l.id || idx);

            return (
              <div
                key={l.id || `loan-item-${idx}`}
                className={`bg-white rounded-2xl border transition-all ${
                  isCurrent
                    ? 'border-teal-500 ring-2 ring-teal-500/15 shadow-sm'
                    : isClosed
                    ? 'border-emerald-200 hover:border-emerald-300 shadow-2xs'
                    : isActive
                    ? 'border-blue-300 hover:border-blue-400 shadow-2xs'
                    : 'border-slate-200'
                }`}
              >
                {/* Loan Header */}
                <div className="p-4 sm:p-5 pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Cycle Number Badge */}
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border tracking-wide flex items-center gap-1 ${
                          l.isFresh || idx === 0
                            ? 'bg-blue-100 text-blue-900 border-blue-300'
                            : 'bg-purple-100 text-purple-900 border-purple-300'
                        }`}
                      >
                        <span>{l.cycleName || (idx === 0 ? 'Cycle #1 • Fresh Loan' : `Cycle #${idx + 1} • Reloan (R${idx})`)}</span>
                      </span>

                      {/* Current Application Tag */}
                      {isCurrent && (
                        <span className="text-[10px] font-black text-teal-800 bg-teal-100 px-2 py-0.5 rounded-full border border-teal-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-teal-700" />
                          <span>THIS CURRENT APPLICATION</span>
                        </span>
                      )}

                      {/* Loan Account Number */}
                      <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {l.loanAccountNumber || l.loan_account_number || `LN-${l.id}`}
                      </span>

                      {l.leadId && (
                        <span className="text-[10px] font-mono text-slate-400">
                          Lead #{l.leadId}
                        </span>
                      )}
                    </div>

                    {/* Status Badge */}
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <span
                        className={`text-[10.5px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                          isClosed
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : isActive
                            ? 'bg-blue-100 text-blue-900 border-blue-300'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        {isClosed ? '✓ CLOSED (Clean Full Repayment)' : isActive ? '● ACTIVE (Disbursed)' : `⏳ ${l.status || 'PENDING'}`}
                      </span>
                    </div>
                  </div>

                  {/* Primary Loan Numbers Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 text-xs">
                    {/* 1. Principal Amount */}
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Loan Amount (Principal)</span>
                      <span className="text-lg font-black text-slate-900 block mt-0.5">
                        {formatCurrency(l.principalAmount || l.approved_amount || l.requested_amount)}
                      </span>
                    </div>

                    {/* 2. Disbursal & Maturity Dates */}
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Disbursal &amp; Maturity</span>
                      <div className="text-[12px] font-extrabold text-slate-800 mt-0.5">
                        <span>{formatDate(l.disbursementDate || l.applied_on)}</span>
                        {l.maturityDate && (
                          <span className="text-slate-400 font-normal"> ➔ {formatDate(l.maturityDate)}</span>
                        )}
                      </div>
                    </div>

                    {/* 3. Tenure & Interest Rate */}
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Tenure &amp; Daily ROI</span>
                      <div className="text-[12px] font-extrabold text-slate-800 mt-0.5">
                        <span>{l.tenureDays || l.tenure_days || 30} Days</span>
                        <span className="text-slate-500 font-semibold text-[11px] ml-1">
                          (@{Number(l.interestRate || 1.0).toFixed(2)}%/day)
                        </span>
                      </div>
                    </div>

                    {/* 4. Total Payable / Repaid */}
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">
                        {isClosed ? 'Total Repaid Amount' : 'Total Payable Amount'}
                      </span>
                      <span className={`text-[15px] font-black block mt-0.5 ${isClosed ? 'text-emerald-700' : 'text-slate-900'}`}>
                        {formatCurrency(
                          isClosed && l.totalRepaid > 0
                            ? l.totalRepaid
                            : l.totalPayable || (Number(l.principalAmount || 0) + Number(l.interestAmount || 0))
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Repayment Settlement Details Banner (if closed) */}
                  {isClosed && (
                    <div className="mt-3 p-3 bg-emerald-50/80 border border-emerald-200/90 rounded-xl text-xs space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                        <div className="flex items-center gap-1.5 font-extrabold text-emerald-900">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Successfully Settled &amp; Closed in Full</span>
                        </div>
                        {l.lastRepaymentDate && (
                          <span className="font-mono text-emerald-800 text-[10.5px]">
                            Paid On: {formatDate(l.lastRepaymentDate)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-emerald-800 font-medium pt-1">
                        {l.repaymentUtr && (
                          <span>
                            <strong>UTR / Ref:</strong> <code className="font-mono bg-emerald-100/80 px-1 py-0.2 rounded">{l.repaymentUtr}</code>
                          </span>
                        )}
                        {l.repaymentMode && (
                          <span>
                            <strong>Payment Mode:</strong> {l.repaymentMode}
                          </span>
                        )}
                        <span>
                          <strong>DPD at Closure:</strong> 0 DPD (On-Time)
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Ongoing Active Loan Details Banner (if active) */}
                  {isActive && (
                    <div className="mt-3 p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs flex items-center justify-between">
                      <div className="flex items-center gap-2 text-blue-900 font-bold">
                        <Clock className="w-4 h-4 text-blue-600 animate-spin" />
                        <span>Active Disbursed Loan • Repayment Due on {formatDate(l.maturityDate)}</span>
                      </div>
                      <span className="text-[11px] font-black text-blue-800 font-mono">
                        Payable: {formatCurrency(l.totalPayable)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Expandable Breakdown Toggle (Repayments & Fee Details) */}
                {Array.isArray(l.repayments) && l.repayments.length > 0 && (
                  <div className="border-t border-slate-100 bg-slate-50/50 p-2.5 px-4 rounded-b-2xl">
                    <button
                      onClick={() => toggleExpand(l.id || idx)}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer transition-all"
                    >
                      <Receipt className="w-3.5 h-3.5 text-slate-400" />
                      <span>{isExpanded ? 'Hide Repayment Receipts' : `View Repayment Transactions (${l.repayments.length})`}</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 space-y-1.5">
                        {l.repayments.map((r, rIdx) => (
                          <div
                            key={r.id || `rep-${rIdx}`}
                            className="bg-white p-2.5 rounded-lg border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 shadow-2xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              <span className="font-extrabold text-slate-900">{formatCurrency(r.amount)}</span>
                              <span className="text-slate-500 text-[11px]">via {r.payment_mode || r.payment_method || 'UPI'}</span>
                              {r.utr_number && (
                                <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.2 rounded text-slate-600">
                                  UTR: {r.utr_number}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] text-slate-400">
                              <span>{formatDate(r.payment_time || r.created_at)}</span>
                              <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                {r.status || 'VERIFIED'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── 3. PRIOR APPLICATIONS / LEADS LOGS ── */}
      {priorLeads.length > 0 && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3">
          <h4 className="font-extrabold text-[13px] text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <span>📋</span>
            <span>Historical Lead Applications ({priorLeads.length})</span>
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[9.5px] font-black">
                <tr>
                  <th className="p-2.5">Lead Number</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Requested Amount</th>
                  <th className="p-2.5">Approved Amount</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {priorLeads.map((pl, pIdx) => (
                  <tr key={pl.id || pIdx} className="hover:bg-slate-50/70">
                    <td className="p-2.5 font-mono font-bold text-slate-900">{pl.lead_number || `LEAD-${pl.id}`}</td>
                    <td className="p-2.5 text-slate-500">{pl.dateFormatted || formatDate(pl.created_at)}</td>
                    <td className="p-2.5 font-bold">{formatCurrency(pl.requested_amount)}</td>
                    <td className="p-2.5 font-bold text-teal-900">{formatCurrency(pl.approved_amount || pl.requested_amount)}</td>
                    <td className="p-2.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {pl.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
