import { useState, useEffect, useMemo, Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { Bdg } from "../components/common/Badge";
import { ClosedLoan, ClosedLoanRepayment } from "../types";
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
import { formatDisplayRate } from "./LoansPage";
import { openSecureExternalViewer } from "../utils/secureDocumentViewer";
import * as XLSX from "xlsx";
import { API_BASE_URL, getHeaders, getStoredToken } from "../services/apiConfig";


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

export function ClosedLoansPage() {
  const navigate = useNavigate();
  const [loans, setLoans] = useState<ClosedLoan[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [closureTypeFilter, setClosureTypeFilter] = useState("all");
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

  // Accordion state
  const [expandedLoanId, setExpandedLoanId] = useState<string | null>(null);

  // Modal states
  const [selectedNocLoan, setSelectedNocLoan] = useState<ClosedLoan | null>(null);
  const [viewProofUrl, setViewProofUrl] = useState<string | null>(null);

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

  const handleExport = async (format: "csv" | "xlsx") => {
    const formatDateDDMMYYYY = (dStr: string) => {
      if (!dStr || dStr === "all") {
        const now = new Date();
        const d = String(now.getDate()).padStart(2, "0");
        const m = String(now.getMonth() + 1).padStart(2, "0");
        const y = now.getFullYear();
        return `${d}-${m}-${y}`;
      }
      const parts = String(dStr).split(/[-/]/);
      if (parts.length === 3 && parts[0].length === 4) {
        return `${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}-${parts[0]}`;
      }
      return String(dStr);
    };

    const startFmt = formatDateDDMMYYYY(startDate);
    const endFmt = formatDateDDMMYYYY(endDate || startDate);
    const now = new Date();
    const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
    const baseFilename = `Loan Close_${startFmt} _ ${endFmt}_download_${ts}`;

    const token = getStoredToken();
    const queryParams = new URLSearchParams({
      reportId: "LOAN_CLOSE",
      format,
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(search ? { search } : {}),
      ...(token ? { token } : {})
    });
    const url = `${API_BASE_URL}/mis-reports/download?${queryParams.toString()}`;

    try {
      const res = await fetch(url, { headers: getHeaders() });
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);

      const disp = res.headers.get("content-disposition");
      let filename = `${baseFilename}.${format}`;
      if (disp && disp.includes("filename=")) {
        const match = disp.match(/filename="?([^";]+)"?/);
        if (match && match[1]) filename = match[1].trim();
      }

      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.warn("Direct server download failed, using client fallback:", err);
      const headers = [
        "lead ID",
        "State Name",
        "City Name",
        "Loan No",
        "Customer Name",
        "Pancard",
        "User Type",
        "Loan Amount",
        "Loan Repay Amount",
        "ROI",
        "Tenure",
        "Loan Disburse Date",
        "Loan Repay Date",
        "Date Of Receive",
        "Loan Status",
        "Payment Mode",
        "Discount",
        "Total Received Amount",
        "Recovery By",
        "Recovery Date",
        "Verified By",
        "Verified Date",
        "Company Account",
        "Refrence Number",
        "Remark",
        "NOC",
        "NOC Sent By",
        "NOC Sent DateTime"
      ];

      const rows = filtered.map(l => [
        l.leadId || (l.leadNumber ? l.leadNumber.replace(/\D/g, "") : l.dbId || l.id),
        l.stateName || "N/A",
        l.cityName || "N/A",
        l.loanNo || l.id,
        (l.customerName || l.customer || "").toUpperCase(),
        (l.pancard || "—").toUpperCase(),
        l.userType || (l.isReloan || l.reloanCycle ? "REPEAT" : "NEW"),
        l.loanAmount || l.principal,
        l.loanRepayAmount || l.maturityPayable || (l as any).totalPayable || l.accruedDue || l.totalPaid || 0,
        l.roi ?? l.dailyRatePercent ?? 0,
        l.tenureDays || parseInt(String(l.tenure || "0"), 10) || 0,
        l.loanDisburseDate || l.disburseDate || "",
        l.loanRepayDate || l.dueDate || "",
        l.dateOfReceive || l.closedDate || "",
        "CLOSED",
        (l.paymentMode || l.paymentMethod || "BANK TRANSFER").toUpperCase(),
        l.discount ?? (l.discountGiven || l.waiverGiven || 0),
        l.totalReceivedAmount ?? l.totalPaid,
        (l.recoveryBy || l.closedOfficer || "").toUpperCase(),
        l.recoveryDate || l.closedTime || "",
        (l.verifiedBy || "").toUpperCase(),
        l.verifiedDate || l.closedTime || "",
        l.companyAccount || "",
        l.refrenceNumber || l.bankReference || "—",
        (l.remark || l.paymentRemarks || "LOAN CLOSED").toUpperCase(),
        l.noc || "NO",
        l.nocSentBy || "",
        l.nocSentDateTime || ""
      ]);

      if (format === "xlsx") {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        XLSX.utils.book_append_sheet(wb, ws, "Loan Close");
        XLSX.writeFile(wb, `${baseFilename}.xlsx`);
      } else {
        const csvRows = [
          headers.map(h => `"${h}"`).join(","),
          ...rows.map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
        ];
        const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8" });
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `${baseFilename}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);
      }
    }
  };

  const loadClosedLoans = async () => {
    setLoading(true);
    try {
      const res = await loanService.getClosedLoans(closureTypeFilter, search, timeframe, startDate, endDate);
      if (Array.isArray(res)) setLoans(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClosedLoans();
  }, [closureTypeFilter, search, timeframe, startDate, endDate]);

  // Strictly filter for closed loans only
  const closedLoansOnly = loans.filter(l => {
    const st = String(l.status || "").toLowerCase();
    return st === "closed";
  });

  const filtered = closedLoansOnly.filter(l => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q ||
      l.customer.toLowerCase().includes(q) ||
      l.id.toLowerCase().includes(q) ||
      (l.leadNumber && l.leadNumber.toLowerCase().includes(q)) ||
      (l.cid && l.cid.toLowerCase().includes(q)) ||
      l.product.toLowerCase().includes(q) ||
      (l.phone && l.phone.includes(q)) ||
      (l.email && l.email.toLowerCase().includes(q)) ||
      (l.nocNumber && l.nocNumber.toLowerCase().includes(q)) ||
      (l.bankReference && l.bankReference.toLowerCase().includes(q));

    const matchesType = closureTypeFilter === "all" ||
      (l.closureType && l.closureType.toLowerCase().includes(closureTypeFilter.toLowerCase())) ||
      (l.closureTypeBadge && l.closureTypeBadge.toLowerCase().includes(closureTypeFilter.toLowerCase()));

    const matchesDate = (() => {
      if (timeframe === "all" && !startDate && !endDate) return true;
      const dateKey = parseCustomerISTDateKey(l.closedDate || l.createdAt || l);
      if (!dateKey) return true;
      if (startDate && dateKey < startDate) return false;
      if (endDate && dateKey > endDate) return false;
      return true;
    })();

    return matchesSearch && matchesType && matchesDate && matchesBranch(l);
  });

  const totalClosedPrincipal = filtered.reduce((acc, l) => acc + (Number(l.principal) || Number(l.disbursed) || 0), 0);
  const totalRepaidAmount = filtered.reduce((acc, l) => acc + (Number(l.totalPaid) || 0), 0);
  const totalInterestEarned = filtered.reduce((acc, l) => acc + (Number(l.interestEarned) || 0), 0);
  const totalDiscountsGiven = filtered.reduce((acc, l) => acc + (Number(l.discountGiven || l.totalBenefitGiven || l.interestSaved || 0)), 0);

  const handleViewCustomer360 = (l: ClosedLoan) => {
    navigate(`/customers?search=${encodeURIComponent(l.customer || l.id)}&from=loans`);
  };

  const handlePrintNoc = () => {
    window.print();
  };

  return (
    <div className="page-container fade-in">
      {/* Module Switcher Header: Active vs Closed vs Reloans */}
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
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 16px",
              borderRadius: 7,
              fontSize: "0.8125rem",
              fontWeight: 800,
              background: "#059669",
              border: "1px solid #047857",
              color: "#FFFFFF",
              cursor: "default",
              boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)"
            }}
          >
            <span>✅</span>
            <span>Closed Loans & Ledger</span>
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
            Comprehensive A-to-Z Appraisal, Recovery & Settlement Records
          </span>
        </div>
      </div>

      {/* Metric Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }}>
        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#ECFDF5", color: "#059669", border: "1px solid #A7F3D0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            🏆
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Total Closed Loans</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#0F172A", marginTop: 1 }}>
              {timeframe === "all" && !startDate && !endDate ? loans.length : filtered.length}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#F0FDF4", color: "#166534", border: "1px solid #BBF7D0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            💸
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Principal Cleared</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#166534", marginTop: 1 }}>
              {fmt(totalClosedPrincipal)}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            💰
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Total Recovered</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#0f766e", marginTop: 1 }}>
              {fmt(totalRepaidAmount)}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            📈
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Realized Profit</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#2563EB", marginTop: 1 }}>
              +{fmt(totalInterestEarned)}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: "#FFFBEB", color: "#D97706", border: "1px solid #FDE68A", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            🎁
          </div>
          <div>
            <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>Waivers & Discounts</div>
            <div className="mono" style={{ fontSize: "1.375rem", fontWeight: 800, color: "#D97706", marginTop: 1 }}>
              {fmt(totalDiscountsGiven)}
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
              📅 Closed Date:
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
                    border: isActive ? "1px solid #059669" : "1px solid #E2E8F0",
                    background: isActive ? "#059669" : "#F8FAFC",
                    color: isActive ? "#FFFFFF" : "#475569",
                    boxShadow: isActive ? "0 2px 6px rgba(5, 150, 105, 0.25)" : "none",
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
              {filtered.length === loans.length ? (
                <>Showing <strong style={{ color: "#059669" }}>{filtered.length}</strong> Closed Loan{filtered.length === 1 ? "" : "s"}</>
              ) : (
                <>Showing <strong style={{ color: "#059669" }}>{filtered.length}</strong> of {loans.length} Closed Loans</>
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
                  borderColor: startDate ? "#059669" : "#E2E8F0",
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
                  borderColor: endDate ? "#059669" : "#E2E8F0",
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
                  borderColor: branchFilter !== "all" ? "#059669" : "#E2E8F0",
                  background: branchFilter !== "all" ? "#ECFDF5" : "#FFFFFF"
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
        <div style={{ position: "relative", flex: "1 1 260px", minWidth: 0 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>🔍</span>
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="Search by loan ID, customer name, mobile, NOC, UTR…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <select
          className="select"
          style={{ width: "auto", minWidth: 180, flex: "1 1 180px" }}
          value={closureTypeFilter}
          onChange={e => setClosureTypeFilter(e.target.value)}
        >
          <option value="all">All Closure Types</option>
          <option value="Fully Repaid">Fully Repaid (100%)</option>
          <option value="Early">Early Pre-Closure / Settlement</option>
          <option value="Settled">Settled with Waiver</option>
        </select>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            className="btn btn-primary btn-md"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontWeight: 700,
              background: "#059669",
              borderColor: "#059669",
              color: "#FFFFFF",
              cursor: "pointer"
            }}
            onClick={() => handleExport("xlsx")}
            title="Download institutional Closed Loans MIS Excel Report (.xlsx) with all 28 fields"
          >
            📗 Download Excel (.xlsx)
          </button>
          <button
            className="btn btn-secondary btn-md"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontWeight: 700,
              cursor: "pointer"
            }}
            onClick={() => handleExport("csv")}
            title="Download institutional Closed Loans MIS CSV Report (.csv) with all 28 fields"
          >
            📥 Download CSV
          </button>
        </div>
      </div>

      {/* Closed Loans Table with Accordion */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 36, textAlign: "center" }}>#</th>
                <th>CYCLE / TYPE</th>
                <th>LOAN ACCOUNT ID</th>
                <th>DISBURSED DATE & AMOUNT</th>
                <th>SANCTION & MATURITY DUE</th>
                <th>REPAID VS OUTSTANDING</th>
                <th>TENURE & RATE</th>
                <th>CLOSED DATE & DURATION</th>
                <th>STATUS</th>
                <th style={{ textAlign: "right", paddingRight: 16 }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", padding: "36px 16px", color: "#64748B" }}>
                    <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>📑</div>
                    <div style={{ fontWeight: 700, color: "#1E293B" }}>No closed loan records found for selected filters</div>
                    <div style={{ fontSize: "0.8rem", marginTop: 4 }}>
                      When borrowers complete their full repayment or settlements are finalized, their A-to-Z financial records will appear here.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((l, idx) => {
                  const isExpanded = expandedLoanId === l.id;
                  const discountVal = Number(l.discountGiven || l.waiverGiven || l.totalBenefitGiven || 0);

                  return (
                    <Fragment key={l.id || idx}>
                      <tr
                        style={{
                          background: isExpanded ? "#F5F3FF" : "transparent",
                          transition: "background 0.15s ease",
                          cursor: "pointer"
                        }}
                        onClick={() => setExpandedLoanId(isExpanded ? null : l.id)}
                      >
                        {/* Index */}
                        <td style={{ textAlign: "center", fontWeight: 700, color: "#64748B", fontSize: "0.75rem" }}>
                          {idx + 1}
                        </td>

                        {/* Cycle / Type */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: l.isReloan ? "#EFF6FF" : "#F0FDF4",
                              color: l.isReloan ? "#1D4ED8" : "#15803D",
                              border: l.isReloan ? "1px solid #BFDBFE" : "1px solid #BBF7D0",
                            }}
                          >
                            {l.isReloan ? "🔁" : "⚡"} {l.cycleTag || "Cycle 1 (Fresh Loan)"}
                          </span>
                        </td>

                        {/* Loan Account ID & Customer */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span
                              className="mono"
                              style={{
                                fontSize: "0.8125rem",
                                fontWeight: 800,
                                color: "#0d9488",
                                background: "#EDE9FE",
                                padding: "2px 7px",
                                borderRadius: 5,
                                border: "1px solid #99f6e4"
                              }}
                            >
                              {l.id}
                            </span>
                            {l.leadNumber && (
                              <span style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 600 }}>
                                Lead: {l.leadNumber}
                              </span>
                            )}
                          </div>
                          <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 2, fontSize: "0.8125rem", display: "flex", gap: 6, alignItems: "center" }}>
                            <span>{l.customer}</span>
                            <span style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 500 }}>({l.cid})</span>
                            {l.branchName && (
                              <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 5px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                🏢 {l.branchName}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "0.7rem", color: "#475569", display: "flex", gap: 8, marginTop: 1 }}>
                            <span>📞 {l.phone || "—"}</span>
                            <span className="badge b-blue" style={{ fontSize: "0.65rem", padding: "1px 5px" }}>
                              {l.product}
                            </span>
                          </div>
                        </td>

                        {/* Disbursed Date & Amount */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#334155" }}>
                            📅 {l.disburseDate || "—"}
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                            🕒 {l.disburseTime || "Disbursed"}
                          </div>
                          <div className="mono" style={{ fontSize: "0.75rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>
                            Disbursed: {fmt(l.disbursed || l.principal)}
                          </div>
                        </td>

                        {/* Sanction & Maturity Due */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontSize: "0.75rem", color: "#0F172A", fontWeight: 700 }}>
                            Maturity: <strong style={{ color: "#0F172A" }}>{fmt(l.maturityPayable || (l as any).totalPayable || l.accruedDue || l.totalPaid || 0)}</strong>
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                            Sanction: {fmt(l.principal)}
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "#2563EB", fontWeight: 600 }}>
                            Pay Date Due: {fmt(l.accruedDue || l.totalPaid || l.disbursed)}
                          </div>
                        </td>

                        {/* Repaid vs Outstanding */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div className="mono" style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#059669" }}>
                            ₹0 (Cleared)
                          </div>
                          <div className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#059669" }}>
                            Paid: {fmt(l.totalPaid)}
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "#059669", fontWeight: 600 }}>
                            ✓ 100% Settled (0 DPD)
                          </div>
                        </td>

                        {/* Tenure & Rate */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#334155" }}>
                            ⏱️ {l.tenure}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "#0d9488", fontWeight: 700 }}>
                            {formatDisplayRate(l.rate)}
                          </div>
                        </td>

                        {/* Closed Date & Duration */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#0F172A" }}>
                            {l.closedDate || "—"}
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "#059669", fontWeight: 600 }}>
                            ✓ Settled On-Time
                          </div>
                          {l.daysElapsed !== undefined && (
                            <div style={{ fontSize: "0.65rem", color: "#64748B" }}>
                              Elapsed: Day {l.daysElapsed}
                            </div>
                          )}
                        </td>

                        {/* Status Badge */}
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            <span
                              className="badge"
                              style={{
                                background: "#DCFCE7",
                                color: "#166534",
                                border: "1px solid #BBF7D0",
                                fontWeight: 700,
                                fontSize: "0.7rem",
                                padding: "2px 7px",
                                width: "fit-content"
                              }}
                            >
                              • Closed
                            </span>
                            {discountVal > 0 && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 700,
                                  color: "#B45309",
                                  background: "#FEF3C7",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                  border: "1px solid #FDE68A",
                                  width: "fit-content"
                                }}
                              >
                                🎁 {fmt(discountVal)} Off
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Action Buttons */}
                        <td style={{ textAlign: "right", paddingRight: 16, whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{
                                padding: "4px 10px",
                                fontSize: "0.75rem",
                                fontWeight: 700,
                                background: isExpanded ? "#0d9488" : "#EDE9FE",
                                color: isExpanded ? "#FFFFFF" : "#0d9488",
                                border: "1px solid #C4B5FD",
                                borderRadius: 6,
                                cursor: "pointer",
                                transition: "all 0.15s ease",
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedLoanId(isExpanded ? null : l.id);
                              }}
                              title="View detailed loan calculation and repayment breakdown"
                            >
                              {isExpanded ? "▲ Hide" : "▼ Calculation"}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Loan Ledger & Appraisal Breakdown Card */}
                      {isExpanded && (
                        <tr style={{ background: "#f0fdfa" }}>
                          <td colSpan={10} style={{ padding: "16px 20px" }}>
                            <div
                              style={{
                                background: "#FFFFFF",
                                border: "1px solid #99f6e4",
                                borderRadius: 10,
                                padding: 16,
                                boxShadow: "0 2px 8px rgba(91, 33, 182, 0.08)",
                              }}
                            >
                              {/* Accordion Header */}
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                                <div>
                                  <h5 style={{ margin: 0, fontSize: "0.9375rem", fontWeight: 800, color: "#0f766e", display: "flex", alignItems: "center", gap: 8 }}>
                                    <span>📊 Financial Ledger & Appraisal Breakdown — {l.id} ({l.cycleTag || "Loan Record"})</span>
                                  </h5>
                                  <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 3 }}>
                                    Verified loan appraisal memo, banking disbursal reference, interest accrual, and full repayment reconciliation.
                                  </div>
                                </div>
                                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                  <span
                                    style={{
                                      fontSize: "0.72rem",
                                      fontWeight: 700,
                                      padding: "3px 8px",
                                      borderRadius: 6,
                                      background: "#ECFDF5",
                                      color: "#065F46",
                                      border: "1px solid #A7F3D0"
                                    }}
                                  >
                                    NOC: {l.nocNumber}
                                  </span>
                                  <Bdg t="Closed" />
                                </div>
                              </div>

                              {/* 9-Card Financial Breakdown Grid */}
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))",
                                  gap: 10,
                                  marginBottom: 16
                                }}
                              >
                                {[
                                  { label: "Approved Principal", val: fmt(l.principal || l.disbursed), sub: "Sanctioned limit" },
                                  { label: "Processing Fee", val: fmt(l.processingFee || 0), sub: "Upfront operational fee" },
                                  { label: "GST on Fee", val: fmt(l.gst || 0), sub: "Statutory tax" },
                                  { label: "Net Bank Disbursed", val: fmt(l.disbursed || l.principal), sub: `Transferred on ${l.disburseDate || "—"}`, highlight: "#059669" },
                                  { label: "Daily ROI & Rate", val: `${formatDisplayRate(l.rate)} (${l.tenure || "30d"})`, sub: `Daily rate: ${l.rate || "1.0%"}`, highlight: "#0d9488" },
                                  { label: `Due at Maturity (${l.tenure || "—"})`, val: fmt(l.maturityPayable || (l as any).totalPayable || l.accruedDue || l.totalPaid || 0), sub: `Full tenure due on ${l.dueDate || "—"}`, highlight: "#0F172A" },
                                  { label: "Accrued on Pay Date", val: fmt(l.accruedDue || l.totalPaid || l.disbursed), sub: `Dynamically calculated (Day ${l.daysElapsed ?? 0})`, highlight: "#2563EB" },
                                  { label: "Total Amount Repaid", val: fmt(l.totalPaid || l.accruedDue || l.disbursed), sub: "Cleared via online gateway / bank", highlight: "#059669" },
                                  {
                                    label: "Current Outstanding Balance",
                                    val: "₹0 (Fully Paid)",
                                    sub: "✓ Fully Cleared & Settled",
                                    highlight: "#059669",
                                  },
                                ].map((it, bIdx) => (
                                  <div
                                    key={bIdx}
                                    style={{
                                      background: "#F8FAFC",
                                      border: "1px solid #F1F5F9",
                                      borderRadius: 8,
                                      padding: "10px 12px",
                                    }}
                                  >
                                    <div style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 600 }}>{it.label}</div>
                                    <div className="mono" style={{ fontSize: "0.875rem", fontWeight: 800, color: it.highlight || "#0F172A", marginTop: 2 }}>
                                      {it.val}
                                    </div>
                                    <div style={{ fontSize: "0.65rem", color: "#94A3B8", marginTop: 2 }}>{it.sub}</div>
                                  </div>
                                ))}
                              </div>

                              {/* Closure Audit & Settlement Memo Section */}
                              <div
                                style={{
                                  background: "#F8FAFC",
                                  border: "1px solid #E2E8F0",
                                  borderRadius: 8,
                                  padding: "14px 16px",
                                  marginBottom: 14
                                }}
                              >
                                <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#1E293B", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
                                  <span>⚖️ Settlement & Closure Audit Memo</span>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, fontSize: "0.78125rem" }}>
                                  <div>
                                    <span style={{ color: "#64748B" }}>Closure Type & Nature:</span>
                                    <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                                      {l.closureType || "Fully Repaid & Cleared"}
                                    </div>
                                  </div>

                                  <div>
                                    <span style={{ color: "#64748B" }}>Early Settlement Benefit / Discount:</span>
                                    <div style={{ fontWeight: 700, color: discountVal > 0 ? "#D97706" : "#059669", marginTop: 2 }}>
                                      {discountVal > 0 ? `🎁 ${fmt(discountVal)} Interest Waived / Saved` : "Standard Full Settlement"}
                                    </div>
                                  </div>

                                  <div>
                                    <span style={{ color: "#64748B" }}>Realized Gross Interest:</span>
                                    <div style={{ fontWeight: 700, color: "#2563EB", marginTop: 2 }}>
                                      +{fmt(l.interestEarned || 0)}
                                    </div>
                                  </div>

                                  <div>
                                    <span style={{ color: "#64748B" }}>Closed Date & Timestamp:</span>
                                    <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                                      {l.closedTime || l.closedDate || "—"}
                                    </div>
                                  </div>

                                  <div>
                                    <span style={{ color: "#64748B" }}>Officer In-Charge:</span>
                                    <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                                      👤 {l.closedOfficer || "Operations Desk"}
                                    </div>
                                  </div>

                                  <div>
                                    <span style={{ color: "#64748B" }}>UTR / Bank Reference:</span>
                                    <div className="mono" style={{ fontWeight: 700, color: "#0d9488", marginTop: 2 }}>
                                      {l.bankReference || "—"}
                                    </div>
                                  </div>

                                  <div>
                                    <span style={{ color: "#64748B" }}>Payment Mode:</span>
                                    <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 2 }}>
                                      {l.paymentMethod || "Online Bank Transfer"}
                                    </div>
                                  </div>

                                  <div style={{ gridColumn: "1 / -1" }}>
                                    <span style={{ color: "#64748B" }}>Reconciliation Notes / Remarks:</span>
                                    <div style={{ fontWeight: 600, color: "#334155", marginTop: 2, background: "#FFFFFF", padding: "6px 10px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                                      {l.paymentRemarks || "Loan account successfully verified, reconciled, and closed with zero outstanding balance."}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Repayment Transactions List */}
                              {l.repayments && l.repayments.length > 0 && (
                                <div style={{ marginBottom: 14 }}>
                                  <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#1E293B", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                                    <span>💳 Recorded Payment Transactions ({l.repayments.length})</span>
                                  </div>
                                  <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 8 }}>
                                    <table style={{ width: "100%", fontSize: "0.75rem", borderCollapse: "collapse" }}>
                                      <thead>
                                        <tr style={{ background: "#F1F5F9", textAlign: "left", color: "#475569" }}>
                                          <th style={{ padding: "6px 10px" }}>Txn ID / UTR</th>
                                          <th style={{ padding: "6px 10px" }}>Date & Time</th>
                                          <th style={{ padding: "6px 10px" }}>Mode</th>
                                          <th style={{ padding: "6px 10px" }}>Amount Paid</th>
                                          <th style={{ padding: "6px 10px" }}>Discount</th>
                                          <th style={{ padding: "6px 10px" }}>Remarks</th>
                                          <th style={{ padding: "6px 10px", textAlign: "right" }}>Proof</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {l.repayments.map((rp, rpIdx) => (
                                          <tr key={rp.id || rpIdx} style={{ borderTop: "1px solid #F1F5F9", background: "#FFFFFF" }}>
                                            <td className="mono" style={{ padding: "6px 10px", fontWeight: 700, color: "#0d9488" }}>
                                              {rp.transactionRef}
                                            </td>
                                            <td style={{ padding: "6px 10px", color: "#334155" }}>
                                              {rp.paymentTime || rp.paymentDate}
                                            </td>
                                            <td style={{ padding: "6px 10px", fontWeight: 600 }}>
                                              {rp.paymentMethod}
                                            </td>
                                            <td className="mono" style={{ padding: "6px 10px", fontWeight: 800, color: "#059669" }}>
                                              {fmt(rp.amount)}
                                            </td>
                                            <td className="mono" style={{ padding: "6px 10px", color: rp.discountAmount ? "#D97706" : "#64748B" }}>
                                              {rp.discountAmount ? fmt(rp.discountAmount) : "—"}
                                            </td>
                                            <td style={{ padding: "6px 10px", color: "#64748B", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                              {rp.remarks}
                                            </td>
                                            <td style={{ padding: "6px 10px", textAlign: "right" }}>
                                              {rp.proofUrl ? (
                                                <button
                                                  type="button"
                                                  className="btn btn-ghost btn-xs"
                                                  style={{ color: "#2563EB", fontWeight: 700 }}
                                                  onClick={() => setViewProofUrl(rp.proofUrl!)}
                                                >
                                                  🖼️ Proof
                                                </button>
                                              ) : (
                                                <span style={{ color: "#94A3B8" }}>—</span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}

                              {/* Bottom Action Footer */}
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 10, borderTop: "1px solid #EDE9FE" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  <span style={{ fontSize: "0.75rem", color: "#475569" }}>
                                    Borrower is <strong style={{ color: "#059669" }}>100% Debt-Free</strong> and fully eligible for cycle progression.
                                  </span>
                                </div>

                                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.78125rem", fontWeight: 700 }}
                                    onClick={() => setSelectedNocLoan(l)}
                                  >
                                    <span>📜</span>
                                    <span>View / Print NOC Letter</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.78125rem", fontWeight: 700 }}
                                    onClick={() => handleViewCustomer360(l)}
                                  >
                                    <span>👤</span>
                                    <span>Customer 360 Profile</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Official NOC Certificate Preview Modal */}
      {selectedNocLoan && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 16,
          }}
          onClick={() => setSelectedNocLoan(null)}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 12,
              maxWidth: 720,
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              border: "1px solid #E2E8F0",
              padding: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Actions Bar (hidden during print) */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 20px",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                borderTopLeftRadius: 12,
                borderTopRightRadius: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, color: "#0F172A", fontSize: "0.875rem" }}>
                <span>📜</span>
                <span>Official No Objection Certificate (NOC)</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.78125rem", fontWeight: 700 }}
                  onClick={handlePrintNoc}
                >
                  <span>🖨️</span>
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontWeight: 700, fontSize: "0.875rem" }}
                  onClick={() => setSelectedNocLoan(null)}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Official Printable NOC Document Content */}
            <div style={{ padding: "32px 36px", color: "#0F172A", background: "#FFFFFF", fontFamily: "system-ui, -apple-system, sans-serif" }}>
              {/* Header Letterhead */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "2px solid #0d9488", paddingBottom: 16, marginBottom: 24 }}>
                <div>
                  <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#0d9488", letterSpacing: "-0.02em" }}>
                    FriendlySalary NBFC Finance
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    Digital Lending Division • Reg. Certificate: NBFC-DL-2024-998
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "#94A3B8" }}>
                    Web: https://friendlysalary.com • Support: support@friendlysalary.com
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      background: "#EDE9FE",
                      color: "#0d9488",
                      padding: "4px 10px",
                      borderRadius: 6,
                      border: "1px solid #99f6e4",
                      display: "inline-block"
                    }}
                  >
                    CERTIFICATE ID: {selectedNocLoan.nocNumber}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 4 }}>
                    Date of Issue: <strong>{selectedNocLoan.nocIssuedAt || selectedNocLoan.closedDate}</strong>
                  </div>
                </div>
              </div>

              {/* Title */}
              <div style={{ textAlign: "center", marginBottom: 24 }}>
                <h3 style={{ margin: 0, fontSize: "1.125rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: "#0F172A" }}>
                  NO OBJECTION CERTIFICATE (N.O.C.)
                </h3>
                <div style={{ fontSize: "0.78125rem", color: "#059669", fontWeight: 700, marginTop: 4 }}>
                  FULL & FINAL SETTLEMENT CLEARANCE
                </div>
              </div>

              {/* Recipient & Reference Table */}
              <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "14px 18px", marginBottom: 20 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.8125rem" }}>
                  <div>
                    <span style={{ color: "#64748B" }}>Borrower Full Name:</span>
                    <div style={{ fontWeight: 800, color: "#0F172A", marginTop: 1 }}>{selectedNocLoan.customer}</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Customer ID:</span>
                    <div style={{ fontWeight: 700, color: "#0d9488", marginTop: 1 }}>{selectedNocLoan.cid}</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Loan Account Number:</span>
                    <div className="mono" style={{ fontWeight: 800, color: "#0F172A", marginTop: 1 }}>{selectedNocLoan.id}</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Product / Scheme:</span>
                    <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 1 }}>{selectedNocLoan.product} ({selectedNocLoan.cycleTag || "Cycle 1"})</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Sanctioned Limit:</span>
                    <div className="mono" style={{ fontWeight: 700, color: "#0F172A", marginTop: 1 }}>{fmt(selectedNocLoan.principal)}</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Total Amount Repaid:</span>
                    <div className="mono" style={{ fontWeight: 800, color: "#059669", marginTop: 1 }}>{fmt(selectedNocLoan.totalPaid)}</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Disbursal Date:</span>
                    <div style={{ fontWeight: 600, color: "#0F172A", marginTop: 1 }}>{selectedNocLoan.disburseDate}</div>
                  </div>
                  <div>
                    <span style={{ color: "#64748B" }}>Closure Date:</span>
                    <div style={{ fontWeight: 700, color: "#059669", marginTop: 1 }}>{selectedNocLoan.closedDate}</div>
                  </div>
                </div>
              </div>

              {/* Certificate Text Body */}
              <div style={{ fontSize: "0.8125rem", lineHeight: 1.6, color: "#334155", marginBottom: 28, textAlign: "justify" }}>
                <p style={{ margin: "0 0 10px 0" }}>
                  <strong>TO WHOMSOEVER IT MAY CONCERN:</strong>
                </p>
                <p style={{ margin: "0 0 10px 0" }}>
                  This is to certify that <strong>{selectedNocLoan.customer}</strong> (Customer ID: <strong>{selectedNocLoan.cid}</strong>) has fully paid and liquidated all outstanding dues, principal, accrued interest, and applicable administrative charges toward the loan account <strong>{selectedNocLoan.id}</strong>.
                </p>
                <p style={{ margin: "0 0 10px 0" }}>
                  As on <strong>{selectedNocLoan.closedDate}</strong>, there are no outstanding financial obligations, overdue penalties, or liabilities pending against this loan account. The account stands closed and settled in full with a <strong>Current Outstanding Balance of ₹0 (Nil)</strong>.
                </p>
                <p style={{ margin: 0 }}>
                  FriendlySalary NBFC Finance confirms that we have <strong>NO OBJECTION</strong> whatsoever with respect to this loan facility, and the borrower’s credit record has been appropriately updated across the Credit Bureaus (CIBIL / Experian / CRIF).
                </p>
              </div>

              {/* Signatures & Verification Seal */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", paddingTop: 20, borderTop: "1px dashed #CBD5E1" }}>
                <div>
                  <div
                    style={{
                      border: "2px solid #059669",
                      borderRadius: 8,
                      padding: "6px 12px",
                      background: "#F0FDF4",
                      color: "#166534",
                      fontSize: "0.72rem",
                      fontWeight: 800,
                      textAlign: "center",
                      display: "inline-block"
                    }}
                  >
                    ✓ OFFICIAL SETTLEMENT SEAL
                    <div style={{ fontSize: "0.65rem", fontWeight: 600, color: "#059669" }}>FriendlySalary Digital Audit Desk</div>
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#0F172A" }}>
                    {selectedNocLoan.closedOfficer || "Authorized Signatory"}
                  </div>
                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                    Accounts & Credit Reconciliation Desk
                  </div>
                  <div style={{ fontSize: "0.68rem", color: "#94A3B8" }}>
                    FriendlySalary Finance Pvt. Ltd.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Proof Preview Modal */}
      {viewProofUrl && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: 16,
          }}
          onClick={() => setViewProofUrl(null)}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 12,
              maxWidth: 640,
              width: "100%",
              overflow: "hidden",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.3)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: "12px 16px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontWeight: 700, fontSize: "0.875rem", color: "#0F172A" }}>🖼️ Repayment Receipt / Proof</div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewProofUrl(null)}>✕</button>
            </div>
            <div style={{ padding: 16, textAlign: "center", maxHeight: "75vh", overflowY: "auto" }}>
              <img
                src={viewProofUrl.startsWith("http") ? viewProofUrl : `${API_BASE_URL}${viewProofUrl}`}
                alt="Payment Proof Receipt"
                style={{ maxWidth: "100%", height: "auto", borderRadius: 8, border: "1px solid #E2E8F0" }}
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
              <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 8 }}>
                Proof Receipt:{" "}
                <button
                  type="button"
                  onClick={() => openSecureExternalViewer({
                    id: "payment_proof",
                    name: "Payment Proof Receipt",
                    url: viewProofUrl.startsWith("http") ? viewProofUrl : `${API_BASE_URL}${viewProofUrl}`,
                    fileName: viewProofUrl.split("/").pop() || "proof.jpg",
                    fileFormat: "IMAGE"
                  })}
                  style={{ color: "#2563EB", background: "none", border: "none", textDecoration: "underline", cursor: "pointer", padding: 0, font: "inherit", fontWeight: 600 }}
                >
                  🔒 Open in Secure Vault Viewer (Masked URL)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ClosedLoansPage;
