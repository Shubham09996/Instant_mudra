import { useState, useEffect } from "react";
import { formatToIST, formatDateIST, getTodayISTString } from "../utils/dateUtils";
import { fmt } from "../utils/formatters";
import { API_BASE_URL, fetchWithAuth } from "../services/apiConfig";

export interface ReportDef {
  id: string;
  name: string;
  group: "GROUP_A" | "GROUP_B";
  category: string;
  icon: string;
  desc: string;
}

export function ReportsPage() {
  const [reports, setReports] = useState<ReportDef[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<"all" | "GROUP_A" | "GROUP_B">("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  // Date Range Filter States (Strictly in IST)
  const [datePreset, setDatePreset] = useState<string>("today");
  const [startDate, setStartDate] = useState<string>(getTodayISTString());
  const [endDate, setEndDate] = useState<string>(getTodayISTString());

  // Report In-Browser Preview States
  const [activeReport, setActiveReport] = useState<ReportDef | null>(null);
  const [reportData, setReportData] = useState<{
    headers: string[];
    rows: any[][];
    summaryStats?: { totalRecords: number; totalAmount: number };
    generatedAt?: string;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [tableSearch, setTableSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const rowsPerPage = 10;

  const handleDatePreset = (preset: string) => {
    setDatePreset(preset);
    const today = new Date();
    const todayStr = getTodayISTString();
    let newStart = todayStr;
    let newEnd = todayStr;

    if (preset === "today") {
      newStart = todayStr;
      newEnd = todayStr;
    } else if (preset === "yesterday") {
      const y = new Date(today.getTime() - 86400000);
      newStart = y.toISOString().split("T")[0];
      newEnd = newStart;
    } else if (preset === "week") {
      const w = new Date(today.getTime() - 7 * 86400000);
      newStart = w.toISOString().split("T")[0];
      newEnd = todayStr;
    } else if (preset === "month") {
      const m = new Date(today.getFullYear(), today.getMonth(), 1);
      newStart = m.toISOString().split("T")[0];
      newEnd = todayStr;
    } else if (preset === "last_month") {
      const lmStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lmEnd = new Date(today.getFullYear(), today.getMonth(), 0);
      newStart = lmStart.toISOString().split("T")[0];
      newEnd = lmEnd.toISOString().split("T")[0];
    } else if (preset === "fy") {
      const fyYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      newStart = `${fyYear}-04-01`;
      newEnd = todayStr;
    } else if (preset === "all") {
      newStart = "2025-01-01";
      newEnd = todayStr;
    }

    setStartDate(newStart);
    setEndDate(newEnd);

    if (activeReport) {
      loadReportPreview(activeReport, newStart, newEnd);
    }
  };

  const fetchCatalog = async () => {
    setLoading(true);
    try {
      let res = await fetchWithAuth(`${API_BASE_URL}/reports/catalog`);
      if (!res.ok) {
        res = await fetchWithAuth(`${API_BASE_URL}/mis-reports/catalog`);
      }
      const data = await res.json();
      if (data.reports && data.reports.length > 0) {
        setReports(data.reports);
        if (!activeReport) {
          loadReportPreview(data.reports[0], startDate, endDate);
        }
      }
    } catch (e) {
      console.warn("Failed to load catalog, using client definitions");
    } finally {
      setLoading(false);
    }
  };

  const loadReportPreview = async (r: ReportDef, customStart = startDate, customEnd = endDate) => {
    setActiveReport(r);
    setPreviewLoading(true);
    setCurrentPage(1);
    setTableSearch("");
    try {
      const url = new URL(`${API_BASE_URL}/reports/preview`);
      url.searchParams.append("reportId", r.id);
      if (customStart) url.searchParams.append("startDate", customStart);
      if (customEnd) url.searchParams.append("endDate", customEnd);

      const res = await fetchWithAuth(url.toString());
      const data = await res.json();
      if (data.headers) {
        setReportData(data);
      }
    } catch (e) {
      console.warn("Error loading preview:", e);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownload = (r: ReportDef, format: "csv" | "xlsx") => {
    const token = typeof window !== 'undefined'
      ? localStorage.getItem('friendly_salary_manager_token') || localStorage.getItem('token') || ''
      : '';
    const url = `${API_BASE_URL}/reports/download?reportId=${r.id}&format=${format}&startDate=${startDate}&endDate=${endDate}&token=${encodeURIComponent(token)}`;
    window.open(url, "_blank");
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  const filteredReports = reports.filter((r) => {
    const matchGroup = selectedGroup === "all" || r.group === selectedGroup;
    const matchCat = selectedCategory === "all" || r.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchSearch =
      !searchQuery ||
      r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.desc.toLowerCase().includes(searchQuery.toLowerCase());
    return matchGroup && matchCat && matchSearch;
  });

  const allCategories = Array.from(new Set(reports.map((r) => r.category)));

  // Filter in-table preview rows
  const tableRows = (reportData?.rows || []).filter((row) => {
    if (!tableSearch) return true;
    return row.some((cell) => String(cell).toLowerCase().includes(tableSearch.toLowerCase()));
  });

  const totalPages = Math.ceil(tableRows.length / rowsPerPage) || 1;
  const paginatedRows = tableRows.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  return (
    <div className="page-container fade-in">
      {/* Page Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.375rem", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.02em" }}>
              📊 Download Reports & Excel Sheets
            </h1>
            <p style={{ margin: "4px 0 0 0", fontSize: "0.8125rem", color: "var(--text-muted)" }}>
              Download all loan, payment, customer, and team reports in Excel (.xlsx) or CSV format.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="badge b-blue" style={{ fontSize: "0.75rem", padding: "6px 12px", fontWeight: 700 }}>
              Data Reports: {reports.filter((r) => r.group === "GROUP_A").length}
            </span>
            <span className="badge b-purple" style={{ fontSize: "0.75rem", padding: "6px 12px", fontWeight: 700 }}>
              Summary Reports: {reports.filter((r) => r.group === "GROUP_B").length}
            </span>
          </div>
        </div>
      </div>

      {/* Date Range Presets & Filter Toolbar */}
      <div
        className="card"
        style={{
          padding: "14px 20px",
          marginBottom: 20,
          background: "#FFFFFF",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        {/* Date Range Presets */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted)", marginRight: 4 }}>Date Range:</span>
          {[
            { k: "today", label: "Today" },
            { k: "yesterday", label: "Yesterday" },
            { k: "week", label: "This Week" },
            { k: "month", label: "This Month" },
            { k: "last_month", label: "Last Month" },
            { k: "fy", label: "This Year" },
            { k: "all", label: "All Time" },
          ].map((p) => (
            <button
              key={p.k}
              type="button"
              onClick={() => handleDatePreset(p.k)}
              className={`btn btn-sm ${datePreset === p.k ? "btn-primary" : "btn-ghost"}`}
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                padding: "5px 12px",
                borderRadius: 8,
                background: datePreset === p.k ? undefined : "var(--bg-subtle)",
                border: datePreset === p.k ? undefined : "1px solid var(--border)",
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Custom Start & End Date Inputs */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="date"
            className="input"
            style={{ width: 140, padding: "6px 10px", fontSize: "0.78rem" }}
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setDatePreset("custom");
            }}
          />
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 500 }}>to</span>
          <input
            type="date"
            className="input"
            style={{ width: 140, padding: "6px 10px", fontSize: "0.78rem" }}
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setDatePreset("custom");
            }}
          />
        </div>
      </div>

      {/* Main Split: Left Report Navigator + Right In-Browser Data Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: 20, alignItems: "start" }}>
        {/* Left Side: Reports Catalog & Search */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Search & Group Filter */}
          <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ position: "relative" }}>
              <input
                className="input"
                style={{ padding: "8px 12px 8px 32px", fontSize: "0.8125rem" }}
                placeholder="Search reports..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: "0.875rem" }}>
                🔍
              </span>
            </div>

            {/* Group Filter Tabs */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
              {[
                { k: "all", label: "All Reports" },
                { k: "GROUP_A", label: "Data Reports" },
                { k: "GROUP_B", label: "Summary" },
              ].map((g) => (
                <button
                  key={g.k}
                  onClick={() => setSelectedGroup(g.k as any)}
                  className={`btn btn-sm ${selectedGroup === g.k ? "btn-primary" : "btn-ghost"}`}
                  style={{
                    fontSize: "0.72rem",
                    padding: "6px 4px",
                    fontWeight: 700,
                    borderRadius: 8,
                    textAlign: "center",
                    border: selectedGroup === g.k ? undefined : "1px solid var(--border)",
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {/* Category Dropdown */}
            <select
              className="select"
              style={{ fontSize: "0.8125rem", padding: "8px 12px" }}
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="all">All Categories</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* List of Filtered Reports */}
          <div
            style={{
              maxHeight: "calc(100vh - 280px)",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {filteredReports.map((r) => {
              const isSelected = activeReport?.id === r.id;
              return (
                <div
                  key={r.id}
                  onClick={() => loadReportPreview(r)}
                  style={{
                    padding: "12px 16px",
                    background: isSelected ? "var(--primary-subtle)" : "#FFFFFF",
                    borderRadius: 10,
                    border: isSelected ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                    boxShadow: isSelected ? "0 2px 8px rgba(37, 99, 235, 0.08)" : "0 1px 2px rgba(0,0,0,0.02)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 16 }}>{r.icon}</span>
                      <strong style={{ fontSize: "0.8125rem", color: isSelected ? "var(--primary)" : "var(--text-main)", fontWeight: 700 }}>
                        {r.name}
                      </strong>
                    </div>
                    <span
                      style={{
                        fontSize: "0.625rem",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: 6,
                        background: r.group === "GROUP_A" ? "var(--primary-subtle)" : "rgba(147, 51, 234, 0.08)",
                        color: r.group === "GROUP_A" ? "var(--primary)" : "#7E22CE",
                      }}
                    >
                      {r.category}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                    {r.desc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side: Live Data Grid Preview */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {activeReport ? (
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              {/* Report Preview Header */}
              <div
                style={{
                  padding: "16px 20px",
                  background: "var(--bg-subtle)",
                  borderBottom: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 22 }}>{activeReport.icon}</span>
                    <h3 style={{ margin: 0, fontSize: "1.0625rem", fontWeight: 800, color: "var(--text-main)" }}>
                      {activeReport.name}
                    </h3>
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 4 }}>
                    Report ID: <code style={{ color: "var(--primary)", fontWeight: 600 }}>{activeReport.id}</code> • Generated: {reportData?.generatedAt || formatToIST(new Date())}
                  </div>
                </div>

                {/* Print Action */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: "0.75rem" }}
                  >
                    🖨️ Print / PDF
                  </button>
                </div>
              </div>

              {/* In-Table Search & Summary Strip */}
              <div
                style={{
                  padding: "12px 20px",
                  background: "#FFFFFF",
                  borderBottom: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ position: "relative", minWidth: 240 }}>
                  <input
                    className="input"
                    style={{ padding: "6px 10px 6px 30px", fontSize: "0.78rem" }}
                    placeholder="Search inside table..."
                    value={tableSearch}
                    onChange={(e) => {
                      setTableSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                  />
                  <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", fontSize: "0.75rem" }}>
                    🔍
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: "0.78rem" }}>
                  <span>
                    Total Rows: <strong>{tableRows.length}</strong>
                  </span>
                  {reportData?.summaryStats?.totalAmount ? (
                    <span style={{ color: "var(--emerald)", fontWeight: 800 }}>
                      Total Amount: {fmt(reportData.summaryStats.totalAmount)}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Data Table */}
              <div className="table-responsive" style={{ maxHeight: 480 }}>
                {previewLoading ? (
                  <div style={{ textAlign: "center", padding: 48, color: "var(--text-muted)", fontSize: "0.875rem" }}>
                    Loading report data...
                  </div>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        {reportData?.headers.map((h, i) => (
                          <th key={i}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedRows.length === 0 ? (
                        <tr>
                          <td colSpan={reportData?.headers.length || 5} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                            No matching records found for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        paginatedRows.map((r, rowIdx) => (
                          <tr key={rowIdx}>
                            {r.map((cell, colIdx) => (
                              <td key={colIdx} style={{ whiteSpace: "nowrap" }}>
                                {String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Table Pagination */}
              <div
                style={{
                  padding: "12px 20px",
                  background: "var(--bg-subtle)",
                  borderTop: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "0.78rem",
                }}
              >
                <span style={{ color: "var(--text-muted)" }}>
                  Showing {(currentPage - 1) * rowsPerPage + 1} to {Math.min(currentPage * rowsPerPage, tableRows.length)} of {tableRows.length} records
                </span>

                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                  >
                    ← Previous
                  </button>
                  <span style={{ padding: "4px 8px", fontWeight: 700, display: "inline-flex", alignItems: "center" }}>
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                  >
                    Next →
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="card"
              style={{
                padding: "60px 24px",
                textAlign: "center",
                border: "1.5px dashed var(--border)",
                background: "var(--bg-subtle)",
              }}
            >
              <div style={{ fontSize: 48, marginBottom: 14 }}>📊</div>
              <h3 style={{ margin: "0 0 8px 0", fontSize: "1.125rem", fontWeight: 800, color: "var(--text-main)" }}>
                Choose a Report from the List on the Left
              </h3>
              <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--text-muted)", maxWidth: 440, marginInline: "auto", lineHeight: 1.5 }}>
                Click any report from the list to view its data, filter by date range, and download in Excel (.xlsx) or CSV format.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ReportsPage;
