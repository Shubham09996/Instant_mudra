import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Page } from "../types";
import { KPI } from "../components/common/KPI";
import dashboardService, { DashboardData, TimeframeKey } from "../services/dashboardService";
import { fmt } from "../utils/formatters";
import { DashboardDrilldownModal } from "../components/common/DashboardDrilldownModal";
import { LeadDetailModal, LeadDetailData } from "../components/common/LeadDetailModal";
import { useAuth } from "../context/AuthContext";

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
  const { user } = useAuth();
  const onNav = (p: Page) => (propNav ? propNav(p) : navigate(`/${p}`));
  const [data, setData] = useState<DashboardData | null>(null);
  const [activeTimeframe, setActiveTimeframe] = useState<string>("today");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("Just now");

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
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
    color: "#2563EB",
  });

  // Selected lead for full KYC files & LeadDetailModal
  const [selectedLeadForDetail, setSelectedLeadForDetail] = useState<LeadDetailData | null>(null);

  const handleOpenCustomerProfile = (item: any) => {
    const searchTarget = item.mobile || item.leadNumber || item.appNumber || item.id || item.userId;
    navigate(`/customers?search=${encodeURIComponent(searchTarget)}`);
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
      appliedDate: item.appliedDate || item.rawCreatedAt || item.createdAt || item.disbursedAt || item.paymentDate,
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
    const end = new Date().toISOString().split("T")[0];
    const d = new Date();
    d.setDate(d.getDate() - days);
    const start = d.toISOString().split("T")[0];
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
        if (metric === "leads") return "all-time registered leads";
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
            color: "#2563EB",
            background: "#EFF6FF",
            border: "1px solid #DBEAFE",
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
                  background: isActive ? "#2563EB" : "#F8FAFC",
                  border: isActive ? "1px solid #2563EB" : "1px solid #E2E8F0",
                  cursor: "pointer",
                  transition: "all 0.14s ease",
                  boxShadow: isActive ? "0 2px 6px rgba(37, 99, 235, 0.25)" : "none",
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
                color: activeTimeframe.startsWith("custom:") ? "#FFFFFF" : "#2563EB",
                background: activeTimeframe.startsWith("custom:") ? "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)" : "#EFF6FF",
                border: activeTimeframe.startsWith("custom:") ? "1px solid #1D4ED8" : "1px solid #DBEAFE",
                cursor: "pointer",
                transition: "all 0.14s ease",
                boxShadow: activeTimeframe.startsWith("custom:") ? "0 2px 6px rgba(37, 99, 235, 0.3)" : "none",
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
                    style={{ fontSize: "0.72rem", padding: "4px 12px", background: "#2563EB", border: "1px solid #2563EB", borderRadius: 6, cursor: "pointer", color: "#FFFFFF", fontWeight: 700, boxShadow: "0 1px 3px rgba(37,99,235,0.3)" }}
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
              color: "#1E40AF",
              background: "#EFF6FF",
              padding: "4px 10px",
              borderRadius: 7,
              border: "1px solid #DBEAFE",
              whiteSpace: "nowrap",
            }}
          >
            Filter:{" "}
            <strong style={{ color: "#1E3A8A" }}>
              {activeTimeframe.startsWith("custom:")
                ? formatCustomDateRangeButton(activeTimeframe)
                : TIMEFRAME_TABS.find((t) => t.key === activeTimeframe)?.label || activeTimeframe}
            </strong>
          </span>
        </div>
      </div>

      {/* Branch Overview & Lead Distribution Monitoring */}
      {(data?.branchDistribution || user?.branch_name) && (
        <div
          style={{
            marginBottom: 16,
            background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
            borderRadius: 12,
            padding: "16px 20px",
            color: "#FFFFFF",
            boxShadow: "0 4px 15px rgba(15, 23, 42, 0.15)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: "linear-gradient(135deg, #0f766e 0%, #0d9488 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.4rem",
                  boxShadow: "0 4px 12px rgba(15, 118, 110, 0.4)",
                  flexShrink: 0,
                }}
              >
                🏛️
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: "1.05rem", fontWeight: 800, letterSpacing: "-0.01em" }}>
                    {data?.branchDistribution?.branch_name || data?.branchDistribution?.branchName || user?.branch_name || "Assigned Branch"}
                  </span>
                  <span
                    style={{
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 6,
                      background: "rgba(15, 118, 110, 0.3)",
                      color: "#2dd4bf",
                      border: "1px solid rgba(45, 212, 191, 0.3)",
                      letterSpacing: "0.04em",
                    }}
                  >
                    {data?.branchDistribution?.branch_code || data?.branchDistribution?.branchCode || user?.branch_code || "BRANCH"}
                  </span>
                  <span
                    style={{
                      fontSize: "0.68rem",
                      fontWeight: 600,
                      padding: "2px 7px",
                      borderRadius: 6,
                      background: "rgba(16, 185, 129, 0.15)",
                      color: "#34D399",
                      border: "1px solid rgba(52, 211, 153, 0.25)",
                    }}
                  >
                    ● Branch Scoped Operations
                  </span>
                </div>
                <div style={{ fontSize: "0.75rem", color: "#94A3B8", marginTop: 2 }}>
                  Team Leaders: <strong style={{ color: "#F8FAFC" }}>{data?.branchDistribution?.active_tls_count ?? 1}</strong> active · 
                  Branch Staff: <strong style={{ color: "#F8FAFC" }}>{data?.branchDistribution?.active_staff_count ?? 2}</strong> personnel
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                onClick={() => onNav("users")}
                className="btn btn-sm"
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                  color: "#FFFFFF",
                  fontSize: "0.75rem",
                  padding: "6px 12px",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                👥 View Branch TLs & Staff
              </button>
              <button
                onClick={() => onNav("telecaller")}
                className="btn btn-sm"
                style={{
                  background: "#0f766e",
                  border: "none",
                  color: "#FFFFFF",
                  fontSize: "0.75rem",
                  padding: "6px 14px",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontWeight: 700,
                  boxShadow: "0 2px 8px rgba(15, 118, 110, 0.4)",
                }}
              >
                📞 Branch Telecalling Leads
              </button>
            </div>
          </div>

          {/* Lead Distribution Engine Bar */}
          <div
            style={{
              background: "rgba(15, 23, 42, 0.6)",
              borderRadius: 10,
              padding: "12px 14px",
              border: "1px solid rgba(255, 255, 255, 0.05)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, fontSize: "0.75rem", flexWrap: "wrap", gap: 6 }}>
              <span style={{ color: "#94A3B8", display: "flex", alignItems: "center", gap: 6 }}>
                <span>⚡ Automated Lead Distribution</span>
                <span style={{ color: "#64748B" }}>|</span>
                <span style={{ color: "#CBD5E1" }}>
                  Today's Branch Share: <strong style={{ color: "#F8FAFC" }}>{data?.branchDistribution?.leads_today_count ?? data?.branchDistribution?.todayBranchLeads ?? 0} leads</strong> ({data?.branchDistribution?.achieved_allocation_pct ?? data?.branchDistribution?.todayAchievedPercentage ?? 0}% of total {data?.branchDistribution?.leads_total_today_all_branches ?? data?.branchDistribution?.todayTotalLeads ?? 0})
                </span>
              </span>
              <span style={{ color: "#2dd4bf", fontWeight: 700 }}>
                Target Quota: {data?.branchDistribution?.target_allocation_pct ?? data?.branchDistribution?.targetPercentage ?? 20}%
              </span>
            </div>
            <div
              style={{
                width: "100%",
                height: 8,
                borderRadius: 4,
                background: "rgba(255, 255, 255, 0.1)",
                overflow: "hidden",
                position: "relative",
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, (data?.branchDistribution?.achieved_allocation_pct ?? data?.branchDistribution?.todayAchievedPercentage) || (data?.branchDistribution?.leads_today_count || data?.branchDistribution?.todayBranchLeads ? 100 : 0))}%`,
                  height: "100%",
                  borderRadius: 4,
                  background: (data?.branchDistribution?.achieved_allocation_pct ?? data?.branchDistribution?.todayAchievedPercentage ?? 0) >= (data?.branchDistribution?.target_allocation_pct ?? data?.branchDistribution?.targetPercentage ?? 20)
                    ? "linear-gradient(90deg, #0f766e, #10B981)"
                    : "linear-gradient(90deg, #0f766e, #0284c7)",
                  transition: "width 0.8s ease",
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 5 Core Essential Business KPIs */}
      <div className="kpi-grid-5" style={{ marginBottom: 16 }}>
        <KPI
          label={activeTimeframe === "total" ? "Total Leads" : "Leads"}
          value={String(activeStats.totalLeads ?? 0)}
          sub={getSubLabel("leads")}
          icon="🧑‍💼"
          color="#2563EB"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "leads",
              label: activeTimeframe === "total" ? "Total Leads" : "Leads",
              icon: "🧑‍💼",
              color: "#2563EB",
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
          value={activeStats.totalPrincipal > 0 ? fmt(activeStats.totalPrincipal) : (activeStats.totalDisbursed > 0 ? fmt(activeStats.totalDisbursed) : "₹0")}
          sub={activeStats.totalDisbursed > 0 ? `Net: ${fmt(activeStats.totalDisbursed)} • ${getSubLabel("disbursed")}` : getSubLabel("disbursed")}
          icon="💸"
          color="#0EA5E9"
          onClick={() =>
            setDrilldownModal({
              open: true,
              metric: "disbursement",
              label: activeTimeframe === "total" ? "Total Disbursement Amount" : "Disbursement Amount",
              icon: "💸",
              color: "#0EA5E9",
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

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
            {[
              { k: "telecaller", label: "Telecalling", icon: "📞", desc: "Leads awaiting & call notes", color: "#0EA5E9" },
              { k: "fcu", label: "FCU Docs", icon: "🔎", desc: "KYC & bank checks", color: "#7C3AED" },
              { k: "credit", label: "Credit Approval", icon: "🏦", desc: "Underwriting & sanction", color: "#2563EB" },
              { k: "rejected_loans", label: "Rejected Desk", icon: "🚫", desc: "Rejection records & restore", color: "#DC2626" },
            ].map(t => (
              <button
                key={t.k}
                onClick={() => onNav(t.k as Page)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "13px 15px",
                  border: "1px solid #E2E8F0",
                  borderRadius: 10,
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
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    background: t.color + "14",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    flexShrink: 0,
                  }}
                >
                  {t.icon}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {t.label}
                  </div>
                  <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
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
                color: "#2563EB",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: 6,
                background: "#EFF6FF",
                border: "1px solid #DBEAFE",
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
                    background: "#2563EB",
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
