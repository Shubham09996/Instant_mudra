import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import apiLogService from "../services/apiLogService";
import { ApiSummaryStats, ApiRateCardItem, ApiServiceBreakdown, ApiLogItem } from "../types";

interface PipelineServiceItem {
  id: number;
  iconKey: string;
  name: string;
  details?: string;
  baseCost: number;
  gstCost: number;
}

const pipelineOnboarding: PipelineServiceItem[] = [
  { id: 1, iconKey: "pan", name: "PAN Advance", baseCost: 2.0, gstCost: 2.36 },
  { id: 2, iconKey: "aadhaar", name: "Aadhaar DigiLocker", baseCost: 3.0, gstCost: 3.54 },
  { id: 3, iconKey: "uan", name: "Get UAN", baseCost: 2.79, gstCost: 3.29 },
  { id: 4, iconKey: "bank_acc", name: "Bank Account Number Verify", baseCost: 3.0, gstCost: 3.54 },
  { id: 5, iconKey: "ifsc", name: "IFSC to Bank", baseCost: 1.0, gstCost: 1.18 },
  { id: 6, iconKey: "mobile", name: "Mobile Number Intelligence", baseCost: 5.0, gstCost: 5.9 },
];

const pipelineTelecaller: PipelineServiceItem[] = [
  { id: 1, iconKey: "ip", name: "IP Lookup Advance", details: "—", baseCost: 2.0, gstCost: 2.36 },
  { id: 2, iconKey: "geocoding", name: "Reverse Geocoding", details: "—", baseCost: 2.0, gstCost: 2.36 },
  { id: 3, iconKey: "domain", name: "Domain Age Checker", details: "—", baseCost: 2.0, gstCost: 2.36 },
  { id: 4, iconKey: "crif", name: "Official CRIF CIBIL PDF + JSON", details: "—", baseCost: 25.0, gstCost: 29.5 },
  { id: 5, iconKey: "email", name: "Official Email Verify (without OTP)", details: "—", baseCost: 2.0, gstCost: 2.36 },
  { id: 6, iconKey: "uan_history", name: "UAN Employeement History", details: "—", baseCost: 3.8, gstCost: 4.48 },
  { id: 7, iconKey: "mobile_ref", name: "Mobile Number Intelligence (2 Reference Numbers Verify)", details: "1 Family + 1 Friend", baseCost: 10.0, gstCost: 11.8 },
];

const pipelineSanction: PipelineServiceItem[] = [
  { id: 1, iconKey: "upi", name: "Mobile to VPA id", baseCost: 2.8, gstCost: 3.3 },
  { id: 2, iconKey: "mobile_bank", name: "Mobile to Bank (Advance)", baseCost: 5.0, gstCost: 5.9 },
  { id: 3, iconKey: "penny", name: "Bank Verification (Penny)", baseCost: 3.0, gstCost: 3.54 },
  { id: 4, iconKey: "aadhaar_no_otp", name: "Aadhar without OTP", baseCost: 8.0, gstCost: 9.44 },
  { id: 5, iconKey: "sanction_check", name: "Sanction", baseCost: 2.65, gstCost: 3.13 },
];

const pipelineCredit: PipelineServiceItem[] = [
  { id: 1, iconKey: "statement_ai", name: "Statement Analyzer AI (Advance)", baseCost: 25.0, gstCost: 29.5 },
];

