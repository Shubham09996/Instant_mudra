import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { 
  IndianRupee, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  ArrowUpRight, 
  Receipt, 
  CreditCard, 
  Building2, 
  ExternalLink, 
  Plus, 
  X, 
  ShieldCheck, 
  Calendar,
  Layers,
  Sparkles,
  TrendingUp,
  FileText,
  RefreshCw,
  Loader2,
  AlertTriangle
} from "lucide-react";
import { BLUE, BLUE_DARK, GREEN_DARK } from "../../app/data";
import { API_BASE_URL } from "../../utils/api";
import { isRejectedLeadLocked } from "../../utils/helpers";
import { toast } from "sonner";

interface RepaymentRecord {
  id: number;
  loanId?: string;
  orderId: string;
  cfOrderId?: string;
  cfPaymentId: string;
  bankReference?: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentGroup?: string;
  paymentMessage?: string;
  status: string;
  paymentTime: string;
}

interface LoanItem {
  id: string;
  applicationId: number | string;
  loanNo: string;
  loanAmount: number;
  purpose: string;
  status: string;
  appliedOn: string;
  disbursedOn: string | null;
  dueDate: string;
  closedOn: string | null;
  tenureDays: number;
  roi: string;
  processingFee: number;
  gstOnPf: number;
  totalDeductions: number;
  netDisbursedAmount: number;
  interest: number;
  penalInterest: number;
  totalRepaymentAmount: number;
  amountPaid: number;
  outstandingBalance: number;
  isOverdue: boolean;
  overdueDays: number;
  isApproved?: boolean;
  isDisbursed?: boolean;
  bankAccount?: any;
  repayments?: RepaymentRecord[];
}

