import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { DSAPartner, DSAStats } from "../types";
import dsaService from "../services/dsaService";
import { Modal } from "../components/common/Modal";
import { fmt } from "../utils/formatters";
import { DateRangeFilter } from "../components/common/DateRangeFilter";
import { parseCustomerISTDateKey } from "../utils/dateUtils";

export function DSAPage() {
  const navigate = useNavigate();
  const [partners, setPartners] = useState<DSAPartner[]>([]);
  const [stats, setStats] = useState<DSAStats>({
    total: 0,
    pendingCount: 0,
    activeCount: 0,
    rejectedCount: 0,
    lockedCount: 0,
    totalSourcedBook: 0,
    totalDisbursedBook: 0,
    totalCommissionEarned: 0,
    totalPayoutsTransferred: 0,
    totalCommissionDisbursed: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filter & Navigation Tabs
  const [activeTab, setActiveTab] = useState<"pending" | "active" | "rejected" | "leads" | "payouts">("pending");
  const [search, setSearch] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Date range filters
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timeframe, setTimeframe] = useState("all");

  const isDateInRange = (dateVal: any, start: string, end: string) => {
    if (!start && !end) return true;
    const key = parseCustomerISTDateKey(dateVal);
    if (!key) return false;
    if (start && key < start) return false;
    if (end && key > end) return false;
    return true;
  };

  // Approval Modal State
  const [approvingPartner, setApprovingPartner] = useState<DSAPartner | null>(null);
  const [approvalForm, setApprovalForm] = useState<{
    bank_ifsc: string;
    bank_name: string;
    bank_branch: string;
    bank_city: string;
    bank_state: string;
    bank_account_number: string;
    bank_account_confirm: string;
    bank_account_holder: string;
    bank_account_type: "Savings" | "Current";
    billing_cycle_days: string | number;
    commission_percentage: string | number;
  }>({
    bank_ifsc: "",
    bank_name: "",
    bank_branch: "",
    bank_city: "",
    bank_state: "",
    bank_account_number: "",
    bank_account_confirm: "",
    bank_account_holder: "",
    bank_account_type: "Current",
    billing_cycle_days: "",
    commission_percentage: "",
  });
  const [ifscLoading, setIfscLoading] = useState(false);
  const [ifscValid, setIfscValid] = useState<boolean | null>(null);
  const [ifscMessage, setIfscMessage] = useState("");
  const [submittingApproval, setSubmittingApproval] = useState(false);

  // Rejection Modal State
  const [rejectingPartner, setRejectingPartner] = useState<DSAPartner | null>(null);
  const [rejectForm, setRejectForm] = useState({
    reason: "Incomplete KYC / Invalid Business Documentation",
    remarks: "",
  });
  const [submittingRejection, setSubmittingRejection] = useState(false);

  // Edit Commercials Modal State
  const [editingCommercials, setEditingCommercials] = useState<DSAPartner | null>(null);
  const [commercialForm, setCommercialForm] = useState<{
    billing_cycle_days: string | number;
    commission_percentage: string | number;
  }>({
    billing_cycle_days: "",
    commission_percentage: "",
  });
  const [submittingCommercials, setSubmittingCommercials] = useState(false);

  // Password Reset Modal State
  const [resetPassPartner, setResetPassPartner] = useState<DSAPartner | null>(null);
  const [newPassword, setNewPassword] = useState(`FriendlySalary@${new Date().getFullYear()}`);
  const [submittingResetPass, setSubmittingResetPass] = useState(false);

  // 360° Partner Dossier Modal State
  const [selectedDossier, setSelectedDossier] = useState<DSAPartner | null>(null);
  const [dossierTab, setDossierTab] = useState<"agency" | "bank" | "contract" | "portfolio" | "audit">("agency");
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierData, setDossierData] = useState<any>(null);

  // Sourced Leads / Portfolio Filters in Dossier Modal
  const [portfolioSearch, setPortfolioSearch] = useState("");
  const [portfolioStatus, setPortfolioStatus] = useState<"all" | "DISBURSED" | "IN_PROCESS" | "NEW" | "REJECTED">("all");
  const [portfolioStartDate, setPortfolioStartDate] = useState("");
  const [portfolioEndDate, setPortfolioEndDate] = useState("");
  const [portfolioTimeframe, setPortfolioTimeframe] = useState("all");

  const filteredDossierLeads = useMemo(() => {
    if (!dossierData?.leads) return [];
    return dossierData.leads.filter((l: any) => {
      // 1. Date Range
      const matchesDate = isDateInRange(l.createdAt || l.disbursedAt || l.created_at, portfolioStartDate, portfolioEndDate);
      if (!matchesDate) return false;

      // 2. Status Filter
      if (portfolioStatus !== "all") {
        const st = (l.status || "").toUpperCase();
        if (portfolioStatus === "DISBURSED") {
          const isDisb = st === "DISBURSED" || st === "COMPLETED" || st === "CLOSED WON" || Number(l.disbursedAmount || 0) > 0;
          if (!isDisb) return false;
        } else if (portfolioStatus === "IN_PROCESS") {
          const isProc = st.includes("CREDIT") || st.includes("FCU") || st.includes("PROCESS") || st.includes("SANCTION") || st.includes("PROGRESS");
          if (!isProc) return false;
        } else if (portfolioStatus === "NEW") {
          const isNew = st.includes("NEW") || st.includes("UNASSIGNED") || st.includes("INTEREST") || st.includes("CALL") || st.includes("PENDING");
          if (!isNew) return false;
        } else if (portfolioStatus === "REJECTED") {
          const isRej = st.includes("REJECT") || st.includes("DROP") || st.includes("DECLINE");
          if (!isRej) return false;
        }
      }

      // 3. Search text
      if (portfolioSearch.trim()) {
        const q = portfolioSearch.toLowerCase().trim();
        const matchContact = (l.contactName || "").toLowerCase().includes(q);
        const matchPhone = (l.phone || "").toLowerCase().includes(q);
        const matchRef = (l.loanReferenceNo || "").toLowerCase().includes(q);
        const matchEmail = (l.email || "").toLowerCase().includes(q);
        const matchCity = (l.city || "").toLowerCase().includes(q);
        const matchStatus = (l.status || "").toLowerCase().includes(q);
        const matchId = String(l.id || "").toLowerCase().includes(q);
        if (!matchContact && !matchPhone && !matchRef && !matchEmail && !matchCity && !matchStatus && !matchId) {
          return false;
        }
      }

      return true;
    });
  }, [dossierData?.leads, portfolioSearch, portfolioStatus, portfolioStartDate, portfolioEndDate]);

  const portfolioCounts = useMemo(() => {
    const list = dossierData?.leads || [];
    return {
      all: list.length,
      disbursed: list.filter((l: any) => {
        const st = (l.status || "").toUpperCase();
        return st === "DISBURSED" || st === "COMPLETED" || st === "CLOSED WON" || Number(l.disbursedAmount || 0) > 0;
      }).length,
      inProcess: list.filter((l: any) => {
        const st = (l.status || "").toUpperCase();
        return st.includes("CREDIT") || st.includes("FCU") || st.includes("PROCESS") || st.includes("SANCTION") || st.includes("PROGRESS");
      }).length,
      newLeads: list.filter((l: any) => {
        const st = (l.status || "").toUpperCase();
        return st.includes("NEW") || st.includes("UNASSIGNED") || st.includes("INTEREST") || st.includes("CALL") || st.includes("PENDING");
      }).length,
      rejected: list.filter((l: any) => {
        const st = (l.status || "").toUpperCase();
        return st.includes("REJECT") || st.includes("DROP") || st.includes("DECLINE");
      }).length,
    };
  }, [dossierData?.leads]);

  const portfolioAggregates = useMemo(() => {
    let applied = 0;
    let disbursed = 0;
    let commission = 0;
    filteredDossierLeads.forEach((l: any) => {
      applied += Number(l.loanAmount || 0);
      disbursed += Number(l.disbursedAmount || 0);
      commission += Number(l.commissionAmount || 0);
    });
    return {
      totalApplied: applied,
      totalDisbursed: disbursed,
      totalCommission: commission,
      count: filteredDossierLeads.length,
    };
  }, [filteredDossierLeads]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchDSAs = useCallback(async () => {
    setLoading(true);
    let statusFilter: "all" | "PENDING" | "ACTIVE" | "REJECTED" | "LOCKED" = "all";
    if (activeTab === "pending") statusFilter = "PENDING";
    else if (activeTab === "active" || activeTab === "payouts") statusFilter = "ACTIVE";
    else if (activeTab === "rejected") statusFilter = "REJECTED";

    const res = await dsaService.getDSAs({
      status: statusFilter,
      search,
      startDate,
      endDate,
    });

    setPartners(res.data);
    setStats(res.stats);
    setLoading(false);
  }, [activeTab, search, startDate, endDate]);

  useEffect(() => {
    fetchDSAs();
  }, [fetchDSAs]);

  const filteredPartners = useMemo(() => {
    return partners.filter((p) => isDateInRange((p as any).rawCreatedAt || (p as any).createdAt || (p as any).created_at || (p as any).joinedDate, startDate, endDate));
  }, [partners, startDate, endDate]);

  const dynamicStats = useMemo(() => {
    const isFiltered = Boolean(startDate || endDate || (timeframe && timeframe !== "all"));
    if (!isFiltered) return stats;

    const list = filteredPartners;
    let sourcedBook = 0;
    let disbursedBook = 0;
    let commission = 0;
    let payoutsTransferred = 0;

    list.forEach(p => {
      sourcedBook += Number(p.sourcedBookAmount || 0);
      disbursedBook += Number(p.disbursedAmount || 0);
      commission += Number(p.earnedCommission || 0);
      payoutsTransferred += Number(p.totalPaid || 0);
    });

    return {
      total: list.length,
      pendingCount: list.filter(p => p.status === 'PENDING').length,
      activeCount: list.filter(p => p.status === 'ACTIVE').length,
      rejectedCount: list.filter(p => p.status === 'REJECTED').length,
      lockedCount: list.filter(p => p.status === 'LOCKED' || p.status === 'SUSPENDED').length,
      totalSourcedBook: sourcedBook,
      totalDisbursedBook: disbursedBook,
      totalCommissionEarned: commission,
      totalPayoutsTransferred: payoutsTransferred,
      totalCommissionDisbursed: payoutsTransferred,
    };
  }, [stats, filteredPartners, startDate, endDate, timeframe]);

  // Auto-fetch IFSC details when user inputs 11 characters
  const handleIfscChange = async (val: string) => {
    const clean = val.trim().toUpperCase();
    setApprovalForm(prev => ({ ...prev, bank_ifsc: clean }));

    if (clean.length === 11) {
      setIfscLoading(true);
      setIfscValid(null);
      setIfscMessage("");

      const res = await dsaService.lookupIFSC(clean);
      setIfscLoading(false);

      if (res.valid) {
        setIfscValid(true);
        setApprovalForm(prev => ({
          ...prev,
          bank_name: res.bank || prev.bank_name,
          bank_branch: res.branch || prev.bank_branch,
          bank_city: res.city || "",
          bank_state: res.state || "",
        }));
        setIfscMessage(`✓ ${res.bank}, ${res.branch}`);
      } else {
        setIfscValid(false);
        setIfscMessage(res.message || "Invalid IFSC Code");
      }
    } else {
      setIfscValid(null);
      setIfscMessage("");
    }
  };

  // Open Approval Modal
  const handleOpenApprove = (partner: DSAPartner) => {
    setApprovingPartner(partner);
    setApprovalForm({
      bank_ifsc: partner.bankIfsc !== "—" ? partner.bankIfsc : "",
      bank_name: partner.bankName !== "—" ? partner.bankName : "",
      bank_branch: partner.bankBranch !== "—" ? partner.bankBranch : "",
      bank_city: partner.city !== "—" ? partner.city : "",
      bank_state: partner.state !== "—" ? partner.state : "",
      bank_account_number: partner.bankAccountNumber !== "—" ? partner.bankAccountNumber : "",
      bank_account_confirm: partner.bankAccountNumber !== "—" ? partner.bankAccountNumber : "",
      bank_account_holder: partner.bankAccountHolder || partner.name,
      bank_account_type: partner.bankAccountType || "Current",
      billing_cycle_days: "", // Kept empty for admin to input any number
      commission_percentage: "", // Kept empty for admin to input any number
    });
    setIfscValid(null);
    setIfscMessage("");

    if (partner.bankIfsc && partner.bankIfsc !== "—" && partner.bankIfsc.length === 11) {
      handleIfscChange(partner.bankIfsc);
    }
  };

  // Submit Approval
  const handleSubmitApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingPartner) return;

    if (!approvalForm.bank_ifsc || approvalForm.bank_ifsc.length !== 11) {
      alert("Please enter a valid 11-character IFSC Code.");
      return;
    }
    if (!approvalForm.bank_account_number) {
      alert("Please enter bank account number.");
      return;
    }
    if (approvalForm.bank_account_number !== approvalForm.bank_account_confirm) {
      alert("Account numbers do not match. Please verify.");
      return;
    }
    if (approvalForm.billing_cycle_days === "" || isNaN(Number(approvalForm.billing_cycle_days))) {
      alert("Please enter billing cycle period in days.");
      return;
    }
    if (approvalForm.commission_percentage === "" || isNaN(Number(approvalForm.commission_percentage))) {
      alert("Please enter commission rate percentage.");
      return;
    }

    setSubmittingApproval(true);
    const ok = await dsaService.approveDSA(approvingPartner.id, {
      bank_account_number: approvalForm.bank_account_number,
      bank_ifsc: approvalForm.bank_ifsc,
      bank_name: approvalForm.bank_name || "Verified Bank",
      bank_branch: approvalForm.bank_branch || "Main Branch",
      bank_account_holder: approvalForm.bank_account_holder || approvingPartner.name,
      bank_account_type: approvalForm.bank_account_type,
      billing_cycle_days: Number(approvalForm.billing_cycle_days),
      commission_percentage: Number(approvalForm.commission_percentage),
    });

    setSubmittingApproval(false);
    if (ok) {
      showToast(`DSA Partner ${approvingPartner.name} approved successfully & activated!`);
      setApprovingPartner(null);
      fetchDSAs();
    } else {
      alert("Failed to approve partner. Please check inputs and try again.");
    }
  };

  // Open Rejection Modal
  const handleOpenReject = (partner: DSAPartner) => {
    setRejectingPartner(partner);
    setRejectForm({
      reason: "Incomplete KYC / Invalid Business Documentation",
      remarks: "",
    });
  };

  // Submit Rejection
  const handleSubmitRejection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingPartner) return;

    setSubmittingRejection(true);
    const ok = await dsaService.rejectDSA(rejectingPartner.id, {
      reason: rejectForm.reason,
      remarks: rejectForm.remarks,
    });

    setSubmittingRejection(false);
    if (ok) {
      showToast(`DSA Partner ${rejectingPartner.name} application rejected.`);
      setRejectingPartner(null);
      fetchDSAs();
    } else {
      alert("Failed to reject application. Please try again.");
    }
  };

  // Open Edit Commercials Modal
  const handleOpenEditCommercials = (partner: DSAPartner) => {
    setEditingCommercials(partner);
    setCommercialForm({
      billing_cycle_days: partner.billingCycleDays || "",
      commission_percentage: partner.commissionPercentage || "",
    });
  };

  // Submit Commercials Update
  const handleSubmitCommercials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommercials) return;

    if (commercialForm.billing_cycle_days === "" || isNaN(Number(commercialForm.billing_cycle_days))) {
      alert("Please enter a valid numeric billing cycle.");
      return;
    }
    if (commercialForm.commission_percentage === "" || isNaN(Number(commercialForm.commission_percentage))) {
      alert("Please enter a valid numeric commission rate.");
      return;
    }

    setSubmittingCommercials(true);
    const ok = await dsaService.updateCommercials(editingCommercials.id, {
      billing_cycle_days: Number(commercialForm.billing_cycle_days),
      commission_percentage: Number(commercialForm.commission_percentage),
    });

    setSubmittingCommercials(false);
    if (ok) {
      showToast(`Commercial terms updated for ${editingCommercials.name}!`);
      setEditingCommercials(null);
      fetchDSAs();
    }
  };

  // Toggle Partner Status
  const handleStatusToggle = async (partner: DSAPartner, newStatus: string) => {
    const ok = await dsaService.updateStatus(partner.id, newStatus);
    if (ok) {
      showToast(`Status updated to ${newStatus} for ${partner.name}`);
      fetchDSAs();
    }
  };

  // Submit Password Reset
  const handleSubmitPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassPartner) return;

    setSubmittingResetPass(true);
    const ok = await dsaService.resetPassword(resetPassPartner.id, newPassword);
    setSubmittingResetPass(false);
    if (ok) {
      showToast(`Password successfully reset for ${resetPassPartner.name}`);
      setResetPassPartner(null);
    }
  };

  // Open 360° Dossier
  const handleOpenDossier = async (partner: DSAPartner, initialTab: "agency" | "bank" | "contract" | "portfolio" | "audit" = "agency") => {
    setSelectedDossier(partner);
    setDossierTab(initialTab);
    setPortfolioSearch("");
    setPortfolioStatus("all");
    setPortfolioStartDate("");
    setPortfolioEndDate("");
    setPortfolioTimeframe("all");
    setDossierLoading(true);
    const res = await dsaService.getDSAById(partner.id);
    setDossierData(res);
    setDossierLoading(false);
  };

  return (
    <div className="page-container fade-in">
      {/* Toast Notification */}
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
            boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: "0.875rem",
            fontWeight: 700,
            borderLeft: "4px solid #10B981",
          }}
        >
          <span>✅</span>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Page Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 18,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: "1.375rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.02em" }}>
              DSA Channel Operations & Governance
            </h1>
            <span
              style={{
                fontSize: "0.68rem",
                fontWeight: 800,
                background: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
                color: "#FFFFFF",
                padding: "2px 8px",
                borderRadius: 99,
                letterSpacing: "0.05em",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#FFFFFF", animation: "pulseGlow 1.5s infinite" }} />
              LIVE PARTNER PORTAL
            </span>
          </div>
          <p style={{ margin: "3px 0 0", fontSize: "0.8rem", color: "#64748B" }}>
            Self-registration review, bank settlement setup, commission SLAs, and portfolio sourcing ledger.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/dashboard");
              }
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontWeight: 700,
              padding: "6px 12px",
              background: "#F1F5F9",
              border: "1px solid #CBD5E1",
              borderRadius: 8,
              cursor: "pointer",
            }}
            title="Go to Previous Step"
          >
            <span>←</span>
            <span>Back</span>
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchDSAs}
            style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}
          >
            ↻ Refresh Data
          </button>
        </div>
      </div>

      {/* Date Range Filter Bar */}
      <div style={{ marginBottom: 16 }}>
        <DateRangeFilter
          startDate={startDate}
          endDate={endDate}
          timeframe={timeframe}
          onChange={(s, e, t) => {
            setStartDate(s);
            setEndDate(e);
            setTimeframe(t);
          }}
          onReset={() => {
            setStartDate("");
            setEndDate("");
            setTimeframe("all");
          }}
          totalCount={partners.length}
          filteredCount={filteredPartners.length}
          itemLabel="DSA Partners"
        />
      </div>

      {/* Top 5 KPI Summary Cards with Gradient Glass Aesthetic */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: 16,
          marginBottom: 20,
        }}
      >
        {/* Card 1: Pending Approvals Queue */}
        <div
          className="card"
          style={{
            padding: "16px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            background: dynamicStats.pendingCount > 0
              ? "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)"
              : "#FFFFFF",
            border: dynamicStats.pendingCount > 0 ? "1px solid rgba(245,158,11,0.4)" : "1px solid #E2E8F0",
            borderLeft: `5px solid ${dynamicStats.pendingCount > 0 ? "#F59E0B" : "#CBD5E1"}`,
            boxShadow: dynamicStats.pendingCount > 0 ? "0 8px 20px rgba(245,158,11,0.12)" : "0 2px 6px rgba(0,0,0,0.03)",
            cursor: "pointer",
            transition: "all 0.18s ease",
          }}
          onClick={() => setActiveTab("pending")}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#D97706", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Pending Onboarding
            </span>
            {dynamicStats.pendingCount > 0 ? (
              <span style={{ fontSize: "0.68rem", background: "#EF4444", color: "#fff", padding: "2px 7px", borderRadius: 99, fontWeight: 800 }}>
                ACTION NEEDED
              </span>
            ) : (
              <span style={{ fontSize: "1.1rem" }}>⏳</span>
            )}
          </div>
          <div style={{ fontSize: "1.875rem", fontWeight: 900, color: "#B45309", letterSpacing: "-0.03em" }}>
            {dynamicStats.pendingCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#92400E", fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
            <span>⚠️</span> Self-registered partners awaiting verification
          </div>
        </div>

        {/* Card 2: Active DSA Network */}
        <div
          className="card"
          style={{
            padding: "16px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            background: "linear-gradient(135deg, #FFFFFF 0%, #F0FDF4 100%)",
            border: "1px solid #E2E8F0",
            borderLeft: "5px solid #10B981",
            boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
            cursor: "pointer",
            transition: "all 0.18s ease",
          }}
          onClick={() => setActiveTab("active")}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#059669", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Active DSA Partners
            </span>
            <span style={{ fontSize: "1.1rem" }}>🤝</span>
          </div>
          <div style={{ fontSize: "1.875rem", fontWeight: 900, color: "#065F46", letterSpacing: "-0.03em" }}>
            {dynamicStats.activeCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#047857", fontWeight: 600 }}>
            Fully onboarded & active in field
          </div>
        </div>

        {/* Card 3: Payouts Transferred to DSAs */}
        <div
          className="card"
          style={{
            padding: "16px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            background: "linear-gradient(135deg, #FFFFFF 0%, #f0fdfa 100%)",
            border: "1px solid #E2E8F0",
            borderLeft: "5px solid #7C3AED",
            boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
            cursor: "pointer",
          }}
          onClick={() => setActiveTab("payouts")}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#7C3AED", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Payouts Transferred
            </span>
            <span style={{ fontSize: "1.1rem" }}>💳</span>
          </div>
          <div style={{ fontSize: "1.875rem", fontWeight: 900, color: "#0d9488", letterSpacing: "-0.03em" }}>
            {fmt.curr(dynamicStats.totalPayoutsTransferred || dynamicStats.totalCommissionDisbursed || 0)}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 600 }}>
            Total payouts transferred to DSAs
          </div>
        </div>

        {/* Card 5: Rejected DSAs */}
        <div
          className="card"
          style={{
            padding: "16px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            background: "linear-gradient(135deg, #FFFFFF 0%, #FEF2F2 100%)",
            border: "1px solid #E2E8F0",
            borderLeft: "5px solid #EF4444",
            boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
            cursor: "pointer",
            transition: "all 0.18s ease",
          }}
          onClick={() => setActiveTab("rejected")}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#DC2626", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Rejected Requests
            </span>
            <span style={{ fontSize: "1.1rem" }}>🚫</span>
          </div>
          <div style={{ fontSize: "1.875rem", fontWeight: 900, color: "#991B1B", letterSpacing: "-0.03em" }}>
            {dynamicStats.rejectedCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#DC2626", fontWeight: 600 }}>
            Declined onboarding applications
          </div>
        </div>
      </div>

      {/* Main Command Center Container */}
      <div className="card" style={{ overflow: "hidden", marginBottom: 24, boxShadow: "0 4px 20px rgba(0,0,0,0.04)" }}>
        {/* Navigation Tabs Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 18px",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          {/* Segmented Category Buttons */}
          <div
            className="tabs-scroll"
            style={{
              display: "flex",
              alignItems: "center",
              background: "#E2E8F0",
              padding: "4px",
              borderRadius: 10,
              gap: 3,
              maxWidth: "100%",
              overflowX: "auto",
            }}
          >
            {/* Tab 1: Pending Requests */}
            <button
              onClick={() => setActiveTab("pending")}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                fontSize: "0.8125rem",
                fontWeight: activeTab === "pending" ? 800 : 600,
                background: activeTab === "pending" ? "#FFFFFF" : "transparent",
                color: activeTab === "pending" ? "#B45309" : "#64748B",
                boxShadow: activeTab === "pending" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                cursor: "pointer",
                transition: "all 0.15s ease",
                display: "flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              ⏳ Pending Verification
              <span
                style={{
                  fontSize: "0.68rem",
                  padding: "1px 7px",
                  borderRadius: 6,
                  background: activeTab === "pending" ? "#F59E0B" : "#CBD5E1",
                  color: "#FFFFFF",
                  fontWeight: 800,
                }}
              >
                {dynamicStats.pendingCount}
              </span>
            </button>

            {/* Tab 2: Active DSA Network */}
            <button
              onClick={() => setActiveTab("active")}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                fontSize: "0.8125rem",
                fontWeight: activeTab === "active" ? 800 : 600,
                background: activeTab === "active" ? "#FFFFFF" : "transparent",
                color: activeTab === "active" ? "#065F46" : "#64748B",
                boxShadow: activeTab === "active" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                cursor: "pointer",
                transition: "all 0.15s ease",
                display: "flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              🤝 Active Directory
              <span
                style={{
                  fontSize: "0.68rem",
                  padding: "1px 7px",
                  borderRadius: 6,
                  background: activeTab === "active" ? "#10B981" : "#CBD5E1",
                  color: "#FFFFFF",
                  fontWeight: 800,
                }}
              >
                {dynamicStats.activeCount}
              </span>
            </button>

            {/* Tab 3: Commission & Payout Settlements */}
            <button
              onClick={() => setActiveTab("payouts")}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                fontSize: "0.8125rem",
                fontWeight: activeTab === "payouts" ? 800 : 600,
                background: activeTab === "payouts" ? "#FFFFFF" : "transparent",
                color: activeTab === "payouts" ? "#0d9488" : "#64748B",
                boxShadow: activeTab === "payouts" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                cursor: "pointer",
                transition: "all 0.15s ease",
                display: "flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              💰 Settlements & Payouts
            </button>

            {/* Tab 4: Rejected DSAs */}
            <button
              onClick={() => setActiveTab("rejected")}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                fontSize: "0.8125rem",
                fontWeight: activeTab === "rejected" ? 800 : 600,
                background: activeTab === "rejected" ? "#FFFFFF" : "transparent",
                color: activeTab === "rejected" ? "#991B1B" : "#64748B",
                boxShadow: activeTab === "rejected" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                cursor: "pointer",
                transition: "all 0.15s ease",
                display: "flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              🚫 Rejected Directory
              <span
                style={{
                  fontSize: "0.68rem",
                  padding: "1px 7px",
                  borderRadius: 6,
                  background: activeTab === "rejected" ? "#EF4444" : "#CBD5E1",
                  color: "#FFFFFF",
                  fontWeight: 800,
                }}
              >
                {dynamicStats.rejectedCount}
              </span>
            </button>
          </div>

          {/* Search Input */}
          <div style={{ position: "relative", flex: "1 1 240px", minWidth: 0 }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }}>⌕</span>
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="Search partner, agency, mobile, city, PAN…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Master Table */}
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ minWidth: 100 }}>DSA Code</th>
                <th style={{ minWidth: 220 }}>Agency & Key Personnel</th>
                <th style={{ minWidth: 160 }}>Contact & Verification</th>
                <th style={{ minWidth: 130 }}>Territory / City</th>
                {activeTab === "active" && <th style={{ minWidth: 150 }}>Disbursed Book</th>}
                {activeTab === "active" && <th style={{ minWidth: 160 }}>Commercial Terms</th>}
                {activeTab === "payouts" && <th style={{ minWidth: 180 }}>Settlement Bank & IFSC</th>}
                {activeTab === "payouts" && <th style={{ minWidth: 140 }}>Disbursed Book</th>}
                {activeTab === "payouts" && <th style={{ minWidth: 140 }}>DSA Commission</th>}
                {activeTab === "rejected" && <th style={{ minWidth: 240 }}>Rejection Reason & Audit Notes</th>}
                {activeTab === "rejected" && <th style={{ minWidth: 140 }}>Rejected At</th>}
                <th style={{ minWidth: 110 }}>Status</th>
                <th style={{ textAlign: "right", minWidth: 180, paddingRight: 18 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "48px 0", color: "#64748B" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                      <div className="spinner" style={{ width: 28, height: 28, border: "3px solid #E2E8F0", borderTopColor: "#0d9488", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                      <span>Loading DSA partner records…</span>
                    </div>
                  </td>
                </tr>
              ) : filteredPartners.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "52px 0", color: "#94A3B8" }}>
                    <div style={{ fontSize: "2.2rem", marginBottom: 8 }}>🔍</div>
                    <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "1rem" }}>
                      {activeTab === "pending"
                        ? "No pending DSA onboarding requests"
                        : activeTab === "active"
                          ? "No active DSA partners found"
                          : "No rejected DSA records found"}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "#64748B", marginTop: 4 }}>
                      All partner applications in this category have been processed.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPartners.map(p => {
                  const isPending = p.status === "PENDING";
                  const isActive = p.status === "ACTIVE";
                  const isRejected = p.status === "REJECTED";

                  return (
                    <tr key={p.id} style={{ transition: "background 0.12s ease" }}>
                      {/* 1. DSA Code */}
                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 800,
                            color: isPending ? "#B45309" : isActive ? "#065F46" : "#991B1B",
                            background: isPending ? "#FEF3C7" : isActive ? "#D1FAE5" : "#FEE2E2",
                            padding: "4px 8px",
                            borderRadius: 6,
                            display: "inline-block",
                            border: `1px solid ${isPending ? "rgba(245,158,11,0.3)" : isActive ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}`,
                          }}
                        >
                          {p.dsaCode}
                        </span>
                      </td>

                      {/* 2. Agency & Key Personnel */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.875rem", display: "flex", alignItems: "center", gap: 6 }}>
                            <span>🏛️</span>
                            <span>{p.agencyName}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", color: "#475569" }}>
                            <span style={{ fontWeight: 700 }}>👤 {p.name}</span>
                            {p.panNumber !== "—" && (
                              <span className="mono" style={{ background: "#F1F5F9", padding: "1px 5px", borderRadius: 4, fontSize: "0.68rem", fontWeight: 700 }}>
                                🪪 {p.panNumber}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 3. Contact & Verification */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span className="mono" style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1E293B" }}>
                            📞 {p.phone}
                          </span>
                          <span className="mono" style={{ fontSize: "0.7rem", color: "#64748B" }}>
                            ✉️ {p.email}
                          </span>
                        </div>
                      </td>

                      {/* 4. Territory / Location */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 1, fontSize: "0.75rem" }}>
                          <span style={{ fontWeight: 700, color: "#334155" }}>📍 {p.city}</span>
                          {p.state !== "—" && <span style={{ fontSize: "0.68rem", color: "#94A3B8" }}>{p.state} {p.pincode !== "—" ? `(${p.pincode})` : ""}</span>}
                        </div>
                      </td>

                      {/* 5. Disbursed Book (Active Tab) */}
                      {activeTab === "active" && (
                        <td
                          onClick={() => handleOpenDossier(p, "portfolio")}
                          style={{ cursor: "pointer", transition: "all 0.15s ease" }}
                          title="Click to view all leads sourced by this DSA"
                        >
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 2,
                              padding: "4px 8px",
                              borderRadius: 6,
                              background: "rgba(16, 185, 129, 0.04)",
                              border: "1px dashed rgba(16, 185, 129, 0.3)",
                            }}
                          >
                            <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.85rem" }}>
                              {fmt.curr(p.disbursedAmount)}
                            </span>
                            <span
                              style={{
                                fontSize: "0.68rem",
                                color: "#059669",
                                fontWeight: 800,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              📂 {p.sourcedLeadsCount} Leads ({fmt.curr(p.earnedCommission)} Comm.) ↗
                            </span>
                          </div>
                        </td>
                      )}

                      {/* 6. Commercial Terms (Active Tab) */}
                      {activeTab === "active" && (
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 800,
                                  background: "#f0fdfa",
                                  color: "#0d9488",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  border: "1px solid rgba(0, 67, 192,0.2)",
                                }}
                              >
                                {p.commissionPercentage}% Comm.
                              </span>
                              <span
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  background: "#F8FAFC",
                                  color: "#475569",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  border: "1px solid #E2E8F0",
                                }}
                              >
                                {p.billingCycleDays} Days
                              </span>
                            </div>
                            <button
                              onClick={() => handleOpenEditCommercials(p)}
                              style={{
                                background: "none",
                                border: "none",
                                color: "#0d9488",
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                cursor: "pointer",
                                padding: 0,
                                textAlign: "left",
                              }}
                            >
                              ✎ Edit Terms
                            </button>
                          </div>
                        </td>
                      )}

                      {/* 7. Settlements Tab: Bank & IFSC */}
                      {activeTab === "payouts" && (
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "0.75rem" }}>
                            <span style={{ fontWeight: 700, color: "#0F172A" }}>{p.bankName}</span>
                            <span className="mono" style={{ fontSize: "0.7rem", color: "#64748B" }}>
                              A/C: {p.bankAccountNumber} ({p.bankIfsc})
                            </span>
                          </div>
                        </td>
                      )}

                      {/* 8. Settlements Tab: Disbursed Book (Kitna Liya) */}
                      {activeTab === "payouts" && (
                        <td
                          onClick={() => handleOpenDossier(p, "portfolio")}
                          style={{ cursor: "pointer", transition: "all 0.15s ease" }}
                          title="Click to view all leads sourced by this DSA"
                        >
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 2,
                              padding: "4px 8px",
                              borderRadius: 6,
                              background: "rgba(16, 185, 129, 0.04)",
                              border: "1px dashed rgba(16, 185, 129, 0.3)",
                            }}
                          >
                            <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem" }}>
                              {fmt.curr(p.disbursedAmount)}
                            </span>
                            <span
                              style={{
                                fontSize: "0.68rem",
                                color: "#059669",
                                fontWeight: 800,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              📂 {p.sourcedLeadsCount} Sourced Loans ↗
                            </span>
                          </div>
                        </td>
                      )}

                      {/* 9. Settlements Tab: Accrued Commission & Paid Out */}
                      {activeTab === "payouts" && (
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <span style={{ fontWeight: 800, color: "#7C3AED", fontSize: "0.875rem" }}>
                              {fmt.curr(p.earnedCommission)} Accrued
                            </span>
                            <span style={{ fontSize: "0.68rem", color: (p.totalPaid || 0) > 0 ? "#059669" : "#64748B", fontWeight: 600 }}>
                              Paid: {fmt.curr(p.totalPaid || 0)} · {p.commissionPercentage}% Comm.
                            </span>
                          </div>
                        </td>
                      )}

                      {/* 9. Rejection Reason (Rejected Tab) */}
                      {activeTab === "rejected" && (
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 280 }}>
                            <span
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                background: "#FEF2F2",
                                color: "#DC2626",
                                padding: "2px 6px",
                                borderRadius: 4,
                                border: "1px solid rgba(239,68,68,0.2)",
                                width: "fit-content",
                              }}
                            >
                              ⚠️ {p.rejectionReason}
                            </span>
                            {p.rejectionRemarks && (
                              <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                                💬 {p.rejectionRemarks}
                              </span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* 10. Rejected At (Rejected Tab) */}
                      {activeTab === "rejected" && (
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "0.72rem" }}>
                            <span style={{ fontWeight: 700, color: "#334155" }}>{p.rejectedAt}</span>
                            <span style={{ color: "#94A3B8", fontSize: "0.68rem" }}>By: {p.rejectedBy || "Master Admin"}</span>
                          </div>
                        </td>
                      )}

                      {/* Status Badge */}
                      <td>
                        {isPending ? (
                          <span
                            style={{
                              background: "#FEF3C7",
                              color: "#B45309",
                              border: "1px solid rgba(245,158,11,0.3)",
                              padding: "3px 8px",
                              borderRadius: 6,
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            ⏳ PENDING
                          </span>
                        ) : isActive ? (
                          <span
                            style={{
                              background: "#ECFDF5",
                              color: "#059669",
                              border: "1px solid rgba(16,185,129,0.3)",
                              padding: "3px 8px",
                              borderRadius: 6,
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            ✓ ACTIVE
                          </span>
                        ) : (
                          <span
                            style={{
                              background: "#FEF2F2",
                              color: "#DC2626",
                              border: "1px solid rgba(239,68,68,0.3)",
                              padding: "3px 8px",
                              borderRadius: 6,
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            🚫 REJECTED
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: "right", paddingRight: 18 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                          {/* Pending Actions: Approve & Reject */}
                          {isPending && (
                            <>
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => handleOpenApprove(p)}
                                style={{
                                  fontSize: "0.75rem",
                                  padding: "6px 14px",
                                  background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                                  borderColor: "#059669",
                                  fontWeight: 800,
                                  boxShadow: "0 2px 6px rgba(5,150,105,0.25)",
                                }}
                              >
                                ✓ Approve
                              </button>

                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleOpenReject(p)}
                                style={{
                                  fontSize: "0.75rem",
                                  padding: "6px 10px",
                                  color: "#DC2626",
                                  borderColor: "rgba(239,68,68,0.3)",
                                  background: "#FEF2F2",
                                  fontWeight: 700,
                                }}
                              >
                                ✕ Reject
                              </button>
                            </>
                          )}

                          {/* 360° Partner View Button */}
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleOpenDossier(p)}
                            style={{ fontSize: "0.75rem", padding: "6px 10px", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}
                            title="View Partner Details"
                          >
                            👁️ View Details
                          </button>

                          {/* Active Actions: Password Reset */}
                          {isActive && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => setResetPassPartner(p)}
                              style={{ padding: "6px 8px", fontSize: "0.75rem" }}
                              title="Reset Login Password"
                            >
                              🔑
                            </button>
                          )}

                          {/* Rejected Re-evaluate */}
                          {isRejected && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => handleOpenApprove(p)}
                              style={{ fontSize: "0.72rem", padding: "5px 9px" }}
                              title="Re-open and Approve Partner"
                            >
                              ↺ Re-approve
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
      </div>

      {/* ─────────────────────────────────────────────────────────────
          1. APPROVAL & BANKING SETUP MODAL (INTERACTIVE FORM)
          ───────────────────────────────────────────────────────────── */}
      {approvingPartner && (
        <Modal
          title={`Approve DSA Partner: ${approvingPartner.agencyName}`}
          onClose={() => setApprovingPartner(null)}
          maxWidth={640}
        >
          <form onSubmit={handleSubmitApproval} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Header Notification Banner */}
            <div
              style={{
                padding: "12px 14px",
                background: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)",
                border: "1px solid rgba(16,185,129,0.3)",
                borderRadius: 8,
                fontSize: "0.8125rem",
                color: "#065F46",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span style={{ fontSize: "1.3rem" }}>🏦</span>
              <div>
                <strong>Set Settlement Account & Commercial Agreement</strong>
                <div style={{ fontSize: "0.72rem", color: "#047857", marginTop: 2 }}>
                  Entering IFSC auto-fetches Bank & Branch. Approving activates the partner for portal login.
                </div>
              </div>
            </div>

            {/* Partner Quick Summary */}
            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                padding: "10px 14px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                fontSize: "0.78rem",
              }}
            >
              <div>
                <span style={{ color: "#64748B" }}>Partner Name:</span>{" "}
                <strong>{approvingPartner.name}</strong>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Mobile:</span>{" "}
                <strong className="mono">{approvingPartner.phone}</strong>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Email:</span>{" "}
                <span className="mono">{approvingPartner.email}</span>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>PAN:</span>{" "}
                <strong className="mono">{approvingPartner.panNumber}</strong>
              </div>
            </div>

            {/* SECTION A: BANK SETTLEMENT ACCOUNT */}
            <div style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#0F172A", borderBottom: "1px solid #E2E8F0", paddingBottom: 6 }}>
              1. Settlement Bank Account Details
            </div>

            {/* IFSC Code Input with Instant Auto-Fetch */}
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Bank IFSC Code <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <div style={{ position: "relative" }}>
                <input
                  className="input mono"
                  style={{ textTransform: "uppercase", paddingRight: 40, letterSpacing: "0.08em" }}
                  placeholder="e.g. HDFC0000001, SBIN0000691"
                  value={approvalForm.bank_ifsc}
                  maxLength={11}
                  onChange={e => handleIfscChange(e.target.value)}
                  required
                />
                <div style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)" }}>
                  {ifscLoading && (
                    <div className="spinner" style={{ width: 16, height: 16, border: "2px solid #CBD5E1", borderTopColor: "#0d9488", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                  )}
                  {!ifscLoading && ifscValid === true && <span style={{ color: "#10B981", fontWeight: 800 }}>✓</span>}
                  {!ifscLoading && ifscValid === false && <span style={{ color: "#EF4444", fontWeight: 800 }}>✕</span>}
                </div>
              </div>
              {ifscMessage && (
                <div style={{ fontSize: "0.72rem", color: ifscValid ? "#059669" : "#DC2626", marginTop: 4, fontWeight: 600 }}>
                  {ifscMessage}
                </div>
              )}
            </div>

            {/* Auto-populated Bank & Branch */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Bank Name
                </label>
                <input
                  className="input"
                  placeholder="Auto-filled from IFSC"
                  value={approvalForm.bank_name}
                  onChange={e => setApprovalForm({ ...approvalForm, bank_name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Branch Name
                </label>
                <input
                  className="input"
                  placeholder="Auto-filled from IFSC"
                  value={approvalForm.bank_branch}
                  onChange={e => setApprovalForm({ ...approvalForm, bank_branch: e.target.value })}
                  required
                />
              </div>
            </div>

            {/* Account Number & Confirm Account Number */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Account Number <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <input
                  className="input mono"
                  placeholder="Enter Account Number"
                  value={approvalForm.bank_account_number}
                  onChange={e => setApprovalForm({ ...approvalForm, bank_account_number: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Confirm Account Number <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <input
                  className="input mono"
                  placeholder="Re-enter Account Number"
                  value={approvalForm.bank_account_confirm}
                  onChange={e => setApprovalForm({ ...approvalForm, bank_account_confirm: e.target.value })}
                  required
                />
              </div>
            </div>

            {/* Account Holder & Account Type */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Beneficiary Account Holder Name
                </label>
                <input
                  className="input"
                  value={approvalForm.bank_account_holder}
                  onChange={e => setApprovalForm({ ...approvalForm, bank_account_holder: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Account Type
                </label>
                <select
                  className="select"
                  value={approvalForm.bank_account_type}
                  onChange={e => setApprovalForm({ ...approvalForm, bank_account_type: e.target.value as any })}
                >
                  <option value="Current">Current</option>
                  <option value="Savings">Savings</option>
                </select>
              </div>
            </div>

            {/* SECTION B: COMMERCIAL & BILLING TERMS */}
            <div style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#0F172A", borderBottom: "1px solid #E2E8F0", paddingBottom: 6, marginTop: 4 }}>
              2. Commercial Agreement & Billing Cycle
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
              {/* Billing Cycle Days with "Days" Suffix Badge */}
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Billing Cycle Period <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <input
                    type="number"
                    className="input mono"
                    style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                    min={1}
                    max={365}
                    placeholder="Enter days (e.g. 15, 30)"
                    value={approvalForm.billing_cycle_days}
                    onChange={e => setApprovalForm({ ...approvalForm, billing_cycle_days: e.target.value })}
                    required
                  />
                  <span
                    style={{
                      background: "#F1F5F9",
                      border: "1px solid #CBD5E1",
                      borderLeft: "none",
                      borderTopRightRadius: 8,
                      borderBottomRightRadius: 8,
                      padding: "8px 14px",
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "#475569",
                    }}
                  >
                    Days
                  </span>
                </div>
                <div style={{ fontSize: "0.68rem", color: "#64748B", marginTop: 3 }}>
                  Settlement invoice frequency (e.g. 15, 30 days)
                </div>
              </div>

              {/* Commission Percentage with "%" Suffix Badge */}
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  Commission Rate <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <div style={{ display: "flex", alignItems: "center" }}>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    max={100}
                    className="input mono"
                    style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                    placeholder="Enter rate (e.g. 2.5, 3)"
                    value={approvalForm.commission_percentage}
                    onChange={e => setApprovalForm({ ...approvalForm, commission_percentage: e.target.value })}
                    required
                  />
                  <span
                    style={{
                      background: "#F1F5F9",
                      border: "1px solid #CBD5E1",
                      borderLeft: "none",
                      borderTopRightRadius: 8,
                      borderBottomRightRadius: 8,
                      padding: "8px 14px",
                      fontSize: "0.8125rem",
                      fontWeight: 800,
                      color: "#0d9488",
                    }}
                  >
                    %
                  </span>
                </div>
                <div style={{ fontSize: "0.68rem", color: "#64748B", marginTop: 3 }}>
                  Sourcing payout % on disbursed loan value
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12, borderTop: "1px solid #E2E8F0", paddingTop: 14 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setApprovingPartner(null)}
                disabled={submittingApproval}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ background: "linear-gradient(135deg, #059669 0%, #047857 100%)", borderColor: "#059669", fontWeight: 800 }}
                disabled={submittingApproval}
              >
                {submittingApproval ? "Activating Partner…" : "✓ Confirm & Approve DSA"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. REJECTION MODAL
          ───────────────────────────────────────────────────────────── */}
      {rejectingPartner && (
        <Modal
          title={`Reject Onboarding: ${rejectingPartner.agencyName}`}
          onClose={() => setRejectingPartner(null)}
          maxWidth={500}
        >
          <form onSubmit={handleSubmitRejection} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                padding: "12px",
                background: "#FEF2F2",
                border: "1px solid rgba(239,68,68,0.3)",
                borderRadius: 8,
                fontSize: "0.8125rem",
                color: "#991B1B",
              }}
            >
              ⚠️ Rejecting this application will prevent the partner from accessing the DSA portal and record the rejection in the audit directory.
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Primary Rejection Reason <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <select
                className="select"
                value={rejectForm.reason}
                onChange={e => setRejectForm({ ...rejectForm, reason: e.target.value })}
                required
              >
                <option value="Incomplete KYC / Invalid Business Documentation">Incomplete KYC / Invalid Business Documentation</option>
                <option value="PAN or GST Verification Mismatch">PAN or GST Verification Mismatch</option>
                <option value="Unserviceable Operational Geography / City">Unserviceable Operational Geography / City</option>
                <option value="Failed Background / Field Physical Verification">Failed Background / Field Physical Verification</option>
                <option value="Duplicate Partner Registration">Duplicate Partner Registration</option>
                <option value="Commercial Terms Unaligned">Commercial Terms Unaligned</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Detailed Remarks & Notes
              </label>
              <textarea
                className="input"
                rows={3}
                placeholder="Enter specific audit remarks regarding this rejection…"
                value={rejectForm.remarks}
                onChange={e => setRejectForm({ ...rejectForm, remarks: e.target.value })}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRejectingPartner(null)}
                disabled={submittingRejection}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ background: "#DC2626", borderColor: "#DC2626", fontWeight: 800 }}
                disabled={submittingRejection}
              >
                {submittingRejection ? "Rejecting…" : "Confirm Rejection"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────────────────────
          3. EDIT COMMERCIALS MODAL
          ───────────────────────────────────────────────────────────── */}
      {editingCommercials && (
        <Modal
          title={`Edit Agreement Terms: ${editingCommercials.agencyName}`}
          onClose={() => setEditingCommercials(null)}
          maxWidth={460}
        >
          <form onSubmit={handleSubmitCommercials} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Billing Cycle Period (Days) <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <div style={{ display: "flex", alignItems: "center" }}>
                <input
                  type="number"
                  className="input mono"
                  style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                  min={1}
                  max={365}
                  value={commercialForm.billing_cycle_days}
                  onChange={e => setCommercialForm({ ...commercialForm, billing_cycle_days: e.target.value })}
                  required
                />
                <span style={{ background: "#F1F5F9", border: "1px solid #CBD5E1", borderLeft: "none", borderTopRightRadius: 8, borderBottomRightRadius: 8, padding: "8px 14px", fontWeight: 700 }}>
                  Days
                </span>
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Commission Percentage (%) <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <div style={{ display: "flex", alignItems: "center" }}>
                <input
                  type="number"
                  step="any"
                  min={0}
                  max={100}
                  className="input mono"
                  style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                  value={commercialForm.commission_percentage}
                  onChange={e => setCommercialForm({ ...commercialForm, commission_percentage: e.target.value })}
                  required
                />
                <span style={{ background: "#F1F5F9", border: "1px solid #CBD5E1", borderLeft: "none", borderTopRightRadius: 8, borderBottomRightRadius: 8, padding: "8px 14px", fontWeight: 800, color: "#0d9488" }}>
                  %
                </span>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditingCommercials(null)}
                disabled={submittingCommercials}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submittingCommercials}
              >
                {submittingCommercials ? "Saving…" : "Save Commercials"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. PASSWORD RESET MODAL
          ───────────────────────────────────────────────────────────── */}
      {resetPassPartner && (
        <Modal
          title={`Reset Credentials: ${resetPassPartner.name}`}
          onClose={() => setResetPassPartner(null)}
          maxWidth={440}
        >
          <form onSubmit={handleSubmitPasswordReset} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                New Portal Login Password
              </label>
              <input
                className="input mono"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setResetPassPartner(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submittingResetPass}>
                {submittingResetPass ? "Updating…" : "Issue New Password"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─────────────────────────────────────────────────────────────
          5. EXECUTIVE PARTNER DETAILS MODAL
          ───────────────────────────────────────────────────────────── */}
      {selectedDossier && (
        <Modal
          title={`Partner Details: ${selectedDossier.agencyName}`}
          onClose={() => {
            setSelectedDossier(null);
            setDossierData(null);
          }}
          maxWidth={dossierTab === "portfolio" ? 1150 : 850}
        >
          {dossierLoading ? (
            <div style={{ textAlign: "center", padding: "48px 0", color: "#64748B" }}>
              <div className="spinner" style={{ width: 34, height: 34, margin: "0 auto 12px", border: "3px solid #E2E8F0", borderTopColor: "#0d9488", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              <span>Loading partner details and loan list...</span>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Executive Header Banner */}
              <div
                style={{
                  padding: "16px 20px",
                  borderRadius: 12,
                  background: "linear-gradient(135deg, #180D2E 0%, #130B24 50%, #0D0619 100%)",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="mono" style={{ fontSize: "0.72rem", background: "rgba(255,255,255,0.12)", color: "#C084FC", padding: "2px 8px", borderRadius: 4, fontWeight: 800 }}>
                      {selectedDossier.dsaCode}
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "#CBD5E1", fontWeight: 700 }}>
                      {selectedDossier.role}
                    </span>
                  </div>
                  <div style={{ fontSize: "1.25rem", fontWeight: 900, marginTop: 4 }}>
                    {selectedDossier.agencyName}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "#94A3B8", marginTop: 2 }}>
                    👤 {selectedDossier.name} · 📞 {selectedDossier.phone} · ✉️ {selectedDossier.email}
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <span
                    style={{
                      background: selectedDossier.status === "ACTIVE" ? "#10B981" : selectedDossier.status === "PENDING" ? "#F59E0B" : "#EF4444",
                      color: "#FFFFFF",
                      padding: "4px 12px",
                      borderRadius: 99,
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      display: "inline-block",
                    }}
                  >
                    ● {selectedDossier.status}
                  </span>
                  <div style={{ fontSize: "0.7rem", color: "#94A3B8", marginTop: 4 }}>
                    Joined: {selectedDossier.createdAt}
                  </div>
                </div>
              </div>

              {/* Dossier Navigation Tabs */}
              <div
                className="tabs-scroll"
                style={{
                  display: "flex",
                  borderBottom: "2px solid #E2E8F0",
                  gap: 8,
                  overflowX: "auto",
                  whiteSpace: "nowrap",
                }}
              >
                <button
                  onClick={() => setDossierTab("agency")}
                  style={{
                    padding: "8px 14px",
                    border: "none",
                    background: "none",
                    fontSize: "0.8125rem",
                    fontWeight: dossierTab === "agency" ? 800 : 600,
                    color: dossierTab === "agency" ? "#0d9488" : "#64748B",
                    borderBottom: dossierTab === "agency" ? "3px solid #0d9488" : "3px solid transparent",
                    marginBottom: -2,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  🏛️ Partner & ID Docs
                </button>
                <button
                  onClick={() => setDossierTab("bank")}
                  style={{
                    padding: "8px 14px",
                    border: "none",
                    background: "none",
                    fontSize: "0.8125rem",
                    fontWeight: dossierTab === "bank" ? 800 : 600,
                    color: dossierTab === "bank" ? "#0d9488" : "#64748B",
                    borderBottom: dossierTab === "bank" ? "3px solid #0d9488" : "3px solid transparent",
                    marginBottom: -2,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  🏦 Bank Account
                </button>
                <button
                  onClick={() => setDossierTab("contract")}
                  style={{
                    padding: "8px 14px",
                    border: "none",
                    background: "none",
                    fontSize: "0.8125rem",
                    fontWeight: dossierTab === "contract" ? 800 : 600,
                    color: dossierTab === "contract" ? "#0d9488" : "#64748B",
                    borderBottom: dossierTab === "contract" ? "3px solid #0d9488" : "3px solid transparent",
                    marginBottom: -2,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  📜 Commission & Terms
                </button>
                <button
                  onClick={() => setDossierTab("portfolio")}
                  style={{
                    padding: "8px 14px",
                    border: "none",
                    background: "none",
                    fontSize: "0.8125rem",
                    fontWeight: dossierTab === "portfolio" ? 800 : 600,
                    color: dossierTab === "portfolio" ? "#0d9488" : "#64748B",
                    borderBottom: dossierTab === "portfolio" ? "3px solid #0d9488" : "3px solid transparent",
                    marginBottom: -2,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  📊 Loans Brought by Partner
                  <span style={{ fontSize: "0.68rem", background: "#f0fdfa", color: "#0d9488", padding: "1px 6px", borderRadius: 99, fontWeight: 800 }}>
                    {dossierData?.leads?.length || 0}
                  </span>
                </button>
              </div>

              {/* ─────────────────────────────────────────────
                  DOSSIER TAB 1: AGENCY & KYC
                  ───────────────────────────────────────────── */}
              {dossierTab === "agency" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14 }}>
                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      👤 Partner Contact Details
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.8125rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Authorized Person:</span>
                        <strong style={{ color: "#0F172A" }}>{selectedDossier.name}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Designation / Role:</span>
                        <span>{selectedDossier.role}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Mobile Number:</span>
                        <strong className="mono">{selectedDossier.phone}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Official Email:</span>
                        <span className="mono">{selectedDossier.email}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Account Status:</span>
                        <span style={{ fontWeight: 800, color: selectedDossier.status === "ACTIVE" ? "#059669" : "#D97706" }}>
                          {selectedDossier.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      🏛️ Corporate Registration & Location
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.8125rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Business PAN:</span>
                        <strong className="mono" style={{ background: "#FFFFFF", padding: "1px 6px", borderRadius: 4, border: "1px solid #CBD5E1" }}>
                          {selectedDossier.panNumber}
                        </strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>GSTIN Number:</span>
                        <span className="mono">{selectedDossier.gstNumber}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Operational City:</span>
                        <strong>{selectedDossier.city}, {selectedDossier.state}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Pincode:</span>
                        <span className="mono">{selectedDossier.pincode}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Office Address:</span>
                        <span style={{ textAlign: "right", maxWidth: 180 }}>{selectedDossier.address}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─────────────────────────────────────────────
                  DOSSIER TAB 2: BANKING & SETTLEMENT
                  ───────────────────────────────────────────── */}
              {dossierTab === "bank" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14 }}>
                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      🏦 Beneficiary Account Particulars
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.8125rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Account Holder:</span>
                        <strong style={{ color: "#0F172A" }}>{selectedDossier.bankAccountHolder}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Account Number:</span>
                        <strong className="mono" style={{ background: "#f0fdfa", color: "#0d9488", padding: "1px 6px", borderRadius: 4 }}>
                          {selectedDossier.bankAccountNumber}
                        </strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Account Type:</span>
                        <span>{selectedDossier.bankAccountType} Account</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Settlement Status:</span>
                        <span style={{ color: "#059669", fontWeight: 800 }}>✓ Verified & Active for Payouts</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      🏛️ Bank & Branch Network
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.8125rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Bank Name:</span>
                        <strong style={{ color: "#0F172A" }}>{selectedDossier.bankName}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>IFSC Code:</span>
                        <strong className="mono">{selectedDossier.bankIfsc}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Branch Location:</span>
                        <span>{selectedDossier.bankBranch}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Clearing Mode:</span>
                        <span>NEFT / RTGS / IMPS Enabled</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─────────────────────────────────────────────
                  DOSSIER TAB 3: COMMERCIAL CONTRACT & SLA
                  ───────────────────────────────────────────── */}
              {dossierTab === "contract" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14 }}>
                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      📜 Sourcing Commission & Billing Terms
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.8125rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Sourcing Commission:</span>
                        <strong style={{ color: "#0d9488", fontSize: "1rem" }}>{selectedDossier.commissionPercentage}%</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Billing Cycle Frequency:</span>
                        <strong>{selectedDossier.billingCycleDays} Days</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Payout Calculation:</span>
                        <span>On Net Disbursed Loan Value</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Contract Status:</span>
                        <span style={{ color: "#059669", fontWeight: 800 }}>✓ Legally Binding</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      🛡️ Approval & Audit Governance
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.8125rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Approved By:</span>
                        <strong>{selectedDossier.approvedBy || "Master Admin"}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Approval Timestamp:</span>
                        <span>{selectedDossier.approvedAt || selectedDossier.createdAt}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Total Disbursed Volume:</span>
                        <strong>{fmt.curr(selectedDossier.disbursedAmount)}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "#64748B" }}>Earned Commission:</span>
                        <strong style={{ color: "#7C3AED" }}>{fmt.curr(selectedDossier.earnedCommission)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─────────────────────────────────────────────
                  DOSSIER TAB 4: SOURCED BORROWER PORTFOLIO & LEADS TABLE
                  ───────────────────────────────────────────── */}
              {dossierTab === "portfolio" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {/* Top 4 Summary Cards */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                      gap: 12,
                    }}
                  >
                    {/* 1. Total Sourced Leads */}
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderLeft: "4px solid #0d9488", borderRadius: 10, padding: "12px 16px" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#0d9488", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        📂 Sourced Leads
                      </div>
                      <div style={{ fontSize: "1.375rem", fontWeight: 900, color: "#0F172A", marginTop: 2 }}>
                        {filteredDossierLeads.length} Leads
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                        {portfolioCounts.disbursed} Disbursed · {portfolioCounts.inProcess} In Review
                      </div>
                    </div>

                    {/* 2. Total Disbursed */}
                    <div style={{ background: "#F0FDF4", border: "1px solid #DCFCE7", borderLeft: "4px solid #10B981", borderRadius: 10, padding: "12px 16px" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#059669", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        💸 Total Disbursed Book
                      </div>
                      <div style={{ fontSize: "1.375rem", fontWeight: 900, color: "#065F46", marginTop: 2 }}>
                        {fmt.curr(portfolioAggregates.totalDisbursed)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#047857", marginTop: 2 }}>
                        {filteredDossierLeads.filter((l: any) => Number(l.disbursedAmount || 0) > 0).length} Funded Loans
                      </div>
                    </div>

                    {/* 3. Total Repaid Book */}
                    <div style={{ background: "#FFFBEB", border: "1px solid #FEF3C7", borderLeft: "4px solid #F59E0B", borderRadius: 10, padding: "12px 16px" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#D97706", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        🔄 Total Repaid
                      </div>
                      <div style={{ fontSize: "1.375rem", fontWeight: 900, color: "#B45309", marginTop: 2 }}>
                        {fmt.curr(dossierData?.portfolioMetrics?.totalRepaidAmount || 0)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#92400E", marginTop: 2 }}>
                        Recovered / collected from borrowers
                      </div>
                    </div>

                    {/* 4. DSA Commission Earned */}
                    <div style={{ background: "#f0fdfa", border: "1px solid #F3E8FF", borderLeft: "4px solid #7C3AED", borderRadius: 10, padding: "12px 16px" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#7C3AED", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        💰 Commission Earned
                      </div>
                      <div style={{ fontSize: "1.375rem", fontWeight: 900, color: "#0d9488", marginTop: 2 }}>
                        {fmt.curr(portfolioAggregates.totalCommission)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#7C3AED", marginTop: 2 }}>
                        Rate: {selectedDossier.commissionPercentage}% Commission
                      </div>
                    </div>
                  </div>

                  {/* Filter Toolbar: Search, Status Tabs & Date Filters */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                      background: "#F8FAFC",
                      padding: "12px 14px",
                      borderRadius: 10,
                      border: "1px solid #E2E8F0",
                    }}
                  >
                    {/* Row 1: Search and Status Pills */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      {/* Status Pills */}
                      <div
                        className="tabs-scroll"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          overflowX: "auto",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setPortfolioStatus("all")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 20,
                            border: portfolioStatus === "all" ? "1px solid #0d9488" : "1px solid #CBD5E1",
                            background: portfolioStatus === "all" ? "#f0fdfa" : "#FFFFFF",
                            color: portfolioStatus === "all" ? "#0d9488" : "#475569",
                            fontSize: "0.75rem",
                            fontWeight: portfolioStatus === "all" ? 800 : 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          All ({portfolioCounts.all})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPortfolioStatus("DISBURSED")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 20,
                            border: portfolioStatus === "DISBURSED" ? "1px solid #10B981" : "1px solid #CBD5E1",
                            background: portfolioStatus === "DISBURSED" ? "#ECFDF5" : "#FFFFFF",
                            color: portfolioStatus === "DISBURSED" ? "#065F46" : "#475569",
                            fontSize: "0.75rem",
                            fontWeight: portfolioStatus === "DISBURSED" ? 800 : 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          ✓ Disbursed ({portfolioCounts.disbursed})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPortfolioStatus("IN_PROCESS")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 20,
                            border: portfolioStatus === "IN_PROCESS" ? "1px solid #8B5CF6" : "1px solid #CBD5E1",
                            background: portfolioStatus === "IN_PROCESS" ? "#f0fdfa" : "#FFFFFF",
                            color: portfolioStatus === "IN_PROCESS" ? "#0d9488" : "#475569",
                            fontSize: "0.75rem",
                            fontWeight: portfolioStatus === "IN_PROCESS" ? 800 : 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          ⚙️ In Credit / FCU ({portfolioCounts.inProcess})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPortfolioStatus("NEW")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 20,
                            border: portfolioStatus === "NEW" ? "1px solid #F59E0B" : "1px solid #CBD5E1",
                            background: portfolioStatus === "NEW" ? "#FEF3C7" : "#FFFFFF",
                            color: portfolioStatus === "NEW" ? "#92400E" : "#475569",
                            fontSize: "0.75rem",
                            fontWeight: portfolioStatus === "NEW" ? 800 : 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          ⏳ New Leads ({portfolioCounts.newLeads})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPortfolioStatus("REJECTED")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 20,
                            border: portfolioStatus === "REJECTED" ? "1px solid #EF4444" : "1px solid #CBD5E1",
                            background: portfolioStatus === "REJECTED" ? "#FEF2F2" : "#FFFFFF",
                            color: portfolioStatus === "REJECTED" ? "#991B1B" : "#475569",
                            fontSize: "0.75rem",
                            fontWeight: portfolioStatus === "REJECTED" ? 800 : 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          🚫 Rejected ({portfolioCounts.rejected})
                        </button>
                      </div>

                      {/* Search Box */}
                      <div style={{ position: "relative", minWidth: 240, flex: "1 1 200px" }}>
                        <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>⌕</span>
                        <input
                          className="input"
                          style={{ paddingLeft: 30, paddingRight: 28, height: 32, fontSize: "0.78rem" }}
                          placeholder="Search borrower, mobile, ref ID, city..."
                          value={portfolioSearch}
                          onChange={e => setPortfolioSearch(e.target.value)}
                        />
                        {portfolioSearch && (
                          <button
                            onClick={() => setPortfolioSearch("")}
                            style={{
                              position: "absolute",
                              right: 8,
                              top: "50%",
                              transform: "translateY(-50%)",
                              background: "none",
                              border: "none",
                              color: "#94A3B8",
                              cursor: "pointer",
                              padding: 2,
                              fontSize: "0.75rem",
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Date Filters & Summary Reset */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 8,
                        borderTop: "1px solid #E2E8F0",
                        paddingTop: 8,
                      }}
                    >
                      <DateRangeFilter
                        startDate={portfolioStartDate}
                        endDate={portfolioEndDate}
                        timeframe={portfolioTimeframe}
                        onChange={(s, e, tf) => {
                          setPortfolioStartDate(s);
                          setPortfolioEndDate(e);
                          setPortfolioTimeframe(tf);
                        }}
                        onReset={() => {
                          setPortfolioStartDate("");
                          setPortfolioEndDate("");
                          setPortfolioTimeframe("all");
                        }}
                        compact={true}
                        label="🗓️ Filter Leads by Date:"
                        totalCount={dossierData?.leads?.length || 0}
                        filteredCount={filteredDossierLeads.length}
                        itemLabel="Sourced Leads"
                      />

                      {(portfolioSearch || portfolioStatus !== "all" || portfolioStartDate || portfolioEndDate || portfolioTimeframe !== "all") && (
                        <button
                          type="button"
                          onClick={() => {
                            setPortfolioSearch("");
                            setPortfolioStatus("all");
                            setPortfolioStartDate("");
                            setPortfolioEndDate("");
                            setPortfolioTimeframe("all");
                          }}
                          style={{
                            background: "#f0fdfa",
                            border: "1px solid #99f6e4",
                            color: "#0d9488",
                            padding: "4px 10px",
                            borderRadius: 6,
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          ✕ Clear Lead Filters
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Sourced Leads Interactive Table */}
                  <div className="table-responsive" style={{ maxHeight: "420px", overflowY: "auto", border: "1px solid #E2E8F0", borderRadius: 8 }}>
                    <table className="admin-table" style={{ margin: 0 }}>
                      <thead style={{ position: "sticky", top: 0, zIndex: 10, background: "#F1F5F9" }}>
                        <tr>
                          <th style={{ minWidth: 120 }}># Ref / Lead ID</th>
                          <th style={{ minWidth: 190 }}>Borrower Profile</th>
                          <th style={{ minWidth: 130 }}>Applied / Product</th>
                          <th style={{ minWidth: 130 }}>Disbursed Amount</th>
                          <th style={{ minWidth: 100 }}>CIBIL Score</th>
                          <th style={{ minWidth: 120 }}>DSA Commission</th>
                          <th style={{ minWidth: 120 }}>Stage / Status</th>
                          <th style={{ minWidth: 110 }}>Applied Date</th>
                          <th style={{ minWidth: 100, textAlign: "right", paddingRight: 14 }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDossierLeads.length === 0 ? (
                          <tr>
                            <td colSpan={9} style={{ textAlign: "center", padding: "40px 0", color: "#64748B" }}>
                              <div style={{ fontSize: "1.8rem", marginBottom: 6 }}>🔍</div>
                              <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9rem" }}>
                                No Sourced Leads Found
                              </div>
                              <div style={{ fontSize: "0.75rem", color: "#94A3B8", marginTop: 2 }}>
                                No leads match your search criteria or date filter.
                              </div>
                              {(portfolioSearch || portfolioStatus !== "all" || portfolioStartDate || portfolioEndDate) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPortfolioSearch("");
                                    setPortfolioStatus("all");
                                    setPortfolioStartDate("");
                                    setPortfolioEndDate("");
                                    setPortfolioTimeframe("all");
                                  }}
                                  style={{
                                    marginTop: 10,
                                    background: "#0d9488",
                                    color: "#FFFFFF",
                                    border: "none",
                                    padding: "6px 14px",
                                    borderRadius: 6,
                                    fontSize: "0.75rem",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  Reset All Filters
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : (
                          filteredDossierLeads.map((l: any, idx: number) => {
                            const isDisbursed = (l.status || "").toUpperCase() === "DISBURSED" || (l.status || "").toUpperCase() === "COMPLETED" || (l.status || "").toUpperCase() === "CLOSED WON" || Number(l.disbursedAmount || 0) > 0;
                            const isRejected = (l.status || "").toUpperCase().includes("REJECT") || (l.status || "").toUpperCase().includes("DROP") || (l.status || "").toUpperCase().includes("DECLINE");
                            const isInCredit = (l.status || "").toUpperCase().includes("CREDIT") || (l.status || "").toUpperCase().includes("FCU") || (l.status || "").toUpperCase().includes("PROCESS") || (l.status || "").toUpperCase().includes("SANCTION");
                            const cibil = Number(l.creditScore || 0);

                            return (
                              <tr key={l.id || idx} style={{ transition: "background 0.15s ease" }}>
                                {/* 1. Lead ID */}
                                <td>
                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    <span
                                      className="mono"
                                      style={{
                                        fontWeight: 800,
                                        fontSize: "0.75rem",
                                        color: "#0d9488",
                                        background: "#f0fdfa",
                                        padding: "2px 6px",
                                        borderRadius: 4,
                                        border: "1px solid rgba(0, 67, 192, 0.15)",
                                        width: "fit-content",
                                      }}
                                    >
                                      {l.loanReferenceNo || `FL-LEAD-${l.id}`}
                                    </span>
                                  </div>
                                </td>

                                {/* 2. Borrower Details */}
                                <td>
                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    <strong style={{ fontSize: "0.8125rem", color: "#0F172A" }}>
                                      {l.contactName || "—"}
                                    </strong>
                                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.72rem", color: "#64748B" }}>
                                      <span className="mono" style={{ fontWeight: 600, color: "#1E293B" }}>
                                        📞 {l.phone || "—"}
                                      </span>
                                      {l.city && l.city !== "—" && (
                                        <span>📍 {l.city}</span>
                                      )}
                                    </div>
                                    {l.email && l.email !== "—" && (
                                      <span className="mono" style={{ fontSize: "0.68rem", color: "#94A3B8" }}>
                                        ✉️ {l.email}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* 3. Applied Amount & Product */}
                                <td>
                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem" }}>
                                      {fmt.curr(l.loanAmount)}
                                    </span>
                                    <span style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 600 }}>
                                      {l.productType || "Personal Loan"}
                                    </span>
                                  </div>
                                </td>

                                {/* 4. Disbursed Amount */}
                                <td>
                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    {Number(l.disbursedAmount || 0) > 0 ? (
                                      <>
                                        <span style={{ fontWeight: 900, color: "#059669", fontSize: "0.8125rem" }}>
                                          {fmt.curr(l.disbursedAmount)}
                                        </span>
                                        <span style={{ fontSize: "0.65rem", color: "#047857", fontWeight: 700 }}>
                                          ✓ Disbursed
                                        </span>
                                      </>
                                    ) : (
                                      <span style={{ fontSize: "0.75rem", color: "#94A3B8", fontStyle: "italic" }}>
                                        ₹0 (Pending)
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* 5. CIBIL Score */}
                                <td>
                                  {l.creditScore === "NTC (-1)" || cibil === -1 ? (
                                    <span className="mono" style={{ fontSize: "0.72rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#F5F3FF", color: "#6D28D9", border: "1px solid #DDD6FE" }}>
                                      NTC (-1)
                                    </span>
                                  ) : cibil > 0 && cibil < 300 ? (
                                    <span className="mono" title={l.cibilGrade || "Not Scored"} style={{ fontSize: "0.72rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#F5F3FF", color: "#6D28D9", border: "1px solid #DDD6FE" }}>
                                      Not Scored ({cibil})
                                    </span>
                                  ) : cibil >= 300 ? (
                                    <span
                                      className="mono"
                                      style={{
                                        fontSize: "0.72rem",
                                        fontWeight: 800,
                                        padding: "2px 6px",
                                        borderRadius: 4,
                                        background: cibil >= 750 ? "#ECFDF5" : cibil >= 650 ? "#FFFBEB" : "#FEF2F2",
                                        color: cibil >= 750 ? "#059669" : cibil >= 650 ? "#B45309" : "#DC2626",
                                        border: `1px solid ${cibil >= 750 ? "rgba(16,185,129,0.3)" : cibil >= 650 ? "rgba(245,158,11,0.3)" : "rgba(239,68,68,0.3)"}`,
                                      }}
                                    >
                                      {cibil}
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>—</span>
                                  )}
                                </td>

                                {/* 6. Commission */}
                                <td>
                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    <span style={{ fontWeight: 800, color: Number(l.commissionAmount || 0) > 0 ? "#7C3AED" : "#64748B", fontSize: "0.78rem" }}>
                                      {fmt.curr(l.commissionAmount || 0)}
                                    </span>
                                    <span style={{ fontSize: "0.65rem", color: "#94A3B8" }}>
                                      @{l.commissionRate || selectedDossier.commissionPercentage}%
                                    </span>
                                  </div>
                                </td>

                                {/* 7. Stage / Status Badge */}
                                <td>
                                  {isDisbursed ? (
                                    <span
                                      style={{
                                        background: "#ECFDF5",
                                        color: "#059669",
                                        border: "1px solid rgba(16,185,129,0.3)",
                                        padding: "2px 7px",
                                        borderRadius: 4,
                                        fontSize: "0.7rem",
                                        fontWeight: 800,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 3,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      ✓ DISBURSED
                                    </span>
                                  ) : isRejected ? (
                                    <span
                                      style={{
                                        background: "#FEF2F2",
                                        color: "#DC2626",
                                        border: "1px solid rgba(239,68,68,0.3)",
                                        padding: "2px 7px",
                                        borderRadius: 4,
                                        fontSize: "0.7rem",
                                        fontWeight: 800,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 3,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      ✕ REJECTED
                                    </span>
                                  ) : isInCredit ? (
                                    <span
                                      style={{
                                        background: "#f0fdfa",
                                        color: "#0d9488",
                                        border: "1px solid rgba(139, 92, 246,0.3)",
                                        padding: "2px 7px",
                                        borderRadius: 4,
                                        fontSize: "0.7rem",
                                        fontWeight: 800,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 3,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      ⚙️ {l.status || "IN CREDIT"}
                                    </span>
                                  ) : (
                                    <span
                                      style={{
                                        background: "#FFFBEB",
                                        color: "#B45309",
                                        border: "1px solid rgba(245,158,11,0.3)",
                                        padding: "2px 7px",
                                        borderRadius: 4,
                                        fontSize: "0.7rem",
                                        fontWeight: 800,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 3,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      ⏳ {l.status || "NEW LEAD"}
                                    </span>
                                  )}
                                </td>

                                {/* 8. Application Date */}
                                <td>
                                  <span style={{ fontSize: "0.72rem", color: "#475569", whiteSpace: "nowrap" }}>
                                    {l.createdAt || l.disbursedAt || "—"}
                                  </span>
                                </td>

                                {/* 9. Action: Inspect Profile */}
                                <td style={{ textAlign: "right", paddingRight: 14 }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedDossier(null);
                                      navigate(`/customers?search=${encodeURIComponent(l.phone || l.contactName || "")}`);
                                    }}
                                    className="btn btn-secondary btn-sm"
                                    style={{
                                      fontSize: "0.7rem",
                                      padding: "4px 8px",
                                      fontWeight: 700,
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 3,
                                    }}
                                    title="Open Customer Profile"
                                  >
                                    👤 Inspect
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

export default DSAPage;
