import { useState, useEffect, useRef } from "react";
import { formatToIST, formatDateIST, getTodayISTString } from "../utils/dateUtils";
import { fmt } from "../utils/formatters";
import { API_BASE_URL, getHeaders, getStoredToken } from "../services/apiConfig";
import { DEFAULT_REPORT_CATALOG, ReportDef } from "../data/reportCatalog";
import * as XLSX from "xlsx";

export type { ReportDef };

interface RowsPerPageDropdownProps {
  value: number;
  options?: number[];
  onChange: (value: number) => void;
  direction?: "up" | "down";
}

function RowsPerPageDropdown({
  value,
  options = [10, 25, 50, 100, 500],
  onChange,
  direction = "down",
}: RowsPerPageDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div ref={dropdownRef} style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "5px 10px",
          fontSize: "0.78rem",
          fontWeight: 700,
          color: "#0F172A",
          background: "#FFFFFF",
          border: isOpen ? "1.5px solid #0f766e" : "1px solid #CBD5E1",
          borderRadius: 8,
          cursor: "pointer",
          minWidth: 72,
          height: 30,
          boxShadow: isOpen ? "0 0 0 3px rgba(13, 148, 136, 0.14)" : "0 1px 2px rgba(0,0,0,0.04)",
          transition: "all 0.15s ease",
        }}
        aria-label="Select rows per page"
      >
        <span>{value}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            color: isOpen ? "#0f766e" : "#64748B",
            transform: isOpen ? (direction === "up" ? "rotate(0deg)" : "rotate(180deg)") : (direction === "up" ? "rotate(180deg)" : "rotate(0deg)"),
            transition: "transform 0.18s ease",
          }}
        >
          <path d="M6 8l4 4 4-4" />
        </svg>
      </button>

      {isOpen && (
        <div
          style={{
            position: "absolute",
            ...(direction === "up"
              ? { bottom: "calc(100% + 6px)", right: 0 }
              : { top: "calc(100% + 6px)", right: 0 }),
            zIndex: 9999,
            minWidth: 86,
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 10,
            boxShadow: "0 12px 30px -4px rgba(15, 23, 42, 0.16), 0 4px 8px -2px rgba(15, 23, 42, 0.06)",
            padding: 4,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <div style={{ padding: "4px 8px 2px", fontSize: "0.66rem", fontWeight: 700, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Rows / Page
          </div>
          {options.map((opt) => {
            const isSelected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 10px",
                  fontSize: "0.78rem",
                  fontWeight: isSelected ? 800 : 600,
                  borderRadius: 6,
                  border: "none",
                  cursor: "pointer",
                  background: isSelected ? "#0f766e" : "transparent",
                  color: isSelected ? "#FFFFFF" : "#334155",
                  transition: "all 0.1s ease",
                  textAlign: "left",
                  width: "100%",
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.background = "#F5F3FF";
                    e.currentTarget.style.color = "#0f766e";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "#334155";
                  }
                }}
              >
                <span>{opt}</span>
                {isSelected && (
                  <span style={{ fontSize: "0.75rem", fontWeight: 900 }}>✓</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ReportsPage() {
  const [reports, setReports] = useState<ReportDef[]>(DEFAULT_REPORT_CATALOG);
  const [selectedGroup, setSelectedGroup] = useState<"all" | "GROUP_A" | "GROUP_B">("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  // Date Range Filter States (Strictly in IST)
  const [datePreset, setDatePreset] = useState<string>("today");
  const [startDate, setStartDate] = useState<string>(getTodayISTString());
  const [endDate, setEndDate] = useState<string>(getTodayISTString());

  // Report In-Browser Preview States
  const [activeReport, setActiveReport] = useState<ReportDef | null>(DEFAULT_REPORT_CATALOG[0] || null);
  const [reportData, setReportData] = useState<{
    headers: string[];
    rows: any[][];
    summaryStats?: { totalRecords: number; totalAmount: number };
    generatedAt?: string;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [tableSearch, setTableSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [rowsPerPage, setRowsPerPage] = useState<number>(25);
  const [downloadingFormat, setDownloadingFormat] = useState<"xlsx" | "csv" | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const formatYmdIST = (d: Date): string => {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(d);
  };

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
      const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
      newStart = formatYmdIST(y);
      newEnd = newStart;
    } else if (preset === "week") {
      const w = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7);
      newStart = formatYmdIST(w);
      newEnd = todayStr;
    } else if (preset === "month") {
      const m = new Date(today.getFullYear(), today.getMonth(), 1);
      newStart = formatYmdIST(m);
      newEnd = todayStr;
    } else if (preset === "last_month") {
      const lmStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lmEnd = new Date(today.getFullYear(), today.getMonth(), 0);
      newStart = formatYmdIST(lmStart);
      newEnd = formatYmdIST(lmEnd);
    } else if (preset === "fy") {
      const fyYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      newStart = `${fyYear}-04-01`;
      newEnd = todayStr;
    } else if (preset === "all") {
      newStart = "2020-01-01";
      newEnd = todayStr;
    }

    setStartDate(newStart);
    setEndDate(newEnd);

    if (activeReport) {
      loadReportPreview(activeReport, newStart, newEnd);
    }
  };

  const fetchCatalog = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/mis-reports/catalog`, {
        headers: getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.reports && data.reports.length > 0) {
          setReports(data.reports);
          if (!activeReport) {
            loadReportPreview(data.reports[0], startDate, endDate);
          }
        }
      }
    } catch (e) {
      console.warn("Failed to load catalog from server, using local catalog definitions:", e);
    }
  };

  const loadReportPreview = async (r: ReportDef, customStart = startDate, customEnd = endDate) => {
    setActiveReport(r);
    setPreviewLoading(true);
    setCurrentPage(1);
    setTableSearch("");
    try {
      const url = new URL(`${API_BASE_URL}/mis-reports/preview`);
      url.searchParams.append("reportId", r.id);
      if (customStart) url.searchParams.append("startDate", customStart);
      if (customEnd) url.searchParams.append("endDate", customEnd);
      url.searchParams.append("limit", "50000");

      const res = await fetch(url.toString(), {
        headers: getHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.headers) {
          setReportData(data);
        }
      } else {
        console.warn(`[Preview Warning] HTTP ${res.status}`);
      }
    } catch (e) {
      console.warn("Error loading preview:", e);
    } finally {
      setPreviewLoading(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    }, 1500);
  };

  const handleDownload = async (r: ReportDef, format: "csv" | "xlsx") => {
    setDownloadingFormat(format);
    showToast(`⏳ Preparing ${format.toUpperCase()} download for "${r.name}"...`);
    const token = getStoredToken();
    const queryParams = new URLSearchParams({
      reportId: r.id,
      format,
      startDate,
      endDate,
      ...(token ? { token } : {})
    });
    const url = `${API_BASE_URL}/mis-reports/download?${queryParams.toString()}`;
    const isLoanClose = r.id === "LOAN_CLOSE";
    const isCollectionReport = r.id === "COLLECTION_REPORT";
    const isCollection = r.id === "COLLECTION";
    const isLeadRejected = r.id === "LEAD_REJECTED" || r.id === "SALES_LEAD_REJECTION_ANALYSIS_REPORT";
    const isCollectionInterestPrincipal = r.id === "COLLECTION_INTEREST_PRINCIPAL";
    const isTotalRecovery = r.id === "TOTAL_RECOVERY";
    const isLeadTotal = r.id === "LEAD_TOTAL";
    const isPreCollection = r.id === "PRE_COLLECTION";
    const isCollectionAllocation = r.id === "COLLECTION_ALLOCATION";
    const isLoanDisbursedWithInterest = r.id === "LOAN_DISBURSED_WITH_INTEREST";
    const isLoanDisbursed = r.id === "LOAN_DISBURSED";
    const isNewLoanDisbursed = r.id === "NEW_LOAN_DISBURSED";
    const isDisbursementReport = r.id === "DISBURSEMENT_REPORT";
    const isTelecallerFollowup = r.id === "TELECALLER_FOLLOWUP_REPORT";
    const isRejectedReapply = r.id === "REJECTED_REAPPLY_TRACKER";
    const today = new Date().toISOString().slice(0, 10);
    let baseFilename = `FriendlySalary_${r.id.toLowerCase()}_${today}`;
    if (isLeadRejected) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Lead Rejected_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isCollectionReport) {
      const getIsoDate = (dStr: string) => {
        if (!dStr || dStr === "all") return today;
        const parts = String(dStr).split(/[-/]/);
        if (parts.length === 3) {
          if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
          if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
        }
        return String(dStr);
      };
      const startIso = getIsoDate(startDate);
      const endIso = getIsoDate(endDate || startDate);
      baseFilename = `Collection_Report_${startIso}_to_${endIso}`;
    } else if (isLoanClose) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Loan Close_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isCollectionInterestPrincipal) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Collection Interest + Principal_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isTotalRecovery) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Total Recovery_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isLeadTotal) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Lead Total_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isPreCollection) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
      baseFilename = `Pre Collection_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isCollectionAllocation) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Collection Allocation_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isCollection) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Collection_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isLoanDisbursedWithInterest) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Loan Disbursed with Interest_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isLoanDisbursed) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Loan Disbursed_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isNewLoanDisbursed) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `New Loan Disbursed_${startFmt} _ ${endFmt}_download_${ts}`;
    } else if (isDisbursementReport) {
      const formatDateDDMMYYYY = (dStr: string) => {
        if (!dStr || dStr === "all" || dStr === "2025-01-01") {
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
      baseFilename = `Disbursement Report_${startFmt} _ ${endFmt}_download_${ts}`;
    }

    try {
      const res = await fetch(url, {
        headers: getHeaders()
      });
      if (!res.ok) throw new Error(`Download HTTP error ${res.status}`);

      const disp = res.headers.get("content-disposition");
      let serverFilename = "";
      if (disp && disp.includes("filename=")) {
        const match = disp.match(/filename="?([^";]+)"?/);
        if (match && match[1]) serverFilename = match[1].trim();
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();

      if (format === "xlsx") {
        const outName = serverFilename || `${baseFilename}.xlsx`;
        // If server returned binary XLSX
        if (contentType.includes("spreadsheetml") || contentType.includes("octet-stream") || contentType.includes("excel")) {
          const blob = await res.blob();
          const excelBlob = new Blob([blob], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          });
          triggerBlobDownload(excelBlob, outName);
        } else {
          // Server returned CSV text -> parse and export genuine binary XLSX workbook
          const csvText = await res.text();
          const wb = XLSX.read(csvText, { type: "string" });
          XLSX.writeFile(wb, outName);
        }
        showToast(`✅ "${r.name}" downloaded in Excel (.xlsx) successfully!`);
      } else {
        // CSV format
        const outName = serverFilename || `${baseFilename}.csv`;
        const blob = await res.blob();
        triggerBlobDownload(blob, outName);
        showToast(`✅ "${r.name}" downloaded in CSV successfully!`);
      }
    } catch (err) {
      console.warn("Direct blob download failed, falling back to client-side report generator:", err);
      // Fallback: Generate file directly from current reportData if available
      if (reportData && reportData.headers && reportData.headers.length > 0) {
        const isDirect = isNewLoanDisbursed || isLoanDisbursed || isLoanClose || isCollectionReport || isCollection || isLeadRejected || isCollectionInterestPrincipal || isTotalRecovery || isLeadTotal || isPreCollection || isCollectionAllocation || isLoanDisbursedWithInterest || isTelecallerFollowup || isRejectedReapply;
        if (format === "xlsx") {
          const wb = XLSX.utils.book_new();
          const wsData = isDirect
            ? [
                reportData.headers,
                ...reportData.rows
              ]
            : [
                [`${r.name} - Generated on ${new Date().toLocaleDateString("en-IN")}`],
                [`Report ID: ${r.id} | Category: ${r.category} | Group: ${r.group}`],
                [],
                reportData.headers,
                ...reportData.rows
              ];
          const ws = XLSX.utils.aoa_to_sheet(wsData);

          // Apply auto-column widths so numbers never display as ###
          const colWidths = reportData.headers.map((h, colIdx) => {
            let maxLen = String(h).length;
            reportData.rows.forEach(r => {
              if (r[colIdx] !== undefined && r[colIdx] !== null) {
                const len = String(r[colIdx]).length;
                if (len > maxLen) maxLen = len;
              }
            });
            return { wch: Math.min(Math.max(maxLen + 4, 14), 45) };
          });
          ws['!cols'] = colWidths;

          let sheetTitle = "Report Data";
          if (isNewLoanDisbursed) sheetTitle = "New Loan Disbursed";
          else if (isLoanDisbursed) sheetTitle = "Loan Disbursed";
          else if (isLoanDisbursedWithInterest) sheetTitle = "Loan Disbursed with Interest";
          else if (isLoanClose) sheetTitle = "Loan Close";
          else if (isCollectionReport) sheetTitle = "Collection Report";
          else if (isCollection) sheetTitle = "Collection";
          else if (isLeadRejected) sheetTitle = "Lead Rejected";
          else if (isCollectionInterestPrincipal) sheetTitle = "Collection Interest + Principal";
          else if (isTotalRecovery) sheetTitle = "Total Recovery";
          else if (isLeadTotal) sheetTitle = "Lead Total";
          else if (isPreCollection) sheetTitle = "Pre Collection";
          else if (isCollectionAllocation) sheetTitle = "Collection Allocation";
          else if (isTelecallerFollowup) sheetTitle = "Telecaller Follow-Up";
          XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
          XLSX.writeFile(wb, `${baseFilename}.xlsx`);
          showToast(`✅ "${r.name}" downloaded in Excel (.xlsx) successfully!`);
        } else {
          const csvRows = isDirect
            ? [
                reportData.headers.map(h => `"${h}"`).join(","),
                ...reportData.rows.map(row => row.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
              ]
            : [
                `\uFEFF"${r.name} - Generated on ${new Date().toLocaleDateString("en-IN")}"`,
                `"Report ID: ${r.id} | Category: ${r.category} | Group: ${r.group}"`,
                "",
                reportData.headers.map(h => `"${h}"`).join(","),
                ...reportData.rows.map(row => row.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
              ];
          const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8" });
          triggerBlobDownload(blob, `${baseFilename}.csv`);
          showToast(`✅ "${r.name}" downloaded in CSV successfully!`);
        }
      } else {
        window.open(url, "_blank");
        showToast(`ℹ️ Opening download link in browser...`);
      }
    } finally {
      setDownloadingFormat(null);
    }
  };

  useEffect(() => {
    fetchCatalog();
    if (DEFAULT_REPORT_CATALOG.length > 0) {
      loadReportPreview(DEFAULT_REPORT_CATALOG[0], startDate, endDate);
    }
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
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 99999,
            background: "#0F172A",
            color: "#F8FAFC",
            padding: "12px 20px",
            borderRadius: 10,
            boxShadow: "0 10px 25px -5px rgba(0,0,0,0.3)",
            fontSize: "0.875rem",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 10,
            border: "1px solid #334155",
            animation: "fadeIn 0.2s ease",
          }}
        >
          <span>{toastMsg}</span>
        </div>
      )}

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

        {/* Custom Start & End Date Inputs with Apply */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="date"
            className="input"
            style={{ width: 140, padding: "6px 10px", fontSize: "0.78rem" }}
            value={startDate}
            onChange={(e) => {
              const val = e.target.value;
              setStartDate(val);
              setDatePreset("custom");
              if (activeReport && val && endDate) {
                loadReportPreview(activeReport, val, endDate);
              }
            }}
          />
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 500 }}>to</span>
          <input
            type="date"
            className="input"
            style={{ width: 140, padding: "6px 10px", fontSize: "0.78rem" }}
            value={endDate}
            onChange={(e) => {
              const val = e.target.value;
              setEndDate(val);
              setDatePreset("custom");
              if (activeReport && startDate && val) {
                loadReportPreview(activeReport, startDate, val);
              }
            }}
          />
          <button
            type="button"
            className="btn btn-sm btn-primary"
            style={{ fontSize: "0.75rem", padding: "5px 12px", fontWeight: 700 }}
            onClick={() => {
              if (activeReport) {
                loadReportPreview(activeReport, startDate, endDate);
              }
            }}
          >
            🔄 Apply Filter
          </button>
          {activeReport && (
            <button
              type="button"
              className="btn btn-sm"
              style={{
                fontSize: "0.75rem",
                padding: "5px 14px",
                fontWeight: 800,
                background: "#059669",
                color: "#FFFFFF",
                border: "none",
                borderRadius: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                cursor: downloadingFormat ? "not-allowed" : "pointer",
                boxShadow: "0 1px 3px rgba(5, 150, 105, 0.2)",
                opacity: downloadingFormat ? 0.75 : 1,
              }}
              disabled={downloadingFormat !== null}
              onClick={() => handleDownload(activeReport, "xlsx")}
              title={`Export ${activeReport.name} in Excel (.xlsx) format`}
            >
              {downloadingFormat === "xlsx" ? "⏳ Downloading..." : "📗 Download Excel"}
            </button>
          )}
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
                    boxShadow: isSelected ? "0 2px 8px rgba(13, 148, 136, 0.08)" : "0 1px 2px rgba(0,0,0,0.02)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 16 }}>{r.icon}</span>
                      <strong style={{ fontSize: "0.8125rem", color: isSelected ? "var(--primary)" : "var(--text-main)", fontWeight: 700 }}>
                        {r.name}
                      </strong>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{
                          fontSize: "0.625rem",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 6,
                          background: r.group === "GROUP_A" ? "var(--primary-subtle)" : "rgba(147, 51, 234, 0.08)",
                          color: r.group === "GROUP_A" ? "var(--primary)" : "#0f766e",
                        }}
                      >
                        {r.category}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownload(r, "xlsx");
                        }}
                        disabled={downloadingFormat !== null}
                        title={`Quick Download "${r.name}" in Excel (.xlsx)`}
                        style={{
                          background: isSelected ? "#059669" : "#F1F5F9",
                          color: isSelected ? "#FFFFFF" : "#059669",
                          border: "1px solid #CBD5E1",
                          borderRadius: 6,
                          cursor: downloadingFormat ? "not-allowed" : "pointer",
                          padding: "2px 7px",
                          fontSize: "0.7rem",
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 3,
                          transition: "all 0.15s ease",
                        }}
                        onMouseEnter={(e) => {
                          if (!downloadingFormat) {
                            e.currentTarget.style.background = "#059669";
                            e.currentTarget.style.color = "#FFFFFF";
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!downloadingFormat) {
                            e.currentTarget.style.background = isSelected ? "#059669" : "#F1F5F9";
                            e.currentTarget.style.color = isSelected ? "#FFFFFF" : "#059669";
                          }
                        }}
                      >
                        <span>📗</span>
                        <span style={{ fontSize: "0.65rem" }}>XLSX</span>
                      </button>
                    </div>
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
                    <span style={{ fontSize: 24 }}>{activeReport.icon}</span>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.0625rem", fontWeight: 800, color: "var(--text-main)" }}>
                        {activeReport.name}
                      </h3>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>
                        Report ID: <code style={{ color: "var(--primary)", fontWeight: 700 }}>{activeReport.id}</code> • Generated: {reportData?.generatedAt || formatToIST(new Date())}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions: Download Excel, CSV, Print */}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {/* Download Excel (.xlsx) Button */}
                  <button
                    type="button"
                    onClick={() => handleDownload(activeReport, "xlsx")}
                    disabled={downloadingFormat !== null}
                    className="btn btn-sm"
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 800,
                      background: "#059669",
                      color: "#FFFFFF",
                      border: "none",
                      borderRadius: 8,
                      padding: "7px 16px",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: downloadingFormat ? "not-allowed" : "pointer",
                      boxShadow: "0 2px 6px rgba(5, 150, 105, 0.25)",
                      transition: "all 0.15s ease",
                      opacity: downloadingFormat ? 0.75 : 1,
                    }}
                    onMouseEnter={(e) => {
                      if (!downloadingFormat) e.currentTarget.style.background = "#047857";
                    }}
                    onMouseLeave={(e) => {
                      if (!downloadingFormat) e.currentTarget.style.background = "#059669";
                    }}
                    title={`Download full ${activeReport.name} in institutional Excel (.xlsx) format`}
                  >
                    {downloadingFormat === "xlsx" ? (
                      <>
                        <span style={{ fontSize: "0.9rem" }}>⏳</span>
                        <span>Downloading Excel...</span>
                      </>
                    ) : (
                      <>
                        <span style={{ fontSize: "1.05rem" }}>📗</span>
                        <span>Download Excel (.xlsx)</span>
                      </>
                    )}
                  </button>

                  {/* Download CSV Button */}
                  <button
                    type="button"
                    onClick={() => handleDownload(activeReport, "csv")}
                    disabled={downloadingFormat !== null}
                    className="btn btn-ghost btn-sm"
                    style={{
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: "6px 12px",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      cursor: downloadingFormat ? "not-allowed" : "pointer",
                      background: "#FFFFFF",
                      opacity: downloadingFormat ? 0.75 : 1,
                    }}
                    title={`Download ${activeReport.name} in CSV format`}
                  >
                    {downloadingFormat === "csv" ? (
                      <>
                        <span>⏳ Exporting...</span>
                      </>
                    ) : (
                      <>
                        <span>📄</span>
                        <span>Download CSV</span>
                      </>
                    )}
                  </button>

                  {/* Print Action */}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: "0.75rem", padding: "6px 10px" }}
                    title="Print report preview"
                  >
                    🖨️ Print
                  </button>
                </div>
              </div>

              {/* Executive Summary Metrics Strip */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: 12,
                  padding: "14px 20px",
                  background: "#FAFAFA",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ padding: "8px 12px", background: "#FFFFFF", borderRadius: 8, border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Total Records</div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--text-main)", marginTop: 2 }}>
                    {tableRows.length.toLocaleString("en-IN")}
                  </div>
                </div>

                <div style={{ padding: "8px 12px", background: "#FFFFFF", borderRadius: 8, border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Total Volume (₹)</div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>
                    {fmt(reportData?.summaryStats?.totalAmount || 0)}
                  </div>
                </div>

                <div style={{ padding: "8px 12px", background: "#FFFFFF", borderRadius: 8, border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Avg Ticket Size (₹)</div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--text-main)", marginTop: 2 }}>
                    {tableRows.length > 0 && (reportData?.summaryStats?.totalAmount || 0) > 0
                      ? fmt(Math.round((reportData?.summaryStats?.totalAmount || 0) / tableRows.length))
                      : "—"}
                  </div>
                </div>

                <div style={{ padding: "8px 12px", background: "#FFFFFF", borderRadius: 8, border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700 }}>Detailed Attributes</div>
                  <div style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--primary)", marginTop: 2 }}>
                    {reportData?.headers?.length || 0} Columns
                  </div>
                </div>
              </div>

              {/* In-Table Search & Rows per page */}
              <div
                style={{
                  padding: "10px 20px",
                  background: "#FFFFFF",
                  borderBottom: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ position: "relative", minWidth: 260 }}>
                  <input
                    className="input"
                    style={{ padding: "6px 10px 6px 30px", fontSize: "0.78rem" }}
                    placeholder="Search across all fields..."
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

                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.78rem" }}>
                  <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>Rows per page:</span>
                  <RowsPerPageDropdown
                    value={rowsPerPage}
                    onChange={(val) => {
                      setRowsPerPage(val);
                      setCurrentPage(1);
                    }}
                    direction="down"
                  />
                </div>
              </div>

              {/* Data Table with Horizontal Scroll, Sticky Header & Sticky First Column */}
              <div className="table-responsive" style={{ maxHeight: 520, overflow: "auto", position: "relative" }}>
                {previewLoading ? (
                  <div style={{ textAlign: "center", padding: 50, color: "var(--text-muted)", fontSize: "0.875rem" }}>
                    Loading institutional report data...
                  </div>
                ) : (
                  <table className="admin-table" style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
                    <thead>
                      <tr>
                        {reportData?.headers.map((h, i) => (
                          <th
                            key={i}
                            style={{
                              position: "sticky",
                              top: 0,
                              zIndex: i === 0 ? 30 : 20,
                              left: i === 0 ? 0 : undefined,
                              background: "#F8FAFC",
                              boxShadow: i === 0 ? "2px 0 4px rgba(0,0,0,0.06)" : undefined,
                              whiteSpace: "nowrap",
                              padding: "10px 14px",
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              textTransform: "uppercase",
                              letterSpacing: "0.03em",
                              borderBottom: "2px solid var(--border)",
                            }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedRows.length === 0 ? (
                        <tr>
                          <td colSpan={reportData?.headers.length || 5} style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>
                            No matching records found for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        paginatedRows.map((r, rowIdx) => (
                          <tr key={rowIdx}>
                            {r.map((cell, colIdx) => {
                              const cellStr = String(cell || "");
                              const isFirst = colIdx === 0;
                              const isAmount = cellStr.startsWith("₹");
                              const isStatus =
                                ["DISBURSED", "Active", "Closed", "Settled", "SUCCESS", "REJECTED", "ON_HOLD", "NEW_LEAD", "TELECALLER", "CREDIT", "ACCOUNTS"].includes(cellStr) ||
                                cellStr.startsWith("DPD") ||
                                cellStr.includes("Prime") ||
                                cellStr.includes("Clear");

                              let badgeStyle: React.CSSProperties = {};
                              if (isStatus) {
                                if (cellStr.includes("DISBURSED") || cellStr.includes("Active") || cellStr.includes("SUCCESS") || cellStr.includes("Clear") || cellStr.includes("Prime")) {
                                  badgeStyle = { background: "#DCFCE7", color: "#15803D", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" };
                                } else if (cellStr.includes("REJECT") || cellStr.includes("HOLD") || cellStr.includes("Overdue") || cellStr.includes("High Risk")) {
                                  badgeStyle = { background: "#FEE2E2", color: "#B91C1C", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" };
                                } else {
                                  badgeStyle = { background: "#FEF3C7", color: "#B45309", padding: "2px 8px", borderRadius: 6, fontWeight: 700, fontSize: "0.72rem" };
                                }
                              }

                              return (
                                <td
                                  key={colIdx}
                                  style={{
                                    position: isFirst ? "sticky" : undefined,
                                    left: isFirst ? 0 : undefined,
                                    zIndex: isFirst ? 10 : undefined,
                                    background: isFirst ? "#FFFFFF" : undefined,
                                    boxShadow: isFirst ? "2px 0 4px rgba(0,0,0,0.04)" : undefined,
                                    whiteSpace: "nowrap",
                                    padding: "8px 14px",
                                    fontSize: "0.78rem",
                                    textAlign: isAmount ? "right" : "left",
                                    fontFamily: isFirst || isAmount ? "ui-monospace, monospace" : undefined,
                                    fontWeight: isAmount ? 700 : undefined,
                                    color: isAmount ? "#047857" : undefined,
                                    borderBottom: "1px solid var(--border-subtle)",
                                  }}
                                >
                                  {isStatus ? <span style={badgeStyle}>{cellStr}</span> : cellStr}
                                </td>
                              );
                            })}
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
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                  <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>
                    Showing <strong style={{ color: "var(--text-main)" }}>{(currentPage - 1) * rowsPerPage + 1}</strong> to <strong style={{ color: "var(--text-main)" }}>{Math.min(currentPage * rowsPerPage, tableRows.length)}</strong> of <strong style={{ color: "var(--primary)" }}>{tableRows.length}</strong> records
                  </span>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ color: "var(--text-muted)", fontWeight: 600 }}>Rows per page:</span>
                    <RowsPerPageDropdown
                      value={rowsPerPage}
                      onChange={(val) => {
                        setRowsPerPage(val);
                        setCurrentPage(1);
                      }}
                      direction="up"
                    />
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(1)}
                    style={{ fontSize: "0.72rem", padding: "4px 8px" }}
                  >
                    ⇤ First
                  </button>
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
                    Page {currentPage} of {totalPages}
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
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    style={{ fontSize: "0.72rem", padding: "4px 8px" }}
                  >
                    Last ⇥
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
