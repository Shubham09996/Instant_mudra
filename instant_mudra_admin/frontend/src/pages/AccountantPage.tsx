import React, { useState, useEffect, useMemo } from "react";
import {
  accountantService,
  AccountantKPI,
  DisbursalRecord,
  DSASettlementRecord,
  RepaymentRecord,
  AccountingOfficer,
} from "../services/accountantService";
import { Modal } from "../components/common/Modal";
import { fmt } from "../utils/formatters";
import { formatToIST } from "../utils/dateUtils";
import { PeriodKey, formatDateInput, isDateInPeriod } from "../utils/datePeriodUtils";
import { PeriodFilterRibbon } from "../components/common/PeriodFilterRibbon";
import staffService from "../services/staffService";
import { branchService } from "../services/branchService";
import { CanonicalBranch, sortBranchesAlphabetically, createBranchMatcher } from "../utils/branchUtils";

export function AccountantPage() {
  // Navigation tabs (Queue is first & default: Credit-Style A to Z Leads)
  const [activeTab, setActiveTab] = useState<
    "queue" | "disbursals" | "dsa_settlements" | "repayments" | "reconciliation" | "personnel"
  >("queue");

  // Specialized Credit-Style Accounts Queue & Lifecycle States (A to Z)
  const [accountantData, setAccountantData] = useState<{
    roster: any[];
    queue: any[];
    cases?: any[];
    activityLogs: any[];
    summary: any;
  } | null>(null);
  const [accountantOfficerFilter, setAccountantOfficerFilter] = useState<string>("all");
  const [accountantStageFilter, setAccountantStageFilter] = useState<string>("all");
  const [accountantSearchQuery, setAccountantSearchQuery] = useState("");
  const [accountantPage, setAccountantPage] = useState<number>(1);
  const [distributingQueue, setDistributingQueue] = useState<boolean>(false);

  // Dedicated Accounts Assignment Modal State
  const [assignAccountantM, setAssignAccountantM] = useState<any | null>(null);
  const [targetAccountantOfficerId, setTargetAccountantOfficerId] = useState<string>("");
  const [assignAccountantNotes, setAssignAccountantNotes] = useState<string>("");
  const [assignAccountantSubmitting, setAssignAccountantSubmitting] = useState<boolean>(false);

  // Dedicated Accounts Disbursal Execution Modal State
  const [disburseModalLead, setDisburseModalLead] = useState<any | null>(null);
  const [disburseUtr, setDisburseUtr] = useState<string>("");
  const [disbursePaymentMode, setDisbursePaymentMode] = useState<string>("NEFT");
  const [disburseRemarks, setDisburseRemarks] = useState<string>("");
  const [disburseSubmitting, setDisburseSubmitting] = useState<boolean>(false);

  // Dedicated Accounts Rejection Modal State
  const [rejectAccountantM, setRejectAccountantM] = useState<any | null>(null);
  const [rejectAccountantReason, setRejectAccountantReason] = useState<string>("Accounts verification decline / Bank or Penny drop mismatch");
  const [rejectAccountantSubmitting, setRejectAccountantSubmitting] = useState<boolean>(false);

  // Global Period Filter State (Default: All Time so live queue loads immediately)
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>("total");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatDateInput(d);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => formatDateInput(new Date()));
  const [selectedBranch, setSelectedBranch] = useState<string>("all");
  const [branches, setBranches] = useState<CanonicalBranch[]>([]);

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res?.data) {
        setBranches(sortBranchesAlphabetically(res.data));
      }
    }).catch(() => {});
  }, []);

  const matchesBranch = useMemo(() => {
    return createBranchMatcher(selectedBranch, branches);
  }, [selectedBranch, branches]);

  // Sub-filter for disbursals
  const [disbursalFilter, setDisbursalFilter] = useState<"all" | "disbursed" | "ready">("all");

  // Search query
  const [searchQuery, setSearchQuery] = useState("");

  // Loading & notification state
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");

  // Data states
  const [kpi, setKpi] = useState<AccountantKPI>({
    totalDisbursedAmount: 0,
    totalDisbursedCount: 0,
    readyToDisburseCount: 0,
    readyToDisburseAmount: 0,
    totalRepaidAmount: 0,
    totalRepaymentsCount: 0,
    totalOutstanding: 0,
    activeLoansCount: 0,
    dsaSourcedVolume: 0,
    dsaDisbursedVolume: 0,
    dsaCommissionAccrued: 0,
    dsaCommissionSettled: 0,
    dsaCommissionPending: 0,
    processingFeeRevenue: 0,
    gstCollected: 0,
    escrowFloatBalance: 0,
    accountingOfficersCount: 0,
  });

  const [disbursals, setDisbursals] = useState<DisbursalRecord[]>([]);
  const [dsaSettlements, setDsaSettlements] = useState<DSASettlementRecord[]>([]);
  const [repayments, setRepayments] = useState<RepaymentRecord[]>([]);
  const [personnel, setPersonnel] = useState<AccountingOfficer[]>([]);

  // Modal states
  const [executeModalOpen, setExecuteModalOpen] = useState(false);
  const [selectedDisbursal, setSelectedDisbursal] = useState<DisbursalRecord | null>(null);
  const [executeUtr, setExecuteUtr] = useState("");
  const [executeMode, setExecuteMode] = useState("NEFT");
  const [executeRemarks, setExecuteRemarks] = useState("");

  const [settleDsaModalOpen, setSettleDsaModalOpen] = useState(false);
  const [selectedDsa, setSelectedDsa] = useState<DSASettlementRecord | null>(null);
  const [settleUtr, setSettleUtr] = useState("");
  const [settleMode, setSettleMode] = useState("NEFT");
  const [settleRemarks, setSettleRemarks] = useState("");

  const [manualRepayModalOpen, setManualRepayModalOpen] = useState(false);
  const [manualLoanId, setManualLoanId] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualMode, setManualMode] = useState("Direct Bank Transfer");
  const [manualBankRef, setManualBankRef] = useState("");
  const [manualRemarks, setManualRemarks] = useState("");

  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState<DisbursalRecord | null>(null);

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  // Load all data
  const loadData = async (showToast = false, isSilent = false) => {
    try {
      if (!isSilent) setLoading(true);
      setErrorMsg(null);

      const [kpiRes, disbRes, dsaRes, repayRes, staffRes, commandRes] = await Promise.all([
        accountantService.getOverview().catch(() => ({ kpi: null })),
        accountantService.getDisbursals({ status: disbursalFilter, search: searchQuery }).catch(() => ({ data: [] })),
        accountantService.getDSASettlements({ search: searchQuery }).catch(() => ({ data: [] })),
        accountantService.getRepayments({ search: searchQuery }).catch(() => ({ data: [] })),
        accountantService.getPersonnel().catch(() => ({ data: [] })),
        staffService.getAccountantCommandCenter().catch(() => null),
      ]);

      if (kpiRes && kpiRes.kpi) setKpi(kpiRes.kpi);
      if (disbRes && disbRes.data) setDisbursals(disbRes.data);
      if (dsaRes && dsaRes.data) setDsaSettlements(dsaRes.data);
      if (repayRes && repayRes.data) setRepayments(repayRes.data);
      if (staffRes && staffRes.data) setPersonnel(staffRes.data);
      if (commandRes) setAccountantData(commandRes);

      const now = new Date();
      setLastRefreshed(fmt.time(now, true));

      if (showToast) {
        setSuccessMsg("Financial ledgers and bank balances refreshed successfully.");
        setTimeout(() => setSuccessMsg(null), 3000);
      }
    } catch (err: any) {
      console.error("Accountant data load failed:", err);
      setErrorMsg(err.message || "Failed to load financial records");
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  // Initial load & real-time auto-polling every 15 seconds (pauses when tab minimized)
  useEffect(() => {
    loadData(false, false);
    const timer = setInterval(() => {
      if (document.hidden) return;
      loadData(false, true);
    }, 15000);
    return () => clearInterval(timer);
  }, [activeTab, disbursalFilter]);

  useEffect(() => {
    setAccountantPage(1);
  }, [selectedPeriod, selectedBranch, customStart, customEnd]);

  // Auto Distribute Queue Handler
  const handleAutoDistributeAccountantCases = async () => {
    setDistributingQueue(true);
    try {
      const res = await staffService.autoDistributeAccountantQueue();
      if (res && res.success) {
        setSuccessMsg(`⚡ Auto-distributed ${res.distributedCount || 0} leads across online Accounts Officers!`);
        setTimeout(() => setSuccessMsg(null), 4000);
        loadData(false);
      } else {
        alert(res?.message || "Failed to auto-distribute accounts leads.");
      }
    } catch (err: any) {
      alert("Error during auto-distribution: " + (err.message || "Unknown error"));
    } finally {
      setDistributingQueue(false);
    }
  };

  // Assign Officer Submit Handler
  const handleAssignAccountantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignAccountantM) return;
    setAssignAccountantSubmitting(true);
    try {
      const offIdNum = targetAccountantOfficerId === "unassigned" || !targetAccountantOfficerId ? null : Number(targetAccountantOfficerId);
      const selectedOff = (accountantData?.roster || []).find((c: any) => String(c.dbId || c.id) === String(targetAccountantOfficerId));
      const offName = selectedOff ? selectedOff.name : (targetAccountantOfficerId === "unassigned" ? "Unassigned" : "Accounts Officer");

      const ok = await staffService.updateAccountantCase(assignAccountantM.workflowId || assignAccountantM.leadId || assignAccountantM.dbId, {
        officerId: offIdNum,
        remarks: assignAccountantNotes ? `Assigned to ${offName} by Admin. Note: ${assignAccountantNotes}` : `Assigned to ${offName} by Admin`
      });

      if (ok) {
        setSuccessMsg(`✅ Case ${assignAccountantM.appNumber || assignAccountantM.leadNumber} assigned to ${offName}!`);
        setTimeout(() => setSuccessMsg(null), 4000);
        setAssignAccountantM(null);
        setTargetAccountantOfficerId("");
        setAssignAccountantNotes("");
        loadData(false);
      } else {
        alert("Failed to assign accounts case. Please try again.");
      }
    } catch (err) {
      console.error("Assign Accountant error:", err);
      alert("An error occurred while assigning accounts case.");
    } finally {
      setAssignAccountantSubmitting(false);
    }
  };

  // Execute Direct Disbursal Handler
  const handleDisburseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disburseModalLead) return;
    if (!disburseUtr.trim()) {
      alert("Please enter the Bank UTR / Transaction Reference Number.");
      return;
    }
    setDisburseSubmitting(true);
    try {
      const ok = await staffService.executeDisbursalDirect(
        disburseModalLead.workflowId || disburseModalLead.leadId || disburseModalLead.dbId,
        {
          bankUtr: disburseUtr.trim(),
          paymentMode: disbursePaymentMode,
          remarks: disburseRemarks ? `Direct Disbursal recorded by Admin. UTR: ${disburseUtr.trim()}. Notes: ${disburseRemarks}` : `Direct Disbursal executed by Admin. UTR: ${disburseUtr.trim()}`
        }
      );

      if (ok) {
        setSuccessMsg(`🎉 Loan ${disburseModalLead.leadNumber || disburseModalLead.appNumber} disbursed successfully! UTR: ${disburseUtr.trim()}`);
        setTimeout(() => setSuccessMsg(null), 5000);
        setDisburseModalLead(null);
        setDisburseUtr("");
        setDisburseRemarks("");
        loadData(false);
      } else {
        alert("Failed to record disbursal. Please check logs.");
      }
    } catch (err: any) {
      console.error("Disburse submit error:", err);
      alert("Failed to execute disbursal: " + (err.message || "Unknown error"));
    } finally {
      setDisburseSubmitting(false);
    }
  };

  // Reject / Decline Handler
  const handleRejectAccountantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectAccountantM) return;
    setRejectAccountantSubmitting(true);
    try {
      const ok = await staffService.updateAccountantCase(rejectAccountantM.workflowId || rejectAccountantM.leadId || rejectAccountantM.dbId, {
        stage: "REJECTED",
        caseStatus: "REJECTED",
        rejectionReason: rejectAccountantReason || "Accounts verification decline / Bank or Penny drop mismatch"
      });

      if (ok) {
        setSuccessMsg(`⛔ Lead ${rejectAccountantM.appNumber || rejectAccountantM.leadNumber} marked as REJECTED.`);
        setTimeout(() => setSuccessMsg(null), 4000);
        setRejectAccountantM(null);
        setRejectAccountantReason("Accounts verification decline / Bank or Penny drop mismatch");
        loadData(false);
      } else {
        alert("Failed to reject accounts case.");
      }
    } catch (err) {
      console.error("Reject Accountant error:", err);
      alert("An error occurred while rejecting case.");
    } finally {
      setRejectAccountantSubmitting(false);
    }
  };

  // Accounts Lead Filtering and Pagination (period + branch aware)
  const accountantBasePool = useMemo(() => {
    return (accountantData?.queue || []).filter((item: any) => {
      const matchesDate = (() => {
        if (selectedPeriod === "total") return true;
        const dStr = item.updated_at || item.created_at || item.disbursedAt || item.createdAt || item.date;
        if (!dStr) return true;
        return isDateInPeriod(dStr, selectedPeriod, customStart, customEnd);
      })();
      return matchesDate && matchesBranch(item);
    });
  }, [accountantData?.queue, selectedPeriod, customStart, customEnd, matchesBranch]);

  const accountantPool = useMemo(() => {
    return accountantBasePool.filter((item: any) => {
      const s = (item.rawStatus || item.stage || item.status || "").toLowerCase();
      const matchesStage =
        accountantStageFilter === "all" ? true :
        accountantStageFilter === "sent_to_accounts" || accountantStageFilter === "fresh" ? (s === "sent_to_accounts" || s === "sent_to_account") :
        accountantStageFilter === "bank_verified" ? (s === "bank_verified" || (item.bankVerificationStatus || "").toLowerCase() === "verified") :
        accountantStageFilter === "enach_pending" ? (s === "enach_pending" || s === "enach_sent" || (item.enachStatus || "").toLowerCase() === "pending") :
        accountantStageFilter === "enach_active" ? (s === "enach_active" || s === "enach_accepted" || (item.enachStatus || "").toLowerCase() === "active") :
        accountantStageFilter === "ready_for_disbursement" || accountantStageFilter === "ready" ? (s === "ready_for_disbursement" || s === "disbursement_pending") :
        accountantStageFilter === "disbursement_initiated" ? (s === "disbursement_initiated") :
        accountantStageFilter === "disbursed" || accountantStageFilter === "paid" ? ["disbursed", "funds_transferred", "completed", "closed"].includes(s) :
        accountantStageFilter === "hold" || accountantStageFilter === "on_hold" ? s.includes("hold") :
        accountantStageFilter === "rejected" ? s.includes("reject") : true;

      const matchesOfficer =
        accountantOfficerFilter === "all" ? true :
        accountantOfficerFilter === "unassigned" ? (!item.officerId || item.officerName === "Unassigned") :
        String(item.officerId) === accountantOfficerFilter;

      const q = accountantSearchQuery.trim().toLowerCase();
      const matchesSearch = !q ? true : (
        (item.name || "").toLowerCase().includes(q) ||
        (item.customerName || "").toLowerCase().includes(q) ||
        (item.mobile || "").includes(q) ||
        (item.leadNumber || "").toLowerCase().includes(q) ||
        (item.appNumber || "").toLowerCase().includes(q) ||
        (item.accountNumber || "").includes(q) ||
        (item.ifscCode || "").toLowerCase().includes(q) ||
        (item.bankUtr || "").toLowerCase().includes(q) ||
        (item.bankName || "").toLowerCase().includes(q) ||
        (item.branchName || "").toLowerCase().includes(q) ||
        (item.branchCode || "").toLowerCase().includes(q)
      );

      return matchesStage && matchesOfficer && matchesSearch;
    });
  }, [accountantBasePool, accountantStageFilter, accountantOfficerFilter, accountantSearchQuery]);

  const filteredActivityLogs = useMemo(() => {
    return (accountantData?.activityLogs || []).filter((l: any) => {
      const matchesDate = selectedPeriod === "total"
        ? true
        : isDateInPeriod(l.created_at || l.createdAt || l.time, selectedPeriod, customStart, customEnd);
      return matchesDate && matchesBranch(l);
    });
  }, [accountantData?.activityLogs, selectedPeriod, customStart, customEnd, matchesBranch]);

  const ACCOUNTANT_PAGE_SIZE = 15;
  const accountantTotalPages = Math.ceil(accountantPool.length / ACCOUNTANT_PAGE_SIZE) || 1;
  const paginatedAccountantQueue = accountantPool.slice(
    (accountantPage - 1) * ACCOUNTANT_PAGE_SIZE,
    accountantPage * ACCOUNTANT_PAGE_SIZE
  );

  // Execute Disbursal Handler
  const handleExecuteDisbursalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDisbursal) return;
    if (!executeUtr.trim()) {
      alert("Please enter a valid Bank UTR number.");
      return;
    }

    try {
      setActionLoading(true);
      await accountantService.executeDisbursal({
        leadDbId: selectedDisbursal.leadDbId,
        bankUtr: executeUtr.trim(),
        paymentMode: executeMode,
        remarks: executeRemarks.trim(),
      });

      setSuccessMsg(`Disbursal executed successfully with UTR: ${executeUtr}`);
      setExecuteModalOpen(false);
      setSelectedDisbursal(null);
      setExecuteUtr("");
      loadData(true);
    } catch (err: any) {
      alert(err.message || "Failed to execute disbursal");
    } finally {
      setActionLoading(false);
    }
  };

  // Settle DSA Commission Handler
  const handleSettleDsaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDsa) return;
    if (!settleUtr.trim()) {
      alert("Please enter a valid Bank Settlement UTR number.");
      return;
    }

    try {
      setActionLoading(true);
      await accountantService.settleDSAPayout({
        dsaDbId: selectedDsa.dbId,
        utrNumber: settleUtr.trim(),
        amount: selectedDsa.netPayableAmount,
        paymentMode: settleMode,
        remarks: settleRemarks.trim(),
      });

      setSuccessMsg(`Commission payout settled for ${selectedDsa.partnerName} with UTR: ${settleUtr}`);
      setSettleDsaModalOpen(false);
      setSelectedDsa(null);
      setSettleUtr("");
      loadData(true);
    } catch (err: any) {
      alert(err.message || "Failed to settle DSA payout");
    } finally {
      setActionLoading(false);
    }
  };

  // Record Manual Repayment Handler
  const handleManualRepaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualLoanId.trim() || !manualAmount.trim() || Number(manualAmount) <= 0) {
      alert("Please enter a valid Loan ID and Amount.");
      return;
    }

    try {
      setActionLoading(true);
      await accountantService.recordManualRepayment({
        loanId: manualLoanId.trim(),
        amount: Number(manualAmount),
        paymentMode: manualMode,
        bankReference: manualBankRef.trim(),
        remarks: manualRemarks.trim(),
      });

      setSuccessMsg(`Repayment of ${fmt.curr(Number(manualAmount))} recorded successfully for ${manualLoanId}`);
      setManualRepayModalOpen(false);
      setManualLoanId("");
      setManualAmount("");
      setManualBankRef("");
      setManualRemarks("");
      loadData(true);
    } catch (err: any) {
      alert(err.message || "Failed to record manual repayment");
    } finally {
      setActionLoading(false);
    }
  };

  // Dynamic CSV Export
  const handleExportCSV = () => {
    let csvContent = "";
    let filename = `FriendlySalary_${activeTab}_${Date.now()}.csv`;

    if (activeTab === "queue") {
      const headers = ["Lead ID", "Customer Name", "Branch", "Branch Code", "Mobile", "Bank Name", "Account No", "IFSC", "CIBIL", "Net Disbursal (₹)", "Sanction (₹)", "Officer", "Status", "Created At"];
      const rows = accountantPool.map((item: any) => [
        item.leadNumber || item.id || "",
        `"${(item.name || item.customerName || "").replace(/"/g, '""')}"`,
        `"${item.branchName || "Unassigned"}"`,
        item.branchCode || "",
        item.mobile || item.phone || "",
        `"${item.bankName || ""}"`,
        `"${item.accountNumber || ""}"`,
        item.ifscCode || "",
        item.cibilScore || "",
        item.netDisbursalAmount || item.netDisbursedAmount || item.loanAmount || 0,
        item.approvedAmount || 0,
        `"${item.officerName || "Unassigned"}"`,
        item.stage || item.status || "",
        `"${formatToIST(item.created_at || item.createdAt)}"`
      ]);
      csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    } else if (activeTab === "disbursals") {
      const headers = ["Loan ID", "Reference", "Borrower", "Branch", "Phone", "Principal (₹)", "Net Disbursed (₹)", "Bank", "Account", "IFSC", "UTR", "Status", "Disbursed Date"];
      const rows = filteredDisbursals.map(d => [
        d.id || "",
        d.loanReferenceNo || "",
        `"${(d.borrowerName || (d as any).customerName || (d as any).applicantName || "Customer").replace(/"/g, '""')}"`,
        `"${(d as any).branchName || "Unassigned"}"`,
        d.phone || (d as any).mobile || "",
        d.principalAmount || (d as any).approvedAmount || 0,
        d.netDisbursedAmount || (d as any).netDisbursal || 0,
        `"${d.bankName || ""}"`,
        `"${d.bankAccountNo || (d as any).accountNumber || ""}"`,
        d.bankIfsc || (d as any).ifsc || "",
        d.bankUtr || (d as any).utr || "",
        d.disbursalStatus || (d as any).status || "",
        `"${d.disbursedAt || (d as any).disbursedOn || ""}"`
      ]);
      csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    } else if (activeTab === "dsa_settlements") {
      const headers = ["DSA Code", "Agency", "Partner", "Phone", "Sourced Book", "Disbursed Book", "Commission Rate %", "Gross Comm", "TDS 5%", "Net Payable", "Status"];
      const rows = dsaSettlements.map(d => [
        d.dsaCode,
        `"${d.agencyName}"`,
        `"${d.partnerName}"`,
        d.phone,
        d.totalSourcedAmount,
        d.totalDisbursedAmount,
        d.commissionRate,
        d.grossCommission,
        d.tdsDeduction,
        d.netPayableAmount,
        d.settlementStatus
      ]);
      csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    } else if (activeTab === "repayments") {
      const headers = ["Order ID", "Loan ID", "Borrower", "Branch", "Amount (₹)", "Principal (₹)", "Interest (₹)", "Mode", "Reference", "Payment Date", "Status"];
      const rows = filteredRepayments.map((r: any) => [
        r.orderId,
        r.loanId,
        `"${r.borrowerName}"`,
        `"${r.branchName || "Unassigned"}"`,
        r.amount,
        r.principalComponent,
        r.interestComponent,
        r.paymentMethod,
        `"${r.bankReference}"`,
        `"${r.paidAt}"`,
        r.status
      ]);
      csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    }

    if (!csvContent) return;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSuccessMsg(`Exported ${activeTab} to ${filename}`);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  // Filtered Disbursals
  const filteredDisbursals = useMemo(() => {
    return disbursals.filter((d) => {
      const q = searchQuery.toLowerCase();
      const bName = (d.borrowerName || (d as any).customerName || (d as any).applicantName || "").toLowerCase();
      const bPhone = (d.phone || (d as any).mobile || "");
      const bId = (d.id || "").toLowerCase();
      const bRef = (d.loanReferenceNo || (d as any).leadNumber || "").toLowerCase();
      const bBank = (d.bankName || "").toLowerCase();
      const bUtr = (d.bankUtr || (d as any).utr || "").toLowerCase();
      const bAcc = (d.bankAccountNo || (d as any).accountNumber || "");

      const matchesSearch =
        !q ||
        bId.includes(q) ||
        bRef.includes(q) ||
        bName.includes(q) ||
        bPhone.includes(q) ||
        bBank.includes(q) ||
        bUtr.includes(q) ||
        bAcc.includes(q);

      const dStatus = d.disbursalStatus || (d as any).status;
      const matchesStatus =
        disbursalFilter === "all" ||
        (disbursalFilter === "disbursed" && dStatus === "DISBURSED") ||
        (disbursalFilter === "ready" && dStatus === "READY_TO_DISBURSE");

      const matchesPeriod = selectedPeriod === "total"
        ? true
        : isDateInPeriod((d as any).rawDisbursedAt || d.disbursedAt || (d as any).createdAt || (d as any).created_at, selectedPeriod, customStart, customEnd);

      return matchesSearch && matchesStatus && matchesPeriod && matchesBranch(d);
    });
  }, [disbursals, searchQuery, disbursalFilter, selectedPeriod, customStart, customEnd, matchesBranch]);

  const filteredRepayments = useMemo(() => {
    return repayments.filter((r: any) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch = !q ||
        (r.borrowerName || "").toLowerCase().includes(q) ||
        (r.loanId || "").toLowerCase().includes(q) ||
        (r.orderId || "").toLowerCase().includes(q) ||
        (r.phone || "").includes(q) ||
        (r.bankReference || "").toLowerCase().includes(q) ||
        (r.branchName || "").toLowerCase().includes(q);
      const matchesPeriod = selectedPeriod === "total"
        ? true
        : isDateInPeriod(r.rawPaidAt || r.paidAt, selectedPeriod, customStart, customEnd);
      return matchesSearch && matchesPeriod && matchesBranch(r);
    });
  }, [repayments, searchQuery, selectedPeriod, customStart, customEnd, matchesBranch]);

  const displayKpi = useMemo<AccountantKPI>(() => {
    if (selectedBranch === "all" && selectedPeriod === "total") return kpi;
    const disbursedOnly = filteredDisbursals.filter(d => (d.disbursalStatus || (d as any).status) === "DISBURSED");
    const readyOnly = accountantBasePool.filter((x: any) => ['ready_for_disbursement', 'disbursement_pending', 'enach_active', 'sent_to_accounts', 'bank_verified'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase()));
    const activeOnly = disbursedOnly.filter((d: any) => !['CLOSED', 'COMPLETED', 'SETTLED', 'PRE_CLOSED', 'PAID'].includes(String(d.loanStatus || '').toUpperCase()));
    return {
      ...kpi,
      totalDisbursedAmount: disbursedOnly.reduce((s, d) => s + Number(d.netDisbursedAmount || d.principalAmount || 0), 0),
      totalDisbursedCount: disbursedOnly.length,
      readyToDisburseCount: readyOnly.length,
      readyToDisburseAmount: readyOnly.reduce((s: number, x: any) => s + Number(x.approvedAmount || x.loanAmount || 0), 0),
      totalRepaidAmount: filteredRepayments.reduce((s, r: any) => s + Number(r.amount || 0), 0),
      totalRepaymentsCount: filteredRepayments.length,
      totalOutstanding: disbursedOnly.reduce((s, d: any) => s + Number(d.outstandingAmount || 0), 0),
      activeLoansCount: activeOnly.length,
      processingFeeRevenue: disbursedOnly.reduce((s, d) => s + Number(d.processingFee || 0), 0),
      gstCollected: disbursedOnly.reduce((s, d) => s + Number(d.gstOnFee || 0), 0),
    };
  }, [kpi, selectedBranch, selectedPeriod, filteredDisbursals, filteredRepayments, accountantBasePool]);

  // Counts for pills (dynamically respecting active branch and period)
  const disbursedCount = useMemo(() => disbursals.filter(d => ((d.disbursalStatus || (d as any).status) === "DISBURSED") && (selectedPeriod === "total" || isDateInPeriod((d as any).rawDisbursedAt || d.disbursedAt || (d as any).createdAt || (d as any).created_at, selectedPeriod, customStart, customEnd)) && matchesBranch(d)).length, [disbursals, selectedPeriod, customStart, customEnd, matchesBranch]);
  const readyCount = useMemo(() => disbursals.filter(d => ((d.disbursalStatus || (d as any).status) === "READY_TO_DISBURSE") && (selectedPeriod === "total" || isDateInPeriod((d as any).rawDisbursedAt || d.disbursedAt || (d as any).createdAt || (d as any).created_at, selectedPeriod, customStart, customEnd)) && matchesBranch(d)).length, [disbursals, selectedPeriod, customStart, customEnd, matchesBranch]);

  // Selected Loan for Repayment matching
  const matchedLoan = useMemo(() => {
    if (!manualLoanId.trim()) return null;
    const target = manualLoanId.trim().toLowerCase();
    return disbursals.find(d => 
      (d.id || "").toLowerCase() === target || 
      (d.loanReferenceNo || (d as any).leadNumber || "").toLowerCase() === target
    );
  }, [disbursals, manualLoanId]);

  return (
    <div className="page-container fade-in">
      {/* ─────────────────────────────────────────────
          COPIED TOAST FLOATER
          ───────────────────────────────────────────── */}
      {copiedText && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "8px 16px",
            borderRadius: 8,
            fontSize: "0.8rem",
            fontWeight: 700,
            boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 8,
            animation: "fadeIn 0.15s ease",
          }}
        >
          <span>✓</span>
          <span>Copied {copiedText} to clipboard</span>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          TOP ACTION TOOLBAR
          ───────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 20,
          background: "#FFFFFF",
          padding: "12px 18px",
          borderRadius: 12,
          border: "1px solid var(--border)",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              background: "#ECFDF5",
              border: "1px solid #A7F3D0",
              borderRadius: 8,
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "#065F46",
            }}
          >
            <span
              className="pulse-dot"
              style={{ width: 7, height: 7, borderRadius: "50%", background: "#10B981" }}
            />
            Treasury & Escrow Banking Gateway Active
          </div>

          {lastRefreshed && (
            <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 500 }}>
              Synced: <strong className="mono" style={{ color: "#334155" }}>{lastRefreshed}</strong>
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={handleExportCSV}
            title="Download CSV report of current view"
            style={{
              padding: "7px 14px",
              fontSize: "0.78rem",
              fontWeight: 600,
              gap: 6,
              borderRadius: 8,
            }}
          >
            <span>📥</span> Export CSV
          </button>

          <button
            className="btn btn-ghost btn-sm"
            onClick={() => loadData(true)}
            disabled={loading}
            style={{
              padding: "7px 14px",
              fontSize: "0.78rem",
              fontWeight: 600,
              gap: 6,
              borderRadius: 8,
            }}
          >
            <span style={{ display: "inline-block", transform: loading ? "rotate(180deg)" : "none", transition: "transform 0.3s ease" }}>
              ↻
            </span>
            {loading ? "Refreshing…" : "Refresh Books"}
          </button>

          <button
            className="btn btn-primary btn-sm"
            onClick={() => setManualRepayModalOpen(true)}
            style={{
              padding: "7px 16px",
              fontSize: "0.78rem",
              fontWeight: 700,
              gap: 6,
              borderRadius: 8,
            }}
          >
            <span>+</span> Record Repayment
          </button>
        </div>
      </div>

      {/* Notifications Alert */}
      {successMsg && (
        <div
          style={{
            background: "#ECFDF5",
            border: "1px solid #A7F3D0",
            color: "#065F46",
            padding: "10px 16px",
            borderRadius: 10,
            fontSize: "0.8125rem",
            fontWeight: 600,
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "0 2px 6px rgba(5, 150, 105, 0.08)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>✓</span>
            <span>{successMsg}</span>
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#065F46", fontWeight: 700, fontSize: "0.9rem" }}
          >
            ✕
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#991B1B",
            padding: "10px 16px",
            borderRadius: 10,
            fontSize: "0.8125rem",
            fontWeight: 600,
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "0 2px 6px rgba(220, 38, 38, 0.08)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>⚠️</span>
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#991B1B", fontWeight: 700, fontSize: "0.9rem" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Universal Period & Branch Filter Ribbon */}
      <PeriodFilterRibbon
        selectedPeriod={selectedPeriod}
        onPeriodChange={(pKey, sDate, eDate) => {
          setSelectedPeriod(pKey);
          if (pKey === "custom" && sDate && eDate) {
            setCustomStart(sDate);
            setCustomEnd(eDate);
          }
        }}
        customStart={customStart}
        customEnd={customEnd}
        onCustomDateChange={(start, end) => {
          setCustomStart(start);
          setCustomEnd(end);
        }}
        selectedBranch={selectedBranch}
        onBranchChange={setSelectedBranch}
        branches={branches}
        showBranchFilter={true}
      />

      {/* ─────────────────────────────────────────────
          TOP FINANCIAL KPI CARDS (FINTECH LUXURY DESIGN)
          ───────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: 14,
          marginBottom: 20,
        }}
      >
        {/* Card 1: Total Disbursed */}
        <div
          className="kpi"
          style={{
            cursor: "pointer",
            background: activeTab === "disbursals" ? "linear-gradient(145deg, #FFFFFF 0%, #EFF6FF 100%)" : undefined,
            borderColor: activeTab === "disbursals" ? "#93C5FD" : undefined,
          }}
          onClick={() => {
            setActiveTab("disbursals");
            setDisbursalFilter("all");
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "linear-gradient(90deg, #7C3AED, #60A5FA)",
              borderRadius: "12px 12px 0 0",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Total Disbursed Book
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "rgba(124, 58, 237, 0.08)",
                border: "1px solid rgba(124, 58, 237, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
              }}
            >
              💸
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.03em", fontFamily: "var(--mono)", lineHeight: 1.15 }}>
            {fmt.curr(displayKpi.totalDisbursedAmount)}
          </div>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: "0.6875rem",
                fontWeight: 700,
                color: "#1D4ED8",
                background: "#EFF6FF",
                border: "1px solid #DBEAFE",
                padding: "1px 6px",
                borderRadius: 4,
              }}
            >
              {displayKpi.totalDisbursedCount} Disbursed
            </span>
            {displayKpi.readyToDisburseCount > 0 && (
              <span
                style={{
                  fontSize: "0.6875rem",
                  fontWeight: 700,
                  color: "#B45309",
                  background: "#FFFBEB",
                  border: "1px solid #FDE68A",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {displayKpi.readyToDisburseCount} Ready
              </span>
            )}
          </div>
        </div>

        {/* Card 2: Total Repaid */}
        <div
          className="kpi"
          style={{
            cursor: "pointer",
            background: activeTab === "repayments" ? "linear-gradient(145deg, #FFFFFF 0%, #ECFDF5 100%)" : undefined,
            borderColor: activeTab === "repayments" ? "#A7F3D0" : undefined,
          }}
          onClick={() => setActiveTab("repayments")}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "linear-gradient(90deg, #059669, #34D399)",
              borderRadius: "12px 12px 0 0",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Total Repaid Inflow
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "rgba(5, 150, 105, 0.08)",
                border: "1px solid rgba(5, 150, 105, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
              }}
            >
              🔄
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#065F46", letterSpacing: "-0.03em", fontFamily: "var(--mono)", lineHeight: 1.15 }}>
            {fmt.curr(displayKpi.totalRepaidAmount)}
          </div>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <span
              style={{
                fontSize: "0.6875rem",
                fontWeight: 700,
                color: "#059669",
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                padding: "1px 6px",
                borderRadius: 4,
              }}
            >
              {displayKpi.totalRepaymentsCount} Repayments
            </span>
          </div>
        </div>

        {/* Card 3: Active Outstanding */}
        <div className="kpi">
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "linear-gradient(90deg, #D97706, #FBBF24)",
              borderRadius: "12px 12px 0 0",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Outstanding Receivable
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "rgba(217, 119, 6, 0.08)",
                border: "1px solid rgba(217, 119, 6, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
              }}
            >
              ⏳
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.03em", fontFamily: "var(--mono)", lineHeight: 1.15 }}>
            {fmt.curr(displayKpi.totalOutstanding)}
          </div>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.7rem", color: "#D97706", fontWeight: 600 }}>
              {displayKpi.activeLoansCount} Active Loans (Principal + Int)
            </span>
          </div>
        </div>

        {/* Card 4: DSA Sourced Book */}
        <div
          className="kpi"
          style={{
            cursor: "pointer",
            background: activeTab === "dsa_settlements" ? "linear-gradient(145deg, #FFFFFF 0%, #f0fdfa 100%)" : undefined,
            borderColor: activeTab === "dsa_settlements" ? "#99f6e4" : undefined,
          }}
          onClick={() => setActiveTab("dsa_settlements")}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "linear-gradient(90deg, #7C3AED, #A78BFA)",
              borderRadius: "12px 12px 0 0",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              DSA Sourced Book
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "rgba(124, 58, 237, 0.08)",
                border: "1px solid rgba(124, 58, 237, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
              }}
            >
              🤝
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.03em", fontFamily: "var(--mono)", lineHeight: 1.15 }}>
            {fmt.curr(kpi.dsaSourcedVolume)}
          </div>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.7rem", color: "#7C3AED", fontWeight: 600 }}>
              Disbursed: {fmt.curr(kpi.dsaDisbursedVolume)}
            </span>
          </div>
        </div>

        {/* Card 5: Processing Fee Revenue */}
        <div
          className="kpi"
          style={{
            cursor: "pointer",
            background: activeTab === "reconciliation" ? "linear-gradient(145deg, #FFFFFF 0%, #F0F9FF 100%)" : undefined,
            borderColor: activeTab === "reconciliation" ? "#BAE6FD" : undefined,
          }}
          onClick={() => setActiveTab("reconciliation")}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "linear-gradient(90deg, #0284C7, #38BDF8)",
              borderRadius: "12px 12px 0 0",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Fee & GST Revenue
            </span>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "rgba(2, 132, 199, 0.08)",
                border: "1px solid rgba(2, 132, 199, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
              }}
            >
              🏛️
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.03em", fontFamily: "var(--mono)", lineHeight: 1.15 }}>
            {fmt.curr(displayKpi.processingFeeRevenue)}
          </div>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 600 }}>
              GST (18%): {fmt.curr(displayKpi.gstCollected)}
            </span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────
          SEGMENTED PILL TAB NAVIGATION
          ───────────────────────────────────────────── */}
      <div
        className="tabs-scroll"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          background: "#FFFFFF",
          padding: 6,
          borderRadius: 12,
          border: "1px solid var(--border)",
          marginBottom: 18,
          overflowX: "auto",
          maxWidth: "100%",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
        }}
      >
        <button
          onClick={() => setActiveTab("queue")}
          style={{
            background: activeTab === "queue" ? "linear-gradient(135deg, #0f766e 0%, #042f2e 100%)" : "transparent",
            color: activeTab === "queue" ? "#FFFFFF" : "#64748B",
            fontWeight: activeTab === "queue" ? 700 : 600,
            fontSize: "0.8125rem",
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            cursor: "pointer",
            boxShadow: activeTab === "queue" ? "0 2px 8px rgba(13, 148, 136, 0.25)" : "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            transition: "all 0.15s ease",
          }}
        >
          <span>⚡</span>
          <span>Accounts Leads Queue (A to Z)</span>
          <span
            style={{
              padding: "1px 7px",
              borderRadius: 99,
              fontSize: "0.6875rem",
              background: activeTab === "queue" ? "rgba(255, 255, 255, 0.25)" : "#F1F5F9",
              color: activeTab === "queue" ? "#FFFFFF" : "#475569",
              fontWeight: 800,
            }}
          >
            {accountantPool.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("disbursals")}
          style={{
            background: activeTab === "disbursals" ? "linear-gradient(135deg, #7C3AED 0%, #1738A5 100%)" : "transparent",
            color: activeTab === "disbursals" ? "#FFFFFF" : "#64748B",
            fontWeight: activeTab === "disbursals" ? 700 : 600,
            fontSize: "0.8125rem",
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            cursor: "pointer",
            boxShadow: activeTab === "disbursals" ? "0 2px 8px rgba(124, 58, 237, 0.25)" : "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            transition: "all 0.15s ease",
          }}
        >
          <span>💸</span>
          <span>Disbursals Ledger</span>
          <span
            style={{
              padding: "1px 7px",
              borderRadius: 99,
              fontSize: "0.6875rem",
              background: activeTab === "disbursals" ? "rgba(255, 255, 255, 0.2)" : "#F1F5F9",
              color: activeTab === "disbursals" ? "#FFFFFF" : "#475569",
              fontWeight: 700,
            }}
          >
            {filteredDisbursals.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("dsa_settlements")}
          style={{
            background: activeTab === "dsa_settlements" ? "linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)" : "transparent",
            color: activeTab === "dsa_settlements" ? "#FFFFFF" : "#64748B",
            fontWeight: activeTab === "dsa_settlements" ? 700 : 600,
            fontSize: "0.8125rem",
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            cursor: "pointer",
            boxShadow: activeTab === "dsa_settlements" ? "0 2px 8px rgba(124, 58, 237, 0.25)" : "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            transition: "all 0.15s ease",
          }}
        >
          <span>🤝</span>
          <span>DSA Partner Accounts</span>
          <span
            style={{
              padding: "1px 7px",
              borderRadius: 99,
              fontSize: "0.6875rem",
              background: activeTab === "dsa_settlements" ? "rgba(255, 255, 255, 0.2)" : "#F1F5F9",
              color: activeTab === "dsa_settlements" ? "#FFFFFF" : "#475569",
              fontWeight: 700,
            }}
          >
            {dsaSettlements.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("repayments")}
          style={{
            background: activeTab === "repayments" ? "linear-gradient(135deg, #059669 0%, #047857 100%)" : "transparent",
            color: activeTab === "repayments" ? "#FFFFFF" : "#64748B",
            fontWeight: activeTab === "repayments" ? 700 : 600,
            fontSize: "0.8125rem",
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            cursor: "pointer",
            boxShadow: activeTab === "repayments" ? "0 2px 8px rgba(5, 150, 105, 0.25)" : "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            transition: "all 0.15s ease",
          }}
        >
          <span>🔄</span>
          <span>Repayments & Collections</span>
          <span
            style={{
              padding: "1px 7px",
              borderRadius: 99,
              fontSize: "0.6875rem",
              background: activeTab === "repayments" ? "rgba(255, 255, 255, 0.2)" : "#F1F5F9",
              color: activeTab === "repayments" ? "#FFFFFF" : "#475569",
              fontWeight: 700,
            }}
          >
            {filteredRepayments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("reconciliation")}
          style={{
            background: activeTab === "reconciliation" ? "linear-gradient(135deg, #0284C7 0%, #0369A1 100%)" : "transparent",
            color: activeTab === "reconciliation" ? "#FFFFFF" : "#64748B",
            fontWeight: activeTab === "reconciliation" ? 700 : 600,
            fontSize: "0.8125rem",
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            cursor: "pointer",
            boxShadow: activeTab === "reconciliation" ? "0 2px 8px rgba(2, 132, 199, 0.25)" : "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            transition: "all 0.15s ease",
          }}
        >
          <span>📊</span>
          <span>Treasury & Reconciliation</span>
        </button>

        <button
          onClick={() => setActiveTab("personnel")}
          style={{
            background: activeTab === "personnel" ? "linear-gradient(135deg, #334155 0%, #1E293B 100%)" : "transparent",
            color: activeTab === "personnel" ? "#FFFFFF" : "#64748B",
            fontWeight: activeTab === "personnel" ? 700 : 600,
            fontSize: "0.8125rem",
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            cursor: "pointer",
            boxShadow: activeTab === "personnel" ? "0 2px 8px rgba(51, 65, 85, 0.25)" : "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
            transition: "all 0.15s ease",
          }}
        >
          <span>👥</span>
          <span>Accountant Officers</span>
          <span
            style={{
              padding: "1px 7px",
              borderRadius: 99,
              fontSize: "0.6875rem",
              background: activeTab === "personnel" ? "rgba(255, 255, 255, 0.2)" : "#F1F5F9",
              color: activeTab === "personnel" ? "#FFFFFF" : "#475569",
              fontWeight: 700,
            }}
          >
            {personnel.length}
          </span>
        </button>
      </div>

      {/* ─────────────────────────────────────────────
          TAB 0: ACCOUNTS LEADS QUEUE (CREDIT-STYLE A TO Z LIFECYCLE)
          ───────────────────────────────────────────── */}
      {activeTab === "queue" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Header Title & Subtitle */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12
            }}
          >
            <div>
              <h3 style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
                {accountantStageFilter === "all"
                  ? "All Accounts Leads"
                  : accountantStageFilter === "sent_to_accounts" || accountantStageFilter === "fresh"
                    ? "Fresh / Sent to Accounts Leads"
                    : accountantStageFilter === "bank_verified"
                      ? "Bank Account Verified Leads"
                      : accountantStageFilter === "enach_pending"
                        ? "eNACH Mandate Pending Leads"
                        : accountantStageFilter === "enach_active"
                          ? "eNACH Mandate Active Leads"
                          : accountantStageFilter === "ready_for_disbursement" || accountantStageFilter === "ready"
                            ? "Ready for Disbursement (Payout Awaiting)"
                            : accountantStageFilter === "disbursement_initiated"
                              ? "Disbursement Initiated Leads"
                              : accountantStageFilter === "disbursed" || accountantStageFilter === "paid"
                                ? "Disbursed & Paid Leads"
                                : accountantStageFilter === "hold" || accountantStageFilter === "on_hold"
                                  ? "Accounts On Hold Leads"
                                  : accountantStageFilter === "rejected"
                                    ? "Accounts Declined Applications"
                                    : `Accounts Leads (${accountantStageFilter.replace(/_/g, ' ')})`}
              </h3>
              <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                Salary assessment, bank verification, CIBIL bureau appraisal, eNACH mandate, and loan payouts
              </div>
            </div>
          </div>

          {/* Accounts Quick Status Pill Tabs (Filtered by active period & branch) */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              { key: "all", label: "All Accounts Leads", count: accountantBasePool.length, color: "#0f766e", bg: "#f0fdfa" },
              { key: "sent_to_accounts", label: "Sent to Accounts / Fresh", count: accountantBasePool.filter((x: any) => ['sent_to_accounts', 'sent_to_account'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#6366F1", bg: "#EEF2FF" },
              { key: "bank_verified", label: "Bank Verified", count: accountantBasePool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'bank_verified' || (x.bankVerificationStatus || '').toLowerCase() === 'verified').length, color: "#0D9488", bg: "#F0FDFA" },
              { key: "enach_pending", label: "eNACH Pending", count: accountantBasePool.filter((x: any) => ['enach_pending', 'enach_sent'].includes((x.enachStatus || x.rawStatus || x.status || '').toLowerCase())).length, color: "#EA580C", bg: "#FFF7ED" },
              { key: "enach_active", label: "eNACH Active", count: accountantBasePool.filter((x: any) => ['enach_active', 'enach_accepted', 'active'].includes((x.enachStatus || x.rawStatus || x.status || '').toLowerCase())).length, color: "#059669", bg: "#ECFDF5" },
              { key: "ready_for_disbursement", label: "Ready for Disbursement", count: accountantBasePool.filter((x: any) => ['ready_for_disbursement', 'disbursement_pending'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#2563EB", bg: "#EFF6FF" },
              { key: "disbursement_initiated", label: "Disbursement Initiated", count: accountantBasePool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'disbursement_initiated').length, color: "#D97706", bg: "#FEF3C7" },
              { key: "disbursed", label: "Disbursed / Paid", count: accountantBasePool.filter((x: any) => ['disbursed', 'funds_transferred', 'completed', 'closed'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#16A34A", bg: "#F0FDF4" },
              { key: "hold", label: "Accounts Hold", count: accountantBasePool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold')).length, color: "#F59E0B", bg: "#FFFBEB" },
              { key: "rejected", label: "Accounts Rejected", count: accountantBasePool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length, color: "#DC2626", bg: "#FEF2F2" }
            ].map(tabItem => {
              const isActive = accountantStageFilter === tabItem.key || (tabItem.key === "all" && accountantStageFilter === "all");
              return (
                <button
                  key={tabItem.key}
                  type="button"
                  onClick={() => {
                    setAccountantStageFilter(tabItem.key);
                    setAccountantPage(1);
                  }}
                  style={{
                    background: isActive ? tabItem.color : tabItem.bg,
                    color: isActive ? "#FFFFFF" : tabItem.color,
                    border: `1.5px solid ${isActive ? tabItem.color : tabItem.color + "40"}`,
                    borderRadius: 20,
                    padding: "6px 12px",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    boxShadow: isActive ? `0 2px 8px ${tabItem.color}35` : "none",
                    transition: "all 0.15s ease"
                  }}
                >
                  <span>{tabItem.label}</span>
                  <span
                    style={{
                      background: isActive ? "rgba(255,255,255,0.25)" : tabItem.color + "20",
                      color: isActive ? "#FFFFFF" : tabItem.color,
                      padding: "1px 6px",
                      borderRadius: 10,
                      fontSize: "0.72rem",
                      fontWeight: 800
                    }}
                  >
                    {tabItem.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Filter and Search Controls Toolbar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              background: "#FFFFFF",
              padding: "12px 16px",
              borderRadius: 10,
              border: "1px solid #E2E8F0"
            }}
          >
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {/* Accounts Officer Filter */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Approver / Officer:</label>
                <select
                  value={accountantOfficerFilter}
                  onChange={e => {
                    setAccountantOfficerFilter(e.target.value);
                    setAccountantPage(1);
                  }}
                  className="select"
                  style={{ padding: "6px 10px", borderRadius: 8, fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF", border: "1px solid #CBD5E1" }}
                >
                  <option value="all">All Accounts Officers ({accountantData?.roster?.length || 0})</option>
                  <option value="unassigned">Unassigned Leads</option>
                  {(accountantData?.roster || []).map((o: any) => {
                    const oCount = accountantBasePool.filter((q: any) => String(q.officerId) === String(o.dbId || o.id)).length;
                    return (
                      <option key={o.id} value={String(o.dbId || o.id)}>
                        {o.isOnline ? "🟢" : "⚪"} {o.name} ({oCount} leads)
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Stage Dropdown */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Approval Stage:</label>
                <select
                  value={accountantStageFilter}
                  onChange={e => {
                    setAccountantStageFilter(e.target.value);
                    setAccountantPage(1);
                  }}
                  className="select"
                  style={{ padding: "6px 10px", borderRadius: 8, fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF", border: "1px solid #CBD5E1" }}
                >
                  <option value="all">All Stages ({accountantBasePool.length})</option>
                  <option value="sent_to_accounts">Fresh / Sent to Accounts</option>
                  <option value="bank_verified">Bank Account Verified</option>
                  <option value="enach_pending">eNACH Mandate Pending</option>
                  <option value="enach_active">eNACH Mandate Active</option>
                  <option value="ready_for_disbursement">Ready for Disbursement</option>
                  <option value="disbursement_initiated">Disbursement Initiated</option>
                  <option value="disbursed">Disbursed / Paid</option>
                  <option value="hold">On Hold</option>
                  <option value="rejected">Accounts Declined</option>
                </select>
              </div>

              {/* Auto Assign Status Pill */}
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  padding: "6px 10px",
                  borderRadius: 6,
                  background: "#ECFDF5",
                  color: "#059669",
                  border: "1px solid #A7F3D0",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#059669" }} />
                Auto Assign: Always ON
              </span>

              {/* Auto Distribute Button */}
              {(() => {
                const unassignedCount = accountantBasePool.filter((q: any) => !q.officerId || q.officerName === "Unassigned").length;
                return (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={distributingQueue}
                    onClick={handleAutoDistributeAccountantCases}
                    style={{
                      background: unassignedCount > 0 ? "linear-gradient(135deg, #0f766e 0%, #042f2e 100%)" : "#F1F5F9",
                      color: unassignedCount > 0 ? "#FFFFFF" : "#64748B",
                      border: unassignedCount > 0 ? "1px solid #0f766e" : "1px solid #CBD5E1",
                      fontWeight: 800,
                      fontSize: "0.75rem",
                      padding: "6px 12px",
                      borderRadius: 6,
                      cursor: distributingQueue ? "wait" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: unassignedCount > 0 ? "0 2px 8px rgba(13, 148, 136, 0.25)" : "none"
                    }}
                    title="Equally auto-distribute unassigned accounts leads across online officers"
                  >
                    <span>⚡</span>
                    <span>{distributingQueue ? "Distributing..." : `Auto-Distribute (${unassignedCount} Unassigned)`}</span>
                  </button>
                );
              })()}
            </div>

            {/* Search Bar */}
            <div style={{ position: "relative", minWidth: 260 }}>
              <input
                type="text"
                placeholder="Search customer, mobile, app, bank, UTR..."
                value={accountantSearchQuery}
                onChange={e => {
                  setAccountantSearchQuery(e.target.value);
                  setAccountantPage(1);
                }}
                style={{
                  width: "100%",
                  padding: "6px 12px 6px 32px",
                  fontSize: "0.8125rem",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  outline: "none"
                }}
              />
              <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>
                🔍
              </span>
              {accountantSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setAccountantSearchQuery("");
                    setAccountantPage(1);
                  }}
                  style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#94A3B8", fontSize: "0.75rem" }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Active Filters Row */}
          {(accountantStageFilter !== "all" || accountantOfficerFilter !== "all" || accountantSearchQuery) && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>Active Filters:</span>
              {accountantStageFilter !== "all" && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                  Stage: {accountantStageFilter.toUpperCase().replace(/_/g, ' ')}
                  <button type="button" onClick={() => setAccountantStageFilter("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#0f766e", padding: 0 }}>✕</button>
                </span>
              )}
              {accountantOfficerFilter !== "all" && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                  Officer: {accountantOfficerFilter === "unassigned" ? "Unassigned" : (accountantData?.roster?.find((o: any) => String(o.dbId || o.id) === accountantOfficerFilter)?.name || accountantOfficerFilter)}
                  <button type="button" onClick={() => setAccountantOfficerFilter("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>✕</button>
                </span>
              )}
              {accountantSearchQuery && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#F1F5F9", color: "#334155", border: "1px solid #CBD5E1", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                  Search: &ldquo;{accountantSearchQuery}&rdquo;
                  <button type="button" onClick={() => setAccountantSearchQuery("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748B", padding: 0 }}>✕</button>
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setAccountantOfficerFilter("all");
                  setAccountantStageFilter("all");
                  setAccountantSearchQuery("");
                  setAccountantPage(1);
                }}
                style={{ background: "none", border: "none", color: "#DC2626", fontSize: "0.72rem", fontWeight: 800, cursor: "pointer", textDecoration: "underline" }}
              >
                Clear All
              </button>
            </div>
          )}

          {/* Master Table (Exactly like Credit) */}
          <div className="table-responsive" style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden", background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,0.03)" }}>
            <table className="admin-table" style={{ margin: 0 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Lead ID</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Customer Name</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Branch</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Mobile</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Bank Account &amp; IFSC</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>CIBIL Score</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Loan Amount</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Approver (Staff)</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Status</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Date (IST)</th>
                  <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && !accountantData ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                      Loading live accounts queue…
                    </td>
                  </tr>
                ) : paginatedAccountantQueue.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                      <div style={{ fontSize: "1rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                        🔍 No accounts leads matching the selected filter
                      </div>
                      <div style={{ fontSize: "0.8125rem", color: "#94A3B8" }}>
                        Try changing the stage, period, branch, or officer filter to view cases.
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedAccountantQueue.map((item: any) => {
                    const isDisbursed = ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(item.stage || item.status);
                    const isReady = ['READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'ENACH_ACTIVE'].includes(item.stage || item.status);
                    const isRejected = (item.stage || item.status) === 'REJECTED' || (item.status || '').includes('REJECT');

                    return (
                      <tr key={item.id || item.workflowId || item.leadNumber}>
                        <td>
                          <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#0d9488" }}>
                            {item.leadNumber || item.appNumber || `LEAD-${item.workflowId || item.dbId}`}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: "#0F172A" }}>{item.name || item.customerName}</div>
                          <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>📍 {item.city || "—"}</div>
                        </td>
                        <td>
                          {item.branchName ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                              <span style={{
                                fontSize: "0.72rem",
                                fontWeight: 700,
                                color: "#0f766e",
                                background: "#f0fdfa",
                                border: "1px solid #99f6e4",
                                borderRadius: 5,
                                padding: "2px 7px",
                                width: "fit-content",
                                whiteSpace: "nowrap"
                              }}>
                                🏢 {item.branchName}
                              </span>
                              {item.branchCode && (
                                <span className="mono" style={{ fontSize: "0.68rem", color: "#64748B", paddingLeft: 2 }}>
                                  {item.branchCode}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>—</span>
                          )}
                        </td>
                        <td className="mono" style={{ fontSize: "0.78rem" }}>
                          {item.mobile || item.phone || "—"}
                        </td>
                        <td>
                          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0F172A" }}>
                            🏦 {item.bankName || "Bank"}
                          </div>
                          <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                            A/C: {item.accountNumber || "—"}
                          </div>
                          <div className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                            IFSC: {item.ifscCode || "—"}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
                            {(!item.cibilScore || item.cibilScore === "—" || item.cibilScore === "Not Generated" || item.cibilScore === "null" || item.cibilScore === 0) ? (
                              <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "2px 8px", borderRadius: 4, background: "#F1F5F9", color: "#64748B", border: "1px solid #CBD5E1" }}>
                                CIBIL: Not Generated
                              </span>
                            ) : (item.cibilScore === "NTC (-1)" || item.cibilScore === -1 || item.cibilScore === "-1" || (Number.isFinite(Number(item.cibilScore)) && Number(item.cibilScore) > 0 && Number(item.cibilScore) < 300)) ? (
                              <span
                                title={item.cibilGrade || "Not Scored / New to Credit"}
                                style={{ fontSize: "0.72rem", fontWeight: 700, padding: "2px 8px", borderRadius: 4, background: "#F5F3FF", color: "#6D28D9", border: "1px solid #DDD6FE" }}
                              >
                                {item.cibilScore === "NTC (-1)" || Number(item.cibilScore) === -1
                                  ? "CIBIL: NTC (-1)"
                                  : `${item.bureauSource === "CRIF" ? "CRIF" : "Bureau"}: Not Scored (${item.cibilScore})`}
                              </span>
                            ) : (
                              <span
                                title={item.cibilGrade || ""}
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 800,
                                  padding: "2px 8px",
                                  borderRadius: 4,
                                  background: Number(item.cibilScore) >= 750 ? "#ECFDF5" : Number(item.cibilScore) >= 700 ? "#f0fdfa" : Number(item.cibilScore) >= 600 ? "#FEF3C7" : "#FEF2F2",
                                  color: Number(item.cibilScore) >= 750 ? "#059669" : Number(item.cibilScore) >= 700 ? "#0d9488" : Number(item.cibilScore) >= 600 ? "#D97706" : "#DC2626",
                                  border: `1px solid ${Number(item.cibilScore) >= 750 ? "#A7F3D0" : Number(item.cibilScore) >= 700 ? "#99f6e4" : Number(item.cibilScore) >= 600 ? "#FDE68A" : "#FECACA"}`
                                }}
                              >
                                {item.bureauSource === "CRIF" ? "CRIF" : item.bureauSource === "EXPERIAN" ? "Experian" : "CIBIL"}: {item.cibilScore}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="mono" style={{ fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                            {fmt(item.netDisbursalAmount || item.netDisbursedAmount || item.loanAmount || 0)}
                          </div>
                          {item.approvedAmount > 0 && (
                            <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                              Sanction: {fmt(item.approvedAmount)}
                            </div>
                          )}
                          {(item.totalPayable > 0 || item.outstandingToday > 0) && (
                            <div className="mono" style={{ fontSize: "0.65rem", color: "#4338CA", fontWeight: 700, marginTop: 1 }}>
                              Today: {fmt(item.outstandingToday ?? item.accruedDue ?? 0)} • Total: {fmt(item.totalPayable ?? 0)}
                            </div>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignAccountantM(item);
                              setTargetAccountantOfficerId(item.officerId ? String(item.officerId) : "unassigned");
                              setAssignAccountantNotes("");
                            }}
                            style={{
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              background: "#f0fdfa",
                              color: "#0d9488",
                              padding: "4px 8px",
                              borderRadius: 6,
                              border: "1px solid #99f6e4",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              transition: "all 0.15s ease",
                            }}
                            title="Click to manually assign or change Accounts Officer"
                          >
                            <span>👤 {item.officerName || item.assignedOfficer || "Unassigned"}</span>
                            <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                          </button>
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: "0.6875rem",
                              fontWeight: 800,
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: isRejected ? "#FEE2E2" : isDisbursed ? "#ECFDF5" : isReady ? "#EFF6FF" : "#FEF3C7",
                              color: isRejected ? "#DC2626" : isDisbursed ? "#059669" : isReady ? "#2563EB" : "#D97706",
                              border: `1px solid ${isRejected ? "#FECACA" : isDisbursed ? "#A7F3D0" : isReady ? "#BFDBFE" : "#FDE68A"}`
                            }}
                          >
                            {item.stage || item.status}
                          </span>
                        </td>
                        <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>
                          {formatToIST(item.created_at || item.createdAt)}
                        </td>
                        <td style={{ textAlign: "right", paddingRight: 14 }}>
                          <div style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: "#7C3AED", background: "#f0fdfa", border: "1px solid #99f6e4", padding: "3px 8px", fontSize: "0.72rem", fontWeight: 700 }}
                              onClick={() => {
                                setAssignAccountantM(item);
                                setTargetAccountantOfficerId(item.officerId ? String(item.officerId) : "unassigned");
                                setAssignAccountantNotes("");
                              }}
                            >
                              👤 Assign
                            </button>
                            {!isDisbursed && !isRejected && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ background: "#059669", borderColor: "#059669", color: "#FFFFFF", padding: "3px 8px", fontSize: "0.72rem", fontWeight: 800 }}
                                onClick={() => {
                                  setDisburseModalLead(item);
                                  setDisburseUtr(item.bankUtr || "");
                                  setDisbursePaymentMode("NEFT");
                                  setDisburseRemarks("");
                                }}
                              >
                                💸 Disburse
                              </button>
                            )}
                            {!isRejected && !isDisbursed && (
                              <button
                                type="button"
                                className="btn btn-danger-soft btn-sm"
                                style={{ color: "#DC2626", background: "#FEF2F2", border: "1px solid #FECACA", padding: "3px 8px", fontSize: "0.72rem", fontWeight: 700 }}
                                onClick={() => {
                                  setRejectAccountantM(item);
                                  setRejectAccountantReason("Accounts verification decline / Bank or Penny drop mismatch");
                                }}
                              >
                                ⛔ Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {accountantTotalPages > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 4px", fontSize: "0.78rem", color: "#64748B" }}>
              <div>
                Showing {(accountantPage - 1) * ACCOUNTANT_PAGE_SIZE + 1}–{Math.min(accountantPage * ACCOUNTANT_PAGE_SIZE, accountantPool.length)} of {accountantPool.length} Accounts cases
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={accountantPage <= 1}
                  onClick={() => setAccountantPage(p => Math.max(1, p - 1))}
                  style={{ cursor: accountantPage <= 1 ? "not-allowed" : "pointer" }}
                >
                  ← Previous
                </button>
                <span className="mono" style={{ fontWeight: 800, padding: "0 8px" }}>
                  {accountantPage} / {accountantTotalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={accountantPage >= accountantTotalPages}
                  onClick={() => setAccountantPage(p => Math.min(accountantTotalPages, p + 1))}
                  style={{ cursor: accountantPage >= accountantTotalPages ? "not-allowed" : "pointer" }}
                >
                  Next →
                </button>
              </div>
            </div>
          )}

          {/* Live Accounts Logs Section */}
          <div className="card" style={{ padding: "16px 20px", marginTop: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>
                📋 Live Accounts &amp; Disbursal Audit Logs ({filteredActivityLogs.length})
              </div>
            </div>
            <div className="table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Log ID</th>
                    <th>Officer (Staff)</th>
                    <th>Lead ID</th>
                    <th>Branch</th>
                    <th>Customer Name</th>
                    <th>Mobile</th>
                    <th>Action</th>
                    <th>Audit Remarks</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActivityLogs.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: "center", padding: "24px", color: "#64748B", fontSize: "0.8125rem" }}>
                        No accounts activity logs matching the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredActivityLogs.slice(0, 15).map((l: any) => (
                      <tr key={l.id}>
                        <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{l.id}</td>
                        <td style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                          👤 {l.manager || l.managerName || l.officer_name || "Accounts Desk"}
                        </td>
                        <td className="mono" style={{ fontWeight: 700, color: "#059669" }}>
                          {l.leadNumber || (l.leadId ? `LEAD-${l.leadId}` : "—")}
                        </td>
                        <td>
                          {l.branchName ? (
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#0f766e", background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 4, padding: "1px 6px", whiteSpace: "nowrap" }}>
                              🏢 {l.branchName}{l.branchCode ? ` (${l.branchCode})` : ""}
                            </span>
                          ) : (
                            <span style={{ color: "#94A3B8", fontSize: "0.72rem" }}>—</span>
                          )}
                        </td>
                        <td style={{ fontWeight: 600 }}>{l.customerName}</td>
                        <td className="mono">{l.mobile || l.phone}</td>
                        <td>
                          <span style={{ fontSize: "0.72rem", fontWeight: 700, background: "#ECFDF5", color: "#059669", padding: "2px 6px", borderRadius: 4 }}>
                            {l.action}
                          </span>
                        </td>
                        <td style={{ fontSize: "0.8125rem", color: "#334155" }}>{l.detail || l.details}</td>
                        <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>{l.time}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          TAB 1: DISBURSALS & BANKING LEDGER
          ───────────────────────────────────────────── */}
      {activeTab === "disbursals" && (
        <div className="card" style={{ overflow: "hidden" }}>
          {/* Sub-header Filter Bar */}
          <div
            style={{
              padding: "14px 20px",
              background: "#F8FAFC",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            {/* Filter Pills */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button
                onClick={() => setDisbursalFilter("all")}
                style={{
                  padding: "6px 14px",
                  fontSize: "0.78rem",
                  fontWeight: disbursalFilter === "all" ? 700 : 600,
                  borderRadius: 8,
                  border: disbursalFilter === "all" ? "1px solid #7C3AED" : "1px solid var(--border)",
                  background: disbursalFilter === "all" ? "#EFF6FF" : "#FFFFFF",
                  color: disbursalFilter === "all" ? "#7C3AED" : "#64748B",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span>All Disbursals</span>
                <span
                  style={{
                    fontSize: "0.6875rem",
                    padding: "1px 6px",
                    borderRadius: 99,
                    background: disbursalFilter === "all" ? "#7C3AED" : "#F1F5F9",
                    color: disbursalFilter === "all" ? "#FFFFFF" : "#64748B",
                    fontWeight: 700,
                  }}
                >
                  {disbursals.length}
                </span>
              </button>

              <button
                onClick={() => setDisbursalFilter("disbursed")}
                style={{
                  padding: "6px 14px",
                  fontSize: "0.78rem",
                  fontWeight: disbursalFilter === "disbursed" ? 700 : 600,
                  borderRadius: 8,
                  border: disbursalFilter === "disbursed" ? "1px solid #10B981" : "1px solid var(--border)",
                  background: disbursalFilter === "disbursed" ? "#ECFDF5" : "#FFFFFF",
                  color: disbursalFilter === "disbursed" ? "#065F46" : "#64748B",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span>✓ Disbursed</span>
                <span
                  style={{
                    fontSize: "0.6875rem",
                    padding: "1px 6px",
                    borderRadius: 99,
                    background: disbursalFilter === "disbursed" ? "#059669" : "#F1F5F9",
                    color: disbursalFilter === "disbursed" ? "#FFFFFF" : "#64748B",
                    fontWeight: 700,
                  }}
                >
                  {disbursedCount}
                </span>
              </button>

              <button
                onClick={() => setDisbursalFilter("ready")}
                style={{
                  padding: "6px 14px",
                  fontSize: "0.78rem",
                  fontWeight: disbursalFilter === "ready" ? 700 : 600,
                  borderRadius: 8,
                  border: disbursalFilter === "ready" ? "1px solid #F59E0B" : "1px solid var(--border)",
                  background: disbursalFilter === "ready" ? "#FFFBEB" : "#FFFFFF",
                  color: disbursalFilter === "ready" ? "#B45309" : "#64748B",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span>⏳ Ready Queue</span>
                <span
                  style={{
                    fontSize: "0.6875rem",
                    padding: "1px 6px",
                    borderRadius: 99,
                    background: disbursalFilter === "ready" ? "#D97706" : "#F1F5F9",
                    color: disbursalFilter === "ready" ? "#FFFFFF" : "#64748B",
                    fontWeight: 700,
                  }}
                >
                  {readyCount}
                </span>
              </button>
            </div>

            {/* Search Box */}
            <div style={{ position: "relative", minWidth: 280 }}>
              <input
                type="text"
                placeholder="Search borrower, loan ref, UTR, phone, bank…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input"
                style={{
                  paddingLeft: 32,
                  paddingRight: searchQuery ? 32 : 12,
                  height: 36,
                  fontSize: "0.8125rem",
                  borderRadius: 8,
                }}
              />
              <span
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#94A3B8",
                  fontSize: 14,
                  pointerEvents: "none",
                }}
              >
                🔍
              </span>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "#94A3B8",
                    cursor: "pointer",
                    padding: 4,
                    fontSize: 12,
                    lineHeight: 1,
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Disbursal Table */}
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 130 }}>Loan Ref</th>
                  <th>Borrower Details</th>
                  <th>Branch</th>
                  <th>Sanctioned (₹)</th>
                  <th>Net In Bank (₹)</th>
                  <th>Destination Bank & A/C</th>
                  <th>Bank UTR / Ref</th>
                  <th>Disbursed Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: "60px 0", color: "#64748B" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                        <div
                          className="pulse-dot"
                          style={{ width: 32, height: 32, borderRadius: "50%", background: "#EFF6FF", color: "#7C3AED", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}
                        >
                          🏦
                        </div>
                        <span style={{ fontWeight: 600, fontSize: "0.875rem" }}>Loading banking & disbursal records…</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredDisbursals.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: "60px 0", color: "#94A3B8" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 32 }}>📂</span>
                        <strong style={{ color: "#334155", fontSize: "0.9375rem" }}>No loan disbursal records found</strong>
                        <span style={{ fontSize: "0.78rem" }}>
                          {searchQuery ? "Try refining your search keyword" : "No records match the selected status filter"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredDisbursals.map((d) => (
                    <tr key={d.id}>
                      {/* Loan Ref */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          <span
                            className="mono"
                            style={{
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              background: "#EFF6FF",
                              color: "#1D4ED8",
                              border: "1px solid #DBEAFE",
                              padding: "3px 7px",
                              borderRadius: 6,
                              width: "fit-content",
                            }}
                          >
                            {d.id}
                          </span>
                          <span className="mono" style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                            {d.loanReferenceNo || `GP-LEAD-${d.leadDbId}`}
                          </span>
                        </div>
                      </td>

                      {/* Borrower Name & Contact */}
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: "50%",
                              background: "linear-gradient(135deg, #7C3AED 0%, #0F349E 100%)",
                              color: "#FFFFFF",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 800,
                              fontSize: "0.75rem",
                              flexShrink: 0,
                              boxShadow: "0 2px 6px rgba(124, 58, 237, 0.2)",
                            }}
                          >
                            {((d.borrowerName || (d as any).customerName || (d as any).applicantName || "Customer")).slice(0, 2).toUpperCase()}
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.825rem" }}>
                              {d.borrowerName || (d as any).customerName || (d as any).applicantName || "Customer Account"}
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span className="mono" style={{ fontSize: "0.72rem", color: "#475569" }}>
                                📞 {d.phone || (d as any).mobile || "—"}
                              </span>
                              <button
                                onClick={() => handleCopy(d.phone || (d as any).mobile || "", "Phone Number")}
                                title="Copy Phone"
                                style={{
                                  background: "none",
                                  border: "none",
                                  cursor: "pointer",
                                  color: "#94A3B8",
                                  fontSize: 11,
                                  padding: 0,
                                }}
                              >
                                📋
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Branch */}
                      <td>
                        {(d.branchName || (d as any).branch_name) ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <span style={{
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              color: "#0f766e",
                              background: "#f0fdfa",
                              border: "1px solid #99f6e4",
                              borderRadius: 5,
                              padding: "2px 7px",
                              width: "fit-content",
                              whiteSpace: "nowrap"
                            }}>
                              🏢 {d.branchName || (d as any).branch_name}
                            </span>
                            {(d.branchCode || (d as any).branch_code) && (
                              <span className="mono" style={{ fontSize: "0.68rem", color: "#64748B", paddingLeft: 2 }}>
                                {d.branchCode || (d as any).branch_code}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>—</span>
                        )}
                      </td>

                      {/* Sanctioned */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span className="mono" style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.85rem" }}>
                            {fmt.curr(d.principalAmount)}
                          </span>
                          <span style={{ fontSize: "0.6875rem", color: "#64748B", background: "#F1F5F9", padding: "1px 5px", borderRadius: 4, width: "fit-content" }}>
                            Fee: {fmt.curr(d.processingFee)}
                          </span>
                          {(d.totalRepayable > 0 || (d as any).outstandingToday > 0) && (
                            <span className="mono" style={{ fontSize: "0.66rem", color: "#4338CA", fontWeight: 700 }}>
                              Today: {fmt.curr((d as any).outstandingToday ?? (d as any).accruedDue ?? 0)} • Total: {fmt.curr(d.totalRepayable || 0)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Net In Bank */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span className="mono" style={{ fontWeight: 800, color: "#059669", fontSize: "0.875rem" }}>
                            {fmt.curr(d.netDisbursedAmount)}
                          </span>
                          <span style={{ fontSize: "0.6875rem", color: "#059669", background: "#ECFDF5", padding: "1px 5px", borderRadius: 4, width: "fit-content", fontWeight: 600 }}>
                            GST: {fmt.curr(d.gstOnFee)}
                          </span>
                        </div>
                      </td>

                      {/* Bank Details */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.78rem" }}>
                            {d.bankName}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <span className="mono" style={{ fontSize: "0.7rem", color: "#475569" }}>
                              A/C: {d.bankAccountNo} ({d.bankIfsc})
                            </span>
                            <button
                              onClick={() => handleCopy(`${d.bankAccountNo} (${d.bankIfsc})`, "Bank Account")}
                              title="Copy Bank A/C"
                              style={{ background: "none", border: "none", cursor: "pointer", color: "#94A3B8", fontSize: 10, padding: 0 }}
                            >
                              📋
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* UTR */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          {d.bankUtr ? (
                            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <span
                                className="mono"
                                style={{
                                  fontSize: "0.75rem",
                                  fontWeight: 700,
                                  color: "#0F172A",
                                  background: "#F8FAFC",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  border: "1px solid #E2E8F0",
                                }}
                              >
                                {d.bankUtr}
                              </span>
                              <button
                                onClick={() => handleCopy(d.bankUtr, "UTR")}
                                title="Copy UTR"
                                style={{ background: "none", border: "none", cursor: "pointer", color: "#94A3B8", fontSize: 11, padding: 0 }}
                              >
                                📋
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontStyle: "italic" }}>
                              Pending Gateway Release
                            </span>
                          )}
                          <span style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                            Gateway: {d.payoutGateway || "Direct API"}
                          </span>
                        </div>
                      </td>

                      {/* Disbursed Date */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          <span style={{ fontSize: "0.75rem", color: "#334155", fontWeight: 500 }}>
                            {d.disbursedAt || "—"}
                          </span>
                          {d.disbursedBy && (
                            <span style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                              By: {d.disbursedBy}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        {d.disbursalStatus === "DISBURSED" ? (
                          <span className="badge b-green">
                            DISBURSED
                          </span>
                        ) : (
                          <span className="badge b-yellow">
                            READY QUEUE
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                          {d.disbursalStatus === "READY_TO_DISBURSE" ? (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setSelectedDisbursal(d);
                                setExecuteUtr(`UTR${Date.now()}`);
                                setExecuteModalOpen(true);
                              }}
                              style={{
                                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                                boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)",
                                padding: "5px 12px",
                                fontWeight: 700,
                              }}
                            >
                              ⚡ Disburse Now
                            </button>
                          ) : (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setSelectedSlip(d);
                                setSlipModalOpen(true);
                              }}
                              style={{
                                padding: "5px 12px",
                                fontWeight: 600,
                                gap: 4,
                              }}
                            >
                              <span>📄</span>
                              <span>Advice Slip</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          TAB 2: DSA PARTNER ACCOUNTS & SETTLEMENTS
          ───────────────────────────────────────────── */}
      {activeTab === "dsa_settlements" && (
        <div className="card" style={{ overflow: "hidden" }}>
          <div
            style={{
              padding: "14px 20px",
              background: "#F8FAFC",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>
                DSA Sourcing Partner Commercial Settlements
              </span>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  color: "#7C3AED",
                  background: "#f0fdfa",
                  border: "1px solid #99f6e4",
                  padding: "2px 8px",
                  borderRadius: 99,
                }}
              >
                {dsaSettlements.length} Active Partners
              </span>
            </div>

            <input
              type="text"
              placeholder="Search partner, agency, PAN, code…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input"
              style={{ width: 260, height: 36, fontSize: "0.8125rem", borderRadius: 8 }}
            />
          </div>

          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>DSA Code</th>
                  <th>Agency & Partner</th>
                  <th>Sourced Book</th>
                  <th>Disbursed Book</th>
                  <th>Comm. %</th>
                  <th>Gross Comm.</th>
                  <th>TDS 194H (5%)</th>
                  <th>Net Payable</th>
                  <th>Settlement Bank</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {dsaSettlements.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: "60px 0", color: "#94A3B8" }}>
                      <strong>No DSA partner commission records found</strong>
                    </td>
                  </tr>
                ) : (
                  dsaSettlements.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            background: "#f0fdfa",
                            color: "#7C3AED",
                            border: "1px solid #99f6e4",
                            padding: "3px 7px",
                            borderRadius: 6,
                          }}
                        >
                          {d.dsaCode}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.825rem" }}>
                            {d.agencyName}
                          </span>
                          <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            👤 {d.partnerName} · PAN: <strong className="mono">{d.panNumber}</strong>
                          </span>
                        </div>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          <span className="mono" style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                            {fmt.curr(d.totalSourcedAmount)}
                          </span>
                          <span style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                            {d.sourcedLeadsCount} Sourced Leads
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className="mono" style={{ fontWeight: 800, color: "#059669", fontSize: "0.85rem" }}>
                          {fmt.curr(d.totalDisbursedAmount)}
                        </span>
                      </td>

                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            background: "#EFF6FF",
                            color: "#1D4ED8",
                            padding: "2px 7px",
                            borderRadius: 6,
                            border: "1px solid #DBEAFE",
                          }}
                        >
                          {d.commissionRate}%
                        </span>
                      </td>

                      <td>
                        <span className="mono" style={{ fontWeight: 700, color: "#7C3AED", fontSize: "0.825rem" }}>
                          {fmt.curr(d.grossCommission)}
                        </span>
                      </td>

                      <td>
                        <span className="mono" style={{ fontSize: "0.75rem", color: "#DC2626", fontWeight: 700 }}>
                          -{fmt.curr(d.tdsDeduction)}
                        </span>
                      </td>

                      <td>
                        <span className="mono" style={{ fontWeight: 800, color: "#065F46", fontSize: "0.875rem" }}>
                          {fmt.curr(d.netPayableAmount)}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.75rem" }}>
                            {d.settlementBank?.bankName || "—"}
                          </span>
                          <span className="mono" style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            {d.settlementBank?.accountNumber} ({d.settlementBank?.ifsc})
                          </span>
                        </div>
                      </td>

                      <td style={{ textAlign: "right" }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setSelectedDsa(d);
                            setSettleUtr(`UTR-DSA-${Date.now().toString().slice(-8)}`);
                            setSettleDsaModalOpen(true);
                          }}
                          style={{
                            background: "linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)",
                            boxShadow: "0 2px 6px rgba(124, 58, 237, 0.25)",
                            fontSize: "0.75rem",
                            padding: "5px 12px",
                          }}
                        >
                          Settle Payout
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          TAB 3: REPAYMENTS & COLLECTIONS JOURNAL
          ───────────────────────────────────────────── */}
      {activeTab === "repayments" && (
        <div className="card" style={{ overflow: "hidden" }}>
          <div
            style={{
              padding: "14px 20px",
              background: "#F8FAFC",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>
                Borrower Collections & Inward Repayments Ledger
              </span>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  color: "#059669",
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                  padding: "2px 8px",
                  borderRadius: 99,
                }}
              >
                {filteredRepayments.length} Transactions
              </span>
            </div>

            <button
              className="btn btn-primary btn-sm"
              onClick={() => setManualRepayModalOpen(true)}
              style={{
                background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)",
                padding: "6px 14px",
                fontWeight: 700,
              }}
            >
              + Record Offline Repayment
            </button>
          </div>

          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order / Ref ID</th>
                  <th>Loan ID</th>
                  <th>Borrower Name</th>
                  <th>Branch</th>
                  <th>Amount (₹)</th>
                  <th>Principal Component</th>
                  <th>Interest Component</th>
                  <th>Payment Mode</th>
                  <th>Bank Reference</th>
                  <th>Payment Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRepayments.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: "center", padding: "60px 0", color: "#94A3B8" }}>
                      <strong>No repayment transactions matching the selected filter</strong>
                    </td>
                  </tr>
                ) : (
                  filteredRepayments.map((r: any) => (
                    <tr key={r.id}>
                      <td>
                        <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#7C3AED" }}>
                          {r.orderId}
                        </span>
                      </td>

                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            background: "#F1F5F9",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {r.loanId}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.825rem" }}>
                            {r.borrowerName}
                          </span>
                          <span className="mono" style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            📞 {r.phone}
                          </span>
                        </div>
                      </td>

                      <td>
                        {r.branchName ? (
                          <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#0f766e", background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 5, padding: "2px 7px", whiteSpace: "nowrap" }}>
                            🏢 {r.branchName}{r.branchCode ? ` (${r.branchCode})` : ""}
                          </span>
                        ) : (
                          <span style={{ color: "#94A3B8", fontSize: "0.72rem" }}>—</span>
                        )}
                      </td>

                      <td>
                        <span className="mono" style={{ fontWeight: 800, color: "#059669", fontSize: "0.875rem" }}>
                          {fmt.curr(r.amount)}
                        </span>
                      </td>

                      <td>
                        <span className="mono" style={{ fontSize: "0.75rem", color: "#0F172A", fontWeight: 600 }}>
                          {fmt.curr(r.principalComponent)}
                        </span>
                      </td>

                      <td>
                        <span className="mono" style={{ fontSize: "0.75rem", color: "#7C3AED", fontWeight: 600 }}>
                          {fmt.curr(r.interestComponent)}
                        </span>
                      </td>

                      <td>
                        <span className="badge b-teal">
                          {r.paymentMethod}
                        </span>
                      </td>

                      <td>
                        <span className="mono" style={{ fontSize: "0.72rem", color: "#475569" }}>
                          {r.bankReference || "—"}
                        </span>
                      </td>

                      <td>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>{r.paidAt}</span>
                      </td>

                      <td>
                        <span className="badge b-green">
                          {r.status || "SUCCESS"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          TAB 4: TREASURY & BOOK RECONCILIATION
          ───────────────────────────────────────────── */}
      {activeTab === "reconciliation" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Quick 4 Stats Strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            <div className="card" style={{ padding: "16px 20px", background: "#FFFFFF" }}>
              <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", marginBottom: 4 }}>
                Gross Capital Outflow (Disbursed)
              </div>
              <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 800, color: "#DC2626" }}>
                -{fmt.curr(displayKpi.totalDisbursedAmount)}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 4 }}>Debit to Escrow Account</div>
            </div>

            <div className="card" style={{ padding: "16px 20px", background: "#FFFFFF" }}>
              <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", marginBottom: 4 }}>
                Gross Capital Inflow (Collections)
              </div>
              <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 800, color: "#059669" }}>
                +{fmt.curr(displayKpi.totalRepaidAmount)}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 4 }}>Credit to Operating Account</div>
            </div>

            <div className="card" style={{ padding: "16px 20px", background: "#FFFFFF" }}>
              <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", marginBottom: 4 }}>
                Processing Fee Retained
              </div>
              <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 800, color: "#7C3AED" }}>
                +{fmt.curr(displayKpi.processingFeeRevenue)}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 4 }}>Exclusive of GST</div>
            </div>

            <div className="card" style={{ padding: "16px 20px", background: "#FFFFFF" }}>
              <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", marginBottom: 4 }}>
                Net Capital Deployed
              </div>
              <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 800, color: "#7C3AED" }}>
                {fmt.curr(Math.max(0, displayKpi.totalDisbursedAmount - displayKpi.totalRepaidAmount))}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 4 }}>Active principal on street</div>
            </div>
          </div>

          {/* Double-Entry Balancing Ledgers */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16 }}>
            {/* Ledger 1 */}
            <div className="card" style={{ padding: 22, background: "#FFFFFF" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, borderBottom: "1px solid var(--border)", paddingBottom: 12 }}>
                <span style={{ fontSize: 20 }}>🏦</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 800, color: "#0F172A" }}>
                    Escrow Capital & Cashflow Balancing
                  </h3>
                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                    Daily double-entry journal balance
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: "0.825rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>Total Disbursals Outflow (Dr):</span>
                  <strong className="mono" style={{ color: "#DC2626" }}>-{fmt.curr(displayKpi.totalDisbursedAmount)}</strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>Total Repayments Inflow (Cr):</span>
                  <strong className="mono" style={{ color: "#059669" }}>+{fmt.curr(displayKpi.totalRepaidAmount)}</strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>Active Outstanding Receivable:</span>
                  <strong className="mono" style={{ color: "#D97706" }}>{fmt.curr(displayKpi.totalOutstanding)}</strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>Processing Fees Deducted Upfront:</span>
                  <strong className="mono" style={{ color: "#7C3AED" }}>+{fmt.curr(displayKpi.processingFeeRevenue)}</strong>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    background: "#F8FAFC",
                    padding: "12px 14px",
                    borderRadius: 8,
                    fontWeight: 700,
                    fontSize: "0.875rem",
                    border: "1px solid var(--border)",
                    marginTop: 6,
                  }}
                >
                  <span style={{ color: "#0F172A" }}>Net Capital Currently Deployed:</span>
                  <span className="mono" style={{ color: "#7C3AED", fontSize: "1rem" }}>
                    {fmt.curr(Math.max(0, displayKpi.totalDisbursedAmount - displayKpi.totalRepaidAmount))}
                  </span>
                </div>
              </div>
            </div>

            {/* Ledger 2 */}
            <div className="card" style={{ padding: 22, background: "#FFFFFF" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, borderBottom: "1px solid var(--border)", paddingBottom: 12 }}>
                <span style={{ fontSize: 20 }}>🏛️</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 800, color: "#0F172A" }}>
                    Fee Revenue, Tax & Withholding Ledger
                  </h3>
                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                    Statutory GST & TDS Section 194H accruals
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: "0.825rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>Gross Processing Fee Income:</span>
                  <strong className="mono" style={{ color: "#059669" }}>{fmt.curr(displayKpi.processingFeeRevenue)}</strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>GST (18%) Collected & Payable to Govt:</span>
                  <strong className="mono" style={{ color: "#DC2626" }}>{fmt.curr(displayKpi.gstCollected)}</strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>DSA Sourcing Commission Expense:</span>
                  <strong className="mono" style={{ color: "#7C3AED" }}>-{fmt.curr(displayKpi.dsaCommissionAccrued)}</strong>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                  <span style={{ color: "#64748B" }}>TDS 194H (5%) Deducted on DSA Payouts:</span>
                  <strong className="mono" style={{ color: "#2563EB" }}>+{fmt.curr(displayKpi.dsaCommissionAccrued * 0.05)}</strong>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    background: "#F0FDF4",
                    padding: "12px 14px",
                    borderRadius: 8,
                    fontWeight: 700,
                    fontSize: "0.875rem",
                    border: "1px solid #A7F3D0",
                    marginTop: 6,
                  }}
                >
                  <span style={{ color: "#065F46" }}>Net Retained Operating Revenue:</span>
                  <span className="mono" style={{ color: "#065F46", fontSize: "1rem" }}>
                    {fmt.curr(Math.max(0, displayKpi.processingFeeRevenue - displayKpi.dsaCommissionAccrued))}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          TAB 5: ACCOUNTANT PERSONNEL
          ───────────────────────────────────────────── */}
      {activeTab === "personnel" && (
        <div className="card" style={{ overflow: "hidden" }}>
          <div
            style={{
              padding: "14px 20px",
              background: "#F8FAFC",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>
                Authorized Accounting & Treasury Officers
              </span>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  color: "#334155",
                  background: "#F1F5F9",
                  border: "1px solid #CBD5E1",
                  padding: "2px 8px",
                  borderRadius: 99,
                }}
              >
                {personnel.length} Officers
              </span>
            </div>
          </div>

          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Officer Name</th>
                  <th>Branch</th>
                  <th>Username</th>
                  <th>Official Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Registered On</th>
                </tr>
              </thead>
              <tbody>
                {personnel.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: "50%",
                            background: "linear-gradient(135deg, #7C3AED 0%, #0F349E 100%)",
                            color: "#FFFFFF",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                          }}
                        >
                          {((p.name || (p as any).username || "Staff")).slice(0, 2).toUpperCase()}
                        </div>
                        <span style={{ fontWeight: 700, color: "#0F172A" }}>{p.name || (p as any).username || "Staff Member"}</span>
                      </div>
                    </td>

                    <td>
                      {(p as any).branchName ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: "#0f766e",
                            background: "#f0fdfa",
                            border: "1px solid #99f6e4",
                            borderRadius: 5,
                            padding: "2px 7px",
                            width: "fit-content",
                            whiteSpace: "nowrap"
                          }}>
                            🏢 {(p as any).branchName}
                          </span>
                          {(p as any).branchCode && (
                            <span className="mono" style={{ fontSize: "0.68rem", color: "#64748B", paddingLeft: 2 }}>
                              {(p as any).branchCode}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>All Branches / HQ</span>
                      )}
                    </td>

                    <td className="mono" style={{ fontSize: "0.75rem" }}>
                      {p.username}
                    </td>

                    <td className="mono" style={{ fontSize: "0.75rem", color: "#64748B" }}>
                      {p.email}
                    </td>

                    <td>
                      <span className="badge b-blue">
                        {p.role}
                      </span>
                    </td>

                    <td>
                      <span className="badge b-green">
                        {p.status || "ACTIVE"}
                      </span>
                    </td>

                    <td style={{ fontSize: "0.75rem", color: "#64748B" }}>
                      {p.createdAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          MODAL 1: EXECUTE DISBURSAL
          ───────────────────────────────────────────── */}
      {executeModalOpen && selectedDisbursal && (
        <Modal
          title={`Execute Banking Disbursal — ${selectedDisbursal.id}`}
          onClose={() => setExecuteModalOpen(false)}
          maxWidth={560}
        >
          <form onSubmit={handleExecuteDisbursalSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Borrower & Amount Summary Card */}
            <div
              style={{
                background: "linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)",
                padding: "14px 18px",
                borderRadius: 10,
                border: "1px solid #DBEAFE",
                fontSize: "0.825rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>Borrower Name:</span>
                <strong style={{ color: "#0F172A" }}>{selectedDisbursal.borrowerName} ({selectedDisbursal.phone})</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>Sanctioned Principal:</span>
                <strong className="mono">{fmt.curr(selectedDisbursal.principalAmount)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>Fee & GST Deductions:</span>
                <span className="mono" style={{ color: "#DC2626" }}>
                  -{fmt.curr(selectedDisbursal.processingFee + selectedDisbursal.gstOnFee)}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderTop: "1px solid #BFDBFE",
                  paddingTop: 8,
                  marginTop: 6,
                  alignItems: "center",
                }}
              >
                <span style={{ color: "#065F46", fontWeight: 700 }}>Net Disbursal in Bank:</span>
                <strong className="mono" style={{ color: "#059669", fontSize: "1.15rem" }}>
                  {fmt.curr(selectedDisbursal.netDisbursedAmount)}
                </strong>
              </div>
              <div style={{ marginTop: 8, fontSize: "0.75rem", color: "#475569", background: "#FFFFFF", padding: "6px 10px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                🏦 <strong>{selectedDisbursal.bankName}</strong> · A/C: <span className="mono">{selectedDisbursal.bankAccountNo}</span> ({selectedDisbursal.bankIfsc})
              </div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Bank Settlement UTR / Transaction Reference *
                </label>
                <button
                  type="button"
                  onClick={() => setExecuteUtr(`UTR${Date.now()}`)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#7C3AED",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  🎲 Generate UTR
                </button>
              </div>
              <input
                type="text"
                required
                value={executeUtr}
                onChange={(e) => setExecuteUtr(e.target.value)}
                placeholder="e.g. UTR1787310053998"
                className="input mono"
                style={{ fontWeight: 700 }}
              />
            </div>

            <div>
              <label className="form-label">Payment Banking Rail / Gateway</label>
              <select
                value={executeMode}
                onChange={(e) => setExecuteMode(e.target.value)}
                className="select"
              >
                <option value="NEFT">NEFT (National Electronic Funds Transfer)</option>
                <option value="IMPS">IMPS (Immediate Payment Service)</option>
                <option value="RTGS">RTGS (Real Time Gross Settlement)</option>
                <option value="RazorpayX">RazorpayX Corporate Banking</option>
                <option value="Cashfree Payouts">Cashfree Escrow Payouts</option>
              </select>
            </div>

            <div>
              <label className="form-label">Disbursal Remarks</label>
              <textarea
                rows={2}
                value={executeRemarks}
                onChange={(e) => setExecuteRemarks(e.target.value)}
                placeholder="Verification and payout notes..."
                className="input"
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setExecuteModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={actionLoading}
                style={{ background: "linear-gradient(135deg, #059669 0%, #047857 100%)", padding: "7px 18px" }}
              >
                {actionLoading ? "Processing Release…" : "Confirm & Mark Disbursed"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────
          MODAL 2: SETTLE DSA COMMISSION PAYOUT
          ───────────────────────────────────────────── */}
      {settleDsaModalOpen && selectedDsa && (
        <Modal
          title={`Settle DSA Commission — ${selectedDsa.dsaCode}`}
          onClose={() => setSettleDsaModalOpen(false)}
          maxWidth={540}
        >
          <form onSubmit={handleSettleDsaSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                background: "linear-gradient(135deg, #f0fdfa 0%, #F5F3FF 100%)",
                padding: "14px 18px",
                borderRadius: 10,
                border: "1px solid #99f6e4",
                fontSize: "0.825rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>Partner:</span>
                <strong style={{ color: "#0F172A" }}>{selectedDsa.agencyName} ({selectedDsa.partnerName})</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>Disbursed Book:</span>
                <strong className="mono">{fmt.curr(selectedDsa.totalDisbursedAmount)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>Gross Commission ({selectedDsa.commissionRate}%):</span>
                <strong className="mono" style={{ color: "#7C3AED" }}>{fmt.curr(selectedDsa.grossCommission)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#64748B" }}>TDS 194H (5%):</span>
                <span className="mono" style={{ color: "#DC2626" }}>-{fmt.curr(selectedDsa.tdsDeduction)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderTop: "1px solid #99f6e4",
                  paddingTop: 8,
                  marginTop: 6,
                  alignItems: "center",
                }}
              >
                <span style={{ color: "#0d9488", fontWeight: 700 }}>Net Payout Amount:</span>
                <strong className="mono" style={{ color: "#7C3AED", fontSize: "1.15rem" }}>
                  {fmt.curr(selectedDsa.netPayableAmount)}
                </strong>
              </div>
            </div>

            <div>
              <label className="form-label">Settlement UTR Reference *</label>
              <input
                type="text"
                required
                value={settleUtr}
                onChange={(e) => setSettleUtr(e.target.value)}
                placeholder="e.g. UTR-HDFC-9918231023"
                className="input mono"
                style={{ fontWeight: 700 }}
              />
            </div>

            <div>
              <label className="form-label">Payout Mode</label>
              <select
                value={settleMode}
                onChange={(e) => setSettleMode(e.target.value)}
                className="select"
              >
                <option value="NEFT">NEFT (Direct Bank Transfer)</option>
                <option value="RTGS">RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="UPI">Corporate UPI</option>
              </select>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSettleDsaModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={actionLoading}
                style={{ background: "linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)", padding: "7px 18px" }}
              >
                {actionLoading ? "Processing…" : "Confirm Commission Payout"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────
          MODAL 3: RECORD MANUAL REPAYMENT
          ───────────────────────────────────────────── */}
      {manualRepayModalOpen && (
        <Modal
          title="Record Offline Borrower Repayment"
          onClose={() => setManualRepayModalOpen(false)}
          maxWidth={540}
        >
          <form onSubmit={handleManualRepaymentSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Quick Loan Account Selector */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Select Active Loan or Enter Loan ID *
                </label>
                {disbursals.filter(d => d.disbursalStatus === "DISBURSED").length > 0 && (
                  <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
                    {disbursals.filter(d => d.disbursalStatus === "DISBURSED").length} active accounts
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <select
                  value={manualLoanId}
                  onChange={(e) => {
                    setManualLoanId(e.target.value);
                    const sel = disbursals.find(d => d.id === e.target.value);
                    if (sel && sel.outstandingAmount > 0) {
                      setManualAmount(String(sel.outstandingAmount));
                    }
                  }}
                  className="select mono"
                  style={{ flex: 1, fontWeight: 600 }}
                >
                  <option value="">-- Choose from Active Loans --</option>
                  {disbursals
                    .filter(d => d.disbursalStatus === "DISBURSED")
                    .map(d => (
                      <option key={d.id} value={d.id}>
                        {d.id} - {d.borrowerName} (Outstanding: {fmt.curr(d.outstandingAmount)})
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  required
                  value={manualLoanId}
                  onChange={(e) => setManualLoanId(e.target.value)}
                  placeholder="Or Type ID (LN-...)"
                  className="input mono"
                  style={{ width: "160px", fontWeight: 700 }}
                />
              </div>
            </div>

            {/* Matched Loan Card Preview */}
            {matchedLoan && (
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  padding: "10px 14px",
                  borderRadius: 8,
                  fontSize: "0.78rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748B" }}>Borrower Name:</span>
                  <strong>{matchedLoan.borrowerName} ({matchedLoan.phone})</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748B" }}>Sanctioned Principal:</span>
                  <strong className="mono">{fmt.curr(matchedLoan.principalAmount)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748B" }}>Current Outstanding:</span>
                  <strong className="mono" style={{ color: "#DC2626" }}>{fmt.curr(matchedLoan.outstandingAmount)}</strong>
                </div>
              </div>
            )}

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Repayment Amount (₹) *
                </label>
                {matchedLoan && matchedLoan.outstandingAmount > 0 && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setManualAmount(String(matchedLoan.outstandingAmount))}
                      style={{
                        background: "#EFF6FF",
                        border: "1px solid #BFDBFE",
                        color: "#1D4ED8",
                        borderRadius: 4,
                        fontSize: "0.6875rem",
                        padding: "1px 6px",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      Full ({fmt.curr(matchedLoan.outstandingAmount)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualAmount(String(Math.round(matchedLoan.outstandingAmount / 2)))}
                      style={{
                        background: "#F1F5F9",
                        border: "1px solid #CBD5E1",
                        color: "#475569",
                        borderRadius: 4,
                        fontSize: "0.6875rem",
                        padding: "1px 6px",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      50%
                    </button>
                  </div>
                )}
              </div>
              <input
                type="number"
                required
                min={1}
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                placeholder="e.g. 5350"
                className="input mono"
                style={{ fontWeight: 800, fontSize: "1.1rem" }}
              />

              {/* Dynamic Repayment Breakdown Preview */}
              {Number(manualAmount) > 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                    marginTop: 8,
                    background: "#ECFDF5",
                    border: "1px solid #A7F3D0",
                    padding: "8px 12px",
                    borderRadius: 6,
                    fontSize: "0.75rem",
                  }}
                >
                  <div>
                    <span style={{ color: "#065F46" }}>Principal Component (85%):</span>
                    <div className="mono" style={{ fontWeight: 700, color: "#065F46" }}>
                      {fmt.curr(Number(manualAmount) * 0.85)}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: "#065F46" }}>Interest / Charges (15%):</span>
                    <div className="mono" style={{ fontWeight: 700, color: "#065F46" }}>
                      {fmt.curr(Number(manualAmount) * 0.15)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="form-label">Payment Mode</label>
              <select
                value={manualMode}
                onChange={(e) => setManualMode(e.target.value)}
                className="select"
              >
                <option value="Direct Bank Transfer">Direct Bank Transfer / NEFT</option>
                <option value="UPI Direct">UPI Direct (QR / Handle)</option>
                <option value="Cash Collection">Cash Collection via Field Officer</option>
                <option value="Cheque / DD">Cheque / Demand Draft</option>
              </select>
            </div>

            <div>
              <label className="form-label">Bank Transaction Reference / UTR</label>
              <input
                type="text"
                value={manualBankRef}
                onChange={(e) => setManualBankRef(e.target.value)}
                placeholder="e.g. HDFC991823101"
                className="input mono"
              />
            </div>

            <div>
              <label className="form-label">Remarks</label>
              <textarea
                rows={2}
                value={manualRemarks}
                onChange={(e) => setManualRemarks(e.target.value)}
                placeholder="Offline collection notes..."
                className="input"
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setManualRepayModalOpen(false)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={actionLoading}
                style={{ background: "linear-gradient(135deg, #059669 0%, #047857 100%)", padding: "7px 18px" }}
              >
                {actionLoading ? "Saving…" : "Save Repayment Entry"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────
          MODAL 4: DISBURSAL ADVICE SLIP
          ───────────────────────────────────────────── */}
      {slipModalOpen && selectedSlip && (
        <Modal
          title={`Official Disbursal Advice — ${selectedSlip.id}`}
          onClose={() => setSlipModalOpen(false)}
          maxWidth={540}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Voucher Box */}
            <div
              style={{
                border: "1px solid #CBD5E1",
                borderRadius: 10,
                padding: 18,
                background: "#FFFFFF",
                boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1.5px dashed #CBD5E1", paddingBottom: 12, marginBottom: 12 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: "1.05rem", color: "#7C3AED", letterSpacing: "-0.02em" }}>
                    FRIENDLYSALARY FINANCE LTD
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 2 }}>
                    Escrow Banking & Treasury Settlement Desk
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0F172A" }}>
                    {selectedSlip.id}
                  </div>
                  <span className="badge b-green" style={{ marginTop: 3 }}>
                    ✓ SETTLED & VERIFIED
                  </span>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.78rem", marginBottom: 12 }}>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Beneficiary:</span>
                  <div style={{ fontWeight: 700, color: "#0F172A" }}>{selectedSlip.borrowerName}</div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Registered Mobile:</span>
                  <div className="mono" style={{ fontWeight: 600 }}>{selectedSlip.phone}</div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Sanctioned Principal:</span>
                  <div className="mono" style={{ fontWeight: 700 }}>{fmt.curr(selectedSlip.principalAmount)}</div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Fee & GST Deductions:</span>
                  <div className="mono" style={{ color: "#DC2626" }}>
                    -{fmt.curr(selectedSlip.processingFee + selectedSlip.gstOnFee)}
                  </div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Net Amount Credited:</span>
                  <div className="mono" style={{ fontWeight: 800, color: "#059669", fontSize: "0.95rem" }}>
                    {fmt.curr(selectedSlip.netDisbursedAmount)}
                  </div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Destination Bank:</span>
                  <div style={{ fontWeight: 700 }}>{selectedSlip.bankName}</div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Account Number:</span>
                  <div className="mono" style={{ fontWeight: 700 }}>{selectedSlip.bankAccountNo}</div>
                </div>
                <div>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>IFSC Code:</span>
                  <div className="mono" style={{ fontWeight: 700 }}>{selectedSlip.bankIfsc}</div>
                </div>
                <div style={{ gridColumn: "1 / -1", borderTop: "1px solid #E2E8F0", paddingTop: 8 }}>
                  <span style={{ color: "#64748B", fontSize: "0.72rem" }}>Bank UTR / Transaction Reference:</span>
                  <div className="mono" style={{ fontWeight: 800, color: "#7C3AED", fontSize: "0.9rem" }}>
                    {selectedSlip.bankUtr || "DIRECT-GATEWAY-UTR"}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: "0.6875rem", color: "#94A3B8", textAlign: "center", borderTop: "1px solid #F1F5F9", paddingTop: 8 }}>
                Digitally generated and settled on {selectedSlip.disbursedAt}. Valid bank credit voucher.
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setSlipModalOpen(false)}
              >
                Close
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => window.print()}
                style={{ fontWeight: 700 }}
              >
                🖨️ Print Advice Slip
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Manual Assign Accounts Case Modal */}
      {assignAccountantM && (
        <Modal
          title={`Assign Accounts Officer — ${assignAccountantM.appNumber || assignAccountantM.leadNumber}`}
          onClose={() => setAssignAccountantM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleAssignAccountantSubmit}>
            <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>{assignAccountantM.name || assignAccountantM.customerName}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {assignAccountantM.mobile || assignAccountantM.phone} • 📍 {assignAccountantM.city || "N/A"}
                  </div>
                </div>
                <span className="badge b-green" style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                  {assignAccountantM.stage || assignAccountantM.status}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "0.75rem", borderTop: "1px solid #BBF7D0", paddingTop: 10 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Net Payout: </span>
                  <strong style={{ color: "#0F172A" }}>{fmt(assignAccountantM.netDisbursalAmount || assignAccountantM.netDisbursedAmount || assignAccountantM.loanAmount)}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Bank Status: </span>
                  <strong style={{ color: "#059669" }}>{assignAccountantM.bankVerificationStatus || "VERIFIED"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Assigned Officer: </span>
                  <strong style={{ color: "#047857" }}>{assignAccountantM.officerName || "Unassigned"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Lead ID: </span>
                  <strong className="mono" style={{ color: "#047857" }}>{assignAccountantM.leadNumber || assignAccountantM.appNumber}</strong>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Choose Accounts Officer <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <select
                required
                value={targetAccountantOfficerId}
                onChange={e => setTargetAccountantOfficerId(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
              >
                <option value="">-- Select Accounts Officer --</option>
                <option value="unassigned">-- Leave Unassigned --</option>
                {(accountantData?.roster || []).map((o: any) => (
                  <option key={o.id || o.dbId} value={o.dbId || o.id}>
                    {o.name} ({o.assignedCount || o.assigned || 0} active leads) • {o.status}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Assignment Note / Instructions
              </label>
              <textarea
                rows={2}
                value={assignAccountantNotes}
                onChange={e => setAssignAccountantNotes(e.target.value)}
                placeholder="e.g. Verify beneficiary bank statement and execute RTGS disbursement immediately."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setAssignAccountantM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={assignAccountantSubmitting || targetAccountantOfficerId === ""}
                style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669" }}
              >
                {assignAccountantSubmitting ? "Assigning..." : "Confirm Assignment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Execute Accounts Disbursal Direct Modal */}
      {disburseModalLead && (
        <Modal
          title={`Execute Direct Disbursal — ${disburseModalLead.appNumber || disburseModalLead.leadNumber}`}
          onClose={() => setDisburseModalLead(null)}
          maxWidth={540}
        >
          <form onSubmit={handleDisburseSubmit}>
            <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "1rem" }}>{disburseModalLead.name || disburseModalLead.customerName}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B" }}>
                    📱 {disburseModalLead.mobile || disburseModalLead.phone} • {disburseModalLead.leadNumber || disburseModalLead.appNumber}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.72rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Net Disbursal Amount</div>
                  <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "#059669" }}>
                    {fmt(disburseModalLead.netDisbursalAmount || disburseModalLead.netDisbursedAmount || disburseModalLead.loanAmount)}
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", fontSize: "0.75rem", borderTop: "1px solid #BBF7D0", paddingTop: 10, marginTop: 4 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Beneficiary: </span>
                  <strong style={{ color: "#0F172A" }}>{disburseModalLead.beneficiaryName || disburseModalLead.name}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Bank: </span>
                  <strong style={{ color: "#0F172A" }}>{disburseModalLead.bankName || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>A/C Number: </span>
                  <strong className="mono" style={{ color: "#047857" }}>{disburseModalLead.accountNumber || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>IFSC: </span>
                  <strong className="mono" style={{ color: "#047857" }}>{disburseModalLead.ifscCode || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>eNACH Status: </span>
                  <span className={`badge ${disburseModalLead.enachStatus === 'ACTIVE' || disburseModalLead.enachStatus === 'SUCCESS' ? 'b-green' : 'b-amber'}`} style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                    {disburseModalLead.enachStatus || "N/A"}
                  </span>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Mandate / URN: </span>
                  <span className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{disburseModalLead.enachUrn || disburseModalLead.enachMandateId || "—"}</span>
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Payment Mode <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <select
                  required
                  value={disbursePaymentMode}
                  onChange={e => setDisbursePaymentMode(e.target.value)}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
                >
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="IMPS">IMPS</option>
                  <option value="UPI">UPI</option>
                  <option value="INTERNAL_TRANSFER">Internal Transfer</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Bank UTR / Transaction Reference <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UTR123456789012"
                  value={disburseUtr}
                  onChange={e => setDisburseUtr(e.target.value)}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, fontFamily: "monospace" }}
                />
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Disbursal Notes / Audit Remarks
              </label>
              <textarea
                rows={2}
                value={disburseRemarks}
                onChange={e => setDisburseRemarks(e.target.value)}
                placeholder="e.g. Disbursed via ICICI Corporate Banking. UTR generated and verified."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setDisburseModalLead(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-success btn-md"
                disabled={disburseSubmitting || !disburseUtr.trim()}
                style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669", color: "#fff", display: "flex", alignItems: "center", gap: 6 }}
              >
                {disburseSubmitting ? "Processing Disbursal..." : "💸 Confirm & Complete Disbursal"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reject Accounts Case Modal */}
      {rejectAccountantM && (
        <Modal
          title={`Decline Accounts Payout — ${rejectAccountantM.appNumber || rejectAccountantM.leadNumber}`}
          onClose={() => setRejectAccountantM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleRejectAccountantSubmit}>
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#991B1B", fontSize: "0.8125rem" }}>
              Are you sure you want to decline disbursal for <strong>{rejectAccountantM.name || rejectAccountantM.customerName}</strong> ({rejectAccountantM.mobile || rejectAccountantM.phone})? This will transition the lead to <strong>REJECTED</strong>.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Reason for Accounts Rejection
              </label>
              <select
                value={rejectAccountantReason}
                onChange={e => setRejectAccountantReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="Penny drop failed / Name mismatch on bank account">Penny drop failed / Name mismatch on bank account</option>
                <option value="Invalid IFSC code / Bank branch closed">Invalid IFSC code / Bank branch closed</option>
                <option value="eNACH mandate rejected by beneficiary bank">eNACH mandate rejected by beneficiary bank</option>
                <option value="Fraudulent bank account detected">Fraudulent bank account detected</option>
                <option value="Customer requested loan cancellation">Customer requested loan cancellation</option>
                <option value="Other Accounts Compliance issue">Other Accounts Compliance issue</option>
              </select>
              <textarea
                value={rejectAccountantReason}
                onChange={e => setRejectAccountantReason(e.target.value)}
                placeholder="Write rejection audit notes here..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setRejectAccountantM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-md" disabled={rejectAccountantSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {rejectAccountantSubmitting ? "Rejecting..." : "Reject Payout"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default AccountantPage;

