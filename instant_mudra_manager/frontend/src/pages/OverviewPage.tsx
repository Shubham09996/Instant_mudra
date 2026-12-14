import React, { useState } from 'react';
import { DashboardStats, ActivityLog, ManagerTab, TimeframeKey } from '../types';
import { KPI } from '../components/KPI';

const TIMEFRAME_TABS: { key: TimeframeKey; label: string; icon: string }[] = [
  { key: "today", label: "Today", icon: "⚡" },
  { key: "yesterday", label: "Yesterday", icon: "⏮️" },
  { key: "this_week", label: "This Week", icon: "📅" },
  { key: "this_month", label: "This Month", icon: "🗓️" },
  { key: "previous_month", label: "Previous Month", icon: "📆" },
  { key: "this_year", label: "This Year", icon: "📈" },
  { key: "total", label: "Total", icon: "🌐" },
];

export function OverviewPage({
  kpis,
  timeframeBreakdown,
  liveActivity,
  activeTimeframe,
  onSelectTimeframe,
  lastUpdated,
  onRefresh,
  isRefreshing,
  onNavigateTab,
}: {
  kpis: DashboardStats;
  timeframeBreakdown: Record<string, DashboardStats>;
  liveActivity: ActivityLog[];
  activeTimeframe: string;
  onSelectTimeframe: (tf: string) => void;
  lastUpdated: string;
  onRefresh: () => void;
  isRefreshing: boolean;
  onNavigateTab: (tab: ManagerTab) => void;
}) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split("T")[0]);

  const stats = timeframeBreakdown[activeTimeframe] || kpis;

  const fmtCurrency = (n: number) => `₹${n.toLocaleString('en-IN')}`;

  const handleApplyCustomDate = () => {
    if (!startDate) return;
    const end = endDate || startDate;
    onSelectTimeframe(`custom:${startDate}:${end}`);
    setCalendarOpen(false);
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Top Real-time Dynamic Status Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 14px",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 10,
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#10B981",
              boxShadow: "0 0 8px rgba(16, 185, 129, 0.4)",
              display: "inline-block",
            }}
          />
          <span style={{ fontSize: "0.78125rem", fontWeight: 700, color: "#1E293B" }}>
            Live System Database Feed
          </span>
          <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
            · Synced: <strong style={{ color: "#0F172A" }}>{lastUpdated}</strong> (Auto-updates every 20s)
          </span>
        </div>

        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="btn btn-secondary btn-sm"
          style={{ gap: 6, fontSize: "0.75rem" }}
        >
          <span
            style={{
              display: "inline-block",
              transform: isRefreshing ? "rotate(360deg)" : "none",
              transition: isRefreshing ? "transform 0.6s linear" : "none",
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
          padding: "8px 12px",
          background: "#FFFFFF",
          borderRadius: 10,
          border: "1px solid #E2E8F0",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B", marginRight: 4, textTransform: "uppercase" }}>
            Period:
          </span>
          {TIMEFRAME_TABS.map(tab => {
            const isActive = activeTimeframe === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  onSelectTimeframe(tab.key);
                  setCalendarOpen(false);
                }}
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
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}

          {/* Custom Date Picker Popover */}
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setCalendarOpen(o => !o)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "5px 11px",
                borderRadius: 7,
                fontSize: "0.78125rem",
                fontWeight: activeTimeframe.startsWith("custom:") ? 700 : 500,
                color: activeTimeframe.startsWith("custom:") ? "#FFFFFF" : "#2563EB",
                background: activeTimeframe.startsWith("custom:") ? "#2563EB" : "#EFF6FF",
                border: activeTimeframe.startsWith("custom:") ? "1px solid #2563EB" : "1px solid #DBEAFE",
                cursor: "pointer",
              }}
            >
              <span>📅</span>
              <span>Custom Date ▼</span>
            </button>

            {calendarOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  left: 0,
                  zIndex: 100,
                  background: "#FFFFFF",
                  borderRadius: 10,
                  border: "1px solid #E2E8F0",
                  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.15)",
                  padding: 14,
                  minWidth: 260,
                }}
              >
                <div style={{ fontSize: "0.78125rem", fontWeight: 700, marginBottom: 8 }}>Filter Date Range</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
                  <div>
                    <label style={{ fontSize: "0.6875rem", color: "#64748B", display: "block", marginBottom: 2 }}>From:</label>
                    <input type="date" className="input" value={startDate} onChange={e => setStartDate(e.target.value)} style={{ padding: "4px 8px", fontSize: "0.75rem" }} />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.6875rem", color: "#64748B", display: "block", marginBottom: 2 }}>To:</label>
                    <input type="date" className="input" value={endDate} onChange={e => setEndDate(e.target.value)} style={{ padding: "4px 8px", fontSize: "0.75rem" }} />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <button onClick={() => setCalendarOpen(false)} className="btn btn-ghost btn-sm">Cancel</button>
                  <button onClick={handleApplyCustomDate} className="btn btn-primary btn-sm">Apply</button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div>
          <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "#1E40AF", background: "#EFF6FF", padding: "4px 10px", borderRadius: 7, border: "1px solid #DBEAFE" }}>
            Filter: <strong>{TIMEFRAME_TABS.find(t => t.key === activeTimeframe)?.label || "Custom"}</strong>
          </span>
        </div>
      </div>

      {/* 5 Core Essential Business KPIs */}
      <div className="kpi-grid-5">
        <KPI
          label={activeTimeframe === "total" ? "Total Leads" : "Leads"}
          value={String(stats.totalLeads ?? 0)}
          sub={
            activeTimeframe === "total"
              ? "all-time registered leads"
              : activeTimeframe === "today"
              ? "registered today"
              : activeTimeframe === "yesterday"
              ? "registered yesterday"
              : activeTimeframe === "this_week"
              ? "registered this week"
              : activeTimeframe === "this_month"
              ? "registered this month"
              : activeTimeframe === "previous_month"
              ? "registered last month"
              : activeTimeframe === "this_year"
              ? "registered in 2026"
              : `registered (${activeTimeframe})`
          }
          icon="🧑‍💼"
          color="#2563EB"
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Loans" : "Loans Approved"}
          value={String(stats.activeLoansCount ?? 0)}
          sub={
            activeTimeframe === "total"
              ? "total active / disbursed loans"
              : activeTimeframe === "today"
              ? "loans approved today"
              : activeTimeframe === "yesterday"
              ? "loans approved yesterday"
              : activeTimeframe === "this_week"
              ? "loans approved this week"
              : activeTimeframe === "this_month"
              ? "loans approved this month"
              : activeTimeframe === "previous_month"
              ? "loans approved last month"
              : activeTimeframe === "this_year"
              ? "loans approved in 2026"
              : `approved (${activeTimeframe})`
          }
          icon="💳"
          color="#059669"
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Disbursement Amount" : "Disbursement Amount"}
          value={stats.totalPrincipal > 0 ? fmtCurrency(stats.totalPrincipal) : (stats.totalDisbursed > 0 ? fmtCurrency(stats.totalDisbursed) : "₹0")}
          sub={
            stats.totalDisbursed > 0
              ? `Net: ${fmtCurrency(stats.totalDisbursed)} • transferred`
              : activeTimeframe === "total"
              ? "total money transferred"
              : "transferred in period"
          }
          icon="💸"
          color="#0EA5E9"
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Outstanding Collection Amount" : "Outstanding Collection Amount"}
          value={(stats.totalOutstanding || stats.totalRepayable || 0) > 0 ? fmtCurrency(stats.totalOutstanding || stats.totalRepayable || 0) : "₹0"}
          sub={
            activeTimeframe === "total"
              ? "total receivable from borrowers"
              : activeTimeframe === "today"
              ? "due for collection today"
              : activeTimeframe === "yesterday"
              ? "due for collection yesterday"
              : activeTimeframe === "this_week"
              ? "due for collection this week"
              : activeTimeframe === "this_month"
              ? "due for collection this month"
              : activeTimeframe === "previous_month"
              ? "due for collection last month"
              : activeTimeframe === "this_year"
              ? "due for collection in 2026"
              : "due for collection in period"
          }
          icon="📊"
          color="#7C3AED"
        />
        <KPI
          label={activeTimeframe === "total" ? "Total Received Collection Amount" : "Received Collection Amount"}
          value={(stats.totalCollected || 0) > 0 ? fmtCurrency(stats.totalCollected) : "₹0"}
          sub={
            activeTimeframe === "total"
              ? "total money collected back"
              : activeTimeframe === "today"
              ? "collected today"
              : activeTimeframe === "yesterday"
              ? "collected yesterday"
              : activeTimeframe === "this_week"
              ? "collected this week"
              : activeTimeframe === "this_month"
              ? "collected this month"
              : activeTimeframe === "previous_month"
              ? "collected last month"
              : activeTimeframe === "this_year"
              ? "collected in 2026"
              : "collected in period"
          }
          icon="📥"
          color="#059669"
        />
      </div>

      {/* Main Operations Hub & Live Stream */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        {/* Operations Modules Hub */}
        <div className="card" style={{ padding: 20 }}>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>Manager Operations Desks</div>
            <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>Direct access to core origination & underwriting desks</div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
            {[
              { id: "telecaller" as ManagerTab, label: "Telecalling & Leads", icon: "📞", desc: "Incoming leads, calling queue & reassignments", color: "#0EA5E9" },
              { id: "fcu" as ManagerTab, label: "FCU Docs Verification", icon: "🔎", desc: "KYC & bank checks, fraud verification & reassignments", color: "#7C3AED" },
              { id: "credit" as ManagerTab, label: "Credit Underwriting", icon: "🏦", desc: "Salary analysis, CIBIL, sanction limits & reassignments", color: "#2563EB" },
            ].map(item => (
              <button
                key={item.id}
                onClick={() => onNavigateTab(item.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "14px 16px",
                  border: "1px solid #E2E8F0",
                  borderRadius: 10,
                  background: "#FFFFFF",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = item.color;
                  e.currentTarget.style.boxShadow = `0 4px 14px ${item.color}15`;
                  e.currentTarget.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = "#E2E8F0";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.transform = "none";
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 9,
                    background: item.color + "14",
                    color: item.color,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    flexShrink: 0,
                  }}
                >
                  {item.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#0F172A" }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                    {item.desc}
                  </div>
                </div>
                <span style={{ fontSize: "0.85rem", color: "#94A3B8" }}>→</span>
              </button>
            ))}
          </div>
        </div>

        {/* Live Activity Log */}
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>Recent Live Activity</div>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10B981" }} />
            </div>
            <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Real-time Audit Trail</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {liveActivity.map(log => (
              <div
                key={log.id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "#F8FAFC",
                  border: "1px solid #F1F5F9",
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#2563EB", marginTop: 6, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#1E293B" }}>
                    {log.details}
                  </div>
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", marginTop: 2 }}>
                    {log.time} · <strong>{log.user}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
