import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  creditService,
  CreditLeadItem,
  CreditUnderwriter,
  CreditCommandCenterData
} from "../services/creditService";
import { DateRangeFilter } from "../components/common/DateRangeFilter";
import { isDateInRange, getTodayISTString } from "../utils/dateUtils";

const PAGE_SIZE = 15;

const fmt = (num: number | string | null | undefined) => {
  if (num === null || num === undefined || num === "") return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(num));
};

type MainTabKey =
  | "sent_to_credit"
  | "cam_saved"
  | "video_kyc"
  | "enach"
  | "sanction_agreement"
  | "sent_to_account"
  | "disbursed"
  | "credit_hold"
  | "rejected"
  | "all_leads"
  | "staff";

type SubStageKey =
  | "all"
  | "video_kyc_sent"
  | "video_kyc_submitted"
  | "video_kyc_approved"
  | "enach_pending"
  | "enach_active"
  | "sanction_sent"
  | "sanction_accepted"
  | "agreement_sent"
  | "agreement_accepted";

export function CreditPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<CreditCommandCenterData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Active Main Tab & Sub-Stage
  const [activeMainTab, setActiveMainTab] = useState<MainTabKey>("sent_to_credit");
  const [subStageFilter, setSubStageFilter] = useState<SubStageKey>("all");

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [underwriterFilter, setUnderwriterFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Universal IST Date Filter (Default: All Time)
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [timeframe, setTimeframe] = useState<string>("all");

  // Modals State
  const [assignModalLead, setAssignModalLead] = useState<CreditLeadItem | null>(null);
  const [targetOfficerId, setTargetOfficerId] = useState<string>("");
  const [assignNotes, setAssignNotes] = useState<string>("");
  const [assignSubmitting, setAssignSubmitting] = useState<boolean>(false);

  const [holdModalLead, setHoldModalLead] = useState<CreditLeadItem | null>(null);
  const [holdReason, setHoldReason] = useState<string>("Salary verification / Additional bank statement required");
  const [holdSubmitting, setHoldSubmitting] = useState<boolean>(false);

  const [rejectModalLead, setRejectModalLead] = useState<CreditLeadItem | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("High FOIR / CIBIL default / Underwriting policy decline");
  const [rejectSubmitting, setRejectSubmitting] = useState<boolean>(false);

  const [forwardModalLead, setForwardModalLead] = useState<CreditLeadItem | null>(null);
  const [forwardSubmitting, setForwardSubmitting] = useState<boolean>(false);

  const [dossierLead, setDossierLead] = useState<CreditLeadItem | null>(null);

  const [resetPassOfficer, setResetPassOfficer] = useState<CreditUnderwriter | null>(null);
  const [newPassword, setNewPassword] = useState<string>(`FriendlySalary@${new Date().getFullYear()}`);
  const [resetPassSubmitting, setResetPassSubmitting] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const copyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    showToast(`📋 Copied ${label}: ${text}`);
  };

  // Load Command Center Data
  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    try {
      const res = await creditService.getCommandCenter();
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
      console.error("[CreditPage loadData error]:", err);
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
  }, [activeMainTab, subStageFilter, searchQuery, underwriterFilter, startDate, endDate, timeframe]);

  // Reset sub-stage when main tab changes
  const handleMainTabChange = (tab: MainTabKey) => {
    setActiveMainTab(tab);
    setSubStageFilter("all");
    setCurrentPage(1);
  };

  // IST Date Filtering strictly based on exact real-time stage event timestamps
  const isDateFiltered = Boolean(startDate || endDate || (timeframe && timeframe !== "all"));

  const dateFilteredQueue = useMemo(() => {
    const allQ = data?.queue || [];
    if (!isDateFiltered) return allQ;
    return allQ.filter((item: any) => {
      const targetDate = item.stageDate || item.disbursedAt || item.sanctionAssignedAt || item.sanction_assigned_at || item.creditAssignedAt || item.credit_assigned_at || item.updated_at || item.updatedAt || item.createdAt || item.created_at;
      return isDateInRange(targetDate, startDate, endDate);
    });
  }, [data?.queue, isDateFiltered, startDate, endDate]);

  // Filtered Queue based on Active Main Tab, Sub-Stage, Underwriter, Search
  const filteredQueue = useMemo(() => {
    return dateFilteredQueue.filter((item) => {
      // 1. Main Tab Filter
      if (activeMainTab === "sent_to_credit" && item.stageKey !== "sent_to_credit") return false;
      if (activeMainTab === "cam_saved" && item.stageKey !== "cam_saved") return false;
      if (activeMainTab === "video_kyc") {
        const isVKyc = item.stageKey === "video_kyc_sent" || item.stageKey === "video_kyc_submitted" || item.stageKey === "video_kyc_approved";
        if (!isVKyc) return false;
        if (subStageFilter !== "all" && item.stageKey !== subStageFilter) return false;
      }
      if (activeMainTab === "enach") {
        const isEnach = item.stageKey === "enach_pending" || item.stageKey === "enach_active";
        if (!isEnach) return false;
        if (subStageFilter !== "all" && item.stageKey !== subStageFilter) return false;
      }
      if (activeMainTab === "sanction_agreement") {
        const isSancAgr = item.stageKey === "sanction_sent" || item.stageKey === "sanction_accepted" || item.stageKey === "agreement_sent" || item.stageKey === "agreement_accepted";
        if (!isSancAgr) return false;
        if (subStageFilter !== "all" && item.stageKey !== subStageFilter) return false;
      }
      if (activeMainTab === "sent_to_account" && item.stageKey !== "sent_to_account") return false;
      if (activeMainTab === "disbursed" && item.stageKey !== "disbursed") return false;
      if (activeMainTab === "credit_hold" && item.stageKey !== "credit_hold") return false;
      if (activeMainTab === "rejected" && item.stageKey !== "rejected") return false;

      // 2. Underwriter Filter
      if (underwriterFilter === "unassigned") {
        const isUnassigned = !item.creditManagerId || item.underwriterName === "Unassigned" || item.creditManagerName === "Unassigned";
        if (!isUnassigned) return false;
      } else if (underwriterFilter !== "all") {
        const matchesStaff =
          String(item.creditManagerId) === String(underwriterFilter) ||
          item.underwriterName?.toLowerCase() === underwriterFilter.toLowerCase() ||
          item.creditManagerName?.toLowerCase() === underwriterFilter.toLowerCase();
        if (!matchesStaff) return false;
      }

      // 3. Search Query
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
  }, [dateFilteredQueue, activeMainTab, subStageFilter, underwriterFilter, searchQuery]);

  // Pagination calculation
  const totalEntries = filteredQueue.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedQueue = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredQueue.slice(start, start + PAGE_SIZE);
  }, [filteredQueue, safeCurrentPage]);

  // Real-time KPI Counts from dateFilteredQueue
  const kpis = useMemo(() => {
    const q = dateFilteredQueue;
    const countStage = (s: string) => q.filter((item) => item.stageKey === s).length;

    const vKycSent = countStage("video_kyc_sent");
    const vKycSub = countStage("video_kyc_submitted");
    const vKycAppr = countStage("video_kyc_approved");
    const enachPend = countStage("enach_pending");
    const enachAct = countStage("enach_active");
    const sancSent = countStage("sanction_sent");
    const sancAcc = countStage("sanction_accepted");
    const agrSent = countStage("agreement_sent");
    const agrAcc = countStage("agreement_accepted");

    return {
      total: q.length,
      sent_to_credit: countStage("sent_to_credit"),
      cam_saved: countStage("cam_saved"),
      video_kyc: vKycSent + vKycSub + vKycAppr,
      video_kyc_sent: vKycSent,
      video_kyc_submitted: vKycSub,
      video_kyc_approved: vKycAppr,
      enach: enachPend + enachAct,
      enach_pending: enachPend,
      enach_active: enachAct,
      sanction_agreement: sancSent + sancAcc + agrSent + agrAcc,
      sanction_sent: sancSent,
      sanction_accepted: sancAcc,
      agreement_sent: agrSent,
      agreement_accepted: agrAcc,
      sent_to_account: countStage("sent_to_account"),
      disbursed: countStage("disbursed"),
      credit_hold: countStage("credit_hold"),
      rejected: countStage("rejected")
    };
  }, [dateFilteredQueue]);

  // Modal Handlers
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalLead) return;
    setAssignSubmitting(true);
    try {
      const selectedOff = data?.roster.find(
        (o) => String(o.id) === targetOfficerId || String(o.dbId) === targetOfficerId
      );
      const officerDbId = selectedOff ? selectedOff.dbId : targetOfficerId;
      const success = await creditService.reassignOfficer(
        assignModalLead.workflowId,
        officerDbId,
        assignNotes
      );
      if (success) {
        showToast(`✅ Lead #${assignModalLead.leadNumber} reassigned to ${selectedOff?.name || "Credit Manager"}`);
        setAssignModalLead(null);
        loadData(true);
      } else {
        showToast("⚠️ Reassignment failed. Please try again.");
      }
    } catch {
      showToast("❌ Server error during assignment");
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdModalLead) return;
    setHoldSubmitting(true);
    try {
      const success = await creditService.updateCase(holdModalLead.workflowId, {
        stage: "CREDIT_HOLD",
        caseStatus: "credit_hold",
        rejectionReason: holdReason
      });
      if (success) {
        showToast(`⏳ Case #${holdModalLead.leadNumber} put on Credit Hold`);
        setHoldModalLead(null);
        loadData(true);
      } else {
        showToast("⚠️ Could not update hold status");
      }
    } catch {
      showToast("❌ Server error during hold update");
    } finally {
      setHoldSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalLead) return;
    setRejectSubmitting(true);
    try {
      const success = await creditService.updateCase(rejectModalLead.workflowId, {
        stage: "REJECTED",
        caseStatus: "rejected",
        rejectionReason: rejectReason
      });
      if (success) {
        showToast(`❌ Lead #${rejectModalLead.leadNumber} rejected by Credit Manager`);
        setRejectModalLead(null);
        loadData(true);
      } else {
        showToast("⚠️ Could not reject lead");
      }
    } catch {
      showToast("❌ Server error during rejection");
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleForwardSubmit = async () => {
    if (!forwardModalLead) return;
    setForwardSubmitting(true);
    try {
      const success = await creditService.updateCase(forwardModalLead.workflowId, {
        stage: "SENT_TO_ACCOUNTS",
        caseStatus: "SENT_TO_ACCOUNTS"
      });
      if (success) {
        showToast(`💳 Lead #${forwardModalLead.leadNumber} forwarded to Accounts for Disbursal!`);
        setForwardModalLead(null);
        loadData(true);
      } else {
        showToast("⚠️ Could not forward lead to accounts");
      }
    } catch {
      showToast("❌ Server error during forwarding");
    } finally {
      setForwardSubmitting(false);
    }
  };

  const handleResetPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassOfficer) return;
    setResetPassSubmitting(true);
    try {
      const success = await creditService.resetPassword(resetPassOfficer.dbId, newPassword);
      if (success) {
        showToast(`🔑 Password reset successfully for ${resetPassOfficer.name}!`);
        setResetPassOfficer(null);
        loadData(true);
      } else {
        showToast("⚠️ Password reset failed.");
      }
    } catch {
      showToast("❌ Server error during password reset");
    } finally {
      setResetPassSubmitting(false);
    }
  };

  // Helper for status badge styling
  const getStageBadgeProps = (stageKey: string) => {
    switch (stageKey) {
      case "sent_to_credit":
        return { bg: "#EFF6FF", color: "#2563EB", border: "#BFDBFE", icon: "📥", label: "Sent to Credit" };
      case "cam_saved":
        return { bg: "#F5F3FF", color: "#7C3AED", border: "#DDD6FE", icon: "📑", label: "CAM Saved" };
      case "sanction_sent":
        return { bg: "#EFF6FF", color: "#0284C7", border: "#BAE6FD", icon: "📄", label: "Sanction Sent" };
      case "sanction_accepted":
        return { bg: "#ECFDF5", color: "#059669", border: "#A7F3D0", icon: "✍️", label: "Sanction Accepted" };
      case "agreement_sent":
        return { bg: "#EFF6FF", color: "#4F46E5", border: "#C7D2FE", icon: "📜", label: "Agreement Sent" };
      case "agreement_accepted":
        return { bg: "#ECFDF5", color: "#10B981", border: "#6EE7B7", icon: "🖋️", label: "Agreement Signed" };
      case "video_kyc_sent":
        return { bg: "#FEF3C7", color: "#D97706", border: "#FDE68A", icon: "🎥", label: "Video KYC Sent" };
      case "video_kyc_submitted":
        return { bg: "#EEF2FF", color: "#4338CA", border: "#C7D2FE", icon: "📹", label: "Video KYC Submitted" };
      case "video_kyc_approved":
        return { bg: "#ECFDF5", color: "#059669", border: "#A7F3D0", icon: "✅", label: "Video KYC Approved" };
      case "enach_pending":
        return { bg: "#FFFBEB", color: "#B45309", border: "#FDE68A", icon: "🏦", label: "eNACH Pending" };
      case "enach_active":
        return { bg: "#ECFDF5", color: "#059669", border: "#A7F3D0", icon: "🟢", label: "eNACH Active" };
      case "sent_to_account":
        return { bg: "#F0FDF4", color: "#16A34A", border: "#BBF7D0", icon: "💳", label: "Sent to Accounts" };
      case "disbursed":
        return { bg: "#CCFBF1", color: "#0D9488", border: "#99F6E4", icon: "💰", label: "Disbursed" };
      case "credit_hold":
        return { bg: "#FEF3C7", color: "#D97706", border: "#FDE68A", icon: "⏳", label: "Credit Hold" };
      case "rejected":
        return { bg: "#FEF2F2", color: "#DC2626", border: "#FECACA", icon: "❌", label: "Rejected" };
      default:
        return { bg: "#F1F5F9", color: "#475569", border: "#E2E8F0", icon: "📋", label: stageKey };
    }
  };

  const getCibilBadgeColor = (score: string | number | null | undefined) => {
    if (!score || score === "—" || score === "Not Generated" || score === "null" || score === 0) {
      return { bg: "#F1F5F9", color: "#64748B", text: "Not Generated" };
    }
    const s = String(score).trim();
    if (s.includes("NTC") || s === "-1") return { bg: "#EFF6FF", color: "#2563EB", text: "NTC (-1)" };
    const num = Number(s);
    if (!Number.isFinite(num) || num <= 0) return { bg: "#F1F5F9", color: "#64748B", text: s };
    if (num < 300) return { bg: "#F5F3FF", color: "#6D28D9", text: `${num} (Not Scored)` };
    if (num >= 750) return { bg: "#ECFDF5", color: "#059669", text: `${num} (Excellent)` };
    if (num >= 700) return { bg: "#F0FDF4", color: "#16A34A", text: `${num} (Good)` };
    if (num >= 650) return { bg: "#FEF3C7", color: "#D97706", text: `${num} (Average)` };
    return { bg: "#FEF2F2", color: "#DC2626", text: `${num} (High Risk)` };
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
            boxShadow: "0 10px 25px rgba(0,0,0,0.25)",
            fontSize: "0.875rem",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 10
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Top Banner Header */}
      <div
        style={{
          background: "linear-gradient(135deg, #0F172A 0%, #1E1B4B 60%, #312E81 100%)",
          borderRadius: 16,
          padding: "clamp(16px, 2.5vw, 24px)",
          color: "#FFFFFF",
          boxShadow: "0 10px 25px rgba(15, 23, 42, 0.2)",
          position: "relative",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            position: "relative",
            zIndex: 2,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16
          }}
        >
          {/* Title & Description */}
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: "rgba(99, 102, 241, 0.25)",
                border: "1.5px solid rgba(165, 180, 252, 0.4)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 24
              }}
            >
              🏦
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <h1 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, color: "#FFFFFF" }}>
                  Credit Underwriting Command Center
                </h1>
                <span
                  style={{
                    background: "rgba(99, 102, 241, 0.3)",
                    color: "#A5B4FC",
                    border: "1px solid rgba(165, 180, 252, 0.4)",
                    fontSize: "0.625rem",
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: 4
                  }}
                >
                  LIVE CREDIT LIFECYCLE
                </span>
              </div>
              <p style={{ margin: "4px 0 0 0", color: "#94A3B8", fontSize: "0.8125rem" }}>
                End-to-end credit assessment, CAM calculations, Video KYC, eNACH mandates &amp; Disbursal approvals.
              </p>
            </div>
          </div>

          {/* Right Action Controls */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div
              style={{
                background: "rgba(255, 255, 255, 0.08)",
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: "0.75rem",
                color: "#E2E8F0",
                display: "flex",
                alignItems: "center",
                gap: 6
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: refreshing ? "#F59E0B" : "#10B981"
                }}
              />
              <span>{refreshing ? "Refreshing..." : `Updated: ${lastRefreshed || "Just now"}`}</span>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
              style={{
                background: autoRefresh ? "rgba(16, 185, 129, 0.2)" : "rgba(255, 255, 255, 0.08)",
                color: autoRefresh ? "#34D399" : "#94A3B8",
                border: "1px solid rgba(255, 255, 255, 0.15)",
                fontSize: "0.75rem",
                fontWeight: 700,
                padding: "6px 12px",
                borderRadius: 8
              }}
            >
              {autoRefresh ? "⚡ Auto-Sync ON (15s)" : "⏸️ Auto-Sync OFF"}
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => loadData(false)}
              disabled={refreshing}
              style={{
                background: "#4F46E5",
                color: "#FFFFFF",
                fontSize: "0.75rem",
                fontWeight: 700,
                padding: "6px 14px",
                borderRadius: 8
              }}
            >
              🔄 Refresh Now
            </button>
          </div>
        </div>
      </div>

      {/* Operations Date Filter Bar (Indian Standard Time) */}
      <div style={{ marginBottom: 4 }}>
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
          filteredCount={dateFilteredQueue.length}
          itemLabel="Credit Lifecycle Leads"
        />
      </div>

      {/* Unified Interactive Lifecycle Pipeline Grid */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "10px 12px",
          marginBottom: 4,
          boxShadow: "0 1px 3px rgba(0,0,0,0.02)"
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 105px), 1fr))",
            gap: 8,
            width: "100%",
            boxSizing: "border-box"
          }}
        >
          {[
            { key: "sent_to_credit", icon: "📥", label: "To Credit", fullTitle: "Sent to Credit", count: kpis.sent_to_credit, desc: "Pending", color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" },
            { key: "cam_saved", icon: "📑", label: "CAM Done", fullTitle: "CAM Calculated & Saved", count: kpis.cam_saved, desc: "Calculated", color: "#7C3AED", bg: "#F5F3FF", border: "#DDD6FE" },
            { key: "video_kyc", icon: "🎥", label: "Video KYC", fullTitle: "Video KYC Verification", count: kpis.video_kyc, desc: "KYC Flow", color: "#D97706", bg: "#FFFBEB", border: "#FDE68A" },
            { key: "enach", icon: "🏦", label: "eNACH", fullTitle: "eNACH Mandates (Auto-Debit)", count: kpis.enach, desc: "Mandates", color: "#059669", bg: "#ECFDF5", border: "#A7F3D0" },
            { key: "sanction_agreement", icon: "📜", label: "Sanctions", fullTitle: "Sanction Letters & Agreements", count: kpis.sanction_agreement, desc: "Signed", color: "#4F46E5", bg: "#EEF2FF", border: "#C7D2FE" },
            { key: "sent_to_account", icon: "💳", label: "Accounts", fullTitle: "Sent to Accounts / Payout Ready", count: kpis.sent_to_account, desc: "Ready", color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0" },
            { key: "disbursed", icon: "💰", label: "Disbursed", fullTitle: "Disbursed Loans", count: kpis.disbursed, desc: "Paid Out", color: "#0D9488", bg: "#F0FDFA", border: "#99F6E4" },
            { key: "credit_hold", icon: "⏳", label: "Hold", fullTitle: "Credit On Hold", count: kpis.credit_hold, desc: "On Hold", color: "#D97706", bg: "#FFFBEB", border: "#FDE68A" },
            { key: "rejected", icon: "❌", label: "Rejected", fullTitle: "Rejected Leads", count: kpis.rejected, desc: "Declined", color: "#DC2626", bg: "#FEF2F2", border: "#FECACA" }
          ].map((tab) => {
            const isSelected = activeMainTab === tab.key;
            return (
              <div
                key={tab.key}
                onClick={() => handleMainTabChange(tab.key as MainTabKey)}
                title={tab.fullTitle}
                style={{
                  background: isSelected ? tab.bg : "#F8FAFC",
                  border: isSelected ? `2px solid ${tab.color}` : "1px solid #E2E8F0",
                  borderRadius: 10,
                  padding: "8px 10px",
                  cursor: "pointer",
                  transition: "all 0.15s ease-in-out",
                  boxShadow: isSelected ? `0 4px 12px ${tab.color}25` : "none",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minWidth: 0,
                  minHeight: 64,
                  overflow: "hidden",
                  boxSizing: "border-box"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, minWidth: 0, overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0, overflow: "hidden" }}>
                    <span style={{ fontSize: "0.8rem", flexShrink: 0, lineHeight: 1 }}>{tab.icon}</span>
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        fontWeight: 800,
                        color: isSelected ? tab.color : "#475569",
                        textTransform: "uppercase",
                        letterSpacing: "0.2px",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        minWidth: 0
                      }}
                    >
                      {tab.label}
                    </span>
                  </div>
                  {isSelected && (
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: tab.color, flexShrink: 0 }} />
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4, gap: 4, minWidth: 0, overflow: "hidden" }}>
                  <span style={{ fontSize: "1.25rem", fontWeight: 800, color: isSelected ? tab.color : "#0F172A", fontFamily: "var(--mono)", lineHeight: 1, flexShrink: 0 }}>
                    {tab.count}
                  </span>
                  <span
                    style={{
                      fontSize: "0.625rem",
                      color: isSelected ? tab.color : "#94A3B8",
                      fontWeight: 600,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      textAlign: "right",
                      minWidth: 0
                    }}
                  >
                    {tab.desc}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Table Card with Integrated Header Controls */}
      <div className="card" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, overflow: "hidden" }}>
        {/* Top Header Control Toolbar */}
        <div
          style={{
            padding: "12px 18px",
            background: "#F8FAFC",
            borderBottom: "1px solid #E2E8F0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12
          }}
        >
          {/* Left: Active Stage Title & Sub-Stage Pills */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#0F172A" }}>
                {activeMainTab === "sent_to_credit"
                  ? "📥 Sent to Credit"
                  : activeMainTab === "cam_saved"
                  ? "📑 CAM Saved"
                  : activeMainTab === "video_kyc"
                  ? "🎥 Video KYC"
                  : activeMainTab === "enach"
                  ? "🏦 eNACH Mandates"
                  : activeMainTab === "sanction_agreement"
                  ? "📜 Sanction & Agreement"
                  : activeMainTab === "sent_to_account"
                  ? "💳 Sent to Accounts"
                  : activeMainTab === "disbursed"
                  ? "💰 Disbursed Loans"
                  : activeMainTab === "credit_hold"
                  ? "⏳ Credit Hold"
                  : activeMainTab === "rejected"
                  ? "❌ Rejected Leads"
                  : activeMainTab === "staff"
                  ? "👥 Underwriter Team Roster"
                  : "📋 All Credit Leads"}
              </span>
              <span
                style={{
                  background: "#EEF2FF",
                  color: "#4F46E5",
                  border: "1px solid #C7D2FE",
                  padding: "2px 8px",
                  borderRadius: 12,
                  fontSize: "0.75rem",
                  fontWeight: 800
                }}
              >
                {activeMainTab === "staff" ? `${data?.roster?.length || 0} Officers` : `${filteredQueue.length} Cases`}
              </span>
            </div>

            {/* Sub-Stage Filter Pills (Inline when viewing Video KYC, eNACH, or Sanction & Agreement) */}
            {activeMainTab === "video_kyc" && (
              <div style={{ display: "inline-flex", gap: 6, alignItems: "center", borderLeft: "2px solid #E2E8F0", paddingLeft: 12 }}>
                {[
                  { key: "all", label: `All (${kpis.video_kyc})`, count: kpis.video_kyc },
                  { key: "video_kyc_sent", label: `Sent (${kpis.video_kyc_sent})`, count: kpis.video_kyc_sent },
                  { key: "video_kyc_submitted", label: `Submitted (${kpis.video_kyc_submitted})`, count: kpis.video_kyc_submitted },
                  { key: "video_kyc_approved", label: `Approved (${kpis.video_kyc_approved})`, count: kpis.video_kyc_approved }
                ].map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setSubStageFilter(pill.key as SubStageKey)}
                    style={{
                      padding: "3px 9px",
                      borderRadius: 16,
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      border: `1px solid ${subStageFilter === pill.key ? "#D97706" : "#CBD5E1"}`,
                      background: subStageFilter === pill.key ? "#D97706" : "#FFFFFF",
                      color: subStageFilter === pill.key ? "#FFFFFF" : "#475569",
                      cursor: "pointer"
                    }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}

            {activeMainTab === "enach" && (
              <div style={{ display: "inline-flex", gap: 6, alignItems: "center", borderLeft: "2px solid #E2E8F0", paddingLeft: 12 }}>
                {[
                  { key: "all", label: `All (${kpis.enach})`, count: kpis.enach },
                  { key: "enach_pending", label: `Pending (${kpis.enach_pending})`, count: kpis.enach_pending },
                  { key: "enach_active", label: `Active (${kpis.enach_active})`, count: kpis.enach_active }
                ].map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setSubStageFilter(pill.key as SubStageKey)}
                    style={{
                      padding: "3px 9px",
                      borderRadius: 16,
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      border: `1px solid ${subStageFilter === pill.key ? "#059669" : "#CBD5E1"}`,
                      background: subStageFilter === pill.key ? "#059669" : "#FFFFFF",
                      color: subStageFilter === pill.key ? "#FFFFFF" : "#475569",
                      cursor: "pointer"
                    }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}

            {activeMainTab === "sanction_agreement" && (
              <div style={{ display: "inline-flex", gap: 6, alignItems: "center", borderLeft: "2px solid #E2E8F0", paddingLeft: 12 }}>
                {[
                  { key: "all", label: `All (${kpis.sanction_agreement})`, count: kpis.sanction_agreement },
                  { key: "sanction_sent", label: `Sanction Sent (${kpis.sanction_sent})`, count: kpis.sanction_sent },
                  { key: "sanction_accepted", label: `Sanction Accepted (${kpis.sanction_accepted})`, count: kpis.sanction_accepted },
                  { key: "agreement_sent", label: `Agreement Sent (${kpis.agreement_sent})`, count: kpis.agreement_sent },
                  { key: "agreement_accepted", label: `Agreement Signed (${kpis.agreement_accepted})`, count: kpis.agreement_accepted }
                ].map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setSubStageFilter(pill.key as SubStageKey)}
                    style={{
                      padding: "3px 9px",
                      borderRadius: 16,
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      border: `1px solid ${subStageFilter === pill.key ? "#4F46E5" : "#CBD5E1"}`,
                      background: subStageFilter === pill.key ? "#4F46E5" : "#FFFFFF",
                      color: subStageFilter === pill.key ? "#FFFFFF" : "#475569",
                      cursor: "pointer"
                    }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Master View Toggles, Underwriter Filter & Search Input */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {/* Quick Toggle: All Leads */}
            <button
              type="button"
              onClick={() => handleMainTabChange("all_leads")}
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: "0.78rem",
                fontWeight: 700,
                border: `1px solid ${activeMainTab === "all_leads" ? "#334155" : "#CBD5E1"}`,
                background: activeMainTab === "all_leads" ? "#334155" : "#FFFFFF",
                color: activeMainTab === "all_leads" ? "#FFFFFF" : "#475569",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 5
              }}
            >
              <span>📋 All Leads</span>
              <span style={{ opacity: 0.8 }}>({kpis.total})</span>
            </button>

            {/* Quick Toggle: Underwriter Roster */}
            <button
              type="button"
              onClick={() => handleMainTabChange("staff")}
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                fontSize: "0.78rem",
                fontWeight: 700,
                border: `1px solid ${activeMainTab === "staff" ? "#0284C7" : "#CBD5E1"}`,
                background: activeMainTab === "staff" ? "#0284C7" : "#FFFFFF",
                color: activeMainTab === "staff" ? "#FFFFFF" : "#475569",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 5
              }}
            >
              <span>👥 Team</span>
              <span style={{ opacity: 0.8 }}>({data?.roster?.length || 0})</span>
            </button>

            {/* Underwriter Dropdown */}
            {activeMainTab !== "staff" && (
              <select
                value={underwriterFilter}
                onChange={(e) => setUnderwriterFilter(e.target.value)}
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
                <option value="all">👥 All Underwriters ({data?.roster?.length || 0})</option>
                <option value="unassigned">⚠️ Unassigned Cases</option>
                {data?.roster?.map((off) => (
                  <option key={off.id} value={String(off.dbId || off.id)}>
                    👤 {off.name} ({off.assigned || 0} cases)
                  </option>
                ))}
              </select>
            )}

            {/* Search Box */}
            {activeMainTab !== "staff" && (
              <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                <input
                  type="text"
                  placeholder="Search Lead ID, Name, Mobile, PAN..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    padding: "6px 28px 6px 12px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: "0.8125rem",
                    width: 240,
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
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      fontSize: "0.8125rem",
                      color: "#94A3B8"
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Card Body Content */}
        <div style={{ padding: "clamp(12px, 2vw, 20px)" }}>
          {/* QUEUE VIEWS */}
          {activeMainTab !== "staff" && (
            <div>

              {/* Data Table */}
              <div className="table-responsive" style={{ overflowX: "auto" }}>
                <table
                  className="table"
                  style={{
                    width: "100%",
                    textAlign: "left",
                    fontSize: "0.8125rem",
                    borderCollapse: "collapse"
                  }}
                >
                  <thead>
                    <tr style={{ background: "#F1F5F9", color: "#475569", fontWeight: 700, borderBottom: "2px solid #CBD5E1" }}>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 120 }}>Lead / App ID</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 160 }}>Applicant &amp; City</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 110 }}>Mobile</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 140 }}>Bureau &amp; KYC</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 170 }}>Job / Salary</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 110 }}>Loan Amount</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 130 }}>Credit Officer</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", minWidth: 150 }}>Lifecycle Stage</th>
                      <th style={{ padding: "12px 14px", verticalAlign: "middle", textAlign: "right", minWidth: 180 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: "center", padding: 40, color: "#64748B" }}>
                          <div style={{ fontSize: "1.2rem", marginBottom: 6 }}>⏳</div>
                          <div>Loading Credit records from leads database...</div>
                        </td>
                      </tr>
                    ) : paginatedQueue.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: "center", padding: 40, color: "#94A3B8" }}>
                          <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>🔍</div>
                          <div style={{ fontWeight: 600, color: "#475569" }}>No leads matching this filter.</div>
                          <div style={{ fontSize: "0.75rem", marginTop: 4 }}>
                            Try adjusting your search query or selecting a different stage tab.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedQueue.map((item) => {
                        const stageBadge = getStageBadgeProps(item.stageKey);
                        const cibilBadge = getCibilBadgeColor(item.cibilScore);
                        const isDisb = item.stageKey === "disbursed";
                        const isRej = item.stageKey === "rejected";
                        const isHld = item.stageKey === "credit_hold";
                        const isAccount = item.stageKey === "sent_to_account";

                        return (
                          <tr key={item.workflowId} style={{ borderBottom: "1px solid #E2E8F0" }}>
                            {/* 1. Lead / App ID */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: "0.8125rem",
                                    fontWeight: 800,
                                    color: "#4F46E5",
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
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div
                                style={{
                                  fontWeight: 700,
                                  color: "#0F172A",
                                  fontSize: "0.8125rem",
                                  cursor: "pointer"
                                }}
                                onClick={() =>
                                  navigate(
                                    `/customers?search=${encodeURIComponent(
                                      item.mobile || item.leadNumber || item.name
                                    )}&from=credit`
                                  )
                                }
                                title="Click to view Customer 360 File"
                              >
                                {item.name}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                                📍 {item.city || "Delhi / NCR"}
                              </div>
                            </td>

                            {/* 3. Mobile */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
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

                            {/* 4. Bureau & KYC */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    background: cibilBadge.bg,
                                    color: cibilBadge.color,
                                    display: "inline-block",
                                    width: "fit-content"
                                  }}
                                >
                                  CIBIL: {cibilBadge.text}
                                </span>
                                <div style={{ display: "flex", gap: 5, fontSize: "0.6875rem", color: "#64748B" }}>
                                  <span>PAN: <strong style={{ color: item.panVerified ? "#059669" : "#DC2626" }}>{item.panVerified ? "✓" : "—"}</strong></span>
                                  <span>UIDAI: <strong style={{ color: item.aadhaarVerified ? "#059669" : "#DC2626" }}>{item.aadhaarVerified ? "✓" : "—"}</strong></span>
                                </div>
                              </div>
                            </td>

                            {/* 5. Job / Monthly Salary */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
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
                              <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700, marginTop: 1 }}>
                                {fmt(item.salary)}/mo
                              </div>
                            </td>

                            {/* 6. Loan Amount */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div className="mono" style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#0F172A" }}>
                                {fmt(item.loanAmount)}
                              </div>
                            </td>

                            {/* 7. Credit Officer */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignModalLead(item);
                                  setTargetOfficerId(item.creditManagerId ? String(item.creditManagerId) : "unassigned");
                                  setAssignNotes("");
                                }}
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  background: item.creditManagerName === "Unassigned" ? "#FEF2F2" : "#EEF2FF",
                                  color: item.creditManagerName === "Unassigned" ? "#DC2626" : "#4F46E5",
                                  padding: "4px 8px",
                                  borderRadius: 6,
                                  border: `1px solid ${
                                    item.creditManagerName === "Unassigned" ? "#FECACA" : "#C7D2FE"
                                  }`,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5
                                }}
                                title="Click to assign or change Credit Manager"
                              >
                                <span>👤 {item.creditManagerName || "Unassigned"}</span>
                                <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                              </button>
                            </td>

                            {/* 8. Stage Badge & Transition Timestamp */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "3px 8px",
                                    borderRadius: 5,
                                    background: stageBadge.bg,
                                    color: stageBadge.color,
                                    border: `1px solid ${stageBadge.border}`,
                                    whiteSpace: "nowrap",
                                    width: "fit-content"
                                  }}
                                >
                                  {stageBadge.icon} {item.stageDisplay}
                                </span>
                                {item.stageDateFormatted && (
                                  <span style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 600 }}>
                                    📅 {item.stageDateFormatted}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* 9. Actions Column */}
                            <td style={{ padding: "12px 14px", verticalAlign: "middle", textAlign: "right" }}>
                              <div
                                style={{
                                  display: "inline-flex",
                                  gap: 5,
                                  alignItems: "center",
                                  whiteSpace: "nowrap"
                                }}
                              >
                                {/* View Customer 360 File Button */}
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
                                  onClick={() =>
                                    navigate(
                                      `/customers?search=${encodeURIComponent(
                                        item.mobile || item.leadNumber || item.name
                                      )}&from=credit`
                                    )
                                  }
                                  title="View Full Customer File & Documents"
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

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 16,
                    paddingTop: 12,
                    borderTop: "1px solid #E2E8F0",
                    flexWrap: "wrap",
                    gap: 10
                  }}
                >
                  <div style={{ fontSize: "0.78125rem", color: "#64748B" }}>
                    Showing Page <strong style={{ color: "#0F172A" }}>{safeCurrentPage}</strong> of{" "}
                    <strong>{totalPages}</strong> ({totalEntries} Total Cases)
                  </div>

                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safeCurrentPage === 1}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        border: "1px solid #CBD5E1",
                        background: safeCurrentPage === 1 ? "#F1F5F9" : "#FFFFFF",
                        cursor: safeCurrentPage === 1 ? "not-allowed" : "pointer"
                      }}
                    >
                      ← Previous
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safeCurrentPage === totalPages}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        border: "1px solid #CBD5E1",
                        background: safeCurrentPage === totalPages ? "#F1F5F9" : "#FFFFFF",
                        cursor: safeCurrentPage === totalPages ? "not-allowed" : "pointer"
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAFF MEMBERS ROSTER TAB */}
          {activeMainTab === "staff" && (
            <div>
              <div style={{ marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "#0F172A" }}>
                    Credit Underwriting Team Roster
                  </h3>
                  <p style={{ margin: "3px 0 0 0", fontSize: "0.78rem", color: "#64748B" }}>
                    Manage credit manager credentials, workload distribution, and live online presence.
                  </p>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
                {data?.roster?.map((off) => (
                  <div
                    key={off.id}
                    style={{
                      border: "1px solid #E2E8F0",
                      borderRadius: 12,
                      padding: 18,
                      background: "#FFFFFF",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.02)"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: "50%",
                            background: "#EEF2FF",
                            color: "#4F46E5",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "1rem"
                          }}
                        >
                          {off.name.charAt(0)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                            {off.name}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                            {off.role} · {off.id}
                          </div>
                        </div>
                      </div>

                      <span
                        style={{
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 20,
                          background: off.isOnline ? "#ECFDF5" : off.isIdle ? "#FEF3C7" : "#F1F5F9",
                          color: off.isOnline ? "#059669" : off.isIdle ? "#D97706" : "#64748B",
                          border: `1px solid ${off.isOnline ? "#A7F3D0" : off.isIdle ? "#FDE68A" : "#E2E8F0"}`
                        }}
                      >
                        {off.isOnline ? "🟢 Online" : off.isIdle ? "🟡 Idle" : "⚪ Offline"}
                      </span>
                    </div>

                    <div style={{ fontSize: "0.75rem", color: "#475569", display: "flex", flexDirection: "column", gap: 4, marginBottom: 14 }}>
                      <div>📧 {off.email}</div>
                      <div>📞 {off.phone}</div>
                      <div>🕒 Last Active: {off.lastActive}</div>
                    </div>

                    {/* Stats Grid */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, 1fr)",
                        gap: 8,
                        background: "#F8FAFC",
                        padding: 10,
                        borderRadius: 8,
                        marginBottom: 14,
                        textAlign: "center"
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700 }}>Assigned</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#2563EB" }}>{off.assigned}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700 }}>CAM Saved</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#7C3AED" }}>{off.camSaved}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700 }}>Approved</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#059669" }}>{off.closed}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: Assign Underwriter */}
      {assignModalLead && (
        <div className="modal-overlay" style={{ background: "rgba(0,0,0,0.6)", zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: 450, padding: 24, borderRadius: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", fontWeight: 800, color: "#0F172A" }}>
              Reassign Credit Manager
            </h3>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.8125rem", color: "#64748B" }}>
              Reassign Lead #{assignModalLead.leadNumber} ({assignModalLead.name}) to another Credit Underwriter.
            </p>

            <form onSubmit={handleAssignSubmit}>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, marginBottom: 4 }}>
                  Select Credit Manager:
                </label>
                <select
                  value={targetOfficerId}
                  onChange={(e) => setTargetOfficerId(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: "0.8125rem"
                  }}
                  required
                >
                  <option value="unassigned">⚠️ Unassigned</option>
                  {(() => {
                    const allRoster = data?.roster || [];
                    const branchId = (assignModalLead as any).branchId;
                    const branchFiltered = branchId
                      ? allRoster.filter((off: any) => Number(off.branchId) === Number(branchId))
                      : allRoster;
                    return branchFiltered.map((off) => (
                      <option key={off.id} value={String(off.dbId || off.id)}>
                        {off.name} ({off.currentStatus})
                      </option>
                    ));
                  })()}
                </select>
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, marginBottom: 4 }}>
                  Reassignment Reason / Notes:
                </label>
                <textarea
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="e.g. Workload balancing, specialized bureau review"
                  rows={3}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: "0.8125rem"
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setAssignModalLead(null)}
                  disabled={assignSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={assignSubmitting}>
                  {assignSubmitting ? "Assigning..." : "Confirm Reassign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Credit Hold */}
      {holdModalLead && (
        <div className="modal-overlay" style={{ background: "rgba(0,0,0,0.6)", zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: 450, padding: 24, borderRadius: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", fontWeight: 800, color: "#D97706" }}>
              ⏳ Put Lead on Credit Hold
            </h3>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.8125rem", color: "#64748B" }}>
              Lead #{holdModalLead.leadNumber} ({holdModalLead.name}) will be placed in Credit Hold stage.
            </p>

            <form onSubmit={handleHoldSubmit}>
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, marginBottom: 4 }}>
                  Hold Reason / Clarification Required:
                </label>
                <textarea
                  value={holdReason}
                  onChange={(e) => setHoldReason(e.target.value)}
                  rows={3}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: "0.8125rem"
                  }}
                  required
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setHoldModalLead(null)}
                  disabled={holdSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn"
                  style={{ background: "#D97706", color: "#FFFFFF" }}
                  disabled={holdSubmitting}
                >
                  {holdSubmitting ? "Updating..." : "Put on Hold"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Reject Lead */}
      {rejectModalLead && (
        <div className="modal-overlay" style={{ background: "rgba(0,0,0,0.6)", zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: 450, padding: 24, borderRadius: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", fontWeight: 800, color: "#DC2626" }}>
              ✕ Reject Credit Application
            </h3>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.8125rem", color: "#64748B" }}>
              Are you sure you want to reject Lead #{rejectModalLead.leadNumber} ({rejectModalLead.name})?
            </p>

            <form onSubmit={handleRejectSubmit}>
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, marginBottom: 4 }}>
                  Rejection Reason / Category:
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: "0.8125rem"
                  }}
                  required
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRejectModalLead(null)}
                  disabled={rejectSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn"
                  style={{ background: "#DC2626", color: "#FFFFFF" }}
                  disabled={rejectSubmitting}
                >
                  {rejectSubmitting ? "Rejecting..." : "Confirm Rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Disburse Ready (Send to Accounts) */}
      {forwardModalLead && (
        <div className="modal-overlay" style={{ background: "rgba(0,0,0,0.6)", zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: 450, padding: 24, borderRadius: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", fontWeight: 800, color: "#059669" }}>
              ✓ Forward to Accounts Desk
            </h3>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.8125rem", color: "#64748B" }}>
              Approve credit sanction and forward Lead #{forwardModalLead.leadNumber} ({forwardModalLead.name}) to Accounts for payout disbursal.
            </p>

            <div
              style={{
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                padding: 12,
                borderRadius: 8,
                marginBottom: 18,
                fontSize: "0.8125rem"
              }}
            >
              <div><strong>Sanction Amount:</strong> {fmt(forwardModalLead.loanAmount)}</div>
              <div><strong>Applicant:</strong> {forwardModalLead.name} ({forwardModalLead.mobile})</div>
              <div><strong>Employer:</strong> {forwardModalLead.employer}</div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setForwardModalLead(null)}
                disabled={forwardSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{ background: "#059669", color: "#FFFFFF" }}
                onClick={handleForwardSubmit}
                disabled={forwardSubmitting}
              >
                {forwardSubmitting ? "Forwarding..." : "Confirm & Send to Accounts"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Reset Password */}
      {resetPassOfficer && (
        <div className="modal-overlay" style={{ background: "rgba(0,0,0,0.6)", zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: 420, padding: 24, borderRadius: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", fontWeight: 800, color: "#0F172A" }}>
              🔑 Reset Underwriter Password
            </h3>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.8125rem", color: "#64748B" }}>
              Set a new login password for <strong>{resetPassOfficer.name}</strong> ({resetPassOfficer.email}).
            </p>

            <form onSubmit={handleResetPassSubmit}>
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, marginBottom: 4 }}>
                  New Password:
                </label>
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: "0.875rem",
                    fontFamily: "var(--mono)"
                  }}
                  required
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setResetPassOfficer(null)}
                  disabled={resetPassSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={resetPassSubmitting}>
                  {resetPassSubmitting ? "Resetting..." : "Save Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Full Dossier & CAM Viewer */}
      {dossierLead && (
        <div className="modal-overlay" style={{ background: "rgba(0,0,0,0.6)", zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: 650, maxHeight: "85vh", overflowY: "auto", padding: 24, borderRadius: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "#0F172A" }}>
                  Credit Dossier: {dossierLead.name}
                </h3>
                <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                  Lead #{dossierLead.leadNumber} · App #{dossierLead.appNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDossierLead(null)}
                style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#94A3B8" }}
              >
                ✕
              </button>
            </div>

            {/* Grid of details */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 8 }}>
                <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700 }}>APPLICANT DETAILS</div>
                <div style={{ fontSize: "0.8125rem", marginTop: 4 }}>
                  <div><strong>Mobile:</strong> {dossierLead.mobile}</div>
                  <div><strong>City:</strong> {dossierLead.city}</div>
                  <div><strong>Employer:</strong> {dossierLead.employer}</div>
                  <div><strong>Salary:</strong> {fmt(dossierLead.salary)}/mo</div>
                </div>
              </div>

              <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 8 }}>
                <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700 }}>KYC &amp; BUREAU STATUS</div>
                <div style={{ fontSize: "0.8125rem", marginTop: 4 }}>
                  <div><strong>PAN:</strong> {dossierLead.pan} ({dossierLead.panVerified ? "Verified ✓" : "Pending"})</div>
                  <div><strong>Aadhaar:</strong> {dossierLead.aadhaar} ({dossierLead.aadhaarVerified ? "Verified ✓" : "Pending"})</div>
                  <div><strong>CIBIL Score:</strong> {dossierLead.cibilScore || "—"} ({dossierLead.cibilGrade || "N/A"})</div>
                </div>
              </div>
            </div>

            {/* CAM Details */}
            <div style={{ background: "#F5F3FF", border: "1px solid #DDD6FE", padding: 14, borderRadius: 8, marginBottom: 16 }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#7C3AED", marginBottom: 6 }}>
                📑 CREDIT APPRAISAL MEMO (CAM)
              </div>
              {dossierLead.camDetails ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, fontSize: "0.8125rem" }}>
                  <div>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>Approved Amount</div>
                    <div style={{ fontWeight: 800, color: "#0F172A" }}>{fmt(dossierLead.camDetails.loanApproved)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>Daily ROI</div>
                    <div style={{ fontWeight: 800, color: "#0F172A" }}>{dossierLead.camDetails.roi ? `${dossierLead.camDetails.roi}%` : "1.0%"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>Tenure</div>
                    <div style={{ fontWeight: 800, color: "#0F172A" }}>{dossierLead.camDetails.tenure ? `${dossierLead.camDetails.tenure} Days` : "30 Days"}</div>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: "0.8125rem", color: "#64748B" }}>
                  No CAM calculations generated yet. Applied amount: <strong>{fmt(dossierLead.loanAmount)}</strong>
                </div>
              )}
            </div>

            {/* Lifecycle Stages Status */}
            <div style={{ background: "#F8FAFC", padding: 14, borderRadius: 8, marginBottom: 16 }}>
              <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#334155", marginBottom: 8 }}>
                ⚡ LIFECYCLE VERIFICATION PROGRESS
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: "0.78125rem" }}>
                <div>📄 <strong>Sanction Letter:</strong> {dossierLead.sanctionDetails?.status || "Pending"}</div>
                <div>📜 <strong>Loan Agreement:</strong> {dossierLead.agreementDetails?.status || "Pending"}</div>
                <div>🎥 <strong>Video KYC:</strong> {dossierLead.videoKycDetails?.status || "Pending"}</div>
                <div>🏦 <strong>eNACH Mandate:</strong> {dossierLead.enachDetails?.status || "Pending"}</div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDossierLead(null)}
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CreditPage;
