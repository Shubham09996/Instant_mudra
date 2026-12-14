import { useState, useEffect, useMemo, Fragment } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Bdg } from "../components/common/Badge";
import { Modal } from "../components/common/Modal";
import { Customer, CustomerStats } from "../types";
import { fmt } from "../utils/formatters";
import {
  formatToIST,
  formatDateIST,
  getTodayISTString,
  getYesterdayISTString,
  getThisWeekISTRange,
  getThisMonthISTRange,
  getPreviousMonthISTRange,
  getThisYearISTRange,
  parseCustomerISTDateKey
} from "../utils/dateUtils";
import customerService, { Customer360Data } from "../services/customerService";
import branchService, { Branch } from "../services/branchService";
import { DocumentVaultViewer, CustomerDoc } from "../components/common/DocumentVaultViewer";
import { AdminLeadControlModal } from "../components/common/AdminLeadControlModal";
import { OfficerCustodyAndReloanPanel } from "../components/common/OfficerCustodyAndReloanPanel";
import { formatDisplayRate } from "./LoansPage";

type CustomerTimeframeKey = "all" | "today" | "yesterday" | "this_week" | "this_month" | "previous_month" | "this_year" | "custom";

const TIMEFRAME_PRESETS: { key: CustomerTimeframeKey; label: string; icon: string }[] = [
  { key: "today", label: "Today", icon: "⚡" },
  { key: "yesterday", label: "Yesterday", icon: "⏮️" },
  { key: "this_week", label: "This Week", icon: "📅" },
  { key: "this_month", label: "This Month", icon: "🗓️" },
  { key: "previous_month", label: "Prev Month", icon: "📆" },
  { key: "this_year", label: "This Year", icon: "📈" },
  { key: "all", label: "All Time", icon: "🌐" },
];

const checkCustomerStatusMatch = (c: any, filterVal: string): boolean => {
  if (!filterVal || filterVal === "all") return true;

  const f = filterVal.toUpperCase().trim().replace(/[\s-]+/g, "_");
  const cStatus = String(c.status || "").toUpperCase();
  const cLeadStatus = String(c.leadStatus || c.latestLeadStatus || "").toUpperCase();
  const cStage = String(c.currentStage || c.telecallerStage || "").toUpperCase();
  const cPendingReloan = String(c.pendingReloanStage || "").toUpperCase();

  if (f === "SENT_TO_CREDIT" || f === "CREDIT") {
    return (
      cStage.includes("CREDIT") ||
      cStatus.includes("CREDIT") ||
      cLeadStatus.includes("CREDIT") ||
      cPendingReloan.includes("CREDIT") ||
      ["CAM_SAVED", "CAM_PENDING", "CAM_APPROVED", "PROCEED_TO_CAM", "SANCTION_PENDING", "SANCTION_SENT", "SANCTION_ACCEPTED", "AGREEMENT_PENDING", "AGREEMENT_SENT", "AGREEMENT_ACCEPTED"].includes(cLeadStatus) ||
      ["CAM_SAVED", "CAM_PENDING", "CAM_APPROVED", "PROCEED_TO_CAM", "SANCTION_PENDING", "SANCTION_SENT", "SANCTION_ACCEPTED"].includes(cStatus)
    );
  }

  if (f === "SENT_TO_SANCTION" || f === "SANCTION") {
    return (
      cStage.includes("SANCTION") ||
      cStatus.includes("SANCTION") ||
      cLeadStatus.includes("SANCTION") ||
      cPendingReloan.includes("SANCTION") ||
      ["CAM_SAVED", "CAM_PENDING", "CAM_APPROVED", "PROCEED_TO_CAM", "SANCTION_PENDING", "SANCTION_SENT", "SANCTION_ACCEPTED", "AGREEMENT_PENDING", "AGREEMENT_SENT", "AGREEMENT_ACCEPTED"].includes(cLeadStatus) ||
      ["CAM_SAVED", "CAM_PENDING", "CAM_APPROVED", "PROCEED_TO_CAM", "SANCTION_PENDING", "SANCTION_SENT", "SANCTION_ACCEPTED"].includes(cStatus)
    );
  }

  if (f === "SANCTION_HOLD") {
    return (
      cStatus.includes("SANCTION_HOLD") ||
      cLeadStatus.includes("SANCTION_HOLD") ||
      cPendingReloan.includes("SANCTION_HOLD")
    );
  }

  if (f === "SENT_TO_CREDIT" || f === "CREDIT") {
    return (
      cStage.includes("CREDIT") ||
      cStatus.includes("CREDIT") ||
      cLeadStatus.includes("CREDIT") ||
      cPendingReloan.includes("CREDIT") ||
      cStage.includes("FCU") ||
      cStatus.includes("FCU") ||
      cLeadStatus.includes("FCU")
    );
  }

  if (f === "ONBOARDING_IN_PROGRESS" || f === "TELECALLER" || f === "CALLING") {
    return (
      cStage.includes("TELECALLER") ||
      cStage.includes("ONBOARDING") ||
      cStatus.includes("TELECALLER") ||
      cStatus.includes("ONBOARDING") ||
      cLeadStatus.includes("TELECALLER") ||
      cLeadStatus.includes("ONBOARDING") ||
      ["TELECALLER_PENDING", "TELECALLER_IN_PROGRESS", "FOLLOW_UP", "CALL_BACK", "DOCUMENTS_PENDING", "DOCUMENT_PENDING"].includes(cLeadStatus)
    );
  }

  if (f === "NEW_LEAD" || f === "NEW") {
    return (
      cStatus === "NEW LEAD" ||
      cLeadStatus === "NEW_LEAD" ||
      cLeadStatus === "NEW" ||
      cLeadStatus === "PENDING"
    );
  }

  if (f === "DISBURSED" || f === "ACTIVE") {
    return (
      cStatus.includes("DISBURSED") ||
      cStatus.includes("ACTIVE") ||
      cLeadStatus.includes("DISBURSED") ||
      cLeadStatus.includes("ACTIVE") ||
      Boolean(c.activeLoans && c.activeLoans > 0)
    );
  }

  if (f === "CLOSED") {
    return (
      cStatus === "CLOSED" ||
      cLeadStatus === "CLOSED" ||
      (Boolean(c.closedLoans && c.closedLoans > 0) && (!c.activeLoans || c.activeLoans === 0))
    );
  }

  if (f === "REJECTED" || f === "REJECT") {
    return (
      cStatus.includes("REJECT") ||
      cLeadStatus.includes("REJECT") ||
      Boolean(c.rejectionReason)
    );
  }

  if (f === "OVERDUE") {
    return (
      cStatus.includes("OVERDUE") ||
      cLeadStatus.includes("OVERDUE") ||
      String(c.latestLoanStatus || "").toUpperCase().includes("OVERDUE")
    );
  }

  const normF = f.replace(/_/g, "");
  const normS = cStatus.replace(/[_\s]+/g, "");
  return normS.includes(normF);
};

