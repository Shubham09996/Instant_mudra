import React, { useState, useEffect, useMemo } from "react";
import auditService, { AuditLogItem, AuditStats } from "../services/auditService";
import { LeadDetailModal, LeadDetailData } from "../components/common/LeadDetailModal";
import { DateRangeFilter } from "../components/common/DateRangeFilter";

export function AuditPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [officers, setOfficers] = useState<string[]>([]);
  const [stats, setStats] = useState<AuditStats>({
    today: 0,
    yesterday: 0,
    thisWeek: 0,
    activeOfficersToday: 0,
    total: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [search, setSearch] = useState("");
  const [selectedAction, setSelectedAction] = useState("all");
  const [selectedRole, setSelectedRole] = useState("all");
  const [selectedOfficer, setSelectedOfficer] = useState("all");
  const [timeframe, setTimeframe] = useState<"today" | "yesterday" | "this_week" | "this_month" | "all" | "custom">("today");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [viewMode, setViewMode] = useState<"timeline" | "table">("timeline");
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshSpin, setRefreshSpin] = useState(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Selected Lead for Detail Modal
  const [selectedLead, setSelectedLead] = useState<LeadDetailData | null>(null);

  const fetchLogs = (isSilent = false) => {
    if (!isSilent) setLoading(true);
    setRefreshSpin(true);

    auditService
      .getLogs(
        page,
        limit,
        search,
        selectedAction,
        selectedRole,
        selectedOfficer,
        timeframe,
        startDate,
        endDate
      )
      .then((res) => {
        if (res && res.data) {
          setLogs(res.data);
          setActions(res.actions || []);
          if (res.officers) setOfficers(res.officers);
          if (res.stats) setStats(res.stats);
          setTotal(res.total || 0);
        } else {
          setLogs([]);
          setTotal(0);
        }
        setLoading(false);
        setTimeout(() => setRefreshSpin(false), 500);
      })
      .catch(() => {
        setLoading(false);
        setRefreshSpin(false);
      });
  };

  useEffect(() => {
    fetchLogs();
  }, [page, limit, search, selectedAction, selectedRole, selectedOfficer, timeframe, startDate, endDate]);

  // Auto-refresh every 15 seconds if enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchLogs(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, page, limit, search, selectedAction, selectedRole, selectedOfficer, timeframe, startDate, endDate]);

  const handleCopyText = (text: string, label = "Copied") => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopyToast(`${label}: ${text}`);
    setTimeout(() => setCopyToast(null), 2500);
  };

  const handleOpenLead = (log: AuditLogItem) => {
    const rawTarget = log.target || "";
    const logDbId = (log as any).dbId || log.id;
    const leadId = String(log.leadId || (log.userId ? `FL-LEAD-${log.userId}` : null) || `LOG-${logDbId}`);
    const name = log.customerName || (rawTarget.includes("(") ? rawTarget.split("(")[0].trim() : rawTarget) || `Customer #${log.userId || log.id}`;
    const mobile = log.mobileNumber || (rawTarget.match(/\d{10}/)?.[0] || "—");

    setSelectedLead({
      id: leadId,
      leadNumber: leadId,
      appNumber: (log as any).appId || `APP-${log.userId || logDbId}`,
      loanId: `LN-${log.userId || logDbId}`,
      customerName: name,
      mobile: mobile,
      status: log.status || "Active",
      employer: "Salaried",
      monthlyIncome: 35000,
    });
  };

  const handleExportCSV = () => {
    const headers = [
      "Log ID",
      "Date & Time (IST)",
      "Timeframe Group",
      "Staff / Officer",
      "Department / Role",
      "Action Type",
      "Target / Customer",
      "Details Description",
      "Status",
    ];

    const rows = logs.map((l) => [
      l.id,
      `"${l.time}"`,
      `"${l.dateGroup || "Older"}"`,
      `"${l.officer || "System"}"`,
      `"${l.module || "OPERATIONS"}"`,
      `"${l.action || ""}"`,
      `"${(l.target || "").replace(/"/g, '""')}"`,
      `"${(l.detail || "").replace(/"/g, '""')}"`,
      `"${l.status || "SUCCESS"}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `FriendlySalary_Audit_Logs_${timeframe.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Group logs by dateGroup (e.g. 'Today', 'Yesterday', '12 Sep 2026')
  const groupedLogs = useMemo(() => {
    const groups: { [key: string]: AuditLogItem[] } = {};
    logs.forEach((log) => {
      const groupKey = log.dateGroup || "Older Records";
      if (!groups[groupKey]) {
        groups[groupKey] = [];
      }
      groups[groupKey].push(log);
    });
    return groups;
  }, [logs]);

  const getActionBadgeColor = (action: string) => {
    const a = (action || "").toUpperCase();
    if (a.includes("REJECT") || a.includes("FRAUD") || a.includes("BLACKLIST") || a.includes("DECLINE") || a.includes("DELETE") || a.includes("PURGE")) {
      return { bg: "#FEF2F2", color: "#DC2626", border: "#FCA5A5" };
    }
    if (a.includes("APPROV") || a.includes("DISBURS") || a.includes("SUCCESS") || a.includes("MATCH")) {
      return { bg: "#ECFDF5", color: "#059669", border: "#A7F3D0" };
    }
    if (a.includes("HOLD") || a.includes("PENDING") || a.includes("WARNING") || a.includes("EDIT")) {
      return { bg: "#FFFBEB", color: "#D97706", border: "#FDE68A" };
    }
    if (a.includes("FCU") || a.includes("DOCUMENT") || a.includes("PAN") || a.includes("AADHAAR")) {
      return { bg: "#F5F3FF", color: "#7C3AED", border: "#99f6e4" };
    }
    if (a.includes("TELECALL") || a.includes("CALL") || a.includes("DISPOSITION") || a.includes("NOTE")) {
      return { bg: "#f0fdfa", color: "#BE185D", border: "#99f6e4" };
    }
    return { bg: "#f0fdfa", color: "#0f766e", border: "#99f6e4" };
  };

  const getRoleBadgeColor = (role: string) => {
    const r = (role || "").toLowerCase();
    if (r.includes("sanction")) return { bg: "#E0E7FF", color: "#3730A3" };
    if (r.includes("telecaller")) return { bg: "#F5D0FE", color: "#0d9488" };
    if (r.includes("credit")) return { bg: "#EEF2FF", color: "#7C3AED" };
    if (r.includes("fcu")) return { bg: "#F3E8FF", color: "#6B21A8" };
    if (r.includes("accountant") || r.includes("disburs")) return { bg: "#DCFCE7", color: "#15803D" };
    if (r.includes("system") || r.includes("bre")) return { bg: "#F1F5F9", color: "#475569" };
    return { bg: "#F8FAFC", color: "#334155" };
  };

  return (
    <div className="page-container fade-in" style={{ paddingBottom: 60 }}>
      {/* Toast Notification */}
      {copyToast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#0F172A",
            color: "#38BDF8",
            padding: "10px 18px",
            borderRadius: 8,
            boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
            fontSize: "0.85rem",
            fontWeight: 700,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 8,
            border: "1px solid #1E293B",
          }}
        >
          <span>✓</span> {copyToast}
        </div>
      )}

      {/* Header Banner */}
      <div
        className="card"
        style={{
          padding: "clamp(16px, 2vw, 24px)",
          marginBottom: 16,
          background: "linear-gradient(135deg, #180D2E 0%, #130B24 50%, #0D0619 100%)",
          color: "#FFFFFF",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          borderRadius: 14,
          boxShadow: "0 4px 20px rgba(10, 17, 40, 0.25)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 900, letterSpacing: "-0.02em", color: "#FFFFFF" }}>
              🔒 Staff Activity &amp; Live Audit Logs
            </h2>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 800,
                background: "rgba(16, 185, 129, 0.2)",
                color: "#34D399",
                border: "1px solid rgba(16, 185, 129, 0.4)",
                padding: "3px 10px",
                borderRadius: 99,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "#10B981",
                  boxShadow: "0 0 8px #10B981",
                }}
              />
              LIVE AUDIT FEED · {stats.today} Today
            </span>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: "0.8125rem", color: "#94A3B8", maxWidth: 650, lineHeight: 1.4 }}>
            Tamper-evident record of all staff decisions, telecaller lead updates, credit approvals, sanction decisions, and system automated rules.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Auto Refresh Toggle */}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className="btn btn-sm"
            style={{
              background: autoRefresh ? "rgba(16, 185, 129, 0.15)" : "rgba(255, 255, 255, 0.08)",
              color: autoRefresh ? "#34D399" : "#94A3B8",
              border: autoRefresh ? "1px solid rgba(16, 185, 129, 0.3)" : "1px solid rgba(255, 255, 255, 0.15)",
              fontSize: "0.75rem",
              fontWeight: 700,
              padding: "6px 12px",
              borderRadius: 8,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
            title="Auto-refresh log feed every 15 seconds"
          >
            <span>{autoRefresh ? "🟢 Auto-Sync ON" : "⚪ Auto-Sync OFF"}</span>
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => fetchLogs()}
            className="btn btn-sm"
            style={{
              background: "rgba(255, 255, 255, 0.12)",
              color: "#FFFFFF",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              fontSize: "0.75rem",
              fontWeight: 700,
              padding: "6px 12px",
              borderRadius: 8,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
            title="Refresh logs now"
          >
            <span
              style={{
                display: "inline-block",
                transform: refreshSpin ? "rotate(360deg)" : "none",
                transition: "transform 0.5s ease",
              }}
            >
              🔄
            </span>
            <span>Refresh</span>
          </button>

          {/* Export Button */}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleExportCSV}
            style={{
              background: "#0f766e",
              border: "1px solid #042f2e",
              padding: "6px 14px",
              fontWeight: 800,
              fontSize: "0.78rem",
              borderRadius: 8,
              boxShadow: "0 2px 8px rgba(13, 148, 136, 0.4)",
            }}
          >
            📥 Download CSV / Excel
          </button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 12,
          marginBottom: 16,
        }}
      >
        {/* Card 1: Today */}
        <div
          className="card"
          onClick={() => {
            setTimeframe("today");
            setPage(1);
          }}
          style={{
            padding: "14px 18px",
            border: timeframe === "today" ? "2px solid #0f766e" : "1px solid #E2E8F0",
            background: timeframe === "today" ? "#f0fdfa" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>⚡ TODAY'S ACTIONS</span>
            <span style={{ fontSize: 18 }}>📅</span>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#381E6E" }}>
            {stats.today.toLocaleString()}
          </div>
          <div style={{ fontSize: "0.7rem", color: "#0f766e", fontWeight: 600, marginTop: 2 }}>
            Live records registered today
          </div>
        </div>

        {/* Card 2: Yesterday */}
        <div
          className="card"
          onClick={() => {
            setTimeframe("yesterday");
            setPage(1);
          }}
          style={{
            padding: "14px 18px",
            border: timeframe === "yesterday" ? "2px solid #7C3AED" : "1px solid #E2E8F0",
            background: timeframe === "yesterday" ? "#F5F3FF" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>⏪ YESTERDAY</span>
            <span style={{ fontSize: 18 }}>⏱️</span>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#0d9488" }}>
            {stats.yesterday.toLocaleString()}
          </div>
          <div style={{ fontSize: "0.7rem", color: "#7C3AED", fontWeight: 600, marginTop: 2 }}>
            Actions completed yesterday
          </div>
        </div>

        {/* Card 3: Active Staff Today */}
        <div
          className="card"
          style={{
            padding: "14px 18px",
            border: "1px solid #E2E8F0",
            background: "#FFFFFF",
            borderRadius: 12,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>👥 ACTIVE STAFF TODAY</span>
            <span style={{ fontSize: 18 }}>🧑‍💼</span>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#065F46" }}>
            {stats.activeOfficersToday} <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "#059669" }}>Officers</span>
          </div>
          <div style={{ fontSize: "0.7rem", color: "#059669", fontWeight: 600, marginTop: 2 }}>
            Operating telecalling, credit &amp; sanction
          </div>
        </div>

        {/* Card 4: Total Lifetime Logs */}
        <div
          className="card"
          onClick={() => {
            setTimeframe("all");
            setPage(1);
          }}
          style={{
            padding: "14px 18px",
            border: timeframe === "all" ? "2px solid #0F172A" : "1px solid #E2E8F0",
            background: timeframe === "all" ? "#F8FAFC" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>🌐 TOTAL SYSTEM LOGS</span>
            <span style={{ fontSize: 18 }}>🗄️</span>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#0F172A" }}>
            {stats.total.toLocaleString()}
          </div>
          <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 600, marginTop: 2 }}>
            Full database history archive
          </div>
        </div>
      </div>

      {/* Date Range Filter Bar & View Mode Toggle */}
      <div
        style={{
          marginBottom: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ flex: "1 1 auto" }}>
          <DateRangeFilter
            startDate={startDate}
            endDate={endDate}
            timeframe={timeframe}
            onChange={(s, e, t) => {
              setStartDate(s);
              setEndDate(e);
              setTimeframe(t as any);
              setPage(1);
            }}
            onReset={() => {
              setStartDate("");
              setEndDate("");
              setTimeframe("today");
              setPage(1);
            }}
            totalCount={stats.total}
            filteredCount={total}
            itemLabel="Audit Logs"
          />
        </div>

        {/* View Mode Toggle: Timeline vs Table */}
        <div style={{ display: "flex", gap: 4, background: "#F1F5F9", padding: 4, borderRadius: 10, border: "1px solid #E2E8F0" }}>
          <button
            type="button"
            onClick={() => setViewMode("timeline")}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              fontSize: "0.75rem",
              fontWeight: viewMode === "timeline" ? 800 : 600,
              background: viewMode === "timeline" ? "#FFFFFF" : "transparent",
              color: viewMode === "timeline" ? "#0F172A" : "#64748B",
              border: "none",
              cursor: "pointer",
              boxShadow: viewMode === "timeline" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <span>📑</span>
            <span>Grouped Timeline</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              fontSize: "0.75rem",
              fontWeight: viewMode === "table" ? 800 : 600,
              background: viewMode === "table" ? "#FFFFFF" : "transparent",
              color: viewMode === "table" ? "#0F172A" : "#64748B",
              border: "none",
              cursor: "pointer",
              boxShadow: viewMode === "table" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <span>📊</span>
            <span>Data Table</span>
          </button>
        </div>
      </div>

      {/* Secondary Search & Dropdown Filters Bar */}
      <div
        className="card"
        style={{
          padding: "12px 16px",
          marginBottom: 16,
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E2E8F0",
        }}
      >
        {/* Search Input */}
        <div style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}>
          <span
            style={{
              position: "absolute",
              left: 10,
              top: "50%",
              transform: "translateY(-50%)",
              color: "#94A3B8",
              fontSize: "0.85rem",
            }}
          >
            ⌕
          </span>
          <input
            className="input"
            style={{ paddingLeft: 28, fontSize: "0.8rem", height: 36 }}
            placeholder="Search action, customer, mobile, lead ID or officer..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              style={{
                position: "absolute",
                right: 8,
                top: "50%",
                transform: "translateY(-50%)",
                background: "transparent",
                border: "none",
                color: "#94A3B8",
                cursor: "pointer",
                fontSize: "0.8rem",
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Action Type Dropdown */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 160, flex: "1 1 150px", fontSize: "0.78rem", height: 36 }}
          value={selectedAction}
          onChange={(e) => {
            setSelectedAction(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">⚡ All Action Types ({actions.length})</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        {/* Staff / Officer Dropdown */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 160, flex: "1 1 150px", fontSize: "0.78rem", height: 36 }}
          value={selectedOfficer}
          onChange={(e) => {
            setSelectedOfficer(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">🧑‍💼 All Staff Members ({officers.length})</option>
          {officers.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>

        {/* Role / Department Dropdown */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 140, flex: "1 1 130px", fontSize: "0.78rem", height: 36 }}
          value={selectedRole}
          onChange={(e) => {
            setSelectedRole(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">🏢 All Departments</option>
          <option value="sanction">🏦 Sanction Team</option>
          <option value="credit">📝 Credit Desk</option>
          <option value="telecaller">📞 Telecalling Team</option>
          <option value="accountant">💸 Accounts &amp; Disbursal</option>
          <option value="system">🤖 System &amp; BRE Rules</option>
        </select>

        {/* Records Count Badge */}
        <div
          style={{
            fontSize: "0.78rem",
            color: "#475569",
            fontWeight: 700,
            marginLeft: "auto",
            background: "#F1F5F9",
            padding: "6px 12px",
            borderRadius: 8,
            whiteSpace: "nowrap",
          }}
        >
          Showing {logs.length} of {total.toLocaleString()} records
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div
          className="card"
          style={{
            padding: "60px 20px",
            textAlign: "center",
            background: "#FFFFFF",
            borderRadius: 14,
            border: "1px solid #E2E8F0",
          }}
        >
          <div style={{ fontSize: 36, marginBottom: 12, animation: "spin 1s linear infinite" }}>🔄</div>
          <h4 style={{ margin: "0 0 6px", color: "#0F172A", fontWeight: 800 }}>Loading Audit History...</h4>
          <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748B" }}>
            Querying real-time database logs for timeframe: <strong>{timeframe.toUpperCase()}</strong>
          </p>
        </div>
      ) : logs.length === 0 ? (
        <div
          className="card"
          style={{
            padding: "60px 20px",
            textAlign: "center",
            background: "#FFFFFF",
            borderRadius: 14,
            border: "1px dashed #CBD5E1",
          }}
        >
          <div style={{ fontSize: 44, marginBottom: 12 }}>🔍</div>
          <h4 style={{ margin: "0 0 6px", color: "#0F172A", fontWeight: 800, fontSize: "1.1rem" }}>
            No Audit Logs Found
          </h4>
          <p style={{ margin: 0, fontSize: "0.82rem", color: "#64748B", maxWidth: 450, marginInline: "auto" }}>
            No activity records match the selected filter criteria for timeframe <strong>{timeframe.toUpperCase()}</strong>.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSelectedAction("all");
              setSelectedRole("all");
              setSelectedOfficer("all");
              setTimeframe("all");
            }}
            className="btn btn-secondary btn-sm"
            style={{ marginTop: 16, fontWeight: 700 }}
          >
            Reset All Filters
          </button>
        </div>
      ) : viewMode === "timeline" ? (
        /* ==================================================================== */
        /* TIMELINE STREAM VIEW (GROUPED BY TODAY / YESTERDAY / DATES) */
        /* ==================================================================== */
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {Object.entries(groupedLogs).map(([groupTitle, groupItems]) => (
            <div
              key={groupTitle}
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "1px solid #E2E8F0",
                overflow: "hidden",
                boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
              }}
            >
              {/* Day Group Header Banner */}
              <div
                style={{
                  padding: "12px 18px",
                  background:
                    groupTitle === "Today"
                      ? "linear-gradient(90deg, #f0fdfa 0%, #99f6e4 100%)"
                      : groupTitle === "Yesterday"
                      ? "linear-gradient(90deg, #F5F3FF 0%, #EDE9FE 100%)"
                      : "#F8FAFC",
                  borderBottom: "1px solid #E2E8F0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  position: "sticky",
                  top: 0,
                  zIndex: 5,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "1.1rem" }}>
                    {groupTitle === "Today" ? "⚡" : groupTitle === "Yesterday" ? "⏪" : "📅"}
                  </span>
                  <span
                    style={{
                      fontSize: "0.925rem",
                      fontWeight: 900,
                      color:
                        groupTitle === "Today"
                          ? "#0d9488"
                          : groupTitle === "Yesterday"
                          ? "#6B21A8"
                          : "#1E293B",
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {groupTitle === "Today"
                      ? "TODAY — Live Operations Feed"
                      : groupTitle === "Yesterday"
                      ? "YESTERDAY — Completed Actions"
                      : groupTitle}
                  </span>
                </div>

                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    padding: "3px 10px",
                    borderRadius: 99,
                    background:
                      groupTitle === "Today"
                        ? "#0d9488"
                        : groupTitle === "Yesterday"
                        ? "#6B21A8"
                        : "#475569",
                    color: "#FFFFFF",
                  }}
                >
                  {groupItems.length} {groupItems.length === 1 ? "Action" : "Actions Recorded"}
                </span>
              </div>

              {/* Day's Log Feed Items */}
              <div style={{ padding: "12px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
                {groupItems.map((log) => {
                  const actionColor = getActionBadgeColor(log.action);
                  const roleColor = getRoleBadgeColor(log.role || log.module || "");
                  const officerInitial = (log.officer || "S")[0].toUpperCase();

                  return (
                    <div
                      key={log.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "140px 1fr",
                        gap: 14,
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "#F8FAFC",
                        border: "1px solid #E2E8F0",
                        transition: "all 0.15s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "#FFFFFF";
                        e.currentTarget.style.borderColor = "#CBD5E1";
                        e.currentTarget.style.boxShadow = "0 3px 10px rgba(0,0,0,0.05)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "#F8FAFC";
                        e.currentTarget.style.borderColor = "#E2E8F0";
                        e.currentTarget.style.boxShadow = "none";
                      }}
                    >
                      {/* Left Column: Time & Relative */}
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        <span
                          className="mono"
                          style={{ fontSize: "0.75rem", fontWeight: 800, color: "#0F172A" }}
                        >
                          {log.time.split(",")[1]?.trim() || log.time}
                        </span>
                        <span
                          style={{
                            fontSize: "0.68rem",
                            color: "#BE185D",
                            fontWeight: 700,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <span>•</span> {log.timeAgo || "Recent"}
                        </span>
                        <span
                          onClick={() => handleCopyText(String(log.id), "Log ID")}
                          className="mono"
                          style={{
                            fontSize: "0.65rem",
                            color: "#94A3B8",
                            cursor: "pointer",
                            marginTop: 2,
                          }}
                          title="Click to copy Log ID"
                        >
                          {log.id}
                        </span>
                      </div>

                      {/* Right Column: Officer + Action Badge + Target + Detail */}
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {/* Top Line: Officer, Role, Action Badge */}
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          {/* Officer Avatar & Name */}
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <div
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: "50%",
                                background: roleColor.bg,
                                color: roleColor.color,
                                fontWeight: 900,
                                fontSize: "0.7rem",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              {officerInitial}
                            </div>
                            <strong style={{ fontSize: "0.8125rem", color: "#0F172A" }}>
                              {log.officer || "System Engine"}
                            </strong>
                          </div>

                          {/* Role Badge */}
                          <span
                            style={{
                              fontSize: "0.65rem",
                              fontWeight: 800,
                              padding: "2px 7px",
                              borderRadius: 4,
                              background: roleColor.bg,
                              color: roleColor.color,
                              textTransform: "uppercase",
                            }}
                          >
                            {log.role || log.module || "OPERATIONS"}
                          </span>

                          {/* Action Badge */}
                          <span
                            style={{
                              fontSize: "0.68rem",
                              fontWeight: 800,
                              padding: "2px 8px",
                              borderRadius: 6,
                              background: actionColor.bg,
                              color: actionColor.color,
                              border: `1px solid ${actionColor.border}`,
                            }}
                          >
                            {log.action}
                          </span>

                          {/* Status */}
                          <span
                            style={{
                              fontSize: "0.65rem",
                              fontWeight: 800,
                              color: log.status === "SUCCESS" ? "#059669" : "#64748B",
                              marginLeft: "auto",
                            }}
                          >
                            ✓ {log.status}
                          </span>
                        </div>

                        {/* Middle Line: Target Lead / Customer */}
                        {log.target && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>Target:</span>
                            <button
                              type="button"
                              onClick={() => handleOpenLead(log)}
                              className="btn btn-ghost btn-sm"
                              style={{
                                padding: "2px 8px",
                                fontSize: "0.75rem",
                                fontWeight: 800,
                                color: "#042f2e",
                                background: "#f0fdfa",
                                border: "1px solid #99f6e4",
                                borderRadius: 6,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                              title="Click to view Customer 360 profile"
                            >
                              <span>🧑‍💼 {log.target}</span>
                              <span style={{ fontSize: "0.7rem", opacity: 0.7 }}>↗</span>
                            </button>

                            {log.leadId && log.leadId !== log.target && (
                              <span
                                onClick={() => handleCopyText(String(log.leadId), "Lead ID")}
                                className="mono"
                                style={{
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                  color: "#64748B",
                                  cursor: "pointer",
                                  background: "#F1F5F9",
                                  padding: "2px 6px",
                                  borderRadius: 4,
                                }}
                                title="Click to copy Lead ID"
                              >
                                {log.leadId}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Bottom Line: Detailed Action Text */}
                        <div
                          style={{
                            fontSize: "0.8125rem",
                            color: "#334155",
                            lineHeight: 1.45,
                            background: "#FFFFFF",
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #F1F5F9",
                          }}
                        >
                          {log.detail}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* ==================================================================== */
        /* DATA TABLE VIEW */
        /* ==================================================================== */
        <div className="card" style={{ overflow: "hidden", borderRadius: 14, border: "1px solid #E2E8F0" }}>
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 100 }}>Log ID</th>
                  <th style={{ width: 140 }}>Timeframe / Group</th>
                  <th style={{ width: 160 }}>Action Type</th>
                  <th style={{ width: 140 }}>Staff / Officer</th>
                  <th style={{ width: 130 }}>Department</th>
                  <th>Customer / Target Lead</th>
                  <th>Action Detail</th>
                  <th style={{ width: 150 }}>Timestamp (IST)</th>
                  <th style={{ width: 70, textAlign: "center" }}>View</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => {
                  const actionColor = getActionBadgeColor(l.action);
                  const roleColor = getRoleBadgeColor(l.role || l.module || "");

                  return (
                    <tr key={l.id}>
                      <td>
                        <span
                          className="mono"
                          onClick={() => handleCopyText(String(l.id), "Log ID")}
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            color: "#0d9488",
                            background: "#f0fdfa",
                            padding: "3px 6px",
                            borderRadius: 4,
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                          title="Click to copy Log ID"
                        >
                          {l.id}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            color: l.dateGroup === "Today" ? "#0d9488" : l.dateGroup === "Yesterday" ? "#6B21A8" : "#475569",
                            background: l.dateGroup === "Today" ? "#99f6e4" : l.dateGroup === "Yesterday" ? "#EDE9FE" : "#F1F5F9",
                            padding: "2px 7px",
                            borderRadius: 4,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {l.dateGroup || "Older"}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            padding: "3px 8px",
                            borderRadius: 6,
                            background: actionColor.bg,
                            color: actionColor.color,
                            border: `1px solid ${actionColor.border}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {l.action}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", whiteSpace: "nowrap" }}>
                            {l.officer || "System"}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "0.68rem",
                            fontWeight: 800,
                            padding: "2px 6px",
                            borderRadius: 4,
                            background: roleColor.bg,
                            color: roleColor.color,
                            whiteSpace: "nowrap",
                            textTransform: "uppercase",
                          }}
                        >
                          {l.role || l.module || "OPERATIONS"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0F172A" }}>
                            {l.target}
                          </span>
                          {l.mobileNumber && (
                            <span className="mono" style={{ fontSize: "0.68rem", color: "#64748B" }}>
                              {l.mobileNumber}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.78rem", color: "#334155", minWidth: 220 }}>
                        {l.detail}
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span className="mono" style={{ fontSize: "0.72rem", color: "#0F172A", whiteSpace: "nowrap" }}>
                            {l.time}
                          </span>
                          <span style={{ fontSize: "0.65rem", color: "#BE185D", fontWeight: 600 }}>
                            {l.timeAgo}
                          </span>
                        </div>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => handleOpenLead(l)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: "3px 6px", fontSize: "0.75rem" }}
                          title="Open Customer Profile"
                        >
                          ↗
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Bar */}
      {total > limit && (
        <div
          className="card"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "12px 18px",
            marginTop: 16,
            background: "#FFFFFF",
            borderRadius: 12,
            border: "1px solid #E2E8F0",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: "0.78rem", color: "#64748B" }}>
              Page <strong>{page}</strong> of <strong>{Math.ceil(total / limit)}</strong> ({total.toLocaleString()} records)
            </span>

            <select
              className="select"
              style={{ fontSize: "0.75rem", padding: "2px 6px", height: 28 }}
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
              <option value={200}>200 per page</option>
            </select>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="btn btn-secondary btn-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              style={{ fontWeight: 700, fontSize: "0.75rem" }}
            >
              ← Previous
            </button>
            <button
              className="btn btn-secondary btn-sm"
              disabled={page >= Math.ceil(total / limit)}
              onClick={() => setPage((p) => p + 1)}
              style={{ fontWeight: 700, fontSize: "0.75rem" }}
            >
              Next →
            </button>
          </div>
        </div>
      )}

      {/* Customer 360 & Lead Detail Modal */}
      {selectedLead && (
        <LeadDetailModal lead={selectedLead} onClose={() => setSelectedLead(null)} />
      )}
    </div>
  );
}

export default AuditPage;
