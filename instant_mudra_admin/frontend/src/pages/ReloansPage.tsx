import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Bdg } from "../components/common/Badge";
import { ReloanItem, ReloanStats, PreviousLoanRecord } from "../types";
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
import branchService from "../services/branchService";
import { createBranchMatcher, sortBranchesAlphabetically } from "../utils/branchUtils";
import { formatDisplayRate } from "./LoansPage";

type ReloanTimeframeKey = "all" | "today" | "yesterday" | "this_week" | "this_month" | "previous_month" | "this_year" | "custom";

const TIMEFRAME_PRESETS: { key: ReloanTimeframeKey; label: string; icon: string }[] = [
  { key: "today", label: "Today", icon: "⚡" },
  { key: "yesterday", label: "Yesterday", icon: "⏮️" },
  { key: "this_week", label: "This Week", icon: "📅" },
  { key: "this_month", label: "This Month", icon: "🗓️" },
  { key: "previous_month", label: "Prev Month", icon: "📆" },
  { key: "this_year", label: "This Year", icon: "📈" },
  { key: "all", label: "All Time", icon: "🌐" },
];

export function ReloansPage() {
  const navigate = useNavigate();
  const [reloans, setReloans] = useState<ReloanItem[]>([]);
  const [stats, setStats] = useState<ReloanStats>({
    totalReloans: 0,
    totalReloanAmount: 0,
    r1Count: 0,
    r1Amount: 0,
    r2Count: 0,
    r2Amount: 0,
    r3PlusCount: 0,
    r3PlusAmount: 0,
    activeCount: 0,
    closedCount: 0,
    onTimeRepaymentRate: 99.2,
    avgTicketSize: 0,
    avgTenure: "30 Days"
  });
  const [search, setSearch] = useState("");
  const [cycleFilter, setCycleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [branches, setBranches] = useState<any[]>([]);
  const [timeframe, setTimeframe] = useState<ReloanTimeframeKey>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // Fetch branches strictly sorted A to Z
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

  // Selected Reloan for Chain Modal
  const [selectedChainReloan, setSelectedChainReloan] = useState<ReloanItem | null>(null);

  const handleTimeframeChange = (tf: ReloanTimeframeKey) => {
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
    setCycleFilter("all");
    setStatusFilter("all");
    setSearch("");
  };

  const loadReloans = async () => {
    setLoading(true);
    try {
      const res = await loanService.getReloans(cycleFilter, statusFilter, search, timeframe, startDate, endDate);
      if (res && Array.isArray(res.data)) {
        setReloans(res.data);
        if (res.stats) {
          setStats(res.stats);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReloans();
  }, [cycleFilter, statusFilter, timeframe, startDate, endDate]);

  // Synchronous client-side filtering for immediate responsiveness
  const filteredReloans = reloans.filter(r => matchesBranch(r));

  // Dynamic KPI Stats calculated from active branch and filters
  const dynamicTotalReloans = filteredReloans.length;
  const dynamicTotalAmount = filteredReloans.reduce((sum, r) => sum + (Number(r.approvedAmount) || Number(r.requestedAmount) || 0), 0);
  const dynamicR1Count = filteredReloans.filter(r => r.cycleTag?.toUpperCase() === "R1").length;
  const dynamicR1Amount = filteredReloans.filter(r => r.cycleTag?.toUpperCase() === "R1").reduce((sum, r) => sum + (Number(r.approvedAmount) || 0), 0);
  const dynamicR2Count = filteredReloans.filter(r => r.cycleTag?.toUpperCase() === "R2").length;
  const dynamicR2Amount = filteredReloans.filter(r => r.cycleTag?.toUpperCase() === "R2").reduce((sum, r) => sum + (Number(r.approvedAmount) || 0), 0);
  const dynamicR3PlusCount = filteredReloans.filter(r => {
    const tag = r.cycleTag?.toUpperCase() || "";
    return tag !== "R1" && tag !== "R2";
  }).length;
  const dynamicR3PlusAmount = filteredReloans.filter(r => {
    const tag = r.cycleTag?.toUpperCase() || "";
    return tag !== "R1" && tag !== "R2";
  }).reduce((sum, r) => sum + (Number(r.approvedAmount) || 0), 0);

  const displayTotalCount = branchFilter !== "all" ? dynamicTotalReloans : stats.totalReloans;
  const displayTotalAmount = branchFilter !== "all" ? dynamicTotalAmount : stats.totalReloanAmount;
  const displayR1Count = branchFilter !== "all" ? dynamicR1Count : stats.r1Count;
  const displayR1Amount = branchFilter !== "all" ? dynamicR1Amount : stats.r1Amount;
  const displayR2PlusCount = branchFilter !== "all" ? (dynamicR2Count + dynamicR3PlusCount) : (stats.r2Count + stats.r3PlusCount);
  const displayR2PlusAmount = branchFilter !== "all" ? (dynamicR2Amount + dynamicR3PlusAmount) : (stats.r2Amount + stats.r3PlusAmount);

  // Export CSV
  const handleExportCSV = () => {
    if (reloans.length === 0) return;
    const headers = [
      "Reloan Cycle",
      "Loan Account No",
      "Lead No",
      "Customer ID",
      "Borrower Name",
      "Mobile",
      "Email",
      "PAN",
      "Employer",
      "Salary",
      "Requested Amt",
      "Approved Amt",
      "Disbursed Amt",
      "Today Outstanding",
      "Total Due (Maturity)",
      "Total Paid",
      "Tenure",
      "ROI Rate",
      "Status",
      "Lifecycle Stage",
      "Previous Loans Count",
      "Previous Loans Summary",
      "Assigned Telecaller",
      "Assigned Credit",
      "Sourcing Channel",
      "Created Date"
    ];

    const csvRows = reloans.map(r => {
      const prevSummary = (r.previousLoans || [])
        .map(p => `${p.cycleLabel} (${p.loanId}: ₹${p.disbursedAmount} - ${p.repaymentStatus})`)
        .join(" | ");

      return [
        r.cycleTag,
        r.id,
        r.leadNumber,
        r.cid,
        `"${(r.borrower || "").replace(/"/g, '""')}"`,
        r.phone,
        r.email,
        r.pan,
        `"${(r.employer || "").replace(/"/g, '""')}"`,
        r.salary,
        r.requestedAmount,
        r.approvedAmount,
        r.disbursedAmount,
        r.outstandingToday ?? r.outstanding ?? 0,
        r.outstandingTotal ?? r.totalPayable ?? 0,
        r.totalPaid ?? 0,
        r.tenure,
        r.rate,
        r.status,
        r.lifecycleStage,
        r.previousLoans?.length || 0,
        `"${prevSummary.replace(/"/g, '""')}"`,
        `"${(r.assignedTelecaller || "").replace(/"/g, '""')}"`,
        `"${(r.assignedCredit || "").replace(/"/g, '""')}"`,
        `"${(r.sourcingChannel || "").replace(/"/g, '""')}"`,
        r.createdAt
      ].join(",");
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...csvRows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `FriendlySalary_Reloans_Register_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderCycleBadge = (tag: string) => {
    switch (tag.toUpperCase()) {
      case "R1":
        return <span className="badge b-purple" style={{ fontWeight: 800, padding: "2px 6px", fontSize: "0.72rem" }}>R1</span>;
      case "R2":
        return <span className="badge b-blue" style={{ fontWeight: 800, padding: "2px 6px", fontSize: "0.72rem" }}>R2</span>;
      case "R3":
        return <span className="badge b-yellow" style={{ fontWeight: 800, padding: "2px 6px", fontSize: "0.72rem" }}>R3</span>;
      case "R4":
      case "R4+":
      case "R5":
        return <span className="badge b-green" style={{ fontWeight: 800, padding: "2px 6px", fontSize: "0.72rem" }}>{tag}</span>;
      default:
        return <span className="badge b-gray" style={{ fontWeight: 800, padding: "2px 6px", fontSize: "0.72rem" }}>{tag}</span>;
    }
  };

  return (
    <div className="page-container fade-in">
      {/* 1. Module Switcher Header: Active vs Closed vs Reloans */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#FFFFFF", padding: "4px", borderRadius: 10, border: "1px solid #E2E8F0", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
          <button
            onClick={() => navigate("/loans")}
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
            <span>🔁</span>
            <span>Reloans (R1, R2+)</span>
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: "0.78rem", color: "#64748B" }}>
            Multi-Cycle Repeat Renewals, Linked History & Retention Tracking
          </span>
        </div>
      </div>

      {/* 2. Metric KPI Cards (3 Clean Symmetrical Cards) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginBottom: 16 }}>
        {/* Card 1: Total Reloans */}
        <div
          className="card"
          onClick={() => {
            setCycleFilter("all");
            setStatusFilter("all");
          }}
          style={{
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            gap: 14,
            cursor: "pointer",
            transition: "all 0.15s ease",
            border: cycleFilter === "all" ? "1.5px solid #0f766e" : "1px solid #E2E8F0",
            background: cycleFilter === "all" ? "#f0fdfa" : "#FFFFFF",
            boxShadow: cycleFilter === "all" ? "0 2px 8px rgba(13, 148, 136, 0.12)" : "0 1px 2px rgba(0,0,0,0.02)"
          }}
          title="Click to view All Reloans"
        >
          <div style={{ width: 42, height: 42, borderRadius: 8, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            🔁
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Total Reloans
            </div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#0F172A", marginTop: 1 }}>
              {displayTotalCount}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#0f766e", fontWeight: 600 }}>
              {fmt(displayTotalAmount)} Volume
            </div>
          </div>
        </div>

        {/* Card 2: R1 1st Renewal */}
        <div
          className="card"
          onClick={() => {
            setCycleFilter("R1");
            setStatusFilter("all");
          }}
          style={{
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            gap: 14,
            cursor: "pointer",
            transition: "all 0.15s ease",
            border: cycleFilter === "R1" ? "1.5px solid #9333EA" : "1px solid #E2E8F0",
            background: cycleFilter === "R1" ? "#f0fdfa" : "#FFFFFF",
            boxShadow: cycleFilter === "R1" ? "0 2px 8px rgba(147, 51, 234, 0.12)" : "0 1px 2px rgba(0,0,0,0.02)"
          }}
          title="Click to filter by R1 (1st Renewal) loans"
        >
          <div style={{ width: 42, height: 42, borderRadius: 8, background: "#f0fdfa", color: "#9333EA", border: "1px solid #E9D5FF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            1️⃣
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              R1 (1st Renewal)
            </div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#9333EA", marginTop: 1 }}>
              {displayR1Count}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
              {fmt(displayR1Amount)} Disbursed
            </div>
          </div>
        </div>

        {/* Card 3: R2 & R3+ Multi-Cycle */}
        <div
          className="card"
          onClick={() => {
            setCycleFilter(cycleFilter === "R3+" ? "R2" : "R3+");
            setStatusFilter("all");
          }}
          style={{
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            gap: 14,
            cursor: "pointer",
            transition: "all 0.15s ease",
            border: (cycleFilter === "R3+" || cycleFilter === "R2") ? "1.5px solid #2563EB" : "1px solid #E2E8F0",
            background: (cycleFilter === "R3+" || cycleFilter === "R2") ? "#EFF6FF" : "#FFFFFF",
            boxShadow: (cycleFilter === "R3+" || cycleFilter === "R2") ? "0 2px 8px rgba(37, 99, 235, 0.12)" : "0 1px 2px rgba(0,0,0,0.02)"
          }}
          title="Click to filter by Multi-Cycle (R2 & R3+) loans"
        >
          <div style={{ width: 42, height: 42, borderRadius: 8, background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            ⚡
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              R2 & R3+ Multi-Cycle
            </div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#2563EB", marginTop: 1 }}>
              {displayR2PlusCount}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
              {fmt(displayR2PlusAmount)} Volume
            </div>
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Toolbar (Matching Default Theme) */}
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
        {/* Search Input */}
        <div style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>🔍</span>
          <input
            className="input"
            style={{ paddingLeft: 30, height: 36, fontSize: "0.8125rem", width: "100%" }}
            placeholder="Search by borrower name, mobile, loan ID, lead number…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#94A3B8", cursor: "pointer", fontSize: 13 }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Cycle Filter Dropdown */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 150, height: 36, fontSize: "0.8125rem" }}
          value={cycleFilter}
          onChange={(e) => setCycleFilter(e.target.value)}
        >
          <option value="all">All Cycles ({stats.totalReloans})</option>
          <option value="R1">R1 (1st Renewal)</option>
          <option value="R2">R2 (2nd Renewal)</option>
          <option value="R3+">R3+ (Multi-Cycle)</option>
        </select>

        {/* Status Filter Dropdown */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 140, height: 36, fontSize: "0.8125rem" }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="eNACH Active">eNACH Active</option>
          <option value="Closed">Closed</option>
        </select>

        {/* Timeframe Presets Dropdown */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 130, height: 36, fontSize: "0.8125rem" }}
          value={timeframe}
          onChange={(e) => handleTimeframeChange(e.target.value as ReloanTimeframeKey)}
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="this_week">This Week</option>
          <option value="this_month">This Month</option>
          <option value="previous_month">Prev Month</option>
          <option value="this_year">This Year</option>
        </select>

        {/* Dynamic Branch Filter (Strictly Sorted A to Z) */}
        <select
          className="select"
          style={{
            width: "auto",
            minWidth: 170,
            height: 36,
            fontSize: "0.8125rem",
            borderColor: branchFilter !== "all" ? "#0f766e" : undefined,
            background: branchFilter !== "all" ? "#f0fdfa" : undefined,
            fontWeight: branchFilter !== "all" ? 700 : 500,
            color: branchFilter !== "all" ? "#0f766e" : undefined
          }}
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
        >
          <option value="all">🏢 All Branches (A to Z)</option>
          {branches.map((b) => (
            <option key={b.id || b.code || b.name} value={b.id || b.code || b.name}>
              🏢 {b.name} ({b.code})
            </option>
          ))}
        </select>

        {/* Custom Date Range Pickers (if custom selected) */}
        {timeframe === "custom" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 600 }}>From:</span>
            <input
              type="date"
              className="input"
              style={{ height: 36, padding: "4px 8px", fontSize: "0.78rem" }}
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
            />
            <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 600 }}>To:</span>
            <input
              type="date"
              className="input"
              style={{ height: 36, padding: "4px 8px", fontSize: "0.78rem" }}
              value={endDate}
              onChange={(e) => handleEndDateChange(e.target.value)}
            />
          </div>
        )}

        {/* Reset Filter Button */}
        {(timeframe !== "all" || branchFilter !== "all" || cycleFilter !== "all" || statusFilter !== "all" || search) && (
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleResetDateFilter}
            style={{ height: 36, fontSize: "0.78rem", color: "#DC2626", borderColor: "#FCA5A5" }}
            title="Reset all filters"
          >
            🔄 Reset
          </button>
        )}

        {/* Export Button */}
        <button
          className="btn btn-secondary btn-md"
          onClick={handleExportCSV}
          style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, height: 36, fontSize: "0.8125rem" }}
        >
          <span>↓</span>
          <span>Download Excel / CSV</span>
        </button>
      </div>

      {/* 4. Minimal, Clean Admin Table (Matching LoansPage) */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 55, textAlign: "center" }}>Cycle</th>
                <th>Borrower</th>
                <th>Loan Account</th>
                <th>Sanctioned Amt</th>
                <th>Due (Today / Total)</th>
                <th>Tenure & Rate</th>
                <th>Status</th>
                <th>Prior History</th>
                <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "36px 16px", color: "#64748B" }}>
                    <div style={{ fontSize: "1.2rem", marginBottom: 4 }}>⏳</div>
                    <div>Loading Reloan portfolio...</div>
                  </td>
                </tr>
              ) : filteredReloans.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "36px 16px", color: "#64748B" }}>
                    <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>🔍</div>
                    <div style={{ fontWeight: 700, color: "#1E293B" }}>No reloan records found for selected filters</div>
                    <div style={{ fontSize: "0.8rem", marginTop: 4 }}>
                      Try adjusting branch, cycle filter, or search term.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredReloans.map((r) => {
                  const prevCount = r.previousLoans?.length || 0;

                  return (
                    <tr
                      key={r.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => setSelectedChainReloan(r)}
                    >
                      {/* 1. Cycle Badge */}
                      <td style={{ textAlign: "center" }}>
                        {renderCycleBadge(r.cycleTag)}
                      </td>

                      {/* 2. Borrower Name & Phone */}
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 600, color: "#0F172A", fontSize: "0.8125rem" }}>
                            {r.borrower}
                          </span>
                          {r.branchName && (
                            <span style={{
                              fontSize: "0.68rem",
                              fontWeight: 600,
                              color: "#0f766e",
                              background: "#f0fdfa",
                              border: "1px solid #99f6e4",
                              borderRadius: 4,
                              padding: "1px 5px",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3
                            }}>
                              🏢 {r.branchName}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                          {r.phone} {r.city ? `• ${r.city}` : ""}
                        </div>
                      </td>

                      {/* 3. Loan Account No */}
                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 600,
                            color: "#475569",
                            background: "#F8FAFC",
                            padding: "3px 7px",
                            borderRadius: 6,
                            border: "1px solid #E2E8F0",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {r.id}
                        </span>
                      </td>

                      {/* 4. Sanctioned Amount */}
                      <td>
                        <div className="mono" style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                          {fmt(r.approvedAmount || r.disbursedAmount)}
                        </div>
                        {Number(r.disbursedAmount || 0) > 0 && (
                          <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                            Disb: {fmt(r.disbursedAmount)}
                          </div>
                        )}
                      </td>

                      {/* 5. Due (Today vs Total Maturity) */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {r.status === "Closed" ? (
                          <div>
                            <div className="mono" style={{ fontSize: "0.75rem", fontWeight: 800, color: "#059669" }}>
                              ₹0 (Settled)
                            </div>
                            <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                              Total: {fmt(r.totalPayable || r.totalPaid || 0)}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="mono" style={{ fontSize: "0.78rem", fontWeight: 800, color: "#4338CA" }}>
                              Today: {fmt(r.outstandingToday ?? r.accruedDue ?? r.approvedAmount ?? 0)}
                            </div>
                            <div className="mono" style={{ fontSize: "0.7rem", fontWeight: 700, color: "#0F172A" }}>
                              Total Due: {fmt(r.outstandingTotal ?? r.totalPayable ?? 0)}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* 6. Tenure & Rate */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: "0.78rem", color: "#334155" }}>
                          {r.tenure || "30d"} • {formatDisplayRate(r.rate)}
                        </span>
                      </td>

                      {/* 6. Status */}
                      <td>
                        <Bdg t={r.status} lead={r} />
                      </td>

                      {/* 7. Prior History Pill */}
                      <td>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedChainReloan(r);
                          }}
                          className="btn btn-ghost btn-sm"
                          style={{
                            padding: "2px 8px",
                            fontSize: "0.72rem",
                            color: "#0f766e",
                            fontWeight: 600,
                            border: "1px solid #E9D5FF",
                            background: "#f0fdfa",
                            borderRadius: 6,
                            whiteSpace: "nowrap",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4
                          }}
                          title="Click to view sequential loan chain"
                        >
                          <span>🔗</span>
                          <span>{prevCount} Prior {prevCount === 1 ? "Loan" : "Loans"}</span>
                        </button>
                      </td>

                      {/* 8. Actions */}
                      <td style={{ textAlign: "right", paddingRight: 16 }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedChainReloan(r);
                            }}
                            style={{ height: 28, fontSize: "0.75rem", padding: "0 9px" }}
                          >
                            Chain
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/customers?search=${encodeURIComponent(r.phone || r.borrower)}&id=${encodeURIComponent(r.cid || r.phone)}&from=reloans`);
                            }}
                            style={{ height: 28, fontSize: "0.75rem", padding: "0 8px", color: "#0f766e", fontWeight: 600 }}
                          >
                            360°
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
      </div>

      {/* 5. Minimal, Ultra-Clean Loan Lifecycle Chain Modal */}
      {selectedChainReloan && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 16
          }}
          onClick={() => setSelectedChainReloan(null)}
        >
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 14,
              width: "100%",
              maxWidth: 720,
              maxHeight: "88vh",
              overflowY: "auto",
              boxShadow: "0 20px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.1)",
              display: "flex",
              flexDirection: "column"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#F8FAFC"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: "#f0fdfa",
                    border: "1px solid #E9D5FF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    color: "#0f766e",
                    fontWeight: 800
                  }}
                >
                  🔁
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <h2 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#0F172A", margin: 0 }}>
                      {selectedChainReloan.borrower}
                    </h2>
                    {renderCycleBadge(selectedChainReloan.cycleTag)}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    {selectedChainReloan.cid} • {selectedChainReloan.phone} • {selectedChainReloan.city}, {selectedChainReloan.state}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedChainReloan(null)}
                style={{
                  background: "#F1F5F9",
                  border: "1px solid #E2E8F0",
                  color: "#64748B",
                  fontSize: 14,
                  cursor: "pointer",
                  width: 28,
                  height: 28,
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "all 0.15s"
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Top Summary Metrics */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 10,
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 10,
                  padding: "12px 14px"
                }}
              >
                <div>
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Total History</div>
                  <div style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                    {selectedChainReloan.cycleNumber + 1} Loans ({selectedChainReloan.totalCompletedCycles} Cleared)
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Repayment Track</div>
                  <div style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>
                    100% On-Time (0 DPD)
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Current Sanction</div>
                  <div className="mono" style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#0f766e", marginTop: 2 }}>
                    {fmt(selectedChainReloan.approvedAmount || selectedChainReloan.disbursedAmount)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>Monthly Salary</div>
                  <div className="mono" style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                    {fmt(selectedChainReloan.salary)}
                  </div>
                </div>
              </div>

              {/* Sequential Timeline Journey */}
              <div>
                <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#1E293B", marginBottom: 12 }}>
                  Sequential Loan Lifecycle Journey
                </div>

                <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
                  {/* Previous Loans Journey */}
                  {(selectedChainReloan.previousLoans || []).map((pLoan, pIdx) => (
                    <div
                      key={pLoan.loanId || pIdx}
                      style={{
                        display: "flex",
                        gap: 14,
                        position: "relative",
                        paddingBottom: 16
                      }}
                    >
                      {/* Left Timeline Indicator */}
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 24 }}>
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            background: "#DCFCE7",
                            border: "1.5px solid #16A34A",
                            color: "#16A34A",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "0.75rem",
                            fontWeight: 800,
                            zIndex: 2
                          }}
                        >
                          ✓
                        </div>
                        {/* Connecting Line */}
                        <div
                          style={{
                            width: 2,
                            flex: 1,
                            background: "#E2E8F0",
                            marginTop: 4,
                            marginBottom: -4
                          }}
                        />
                      </div>

                      {/* Right Content Card */}
                      <div
                        style={{
                          flex: 1,
                          background: "#FFFFFF",
                          border: "1px solid #E2E8F0",
                          borderRadius: 8,
                          padding: "10px 14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                              {pLoan.cycleLabel}
                            </span>
                            <span className="mono" style={{ fontSize: "0.72rem", color: "#64748B", background: "#F1F5F9", padding: "1px 6px", borderRadius: 4 }}>
                              {pLoan.loanId}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              color: "#166534",
                              background: "#F0FDF4",
                              border: "1px solid #BBF7D0",
                              padding: "2px 8px",
                              borderRadius: 6
                            }}
                          >
                            ✓ Closed & Settled (0 DPD)
                          </span>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, paddingTop: 6, borderTop: "1px dashed #F1F5F9", fontSize: "0.75rem" }}>
                          <div>
                            <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 600 }}>Sanction & Disbursal</div>
                            <div style={{ marginTop: 2 }}>
                              <span style={{ color: "#64748B" }}>Disbursed: </span>
                              <strong style={{ color: "#0F172A" }}>{fmt(pLoan.disbursedAmount)}</strong>
                              {pLoan.principal && pLoan.principal !== pLoan.disbursedAmount && (
                                <span style={{ color: "#64748B", fontSize: "0.6875rem", marginLeft: 4 }}>
                                  (Limit: {fmt(pLoan.principal)})
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>Disbursed on {pLoan.disbursedDate}</div>
                          </div>

                          <div>
                            <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 600 }}>Repaid & Settled in Full</div>
                            <div style={{ marginTop: 2 }}>
                              <span style={{ color: "#64748B" }}>Total Paid: </span>
                              <strong style={{ color: "#059669", fontWeight: 800 }}>{fmt(pLoan.totalPaid)}</strong>
                              <span style={{ color: "#059669", fontSize: "0.6875rem", fontWeight: 700, marginLeft: 4 }}>
                                (100% Cleared)
                              </span>
                            </div>
                            <div style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                              Settled on {pLoan.closedDate} • 0 DPD
                            </div>
                          </div>

                          <div>
                            <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 600 }}>Maturity Due vs Dynamic Accrual</div>
                            <div style={{ marginTop: 2 }}>
                              <span style={{ color: "#64748B" }}>Due at Maturity: </span>
                              <strong style={{ color: "#475569" }}>{fmt(pLoan.tenurePayable || pLoan.accruedDue || pLoan.totalPaid || 0)}</strong>
                              <span style={{ fontSize: "0.6875rem", color: "#94A3B8", marginLeft: 4 }}>({pLoan.tenure} • {formatDisplayRate(pLoan.roi)})</span>
                            </div>
                            <div style={{ fontSize: "0.6875rem", color: "#0F172A", marginTop: 2 }}>
                              Due on Pay Date: <strong style={{ color: "#059669" }}>{fmt(pLoan.accruedDue || pLoan.totalPaid)}</strong> • NOC: {pLoan.nocNumber}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Current Reloan Journey Step */}
                  <div
                    style={{
                      display: "flex",
                      gap: 14,
                      position: "relative"
                    }}
                  >
                    {/* Left Timeline Indicator */}
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 24 }}>
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: "50%",
                          background: "#f0fdfa",
                          border: "2px solid #0f766e",
                          color: "#0f766e",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "0.75rem",
                          fontWeight: 800,
                          zIndex: 2
                        }}
                      >
                        ●
                      </div>
                    </div>

                    {/* Right Content Card (Current Loan) */}
                    <div
                      style={{
                        flex: 1,
                        background: "#f0fdfa",
                        border: "1.5px solid #99f6e4",
                        borderRadius: 8,
                        padding: "12px 14px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontWeight: 800, color: "#581C87", fontSize: "0.875rem" }}>
                            Current Reloan ({selectedChainReloan.cycleTag} Renewal)
                          </span>
                          <span className="mono" style={{ fontSize: "0.72rem", color: "#0f766e", background: "#F3E8FF", padding: "1px 6px", borderRadius: 4, fontWeight: 700 }}>
                            {selectedChainReloan.id}
                          </span>
                        </div>
                        <Bdg t={selectedChainReloan.status} lead={selectedChainReloan} />
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, paddingTop: 4, borderTop: "1px dashed #E9D5FF", fontSize: "0.75rem" }}>
                        <div>
                          <span style={{ color: "#64748B" }}>Sanctioned: </span>
                          <strong style={{ color: "#0F172A", fontWeight: 800 }}>{fmt(selectedChainReloan.approvedAmount || selectedChainReloan.disbursedAmount)}</strong>
                          <div style={{ fontSize: "0.6875rem", color: "#0f766e", fontWeight: 600 }}>{selectedChainReloan.creditLimitBoost || "Limit Enhanced"}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Today Outstanding: </span>
                          <strong className="mono" style={{ color: "#4338CA", fontWeight: 800 }}>{selectedChainReloan.status === "Closed" ? "₹0" : fmt(selectedChainReloan.outstandingToday ?? selectedChainReloan.accruedDue ?? 0)}</strong>
                          <div style={{ fontSize: "0.6875rem", color: "#0F172A", fontWeight: 600 }}>Total Due: {fmt(selectedChainReloan.outstandingTotal ?? selectedChainReloan.totalPayable ?? 0)}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Tenure & Rate: </span>
                          <strong style={{ color: "#0F172A" }}>{selectedChainReloan.tenure} • {formatDisplayRate(selectedChainReloan.rate)}</strong>
                          <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>Disbursed: {selectedChainReloan.disburseDate} • Due: {selectedChainReloan.dueDate || "—"}</div>
                        </div>
                        <div>
                          <span style={{ color: "#64748B" }}>Sourcing: </span>
                          <strong style={{ color: "#0F172A" }}>{selectedChainReloan.sourcingChannel}</strong>
                          <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>Credit: {selectedChainReloan.assignedCredit}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#F8FAFC"
              }}
            >
              <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                Active Loan Ref: <strong style={{ color: "#0F172A" }}>{selectedChainReloan.id}</strong>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/customers?search=${encodeURIComponent(selectedChainReloan.phone || selectedChainReloan.borrower)}&id=${encodeURIComponent(selectedChainReloan.cid || selectedChainReloan.phone)}&from=reloans`)}
                  style={{ fontWeight: 600 }}
                >
                  Open 360° Profile ➔
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSelectedChainReloan(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReloansPage;
