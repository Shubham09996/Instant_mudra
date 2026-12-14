import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  telecallerService,
  TelecallerLeadItem,
  TelecallerOfficer,
  TelecallerCommandCenterData
} from "../services/telecallerService";
import { Modal } from "../components/common/Modal";
import { Bdg } from "../components/common/Badge";
import { fmt } from "../utils/formatters";
import { DateRangeFilter } from "../components/common/DateRangeFilter";
import { parseCustomerISTDateKey, formatToIST } from "../utils/dateUtils";
import * as XLSX from "xlsx";

export function TelecallerPage() {
  const navigate = useNavigate();

  // Primary Data State
  const [data, setData] = useState<TelecallerCommandCenterData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Active Tab: "applications" | "in_progress" | "follow_up" | "documents_pending" | "sent_to_fcu" | "sent_to_credit" | "rejected" | "all_leads" | "staff"
  const [activeTab, setActiveTab] = useState<
    "applications" | "in_progress" | "follow_up" | "documents_pending" | "sent_to_fcu" | "sent_to_credit" | "rejected" | "all_leads" | "staff"
  >("applications");

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [callerFilter, setCallerFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 20;

  // Universal IST Date Filter
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [timeframe, setTimeframe] = useState<string>("all");

  const isDateInRange = (dateVal: any, start: string, end: string) => {
    if (!start && !end) return true;
    const key = parseCustomerISTDateKey(dateVal);
    if (!key) return true;
    if (start && key < start) return false;
    if (end && key > end) return false;
    return true;
  };

  // Modals State
  const [assignModalLead, setAssignModalLead] = useState<TelecallerLeadItem | null>(null);
  const [targetCallerId, setTargetCallerId] = useState<string>("");
  const [assignNotes, setAssignNotes] = useState<string>("");
  const [assignSubmitting, setAssignSubmitting] = useState<boolean>(false);

  // Call Disposition Modal
  const [dispositionModalLead, setDispositionModalLead] = useState<TelecallerLeadItem | null>(null);
  const [selectedDisposition, setSelectedDisposition] = useState<string>("CONNECTED");
  const [dispositionRemarks, setDispositionRemarks] = useState<string>("");
  const [nextCallDate, setNextCallDate] = useState<string>("");
  const [dispositionSubmitting, setDispositionSubmitting] = useState<boolean>(false);

  // Quick Qualify to FCU Modal
  const [fcuModalLead, setFcuModalLead] = useState<TelecallerLeadItem | null>(null);
  const [fcuRemarks, setFcuRemarks] = useState<string>("");
  const [fcuSubmitting, setFcuSubmitting] = useState<boolean>(false);

  // Customer 360 Dossier Modal
  const [dossierLead, setDossierLead] = useState<TelecallerLeadItem | null>(null);

  // Auto-distributing State
  const [distributing, setDistributing] = useState<boolean>(false);

  // Staff Password Reset State
  const [resetPassOfficer, setResetPassOfficer] = useState<TelecallerOfficer | null>(null);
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
      const res = await telecallerService.getCommandCenter();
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
      console.error("[TelecallerPage loadData error]:", err);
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
  }, [activeTab, searchQuery, callerFilter]);

  // Classification Helpers
  const isPendingApp = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s === "NEW" || s === "NEW_LEAD" || s === "FRESH_LEAD" || s === "TELECALLER_PENDING" || s === "PENDING" || s === "UNASSIGNED";
  };

  const isInProgress = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s.includes("PROGRESS") || s.includes("CONNECT") || s.includes("CALLING") || s === "INTERESTED";
  };

  const isFollowUp = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s.includes("FOLLOW") || s.includes("CALL_BACK") || s.includes("CALLBACK") || s.includes("BUSY") || s.includes("RINGING");
  };

  const isDocsPending = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s.includes("DOC") || s.includes("UPLOAD");
  };

  const isSentToFcu = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s.includes("FCU");
  };

  const isSentToCredit = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s.includes("CREDIT") || s.includes("CAM") || s.includes("SANCTION") || s.includes("DISBURS");
  };

  const isRejected = (item: TelecallerLeadItem) => {
    const s = String(item.rawStatus || item.stage || item.status || "").toUpperCase();
    return s.includes("REJECT") || s.includes("NOT_INTERESTED") || s.includes("DECLINE");
  };

  const isDateFiltered = Boolean(startDate || endDate || (timeframe && timeframe !== "all"));

  // Date Filtered Leads
  const dateFilteredQueue = useMemo(() => {
    const q = data?.queue || data?.cases || [];
    if (!isDateFiltered) return q;
    return q.filter((item) => {
      const targetDate = item.createdAt || item.created_at;
      return isDateInRange(targetDate, startDate, endDate);
    });
  }, [data?.queue, data?.cases, isDateFiltered, startDate, endDate]);

  // Tab & Search Filtered Queue
  const filteredQueue = useMemo(() => {
    return dateFilteredQueue.filter((item) => {
      // 1. Tab stage filter
      let matchesTab = true;
      if (activeTab === "applications") {
        matchesTab = isPendingApp(item);
      } else if (activeTab === "in_progress") {
        matchesTab = isInProgress(item);
      } else if (activeTab === "follow_up") {
        matchesTab = isFollowUp(item);
      } else if (activeTab === "documents_pending") {
        matchesTab = isDocsPending(item);
      } else if (activeTab === "sent_to_fcu") {
        matchesTab = isSentToFcu(item);
      } else if (activeTab === "sent_to_credit") {
        matchesTab = isSentToCredit(item);
      } else if (activeTab === "rejected") {
        matchesTab = isRejected(item);
      } else if (activeTab === "all_leads") {
        matchesTab = true;
      }

      if (!matchesTab) return false;

      // 2. Caller filter
      let matchesCaller = true;
      if (callerFilter === "unassigned") {
        matchesCaller = !item.telecallerId || item.telecallerName === "Unassigned";
      } else if (callerFilter !== "all") {
        matchesCaller =
          String(item.telecallerId) === String(callerFilter) ||
          item.telecallerName?.toLowerCase() === callerFilter.toLowerCase();
      }

      if (!matchesCaller) return false;

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          item.name?.toLowerCase().includes(q) ||
          item.customerName?.toLowerCase().includes(q) ||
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
  }, [dateFilteredQueue, activeTab, callerFilter, searchQuery]);

  // Pagination calculation
  const totalEntries = filteredQueue.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedQueue = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredQueue.slice(start, start + PAGE_SIZE);
  }, [filteredQueue, safeCurrentPage]);

  // Overall KPI counts
  const kpis = useMemo(() => {
    const q = dateFilteredQueue;
    const total = q.length;
    const fresh = q.filter(isPendingApp).length;
    const inProgress = q.filter(isInProgress).length;
    const followUp = q.filter(isFollowUp).length;
    const docsPending = q.filter(isDocsPending).length;
    const sentToFcu = q.filter(isSentToFcu).length;
    const sentToCredit = q.filter(isSentToCredit).length;
    const rejected = q.filter(isRejected).length;

    const roster = data?.roster || [];
    const onlineCallers = roster.filter(r => r.presenceStatus === "ONLINE" || r.status === "ACTIVE").length;

    return {
      total,
      fresh,
      inProgress,
      followUp,
      docsPending,
      sentToFcu,
      sentToCredit,
      rejected,
      activeCallers: roster.length,
      onlineCallers
    };
  }, [dateFilteredQueue, data?.roster]);

  // Action Handlers
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalLead) return;
    setAssignSubmitting(true);
    try {
      const selectedOff = data?.roster.find(
        (o) => String(o.dbId || o.id) === String(targetCallerId) || o.name === targetCallerId
      );
      const callerDisplayName =
        targetCallerId === "unassigned" || !targetCallerId
          ? null
          : selectedOff
            ? selectedOff.name
            : targetCallerId;

      const ok = await telecallerService.assignLead(
        assignModalLead.workflowId || assignModalLead.dbId || assignModalLead.id,
        targetCallerId === "unassigned" ? null : targetCallerId,
        assignNotes.trim()
      );
      if (ok) {
        showToast(
          `✅ Lead ${assignModalLead.leadNumber} assigned to ${callerDisplayName || "Unassigned"}!`
        );
        setAssignModalLead(null);
        loadData(true);
      } else {
        alert("Failed to assign telecaller. Please try again.");
      }
    } catch (err) {
      console.error("Assign error:", err);
      alert("Error occurred while assigning telecaller.");
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleDispositionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispositionModalLead) return;
    setDispositionSubmitting(true);
    try {
      const ok = await telecallerService.logDisposition(
        dispositionModalLead.workflowId || dispositionModalLead.dbId || dispositionModalLead.id,
        selectedDisposition,
        dispositionRemarks.trim(),
        nextCallDate
      );
      if (ok) {
        showToast(`📞 Disposition saved for Lead ${dispositionModalLead.leadNumber}!`);
        setDispositionModalLead(null);
        setDispositionRemarks("");
        setNextCallDate("");
        loadData(true);
      } else {
        alert("Failed to update call disposition. Please try again.");
      }
    } catch (err) {
      console.error("Disposition error:", err);
      alert("Error occurred while saving disposition.");
    } finally {
      setDispositionSubmitting(false);
    }
  };

  const handleFcuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fcuModalLead) return;
    setFcuSubmitting(true);
    try {
      const ok = await telecallerService.qualifyToFCU(
        fcuModalLead.workflowId || fcuModalLead.dbId || fcuModalLead.id,
        "Branch Manager",
        fcuRemarks.trim()
      );
      if (ok) {
        showToast(`🚀 Lead ${fcuModalLead.leadNumber} qualified and forwarded to FCU Desk!`);
        setFcuModalLead(null);
        setFcuRemarks("");
        loadData(true);
      } else {
        alert("Failed to forward lead to FCU. Please try again.");
      }
    } catch (err) {
      console.error("FCU forward error:", err);
      alert("Error occurred while forwarding lead to FCU.");
    } finally {
      setFcuSubmitting(false);
    }
  };

  const handleAutoDistribute = async () => {
    const unassignedCount = dateFilteredQueue.filter(isPendingApp).length;
    if (unassignedCount === 0) {
      alert("No fresh unassigned leads in queue to distribute.");
      return;
    }
    if (!confirm(`Distribute ${unassignedCount} fresh leads equally among active telecallers?`)) {
      return;
    }
    setDistributing(true);
    try {
      const res = await telecallerService.autoDistribute();
      if (res && res.success) {
        showToast(`⚡ ${res.distributedCount || unassignedCount} leads auto-distributed successfully!`);
        loadData(true);
      } else {
        alert(res?.message || "Distribution failed. Please check caller availability.");
      }
    } catch (err) {
      console.error("Auto-distribute error:", err);
      alert("Error occurred during auto-distribution.");
    } finally {
      setDistributing(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassOfficer) return;
    setResetPassSubmitting(true);
    try {
      const ok = await telecallerService.resetPassword(resetPassOfficer.dbId, newPassword);
      if (ok) {
        showToast(`🔑 Password updated for ${resetPassOfficer.name}!`);
        setResetPassOfficer(null);
      } else {
        alert("Failed to reset password. Please try again.");
      }
    } catch (err) {
      console.error("Reset password error:", err);
      alert("Error resetting password.");
    } finally {
      setResetPassSubmitting(false);
    }
  };

  const exportToExcel = () => {
    try {
      const rows = filteredQueue.map((item, idx) => ({
        "S.No": idx + 1,
        "Lead Number": item.leadNumber,
        "Application Number": item.appNumber || item.leadNumber,
        "Customer Name": item.customerName || item.name,
        "Mobile": item.mobile,
        "Email": item.email || "—",
        "City": item.city || "—",
        "PAN": item.pan || "—",
        "Aadhaar": item.aadhaar || "—",
        "Employer": item.employer || "—",
        "Monthly Income (₹)": item.monthlyIncome || item.salary || 0,
        "Requested Loan (₹)": item.requestedAmount || item.loanAmount || 0,
        "Stage / Disposition": item.stage || item.status,
        "Assigned Telecaller": item.telecallerName || "Unassigned",
        "Last Remarks": item.lastRemarks || "—",
        "Created At (IST)": formatToIST(item.createdAt || item.created_at)
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Telecaller Leads");
      XLSX.writeFile(wb, `Telecaller_Leads_${new Date().toISOString().split("T")[0]}.xlsx`);
      showToast("📥 Exported leads to Excel successfully!");
    } catch (err) {
      console.error("Export Excel error:", err);
      alert("Failed to export Excel file.");
    }
  };

  return (
    <div style={{ padding: "clamp(12px, 2vw, 24px)", maxWidth: 1600, margin: "0 auto" }}>
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 9999,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "12px 20px",
            borderRadius: 8,
            boxShadow: "0 10px 25px -5px rgba(0,0,0,0.3)",
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: "0.875rem",
            fontWeight: 600,
            border: "1px solid #334155"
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
                background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.25rem",
                color: "#FFFFFF",
                boxShadow: "0 4px 12px rgba(13, 148, 136, 0.25)"
              }}
            >
              📞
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
                Telecalling &amp; Leads Unit
              </h1>
              <div style={{ fontSize: "0.8125rem", color: "#64748B", marginTop: 2 }}>
                Live Customer Calling &amp; Lead Qualification awaiting sourced directly from the master leads database.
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

      {/* Universal IST Date Range Filter Ribbon */}
      <div style={{ marginBottom: 16 }}>
        <DateRangeFilter
          startDate={startDate}
          endDate={endDate}
          timeframe={timeframe}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          onTimeframeChange={setTimeframe}
        />
      </div>

      {/* Top KPI Cards Row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
          gap: 12,
          marginBottom: 20
        }}
      >
        <div className="card" style={{ padding: 14, borderLeft: "4px solid #0d9488" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Total Calling Leads
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", marginTop: 4 }}>
            {kpis.total}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            {kpis.fresh} Fresh · {kpis.inProgress} In Progress
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #3B82F6" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Fresh Leads Queue
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#2563EB", marginTop: 4 }}>
            {kpis.fresh}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Awaiting 1st call contact
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #7C3AED" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            In Progress / Calling
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#7C3AED", marginTop: 4 }}>
            {kpis.inProgress}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Active customer discussions
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #F59E0B" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Follow-up &amp; Call Backs
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#D97706", marginTop: 4 }}>
            {kpis.followUp}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Scheduled callback promises
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #0891B2" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Documents Awaited
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0891B2", marginTop: 4 }}>
            {kpis.docsPending}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            PAN/Aadhaar/Salary slips
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #059669" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Qualified &rarr; FCU
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#059669", marginTop: 4 }}>
            {kpis.sentToFcu}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Forwarded for doc check
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #DC2626" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Not Interested / Rejected
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#DC2626", marginTop: 4 }}>
            {kpis.rejected}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            Declined / CIBIL low
          </div>
        </div>

        <div className="card" style={{ padding: 14, borderLeft: "4px solid #10B981" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
            Active Callers
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#10B981", marginTop: 4 }}>
            {kpis.activeCallers}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
            {kpis.onlineCallers} Online right now
          </div>
        </div>
      </div>

      {/* Main Tabbed Container */}
      <div className="card" style={{ overflow: "hidden" }}>
        {/* Navigation Tabs Bar */}
        <div style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", padding: "0 16px" }}>
          <div className="tabs tabs-scroll">
            <button
              className={`tab${activeTab === "applications" ? " on" : ""}`}
              onClick={() => setActiveTab("applications")}
            >
              📥 Fresh Queue ({kpis.fresh})
            </button>
            <button
              className={`tab${activeTab === "in_progress" ? " on" : ""}`}
              onClick={() => setActiveTab("in_progress")}
            >
              📞 In Progress ({kpis.inProgress})
            </button>
            <button
              className={`tab${activeTab === "follow_up" ? " on" : ""}`}
              onClick={() => setActiveTab("follow_up")}
            >
              ⏰ Follow-ups ({kpis.followUp})
            </button>
            <button
              className={`tab${activeTab === "documents_pending" ? " on" : ""}`}
              onClick={() => setActiveTab("documents_pending")}
            >
              📄 Docs Pending ({kpis.docsPending})
            </button>
            <button
              className={`tab${activeTab === "sent_to_fcu" ? " on" : ""}`}
              onClick={() => setActiveTab("sent_to_fcu")}
            >
              🛡️ Qualified &rarr; FCU ({kpis.sentToFcu})
            </button>
            <button
              className={`tab${activeTab === "sent_to_credit" ? " on" : ""}`}
              onClick={() => setActiveTab("sent_to_credit")}
            >
              🏦 Qualified &rarr; Credit ({kpis.sentToCredit})
            </button>
            <button
              className={`tab${activeTab === "rejected" ? " on" : ""}`}
              onClick={() => setActiveTab("rejected")}
            >
              ❌ Rejected ({kpis.rejected})
            </button>
            <button
              className={`tab${activeTab === "all_leads" ? " on" : ""}`}
              onClick={() => setActiveTab("all_leads")}
            >
              📋 All Leads ({kpis.total})
            </button>
            <button
              className={`tab${activeTab === "staff" ? " on" : ""}`}
              onClick={() => setActiveTab("staff")}
            >
              👥 Calling Staff ({data?.roster?.length || 0})
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div style={{ padding: 20 }}>
          {activeTab !== "staff" ? (
            <div>
              {/* Filter & Action Toolbar */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  marginBottom: 16
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flex: 1 }}>
                  {/* Search Input */}
                  <div style={{ position: "relative", minWidth: 260 }}>
                    <input
                      type="text"
                      className="input"
                      placeholder="Search by Name, Mobile, Lead #, City..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{ paddingLeft: 34, fontSize: "0.8125rem", width: "100%" }}
                    />
                    <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }}>
                      🔍
                    </span>
                  </div>

                  {/* Caller Filter Dropdown */}
                  <select
                    className="input"
                    value={callerFilter}
                    onChange={(e) => setCallerFilter(e.target.value)}
                    style={{ fontSize: "0.8125rem", minWidth: 180 }}
                  >
                    <option value="all">👥 All Telecallers</option>
                    <option value="unassigned">⚠️ Unassigned Leads</option>
                    {(data?.roster || []).map((c) => (
                      <option key={c.id || c.dbId} value={String(c.dbId || c.id)}>
                        {c.name} ({c.assigned || 0})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Right Action Buttons */}
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {/* Fair Round-Robin Auto-Distribute Button */}
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={distributing}
                    onClick={handleAutoDistribute}
                    style={{
                      background: "linear-gradient(135deg, #0d9488 0%, #042f2e 100%)",
                      color: "#FFFFFF",
                      border: "1px solid #0f766e",
                      fontWeight: 800,
                      fontSize: "0.75rem",
                      padding: "7px 14px",
                      borderRadius: 8,
                      cursor: distributing ? "wait" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: "0 2px 8px rgba(13, 148, 136, 0.2)"
                    }}
                  >
                    <span>⚡</span>
                    <span>{distributing ? "Distributing..." : `Auto-Distribute (${kpis.fresh} Fresh)`}</span>
                  </button>

                  {/* Export Excel Button */}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={exportToExcel}
                    style={{
                      background: "#FFFFFF",
                      border: "1px solid #CBD5E1",
                      color: "#0F172A",
                      fontWeight: 700,
                      fontSize: "0.75rem",
                      padding: "7px 12px",
                      borderRadius: 8,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5
                    }}
                  >
                    <span>📥</span>
                    <span>Export Excel</span>
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="table-wrap">
                <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#F8FAFC", borderBottom: "1.5px solid #E2E8F0" }}>
                      <th style={{ width: 44, padding: "10px 12px" }}>#</th>
                      <th style={{ padding: "10px 12px" }}>Lead / App #</th>
                      <th style={{ padding: "10px 12px" }}>Customer</th>
                      <th style={{ padding: "10px 12px" }}>Contact</th>
                      <th style={{ padding: "10px 12px" }}>Financials</th>
                      <th style={{ padding: "10px 12px" }}>Stage &amp; Disposition</th>
                      <th style={{ padding: "10px 12px" }}>Assigned Caller</th>
                      <th style={{ padding: "10px 12px" }}>Last Activity &amp; Remarks</th>
                      <th style={{ padding: "10px 12px", textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: "center", padding: 36, color: "#64748B" }}>
                          Loading telecaller command center...
                        </td>
                      </tr>
                    ) : paginatedQueue.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: "center", padding: 40, color: "#94A3B8" }}>
                          No leads match the selected stage and filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedQueue.map((item, idx) => {
                        const rowNum = (safeCurrentPage - 1) * PAGE_SIZE + idx + 1;
                        const leadNum = item.leadNumber || `LEAD-${item.workflowId || item.id}`;
                        const custName = item.customerName || item.name || "Customer";
                        const isAssigned = item.telecallerId && item.telecallerName !== "Unassigned";

                        return (
                          <tr
                            key={item.id || item.workflowId || idx}
                            style={{
                              borderBottom: "1px solid #F1F5F9",
                              transition: "background 0.15s ease"
                            }}
                          >
                            <td style={{ padding: "12px", fontSize: "0.75rem", color: "#64748B", fontWeight: 700 }}>
                              {rowNum}
                            </td>

                            {/* Lead Number */}
                            <td style={{ padding: "12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span className="mono" style={{ fontWeight: 800, color: "#0F766E", fontSize: "0.8125rem" }}>
                                  {leadNum}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(leadNum, "Lead #")}
                                  title="Copy Lead Number"
                                  style={{
                                    background: "none",
                                    border: "none",
                                    cursor: "pointer",
                                    fontSize: "0.75rem",
                                    padding: 2,
                                    color: copiedText === "Lead #" ? "#10B981" : "#94A3B8"
                                  }}
                                >
                                  {copiedText === "Lead #" ? "✓" : "📋"}
                                </button>
                              </div>
                              <div style={{ fontSize: "0.6875rem", color: "#64748B", marginTop: 2 }}>
                                {formatToIST(item.createdAt || item.created_at)}
                              </div>
                            </td>

                            {/* Customer */}
                            <td style={{ padding: "12px" }}>
                              <div style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.875rem" }}>
                                {custName}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                                📍 {item.city || "Delhi"} {item.branchName ? `· 🏛️ ${item.branchName}` : ""}
                              </div>
                            </td>

                            {/* Contact */}
                            <td style={{ padding: "12px" }}>
                              <div>
                                <a
                                  href={`tel:${item.mobile || item.phone}`}
                                  style={{
                                    color: "#0F766E",
                                    fontWeight: 700,
                                    fontSize: "0.8125rem",
                                    textDecoration: "none",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4
                                  }}
                                  title="Click to dial"
                                >
                                  <span>📞</span>
                                  <span>{item.mobile || item.phone || "—"}</span>
                                </a>
                              </div>
                              <div style={{ fontSize: "0.6875rem", color: "#64748B", marginTop: 2 }}>
                                {item.email || "—"}
                              </div>
                            </td>

                            {/* Financials */}
                            <td style={{ padding: "12px" }}>
                              <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem" }}>
                                {fmt(item.requestedAmount || item.loanAmount || 0)}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                                Salary: {fmt(item.monthlyIncome || item.salary || 0)} · {item.employer || "Private"}
                              </div>
                            </td>

                            {/* Stage & Disposition */}
                            <td style={{ padding: "12px" }}>
                              <Bdg t={item.stage || item.status} />
                              <div style={{ fontSize: "0.6875rem", color: "#64748B", marginTop: 3 }}>
                                Source: {item.source || "Website"}
                              </div>
                            </td>

                            {/* Assigned Caller */}
                            <td style={{ padding: "12px" }}>
                              {isAssigned ? (
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10B981" }} />
                                  <span style={{ fontWeight: 700, fontSize: "0.8125rem", color: "#0F172A" }}>
                                    {item.telecallerName}
                                  </span>
                                </div>
                              ) : (
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 700,
                                    padding: "2px 7px",
                                    borderRadius: 4,
                                    background: "#FEF3C7",
                                    color: "#B45309"
                                  }}
                                >
                                  ⚠️ Unassigned
                                </span>
                              )}
                            </td>

                            {/* Last Activity & Remarks */}
                            <td style={{ padding: "12px", maxWidth: 220 }}>
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "#334155",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap"
                                }}
                                title={item.lastRemarks || "No call remarks logged yet"}
                              >
                                {item.lastRemarks || "No call notes logged"}
                              </div>
                              <div style={{ fontSize: "0.6875rem", color: "#94A3B8", marginTop: 2 }}>
                                {item.lastActivity || formatToIST(item.createdAt || item.created_at)}
                              </div>
                            </td>

                            {/* Actions */}
                            <td style={{ padding: "12px", textAlign: "right" }}>
                              <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                {/* Log Call / Disposition Button */}
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setDispositionModalLead(item);
                                    setSelectedDisposition(item.status || "CONNECTED");
                                    setDispositionRemarks(item.lastRemarks || "");
                                  }}
                                  title="Log call outcome & update disposition"
                                  style={{
                                    background: "#F0FDFA",
                                    border: "1px solid #99F6E4",
                                    color: "#0F766E",
                                    fontWeight: 700,
                                    fontSize: "0.75rem",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    cursor: "pointer"
                                  }}
                                >
                                  📞 Call
                                </button>

                                {/* Assign Telecaller Button */}
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setAssignModalLead(item);
                                    setTargetCallerId(String(item.telecallerId || "unassigned"));
                                  }}
                                  title="Assign or reassign telecaller"
                                  style={{
                                    background: "#F8FAFC",
                                    border: "1px solid #CBD5E1",
                                    color: "#334155",
                                    fontWeight: 700,
                                    fontSize: "0.75rem",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    cursor: "pointer"
                                  }}
                                >
                                  👤 Assign
                                </button>

                                {/* Quick Qualify -> FCU Button */}
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => {
                                    setFcuModalLead(item);
                                    setFcuRemarks(`Customer ${custName} contact verified and interested. Forwarding to FCU.`);
                                  }}
                                  title="Forward to FCU for Document Verification"
                                  style={{
                                    background: "#ECFDF5",
                                    border: "1px solid #A7F3D0",
                                    color: "#059669",
                                    fontWeight: 800,
                                    fontSize: "0.75rem",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    cursor: "pointer"
                                  }}
                                >
                                  🛡️ FCU
                                </button>

                                {/* 360° Profile Dossier Button */}
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => setDossierLead(item)}
                                  title="View full customer profile & documents"
                                  style={{
                                    background: "transparent",
                                    color: "#475569",
                                    fontSize: "0.8125rem",
                                    padding: "4px 6px",
                                    cursor: "pointer"
                                  }}
                                >
                                  👁️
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

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 16,
                    paddingTop: 12,
                    borderTop: "1px solid #F1F5F9",
                    fontSize: "0.8125rem",
                    color: "#64748B"
                  }}
                >
                  <div>
                    Showing <strong>{(safeCurrentPage - 1) * PAGE_SIZE + 1}</strong> to{" "}
                    <strong>{Math.min(safeCurrentPage * PAGE_SIZE, totalEntries)}</strong> of{" "}
                    <strong>{totalEntries}</strong> leads
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={safeCurrentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      style={{ cursor: safeCurrentPage === 1 ? "not-allowed" : "pointer" }}
                    >
                      ◀ Previous
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).slice(
                      Math.max(0, safeCurrentPage - 3),
                      Math.min(totalPages, safeCurrentPage + 2)
                    ).map((p) => (
                      <button
                        key={p}
                        className={`btn btn-sm ${p === safeCurrentPage ? "btn-primary" : "btn-secondary"}`}
                        onClick={() => setCurrentPage(p)}
                        style={{
                          fontWeight: p === safeCurrentPage ? 800 : 500,
                          minWidth: 32,
                          cursor: "pointer"
                        }}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={safeCurrentPage === totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      style={{ cursor: safeCurrentPage === totalPages ? "not-allowed" : "pointer" }}
                    >
                      Next ▶
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Staff Calling Team Roster Tab */
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                  flexWrap: "wrap",
                  gap: 12
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.0625rem", fontWeight: 800, color: "#0F172A" }}>
                    Telecalling Officers &amp; Workload Distribution
                  </h3>
                  <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    Manage officer online presence, lead allocations, and password resets
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate("/telecaller-attendance")}
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #CBD5E1",
                    fontWeight: 700,
                    fontSize: "0.8125rem",
                    cursor: "pointer"
                  }}
                >
                  📅 Full Attendance &amp; Tracking Center
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
                  gap: 16
                }}
              >
                {(data?.roster || []).map((c) => {
                  const isOnline = c.presenceStatus === "ONLINE" || c.status === "ACTIVE";

                  return (
                    <div
                      key={c.id || c.dbId}
                      style={{
                        background: "#FFFFFF",
                        border: isOnline ? "1.5px solid #10B981" : "1px solid #E2E8F0",
                        borderRadius: 12,
                        padding: 16,
                        boxShadow: isOnline ? "0 4px 12px rgba(16, 185, 129, 0.08)" : "0 2px 6px rgba(0,0,0,0.02)",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: 12
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            <div
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: "50%",
                                background: isOnline ? "#ECFDF5" : "#F1F5F9",
                                border: `1.5px solid ${isOnline ? "#10B981" : "#CBD5E1"}`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "0.875rem",
                                fontWeight: 800,
                                color: isOnline ? "#059669" : "#64748B"
                              }}
                            >
                              {(c.name || "TC").slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                                {c.name}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                                {c.email}
                              </div>
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: "0.6875rem",
                              fontWeight: 800,
                              padding: "2px 8px",
                              borderRadius: 12,
                              background: isOnline ? "#DCFCE7" : "#F1F5F9",
                              color: isOnline ? "#166534" : "#64748B",
                              border: `1px solid ${isOnline ? "#BBF7D0" : "#E2E8F0"}`
                            }}
                          >
                            {isOnline ? "🟢 ONLINE" : "⚪ OFFLINE"}
                          </span>
                        </div>

                        {/* Caller Metrics */}
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 8,
                            marginTop: 14,
                            background: "#F8FAFC",
                            padding: "10px 12px",
                            borderRadius: 8,
                            border: "1px solid #F1F5F9"
                          }}
                        >
                          <div>
                            <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                              Assigned Leads
                            </div>
                            <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                              {c.assigned || 0}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                              Connected / Qualified
                            </div>
                            <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>
                              {c.closed || c.qualified || 0}
                            </div>
                          </div>
                        </div>

                        <div style={{ marginTop: 10, fontSize: "0.72rem", color: "#64748B", display: "flex", justifyContent: "space-between" }}>
                          <span>Agent ID: <strong style={{ color: "#059669" }}>{c.id || `EMP-TC0${c.dbId}`}</strong></span>
                          <span>Phone: <strong>{c.phone || "—"}</strong></span>
                        </div>
                      </div>

                      {/* Caller Actions */}
                      <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                          onClick={() => {
                            setCallerFilter(String(c.dbId || c.id));
                            setActiveTab("all_leads");
                          }}
                        >
                          👁️ View Leads ({c.assigned || 0})
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                          onClick={() => setResetPassOfficer(c)}
                          title="Reset Password"
                        >
                          🔑 Reset
                        </button>
                        {isOnline && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                            onClick={async () => {
                              if (confirm(`Force ${c.name} OFFLINE and terminate their active calling session?`)) {
                                await telecallerService.forceOffline(c.dbId);
                                showToast(`🔌 ${c.name} has been set to OFFLINE.`);
                                loadData(true);
                              }
                            }}
                            title="Force Offline"
                          >
                            🔌 Kick
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Assign Lead Modal */}
      {assignModalLead && (
        <Modal
          title={`Assign Lead ${assignModalLead.leadNumber}`}
          onClose={() => setAssignModalLead(null)}
        >
          <form onSubmit={handleAssignSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ fontSize: "0.8125rem", color: "#64748B", marginBottom: 4 }}>
                Customer: <strong>{assignModalLead.customerName || assignModalLead.name}</strong> · {assignModalLead.mobile}
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Select Telecaller Officer
              </label>
              <select
                className="input"
                value={targetCallerId}
                onChange={(e) => setTargetCallerId(e.target.value)}
                style={{ width: "100%", fontSize: "0.875rem" }}
              >
                <option value="unassigned">⚠️ Unassigned</option>
                {(data?.roster || []).map((o) => (
                  <option key={o.id || o.dbId} value={String(o.dbId || o.id)}>
                    {o.name} ({o.assigned || 0} active leads)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Assignment Remarks / Notes
              </label>
              <textarea
                className="input"
                rows={3}
                placeholder="Add special calling instructions or customer preferred contact time..."
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                style={{ width: "100%", fontSize: "0.8125rem" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAssignModalLead(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={assignSubmitting}
              >
                {assignSubmitting ? "Assigning..." : "Confirm Assignment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 2: Log Call Disposition Modal */}
      {dispositionModalLead && (
        <Modal
          title={`Log Call Outcome & Disposition: ${dispositionModalLead.leadNumber}`}
          onClose={() => setDispositionModalLead(null)}
        >
          <form onSubmit={handleDispositionSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 8, border: "1px solid #E2E8F0" }}>
              <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                {dispositionModalLead.customerName || dispositionModalLead.name}
              </div>
              <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                Phone: <strong>{dispositionModalLead.mobile}</strong> · Loan: <strong>{fmt(dispositionModalLead.requestedAmount || dispositionModalLead.loanAmount || 0)}</strong>
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Call Disposition Outcome
              </label>
              <select
                className="input"
                value={selectedDisposition}
                onChange={(e) => setSelectedDisposition(e.target.value)}
                style={{ width: "100%", fontSize: "0.875rem" }}
              >
                <option value="CONNECTED">📞 Connected · Interested</option>
                <option value="FOLLOW_UP">⏰ Follow-Up Required</option>
                <option value="CALL_BACK">🔁 Customer Asked for Call Back</option>
                <option value="DOCUMENTS_PENDING">📄 Documents Awaited / Pending Upload</option>
                <option value="RINGING_NO_ANSWER">🔔 Ringing · No Answer</option>
                <option value="SWITCHED_OFF">📵 Switched Off / Not Reachable</option>
                <option value="NOT_INTERESTED">🚫 Not Interested / High Rate / Low Amount</option>
                <option value="QUALIFIED_FOR_FCU">🛡️ Qualified · Ready for FCU Document Check</option>
                <option value="QUALIFIED_FOR_CREDIT">🏦 Qualified · Ready for Credit Sanction</option>
                <option value="REJECTED">❌ Decline / Underage / Unemployed</option>
              </select>
            </div>

            {(selectedDisposition === "FOLLOW_UP" || selectedDisposition === "CALL_BACK") && (
              <div>
                <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                  Next Call Scheduled Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  className="input"
                  value={nextCallDate}
                  onChange={(e) => setNextCallDate(e.target.value)}
                  style={{ width: "100%", fontSize: "0.875rem" }}
                />
              </div>
            )}

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Call Notes &amp; Conversation Details
              </label>
              <textarea
                className="input"
                rows={3}
                placeholder="Enter details of conversation, customer requirements, employer details, or salary bank..."
                value={dispositionRemarks}
                onChange={(e) => setDispositionRemarks(e.target.value)}
                style={{ width: "100%", fontSize: "0.8125rem" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDispositionModalLead(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={dispositionSubmitting}
              >
                {dispositionSubmitting ? "Saving..." : "Save Call Disposition"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 3: Quick Qualify to FCU Modal */}
      {fcuModalLead && (
        <Modal
          title={`Forward to FCU Desk: ${fcuModalLead.leadNumber}`}
          onClose={() => setFcuModalLead(null)}
        >
          <form onSubmit={handleFcuSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#F0FDF4", padding: 14, borderRadius: 8, border: "1px solid #BBF7D0" }}>
              <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#166534" }}>
                🛡️ Verify &amp; Handover to FCU Desk
              </div>
              <div style={{ fontSize: "0.78rem", color: "#15803D", marginTop: 4 }}>
                This lead will be moved to <strong>SENT_TO_FCU</strong> for document tamper detection, KYC, and fraud checks.
              </div>
            </div>

            <div>
              <div style={{ fontSize: "0.8125rem", color: "#475569" }}>
                Customer: <strong>{fcuModalLead.customerName || fcuModalLead.name}</strong> · Loan Requested: <strong>{fmt(fcuModalLead.requestedAmount || fcuModalLead.loanAmount || 0)}</strong>
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                Telecaller Handover Remarks
              </label>
              <textarea
                className="input"
                rows={3}
                value={fcuRemarks}
                onChange={(e) => setFcuRemarks(e.target.value)}
                placeholder="Salary verified via phone call, customer submitted documents..."
                style={{ width: "100%", fontSize: "0.8125rem" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setFcuModalLead(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={fcuSubmitting}
                style={{ background: "#059669", borderColor: "#059669" }}
              >
                {fcuSubmitting ? "Forwarding..." : "Confirm & Send to FCU"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 4: Customer 360° Dossier Preview Modal */}
      {dossierLead && (
        <Modal
          title={`Customer 360° Profile: ${dossierLead.leadNumber}`}
          onClose={() => setDossierLead(null)}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                background: "#F8FAFC",
                padding: 14,
                borderRadius: 8,
                border: "1px solid #E2E8F0"
              }}
            >
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Customer Name
                </div>
                <div style={{ fontSize: "1rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                  {dossierLead.customerName || dossierLead.name}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Current Stage
                </div>
                <div style={{ marginTop: 2 }}>
                  <Bdg t={dossierLead.stage || dossierLead.status} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Mobile / Phone
                </div>
                <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#0F766E", marginTop: 2 }}>
                  {dossierLead.mobile || dossierLead.phone}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Email Address
                </div>
                <div style={{ fontSize: "0.875rem", color: "#334155", marginTop: 2 }}>
                  {dossierLead.email || "—"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  PAN Number
                </div>
                <div className="mono" style={{ fontSize: "0.875rem", fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                  {dossierLead.pan || "—"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Aadhaar Card
                </div>
                <div className="mono" style={{ fontSize: "0.875rem", color: "#334155", marginTop: 2 }}>
                  {dossierLead.aadhaar || "—"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Employer / Company
                </div>
                <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                  {dossierLead.employer || "—"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Monthly Salary
                </div>
                <div style={{ fontSize: "0.875rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>
                  {fmt(dossierLead.monthlyIncome || dossierLead.salary || 0)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Requested Loan
                </div>
                <div style={{ fontSize: "0.875rem", fontWeight: 800, color: "#2563EB", marginTop: 2 }}>
                  {fmt(dossierLead.requestedAmount || dossierLead.loanAmount || 0)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                  Assigned Telecaller
                </div>
                <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                  {dossierLead.telecallerName || "Unassigned"}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDossierLead(null)}
              >
                Close Dossier
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const leadToCall = dossierLead;
                  setDossierLead(null);
                  setDispositionModalLead(leadToCall);
                }}
              >
                📞 Log Call Disposition
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* MODAL 5: Officer Password Reset Modal */}
      {resetPassOfficer && (
        <Modal
          title={`Reset Password for ${resetPassOfficer.name}`}
          onClose={() => setResetPassOfficer(null)}
        >
          <form onSubmit={handleResetPasswordSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ fontSize: "0.8125rem", color: "#64748B" }}>
                Employee ID: <strong>{resetPassOfficer.id || resetPassOfficer.dbId}</strong> · Email: <strong>{resetPassOfficer.email}</strong>
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 700, marginBottom: 6 }}>
                New Password
              </label>
              <input
                type="text"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ width: "100%", fontSize: "0.875rem" }}
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setResetPassOfficer(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={resetPassSubmitting}
              >
                {resetPassSubmitting ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default TelecallerPage;
