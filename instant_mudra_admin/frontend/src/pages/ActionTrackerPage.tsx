import React, { useState, useEffect, useRef, useMemo } from "react";
import dashboardService from "../services/dashboardService";
import { LiveTrackerData, HoldCase, FollowupItem, DocRequiredItem } from "../types";
import { LeadDetailModal, LeadDetailData } from "../components/common/LeadDetailModal";
import { fmt } from "../utils/formatters";

type ActiveTab = "holds" | "followups" | "docs";

export function ActionTrackerPage() {
  const [data, setData] = useState<LiveTrackerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("holds");
  const [searchQuery, setSearchQuery] = useState("");
  const [panelFilter, setPanelFilter] = useState("ALL");
  const [subFilter, setSubFilter] = useState("ALL");
  
  // Real-time polling settings
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState(10);
  const [countdown, setCountdown] = useState(10);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>("Just now");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Selected lead modal
  const [selectedLead, setSelectedLead] = useState<LeadDetailData | null>(null);

  const fetchTrackerData = async (silent = false) => {
    if (!silent) setIsSyncing(true);
    try {
      const res = await dashboardService.getLiveTrackerData();
      if (res) {
        setData(res);
        setLastSyncTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      }
    } catch (err) {
      console.error("Live Tracker fetch error:", err);
    } finally {
      setLoading(false);
      setIsSyncing(false);
      setCountdown(refreshIntervalSec);
    }
  };

  // Initial load
  useEffect(() => {
    fetchTrackerData();
  }, []);

  // Real-time interval & countdown
  useEffect(() => {
    if (!autoRefresh) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchTrackerData(true);
          return refreshIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRefresh, refreshIntervalSec]);

  // Action: Complete Followup
  const handleCompleteFollowup = async (followupId: string) => {
    if (!window.confirm("Are you sure you want to mark this follow-up as COMPLETED?")) return;
    try {
      const ok = await dashboardService.updateFollowupStatus(followupId, "COMPLETED", "Marked completed by Admin");
      if (ok) {
        fetchTrackerData(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Action: Release Hold
  const handleReleaseHold = async (leadId: string | number) => {
    if (!window.confirm("Release hold on this application and send back to Credit processing?")) return;
    try {
      const ok = await dashboardService.updateHoldStatus(leadId, "RELEASE_HOLD", "Hold released from Admin Action Tracker");
      if (ok) {
        fetchTrackerData(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Action: Copy link to clipboard
  const handleCopyLink = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Helpers to inspect lead
  const handleOpenLead = (item: any) => {
    setSelectedLead({
      id: String(item.lead_id || item.id || item.user_id || ""),
      leadNumber: item.lead_number,
      customerName: item.customer_name || "Applicant",
      mobile: item.mobile || "",
      requestedAmount: item.requested_amount || 0,
      approvedAmount: item.approved_amount || 0,
      status: item.lead_status || item.status || "IN_PROGRESS",
    });
  };

  const summary = data?.summary || {
    totalHolds: 0,
    telecallerHolds: 0,
    creditHolds: 0,
    sanctionHolds: 0,
    operationsHolds: 0,
    totalFollowups: 0,
    pendingFollowups: 0,
    dueFollowups: 0,
    todayFollowups: 0,
    completedFollowups: 0,
    totalDocsRequired: 0,
    rejectedDocsCount: 0,
    onboardingPendingCount: 0,
    creditDocRequestsCount: 0,
  };

  // Filtered Holds
  const filteredHolds = useMemo(() => {
    if (!data?.holds) return [];
    return data.holds.filter((h) => {
      const matchesSearch =
        !searchQuery ||
        h.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        h.mobile?.includes(searchQuery) ||
        h.lead_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        h.hold_reason?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesPanel =
        panelFilter === "ALL" ||
        (panelFilter === "CREDIT" && h.panel_source.includes("Credit")) ||
        (panelFilter === "TELECALLER" && h.panel_source.includes("Telecall")) ||
        (panelFilter === "SANCTION" && h.panel_source.includes("Sanction")) ||
        (panelFilter === "OPERATIONS" && !h.panel_source.includes("Credit") && !h.panel_source.includes("Sanction") && !h.panel_source.includes("Telecall"));

      return matchesSearch && matchesPanel;
    });
  }, [data?.holds, searchQuery, panelFilter]);

  // Filtered Followups
  const filteredFollowups = useMemo(() => {
    if (!data?.followups) return [];
    const now = new Date();
    const todayStr = now.toDateString();

    return data.followups.filter((f) => {
      const matchesSearch =
        !searchQuery ||
        f.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.mobile?.includes(searchQuery) ||
        f.lead_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.officer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.remarks?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesPanel =
        panelFilter === "ALL" ||
        (panelFilter === "CREDIT" && f.panel === "Credit") ||
        (panelFilter === "TELECALLER" && f.panel === "Telecaller");

      let matchesSub = true;
      const fTime = new Date(f.followup_time);
      if (subFilter === "OVERDUE") {
        matchesSub = f.status === "PENDING" && fTime <= now;
      } else if (subFilter === "TODAY") {
        matchesSub = f.status === "PENDING" && fTime.toDateString() === todayStr;
      } else if (subFilter === "COMPLETED") {
        matchesSub = f.status === "COMPLETED";
      } else if (subFilter === "PENDING") {
        matchesSub = f.status === "PENDING";
      }

      return matchesSearch && matchesPanel && matchesSub;
    });
  }, [data?.followups, searchQuery, panelFilter, subFilter]);

  // Filtered Document Requests
  const filteredDocs = useMemo(() => {
    if (!data?.docRequests) return [];
    return data.docRequests.filter((d) => {
      const matchesSearch =
        !searchQuery ||
        d.customer_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.mobile?.includes(searchQuery) ||
        d.lead_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.doc_type?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.reason?.toLowerCase().includes(searchQuery.toLowerCase());

      let matchesSub = true;
      if (subFilter === "REJECTED") {
        matchesSub = d.requirement_type === "REUPLOAD_REQUIRED";
      } else if (subFilter === "ONBOARDING") {
        matchesSub = d.requirement_type === "ONBOARDING_INCOMPLETE";
      } else if (subFilter === "DIRECT_REQUEST") {
        matchesSub = d.requirement_type === "DIRECT_REQUEST";
      }

      return matchesSearch && matchesSub;
    });
  }, [data?.docRequests, searchQuery, subFilter]);

  return (
    <div style={{ padding: "16px 20px", maxWidth: 1440, margin: "0 auto" }}>
      {/* Real-time Header Control Bar */}
      <div
        style={{
          background: "linear-gradient(135deg, #042F2E 0%, #0F766E 100%)",
          borderRadius: 16,
          padding: "18px 24px",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 16,
          boxShadow: "0 10px 25px -5px rgba(15, 118, 110, 0.25)",
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: "1.4rem" }}>🎯</span>
            <h1 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, letterSpacing: "-0.02em" }}>
              Live Real-Time Operations Tracker
            </h1>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: autoRefresh ? "rgba(16, 185, 129, 0.22)" : "rgba(245, 158, 11, 0.22)",
                border: `1px solid ${autoRefresh ? "#10B981" : "#F59E0B"}`,
                color: autoRefresh ? "#34D399" : "#FBBF24",
                padding: "3px 10px",
                borderRadius: 9999,
                fontSize: "0.74rem",
                fontWeight: 800,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: autoRefresh ? "#10B981" : "#F59E0B",
                  boxShadow: autoRefresh ? "0 0 10px #10B981" : "none",
                  animation: autoRefresh ? "pulse 1.8s infinite" : "none",
                }}
              />
              {autoRefresh ? `LIVE • Auto-refreshing in ${countdown}s` : "POLLING PAUSED"}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: "0.82rem", color: "#CCFBF1", fontWeight: 500 }}>
            Real-time live monitoring for Panel Holds, Due Callbacks & Customer Document Uploads across all panels
          </p>
        </div>

        {/* Real-time controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              background: "rgba(0,0,0,0.25)",
              padding: "6px 12px",
              borderRadius: 10,
              fontSize: "0.78rem",
              color: "#99F6E4",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span>🕒 Last synced:</span>
            <strong style={{ color: "#fff" }}>{lastSyncTime}</strong>
          </div>

          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            style={{
              background: autoRefresh ? "rgba(255,255,255,0.15)" : "rgba(245, 158, 11, 0.3)",
              border: "1px solid rgba(255,255,255,0.25)",
              color: "#fff",
              padding: "7px 12px",
              borderRadius: 10,
              fontSize: "0.8rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
            title={autoRefresh ? "Pause Auto Refresh" : "Enable Auto Refresh"}
          >
            {autoRefresh ? "⏸ Pause Polling" : "▶ Resume Auto"}
          </button>

          <button
            onClick={() => fetchTrackerData()}
            disabled={isSyncing}
            style={{
              background: "#10B981",
              border: "none",
              color: "#fff",
              padding: "7px 14px",
              borderRadius: 10,
              fontSize: "0.82rem",
              fontWeight: 800,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
              boxShadow: "0 4px 12px rgba(16, 185, 129, 0.4)",
              opacity: isSyncing ? 0.7 : 1,
            }}
          >
            <span style={{ display: "inline-block", transform: isSyncing ? "rotate(360deg)" : "none", transition: "transform 0.7s linear" }}>
              🔄
            </span>
            {isSyncing ? "Syncing..." : "Sync Now"}
          </button>
        </div>
      </div>

      {/* 3 Prominent Real-time KPI Cards (Interactive Tab Switchers) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 16, marginBottom: 20 }}>
        {/* Card 1: Holds */}
        <div
          onClick={() => {
            setActiveTab("holds");
            setSubFilter("ALL");
          }}
          style={{
            background: activeTab === "holds" ? "#FEF2F2" : "#FFFFFF",
            border: `2px solid ${activeTab === "holds" ? "#EF4444" : "#FEE2E2"}`,
            borderRadius: 16,
            padding: "18px 20px",
            cursor: "pointer",
            transition: "all 0.2s ease",
            boxShadow: activeTab === "holds" ? "0 8px 20px -4px rgba(239, 68, 68, 0.22)" : "0 2px 8px rgba(0,0,0,0.04)",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ fontSize: "0.84rem", fontWeight: 800, color: "#991B1B", textTransform: "uppercase", letterSpacing: "0.03em" }}>
              🛑 Panel Hold Cases
            </span>
            <span style={{ fontSize: "1.4rem" }}>🛑</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: "2.1rem", fontWeight: 900, color: "#7F1D1D" }}>
              {summary.totalHolds}
            </span>
            <span style={{ fontSize: "0.8rem", color: "#B91C1C", fontWeight: 700 }}>
              cases on hold
            </span>
          </div>
          <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap", fontSize: "0.72rem" }}>
            <span style={{ background: "#FEE2E2", color: "#991B1B", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Credit: {summary.creditHolds || 0}
            </span>
            <span style={{ background: "#FEE2E2", color: "#991B1B", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Sanction: {summary.sanctionHolds || 0}
            </span>
            <span style={{ background: "#FEE2E2", color: "#991B1B", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Telecaller: {summary.telecallerHolds || 0}
            </span>
          </div>
        </div>

        {/* Card 2: Followups */}
        <div
          onClick={() => {
            setActiveTab("followups");
            setSubFilter("ALL");
          }}
          style={{
            background: activeTab === "followups" ? "#FFFBEB" : "#FFFFFF",
            border: `2px solid ${activeTab === "followups" ? "#F59E0B" : "#FEF3C7"}`,
            borderRadius: 16,
            padding: "18px 20px",
            cursor: "pointer",
            transition: "all 0.2s ease",
            boxShadow: activeTab === "followups" ? "0 8px 20px -4px rgba(245, 158, 11, 0.25)" : "0 2px 8px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ fontSize: "0.84rem", fontWeight: 800, color: "#92400E", textTransform: "uppercase", letterSpacing: "0.03em" }}>
              ⏱️ Scheduled Follow-ups
            </span>
            <span style={{ fontSize: "1.4rem" }}>⏱️</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: "2.1rem", fontWeight: 900, color: "#78350F" }}>
              {summary.dueFollowups}
            </span>
            <span style={{ fontSize: "0.8rem", color: "#B45309", fontWeight: 700 }}>
              due / overdue now ({summary.totalFollowups} total)
            </span>
          </div>
          <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap", fontSize: "0.72rem" }}>
            <span style={{ background: "#FEF3C7", color: "#92400E", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Due Today: {summary.todayFollowups || 0}
            </span>
            <span style={{ background: "#FEF3C7", color: "#92400E", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Pending: {summary.pendingFollowups || 0}
            </span>
            <span style={{ background: "#ECFDF5", color: "#065F46", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Completed: {summary.completedFollowups || 0}
            </span>
          </div>
        </div>

        {/* Card 3: Docs Required */}
        <div
          onClick={() => {
            setActiveTab("docs");
            setSubFilter("ALL");
          }}
          style={{
            background: activeTab === "docs" ? "#EFF6FF" : "#FFFFFF",
            border: `2px solid ${activeTab === "docs" ? "#3B82F6" : "#DBEAFE"}`,
            borderRadius: 16,
            padding: "18px 20px",
            cursor: "pointer",
            transition: "all 0.2s ease",
            boxShadow: activeTab === "docs" ? "0 8px 20px -4px rgba(59, 130, 246, 0.22)" : "0 2px 8px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ fontSize: "0.84rem", fontWeight: 800, color: "#1E40AF", textTransform: "uppercase", letterSpacing: "0.03em" }}>
              📑 Customer Document Required
            </span>
            <span style={{ fontSize: "1.4rem" }}>📑</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: "2.1rem", fontWeight: 900, color: "#1E3A8A" }}>
              {summary.totalDocsRequired}
            </span>
            <span style={{ fontSize: "0.8rem", color: "#2563EB", fontWeight: 700 }}>
              applications needing documents
            </span>
          </div>
          <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap", fontSize: "0.72rem" }}>
            <span style={{ background: "#FEE2E2", color: "#991B1B", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Rejected Docs: {summary.rejectedDocsCount || 0}
            </span>
            <span style={{ background: "#DBEAFE", color: "#1E40AF", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
              Onboarding Pending: {summary.onboardingPendingCount || 0}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Tab Navigation Bar */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 14,
          padding: "14px 18px",
          border: "1px solid #E2E8F0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        {/* Main Tab Switcher */}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => {
              setActiveTab("holds");
              setSubFilter("ALL");
            }}
            style={{
              padding: "8px 16px",
              borderRadius: 10,
              fontSize: "0.86rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              background: activeTab === "holds" ? "#EF4444" : "#F1F5F9",
              color: activeTab === "holds" ? "#fff" : "#475569",
              transition: "all 0.15s ease",
            }}
          >
            🛑 Holds ({summary.totalHolds})
          </button>

          <button
            onClick={() => {
              setActiveTab("followups");
              setSubFilter("ALL");
            }}
            style={{
              padding: "8px 16px",
              borderRadius: 10,
              fontSize: "0.86rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              background: activeTab === "followups" ? "#F59E0B" : "#F1F5F9",
              color: activeTab === "followups" ? "#fff" : "#475569",
              transition: "all 0.15s ease",
            }}
          >
            ⏱️ Follow-ups ({summary.dueFollowups} Due / {summary.totalFollowups})
          </button>

          <button
            onClick={() => {
              setActiveTab("docs");
              setSubFilter("ALL");
            }}
            style={{
              padding: "8px 16px",
              borderRadius: 10,
              fontSize: "0.86rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              background: activeTab === "docs" ? "#3B82F6" : "#F1F5F9",
              color: activeTab === "docs" ? "#fff" : "#475569",
              transition: "all 0.15s ease",
            }}
          >
            📑 Customer Docs Required ({summary.totalDocsRequired})
          </button>
        </div>

        {/* Filter controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Search box */}
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", fontSize: "0.85rem", color: "#94A3B8" }}>
              🔍
            </span>
            <input
              type="text"
              placeholder="Search name, phone, lead..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                padding: "7px 12px 7px 32px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                fontSize: "0.82rem",
                width: 200,
                outline: "none",
              }}
            />
          </div>

          {/* Subfilter selector */}
          {activeTab === "followups" && (
            <select
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              style={{
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                fontSize: "0.82rem",
                fontWeight: 600,
                color: "#334155",
                background: "#F8FAFC",
              }}
            >
              <option value="ALL">All Followups ({summary.totalFollowups})</option>
              <option value="OVERDUE">🔴 Overdue & Due Now ({summary.dueFollowups})</option>
              <option value="TODAY">📅 Due Today ({summary.todayFollowups})</option>
              <option value="PENDING">⏳ All Pending ({summary.pendingFollowups})</option>
              <option value="COMPLETED">✓ Completed ({summary.completedFollowups})</option>
            </select>
          )}

          {activeTab === "docs" && (
            <select
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              style={{
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                fontSize: "0.82rem",
                fontWeight: 600,
                color: "#334155",
                background: "#F8FAFC",
              }}
            >
              <option value="ALL">All Document Requirements ({summary.totalDocsRequired})</option>
              <option value="REJECTED">⚠️ Re-upload Required ({summary.rejectedDocsCount})</option>
              <option value="ONBOARDING">⏳ Onboarding Incomplete ({summary.onboardingPendingCount})</option>
              <option value="DIRECT_REQUEST">🔗 Specific Upload Links ({summary.creditDocRequestsCount})</option>
            </select>
          )}

          {/* Panel filter */}
          {activeTab !== "docs" && (
            <select
              value={panelFilter}
              onChange={(e) => setPanelFilter(e.target.value)}
              style={{
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                fontSize: "0.82rem",
                fontWeight: 600,
                color: "#334155",
                background: "#F8FAFC",
              }}
            >
              <option value="ALL">All Panels</option>
              <option value="CREDIT">Credit Underwriting</option>
              <option value="TELECALLER">Telecaller</option>
              {activeTab === "holds" && <option value="SANCTION">Sanction</option>}
              {activeTab === "holds" && <option value="OPERATIONS">Operations / Disbursal</option>}
            </select>
          )}
        </div>
      </div>

      {/* Main Table Area */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 16,
          border: "1px solid #E2E8F0",
          boxShadow: "0 4px 14px rgba(0,0,0,0.03)",
          overflow: "hidden",
        }}
      >
        {/* ========================================================================= */}
        {/* TAB 1: PANEL HOLDS TABLE                                                  */}
        {/* ========================================================================= */}
        {activeTab === "holds" && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
              <thead>
                <tr style={{ background: "#FEF2F2", borderBottom: "2px solid #FEE2E2", color: "#991B1B", textAlign: "left" }}>
                  <th style={{ padding: "12px 16px" }}>Lead #</th>
                  <th style={{ padding: "12px 16px" }}>Customer / Mobile</th>
                  <th style={{ padding: "12px 16px" }}>Panel Source</th>
                  <th style={{ padding: "12px 16px" }}>Holding Officer</th>
                  <th style={{ padding: "12px 16px" }}>Hold Reason & Remarks</th>
                  <th style={{ padding: "12px 16px" }}>Amount</th>
                  <th style={{ padding: "12px 16px" }}>Updated At</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredHolds.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 48, textAlign: "center", color: "#64748B" }}>
                      <div style={{ fontSize: "2.4rem", marginBottom: 8 }}>🎉</div>
                      <strong style={{ fontSize: "1rem", color: "#0F766E" }}>No Cases on Hold Right Now!</strong>
                      <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "#94A3B8" }}>
                        All applications across Telecaller, Credit, Sanction and Operations are moving through the pipeline smoothly.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredHolds.map((h, i) => (
                    <tr
                      key={h.id || i}
                      style={{
                        borderBottom: "1px solid #F1F5F9",
                        transition: "background 0.15s ease",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#FFF5F5")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                    >
                      <td style={{ padding: "12px 16px", fontWeight: 800 }}>
                        <span
                          onClick={() => handleOpenLead(h)}
                          style={{ color: "#0F766E", cursor: "pointer", textDecoration: "underline" }}
                        >
                          {h.lead_number}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 800, color: "#1E293B" }}>{h.customer_name}</div>
                        <div style={{ fontSize: "0.76rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}>
                          <span>📞 {h.mobile}</span>
                          <a
                            href={`https://wa.me/91${h.mobile}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: "#10B981", fontWeight: 700 }}
                            title="Chat on WhatsApp"
                          >
                            💬
                          </a>
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "3px 8px",
                            borderRadius: 6,
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            background: h.panel_source.includes("Credit")
                              ? "#FEF3C7"
                              : h.panel_source.includes("Sanction")
                              ? "#E0E7FF"
                              : "#FEE2E2",
                            color: h.panel_source.includes("Credit")
                              ? "#92400E"
                              : h.panel_source.includes("Sanction")
                              ? "#3730A3"
                              : "#991B1B",
                          }}
                        >
                          {h.panel_source}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", color: "#334155", fontWeight: 600 }}>
                        {h.officer_name || "Unassigned"}
                      </td>
                      <td style={{ padding: "12px 16px", maxWidth: 280 }}>
                        <div
                          style={{
                            background: "#FEF2F2",
                            border: "1px solid #FECACA",
                            borderRadius: 6,
                            padding: "4px 8px",
                            fontSize: "0.76rem",
                            color: "#991B1B",
                            fontWeight: 600,
                          }}
                        >
                          {h.hold_reason}
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px", fontWeight: 800, color: "#0F766E" }}>
                        {fmt(h.requested_amount || h.approved_amount || 0)}
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: "0.75rem", color: "#64748B" }}>
                        {new Date(h.updated_at || h.created_at).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                          <button
                            onClick={() => handleOpenLead(h)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 6,
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              background: "#F1F5F9",
                              border: "1px solid #CBD5E1",
                              color: "#334155",
                              cursor: "pointer",
                            }}
                          >
                            View Lead
                          </button>
                          <button
                            onClick={() => handleReleaseHold(h.lead_id || h.id)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              background: "#10B981",
                              border: "none",
                              color: "#fff",
                              cursor: "pointer",
                            }}
                            title="Release hold and send to Credit"
                          >
                            ✓ Release Hold
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: SCHEDULED FOLLOW-UPS TABLE                                         */}
        {/* ========================================================================= */}
        {activeTab === "followups" && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
              <thead>
                <tr style={{ background: "#FFFBEB", borderBottom: "2px solid #FEF3C7", color: "#92400E", textAlign: "left" }}>
                  <th style={{ padding: "12px 16px" }}>Scheduled Time / Status</th>
                  <th style={{ padding: "12px 16px" }}>Customer / Mobile</th>
                  <th style={{ padding: "12px 16px" }}>Lead #</th>
                  <th style={{ padding: "12px 16px" }}>Followed By</th>
                  <th style={{ padding: "12px 16px" }}>Mode</th>
                  <th style={{ padding: "12px 16px" }}>Purpose & Note</th>
                  <th style={{ padding: "12px 16px" }}>Priority</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredFollowups.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 48, textAlign: "center", color: "#64748B" }}>
                      <div style={{ fontSize: "2.4rem", marginBottom: 8 }}>✅</div>
                      <strong style={{ fontSize: "1rem", color: "#0F766E" }}>No Due Follow-ups Found!</strong>
                      <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "#94A3B8" }}>
                        All scheduled customer calls and follow-ups are attended to.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredFollowups.map((f, i) => {
                    const fTime = new Date(f.followup_time);
                    const now = new Date();
                    const isOverdue = f.status === "PENDING" && fTime <= now;
                    const isDueToday = f.status === "PENDING" && fTime.toDateString() === now.toDateString();

                    return (
                      <tr
                        key={f.id || i}
                        style={{
                          borderBottom: "1px solid #F1F5F9",
                          background: isOverdue ? "#FFF5F5" : "transparent",
                          transition: "background 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = isOverdue ? "#FEE2E2" : "#F8FAFC")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = isOverdue ? "#FFF5F5" : "transparent")}
                      >
                        <td style={{ padding: "12px 16px" }}>
                          <div style={{ fontWeight: 800, color: isOverdue ? "#DC2626" : "#1E293B" }}>
                            {fTime.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} •{" "}
                            {fTime.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </div>
                          <div>
                            {f.status === "COMPLETED" ? (
                              <span style={{ fontSize: "0.7rem", color: "#059669", fontWeight: 800 }}>✓ COMPLETED</span>
                            ) : isOverdue ? (
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  background: "#DC2626",
                                  color: "#fff",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  fontWeight: 800,
                                }}
                              >
                                OVERDUE
                              </span>
                            ) : isDueToday ? (
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  background: "#F59E0B",
                                  color: "#fff",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  fontWeight: 800,
                                }}
                              >
                                DUE TODAY
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  background: "#E2E8F0",
                                  color: "#475569",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                  fontWeight: 700,
                                }}
                              >
                                UPCOMING
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <div style={{ fontWeight: 800, color: "#1E293B" }}>{f.customer_name}</div>
                          <div style={{ fontSize: "0.76rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}>
                            <span>📞 {f.mobile}</span>
                            <a
                              href={`https://wa.me/91${f.mobile}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "#10B981", fontWeight: 700 }}
                              title="Chat on WhatsApp"
                            >
                              💬
                            </a>
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px", fontWeight: 700 }}>
                          <span
                            onClick={() => handleOpenLead(f)}
                            style={{ color: "#0F766E", cursor: "pointer", textDecoration: "underline" }}
                          >
                            {f.lead_number}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <div style={{ fontWeight: 700, color: "#334155" }}>{f.officer_name || "Telecaller"}</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748B" }}>{f.officer_role || f.panel}</div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              background: f.mode === "CALL" ? "#EFF6FF" : "#F0FDF4",
                              color: f.mode === "CALL" ? "#1D4ED8" : "#15803D",
                            }}
                          >
                            {f.mode === "CALL" ? "📞 CALL" : "💬 " + f.mode}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px", maxWidth: 280 }}>
                          <div style={{ fontWeight: 700, fontSize: "0.78rem", color: "#1E293B" }}>{f.purpose}</div>
                          <div
                            style={{
                              fontSize: "0.74rem",
                              color: "#64748B",
                              background: "#F8FAFC",
                              padding: "2px 6px",
                              borderRadius: 4,
                              marginTop: 2,
                            }}
                          >
                            {f.remarks || "No remarks"}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: "0.7rem",
                              fontWeight: 800,
                              background: f.priority === "HIGH" ? "#FEE2E2" : "#FEF3C7",
                              color: f.priority === "HIGH" ? "#991B1B" : "#92400E",
                            }}
                          >
                            {f.priority || "NORMAL"}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                            <a
                              href={`tel:${f.mobile}`}
                              style={{
                                padding: "4px 8px",
                                borderRadius: 6,
                                fontSize: "0.74rem",
                                fontWeight: 700,
                                background: "#0F766E",
                                color: "#fff",
                                textDecoration: "none",
                              }}
                            >
                              📞 Call
                            </a>
                            {f.status === "PENDING" && (
                              <button
                                onClick={() => handleCompleteFollowup(f.id)}
                                style={{
                                  padding: "4px 8px",
                                  borderRadius: 6,
                                  fontSize: "0.74rem",
                                  fontWeight: 800,
                                  background: "#10B981",
                                  border: "none",
                                  color: "#fff",
                                  cursor: "pointer",
                                }}
                                title="Mark as Completed"
                              >
                                ✓ Done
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
        )}

        {/* ========================================================================= */}
        {/* TAB 3: CUSTOMER DOCUMENT REQUIRED TABLE                                   */}
        {/* ========================================================================= */}
        {activeTab === "docs" && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
              <thead>
                <tr style={{ background: "#EFF6FF", borderBottom: "2px solid #DBEAFE", color: "#1E40AF", textAlign: "left" }}>
                  <th style={{ padding: "12px 16px" }}>Customer / Mobile</th>
                  <th style={{ padding: "12px 16px" }}>Lead #</th>
                  <th style={{ padding: "12px 16px" }}>Requirement Type</th>
                  <th style={{ padding: "12px 16px" }}>Document(s) Needed</th>
                  <th style={{ padding: "12px 16px" }}>Reason / Underwriter Note</th>
                  <th style={{ padding: "12px 16px" }}>Status</th>
                  <th style={{ padding: "12px 16px" }}>Public Upload Link</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 48, textAlign: "center", color: "#64748B" }}>
                      <div style={{ fontSize: "2.4rem", marginBottom: 8 }}>📑</div>
                      <strong style={{ fontSize: "1rem", color: "#0F766E" }}>No Document Requirements Pending!</strong>
                      <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "#94A3B8" }}>
                        All customers have provided verified onboarding and underwriting documents.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((d, i) => {
                    const creditPortalBase = (import.meta.env.VITE_CREDIT_PANEL_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/+$/, "");
                    const publicSiteBase = (import.meta.env.VITE_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/+$/, "");
                    const uploadUrl = d.token
                      ? `${creditPortalBase}/upload/${d.token}`
                      : `${publicSiteBase}/apply?lead=${encodeURIComponent(d.lead_number)}`;

                    const isCopied = copiedId === d.id;

                    return (
                      <tr
                        key={d.id || i}
                        style={{
                          borderBottom: "1px solid #F1F5F9",
                          transition: "background 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                      >
                        <td style={{ padding: "12px 16px" }}>
                          <div style={{ fontWeight: 800, color: "#1E293B" }}>{d.customer_name}</div>
                          <div style={{ fontSize: "0.76rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}>
                            <span>📞 {d.mobile}</span>
                            <a
                              href={`https://wa.me/91${d.mobile}?text=${encodeURIComponent(
                                `Dear ${d.customer_name}, please upload your pending loan documents (${d.doc_type}) using this secure portal link: ${uploadUrl} - Friendly Salary Team`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "#10B981", fontWeight: 700 }}
                              title="Send Upload Link on WhatsApp"
                            >
                              💬
                            </a>
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px", fontWeight: 700 }}>
                          <span
                            onClick={() => handleOpenLead(d)}
                            style={{ color: "#0F766E", cursor: "pointer", textDecoration: "underline" }}
                          >
                            {d.lead_number}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 8px",
                              borderRadius: 6,
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              background:
                                d.requirement_type === "REUPLOAD_REQUIRED"
                                  ? "#FEE2E2"
                                  : d.requirement_type === "ONBOARDING_INCOMPLETE"
                                  ? "#FEF3C7"
                                  : "#DBEAFE",
                              color:
                                d.requirement_type === "REUPLOAD_REQUIRED"
                                  ? "#991B1B"
                                  : d.requirement_type === "ONBOARDING_INCOMPLETE"
                                  ? "#92400E"
                                  : "#1E40AF",
                            }}
                          >
                            {d.requirement_type === "REUPLOAD_REQUIRED"
                              ? "⚠️ RE-UPLOAD REQUIRED"
                              : d.requirement_type === "ONBOARDING_INCOMPLETE"
                              ? "⏳ ONBOARDING PENDING"
                              : "🔗 DIRECT REQUEST"}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px", fontWeight: 800, color: "#1E293B" }}>
                          {d.doc_type}
                        </td>
                        <td style={{ padding: "12px 16px", maxWidth: 280 }}>
                          <div
                            style={{
                              fontSize: "0.76rem",
                              color: "#475569",
                              background: "#F1F5F9",
                              padding: "4px 8px",
                              borderRadius: 6,
                            }}
                          >
                            {d.reason || "Document pending verification"}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: "0.7rem",
                              fontWeight: 800,
                              background: d.upload_status === "REJECTED" ? "#FEE2E2" : "#FEF3C7",
                              color: d.upload_status === "REJECTED" ? "#991B1B" : "#92400E",
                            }}
                          >
                            {d.upload_status}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <button
                              onClick={() => handleCopyLink(uploadUrl, d.id)}
                              style={{
                                padding: "4px 8px",
                                borderRadius: 6,
                                fontSize: "0.72rem",
                                fontWeight: 800,
                                background: isCopied ? "#10B981" : "#F1F5F9",
                                border: "1px solid #CBD5E1",
                                color: isCopied ? "#fff" : "#334155",
                                cursor: "pointer",
                              }}
                            >
                              {isCopied ? "✓ Copied Link!" : "📋 Copy Link"}
                            </button>
                            <a
                              href={`https://wa.me/91${d.mobile}?text=${encodeURIComponent(
                                `Dear ${d.customer_name}, please upload your pending loan documents (${d.doc_type}) using this secure portal link: ${uploadUrl} - Friendly Salary Team`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                padding: "4px 8px",
                                borderRadius: 6,
                                fontSize: "0.72rem",
                                fontWeight: 800,
                                background: "#25D366",
                                color: "#fff",
                                textDecoration: "none",
                              }}
                              title="Send on WhatsApp"
                            >
                              WhatsApp
                            </a>
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <button
                            onClick={() => handleOpenLead(d)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 6,
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              background: "#0F766E",
                              border: "none",
                              color: "#fff",
                              cursor: "pointer",
                            }}
                          >
                            Inspect Lead
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full KYC / Lead Detail Modal */}
      {selectedLead && (
        <LeadDetailModal
          isOpen={!!selectedLead}
          onClose={() => setSelectedLead(null)}
          lead={selectedLead}
          onOpenCustomerProfile={() => {
            setSelectedLead(null);
            window.location.href = `/customers?search=${encodeURIComponent(selectedLead.mobile || selectedLead.id)}`;
          }}
        />
      )}
    </div>
  );
}

export default ActionTrackerPage;