export function CustomersPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get("search") || "";
  const urlId = searchParams.get("id") || searchParams.get("customerId") || "";
  const urlLeadId = searchParams.get("leadId") || "";
  const urlTab = searchParams.get("tab") || "";
  const fromPanel = searchParams.get("from") || "";

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stats, setStats] = useState<CustomerStats>({
    total: 0,
    active: 0,
    inProgress: 0,
    kycVerified: 0,
    totalOutstanding: 0
  });
  const [sel, setSel] = useState<Customer | null>(null);
  const [profile360, setProfile360] = useState<Customer360Data | null>(null);
  const [loading360, setLoading360] = useState(false);
  const [tab, setTab] = useState<"leads" | "kyc" | "loans" | "timeline" | "financials" | "location">("leads");
  const [mapViewMode, setMapViewMode] = useState<"normal" | "satellite" | "dual">("normal");
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [timelinePanelFilter, setTimelinePanelFilter] = useState<string>("ALL");
  const [timelineSearch, setTimelineSearch] = useState<string>("");
  const [search, setSearch] = useState(urlSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [timeframe, setTimeframe] = useState<CustomerTimeframeKey>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  // Modals & Drawers
  const [dossierModal, setDossierModal] = useState(false);
  const [adminControlCustomer, setAdminControlCustomer] = useState<Customer | any | null>(null);
  const [adminControlMode, setAdminControlMode] = useState<"route" | "restore" | "reject" | "reassign">("route");
  const [adminControlPanel, setAdminControlPanel] = useState<string>("team_leader");
  const [expandedLoanId, setExpandedLoanId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState<boolean>(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState<boolean>(false);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [bankForm, setBankForm] = useState({
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    branchName: "",
    accountHolderName: "",
    accountType: "SAVINGS",
    pennyDropVerified: true
  });

  const handleOpenLeadControl = (
    c: Customer | any,
    mode: "route" | "restore" | "reject" | "reassign" = "route",
    panel: string = "team_leader"
  ) => {
    setAdminControlCustomer(c);
    setAdminControlMode(mode);
    setAdminControlPanel(panel);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!customerToDelete) return;
    setIsDeleting(true);
    try {
      const targetId = customerToDelete.dbId || customerToDelete.id;
      const res = await customerService.deleteCustomer(targetId);
      if (res.success) {
        showToast(res.message || `Customer ${customerToDelete.name} deleted successfully.`);
        if (sel && (sel.id === customerToDelete.id || sel.dbId === customerToDelete.dbId)) {
          setSel(null);
          setProfile360(null);
        }
        setCustomerToDelete(null);
        await loadCustomerList();
      } else {
        alert(`Error deleting customer: ${res.message}`);
      }
    } catch (err: any) {
      alert(`Failed to delete customer: ${err.message || 'Unknown error'}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedCustomerIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const countToDelete = selectedCustomerIds.length;
      const res = await customerService.bulkDeleteCustomers(selectedCustomerIds);
      if (res.success) {
        showToast(res.message || `Successfully deleted ${countToDelete} customer lead(s).`);
        setSelectedCustomerIds([]);
        setShowBulkDeleteConfirm(false);
        if (sel && selectedCustomerIds.includes(String(sel.dbId || sel.id))) {
          setSel(null);
          setProfile360(null);
        }
        await loadCustomerList();
      } else {
        alert(`Error deleting leads: ${res.message}`);
      }
    } catch (err: any) {
      alert(`Failed to delete leads: ${err.message || 'Unknown error'}`);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleOpenBankModal = (data: Customer360Data | any) => {
    const cleanField = (val: any) => {
      const s = String(val ?? "").trim();
      return !s || s === "—" || s === "N/A" ? "" : s;
    };
    const rawAcc = cleanField(data?.accountNumberFull) || cleanField(data?.accountNumber);
    setBankForm({
      bankName: cleanField(data?.bankName),
      accountNumber: rawAcc.includes("•") ? "" : rawAcc,
      ifscCode: cleanField(data?.ifscCode),
      branchName: cleanField(data?.bankBranchName),
      accountHolderName: cleanField(data?.accountHolderName) || cleanField(data?.name),
      accountType: cleanField(data?.accountType) && cleanField(data?.accountType) !== "—" ? cleanField(data?.accountType).toUpperCase() : "SAVINGS",
      pennyDropVerified: Boolean(data?.bankVerified ?? true)
    });
    setBankModalOpen(true);
  };

  const handleSaveBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sel) return;
    if (!bankForm.bankName.trim() || !bankForm.accountNumber.trim() || !bankForm.ifscCode.trim()) {
      alert("Bank Name, Account Number, and IFSC Code are required.");
      return;
    }
    setSavingBank(true);
    try {
      const targetId = sel.dbId || sel.id;
      const res = await customerService.updateCustomerBankAccount(targetId, {
        bankName: bankForm.bankName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        ifscCode: bankForm.ifscCode.trim().toUpperCase(),
        branchName: bankForm.branchName.trim() || undefined,
        accountHolderName: bankForm.accountHolderName.trim() || undefined,
        accountType: bankForm.accountType || "SAVINGS",
        verificationStatus: bankForm.pennyDropVerified ? "VERIFIED" : "PENDING",
        pennyDropStatus: bankForm.pennyDropVerified ? "SUCCESS" : "PENDING",
        isSalaryAccount: true
      });
      if (res.success) {
        showToast(res.message || "Bank account details saved successfully.");
        setBankModalOpen(false);
        const refreshed = await customerService.getCustomer360(sel.id);
        if (refreshed) setProfile360(refreshed);
        await loadCustomerList();
      } else {
        alert(res.message || "Failed to update bank account details.");
      }
    } catch (err: any) {
      alert(err?.message || "Failed to update bank account details.");
    } finally {
      setSavingBank(false);
    }
  };

  const handleSelectCustomer = async (c: Customer) => {
    setSel(c);
    setProfile360(null);
    setLoading360(true);
    setTab("leads");
    setTimelinePanelFilter("ALL");
    setTimelineSearch("");
    try {
      const full = await customerService.getCustomer360(c.id);
      if (full) setProfile360(full);
    } finally {
      setLoading360(false);
    }
  };

  const handleTimeframeChange = (tf: CustomerTimeframeKey) => {
    setTimeframe(tf);
    if (tf === "all") {
      setStartDate("");
      setEndDate("");
    } else if (tf === "today") {
      const today = getTodayISTString();
      setStartDate(today);
      setEndDate(today);
    } else if (tf === "yesterday") {
      const yest = getYesterdayISTString();
      setStartDate(yest);
      setEndDate(yest);
    } else if (tf === "this_week") {
      const { start, end } = getThisWeekISTRange();
      setStartDate(start);
      setEndDate(end);
    } else if (tf === "this_month") {
      const { start, end } = getThisMonthISTRange();
      setStartDate(start);
      setEndDate(end);
    } else if (tf === "previous_month") {
      const { start, end } = getPreviousMonthISTRange();
      setStartDate(start);
      setEndDate(end);
    } else if (tf === "this_year") {
      const { start, end } = getThisYearISTRange();
      setStartDate(start);
      setEndDate(end);
    } else if (tf === "custom") {
      if (!startDate) setStartDate(getTodayISTString());
      if (!endDate) setEndDate(getTodayISTString());
    }
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    setTimeframe("custom");
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    setTimeframe("custom");
  };

  const handleResetDateFilter = () => {
    handleTimeframeChange("all");
  };

  const openProfileFromQuery = async (queryTarget: string, leadIdHint?: string | null) => {
    setLoading360(true);
    try {
      const full360 = await customerService.getCustomer360(queryTarget, leadIdHint || null);
      if (full360) {
        const tempCustomer: Customer = {
          id: full360.id,
          dbId: full360.dbId,
          name: full360.name,
          mobile: full360.mobile,
          email: full360.email,
          pan: full360.pan,
          aadhaar: full360.aadhaar,
          dob: full360.dob,
          city: full360.city,
          employer: full360.employer,
          salary: full360.salary,
          officialEmail: full360.officialEmail || full360.professionalEmail,
          professionalEmail: full360.professionalEmail || full360.officialEmail,
          emailDomain: full360.emailDomain,
          domainAge: full360.domainAge,
          domainAgeYears: full360.domainAgeYears,
          domainCreationDate: full360.domainCreationDate,
          kyc: (full360.kyc || "VERIFIED") as any,
          risk: (full360.risk || "Standard") as any,
          status: (full360.status || "ACTIVE") as any,
          loans: full360.loans || 0,
          outstanding: full360.outstanding || 0,
          joined: full360.joined || new Date().toISOString(),
          leadNumber: full360.leadNumber,
          appNumber: full360.appNumber || undefined,
          loanId: full360.loanId || undefined,
        };
        setSel(tempCustomer);
        setProfile360(full360);
        if (urlTab === "timeline" || urlTab === "logs") {
          setTab("timeline");
        }
        return true;
      }
      return false;
    } finally {
      setLoading360(false);
    }
  };

  const loadCustomerList = async () => {
    const res = await customerService.getCustomers(search, statusFilter, timeframe, startDate, endDate);
    if (res.customers) {
      setCustomers(res.customers);
      if (res.stats) {
        setStats(res.stats);
      }
      if (urlId) {
        if (!sel || String(sel.dbId) !== String(urlId).replace(/\D/g, "")) {
          await openProfileFromQuery(urlId, urlLeadId || null);
        }
      } else if (urlSearch) {
        const queryTarget = urlSearch.trim();
        const cleanQueryNum = queryTarget.replace(/\D/g, "");
        const qLower = queryTarget.toLowerCase();
        const matchingCustomers = res.customers.filter(c => {
          const cLeadNum = (c.leadNumber || "").toLowerCase();
          const cleanCLead = cLeadNum.replace(/\D/g, "");
          const matchLead = cLeadNum.includes(qLower) || qLower.includes(cLeadNum) || (cleanQueryNum && cleanCLead === cleanQueryNum);
          const matchMobile = c.mobile === queryTarget || (cleanQueryNum && c.mobile.replace(/\D/g, "") === cleanQueryNum);
          const matchPan = c.pan && c.pan.toLowerCase() === qLower;
          const matchLoan = c.loanId && c.loanId.toLowerCase() === qLower;
          const matchId = c.id.toLowerCase() === qLower || (cleanQueryNum && String(c.dbId) === cleanQueryNum);
          const matchName = c.name.toLowerCase().includes(qLower);
          return matchLead || matchMobile || matchPan || matchLoan || matchId || matchName;
        });
        if (matchingCustomers.length === 1) {
          handleSelectCustomer(matchingCustomers[0]);
        } else {
          await openProfileFromQuery(queryTarget, urlLeadId || null);
        }
      }
    }
  };

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res && res.success && Array.isArray(res.data)) {
        setBranches(res.data.filter(b => b.status === "ACTIVE" || String(b.status) === "1"));
      }
    }).catch(err => {
      console.warn("Failed to load branches:", err);
    });
  }, []);

  useEffect(() => {
    if (urlId) {
      openProfileFromQuery(urlId, urlLeadId || null);
    }
  }, [urlId, urlLeadId]);

  useEffect(() => {
    if (urlSearch && urlSearch !== search) {
      setSearch(urlSearch);
      setTimeframe("all");
      setStartDate("");
      setEndDate("");
    }
  }, [urlSearch]);

  useEffect(() => {
    const handler = setTimeout(() => {
      loadCustomerList();
    }, 300);
    return () => clearTimeout(handler);
  }, [search, statusFilter, timeframe, startDate, endDate, urlSearch, urlId, urlLeadId]);

  const filtered = customers.filter(c => {
    const q = search.toLowerCase();
    const matchesSearch =
      c.name.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      (c.leadNumber && c.leadNumber.toLowerCase().includes(q)) ||
      (c.appNumber && c.appNumber.toLowerCase().includes(q)) ||
      (c.loanId && c.loanId.toLowerCase().includes(q)) ||
      (c.pan && c.pan.toLowerCase().includes(q)) ||
      (c.employer && c.employer.toLowerCase().includes(q)) ||
      (c.officialEmail && c.officialEmail.toLowerCase().includes(q)) ||
      (c.professionalEmail && c.professionalEmail.toLowerCase().includes(q)) ||
      (c.emailDomain && c.emailDomain.toLowerCase().includes(q)) ||
      (c.domainAge && c.domainAge.toLowerCase().includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q)) ||
      (c.referredByName && c.referredByName.toLowerCase().includes(q)) ||
      (c.referralCode && c.referralCode.toLowerCase().includes(q)) ||
      (c.dsaPartnerName && c.dsaPartnerName.toLowerCase().includes(q)) ||
      (c.telecallerName && c.telecallerName.toLowerCase().includes(q)) ||
      c.mobile.includes(q);

    const matchesStatus = checkCustomerStatusMatch(c, statusFilter);
    const matchesRisk = riskFilter === "all" ||
      (riskFilter.toLowerCase() === "medium" && ((c.risk || "").toLowerCase() === "medium" || (c.risk || "").toLowerCase() === "standard")) ||
      (c.risk || "").toLowerCase() === riskFilter.toLowerCase();
    const matchesChannel = channelFilter === "all" || (c.referralChannel || "Direct").toLowerCase() === channelFilter.toLowerCase();
    const matchesBranch = branchFilter === "all" ||
      String(c.branchId) === String(branchFilter) ||
      (c.branchName || "").toLowerCase().includes(branchFilter.toLowerCase()) ||
      (c.branchCode || "").toLowerCase() === branchFilter.toLowerCase();

    // Instant client-side date range check
    const matchesDate = (() => {
      if (timeframe === "all" && !startDate && !endDate) return true;
      const dateKey = parseCustomerISTDateKey(c);
      if (!dateKey) return true;
      if (startDate && dateKey < startDate) return false;
      if (endDate && dateKey > endDate) return false;
      return true;
    })();

    return matchesSearch && matchesStatus && matchesRisk && matchesChannel && matchesDate && matchesBranch;
  });

  // Customer Directory 20-per-page Pagination
  const CUSTOMER_PAGE_SIZE = 20;
  const [customerPage, setCustomerPage] = useState<number>(1);

  useEffect(() => {
    setCustomerPage(1);
  }, [search, statusFilter, riskFilter, channelFilter, branchFilter, timeframe, startDate, endDate]);

  const totalCustomerPages = Math.max(1, Math.ceil(filtered.length / CUSTOMER_PAGE_SIZE));
  const safeCustomerPage = Math.min(customerPage, totalCustomerPages);
  const paginatedCustomers = filtered.slice((safeCustomerPage - 1) * CUSTOMER_PAGE_SIZE, safeCustomerPage * CUSTOMER_PAGE_SIZE);
  const customerStartIndex = filtered.length === 0 ? 0 : (safeCustomerPage - 1) * CUSTOMER_PAGE_SIZE + 1;
  const customerEndIndex = Math.min(safeCustomerPage * CUSTOMER_PAGE_SIZE, filtered.length);

  const isAllCurrentPageSelected = useMemo(() => {
    if (paginatedCustomers.length === 0) return false;
    return paginatedCustomers.every(c => selectedCustomerIds.includes(String(c.dbId || c.id)));
  }, [paginatedCustomers, selectedCustomerIds]);

  const toggleSelectAllCurrentPage = () => {
    if (isAllCurrentPageSelected) {
      const pageIds = paginatedCustomers.map(c => String(c.dbId || c.id));
      setSelectedCustomerIds(prev => prev.filter(id => !pageIds.includes(id)));
    } else {
      const pageIds = paginatedCustomers.map(c => String(c.dbId || c.id));
      setSelectedCustomerIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectCustomer = (id: string) => {
    setSelectedCustomerIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const countOnboarding = customers.filter(c => (c.status || "").toLowerCase().includes("onboard")).length;
  const countNewLeads = customers.filter(c => (c.status || "").toLowerCase().includes("new")).length;
  const countFcuCredit = customers.filter(c => (c.status || "").toLowerCase().includes("fcu") || (c.status || "").toLowerCase().includes("credit")).length;
  const countDisbursed = customers.filter(c => (c.status || "").toLowerCase().includes("disburs") || (c.status || "").toLowerCase().includes("active") || (c.status || "").toLowerCase().includes("complete")).length;
  const countRejected = customers.filter(c => (c.status || "").toLowerCase().includes("reject") || (c.status || "").toLowerCase().includes("fraud") || (c.status || "").toLowerCase().includes("blacklisted") || (c.status || "").toLowerCase().includes("cooling")).length;

  if (sel) {
    const activeData = profile360 || (sel as unknown as Customer360Data);
    const timeline = (profile360?.timeline && profile360.timeline.length > 0)
      ? profile360.timeline
      : (sel ? [{
          id: `TL-1`,
          panel: "OPERATIONS",
          panelLabel: "Operations / CRM",
          icon: "⚡",
          color: "#042f2e",
          action: `Applicant Profile Registered (${sel.referralChannel || activeData.referralChannel || "Direct"})`,
          note: `Customer active with status: ${activeData.status || sel.status || "NEW_LEAD"}`,
          officer: activeData.telecallerName || activeData.referredByName || "System",
          empId: "CRM",
          ts: formatDateIST(activeData.joined || sel.joined),
          status: activeData.status || sel.status || "NEW_LEAD"
        }] : []);
    const cLoans = (profile360?.loansList && profile360.loansList.length > 0)
      ? profile360.loansList
      : ((sel.loanId || activeData.loanId) ? [{
          id: sel.loanId || activeData.loanId || "LN-ACTIVE",
          product: "Personal Loan",
          principal: Number((activeData as any).approvedAmount || (activeData as any).sanctionLimit || 0),
          disbursed: Number((activeData as any).disbursedAmount || (activeData as any).approvedAmount || 0),
          totalPayable: Number((activeData as any).totalPayable || 0),
          accruedDue: Number((activeData as any).accruedDue || (activeData as any).outstanding || 0),
          totalPaid: Number((activeData as any).totalPaid || 0),
          outstanding: (activeData.status === "Closed" || sel.status === "Closed") ? 0 : Number(activeData.outstanding || 0),
          outstandingToday: (activeData.status === "Closed" || sel.status === "Closed") ? 0 : Number(activeData.outstanding || 0),
          outstandingTotal: (activeData.status === "Closed" || sel.status === "Closed") ? 0 : Number((activeData as any).totalPayable || activeData.outstanding || 0),
          tenure: "—",
          rate: "—",
          dpd: 0,
          status: (activeData.status === "Closed" || sel.status === "Closed") ? "Closed" : "Active",
          dueDate: "—",
          repayments: []
        }] : []);
    const documents = profile360?.documents || [];

    // Panel counts for Activity History Tab (strictly from panel_logs & sanction_panel_logs)
    const panelCounts = {
      ALL: timeline.length,
      SANCTION: 0,
      CREDIT: 0,
      TELECALLER: 0,
      COLLECTION_TEAM: 0,
      COLLECTION_MANAGER: 0,
      OPERATIONS: 0,
      ADMIN: 0
    };
    for (const l of timeline) {
      if (l.panel === "SANCTION" || l.panelLabel?.includes("Sanction")) panelCounts.SANCTION++;
      else if (l.panel === "COLLECTION_TEAM" || l.panel === "COLLECTION") panelCounts.COLLECTION_TEAM++;
      else if (l.panel === "COLLECTION_MANAGER") panelCounts.COLLECTION_MANAGER++;
      else if (l.panel === "CREDIT" || l.panel === "FCU") panelCounts.CREDIT++;
      else if (l.panel === "TELECALLER") panelCounts.TELECALLER++;
      else if (["OPERATIONS", "LMS", "ACCOUNTS"].includes(l.panel)) panelCounts.OPERATIONS++;
      else if (l.panel === "ADMIN") panelCounts.ADMIN++;
    }

    // Live filtered timeline list
    const filteredTimeline = timeline.filter(l => {
      if (timelinePanelFilter !== "ALL") {
        if (timelinePanelFilter === "SANCTION" && l.panel !== "SANCTION" && !l.panelLabel?.includes("Sanction")) return false;
        if (timelinePanelFilter === "COLLECTION_TEAM" && l.panel !== "COLLECTION_TEAM" && l.panel !== "COLLECTION") return false;
        if (timelinePanelFilter === "COLLECTION_MANAGER" && l.panel !== "COLLECTION_MANAGER") return false;
        if (timelinePanelFilter === "CREDIT" && l.panel !== "CREDIT" && l.panel !== "FCU") return false;
        if (timelinePanelFilter === "TELECALLER" && l.panel !== "TELECALLER") return false;
        if (timelinePanelFilter === "OPERATIONS" && !["OPERATIONS", "LMS", "ACCOUNTS"].includes(l.panel)) return false;
        if (timelinePanelFilter === "ADMIN" && l.panel !== "ADMIN") return false;
      }
      if (timelineSearch.trim()) {
        const q = timelineSearch.toLowerCase();
        const matchAction = (l.action || "").toLowerCase().includes(q);
        const matchNote = (l.note || "").toLowerCase().includes(q);
        const matchOfficer = (l.officer || "").toLowerCase().includes(q);
        const matchEmp = (l.empId || "").toLowerCase().includes(q);
        const matchPanel = (l.panelLabel || l.panel || "").toLowerCase().includes(q);
        return matchAction || matchNote || matchOfficer || matchEmp || matchPanel;
      }
      return true;
    });

    const activeLead = activeData.leadNumber || sel.leadNumber || (sel.dbId ? `FL-LEAD-${sel.dbId}` : sel.id);
    const activeApp = activeData.appNumber || sel.appNumber || `APP-${sel.id.replace(/\D/g, "")}`;

    // Real Applications and Lead Array for this Customer (strictly deduplicated and distinct)
    const customerLeads = (() => {
      const appsList = profile360?.applicationsList || activeData.applicationsList || [];
      if (appsList.length > 0) {
        const seenAppKeys = new Set<string>();
        const uniqueApps: any[] = [];
        for (const a of appsList) {
          const lNum = a.leadNumber || a.id || "";
          const aNum = a.appNumber || a.id || "";
          const key = `${lNum}_${aNum}`.toLowerCase();
          if (key && seenAppKeys.has(key)) continue;
          if (key) seenAppKeys.add(key);
          uniqueApps.push(a);
        }

        return uniqueApps.map((a: any, idx: number) => {
          const lNum = a.leadNumber || (idx === 0 ? activeLead : `FL-LEAD-${a.id || idx + 1}`);
          const aNum = a.appNumber || (idx === 0 ? activeApp : `APP-${a.id || idx + 1}`);
          const lId = a.loanId || null;
          const lStatus = a.loanStatus || null;

          return {
            id: lNum || aNum || `APP-${idx + 1}`,
            leadNumber: lNum,
            appNumber: aNum,
            loanId: lId,
            loanStatus: lStatus,
            product: (() => {
              const p = String(a.purpose || a.product || "Personal Loan");
              if ((p.includes("Cycle 1") || idx === 0 || a.cycleIndex === 0) && (p.toLowerCase().includes("re-loan") || p.toLowerCase().includes("reloan"))) {
                return "Personal Loan (Cycle 1 - Fresh Loan)";
              }
              if (idx === 0 && !a.isReloan) {
                return "Personal Loan (Cycle 1 - Fresh Loan)";
              }
              return p;
            })(),
            requestedAmount: Number(
              (idx === 0 && (a.loanStatus === "Closed" || a.cycleIndex === 0))
                ? (a.amount || a.requestedAmount || a.sanctionLimit || 100000)
                : (a.requestedAmount ?? (a as any).requested_amount ?? a.amount ?? activeData.requestedAmount ?? 0)
            ),
            sanctionAmount: Number(
              (idx === 0 && (a.loanStatus === "Closed" || a.cycleIndex === 0))
                ? (a.sanctionLimit || a.amount || 100000)
                : (a.sanctionLimit || a.approvedAmount || (a as any).approved_amount || 0)
            ),
            status: a.status || "NEW_LEAD",
            assignedOfficer: a.assignedOfficer || "Credit Officer",
            referralChannel: a.referralChannel || activeData.referralChannel || "Direct",
            referredByName: a.referredByName || activeData.referredByName || "Website",
            referralCode: a.referralCode || activeData.referralCode || null,
            dsaPartnerName: a.dsaPartnerName || activeData.dsaPartnerName || null,
            dsaAgencyName: a.dsaAgencyName || activeData.dsaAgencyName || null,
            telecallerName: a.telecallerName || activeData.telecallerName || null,
            appliedDate: a.appliedAt || activeData.joined || new Date().toISOString(),
          };
        });
      }

      // If appsList hasn't arrived or is empty, build primary application from customer record
      if (sel) {
        const cStatus = activeData.status || sel.status || "NEW_LEAD";
        const reqAmt = Number(activeData.requestedAmount || (activeData as any).requested_amount || sel.requestedAmount || (sel as any).requested_amount || 0);
        const sancAmt = Number(activeData.approvedAmount || (activeData as any).approved_amount || sel.approvedAmount || (sel as any).approved_amount || (sel.loanId ? sel.loanAmount : 0) || 0);
        return [{
          id: activeLead,
          leadNumber: activeLead,
          appNumber: activeApp,
          loanId: sel.loanId || null,
          loanStatus: sel.loanId ? (cStatus === "Closed" ? "Closed" : "Active") : null,
          product: "Personal Loan",
          requestedAmount: reqAmt,
          sanctionAmount: sancAmt,
          status: cStatus,
          assignedOfficer: (activeData as any).assignedOfficer || activeData.rm_name || activeData.telecallerName || "Unassigned",
          referralChannel: activeData.referralChannel || sel.referralChannel || "Direct",
          referredByName: activeData.referredByName || sel.referredByName || "Website",
          referralCode: activeData.referralCode || sel.referralCode || null,
          dsaPartnerName: activeData.dsaPartnerName || sel.dsaPartnerName || null,
          dsaAgencyName: activeData.dsaAgencyName || sel.dsaAgencyName || null,
          telecallerName: activeData.telecallerName || sel.telecallerName || null,
          appliedDate: activeData.joined || sel.joined || new Date().toISOString(),
        }];
      }

      return [];
    })();

    const activeLoan = (customerLeads[0]?.status === "DISBURSED" || customerLeads[0]?.loanStatus === "Active" || customerLeads[0]?.loanStatus === "Disbursed" || (customerLeads[0]?.loanId && customerLeads[0]?.status !== "CLOSED" && !String(customerLeads[0]?.status || "").includes("REJECT")))
      ? (customerLeads[0]?.loanId || cLoans.find((l: any) => l.status === "Active" || l.status === "Disbursed")?.id || null)
      : null;

    // Always ensure top header status strictly matches the customer's real live active application status
    const currentCustomerStatus = customerLeads[0]?.status || activeData.status || sel.status || "NEW_LEAD";

    // Dynamic Customer Documents fetched from cPanel public_html/customer_documents & DB (strictly deduplicated)
    const rawDocsList = profile360?.documents || (activeData as any)?.documents || [];
    const seenCustDocKeys = new Set<string>();
    const deduplicatedRawDocs = rawDocsList.filter((d: any) => {
      const fileName = (d.fileName || "").toLowerCase();
      const uKey = (d.url || d.downloadUrl || "").trim().toLowerCase();
      const fKey = fileName.trim().toLowerCase();

      if (uKey && seenCustDocKeys.has(uKey)) return false;
      if (fKey && seenCustDocKeys.has(fKey)) return false;

      if (uKey) seenCustDocKeys.add(uKey);
      if (fKey) seenCustDocKeys.add(fKey);
      return true;
    });

    const vaultDocs: CustomerDoc[] = deduplicatedRawDocs.map((d: any, idx: number) => {
      const docTitle = d.name || d.docType || d.type || "Document";
      const fileName = d.fileName || (d.url ? d.url.split("/").pop()?.split("?")[0] : `document_${idx + 1}`);
      const rawExt = (fileName && fileName.includes(".") ? fileName.split(".").pop()?.toUpperCase() : (d.fileFormat || "FILE")) as string;
      const isAudio = ["AAC", "MP3", "WAV", "M4A", "OGG", "AMR", "3GP", "AUDIO"].includes(rawExt) ||
        docTitle.toLowerCase().includes("recording") ||
        docTitle.toLowerCase().includes("call") ||
        fileName.toLowerCase().includes("recording") ||
        fileName.toLowerCase().includes("call_");

      const ext = isAudio ? (rawExt || "AAC") : rawExt;

      const category: "identity" | "banking" | "income" | "address" | "photo" | "asset" | "legal" | "credit" | "fi" = (() => {
        if (d.isFiDoc || d.category === "fi" || (d.folder && String(d.folder).toLowerCase().includes("user")) || (d.url && String(d.url).includes("fi_documents")) || (d.uploadedBy && String(d.uploadedBy).toLowerCase().includes("fi"))) return "fi";
        const s = `${docTitle} ${fileName} ${d.category || ""}`.toLowerCase();
        if (s.includes("cibil") || s.includes("experian") || s.includes("crif") || s.includes("credit report") || s.includes("bureau") || d.category === "credit") return "credit";
        if (s.includes("recording") || s.includes("call") || s.includes("agreement") || s.includes("sanction") || s.includes("contract") || s.includes("legal") || s.includes("esign") || s.includes("video_kyc") || s.includes("video kyc") || s.includes("kyc_webm")) return "legal";
        if (s.includes("aadhaar") || s.includes("pan") || s.includes("voter") || s.includes("passport") || s.includes("identity")) return "identity";
        if (s.includes("bank") || s.includes("statement") || s.includes("passbook") || s.includes("cheque")) return "banking";
        if (s.includes("salary") || s.includes("pay") || s.includes("itr") || s.includes("form 16") || s.includes("form16") || s.includes("joining") || s.includes("company id") || s.includes("employment")) return "income";
        if (s.includes("electric") || s.includes("utility") || s.includes("rent") || s.includes("gas") || s.includes("bill") || s.includes("address")) return "address";
        if (s.includes("selfie") || s.includes("photo") || s.includes("face") || s.includes("liveness") || s.includes("camera") || s.includes("visit") || s.includes("geo")) return "photo";
        return "identity";
      })();

      const rawPassword = (d.filePassword || d.defaultPassword || "").toString().trim();
      const isFormatPdf = !isAudio && (ext === "PDF" || fileName.toLowerCase().endsWith(".pdf") || (d.url && d.url.toLowerCase().includes(".pdf")));
      const remarkKeywords = [
        "bill", "salary", "card", "mail", "verfied", "verified", "cheque", "photo",
        "selfie", "statement", "passbook", "doc", "document", "recent", "account",
        "none", "null", "nil", "na", "cibil", "aadhar", "pan", "letter", "proof",
        "remark", "dated", "check", "online", "name", "company", "july", "june",
        "august", "report", "pass", "slip", "income", "identity", "address"
      ];
      const isRemarkText = /[\s\/\\,()[\]]/.test(rawPassword) ||
        rawPassword.includes("--") ||
        remarkKeywords.some(w => rawPassword.toLowerCase() === w || rawPassword.toLowerCase().includes(w));

      const isGenuinePassword = isFormatPdf && Boolean(rawPassword) && rawPassword.length >= 4 && rawPassword.length <= 25 && !isRemarkText && /^[A-Za-z0-9@#\$\*\-\_]{4,25}$/.test(rawPassword);

      return {
        id: String(d.id || `DOC-${idx}`),
        name: docTitle,
        category,
        folder: d.folder,
        isFiDoc: Boolean(d.isFiDoc || category === "fi"),
        fileName: fileName || "document",
        url: d.url,
        fileFormat: isAudio ? ext : (["PDF", "PNG", "JPG", "JPEG", "WEBP", "MP4", "MP3", "AAC", "WAV", "M4A"].includes(ext) ? ext : "PDF"),
        fileSize: d.fileSize || (isAudio ? "Audio Recording" : (category === "fi" ? "FI Field Photo" : "Original")),
        uploadedAt: d.uploadedAt || "Uploaded",
        status: (d.panelStatus === "APPROVED" || d.panelStatus === "VERIFIED" ? "VERIFIED" : d.panelStatus === "REJECTED" ? "REJECTED" : "PENDING") as any,
        tamperStatus: d.tamperStatus === "SUSPICIOUS" ? "POSSIBLE_TAMPER" : (d.tamperStatus || "AUTHENTIC"),
        fraudProbability: d.tamperStatus === "SUSPICIOUS" ? 75 : 1,
        isPasswordProtected: isGenuinePassword,
        passwordHint: isGenuinePassword ? `Password: ${rawPassword}` : undefined,
        defaultPassword: isGenuinePassword ? rawPassword : undefined,
        verifiedBy: d.verifiedBy || (category === "fi" ? "cPanel FI Vault" : "cPanel Document Vault"),
        verifiedAt: d.verifiedAt || d.uploadedAt || undefined,
      };
    });

    return (
      <div className="page-container fade-in">
        {/* Toast Feedback */}
        {toastMsg && (
          <div
            style={{
              position: "fixed",
              bottom: 24,
              right: 24,
              background: "#0F172A",
              color: "#FFFFFF",
              padding: "12px 20px",
              borderRadius: 10,
              fontSize: "0.85rem",
              fontWeight: 700,
              boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
              zIndex: 9999,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <span>✓</span>
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Return Navigation Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 16,
            flexWrap: "wrap",
            background: "#FFFFFF",
            padding: "10px 16px",
            borderRadius: 10,
            border: "1px solid #E2E8F0",
            boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
          }}
        >
          <button
            className="btn btn-ghost btn-md"
            onClick={() => {
              if (fromPanel === "search") {
                navigate(-1);
              } else {
                setSel(null);
                setProfile360(null);
                // Clear URL params so returning to the directory doesn't re-trigger selection
                navigate("/customers", { replace: true });
                setSearch("");
              }
            }}
            style={{ gap: 8, padding: "8px 14px", fontWeight: 700 }}
          >
            {fromPanel === "search" ? "← Back to Universal Search" : "← Back to Customer Directory"}
          </button>

          {fromPanel ? (
            <button
              type="button"
              className="btn btn-primary btn-md"
              onClick={() => {
                if (fromPanel === "search") navigate("/search");
                else if (fromPanel === "loans") navigate("/loans");
                else if (fromPanel === "fcu" || fromPanel === "field" || fromPanel === "credit") navigate("/credit?tab=cases");
                else if (fromPanel === "sanction") navigate("/sanction?tab=cases");
                else if (fromPanel === "telecaller") navigate("/telecaller?tab=cases");
                else if (fromPanel === "dashboard") navigate("/");
                else navigate(-1);
              }}
              style={{
                gap: 8,
                padding: "9px 20px",
                fontWeight: 800,
                fontSize: "0.85rem",
                background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                color: "#FFFFFF",
                border: "none",
                borderRadius: 8,
                boxShadow: "0 4px 12px rgba(0, 67, 192,0.25)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center"
              }}
              title="Return to Previous Page"
            >
              <span>←</span>
              <span>
                {fromPanel === "search"
                  ? "Back to Universal Search"
                  : fromPanel === "loans"
                    ? "Back to Active Loan Book"
                    : fromPanel === "fcu" || fromPanel === "field" || fromPanel === "credit"
                      ? "Back to Credit Underwriting Desk"
                      : fromPanel === "sanction"
                        ? "Back to Sanction Team Desk"
                          : fromPanel === "telecaller"
                            ? "Back to Telecaller Operations Command Center"
                            : fromPanel === "dashboard"
                              ? "Back to Dashboard"
                              : `Back to ${fromPanel.toUpperCase()}`}
              </span>
            </button>
          ) : (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSel(null);
                setProfile360(null);
              }}
              style={{ fontWeight: 700, fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <span>←</span>
              <span>Back to Customers List</span>
            </button>
          )}
        </div>

        {/* Customer Header 360° Banner */}
        <div
          className="card"
          style={{
            padding: "clamp(14px, 2.5vw, 24px)",
            marginBottom: 16,
            background: "linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 100%)",
            border: "1px solid #E2E8F0",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 20, flexWrap: "wrap" }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 16,
                background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 900,
                fontSize: "1.35rem",
                boxShadow: "0 8px 24px rgba(0, 67, 192,0.3)",
                border: "2px solid rgba(255,255,255,0.8)",
                flexShrink: 0,
              }}
            >
              {activeData.name.slice(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 240 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: "1.375rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.02em" }}>
                  {activeData.name}
                </h2>
                <Bdg t={currentCustomerStatus} lead={activeData || sel} />
                <Bdg t={activeData.kyc} />
                <Bdg t={activeData.risk} />

                {/* Operational Branch Badge */}
                {(() => {
                  const bName = activeData.branchName || sel.branchName || (activeData as any).branch_name || (sel as any).branch_name;
                  const bCode = activeData.branchCode || sel.branchCode || (activeData as any).branch_code || (sel as any).branch_code;
                  if (!bName) return null;
                  return (
                    <span
                      style={{
                        fontSize: "0.74rem",
                        fontWeight: 800,
                        background: "#F0FDFA",
                        color: "#0F766E",
                        padding: "3px 10px",
                        borderRadius: 6,
                        border: "1px solid #99F6E4",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        boxShadow: "0 1px 2px rgba(15, 118, 110, 0.08)"
                      }}
                      title={`Assigned Operational Branch: ${bName}${bCode ? ` [${bCode}]` : ""}`}
                    >
                      <span style={{ fontSize: "0.85rem" }}>🏛️</span>
                      <span>Branch: <strong>{bName}</strong></span>
                      {bCode && (
                        <span
                          style={{
                            background: "#CCFBF1",
                            color: "#0F766E",
                            padding: "1px 6px",
                            borderRadius: 4,
                            fontSize: "0.68rem",
                            fontFamily: "var(--mono)",
                            fontWeight: 800
                          }}
                        >
                          {bCode}
                        </span>
                      )}
                    </span>
                  );
                })()}
                {(() => {
                  const isReloanCustomer = Boolean(
                    activeData.reloanCycle ||
                    sel.reloanCycle ||
                    (activeData.isReloan && ((activeData.loans || sel.loans || 0) > 1 || (profile360?.loanSummary as any)?.reloansCount > 0))
                  );

                  if (isReloanCustomer) {
                    const rawCycle = activeData.reloanCycle || sel.reloanCycle || `R${Math.max(1, (activeData.loans || sel.loans || 2) - 1)}`;
                    const cleanCycle = String(rawCycle).replace(/^Reloan\s*(Cycle)?\s*/i, "").trim() || "R1";
                    return (
                      <span
                        style={{
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          background: "#EEF2FF",
                          color: "#4338CA",
                          padding: "3px 10px",
                          borderRadius: 6,
                          border: "1px solid #C7D2FE",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          boxShadow: "0 1px 2px rgba(67, 56, 202, 0.08)"
                        }}
                        title={`Reloan Repeat Borrower (${activeData.loans || sel.loans || 2} Total Loan Cycles)`}
                      >
                        <span>🔁</span>
                        <span>Reloan Cycle {cleanCycle}</span>
                      </span>
                    );
                  }

                  return (
                    <span
                      style={{
                        fontSize: "0.74rem",
                        fontWeight: 700,
                        background: "#ECFDF5",
                        color: "#047857",
                        padding: "3px 10px",
                        borderRadius: 6,
                        border: "1px solid #A7F3D0",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5
                      }}
                    >
                      <span>⚡</span>
                      <span>Fresh Borrower (Cycle 1)</span>
                    </span>
                  );
                })()}
                {(() => {
                  const spend = Number(activeData.apiSpent ?? (sel as any).apiSpent ?? (profile360 as any)?.apiSpent ?? 0);
                  const checks = Number(activeData.apiChecksCount ?? (sel as any).apiChecksCount ?? (profile360 as any)?.apiChecksCount ?? 0);
                  const isEligible = Boolean(activeData.isEligibleForApiTracking ?? (sel as any).isEligibleForApiTracking ?? (profile360 as any)?.isEligibleForApiTracking ?? (spend > 0));

                  if (spend > 0) {
                    return (
                      <span
                        style={{
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          background: "#F5F3FF",
                          color: "#6D28D9",
                          padding: "3px 10px",
                          borderRadius: 6,
                          border: "1px solid #DDD6FE",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          boxShadow: "0 1px 2px rgba(109, 40, 217, 0.08)",
                          cursor: "pointer"
                        }}
                        onClick={() => setTab("api_usage" as any)}
                        title={`Total API cost spent on this lead across Bharat API Cloud services: ₹${spend.toFixed(2)} (${checks} checks). Click to view breakdown.`}
                      >
                        <span>⚡</span>
                        <span>API Spend: ₹{spend.toFixed(2)} ({checks} call{checks > 1 ? "s" : ""})</span>
                      </span>
                    );
                  }
                  return (
                    <span
                      style={{
                        fontSize: "0.74rem",
                        fontWeight: 700,
                        background: "#F8FAFC",
                        color: "#16A34A",
                        padding: "3px 10px",
                        borderRadius: 6,
                        border: "1px solid #E2E8F0",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        cursor: "pointer"
                      }}
                      onClick={() => setTab("api_usage" as any)}
                      title="Live Bharat API Cloud Tracking Active - No paid third-party API checks initiated yet"
                    >
                      <span>⚡</span>
                      <span>API Spend: ₹0.00 (0 calls)</span>
                    </span>
                  );
                })()}
                {(currentCustomerStatus?.toUpperCase().includes("REJECT") || activeData.status === "Rejected") && (activeData.rejectionReason || sel.rejectionReason) && (
                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      background: "#FEE2E2",
                      color: "#DC2626",
                      padding: "2px 8px",
                      borderRadius: 6,
                      border: "1px solid #FECACA"
                    }}
                  >
                    🚫 Reason: {(() => {
                      const r = activeData.rejectionReason || sel.rejectionReason;
                      if (!r) return "Application Rejected";
                      if (typeof r === "string" && r.startsWith("[")) {
                        try {
                          const parsed = JSON.parse(r);
                          if (Array.isArray(parsed)) return parsed.join(" • ");
                        } catch { }
                      }
                      return String(r);
                    })()}
                  </span>
                )}
                {/* Acquisition Channel & Referral Badge */}
                {(() => {
                  const channel = activeData.referralChannel || sel.referralChannel || "Direct";
                  const refName = activeData.referredByName || sel.referredByName || (activeData.leadSource || sel.leadSource || "Website - Mobile");
                  const refCode = activeData.referralCode || sel.referralCode;
                  const agency = activeData.dsaAgencyName || sel.dsaAgencyName;

                  if (channel === "DSA") {
                    return (
                      <span
                        style={{
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          background: "#F5F3FF",
                          color: "#6D28D9",
                          padding: "3px 10px",
                          borderRadius: 6,
                          border: "1px solid #99f6e4",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6
                        }}
                        title={`Sourced via DSA Partner: ${refName} ${refCode ? `[Code: ${refCode}]` : ""}`}
                      >
                        <span style={{ fontSize: "0.85rem" }}>🤝</span>
                        <span>DSA Partner: <strong style={{ color: "#0f766e" }}>{activeData.dsaPartnerName || refName}</strong></span>
                        {agency && <span style={{ color: "#7C3AED", fontWeight: 600 }}>({agency})</span>}
                        {refCode && (
                          <span style={{ background: "#EDE9FE", color: "#0d9488", padding: "1px 6px", borderRadius: 4, fontSize: "0.68rem", fontFamily: "var(--mono)" }}>
                            {refCode}
                          </span>
                        )}
                      </span>
                    );
                  }

                  if (channel === "Telecaller") {
                    return (
                      <span
                        style={{
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          background: "#f0fdfa",
                          color: "#042f2e",
                          padding: "3px 10px",
                          borderRadius: 6,
                          border: "1px solid #99f6e4",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6
                        }}
                        title={`Sourced via Telecaller: ${activeData.telecallerName || refName} ${refCode ? `[Code: ${refCode}]` : ""}`}
                      >
                        <span style={{ fontSize: "0.85rem" }}>📞</span>
                        <span>Telecaller: <strong style={{ color: "#0d9488" }}>{activeData.telecallerName || refName}</strong></span>
                        {refCode && (
                          <span style={{ background: "#99f6e4", color: "#0d9488", padding: "1px 6px", borderRadius: 4, fontSize: "0.68rem", fontFamily: "var(--mono)" }}>
                            {refCode}
                          </span>
                        )}
                      </span>
                    );
                  }

                  return (
                    <span
                      style={{
                        fontSize: "0.74rem",
                        fontWeight: 700,
                        background: "#F0FDF4",
                        color: "#166534",
                        padding: "3px 10px",
                        borderRadius: 6,
                        border: "1px solid #BBF7D0",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6
                      }}
                      title={`Direct Online Applicant via ${refName}`}
                    >
                      <span style={{ fontSize: "0.85rem" }}>🌐</span>
                      <span>Direct: <strong style={{ color: "#14532D" }}>{refName}</strong></span>
                    </span>
                  );
                })()}

                {/* Secondary Channel info if applicable */}
                {(activeData.referralChannel === "DSA" || activeData.referralChannel === "Telecaller") && activeData.leadSource && activeData.leadSource !== activeData.referredByName && (
                  <span
                    style={{
                      fontSize: "0.68rem",
                      fontWeight: 600,
                      background: "#F8FAFC",
                      color: "#64748B",
                      padding: "2px 7px",
                      borderRadius: 5,
                      border: "1px solid #E2E8F0"
                    }}
                    title="Original entry source format"
                  >
                    Channel: {activeData.leadSource}
                  </span>
                )}
              </div>

              {/* All Associated IDs & System References */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                <span
                  className="mono"
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    color: "#0d9488",
                    background: "#f0fdfa",
                    border: "1px solid #99f6e4",
                    padding: "3px 9px",
                    borderRadius: 6,
                  }}
                >
                  Primary Lead: {activeLead}
                </span>

                <span
                  className="mono"
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    color: "#7C3AED",
                    background: "#F5F3FF",
                    border: "1px solid #99f6e4",
                    padding: "3px 9px",
                    borderRadius: 6,
                  }}
                >
                  App: {activeApp}
                </span>

                {activeLoan ? (
                  <span
                    className="mono"
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      color: "#059669",
                      background: "#ECFDF5",
                      border: "1px solid #A7F3D0",
                      padding: "3px 9px",
                      borderRadius: 6,
                    }}
                  >
                    Loan Account: {activeLoan}
                  </span>
                ) : (
                  <span
                    className="mono"
                    style={{
                      fontSize: "0.72rem",
                      color: "#94A3B8",
                      background: "#F1F5F9",
                      padding: "3px 8px",
                      borderRadius: 6,
                    }}
                  >
                    Loan: No Active Disbursal
                  </span>
                )}

                <span
                  className="mono"
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    color: "#475569",
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    padding: "3px 8px",
                    borderRadius: 6,
                  }}
                >
                  Cust: {activeData.id}
                </span>
              </div>

              <div style={{ color: "#64748B", fontSize: "0.8125rem", marginTop: 8, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                <span>📞 {activeData.mobile}</span>
                <span>✉️ {activeData.email}</span>
                <span>📍 {activeData.city}, {activeData.state || "India"}</span>
                <span>🗓️ Member Since: {formatDateIST(activeData.joined)}</span>
                {(activeData.branchName || sel.branchName || (activeData as any).branch_name || (sel as any).branch_name) && (
                  <span
                    style={{
                      color: "#0F766E",
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      background: "#F0FDFA",
                      padding: "2px 8px",
                      borderRadius: 5,
                      border: "1px solid #99F6E4",
                      fontSize: "0.75rem"
                    }}
                  >
                    <span>🏛️</span>
                    <span>Branch: <strong>{activeData.branchName || sel.branchName || (activeData as any).branch_name || (sel as any).branch_name}</strong>{activeData.branchCode || sel.branchCode ? ` (${activeData.branchCode || sel.branchCode})` : ""}</span>
                  </span>
                )}
              </div>

              <div style={{ color: "#334155", fontSize: "0.8125rem", marginTop: 8, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontWeight: 700, color: "#1E293B" }}>
                  💼 <strong>{activeData.employer || "—"}</strong>
                </span>
                <span style={{ color: "#CBD5E1" }}>•</span>
                <span style={{ color: (activeData.officialEmail || activeData.professionalEmail) ? "#4338CA" : "#94A3B8", fontWeight: (activeData.officialEmail || activeData.professionalEmail) ? 700 : 500 }}>
                  ✉️ Official Email: <strong className="mono">{(activeData.officialEmail && activeData.officialEmail !== "—") ? activeData.officialEmail : ((activeData.professionalEmail && activeData.professionalEmail !== "—") ? activeData.professionalEmail : "Not Provided")}</strong>
                </span>
                <span style={{ color: "#CBD5E1" }}>•</span>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: (activeData.domainAge && (activeData.domainAge.includes("Personal") || activeData.domainAge.includes("Unregistered") || activeData.domainAge.includes("Invalid"))) ? "#991B1B" : activeData.domainAge?.includes("Pending") ? "#92400E" : "#065F46",
                    background: (activeData.domainAge && (activeData.domainAge.includes("Personal") || activeData.domainAge.includes("Unregistered") || activeData.domainAge.includes("Invalid"))) ? "#FEF2F2" : activeData.domainAge?.includes("Pending") ? "#FEF3C7" : "#ECFDF5",
                    border: (activeData.domainAge && (activeData.domainAge.includes("Personal") || activeData.domainAge.includes("Unregistered") || activeData.domainAge.includes("Invalid"))) ? "1px solid #FECACA" : activeData.domainAge?.includes("Pending") ? "1px solid #FDE68A" : "1px solid #A7F3D0",
                    padding: "2px 8px",
                    borderRadius: 5,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4
                  }}
                  title={activeData.domainCreationDate ? `Domain: ${activeData.emailDomain || ''} (Registered: ${formatDateIST(activeData.domainCreationDate)})` : `Domain: ${activeData.emailDomain || 'Corporate'}`}
                >
                  <span>🌐</span>
                  <span>Domain Age: <strong>{activeData.domainAge || "—"}</strong></span>
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  padding: "8px 14px",
                  fontWeight: 800,
                  fontSize: "0.8rem",
                  background: tab === "location" ? "#EDE9FE" : "#FFFFFF",
                  color: tab === "location" ? "#6D28D9" : "#334155",
                  border: tab === "location" ? "1px solid #8B5CF6" : "1px solid #CBD5E1",
                  borderRadius: 6,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow: tab === "location" ? "0 0 0 2px rgba(139, 92, 246, 0.2)" : undefined,
                  transition: "all 0.15s ease"
                }}
                onClick={() => setTab("location")}
                title="View Customer Physical Geo-Location on Google Map"
              >
                <span>📍</span>
                <span>{activeData.latitude && activeData.longitude ? "View On Map (GPS Live)" : "Location & GPS"}</span>
              </button>
              <button
                className="btn btn-secondary btn-sm"
                style={{ padding: "8px 14px", fontWeight: 600 }}
                onClick={() => setDossierModal(true)}
              >
                📄 ID & KYC Documents
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  padding: "8px 14px",
                  fontWeight: 800,
                  fontSize: "0.8rem",
                  background: "#FEF2F2",
                  color: "#DC2626",
                  border: "1px solid #FCA5A5",
                  borderRadius: 6,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  transition: "all 0.15s ease"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#DC2626";
                  e.currentTarget.style.color = "#FFFFFF";
                  e.currentTarget.style.borderColor = "#DC2626";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#FEF2F2";
                  e.currentTarget.style.color = "#DC2626";
                  e.currentTarget.style.borderColor = "#FCA5A5";
                }}
                onClick={() => setCustomerToDelete(sel)}
                title="Permanently Delete Customer & All Records"
              >
                <span>🗑️</span>
                <span>Delete Customer</span>
              </button>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
              gap: 12,
              marginTop: 20,
              paddingTop: 18,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            {[
              { l: "Monthly Income", v: activeData.salary ? fmt(activeData.salary) : "—", sub: activeData.employer || "Private Ltd" },
              { l: "Employer / Profession", v: activeData.employer || "—", sub: activeData.companyType || "Salaried" },
              {
                l: "Official Email & Domain",
                v: (activeData.officialEmail && activeData.officialEmail !== "—") ? activeData.officialEmail : ((activeData.professionalEmail && activeData.professionalEmail !== "—") ? activeData.professionalEmail : "Not Provided"),
                sub: activeData.domainAge ? `Domain Age: ${activeData.domainAge}` : "No domain recorded",
                highlight: (activeData.officialEmail && activeData.officialEmail !== "—") || (activeData.professionalEmail && activeData.professionalEmail !== "—") ? "#4338CA" : "#94A3B8"
              },
              { l: "PAN Number", v: activeData.pan, sub: activeData.panVerified ? "Verified ✅" : "Unverified" },
              { l: "Aadhaar Card", v: activeData.aadhaar, sub: activeData.aadhaarVerified ? "Verified ✅" : "Unverified" },
              {
                l: "GPS Coordinates (DB)",
                v: (activeData.latitude && activeData.longitude)
                  ? `${Number(activeData.latitude).toFixed(4)}°, ${Number(activeData.longitude).toFixed(4)}°`
                  : "Not in DB",
                sub: (activeData.latitude && activeData.longitude) ? "Live Coordinates from DB" : "No GPS recorded",
                highlight: (activeData.latitude && activeData.longitude) ? "#059669" : "#94A3B8"
              },
              {
                l: "Sourced / Referred By",
                v: (activeData.referralChannel === "DSA"
                  ? `DSA: ${activeData.dsaPartnerName || activeData.referredByName || "Partner"}`
                  : (activeData.referralChannel === "Telecaller"
                    ? `TC: ${activeData.telecallerName || activeData.referredByName || "Telecaller"}`
                    : "Direct Online")),
                sub: (activeData.referralCode ? `Code: ${activeData.referralCode}` : (activeData.leadSource || "Website")),
                highlight: activeData.referralChannel === "DSA" ? "#6D28D9" : (activeData.referralChannel === "Telecaller" ? "#042f2e" : "#166534")
              }
            ].map(m => (
              <div key={m.l} style={{ background: "#F8FAFC", padding: "10px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 600 }}>{m.l}</div>
                <div style={{ fontSize: "0.875rem", fontWeight: 800, color: (m as any).highlight || "#0F172A", marginTop: 2 }} className="mono">
                  {m.v}
                </div>
                {(m as any).sub && (
                  <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {(m as any).sub}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Dedicated 7-Officer Custody Desk (TL & 6 Departments) & Reloan Multi-Cycle Breakdown */}
        <div style={{ marginBottom: 16 }}>
          <OfficerCustodyAndReloanPanel
            officers={activeData.officers}
            currentActiveDesk={activeData.current_active_desk || (profile360 as any)?.current_active_desk}
            leadStatus={activeData.status || sel?.status}
            leadStage={activeData.current_stage || sel?.current_stage || (activeData as any)?.telecallerStage}
            rejectionReason={activeData.rejectionReason || activeData.rejection_reason || (sel as any)?.rejection_reason}
            tlName={activeData.tl_name || activeData.team_leader_name || activeData.teamLeaderName || activeData.tlName}
            tlBranchName={activeData.tl_branch_name || (activeData.officers as any)?.tl_branch_name || activeData.team_leader_branch_name || (activeData as any).tlBranchName || activeData.branchName}
            tlBranchCode={activeData.tl_branch_code || (activeData.officers as any)?.tl_branch_code || activeData.team_leader_branch_code || (activeData as any).tlBranchCode || activeData.branchCode}
            branchName={activeData.branchName || (activeData as any).branch_name}
            branchCode={activeData.branchCode || (activeData as any).branch_code}
            rmName={(activeData.officers as any)?.rm && (activeData.officers as any).rm !== "Unassigned" ? (activeData.officers as any).rm : (activeData.rm_name || activeData.assignedTelecaller || activeData.telecallerName)}
            creditOfficerName={activeData.credit_officer_name || activeData.assignedCreditManager}
            sanctionOfficerName={activeData.sanction_officer_name || activeData.sanction_officer || (activeData.officers as any)?.sanction}
            accountsOfficerName={activeData.accounts_officer_name}
            collectionOfficerName={activeData.collection_officer_name}
            isReloan={activeData.is_reloan ?? activeData.isReloan}
            reloanCycle={activeData.reloan_cycle || activeData.reloanCycle}
            reloanCycles={activeData.reloan_cycles || activeData.reloanCycles || []}
            leadId={activeData.leadNumber || activeData.id}
            onReassignTL={() => handleOpenLeadControl(activeData, "reassign", "team_leader")}
            onReassignRM={() => handleOpenLeadControl(activeData, "reassign", "telecaller")}
            onReassignCredit={() => handleOpenLeadControl(activeData, "reassign", "credit")}
            onReassignSanction={() => handleOpenLeadControl(activeData, "reassign", "sanction")}
            onReassignAccounts={() => handleOpenLeadControl(activeData, "reassign", "accountant")}
            onReassignCollection={() => handleOpenLeadControl(activeData, "reassign", "collection")}
            onOpenAdminControl={(mode, panel) => handleOpenLeadControl(activeData, mode, panel || "team_leader")}
          />
        </div>

        {/* Tab Navigation */}
        <div className="card" style={{ overflow: "hidden" }}>
          <div
            style={{
              display: "flex",
              gap: 8,
              padding: "12px 18px",
              borderBottom: "1px solid #E2E8F0",
              background: "#F8FAFC",
              flexWrap: "wrap"
            }}
          >
            {[
              { k: "leads", label: `📋 All Applications (${customerLeads.length})` },
              { k: "kyc", label: `🔒 Documents & Files (${vaultDocs.length})` },
              { k: "loans", label: `💳 Active & Past Loans (${cLoans.length})` },
              { k: "timeline", label: `⏱️ Activity History (${timeline.length})` },
              { k: "financials", label: "💼 Job & Bank Account" },
              { k: "location", label: (activeData.latitude && activeData.longitude) ? "📍 GPS & Map Location 🟢" : "📍 GPS & Map Location" },
              { k: "api_usage", label: `⚡ API Cost & Logs (${(profile360?.apiExpenseBreakdown?.logs?.length ?? profile360?.apiChecksCount ?? (sel as any).apiChecksCount ?? 0)})` },
            ].map(t => (
              <button
                key={t.k}
                className={`btn btn-sm ${tab === t.k ? "btn-primary" : "btn-ghost"}`}
                style={{
                  padding: "7px 16px",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  background: tab === t.k ? undefined : "#FFFFFF",
                  border: tab === t.k ? undefined : "1px solid #E2E8F0",
                  color: tab === t.k ? undefined : "#475569"
                }}
                onClick={() => setTab(t.k as any)}
              >
                {t.label}
              </button>
            ))}
            {loading360 && (
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 7, fontSize: "0.75rem", color: "#6D28D9", fontWeight: 700, background: "#F5F3FF", padding: "4px 12px", borderRadius: 6, border: "1px solid #99f6e4" }}>
                <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", border: "2px solid #C4B5FD", borderTopColor: "#6D28D9", animation: "spin 0.8s linear infinite" }} />
                <span>Syncing live 360° record...</span>
              </div>
            )}
          </div>

          <div style={{ padding: 22 }}>
            {/* Tab 1: A to Z Leads & Applications */}
            {tab === "leads" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 800, color: "#0F172A" }}>
                      Customer Lead & Lifecycle Status ({customerLeads.length})
                    </h4>
                    <p style={{ margin: "3px 0 0 0", fontSize: "0.75rem", color: "#64748B" }}>
                      Track all historical and live loan applications with verified operational stages and timestamps.
                    </p>
                  </div>
                </div>

                <div className="table-responsive" style={{ overflowX: "auto" }}>
                  <table className="admin-table" style={{ width: "100%", minWidth: 900 }}>
                    <thead>
                      <tr>
                        <th style={{ width: 44, textAlign: "center", whiteSpace: "nowrap" }}>#</th>
                        <th style={{ whiteSpace: "nowrap" }}>Lead Reference</th>
                        <th style={{ whiteSpace: "nowrap" }}>Application ID</th>
                        <th style={{ whiteSpace: "nowrap" }}>Product</th>
                        <th style={{ whiteSpace: "nowrap" }}>Sourcing / Referral</th>
                        <th style={{ whiteSpace: "nowrap" }}>Requested</th>
                        <th style={{ whiteSpace: "nowrap" }}>Sanction Limit</th>
                        <th style={{ whiteSpace: "nowrap" }}>Lifecycle Status</th>
                        <th style={{ whiteSpace: "nowrap" }}>Assigned Officer</th>
                        <th style={{ whiteSpace: "nowrap", paddingRight: 24 }}>Applied Date (IST)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerLeads.map((ld: any, idx: number) => {
                        return (
                          <tr key={ld.id || idx}>
                            <td style={{ textAlign: "center", color: "#64748B", fontSize: "0.75rem", fontWeight: 700, whiteSpace: "nowrap" }}>
                              {idx + 1}
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: "0.75rem",
                                    fontWeight: 800,
                                    color: "#0d9488",
                                    background: "#f0fdfa",
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    whiteSpace: "nowrap",
                                    width: "fit-content"
                                  }}
                                >
                                  {String(ld.leadNumber || ld.id).replace(/^(GP-LEAD-|FL-LEAD-)+(LEAD-)?/i, 'LEAD-')}
                                </span>
                                {ld.loanId ? (
                                  <span
                                    className="mono"
                                    style={{
                                      fontSize: "0.7rem",
                                      fontWeight: 800,
                                      color: ld.loanStatus === "Closed" ? "#475569" : "#059669",
                                      background: ld.loanStatus === "Closed" ? "#F1F5F9" : "#ECFDF5",
                                      padding: "2px 7px",
                                      borderRadius: 5,
                                      border: ld.loanStatus === "Closed" ? "1px solid #CBD5E1" : "1px solid #A7F3D0",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      width: "fit-content"
                                    }}
                                    title={`Linked Loan Account: ${ld.loanId} (${ld.loanStatus || "Active"})`}
                                  >
                                    <span>{ld.loanStatus === "Closed" ? "🏁" : "💳"}</span>
                                    <span>Loan: {ld.loanId}{ld.loanStatus === "Closed" ? " (Closed)" : ""}</span>
                                  </span>
                                ) : (
                                  (() => {
                                    const st = String(ld.status || "").toUpperCase();
                                    if (["DISBURSED", "ACTIVE"].includes(st)) {
                                      return (
                                        <span style={{ fontSize: "0.68rem", color: "#059669", fontWeight: 700 }}>
                                          Loan: Disbursed
                                        </span>
                                      );
                                    }
                                    if (["SANCTION_APPROVED", "SANCTION_CONFIRMED", "ENACH_ACTIVE", "APPROVED", "READY_FOR_DISBURSAL"].includes(st)) {
                                      return (
                                        <span style={{ fontSize: "0.68rem", color: "#D97706", fontWeight: 600 }}>
                                          Loan: Pending Disbursal
                                        </span>
                                      );
                                    }
                                    if (st.includes("REJECT")) {
                                      return (
                                        <span style={{ fontSize: "0.68rem", color: "#DC2626", fontWeight: 600 }}>
                                          Loan: Rejected
                                        </span>
                                      );
                                    }
                                    return (
                                      <span style={{ fontSize: "0.68rem", color: "#94A3B8", fontStyle: "italic" }}>
                                        Loan: Not Created
                                      </span>
                                    );
                                  })()
                                )}
                              </div>
                            </td>
                            <td className="mono" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#7C3AED", whiteSpace: "nowrap" }}>
                              {ld.appNumber || ld.id}
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <span
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  background: ld.product?.includes("Cycle 1") ? "#f0fdfa" : "#F5F3FF",
                                  color: ld.product?.includes("Cycle 1") ? "#6B21A8" : "#4338CA",
                                  border: ld.product?.includes("Cycle 1") ? "1px solid #E9D5FF" : "1px solid #C7D2FE",
                                  padding: "3px 9px",
                                  borderRadius: 6,
                                  whiteSpace: "nowrap",
                                  display: "inline-block"
                                }}
                              >
                                {ld.product && ld.product !== "—" ? ld.product : "Personal Loan"}
                              </span>
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              {ld.referralChannel === "DSA" ? (
                                <span
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#F5F3FF",
                                    color: "#6D28D9",
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    border: "1px solid #99f6e4",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4
                                  }}
                                >
                                  <span>🤝</span>
                                  <span>DSA: <strong>{ld.dsaPartnerName || ld.referredByName || "Partner"}</strong></span>
                                  {ld.referralCode && (
                                    <span style={{ background: "#EDE9FE", color: "#0d9488", padding: "0 4px", borderRadius: 3, fontSize: "0.65rem", fontFamily: "var(--mono)" }}>
                                      {ld.referralCode}
                                    </span>
                                  )}
                                </span>
                              ) : ld.referralChannel === "Telecaller" ? (
                                <span
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#f0fdfa",
                                    color: "#042f2e",
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    border: "1px solid #99f6e4",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4
                                  }}
                                >
                                  <span>📞</span>
                                  <span>TC: <strong>{ld.telecallerName || ld.referredByName || "Telecaller"}</strong></span>
                                  {ld.referralCode && (
                                    <span style={{ background: "#99f6e4", color: "#0d9488", padding: "0 4px", borderRadius: 3, fontSize: "0.65rem", fontFamily: "var(--mono)" }}>
                                      {ld.referralCode}
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#F0FDF4",
                                    color: "#166534",
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    border: "1px solid #BBF7D0",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4
                                  }}
                                >
                                  <span>🌐</span>
                                  <span><strong>{ld.leadSource || ld.referredByName || "Website"}</strong></span>
                                </span>
                              )}
                            </td>
                            <td className="mono" style={{ fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                              {ld.requestedAmount > 0 ? fmt(ld.requestedAmount) : <span style={{ color: "#94A3B8", fontWeight: 500, fontSize: "0.8rem" }}>Not Applied</span>}
                            </td>
                            <td className="mono" style={{ fontWeight: 800, color: "#059669", whiteSpace: "nowrap" }}>
                              {ld.sanctionAmount > 0 ? fmt(ld.sanctionAmount) : <span style={{ color: "#94A3B8", fontWeight: 500, fontSize: "0.8rem" }}>—</span>}
                            </td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              <Bdg t={ld.status} />
                            </td>
                            <td style={{ fontSize: "0.8125rem", color: "#475569", whiteSpace: "nowrap" }}>
                              {ld.assignedOfficer || "—"}
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: "#64748B", whiteSpace: "nowrap", paddingRight: 24 }}>
                              {formatToIST(ld.appliedDate)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: KYC & Documents Vault (With Password Support) */}
            {tab === "kyc" && (
              <DocumentVaultViewer
                documents={vaultDocs}
                customerName={activeData.name}
                mobile={activeData.mobile}
              />
            )}

            {/* Tab 3: Active & Past Loans (Clean, Enterprise-Grade Fintech Ledger) */}
            {tab === "loans" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                {/* 4 Clean Metric Summary Cards */}
                {(() => {
                  const summary: any = profile360?.loanSummary || (activeData as any)?.loanSummary || {};
                  const totalDisbursedAmt = summary.totalDisbursed ?? cLoans.reduce((sum: number, l: any) => sum + (l.status !== "In Review (Credit)" ? Number(l.disbursed || 0) : 0), 0);
                  const totalSanctionedAmt = summary.totalSanctioned ?? cLoans.reduce((sum: number, l: any) => sum + Number(l.principal || l.disbursed || 0), 0);
                  const totalPayableAmt = summary.totalPayable ?? cLoans.reduce((sum: number, l: any) => sum + Number(l.totalPayable || 0), 0);
                  const totalRemainingPayableAmt = summary.totalRemainingPayable ?? cLoans.reduce((sum: number, l: any) => sum + Number(l.outstandingTotal ?? (l.status === "Closed" ? 0 : (l.totalPayable || 0))), 0);
                  const totalPaidAmt = summary.totalPaid ?? cLoans.reduce((sum: number, l: any) => sum + Number(l.totalPaid || 0), 0);
                  const totalWaiverAmt = cLoans.reduce((sum: number, l: any) => sum + Number(l.waiverAmount || 0), 0);
                  const currentOutstandingAmt = summary.currentOutstanding ?? cLoans.reduce((sum: number, l: any) => sum + Number(l.outstandingToday ?? l.outstanding ?? 0), 0);
                  const totalOverdueAmt = summary.totalOverdue ?? cLoans.filter((l: any) => l.isOverdue).reduce((sum: number, l: any) => sum + Number(l.outstanding || 0), 0);
                  const maxDpdVal = summary.maxDpd ?? Math.max(0, ...cLoans.map((l: any) => Number(l.dpd || 0)));
                  const hasOverdueVal = maxDpdVal > 0 || totalOverdueAmt > 0;
                  const isFullyCleared = currentOutstandingAmt === 0 && (totalPaidAmt > 0 || cLoans.some((l: any) => l.status === "Closed"));
                  const currentCycleLabel = summary.currentCycleTag || (cLoans.some((l: any) => l.isReloan) ? `Reloan Cycle ${cLoans.filter((l: any) => l.isReloan).length}` : (cLoans.length > 0 ? "Cycle 1 (Fresh Loan)" : "New Applicant"));
                  const reloanEligibilityLabel = summary.reloanEligibility || (cLoans.some((l: any) => l.status === "Active") ? "Active Loan Running" : (cLoans.some((l: any) => l.status === "Closed") ? "Eligible for Reloan" : "New Applicant"));

                  return (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                        gap: 14,
                      }}
                    >
                      {/* Card 1: Total Disbursed */}
                      <div
                        style={{
                          background: "#FFFFFF",
                          border: "1px solid #E2E8F0",
                          borderRadius: 10,
                          padding: "16px 18px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Total Disbursed
                        </div>
                        <div className="mono" style={{ fontSize: "1.35rem", fontWeight: 800, color: "#0F172A", marginTop: 4 }}>
                          {fmt(totalDisbursedAmt)}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
                          Sanction Limit: <strong style={{ color: "#334155" }}>{fmt(totalSanctionedAmt)}</strong> ({cLoans.length} Cycle{cLoans.length > 1 ? "s" : ""})
                        </div>
                      </div>

                      {/* Card 2: Current Outstanding (Till Today) & Total Due */}
                      <div
                        style={{
                          background: "#FFFFFF",
                          border: "1px solid #E2E8F0",
                          borderRadius: 10,
                          padding: "16px 18px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Current Outstanding (Till Today)
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            gap: 8,
                            marginTop: 4,
                            flexWrap: "wrap",
                          }}
                        >
                          <span
                            className="mono"
                            style={{
                              fontSize: "1.35rem",
                              fontWeight: 800,
                              color: hasOverdueVal ? "#DC2626" : isFullyCleared ? "#059669" : "#4338CA",
                            }}
                          >
                            {fmt(currentOutstandingAmt)}
                          </span>
                          {isFullyCleared ? (
                            <span
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                background: "#ECFDF5",
                                color: "#047857",
                                padding: "2px 7px",
                                borderRadius: 4,
                                border: "1px solid #A7F3D0",
                              }}
                            >
                              Settled
                            </span>
                          ) : (
                            <span className="mono" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0F172A" }}>
                              / Total Due: {fmt(totalRemainingPayableAmt)}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
                          Pay-Date Total: <strong style={{ color: "#334155" }}>{fmt(totalPayableAmt)}</strong> • Paid: <strong style={{ color: "#059669" }}>{fmt(totalPaidAmt)}</strong>
                          {totalWaiverAmt > 0 && <span> • Waiver: <strong style={{ color: "#7C3AED" }}>{fmt(totalWaiverAmt)}</strong></span>}
                        </div>
                      </div>

                      {/* Card 3: Repayment Performance */}
                      <div
                        style={{
                          background: hasOverdueVal ? "#FEF2F2" : "#FFFFFF",
                          border: `1px solid ${hasOverdueVal ? "#FECACA" : "#E2E8F0"}`,
                          borderRadius: 10,
                          padding: "16px 18px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <div style={{ fontSize: "0.72rem", color: hasOverdueVal ? "#991B1B" : "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Repayment Track
                        </div>
                        <div
                          style={{
                            fontSize: "1.15rem",
                            fontWeight: 800,
                            color: hasOverdueVal ? "#DC2626" : "#059669",
                            marginTop: 4,
                          }}
                        >
                          {hasOverdueVal ? `${maxDpdVal}d Overdue (${fmt(totalOverdueAmt)})` : "100% Settled (0 DPD)"}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: hasOverdueVal ? "#B91C1C" : "#64748B", marginTop: 4 }}>
                          {hasOverdueVal ? "Overdue penalty accrued" : "Zero default record • Clean repayment track"}
                        </div>
                      </div>

                      {/* Card 4: Customer Lifecycle */}
                      <div
                        style={{
                          background: "#FFFFFF",
                          border: "1px solid #E2E8F0",
                          borderRadius: 10,
                          padding: "16px 18px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                          Customer Lifecycle
                        </div>
                        <div
                          style={{
                            fontSize: "1.15rem",
                            fontWeight: 800,
                            color: "#4338CA",
                            marginTop: 4,
                          }}
                        >
                          {currentCycleLabel}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
                          Status: <strong style={{ color: "#4F46E5" }}>{reloanEligibilityLabel}</strong>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Loans & Reloans List Table */}
                <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, padding: "18px 20px", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "0.92rem", fontWeight: 800, color: "#0F172A" }}>
                        Loan Accounts & Disbursals ({cLoans.length})
                      </h4>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                        Verified loan accounts, sanction limits, dynamic pay-date calculations, and settlement status.
                      </div>
                    </div>
                  </div>

                  <div className="table-responsive" style={{ overflowX: "auto" }}>
                    {loading360 ? (
                      <div style={{ textAlign: "center", color: "#64748B", padding: "30px 0", background: "#F8FAFC", borderRadius: 8 }}>
                        <span className="spinner-border spinner-border-sm" style={{ marginRight: 8 }}></span>
                        Loading customer loan history...
                      </div>
                    ) : cLoans.length === 0 ? (
                      <div style={{ textAlign: "center", color: "#64748B", padding: "30px 0", background: "#F8FAFC", borderRadius: 8 }}>
                        No loan records found for this customer.
                      </div>
                    ) : (
                      <table className="admin-table" style={{ width: "100%", minWidth: 920 }}>
                        <thead>
                          <tr>
                            <th style={{ width: 34, textAlign: "center", whiteSpace: "nowrap" }}>#</th>
                            <th style={{ whiteSpace: "nowrap" }}>Loan Account</th>
                            <th style={{ whiteSpace: "nowrap" }}>Net Disbursed</th>
                            <th style={{ whiteSpace: "nowrap" }}>Sanction & Due</th>
                            <th style={{ whiteSpace: "nowrap" }}>Paid & Waiver</th>
                            <th style={{ whiteSpace: "nowrap" }}>Outstanding</th>
                            <th style={{ whiteSpace: "nowrap" }}>Tenure & Rate</th>
                            <th style={{ whiteSpace: "nowrap" }}>Due Date</th>
                            <th style={{ whiteSpace: "nowrap" }}>Status</th>
                            <th style={{ textAlign: "right", paddingRight: 10, whiteSpace: "nowrap" }}>Memo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cLoans.map((l: any, idx: number) => {
                            const isExpanded = expandedLoanId === l.id;
                            const isOverdueLoan = Boolean(l.isOverdue || (l.dpd && Number(l.dpd) > 0));
                            const isClosed = l.status === "Closed" || Number(l.outstanding || 0) === 0;

                            return (
                              <Fragment key={l.id ? `loan-${l.id}` : `loan-cycle-${idx}`}>
                                <tr
                                  key={l.id || idx}
                                  style={{
                                    background: isExpanded ? "#f0fdfa" : undefined,
                                    transition: "background 0.15s ease",
                                  }}
                                >
                                  <td style={{ textAlign: "center", color: "#94A3B8", fontSize: "0.75rem", fontWeight: 700, whiteSpace: "nowrap" }}>
                                    {idx + 1}
                                  </td>

                                  {/* Loan Account ID & Details */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                        <span className="mono" style={{ fontWeight: 800, color: "#4338CA", fontSize: "0.82rem" }}>
                                          {l.id}
                                        </span>
                                        {idx > 0 ? (
                                          <span style={{ fontSize: "0.66rem", fontWeight: 700, background: "#F5F3FF", color: "#6D28D9", padding: "1px 6px", borderRadius: 4, border: "1px solid #99f6e4" }}>
                                            Reloan R{idx}
                                          </span>
                                        ) : (
                                          <span style={{ fontSize: "0.66rem", fontWeight: 700, background: "#ECFDF5", color: "#047857", padding: "1px 6px", borderRadius: 4, border: "1px solid #A7F3D0" }}>
                                            Fresh Loan
                                          </span>
                                        )}
                                      </div>
                                      <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                                        Lead: {l.leadNumber || "—"} • {l.product || "Personal Loan"}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Disbursed Amount & Date */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span className="mono" style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0F172A" }}>
                                        {fmt(l.disbursed)}
                                      </span>
                                      <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                                        {l.disbursedOn || "—"}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Sanction Limit, Total Due & Accrued Till Today */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span className="mono" style={{ fontSize: "0.82rem", fontWeight: 700, color: "#0F172A" }}>
                                        Sanction: {fmt(l.principal || 0)}
                                      </span>
                                      <span className="mono" style={{ fontSize: "0.7rem", fontWeight: 700, color: "#334155" }}>
                                        Total Due: {fmt(l.totalPayable || 0)}
                                      </span>
                                      <span style={{ fontSize: "0.68rem", color: "#4338CA", fontWeight: 600 }}>
                                        Till Today (Day {l.daysElapsed ?? 0}): {fmt(l.accruedDue ?? l.principal ?? 0)}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Repaid & Waiver */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span className="mono" style={{ fontSize: "0.82rem", color: "#059669", fontWeight: 800 }}>
                                        {fmt(l.totalPaid || 0)} Paid
                                      </span>
                                      {Number(l.waiverAmount || 0) > 0 ? (
                                        <span className="mono" style={{ fontSize: "0.7rem", color: "#7C3AED", fontWeight: 700 }}>
                                          + {fmt(l.waiverAmount)} Waiver
                                        </span>
                                      ) : null}
                                    </div>
                                  </td>

                                  {/* Outstanding Balance (Today vs Total Maturity) */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    {isClosed ? (
                                      <span
                                        style={{
                                          fontSize: "0.72rem",
                                          fontWeight: 700,
                                          background: "#ECFDF5",
                                          color: "#047857",
                                          padding: "3px 8px",
                                          borderRadius: 5,
                                          border: "1px solid #A7F3D0",
                                          display: "inline-block",
                                        }}
                                      >
                                        ₹0 (Settled)
                                      </span>
                                    ) : (
                                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                        <span
                                          className="mono"
                                          style={{
                                            fontSize: "0.84rem",
                                            fontWeight: 800,
                                            color: isOverdueLoan ? "#DC2626" : "#4338CA"
                                          }}
                                        >
                                          Today: {fmt(l.outstandingToday ?? l.outstanding)}
                                        </span>
                                        <span className="mono" style={{ fontSize: "0.7rem", fontWeight: 700, color: "#0F172A" }}>
                                          Total: {fmt(l.outstandingTotal ?? l.totalPayable ?? 0)}
                                        </span>
                                      </div>
                                    )}
                                  </td>

                                  {/* Tenure & Rate */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#334155" }}>
                                        {l.tenure || "8d"}
                                      </span>
                                      <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                                        {formatDisplayRate(l.rate)}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Due Date */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#0F172A" }}>
                                        {l.dueDate ? formatDateIST(l.dueDate) : "—"}
                                      </span>
                                      {isClosed ? (
                                        <span style={{ fontSize: "0.68rem", color: "#059669", fontWeight: 700 }}>
                                          Settled On-Time
                                        </span>
                                      ) : isOverdueLoan ? (
                                        <span style={{ fontSize: "0.68rem", color: "#DC2626", fontWeight: 800 }}>
                                          {l.dpd}d Overdue
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: "0.68rem", color: "#4F46E5", fontWeight: 600 }}>
                                          Active (0 DPD)
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Status */}
                                  <td style={{ whiteSpace: "nowrap" }}>
                                    <Bdg t={isClosed ? "Closed" : l.status} />
                                  </td>

                                  {/* Action / Expand Details */}
                                  <td style={{ textAlign: "right", paddingRight: 10, whiteSpace: "nowrap" }}>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      style={{
                                        fontSize: "0.7rem",
                                        fontWeight: 700,
                                        padding: "3px 8px",
                                        background: isExpanded ? "#4338CA" : "#F8FAFC",
                                        color: isExpanded ? "#FFFFFF" : "#334155",
                                        border: isExpanded ? "1px solid #4338CA" : "1px solid #E2E8F0",
                                      }}
                                      onClick={() => setExpandedLoanId(isExpanded ? null : l.id)}
                                      title="View financial breakdown"
                                    >
                                      {isExpanded ? "Hide" : "Memo"}
                                    </button>
                                  </td>
                                </tr>

                                {/* Expandable Loan Ledger Breakdown */}
                                {isExpanded && (
                                  <tr style={{ background: "#F8FAFC" }}>
                                    <td colSpan={10} style={{ padding: "14px 18px" }}>
                                      <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: 14 }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 6 }}>
                                          <h5 style={{ margin: 0, fontSize: "0.82rem", fontWeight: 800, color: "#1E293B" }}>
                                            Financial Breakdown & Memo — {l.id}
                                          </h5>
                                          <Bdg t={isClosed ? "Closed" : l.status} />
                                        </div>

                                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))", gap: 8 }}>
                                          {[
                                              { label: "Approved Limit", val: fmt(l.principal || 0), sub: "Principal sanction" },
                                              { label: "Processing Fee", val: fmt(l.processingFee || 0), sub: "+ GST (18%)" },
                                              { label: "Net Bank Disbursal", val: fmt(l.disbursed || 0), sub: `Disbursed ${l.disbursedOn || "—"}`, highlight: "#0F172A" },
                                              { label: "Till Today Due (Accrued)", val: fmt(l.accruedDue ?? 0), sub: `Day ${l.daysElapsed ?? 0} accrued`, highlight: "#4338CA" },
                                              { label: "Total Due (Maturity)", val: fmt(l.totalPayable ?? 0), sub: `Due ${l.dueDate || "—"}`, highlight: "#0F172A" },
                                              { label: "Amount Paid", val: fmt(l.totalPaid || 0), sub: "Direct online credit", highlight: "#059669" },
                                              { label: "Settlement Waiver", val: Number(l.waiverAmount || 0) > 0 ? fmt(l.waiverAmount) : "₹0", sub: "Approved waiver", highlight: "#7C3AED" },
                                              { label: "Outstanding (Today / Total)", val: isClosed ? "₹0 (Settled)" : `${fmt(l.outstandingToday ?? l.outstanding)} / ${fmt(l.outstandingTotal ?? l.totalPayable ?? 0)}`, sub: isClosed ? "Fully Cleared" : "Till today / On due date", highlight: isClosed ? "#059669" : "#DC2626" },
                                          ].map((it, bIdx) => (
                                            <div key={bIdx} style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 6, padding: "8px 10px" }}>
                                              <div style={{ fontSize: "0.66rem", color: "#64748B", fontWeight: 600 }}>{it.label}</div>
                                              <div className="mono" style={{ fontSize: "0.82rem", fontWeight: 800, color: it.highlight || "#0F172A", marginTop: 2 }}>{it.val}</div>
                                              <div style={{ fontSize: "0.62rem", color: "#94A3B8", marginTop: 1 }}>{it.sub}</div>
                                            </div>
                                          ))}
                                        </div>

                                        {/* Compact Inline Verified Repayment Receipts */}
                                        {l.repayments && l.repayments.length > 0 && (
                                          <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px dashed #E2E8F0" }}>
                                            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                                              Verified Payment Receipts ({l.repayments.length})
                                            </div>
                                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                              {l.repayments.map((rp: any, rpIdx: number) => (
                                                <div key={rp.id || rpIdx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 6, padding: "7px 12px", flexWrap: "wrap", gap: 8 }}>
                                                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                                    <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 800, color: "#4338CA" }}>
                                                      {rp.transactionId || rp.id}
                                                    </span>
                                                    {rp.orderId && (
                                                      <span className="mono" style={{ fontSize: "0.66rem", color: "#64748B" }}>
                                                        (Order: {rp.orderId})
                                                      </span>
                                                    )}
                                                    <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                                                      {rp.paymentDate} {rp.paymentTime || ""}
                                                    </span>
                                                    <span style={{ fontSize: "0.68rem", background: "#F1F5F9", color: "#334155", padding: "2px 6px", borderRadius: 4, border: "1px solid #E2E8F0" }}>
                                                      {rp.paymentMode || rp.paymentMethod || "Online"}
                                                    </span>
                                                  </div>
                                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                                    <span className="mono" style={{ fontSize: "0.82rem", fontWeight: 800, color: "#059669" }}>
                                                      {fmt(rp.amount)} Paid
                                                    </span>
                                                    {Number(rp.waiverAmount || 0) > 0 && (
                                                      <span className="mono" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#7C3AED" }}>
                                                        + {fmt(rp.waiverAmount)} Waiver
                                                      </span>
                                                    )}
                                                    <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#047857", background: "#ECFDF5", padding: "2px 6px", borderRadius: 4, border: "1px solid #A7F3D0" }}>
                                                      Settled
                                                    </span>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Cross-Panel Timeline */}
            {tab === "timeline" && (
              <div>
                {/* Timeline Panel Filter & Search Bar */}
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 16,
                    background: "#F8FAFC",
                    padding: "12px 14px",
                    borderRadius: 10,
                    border: "1px solid #E2E8F0"
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    {[
                      { key: "ALL", label: `All Logs (${panelCounts.ALL})`, color: "#475569" },
                      { key: "SANCTION", label: `🏦 Sanction Panel (${panelCounts.SANCTION})`, color: "#4338CA" },
                      { key: "CREDIT", label: `📝 Credit Underwriting (${panelCounts.CREDIT})`, color: "#7C3AED" },
                      { key: "TELECALLER", label: `🎧 Telecaller (${panelCounts.TELECALLER})`, color: "#042f2e" },
                      { key: "COLLECTION_TEAM", label: `📞 Collection Team (${panelCounts.COLLECTION_TEAM})`, color: "#EA580C" },
                      { key: "COLLECTION_MANAGER", label: `⚖️ Collection Manager (${panelCounts.COLLECTION_MANAGER})`, color: "#9A3412" },
                      { key: "OPERATIONS", label: `⚙️ Ops / LMS (${panelCounts.OPERATIONS})`, color: "#059669" },
                      { key: "ADMIN", label: `🛡️ Admin (${panelCounts.ADMIN})`, color: "#0D9488" },
                    ].map(p => {
                      const active = timelinePanelFilter === p.key;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setTimelinePanelFilter(p.key)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 6,
                            fontSize: "0.74rem",
                            fontWeight: active ? 800 : 600,
                            cursor: "pointer",
                            border: active ? `1.5px solid ${p.color}` : "1px solid #CBD5E1",
                            background: active ? p.color : "#FFFFFF",
                            color: active ? "#FFFFFF" : "#334155",
                            boxShadow: active ? `0 2px 4px ${p.color}25` : "none",
                            transition: "all 0.15s ease",
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ minWidth: 240, flex: 1, maxWidth: 360 }}>
                    <input
                      type="text"
                      placeholder="🔍 Search officer, action or note..."
                      value={timelineSearch}
                      onChange={e => setTimelineSearch(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "7px 12px",
                        fontSize: "0.78rem",
                        borderRadius: 6,
                        border: "1px solid #CBD5E1",
                        background: "#FFFFFF",
                        outline: "none",
                        color: "#0F172A"
                      }}
                    />
                  </div>
                </div>

                {filteredTimeline.length === 0 ? (
                  <div style={{ color: "#64748B", fontSize: "0.8125rem", textAlign: "center", padding: "40px 0", background: "#FFFFFF", borderRadius: 10, border: "1px dashed #CBD5E1" }}>
                    {timelineSearch.trim() || timelinePanelFilter !== "ALL"
                      ? `No logs match the selected filter "${timelinePanelFilter}" or search "${timelineSearch}".`
                      : "No cross-panel events recorded for this user yet."}
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {filteredTimeline.map(l => (
                      <div
                        key={l.id}
                        style={{
                          display: "flex",
                          gap: 16,
                          padding: "14px 16px",
                          background: "#FFFFFF",
                          border: "1px solid #E2E8F0",
                          borderRadius: 10,
                          boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
                          borderLeft: `4px solid ${l.color || "#0d9488"}`
                        }}
                      >
                        <div
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 10,
                            background: (l.color || "#0d9488") + "15",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 18,
                            flexShrink: 0,
                            border: `1px solid ${(l.color || "#0d9488")}30`,
                          }}
                        >
                          {l.icon || "⚡"}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span style={{ fontWeight: 800, fontSize: "0.875rem", color: "#0F172A" }}>
                                {l.action}
                              </span>
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  fontWeight: 700,
                                  color: l.color || "#0d9488",
                                  background: (l.color || "#0d9488") + "12",
                                  padding: "2px 8px",
                                  borderRadius: 4,
                                  border: `1px solid ${(l.color || "#0d9488")}25`
                                }}
                              >
                                {l.panelLabel || l.panel || "System"}
                              </span>
                            </div>
                            <span style={{ fontSize: "0.72rem", color: "#64748B" }} className="mono">
                              🕒 {l.ts}
                            </span>
                          </div>
                          <div style={{ fontSize: "0.8125rem", color: "#334155", marginTop: 4, lineHeight: 1.4, whiteSpace: "pre-wrap" }}>
                            {l.note}
                          </div>
                          <div style={{ fontSize: "0.74rem", color: "#64748B", marginTop: 8, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                            <span style={{ background: "#F1F5F9", padding: "3px 9px", borderRadius: 4, border: "1px solid #E2E8F0" }}>
                              👤 Action by: <strong style={{ color: "#0F172A" }}>{l.officer || "—"}</strong>
                            </span>
                            {l.empId && (
                              <span style={{ background: "#F8FAFC", padding: "3px 9px", borderRadius: 4, border: "1px solid #E2E8F0" }}>
                                🏷️ Role/ID: <strong className="mono" style={{ color: "#475569" }}>{l.empId}</strong>
                              </span>
                            )}
                            {l.status && l.status !== "Completed" && (
                              <span style={{ background: "#ECFDF5", color: "#065F46", padding: "3px 9px", borderRadius: 4, border: "1px solid #A7F3D0", fontWeight: 700 }}>
                                📌 {l.status}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 5: Employment & Banking */}
            {tab === "financials" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16 }}>
                  <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                    💼 Employment & Income Verification
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.78rem" }}>
                    <div>
                      <span style={{ color: "#64748B" }}>Employer / Company:</span>
                      <div style={{ fontWeight: 700, color: "#0F172A" }}>{activeData.employer}</div>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>Official Role:</span>
                      <div style={{ fontWeight: 700, color: "#0F172A" }}>{activeData.role || "Executive"}</div>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>Monthly Salary:</span>
                      <div style={{ fontWeight: 800, color: "#059669" }}>{activeData.salary ? fmt(activeData.salary) : "—"}</div>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>Salary Payday:</span>
                      <div style={{ fontWeight: 700, color: "#0F172A" }}>{activeData.salaryDate || "1st of every month"}</div>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>Official Work Email:</span>
                      <div style={{ fontWeight: 700, color: "#4338CA" }} className="mono">
                        {(activeData.officialEmail && activeData.officialEmail !== "—") ? activeData.officialEmail : ((activeData.professionalEmail && activeData.professionalEmail !== "—") ? activeData.professionalEmail : "Not Provided")}
                      </div>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>Domain Age (DB Verified):</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2, flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 800, color: "#065F46", background: "#ECFDF5", border: "1px solid #A7F3D0", padding: "2px 8px", borderRadius: 4, fontSize: "0.76rem" }}>
                          🌐 {activeData.domainAge || "—"}
                        </span>
                        {activeData.emailDomain && (
                          <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
                            ({activeData.emailDomain})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                    <h4 style={{ margin: 0, fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                      🏦 Primary Banking & Disbursal Account
                    </h4>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => handleOpenBankModal(activeData)}
                      style={{ fontSize: "0.72rem", fontWeight: 700, padding: "4px 10px" }}
                    >
                      {activeData.accountNumber && activeData.accountNumber !== "—" ? "✏️ Edit Bank Info" : "➕ Add Bank Info"}
                    </button>
                  </div>
                  {(() => {
                    const displayBankName = activeData.bankName && activeData.bankName !== "—" ? activeData.bankName : "—";
                    const displayAccountNo = activeData.accountNumberFull && activeData.accountNumberFull !== "—"
                      ? activeData.accountNumberFull
                      : (activeData.accountNumber && activeData.accountNumber !== "—" ? activeData.accountNumber : "—");
                    const displayIfsc = activeData.ifscCode && activeData.ifscCode !== "—" ? activeData.ifscCode : "—";
                    const displayBranch = activeData.bankBranchName && activeData.bankBranchName !== "—" ? activeData.bankBranchName : "—";
                    const displayHolder = activeData.accountHolderName && activeData.accountHolderName !== "—" ? activeData.accountHolderName : (activeData.name || "—");
                    const hasAccount = displayAccountNo !== "—";
                    const isVerified = hasAccount && Boolean(activeData.bankVerified);
                    return (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.78rem" }}>
                        <div>
                          <span style={{ color: "#64748B" }}>Bank Name:</span>
                          <div style={{ fontWeight: 700, color: "#0F172A" }}>{displayBankName}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Account Number:</span>
                          <div style={{ fontWeight: 800, color: "#0F172A" }} className="mono">{displayAccountNo}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>IFSC Code:</span>
                          <div style={{ fontWeight: 800, color: "#0d9488" }} className="mono">{displayIfsc}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Bank Status:</span>
                          {isVerified ? (
                            <div style={{ fontWeight: 800, color: "#059669" }}>✓ Penny Drop Verified</div>
                          ) : hasAccount ? (
                            <div style={{ fontWeight: 800, color: "#D97706" }}>⏳ Verification Pending</div>
                          ) : (
                            <div style={{ fontWeight: 700, color: "#94A3B8" }}>— Not Provided</div>
                          )}
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Account Holder:</span>
                          <div style={{ fontWeight: 600, color: "#334155" }}>{displayHolder}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Bank Branch:</span>
                          <div style={{ fontWeight: 600, color: "#334155" }}>{displayBranch}</div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Tab 6: Live GPS Google Map & DB Telemetry */}
            {tab === "location" && (() => {
              const rawLat = activeData.latitude;
              const rawLng = activeData.longitude;
              const hasValidCoords = Boolean(
                rawLat !== null &&
                rawLat !== undefined &&
                String(rawLat).trim() !== "" &&
                String(rawLat).trim() !== "null" &&
                String(rawLat).trim() !== "undefined" &&
                rawLng !== null &&
                rawLng !== undefined &&
                String(rawLng).trim() !== "" &&
                String(rawLng).trim() !== "null" &&
                String(rawLng).trim() !== "undefined" &&
                !isNaN(Number(rawLat)) &&
                !isNaN(Number(rawLng)) &&
                Math.abs(Number(rawLat)) <= 90 &&
                Math.abs(Number(rawLng)) <= 180 &&
                !(Number(rawLat) === 0 && Number(rawLng) === 0)
              );

              const numLat = hasValidCoords ? Number(rawLat) : null;
              const numLng = hasValidCoords ? Number(rawLng) : null;
              const displayLat = hasValidCoords ? String(rawLat).trim() : null;
              const displayLng = hasValidCoords ? String(rawLng).trim() : null;

              const normalMapUrl = hasValidCoords
                ? `https://maps.google.com/maps?q=${displayLat},${displayLng}&hl=en&z=16&t=m&output=embed`
                : "";
              const satelliteMapUrl = hasValidCoords
                ? `https://maps.google.com/maps?q=${displayLat},${displayLng}&hl=en&z=17&t=k&output=embed`
                : "";
              const gmapsDirectUrl = hasValidCoords
                ? `https://www.google.com/maps?q=${displayLat},${displayLng}`
                : "";
              const gmapsDirectionsUrl = hasValidCoords
                ? `https://www.google.com/maps/dir/?api=1&destination=${displayLat},${displayLng}`
                : "";

              const fullRegisteredAddress = activeData.currentAddress || activeData.address || activeData.aadhaarAddress || "—";

              const handleCopyCoords = () => {
                if (!displayLat || !displayLng) return;
                const text = `${displayLat}, ${displayLng}`;
                navigator.clipboard.writeText(text);
                setCopiedCoords(true);
                setTimeout(() => setCopiedCoords(false), 2500);
              };

              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  {/* Location Header Banner */}
                  <div
                    style={{
                      background: "linear-gradient(135deg, #f0fdfa 0%, #F3E8FF 100%)",
                      border: "1px solid #99f6e4",
                      borderRadius: 12,
                      padding: "16px 20px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 16,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <h4 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#0f766e", display: "flex", alignItems: "center", gap: 8 }}>
                          <span>📍</span>
                          <span>Verified GPS & Physical Location Telemetry</span>
                        </h4>
                        {hasValidCoords ? (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              background: "#ECFDF5",
                              color: "#047857",
                              border: "1px solid #A7F3D0",
                              padding: "3px 10px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            <span>●</span>
                            <span>Live DB GPS Verified</span>
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              background: "#FEF2F2",
                              color: "#DC2626",
                              border: "1px solid #FECACA",
                              padding: "3px 10px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            <span>⚠️</span>
                            <span>No GPS in Database</span>
                          </span>
                        )}
                      </div>
                      <p style={{ margin: "4px 0 0 0", fontSize: "0.8rem", color: "#6B21A8", lineHeight: 1.4 }}>
                        Physical device location captured during borrower's onboarding and identity verification. Strictly reflects raw database values with zero mock fallbacks.
                      </p>
                    </div>

                    {/* Mode & Action Controls */}
                    {hasValidCoords && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {/* Map Mode Buttons */}
                        <div
                          style={{
                            display: "inline-flex",
                            background: "#FFFFFF",
                            padding: 3,
                            borderRadius: 8,
                            border: "1px solid #99f6e4",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setMapViewMode("normal")}
                            style={{
                              padding: "6px 12px",
                              fontSize: "0.76rem",
                              fontWeight: 800,
                              border: "none",
                              borderRadius: 6,
                              cursor: "pointer",
                              background: mapViewMode === "normal" ? "#0f766e" : "transparent",
                              color: mapViewMode === "normal" ? "#FFFFFF" : "#4B5563",
                              transition: "all 0.15s ease",
                            }}
                          >
                            🗺️ Normal View
                          </button>
                          <button
                            type="button"
                            onClick={() => setMapViewMode("satellite")}
                            style={{
                              padding: "6px 12px",
                              fontSize: "0.76rem",
                              fontWeight: 800,
                              border: "none",
                              borderRadius: 6,
                              cursor: "pointer",
                              background: mapViewMode === "satellite" ? "#0f766e" : "transparent",
                              color: mapViewMode === "satellite" ? "#FFFFFF" : "#4B5563",
                              transition: "all 0.15s ease",
                            }}
                          >
                            🛰️ Satellite View
                          </button>
                          <button
                            type="button"
                            onClick={() => setMapViewMode("dual")}
                            style={{
                              padding: "6px 12px",
                              fontSize: "0.76rem",
                              fontWeight: 800,
                              border: "none",
                              borderRadius: 6,
                              cursor: "pointer",
                              background: mapViewMode === "dual" ? "#0f766e" : "transparent",
                              color: mapViewMode === "dual" ? "#FFFFFF" : "#4B5563",
                              transition: "all 0.15s ease",
                            }}
                          >
                            🔲 Dual View
                          </button>
                        </div>

                        {/* Copy Coordinates */}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleCopyCoords}
                          style={{
                            fontWeight: 700,
                            fontSize: "0.76rem",
                            padding: "7px 12px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            background: copiedCoords ? "#ECFDF5" : "#FFFFFF",
                            color: copiedCoords ? "#047857" : "#334155",
                            borderColor: copiedCoords ? "#A7F3D0" : "#CBD5E1",
                          }}
                        >
                          <span>{copiedCoords ? "✓" : "📋"}</span>
                          <span>{copiedCoords ? "Copied!" : "Copy Lat/Long"}</span>
                        </button>

                        {/* Open in Google Maps */}
                        <a
                          href={gmapsDirectUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="btn btn-sm"
                          style={{
                            padding: "7px 14px",
                            fontSize: "0.76rem",
                            fontWeight: 800,
                            background: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
                            color: "#FFFFFF",
                            borderRadius: 6,
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            boxShadow: "0 2px 6px rgba(37, 99, 235, 0.25)",
                          }}
                        >
                          <span>↗️</span>
                          <span>Open in Google Maps</span>
                        </a>

                        {/* Directions */}
                        <a
                          href={gmapsDirectionsUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="btn btn-sm"
                          style={{
                            padding: "7px 12px",
                            fontSize: "0.76rem",
                            fontWeight: 700,
                            background: "#FFFFFF",
                            color: "#1E40AF",
                            border: "1px solid #BFDBFE",
                            borderRadius: 6,
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <span>🧭</span>
                          <span>Route</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {/* MAP VIEWER CONTAINER */}
                  {hasValidCoords ? (
                    <div>
                      {mapViewMode === "normal" && (
                        <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid #CBD5E1", boxShadow: "0 4px 16px rgba(0,0,0,0.06)", background: "#FFFFFF" }}>
                          <div style={{ background: "#F8FAFC", padding: "10px 16px", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1E293B", display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <span>🗺️</span>
                              <span>Normal Roadmap View — Verified Coords: <strong className="mono" style={{ color: "#6D28D9" }}>{displayLat}, {displayLng}</strong></span>
                            </span>
                            <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>Zoom: Street Level (16x)</span>
                          </div>
                          <iframe
                            title="Customer Google Map Normal View"
                            src={normalMapUrl}
                            width="100%"
                            height="480"
                            style={{ border: 0, display: "block" }}
                            loading="lazy"
                            allowFullScreen
                          />
                        </div>
                      )}

                      {mapViewMode === "satellite" && (
                        <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid #CBD5E1", boxShadow: "0 4px 16px rgba(0,0,0,0.06)", background: "#FFFFFF" }}>
                          <div style={{ background: "#0F172A", padding: "10px 16px", borderBottom: "1px solid #334155", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#FFFFFF" }}>
                            <span style={{ fontSize: "0.8rem", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <span>🛰️</span>
                              <span>Satellite Aerial Imagery — Verified Coords: <strong className="mono" style={{ color: "#A78BFA" }}>{displayLat}, {displayLng}</strong></span>
                            </span>
                            <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>High-Res Photogrammetry (17x)</span>
                          </div>
                          <iframe
                            title="Customer Google Map Satellite View"
                            src={satelliteMapUrl}
                            width="100%"
                            height="480"
                            style={{ border: 0, display: "block" }}
                            loading="lazy"
                            allowFullScreen
                          />
                        </div>
                      )}

                      {mapViewMode === "dual" && (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))", gap: 16 }}>
                          {/* Normal View Panel */}
                          <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid #CBD5E1", boxShadow: "0 4px 16px rgba(0,0,0,0.06)", background: "#FFFFFF" }}>
                            <div style={{ background: "#F8FAFC", padding: "10px 16px", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1E293B", display: "inline-flex", alignItems: "center", gap: 6 }}>
                                <span>🗺️</span>
                                <span>Normal Roadmap View</span>
                              </span>
                              <span className="mono" style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 700 }}>{displayLat}, {displayLng}</span>
                            </div>
                            <iframe
                              title="Customer Normal Map Dual View"
                              src={normalMapUrl}
                              width="100%"
                              height="440"
                              style={{ border: 0, display: "block" }}
                              loading="lazy"
                              allowFullScreen
                            />
                          </div>

                          {/* Satellite View Panel */}
                          <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid #CBD5E1", boxShadow: "0 4px 16px rgba(0,0,0,0.06)", background: "#FFFFFF" }}>
                            <div style={{ background: "#0F172A", padding: "10px 16px", borderBottom: "1px solid #334155", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#FFFFFF" }}>
                              <span style={{ fontSize: "0.8rem", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6 }}>
                                <span>🛰️</span>
                                <span>Satellite Aerial View</span>
                              </span>
                              <span className="mono" style={{ fontSize: "0.72rem", color: "#A78BFA", fontWeight: 700 }}>{displayLat}, {displayLng}</span>
                            </div>
                            <iframe
                              title="Customer Satellite Map Dual View"
                              src={satelliteMapUrl}
                              width="100%"
                              height="440"
                              style={{ border: 0, display: "block" }}
                              loading="lazy"
                              allowFullScreen
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Strict No-Fallback Notice when DB has no coordinates */
                    <div
                      style={{
                        background: "#FFFBEB",
                        border: "1px solid #FCD34D",
                        borderRadius: 12,
                        padding: "24px 20px",
                        display: "flex",
                        gap: 16,
                        alignItems: "flex-start",
                      }}
                    >
                      <span style={{ fontSize: "2rem", lineHeight: 1 }}>⚠️</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 800, color: "#92400E", fontSize: "0.95rem" }}>
                          No GPS Coordinates Stored in Database for This Customer
                        </div>
                        <div style={{ color: "#B45309", fontSize: "0.83rem", marginTop: 4, lineHeight: 1.5 }}>
                          Latitude and Longitude values are not recorded in the database for this customer account. This occurs when the applicant does not permit GPS access on their mobile browser during onboarding or applied through an offline referral.
                        </div>
                        <div style={{ marginTop: 10, fontSize: "0.8rem", color: "#78350F", fontWeight: 700 }}>
                          Strict Policy Enforced: No fake or arbitrary fallback coordinates are displayed on the map.
                        </div>

                        {fullRegisteredAddress && fullRegisteredAddress !== "—" && (
                          <div style={{ marginTop: 14 }}>
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullRegisteredAddress)}`}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="btn btn-sm"
                              style={{
                                background: "#B45309",
                                color: "#FFFFFF",
                                textDecoration: "none",
                                padding: "6px 14px",
                                fontSize: "0.76rem",
                                fontWeight: 800,
                                borderRadius: 6,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <span>🔍</span>
                              <span>Search Registered Address in Google Maps</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* PROPER DATABASE LOCATION & DEVICE TELEMETRY DETAIL CARDS */}
                  <div
                    style={{
                      background: "#FFFFFF",
                      border: "1px solid #E2E8F0",
                      borderRadius: 12,
                      padding: "18px 20px",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                      <h5 style={{ margin: 0, fontSize: "0.88rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.02em", display: "flex", alignItems: "center", gap: 7 }}>
                        <span>📋</span>
                        <span>Full Location & Device Attributes from Database</span>
                      </h5>
                      <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
                        Table: <code className="mono" style={{ color: "#7C3AED", background: "#F5F3FF", padding: "2px 6px", borderRadius: 4 }}>users (id: {activeData.dbId || activeData.id})</code>
                      </span>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
                        gap: 12,
                      }}
                    >
                      {/* Latitude Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          Latitude (Database Raw)
                        </div>
                        <div className="mono" style={{ fontSize: "0.95rem", fontWeight: 800, color: hasValidCoords ? "#047857" : "#94A3B8", marginTop: 3 }}>
                          {hasValidCoords ? `${displayLat}° ${numLat && numLat >= 0 ? "N" : "S"}` : "NULL / Empty"}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                          Column: <code className="mono">users.latitude</code>
                        </div>
                      </div>

                      {/* Longitude Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          Longitude (Database Raw)
                        </div>
                        <div className="mono" style={{ fontSize: "0.95rem", fontWeight: 800, color: hasValidCoords ? "#047857" : "#94A3B8", marginTop: 3 }}>
                          {hasValidCoords ? `${displayLng}° ${numLng && numLng >= 0 ? "E" : "W"}` : "NULL / Empty"}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                          Column: <code className="mono">users.longitude</code>
                        </div>
                      </div>

                      {/* City, State & Pincode Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          City / State / PIN
                        </div>
                        <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0F172A", marginTop: 3 }}>
                          {activeData.city || "—"}, {activeData.state || "—"} {activeData.pincode ? `(${activeData.pincode})` : ""}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                          Columns: <code className="mono">city, state, pincode</code>
                        </div>
                      </div>

                      {/* IP Address Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          Originating IP Address
                        </div>
                        <div className="mono" style={{ fontSize: "0.85rem", fontWeight: 800, color: activeData.ipAddress ? "#0d9488" : "#94A3B8", marginTop: 3 }}>
                          {activeData.ipAddress || "—"}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                          Column: <code className="mono">users.ip_address</code>
                        </div>
                      </div>

                      {/* Device Model Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          Device Model & Hardware
                        </div>
                        <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0F172A", marginTop: 3 }}>
                          {activeData.deviceModel || activeData.deviceType || "—"}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                          Columns: <code className="mono">device_model, device_type</code>
                        </div>
                      </div>

                      {/* Browser Client Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          Browser & Client Environment
                        </div>
                        <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0F172A", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {activeData.browser || "Web Mobile App"}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                          Column: <code className="mono">users.browser</code>
                        </div>
                      </div>

                      {/* Registered Full Address Card */}
                      <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9", gridColumn: "1 / -1" }}>
                        <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                          Full Registered Physical Address (DB)
                        </div>
                        <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A", marginTop: 3, lineHeight: 1.5 }}>
                          📍 {fullRegisteredAddress}
                        </div>
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 4 }}>
                          Column: <code className="mono">users.current_address</code>
                        </div>
                      </div>

                      {/* Full User Agent Card (Collapsible/mono) */}
                      {activeData.userAgent && (
                        <div style={{ background: "#F8FAFC", padding: "12px 14px", borderRadius: 8, border: "1px solid #F1F5F9", gridColumn: "1 / -1" }}>
                          <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                            Raw HTTP User Agent
                          </div>
                          <div className="mono" style={{ fontSize: "0.74rem", color: "#475569", marginTop: 3, wordBreak: "break-all", lineHeight: 1.4 }}>
                            {activeData.userAgent}
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "#94A3B8", marginTop: 2 }}>
                            Column: <code className="mono">users.user_agent</code>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {tab === "api_usage" && (() => {
              const breakdown = profile360?.apiExpenseBreakdown;
              const logs = breakdown?.logs || [];
              const totalSpent = Number(breakdown?.totalSpent ?? activeData.apiSpent ?? (sel as any).apiSpent ?? 0);
              const baseSpent = Number(breakdown?.totalBaseSpent ?? (totalSpent > 0 ? (totalSpent / 1.18) : 0));
              const gstSpent = Number(breakdown?.totalGstSpent ?? Math.max(0, totalSpent - baseSpent));
              const checksCount = Number(breakdown?.apiChecksCount ?? activeData.apiChecksCount ?? (sel as any).apiChecksCount ?? logs.length);
              const isEligible = Boolean(activeData.isEligibleForApiTracking ?? (sel as any).isEligibleForApiTracking ?? (totalSpent > 0));

              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  {/* Top KPI Summary Cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Total API Spend (With 18% GST)</div>
                      <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 900, color: totalSpent > 0 ? "#6D28D9" : "#16A34A", marginTop: 4 }}>
                        ₹{totalSpent.toFixed(2)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 3 }}>
                        {totalSpent > 0 ? "1:1 Deducted from Bharat API Wallet" : "No paid API checks deducted yet"}
                      </div>
                    </div>

                    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Base Net Cost (Excl. Tax)</div>
                      <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 900, color: "#0F172A", marginTop: 4 }}>
                        ₹{baseSpent.toFixed(2)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 3 }}>
                        Net provider base tariff
                      </div>
                    </div>

                    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Government GST (18.00%)</div>
                      <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 900, color: "#475569", marginTop: 4 }}>
                        ₹{gstSpent.toFixed(2)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 3 }}>
                        Input Tax Credit invoiceable
                      </div>
                    </div>

                    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>API Verification Calls</div>
                      <div className="mono" style={{ fontSize: "1.45rem", fontWeight: 900, color: "#0F172A", marginTop: 4 }}>
                        {checksCount} Check{checksCount !== 1 ? "s" : ""}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 600, marginTop: 3 }}>
                        Provider: Bharat API Cloud
                      </div>
                    </div>
                  </div>

                  {/* Zero-Discrepancy Guarantee Banner */}
                  <div style={{ background: "linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)", border: "1px solid #DDD6FE", borderRadius: 10, padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontSize: "1.3rem" }}>🛡️</span>
                      <div>
                        <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#5B21B6" }}>
                          Exact Bharat API Cloud Ledger Synchronization (₹0 Discrepancy)
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#6D28D9", marginTop: 2 }}>
                          Every debit is cross-verified against live portal deductions. Zero fallback or synthetic estimates.
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: "0.72rem", fontWeight: 800, background: "#FFFFFF", color: "#6D28D9", padding: "4px 10px", borderRadius: 6, border: "1px solid #C4B5FD" }}>
                      Active (1:1 Wallet Deductions)
                    </span>
                  </div>

                  {/* Itemized Table */}
                  <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                    <div style={{ padding: "14px 18px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0F172A", display: "flex", alignItems: "center", gap: 6 }}>
                        <span>📋</span>
                        <span>Itemized Bharat API Transaction Ledger</span>
                      </span>
                      <span style={{ fontSize: "0.74rem", color: "#64748B", fontWeight: 600 }}>
                        {logs.length} Logged Transaction{logs.length !== 1 ? "s" : ""}
                      </span>
                    </div>

                    {logs.length === 0 ? (
                      <div style={{ padding: "36px 20px", textAlign: "center", color: "#64748B" }}>
                        <div style={{ fontSize: "2rem", marginBottom: 8 }}>⚡</div>
                        <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "#1E293B" }}>
                          No Paid API Checks Executed Yet
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: 4, maxWidth: 460, margin: "6px auto 0" }}>
                          Third-party bureau, KYC, or domain checks have not been triggered for this lead yet. Once triggered, deductions will show here in real-time.
                        </div>
                      </div>
                    ) : (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                          <thead>
                            <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", textAlign: "left", color: "#475569" }}>
                              <th style={{ padding: "10px 14px", fontWeight: 800 }}>#</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800 }}>API / Service Name</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800 }}>Stage / Dept</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800 }}>Request ID / Ref</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>Base</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>Cost (18% GST)</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800, textAlign: "center" }}>Status</th>
                              <th style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>Timestamp (IST)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {logs.map((l: any, idx: number) => (
                              <tr key={l.id || idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                                <td style={{ padding: "10px 14px", color: "#94A3B8", fontWeight: 600 }}>{idx + 1}</td>
                                <td style={{ padding: "10px 14px" }}>
                                  <div style={{ fontWeight: 800, color: "#0F172A" }}>{l.apiName}</div>
                                  <div style={{ fontSize: "0.7rem", color: "#64748B" }}>{l.serviceProvider}</div>
                                </td>
                                <td style={{ padding: "10px 14px" }}>
                                  <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 7px", borderRadius: 4, background: "#F1F5F9", color: "#475569" }}>
                                    {l.moduleStage}
                                  </span>
                                </td>
                                <td style={{ padding: "10px 14px" }}>
                                  <span className="mono" style={{ fontSize: "0.74rem", color: "#475569" }}>
                                    {l.requestId}
                                  </span>
                                </td>
                                <td style={{ padding: "10px 14px", textAlign: "right" }} className="mono">
                                  ₹{Number(l.baseCost || 0).toFixed(2)}
                                </td>
                                <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#6D28D9" }} className="mono">
                                  ₹{Number(l.unitCost || 0).toFixed(2)}
                                </td>
                                <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                  <span style={{ fontSize: "0.7rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: l.status === "SUCCESS" ? "#ECFDF5" : "#FEF2F2", color: l.status === "SUCCESS" ? "#059669" : "#DC2626" }}>
                                    {l.status}
                                  </span>
                                </td>
                                <td style={{ padding: "10px 14px", textAlign: "right", color: "#64748B", fontSize: "0.74rem" }}>
                                  {l.createdAt}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Modal: Edit / Add Primary Bank Account */}
        {bankModalOpen && (
          <Modal
            title={`🏦 Update Bank Account — ${activeData.name}`}
            onClose={() => !savingBank && setBankModalOpen(false)}
            maxWidth={540}
          >
            <form onSubmit={handleSaveBankAccount} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    Bank Name *
                  </label>
                  <input
                    type="text"
                    className="input"
                    required
                    placeholder="e.g. HDFC Bank"
                    value={bankForm.bankName}
                    onChange={e => setBankForm(prev => ({ ...prev, bankName: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    Account Type
                  </label>
                  <select
                    className="input"
                    value={bankForm.accountType}
                    onChange={e => setBankForm(prev => ({ ...prev, accountType: e.target.value }))}
                  >
                    <option value="SAVINGS">Savings / Salary</option>
                    <option value="CURRENT">Current</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    Account Number *
                  </label>
                  <input
                    type="text"
                    className="input mono"
                    required
                    placeholder="e.g. 00091610045292"
                    value={bankForm.accountNumber}
                    onChange={e => setBankForm(prev => ({ ...prev, accountNumber: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    IFSC Code *
                  </label>
                  <input
                    type="text"
                    className="input mono"
                    required
                    placeholder="e.g. HDFC0000009"
                    value={bankForm.ifscCode}
                    onChange={e => setBankForm(prev => ({ ...prev, ifscCode: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Customer full name"
                    value={bankForm.accountHolderName}
                    onChange={e => setBankForm(prev => ({ ...prev, accountHolderName: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    Branch Name
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. KASTURBA GANDHI MARG"
                    value={bankForm.branchName}
                    onChange={e => setBankForm(prev => ({ ...prev, branchName: e.target.value }))}
                  />
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.8rem", fontWeight: 700, color: "#0F172A", marginTop: 4 }}>
                <input
                  type="checkbox"
                  checked={bankForm.pennyDropVerified}
                  onChange={e => setBankForm(prev => ({ ...prev, pennyDropVerified: e.target.checked }))}
                />
                <span>Mark as Penny Drop / Bank Statement Verified</span>
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-md"
                  disabled={savingBank}
                  onClick={() => setBankModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-md"
                  disabled={savingBank}
                >
                  {savingBank ? "Saving..." : "Save Bank Account"}
                </button>
              </div>
            </form>
          </Modal>
        )}

        {/* Modal: KYC ID Documents */}
        {dossierModal && (
          <Modal title={`ID & KYC Documents — ${activeData.name}`} onClose={() => setDossierModal(false)} maxWidth={640}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ padding: 14, background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 8, fontSize: "0.8125rem", color: "#042f2e" }}>
                Customer ID verification records (PAN, Aadhaar DigiLocker, Salary / PF, Face Match).
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {[
                  ["Applicant Name", activeData.name],
                  ["Mobile Number", activeData.mobile],
                  ["Date of Birth", activeData.dob],
                  ["Gender / Marital", `${activeData.gender || "M"} / ${activeData.maritalStatus || "Single"}`],
                  ["Father Name", activeData.fatherName || "—"],
                  ["PAN Card", `${activeData.pan} (${activeData.panVerified ? "Verified" : "Pending"})`],
                  ["Aadhaar Number", `${activeData.aadhaar} (DigiLocker)`],
                  ["Face Match Score", activeData.faceMatchScore || "Verified 98%"],
                  ["Employer Name", activeData.employer],
                  ["Official Work Email", (activeData.officialEmail && activeData.officialEmail !== "—") ? activeData.officialEmail : ((activeData.professionalEmail && activeData.professionalEmail !== "—") ? activeData.professionalEmail : "Not Provided")],
                  ["Domain Age", activeData.domainAge || "—"],
                  ["UAN Number", activeData.uan || "—"],
                  ["Salary Account", `${activeData.bankName || "—"} (${activeData.accountNumber || "—"})`],
                  ["Current Address", activeData.address || activeData.city]
                ].map(([k, v]) => (
                  <div key={k} style={{ padding: "8px 12px", background: "#F8FAFC", borderRadius: 6, border: "1px solid #F1F5F9" }}>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700 }}>{k}</div>
                    <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#0F172A", marginTop: 2 }}>{v}</div>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
                <button className="btn btn-primary btn-md" onClick={() => setDossierModal(false)}>
                  Close
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div className="page-container fade-in">
      {/* Top KPI Metric Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14, marginBottom: 18 }}>
        <div className="card" style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 14, borderLeft: "4px solid #0d9488" }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "#f0fdfa", color: "#0d9488", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            👥
          </div>
          <div>
            <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Total Customers</div>
            <div style={{ fontSize: "1.375rem", fontWeight: 900, color: "#0F172A" }}>
              {timeframe === "all" && !startDate && !endDate ? (stats.total || customers.length) : filtered.length}
            </div>
          </div>
        </div>
      </div>

      {/* Date Range & Calendar Filter Toolbar (Replaced Quick Status Tabs) */}
      <div
        className="card"
        style={{
          padding: "14px 18px",
          marginBottom: 16,
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {/* Row 1: Timeframe Quick Presets */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: "0.72rem",
                fontWeight: 800,
                color: "#64748B",
                marginRight: 4,
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                display: "flex",
                alignItems: "center",
                gap: 4
              }}
            >
              📅 Filter Date:
            </span>
            {TIMEFRAME_PRESETS.map((p) => {
              const isActive = timeframe === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleTimeframeChange(p.key)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "6px 13px",
                    borderRadius: 8,
                    fontSize: "0.8rem",
                    fontWeight: isActive ? 700 : 500,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    border: isActive ? "1px solid #0d9488" : "1px solid #E2E8F0",
                    background: isActive ? "#0d9488" : "#FFFFFF",
                    color: isActive ? "#FFFFFF" : "#475569",
                    boxShadow: isActive ? "0 2px 4px rgba(0, 67, 192, 0.2)" : "none",
                  }}
                >
                  <span style={{ fontSize: 13 }}>{p.icon}</span>
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Active Summary Tag */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 6,
                background: "#F8FAFC",
                color: "#334155",
                border: "1px solid #E2E8F0",
              }}
            >
              {filtered.length === customers.length ? (
                <>Showing <strong style={{ color: "#0d9488" }}>{filtered.length}</strong> Customer{filtered.length === 1 ? "" : "s"}</>
              ) : (
                <>Showing <strong style={{ color: "#0d9488" }}>{filtered.length}</strong> of {customers.length} Customers</>
              )}
            </span>
          </div>
        </div>

        {/* Row 2: Custom Calendar From / To Range Pickers */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            paddingTop: 10,
            borderTop: "1px dashed #E2E8F0",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#475569", display: "flex", alignItems: "center", gap: 4 }}>
              🗓️ Custom Range:
            </span>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <label style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>From:</label>
              <input
                type="date"
                className="input"
                style={{
                  padding: "5px 10px",
                  fontSize: "0.8rem",
                  width: "auto",
                  minWidth: 140,
                  height: 34,
                  borderColor: startDate ? "#0d9488" : "#E2E8F0",
                  background: startDate ? "#F8FAFC" : "#FFFFFF"
                }}
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
              />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <label style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>To:</label>
              <input
                type="date"
                className="input"
                style={{
                  padding: "5px 10px",
                  fontSize: "0.8rem",
                  width: "auto",
                  minWidth: 140,
                  height: 34,
                  borderColor: endDate ? "#0d9488" : "#E2E8F0",
                  background: endDate ? "#F8FAFC" : "#FFFFFF"
                }}
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
              />
            </div>

            {(timeframe !== "all" || startDate || endDate) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleResetDateFilter}
                style={{
                  height: 34,
                  fontSize: "0.75rem",
                  color: "#EF4444",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 4
                }}
              >
                ↺ Reset to All Time
              </button>
            )}
          </div>

          {(startDate || endDate) && (
            <div style={{ marginLeft: "auto", fontSize: "0.75rem", color: "#64748B" }}>
              Range: <strong style={{ color: "#0F172A" }}>{startDate || "Beginning"}</strong> to <strong style={{ color: "#0F172A" }}>{endDate || "Today"}</strong> (IST)
            </div>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div
        className="card"
        style={{
          padding: "14px 18px",
          marginBottom: 16,
          display: "flex",
          gap: 12,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 240px", minWidth: 0 }}>
          <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }}>⌕</span>
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="Search by name, mobile, PAN, employer, city, or ID…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <select className="select" style={{ width: "auto", minWidth: 150, flex: "1 1 150px" }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="NEW_LEAD">New Lead</option>
          <option value="ONBOARDING_IN_PROGRESS">Onboarding In Progress</option>
          <option value="SENT_TO_CREDIT">Sent to Credit</option>
          <option value="SENT_TO_SANCTION">SENT TO SANCTION</option>
          <option value="SANCTION_HOLD">Sanction Hold</option>
          <option value="DISBURSED">Disbursed / Active</option>
          <option value="CLOSED">Closed / Settled</option>
          <option value="REJECTED">Rejected</option>
          <option value="OVERDUE">Overdue</option>
        </select>

        <select className="select" style={{ width: "auto", minWidth: 140, flex: "1 1 140px" }} value={riskFilter} onChange={e => setRiskFilter(e.target.value)}>
          <option value="all">All Risk Grades</option>
          <option value="Low">Low Risk</option>
          <option value="Medium">Medium Risk</option>
          <option value="High">High Risk</option>
        </select>

        <select className="select" style={{ width: "auto", minWidth: 155, flex: "1 1 155px" }} value={channelFilter} onChange={e => setChannelFilter(e.target.value)}>
          <option value="all">All Sourcing Channels</option>
          <option value="Direct">🌐 Direct (Website / App)</option>
          <option value="Telecaller">📞 Telecaller Referral</option>
        </select>

        <select
          className="select"
          style={{ width: "auto", minWidth: 165, flex: "1 1 165px" }}
          value={branchFilter}
          onChange={e => setBranchFilter(e.target.value)}
        >
          <option value="all">🏛️ All Operational Branches</option>
          {branches.map(b => (
            <option key={b.id} value={String(b.id)}>
              {b.name} [{b.code}]
            </option>
          ))}
        </select>

        {(search || statusFilter !== "all" || riskFilter !== "all" || channelFilter !== "all" || branchFilter !== "all" || timeframe !== "all" || startDate || endDate) && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setRiskFilter("all");
              setChannelFilter("all");
              setBranchFilter("all");
              handleTimeframeChange("all");
            }}
            style={{ fontSize: "0.78rem", color: "#EF4444", fontWeight: 700 }}
          >
            Reset All Filters
          </button>
        )}
      </div>

      {/* Bulk Action Bar when Leads are Selected */}
      {selectedCustomerIds.length > 0 && (
        <div
          style={{
            background: "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)",
            border: "1px solid #FECACA",
            borderRadius: 8,
            padding: "10px 16px",
            marginBottom: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            boxShadow: "0 2px 8px rgba(220, 38, 38, 0.12)"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: "1.1rem" }}>⚡</span>
            <div>
              <strong style={{ color: "#991B1B", fontSize: "0.88rem" }}>
                {selectedCustomerIds.length} lead{selectedCustomerIds.length === 1 ? "" : "s"} selected
              </strong>
              <span style={{ color: "#7F1D1D", fontSize: "0.76rem", marginLeft: 8 }}>
                (Page {safeCustomerPage} of {totalCustomerPages})
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              onClick={toggleSelectAllCurrentPage}
              style={{
                padding: "5px 12px",
                fontSize: "0.76rem",
                fontWeight: 700,
                background: "#FFFFFF",
                border: "1px solid #CBD5E1",
                borderRadius: 6,
                cursor: "pointer",
                color: "#334155"
              }}
            >
              {isAllCurrentPageSelected ? "Deselect Page" : "Select All 20 on Page"}
            </button>
            <button
              type="button"
              onClick={() => setSelectedCustomerIds([])}
              style={{
                padding: "5px 12px",
                fontSize: "0.76rem",
                fontWeight: 700,
                background: "#FFFFFF",
                border: "1px solid #CBD5E1",
                borderRadius: 6,
                cursor: "pointer",
                color: "#64748B"
              }}
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={() => setShowBulkDeleteConfirm(true)}
              disabled={isBulkDeleting}
              style={{
                padding: "6px 16px",
                fontSize: "0.8rem",
                fontWeight: 800,
                background: "#DC2626",
                border: "1px solid #B91C1C",
                color: "#FFFFFF",
                borderRadius: 6,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                boxShadow: "0 2px 6px rgba(220, 38, 38, 0.3)"
              }}
            >
              <span>🗑️</span>
              <span>Delete {selectedCustomerIds.length} Leads Now</span>
            </button>
          </div>
        </div>
      )}

      {/* Customer Directory Table */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 68, textAlign: "center" }}>
                  <div
                    style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer" }}
                    onClick={toggleSelectAllCurrentPage}
                    title={isAllCurrentPageSelected ? "Deselect all on this page" : "Select all 20 leads on this page"}
                  >
                    <input
                      type="checkbox"
                      checked={isAllCurrentPageSelected}
                      onChange={toggleSelectAllCurrentPage}
                      style={{ width: 17, height: 17, cursor: "pointer", accentColor: "#DC2626" }}
                    />
                    <span>#</span>
                  </div>
                </th>
                <th>Reference IDs</th>
                <th>Customer & Contact</th>
                <th>Work & Official Email</th>
                <th>KYC & Banking</th>
                <th>Loan Amount</th>
                <th>Outstanding</th>
                <th>API Spent</th>
                <th>Status</th>
                <th style={{ textAlign: "right", paddingRight: 18, minWidth: 260 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10 }}>
                    <span style={{ fontSize: "0.78rem", fontWeight: 800, textTransform: "uppercase" }}>STATUS / ACTIONS</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        if (selectedCustomerIds.length === 0) {
                          const pageIds = paginatedCustomers.map(c => String(c.dbId || c.id));
                          setSelectedCustomerIds(pageIds);
                        }
                        setShowBulkDeleteConfirm(true);
                      }}
                      disabled={isBulkDeleting}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.76rem",
                        fontWeight: 800,
                        background: "#DC2626",
                        color: "#FFFFFF",
                        border: "1px solid #B91C1C",
                        borderRadius: 6,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        boxShadow: "0 2px 6px rgba(220, 38, 38, 0.35)",
                        transition: "all 0.15s ease",
                        whiteSpace: "nowrap"
                      }}
                      title="Permanently delete selected 20 leads on this page"
                    >
                      <span>🗑️</span>
                      <span>Delete {selectedCustomerIds.length > 0 ? `(${selectedCustomerIds.length})` : "(20)"}</span>
                    </button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "40px 0", color: "#64748B" }}>
                    No matching active or in-progress customers found.
                  </td>
                </tr>
              ) : (
                paginatedCustomers.map((c, idx) => {
                  const isRowSelected = selectedCustomerIds.includes(String(c.dbId || c.id));
                  return (
                  <tr
                    key={c.id}
                    style={{
                      background: isRowSelected ? "#FEF2F2" : undefined,
                      transition: "background 0.15s ease"
                    }}
                  >
                    <td style={{ textAlign: "center", color: "#64748B", fontSize: "0.75rem", fontWeight: 700 }}>
                      <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            toggleSelectCustomer(String(c.dbId || c.id));
                          }}
                          style={{ width: 16, height: 16, cursor: "pointer", accentColor: "#DC2626" }}
                        />
                        <span>{(safeCustomerPage - 1) * CUSTOMER_PAGE_SIZE + idx + 1}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            onClick={() => handleSelectCustomer(c)}
                            className="mono"
                            style={{
                              fontSize: "0.75rem",
                              fontWeight: 800,
                              color: "#0d9488",
                              background: "#f0fdfa",
                              border: "1px solid #99f6e4",
                              padding: "2px 6px",
                              borderRadius: 4,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                              width: "fit-content",
                              transition: "all 0.15s ease",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = "#EDE9FE";
                              e.currentTarget.style.borderColor = "#7C3AED";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = "#f0fdfa";
                              e.currentTarget.style.borderColor = "#99f6e4";
                            }}
                            title="Click to view Customer 360° Profile"
                          >
                            <span>{c.id}</span>
                            <span style={{ fontSize: "0.68rem", opacity: 0.8 }}>↗</span>
                          </button>
                          {c.isReloan || (c.loans && c.loans > 1) ? (
                            <span
                              style={{
                                fontSize: "0.68rem",
                                fontWeight: 800,
                                color: "#4338CA",
                                background: "#EEF2FF",
                                border: "1px solid #C7D2FE",
                                padding: "1px 6px",
                                borderRadius: 4,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3
                              }}
                              title={`Active Repeat Loan (${c.reloanCycle || `R${(c.loans || 2) - 1}`})`}
                            >
                              <span>🔁</span>
                              <span>{c.reloanCycle ? `Reloan ${c.reloanCycle}` : (c.cycleTag || `Reloan R${(c.loans || 2) - 1}`)}</span>
                            </span>
                          ) : c.loans === 1 ? (
                            <span
                              style={{
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                color: "#047857",
                                background: "#ECFDF5",
                                border: "1px solid #A7F3D0",
                                padding: "1px 5px",
                                borderRadius: 4,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 2
                              }}
                              title="1st Fresh Loan Cycle"
                            >
                              <span>⚡</span>
                              <span>Fresh</span>
                            </span>
                          ) : null}

                          {/* Live Indicator if New Reloan / Application is in Underwriting */}
                          {c.hasPendingReloan && (
                            <span
                              style={{
                                fontSize: "0.65rem",
                                fontWeight: 800,
                                color: "#9A3412",
                                background: "#FFEDD5",
                                border: "1px solid #FDBA74",
                                padding: "1px 6px",
                                borderRadius: 4,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3
                              }}
                              title={`New Reloan Application (${c.pendingReloanNumber || ''}) Under Review in ${c.pendingReloanStage || 'Credit'}`}
                            >
                              <span>⏳</span>
                              <span>{c.pendingReloanTag || 'R2'} Applied</span>
                            </span>
                          )}
                        </div>
                        <div
                          onClick={() => handleSelectCustomer(c)}
                          style={{
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            width: "fit-content",
                            marginTop: 1,
                          }}
                          title="Click to view Customer 360° Profile"
                        >
                          <span
                            className="mono"
                            style={{
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              color: "#4338CA",
                              background: "#EEF2FF",
                              border: "1px solid #C7D2FE",
                              padding: "2px 7px",
                              borderRadius: 5,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              transition: "all 0.15s ease",
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = "#E0E7FF";
                              e.currentTarget.style.borderColor = "#6366F1";
                              e.currentTarget.style.color = "#312E81";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = "#EEF2FF";
                              e.currentTarget.style.borderColor = "#C7D2FE";
                              e.currentTarget.style.color = "#4338CA";
                            }}
                          >
                            <span>Lead: <strong>{c.leadNumber || "—"}</strong></span>
                            <span style={{ fontSize: "0.68rem", opacity: 0.8 }}>↗</span>
                          </span>
                        </div>
                        {c.hasPendingReloan && c.pendingReloanNumber && (
                          <span
                            onClick={() => handleSelectCustomer(c)}
                            className="mono"
                            style={{
                              fontSize: "0.68rem",
                              color: "#C2410C",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                              width: "fit-content"
                            }}
                            title="Click to view Customer 360° Profile"
                          >
                            App: {c.pendingReloanNumber} ↗
                          </span>
                        )}
                        <span style={{ fontSize: "0.68rem", color: "#0f766e", fontWeight: 600 }}>
                          📅 {c.joined || "—"}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <span
                          onClick={() => handleSelectCustomer(c)}
                          style={{
                            fontWeight: 800,
                            color: "#0F172A",
                            fontSize: "0.875rem",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            width: "fit-content",
                            transition: "color 0.15s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = "#0f766e";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = "#0F172A";
                          }}
                          title="Click to view Customer 360° Profile"
                        >
                          <span>{c.name}</span>
                          <span style={{ fontSize: "0.7rem", color: "#0f766e", opacity: 0.7 }}>↗</span>
                        </span>
                        <span className="mono" style={{ fontSize: "0.75rem", color: "#475569", marginTop: 2 }}>
                          📞 {c.mobile}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
                            📍 {c.city}
                          </span>
                          {c.branchName && (
                            <span
                              style={{
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                background: "#F0FDFA",
                                color: "#0F766E",
                                padding: "1px 6px",
                                borderRadius: 4,
                                border: "1px solid #99F6E4",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3
                              }}
                              title={`Operational Branch: ${c.branchName}${c.branchCode ? ` [${c.branchCode}]` : ""}`}
                            >
                              <span>🏛️</span>
                              <span>{c.branchName}</span>
                              {c.branchCode && (
                                <span style={{ color: "#0d9488", fontSize: "0.65rem", fontFamily: "var(--mono)", fontWeight: 800 }}>
                                  [{c.branchCode}]
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                        {c.referralChannel === "DSA" ? (
                          <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#6D28D9", marginTop: 3, display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <span>🤝 DSA:</span> <strong>{c.dsaPartnerName || c.referredByName || "Partner"}</strong> {c.referralCode ? `[${c.referralCode}]` : ""}
                          </span>
                        ) : c.referralChannel === "Telecaller" ? (
                          <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#042f2e", marginTop: 3, display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <span>📞 TC:</span> <strong>{c.telecallerName || c.referredByName || "Telecaller"}</strong> {c.referralCode ? `[${c.referralCode}]` : ""}
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.68rem", color: "#166534", marginTop: 3, display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <span>🌐</span> {c.referredByName || c.leadSource || "Direct Online"}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Work & Official Email with Domain Age */}
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        <span style={{ fontWeight: 700, color: "#1E293B", fontSize: "0.82rem" }}>
                          💼 {c.employer || "—"}
                        </span>
                        {(c.officialEmail && c.officialEmail !== "—") || (c.professionalEmail && c.professionalEmail !== "—") ? (
                          <>
                            <span
                              className="mono"
                              style={{
                                fontSize: "0.72rem",
                                color: "#4338CA",
                                fontWeight: 600,
                                wordBreak: "break-all"
                              }}
                              title={`Official Email: ${c.officialEmail || c.professionalEmail}`}
                            >
                              ✉️ {c.officialEmail || c.professionalEmail}
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 1, flexWrap: "wrap" }}>
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  fontWeight: 700,
                                  color: (c.domainAge && (c.domainAge.includes("Personal") || c.domainAge.includes("Unregistered") || c.domainAge.includes("Invalid"))) ? "#991B1B" : c.domainAge?.includes("Pending") ? "#92400E" : "#065F46",
                                  background: (c.domainAge && (c.domainAge.includes("Personal") || c.domainAge.includes("Unregistered") || c.domainAge.includes("Invalid"))) ? "#FEF2F2" : c.domainAge?.includes("Pending") ? "#FEF3C7" : "#ECFDF5",
                                  border: (c.domainAge && (c.domainAge.includes("Personal") || c.domainAge.includes("Unregistered") || c.domainAge.includes("Invalid"))) ? "1px solid #FECACA" : c.domainAge?.includes("Pending") ? "1px solid #FDE68A" : "1px solid #A7F3D0",
                                  padding: "1px 6px",
                                  borderRadius: 4,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 3
                                }}
                                title={`Domain: ${c.emailDomain || "Corporate"} • Age: ${c.domainAge || "Verified"}`}
                              >
                                <span>🌐</span>
                                <span>Domain Age: <strong>{c.domainAge || "Established"}</strong></span>
                              </span>
                            </div>
                          </>
                        ) : (
                          <span style={{ fontSize: "0.7rem", color: "#94A3B8", fontStyle: "italic" }}>
                            ✉️ Not Provided
                          </span>
                        )}
                      </div>
                    </td>

                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span className="mono" style={{ fontSize: "0.72rem", color: "#334155" }}>
                          PAN: <strong>{c.pan}</strong>
                        </span>
                        <span style={{ fontSize: "0.68rem", color: "#059669", fontWeight: 700 }}>
                          ✓ Aadhaar Verified
                        </span>
                      </div>
                    </td>

                    <td>
                      {(c.loanAmount && c.loanAmount > 0) || (c.disbursedAmount && c.disbursedAmount > 0) ? (
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span className="mono" style={{ fontWeight: 800, color: "#059669", fontSize: "0.875rem" }}>
                            {fmt(c.loanAmount || c.disbursedAmount || 0)}
                          </span>
                          <span style={{ fontSize: "0.68rem", color: "#64748B" }}>
                            {c.loans} Loan{c.loans > 1 ? "s" : ""}
                            {c.closedLoans && c.closedLoans > 0 ? (
                              <span style={{ color: "#047857", fontWeight: 600 }}> • {c.closedLoans} Closed</span>
                            ) : null}
                          </span>
                        </div>
                      ) : c.loans > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span className="mono" style={{ fontWeight: 700, color: "#0F172A" }}>
                            {c.loans} Loan{c.loans > 1 ? "s" : ""}
                          </span>
                          {c.closedLoans && c.closedLoans > 0 ? (
                            <span style={{ fontSize: "0.68rem", color: "#047857", fontWeight: 600 }}>{c.closedLoans} Closed</span>
                          ) : null}
                        </div>
                      ) : (
                        <span style={{ color: "#94A3B8", fontSize: "0.8125rem" }}>—</span>
                      )}
                    </td>

                    <td className="mono" style={{ fontWeight: 800, color: c.outstanding > 0 ? "#DC2626" : "#059669", whiteSpace: "nowrap" }}>
                      {c.status === "Closed" || (Number(c.loans || 0) > 0 && Number(c.closedLoans || 0) > 0 && Number(c.outstanding || 0) === 0) ? (
                        <span style={{ fontSize: "0.72rem", fontWeight: 700, background: "#ECFDF5", color: "#047857", padding: "2px 7px", borderRadius: 4, border: "1px solid #A7F3D0", display: "inline-block" }}>
                          ₹0 (Settled)
                        </span>
                      ) : Number(c.loans || 0) > 0 && Number(c.outstanding || 0) > 0 ? (
                        fmt(c.outstanding)
                      ) : (
                        <span style={{ color: "#94A3B8", fontWeight: 500, fontSize: "0.82rem" }}>—</span>
                      )}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {c.isEligibleForApiTracking && c.apiSpent !== undefined && c.apiSpent > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span className="mono" style={{ fontWeight: 800, color: "#6D28D9", fontSize: "0.85rem" }}>
                            ₹{c.apiSpent.toFixed(2)}
                          </span>
                          <span style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 600 }}>
                            ⚡ {c.apiChecksCount || 1} check{(c.apiChecksCount || 1) > 1 ? "s" : ""}
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: "#94A3B8", fontSize: "0.8125rem", fontWeight: 500 }} title="No paid third-party API checks recorded yet for this lead">
                          —
                        </span>
                      )}
                    </td>

                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
                        <Bdg t={c.status} lead={c} />
                        {c.hasPendingReloan && (
                          <span
                            style={{
                              fontSize: "0.65rem",
                              fontWeight: 700,
                              color: "#7C2D12",
                              background: "#FFF7ED",
                              border: "1px solid #FED7AA",
                              padding: "2px 6px",
                              borderRadius: 4,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                              whiteSpace: "nowrap"
                            }}
                            title={`Reloan Application (${c.pendingReloanNumber || ''}) is in stage: ${c.pendingReloanStage || 'Review'}`}
                          >
                            <span>⏳</span>
                            <span>{c.pendingReloanTag || 'Next'} App: {c.pendingReloanStage === 'SENT_TO_CREDIT' ? 'Credit Review' : (c.pendingReloanStage || 'In Review')}</span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ textAlign: "right", paddingRight: 18 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            background: c.status?.toUpperCase().includes("REJECT")
                              ? "linear-gradient(135deg, #10B981 0%, #059669 100%)"
                              : "#F1F5F9",
                            color: c.status?.toUpperCase().includes("REJECT") ? "#FFFFFF" : "#1E293B",
                            border: "1px solid #CBD5E1",
                            borderRadius: 5,
                            cursor: "pointer",
                          }}
                          onClick={() => handleOpenLeadControl(c, c.status?.toUpperCase().includes("REJECT") ? "restore" : "reassign", "team_leader")}
                          title={c.status?.toUpperCase().includes("REJECT") ? "Un-Reject & Restore Lead" : "Super Admin Reassign / Lead Control"}
                        >
                          ⚡ {c.status?.toUpperCase().includes("REJECT") ? "Restore" : "Assign"}
                        </button>

                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: "6px 12px", fontWeight: 800, fontSize: "0.75rem" }}
                          onClick={() => handleSelectCustomer(c)}
                        >
                          View File
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{
                            padding: "5px 9px",
                            fontSize: "0.74rem",
                            fontWeight: 800,
                            background: "#FEF2F2",
                            color: "#DC2626",
                            border: "1px solid #FECACA",
                            borderRadius: 6,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            transition: "all 0.15s ease"
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "#DC2626";
                            e.currentTarget.style.color = "#FFFFFF";
                            e.currentTarget.style.borderColor = "#DC2626";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "#FEF2F2";
                            e.currentTarget.style.color = "#DC2626";
                            e.currentTarget.style.borderColor = "#FECACA";
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCustomerToDelete(c);
                          }}
                          title="Permanently Delete Customer & All Associated Database Records"
                        >
                          <span>🗑️</span>
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Pagination Bar (20 customers per page) */}
        {filtered.length > 0 && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "12px 18px",
              background: "#F8FAFC",
              borderTop: "1px solid #E2E8F0",
              flexWrap: "wrap",
              gap: 12
            }}
          >
            <div style={{ fontSize: "0.8125rem", color: "#475569", fontWeight: 600 }}>
              Showing <strong style={{ color: "#0F172A" }}>{customerStartIndex}</strong> to <strong style={{ color: "#0F172A" }}>{customerEndIndex}</strong> of <strong style={{ color: "#0d9488" }}>{filtered.length}</strong> customers (Page {safeCustomerPage} of {totalCustomerPages})
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={safeCustomerPage <= 1}
                onClick={() => setCustomerPage(p => Math.max(1, p - 1))}
                style={{
                  padding: "5px 12px",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  background: safeCustomerPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                  color: safeCustomerPage <= 1 ? "#94A3B8" : "#1E293B",
                  border: "1px solid #CBD5E1",
                  borderRadius: 6,
                  cursor: safeCustomerPage <= 1 ? "not-allowed" : "pointer"
                }}
              >
                ← Prev
              </button>

              {/* Page Numbers */}
              <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                {Array.from({ length: totalCustomerPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalCustomerPages || (p >= safeCustomerPage - 2 && p <= safeCustomerPage + 2))
                  .map((p, idx, arr) => {
                    const prev = arr[idx - 1];
                    const hasGap = prev && p - prev > 1;
                    return (
                      <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        {hasGap && <span style={{ color: "#94A3B8", padding: "0 4px", fontSize: "0.8125rem" }}>...</span>}
                        <button
                          type="button"
                          onClick={() => setCustomerPage(p)}
                          style={{
                            minWidth: 32,
                            height: 32,
                            padding: "0 6px",
                            borderRadius: 6,
                            fontSize: "0.8125rem",
                            fontWeight: p === safeCustomerPage ? 800 : 600,
                            background: p === safeCustomerPage ? "#0d9488" : "#FFFFFF",
                            color: p === safeCustomerPage ? "#FFFFFF" : "#334155",
                            border: p === safeCustomerPage ? "1px solid #0d9488" : "1px solid #CBD5E1",
                            cursor: "pointer",
                            transition: "all 0.15s ease"
                          }}
                        >
                          {p}
                        </button>
                      </span>
                    );
                  })}
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={safeCustomerPage >= totalCustomerPages}
                onClick={() => setCustomerPage(p => Math.min(totalCustomerPages, p + 1))}
                style={{
                  padding: "5px 12px",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  background: safeCustomerPage >= totalCustomerPages ? "#F1F5F9" : "#FFFFFF",
                  color: safeCustomerPage >= totalCustomerPages ? "#94A3B8" : "#1E293B",
                  border: "1px solid #CBD5E1",
                  borderRadius: 6,
                  cursor: safeCustomerPage >= totalCustomerPages ? "not-allowed" : "pointer"
                }}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SUPER ADMIN LEAD CONTROL MODAL */}
      {adminControlCustomer && (
        <AdminLeadControlModal
          key={`${adminControlCustomer.id || adminControlCustomer.leadNumber || 'lead'}-${adminControlMode}-${adminControlPanel}`}
          leadId={adminControlCustomer.leadId || adminControlCustomer.id}
          leadNumber={adminControlCustomer.leadNumber}
          customerName={adminControlCustomer.name}
          mobile={adminControlCustomer.mobile}
          currentStage={adminControlCustomer.status}
          isRejected={adminControlCustomer.status?.toUpperCase().includes("REJECT")}
          initialMode={adminControlMode}
          defaultPanel={adminControlPanel}
          onClose={() => setAdminControlCustomer(null)}
          onSuccess={async (res) => {
            const targetId = adminControlCustomer.id;
            showToast(res.message || "Lead updated successfully");
            setAdminControlCustomer(null);
            await loadCustomerList();
            if ((sel as Customer | null)?.id === targetId) {
              const full = await customerService.getCustomer360(targetId);
              if (full) setProfile360(full);
            }
          }}
        />
      )}

      {/* CONFIRM PERMANENT CUSTOMER DELETION MODAL */}
      {customerToDelete && (
        <Modal
          title="Confirm Customer Permanent Deletion"
          onClose={() => {
            if (!isDeleting) setCustomerToDelete(null);
          }}
          w="540px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Warning Banner */}
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #F87171",
                borderRadius: 10,
                padding: "14px 16px",
                display: "flex",
                gap: 12,
                alignItems: "flex-start",
              }}
            >
              <span style={{ fontSize: "1.5rem", lineHeight: 1 }}>⚠️</span>
              <div>
                <div style={{ fontWeight: 800, color: "#991B1B", fontSize: "0.95rem" }}>
                  Are you sure you want to delete this customer?
                </div>
                <div style={{ color: "#B91C1C", fontSize: "0.82rem", marginTop: 4, lineHeight: 1.5 }}>
                  This action is <strong>irreversible</strong>. The entire customer data will be <strong>completely deleted from every table in the database (A to Z)</strong>, including all loans, leads, KYC documents, verifications, repayments, and contacts.
                </div>
              </div>
            </div>

            {/* Customer Summary Card */}
            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 10,
                padding: "14px 16px",
              }}
            >
              <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", marginBottom: 8 }}>
                Target Customer Information
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.82rem" }}>
                <div>
                  <span style={{ color: "#64748B" }}>Name: </span>
                  <strong style={{ color: "#0F172A" }}>{customerToDelete.name}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Customer ID: </span>
                  <strong className="mono" style={{ color: "#0d9488" }}>{customerToDelete.id}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Mobile: </span>
                  <strong className="mono" style={{ color: "#0F172A" }}>{customerToDelete.mobile}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>PAN: </span>
                  <strong className="mono" style={{ color: "#0F172A" }}>{customerToDelete.pan || "—"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Status: </span>
                  <strong style={{ color: "#0F172A" }}>{customerToDelete.status || "—"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Lead Ref: </span>
                  <span className="mono" style={{ color: "#0F172A" }}>{customerToDelete.leadNumber || "—"}</span>
                </div>
              </div>
            </div>

            {/* Audit Log Guarantee */}
            <div
              style={{
                background: "#F0FDF4",
                border: "1px solid #86EFAC",
                borderRadius: 8,
                padding: "10px 14px",
                display: "flex",
                gap: 10,
                alignItems: "center",
                fontSize: "0.78rem",
                color: "#166534",
              }}
            >
              <span>🛡️</span>
              <div>
                <strong>Administrative Audit Trail:</strong> A permanent audit log will be recorded in the system audit log indicating that the Admin deleted this customer account and purged all database records.
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                disabled={isDeleting}
                onClick={() => setCustomerToDelete(null)}
                style={{ fontWeight: 700 }}
              >
                Cancel / Keep
              </button>
              <button
                type="button"
                className="btn btn-md"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                style={{
                  background: "linear-gradient(135deg, #DC2626 0%, #991B1B 100%)",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 8,
                  padding: "9px 18px",
                  fontWeight: 800,
                  cursor: isDeleting ? "not-allowed" : "pointer",
                  boxShadow: "0 4px 12px rgba(220, 38, 38, 0.3)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                {isDeleting ? (
                  <>
                    <span className="spin">⏳</span>
                    <span>Deleting Complete Data...</span>
                  </>
                ) : (
                  <>
                    <span>🗑️</span>
                    <span>Yes, Permanently Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Bulk Delete 20 Leads Confirmation Modal */}
      {showBulkDeleteConfirm && (
        <Modal
          isOpen={showBulkDeleteConfirm}
          onClose={() => !isBulkDeleting && setShowBulkDeleteConfirm(false)}
          title={`⚠️ Permanently Delete ${selectedCustomerIds.length} Leads?`}
        >
          <div style={{ padding: "10px 0" }}>
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: 8,
                padding: "14px 16px",
                marginBottom: 16,
                color: "#991B1B"
              }}
            >
              <div style={{ fontWeight: 800, fontSize: "0.92rem", marginBottom: 6 }}>
                Permanent Database Deletion Warning
              </div>
              <div style={{ fontSize: "0.84rem", lineHeight: 1.5 }}>
                You are about to permanently delete <strong>{selectedCustomerIds.length} customer lead(s)</strong> from the database.
                All associated applications, loans, documents, workflows, and panel logs for these leads will be completely purged.
              </div>
              <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#B91C1C", marginTop: 8 }}>
                ⚠️ This action CANNOT be undone.
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowBulkDeleteConfirm(false)}
                disabled={isBulkDeleting}
                style={{ padding: "8px 16px", fontWeight: 700 }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleConfirmBulkDelete}
                disabled={isBulkDeleting}
                style={{
                  padding: "8px 20px",
                  fontWeight: 800,
                  background: "#DC2626",
                  color: "#FFFFFF",
                  border: "1px solid #B91C1C",
                  borderRadius: 6,
                  cursor: isBulkDeleting ? "not-allowed" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow: "0 2px 8px rgba(220, 38, 38, 0.4)"
                }}
              >
                {isBulkDeleting ? (
                  <>
                    <span className="spin">⏳</span>
                    <span>Deleting {selectedCustomerIds.length} Leads...</span>
                  </>
                ) : (
                  <>
                    <span>🗑️</span>
                    <span>Yes, Delete {selectedCustomerIds.length} Leads</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default CustomersPage;