export function RepaymentSubTab({ loan, onReload }: { loan?: any; onReload?: () => void }) {
  const [loans, setLoans] = useState<any[]>(loan?.loans || []);
  const [selectedLoanIndex, setSelectedLoanIndex] = useState<number>(0);
  const [selectedLoanForModal, setSelectedLoanForModal] = useState<LoanItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recordAmount, setRecordAmount] = useState("");
  const [recordMethod, setRecordMethod] = useState("UPI");
  const [recordRemarks, setRecordRemarks] = useState("");
  const [isSubmittingRepay, setIsSubmittingRepay] = useState(false);

  // Lock body scroll and handle Escape key when modals are open
  useEffect(() => {
    const isAnyModalOpen = Boolean(selectedLoanForModal) || showRecordModal;
    if (isAnyModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setSelectedLoanForModal(null);
          setShowRecordModal(false);
        }
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [selectedLoanForModal, showRecordModal]);

  const userId = loan?.id ? String(loan.id).replace('GP-LEAD-', '').replace('USR-', '') : '';

  const fetchLoans = async () => {
    if (!userId) return;
    try {
      setLoading(true);
      const token = sessionStorage.getItem('telecaller_token');
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${userId}/loans`, {
        headers: {
          'Authorization': `Bearer ${token}`
        },
        credentials: 'include'
      });
      const data = await res.json();
      if (data.status === 'success' && Array.isArray(data.data) && data.data.length > 0) {
        setLoans(data.data);
      }
    } catch (err) {
      console.error("Error fetching lead loans:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (loan?.loans && loan.loans.length > 0) {
      setLoans(loan.loans);
    } else {
      fetchLoans();
    }
  }, [loan]);

  useEffect(() => {
    const handleRefresh = () => fetchLoans();
    window.addEventListener('refresh-subtab', handleRefresh);
    return () => window.removeEventListener('refresh-subtab', handleRefresh);
  }, [userId]);

  const activeSelectedLoan: any = (() => {
    const raw = loans.length > 0 ? loans[selectedLoanIndex] || loans[0] : null;
    const cam = loan?.cam_details;
    if (!raw && !cam) return null;

    const principal = Number(
      (raw?.loanAmount && raw.loanAmount > 0) ? raw.loanAmount :
      (raw?.principal_amount && Number(raw.principal_amount) > 0) ? Number(raw.principal_amount) :
      (cam?.loanApproved ? Number(cam.loanApproved) : null) ||
      (cam?.loan_approved ? Number(cam.loan_approved) : null) ||
      (cam?.loan_recommended ? Number(cam.loan_recommended) : null) ||
      (Number(loan?.loanAmount) || 0)
    );
    const tenure = Number(
      raw?.tenureDays ? raw.tenureDays :
      raw?.tenure_days ? Number(raw.tenure_days) :
      (cam?.tenureDays ? Number(cam.tenureDays) : null) ||
      (cam?.tenure_days ? Number(cam.tenure_days) : null) ||
      (loan?.tenure ? Number(loan.tenure) : 30)
    );

    const pf = raw?.processingFee !== undefined ? Number(raw.processingFee) : (raw?.fees_amount !== undefined ? Number(raw.fees_amount) : (cam?.processingFee ? Number(cam.processingFee) : Math.round(principal * 0.098)));
    const gst = raw?.gstOnPf !== undefined ? Number(raw.gstOnPf) : (cam?.gstOnProcessingFee ? Number(cam.gstOnProcessingFee) : Math.round(pf * 0.18));
    const totalDeductions = pf + gst;
    const netDisbursed = Math.max(0, principal - totalDeductions);

    // Standard 1% per day ROI
    const standardInterest = raw?.interest !== undefined ? Number(raw.interest) : (raw?.interest_amount !== undefined ? Number(raw.interest_amount) : (cam?.interestAmount ? Number(cam.interestAmount) : Math.round(principal * 0.01 * tenure)));

    const dueDate = raw?.dueDate || raw?.maturity_date || cam?.repayDate || cam?.repay_date || '—';

    let isOverdue = false;
    let overdueDays = 0;
    let daysRemaining = tenure;

    if (dueDate && dueDate !== '—') {
      try {
        let dDate: Date | null = null;
        if (typeof dueDate === 'string' && dueDate.includes('-')) {
          const parts = dueDate.split('-');
          if (parts[0].length === 4) {
            dDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          } else if (parts[2].length === 4) {
            dDate = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
          }
        } else {
          dDate = new Date(dueDate);
        }

        if (dDate && !isNaN(dDate.getTime())) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          dDate.setHours(0, 0, 0, 0);
          const diffDays = Math.floor((today.getTime() - dDate.getTime()) / (1000 * 60 * 60 * 24));
          if (diffDays > 0) {
            isOverdue = true;
            overdueDays = diffDays;
            daysRemaining = 0;
          } else {
            daysRemaining = Math.max(0, -diffDays);
          }
        }
      } catch {}
    }

    // 2% per day overdue penal interest
    const penalInterest = (isOverdue && overdueDays > 0) ? Math.round(principal * 0.02 * overdueDays) : 0;
    const totalPayable = principal + standardInterest + penalInterest;
    const totalRepaid = Number(raw?.totalAmountRepaid || raw?.amount_paid || 0);
    const outstandingBalance = Math.max(0, totalPayable - totalRepaid);

    const leadStatusUpper = String(loan?.status || loan?.application_status || loan?.lead_status || '').toUpperCase();
    const rawStatusUpper = String(raw?.status || '').toUpperCase();

    // Actual disbursement strictly requires DISBURSED status or explicit disbursement timestamp
    const isDisb = Boolean(
      raw?.isDisbursed || 
      loan?.isDisbursed ||
      loan?.disbursed > 0 || 
      loan?.disbursed_amount > 0 || 
      Boolean(loan?.disbursed_at) ||
      Boolean(raw?.disbursement_date) ||
      rawStatusUpper === 'DISBURSED' ||
      leadStatusUpper === 'DISBURSED'
    );

    const isClosed = rawStatusUpper === 'CLOSED' || rawStatusUpper === 'REPAID' || leadStatusUpper === 'CLOSED' || leadStatusUpper === 'REPAID';

    const isAppr = Boolean(
      isDisb ||
      isClosed ||
      raw?.isApproved || 
      cam?.id || 
      ['APPROVED', 'SANCTIONED', 'DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes(rawStatusUpper) ||
      ['APPROVED', 'SANCTIONED', 'DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes(leadStatusUpper)
    );

    return {
      id: raw?.id || loan?.id,
      applicationId: raw?.applicationId || loan?.application_no || loan?.applicationNo || loan?.id,
      loanNo: loan?.loan_id || loan?.loanId || raw?.loan_id || raw?.loanNo || raw?.loan_account_number || "—",
      loanAmount: principal,
      purpose: raw?.purpose || cam?.endUse || loan?.purpose || '—',
      status: isClosed ? 'CLOSED' : isDisb ? 'DISBURSED' : isAppr ? 'APPROVED' : (raw?.status || loan?.status || 'IN REVIEW'),
      rawStatus: raw?.rawStatus || loan?.status || 'in review',
      isApproved: isAppr,
      isDisbursed: isDisb,
      appliedOn: raw?.appliedOn || loan?.appliedOn || '—',
      disbursedOn: raw?.disbursedOn || raw?.disbursement_date || loan?.disbursed_at || (isDisb ? loan?.appliedOn : null),
      dueDate: dueDate,
      closedOn: raw?.closedOn || null,
      tenureDays: tenure,
      roi: "1.0% / day",
      penalRoi: "2.0% / day (Post Due Date)",
      processingFee: pf,
      gstOnPf: gst,
      totalDeductions: totalDeductions,
      netDisbursedAmount: netDisbursed,
      interest: standardInterest,
      penalInterest: penalInterest,
      totalAmountPayable: totalPayable,
      totalAmountRepaid: totalRepaid,
      outstandingBalance: outstandingBalance,
      daysRemaining: daysRemaining,
      isOverdue: isOverdue,
      overdueDays: overdueDays,
      bankAccount: {
        bankName: raw?.bankAccount?.bankName || loan?.banking?.bankName || 'Bank Account',
        accountNumber: raw?.bankAccount?.accountNumber || loan?.banking?.accountNumber || '—',
        ifsc: raw?.bankAccount?.ifsc || loan?.banking?.ifsc || '—',
        accountHolder: raw?.bankAccount?.accountHolder || loan?.banking?.accountName || loan?.name || 'Customer',
        utr: raw?.bankAccount?.utr || loan?.banking?.utr || loan?.disbursed_at || '—',
        channel: 'IMPS'
      },
      repayments: raw?.repayments || []
    };
  })();

  const isApproved = Boolean(activeSelectedLoan?.isApproved);
  const isDisbursed = Boolean(activeSelectedLoan?.isDisbursed);
  const isClosed = (activeSelectedLoan?.status || '').toUpperCase() === 'CLOSED' || (activeSelectedLoan?.status || '').toUpperCase() === 'REPAID';
  const isLeadLocked = isRejectedLeadLocked(loan);

  const handleRecordRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLeadLocked) {
      toast.error("Lead is rejected. Recording repayments is locked.");
      return;
    }
    if (!recordAmount || Number(recordAmount) <= 0) {
      toast.warning("Please enter a valid repayment amount.");
      return;
    }

    try {
      setIsSubmittingRepay(true);
      const token = sessionStorage.getItem('telecaller_token');
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${userId}/record-repayment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          applicationId: activeSelectedLoan?.applicationId,
          amount: Number(recordAmount),
          paymentMethod: recordMethod,
          remarks: recordRemarks
        }),
        credentials: 'include'
      });
      const result = await res.json();
      if (result.status === 'success') {
        toast.success(`Repayment of ₹${Number(recordAmount).toLocaleString('en-IN')} recorded successfully!`);
        setShowRecordModal(false);
        setRecordAmount("");
        setRecordRemarks("");
        await fetchLoans();
      } else {
        toast.error(result.message || "Failed to record repayment.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error submitting repayment.");
    } finally {
      setIsSubmittingRepay(false);
    }
  };

  const formatDate = (d: string | null | undefined) => {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
    } catch {
      return String(d);
    }
  };

  const formatMoney = (val: number | undefined | null) => {
    return `₹${Number(val || 0).toLocaleString("en-IN")}`;
  };

  return (
    <div className="space-y-4">
      {/* Header Bar with Loan Selectors */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
              <Receipt size={18} />
            </span>
            <h3 className="text-sm font-bold text-gray-900">
              Customer Loan Accounts & Repayment Ledger
            </h3>
            <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-slate-200">
              {loans.length} {loans.length === 1 ? 'Loan' : 'Loans'} Total
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Tap on any Loan ID to inspect comprehensive A-to-Z financial deductions, interest, repaid amounts, and payment history.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onReload && (
            <button
              type="button"
              onClick={onReload}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-slate-50 text-gray-700 shadow-xs transition-all cursor-pointer"
            >
              <RefreshCw size={13} className="text-gray-500" /> Reload Repayment
            </button>
          )}
          {activeSelectedLoan && !isLeadLocked && (
            <button
              onClick={() => setShowRecordModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 text-white shadow-md shadow-teal-900/20 transition-all cursor-pointer"
            >
              <Plus size={14} /> Record Manual Repayment
            </button>
          )}
        </div>
      </div>

      {/* Loan Tabs Selector */}
      {loans.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {loans.map((l, index) => {
            const isSelected = selectedLoanIndex === index;
            const lNumber = l.loan_account_number || l.loanNo || l.loan_id || l.loanId || loan?.loan_id || loan?.loanId || (l.id ? `LOAN-${l.id}` : "Loan");
            const lAmount = Number(l.principal_amount || l.loanAmount || l.amount || l.total_payable || loan?.loanAmount || 0);
            const rawStatus = String(l.status || loan?.status || "ACTIVE").toUpperCase();
            const isClosed = rawStatus === "CLOSED" || rawStatus === "REPAID";
            const isOverdue = Boolean(l.isOverdue);
            const isDisbursed = rawStatus === "DISBURSED" || rawStatus === "ACTIVE" || Boolean(l.disbursement_date);
            const displayStatus = isClosed ? "CLOSED" : isOverdue ? "OVERDUE" : isDisbursed ? "DISBURSED" : rawStatus;

            return (
              <button
                key={l.id || index}
                onClick={() => setSelectedLoanIndex(index)}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                  isSelected
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-slate-900/10"
                    : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                }`}
              >
                <Layers size={14} className={isSelected ? "text-blue-400" : "text-gray-400"} />
                <span className="font-mono">{lNumber}</span>
                <span className="text-[11px] opacity-90">({formatMoney(lAmount)})</span>
                <span
                  className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                    isClosed
                      ? "bg-slate-100 text-slate-700 border-slate-300"
                      : isOverdue
                      ? "bg-rose-100 text-rose-700 border-rose-300"
                      : "bg-emerald-100 text-emerald-800 border-emerald-300"
                  }`}
                >
                  {displayStatus}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeSelectedLoan ? (
        <div className="space-y-4">
            {/* Status Notice if Loan is NOT approved yet */}
            {!isApproved && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4.5 text-amber-900 shadow-2xs">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-amber-100 text-amber-700 flex-shrink-0 mt-0.5">
                    <Clock size={20} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black uppercase tracking-wide">Loan Application Pending Approval</span>
                      <span className="text-[10px] font-bold bg-amber-200/70 text-amber-900 px-2 py-0.5 rounded-full border border-amber-300">
                        {activeSelectedLoan.status}
                      </span>
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      This customer has applied for <strong>{formatMoney(activeSelectedLoan.loanAmount)}</strong> on <strong>{formatDate(activeSelectedLoan.appliedOn)}</strong>. 
                      Active financial structure, interest accrual, and repayment recovery schedule will activate once the loan is approved and disbursed by the credit team.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Main Key Figures Highlight Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. Loan Amount */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  {isApproved ? 'Principal Sanctioned' : 'Principal Requested'}
                </span>
                <p className="text-base font-black text-gray-900 mt-1">{formatMoney(activeSelectedLoan.loanAmount)}</p>
                <span className="text-[10px] text-gray-500 font-medium">
                  {isApproved ? `ROI: ${activeSelectedLoan.roi}` : 'ROI: Pending Sanction'}
                </span>
              </div>

              {/* 2. Disbursed Principal */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Net Disbursed</span>
                <p className="text-base font-black text-blue-700 mt-1">
                  {isDisbursed ? formatMoney(activeSelectedLoan.netDisbursedAmount) : '—'}
                </p>
                <span className="text-[10px] text-gray-500 font-medium">
                  {isApproved ? `Fees: ${formatMoney(activeSelectedLoan.totalDeductions)}` : 'Pending Approval'}
                </span>
              </div>

              {/* 3. Total Amount Payable */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Total Repayable</span>
                <p className="text-base font-black text-purple-700 mt-1">
                  {isApproved ? formatMoney(activeSelectedLoan.totalAmountPayable) : '—'}
                </p>
                <span className="text-[10px] text-gray-500 font-medium">
                  {isApproved ? `Interest: +${formatMoney(activeSelectedLoan.interest)}` : 'Pending Approval'}
                </span>
              </div>

              {/* 4. Total Repaid */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Amount Repaid</span>
                <p className="text-base font-black text-emerald-600 mt-1">{formatMoney(activeSelectedLoan.totalAmountRepaid)}</p>
                <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-0.5">
                  <CheckCircle2 size={10} /> Received
                </span>
              </div>

              {/* 5. Outstanding Balance */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Outstanding Balance</span>
                <p className={`text-base font-black mt-1 ${isApproved && activeSelectedLoan.outstandingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {isApproved ? formatMoney(activeSelectedLoan.outstandingBalance) : '₹0'}
                </p>
                <span className="text-[10px] font-medium text-gray-500">
                  {!isApproved ? 'Pending Sanction' : activeSelectedLoan.outstandingBalance === 0 ? 'All Cleared' : 'Pending Recovery'}
                </span>
              </div>

              {/* 6. Tenure / Due Status */}
              <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Due Date</span>
                <p className="text-sm font-bold text-gray-900 mt-1">
                  {isDisbursed ? formatDate(activeSelectedLoan.dueDate) : '—'}
                </p>
                <span className={`text-[10px] font-bold flex items-center gap-1 ${!isDisbursed ? 'text-gray-400' : activeSelectedLoan.isOverdue ? 'text-rose-600' : 'text-amber-600'}`}>
                  <Clock size={10} /> {!isDisbursed ? 'Post-Disbursal' : activeSelectedLoan.isOverdue ? `${activeSelectedLoan.overdueDays}d Overdue` : `${activeSelectedLoan.daysRemaining}d left`}
                </span>
              </div>
            </div>

            {/* Interactive Tap Banner to Open A to Z Sheet */}
            <div 
              onClick={() => setSelectedLoanForModal(activeSelectedLoan)}
              className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:brightness-110 transition-all border border-blue-800/50 group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-blue-300 group-hover:scale-110 transition-transform">
                  <FileText size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black tracking-wide font-mono text-blue-200">{activeSelectedLoan.loanNo}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${isApproved ? 'bg-blue-500/30 text-blue-200 border-blue-400/30' : 'bg-amber-500/30 text-amber-200 border-amber-400/30'}`}>
                      {activeSelectedLoan.status}
                    </span>
                  </div>
                  <p className="text-xs text-blue-200/80 mt-0.5">
                    Click here to view complete <strong>A to Z Financial Sheet</strong> {isApproved ? '(PF, GST, ROI, IMPS Bank Payout, & Full Tax Breakdown)' : '(Application Details)'}.
                  </p>
                </div>
              </div>

              <button 
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-bold shadow-sm group-hover:bg-blue-50 transition-colors w-fit"
              >
                Open Full A-Z Sheet <ArrowUpRight size={14} />
              </button>
            </div>

            {/* 2-Column Ledger & Bank Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              
              {/* Left: Financial Ledger Breakdown Table */}
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
                <div className="px-4 py-3 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                    <TrendingUp size={14} className="text-blue-600" />
                    Loan Financial Structure & Deductions
                  </span>
                  {isApproved ? (
                    <span className="text-[11px] font-mono text-gray-500">{activeSelectedLoan.roi} Daily</span>
                  ) : (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      Pending Credit Approval
                    </span>
                  )}
                </div>
                {isApproved ? (
                  <div className="divide-y divide-gray-100 text-xs">
                    <div className="px-4 py-2.5 flex justify-between items-center bg-white">
                      <span className="text-gray-600">Principal Sanctioned</span>
                      <span className="font-bold text-gray-900">{formatMoney(activeSelectedLoan.loanAmount)}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-slate-50/50">
                      <span className="text-gray-600">Processing Fee (PF ~ 9.8%)</span>
                      <span className="font-semibold text-rose-600">- {formatMoney(activeSelectedLoan.processingFee)}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-white">
                      <span className="text-gray-600">GST on PF (18%)</span>
                      <span className="font-semibold text-rose-600">- {formatMoney(activeSelectedLoan.gstOnPf)}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-blue-50/40 font-semibold">
                      <span className="text-blue-900 font-bold">Net Disbursed to Bank</span>
                      <span className="font-bold text-blue-700">{formatMoney(activeSelectedLoan.netDisbursedAmount)}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-white">
                      <span className="text-gray-600">Standard Interest (1.0%/day over {activeSelectedLoan.tenureDays}d)</span>
                      <span className="font-semibold text-purple-700">+ {formatMoney(activeSelectedLoan.interest)}</span>
                    </div>
                    {activeSelectedLoan.isOverdue && activeSelectedLoan.overdueDays > 0 && (
                      <div className="px-4 py-2.5 flex justify-between items-center bg-rose-50/70 border-y border-rose-200">
                        <span className="text-rose-900 font-bold flex items-center gap-1">
                          <AlertTriangle size={12} className="text-rose-600" />
                          Overdue Penal Interest (2.0%/day for {activeSelectedLoan.overdueDays}d overdue)
                        </span>
                        <span className="font-black text-rose-700">+ {formatMoney(activeSelectedLoan.penalInterest)}</span>
                      </div>
                    )}
                    <div className="px-4 py-2.5 flex justify-between items-center bg-slate-50 font-bold">
                      <span className="text-gray-800">Total Repayable Amount</span>
                      <span className="text-gray-900">{formatMoney(activeSelectedLoan.totalAmountPayable)}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-emerald-50/60 font-bold">
                      <span className="text-emerald-800">Total Repayments Received</span>
                      <span className="text-emerald-700">{formatMoney(activeSelectedLoan.totalAmountRepaid)}</span>
                    </div>
                    <div className="px-4 py-3 flex justify-between items-center bg-rose-50 font-black text-sm">
                      <span className="text-rose-900">Remaining Balance Left</span>
                      <span className="text-rose-700">{formatMoney(activeSelectedLoan.outstandingBalance)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 text-xs">
                    <div className="px-4 py-2.5 flex justify-between items-center bg-white">
                      <span className="text-gray-600">Principal Requested</span>
                      <span className="font-bold text-gray-900">{formatMoney(activeSelectedLoan.loanAmount)}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-slate-50/50">
                      <span className="text-gray-600">Processing Fee (PF)</span>
                      <span className="font-medium text-gray-400 italic">To be decided upon sanction</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-white">
                      <span className="text-gray-600">GST on PF</span>
                      <span className="font-medium text-gray-400 italic">To be decided upon sanction</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-slate-50/50">
                      <span className="text-gray-600">Net Disbursed Amount</span>
                      <span className="font-medium text-gray-400 italic">To be decided upon sanction</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-white">
                      <span className="text-gray-600">Interest & Daily ROI</span>
                      <span className="font-medium text-gray-400 italic">To be assigned by Credit Team</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-slate-50">
                      <span className="text-gray-700 font-bold">Total Repayable Amount</span>
                      <span className="font-medium text-gray-400 italic">To be calculated upon sanction</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between items-center bg-emerald-50/40">
                      <span className="text-emerald-800 font-bold">Total Repayments Received</span>
                      <span className="text-emerald-700 font-bold">{formatMoney(activeSelectedLoan.totalAmountRepaid)}</span>
                    </div>
                    <div className="px-4 py-3 flex justify-between items-center bg-slate-50 font-black text-sm">
                      <span className="text-gray-700">Remaining Balance Left</span>
                      <span className="text-gray-500 font-medium text-xs">₹0 (Pending Sanction)</span>
                    </div>
                    <div className="p-3 bg-amber-50/60 text-[11px] text-amber-800 leading-normal">
                      ℹ️ <em>Charges, deductions, and repayment schedule will be calculated & assigned by the Credit Team once this loan application is approved.</em>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Disbursal Bank Account & Payout Meta */}
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm flex flex-col justify-between">
                <div>
                  <div className="px-4 py-3 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <Building2 size={14} className="text-emerald-600" />
                      Disbursal Bank & Payout Destination
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {isDisbursed ? 'IMPS Disbursed' : 'IMPS Payout (Destination)'}
                    </span>
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Bank Name</span>
                        <p className="font-bold text-gray-800 mt-0.5">{activeSelectedLoan.bankAccount?.bankName || "Not Provided"}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Account Number</span>
                        <p className="font-mono font-bold text-gray-800 mt-0.5">{activeSelectedLoan.bankAccount?.accountNumber || "—"}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">IFSC Code</span>
                        <p className="font-mono font-bold text-gray-800 mt-0.5">{activeSelectedLoan.bankAccount?.ifsc || "—"}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Account Holder</span>
                        <p className="font-bold text-gray-800 mt-0.5 truncate">{activeSelectedLoan.bankAccount?.accountHolder || loan?.name || "Customer"}</p>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-gray-500">Disbursal Reference / UTR:</span>
                        <span className="font-mono font-bold text-gray-700">
                          {isDisbursed ? (activeSelectedLoan.bankAccount?.utr || `GP_DISB_${activeSelectedLoan.applicationId || '001'}`) : 'Pending Disbursal Approval'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                  <span>Applied: <strong>{formatDate(activeSelectedLoan.appliedOn)}</strong></span>
                  <span>Maturity: <strong>{isDisbursed ? formatDate(activeSelectedLoan.dueDate) : 'Pending Sanction'}</strong></span>
                </div>
              </div>

            </div>

            {/* Repayment Transactions History Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt size={15} className="text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Payment Gateway & Recovery Transactions
                </span>
                <span className="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full">
                  {activeSelectedLoan.repayments?.length || 0} Transactions
                </span>
              </div>
              <span className="text-[11px] text-gray-300">Live Cashfree / Direct Recovery</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="px-3.5 py-2.5 font-bold">#</th>
                    <th className="px-3.5 py-2.5 font-bold">LOAN ID</th>
                    <th className="px-3.5 py-2.5 font-bold">ORDER ID</th>
                    <th className="px-3.5 py-2.5 font-bold">PAYMENT MODE</th>
                    <th className="px-3.5 py-2.5 font-bold">AMOUNT PAID</th>
                    <th className="px-3.5 py-2.5 font-bold">CF PAYMENT ID</th>
                    <th className="px-3.5 py-2.5 font-bold">BANK REF / UTR</th>
                    <th className="px-3.5 py-2.5 font-bold">STATUS</th>
                    <th className="px-3.5 py-2.5 font-bold">PAYMENT DATE & TIME</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {activeSelectedLoan.repayments && activeSelectedLoan.repayments.length > 0 ? (
                    activeSelectedLoan.repayments.map((r, i) => (
                      <tr key={r.id || i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/40"}>
                        <td className="px-3.5 py-2.5 font-bold text-gray-500">{i + 1}</td>
                        <td className="px-3.5 py-2.5 font-mono font-bold text-indigo-700">{r.loanId || activeSelectedLoan.loanNo || "—"}</td>
                        <td className="px-3.5 py-2.5 font-mono font-bold text-blue-600">{r.orderId}</td>
                        <td className="px-3.5 py-2.5 font-semibold text-gray-700">{r.paymentMethod}</td>
                        <td className="px-3.5 py-2.5 font-bold text-emerald-700">{formatMoney(r.amount)}</td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-gray-600">{r.cfPaymentId || "—"}</td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-purple-700 font-semibold">{r.bankReference || "—"}</td>
                        <td className="px-3.5 py-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            r.status === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              : r.status === 'PENDING'
                              ? 'bg-amber-50 text-amber-700 border-amber-300'
                              : 'bg-rose-50 text-rose-700 border-rose-300'
                          }`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-gray-500 font-mono text-[11px]">
                          {r.paymentTime ? new Date(r.paymentTime).toLocaleString("en-IN") : "—"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-gray-400">
                        No online or offline repayment transactions recorded yet for this loan account.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400">
          No loan accounts found for this lead.
        </div>
      )}

      {/* ================= MODAL 1: A TO Z COMPLETE LOAN DETAILS SHEET mounted via Portal ================= */}
      {selectedLoanForModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedLoanForModal(null)}
          style={{ zIndex: 9999999 }}
        >
          <div 
            className="relative max-w-2xl w-full rounded-2xl bg-white p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto my-auto animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-blue-50 text-blue-700">
                  <Receipt size={20} />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-gray-900">
                      Loan 360° A-to-Z Financial Sheet
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-300">
                      {selectedLoanForModal.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 font-mono">
                    Loan ID: {selectedLoanForModal.loanNo} • Application #{selectedLoanForModal.applicationId}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedLoanForModal(null)}
                className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Customer & Core Terms */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase">Customer Name</span>
                <p className="font-bold text-gray-800 truncate">{loan.name}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase">Mobile</span>
                <p className="font-mono font-bold text-gray-800">{loan.mobile}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase">Sanction Date</span>
                <p className="font-bold text-gray-800">{formatDate(selectedLoanForModal.appliedOn)}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase">Repayment Due</span>
                <p className="font-bold text-rose-600">{formatDate(selectedLoanForModal.dueDate)}</p>
              </div>
            </div>

            {/* A to Z Financial Table */}
            {(() => {
              const modalIsApproved = Boolean(selectedLoanForModal.isApproved || ['APPROVED', 'DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes((selectedLoanForModal.status || '').toUpperCase()));

              return (
                <>
                  <div className="border border-gray-200 rounded-xl overflow-hidden text-xs">
                    <div className="bg-slate-900 text-white px-3.5 py-2 font-bold flex justify-between">
                      <span>COMPONENT & DESCRIPTION</span>
                      <span>AMOUNT / VALUE</span>
                    </div>
                    {modalIsApproved ? (
                      <div className="divide-y divide-gray-100">
                        <div className="px-3.5 py-2 flex justify-between">
                          <span className="font-medium text-gray-700">1. Principal Sanctioned Amount</span>
                          <span className="font-black text-gray-900">{formatMoney(selectedLoanForModal.loanAmount)}</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between text-rose-600 bg-rose-50/30">
                          <span>2. Processing Fee (9.8%)</span>
                          <span className="font-semibold">- {formatMoney(selectedLoanForModal.processingFee)}</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between text-rose-600 bg-rose-50/30">
                          <span>3. GST on Processing Fee (18%)</span>
                          <span className="font-semibold">- {formatMoney(selectedLoanForModal.gstOnPf)}</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between font-bold bg-slate-50 text-slate-800">
                          <span>4. Total Upfront Charges Deducted</span>
                          <span className="text-rose-700">- {formatMoney(selectedLoanForModal.totalDeductions)}</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between font-black bg-blue-50 text-blue-900">
                          <span>5. Net Principal Disbursed to Bank</span>
                          <span className="text-blue-700">{formatMoney(selectedLoanForModal.netDisbursedAmount)}</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between">
                          <span className="text-gray-700">6. Standard Daily ROI (Fixed)</span>
                          <span className="font-bold text-gray-900">1.0% per day</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between bg-amber-50/30">
                          <span className="text-gray-700">7. Overdue Penal ROI (Post-Due Date)</span>
                          <span className="font-bold text-rose-700">2.0% per day</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between">
                          <span className="text-gray-700">8. Loan Tenure</span>
                          <span className="font-bold text-gray-900">{selectedLoanForModal.tenureDays} Days</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between text-purple-700 bg-purple-50/30">
                          <span>9. Standard Accrued Interest ({selectedLoanForModal.tenureDays}d)</span>
                          <span className="font-semibold">+ {formatMoney(selectedLoanForModal.interest)}</span>
                        </div>
                        {selectedLoanForModal.isOverdue && selectedLoanForModal.overdueDays > 0 && (
                          <div className="px-3.5 py-2 flex justify-between text-rose-900 bg-rose-100/70 font-bold border-y border-rose-300">
                            <span>10. Overdue Penal Interest (2.0%/d for {selectedLoanForModal.overdueDays}d overdue)</span>
                            <span className="font-black text-rose-800">+ {formatMoney(selectedLoanForModal.penalInterest)}</span>
                          </div>
                        )}
                        <div className="px-3.5 py-2.5 flex justify-between font-black bg-slate-100 text-slate-900">
                          <span>{selectedLoanForModal.isOverdue ? '11. Total Repayable (Principal + Standard + Overdue Penal)' : '10. Total Repayable Amount (Principal + Interest)'}</span>
                          <span className="text-base text-gray-900">{formatMoney(selectedLoanForModal.totalAmountPayable)}</span>
                        </div>
                        <div className="px-3.5 py-2.5 flex justify-between font-black bg-emerald-50 text-emerald-900">
                          <span>{selectedLoanForModal.isOverdue ? '12. Total Repayments Received (Paid so far)' : '11. Total Repayments Received (Paid so far)'}</span>
                          <span className="text-base text-emerald-700">{formatMoney(selectedLoanForModal.totalAmountRepaid)}</span>
                        </div>
                        <div className="px-3.5 py-3 flex justify-between font-black bg-rose-100 text-rose-950 text-sm">
                          <span>{selectedLoanForModal.isOverdue ? '13. Remaining Outstanding Balance' : '12. Remaining Outstanding Balance'}</span>
                          <span className="text-lg text-rose-700">{formatMoney(selectedLoanForModal.outstandingBalance)}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        <div className="px-3.5 py-2 flex justify-between">
                          <span className="font-medium text-gray-700">1. Principal Requested</span>
                          <span className="font-black text-gray-900">{formatMoney(selectedLoanForModal.loanAmount)}</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between text-gray-500 bg-slate-50/30">
                          <span>2. Processing Fee (PF)</span>
                          <span className="italic text-gray-400">To be decided on sanction</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between text-gray-500 bg-slate-50/30">
                          <span>3. GST on Processing Fee</span>
                          <span className="italic text-gray-400">To be decided on sanction</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between font-bold bg-slate-50 text-slate-700">
                          <span>4. Total Upfront Charges</span>
                          <span className="italic text-gray-400">Pending Approval</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between font-semibold bg-slate-50 text-slate-800">
                          <span>5. Net Principal Disbursed</span>
                          <span className="italic text-gray-400">Pending Approval</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between">
                          <span className="text-gray-700">6. Daily Rate of Interest (ROI)</span>
                          <span className="italic text-gray-400">To be assigned by Credit Team</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between">
                          <span className="text-gray-700">7. Loan Tenure</span>
                          <span className="font-bold text-gray-900">{selectedLoanForModal.tenureDays || 45} Days</span>
                        </div>
                        <div className="px-3.5 py-2 flex justify-between text-gray-500 bg-slate-50/30">
                          <span>8. Accrued Interest Charges</span>
                          <span className="italic text-gray-400">Pending Approval</span>
                        </div>
                        <div className="px-3.5 py-2.5 flex justify-between font-black bg-slate-100 text-slate-900">
                          <span>9. Total Repayable Amount</span>
                          <span className="italic text-gray-400">Pending Approval</span>
                        </div>
                        <div className="px-3.5 py-2.5 flex justify-between font-black bg-emerald-50 text-emerald-900">
                          <span>10. Total Repayments Received</span>
                          <span className="text-base text-emerald-700">{formatMoney(selectedLoanForModal.totalAmountRepaid)}</span>
                        </div>
                        <div className="px-3.5 py-3 flex justify-between font-bold bg-slate-100 text-slate-800 text-sm">
                          <span>11. Remaining Outstanding Balance</span>
                          <span className="text-sm text-gray-500 font-medium">₹0 (Pending Sanction)</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Disbursal Bank Snapshot */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                    <span className="text-[10px] font-bold text-gray-400 uppercase block">
                      {modalIsApproved ? 'Disbursed Bank Account' : 'Payout Destination Bank Account'}
                    </span>
                    <div className="flex flex-wrap justify-between gap-2 text-gray-700 font-medium">
                      <span>Bank: <strong>{selectedLoanForModal.bankAccount?.bankName || "Not Provided"}</strong></span>
                      <span>A/C: <strong className="font-mono">{selectedLoanForModal.bankAccount?.accountNumber || "—"}</strong></span>
                      <span>IFSC: <strong className="font-mono">{selectedLoanForModal.bankAccount?.ifsc || "—"}</strong></span>
                      <span>Channel: <strong>IMPS</strong></span>
                    </div>
                  </div>
                </>
              );
            })()}

            {/* Footer */}
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedLoanForModal(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Close Sheet
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ================= MODAL 2: RECORD MANUAL REPAYMENT mounted via Portal ================= */}
      {showRecordModal && activeSelectedLoan && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => setShowRecordModal(false)}
          style={{ zIndex: 9999999 }}
        >
          <div 
            className="relative max-w-md w-full rounded-2xl bg-white p-5 shadow-2xl space-y-4 my-auto animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-rose-600" />
                <h3 className="text-sm font-bold text-gray-900">
                  Record Manual / Direct Repayment
                </h3>
              </div>
              <button 
                onClick={() => setShowRecordModal(false)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleRecordRepayment} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Loan Account</label>
                <input 
                  type="text" 
                  disabled 
                  value={`${activeSelectedLoan.loanNo} (Outstanding: ${formatMoney(activeSelectedLoan.outstandingBalance)})`}
                  className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50 font-bold text-gray-700"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Repayment Amount (₹) *</label>
                <input 
                  type="number" 
                  required
                  value={recordAmount}
                  onChange={(e) => setRecordAmount(e.target.value)}
                  placeholder={`Max: ${activeSelectedLoan.outstandingBalance}`}
                  className="w-full p-2.5 rounded-xl border border-gray-300 font-bold text-gray-900 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Payment Method *</label>
                <select
                  value={recordMethod}
                  onChange={(e) => setRecordMethod(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-300 font-semibold text-gray-800 bg-white"
                >
                  <option value="UPI">Direct UPI / QR Code</option>
                  <option value="IMPS">IMPS / NEFT Bank Transfer</option>
                  <option value="CASHFREE_SETTLED">Cashfree PG Reconciliation</option>
                  <option value="CASH">Cash Collection</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Remarks / Reference UTR</label>
                <input 
                  type="text" 
                  value={recordRemarks}
                  onChange={(e) => setRecordRemarks(e.target.value)}
                  placeholder="e.g. UTR #12345678, Verified with bank statement"
                  className="w-full p-2.5 rounded-xl border border-gray-300 text-gray-800 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRepay}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 text-white font-bold transition-all shadow-md shadow-teal-900/20 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingRepay && <Loader2 size={14} className="animate-spin" />}
                  <span>{isSubmittingRepay ? "Recording..." : "Confirm Repayment"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
