import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Bdg } from "../components/common/Badge";
import { Loan } from "../types";
import { fmt } from "../utils/formatters";
import {
  getTodayISTString,
  getYesterdayISTString,
  getThisWeekISTRange,
  getThisMonthISTRange,
  getPreviousMonthISTRange,
  getThisYearISTRange,
  parseCustomerISTDateKey
} from "../utils/dateUtils";
import loanService from "../services/loanService";
import { branchService } from "../services/branchService";
import { createBranchMatcher, sortBranchesAlphabetically } from "../utils/branchUtils";

type LoanTimeframeKey = "all" | "today" | "yesterday" | "this_week" | "this_month" | "previous_month" | "this_year" | "custom";

const TIMEFRAME_PRESETS: { key: LoanTimeframeKey; label: string; icon: string }[] = [
  { key: "today", label: "Today", icon: "⚡" },
  { key: "yesterday", label: "Yesterday", icon: "⏮️" },
  { key: "this_week", label: "This Week", icon: "📅" },
  { key: "this_month", label: "This Month", icon: "🗓️" },
  { key: "previous_month", label: "Prev Month", icon: "📆" },
  { key: "this_year", label: "This Year", icon: "📈" },
  { key: "all", label: "All Time", icon: "🌐" },
];

export const formatDisplayRate = (rate?: string) => {
  if (!rate) return "1.0% / Day";
  const str = String(rate).trim();
  if (str.includes("365")) return "1.0% / Day";
  if (str.endsWith("%/mo") && !str.includes("2.5") && !str.includes("3.0")) {
    const num = parseFloat(str.replace(/[^0-9.]/g, ""));
    if (num >= 300) return "1.0% / Day";
    if (num <= 2.0) return `${num}% / Day`;
  }
  return str;
};

