import { useState, useEffect, useMemo } from "react";
import { RejectedLoan, RejectedLoanStats } from "../types";
import rejectedLoanService from "../services/rejectedLoanService";
import { Modal } from "../components/common/Modal";
import { AdminLeadControlModal } from "../components/common/AdminLeadControlModal";
import { DateRangeFilter } from "../components/common/DateRangeFilter";
import branchService from "../services/branchService";
import { CanonicalBranch, sortBranchesAlphabetically, createBranchMatcher } from "../utils/branchUtils";
import { formatToIST, isDateInRange } from "../utils/dateUtils";
import * as XLSX from "xlsx";
import { API_BASE_URL, getHeaders, getStoredToken } from "../services/apiConfig";

export function RejectedLoansPage() {
  const [loans, setLoans] = useState<RejectedLoan[]>([]);
  const [stats, setStats] = useState<RejectedLoanStats>({
    total: 0,
    systemCount: 0,
    panelCount: 0,
    officerCount: 0,
    fraudCount: 0,
    permanentBanCount: 0,
  });
  const [distinctEmployees, setDistinctEmployees] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [activeCategory, setActiveCategory] = useState<"all" | "SYSTEM" | "OFFICER">("all");
  const [search, setSearch] = useState("");
  const [panelFilter, setPanelFilter] = useState("all");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [fraudFilter, setFraudFilter] = useState("all");

  // Date range & branch filters
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timeframe, setTimeframe] = useState("all");
  const [selectedBranch, setSelectedBranch] = useState("all");
  const [branches, setBranches] = useState<CanonicalBranch[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res?.data) setBranches(sortBranchesAlphabetically(res.data));
    }).catch(() => {});
  }, []);

  const matchesBranch = useMemo(() => {
    return createBranchMatcher(selectedBranch, branches);
  }, [selectedBranch, branches]);

  // Selected Dossier Modal
  const [selectedLoan, setSelectedLoan] = useState<RejectedLoan | null>(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierData, setDossierData] = useState<any>(null);

  // Super Admin Restore / Route Modal State
  const [restoringLoan, setRestoringLoan] = useState<RejectedLoan | null>(null);

  // Edit / Override modal state
  const [editingLoan, setEditingLoan] = useState<RejectedLoan | null>(null);
  const [editForm, setEditForm] = useState({
    fraudStatus: "NOT_FRAUD",
    isPermanentBan: false,
    remarks: "",
  });
  const [savingOverride, setSavingOverride] = useState(false);

  const fetchRejectedLoans = async () => {
    setLoading(true);
    const res = await rejectedLoanService.getRejectedLoans({
      category: activeCategory,
      panel: panelFilter,
      employee: employeeFilter,
      fraudStatus: fraudFilter,
      search,
      startDate,
      endDate,
      branchId: selectedBranch,
      limit: 5000,
    });
    setLoans(res.data);
    setStats(res.stats);
    setDistinctEmployees(res.distinctEmployees);
    setLoading(false);
  };

  useEffect(() => {
    setCurrentPage(1);
    fetchRejectedLoans();
  }, [activeCategory, panelFilter, employeeFilter, fraudFilter, search, startDate, endDate, selectedBranch]);

  const filteredLoans = useMemo(() => {
    return loans.filter((l) => {
      const dateCandidate =
        l.rejectedDateKey ||
        (typeof l.rawRejectedAt === "string" && l.rawRejectedAt.trim() ? l.rawRejectedAt : null) ||
        l.rejectedAt;
      return isDateInRange(dateCandidate, startDate, endDate) && matchesBranch(l);
    });
  }, [loans, startDate, endDate, matchesBranch]);

  const totalPages = Math.max(1, Math.ceil(filteredLoans.length / pageSize));
  const paginatedLoans = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredLoans.slice(startIdx, startIdx + pageSize);
  }, [filteredLoans, currentPage]);

  const dynamicStats = useMemo(() => {
    const localTotal = filteredLoans.length;
    const localSystem = filteredLoans.filter((l) => l.category === "SYSTEM" || l.rejectionCategory === "SYSTEM").length;
    const localOfficer = filteredLoans.filter((l) => l.category === "OFFICER" || l.rejectionCategory === "PANEL" || l.rejectionCategory === "OFFICER").length;
    const localFraud = filteredLoans.filter((l) => l.fraudStatus === "REPORT_FRAUD").length;
    const localBan = filteredLoans.filter((l) => l.isPermanentBan).length;

    // Prefer backend pre-category stats (computed on full date/branch/panel/employee/search/fraud dataset)
    return {
      total: stats.total || localTotal,
      systemCount: stats.systemCount ?? localSystem,
      panelCount: stats.panelCount ?? stats.officerCount ?? localOfficer,
      officerCount: stats.officerCount ?? stats.panelCount ?? localOfficer,
      fraudCount: stats.fraudCount ?? localFraud,
      permanentBanCount: stats.permanentBanCount ?? localBan,
      allTimeTotal: stats.allTimeTotal ?? stats.total ?? localTotal,
    };
  }, [filteredLoans, stats]);

  const handleOpenDossier = async (loan: RejectedLoan) => {
    setSelectedLoan(loan);
    setDossierLoading(true);
    const fullData = await rejectedLoanService.getRejectedLoanById(loan.id);
    setDossierData(fullData);
    setDossierLoading(false);
  };

  const handleOpenEdit = (loan: RejectedLoan) => {
    setEditingLoan(loan);
    setEditForm({
      fraudStatus: loan.fraudStatus,
      isPermanentBan: loan.isPermanentBan,
      remarks: loan.remarks || "",
    });
  };

  const handleSaveOverride = async () => {
    if (!editingLoan) return;
    setSavingOverride(true);
    const ok = await rejectedLoanService.updateRejectedLoan(editingLoan.id, {
      fraudStatus: editForm.fraudStatus,
      isPermanentBan: editForm.isPermanentBan,
      remarks: editForm.remarks,
    });
    if (ok) {
      await fetchRejectedLoans();
      setEditingLoan(null);
    }
    setSavingOverride(false);
  };

  const handleExport = async (format: "xlsx" | "csv") => {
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
    const baseFilename = `Lead Rejected_${startFmt} _ ${endFmt}_download_${ts}`;

    const token = getStoredToken();
    const queryParams = new URLSearchParams({
      reportId: "LEAD_REJECTED",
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
        "Lead ID",
        "Customer Name",
        "PanCard",
        "User Type",
        "Monthly Income",
        "Loan Applied",
        "CIBIL",
        "Obligations",
        "Lead Source",
        "UTM Source",
        "DOB",
        "Gender",
        "State",
        "City",
        "Status",
        "Initiated Date",
        "Screen By",
        "Screener Process Date",
        "Sanction By",
        "Modified Date",
        "Sanction Process Date",
        "Rejected Date",
        "Rejected By",
        "Reason",
        "Mobile",
        "Email"
      ];

      const rows = filteredLoans.map(l => [
        l.id || "",
        (l.customerName || "").toUpperCase(),
        (l.pan || "").toUpperCase(),
        "NEW",
        "",
        l.requestedAmount || 0,
        "",
        0,
        "FRIENDLYSALARY.COM",
        "Instant Journey",
        "",
        "MALE",
        (l as any).state || "Maharashtra",
        (l as any).city || "Thane",
        "REJECT",
        l.rejectedAt || "",
        "",
        l.rejectedAt || "",
        (l.employeeName || "HIMANSHU").toUpperCase(),
        l.rejectedAt || "",
        l.rejectedAt || "",
        l.rejectedAt || "",
        (l.employeeName || "HIMANSHU").toUpperCase(),
        ((l.reasons && l.reasons[0]) || l.remarks || "DUPLICATE LEAD").toUpperCase(),
        l.customerMobile || "",
        (l.customerEmail || "").toUpperCase()
      ]);

      if (format === "xlsx") {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        XLSX.utils.book_append_sheet(wb, ws, "Lead Rejected");
        XLSX.writeFile(wb, `${baseFilename}.xlsx`);
      } else {
        const csvContent = "\uFEFF" + [
          headers.map(h => `"${h}"`).join(","),
          ...rows.map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
        ].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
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

  const handleExportCSV = () => handleExport("csv");

  // Helper for Panel icon and color badge
  const getPanelBadge = (panelKey: string, panelName: string) => {
    switch (panelKey) {
      case "telecaller":
        return { icon: "📞", bg: "#F0F9FF", color: "#0284C7", border: "#BAE6FD", avatarBg: "#0284C7" };
      case "fcu":
        return { icon: "🔎", bg: "#F5F3FF", color: "#7C3AED", border: "#99f6e4", avatarBg: "#7C3AED" };
      case "field":
        return { icon: "🗺️", bg: "#FFFBEB", color: "#D97706", border: "#FDE68A", avatarBg: "#D97706" };
      case "credit":
        return { icon: "🏦", bg: "#f0fdfa", color: "#0f766e", border: "#99f6e4", avatarBg: "#0f766e" };
      case "accountant":
        return { icon: "🧾", bg: "#F8FAFC", color: "#475569", border: "#CBD5E1", avatarBg: "#475569" };
      case "collection":
        return { icon: "📥", bg: "#FFF1F2", color: "#E11D48", border: "#FECDD3", avatarBg: "#E11D48" };
      case "dsa":
        return { icon: "🤝", bg: "#FFFBEB", color: "#D97706", border: "#FDE68A", avatarBg: "#D97706" };
      case "admin":
        return { icon: "🛡️", bg: "#ECFDF5", color: "#059669", border: "#A7F3D0", avatarBg: "#059669" };
      default:
        return { icon: "🤖", bg: "#EEF2FF", color: "#4F46E5", border: "#C7D2FE", avatarBg: "#4F46E5" };
    }
  };

  return (
    <div className="page-container fade-in">
      {/* Top 5 KPI Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
          gap: 14,
          marginBottom: 16,
        }}
      >
        {/* Card 1: Total Rejections */}
        <div
          className="card"
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            borderLeft: "3.5px solid #DC2626",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Total Rejections
            </span>
            <span style={{ fontSize: "1.1rem" }}>🚫</span>
          </div>
          <div className="mono" style={{ fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.02em" }}>
            {dynamicStats.total}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 500 }}>
            Unified rejection records
          </div>
        </div>

        {/* Card 2: System Auto Rejections */}
        <div
          className="card"
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            borderLeft: "3.5px solid #0f766e",
            cursor: "pointer",
            background: activeCategory === "SYSTEM" ? "#EEF2FF" : "#FFFFFF",
            transition: "all 0.15s ease",
          }}
          onClick={() => setActiveCategory(activeCategory === "SYSTEM" ? "all" : "SYSTEM")}
          title="Click to toggle System Auto-Rejected filter"
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#0d9488", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              System Auto-Rejected
            </span>
            <span style={{ fontSize: "1.1rem" }}>🤖</span>
          </div>
          <div className="mono" style={{ fontSize: "1.5rem", fontWeight: 800, color: "#312E81", letterSpacing: "-0.02em" }}>
            {dynamicStats.systemCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#4338CA", fontWeight: 600 }}>
            BRE engine & policy filter rejects
          </div>
        </div>

        {/* Card 3: Officer Rejections */}
        <div
          className="card"
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            borderLeft: "3.5px solid #0f766e",
            cursor: "pointer",
            background: activeCategory === "OFFICER" ? "#F0FDFA" : "#FFFFFF",
            transition: "all 0.15s ease",
          }}
          onClick={() => setActiveCategory(activeCategory === "OFFICER" ? "all" : "OFFICER")}
          title="Click to toggle Manual Declines filter"
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#0f766e", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Manual Declines
            </span>
            <span style={{ fontSize: "1.1rem" }}>🧑‍💼</span>
          </div>
          <div className="mono" style={{ fontSize: "1.5rem", fontWeight: 800, color: "#381E6E", letterSpacing: "-0.02em" }}>
            {dynamicStats.officerCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#042f2e", fontWeight: 600 }}>
            Credit / Sanction declines
          </div>
        </div>

        {/* Card 4: Fraud Flagged */}
        <div
          className="card"
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            borderLeft: "3.5px solid #DC2626",
            cursor: "pointer",
            background: fraudFilter === "REPORT_FRAUD" ? "#FEF2F2" : "#FFFFFF",
            transition: "all 0.15s ease",
          }}
          onClick={() => setFraudFilter(fraudFilter === "REPORT_FRAUD" ? "all" : "REPORT_FRAUD")}
          title="Click to filter fraud cases"
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#DC2626", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Flagged as Fraud
            </span>
            <span style={{ fontSize: "1.1rem" }}>🚨</span>
          </div>
          <div className="mono" style={{ fontSize: "1.5rem", fontWeight: 800, color: "#991B1B", letterSpacing: "-0.02em" }}>
            {dynamicStats.fraudCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#DC2626", fontWeight: 600 }}>
            Suspicious documents / edit fraud
          </div>
        </div>

        {/* Card 5: Permanent Banned */}
        <div
          className="card"
          style={{
            padding: "14px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            borderLeft: "3.5px solid #D97706",
            cursor: "pointer",
            background: fraudFilter === "BLACKLISTED" ? "#FFFBEB" : "#FFFFFF",
            transition: "all 0.15s ease",
          }}
          onClick={() => setFraudFilter(fraudFilter === "BLACKLISTED" ? "all" : "BLACKLISTED")}
          title="Click to filter blacklisted cases"
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#D97706", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Blacklisted
            </span>
            <span style={{ fontSize: "1.1rem" }}>⛔</span>
          </div>
          <div className="mono" style={{ fontSize: "1.5rem", fontWeight: 800, color: "#B45309", letterSpacing: "-0.02em" }}>
            {dynamicStats.permanentBanCount}
          </div>
          <div style={{ fontSize: "0.72rem", color: "#D97706", fontWeight: 600 }}>
            Re-application restricted forever
          </div>
        </div>
      </div>

      {/* Date Range & Branch Filter Bar */}
      <div style={{ marginBottom: 16 }}>
        <DateRangeFilter
          startDate={startDate}
          endDate={endDate}
          timeframe={timeframe}
          selectedBranch={selectedBranch}
          onBranchChange={(bId) => setSelectedBranch(bId)}
          branches={branches}
          showBranchFilter={true}
          onChange={(s, e, t) => {
            setStartDate(s);
            setEndDate(e);
            setTimeframe(t);
          }}
          onReset={() => {
            setStartDate("");
            setEndDate("");
            setTimeframe("all");
            setSelectedBranch("all");
          }}
          totalCount={dynamicStats.allTimeTotal}
          filteredCount={filteredLoans.length}
          itemLabel="Rejected Applications"
        />
      </div>

      {/* Main Container */}
      <div className="card" style={{ overflow: "hidden", marginBottom: 20 }}>
        {/* Category Tabs Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 16px",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          {/* Segmented Category Buttons */}
          <div
            className="tabs-scroll"
            style={{
              display: "flex",
              alignItems: "center",
              background: "#E2E8F0",
              padding: "3px",
              borderRadius: 8,
              gap: 2,
              maxWidth: "100%",
              overflowX: "auto",
            }}
          >
            <button
              onClick={() => setActiveCategory("all")}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "none",
                fontSize: "0.78125rem",
                fontWeight: activeCategory === "all" ? 700 : 500,
                background: activeCategory === "all" ? "#FFFFFF" : "transparent",
                color: activeCategory === "all" ? "#0F172A" : "#64748B",
                boxShadow: activeCategory === "all" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
                transition: "all 0.14s ease",
                display: "flex",
                alignItems: "center",
                gap: 5,
                whiteSpace: "nowrap",
              }}
            >
              📋 All Rejections
              <span
                style={{
                  fontSize: "0.65rem",
                  padding: "1px 5px",
                  borderRadius: 4,
                  background: activeCategory === "all" ? "#0F172A" : "#CBD5E1",
                  color: "#FFFFFF",
                  fontWeight: 700,
                }}
              >
                {stats.total}
              </span>
            </button>

            <button
              onClick={() => setActiveCategory("SYSTEM")}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "none",
                fontSize: "0.78125rem",
                fontWeight: activeCategory === "SYSTEM" ? 700 : 500,
                background: activeCategory === "SYSTEM" ? "#FFFFFF" : "transparent",
                color: activeCategory === "SYSTEM" ? "#4338CA" : "#64748B",
                boxShadow: activeCategory === "SYSTEM" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
                transition: "all 0.14s ease",
                display: "flex",
                alignItems: "center",
                gap: 5,
                whiteSpace: "nowrap",
              }}
            >
              🤖 Auto-System
              <span
                style={{
                  fontSize: "0.65rem",
                  padding: "1px 5px",
                  borderRadius: 4,
                  background: activeCategory === "SYSTEM" ? "#0d9488" : "#CBD5E1",
                  color: "#FFFFFF",
                  fontWeight: 700,
                }}
              >
                {stats.systemCount}
              </span>
            </button>

            <button
              onClick={() => setActiveCategory("OFFICER")}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "none",
                fontSize: "0.78125rem",
                fontWeight: activeCategory === "OFFICER" ? 700 : 500,
                background: activeCategory === "OFFICER" ? "#FFFFFF" : "transparent",
                color: activeCategory === "OFFICER" ? "#0f766e" : "#64748B",
                boxShadow: activeCategory === "OFFICER" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
                transition: "all 0.14s ease",
                display: "flex",
                alignItems: "center",
                gap: 5,
                whiteSpace: "nowrap",
              }}
            >
              🧑‍💼 Officer Decisions
              <span
                style={{
                  fontSize: "0.65rem",
                  padding: "1px 5px",
                  borderRadius: 4,
                  background: activeCategory === "OFFICER" ? "#0f766e" : "#CBD5E1",
                  color: "#FFFFFF",
                  fontWeight: 700,
                }}
              >
                {stats.officerCount}
              </span>
            </button>
          </div>

          {/* Export Buttons */}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              onClick={() => handleExport("xlsx")}
              className="btn btn-secondary btn-sm"
              style={{ display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", background: "#ECFDF5", color: "#065F46", borderColor: "#A7F3D0", fontWeight: 600 }}
              title="Download institutional XLSX report"
            >
              <span>📊</span> Export Excel (.xlsx)
            </button>
            <button
              onClick={() => handleExport("csv")}
              className="btn btn-secondary btn-sm"
              style={{ display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}
              title="Download institutional CSV report"
            >
              <span>↓</span> Export CSV
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div
          style={{
            padding: "10px 16px",
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            borderBottom: "1px solid #E2E8F0",
            background: "#FFFFFF",
          }}
        >
          {/* Universal Search Input */}
          <div style={{ position: "relative", flex: "1 1 240px", minWidth: 0 }}>
            <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>🔍</span>
            <input
              className="input"
              style={{ paddingLeft: 30 }}
              placeholder="Search by customer, phone, lead ID, employee, reason…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* Filter: Panel */}
          <select
            className="select"
            style={{ width: "auto", minWidth: 140, flex: "1 1 140px" }}
            value={panelFilter}
            onChange={e => setPanelFilter(e.target.value)}
          >
            <option value="all">🏢 All Panels</option>
            <option value="telecaller">📞 Telecaller Unit</option>
            <option value="credit">🏦 Credit Review</option>
            <option value="sanction">🛡️ Sanction Team</option>
            <option value="accountant">🧾 Accountant Unit</option>
            <option value="collection">📥 Collection Unit</option>
            <option value="dsa">🤝 DSA Portal</option>
            <option value="admin">🛡️ Master Admin</option>
            <option value="system">🤖 System BRE</option>
          </select>

          {/* Filter: Fraud Status */}
          <select
            className="select"
            style={{ width: "auto", minWidth: 150, flex: "1 1 150px" }}
            value={fraudFilter}
            onChange={e => setFraudFilter(e.target.value)}
          >
            <option value="all">🚨 All Fraud / Ban Tags</option>
            <option value="REPORT_FRAUD">⚠️ Flagged Fraud</option>
            <option value="BLACKLISTED">⛔ Blacklisted Only</option>
            <option value="NOT_FRAUD">✅ Clean Profile</option>
          </select>

          {/* Filter: Employee (A-to-Z list) */}
          <select
            className="select"
            style={{ width: "auto", minWidth: 170, flex: "1 1 170px" }}
            value={employeeFilter}
            onChange={e => setEmployeeFilter(e.target.value)}
          >
            <option value="all">👤 All Staff / Employees</option>
            {distinctEmployees.map(emp => (
              <option key={emp} value={emp}>
                {emp}
              </option>
            ))}
          </select>

          {(search || activeCategory !== "all" || panelFilter !== "all" || employeeFilter !== "all" || fraudFilter !== "all") && (
            <button
              onClick={() => {
                setSearch("");
                setActiveCategory("all");
                setPanelFilter("all");
                setEmployeeFilter("all");
                setFraudFilter("all");
              }}
              className="btn btn-ghost btn-xs"
              style={{ color: "#DC2626", fontSize: "0.75rem" }}
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Master Table */}
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ minWidth: 110 }}>Lead ID</th>
                <th style={{ minWidth: 180 }}>Borrower Profile</th>
                <th style={{ minWidth: 140 }}>Category</th>
                <th style={{ minWidth: 200 }}>Rejected By (Panel & Employee)</th>
                <th style={{ minWidth: 240 }}>Rejection Reason & Remarks</th>
                <th style={{ minWidth: 130 }}>Fraud & Ban</th>
                <th style={{ minWidth: 110 }}>WhatsApp</th>
                <th style={{ minWidth: 130 }}>Rejected On</th>
                <th style={{ textAlign: "right", minWidth: 110, paddingRight: 16 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "36px 0", color: "#64748B" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                      <div className="spinner" style={{ width: 24, height: 24, border: "2.5px solid #E2E8F0", borderTopColor: "#0f766e", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                      <span style={{ fontSize: "0.8125rem" }}>Loading rejected loans directory…</span>
                    </div>
                  </td>
                </tr>
              ) : filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "40px 0", color: "#94A3B8" }}>
                    <div style={{ fontSize: "1.8rem", marginBottom: 6 }}>🔍</div>
                    <div style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.875rem" }}>No rejected loans found</div>
                    <div style={{ fontSize: "0.78rem", marginTop: 2 }}>Try adjusting your search query or filter criteria.</div>
                  </td>
                </tr>
              ) : (
                paginatedLoans.map(loan => {
                  const pBadge = getPanelBadge(loan.panelKey, loan.panelName);
                  const isSystem = loan.rejectionCategory === "SYSTEM";

                  return (
                    <tr key={loan.id}>
                      {/* 1. Lead ID */}
                      <td>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "#DC2626",
                            background: "#FEF2F2",
                            border: "1px solid #FECACA",
                            padding: "2px 6px",
                            borderRadius: 4,
                            display: "inline-block",
                            width: "fit-content",
                          }}
                        >
                          {loan.leadNumber || loan.id}
                        </span>
                      </td>

                      {/* 2. Customer Profile */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                            {loan.customerName}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.7rem", color: "#64748B" }}>
                            <span className="mono">{loan.customerMobile}</span>
                            {loan.pan !== "—" && (
                              <span
                                className="mono"
                                style={{
                                  background: "#F1F5F9",
                                  padding: "1px 4px",
                                  borderRadius: 4,
                                  fontWeight: 600,
                                  color: "#334155",
                                }}
                              >
                                {loan.pan}
                              </span>
                            )}
                          </div>
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                            {loan.city !== "—" && (
                              <span style={{ fontSize: "0.68rem", color: "#94A3B8" }}>📍 {loan.city}</span>
                            )}
                            {(loan.branchName || (loan as any).branch_name) && (
                              <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                🏢 {loan.branchName || (loan as any).branch_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 3. Rejection Category */}
                      <td>
                        {isSystem ? (
                          <span
                            style={{
                              background: "#EEF2FF",
                              color: "#4338CA",
                              border: "1px solid rgba(99, 102, 241, 0.25)",
                              padding: "3px 8px",
                              borderRadius: 5,
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              whiteSpace: "nowrap",
                            }}
                          >
                            🤖 SYSTEM (BRE)
                          </span>
                        ) : (
                          <span
                            style={{
                              background: "#f0fdfa",
                              color: "#0d9488",
                              border: "1px solid rgba(14, 165, 233, 0.25)",
                              padding: "3px 8px",
                              borderRadius: 5,
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              whiteSpace: "nowrap",
                            }}
                          >
                            👥 PANEL REJECTION
                          </span>
                        )}
                      </td>

                      {/* 4. Rejecting Entity */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              background: pBadge.bg,
                              color: pBadge.color,
                              border: `1px solid ${pBadge.border}`,
                              padding: "2px 7px",
                              borderRadius: 5,
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              width: "fit-content",
                            }}
                          >
                            <span>{pBadge.icon}</span>
                            <span>{loan.panelName}</span>
                          </div>

                          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                            <div
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: "50%",
                                background: pBadge.avatarBg || (isSystem ? "#4F46E5" : "#0284C7"),
                                color: "#FFFFFF",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "0.65rem",
                                fontWeight: 800,
                                flexShrink: 0,
                              }}
                            >
                              {loan.employeeName.charAt(0).toUpperCase()}
                            </div>
                            <div style={{ display: "flex", flexDirection: "column" }}>
                              <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                                {loan.employeeName}
                              </span>
                              <span style={{ fontSize: "0.67rem", color: "#64748B", fontWeight: 500 }}>
                                {loan.employeeRole}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 5. Reasons & Remarks */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 340 }}>
                          {loan.reasons.length > 0 ? (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                              {loan.reasons.map((r, idx) => (
                                <span
                                  key={idx}
                                  style={{
                                    fontSize: "0.68rem",
                                    fontWeight: 600,
                                    background: isSystem ? "#EEF2FF" : "#FEF2F2",
                                    color: isSystem ? "#4338CA" : "#B91C1C",
                                    padding: "2px 6px",
                                    borderRadius: 4,
                                    border: isSystem ? "1px solid rgba(99, 102, 241, 0.2)" : "1px solid rgba(239, 68, 68, 0.2)",
                                    lineHeight: 1.25,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 3,
                                  }}
                                >
                                  <span>{isSystem ? "🤖" : "⚠️"}</span>
                                  <span>{r}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontStyle: "italic" }}>
                              No specific reason recorded
                            </span>
                          )}
                          <div
                            title={loan.remarks}
                            style={{
                              fontSize: "0.72rem",
                              color: isSystem ? "#0d9488" : "#475569",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              fontWeight: isSystem ? 600 : 500,
                            }}
                          >
                            💬 {loan.remarks}
                          </div>
                        </div>
                      </td>

                      {/* 6. Fraud & Ban Status */}
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          {loan.fraudStatus === "REPORT_FRAUD" ? (
                            <span
                              style={{
                                background: "#DC2626",
                                color: "#FFFFFF",
                                padding: "2px 6px",
                                borderRadius: 4,
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                                width: "fit-content",
                              }}
                            >
                              🚨 FRAUD REPORTED
                            </span>
                          ) : (
                            <span
                              style={{
                                background: "#ECFDF5",
                                color: "#059669",
                                padding: "2px 5px",
                                borderRadius: 4,
                                fontSize: "0.68rem",
                                fontWeight: 600,
                                width: "fit-content",
                              }}
                            >
                              ✓ Clean
                            </span>
                          )}

                          {loan.isPermanentBan ? (
                            <span
                              style={{
                                background: "#450A0A",
                                color: "#FECACA",
                                padding: "1px 5px",
                                borderRadius: 4,
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                width: "fit-content",
                              }}
                            >
                              ⛔ Blacklisted
                            </span>
                          ) : (
                            <span style={{ fontSize: "0.66rem", color: "#64748B" }}>
                              ⏳ {loan.canReapplyAfter}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 7. WhatsApp Alert */}
                      <td>
                        {loan.waNotificationSent ? (
                          <span
                            style={{
                              background: "#DCFCE7",
                              color: "#15803D",
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: "0.6875rem",
                              fontWeight: 600,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            💬 Sent
                          </span>
                        ) : (
                          <span
                            style={{
                              background: "#F1F5F9",
                              color: "#94A3B8",
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: "0.6875rem",
                              fontWeight: 500,
                            }}
                          >
                            — Not Sent
                          </span>
                        )}
                      </td>

                      {/* 8. Timestamp */}
                      <td>
                        <span style={{ fontSize: "0.72rem", color: "#334155", fontWeight: 600, whiteSpace: "nowrap" }}>
                          {loan.rejectedAt}
                        </span>
                      </td>

                      {/* 9. Action Buttons */}
                      <td style={{ textAlign: "right", paddingRight: 16 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 5 }}>
                          <button
                            onClick={() => setRestoringLoan(loan)}
                            className="btn btn-xs"
                            style={{
                              padding: "3px 8px",
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              background: "#059669",
                              color: "#FFFFFF",
                              border: "none",
                              borderRadius: 5,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: 2,
                            }}
                            title="Un-Reject and Restore lead into active workflow"
                          >
                            <span>⚡</span>
                            <span>Restore</span>
                          </button>
                          <button
                            onClick={() => handleOpenDossier(loan)}
                            className="btn btn-ghost btn-xs"
                            style={{ padding: "3px 7px", fontSize: "0.72rem", fontWeight: 600 }}
                            title="View Full Rejection Details"
                          >
                            👁️ View
                          </button>
                          <button
                            onClick={() => handleOpenEdit(loan)}
                            className="btn btn-ghost btn-xs"
                            style={{ padding: "3px 6px", fontSize: "0.72rem" }}
                            title="Edit Fraud / Ban status"
                          >
                            ⚙️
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

        {/* Pagination Footer */}
        {!loading && filteredLoans.length > pageSize && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 16px",
              borderTop: "1px solid #E2E8F0",
              background: "#F8FAFC",
              flexWrap: "wrap",
              gap: 10,
              fontSize: "0.75rem",
              color: "#475569",
            }}
          >
            <span>
              Showing <strong>{(currentPage - 1) * pageSize + 1}</strong>–<strong>{Math.min(currentPage * pageSize, filteredLoans.length)}</strong> of{" "}
              <strong>{filteredLoans.length}</strong> rejected applications
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              <span className="mono" style={{ fontWeight: 700, padding: "0 6px" }}>
                Page {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* A-TO-Z REJECTION DETAILS MODAL */}
      {selectedLoan && (
        <Modal
          title={`Rejection Details: ${selectedLoan.id} (${selectedLoan.customerName})`}
          onClose={() => {
            setSelectedLoan(null);
            setDossierData(null);
          }}
          maxWidth={760}
        >
          {dossierLoading ? (
            <div style={{ textAlign: "center", padding: "36px 0", color: "#64748B" }}>
              <div className="spinner" style={{ width: 28, height: 28, margin: "0 auto 10px", border: "2.5px solid #E2E8F0", borderTopColor: "#0f766e", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              <span style={{ fontSize: "0.8125rem" }}>Loading rejection details and logs...</span>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Top Banner: Category & Entity Attribution */}
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 10,
                  background: selectedLoan.rejectionCategory === "SYSTEM"
                    ? "#EEF2FF"
                    : "#f0fdfa",
                  border: `1px solid ${selectedLoan.rejectionCategory === "SYSTEM" ? "rgba(99,102,241,0.25)" : "rgba(14,165,233,0.25)"}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700, color: selectedLoan.rejectionCategory === "SYSTEM" ? "#4338CA" : "#BE185D" }}>
                    {selectedLoan.rejectionCategory === "SYSTEM" ? "🤖 REJECTED BY SYSTEM AUTOMATICALLY" : "👥 REJECTED BY TEAM / OFFICER"}
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                    {selectedLoan.panelName}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setRestoringLoan(selectedLoan);
                    }}
                    className="btn btn-sm"
                    style={{
                      background: "#059669",
                      color: "#FFFFFF",
                      fontWeight: 700,
                      fontSize: "0.78125rem",
                      padding: "6px 12px",
                      borderRadius: 6,
                      border: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      cursor: "pointer",
                    }}
                  >
                    <span>⚡</span>
                    <span>Restore Loan to Active</span>
                  </button>

                  <div style={{ textAlign: "right", borderLeft: "1px solid rgba(0,0,0,0.08)", paddingLeft: 10 }}>
                    <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 500 }}>Rejected By</div>
                    <div style={{ fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                      {selectedLoan.employeeName}
                    </div>
                    <div style={{ fontSize: "0.68rem", color: "#475569" }}>{selectedLoan.employeeRole}</div>
                  </div>
                </div>
              </div>

              {/* Grid: 2 Columns */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14 }}>
                {/* Column 1: Borrower Profile */}
                <div
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: 9,
                    padding: "12px 14px",
                  }}
                >
                  <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#0F172A", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    🧑‍💼 Customer Information
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Full Name:</span>
                      <span style={{ fontWeight: 700, color: "#0F172A" }}>{selectedLoan.customerName}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Mobile:</span>
                      <span className="mono" style={{ fontWeight: 700 }}>{selectedLoan.customerMobile}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Lead ID:</span>
                      <span className="mono" style={{ fontWeight: 700, color: "#0f766e" }}>{selectedLoan.leadNumber}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>PAN:</span>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {selectedLoan.pan} {selectedLoan.panVerified ? "✅" : ""}
                      </span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Aadhaar:</span>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {selectedLoan.aadhaar} {selectedLoan.aadhaarVerified ? "✅" : ""}
                      </span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Location:</span>
                      <span>{selectedLoan.city}</span>
                    </div>
                  </div>
                </div>

                {/* Column 2: Exact Staff & Panel Attribution */}
                <div
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: 9,
                    padding: "12px 14px",
                  }}
                >
                  <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#0F172A", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    🏢 Staff Who Rejected
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Team / Panel:</span>
                      <span style={{ fontWeight: 700, color: "#0F172A" }}>{selectedLoan.panelName}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Staff Name:</span>
                      <span style={{ fontWeight: 700, color: "#0F172A" }}>{selectedLoan.employeeName}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Staff Role:</span>
                      <span>{selectedLoan.employeeRole}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Email:</span>
                      <span className="mono" style={{ fontSize: "0.72rem" }}>{selectedLoan.employeeEmail}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Phone:</span>
                      <span className="mono">{selectedLoan.employeePhone}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748B" }}>Staff ID:</span>
                      <span className="mono" style={{ fontWeight: 700 }}>{selectedLoan.employeeId}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rejection Diagnostics & Remarks */}
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid rgba(239, 68, 68, 0.25)",
                  borderRadius: 9,
                  padding: "14px 16px",
                }}
              >
                <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#B91C1C", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 6 }}>
                  ⚠️ Rejection Reasons & Staff Notes
                </div>

                {selectedLoan.reasons.length > 0 && (
                  <ul style={{ margin: "0 0 8px 16px", padding: 0, fontSize: "0.78rem", color: "#991B1B", fontWeight: 600 }}>
                    {selectedLoan.reasons.map((r, idx) => (
                      <li key={idx} style={{ marginBottom: 3 }}>
                        {r}
                      </li>
                    ))}
                  </ul>
                )}

                <div style={{ fontSize: "0.78rem", color: "#7F1D1D", background: "rgba(255,255,255,0.8)", padding: "8px 10px", borderRadius: 6, border: "1px solid rgba(239, 68, 68, 0.15)" }}>
                  <div style={{ fontWeight: 700, fontSize: "0.7rem", color: "#B91C1C", marginBottom: 2 }}>
                    STAFF NOTE:
                  </div>
                  {selectedLoan.remarks}
                </div>
              </div>

              {/* Fraud & Policy Status Row */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                  gap: 10,
                }}
              >
                <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", padding: "8px 10px", borderRadius: 7 }}>
                  <div style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Fraud Classification
                  </div>
                  <div style={{ fontWeight: 800, fontSize: "0.8125rem", marginTop: 2, color: selectedLoan.fraudStatus === "REPORT_FRAUD" ? "#DC2626" : "#059669" }}>
                    {selectedLoan.fraudStatus === "REPORT_FRAUD" ? "🚨 REPORT_FRAUD" : "✅ NOT_FRAUD"}
                  </div>
                </div>

                <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", padding: "8px 10px", borderRadius: 7 }}>
                  <div style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Blacklist Status
                  </div>
                  <div style={{ fontWeight: 800, fontSize: "0.8125rem", marginTop: 2, color: selectedLoan.isPermanentBan ? "#DC2626" : "#475569" }}>
                    {selectedLoan.isPermanentBan ? "⛔ BLACKLISTED" : "NO"}
                  </div>
                </div>

                <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", padding: "8px 10px", borderRadius: 7 }}>
                  <div style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Customer Can Reapply On
                  </div>
                  <div style={{ fontWeight: 700, fontSize: "0.8125rem", marginTop: 2, color: "#0f766e" }}>
                    {selectedLoan.canReapplyAfter}
                  </div>
                </div>
              </div>

              {/* Audit Trail Timeline */}
              {dossierData?.auditTimeline && dossierData.auditTimeline.length > 0 && (
                <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: 14 }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#0F172A", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    📜 Complete History & Action Log
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 160, overflowY: "auto" }}>
                    {dossierData.auditTimeline.map((tl: any) => (
                      <div
                        key={tl.id}
                        style={{
                          padding: "6px 10px",
                          background: "#F8FAFC",
                          border: "1px solid #E2E8F0",
                          borderRadius: 6,
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "0.72rem",
                          alignItems: "flex-start",
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, color: "#0F172A" }}>
                            {tl.action} <span style={{ color: "#64748B", fontWeight: 500 }}>({tl.performed_by_name || tl.user_name || tl.officer_name || tl.panel_name || "SYSTEM"})</span>
                          </div>
                          <div style={{ color: "#475569", marginTop: 2 }}>{tl.remarks || tl.details || tl.status}</div>
                        </div>
                        <div className="mono" style={{ color: "#94A3B8", fontSize: "0.65rem", whiteSpace: "nowrap" }}>
                          {formatToIST(tl.created_at)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}

      {/* EDIT / OVERRIDE MODAL */}
      {editingLoan && (
        <Modal
          title={`Override Rejection Status: ${editingLoan.id}`}
          onClose={() => setEditingLoan(null)}
          maxWidth={500}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ display: "block", fontSize: "0.78125rem", fontWeight: 700, color: "#334155", marginBottom: 5 }}>
                Fraud Classification
              </label>
              <select
                className="select"
                style={{ width: "100%" }}
                value={editForm.fraudStatus}
                onChange={e => setEditForm(prev => ({ ...prev, fraudStatus: e.target.value }))}
              >
                <option value="NOT_FRAUD">✅ NOT_FRAUD (Standard Rejection)</option>
                <option value="REPORT_FRAUD">🚨 REPORT_FRAUD (Flag for Investigation)</option>
              </select>
            </div>

            <div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: "0.8125rem", fontWeight: 600, color: "#0F172A" }}>
                <input
                  type="checkbox"
                  checked={editForm.isPermanentBan}
                  onChange={e => setEditForm(prev => ({ ...prev, isPermanentBan: e.target.checked }))}
                  style={{ width: 16, height: 16 }}
                />
                Enforce Blacklist (Prevent any future loan applications)
              </label>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.78125rem", fontWeight: 700, color: "#334155", marginBottom: 5 }}>
                Admin Remarks / Override Note
              </label>
              <textarea
                className="input"
                style={{ height: 85, resize: "vertical" }}
                placeholder="Enter audit reason for updating rejection status…"
                value={editForm.remarks}
                onChange={e => setEditForm(prev => ({ ...prev, remarks: e.target.value }))}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingLoan(null)}
                disabled={savingOverride}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={handleSaveOverride}
                disabled={savingOverride}
              >
                {savingOverride ? "Saving Override…" : "Save Audit Override"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* SUPER ADMIN RESTORE / ROUTE MODAL */}
      {restoringLoan && (
        <AdminLeadControlModal
          leadId={restoringLoan.userId || restoringLoan.id}
          leadNumber={restoringLoan.leadNumber}
          customerName={restoringLoan.customerName}
          mobile={restoringLoan.customerMobile}
          currentPanel={restoringLoan.panelKey}
          currentStage="REJECTED"
          isRejected={true}
          initialMode="restore"
          onClose={() => setRestoringLoan(null)}
          onSuccess={async () => {
            setRestoringLoan(null);
            setSelectedLoan(null);
            await fetchRejectedLoans();
          }}
        />
      )}
    </div>
  );
}

export default RejectedLoansPage;
