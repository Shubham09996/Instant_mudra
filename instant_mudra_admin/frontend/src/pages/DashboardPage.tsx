import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Page } from "../types";
import { KPI } from "../components/common/KPI";
import dashboardService, { DashboardData, TimeframeKey } from "../services/dashboardService";
import { fmt } from "../utils/formatters";
import { getTodayISTString } from "../utils/dateUtils";
import { DashboardDrilldownModal } from "../components/common/DashboardDrilldownModal";
import { LeadDetailModal, LeadDetailData } from "../components/common/LeadDetailModal";

const TIMEFRAME_TABS: { key: TimeframeKey; label: string; icon: string }[] = [
  { key: "today", label: "Today", icon: "⚡" },
  { key: "yesterday", label: "Yesterday", icon: "⏮️" },
  { key: "this_week", label: "This Week", icon: "📅" },
  { key: "this_month", label: "This Month", icon: "🗓️" },
  { key: "previous_month", label: "Previous Month", icon: "📆" },
  { key: "this_year", label: "This Year", icon: "📈" },
  { key: "total", label: "Total", icon: "🌐" },
];

const MONTH_SHORT_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatCustomDateRangeButton(tf: string): string {
  if (!tf || !tf.startsWith("custom:")) return "Custom Date";
  const parts = tf.split(":");
  const s = parts[1];
  const e = parts[2] || s;
  if (!s) return "Custom Date";

  try {
    const sParts = s.split("-");
    const eParts = e.split("-");
    if (sParts.length !== 3 || eParts.length !== 3) return `${s} – ${e}`;

    const y1 = sParts[0];
    const m1 = parseInt(sParts[1], 10);
    const d1 = parseInt(sParts[2], 10);
    const mName1 = MONTH_SHORT_NAMES[m1 - 1] || sParts[1];

    const y2 = eParts[0];
    const m2 = parseInt(eParts[1], 10);
    const d2 = parseInt(eParts[2], 10);
    const mName2 = MONTH_SHORT_NAMES[m2 - 1] || eParts[1];

    if (s === e) {
      return `${d1} ${mName1} ${y1}`;
    }

    if (y1 === y2) {
      if (m1 === m2) {
        return `${d1} – ${d2} ${mName1} ${y1}`;
      }
      return `${d1} ${mName1} – ${d2} ${mName2} ${y1}`;
    }

    return `${d1} ${mName1} ${y1} – ${d2} ${mName2} ${y2}`;
  } catch {
    return `${s} – ${e}`;
  }
}

