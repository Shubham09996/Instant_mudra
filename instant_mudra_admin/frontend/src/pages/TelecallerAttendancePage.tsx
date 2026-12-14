import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  telecallerTrackingService,
  MonitoringDashboardData,
  LiveTelecaller,
  AttendanceSession,
  ActivityLogItem,
  DateActiveTelecaller,
} from "../services/telecallerTrackingService";
import branchService from "../services/branchService";
import { CanonicalBranch, sortBranchesAlphabetically, createBranchMatcher } from "../utils/branchUtils";

export function TelecallerAttendancePage() {
  const navigate = useNavigate();

  // Selected date key in IST YYYY-MM-DD (Defaults to today in IST)
  const getTodayIstString = () => {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(now.getTime() + istOffset);
    return istDate.toISOString().split("T")[0];
  };

  const [dateKey, setDateKey] = useState<string>(getTodayIstString());
  const [selectedCallerId, setSelectedCallerId] = useState<string>("all");
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [branches, setBranches] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"live" | "attendance" | "activity">("live");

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

  // Dashboard Data State
  const [data, setData] = useState<MonitoringDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());

  // Search & Secondary Filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [actionTypeFilter, setActionTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Fetch data
  const fetchData = useCallback(
    async (isBackground = false) => {
      if (!isBackground) {
        setRefreshing(true);
      }
      try {
        const result = await telecallerTrackingService.getDashboardData(dateKey, selectedCallerId, selectedRole);
        if (result) {
          setData(result);
          setLastRefreshedAt(new Date());
        }
      } catch (err) {
        console.error("Error loading telecaller tracking data:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dateKey, selectedCallerId, selectedRole]
  );

  // Real-time heartbeat interval: keeps active tab status fresh in real-time
  useEffect(() => {
    telecallerTrackingService.sendHeartbeat();
    const hbInterval = setInterval(() => {
      telecallerTrackingService.sendHeartbeat();
    }, 30000);
    return () => clearInterval(hbInterval);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchData(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchData]);

  const setQuickDate = (daysAgo: number) => {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(now.getTime() + istOffset);
    istDate.setDate(istDate.getDate() - daysAgo);
    setDateKey(istDate.toISOString().split("T")[0]);
  };

  const filteredLiveCallers = useMemo(() => {
    if (!data?.liveTelecallers) return [];
    return data.liveTelecallers.filter((c) => {
      const matchSearch =
        searchQuery === "" ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.phone.includes(searchQuery) ||
        c.empId.toLowerCase().includes(searchQuery.toLowerCase());

      const matchStatus =
        statusFilter === "all" || c.currentStatus.toUpperCase() === statusFilter.toUpperCase();

      const matchCaller =
        selectedCallerId === "all" || String(c.id) === String(selectedCallerId);

      return matchSearch && matchStatus && matchCaller && matchesBranch(c);
    });
  }, [data?.liveTelecallers, searchQuery, statusFilter, selectedCallerId, branchFilter]);

  const filteredAttendance = useMemo(() => {
    if (!data?.attendance) return [];
    return data.attendance.filter((s) => {
      const matchSearch =
        searchQuery === "" ||
        s.telecallerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.telecallerEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.empId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.sessionId && s.sessionId.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchSearch && matchesBranch(s);
    });
  }, [data?.attendance, searchQuery, branchFilter]);

  const filteredActivityLogs = useMemo(() => {
    if (!data?.activityLogs) return [];
    return data.activityLogs.filter((l) => {
      const matchSearch =
        searchQuery === "" ||
        l.telecallerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.actionType.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (l.leadNumber && l.leadNumber.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchAction =
        actionTypeFilter === "all" || l.actionType.toUpperCase().includes(actionTypeFilter.toUpperCase());

      return matchSearch && matchAction && matchesBranch(l);
    });
  }, [data?.activityLogs, searchQuery, actionTypeFilter, branchFilter]);

  const uniqueActionTypes = useMemo(() => {
    if (!data?.activityLogs) return [];
    const set = new Set<string>();
    data.activityLogs.forEach((l) => {
      if (l.actionType) set.add(l.actionType);
    });
    return Array.from(set);
  }, [data?.activityLogs]);

  const handleExportCsv = () => {
    if (!data) return;
    let csvContent = "";
    const filename = `telecaller_${activeTab}_${dateKey}.csv`;

    if (activeTab === "live") {
      csvContent =
        "Employee ID,Name,Email,Phone,Current Status,Last Login IST,Last Active IST,Last Logout IST,Active Mins,Idle Mins,IP Address,Device\n" +
        filteredLiveCallers
          .map(
            (c) =>
              `"${c.empId}","${c.name}","${c.email}","${c.phone}","${c.currentStatus}","${c.lastLoginIst}","${c.lastActiveIst}","${c.lastLogoutIst}","${c.currentSessionActiveMins}","${c.currentSessionIdleMins}","${c.ipAddress}","${c.deviceInfo}"`
          )
          .join("\n");
    } else if (activeTab === "attendance") {
      csvContent =
        "Session ID,Employee ID,Telecaller Name,Email,Date,Login Time IST,Logout Time IST,Logout Reason,Active Mins,Idle Mins,Total Mins,IP Address,Device\n" +
        filteredAttendance
          .map(
            (s) =>
              `"${s.sessionId}","${s.empId}","${s.telecallerName}","${s.telecallerEmail}","${s.dateKey}","${s.loginTimeIst}","${s.logoutTimeIst}","${s.logoutReason}","${s.activeDurationMinutes}","${s.idleDurationMinutes}","${s.totalSessionMinutes}","${s.ipAddress}","${s.deviceInfo}"`
          )
          .join("\n");
    } else if (activeTab === "activity") {
      csvContent =
        "Log ID,Employee ID,Telecaller Name,Action Type,Lead Number,Description,Action Time IST,IP Address\n" +
        filteredActivityLogs
          .map(
            (l) =>
              `"${l.logCode}","${l.empId}","${l.telecallerName}","${l.actionType}","${l.leadNumber}","${l.description.replace(/"/g, '""')}","${l.actionTimeIst}","${l.ipAddress}"`
          )
          .join("\n");
    }

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const summary = data?.summary;
  const isToday = dateKey === getTodayIstString();

  return (
    <div className="page-container fade-in" style={{ paddingBottom: 40 }}>
      {/* Header Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #180D2E 0%, #130B24 50%, #0D0619 100%)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 14,
          padding: "clamp(16px, 2.5vw, 24px)",
          marginBottom: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          boxShadow: "0 8px 32px rgba(11, 19, 43, 0.16)",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: "rgba(13, 148, 136, 0.15)",
              border: "1px solid rgba(13, 148, 136, 0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              boxShadow: "0 4px 16px rgba(13, 148, 136, 0.2)",
              flexShrink: 0,
            }}
          >
            📞
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ margin: 0, color: "#FFFFFF", fontSize: "1.1875rem", fontWeight: 800 }}>
                Calling Team Attendance &amp; Live Status
              </h2>
              <span
                style={{
                  background: "rgba(13, 148, 136, 0.2)",
                  color: "#C084FC",
                  border: "1px solid rgba(13, 148, 136, 0.4)",
                  fontSize: "0.625rem",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 4,
                  letterSpacing: "0.05em",
                }}
              >
                LIVE STATUS
              </span>
            </div>
            <div style={{ color: "#94A3B8", fontSize: "0.78rem", marginTop: 4 }}>
              See who is online right now, daily work hours, and calling history
            </div>
          </div>
        </div>

        <button
          className="btn btn-ghost btn-md"
          onClick={() => navigate("/telecaller")}
          style={{ cursor: "pointer", fontWeight: 700, color: "#E2E8F0", borderColor: "rgba(255,255,255,0.15)" }}
        >
          <span>← Back to Calling Team</span>
        </button>
      </div>

      {/* Metric Cards Grid */}
      <div className="kpi-grid-4" style={{ marginBottom: 20 }}>
        {/* Metric 1 */}
        <div className="kpi" style={{ borderLeft: "4px solid var(--emerald)" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--emerald)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            Currently Online Staff
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: "1.625rem", fontWeight: 800, fontFamily: "var(--mono)", color: "var(--emerald)" }}>
              {summary?.onlineCount ?? 0}
            </span>
            <span className="badge b-green" style={{ fontSize: "0.6875rem", fontWeight: 700 }}>
              ONLINE NOW
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", justifyContent: "space-between" }}>
            <span>Active Today: <strong style={{ color: "var(--text-main)" }}>{summary?.activeTodayRatio ?? "0 / 0"}</strong></span>
            <span>Idle: <strong style={{ color: "var(--amber)" }}>{summary?.idleCount ?? 0}</strong></span>
            <span>Offline: <strong>{summary?.offlineCount ?? 0}</strong></span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="kpi" style={{ borderLeft: "4px solid var(--primary)" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--primary)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            Total Work Time ({dateKey})
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: "1.625rem", fontWeight: 800, fontFamily: "var(--mono)", color: "var(--primary)" }}>
              {summary?.totalWorkingHoursFormatted || "0m"}
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              ({summary?.totalWorkingHours ?? 0} hrs)
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: "0.75rem", color: "var(--text-muted)" }}>
            Total Logins: <strong style={{ color: "var(--text-main)" }}>{summary?.totalSessions ?? 0}</strong> · In-Progress: <strong style={{ color: "var(--primary)" }}>{summary?.openSessions ?? 0}</strong>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="kpi" style={{ borderLeft: "4px solid var(--rose)" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "var(--rose)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            Auto Logged Out (Idle)
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: "1.625rem", fontWeight: 800, fontFamily: "var(--mono)", color: "var(--rose)" }}>
              {summary?.autoLogoutsCount ?? 0}
            </span>
            <span className="badge b-red" style={{ fontSize: "0.6875rem", fontWeight: 700 }}>
              AUTO LOGOUTS
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: "0.75rem", color: "var(--text-muted)" }}>
            Logged out after 5 minutes of no activity
          </div>
        </div>

        {/* Metric 4 */}
        <div className="kpi" style={{ borderLeft: "4px solid #7C3AED" }}>
          <div style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#7C3AED", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            Total Actions Done
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: "1.625rem", fontWeight: 800, fontFamily: "var(--mono)", color: "#7C3AED" }}>
              {summary?.totalLogs ?? 0}
            </span>
            <span className="badge b-purple" style={{ fontSize: "0.6875rem", fontWeight: 700 }}>
              ACTIONS
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: "0.75rem", color: "var(--text-muted)" }}>
            Total calling tasks done today
          </div>
        </div>
      </div>

      {/* Tabbed Card */}
      <div className="card">
        <div style={{ padding: "0 clamp(12px, 2vw, 24px)", background: "var(--bg-subtle)", borderBottom: "1px solid var(--border)" }}>
          <div className="tabs tabs-scroll">
            <button className={`tab${activeTab === "live" ? " on" : ""}`} onClick={() => setActiveTab("live")}>
              🟢 Live Online Staff ({summary?.onlineCount || 0})
            </button>
            <button className={`tab${activeTab === "attendance" ? " on" : ""}`} onClick={() => setActiveTab("attendance")}>
              📅 Daily Attendance &amp; Hours ({data?.attendance?.length || 0})
            </button>
            <button className={`tab${activeTab === "activity" ? " on" : ""}`} onClick={() => setActiveTab("activity")}>
              📜 Action &amp; Calling History ({data?.activityLogs?.length || 0})
            </button>
          </div>
        </div>

        <div style={{ padding: "clamp(16px, 2.5vw, 24px)" }}>
          {/* Top Filter Toolbar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
              background: "var(--bg-subtle)",
              padding: "14px 18px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              marginBottom: 20,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <div style={{ display: "flex", background: "#FFFFFF", borderRadius: 8, padding: 2, border: "1px solid var(--border)" }}>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setQuickDate(0)}
                  style={{
                    background: isToday ? "var(--primary-subtle)" : "transparent",
                    color: isToday ? "var(--primary)" : "var(--text-muted)",
                    fontWeight: 700,
                    border: "none",
                    padding: "4px 10px",
                    fontSize: "0.75rem",
                  }}
                >
                  Today
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setQuickDate(1)}
                  style={{
                    background: !isToday ? "var(--primary-subtle)" : "transparent",
                    color: !isToday ? "var(--primary)" : "var(--text-muted)",
                    fontWeight: 700,
                    border: "none",
                    padding: "4px 10px",
                    fontSize: "0.75rem",
                  }}
                >
                  Yesterday
                </button>
              </div>

              <input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="input"
                style={{ width: "auto", padding: "6px 12px", fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF" }}
              />

              <select
                value={selectedRole}
                onChange={(e) => {
                  setSelectedRole(e.target.value);
                  setSelectedCallerId("all");
                }}
                className="select"
                style={{ width: "auto", padding: "6px 12px", fontSize: "0.8125rem", fontWeight: 700, minWidth: 170, background: "#FFFFFF", border: "1px solid var(--primary)" }}
              >
                <option value="all">💼 All Operational Desks</option>
                <option value="TELECALLER">📞 Telecaller Calling Desk</option>
                <option value="CREDIT">🔎 Credit Underwriting Desk</option>
                <option value="SANCTION">🏦 Sanction Desk</option>
                <option value="ACCOUNTANT">💸 Accounts & Disbursal Desk</option>
                <option value="COLLECTION_TEAM">⚖️ Collection & Recovery Desk</option>
                <option value="TEAM_LEADER">👔 Team Leaders & Branch</option>
              </select>

              {/* Dynamic Branch Dropdown (Strictly Sorted A to Z) */}
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="select"
                style={{
                  width: "auto",
                  padding: "6px 12px",
                  fontSize: "0.8125rem",
                  fontWeight: branchFilter !== "all" ? 700 : 500,
                  minWidth: 165,
                  borderColor: branchFilter !== "all" ? "#0f766e" : undefined,
                  background: branchFilter !== "all" ? "#f0fdfa" : "#FFFFFF",
                  color: branchFilter !== "all" ? "#0f766e" : undefined
                }}
              >
                <option value="all">🏢 All Branches (A to Z)</option>
                {branches.map((b) => (
                  <option key={b.id || b.code || b.name} value={b.id || b.code || b.name}>
                    🏢 {b.name} ({b.code})
                  </option>
                ))}
              </select>

              <select
                value={selectedCallerId}
                onChange={(e) => setSelectedCallerId(e.target.value)}
                className="select"
                style={{ width: "auto", padding: "6px 12px", fontSize: "0.8125rem", fontWeight: 600, minWidth: 160 }}
              >
                <option value="all">All Staff ({data?.telecallers?.length || 0})</option>
                {data?.telecallers?.map((tc) => (
                  <option key={tc.id} value={String(tc.id)}>
                    {tc.name} ({tc.empId}) — {tc.currentStatus}
                  </option>
                ))}
              </select>

              {activeTab === "live" && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="select"
                  style={{ width: "auto", padding: "6px 12px", fontSize: "0.8125rem" }}
                >
                  <option value="all">All Statuses</option>
                  <option value="ONLINE">Online Only</option>
                  <option value="IDLE">Idle Only</option>
                  <option value="OFFLINE">Offline Only</option>
                </select>
              )}

              {activeTab === "activity" && (
                <select
                  value={actionTypeFilter}
                  onChange={(e) => setActionTypeFilter(e.target.value)}
                  className="select"
                  style={{ width: "auto", padding: "6px 12px", fontSize: "0.8125rem" }}
                >
                  <option value="all">All Action Types</option>
                  {uniqueActionTypes.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="text"
                placeholder="Search caller, lead, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input"
                style={{ width: 220, padding: "6px 12px", fontSize: "0.8125rem" }}
              />

              <button
                className="btn btn-ghost btn-sm"
                onClick={() => fetchData()}
                disabled={refreshing}
                style={{ padding: "6px 12px", fontWeight: 700 }}
              >
                <span style={{ display: "inline-block", transform: refreshing ? "rotate(360deg)" : "none", transition: "transform 0.5s ease" }}>
                  🔄
                </span>
                <span>Refresh</span>
              </button>

              <button
                className="btn btn-ghost btn-sm"
                onClick={handleExportCsv}
                style={{ padding: "6px 12px", fontWeight: 700, color: "var(--primary)" }}
              >
                📥 Export CSV
              </button>
            </div>
          </div>

          {/* Date Active Telecallers Spotlight Banner */}
          <div
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              padding: "16px 20px",
              marginBottom: 24,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "1.1rem" }}>👥</span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "var(--text-main)" }}>
                    Staff Active on {isToday ? "Today" : dateKey}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    {summary?.activeTodayCount ?? 0} out of {summary?.totalTeam ?? 0} staff members worked on this date
                  </div>
                </div>
              </div>

              <span className="badge b-blue" style={{ fontSize: "0.75rem", fontWeight: 700, padding: "4px 10px" }}>
                {summary?.activeTodayRatio || "0 / 0"} Logged In ({summary?.activeTodayPercentage || 0}%)
              </span>
            </div>

            {/* Individual Telecaller Active Cards Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
              {data?.dateActiveTelecallers?.map((agent) => {
                const isOnline = agent.currentStatus === "ONLINE";
                const isIdle = agent.currentStatus === "IDLE";
                const wasActive = agent.wasActiveOnDate;

                return (
                  <div
                    key={agent.id}
                    onClick={() => {
                      setSelectedCallerId(String(agent.id));
                      setActiveTab("attendance");
                    }}
                    style={{
                      background: "#FFFFFF",
                      border: wasActive
                        ? isOnline
                          ? "1.5px solid var(--emerald)"
                          : "1px solid #99f6e4"
                        : "1px solid var(--border)",
                      borderRadius: 10,
                      padding: "12px 14px",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: "50%",
                            background: isOnline ? "var(--emerald-subtle)" : isIdle ? "var(--amber-subtle)" : "var(--bg-subtle)",
                            color: isOnline ? "var(--emerald)" : isIdle ? "#B45309" : "var(--text-muted)",
                            border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "var(--border)"}`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                          }}
                        >
                          {agent.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "var(--text-main)" }}>{agent.name}</div>
                          <div style={{ fontSize: "0.6875rem", color: "var(--text-muted)", fontFamily: "var(--mono)" }}>{agent.empId}</div>
                        </div>
                      </div>

                      <span
                        className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}
                        style={{ fontSize: "0.65rem", fontWeight: 700 }}
                      >
                        {agent.currentStatus}
                      </span>
                    </div>

                    <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 8, display: "flex", justifyContent: "space-between", fontSize: "0.72rem" }}>
                      <div>
                        <span style={{ color: "var(--text-muted)" }}>Worked: </span>
                        <strong style={{ color: wasActive ? "var(--primary)" : "var(--text-muted)" }}>
                          {wasActive ? agent.activeHoursFormatted : "No Session"}
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: "var(--text-muted)" }}>Sessions: </span>
                        <strong style={{ color: wasActive ? "var(--text-main)" : "var(--text-muted)" }}>{agent.sessionsCountToday}</strong>
                      </div>
                    </div>

                    {wasActive && (
                      <div style={{ marginTop: 4, fontSize: "0.6875rem", color: "var(--text-muted)", display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)" }}>
                        <span>In: {agent.firstLoginIst.split(" ")[1] || "—"}</span>
                        <span>Last: {agent.lastActiveIst.split(" ")[1] || "—"}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* TAB 1: Live Monitor Table */}
          {activeTab === "live" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "var(--text-main)" }}>
                  Live Online Staff &amp; Current Session Time
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Showing {filteredLiveCallers.length} staff members
                </div>
              </div>

              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Staff Member</th>
                      <th>Live Status</th>
                      <th>Session Work Time</th>
                      <th>Logged In At</th>
                      <th>Last Active</th>
                      <th>Logged Out At</th>
                      <th>Device &amp; IP</th>
                      <th style={{ textAlign: "right", paddingRight: 16 }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLiveCallers.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                          No staff members match the filter.
                        </td>
                      </tr>
                    ) : (
                      filteredLiveCallers.map((caller) => {
                        const isOnline = caller.currentStatus === "ONLINE";
                        const isIdle = caller.currentStatus === "IDLE";

                        return (
                          <tr
                            key={caller.id}
                            style={{
                              background: isOnline ? "var(--emerald-subtle)" : isIdle ? "var(--amber-subtle)" : "transparent",
                            }}
                          >
                            <td>
                              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                <div
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: "50%",
                                    background: isOnline ? "var(--emerald-subtle)" : isIdle ? "var(--amber-subtle)" : "var(--bg-subtle)",
                                    color: isOnline ? "var(--emerald)" : isIdle ? "#B45309" : "var(--text-muted)",
                                    border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "var(--border)"}`,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontWeight: 800,
                                    fontSize: "0.78rem",
                                  }}
                                >
                                  {caller.name.slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                    <span style={{ fontWeight: 700, color: "var(--text-main)" }}>{caller.name}</span>
                                    {caller.role && (
                                      <span className="badge b-purple" style={{ fontSize: "0.625rem", padding: "1px 5px", textTransform: "uppercase" }}>
                                        {caller.role}
                                      </span>
                                    )}
                                    {caller.branchName && (
                                      <span className="badge b-teal" style={{ fontSize: "0.625rem", padding: "1px 5px" }}>
                                        🏛️ {caller.branchName}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                                    <span className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>{caller.empId}</span> · {caller.phone}
                                  </div>
                                  <div style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>{caller.email}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}>
                                {caller.currentStatus}
                              </span>
                            </td>
                            <td>
                              {isOnline || isIdle ? (
                                <div>
                                  <div style={{ fontWeight: 800, color: "var(--primary)" }}>
                                    {caller.currentSessionActiveMins} mins active
                                  </div>
                                  {caller.currentSessionIdleMins > 0 && (
                                    <div style={{ fontSize: "0.7rem", color: "#B45309" }}>
                                      {caller.currentSessionIdleMins} mins idle
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Session Closed</span>
                              )}
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: "var(--text-main)" }}>
                              {caller.lastLoginIst}
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: isOnline ? "var(--emerald)" : "var(--text-main)", fontWeight: isOnline ? 700 : 400 }}>
                              {caller.lastActiveIst}
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                              {caller.lastLogoutIst}
                            </td>
                            <td>
                              <div style={{ fontSize: "0.78rem", color: "var(--text-main)" }}>{caller.deviceInfo}</div>
                              <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>{caller.ipAddress}</div>
                            </td>
                            <td style={{ textAlign: "right", paddingRight: 16 }}>
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setSelectedCallerId(String(caller.id));
                                  setActiveTab("attendance");
                                }}
                                style={{ padding: "4px 8px", fontSize: "0.72rem", fontWeight: 700, color: "var(--primary)" }}
                              >
                                View Attendance
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: Attendance Report Table */}
          {activeTab === "attendance" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "var(--text-main)" }}>
                  Daily Attendance &amp; Working Hours ({dateKey})
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Total Sessions: <strong>{filteredAttendance.length}</strong>
                </div>
              </div>

              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Session #</th>
                      <th>Staff Member</th>
                      <th>Login Time (IST)</th>
                      <th>Logout Time (IST)</th>
                      <th>Logout Reason / Status</th>
                      <th>Active Work Time</th>
                      <th>Idle Time</th>
                      <th>Total Time</th>
                      <th>Device &amp; IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAttendance.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                          No login sessions recorded on {dateKey}{selectedCallerId !== "all" ? " for selected staff member." : "."}
                        </td>
                      </tr>
                    ) : (
                      filteredAttendance.map((session) => {
                        const isAutoLogout = session.logoutReason === "AUTO_LOGOUT_INACTIVITY";
                        const isInProgress = session.logoutReason === "ACTIVE / IN PROGRESS";
                        const isManual = session.logoutReason === "MANUAL";

                        return (
                          <tr
                            key={session.id}
                            style={{
                              background: isInProgress ? "var(--emerald-subtle)" : isAutoLogout ? "var(--rose-subtle)" : "transparent",
                            }}
                          >
                            <td className="mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 700 }}>
                              #{session.id}
                            </td>
                            <td>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 700, color: "var(--text-main)" }}>{session.telecallerName || session.staffName}</span>
                                {session.staffRole && (
                                  <span className="badge b-purple" style={{ fontSize: "0.625rem", padding: "1px 5px", textTransform: "uppercase" }}>
                                    {session.staffRole}
                                  </span>
                                )}
                                {session.branchName && (
                                  <span className="badge b-teal" style={{ fontSize: "0.625rem", padding: "1px 5px" }}>
                                    🏛️ {session.branchName}
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                                <span className="mono" style={{ fontWeight: 700, color: "var(--primary)" }}>{session.empId}</span> · {session.telecallerEmail || session.staffEmail}
                              </div>
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: "var(--emerald)", fontWeight: 700 }}>
                              {session.loginTimeIst}
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: session.logoutTimeIst === "—" ? "var(--primary)" : "var(--text-muted)", fontWeight: session.logoutTimeIst === "—" ? 700 : 400 }}>
                              {session.logoutTimeIst}
                            </td>
                            <td>
                              <span
                                className={`badge ${isInProgress ? "b-blue" : isAutoLogout ? "b-red" : isManual ? "b-gray" : "b-yellow"
                                  }`}
                              >
                                {session.logoutReason}
                              </span>
                            </td>
                            <td style={{ fontWeight: 700, color: "var(--primary)" }}>
                              {session.activeDurationMinutes} mins
                            </td>
                            <td style={{ color: "#B45309" }}>
                              {session.idleDurationMinutes} mins
                            </td>
                            <td style={{ fontWeight: 800, color: "var(--text-main)" }}>
                              {session.totalSessionMinutes} mins
                            </td>
                            <td>
                              <div style={{ fontSize: "0.75rem", color: "var(--text-main)" }}>{session.deviceInfo}</div>
                              <div className="mono" style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>{session.ipAddress}</div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Activity Audit Trail Table */}
          {activeTab === "activity" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "var(--text-main)" }}>
                  Staff Calling &amp; Action History ({dateKey})
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  Total Actions: <strong>{filteredActivityLogs.length}</strong>
                </div>
              </div>

              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Log #</th>
                      <th>Staff Member</th>
                      <th>Action Name</th>
                      <th>Customer / Lead #</th>
                      <th>Action Details</th>
                      <th>Time (IST)</th>
                      <th>Device IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActivityLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
                          No activity records found on {dateKey}.
                        </td>
                      </tr>
                    ) : (
                      filteredActivityLogs.map((l) => {
                        const isLogin = l.actionType.includes("LOGIN");
                        const isAutoLogout = l.actionType === "AUTO_LOGOUT_INACTIVITY";
                        const isManualLogout = l.actionType.includes("LOGOUT");

                        return (
                          <tr
                            key={l.id}
                            style={{
                              background: isAutoLogout ? "var(--rose-subtle)" : "transparent",
                            }}
                          >
                            <td className="mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 700 }}>
                              {l.logCode}
                            </td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontWeight: 800, color: "var(--text-main)", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                  👤 {l.telecallerName}
                                </span>
                                <span className="mono" style={{ fontSize: "0.6875rem", color: "var(--primary)", fontWeight: 700 }}>
                                  {l.empId}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span
                                className={`badge ${isLogin ? "b-green" : isAutoLogout ? "b-red" : isManualLogout ? "b-gray" : "b-purple"
                                  }`}
                              >
                                {l.actionType}
                              </span>
                            </td>
                            <td className="mono" style={{ fontWeight: 700, color: l.leadNumber !== "—" ? "var(--emerald)" : "var(--text-muted)" }}>
                              {l.leadNumber}
                            </td>
                            <td style={{ fontSize: "0.8125rem", color: "var(--text-main)" }}>
                              {l.description}
                            </td>
                            <td className="mono" style={{ fontSize: "0.75rem", color: "var(--text-main)" }}>
                              {l.actionTimeIst}
                            </td>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                              {l.ipAddress}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default TelecallerAttendancePage;
