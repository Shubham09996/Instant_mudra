import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  fcuService,
  FCULeadItem,
  FCUOfficer,
  FCUCommandCenterData
} from "../services/fcuService";
import { Modal } from "../components/common/Modal";
import { Bdg } from "../components/common/Badge";
import { fmt } from "../utils/formatters";
import { DateRangeFilter } from "../components/common/DateRangeFilter";
import { parseCustomerISTDateKey } from "../utils/dateUtils";

export function FCUPage() {
  const navigate = useNavigate();

  // Primary Data State
  const [data, setData] = useState<FCUCommandCenterData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Active Tab: "applications" | "sanction_hold" | "sent_to_sanction" | "disbursed" | "rejected" | "all_leads" | "staff"
  const [activeTab, setActiveTab] = useState<
    "applications" | "sanction_hold" | "sent_to_sanction" | "disbursed" | "rejected" | "all_leads" | "staff"
  >("applications");

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [officerFilter, setOfficerFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 20;

  // Date range filters
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [timeframe, setTimeframe] = useState<string>("all");

  const isDateInRange = (dateVal: any, start: string, end: string) => {
    if (!start && !end) return true;
    const key = parseCustomerISTDateKey(dateVal);
    if (!key) return false;
    const normStart = start ? (parseCustomerISTDateKey(start) || start.trim()) : "";
    const normEnd = end ? (parseCustomerISTDateKey(end) || end.trim()) : "";
    if (normStart && key < normStart) return false;
    if (normEnd && key > normEnd) return false;
    return true;
  };

  // Modals State
  const [assignModalLead, setAssignModalLead] = useState<FCULeadItem | null>(null);
  const [targetOfficerId, setTargetOfficerId] = useState<string>("");
  const [assignNotes, setAssignNotes] = useState<string>("");
  const [assignSubmitting, setAssignSubmitting] = useState<boolean>(false);

  const [approveModalLead, setApproveModalLead] = useState<FCULeadItem | null>(null);
  const [approveSubmitting, setApproveSubmitting] = useState<boolean>(false);

  const [holdModalLead, setHoldModalLead] = useState<FCULeadItem | null>(null);
  const [holdReason, setHoldReason] = useState<string>("Document clarity issue / Additional KYC required");
  const [holdSubmitting, setHoldSubmitting] = useState<boolean>(false);

  const [rejectModalLead, setRejectModalLead] = useState<FCULeadItem | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("Fraud / Document verification failed");
  const [rejectSubmitting, setRejectSubmitting] = useState<boolean>(false);

  const [dossierLead, setDossierLead] = useState<FCULeadItem | null>(null);

  const [resetPassOfficer, setResetPassOfficer] = useState<FCUOfficer | null>(null);
  const [newPassword, setNewPassword] = useState<string>(`FriendlySalary@${new Date().getFullYear()}`);
  const [resetPassSubmitting, setResetPassSubmitting] = useState<boolean>(false);

  const [copiedText, setCopiedText] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const copyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    showToast(`📋 Copied ${label}: ${text}`);
    setTimeout(() => setCopiedText(null), 2000);
  };

  // Load Data
  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    try {
      const res = await fcuService.getCommandCenter();
      if (res) {
        setData(res);
      }
      const now = new Date();
      setLastRefreshed(
        now.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true
        })
      );
    } catch (err) {
      console.error("[FCUPage loadData error]:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Auto-polling interval (pauses when tab minimized)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (document.hidden) return;
      loadData(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadData]);

  // Reset page to 1 on tab or filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, officerFilter]);

  // Classification Helpers (Strictly mutually exclusive)
  const isRejected = (item: any) => {
    if (!item) return false;
    if (typeof item === "string") {
      const s = item.toLowerCase();
      return s.includes("reject") || s.includes("fraud") || s.includes("failed") || s.includes("decline");
    }
    const cat = item.fcuCategory || "";
    if (cat === "FCU_REJECTED" || cat === "CREDIT_REJECTED") return true;
    const s = String(item.stage || item.rawStatus || item.fcuStatus || "").trim().toLowerCase();
    return s.includes("reject") || s.includes("fraud") || s.includes("failed") || s.includes("decline");
  };

  const isDisbursed = (item: any) => {
    if (!item || isRejected(item)) return false;
    if (typeof item === "string") {
      return item.toLowerCase().includes("disburs");
    }
    const cat = item.fcuCategory || "";
    if (cat === "DISBURSED") return true;
    const s = String(item.stage || item.rawStatus || "").trim().toLowerCase();
    return s.includes("disburs");
  };

  const isDocApproved = (item: any) => {
    if (!item || isRejected(item) || isDisbursed(item)) return false;
    if (typeof item === "string") {
      const s = item.toLowerCase();
      return s.includes("approved") || s.includes("sent to sanction") || s.includes("sent_to_sanction") || s.includes("sent to credit") || s.includes("sent_to_credit") || s.includes("verified");
    }
    const cat = item.fcuCategory || "";
    if (cat === "FCU_APPROVED" || cat === "SENT_TO_SANCTION" || cat === "CREDIT_APPROVED") return true;
    const s = String(item.stage || item.rawStatus || item.fcuStatus || "").trim().toLowerCase();
    return s.includes("sent to sanction") || s.includes("sent_to_sanction") || s.includes("approved") || s.includes("sent to credit") || s.includes("sent_to_credit") || s.includes("verified") || s.includes("enach") || s.includes("agreement") || s.includes("video_kyc");
  };

  const isHold = (item: any) => {
    if (!item || isRejected(item) || isDisbursed(item) || isDocApproved(item)) return false;
    if (typeof item === "string") {
      return item.toLowerCase().includes("hold");
    }
    const cat = item.fcuCategory || "";
    if (cat === "FCU_HOLD" || cat === "SANCTION_HOLD" || cat === "CREDIT_HOLD") return true;
    const s = String(item.stage || item.rawStatus || item.fcuStatus || "").trim().toLowerCase();
    return s.includes("hold");
  };

  const isPendingApp = (item: any) => {
    if (!item || isRejected(item) || isDisbursed(item) || isDocApproved(item) || isHold(item)) return false;
    if (typeof item === "string") {
      const s = item.toLowerCase();
      return s.includes("sent to credit") || s.includes("sent_to_credit") || s.includes("sent to fcu") || s.includes("sent_to_fcu") || s.includes("new lead") || s === "pending" || s === "new_lead";
    }
    const cat = item.fcuCategory || "";
    if (cat === "SENT_TO_FCU" || cat === "SENT_TO_CREDIT") return true;
    const s = String(item.stage || item.rawStatus || "").trim().toLowerCase();
    return s.includes("sent to credit") || s.includes("sent_to_credit") || s.includes("sent to fcu") || s.includes("sent_to_fcu") || s.includes("new lead") || s === "pending" || s === "new_lead";
  };

  const isDateFiltered = Boolean(startDate || endDate || (timeframe && timeframe !== "all"));

  const dateFilteredQueue = useMemo(() => {
    const allQ = data?.queue || [];
    if (!isDateFiltered) return allQ;
    return allQ.filter((item: any) => {
      // Canonical FCU event date: stageDate / fcu_assigned_at / created_at (NEVER generic updated_at)
      const targetDate = item.stageDate || item.fcu_assigned_at || item.created_at || item.createdAt;
      return isDateInRange(targetDate, startDate, endDate);
    });
  }, [data?.queue, isDateFiltered, startDate, endDate]);

  // Filtered Queue
  const filteredQueue = useMemo(() => {
    return dateFilteredQueue.filter((item) => {
      // 1. Tab stage filter
      let matchesTab = true;
      if (activeTab === "applications") {
        matchesTab = isPendingApp(item);
      } else if (activeTab === "sanction_hold" || (activeTab as any) === "fcu_hold") {
        matchesTab = isHold(item);
      } else if (activeTab === "sent_to_sanction" || (activeTab as any) === "fcu_approved") {
        matchesTab = isDocApproved(item);
      } else if (activeTab === "disbursed") {
        matchesTab = isDisbursed(item);
      } else if (activeTab === "rejected") {
        matchesTab = isRejected(item);
      } else if (activeTab === "all_leads") {
        matchesTab = true;
      }

      if (!matchesTab) return false;

      // 2. Officer filter
      let matchesOfficer = true;
      if (officerFilter === "unassigned") {
        matchesOfficer = !item.reviewedBy || item.officerName === "Unassigned";
      } else if (officerFilter !== "all") {
        matchesOfficer =
          String(item.reviewedBy) === String(officerFilter) ||
          item.officerName?.toLowerCase() === officerFilter.toLowerCase();
      }

      if (!matchesOfficer) return false;

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          item.name?.toLowerCase().includes(q) ||
          item.mobile?.includes(q) ||
          item.leadNumber?.toLowerCase().includes(q) ||
          item.appNumber?.toLowerCase().includes(q) ||
          item.pan?.toLowerCase().includes(q) ||
          item.employer?.toLowerCase().includes(q) ||
          item.city?.toLowerCase().includes(q);

        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [dateFilteredQueue, activeTab, officerFilter, searchQuery]);

  // Pagination calculation
  const totalEntries = filteredQueue.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedQueue = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredQueue.slice(start, start + PAGE_SIZE);
  }, [filteredQueue, safeCurrentPage]);

  // Overall KPI counts from dateFilteredQueue
  const kpis = useMemo(() => {
    const q = dateFilteredQueue;
    const total = q.length;
    const pending = q.filter(isPendingApp).length;
    const hold = q.filter(isHold).length;
    const approved = q.filter(isDocApproved).length;
    const disbursed = q.filter(isDisbursed).length;
    const rejected = q.filter(isRejected).length;

    return {
      total,
      pending,
      hold,
      approved,
      disbursed,
      rejected
    };
  }, [dateFilteredQueue]);

  // Action Handlers
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalLead) return;
    setAssignSubmitting(true);
    try {
      const selectedOff = data?.roster.find(
        (o) => String(o.dbId || o.id) === String(targetOfficerId) || o.name === targetOfficerId
      );
      const officerDisplayName =
        targetOfficerId === "unassigned" || !targetOfficerId
          ? null
          : selectedOff
            ? selectedOff.name
            : targetOfficerId;

      const ok = await fcuService.assignOfficer(
        assignModalLead.workflowId,
        officerDisplayName,
        assignNotes.trim()
      );
      if (ok) {
        showToast(
          `✅ Lead ${assignModalLead.leadNumber} assigned to ${officerDisplayName || "Unassigned"}!`
        );
        setAssignModalLead(null);
        loadData(true);
      } else {
        alert("Failed to assign FCU officer. Please try again.");
      }
    } catch (err) {
      console.error("Assign error:", err);
      alert("Error occurred while assigning officer.");
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveModalLead) return;
    setApproveSubmitting(true);
    try {
      const ok = await fcuService.approveToCredit(approveModalLead.workflowId, "Branch Manager");
      if (ok) {
        showToast(`🚀 Case ${approveModalLead.leadNumber} verified & forwarded to Sanction Desk!`);
        setApproveModalLead(null);
        loadData(true);
      } else {
        alert("Failed to approve case. Please try again.");
      }
    } catch (err) {
      console.error("Approve error:", err);
      alert("Error occurred while approving case.");
    } finally {
      setApproveSubmitting(false);
    }
  };

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdModalLead) return;
    setHoldSubmitting(true);
    try {
      const ok = await fcuService.putOnHold(holdModalLead.workflowId, holdReason.trim());
      if (ok) {
        showToast(`⏳ Case ${holdModalLead.leadNumber} placed on Sanction Hold!`);
        setHoldModalLead(null);
        loadData(true);
      } else {
        alert("Failed to put case on hold.");
      }
    } catch (err) {
      console.error("Hold error:", err);
      alert("Error occurred while placing on hold.");
    } finally {
      setHoldSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalLead) return;
    setRejectSubmitting(true);
    try {
      const ok = await fcuService.rejectCase(rejectModalLead.workflowId, rejectReason.trim());
      if (ok) {
        showToast(`❌ Case ${rejectModalLead.leadNumber} rejected by Credit Underwriting!`);
        setRejectModalLead(null);
        loadData(true);
      } else {
        alert("Failed to reject case.");
      }
    } catch (err) {
      console.error("Reject error:", err);
      alert("Error occurred while rejecting case.");
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassOfficer) return;
    if (!newPassword.trim()) {
      alert("Please enter a valid password.");
      return;
    }
    setResetPassSubmitting(true);
    try {
      const ok = await fcuService.resetPassword(resetPassOfficer.dbId, newPassword.trim());
      if (ok) {
        showToast(`🔑 Password updated for ${resetPassOfficer.name}!`);
        setResetPassOfficer(null);
      } else {
        alert("Failed to reset password.");
      }
    } catch (err) {
      console.error("Reset pass error:", err);
      alert("Error occurred while resetting password.");
    } finally {
      setResetPassSubmitting(false);
    }
  };

  const handleToggleOfficerStatus = async (officer: FCUOfficer) => {
    const newStatus = officer.status === "active" ? "inactive" : "active";
    const ok = await fcuService.updateStaffStatus(officer.dbId, newStatus);
    if (ok) {
      showToast(`Updated ${officer.name}'s status to ${newStatus}`);
      loadData(true);
    } else {
      alert("Failed to update status.");
    }
  };

  return (
    <div className="page" style={{ padding: "clamp(12px, 2.5vw, 28px)", background: "#F8FAFC", minHeight: "100vh" }}>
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
            borderRadius: 8,
            boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            fontSize: "0.875rem",
            fontWeight: 600,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 10,
            animation: "slideIn 0.2s ease-out"
          }}
        >
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header Banner */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: 22,
          flexWrap: "wrap",
          gap: 16
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: "linear-gradient(135deg, #7C3AED 0%, #4F46E5 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.25rem",
                color: "#FFFFFF",
                boxShadow: "0 4px 12px rgba(124, 58, 237, 0.25)"
              }}
            >
              🛡️
            </div>
            <div>
              <h1
                style={{
                  fontSize: "1.45rem",
                  fontWeight: 900,
                  color: "#0F172A",
                  margin: 0,
                  letterSpacing: "-0.02em"
                }}
              >
                Credit Underwriting &amp; Verification Unit
              </h1>
              <div style={{ fontSize: "0.8125rem", color: "#64748B", marginTop: 2 }}>
                Live KYC, Document &amp; Income Verification awaiting sourced directly from the master leads database.
              </div>
            </div>
          </div>
        </div>

        {/* Live Status & Refresh Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              padding: "6px 12px",
              borderRadius: 8,
              fontSize: "0.75rem",
              color: "#475569"
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: refreshing ? "#F59E0B" : "#10B981",
                display: "inline-block"
              }}
            />
            <span>{refreshing ? "Refreshing..." : "Connected to Leads DB"}</span>
            {lastRefreshed && <span style={{ color: "#94A3B8" }}>· {lastRefreshed}</span>}
          </div>

          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: "0.75rem",
              color: "#475569",
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              padding: "6px 12px",
              borderRadius: 8,
              cursor: "pointer",
              userSelect: "none"
            }}
          >
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              style={{ cursor: "pointer" }}
            />
            <span>Auto-poll (15s)</span>
          </label>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadData(false)}
            disabled={refreshing}
            style={{ padding: "6px 14px", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <span>🔄</span>
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
          gap: 12,
          marginBottom: 20
        }}
      >
        {/* 1. Total Leads */}
        <div
          onClick={() => setActiveTab("all_leads")}
          style={{
            background: "#FFFFFF",
            border: activeTab === "all_leads" ? "2px solid #7C3AED" : "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>
              Total Leads
            </span>
            <span style={{ fontSize: "0.625rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#F5F3FF", color: "#7C3AED" }}>
              ALL
            </span>
          </div>
          <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#0F172A", marginTop: 4, fontFamily: "var(--mono)" }}>
            {kpis.total}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            In Leads Table
          </div>
        </div>

        {/* 2. Applications (Pending) */}
        <div
          onClick={() => setActiveTab("applications")}
          style={{
            background: "#FFFFFF",
            border: activeTab === "applications" ? "2px solid #2563EB" : "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>
              Applications
            </span>
            <span style={{ fontSize: "0.625rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#EFF6FF", color: "#2563EB" }}>
              PENDING
            </span>
          </div>
          <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#2563EB", marginTop: 4, fontFamily: "var(--mono)" }}>
            {kpis.pending}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Awaiting Credit Check
          </div>
        </div>

        {/* 3. Sanction Hold */}
        <div
          onClick={() => setActiveTab("sanction_hold")}
          style={{
            background: "#FFFFFF",
            border: activeTab === "sanction_hold" ? "2px solid #D97706" : "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>
              Sanction Hold
            </span>
            <span style={{ fontSize: "0.625rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#FEF3C7", color: "#D97706" }}>
              ON HOLD
            </span>
          </div>
          <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#D97706", marginTop: 4, fontFamily: "var(--mono)" }}>
            {kpis.hold}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Need Customer Docs / Appraisal
          </div>
        </div>

        {/* 4. Sent to Sanction */}
        <div
          onClick={() => setActiveTab("sent_to_sanction")}
          style={{
            background: "#FFFFFF",
            border: activeTab === "sent_to_sanction" ? "2px solid #059669" : "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>
              Sent to Sanction
            </span>
            <span style={{ fontSize: "0.625rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#ECFDF5", color: "#059669" }}>
              APPROVED
            </span>
          </div>
          <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#059669", marginTop: 4, fontFamily: "var(--mono)" }}>
            {kpis.approved}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Forwarded to Sanction Team
          </div>
        </div>

        {/* 5. Disbursed */}
        <div
          onClick={() => setActiveTab("disbursed")}
          style={{
            background: "#FFFFFF",
            border: activeTab === "disbursed" ? "2px solid #0D9488" : "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>
              Disbursed
            </span>
            <span style={{ fontSize: "0.625rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#CCFBF1", color: "#0D9488" }}>
              TRANSFERRED
            </span>
          </div>
          <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#0D9488", marginTop: 4, fontFamily: "var(--mono)" }}>
            {kpis.disbursed}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Successfully Disbursed
          </div>
        </div>

        {/* 6. Rejected / Closed */}
        <div
          onClick={() => setActiveTab("rejected")}
          style={{
            background: "#FFFFFF",
            border: activeTab === "rejected" ? "2px solid #DC2626" : "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "14px 16px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>
              Rejected / Fraud
            </span>
            <span style={{ fontSize: "0.625rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: "#FEF2F2", color: "#DC2626" }}>
              REJECTED
            </span>
          </div>
          <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#DC2626", marginTop: 4, fontFamily: "var(--mono)" }}>
            {kpis.rejected}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Declined or Fraud
          </div>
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
          totalCount={data?.queue?.length || 0}
          filteredCount={filteredQueue.length}
          itemLabel="FCU Leads"
        />
      </div>

      {/* Main Card Container with Tabs */}
      <div className="card" style={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", overflow: "hidden" }}>
        {/* Navigation Tabs Header */}
        <div style={{ padding: "0 clamp(12px, 2vw, 24px)", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
          <div className="tabs tabs-scroll" style={{ borderBottom: "none", marginBottom: 0 }}>
            {/* 1. Applications */}
            <button
              type="button"
              className={`tab${activeTab === "applications" ? " on" : ""}`}
              onClick={() => setActiveTab("applications")}
            >
              Applications{" "}
              <span
                style={{
                  background: activeTab === "applications" ? "#2563EB" : "#E2E8F0",
                  color: activeTab === "applications" ? "#FFFFFF" : "#475569",
                  marginLeft: 6,
                  padding: "2px 7px",
                  borderRadius: 10,
                  fontSize: "0.7rem",
                  fontWeight: 800
                }}
              >
                {kpis.pending}
              </span>
            </button>

            {/* 2. Sanction Hold */}
            <button
              type="button"
              className={`tab${activeTab === "sanction_hold" ? " on" : ""}`}
              onClick={() => setActiveTab("sanction_hold")}
            >
              Sanction Hold{" "}
              <span
                style={{
                  background: activeTab === "sanction_hold" ? "#D97706" : "#E2E8F0",
                  color: activeTab === "sanction_hold" ? "#FFFFFF" : "#475569",
                  marginLeft: 6,
                  padding: "2px 7px",
                  borderRadius: 10,
                  fontSize: "0.7rem",
                  fontWeight: 800
                }}
              >
                {kpis.hold}
              </span>
            </button>

            {/* 3. Sent to Sanction */}
            <button
              type="button"
              className={`tab${activeTab === "sent_to_sanction" ? " on" : ""}`}
              onClick={() => setActiveTab("sent_to_sanction")}
            >
              Sent to Sanction{" "}
              <span
                style={{
                  background: activeTab === "sent_to_sanction" ? "#059669" : "#E2E8F0",
                  color: activeTab === "sent_to_sanction" ? "#FFFFFF" : "#475569",
                  marginLeft: 6,
                  padding: "2px 7px",
                  borderRadius: 10,
                  fontSize: "0.7rem",
                  fontWeight: 800
                }}
              >
                {kpis.approved}
              </span>
            </button>

            {/* 4. Disbursed */}
            <button
              type="button"
              className={`tab${activeTab === "disbursed" ? " on" : ""}`}
              onClick={() => setActiveTab("disbursed")}
            >
              Disbursed{" "}
              <span
                style={{
                  background: activeTab === "disbursed" ? "#0D9488" : "#E2E8F0",
                  color: activeTab === "disbursed" ? "#FFFFFF" : "#475569",
                  marginLeft: 6,
                  padding: "2px 7px",
                  borderRadius: 10,
                  fontSize: "0.7rem",
                  fontWeight: 800
                }}
              >
                {kpis.disbursed}
              </span>
            </button>

            {/* 5. Rejected / Closed */}
            <button
              type="button"
              className={`tab${activeTab === "rejected" ? " on" : ""}`}
              onClick={() => setActiveTab("rejected")}
            >
              Rejected / Closed{" "}
              <span
                style={{
                  background: activeTab === "rejected" ? "#DC2626" : "#E2E8F0",
                  color: activeTab === "rejected" ? "#FFFFFF" : "#475569",
                  marginLeft: 6,
                  padding: "2px 7px",
                  borderRadius: 10,
                  fontSize: "0.7rem",
                  fontWeight: 800
                }}
              >
                {kpis.rejected}
              </span>
            </button>

            {/* 6. All Leads */}
            <button
              type="button"
              className={`tab${activeTab === "all_leads" ? " on" : ""}`}
              onClick={() => setActiveTab("all_leads")}
            >
              All Leads ({kpis.total})
            </button>

            {/* 7. Staff Passwords & Access */}
            <button
              type="button"
              className={`tab${activeTab === "staff" ? " on" : ""}`}
              onClick={() => setActiveTab("staff")}
            >
              Staff Passwords &amp; Access ({data?.roster?.length || 0})
            </button>
          </div>
        </div>

        {/* Tab Content Body */}
        <div style={{ padding: "clamp(12px, 2vw, 24px)" }}>
          {/* QUEUE VIEWS (Applications, Hold, Approved, Disbursed, Rejected, All Leads) */}
          {activeTab !== "staff" && (
            <div>
              {/* Top Filter Bar */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                  flexWrap: "wrap",
                  gap: 12,
                  background: "#F8FAFC",
                  padding: "12px 16px",
                  borderRadius: 10,
                  border: "1px solid #E2E8F0"
                }}
              >
                {/* Left: Queue Title and Count */}
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                    Showing:{" "}
                    <strong style={{ color: "#7C3AED" }}>
                      {activeTab === "applications"
                        ? "Applications (Pending Credit Check)"
                        : activeTab === "sanction_hold" || (activeTab as any) === "fcu_hold"
                          ? "Sanction Hold Awaiting"
                          : activeTab === "sent_to_sanction" || (activeTab as any) === "fcu_approved"
                            ? "Sent to Sanction Desk"
                            : activeTab === "disbursed"
                              ? "Disbursed Loans"
                              : activeTab === "rejected"
                                ? "Declined Applications"
                                : "All Leads"}
                    </strong>
                  </span>
                  <span
                    style={{
                      background: "#F5F3FF",
                      color: "#7C3AED",
                      border: "1px solid #DDD6FE",
                      padding: "2px 8px",
                      borderRadius: 10,
                      fontSize: "0.75rem",
                      fontWeight: 800
                    }}
                  >
                    {filteredQueue.length} Cases
                  </span>
                </div>

                {/* Right: Officer Filter & Search Box */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  {/* Officer Dropdown */}
                  <select
                    value={officerFilter}
                    onChange={(e) => setOfficerFilter(e.target.value)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: "0.8125rem",
                      fontWeight: 600,
                      background: "#FFFFFF",
                      color: "#1E293B"
                    }}
                  >
                    <option value="all">👥 All Credit Staff ({data?.roster?.length || 0})</option>
                    <option value="unassigned">⚠️ Unassigned Cases</option>
                    {(data?.roster || []).map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name} ({r.assigned || 0} leads)
                      </option>
                    ))}
                  </select>

                  {/* Search Input */}
                  <div style={{ position: "relative" }}>
                    <input
                      type="text"
                      placeholder="Search lead ID, name, mobile, PAN..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{
                        padding: "6px 28px 6px 12px",
                        borderRadius: 6,
                        border: "1px solid #CBD5E1",
                        fontSize: "0.8125rem",
                        width: 260,
                        background: "#FFFFFF"
                      }}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        style={{
                          position: "absolute",
                          right: 8,
                          top: "50%",
                          transform: "translateY(-50%)",
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          color: "#94A3B8",
                          fontSize: "0.85rem",
                          padding: 0,
                          lineHeight: 1
                        }}
                        title="Clear search"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Master FCU Table */}
              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Lead ID / App ID</th>
                      <th>Customer &amp; City</th>
                      <th>Mobile</th>
                      <th>KYC Checks (PAN / Aadhaar)</th>
                      <th>Job / Monthly Income</th>
                      <th>Loan Applied</th>
                      <th>Field Verification</th>
                      <th>Credit Reviewer</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={10} style={{ textAlign: "center", padding: 40, color: "#64748B" }}>
                          <div style={{ fontSize: "1.2rem", marginBottom: 6 }}>⏳</div>
                          <div>Loading FCU records from leads database...</div>
                        </td>
                      </tr>
                    ) : paginatedQueue.length === 0 ? (
                      <tr>
                        <td colSpan={10} style={{ textAlign: "center", padding: 40, color: "#94A3B8" }}>
                          <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>🔍</div>
                          <div style={{ fontWeight: 600, color: "#475569" }}>No leads matching this filter.</div>
                          <div style={{ fontSize: "0.75rem", marginTop: 4 }}>
                            Try adjusting your search query or selecting a different tab.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedQueue.map((item) => {
                        const isApproved = isDocApproved(item);
                        const isRej = isRejected(item);
                        const isHld = isHold(item);
                        const isDisb = isDisbursed(item);

                        return (
                          <tr key={item.workflowId}>
                            {/* 1. Lead / App ID */}
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: "0.8125rem",
                                    fontWeight: 800,
                                    color: "#7C3AED",
                                    cursor: "pointer"
                                  }}
                                  onClick={() => copyToClipboard(item.leadNumber, "Lead Number")}
                                  title="Click to copy Lead ID"
                                >
                                  {item.leadNumber}
                                </span>
                                <span className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>
                                  {item.appNumber}
                                </span>
                              </div>
                            </td>

                            {/* 2. Customer & City */}
                            <td>
                              <div
                                style={{
                                  fontWeight: 700,
                                  color: "#0F172A",
                                  fontSize: "0.8125rem",
                                  cursor: "pointer"
                                }}
                                onClick={() => {
                                  navigate(
                                    `/customers?search=${encodeURIComponent(
                                      item.mobile || item.leadNumber || item.name
                                    )}&from=fcu`
                                  );
                                }}
                                title="Click to open Customer 360 File"
                              >
                                {item.name}
                              </div>
                              <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 1 }}>
                                📍 {item.city || "Delhi / NCR"}
                              </div>
                            </td>

                            {/* 3. Mobile */}
                            <td>
                              <span
                                className="mono"
                                style={{
                                  fontSize: "0.78rem",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  color: "#334155"
                                }}
                                onClick={() => copyToClipboard(item.mobile, "Mobile Number")}
                                title="Click to copy Mobile"
                              >
                                {item.mobile}
                              </span>
                            </td>

                            {/* 4. KYC Status */}
                            <td>
                              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 700,
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    background: item.panVerified ? "#ECFDF5" : "#FEF2F2",
                                    color: item.panVerified ? "#059669" : "#DC2626",
                                    border: `1px solid ${item.panVerified ? "#A7F3D0" : "#FECACA"}`
                                  }}
                                >
                                  PAN: {item.panVerified ? "Verified ✓" : "Pending"}
                                </span>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 700,
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    background: item.aadhaarVerified ? "#ECFDF5" : "#FEF2F2",
                                    color: item.aadhaarVerified ? "#059669" : "#DC2626",
                                    border: `1px solid ${item.aadhaarVerified ? "#A7F3D0" : "#FECACA"}`
                                  }}
                                >
                                  UIDAI: {item.aadhaarVerified ? "Verified ✓" : "Pending"}
                                </span>
                              </div>
                            </td>

                            {/* 5. Job / Monthly Salary */}
                            <td>
                              <div
                                style={{
                                  fontSize: "0.78rem",
                                  fontWeight: 600,
                                  color: "#334155",
                                  maxWidth: 160,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap"
                                }}
                                title={item.employer}
                              >
                                {item.employer || "Self Employed"}
                              </div>
                              <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                {fmt(item.salary)}/mo
                              </div>
                            </td>

                            {/* 6. Loan Applied */}
                            <td>
                              <div className="mono" style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#0F172A" }}>
                                {item.loanAmount ? fmt(item.loanAmount) : "₹25,000"}
                              </div>
                            </td>

                            {/* 7. Field Verification */}
                            <td>
                              <span
                                style={{
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                  color: item.fieldStatus.includes("Team") ? "#D97706" : "#059669",
                                  background: item.fieldStatus.includes("Team") ? "#FEF3C7" : "#ECFDF5",
                                  padding: "3px 7px",
                                  borderRadius: 4,
                                  border: `1px solid ${item.fieldStatus.includes("Team") ? "#FDE68A" : "#A7F3D0"}`
                                }}
                              >
                                {item.fieldStatus}
                              </span>
                            </td>

                            {/* 8. Credit Reviewer (Staff) */}
                            <td>
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignModalLead(item);
                                  setTargetOfficerId(item.reviewedBy ? String(item.reviewedBy) : "unassigned");
                                  setAssignNotes("");
                                }}
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  background: item.officerName === "Unassigned" ? "#FEF2F2" : "#F5F3FF",
                                  color: item.officerName === "Unassigned" ? "#DC2626" : "#7C3AED",
                                  padding: "4px 8px",
                                  borderRadius: 6,
                                  border: `1px solid ${item.officerName === "Unassigned" ? "#FECACA" : "#DDD6FE"
                                    }`,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5
                                }}
                                title="Click to assign or change Credit reviewer"
                              >
                                <span>👤 {item.officerName}</span>
                                <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                              </button>
                            </td>

                            {/* 9. Stage / Status */}
                            <td>
                              <span
                                style={{
                                  fontSize: "0.6875rem",
                                  fontWeight: 800,
                                  padding: "3px 8px",
                                  borderRadius: 5,
                                  background: isApproved
                                    ? "#ECFDF5"
                                    : isRej
                                      ? "#FEE2E2"
                                      : isHld
                                        ? "#FEF3C7"
                                        : isDisb
                                          ? "#CCFBF1"
                                          : "#F1F5F9",
                                  color: isApproved
                                    ? "#059669"
                                    : isRej
                                      ? "#DC2626"
                                      : isHld
                                        ? "#D97706"
                                        : isDisb
                                          ? "#0D9488"
                                          : "#475569",
                                  border: `1px solid ${isApproved
                                      ? "#A7F3D0"
                                      : isRej
                                        ? "#FECACA"
                                        : isHld
                                          ? "#FDE68A"
                                          : isDisb
                                            ? "#99F6E4"
                                            : "#E2E8F0"
                                    }`,
                                  whiteSpace: "nowrap"
                                }}
                              >
                                {isApproved
                                  ? (item.stage?.includes("Sanction") ? item.stage : "SENT TO SANCTION 🚀")
                                  : isRej
                                    ? (item.stage?.toLowerCase().includes("cooling") ? "Rejected (45-Day Cooling)" : item.stage?.toLowerCase().includes("fraud") ? "Fraud Blacklisted" : "Rejected by Credit")
                                    : isHld
                                      ? "SANCTION HOLD ⏳"
                                      : isDisb
                                        ? "DISBURSED 💰"
                                        : item.stage}
                              </span>
                              {(item.stageDateFormatted || item.createdAt) && (
                                <div style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 600, marginTop: 2 }}>
                                  📅 {item.stageDateFormatted || item.createdAt}
                                </div>
                              )}
                            </td>

                            {/* 10. Actions Column */}
                            <td style={{ textAlign: "right", paddingRight: 16 }}>
                              <div
                                style={{
                                  display: "inline-flex",
                                  gap: 6,
                                  alignItems: "center",
                                  whiteSpace: "nowrap"
                                }}
                              >
                                {/* Customer Profile View */}
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{
                                    padding: "4px 8px",
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#F8FAFC",
                                    color: "#334155",
                                    border: "1px solid #CBD5E1",
                                    cursor: "pointer"
                                  }}
                                  onClick={() => {
                                    navigate(
                                      `/customers?search=${encodeURIComponent(
                                        item.mobile || item.leadNumber || item.name
                                      )}&from=fcu`
                                    );
                                  }}
                                  title="Open Customer 360 Profile"
                                >
                                  👁️ View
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

              {/* Clean Pagination Bar */}
              {totalPages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 18,
                    paddingTop: 14,
                    borderTop: "1px solid #F1F5F9",
                    flexWrap: "wrap",
                    gap: 12
                  }}
                >
                  <div style={{ fontSize: "0.8125rem", color: "#64748B" }}>
                    Showing{" "}
                    <strong>
                      {(safeCurrentPage - 1) * PAGE_SIZE + 1} -{" "}
                      {Math.min(safeCurrentPage * PAGE_SIZE, totalEntries)}
                    </strong>{" "}
                    of <strong>{totalEntries}</strong> leads
                  </div>

                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={safeCurrentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        background: safeCurrentPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                        color: safeCurrentPage <= 1 ? "#94A3B8" : "#1E293B",
                        border: "1px solid #CBD5E1",
                        borderRadius: 6,
                        cursor: safeCurrentPage <= 1 ? "not-allowed" : "pointer"
                      }}
                    >
                      ← Previous
                    </button>

                    <div style={{ display: "flex", gap: 4 }}>
                      {Array.from({ length: totalPages }, (_, i) => i + 1)
                        .filter(
                          (p) =>
                            p === 1 ||
                            p === totalPages ||
                            Math.abs(p - safeCurrentPage) <= 2
                        )
                        .map((p, idx, arr) => {
                          const prev = arr[idx - 1];
                          return (
                            <React.Fragment key={p}>
                              {prev && p - prev > 1 && (
                                <span style={{ padding: "4px 6px", color: "#94A3B8", fontSize: "0.8rem" }}>
                                  ...
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setCurrentPage(p)}
                                style={{
                                  width: 32,
                                  height: 32,
                                  borderRadius: 6,
                                  fontSize: "0.8125rem",
                                  fontWeight: 800,
                                  background: safeCurrentPage === p ? "#7C3AED" : "#FFFFFF",
                                  color: safeCurrentPage === p ? "#FFFFFF" : "#475569",
                                  border: `1px solid ${safeCurrentPage === p ? "#7C3AED" : "#CBD5E1"}`,
                                  cursor: "pointer"
                                }}
                              >
                                {p}
                              </button>
                            </React.Fragment>
                          );
                        })}
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={safeCurrentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        background: safeCurrentPage >= totalPages ? "#F1F5F9" : "#FFFFFF",
                        color: safeCurrentPage >= totalPages ? "#94A3B8" : "#1E293B",
                        border: "1px solid #CBD5E1",
                        borderRadius: 6,
                        cursor: safeCurrentPage >= totalPages ? "not-allowed" : "pointer"
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAFF & CREDENTIAL GOVERNANCE TAB */}
          {activeTab === "staff" && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16
                }}
              >
                <div>
                  <div style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#0F172A" }}>
                    Credit Underwriting Staff Directory &amp; Roster
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                    Monitor credit underwriter accounts, assigned caseloads, and active verification performance.
                  </div>
                </div>
              </div>

              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Staff ID</th>
                      <th>Officer Name</th>
                      <th>Login Email</th>
                      <th>Account Status</th>
                      <th>Assigned Leads</th>
                      <th>Sent to Sanction</th>
                      <th>Disbursed</th>
                      <th>Sanction Hold</th>
                      <th>Rejected</th>
                      <th>Performance</th>
                      <th>Last Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.roster || []).length === 0 ? (
                      <tr>
                        <td colSpan={11} style={{ textAlign: "center", padding: 30, color: "#94A3B8" }}>
                          No Credit Underwriting officers found in system.
                        </td>
                      </tr>
                    ) : (
                      (data?.roster || []).map((o) => (
                        <tr key={o.id}>
                          <td className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#7C3AED" }}>
                            {o.id}
                          </td>
                          <td style={{ fontWeight: 700, color: "#0F172A" }}>{o.name}</td>
                          <td className="mono" style={{ fontSize: "0.75rem", color: "#64748B" }}>
                            {o.email}
                          </td>
                          <td>
                            <Bdg t={o.status} />
                          </td>
                          <td className="mono" style={{ fontWeight: 800, color: "#0F172A" }}>
                            {o.assigned}
                          </td>
                          <td className="mono" style={{ fontWeight: 800, color: "#059669" }}>
                            {o.toCredit}
                          </td>
                          <td className="mono" style={{ fontWeight: 800, color: "#0D9488" }}>
                            {o.disbursed}
                          </td>
                          <td className="mono" style={{ fontWeight: 800, color: "#D97706" }}>
                            {o.hold}
                          </td>
                          <td className="mono" style={{ fontWeight: 800, color: "#DC2626" }}>
                            {o.rejected}
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <div
                                style={{
                                  width: 44,
                                  height: 5,
                                  background: "#F1F5F9",
                                  borderRadius: 3,
                                  overflow: "hidden"
                                }}
                              >
                                <div
                                  style={{
                                    height: "100%",
                                    width: `${o.perf}%`,
                                    background: o.perf >= 75 ? "#059669" : o.perf >= 40 ? "#F59E0B" : "#EF4444"
                                  }}
                                />
                              </div>
                              <span className="mono" style={{ fontSize: "0.7rem", fontWeight: 800 }}>
                                {o.perf}%
                              </span>
                            </div>
                          </td>
                          <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>
                            {o.lastActive}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: ASSIGN CREDIT OFFICER */}
      {assignModalLead && (
        <Modal
          title={`Assign Reviewer: ${assignModalLead.leadNumber}`}
          isOpen={true}
          onClose={() => setAssignModalLead(null)}
        >
          <form onSubmit={handleAssignSubmit}>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: "0.8125rem", color: "#64748B", marginBottom: 12 }}>
                Customer: <strong>{assignModalLead.name}</strong> ({assignModalLead.mobile})
              </div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Select Credit Underwriter:
              </label>
              <select
                className="select"
                value={targetOfficerId}
                onChange={(e) => setTargetOfficerId(e.target.value)}
                style={{ width: "100%", padding: "8px 12px" }}
              >
                <option value="unassigned">⚠️ Mark as Unassigned</option>
                {(data?.roster || []).map((o) => (
                  <option key={o.id} value={o.name}>
                    👤 {o.name} ({o.assigned} active cases)
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Assignment Note (Optional):
              </label>
              <input
                type="text"
                className="input"
                placeholder="e.g. High priority salaried lead..."
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                style={{ width: "100%", padding: "8px 12px" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAssignModalLead(null)}
                disabled={assignSubmitting}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={assignSubmitting}>
                {assignSubmitting ? "Assigning..." : "Confirm Assignment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 2: APPROVE & FORWARD TO SANCTION CONFIRMATION */}
      {approveModalLead && (
        <Modal
          title={`Approve & Forward to Sanction: ${approveModalLead.leadNumber}`}
          isOpen={true}
          onClose={() => setApproveModalLead(null)}
        >
          <form onSubmit={handleApproveSubmit}>
            <div
              style={{
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                padding: 14,
                borderRadius: 8,
                marginBottom: 16
              }}
            >
              <div style={{ fontWeight: 800, color: "#065F46", fontSize: "0.875rem" }}>
                Forward Case to Sanction Desk?
              </div>
              <div style={{ fontSize: "0.8125rem", color: "#047857", marginTop: 4 }}>
                Customer: <strong>{approveModalLead.name}</strong> ({approveModalLead.mobile})
                <br />
                Loan Applied: <strong>{fmt(approveModalLead.loanAmount)}</strong>
              </div>
            </div>

            <p style={{ fontSize: "0.8125rem", color: "#475569", marginBottom: 18 }}>
              This will mark the verification stage as <strong>SENT TO SANCTION</strong> and make the lead available immediately for Sanction Managers in the Sanction Team desk.
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setApproveModalLead(null)}
                disabled={approveSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn"
                style={{ background: "#059669", color: "#FFFFFF", fontWeight: 700 }}
                disabled={approveSubmitting}
              >
                {approveSubmitting ? "Approving..." : "✓ Approve & Forward"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 3: PUT ON SANCTION HOLD */}
      {holdModalLead && (
        <Modal
          title={`Place on Sanction Hold: ${holdModalLead.leadNumber}`}
          isOpen={true}
          onClose={() => setHoldModalLead(null)}
        >
          <form onSubmit={handleHoldSubmit}>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: "0.8125rem", color: "#64748B", marginBottom: 10 }}>
                Customer: <strong>{holdModalLead.name}</strong> ({holdModalLead.mobile})
              </div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Reason for Sanction Hold / Clarification:
              </label>
              <select
                className="select"
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", marginBottom: 8 }}
              >
                <option value="Document clarity issue / Additional KYC required">
                  Document clarity issue / Additional KYC required
                </option>
                <option value="Bank Statement password or format unreadable">
                  Bank Statement password or format unreadable
                </option>
                <option value="Salary slip name mismatch with PAN">
                  Salary slip name mismatch with PAN
                </option>
                <option value="Customer phone unreachable for verification call">
                  Customer phone unreachable for verification call
                </option>
                <option value="Employer verification pending confirmation">
                  Employer verification pending confirmation
                </option>
              </select>
              <input
                type="text"
                className="input"
                placeholder="Or custom hold note..."
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setHoldModalLead(null)}
                disabled={holdSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn"
                style={{ background: "#D97706", color: "#FFFFFF", fontWeight: 700 }}
                disabled={holdSubmitting}
              >
                {holdSubmitting ? "Placing on Hold..." : "⏳ Confirm Sanction Hold"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 4: REJECT CREDIT CASE */}
      {rejectModalLead && (
        <Modal
          title={`Reject Case: ${rejectModalLead.leadNumber}`}
          isOpen={true}
          onClose={() => setRejectModalLead(null)}
        >
          <form onSubmit={handleRejectSubmit}>
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                padding: 14,
                borderRadius: 8,
                marginBottom: 16
              }}
            >
              <div style={{ fontWeight: 800, color: "#991B1B", fontSize: "0.875rem" }}>
                Declining Lead for 45-Day Cooling Period
              </div>
              <div style={{ fontSize: "0.8125rem", color: "#B91C1C", marginTop: 4 }}>
                Customer: <strong>{rejectModalLead.name}</strong> ({rejectModalLead.mobile})
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Select Rejection Reason:
              </label>
              <select
                className="select"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", marginBottom: 8 }}
              >
                <option value="Fraud / Document verification failed">
                  Fraud / Document verification failed
                </option>
                <option value="Tampered / Forged Bank Statement Detected">
                  Tampered / Forged Bank Statement Detected
                </option>
                <option value="Identity / Face match mismatch with Aadhaar">
                  Identity / Face match mismatch with Aadhaar
                </option>
                <option value="Untraceable or Fake Employer Registered">
                  Untraceable or Fake Employer Registered
                </option>
                <option value="Multiple duplicate applications / High fraud risk">
                  Multiple duplicate applications / High fraud risk
                </option>
              </select>
              <input
                type="text"
                className="input"
                placeholder="Or custom rejection justification..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRejectModalLead(null)}
                disabled={rejectSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={rejectSubmitting}
              >
                {rejectSubmitting ? "Rejecting..." : "✕ Confirm Rejection"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 5: RESET PASSWORD */}
      {resetPassOfficer && (
        <Modal
          title={`Reset Password: ${resetPassOfficer.name}`}
          isOpen={true}
          onClose={() => setResetPassOfficer(null)}
        >
          <form onSubmit={handleResetPasswordSubmit}>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: "0.8125rem", color: "#64748B", marginBottom: 10 }}>
                Login Email: <strong>{resetPassOfficer.email}</strong>
              </div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                New Password:
              </label>
              <input
                type="text"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ width: "100%", padding: "8px 12px" }}
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setResetPassOfficer(null)}
                disabled={resetPassSubmitting}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={resetPassSubmitting}>
                {resetPassSubmitting ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