export function ApiLogsPage() {
  const navigate = useNavigate();

  // Maintenance Mode Control (Toggle here or via admin bypass button)
  const [isUnderMaintenance, setIsUnderMaintenance] = useState<boolean>(false);
  const [bypassMaintenance, setBypassMaintenance] = useState<boolean>(false);

  const [stats, setStats] = useState<ApiSummaryStats | null>(null);
  const [services, setServices] = useState<ApiServiceBreakdown[]>([]);
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");

  // View Switcher: 'PIPELINE' (Exact Blueprint Interface) | 'SERVICES' (41 Services Matrix) | 'AUDIT_LOGS' (Real-time Stream)
  const [activeTab, setActiveTab] = useState<"PIPELINE" | "SERVICES" | "AUDIT_LOGS">("PIPELINE");
  const [pricingMode, setPricingMode] = useState<"BASE" | "WITH_GST">("BASE");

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
  const [exporting, setExporting] = useState<boolean>(false);

  const [isLiveActive, setIsLiveActive] = useState<boolean>(true);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>(
    new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  );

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

  const fetchData = async (isSilent = false, forceFresh = false) => {
    if (!isSilent) setLoading(true);
    setRefreshSpin(true);

    try {
      const [statsRes, servicesRes, logsRes] = await Promise.all([
        apiLogService.getStats(timeframe, startDate, endDate, forceFresh),
        apiLogService.getServices(timeframe, startDate, endDate, forceFresh),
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
          "DESC",
          forceFresh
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

  // Initial and Filter-triggered data loading (Guarded during Maintenance)
  useEffect(() => {
    if (isUnderMaintenance && !bypassMaintenance) {
      setLoading(false);
      return;
    }
    setAuditPage(1);
    fetchData();
  }, [timeframe, startDate, endDate, isUnderMaintenance, bypassMaintenance]);

  useEffect(() => {
    if (isUnderMaintenance && !bypassMaintenance) return;
    fetchAuditLogs(auditPage);
  }, [auditPage, auditSearch, auditModuleFilter, auditStatusFilter, isUnderMaintenance, bypassMaintenance]);

  // Pure Real-Time Background Auto-Sync (Every 20 seconds - Guarded during Maintenance)
  useEffect(() => {
    if (isUnderMaintenance && !bypassMaintenance) return;
    if (!isLiveActive) return;

    const liveTimer = setInterval(() => {
      fetchData(true, true);
    }, 20000);

    return () => clearInterval(liveTimer);
  }, [isLiveActive, timeframe, startDate, endDate, auditPage, auditSearch, auditModuleFilter, auditStatusFilter, isUnderMaintenance, bypassMaintenance]);

  const handleOpenRateCard = async () => {
    setRateCardModalOpen(true);
    try {
      const data = await apiLogService.getRateCard();
      setRateCardList(data);
    } catch (e) {
      console.warn("Rate card fetch error:", e);
    }
  };

  const downloadCsvBlob = (csvString: string, filename: string) => {
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPipelineReport = () => {
    const nowIST = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const periodLabel = currentMeta.costLabel.replace(" TOTAL COST", "").trim();

    let csv = "\uFEFF"; // UTF-8 BOM
    csv += "========================================================================================\r\n";
    csv += "FRIENDLY SALARY - ONBOARDING API PIPELINE COST BREAKDOWN\r\n";
    csv += `Report Generated: ${nowIST} (IST)\r\n`;
    csv += `Active Filter Period: ${periodLabel} (${currentMeta.subtext})\r\n`;
    csv += `Pricing Mode: ${pricingMode === "BASE" ? "Base Catalog Rate" : "With 18% GST"}\r\n`;
    csv += `Catalog Cost per Verified Customer: Rs. ${pricingMode === "BASE" ? "110.04" : "129.84"}\r\n`;
    csv += `Period Total Live Spend Recorded: Rs. ${filteredCost.toFixed(2)} (${filteredHits.toLocaleString()} Total Checks)\r\n`;
    csv += "========================================================================================\r\n\r\n";

    // REJECTED ACCOUNTS SUMMARY SECTION
    csv += "[REJECTED ACCOUNTS / LEADS API SPEND (WASTED COST)]\r\n";
    csv += `Rejected Accounts: ${rejectedAccounts.accountsCount} Leads | Total Checks: ${rejectedAccounts.totalChecks} Checks\r\n`;
    csv += `Base Spent: Rs. ${rejectedAccounts.baseSpent.toFixed(2)} | GST (18%): Rs. ${rejectedAccounts.gstSpent.toFixed(2)} | Total Spent: Rs. ${rejectedAccounts.totalSpent.toFixed(2)} (Budget Share: ${rejectedAccounts.sharePct}%)\r\n`;
    csv += "========================================================================================\r\n\r\n";

    // 01 Onboarding
    let s1Checks = 0, s1Base = 0, s1Gst = 0, s1Cost = 0;
    csv += "[01. CUSTOMER ONBOARDING API - Essential KYC & Verification]\r\n";
    csv += "#,API Service,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\r\n";
    pipelineOnboarding.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s1Checks += m.checksDone;
      s1Base += m.baseSpent;
      s1Gst += m.gstSpent;
      s1Cost += m.totalSpent;
      csv += `${p.id},"${p.name}",${m.baseRate.toFixed(2)},${m.gstRate.toFixed(2)},${m.totalRate.toFixed(2)},${m.checksDone},${m.baseSpent.toFixed(2)},${m.gstSpent.toFixed(2)},${m.totalSpent.toFixed(2)}\r\n`;
    });
    csv += `TOTAL,"Total (Customer Onboarding API)",16.79,3.02,19.81,${s1Checks},${s1Base.toFixed(2)},${s1Gst.toFixed(2)},${s1Cost.toFixed(2)}\r\n\r\n`;

    // 02 Telecaller
    let s2Checks = 0, s2Base = 0, s2Gst = 0, s2Cost = 0;
    csv += "[02. TELECALLER ONBOARDING PROCESS - Risk & Background Verification]\r\n";
    csv += "#,API Service,Details,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\r\n";
    pipelineTelecaller.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s2Checks += m.checksDone;
      s2Base += m.baseSpent;
      s2Gst += m.gstSpent;
      s2Cost += m.totalSpent;
      csv += `${p.id},"${p.name}","${p.details || ""}",${m.baseRate.toFixed(2)},${m.gstRate.toFixed(2)},${m.totalRate.toFixed(2)},${m.checksDone},${m.baseSpent.toFixed(2)},${m.gstSpent.toFixed(2)},${m.totalSpent.toFixed(2)}\r\n`;
    });
    csv += `TOTAL,"Total (Telecaller Onboarding Process)","—",46.80,8.42,55.22,${s2Checks},${s2Base.toFixed(2)},${s2Gst.toFixed(2)},${s2Cost.toFixed(2)}\r\n\r\n`;

    // 03 Sanction
    let s3Checks = 0, s3Base = 0, s3Gst = 0, s3Cost = 0;
    csv += "[03. SANCTION - Banking & Identity Verification]\r\n";
    csv += "#,API Service,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\r\n";
    pipelineSanction.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s3Checks += m.checksDone;
      s3Base += m.baseSpent;
      s3Gst += m.gstSpent;
      s3Cost += m.totalSpent;
      csv += `${p.id},"${p.name}",${m.baseRate.toFixed(2)},${m.gstRate.toFixed(2)},${m.totalRate.toFixed(2)},${m.checksDone},${m.baseSpent.toFixed(2)},${m.gstSpent.toFixed(2)},${m.totalSpent.toFixed(2)}\r\n`;
    });
    csv += `TOTAL,"Total (Sanction)",21.45,3.86,25.31,${s3Checks},${s3Base.toFixed(2)},${s3Gst.toFixed(2)},${s3Cost.toFixed(2)}\r\n\r\n`;

    // 04 Credit
    let s4Checks = 0, s4Base = 0, s4Gst = 0, s4Cost = 0;
    csv += "[04. CREDIT MANAGER PROCESS - Financial Analysis]\r\n";
    csv += "#,API Service,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\r\n";
    pipelineCredit.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s4Checks += m.checksDone;
      s4Base += m.baseSpent;
      s4Gst += m.gstSpent;
      s4Cost += m.totalSpent;
      csv += `${p.id},"${p.name}",${m.baseRate.toFixed(2)},${m.gstRate.toFixed(2)},${m.totalRate.toFixed(2)},${m.checksDone},${m.baseSpent.toFixed(2)},${m.gstSpent.toFixed(2)},${m.totalSpent.toFixed(2)}\r\n`;
    });
    csv += `TOTAL,"Total (Credit Manager Process)",25.00,4.50,29.50,${s4Checks},${s4Base.toFixed(2)},${s4Gst.toFixed(2)},${s4Cost.toFixed(2)}\r\n\r\n`;

    // Grand Total
    csv += "========================================================================================\r\n";
    csv += "GRAND TOTAL SUMMARY\r\n";
    csv += "Total Unit Catalog Base Rate: Rs. 110.04\r\n";
    csv += "Total Unit Catalog with 18% GST: Rs. 129.84\r\n";
    csv += `Active Period Total Live Spend Recorded: Rs. ${filteredCost.toFixed(2)}\r\n`;
    csv += `Active Period Total Checks Processed: ${filteredHits.toLocaleString()}\r\n`;
    csv += "========================================================================================\r\n";

    downloadCsvBlob(csv, `FriendlySalary_Onboarding_API_Cost_Breakdown_${timeframe}_${new Date().toISOString().slice(0, 10)}.csv`);
    setCopyToast("Exported Onboarding API Cost Breakdown with live checks!");
    setTimeout(() => setCopyToast(null), 3000);
  };

  const handleExportServicesMatrix = () => {
    const nowIST = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const periodLabel = currentMeta.costLabel.replace(" TOTAL COST", "").trim();

    let csv = "\uFEFF"; // UTF-8 BOM
    csv += "========================================================================================\r\n";
    csv += "FRIENDLY SALARY - API RATE CARD & SERVICES USAGE REPORT\r\n";
    csv += `Report Generated: ${nowIST} (IST)\r\n`;
    csv += `Timeframe: ${periodLabel} (${currentMeta.subtext})\r\n`;
    csv += `Selected Stage Filter: ${selectedModuleFilter}\r\n`;
    csv += `Total Filtered Spend (with 18% GST): Rs. ${filteredCost.toFixed(2)}\r\n`;
    csv += `Total Filtered Checks Done: ${filteredHits.toLocaleString()}\r\n`;
    csv += `High Availability / Success Rate: ${stats?.filtered?.successRate ?? 99.1}%\r\n`;
    csv += "========================================================================================\r\n\r\n";

    const headers = [
      "#",
      "Stage / Pipeline",
      "API Verification Service",
      "Category",
      "Base Rate (Rs.)",
      "GST 18% (Rs.)",
      "Rate with GST (Rs.)",
      "Total Checks Done",
      "Successful Checks",
      "Failed Checks",
      "Success Rate (%)",
      "Avg Latency (ms)",
      "Total Base Spend (Rs.)",
      "Total GST (Rs.)",
      "Total Spend with GST (Rs.)",
      "Spend Share (%)",
    ];
    csv += headers.map((h) => `"${h}"`).join(",") + "\r\n";

    let grandBase = 0;
    let grandGst = 0;
    let grandTotal = 0;
    let grandHits = 0;
    let grandSuccess = 0;
    let grandFailed = 0;

    filteredServices.forEach((s, idx) => {
      const stageName =
        s.moduleStage === "ONBOARDING"
          ? "01 Customer Onboarding"
          : s.moduleStage === "TELECALLER"
          ? "02 Telecaller Onboarding"
          : s.moduleStage === "SANCTION" || s.moduleStage === "FCU"
          ? "03 Sanction Process"
          : "04 Credit Manager Process";

      const baseRate = s.baseCost || s.unitCost / 1.18;
      const gstRate = (s.unitCost || 0) - baseRate;
      const rateWithGst = s.unitCost || 0;
      const share = filteredCost > 0 ? ((s.totalCost / filteredCost) * 100).toFixed(1) : "0";

      grandBase += s.totalBaseCost || 0;
      grandGst += s.totalGstCost || 0;
      grandTotal += s.totalCost || 0;
      grandHits += s.totalHits || 0;
      grandSuccess += s.successHits || 0;
      grandFailed += s.failedHits || 0;

      const row = [
        idx + 1,
        `"${stageName}"`,
        `"${s.apiName.replace(/"/g, '""')}"`,
        `"${(s.apiCategory || "KYC_VERIFICATION").replace(/"/g, '""')}"`,
        baseRate.toFixed(2),
        gstRate.toFixed(2),
        rateWithGst.toFixed(2),
        s.totalHits,
        s.successHits,
        s.failedHits,
        `"${s.successRate}%"`,
        s.avgLatencyMs,
        (s.totalBaseCost || 0).toFixed(2),
        (s.totalGstCost || 0).toFixed(2),
        (s.totalCost || 0).toFixed(2),
        `"${share}%"`,
      ];
      csv += row.join(",") + "\r\n";
    });

    const grandSuccessRate = grandHits > 0 ? ((grandSuccess / grandHits) * 100).toFixed(1) : "100.0";
    csv += "\r\n";
    const totalsRow = [
      `"TOTAL"`,
      `"ALL STAGES"`,
      `"${filteredServices.length} Services Total"`,
      `""`,
      `""`,
      `""`,
      `""`,
      grandHits,
      grandSuccess,
      grandFailed,
      `"${grandSuccessRate}%"`,
      `""`,
      grandBase.toFixed(2),
      grandGst.toFixed(2),
      grandTotal.toFixed(2),
      `"100.0%"`,
    ];
    csv += totalsRow.join(",") + "\r\n";

    downloadCsvBlob(
      csv,
      `FriendlySalary_API_Services_${timeframe.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    setCopyToast(`Exported ${filteredServices.length} services matrix!`);
    setTimeout(() => setCopyToast(null), 3000);
  };

  const handleExportAuditLogs = async () => {
    setExporting(true);
    try {
      const allLogs = await apiLogService.getAllLogsForExport(
        timeframe,
        startDate,
        endDate,
        auditModuleFilter,
        "all",
        auditStatusFilter,
        auditSearch
      );

      const nowIST = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
      const periodLabel = currentMeta.costLabel.replace(" TOTAL COST", "").trim();

      let csv = "\uFEFF"; // UTF-8 BOM
      csv += "========================================================================================\r\n";
      csv += "FRIENDLY SALARY - REAL-TIME API AUDIT LOGS LEDGER\r\n";
      csv += `Report Generated: ${nowIST} (IST)\r\n`;
      csv += `Timeframe: ${periodLabel} (${currentMeta.subtext})\r\n`;
      csv += `Stage Filter: ${auditModuleFilter.toUpperCase()}\r\n`;
      csv += `Status Filter: ${auditStatusFilter.toUpperCase()}\r\n`;
      csv += `Total Filtered Records Exported: ${allLogs.length.toLocaleString()}\r\n`;
      csv += "========================================================================================\r\n\r\n";

      const headers = [
        "Log ID",
        "Request ID",
        "Client Ref No",
        "Timestamp (IST)",
        "Stage / Department",
        "API Service Name",
        "Category",
        "HTTP Method",
        "Endpoint URL",
        "Status Code",
        "Status",
        "Latency (ms)",
        "Base Cost (Rs.)",
        "GST 18% (Rs.)",
        "Total Cost with GST (Rs.)",
        "Client IP",
        "Caller / System",
        "Error / Notes",
      ];
      csv += headers.map((h) => `"${h}"`).join(",") + "\r\n";

      let totalCostSum = 0;
      let totalSuccessSum = 0;

      for (const log of allLogs) {
        totalCostSum += log.unitCost || 0;
        if (log.status === "SUCCESS") totalSuccessSum++;

        const stageName =
          log.moduleStage === "ONBOARDING"
            ? "01 Customer Onboarding"
            : log.moduleStage === "TELECALLER"
            ? "02 Telecaller Onboarding"
            : log.moduleStage === "SANCTION" || log.moduleStage === "FCU"
            ? "03 Sanction Process"
            : "04 Credit Manager Process";

        const row = [
          log.dbId || log.id,
          `"${(log.requestId || "").replace(/"/g, '""')}"`,
          `"${(log.leadId || log.customerLabel || "").replace(/"/g, '""')}"`,
          `"${(log.time || "").replace(/"/g, '""')}"`,
          `"${stageName}"`,
          `"${(log.apiName || "").replace(/"/g, '""')}"`,
          `"${(log.apiCategory || "").replace(/"/g, '""')}"`,
          `"${log.httpMethod || "POST"}"`,
          `"${(log.endpointUrl || "").replace(/"/g, '""')}"`,
          log.responseStatusCode || 200,
          `"${log.status}"`,
          log.executionTimeMs || 0,
          (log.baseCost || 0).toFixed(2),
          (log.gstCost || 0).toFixed(2),
          (log.unitCost || 0).toFixed(2),
          `"${log.callerIp || ""}"`,
          `"${(log.callerName || "").replace(/"/g, '""')}"`,
          `"${(log.errorMessage || "").replace(/"/g, '""')}"`,
        ];
        csv += row.join(",") + "\r\n";
      }

      const totalBaseSum = totalCostSum / 1.18;
      const totalGstSum = totalCostSum - totalBaseSum;
      csv += "\r\n";
      const totalRow = [
        `"TOTAL"`,
        `"${allLogs.length} Records"`,
        `""`,
        `""`,
        `""`,
        `""`,
        `""`,
        `""`,
        `""`,
        `""`,
        `"${totalSuccessSum} Success, ${allLogs.length - totalSuccessSum} Errors"`,
        `""`,
        totalBaseSum.toFixed(2),
        totalGstSum.toFixed(2),
        totalCostSum.toFixed(2),
        `""`,
        `""`,
        `""`,
      ];
      csv += totalRow.join(",") + "\r\n";

      downloadCsvBlob(
        csv,
        `FriendlySalary_API_Audit_Logs_${timeframe.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`
      );
      setCopyToast(`Exported ${allLogs.length.toLocaleString()} log records!`);
      setTimeout(() => setCopyToast(null), 3000);
    } catch (err) {
      console.error("Export audit logs error:", err);
      alert("Failed to export audit logs. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const handleExportReport = async () => {
    if (activeTab === "AUDIT_LOGS") {
      await handleExportAuditLogs();
    } else if (activeTab === "PIPELINE") {
      handleExportPipelineReport();
    } else {
      handleExportServicesMatrix();
    }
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
    if (m === "FCU" || m === "SANCTION") {
      return {
        stageNumber: "03",
        label: "Sanction",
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
      return { icon: "🪪", tag: "Identity KYC", iconBg: "#EFF6FF", iconColor: "#2563EB", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("digilocker") || name.includes("aadhaar") || name.includes("aadhar digilocker")) {
      return { icon: "🏛️", tag: "DigiLocker eKYC", iconBg: "#ECFDF5", iconColor: "#059669", tagBg: "#D1FAE5", tagColor: "#065F46" };
    }
    if (name.includes("get uan") || name === "uan") {
      return { icon: "💼", tag: "EPFO Gateway", iconBg: "#F0F9FF", iconColor: "#0284C7", tagBg: "#E0F2FE", tagColor: "#0369A1" };
    }
    if (name.includes("bank acc no") || name.includes("bank account") || name.includes("bank acc")) {
      return { icon: "🏦", tag: "Account Validation", iconBg: "#FEF3C7", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }
    if (name.includes("ifsc to bank") || name.includes("ifsc")) {
      return { icon: "🏢", tag: "Branch & IFSC", iconBg: "#F8FAFC", iconColor: "#475569", tagBg: "#E2E8F0", tagColor: "#334155" };
    }
    if (name.includes("mobile number intelligence (2") || name.includes("reference")) {
      return { icon: "👥", tag: "2 References (1 Family + 1 Friend)", iconBg: "#F5F3FF", iconColor: "#9333EA", tagBg: "#F3E8FF", tagColor: "#6B21A8" };
    }
    if (name.includes("mobile number intelligence") || name.includes("mobile prefill") || name.includes("mobile intelligence")) {
      return { icon: "📱", tag: "Profile Intelligence", iconBg: "#F5F3FF", iconColor: "#7C3AED", tagBg: "#EDE9FE", tagColor: "#6D28D9" };
    }

    // 02 Telecaller
    if (name.includes("ip lookup")) {
      return { icon: "🌐", tag: "IP Fraud Risk", iconBg: "#F1F5F9", iconColor: "#0F172A", tagBg: "#E2E8F0", tagColor: "#334155" };
    }
    if (name.includes("reverse geocoding") || name.includes("geocoding")) {
      return { icon: "📍", tag: "GPS Verification", iconBg: "#EFF6FF", iconColor: "#0284C7", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("domain age") || name.includes("domain")) {
      return { icon: "🔍", tag: "Domain Stability", iconBg: "#EFF6FF", iconColor: "#0284C7", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("crif") || name.includes("cibil") || name.includes("transunion")) {
      return { icon: "📊", tag: "Credit Bureau CRIF", iconBg: "#EFF6FF", iconColor: "#0284C7", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("email verify") || name.includes("email")) {
      return { icon: "✉️", tag: "Corporate Email", iconBg: "#EFF6FF", iconColor: "#0284C7", tagBg: "#DBEAFE", tagColor: "#1E40AF" };
    }
    if (name.includes("uan employeement") || name.includes("history")) {
      return { icon: "📜", tag: "Service & Wage", iconBg: "#F0FDF4", iconColor: "#16A34A", tagBg: "#DCFCE7", tagColor: "#166534" };
    }

    // 03 Sanction
    if (name.includes("vpa") || name.includes("upi")) {
      return { icon: "⚡", tag: "UPI VPA Discovery", iconBg: "#FEFCE8", iconColor: "#CA8A04", tagBg: "#FEF08A", tagColor: "#854D0E" };
    }
    if (name.includes("mobile to bank")) {
      return { icon: "💳", tag: "Bank Discovery", iconBg: "#F0F9FF", iconColor: "#0284C7", tagBg: "#E0F2FE", tagColor: "#0369A1" };
    }
    if (name.includes("penny") || name.includes("bank verification")) {
      return { icon: "🪙", tag: "Penny Drop (IMPS)", iconBg: "#FFFBEB", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }
    if (name.includes("aadhar without otp") || name.includes("without otp")) {
      return { icon: "🔐", tag: "Biometric / Non-OTP", iconBg: "#FFF7ED", iconColor: "#EA580C", tagBg: "#FFEDD5", tagColor: "#C2410C" };
    }
    if (name.includes("sanction")) {
      return { icon: "📋", tag: "Sanction Verification", iconBg: "#FEF3C7", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }

    // 04 Credit
    if (name.includes("statement analyzer") || name.includes("statement") || name.includes("analyzer")) {
      return { icon: "🤖", tag: "AI Cashflow Parser", iconBg: "#F5F3FF", iconColor: "#7C3AED", tagBg: "#EDE9FE", tagColor: "#6D28D9" };
    }

    const stage = (moduleStage || "").toUpperCase();
    if (stage === "ONBOARDING") {
      return { icon: "🆔", tag: "Identity KYC", iconBg: "#F0FDF4", iconColor: "#059669", tagBg: "#DCFCE7", tagColor: "#15803D" };
    }
    if (stage === "TELECALLER") {
      return { icon: "📞", tag: "Background Risk", iconBg: "#F0F9FF", iconColor: "#0284C7", tagBg: "#E0F2FE", tagColor: "#0369A1" };
    }
    if (stage === "FCU" || stage === "SANCTION") {
      return { icon: "🏛️", tag: "Sanction Banking", iconBg: "#FFFBEB", iconColor: "#D97706", tagBg: "#FDE68A", tagColor: "#92400E" };
    }
    if (stage === "CREDIT") {
      return { icon: "📈", tag: "Credit Analysis", iconBg: "#F5F3FF", iconColor: "#7C3AED", tagBg: "#EDE9FE", tagColor: "#6D28D9" };
    }

    return { icon: "⚡", tag: "Verification", iconBg: "#F1F5F9", iconColor: "#475569", tagBg: "#E2E8F0", tagColor: "#334155" };
  };

  // Filtered services based on search and selected department pill, sorted by Total Cost descending (Cost ke hisab se)
  const filteredServices = useMemo(() => {
    const list = services.filter((s) => {
      const sStage = s.moduleStage.toUpperCase();
      const matchModule =
        selectedModuleFilter === "ALL" ||
        sStage === selectedModuleFilter ||
        (selectedModuleFilter === "SANCTION" && sStage === "FCU") ||
        (selectedModuleFilter === "FCU" && sStage === "SANCTION");
      const matchSearch =
        !searchTerm ||
        s.apiName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.moduleStage.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.apiCategory.toLowerCase().includes(searchTerm.toLowerCase());
      return matchModule && matchSearch;
    });
    return [...list].sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0) || (b.totalHits || 0) - (a.totalHits || 0));
  }, [services, selectedModuleFilter, searchTerm]);

  // Live checks and spent cost for any pipeline blueprint item based on active filter
  const getPipelineLiveMetrics = (item: PipelineServiceItem) => {
    const cleanItemName = item.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const match = services.find((s) => {
      const sClean = s.apiName.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (sClean === cleanItemName) return true;
      if (item.iconKey === "pan" && (sClean.includes("pan") || sClean.includes("pandetails"))) return true;
      if (item.iconKey === "aadhaar" && (sClean.includes("digilocker") || sClean.includes("aadhaar"))) return true;
      if (item.iconKey === "uan" && (sClean.includes("uan") || sClean.includes("mobiletouan"))) return true;
      if (item.iconKey === "bank_acc" && (sClean.includes("account") || sClean.includes("bankaccount"))) return true;
      if (item.iconKey === "ifsc" && sClean.includes("ifsc")) return true;
      if (item.iconKey === "mobile" && sClean.includes("mobileintelligence")) return true;
      if (item.iconKey === "ip" && (sClean.includes("iplookup") || sClean.includes("requesterip") || sClean.includes("check"))) return true;
      if (item.iconKey === "geocoding" && sClean.includes("geocoding")) return true;
      if (item.iconKey === "domain" && sClean.includes("domain")) return true;
      if (item.iconKey === "crif" && (sClean.includes("crif") || sClean.includes("cibil"))) return true;
      if (item.iconKey === "email" && sClean.includes("email")) return true;
      if (item.iconKey === "uan_history" && (sClean.includes("employment") || sClean.includes("history"))) return true;
      if (item.iconKey === "mobile_ref" && sClean.includes("mobileintelligence")) return true;
      if (item.iconKey === "upi" && (sClean.includes("upi") || sClean.includes("vpa"))) return true;
      if (item.iconKey === "mobile_bank" && sClean.includes("mobiletobank")) return true;
      if (item.iconKey === "penny" && sClean.includes("penny")) return true;
      if (item.iconKey === "aadhaar_no_otp" && sClean.includes("withoutotp")) return true;
      if (item.iconKey === "sanction_check" && sClean.includes("sanction")) return true;
      if (item.iconKey === "statement_ai" && (sClean.includes("statement") || sClean.includes("analyzer"))) return true;
      return false;
    });

    const checksDone = match?.totalHits || 0;
    const baseRate = item.baseCost;
    const gstRate = parseFloat((item.gstCost - item.baseCost).toFixed(2));
    const totalRate = item.gstCost;

    const baseSpent = (match?.totalBaseCost && match.totalBaseCost > 0) ? match.totalBaseCost : parseFloat((checksDone * baseRate).toFixed(2));
    const totalSpent = (match?.totalCost && match.totalCost > 0) ? match.totalCost : parseFloat((checksDone * totalRate).toFixed(2));
    const gstSpent = Math.max(0, parseFloat((totalSpent - baseSpent).toFixed(2)));
    const liveCost = pricingMode === "BASE" ? baseSpent : totalSpent;

    return {
      checksDone,
      baseRate,
      gstRate,
      totalRate,
      baseSpent,
      gstSpent,
      totalSpent,
      liveCost,
      successRate: match?.successRate ?? 100,
    };
  };

  // Overall metrics
  const todayHits = stats?.today?.hits || 0;
  const todayBaseCost = stats?.today?.baseCost || 0;
  const todayCost = stats?.today?.cost || 0;
  const todayGstCost = stats?.today?.gstCost || Math.max(0, todayCost - todayBaseCost);

  const filteredHits = stats?.filtered?.totalHits || 0;
  const filteredBaseCost = stats?.filtered?.totalBaseCost || 0;
  const filteredCost = stats?.filtered?.totalCost || 0;
  const filteredGstCost = stats?.filtered?.totalGst || Math.max(0, filteredCost - filteredBaseCost);

  // Department metrics for filtered period
  const onboardingHits = stats?.modules?.onboarding?.hits || 0;
  const onboardingBase = stats?.modules?.onboarding?.baseCost || 0;
  const onboardingCost = stats?.modules?.onboarding?.cost || 0;
  const onboardingGst = stats?.modules?.onboarding?.gstCost || Math.max(0, onboardingCost - onboardingBase);
  const onboardingShare = stats?.modules?.onboarding?.sharePct || "0";

  const telecallerHits = stats?.modules?.telecaller?.hits || 0;
  const telecallerBase = stats?.modules?.telecaller?.baseCost || 0;
  const telecallerCost = stats?.modules?.telecaller?.cost || 0;
  const telecallerGst = stats?.modules?.telecaller?.gstCost || Math.max(0, telecallerCost - telecallerBase);
  const telecallerShare = stats?.modules?.telecaller?.sharePct || "0";

  const sanctionHits = stats?.modules?.sanction?.hits ?? stats?.modules?.fcu?.hits ?? 0;
  const sanctionBase = stats?.modules?.sanction?.baseCost ?? stats?.modules?.fcu?.baseCost ?? 0;
  const sanctionCost = stats?.modules?.sanction?.cost ?? stats?.modules?.fcu?.cost ?? 0;
  const sanctionGst = stats?.modules?.sanction?.gstCost ?? stats?.modules?.fcu?.gstCost ?? Math.max(0, sanctionCost - sanctionBase);
  const sanctionShare = stats?.modules?.sanction?.sharePct ?? stats?.modules?.fcu?.sharePct ?? "0";

  const creditHits = stats?.modules?.credit?.hits || 0;
  const creditBase = stats?.modules?.credit?.baseCost || 0;
  const creditCost = stats?.modules?.credit?.cost || 0;
  const creditGst = stats?.modules?.credit?.gstCost || Math.max(0, creditCost - creditBase);
  const creditShare = stats?.modules?.credit?.sharePct || "0";

  const rejectedAccounts = stats?.rejectedAccounts || {
    accountsCount: 0,
    totalChecks: 0,
    baseSpent: 0,
    gstSpent: 0,
    totalSpent: 0,
    sharePct: 0,
  };

  const getTimeframeMeta = () => {
    switch (timeframe) {
      case "today":
        return {
          costLabel: "TODAY'S TOTAL COST",
          hitsLabel: "TODAY'S API CALLS (HITS)",
          subtext: "Live spend recorded today",
        };
      case "yesterday":
        return {
          costLabel: "YESTERDAY'S TOTAL COST",
          hitsLabel: "YESTERDAY'S API CALLS (HITS)",
          subtext: "Spend recorded yesterday",
        };
      case "this_week":
        return {
          costLabel: "THIS WEEK'S TOTAL COST",
          hitsLabel: "THIS WEEK'S API CALLS (HITS)",
          subtext: "Spend recorded this week",
        };
      case "this_month":
        return {
          costLabel: "THIS MONTH'S TOTAL COST",
          hitsLabel: "THIS MONTH'S API CALLS (HITS)",
          subtext: "Spend recorded this month",
        };
      case "this_year":
        return {
          costLabel: "THIS YEAR'S TOTAL COST",
          hitsLabel: "THIS YEAR'S API CALLS (HITS)",
          subtext: "Spend recorded this year",
        };
      case "all":
        return {
          costLabel: "ALL TIME TOTAL COST",
          hitsLabel: "ALL TIME API CALLS (HITS)",
          subtext: "Across all services (All Time)",
        };
      default:
        return {
          costLabel: "FILTERED PERIOD TOTAL COST",
          hitsLabel: "FILTERED PERIOD API CALLS",
          subtext: startDate && endDate ? `From ${startDate} to ${endDate}` : "Custom date filter spend",
        };
    }
  };

  const currentMeta = getTimeframeMeta();

  const stagePills = [
    { key: "ALL", label: `All ${services.length} Services`, count: services.length, activeBg: "#0F172A", activeColor: "#FFFFFF", activeBorder: "#0F172A" },
    { key: "ONBOARDING", label: "01 Onboarding", count: services.filter((s) => s.moduleStage === "ONBOARDING").length, activeBg: "#059669", activeColor: "#FFFFFF", activeBorder: "#047857" },
    { key: "TELECALLER", label: "02 Telecaller", count: services.filter((s) => s.moduleStage === "TELECALLER").length, activeBg: "#0284C7", activeColor: "#FFFFFF", activeBorder: "#0369A1" },
    { key: "SANCTION", label: "03 Sanction", count: services.filter((s) => s.moduleStage === "SANCTION" || s.moduleStage === "FCU").length, activeBg: "#D97706", activeColor: "#FFFFFF", activeBorder: "#B45309" },
    { key: "CREDIT", label: "04 Credit", count: services.filter((s) => s.moduleStage === "CREDIT").length, activeBg: "#7C3AED", activeColor: "#FFFFFF", activeBorder: "#6D28D9" },
  ];

  
  const getIconKeyForApi = (apiName: string): string => {
    const n = (apiName || "").toLowerCase();
    if (n.includes("pan")) return "pan";
    if (n.includes("aadhaar") || n.includes("aadhar") || n.includes("digilocker")) return "aadhaar";
    if (n.includes("cibil") || n.includes("crif")) return "crif";
    if (n.includes("ip lookup") || n.includes("iplookup")) return "ip";
    if (n.includes("geocoding")) return "geocoding";
    if (n.includes("uan history") || n.includes("employeement")) return "uan_history";
    if (n.includes("uan")) return "uan";
    if (n.includes("domain")) return "domain";
    if (n.includes("email")) return "email";
    if (n.includes("statement") || n.includes("analyzer")) return "statement_ai";
    if (n.includes("penny") || n.includes("bank acc") || n.includes("account")) return "bank_acc";
    if (n.includes("vpa") || n.includes("upi")) return "upi";
    if (n.includes("sanction")) return "sanction_check";
    return "mobile";
  };

  const renderPipelineIcon = (key: string) => {
    switch (key) {
      case "pan":
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="4" width="20" height="16" rx="3" fill="#2563EB" />
            <circle cx="8" cy="11" r="3" fill="#FFFFFF" />
            <path d="M4 17C4 15 6 14 8 14C10 14 12 15 12 17" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="14" y1="9" x2="19" y2="9" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
            <line x1="14" y1="13" x2="19" y2="13" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
            <line x1="14" y1="17" x2="17" y2="17" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
      case "aadhaar":
      case "aadhaar_no_otp":
        return (
          <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="13" r="7.5" fill="#F97316" />
            <circle cx="16" cy="13" r="4.8" fill="#DC2626" />
            <circle cx="16" cy="13" r="2.2" fill="#FEF08A" />
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <line
                key={deg}
                x1="16"
                y1="3"
                x2="16"
                y2="5"
                stroke="#EA580C"
                strokeWidth="1.4"
                strokeLinecap="round"
                transform={`rotate(${deg} 16 13)`}
              />
            ))}
            <text x="16" y="27" textAnchor="middle" fontSize="6.2" fontWeight="900" fill="#DC2626" letterSpacing="0.4" fontFamily="sans-serif">
              AADHAAR
            </text>
          </svg>
        );
      case "uan":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="8" r="4.5" fill="#0284C7" />
            <path d="M4 20C4 16 7.5 14.5 12 14.5C16.5 14.5 20 16 20 20" fill="#0284C7" />
          </svg>
        );
      case "bank_acc":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M2 8.5L12 3L22 8.5V9.5H2V8.5Z" fill="#1E40AF" />
            <rect x="4" y="10.5" width="2.5" height="7" rx="0.5" fill="#1E40AF" />
            <rect x="9" y="10.5" width="2.5" height="7" rx="0.5" fill="#1E40AF" />
            <rect x="14" y="10.5" width="2.5" height="7" rx="0.5" fill="#1E40AF" />
            <rect x="19" y="10.5" width="2.5" height="7" rx="0.5" fill="#1E40AF" />
            <rect x="2" y="18.5" width="20" height="2.5" rx="0.5" fill="#1E40AF" />
          </svg>
        );
      case "ifsc":
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="3" width="20" height="18" rx="4" stroke="#16A34A" strokeWidth="2" fill="#F0FDF4" />
            <path d="M7 12H17M17 12L13 8M17 12L13 16" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "mobile":
      case "mobile_ref":
      case "mobile_bank":
        return (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="6" y="2" width="12" height="20" rx="3" stroke="#0284C7" strokeWidth="2" fill="#F0F9FF" />
            <circle cx="12" cy="18" r="1.2" fill="#0284C7" />
            <line x1="10" y1="5" x2="14" y2="5" stroke="#0284C7" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case "ip":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="11" fill="#1E293B" />
            <text x="12" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="900" fontFamily="sans-serif">
              IP
            </text>
          </svg>
        );
      case "geocoding":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" fill="#0284C7" />
            <circle cx="12" cy="9" r="3" fill="#FFFFFF" />
          </svg>
        );
      case "domain":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke="#0284C7" strokeWidth="2" />
            <ellipse cx="12" cy="12" rx="4.5" ry="9" stroke="#0284C7" strokeWidth="1.5" />
            <line x1="3" y1="12" x2="21" y2="12" stroke="#0284C7" strokeWidth="1.5" />
          </svg>
        );
      case "crif":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z" stroke="#0284C7" strokeWidth="2" strokeLinejoin="round" fill="#F0F9FF" />
            <path d="M14 2V8H20" stroke="#0284C7" strokeWidth="2" strokeLinejoin="round" />
            <line x1="8" y1="12" x2="16" y2="12" stroke="#0284C7" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8" y1="16" x2="14" y2="16" stroke="#0284C7" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case "email":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="18" height="16" rx="2" stroke="#0284C7" strokeWidth="2" fill="#F0F9FF" />
            <path d="M3 7L12 13L21 7" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "uan_history":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="7" width="18" height="14" rx="2" stroke="#0284C7" strokeWidth="2" fill="#F0F9FF" />
            <path d="M8 7V5C8 3.9 8.9 3 10 3H14C15.1 3 16 3.9 16 5V7" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
            <line x1="3" y1="13" x2="21" y2="13" stroke="#0284C7" strokeWidth="1.5" />
          </svg>
        );
      case "upi":
        return (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <span style={{ fontWeight: 900, fontStyle: "italic", fontSize: "0.85rem", color: "#1E293B", letterSpacing: "-0.5px" }}>
              UPI
            </span>
            <span style={{ color: "#16A34A", fontSize: "0.95rem", fontWeight: 900 }}>▶</span>
          </div>
        );
      case "penny":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <ellipse cx="12" cy="6.5" rx="8" ry="3" fill="#F59E0B" stroke="#D97706" strokeWidth="1" />
            <path d="M4 6.5V11.5C4 13.16 7.58 14.5 12 14.5C16.42 14.5 20 13.16 20 11.5V6.5" fill="#F59E0B" stroke="#D97706" strokeWidth="1" />
            <path d="M4 11.5V16.5C4 18.16 7.58 19.5 12 19.5C16.42 19.5 20 18.16 20 16.5V11.5" fill="#D97706" stroke="#B45309" strokeWidth="1" />
          </svg>
        );
      case "sanction_check":
        return (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="3" width="16" height="18" rx="2" fill="#0284C7" />
            <line x1="8" y1="8" x2="16" y2="8" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="8" y1="12" x2="16" y2="12" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="8" y1="16" x2="13" y2="16" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        );
      case "statement_ai":
        return (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="2" width="18" height="20" rx="3" stroke="#7C3AED" strokeWidth="2" fill="#FAF5FF" />
            <path d="M6 16L10 12L13 14L18 8" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="18" cy="8" r="1.5" fill="#7C3AED" />
          </svg>
        );
      default:
        return <span>⚡</span>;
    }
  };

  const renderPeriodFilterBar = () => (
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
                background: active ? "#BE185D" : "#F1F5F9",
                color: active ? "#FFFFFF" : "#475569",
                border: `1px solid ${active ? "#9D174D" : "#E2E8F0"}`,
                cursor: "pointer",
                transition: "all 0.15s ease",
                boxShadow: active ? "0 2px 6px rgba(190, 24, 93, 0.25)" : "none",
              }}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Custom Calendar Pickers */}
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
  );

  const renderStageKpiCards = () => (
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
            Essential KYC &amp; Verification ({services.filter((s) => s.moduleStage === "ONBOARDING").length || 7} APIs)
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

      {/* CARD 02: Telecaller Onboarding Process */}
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
            <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#E0F2FE", color: "#0284C7", padding: "2px 6px", borderRadius: 4 }}>
              {telecallerShare}%
            </span>
          </div>

          <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
            Risk &amp; Background Verification ({services.filter((s) => s.moduleStage === "TELECALLER").length || 7} APIs)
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

      {/* CARD 03: Sanction Process */}
      <div
        onClick={() => setSelectedModuleFilter(selectedModuleFilter === "SANCTION" ? "ALL" : "SANCTION")}
        style={{
          padding: "18px 20px",
          border: selectedModuleFilter === "SANCTION" ? "2px solid #D97706" : "1px solid #E2E8F0",
          background: selectedModuleFilter === "SANCTION" ? "#FFFBEB" : "#FFFFFF",
          borderRadius: 12,
          cursor: "pointer",
          transition: "all 0.15s ease",
          boxShadow: selectedModuleFilter === "SANCTION" ? "0 4px 14px rgba(217, 119, 6, 0.15)" : "0 1px 3px rgba(0,0,0,0.02)",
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
                Sanction Process
              </span>
            </div>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#FEF3C7", color: "#92400E", padding: "2px 6px", borderRadius: 4 }}>
              {sanctionShare}%
            </span>
          </div>

          <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
            Banking &amp; Identity Verification ({services.filter((s) => s.moduleStage === "SANCTION" || s.moduleStage === "FCU").length || 5} APIs)
          </div>

          <div style={{ fontSize: "1.75rem", fontWeight: 900, color: "#92400E", marginTop: 10 }}>
            ₹{sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
            {sanctionHits.toLocaleString()} Checks Done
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
              <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#6D28D9" }}>
                Credit Manager Process
              </span>
            </div>
            <span style={{ fontSize: "0.7rem", fontWeight: 800, background: "#EDE9FE", color: "#6D28D9", padding: "2px 6px", borderRadius: 4 }}>
              {creditShare}%
            </span>
          </div>

          <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>
            Financial Analysis (Statement Analyzer AI)
          </div>

          <div style={{ fontSize: "1.75rem", fontWeight: 900, color: "#6D28D9", marginTop: 10 }}>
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
  );

  // ====================================================================
  // UNDER MAINTENANCE SCREEN (Shown when isUnderMaintenance === true)
  // ====================================================================
  if (isUnderMaintenance && !bypassMaintenance) {
    return (
      <div className="page-container fade-in" style={{ padding: "30px 18px 80px", maxWidth: 1080, margin: "0 auto" }}>
        {/* Breadcrumb Navigation & Top Status Indicator */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem", color: "#64748B", fontWeight: 600 }}>
            <span style={{ cursor: "pointer", color: "#2563EB" }} onClick={() => navigate("/dashboard")}>Friendly Salary Admin</span>
            <span>/</span>
            <span>Reports &amp; Governance</span>
            <span>/</span>
            <span style={{ color: "#0F172A", fontWeight: 700 }}>API Usage &amp; Cost Logs</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#FEF2F2", border: "1px solid #FECACA", padding: "6px 14px", borderRadius: 20 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#DC2626", display: "inline-block", boxShadow: "0 0 0 3px rgba(220, 38, 38, 0.2)" }} />
            <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#991B1B", letterSpacing: "0.05em", textTransform: "uppercase" }}>
              Under Maintenance
            </span>
          </div>
        </div>

        {/* Central Maintenance Card */}
        <div
          style={{
            background: "#FFFFFF",
            borderRadius: 20,
            border: "1px solid #E2E8F0",
            boxShadow: "0 20px 45px -10px rgba(15, 23, 42, 0.08)",
            overflow: "hidden",
            textAlign: "center",
            padding: "54px 32px 48px",
            position: "relative",
          }}
        >
          {/* Top Tri-Color Accent Line */}
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, background: "linear-gradient(90deg, #F59E0B, #EF4444, #F59E0B)" }} />

          {/* Maintenance Hero Badge Icon */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 104,
              height: 104,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)",
              border: "3px solid #FDE68A",
              marginBottom: 24,
              boxShadow: "0 12px 28px rgba(245, 158, 11, 0.2)",
            }}
          >
            <span style={{ fontSize: "3.2rem" }}>🛠️</span>
          </div>

          {/* Title & Description */}
          <h1 style={{ fontSize: "1.9rem", fontWeight: 800, color: "#0F172A", margin: "0 0 14px", letterSpacing: "-0.02em" }}>
            API Usage &amp; Real-Time Expense Logs Under Maintenance
          </h1>
          <p style={{ fontSize: "1.05rem", color: "#64748B", maxWidth: 680, margin: "0 auto 36px", lineHeight: 1.6 }}>
            The API monitoring and auditing system is temporarily offline for scheduled system upgrades, Bharat API catalog reconciliation, and database query latency enhancements.
          </p>

          {/* 3 Maintenance Status Detail Cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
              gap: 18,
              maxWidth: 880,
              margin: "0 auto 40px",
              textAlign: "left",
            }}
          >
            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 14, padding: "20px 22px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: "1.3rem" }}>⚡</span>
                <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Active Tasks
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748B", lineHeight: 1.55 }}>
                Syncing vendor endpoints with Bharat API, recalibrating rate cards, and updating unit blueprints.
              </p>
            </div>

            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 14, padding: "20px 22px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: "1.3rem" }}>🛡️</span>
                <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Data Integrity
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748B", lineHeight: 1.55 }}>
                All historical logs, KYC audit trails, and debit records remain 100% secure and unaffected.
              </p>
            </div>

            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 14, padding: "20px 22px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: "1.3rem" }}>⏱️</span>
                <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Estimated Uptime
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748B", lineHeight: 1.55 }}>
                Live tracking and logs streaming will resume as soon as engineering validation is finished.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <button
              onClick={() => navigate("/dashboard")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "12px 26px",
                background: "#0F172A",
                color: "#FFFFFF",
                borderRadius: 10,
                border: "none",
                fontWeight: 700,
                fontSize: "0.92rem",
                cursor: "pointer",
                boxShadow: "0 4px 14px rgba(15, 23, 42, 0.15)",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#1E293B")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "#0F172A")}
            >
              <span>📊</span>
              <span>Back to Dashboard</span>
            </button>

            <button
              onClick={() => window.location.reload()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "12px 22px",
                background: "#F1F5F9",
                color: "#334155",
                borderRadius: 10,
                border: "1px solid #CBD5E1",
                fontWeight: 700,
                fontSize: "0.92rem",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#E2E8F0")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "#F1F5F9")}
            >
              <span>🔄</span>
              <span>Refresh Status</span>
            </button>

            <button
              onClick={() => {
                setBypassMaintenance(true);
                fetchData(false, true);
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "12px 20px",
                background: "#FEF3C7",
                color: "#92400E",
                borderRadius: 10,
                border: "1px solid #FCD34D",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
              title="Super Administrator Bypass: View underlying page during maintenance"
            >
              <span>👁️</span>
              <span>Admin Preview Mode</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container fade-in" style={{ padding: "14px 18px 60px", maxWidth: 1240, margin: "0 auto" }}>
      {/* Super Admin Maintenance Bypass Alert Banner */}
      {bypassMaintenance && (
        <div
          style={{
            background: "#FFFBEB",
            border: "1px solid #FCD34D",
            borderRadius: 12,
            padding: "14px 20px",
            marginBottom: 20,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            color: "#92400E",
            fontWeight: 600,
            fontSize: "0.88rem",
            boxShadow: "0 2px 8px rgba(245, 158, 11, 0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: "1.4rem" }}>⚠️</span>
            <div>
              <strong>Admin Preview Mode Active:</strong> This page is set to <em>Under Maintenance</em> for ordinary staff. You are viewing live content via Super Admin Bypass.
            </div>
          </div>
          <button
            onClick={() => setBypassMaintenance(false)}
            style={{
              background: "#D97706",
              color: "#FFFFFF",
              border: "none",
              padding: "7px 16px",
              borderRadius: 8,
              cursor: "pointer",
              fontWeight: 700,
              fontSize: "0.8rem",
              whiteSpace: "nowrap",
            }}
          >
            Exit Preview &amp; Re-lock
          </button>
        </div>
      )}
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

      {/* HERO BANNER MATCHING USER SPECIFICATION (IMAGE 1) */}
      <div
        style={{
          background: "linear-gradient(135deg, #0A192F 0%, #0F2D59 50%, #071324 100%)",
          color: "#FFFFFF",
          borderRadius: 16,
          padding: "20px 24px",
          marginBottom: 16,
          boxShadow: "0 8px 24px rgba(10, 25, 47, 0.35)",
        }}
      >
        {/* Top Header Line */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
            paddingBottom: 16,
            borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
          }}
        >
          {/* Avatar + Title + Subtitle */}
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {/* Avatar badge with green checkmark */}
            <div style={{ position: "relative", width: 54, height: 54, flexShrink: 0 }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #2563EB, #1D4ED8)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 4px 12px rgba(37, 99, 235, 0.4)",
                }}
              >
                <span style={{ fontSize: "1.6rem" }}>👥</span>
              </div>
              <div
                style={{
                  position: "absolute",
                  bottom: -2,
                  right: -2,
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: "#16A34A",
                  border: "2.5px solid #0A192F",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFFFFF",
                  fontSize: "0.75rem",
                  fontWeight: 900,
                }}
              >
                ✓
              </div>
            </div>

            <div>
              <h1 style={{ margin: 0, fontSize: "1.6rem", fontWeight: 900, letterSpacing: "-0.02em", color: "#FFFFFF" }}>
                Onboarding API <span style={{ color: "#22C55E" }}>Cost Breakdown</span>
              </h1>
              <div style={{ fontSize: "0.85rem", color: "#93C5FD", marginTop: 4, fontWeight: 700, letterSpacing: "0.02em" }}>
                Verified Customers &nbsp;|&nbsp; Lower Risk &nbsp;|&nbsp; Faster Disbursal
              </div>
            </div>
          </div>

          {/* Action Buttons & Growth Icon */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setIsLiveActive(!isLiveActive)}
              title={isLiveActive ? "Auto-syncing every 20s. Click to pause." : "Auto-sync paused. Click to resume."}
              style={{
                background: isLiveActive ? "rgba(16, 185, 129, 0.15)" : "rgba(255, 255, 255, 0.08)",
                color: isLiveActive ? "#34D399" : "#94A3B8",
                border: isLiveActive ? "1px solid rgba(52, 211, 153, 0.4)" : "1px solid rgba(255, 255, 255, 0.2)",
                fontSize: "0.78rem",
                fontWeight: 700,
                padding: "8px 14px",
                borderRadius: 8,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: isLiveActive ? "#34D399" : "#94A3B8",
                  boxShadow: isLiveActive ? "0 0 10px #34D399" : "none",
                }}
              />
              <span>{isLiveActive ? "🟢 Real-Time (20s)" : "⏸️ Sync Paused"}</span>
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
                padding: "8px 14px",
                borderRadius: 8,
                cursor: "pointer",
              }}
            >
              🏷️ Rate Card
            </button>

            <button
              type="button"
              onClick={() => fetchData(false, true)}
              style={{
                background: "rgba(255, 255, 255, 0.1)",
                color: "#FFFFFF",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                fontSize: "0.78rem",
                fontWeight: 700,
                padding: "8px 14px",
                borderRadius: 8,
                cursor: "pointer",
              }}
            >
              <span style={{ display: "inline-block", transform: refreshSpin ? "rotate(360deg)" : "none", transition: "transform 0.5s ease" }}>
                🔄
              </span>{" "}
              Refresh ({lastSyncedTime})
            </button>

            {/* Vertical divider */}
            <div style={{ width: 1, height: 38, background: "rgba(255, 255, 255, 0.2)", margin: "0 2px" }} />

            {/* Growth chart badge matching Image 1 */}
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: "rgba(255, 255, 255, 0.08)",
                border: "1px solid rgba(255, 255, 255, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.4rem",
              }}
              title="Verified Customers & Lower Risk Analytics"
            >
              📈
            </div>
          </div>
        </div>

        {/* Executive Metrics Line */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 24,
            paddingTop: 16,
          }}
        >
          <div>
            <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", fontWeight: 800 }}>
              {currentMeta.costLabel}
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 900, color: "#38BDF8", marginTop: 2 }}>
              ₹{filteredCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#CBD5E1", marginTop: 2 }}>
              Base: ₹{(filteredCost / 1.18).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST 18%: ₹{(filteredCost - filteredCost / 1.18).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} • {currentMeta.subtext}
            </div>
          </div>

          <div style={{ borderLeft: "1px solid rgba(255, 255, 255, 0.12)", paddingLeft: 24 }}>
            <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", fontWeight: 800 }}>
              {currentMeta.hitsLabel}
            </div>
            <div style={{ fontSize: "2rem", fontWeight: 900, color: "#F8FAFC", marginTop: 2 }}>
              {filteredHits.toLocaleString()}{" "}
              <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "#94A3B8" }}>Total Checks</span>
            </div>
            <div style={{ fontSize: "0.72rem", color: "#34D399", fontWeight: 700, marginTop: 2 }}>
              ✓ {stats?.filtered?.successRate ?? 99.1}% Availability • Unit Blueprint: ₹ {pricingMode === "BASE" ? "110.04 (Base)" : "129.84 (incl. 18% GST)"}
            </div>
          </div>
        </div>
      </div>

      {/* GLOBAL PERIOD FILTER BAR (APPLIES TO ALL VIEWS & MATCHES BHARAT API LOGS) */}
      {renderPeriodFilterBar()}

      {/* VIEW SWITCHER TABS & PRICING MODE TOGGLE */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        {/* Left: Tab Switcher */}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setActiveTab("PIPELINE")}
            style={{
              padding: "10px 18px",
              borderRadius: 10,
              fontWeight: 800,
              fontSize: "0.84rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: activeTab === "PIPELINE" ? "#0F172A" : "#FFFFFF",
              color: activeTab === "PIPELINE" ? "#FFFFFF" : "#475569",
              border: `1px solid ${activeTab === "PIPELINE" ? "#0F172A" : "#CBD5E1"}`,
              boxShadow: activeTab === "PIPELINE" ? "0 4px 12px rgba(15, 23, 42, 0.15)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <span>📊 Pipeline Cost Breakdown</span>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 800,
                background: activeTab === "PIPELINE" ? "#16A34A" : "#DCFCE7",
                color: activeTab === "PIPELINE" ? "#FFFFFF" : "#15803D",
                padding: "2px 7px",
                borderRadius: 8,
              }}
            >
              ₹ {pricingMode === "BASE" ? "110.04" : "129.84"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("SERVICES")}
            style={{
              padding: "10px 18px",
              borderRadius: 10,
              fontWeight: 800,
              fontSize: "0.84rem",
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
            <span>🏷️ Live Services Matrix</span>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 800,
                background: activeTab === "SERVICES" ? "rgba(255,255,255,0.2)" : "#F1F5F9",
                color: activeTab === "SERVICES" ? "#FFFFFF" : "#64748B",
                padding: "2px 7px",
                borderRadius: 8,
              }}
            >
              {services.length} APIs
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("AUDIT_LOGS");
              fetchAuditLogs(1);
            }}
            style={{
              padding: "10px 18px",
              borderRadius: 10,
              fontWeight: 800,
              fontSize: "0.84rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: activeTab === "AUDIT_LOGS" ? "#BE185D" : "#FFFFFF",
              color: activeTab === "AUDIT_LOGS" ? "#FFFFFF" : "#475569",
              border: `1px solid ${activeTab === "AUDIT_LOGS" ? "#BE185D" : "#CBD5E1"}`,
              boxShadow: activeTab === "AUDIT_LOGS" ? "0 4px 12px rgba(190, 24, 93, 0.25)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <span>📜 Real-Time Audit Logs</span>
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 900,
                background: activeTab === "AUDIT_LOGS" ? "rgba(255,255,255,0.25)" : "#FCE7F3",
                color: activeTab === "AUDIT_LOGS" ? "#FFFFFF" : "#BE185D",
                padding: "2px 8px",
                borderRadius: 8,
              }}
            >
              {(stats?.allTime?.hits || auditTotal).toLocaleString()} Hits
            </span>
          </button>
        </div>

        {/* Right: Pricing Mode Toggle (For Pipeline View) */}
        {activeTab === "PIPELINE" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "#F1F5F9",
              padding: "3px 4px",
              borderRadius: 10,
              border: "1px solid #CBD5E1",
            }}
          >
            <button
              type="button"
              onClick={() => setPricingMode("BASE")}
              style={{
                padding: "6px 14px",
                fontSize: "0.78rem",
                fontWeight: 800,
                borderRadius: 8,
                border: "none",
                background: pricingMode === "BASE" ? "#0F172A" : "transparent",
                color: pricingMode === "BASE" ? "#FFFFFF" : "#64748B",
                cursor: "pointer",
                transition: "all 0.15s ease",
                boxShadow: pricingMode === "BASE" ? "0 2px 5px rgba(0,0,0,0.15)" : "none",
              }}
            >
              🏷️ Base Catalog Rate (₹ 110.04)
            </button>

            <button
              type="button"
              onClick={() => setPricingMode("WITH_GST")}
              style={{
                padding: "6px 14px",
                fontSize: "0.78rem",
                fontWeight: 800,
                borderRadius: 8,
                border: "none",
                background: pricingMode === "WITH_GST" ? "#16A34A" : "transparent",
                color: pricingMode === "WITH_GST" ? "#FFFFFF" : "#64748B",
                cursor: "pointer",
                transition: "all 0.15s ease",
                boxShadow: pricingMode === "WITH_GST" ? "0 2px 5px rgba(22, 163, 74, 0.3)" : "none",
              }}
            >
              🧾 With 18% GST (₹ 129.84)
            </button>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* VIEW 1: EXACT ONBOARDING PIPELINE BLUEPRINT (WITH 5 LIVE CARDS)      */}
      {/* ==================================================================== */}
      {activeTab === "PIPELINE" && (
        <div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))",
              gap: 20,
              marginBottom: 20,
            }}
          >
            {/* CARD 1: Customer Onboarding API */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #86EFAC",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(16, 185, 129, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "#16A34A",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(22, 163, 74, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z" fill="#FFFFFF" />
                        <path d="M14 2V8H20" fill="#BBF7D0" />
                        <path d="M9 13.5L11 15.5L15 11.5" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Customer Onboarding API
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Essential KYC &amp; Verification
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe === "all" ? "ALL TIME TOTAL" : timeframe === "today" ? "TODAY" : timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#059669" }}>
                      ₹{onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 700 }}>
                      Base: ₹{onboardingBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{onboardingGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#16A34A", fontWeight: 800 }}>
                      {onboardingHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#DCFCE7", borderTop: "1px solid #BBF7D0", borderBottom: "1px solid #BBF7D0" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineOnboarding.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#059669" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#059669" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#DCFCE7",
                  borderTop: "1px solid #BBF7D0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#0F172A" }}>
                    Total (Customer Onboarding API)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#166534", fontWeight: 700 }}>
                    Live Spend: ₹ {onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{onboardingBase.toFixed(2)} + GST: ₹{onboardingGst.toFixed(2)}) • {onboardingHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#166534" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "#16A34A",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(22, 163, 74, 0.3)",
                    }}
                  >
                    Base ₹16.79 + 18% GST (₹3.02) = ₹19.81
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 2: Telecaller Onboarding Process */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #93C5FD",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(2, 132, 199, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "#0284C7",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(2, 132, 199, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M3 13C3 8.03 7.03 4 12 4C16.97 4 21 8.03 21 13V18C21 19.66 19.66 21 18 21H17V15H20V13C20 8.58 16.42 5 12 5C7.58 5 4 8.58 4 13V15H7V21H6C4.34 21 3 19.66 3 18V13Z" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Telecaller Onboarding Process
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Risk &amp; Background Verification
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe === "all" ? "ALL TIME TOTAL" : timeframe === "today" ? "TODAY" : timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#0284C7" }}>
                      ₹{telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#0369A1", fontWeight: 700 }}>
                      Base: ₹{telecallerBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{telecallerGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#0284C7", fontWeight: 800 }}>
                      {telecallerHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#E0F2FE", borderTop: "1px solid #BAE6FD", borderBottom: "1px solid #BAE6FD" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineTelecaller.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#0284C7" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#0284C7" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#E0F2FE",
                  borderTop: "1px solid #BAE6FD",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#0F172A" }}>
                    Total (Telecaller Onboarding Process)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#0369A1", fontWeight: 700 }}>
                    Live Spend: ₹ {telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{telecallerBase.toFixed(2)} + GST: ₹{telecallerGst.toFixed(2)}) • {telecallerHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#0369A1" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #0284C7 0%, #0084FF 100%)",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(2, 132, 199, 0.3)",
                    }}
                  >
                    Base ₹46.80 + 18% GST (₹8.42) = ₹55.22
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 3: Sanction */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #FDE68A",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(217, 119, 6, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #F97316 0%, #EA580C 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(249, 115, 22, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M2 8.5L12 3L22 8.5V9.5H2V8.5Z" fill="#FFFFFF" />
                        <rect x="4" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="9" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="14" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="19" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="2" y="18.5" width="20" height="2.5" rx="0.5" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Sanction
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Banking &amp; Identity Verification
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe === "all" ? "ALL TIME TOTAL" : timeframe === "today" ? "TODAY" : timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#D97706" }}>
                      ₹{sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#B45309", fontWeight: 700 }}>
                      Base: ₹{sanctionBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{sanctionGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#B45309", fontWeight: 800 }}>
                      {sanctionHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#FEF3C7", borderTop: "1px solid #FDE68A", borderBottom: "1px solid #FDE68A" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineSanction.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#D97706" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#D97706" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#FEF3C7",
                  borderTop: "1px solid #FDE68A",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#B45309" }}>
                    Total (Sanction)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#92400E", fontWeight: 700 }}>
                    Live Spend: ₹ {sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{sanctionBase.toFixed(2)} + GST: ₹{sanctionGst.toFixed(2)}) • {sanctionHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#92400E" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #F97316 0%, #EA580C 100%)",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(249, 115, 22, 0.3)",
                    }}
                  >
                    Base ₹21.45 + 18% GST (₹3.86) = ₹25.31
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 4: Credit Manager Process */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #DDD6FE",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(124, 58, 237, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(124, 58, 237, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect x="4" y="14" width="3" height="7" rx="1" fill="#FFFFFF" />
                        <rect x="10" y="9" width="3" height="12" rx="1" fill="#FFFFFF" />
                        <rect x="16" y="4" width="3" height="17" rx="1" fill="#FFFFFF" />
                        <path d="M4 11L10 6L14 9L20 3" stroke="#DDD6FE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Credit Manager Process
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Financial Analysis
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe === "all" ? "ALL TIME TOTAL" : timeframe === "today" ? "TODAY" : timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#7C3AED" }}>
                      ₹{creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 700 }}>
                      Base: ₹{creditBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{creditGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#6D28D9", fontWeight: 800 }}>
                      {creditHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#F5F3FF", borderTop: "1px solid #DDD6FE", borderBottom: "1px solid #DDD6FE" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineCredit.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#7C3AED" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#7C3AED" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#F5F3FF",
                  borderTop: "1px solid #DDD6FE",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#6D28D9" }}>
                    Total (Credit Manager Process)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#5B21B6", fontWeight: 700 }}>
                    Live Spend: ₹ {creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{creditBase.toFixed(2)} + GST: ₹{creditGst.toFixed(2)}) • {creditHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#5B21B6" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #7C3AED 0%, #6D28D9 100%)",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(124, 58, 237, 0.3)",
                    }}
                  >
                    Base ₹25.00 + 18% GST (₹4.50) = ₹29.50
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 5: REJECTED ACCOUNTS API SPEND (EXACT SAME BOX DESIGN) */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #FCA5A5",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(239, 68, 68, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(239, 68, 68, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="#FFFFFF" strokeWidth="2" fill="none" />
                        <line x1="5" y1="5" x2="19" y2="19" stroke="#FFFFFF" strokeWidth="2" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Rejected Accounts API Spend
                      </h3>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 3, flexWrap: "wrap" }}>
                        <span style={{ fontSize: "0.84rem", fontWeight: 800, color: "#DC2626" }}>
                          Cost Incurred on Rejected Leads &amp; KYC
                        </span>
                        <span style={{ background: "#FEE2E2", color: "#991B1B", border: "1px solid #FECDD3", borderRadius: 6, padding: "2px 8px", fontSize: "0.72rem", fontWeight: 800 }}>
                          ℹ️ Subset Loss (Already included in Onboarding &amp; Telecaller totals above • Not Extra)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#DC2626", fontWeight: 800 }}>
                      Wasted Loss ({timeframe === "all" ? "ALL TIME TOTAL" : timeframe === "today" ? "TODAY" : timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#DC2626" }}>
                      ₹{rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#991B1B", fontWeight: 700 }}>
                      Base: ₹{rejectedAccounts.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{rejectedAccounts.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#DC2626", fontWeight: 800 }}>
                      {rejectedAccounts.totalChecks.toLocaleString()} Checks • {rejectedAccounts.accountsCount.toLocaleString()} Leads
                    </div>
                  </div>
                </div>

                {/* Dedicated KPI Spend & Loss Analytics Body */}
                <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 16 }}>
                  {/* KPI Metric Cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
                    {/* KPI 1: Total Rejected Cost */}
                    <div style={{ background: "#FEF2F2", border: "1px solid #FECDD3", borderRadius: 10, padding: "14px 16px" }}>
                      <div style={{ fontSize: "0.74rem", fontWeight: 800, color: "#991B1B", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                        Total Wasted API Spend
                      </div>
                      <div style={{ fontSize: "1.35rem", fontWeight: 900, color: "#B91C1C", marginTop: 4 }}>
                        ₹ {rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#7F1D1D", fontWeight: 600, marginTop: 2 }}>
                        Base: ₹{rejectedAccounts.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST (18%): ₹{rejectedAccounts.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>

                    {/* KPI 2: Rejected Leads Count */}
                    <div style={{ background: "#FFF1F2", border: "1px solid #FFE4E6", borderRadius: 10, padding: "14px 16px" }}>
                      <div style={{ fontSize: "0.74rem", fontWeight: 800, color: "#9F1239", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                        Rejected Customer Leads
                      </div>
                      <div style={{ fontSize: "1.35rem", fontWeight: 900, color: "#BE123C", marginTop: 4 }}>
                        {rejectedAccounts.accountsCount.toLocaleString()} Leads
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#881337", fontWeight: 600, marginTop: 2 }}>
                        Failed KYC, Telecalling &amp; Underwriting
                      </div>
                    </div>

                    {/* KPI 3: Total Checks Burned */}
                    <div style={{ background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 10, padding: "14px 16px" }}>
                      <div style={{ fontSize: "0.74rem", fontWeight: 800, color: "#92400E", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                        API Checks Burned
                      </div>
                      <div style={{ fontSize: "1.35rem", fontWeight: 900, color: "#B45309", marginTop: 4 }}>
                        {rejectedAccounts.totalChecks.toLocaleString()} Hits
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#78350F", fontWeight: 600, marginTop: 2 }}>
                        PAN, DigiLocker, CRIF, UAN, Bank APIs
                      </div>
                    </div>

                    {/* KPI 4: Avg Loss per Rejected Lead */}
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px" }}>
                      <div style={{ fontSize: "0.74rem", fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                        Avg Loss / Rejected Lead
                      </div>
                      <div style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", marginTop: 4 }}>
                        ₹ {(rejectedAccounts.avgPerLead || (rejectedAccounts.accountsCount > 0 ? rejectedAccounts.totalSpent / rejectedAccounts.accountsCount : 0)).toFixed(2)}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600, marginTop: 2 }}>
                        Average API cost burned before rejection
                      </div>
                    </div>
                  </div>

                  {/* Informative Explanation Note */}
                  <div
                    style={{
                      background: "#F8FAFC",
                      border: "1px dashed #CBD5E1",
                      borderRadius: 10,
                      padding: "12px 16px",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <span style={{ fontSize: "1.4rem" }}>ℹ️</span>
                    <div style={{ fontSize: "0.82rem", color: "#334155", lineHeight: "1.4" }}>
                      <strong>Audit Note:</strong> Represents actual money spent on third-party verification APIs (PAN Advance, DigiLocker, CRIF CIBIL, Mobile Intelligence, etc.) for applicant leads that were subsequently marked <strong>REJECTED</strong>. These API calls took place across Stage 01 (Onboarding) and Stage 02 (Telecaller), so <strong>this ₹{rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} is already accounted for inside the Stage Totals and Grand Total above</strong> (it is an internal loss breakdown, not an additional extra cost).
                    </div>
                  </div>
                </div>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#FEE2E2",
                  borderTop: "1px solid #FECDD3",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#991B1B" }}>
                    Total Wasted Spend on Rejected Leads ({timeframe === "all" ? "ALL TIME TOTAL" : timeframe === "today" ? "TODAY" : timeframe.toUpperCase()})
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#B91C1C", fontWeight: 700 }}>
                    Loss Incurred: ₹ {rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{rejectedAccounts.baseSpent.toFixed(2)} + GST: ₹{rejectedAccounts.gstSpent.toFixed(2)}) • {rejectedAccounts.totalChecks.toLocaleString()} Checks Done • <span style={{ color: "#7F1D1D", fontWeight: 800 }}>Already Accounted in Total Spend Above</span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#991B1B" }}>
                    Loss Share of Total Budget:
                  </span>
                  <span
                    style={{
                      background: "#DC2626",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(220, 38, 38, 0.3)",
                    }}
                  >
                    {rejectedAccounts.sharePct}% of Total Spend (₹{rejectedAccounts.totalSpent.toFixed(2)} of ₹{filteredCost.toFixed(2)})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* GRAND TOTAL SUMMARY BOX */}
          <div
            style={{
              background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
              borderRadius: 14,
              padding: "20px 24px",
              color: "#FFFFFF",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
              boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.3)",
              border: "1px solid #334155",
            }}
          >
            <div>
              <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8", fontWeight: 800 }}>
                Live Spend Breakdown ({currentMeta.costLabel.replace(" TOTAL COST", "").trim()})
              </div>
              <div style={{ fontSize: "1.55rem", fontWeight: 900, color: "#FFFFFF", marginTop: 2 }}>
                Live Spend Recorded: <span style={{ color: "#38BDF8" }}>₹ {filteredCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#94A3B8", marginLeft: 8 }}>
                  ({filteredHits.toLocaleString()} Total Checks)
                </span>
              </div>
              <div style={{ fontSize: "0.82rem", color: "#38BDF8", fontWeight: 700, marginTop: 4 }}>
                Base Spent: ₹{filteredBaseCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} &nbsp;+&nbsp; 18% GST: ₹{filteredGstCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: 6, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <span>✅ 01 Onboarding: ₹{onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>✅ 02 Telecaller: ₹{telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>✅ 03 Sanction: ₹{sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>✅ 04 Credit: ₹{creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span style={{ color: "#FCA5A5", background: "rgba(220, 38, 38, 0.2)", padding: "2px 10px", borderRadius: 6, border: "1px solid rgba(239, 68, 68, 0.35)", fontWeight: 700 }}>
                  🚫 Out of Total: ₹{rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({rejectedAccounts.sharePct}%) burned on Rejected Leads
                </span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div style={{ textAlign: "right", paddingRight: 16, borderRight: "1px solid rgba(255,255,255,0.15)" }}>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", fontWeight: 700 }}>Catalog Base Rate</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#F8FAFC" }}>₹ 110.04</div>
              </div>
              <div style={{ textAlign: "right", paddingRight: 16, borderRight: "1px solid rgba(255,255,255,0.15)" }}>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", fontWeight: 700 }}>18% GST Amount</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#FBBF24" }}>+ ₹ 19.80</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "0.7rem", color: "#34D399", fontWeight: 800 }}>Catalog Rate / Customer</div>
                <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#34D399" }}>₹ 129.84</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: 41 LIVE SERVICES MATRIX WITH CHECKS & REAL-TIME COSTS      */}
      {/* ==================================================================== */}
      {activeTab === "SERVICES" && (
        <div>
          {renderStageKpiCards()}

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
                        Rate / Check (incl. 18% GST)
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
                          width: "180px",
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
                        Total Spent (incl. 18% GST)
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
                            <div style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 600 }}>incl. 18% GST / check</div>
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
                      <td style={{ padding: "14px 16px", textAlign: "right", color: "#BE185D", fontSize: "1.1rem", fontWeight: 900 }}>
                        ₹{filteredServices.reduce((acc, curr) => acc + curr.totalCost, 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 3: REAL-TIME AUDIT LOGS STREAM                                */}
      {/* ==================================================================== */}
      {activeTab === "AUDIT_LOGS" && (
        <div>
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
                  { key: "ONBOARDING", label: "01 Customer Onboarding" },
                  { key: "TELECALLER", label: "02 Telecaller" },
                  { key: "SANCTION", label: "03 Sanction" },
                  { key: "CREDIT", label: "04 Credit Manager" },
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

              {/* Audit Search Box & Direct Export */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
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

                {/* Direct Export Audit Logs Button */}
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportAuditLogs}
                  title="Download entire filtered audit trail in Excel/CSV"
                  style={{
                    background: "#059669",
                    color: "#FFFFFF",
                    border: "1px solid #047857",
                    padding: "7px 14px",
                    fontWeight: 800,
                    fontSize: "0.76rem",
                    borderRadius: 8,
                    cursor: exporting ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    height: 34,
                    boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)",
                  }}
                >
                  <span>{exporting ? "⏳ Exporting..." : `📄 Export ${auditTotal.toLocaleString()} Hits (Excel/CSV)`}</span>
                </button>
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
                                    background: "#F0F9FF",
                                    color: "#0284C7",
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
        </div>
      )}

      {/* ==================================================================== */}
      {/* RATE CARD MODAL (VIEW ONLY)                                         */}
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
                      <th style={{ padding: "10px 14px", textAlign: "right", width: 170, fontWeight: 800 }}>Rate / Check (incl. 18% GST)</th>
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
                            <td style={{ padding: "10px 14px", color: "#0284C7", fontWeight: 700 }}>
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
                              <div style={{ fontSize: "0.65rem", color: "#64748B", marginTop: 2 }}>
                                Base ₹{item.baseCostInr?.toFixed(2)} + 18% GST
                              </div>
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
                Showing all {rateCardList.length} assigned services from Hostinger API (all rates incl. 18% GST).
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