export function LoansPage() {
  const navigate = useNavigate();
  const [loans, setLoans] = useState<Loan[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [timeframe, setTimeframe] = useState<LoanTimeframeKey>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res?.data) {
        setBranches(sortBranchesAlphabetically(res.data));
      }
    }).catch(() => {});
  }, []);

  const matchesBranch = useMemo(() => {
    return createBranchMatcher(branchFilter, branches);
  }, [branchFilter, branches]);

  const handleTimeframeChange = (tf: LoanTimeframeKey) => {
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
    setBranchFilter("all");
  };

  const loadLoans = async () => {
    setLoading(true);
    try {
      const res = await loanService.getLoans(statusFilter, search, timeframe, startDate, endDate);
      if (Array.isArray(res)) setLoans(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLoans();
  }, [statusFilter, search, timeframe, startDate, endDate]);

  // Strictly filter for active loans only
  const activeLoansOnly = loans.filter(l => {
    const st = String(l.status || "").toLowerCase();
    return st !== "closed" && st !== "completed" && st !== "rejected" && st !== "cancelled";
  });

  const filtered = activeLoansOnly.filter(l => {
    const q = search.toLowerCase().trim();
      const cycleStr = (l.isReloan && l.reloanCycle ? String(l.reloanCycle) : "").toLowerCase();
      const matchesSearch = !q ||
      l.customer.toLowerCase().includes(q) ||
      l.id.toLowerCase().includes(q) ||
      l.product.toLowerCase().includes(q) ||
      (l.isReloan && ("reloan".includes(q) || (cycleStr && cycleStr.includes(q)))) ||
      (l.phone && l.phone.includes(q)) ||
      (l.email && l.email.toLowerCase().includes(q));

    const matchesStatus = statusFilter === "all" || l.status.toLowerCase() === statusFilter.toLowerCase();

    const matchesDate = (() => {
      if (timeframe === "all" && !startDate && !endDate) return true;
      const dateKey = parseCustomerISTDateKey(l.disburseDate || (l as any).updatedAt || l.createdAt || l);
      if (!dateKey) return true;
      if (startDate && dateKey < startDate) return false;
      if (endDate && dateKey > endDate) return false;
      return true;
    })();

    return matchesSearch && matchesStatus && matchesDate && matchesBranch(l);
  });

  const totalActivePrincipal = filtered.reduce((acc, l) => acc + (Number(l.approved) || Number(l.disbursed) || 0), 0);
  const totalTodayOutstanding = filtered.reduce((acc, l) => acc + Number(l.outstandingToday ?? l.outstanding ?? 0), 0);
  const totalMaturityOutstanding = filtered.reduce((acc, l) => acc + Number(l.outstandingTotal ?? l.totalPayable ?? l.outstanding ?? 0), 0);
  const countOnTime = filtered.filter(l => (l.dpd || 0) === 0).length;
  const countOverdue = filtered.filter(l => (l.dpd || 0) > 0).length;

  const handleViewCustomer360 = (l: Loan) => {
    navigate(`/customers?search=${encodeURIComponent(l.customer || l.id)}&from=loans`);
  };

  return (
    <div className="page-container fade-in">
      {/* Module Switcher Header: Active vs Closed */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#FFFFFF", padding: "4px", borderRadius: 10, border: "1px solid #E2E8F0", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
          <button
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 16px",
              borderRadius: 7,
              fontSize: "0.8125rem",
              fontWeight: 800,
              background: "#0f766e",
              border: "1px solid #6B21A8",
              color: "#FFFFFF",
              cursor: "default",
              boxShadow: "0 2px 6px rgba(13, 148, 136, 0.25)"
            }}
          >
            <span>💳</span>
            <span>Active Loans</span>
          </button>
          <button
            onClick={() => navigate("/closed_loans")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 16px",
              borderRadius: 7,
              fontSize: "0.8125rem",
              fontWeight: 600,
              background: "transparent",
              border: "none",
              color: "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
          >
            <span>✅</span>
            <span>Closed Loans</span>
          </button>
          <button
            onClick={() => navigate("/reloans")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 16px",
              borderRadius: 7,
              fontSize: "0.8125rem",
              fontWeight: 600,
              background: "transparent",
              border: "none",
              color: "#64748B",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
          >
            <span>🔁</span>
            <span>Reloans (R1, R2+)</span>
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: "0.78rem", color: "#64748B" }}>
            Currently Running Payday Loan Accounts with Daily Interest Accrual
          </span>
        </div>
      </div>

      {/* Metric Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }}>
        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            💳
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Active Loans</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#0F172A", marginTop: 1 }}>
              {timeframe === "all" && !startDate && !endDate ? activeLoansOnly.length : filtered.length}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#F0FDF4", color: "#166534", border: "1px solid #BBF7D0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            💸
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Disbursed Principal</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#166534", marginTop: 1 }}>
              {fmt(totalActivePrincipal)}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            💰
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Outstanding (Today / Total)</div>
            <div className="mono" style={{ fontSize: "1.2rem", fontWeight: 800, color: "#DC2626", marginTop: 1 }}>
              {fmt(totalTodayOutstanding)}
            </div>
            <div className="mono" style={{ fontSize: "0.7rem", fontWeight: 700, color: "#475569" }}>
              Total Due: {fmt(totalMaturityOutstanding)}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#ECFDF5", color: "#059669", border: "1px solid #A7F3D0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            🟢
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>On-Time Running</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#059669", marginTop: 1 }}>
              {countOnTime}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: countOverdue > 0 ? "#FFFBEB" : "#F8FAFC", color: countOverdue > 0 ? "#D97706" : "#64748B", border: `1px solid ${countOverdue > 0 ? "#FDE68A" : "#E2E8F0"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            ⚠️
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Overdue / NPA</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: countOverdue > 0 ? "#D97706" : "#64748B", marginTop: 1 }}>
              {countOverdue}
            </div>
          </div>
        </div>
      </div>

      {/* Date Range & Calendar Filter Toolbar */}
      <div
        className="card"
        style={{
          padding: "12px 16px",
          marginBottom: 16,
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 10,
          boxShadow: "0 1px 2px rgba(15, 23, 42, 0.02)",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {/* Row 1: Timeframe Quick Presets */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 700,
                color: "#64748B",
                marginRight: 4,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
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
                    padding: "5px 11px",
                    borderRadius: 7,
                    fontSize: "0.78125rem",
                    fontWeight: isActive ? 700 : 500,
                    cursor: "pointer",
                    transition: "all 0.14s ease",
                    border: isActive ? "1px solid #0f766e" : "1px solid #E2E8F0",
                    background: isActive ? "#0f766e" : "#F8FAFC",
                    color: isActive ? "#FFFFFF" : "#475569",
                    boxShadow: isActive ? "0 2px 6px rgba(13, 148, 136, 0.25)" : "none",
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
                fontSize: "0.72rem",
                fontWeight: 600,
                padding: "3px 9px",
                borderRadius: 6,
                background: "#F8FAFC",
                color: "#334155",
                border: "1px solid #E2E8F0",
              }}
            >
              {filtered.length === activeLoansOnly.length ? (
                <>Showing <strong style={{ color: "#0f766e" }}>{filtered.length}</strong> Active Loan{filtered.length === 1 ? "" : "s"}</>
              ) : (
                <>Showing <strong style={{ color: "#0f766e" }}>{filtered.length}</strong> of {activeLoansOnly.length} Active Loans</>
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
            paddingTop: 8,
            borderTop: "1px solid #F1F5F9",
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
                  padding: "4px 8px",
                  fontSize: "0.78125rem",
                  width: "auto",
                  minWidth: 130,
                  height: 32,
                  borderColor: startDate ? "#0f766e" : "#E2E8F0",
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
                  padding: "4px 8px",
                  fontSize: "0.78125rem",
                  width: "auto",
                  minWidth: 130,
                  height: 32,
                  borderColor: endDate ? "#0f766e" : "#E2E8F0",
                  background: endDate ? "#F8FAFC" : "#FFFFFF"
                }}
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
              />
            </div>

            {/* Branch Selector (Sorted strictly A to Z) */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <label style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700 }}>🏢 Branch:</label>
              <select
                className="select"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                style={{
                  height: 32,
                  padding: "4px 8px",
                  fontSize: "0.78125rem",
                  fontWeight: 600,
                  borderColor: branchFilter !== "all" ? "#0f766e" : "#E2E8F0",
                  background: branchFilter !== "all" ? "#F0FDFA" : "#FFFFFF"
                }}
              >
                <option value="all">🏢 All Branches (A to Z)</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} {b.code ? `(${b.code})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {(timeframe !== "all" || startDate || endDate || branchFilter !== "all") && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleResetDateFilter}
                style={{
                  height: 32,
                  fontSize: "0.75rem",
                  color: "#DC2626",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 4
                }}
              >
                ↺ Clear Filters
              </button>
            )}
          </div>

          {(startDate || endDate) && (
            <div style={{ marginLeft: "auto", fontSize: "0.72rem", color: "#64748B" }}>
              Range: <strong style={{ color: "#0F172A" }}>{startDate || "Beginning"}</strong> to <strong style={{ color: "#0F172A" }}>{endDate || "Today"}</strong> (IST)
            </div>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div
        className="card"
        style={{
          padding: "12px 16px",
          marginBottom: 16,
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 240px", minWidth: 0 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>🔍</span>
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="Search by loan ID, customer name, mobile, loan type…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <select
          className="select"
          style={{ width: "auto", minWidth: 160, flex: "1 1 160px" }}
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="all">All Active Loans</option>
          <option value="Active">On-Time (Active)</option>
          <option value="Overdue">Overdue (1–60 DPD)</option>
          <option value="NPA">NPA (&gt;60 DPD)</option>
        </select>

        <button
          className="btn btn-secondary btn-md"
          onClick={() => {
            const csvRows = [
              ["Loan ID", "Customer", "Phone", "Email", "Product", "Approved", "Disbursed", "Today Outstanding", "Total Due (Maturity)", "Paid", "Tenure", "Interest Rate", "DPD", "Status", "Disbursed Date", "Due Date"],
              ...filtered.map(l => [l.id, l.customer, l.phone || "", l.email || "", l.product, l.approved, l.disbursed, l.outstandingToday ?? l.outstanding, l.outstandingTotal ?? l.totalPayable ?? l.outstanding, l.totalPaid ?? 0, l.tenure, formatDisplayRate(l.rate), l.dpd, l.status, l.disburseDate || "", l.dueDate || ""])
            ];
            const csvContent = "data:text/csv;charset=utf-8," + csvRows.map(e => e.join(",")).join("\n");
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `active_loans_export_${Date.now()}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }}
        >
          ↓ Download Excel / CSV
        </button>
      </div>

      {/* Loans Master Table */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Loan ID</th>
                <th>Customer Name</th>
                <th>Contact</th>
                <th>Loan Type</th>
                <th>Approved Amount</th>
                <th>Money Sent</th>
                <th>Due (Today / Total)</th>
                <th>Duration (Days)</th>
                <th>Interest Rate</th>
                <th>Late Days (DPD)</th>
                <th>Status</th>
                <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: "center", padding: "36px 16px", color: "#64748B" }}>
                    <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>🔍</div>
                    <div style={{ fontWeight: 700, color: "#1E293B" }}>No active loans found for selected filters</div>
                    <div style={{ fontSize: "0.8rem", marginTop: 4 }}>
                      Try selecting another date preset (e.g. <strong>All Time</strong> or <strong>This Month</strong>) or adjusting search terms.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map(l => (
                  <tr key={l.id} style={{ cursor: "pointer" }} onClick={() => handleViewCustomer360(l)}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap" }}>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "#0f766e",
                            background: "#f0fdfa",
                            padding: "3px 7px",
                            borderRadius: 6,
                            border: "1px solid #99f6e4",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {l.id}
                        </span>
                        {l.isReloan && (
                          <span
                            style={{
                              fontSize: "0.625rem",
                              fontWeight: 800,
                              color: "#6D28D9",
                              background: "#F5F3FF",
                              border: "1px solid #DDD6FE",
                              padding: "2px 6px",
                              borderRadius: 4,
                              whiteSpace: "nowrap"
                            }}
                          >
                            🔁 {l.reloanCycle || "Reloan"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                      <div>{l.customer}</div>
                      <div style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 500, display: "flex", gap: 6, alignItems: "center" }}>
                        <span>{l.cid}</span>
                        {l.branchName && (
                          <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 5px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                            🏢 {l.branchName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: "0.75rem", color: "#475569", whiteSpace: "nowrap" }}>
                      <div>📞 {l.phone || "—"}</div>
                      {l.email && l.email !== "—" && (
                        <div style={{ fontSize: "0.68rem", color: "#94A3B8" }}>✉️ {l.email}</div>
                      )}
                    </td>
                    <td>
                      <span className="badge b-blue">{l.product}</span>
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {fmt(l.approved)}
                    </td>
                    <td className="mono">{fmt(l.disbursed)}</td>
                    <td className="mono" style={{ whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 800, color: (l.outstandingToday ?? l.outstanding) > 0 ? "#4338CA" : "#059669", fontSize: "0.82rem" }}>
                        Today: {fmt(l.outstandingToday ?? l.outstanding)}
                      </div>
                      <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "#0F172A" }}>
                        Total Due: {fmt(l.outstandingTotal ?? l.totalPayable ?? l.outstanding)}
                      </div>
                    </td>
                    <td className="mono">{l.tenure}</td>
                    <td className="mono" style={{ color: "#0f766e", fontWeight: 700 }}>
                      {formatDisplayRate(l.rate)}
                    </td>
                    <td>
                      <span
                        className="mono"
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          color: (l.dpd || 0) > 60 ? "#DC2626" : (l.dpd || 0) > 0 ? "#D97706" : "#059669",
                          background: (l.dpd || 0) > 60 ? "#FEF2F2" : (l.dpd || 0) > 0 ? "#FFFBEB" : "#ECFDF5",
                          border: `1px solid ${(l.dpd || 0) > 60 ? "#FECACA" : (l.dpd || 0) > 0 ? "#FDE68A" : "#A7F3D0"}`,
                          padding: "2px 7px",
                          borderRadius: 4,
                          whiteSpace: "nowrap"
                        }}
                      >
                        {(l.dpd || 0) > 0 ? `${l.dpd} Days Late` : "On Time"}
                      </span>
                    </td>
                    <td>
                      <Bdg t={l.status} />
                    </td>
                    <td style={{ textAlign: "right", paddingRight: 16 }}>
                      <button
                        className="btn btn-ghost btn-xs"
                        style={{ fontWeight: 600, color: "#0f766e", whiteSpace: "nowrap" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewCustomer360(l);
                        }}
                      >
                        👁️ View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default LoansPage;
