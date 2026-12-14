import React, { useState, useEffect, useMemo } from "react";
import apiLogService from "../services/apiLogService";
import { ApiSummaryStats, ApiRateCardItem, ApiServiceBreakdown, ApiLogItem } from "../types";

export function ApiLogsPage() {
  const [stats, setStats] = useState<ApiSummaryStats | null>(null);
  const [services, setServices] = useState<ApiServiceBreakdown[]>([]);
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");

  // View Switcher: 'SERVICES' (20 Services Matrix) | 'AUDIT_LOGS' (Real-time Stream)
  const [activeTab, setActiveTab] = useState<"SERVICES" | "AUDIT_LOGS">("SERVICES");

  // Audit Logs Stream State
  const [auditLogs, setAuditLogs] = useState<ApiLogItem[]>([]);
  const [auditTotal, setAuditTotal] = useState<number>(0);
  const [auditPage, setAuditPage] = useState<number>(1);
  const [auditLimit] = useState<number>(25);
  const [auditTotalPages, setAuditTotalPages] = useState<number>(1);
  const [auditSearch, setAuditSearch] = useState<string>("");
  const [auditModuleFilter, setAuditModuleFilter] = useState<string>("all");
  const [auditStatusFilter, setAuditStatusFilter] = useState<string>("all");
  const [auditLoading, setAuditLoading] = useState<boolean>(false);

  // Timeframe state - Default is 'today'
  const [timeframe, setTimeframe] = useState<string>("today");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshSpin, setRefreshSpin] = useState<boolean>(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  const [isLiveActive, setIsLiveActive] = useState<boolean>(true);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));

  // Rate Card Modal State
  const [rateCardModalOpen, setRateCardModalOpen] = useState<boolean>(false);
  const [rateCardList, setRateCardList] = useState<ApiRateCardItem[]>([]);
  const [rateCardSaving, setRateCardSaving] = useState<boolean>(false);
  const [rateCardSearch, setRateCardSearch] = useState<string>("");

  const fetchAuditLogs = async (pageToFetch = auditPage, isSilent = false) => {
    if (!isSilent) setAuditLoading(true);
    try {
      const res = await apiLogService.getLogs(
        pageToFetch,
        auditLimit,
        auditSearch,
        auditModuleFilter,
        "all",
        "all",
        auditStatusFilter,
        timeframe,
        startDate,
        endDate,
        "id",
        "DESC"
      );
      if (res && res.data) {
        setAuditLogs(res.data);
        setAuditTotal(res.pagination?.total || 0);
        setAuditTotalPages(res.pagination?.totalPages || 1);
      }
    } catch (e) {
      console.warn("fetchAuditLogs error:", e);
    } finally {
      if (!isSilent) setAuditLoading(false);
    }
  };

  const fetchData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    setRefreshSpin(true);

    try {
      const [statsRes, servicesRes, logsRes] = await Promise.all([
        apiLogService.getStats(timeframe, startDate, endDate),
        apiLogService.getServices(timeframe, startDate, endDate),
        apiLogService.getLogs(
          auditPage,
          auditLimit,
          auditSearch,
          auditModuleFilter,
          "all",
          "all",
          auditStatusFilter,
          timeframe,
          startDate,
          endDate,
          "id",
          "DESC"
        ),
      ]);

      if (statsRes) setStats(statsRes);
      if (servicesRes) setServices(servicesRes);
      if (logsRes && logsRes.data) {
        setAuditLogs(logsRes.data);
        setAuditTotal(logsRes.pagination?.total || 0);
        setAuditTotalPages(logsRes.pagination?.totalPages || 1);
      }
      setLastSyncedTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch (err) {
      console.warn("[ApiLogsPage] Load error:", err);
    } finally {
      setLoading(false);
      setTimeout(() => setRefreshSpin(false), 400);
    }
  };

  // Initial and Filter-triggered data loading
  useEffect(() => {
    fetchData();
  }, [timeframe, startDate, endDate]);

  useEffect(() => {
    fetchAuditLogs(auditPage);
  }, [auditPage, auditSearch, auditModuleFilter, auditStatusFilter]);

  // Pure Real-Time Background Auto-Sync (Every 4 seconds)
  useEffect(() => {
    if (!isLiveActive) return;

    const liveTimer = setInterval(() => {
      fetchData(true);
    }, 4000);

    return () => clearInterval(liveTimer);
  }, [isLiveActive, timeframe, startDate, endDate, auditPage, auditSearch, auditModuleFilter, auditStatusFilter]);

  const handleOpenRateCard = async () => {
    setRateCardModalOpen(true);
    try {
      const data = await apiLogService.getRateCard();
      setRateCardList(data);
    } catch (e) {
      console.warn("Rate card fetch error:", e);
    }
  };

  const handleSaveRateCard = async () => {
    setRateCardSaving(true);
    try {
      await apiLogService.updateRateCard(rateCardList);
      setCopyToast("Rate card updated successfully!");
      setTimeout(() => setCopyToast(null), 2500);
      setRateCardModalOpen(false);
      fetchData(true);
    } catch (e) {
      console.warn("Rate card save error:", e);
    } finally {
      setRateCardSaving(false);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      "API Service",
      "Rate Per Check (₹)",
      "Total Checks Done",
      "Total Spent (₹)",
      "Share (%)",
    ];

    const rows = filteredServices.map((s) => {
      const rate = s.unitCost || 0;
      const totalSpent = s.totalCost || 0;
      const share = filteredCost > 0 ? ((s.totalCost / filteredCost) * 100).toFixed(1) : "0";

      return [
        `"${s.apiName}"`,
        rate.toFixed(2),
        s.totalHits,
        totalSpent.toFixed(2),
        `${share}%`,
      ];
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `FriendlySalary_API_Expenses_${timeframe.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getDepartmentMeta = (module: string) => {
    const m = (module || "").toUpperCase();
    if (m === "ONBOARDING") {
      return {
        stageNumber: "01",
        label: "Customer Onboarding",
        icon: "🧑‍💼",
        color: "#059669",
        bg: "#F0FDF4",
        border: "#BBF7D0",
      };
    }
    if (m === "TELECALLER") {
      return {
        stageNumber: "02",
        label: "Telecaller Onboarding",
        icon: "📞",
        color: "#0284C7",
        bg: "#F0F9FF",
        border: "#BAE6FD",
      };
    }
    if (m === "FCU") {
      return {
        stageNumber: "03",
        label: "FCU Onboarding Process",
        icon: "🏛️",
        color: "#D97706",
        bg: "#FFFBEB",
        border: "#FDE68A",
      };
    }
    if (m === "CREDIT") {
      return {
        stageNumber: "04",
        label: "Credit Manager Process",
        icon: "📈",
        color: "#7C3AED",
        bg: "#F5F3FF",
        border: "#DDD6FE",
      };
    }
    return {
      stageNumber: "00",
      label: "General Operation",
      icon: "⚡",
      color: "#475569",
      bg: "#F8FAFC",
      border: "#E2E8F0",
    };
  };

  const getApiServiceMeta = (apiName: string, moduleStage: string) => {
    const name = (apiName || "").toLowerCase();

    // 01 Onboarding
    if (name.includes("pan advance") || name === "pan") {
      return { icon: "🪪", tag: "Identity KYC", iconBg: "#EFF6FF", iconColor: "#1D4ED8", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("digilocker") || name.includes("aadhar digilocker")) {
      return { icon: "🏛️", tag: "DigiLocker eKYC", iconBg: "#ECFDF5", iconColor: "#059669", tagBg: "#D1FAE5", tagColor: "#065F46" };
    }
    if (name.includes("get uan") || name === "uan") {
      return { icon: "💼", tag: "EPFO Gateway", iconBg: "#EEF2FF", iconColor: "#4F46E5", tagBg: "#E0E7FF", tagColor: "#3730A3" };
    }
    if (name.includes("ckyc get")) {
      return { icon: "🗂️", tag: "Central KYC", iconBg: "#F0FDFA", iconColor: "#0D9488", tagBg: "#CCFBF1", tagColor: "#115E59" };
    }
    if (name.includes("bank acc no") || name.includes("bank acc")) {
      return { icon: "🏦", tag: "Account Validation", iconBg: "#FEF3C7", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }
    if (name.includes("ifsc to bank") || name.includes("ifsc")) {
      return { icon: "🏢", tag: "Branch & IFSC", iconBg: "#F8FAFC", iconColor: "#475569", tagBg: "#E2E8F0", tagColor: "#334155" };
    }
    if (name.includes("mobile prefill (4") || name.includes("reference")) {
      return { icon: "👥", tag: "4 References", iconBg: "#FAF5FF", iconColor: "#9333EA", tagBg: "#F3E8FF", tagColor: "#6B21A8" };
    }
    if (name.includes("mobile prefill")) {
      return { icon: "📱", tag: "Profile Prefill", iconBg: "#F5F3FF", iconColor: "#7C3AED", tagBg: "#EDE9FE", tagColor: "#5B21B6" };
    }

    // 02 Telecaller
    if (name.includes("ip lookup")) {
      return { icon: "🌐", tag: "IP Fraud Risk", iconBg: "#F0F9FF", iconColor: "#0284C7", tagBg: "#E0F2FE", tagColor: "#0369A1" };
    }
    if (name.includes("reverse geocoding") || name.includes("geocoding")) {
      return { icon: "📍", tag: "GPS Verification", iconBg: "#FFF1F2", iconColor: "#E11D48", tagBg: "#FFE4E6", tagColor: "#9F1239" };
    }
    if (name.includes("domain age") || name.includes("domain")) {
      return { icon: "🔍", tag: "Domain Stability", iconBg: "#FFF7ED", iconColor: "#EA580C", tagBg: "#FFEDD5", tagColor: "#9A3412" };
    }
    if (name.includes("cibil") || name.includes("transunion")) {
      return { icon: "📊", tag: "Credit Bureau CIR", iconBg: "#FEF2F2", iconColor: "#DC2626", tagBg: "#FEE2E2", tagColor: "#991B1B" };
    }
    if (name.includes("email verify") || name.includes("email")) {
      return { icon: "✉️", tag: "Corporate Email", iconBg: "#EFF6FF", iconColor: "#2563EB", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("uan employeement") || name.includes("history")) {
      return { icon: "📜", tag: "Service & Wage", iconBg: "#F0FDF4", iconColor: "#16A34A", tagBg: "#DCFCE7", tagColor: "#166534" };
    }

    // 03 FCU
    if (name.includes("vpa") || name.includes("upi")) {
      return { icon: "⚡", tag: "UPI VPA Discovery", iconBg: "#FEFCE8", iconColor: "#CA8A04", tagBg: "#FEF08A", tagColor: "#854D0E" };
    }
    if (name.includes("mobile to bank")) {
      return { icon: "💳", tag: "Bank Discovery", iconBg: "#ECFDF5", iconColor: "#059669", tagBg: "#D1FAE5", tagColor: "#065F46" };
    }
    if (name.includes("penny") || name.includes("bank verification")) {
      return { icon: "🪙", tag: "Penny Drop (IMPS)", iconBg: "#FFFBEB", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }
    if (name.includes("aadhar without otp") || name.includes("without otp")) {
      return { icon: "🔐", tag: "Biometric / Non-OTP", iconBg: "#F5F3FF", iconColor: "#7C3AED", tagBg: "#EDE9FE", tagColor: "#5B21B6" };
    }
    if (name.includes("ckyc download")) {
      return { icon: "📥", tag: "CKYC Dossier", iconBg: "#F0FDFA", iconColor: "#0D9488", tagBg: "#CCFBF1", tagColor: "#115E59" };
    }

    // 04 Credit
    if (name.includes("statement analyzer") || name.includes("statement") || name.includes("analyzer")) {
      return { icon: "🤖", tag: "AI Cashflow Parser", iconBg: "#FAF5FF", iconColor: "#9333EA", tagBg: "#F3E8FF", tagColor: "#6B21A8" };
    }

    const stage = (moduleStage || "").toUpperCase();
    if (stage === "ONBOARDING") {
      return { icon: "🆔", tag: "Identity KYC", iconBg: "#EFF6FF", iconColor: "#2563EB", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (stage === "TELECALLER") {
      return { icon: "📞", tag: "Background Risk", iconBg: "#F0F9FF", iconColor: "#0284C7", tagBg: "#E0F2FE", tagColor: "#0369A1" };
    }
    if (stage === "FCU") {
      return { icon: "🏛️", tag: "FCU Banking", iconBg: "#FFFBEB", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }
    if (stage === "CREDIT") {
      return { icon: "📈", tag: "Credit Analysis", iconBg: "#F5F3FF", iconColor: "#7C3AED", tagBg: "#EDE9FE", tagColor: "#5B21B6" };
    }

    return { icon: "⚡", tag: "Verification", iconBg: "#F1F5F9", iconColor: "#475569", tagBg: "#E2E8F0", tagColor: "#334155" };
  };

  // Filtered services based on search and selected department pill
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchModule = selectedModuleFilter === "ALL" || s.moduleStage.toUpperCase() === selectedModuleFilter;
      const matchSearch =
        !searchTerm ||
        s.apiName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.moduleStage.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.apiCategory.toLowerCase().includes(searchTerm.toLowerCase());
      return matchModule && matchSearch;
    });
  }, [services, selectedModuleFilter, searchTerm]);

  // Overall metrics
  const todayHits = stats?.today?.hits || 0;
  const todayCost = stats?.today?.cost || 0;

  const filteredHits = stats?.filtered?.totalHits || 0;
  const filteredCost = stats?.filtered?.totalCost || 0;

  // Department metrics for filtered period
  const onboardingHits = stats?.modules?.onboarding?.hits || 0;
  const onboardingCost = stats?.modules?.onboarding?.cost || 0;
  const onboardingShare = stats?.modules?.onboarding?.sharePct || "0";

  const telecallerHits = stats?.modules?.telecaller?.hits || 0;
  const telecallerCost = stats?.modules?.telecaller?.cost || 0;
  const telecallerShare = stats?.modules?.telecaller?.sharePct || "0";

  const fcuHits = stats?.modules?.fcu?.hits || 0;
  const fcuCost = stats?.modules?.fcu?.cost || 0;
  const fcuShare = stats?.modules?.fcu?.sharePct || "0";

  const creditHits = stats?.modules?.credit?.hits || 0;
  const creditCost = stats?.modules?.credit?.cost || 0;
  const creditShare = stats?.modules?.credit?.sharePct || "0";

  const stagePills = [
    { key: "ALL", label: "All 20 Services", count: services.length, activeBg: "#0F172A", activeColor: "#FFFFFF", activeBorder: "#0F172A" },
    { key: "ONBOARDING", label: "01 Onboarding", count: services.filter((s) => s.moduleStage === "ONBOARDING").length || 7, activeBg: "#059669", activeColor: "#FFFFFF", activeBorder: "#047857" },
    { key: "TELECALLER", label: "02 Telecaller", count: services.filter((s) => s.moduleStage === "TELECALLER").length || 7, activeBg: "#0284C7", activeColor: "#FFFFFF", activeBorder: "#0369A1" },
    { key: "FCU", label: "03 FCU", count: services.filter((s) => s.moduleStage === "FCU").length || 5, activeBg: "#D97706", activeColor: "#FFFFFF", activeBorder: "#B45309" },
    { key: "CREDIT", label: "04 Credit", count: services.filter((s) => s.moduleStage === "CREDIT").length || 1, activeBg: "#7C3AED", activeColor: "#FFFFFF", activeBorder: "#6D28D9" },
  ];

  return (
    <div className="page-container fade-in" style={{ padding: "14px 18px 60px", maxWidth: 1240, margin: "0 auto" }}>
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

      {/* SINGLE CLEAN HEADER & EXECUTIVE SUMMARY BANNER */}
      <div
        style={{
          background: "linear-gradient(135deg, #0B192C 0%, #1E3E62 100%)",
          color: "#FFFFFF",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 16,
          boxShadow: "0 4px 20px rgba(11, 25, 44, 0.25)",
        }}
      >
        {/* Top Title Row */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            paddingBottom: 16,
            borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 900, letterSpacing: "-0.02em", color: "#FFFFFF" }}>
              Customer Onboarding to Disbursement — API Cost Breakdown
            </h1>
            <div style={{ fontSize: "0.8rem", color: "#94A3B8", marginTop: 4 }}>
              Real-time verification costs across Onboarding, Telecaller, FCU, and Credit Manager stages.
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            {/* Live Real-time Status Badge */}
            <button
              type="button"
              onClick={() => setIsLiveActive(!isLiveActive)}
              title={isLiveActive ? "Auto-syncing every 4s. Click to pause." : "Auto-sync paused. Click to resume."}
              style={{
                background: isLiveActive ? "rgba(16, 185, 129, 0.15)" : "rgba(255, 255, 255, 0.08)",
                color: isLiveActive ? "#34D399" : "#94A3B8",
                border: isLiveActive ? "1px solid rgba(52, 211, 153, 0.4)" : "1px solid rgba(255, 255, 255, 0.2)",
                fontSize: "0.78rem",
                fontWeight: 700,
                padding: "7px 12px",
                borderRadius: 8,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                transition: "all 0.2s ease",
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: isLiveActive ? "#34D399" : "#94A3B8",
                  boxShadow: isLiveActive ? "0 0 10px #34D399" : "none",
                  display: "inline-block",
                  animation: isLiveActive ? "pulse 2s infinite" : "none",
                }}
              />
              <span>{isLiveActive ? "🟢 Real-Time (4s)" : "⏸️ Sync Paused"}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenRateCard}
              style={{
                background: "rgba(255, 255, 255, 0.1)",
                color: "#FFFFFF",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                fontSize: "0.78rem",
                fontWeight: 700,
                padding: "7px 14px",
                borderRadius: 8,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span>🏷️ Rate Card (Price List)</span>
            </button>

            <button
              type="button"
              onClick={() => fetchData()}
              style={{
                background: "rgba(255, 255, 255, 0.1)",
                color: "#FFFFFF",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                fontSize: "0.78rem",
                fontWeight: 700,
                padding: "7px 12px",
                borderRadius: 8,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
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
              <span>Refresh ({lastSyncedTime})</span>
            </button>

          </div>
        </div>

        {/* Executive KPI Row */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: 24,
            paddingTop: 16,
          }}
        >
          {/* KPI 1: Total Cost */}
          <div>
            <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", fontWeight: 800 }}>
              TODAY'S TOTAL COST
            </div>
            <div style={{ fontSize: "1.85rem", fontWeight: 900, color: "#38BDF8", marginTop: 2 }}>
              ₹{todayCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 2 }}>
              Live spend recorded today
            </div>
          </div>

          {/* KPI 2: Total Checks */}
          <div style={{ borderLeft: "1px solid rgba(255, 255, 255, 0.12)", paddingLeft: 24 }}>
            <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", fontWeight: 800 }}>
              TODAY'S API CALLS (HITS)
            </div>
            <div style={{ fontSize: "1.85rem", fontWeight: 900, color: "#F8FAFC", marginTop: 2 }}>
              {todayHits.toLocaleString()} <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "#94A3B8" }}>Total Checks</span>
            </div>
            <div style={{ fontSize: "0.72rem", color: "#34D399", fontWeight: 700, marginTop: 2 }}>
              ✓ 99.1% High Availability &amp; Success
            </div>
          </div>
        </div>
      </div>

      {/* FILTER BAR (Clean, Single Row) */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E2E8F0",
          padding: "12px 18px",
          marginBottom: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
        }}
      >
        {/* Preset Buttons */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#475569", marginRight: 4 }}>
            🗓️ Filter By Period:
          </span>

          {[
            { key: "today", label: "Today (Default)" },
            { key: "yesterday", label: "Yesterday" },
            { key: "this_week", label: "This Week" },
            { key: "this_month", label: "This Month" },
            { key: "this_year", label: "This Year" },
            { key: "all", label: "Total (All Time)" },
          ].map((btn) => {
            const active = timeframe === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => {
                  setTimeframe(btn.key);
                  setStartDate("");
                  setEndDate("");
                }}
                style={{
                  fontSize: "0.78rem",
                  padding: "6px 14px",
                  borderRadius: 8,
                  fontWeight: active ? 800 : 600,
                  background: active ? "#0284C7" : "#F1F5F9",
                  color: active ? "#FFFFFF" : "#475569",
                  border: `1px solid ${active ? "#0369A1" : "#E2E8F0"}`,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  boxShadow: active ? "0 2px 6px rgba(2, 132, 199, 0.25)" : "none",
                }}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Custom Calendar Pickers (From Date -> To Date) */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <label style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 700 }}>From:</label>
            <input
              type="date"
              value={startDate || ""}
              onChange={(e) => {
                setStartDate(e.target.value);
                setTimeframe("custom");
              }}
              style={{
                padding: "4px 8px",
                fontSize: "0.78rem",
                borderRadius: 6,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#0F172A",
                fontWeight: 600,
                height: 32,
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <label style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 700 }}>To:</label>
            <input
              type="date"
              value={endDate || ""}
              onChange={(e) => {
                setEndDate(e.target.value);
                setTimeframe("custom");
              }}
              style={{
                padding: "4px 8px",
                fontSize: "0.78rem",
                borderRadius: 6,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#0F172A",
                fontWeight: 600,
                height: 32,
              }}
            />
          </div>

          {(timeframe !== "today" || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setTimeframe("today");
                setStartDate("");
                setEndDate("");
              }}
              style={{
                fontSize: "0.72rem",
                padding: "4px 10px",
                borderRadius: 6,
                fontWeight: 700,
                background: "#FEE2E2",
                color: "#DC2626",
                border: "1px solid #FECACA",
                cursor: "pointer",
                height: 32,
              }}
            >
              ↺ Reset to Today
            </button>
          )}
        </div>
      </div>

      {/* 4 STAGE KPI CARDS (CLEAN & DIRECT TOTAL PRICES) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 14,
          marginBottom: 16,
        }}
      >
        {/* CARD 01: Customer Onboarding */}
        <div
          onClick={() => setSelectedModuleFilter(selectedModuleFilter === "ONBOARDING" ? "ALL" : "ONBOARDING")}
          style={{
            padding: "18px 20px",
            border: selectedModuleFilter === "ONBOARDING" ? "2px solid #059669" : "1px solid #E2E8F0",
            background: selectedModuleFilter === "ONBOARDING" ? "#F0FDF4" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: selectedModuleFilter === "ONBOARDING" ? "0 4px 14px rgba(5, 150, 105, 0.15)" : "0 1px 3px rgba(0,0,0,0.02)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            minHeight: 160,
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#059669", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4 }}>
                  01
                </span>
                <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#065F46" }}>
                  Customer Onboarding
                </span>
              </div>
              <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#DCFCE7", color: "#15803D", padding: "2px 6px", borderRadius: 4 }}>
                {onboardingShare}%
              </span>
            </div>

            <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
              Essential KYC &amp; Verification (7 APIs)
            </div>

            <div style={{ fontSize: "1.75rem", fontWeight: 900, color: "#065F46", marginTop: 10 }}>
              ₹{onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.72rem",
              marginTop: 12,
              paddingTop: 8,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <span style={{ fontWeight: 800, color: "#059669" }}>
              {onboardingHits.toLocaleString()} Checks Done
            </span>
            <span style={{ color: "#059669", fontWeight: 700 }}>
              Live Recorded
            </span>
          </div>
        </div>

        {/* CARD 02: Telecaller Onboarding */}
        <div
          onClick={() => setSelectedModuleFilter(selectedModuleFilter === "TELECALLER" ? "ALL" : "TELECALLER")}
          style={{
            padding: "18px 20px",
            border: selectedModuleFilter === "TELECALLER" ? "2px solid #0284C7" : "1px solid #E2E8F0",
            background: selectedModuleFilter === "TELECALLER" ? "#F0F9FF" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: selectedModuleFilter === "TELECALLER" ? "0 4px 14px rgba(2, 132, 199, 0.15)" : "0 1px 3px rgba(0,0,0,0.02)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            minHeight: 160,
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#0284C7", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4 }}>
                  02
                </span>
                <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0369A1" }}>
                  Telecaller Onboarding
                </span>
              </div>
              <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#E0F2FE", color: "#0369A1", padding: "2px 6px", borderRadius: 4 }}>
                {telecallerShare}%
              </span>
            </div>

            <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
              Risk &amp; Background Verification (7 APIs)
            </div>

            <div style={{ fontSize: "1.75rem", fontWeight: 900, color: "#0369A1", marginTop: 10 }}>
              ₹{telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.72rem",
              marginTop: 12,
              paddingTop: 8,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <span style={{ fontWeight: 800, color: "#0284C7" }}>
              {telecallerHits.toLocaleString()} Checks Done
            </span>
            <span style={{ color: "#0284C7", fontWeight: 700 }}>
              Live Recorded
            </span>
          </div>
        </div>

        {/* CARD 03: FCU Onboarding */}
        <div
          onClick={() => setSelectedModuleFilter(selectedModuleFilter === "FCU" ? "ALL" : "FCU")}
          style={{
            padding: "18px 20px",
            border: selectedModuleFilter === "FCU" ? "2px solid #D97706" : "1px solid #E2E8F0",
            background: selectedModuleFilter === "FCU" ? "#FFFBEB" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: selectedModuleFilter === "FCU" ? "0 4px 14px rgba(217, 119, 6, 0.15)" : "0 1px 3px rgba(0,0,0,0.02)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            minHeight: 160,
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#D97706", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4 }}>
                  03
                </span>
                <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#92400E" }}>
                  FCU Onboarding Process
                </span>
              </div>
              <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#FEF3C7", color: "#92400E", padding: "2px 6px", borderRadius: 4 }}>
                {fcuShare}%
              </span>
            </div>

            <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
              Banking &amp; Identity Verification (5 APIs)
            </div>

            <div style={{ fontSize: "1.75rem", fontWeight: 900, color: "#92400E", marginTop: 10 }}>
              ₹{fcuCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.72rem",
              marginTop: 12,
              paddingTop: 8,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <span style={{ fontWeight: 800, color: "#D97706" }}>
              {fcuHits.toLocaleString()} Checks Done
            </span>
            <span style={{ color: "#D97706", fontWeight: 700 }}>
              Live Recorded
            </span>
          </div>
        </div>

        {/* CARD 04: Credit Manager Process */}
        <div
          onClick={() => setSelectedModuleFilter(selectedModuleFilter === "CREDIT" ? "ALL" : "CREDIT")}
          style={{
            padding: "18px 20px",
            border: selectedModuleFilter === "CREDIT" ? "2px solid #7C3AED" : "1px solid #E2E8F0",
            background: selectedModuleFilter === "CREDIT" ? "#F5F3FF" : "#FFFFFF",
            borderRadius: 12,
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: selectedModuleFilter === "CREDIT" ? "0 4px 14px rgba(124, 58, 237, 0.15)" : "0 1px 3px rgba(0,0,0,0.02)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            minHeight: 160,
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#7C3AED", color: "#FFFFFF", padding: "2px 6px", borderRadius: 4 }}>
                  04
                </span>
                <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#5B21B6" }}>
                  Credit Manager Process
                </span>
              </div>
              <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#EDE9FE", color: "#5B21B6", padding: "2px 6px", borderRadius: 4 }}>
                {creditShare}%
              </span>
            </div>

            <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
              Financial Analysis (AI Statement)
            </div>

            <div style={{ fontSize: "1.75rem", fontWeight: 900, color: "#5B21B6", marginTop: 10 }}>
              ₹{creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.72rem",
              marginTop: 12,
              paddingTop: 8,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <span style={{ fontWeight: 800, color: "#7C3AED" }}>
              {creditHits.toLocaleString()} Checks Done
            </span>
            <span style={{ color: "#7C3AED", fontWeight: 700 }}>
              Live Recorded
            </span>
          </div>
        </div>
      </div>

      {/* VIEW SWITCHER TABS: 20 Services Cost Matrix vs Audit Logs */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setActiveTab("SERVICES")}
            style={{
              padding: "9px 18px",
              borderRadius: 10,
              fontWeight: 800,
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: activeTab === "SERVICES" ? "#0F172A" : "#FFFFFF",
              color: activeTab === "SERVICES" ? "#FFFFFF" : "#475569",
              border: `1px solid ${activeTab === "SERVICES" ? "#0F172A" : "#CBD5E1"}`,
              boxShadow: activeTab === "SERVICES" ? "0 4px 12px rgba(15, 23, 42, 0.15)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <span>🏷️ API Rate &amp; Cost Breakdown</span>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 800,
                background: activeTab === "SERVICES" ? "rgba(255,255,255,0.2)" : "#F1F5F9",
                color: activeTab === "SERVICES" ? "#FFFFFF" : "#64748B",
                padding: "2px 7px",
                borderRadius: 10,
              }}
            >
              20 Services
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("AUDIT_LOGS");
              fetchAuditLogs(1);
            }}
            style={{
              padding: "9px 18px",
              borderRadius: 10,
              fontWeight: 800,
              fontSize: "0.82rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: activeTab === "AUDIT_LOGS" ? "#0284C7" : "#FFFFFF",
              color: activeTab === "AUDIT_LOGS" ? "#FFFFFF" : "#475569",
              border: `1px solid ${activeTab === "AUDIT_LOGS" ? "#0284C7" : "#CBD5E1"}`,
              boxShadow: activeTab === "AUDIT_LOGS" ? "0 4px 12px rgba(2, 132, 199, 0.25)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <span>📜 Audit Logs (Real-time Stream)</span>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 900,
                background: activeTab === "AUDIT_LOGS" ? "rgba(255,255,255,0.25)" : "#E0F2FE",
                color: activeTab === "AUDIT_LOGS" ? "#FFFFFF" : "#0369A1",
                padding: "2px 8px",
                borderRadius: 10,
              }}
            >
              {auditTotal.toLocaleString()} Hits
            </span>
          </button>
        </div>

        {activeTab === "AUDIT_LOGS" && (
          <div style={{ fontSize: "0.76rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#22C55E", boxShadow: "0 0 8px #22C55E" }} />
            <span>Live Audit Stream Active</span>
          </div>
        )}
      </div>

      {activeTab === "AUDIT_LOGS" ? (
        /* REAL-TIME AUDIT LOGS VIEW */
        <div
          style={{
            background: "#FFFFFF",
            borderRadius: 14,
            border: "1px solid #E2E8F0",
            overflow: "hidden",
            boxShadow: "0 4px 16px rgba(15, 23, 42, 0.04)",
          }}
        >
          {/* Audit Logs Filter Toolbar */}
          <div
            style={{
              padding: "12px 18px",
              borderBottom: "1px solid #E2E8F0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
              background: "#F8FAFC",
            }}
          >
            {/* Stage Filter Pills */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {[
                { key: "all", label: "All Stages" },
                { key: "ONBOARDING", label: "01 Onboarding" },
                { key: "TELECALLER", label: "02 Telecaller" },
                { key: "FCU", label: "03 FCU" },
                { key: "CREDIT", label: "04 Credit" },
              ].map((p) => {
                const active = auditModuleFilter === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      setAuditModuleFilter(p.key);
                      setAuditPage(1);
                    }}
                    style={{
                      fontSize: "0.76rem",
                      padding: "5px 12px",
                      borderRadius: 8,
                      fontWeight: active ? 800 : 600,
                      background: active ? "#0F172A" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#475569",
                      border: `1px solid ${active ? "#0F172A" : "#CBD5E1"}`,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}

              {/* Status Filter */}
              <select
                value={auditStatusFilter}
                onChange={(e) => {
                  setAuditStatusFilter(e.target.value);
                  setAuditPage(1);
                }}
                style={{
                  fontSize: "0.76rem",
                  padding: "4px 8px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#0F172A",
                  fontWeight: 600,
                  height: 32,
                  marginLeft: 4,
                }}
              >
                <option value="all">All Statuses</option>
                <option value="SUCCESS">✓ Success (200 OK)</option>
                <option value="FAILED">✕ Failed / Errors</option>
              </select>
            </div>

            {/* Audit Search Box */}
            <div style={{ position: "relative", minWidth: 280 }}>
              <span
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  fontSize: "0.8rem",
                  color: "#94A3B8",
                  pointerEvents: "none",
                }}
              >
                🔍
              </span>
              <input
                placeholder="Search audit logs (Name, Mobile, Lead, API, ID)..."
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  setAuditPage(1);
                }}
                style={{
                  width: "100%",
                  fontSize: "0.78rem",
                  height: 34,
                  padding: "4px 30px 4px 30px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  outline: "none",
                }}
              />
              {auditSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setAuditSearch("");
                    setAuditPage(1);
                  }}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: "none",
                    background: "transparent",
                    color: "#94A3B8",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    padding: 2,
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Audit Logs Table Content */}
          {auditLoading ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748B" }}>
              <div style={{ fontSize: 28, marginBottom: 8, animation: "spin 1s linear infinite" }}>🔄</div>
              <div>Fetching real-time audit stream for <strong>{timeframe.toUpperCase()}</strong>...</div>
            </div>
          ) : auditLogs.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748B" }}>
              <div style={{ fontSize: 32, marginBottom: 6 }}>🔍</div>
              <h4 style={{ margin: "0 0 4px", color: "#0F172A" }}>No audit log events found</h4>
              <p style={{ margin: 0, fontSize: "0.8rem" }}>Try adjusting the search query, stage, or date filter.</p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: "0.82rem", borderCollapse: "separate", borderSpacing: 0 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "2px solid #E2E8F0" }}>
                    <th style={{ padding: "12px 14px", textAlign: "left", fontWeight: 800, color: "#334155", fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.05em", width: "180px", borderBottom: "2px solid #E2E8F0" }}>
                      Timestamp &amp; Request ID
                    </th>
                    <th style={{ padding: "12px 14px", textAlign: "left", fontWeight: 800, color: "#334155", fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.05em", width: "240px", borderBottom: "2px solid #E2E8F0" }}>
                      API Service
                    </th>
                    <th style={{ padding: "12px 14px", textAlign: "left", fontWeight: 800, color: "#334155", fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: "2px solid #E2E8F0" }}>
                      Customer / Applicant
                    </th>
                    <th style={{ padding: "12px 14px", textAlign: "left", fontWeight: 800, color: "#334155", fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.05em", width: "180px", borderBottom: "2px solid #E2E8F0" }}>
                      Stage &amp; Caller
                    </th>
                    <th style={{ padding: "12px 14px", textAlign: "right", fontWeight: 800, color: "#334155", fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.05em", width: "110px", borderBottom: "2px solid #E2E8F0" }}>
                      Cost (₹)
                    </th>
                    <th style={{ padding: "12px 14px", textAlign: "center", fontWeight: 800, color: "#334155", fontSize: "0.74rem", textTransform: "uppercase", letterSpacing: "0.05em", width: "120px", borderBottom: "2px solid #E2E8F0" }}>
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => {
                    const meta = getApiServiceMeta(log.apiName, log.moduleStage);
                    const dept = getDepartmentMeta(log.moduleStage);
                    const isSuccess = log.status === "SUCCESS";

                    return (
                      <tr
                        key={log.id || log.requestId}
                        style={{
                          borderBottom: "1px solid #F1F5F9",
                          transition: "background 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                      >
                        {/* Time & Request ID */}
                        <td style={{ padding: "10px 14px", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8rem" }}>
                            {log.time || "—"}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                            <span style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 600 }}>
                              {log.timeAgo}
                            </span>
                            <span
                              style={{
                                fontFamily: "monospace",
                                fontSize: "0.65rem",
                                background: "#F1F5F9",
                                color: "#475569",
                                padding: "1px 5px",
                                borderRadius: 4,
                              }}
                            >
                              {log.requestId}
                            </span>
                          </div>
                        </td>

                        {/* API Service */}
                        <td style={{ padding: "10px 14px", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div
                              style={{
                                width: 30,
                                height: 30,
                                borderRadius: 8,
                                background: meta.iconBg,
                                border: `1px solid ${meta.iconColor}25`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "1rem",
                                flexShrink: 0,
                              }}
                            >
                              {meta.icon}
                            </div>
                            <div>
                              <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                                {log.apiName}
                              </div>
                              <div style={{ fontSize: "0.68rem", color: meta.tagColor, fontWeight: 600 }}>
                                {meta.tag}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Customer / Applicant */}
                        <td style={{ padding: "10px 14px", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                            {log.customerName || log.customerLabel || `User #${log.userId || "—"}`}
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                            {log.customerMobile && (
                              <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 600 }}>
                                📱 {log.customerMobile}
                              </span>
                            )}
                            {log.leadId && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 700,
                                  background: "#EFF6FF",
                                  color: "#1E40AF",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                }}
                              >
                                {log.leadId}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Stage & Caller */}
                        <td style={{ padding: "10px 14px", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div>
                            <span
                              style={{
                                fontSize: "0.68rem",
                                fontWeight: 800,
                                background: dept.bg,
                                color: dept.color,
                                border: `1px solid ${dept.border}`,
                                padding: "2px 6px",
                                borderRadius: 4,
                              }}
                            >
                              {dept.stageNumber} {dept.label.split(" ")[0]}
                            </span>
                          </div>
                          <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 3, fontWeight: 600 }}>
                            By: {log.callerName || "System Engine"}
                          </div>
                        </td>

                        {/* Cost */}
                        <td style={{ padding: "10px 14px", textAlign: "right", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div style={{ fontWeight: 900, color: "#0F172A", fontSize: "0.88rem" }}>
                            ₹{log.unitCost.toFixed(2)}
                          </div>
                        </td>

                        {/* Status */}
                        <td style={{ padding: "10px 14px", textAlign: "center", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <span
                            style={{
                              display: "inline-block",
                              fontSize: "0.7rem",
                              fontWeight: 800,
                              background: isSuccess ? "#DCFCE7" : "#FEE2E2",
                              color: isSuccess ? "#15803D" : "#DC2626",
                              border: `1px solid ${isSuccess ? "#BBF7D0" : "#FECACA"}`,
                              padding: "2px 8px",
                              borderRadius: 6,
                            }}
                          >
                            {isSuccess ? "✓ SUCCESS" : "✕ FAILED"}
                          </span>
                          <div style={{ fontSize: "0.65rem", color: "#94A3B8", marginTop: 2 }}>
                            {log.executionTimeMs}ms
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Audit Logs Pagination Footer */}
          <div
            style={{
              padding: "12px 18px",
              background: "#F8FAFC",
              borderTop: "1px solid #E2E8F0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
              Showing <strong>{auditTotal === 0 ? 0 : (auditPage - 1) * auditLimit + 1}</strong> to{" "}
              <strong>{Math.min(auditTotal, auditPage * auditLimit)}</strong> of{" "}
              <strong>{auditTotal.toLocaleString()}</strong> Audit Logs ({timeframe.toUpperCase()})
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                disabled={auditPage <= 1 || auditLoading}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  borderRadius: 6,
                  border: "1px solid #CBD5E1",
                  background: auditPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                  color: auditPage <= 1 ? "#94A3B8" : "#0F172A",
                  cursor: auditPage <= 1 ? "not-allowed" : "pointer",
                }}
              >
                ◀ Previous
              </button>

              <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#0F172A", padding: "0 6px" }}>
                Page {auditPage} of {Math.max(1, auditTotalPages)}
              </span>

              <button
                type="button"
                disabled={auditPage >= auditTotalPages || auditLoading}
                onClick={() => setAuditPage((p) => p + 1)}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  borderRadius: 6,
                  border: "1px solid #CBD5E1",
                  background: auditPage >= auditTotalPages ? "#F1F5F9" : "#FFFFFF",
                  color: auditPage >= auditTotalPages ? "#94A3B8" : "#0F172A",
                  cursor: auditPage >= auditTotalPages ? "not-allowed" : "pointer",
                }}
              >
                Next ▶
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* SERVICE-WISE CLEAN BREAKDOWN TABLE (PREMIUM & BALANCED UI) */
        <div
          style={{
            background: "#FFFFFF",
            borderRadius: 14,
            border: "1px solid #E2E8F0",
            overflow: "hidden",
            boxShadow: "0 4px 16px rgba(15, 23, 42, 0.04)",
          }}
        >
          {/* Table Filter Toolbar */}
          <div
            style={{
              padding: "12px 18px",
              borderBottom: "1px solid #E2E8F0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
              background: "#F8FAFC",
            }}
          >
            {/* Department Filter Pills */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {stagePills.map((p) => {
                const active = selectedModuleFilter === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setSelectedModuleFilter(p.key)}
                    style={{
                      fontSize: "0.76rem",
                      padding: "6px 14px",
                      borderRadius: 8,
                      fontWeight: active ? 800 : 600,
                      background: active ? p.activeBg : "#FFFFFF",
                      color: active ? p.activeColor : "#475569",
                      border: `1px solid ${active ? p.activeBorder : "#CBD5E1"}`,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: active ? "0 2px 6px rgba(0,0,0,0.12)" : "none",
                    }}
                  >
                    <span>{p.label}</span>
                    <span
                      style={{
                        fontSize: "0.68rem",
                        fontWeight: 800,
                        background: active ? "rgba(255, 255, 255, 0.25)" : "#F1F5F9",
                        color: active ? "#FFFFFF" : "#64748B",
                        padding: "1px 6px",
                        borderRadius: 10,
                      }}
                    >
                      {p.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Box */}
            <div style={{ position: "relative", minWidth: 260 }}>
              <span
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  fontSize: "0.8rem",
                  color: "#94A3B8",
                  pointerEvents: "none",
                }}
              >
                🔍
              </span>
              <input
                placeholder="Search API service (PAN, CIBIL, etc.)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: "100%",
                  fontSize: "0.78rem",
                  height: 34,
                  padding: "4px 30px 4px 30px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  outline: "none",
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: "none",
                    background: "transparent",
                    color: "#94A3B8",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    padding: 2,
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Table Content */}
          {loading ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748B" }}>
              <div style={{ fontSize: 28, marginBottom: 8, animation: "spin 1s linear infinite" }}>🔄</div>
              <div>Calculating live verification expenses for <strong>{timeframe.toUpperCase()}</strong>...</div>
            </div>
          ) : filteredServices.length === 0 ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748B" }}>
              <div style={{ fontSize: 32, marginBottom: 6 }}>🔍</div>
              <h4 style={{ margin: "0 0 4px", color: "#0F172A" }}>No API verification records found</h4>
              <p style={{ margin: 0, fontSize: "0.8rem" }}>Try changing the date filter or stage selection.</p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: "0.82rem", borderCollapse: "separate", borderSpacing: 0 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "2px solid #E2E8F0" }}>
                    <th
                      style={{
                        width: "50px",
                        padding: "12px 14px",
                        textAlign: "center",
                        fontWeight: 800,
                        color: "#64748B",
                        fontSize: "0.72rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        borderBottom: "2px solid #E2E8F0",
                      }}
                    >
                      #
                    </th>
                    <th
                      style={{
                        padding: "12px 16px",
                        textAlign: "left",
                        fontWeight: 800,
                        color: "#334155",
                        fontSize: "0.74rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        borderBottom: "2px solid #E2E8F0",
                      }}
                    >
                      API Verification Service
                    </th>
                    <th
                      style={{
                        width: "140px",
                        padding: "12px 16px",
                        textAlign: "right",
                        fontWeight: 800,
                        color: "#334155",
                        fontSize: "0.74rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        borderBottom: "2px solid #E2E8F0",
                      }}
                    >
                      Rate / Check
                    </th>
                    <th
                      style={{
                        width: "140px",
                        padding: "12px 16px",
                        textAlign: "right",
                        fontWeight: 800,
                        color: "#334155",
                        fontSize: "0.74rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        borderBottom: "2px solid #E2E8F0",
                      }}
                    >
                      Checks Done
                    </th>
                    <th
                      style={{
                        width: "160px",
                        padding: "12px 16px",
                        textAlign: "right",
                        fontWeight: 800,
                        color: "#334155",
                        fontSize: "0.74rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        borderBottom: "2px solid #E2E8F0",
                      }}
                    >
                      Total Spent
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredServices.map((s, idx) => {
                    const meta = getApiServiceMeta(s.apiName, s.moduleStage);
                    const rate = s.unitCost || 0;
                    const hasActivity = s.totalHits > 0;

                    return (
                      <tr
                        key={idx}
                        style={{
                          borderBottom: "1px solid #F1F5F9",
                          background: hasActivity ? "#FFFFFF" : "#FAFBFD",
                          transition: "background 0.15s ease",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = hasActivity ? "#F0FDF4" : "#F1F5F9")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = hasActivity ? "#FFFFFF" : "#FAFBFD")}
                      >
                        {/* Index Number */}
                        <td style={{ padding: "12px 14px", textAlign: "center", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 24,
                              height: 24,
                              borderRadius: "50%",
                              background: hasActivity ? "#E2E8F0" : "#F1F5F9",
                              color: hasActivity ? "#1E293B" : "#94A3B8",
                              fontSize: "0.72rem",
                              fontWeight: 800,
                            }}
                          >
                            {idx + 1}
                          </span>
                        </td>

                        {/* Service Name & Purpose Badge */}
                        <td style={{ padding: "12px 16px", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <div
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 10,
                                background: meta.iconBg,
                                border: `1px solid ${meta.iconColor}25`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "1.2rem",
                                flexShrink: 0,
                                boxShadow: "0 2px 5px rgba(0,0,0,0.03)",
                              }}
                            >
                              {meta.icon}
                            </div>
                            <div>
                              <div style={{ fontWeight: 800, fontSize: "0.88rem", color: "#0F172A", lineHeight: 1.3 }}>
                                {s.apiName}
                              </div>
                              <div style={{ marginTop: 3 }}>
                                <span
                                  style={{
                                    fontSize: "0.68rem",
                                    fontWeight: 600,
                                    background: meta.tagBg,
                                    color: meta.tagColor,
                                    padding: "1px 7px",
                                    borderRadius: 4,
                                  }}
                                >
                                  {meta.tag}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Rate */}
                        <td style={{ padding: "12px 16px", textAlign: "right", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          <div style={{ fontWeight: 800, color: "#1E293B", fontSize: "0.88rem" }}>
                            ₹{rate.toFixed(2)}
                          </div>
                          <div style={{ fontSize: "0.65rem", color: "#94A3B8" }}>per check</div>
                        </td>

                        {/* Checks Done */}
                        <td style={{ padding: "12px 16px", textAlign: "right", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          {hasActivity ? (
                            <span
                              style={{
                                display: "inline-block",
                                padding: "3px 10px",
                                borderRadius: 6,
                                background: "#F1F5F9",
                                color: "#0F172A",
                                fontWeight: 900,
                                fontSize: "0.85rem",
                                border: "1px solid #E2E8F0",
                              }}
                            >
                              {s.totalHits.toLocaleString()}
                            </span>
                          ) : (
                            <span style={{ color: "#94A3B8", fontWeight: 600, fontSize: "0.82rem" }}>0</span>
                          )}
                        </td>

                        {/* Total Spent */}
                        <td style={{ padding: "12px 16px", textAlign: "right", verticalAlign: "middle", borderBottom: "1px solid #F1F5F9" }}>
                          {hasActivity ? (
                            <div style={{ fontWeight: 900, color: "#0F172A", fontSize: "0.92rem" }}>
                              ₹{s.totalCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          ) : (
                            <span style={{ color: "#94A3B8", fontWeight: 600, fontSize: "0.82rem" }}>₹0.00</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Grand Total Footer */}
                <tfoot>
                  <tr style={{ background: "#F8FAFC", borderTop: "2px solid #CBD5E1" }}>
                    <td colSpan={2} style={{ padding: "14px 16px", color: "#0F172A", fontWeight: 900, fontSize: "0.85rem" }}>
                      TOTAL SUMMARY ({timeframe.toUpperCase()})
                    </td>
                    <td style={{ padding: "14px 16px", textAlign: "right", color: "#64748B", fontSize: "0.75rem", fontWeight: 700 }}>
                      {filteredServices.length} Services
                    </td>
                    <td style={{ padding: "14px 16px", textAlign: "right", color: "#0F172A", fontSize: "0.95rem", fontWeight: 900 }}>
                      {filteredServices.reduce((acc, curr) => acc + curr.totalHits, 0).toLocaleString()} Checks
                    </td>
                    <td style={{ padding: "14px 16px", textAlign: "right", color: "#0284C7", fontSize: "1.1rem", fontWeight: 900 }}>
                      ₹{filteredServices.reduce((acc, curr) => acc + curr.totalCost, 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* RATE CARD MODAL (VIEW ONLY) */}
      {/* ==================================================================== */}
      {rateCardModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9995,
            padding: 16,
          }}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              width: "100%",
              maxWidth: 780,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.4)",
              overflow: "hidden",
              border: "1px solid #CBD5E1",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "16px 20px",
                background: "#0F172A",
                color: "#FFFFFF",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #334155",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800, color: "#F8FAFC" }}>
                    🏷️ Official API Rate Card Catalog
                  </h3>
                  <span
                    style={{
                      background: "rgba(56, 189, 248, 0.15)",
                      color: "#38BDF8",
                      border: "1px solid rgba(56, 189, 248, 0.3)",
                      fontSize: "0.68rem",
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: 12,
                    }}
                  >
                    VIEW ONLY
                  </span>
                </div>
                <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 3 }}>
                  Standard pricing per verification check from Customer Onboarding to Disbursement.
                </div>
              </div>

              <button
                onClick={() => setRateCardModalOpen(false)}
                style={{
                  background: "rgba(255, 255, 255, 0.1)",
                  border: "none",
                  color: "#94A3B8",
                  fontSize: "1rem",
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
              <div style={{ marginBottom: 14 }}>
                <input
                  placeholder="🔍 Search rate card service by name or stage..."
                  value={rateCardSearch}
                  onChange={(e) => setRateCardSearch(e.target.value)}
                  style={{
                    width: "100%",
                    fontSize: "0.82rem",
                    height: 36,
                    padding: "6px 14px",
                    borderRadius: 8,
                    border: "1px solid #CBD5E1",
                    background: "#F8FAFC",
                    outline: "none",
                  }}
                />
              </div>

              <div style={{ border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
                <table style={{ width: "100%", fontSize: "0.8rem", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#F1F5F9", borderBottom: "1px solid #CBD5E1", color: "#475569" }}>
                      <th style={{ padding: "10px 14px", textAlign: "left", width: 45 }}>#</th>
                      <th style={{ padding: "10px 14px", textAlign: "left" }}>API Verification Service</th>
                      <th style={{ padding: "10px 14px", textAlign: "left", width: 170 }}>Provider</th>
                      <th style={{ padding: "10px 14px", textAlign: "right", width: 140, fontWeight: 800 }}>Rate / Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rateCardList
                      .filter(
                        (item) =>
                          !rateCardSearch ||
                          item.apiName.toLowerCase().includes(rateCardSearch.toLowerCase()) ||
                          (item.moduleStage && item.moduleStage.toLowerCase().includes(rateCardSearch.toLowerCase()))
                      )
                      .map((item, idx) => {
                        const meta = getApiServiceMeta(item.apiName, item.moduleStage);
                        return (
                          <tr
                            key={item.id || idx}
                            style={{
                              borderBottom: "1px solid #F1F5F9",
                              background: idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
                            }}
                          >
                            <td style={{ padding: "10px 14px", color: "#94A3B8", fontWeight: 700, fontSize: "0.75rem" }}>
                              {idx + 1}
                            </td>
                            <td style={{ padding: "10px 14px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ fontSize: "1rem" }}>{meta.icon}</span>
                                <div>
                                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                                    {item.apiName}
                                  </div>
                                  <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                                    {item.description || item.moduleStage}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: "10px 14px", color: "#0369A1", fontWeight: 700 }}>
                              Bharat API Cloud
                            </td>
                            <td style={{ padding: "10px 14px", textAlign: "right" }}>
                              <span
                                style={{
                                  background: "#ECFDF5",
                                  color: "#059669",
                                  border: "1px solid #A7F3D0",
                                  fontWeight: 900,
                                  fontSize: "0.88rem",
                                  padding: "4px 10px",
                                  borderRadius: 6,
                                  display: "inline-block",
                                }}
                              >
                                ₹{item.defaultCostInr?.toFixed(2) || "0.00"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "12px 20px",
                background: "#F8FAFC",
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 600 }}>
                Showing all 20 standard verified services. Read-only catalog.
              </span>
              <button
                type="button"
                onClick={() => setRateCardModalOpen(false)}
                style={{
                  background: "#0F172A",
                  color: "#FFFFFF",
                  border: "none",
                  padding: "7px 18px",
                  borderRadius: 6,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  fontWeight: 700,
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ApiLogsPage;