export function DashboardPage({ onNav: propNav }: { onNav?: (p: Page) => void }) {
  const navigate = useNavigate();
  const onNav = (p: Page) => (propNav ? propNav(p) : navigate(`/${p}`));
  const [data, setData] = useState<DashboardData | null>(null);
  const [activeTimeframe, setActiveTimeframe] = useState<string>("today");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("Just now");

  const shiftISTDays = (days: number): string => {
    const [y, m, d] = getTodayISTString().split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() - days);
    return dt.toISOString().split("T")[0];
  };

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>(() => shiftISTDays(7));
  const [endDate, setEndDate] = useState<string>(() => getTodayISTString());
  const calendarRef = useRef<HTMLDivElement>(null);

  // Drilldown overlay modal state
  const [drilldownModal, setDrilldownModal] = useState<{
    open: boolean;
    metric: "leads" | "loans_approved" | "disbursement" | "outstanding" | "received_collection" | string;
    label: string;
    icon: string;
    color: string;
  }>({
    open: false,
    metric: "leads",
    label: "Leads",
    icon: "🧑‍💼",
    color: "#0f766e",
  });

  // Selected lead for full KYC files & LeadDetailModal
  const [selectedLeadForDetail, setSelectedLeadForDetail] = useState<LeadDetailData | null>(null);

  const handleOpenCustomerProfile = (item: any) => {
    setDrilldownModal((prev) => ({ ...prev, open: false }));
    const leadNum = item.leadNumber || (String(item.id || "").startsWith("LEAD-") ? item.id : null);
    const primaryId = item.userId ? String(item.userId) : (leadNum || item.id || "");
    const searchTarget = item.mobile || leadNum || primaryId;
    navigate(`/customers?search=${encodeURIComponent(searchTarget)}&id=${encodeURIComponent(primaryId)}&from=dashboard`);
  };

  const handleOpenLeadDetail = (item: any) => {
    setSelectedLeadForDetail({
      id: String(item.id || item.userId || ""),
      leadNumber: item.leadNumber,
      appNumber: item.appNumber,
      loanId: item.loanId,
      customerName: item.customerName || item.borrower || "Applicant",
      mobile: item.mobile || item.phone || "",
      email: item.email,
      pan: item.pan,
      aadhaar: item.aadhaar,
      city: item.city,
      state: item.state,
      employer: item.employer,
      monthlyIncome: item.monthlyIncome,
      requestedAmount: item.requestedAmount || item.amount,
      approvedAmount: item.approvedAmount || item.sanctionLimit || item.amount,
      status: item.status || "NEW_LEAD",
      telecallerName: item.telecallerName || item.referredByName,
      leadSource: item.referredByName || item.referralChannel,
      appliedDate: item.createdAt || item.disbursedAt || item.paymentDate,
    });
  };

  const loadData = async (showSpinner = false, timeframe: string = activeTimeframe) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const res = await dashboardService.getDashboardData(timeframe);
      if (res) {
        setData(res);
        setLastUpdated(
          new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
          })
        );
      }
    } catch (e) {
      console.warn("Failed to refresh dashboard:", e);
    } finally {
      if (showSpinner) {
        setTimeout(() => setIsRefreshing(false), 400);
      }
    }
  };

  const handleTimeframeChange = (tf: string) => {
    setActiveTimeframe(tf);
    setCalendarOpen(false);
    loadData(false, tf);
  };

  const handleApplyCustomDate = () => {
    if (!startDate) return;
    const end = endDate || startDate;
    const customKey = `custom:${startDate}:${end}`;
    setActiveTimeframe(customKey);
    setCalendarOpen(false);
    loadData(true, customKey);
  };

  const handlePresetDate = (days: number) => {
    const end = getTodayISTString();
    const start = shiftISTDays(days);
    setStartDate(start);
    setEndDate(end);
    const customKey = `custom:${start}:${end}`;
    setActiveTimeframe(customKey);
    setCalendarOpen(false);
    loadData(true, customKey);
  };

  // Click outside to close calendar popover
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    if (calendarOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [calendarOpen]);

  useEffect(() => {
    loadData(false, activeTimeframe);
    // Real-time dynamic auto-polling every 20 seconds (pauses when tab minimized to save database connections)
    const timer = setInterval(() => {
      if (document.hidden) return;
      loadData(false, activeTimeframe);
    }, 20000);

    const onVisible = () => {
      if (!document.hidden) {
        loadData(false, activeTimeframe);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeTimeframe]);

  const k = data?.kpis;
  const logs = data?.liveActivity || [];

  // Get dynamic accurate stats for the currently selected timeframe
  const activeStats = data?.timeframeBreakdown?.[activeTimeframe] || {
    totalLeads: activeTimeframe === "total" ? (k?.totalCustomersAllTime ?? k?.totalCustomers ?? 0) : 0,
    totalDisbursed: activeTimeframe === "total" ? (k?.totalDisbursed ?? 0) : 0,
    totalPrincipal: activeTimeframe === "total" ? (k?.totalPrincipal ?? 0) : 0,
    totalOutstanding: activeTimeframe === "total" ? (k?.totalOutstanding ?? k?.totalRepayable ?? 0) : 0,
    totalRepayable: activeTimeframe === "total" ? (k?.totalRepayable ?? k?.totalOutstanding ?? 0) : 0,
    totalCollected: activeTimeframe === "total" ? (k?.totalCollected ?? 0) : 0,
    activeLoansCount: activeTimeframe === "total" ? (k?.totalLoans ?? 0) : 0,
  };

  const getSubLabel = (metric: "leads" | "loans" | "disbursed" | "repay" | "collected") => {
    if (activeTimeframe.startsWith("custom:")) {
      const rangeStr = formatCustomDateRangeButton(activeTimeframe);
      if (metric === "leads") return `registered (${rangeStr})`;
      if (metric === "loans") return `loans approved (${rangeStr})`;
      if (metric === "disbursed") return `transferred (${rangeStr})`;
      if (metric === "repay") return `due for collection (${rangeStr})`;
      return `collected (${rangeStr})`;
    }

    switch (activeTimeframe) {
      case "today":
        if (metric === "leads") return "registered today";
        if (metric === "loans") return "loans approved today";
        if (metric === "disbursed") return "transferred today";
        if (metric === "repay") return "due for collection today";
        return "collected today";
      case "yesterday":
        if (metric === "leads") return "registered yesterday";
        if (metric === "loans") return "loans approved yesterday";
        if (metric === "disbursed") return "transferred yesterday";
        if (metric === "repay") return "due for collection yesterday";
        return "collected yesterday";
      case "this_week":
        if (metric === "leads") return "registered this week";
        if (metric === "loans") return "loans approved this week";
        if (metric === "disbursed") return "transferred this week";
        if (metric === "repay") return "due for collection this week";
        return "collected this week";
      case "this_month":
        if (metric === "leads") return "registered this month";
        if (metric === "loans") return "loans approved this month";
        if (metric === "disbursed") return "transferred this month";
        if (metric === "repay") return "due for collection this month";
        return "collected this month";
      case "previous_month":
        if (metric === "leads") return "registered last month";
        if (metric === "loans") return "loans approved last month";
        if (metric === "disbursed") return "transferred last month";
        if (metric === "repay") return "due for collection last month";
        return "collected last month";
      case "this_year":
        if (metric === "leads") return "registered in 2026";
        if (metric === "loans") return "loans approved in 2026";
        if (metric === "disbursed") return "transferred in 2026";
        if (metric === "repay") return "due for collection in 2026";
        return "collected in 2026";
      case "total":
      default:
        if (metric === "leads") return "all-time registered customers";
        if (metric === "loans") return "total active / disbursed loans";
        if (metric === "disbursed") return "total money transferred";
        if (metric === "repay") return "total receivable from borrowers";
        return "total money collected back";
    }
  };

  return (
    <div className="page-container fade-in">
      {/* Top Real-time Dynamic Status Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
          padding: "8px 14px",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 10,
          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.02)",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#10B981",
              boxShadow: "0 0 8px rgba(16, 185, 129, 0.4)",
              display: "inline-block",
              flexShrink: 0,
            }}
            title="Live Connected to Database"
          />
          <span style={{ fontSize: "0.78125rem", fontWeight: 700, color: "#1E293B" }}>
            Live System Database Feed
          </span>
          <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
            · Synced: <strong style={{ color: "#0F172A" }}>{lastUpdated}</strong> (Auto-updates every 20s)
          </span>
        </div>

        <button
          onClick={() => loadData(true, activeTimeframe)}
          disabled={isRefreshing}
          className="btn btn-secondary btn-sm"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: "0.75rem",
            fontWeight: 600,
            color: "#0f766e",
            background: "#f0fdfa",
            border: "1px solid #99f6e4",
            padding: "4px 11px",
            borderRadius: 7,
            cursor: "pointer",
          }}
        >
          <span
            style={{
              display: "inline-block",
              transform: isRefreshing ? "rotate(360deg)" : "none",
              transition: isRefreshing ? "transform 0.6s linear" : "none",
              fontSize: 13,
            }}
          >
            ⟳
          </span>
          {isRefreshing ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      {/* Timeframe Filter Tabs */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 16,
          padding: "8px 12px",
          background: "#FFFFFF",
          borderRadius: 10,
          border: "1px solid #E2E8F0",
          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.02)",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "0.7rem",
              fontWeight: 700,
              color: "#64748B",
              marginRight: 4,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            Period:
          </span>
          {TIMEFRAME_TABS.map((tab) => {
            const isActive = activeTimeframe === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => handleTimeframeChange(tab.key)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "5px 11px",
                  borderRadius: 7,
                  fontSize: "0.78125rem",
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? "#FFFFFF" : "#475569",
                  background: isActive ? "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)" : "#F8FAFC",
                  border: isActive ? "1px solid #0f766e" : "1px solid #E2E8F0",
                  cursor: "pointer",
                  transition: "all 0.14s ease",
                  boxShadow: isActive ? "0 2px 8px rgba(13, 148, 136, 0.3)" : "none",
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}

          {/* Interactive Calendar Date Range Filter */}
          <div ref={calendarRef} style={{ position: "relative", display: "inline-block" }}>
            <button
              type="button"
              onClick={() => setCalendarOpen((o) => !o)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 12px",
                borderRadius: 7,
                fontSize: "0.78125rem",
                fontWeight: activeTimeframe.startsWith("custom:") ? 700 : 500,
                color: activeTimeframe.startsWith("custom:") ? "#FFFFFF" : "#0f766e",
                background: activeTimeframe.startsWith("custom:") ? "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)" : "#f0fdfa",
                border: activeTimeframe.startsWith("custom:") ? "1px solid #0f766e" : "1px solid #99f6e4",
                cursor: "pointer",
                transition: "all 0.14s ease",
                boxShadow: activeTimeframe.startsWith("custom:") ? "0 2px 8px rgba(13, 148, 136, 0.3)" : "none",
                whiteSpace: "nowrap",
              }}
              title="Filter by custom calendar date range"
            >
              <span style={{ fontSize: "0.85rem" }}>📅</span>
              <span style={{ fontWeight: 600 }}>
                {formatCustomDateRangeButton(activeTimeframe)}
              </span>
              <span style={{ fontSize: "0.62rem", opacity: 0.85, marginLeft: 2 }}>▼</span>
            </button>

            {calendarOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  left: 0,
                  zIndex: 1000,
                  background: "#FFFFFF",
                  borderRadius: 10,
                  border: "1px solid #E2E8F0",
                  boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.1)",
                  padding: 14,
                  minWidth: 280,
                  animation: "fadeIn 0.15s ease",
                }}
              >
                <div style={{ fontSize: "0.78125rem", fontWeight: 700, color: "#0F172A", marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Select Date Range</span>
                  <span style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 500 }}>Filter by Calendar</span>
                </div>

                {/* Quick Presets */}
                <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => handlePresetDate(7)}
                    style={{ fontSize: "0.6875rem", padding: "3px 8px", background: "#F1F5F9", border: "1px solid #E2E8F0", borderRadius: 5, cursor: "pointer", fontWeight: 600, color: "#334155" }}
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePresetDate(14)}
                    style={{ fontSize: "0.6875rem", padding: "3px 8px", background: "#F1F5F9", border: "1px solid #E2E8F0", borderRadius: 5, cursor: "pointer", fontWeight: 600, color: "#334155" }}
                  >
                    Last 14 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePresetDate(30)}
                    style={{ fontSize: "0.6875rem", padding: "3px 8px", background: "#F1F5F9", border: "1px solid #E2E8F0", borderRadius: 5, cursor: "pointer", fontWeight: 600, color: "#334155" }}
                  >
                    Last 30 Days
                  </button>
                </div>

                {/* Date Inputs */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                  <div>
                    <label style={{ display: "block", fontSize: "0.6875rem", fontWeight: 600, color: "#475569", marginBottom: 3 }}>
                      From Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      style={{ width: "100%", padding: "5px 7px", fontSize: "0.75rem", border: "1px solid #CBD5E1", borderRadius: 6, background: "#F8FAFC", boxSizing: "border-box" }}
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "0.6875rem", fontWeight: 600, color: "#475569", marginBottom: 3 }}>
                      To Date
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      style={{ width: "100%", padding: "5px 7px", fontSize: "0.75rem", border: "1px solid #CBD5E1", borderRadius: 6, background: "#F8FAFC", boxSizing: "border-box" }}
                    />
                  </div>
                </div>

                {/* Apply & Cancel Action Buttons */}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, borderTop: "1px solid #F1F5F9", paddingTop: 10 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarOpen(false);
                      handleTimeframeChange("today");
                    }}
                    style={{ fontSize: "0.72rem", padding: "4px 9px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 6, cursor: "pointer", color: "#64748B", fontWeight: 600 }}
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCustomDate}
                    style={{ fontSize: "0.72rem", padding: "4px 12px", background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)", border: "1px solid #0f766e", borderRadius: 6, cursor: "pointer", color: "#FFFFFF", fontWeight: 700, boxShadow: "0 1px 4px rgba(13, 148, 136,0.3)" }}
                  >
                    Apply Filter
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span
            style={{
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "#0f766e",
              background: "#f0fdfa",
              padding: "4px 10px",
              borderRadius: 7,
              border: "1px solid #99f6e4",
              whiteSpace: "nowrap",
            }}
          >
            Filter:{" "}
            <strong style={{ color: "#042f2e" }}>
              {activeTimeframe.startsWith("custom:")
                ? formatCustomDateRangeButton(activeTimeframe)
                : TIMEFRAME_TABS.find((t) => t.key === activeTimeframe)?.label || activeTimeframe}
            </strong>
          </span>
        </div>
      </div>

      {/* Real-time Live Operations Banner (Holds, Follow-ups, Document Requests) */}
      <div
        style={{
          background: "linear-gradient(135deg, #042F2E 0%, #0D9488 100%)",
          borderRadius: 14,
          padding: "12px 18px",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
          boxShadow: "0 4px 15px rgba(13, 148, 136, 0.15)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: "50%",
                background: "#10B981",
                boxShadow: "0 0 10px #10B981",
                animation: "pulse 1.8s infinite",
              }}
            />
            <span style={{ fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: "#A7F3D0" }}>
              Live Real-Time Action Status:
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {/* Chip 1: Holds */}
            <button
              onClick={() =>
                setDrilldownModal({
                  open: true,
                  metric: "panel_holds",
                  label: "Panel Hold Cases (All Panels)",
                  icon: "🛑",
                  color: "#EF4444",
                })
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(239, 68, 68, 0.22)",
                border: "1px solid rgba(239, 68, 68, 0.5)",
                padding: "5px 12px",
                borderRadius: 8,
                color: "#FCA5A5",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              title="Click to view all Hold cases"
            >
              <span>🛑 Holds:</span>
              <strong style={{ color: "#fff", fontSize: "0.85rem" }}>
                {data?.liveTrackerSummary?.totalHolds ?? data?.kpis?.totalHolds ?? 0}
              </strong>
            </button>

            {/* Chip 2: Followups */}
            <button
              onClick={() =>
                setDrilldownModal({
                  open: true,
                  metric: "followups_due",
                  label: "Scheduled Follow-ups & Callbacks",
                  icon: "⏱️",
                  color: "#F59E0B",
                })
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(245, 158, 11, 0.22)",
                border: "1px solid rgba(245, 158, 11, 0.5)",
                padding: "5px 12px",
                borderRadius: 8,
                color: "#FDE68A",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              title="Click to view Due Follow-ups"
            >
              <span>⏱️ Due Follow-ups:</span>
              <strong style={{ color: "#fff", fontSize: "0.85rem" }}>
                {data?.liveTrackerSummary?.dueFollowups ?? data?.kpis?.dueFollowups ?? 0}
              </strong>
            </button>

            {/* Chip 3: Docs Required */}
            <button
              onClick={() =>
                setDrilldownModal({
                  open: true,
                  metric: "docs_required",
                  label: "Customer Document Requirements",
                  icon: "📑",
                  color: "#3B82F6",
                })
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(59, 130, 246, 0.22)",
                border: "1px solid rgba(59, 130, 246, 0.5)",
                padding: "5px 12px",
                borderRadius: 8,
                color: "#93C5FD",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              title="Click to view Document Required cases"
            >
              <span>📑 Docs Required:</span>
              <strong style={{ color: "#fff", fontSize: "0.85rem" }}>
                {data?.liveTrackerSummary?.totalDocsRequired ?? data?.kpis?.totalDocsRequired ?? 0}
              </strong>
            </button>
          </div>
        </div>

        <button
          onClick={() => navigate("/live_status")}
          style={{
            background: "#fff",
            border: "none",
            color: "#0F766E",
            padding: "6px 14px",
            borderRadius: 8,
            fontSize: "0.78rem",
            fontWeight: 800,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            boxShadow: "0 2px 6px rgba(0,0,0,0.1)",
          }}
        >
          <span>Open Live Tracker Section →</span>
        </button>
      </div>

      {/* 5 Core Essential Business KPIs */}
      <div className="kpi-grid-5" style={{ marginBottom: 16 }}>
        <KPI
          label={activeTimeframe === "total" ? "Total Customers" : "Customers"}
          value={String(activeStats.totalLeads ?? 0)}
          sub={getSubLabel("leads")}
          icon="🧑‍💼"
          color="#0f766e"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "leads",
              label: activeTimeframe === "total" ? "Total Customers" : "Customers",
              icon: "🧑‍💼",
              color: "#0f766e",
            })
          }
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Loans" : "Loans Approved"}
          value={String(activeStats.activeLoansCount ?? 0)}
          sub={getSubLabel("loans")}
          icon="💳"
          color="#059669"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "loans_approved",
              label: activeTimeframe === "total" ? "Total Loans Approved" : "Loans Approved",
              icon: "💳",
              color: "#059669",
            })
          }
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Disbursement Amount" : "Disbursement Amount"}
          value={(activeStats.totalPrincipal ?? 0) > 0 ? fmt(activeStats.totalPrincipal ?? 0) : ((activeStats.totalDisbursed ?? 0) > 0 ? fmt(activeStats.totalDisbursed) : "₹0")}
          sub={(activeStats.totalDisbursed ?? 0) > 0 ? `Net: ${fmt(activeStats.totalDisbursed)} • ${getSubLabel("disbursed")}` : getSubLabel("disbursed")}
          icon="💸"
          color="#0d9488"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "disbursement",
              label: activeTimeframe === "total" ? "Total Disbursement Amount" : "Disbursement Amount",
              icon: "💸",
              color: "#0d9488",
            })
          }
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Outstanding Collection Amount" : "Outstanding Collection Amount"}
          value={(activeStats.totalOutstanding ?? activeStats.totalRepayable ?? 0) > 0 ? fmt(activeStats.totalOutstanding ?? activeStats.totalRepayable ?? 0) : "₹0"}
          sub={getSubLabel("repay")}
          icon="📊"
          color="#7C3AED"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "outstanding",
              label: activeTimeframe === "total" ? "Total Outstanding Collection Amount" : "Outstanding Collection Amount",
              icon: "📊",
              color: "#7C3AED",
            })
          }
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Received Collection Amount" : "Received Collection Amount"}
          value={(activeStats.totalCollected ?? 0) > 0 ? fmt(activeStats.totalCollected) : "₹0"}
          sub={getSubLabel("collected")}
          icon="📥"
          color="#059669"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "received_collection",
              label: activeTimeframe === "total" ? "Total Received Collection Amount" : "Received Collection Amount",
              icon: "📥",
              color: "#059669",
            })
          }
        />
      </div>

      {/* Main Operations Hub & Live Stream */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16 }}>
        {/* Operations Modules Hub */}
        <div className="card" style={{ padding: "clamp(16px, 2vw, 20px)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>Operations Modules</div>
              <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>Direct access to core Payday desks</div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))", gap: 10 }}>
            {[
              { k: "telecaller", label: "Telecalling", icon: "📞", desc: "Leads awaiting & call notes", color: "#0d9488" },
              { k: "credit", label: "Credit Approval", icon: "🏦", desc: "Underwriting & sanction", color: "#042f2e" },
              { k: "rejected_loans", label: "Rejected Desk", icon: "🚫", desc: "Rejection records & restore", color: "#DC2626" },
              { k: "accountant", label: "Payouts & P&L", icon: "💸", desc: "Bank transfer & UTR log", color: "#059669" },
              { k: "loans", label: "Active Loans", icon: "💳", desc: "Running loan book", color: "#10B981" },
              { k: "collection", label: "Recovery", icon: "📥", desc: "Overdue buckets & PTP", color: "#E11D48" },
              { k: "customers", label: "Customers", icon: "🧑‍💼", desc: "Customer profiles & loan history", color: "#475569" },
            ].map(t => (
              <button
                key={t.k}
                onClick={() => onNav(t.k as Page)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 13px",
                  border: "1px solid #E2E8F0",
                  borderRadius: 9,
                  background: "#FFFFFF",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                  transition: "all 0.15s ease",
                  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.02)",
                }}
                onMouseEnter={e => {
                  const el = e.currentTarget;
                  el.style.borderColor = t.color;
                  el.style.transform = "translateY(-1px)";
                  el.style.boxShadow = `0 4px 12px ${t.color}15`;
                }}
                onMouseLeave={e => {
                  const el = e.currentTarget;
                  el.style.borderColor = "#E2E8F0";
                  el.style.transform = "none";
                  el.style.boxShadow = "0 1px 2px rgba(15, 23, 42, 0.02)";
                }}
              >
                <span
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 7,
                    background: t.color + "12",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 16,
                    flexShrink: 0,
                  }}
                >
                  {t.icon}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {t.label}
                  </div>
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {t.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Live Activity Log */}
        <div className="card" style={{ padding: "clamp(16px, 2vw, 20px)", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>Recent Live Activity</div>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "#10B981",
                  boxShadow: "0 0 6px rgba(16, 185, 129, 0.4)",
                }}
              />
            </div>
            <button
              onClick={() => onNav("audit")}
              className="btn btn-ghost btn-sm"
              style={{
                fontSize: "0.72rem",
                color: "#0f766e",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: 6,
                background: "#f0fdfa",
                border: "1px solid #99f6e4",
              }}
            >
              View Audit Logs →
            </button>
          </div>

          <div style={{ flex: 1 }}>
            {logs.slice(0, 5).map(l => (
              <div
                key={l.id}
                style={{
                  display: "flex",
                  gap: 10,
                  marginBottom: 6,
                  padding: "6px 0",
                  borderBottom: "1px solid #F1F5F9",
                }}
              >
                <div
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#0d9488",
                    marginTop: 6,
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.78125rem", fontWeight: 600, color: "#1E293B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {l.detail}
                  </div>
                  <div style={{ fontSize: "0.675rem", color: "#94A3B8", marginTop: 2, fontFamily: "var(--mono)" }}>
                    {l.time} {l.user ? `· ${l.user}` : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => onNav("reports")}
            className="btn btn-secondary btn-sm"
            style={{
              width: "100%",
              justifyContent: "center",
              marginTop: 10,
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "#0f766e",
              background: "#f0fdfa",
              border: "1px solid #99f6e4",
            }}
          >
            📄 Download MIS Reports →
          </button>
        </div>
      </div>

      {/* KPI Metric Interactive Drilldown Modal */}
      <DashboardDrilldownModal
        isOpen={drilldownModal.open}
        onClose={() => setDrilldownModal((prev) => ({ ...prev, open: false }))}
        metric={drilldownModal.metric}
        metricLabel={drilldownModal.label}
        metricIcon={drilldownModal.icon}
        metricColor={drilldownModal.color}
        timeframe={activeTimeframe}
        timeframeLabel={
          activeTimeframe.startsWith("custom:")
            ? formatCustomDateRangeButton(activeTimeframe)
            : TIMEFRAME_TABS.find((t) => t.key === activeTimeframe)?.label || activeTimeframe
        }
        onOpenCustomerProfile={handleOpenCustomerProfile}
        onOpenLeadDetail={handleOpenLeadDetail}
      />

      {/* Embedded Lead Detail & KYC Document Vault Modal */}
      {selectedLeadForDetail && (
        <LeadDetailModal
          lead={selectedLeadForDetail}
          onClose={() => setSelectedLeadForDetail(null)}
        />
      )}
    </div>
  );
}
