import React, { useEffect, useRef, useState, useMemo } from "react";
import { X, Eye, Download, Search as SearchIcon, RotateCcw, Building2, MapPin, UserCheck } from "lucide-react";
import { BLUE, GREEN, BLUE_DARK, GREEN_DARK } from "../app/data";
import type { Loan } from "../app/data";
import { LEAD_STAGES } from "../utils/constants";
import { toast } from "sonner";
import { apiFetch } from "../utils/api";
import { ReassignLeadModal } from "../components/leads/ReassignLeadModal";
import { canReassignLeads, isRejectedLeadLocked } from "../utils/helpers";

export function isLeadOpenForCalling(lead: any): boolean {
  if (!lead) return false;

  const stage = String(lead.stage || "").trim().toUpperCase();
  const status = String(lead.status || "").trim().toUpperCase();
  const fileStage = String(lead.fileStage || lead.file_stage || "").trim().toUpperCase();
  const telecallerStage = String(lead.telecallerStage || lead.telecaller_stage || "").trim().toUpperCase();
  const customerStatus = String(lead.customerStatus || lead.customer_status || "").trim().toUpperCase();
  const appStatus = String(lead.application_status || "").trim().toUpperCase();
  const rawStatus = String(lead.rawStatus || "").trim().toUpperCase();
  const leadTableStatus = String(lead.lead_table_status || "").trim().toUpperCase();

  const allStatusStrings = [stage, status, fileStage, telecallerStage, customerStatus, appStatus, rawStatus, leadTableStatus];

  // Helper to check if any status string contains a keyword
  const hasKeyword = (kw: string) => allStatusStrings.some(s => s.includes(kw));

  // 0. Exclude reloans (reloans bypass telecaller and route directly to Credit Underwriting)
  if (Boolean(lead.is_reloan) || Boolean(lead.reloan_cycle)) {
    return false;
  }

  // 1. Exclude if permanently rejected, dropped, closed, or fraud
  if (
    hasKeyword("REJECT") ||
    hasKeyword("DROP") ||
    hasKeyword("FRAUD") ||
    hasKeyword("BAN") ||
    hasKeyword("CLOSED") ||
    Boolean(lead.rejection) ||
    Boolean(lead.rejection_reasons) ||
    Boolean(lead.rejection_remarks) ||
    Boolean(lead.isPermanentBan) ||
    Boolean(lead.is_permanent_ban) ||
    Boolean(lead.rejected_at) ||
    Boolean(lead.rejectedAt) ||
    lead.fraudStatus === "REPORT_FRAUD" ||
    lead.fraud_status === "REPORT_FRAUD" ||
    lead.fraudStatus === "FRAUD"
  ) {
    return false;
  }

  // 2. Exclude if disbursed
  if (
    hasKeyword("DISBURS") ||
    Number(lead.disbursed || lead.disbursed_amount || 0) > 0 ||
    Boolean(lead.disbursed_at) ||
    Boolean(lead.disbursedAt)
  ) {
    return false;
  }

  // 3. Exclude if settled or closed
  if (
    hasKeyword("SETTLED") ||
    hasKeyword("CLOSED")
  ) {
    return false;
  }

  // 4. Exclude if already sent to Credit / FCU / Sanction / Agreement / eNACH / VKYC / Accounts / Approved / Collection / Completed
  if (
    hasKeyword("CREDIT") ||
    hasKeyword("SANCTION") ||
    hasKeyword("APPROV") ||
    hasKeyword("FCU") ||
    hasKeyword("FIELDVERIFICATION") ||
    hasKeyword("FI_COMPLETE") ||
    hasKeyword("CAM") ||
    hasKeyword("AGREEMENT") ||
    hasKeyword("ENACH") ||
    hasKeyword("NACH") ||
    hasKeyword("VIDEO_KYC") ||
    hasKeyword("VIDEO KYC") ||
    hasKeyword("VKYC") ||
    hasKeyword("ACCOUNT") ||
    hasKeyword("COLLECTION") ||
    hasKeyword("COMPLETED") ||
    hasKeyword("SUBMITTED TO REVIEW")
  ) {
    return false;
  }

  return true;
}

export function LeadsPage({
  onView,
  dynamicLeads,
  isLoading = false
}: {
  onView: (loan: Loan) => void;
  dynamicLeads: any[];
  isLoading?: boolean;
}) {
  // Top Filter States
  const [search, setSearch] = useState("");
  const [selectedLeadStage, setSelectedLeadStage] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [cityStateFilter, setCityStateFilter] = useState("ALL");
  const [kycFilter, setKycFilter] = useState<string>("ALL");
  const [salaryFilter, setSalaryFilter] = useState<string>("ALL");
  const [cibilFilter, setCibilFilter] = useState<string>("ALL");
  const [bankFilter, setBankFilter] = useState<string>("ALL");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [duplicateOnly, setDuplicateOnly] = useState(false);

  // Reassignment Modal State
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [reassignTargetLead, setReassignTargetLead] = useState<any>(null);

  // Pagination & Viewed Leads Tracking
  const [page, setPage] = useState(1);
  const [viewedLeads, setViewedLeads] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const stored = localStorage.getItem('friendlysalary_viewed_leads');
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });
  const PER_PAGE = 8;

  const isLeadUntouched = (lead: any): boolean => {
    if (!lead) return false;
    if (lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === "1" || lead.is_touched === 1 || lead.is_touched === true || Boolean(lead.viewed_at)) {
      return false;
    }
    const idKey = String(lead.id || '').trim();
    const numKey = String(lead.lead_number || lead.leadId || '').trim();
    if (idKey && viewedLeads.has(idKey)) return false;
    if (numKey && viewedLeads.has(numKey)) return false;
    return true;
  };

  const handleView = (lead: any) => {
    if (isRejectedLeadLocked(lead)) {
      onView(lead);
      return;
    }

    const idKey = String(lead?.id || '').trim();
    const numKey = String(lead?.lead_number || lead?.leadId || '').trim();
    const newSet = new Set(viewedLeads);
    if (idKey) newSet.add(idKey);
    if (numKey) newSet.add(numKey);
    setViewedLeads(newSet);
    try {
      localStorage.setItem('friendlysalary_viewed_leads', JSON.stringify(Array.from(newSet)));
    } catch (_) {}

    // Persist to database so is_viewed is permanent across all IDs and devices
    const targetId = lead?.id || lead?.lead_number || lead?.leadId;
    if (targetId) {
      lead.is_viewed = 1;
      lead.is_touched = 1;
      apiFetch(`/telecaller/lead/${targetId}/mark-viewed`, {
        method: 'POST'
      }).catch((err) => {
        console.warn('[LeadsPage] mark-viewed error:', err);
      });
    }

    onView(lead);
  };

  // Only open/active calling leads are listed in the Leads tab
  const allLeads = useMemo(() => {
    const seen = new Set();
    const list: any[] = [];
    (dynamicLeads || []).forEach(lead => {
      if (!isLeadOpenForCalling(lead)) return;
      const key = lead?.id || lead?.leadId || lead?.lead_number;
      if (key && !seen.has(key)) {
        seen.add(key);
        list.push(lead);
      } else if (!key) {
        list.push(lead);
      }
    });
    return list;
  }, [dynamicLeads]);

  const getLeadDisplayStage = (lead: any): string => {
    if (!lead) return "NEW_LEAD";
    const isUntouched = isLeadUntouched(lead);
    const rawStage = String(lead.stage || lead.status || lead.telecaller_stage || "NEW_LEAD").trim();
    if (rawStage === "NEW_LEAD" || rawStage === "NEW" || rawStage === "TELECALLER_PENDING" || rawStage === "PENDING" || rawStage === "New Lead" || rawStage === "new_lead" || rawStage === "new lead") {
      return isUntouched ? "NEW_LEAD" : "TELECALLER_PENDING";
    }
    return rawStage;
  };

  // Dynamic Cities & States from current dataset
  const dynamicCities = useMemo(() => {
    const set = new Set<string>();
    allLeads.forEach(l => {
      if (l.city) set.add(l.city.trim());
      if (l.state) set.add(l.state.trim());
    });
    return Array.from(set).sort();
  }, [allLeads]);

  // Dynamic Stages from current active leads dataset
  const dynamicStages = useMemo(() => {
    const defaultActive = [
      "NEW_LEAD",
      "TELECALLER_PENDING",
      "TELECALLER_IN_PROGRESS",
      "Follow Up",
      "Call Back",
      "On Hold",
      "In Review",
      "Not Interested",
      "Wrong Number",
      "Busy",
      "Number Not Reachable",
      "Duplicate"
    ];
    const foundStages = allLeads.map(l => getLeadDisplayStage(l)).filter(Boolean);
    return Array.from(new Set([...defaultActive, ...foundStages]));
  }, [allLeads, viewedLeads]);

  const PRIORITIES = ["ALL", "High", "Medium", "Low"];

  const STAGE_COLORS: Record<string, { bg: string; text: string; border: string; dot: string }> = {
    "Follow Up": { bg: "#eff6ff", text: BLUE_DARK, border: "#bfdbfe", dot: BLUE },
    "Call Back": { bg: "#f0fdf4", text: GREEN_DARK, border: "#bbf7d0", dot: GREEN },
    "Not Interested": { bg: "#fef2f2", text: "#b91c1c", border: "#fecaca", dot: "#ef4444" },
    "Wrong Number": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
    "Busy": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
    "Number Not Reachable": { bg: "#f3f4f6", text: "#4b5563", border: "#d1d5db", dot: "#6b7280" },
    "Duplicate": { bg: "#f5f3ff", text: "#6d28d9", border: "#ddd6fe", dot: "#8b5cf6" },
    "New Lead": { bg: "#eff6ff", text: BLUE_DARK, border: "#bfdbfe", dot: BLUE },
    "new lead": { bg: "#eff6ff", text: BLUE_DARK, border: "#bfdbfe", dot: BLUE },
    "new_lead": { bg: "#eff6ff", text: BLUE_DARK, border: "#bfdbfe", dot: BLUE },
    "NEW_LEAD": { bg: "#eff6ff", text: BLUE_DARK, border: "#bfdbfe", dot: BLUE },
    "SENT_TO_SANCTION": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0", dot: "#10b981" },
    "SENT TO SANCTION": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0", dot: "#10b981" },
    "Sent to Sanction": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0", dot: "#10b981" },
    "SANCTION_HOLD": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
    "SANCTION HOLD": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
    "Sanction Hold": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
    "CREDIT_HOLD": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
    "Credit Hold": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
    "Sent_to_fieldverification": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
    "Waive_fieldverification": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
    "Waive_fieldverificationl": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
    "Fi_complete": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
    "SENT_TO_CREDIT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
    "SENT TO CREDIT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
    "Sent to Credit": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
    "IN_REVIEW": { bg: "#fffbeb", text: "#92400e", border: "#fde68a", dot: "#d97706" },
    "SUBMITTED TO REVIEW": { bg: "#f0fdfa", text: "#86198f", border: "#f5d0fe", dot: "#d946ef" },
    "COMPLETED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
    "TELECALLER_COMPLETED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
    "APPROVED": { bg: "#eff6ff", text: "#1e40af", border: "#bfdbfe", dot: "#3b82f6" },
    "Approved": { bg: "#eff6ff", text: "#1e40af", border: "#bfdbfe", dot: "#3b82f6" },
    "SANCTIONED": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
    "PENDING": { bg: "#f8fafc", text: "#475569", border: "#cbd5e1", dot: "#64748b" },
    "Pending": { bg: "#f8fafc", text: "#475569", border: "#cbd5e1", dot: "#64748b" },
    "TELECALLER_PENDING": { bg: "#f8fafc", text: "#475569", border: "#cbd5e1", dot: "#64748b" },
    "TELECALLER_IN_PROGRESS": { bg: "#eff6ff", text: BLUE_DARK, border: "#bfdbfe", dot: BLUE },
    "On Hold": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
    "ON HOLD": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  };

  const duplicateKeys = useMemo(() => {
    const acc: Record<string, number> = {};
    allLeads.forEach(lead => {
      if (lead.mobile) acc[lead.mobile] = (acc[lead.mobile] || 0) + 1;
      if (lead.email) acc[lead.email] = (acc[lead.email] || 0) + 1;
      if (lead.pan_number) acc[lead.pan_number] = (acc[lead.pan_number] || 0) + 1;
    });
    return acc;
  }, [allLeads]);

  const stageCounts = useMemo(() => {
    const acc: Record<string, number> = {};
    allLeads.forEach(lead => {
      const stage = getLeadDisplayStage(lead);
      acc[stage] = (acc[stage] || 0) + 1;
    });
    return acc;
  }, [allLeads, viewedLeads]);

  // Robust Date Parser helper
  const parseLeadDate = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(dateStr)) {
      const [d, m, y] = dateStr.split("-").map(Number);
      return new Date(y, m - 1, d);
    }
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(dateStr)) {
      const [y, m, d] = dateStr.split("-").map(Number);
      return new Date(y, m - 1, d);
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
  };

  const filteredLeads = useMemo(() => {
    return allLeads.filter(l => {
      // 1. Stage filter
      if (selectedLeadStage) {
        const leadDisplayStage = getLeadDisplayStage(l);
        const leadStageNorm = leadDisplayStage.toUpperCase().replace(/[\s_-]+/g, "");
        const selNorm = String(selectedLeadStage).toUpperCase().replace(/[\s_-]+/g, "");
        if (leadStageNorm !== selNorm && !leadStageNorm.includes(selNorm) && !selNorm.includes(leadStageNorm)) {
          return false;
        }
      }

      // 2. Priority filter
      if (priorityFilter !== "ALL") {
        const p = (l.priority || "Medium").toLowerCase();
        if (p !== priorityFilter.toLowerCase()) return false;
      }

      // 3. City / State filter
      if (cityStateFilter !== "ALL") {
        const target = cityStateFilter.toLowerCase();
        const leadCity = (l.city || "").toLowerCase();
        const leadState = (l.state || "").toLowerCase();
        if (!leadCity.includes(target) && !leadState.includes(target)) {
          return false;
        }
      }

      // 4. KYC Status
      const hasAadhaar = Boolean(l.aadhaar_verified || l.aadhaar_number || l.ekyc?.aadhaar);
      const hasPan = Boolean(l.pan_verified || l.pan_number || l.ekyc?.pan);
      const hasSelfie = Boolean(l.selfie_path || l.ekyc?.selfie);
      if (kycFilter === "FULL_KYC" && (!hasAadhaar || !hasPan || !hasSelfie)) return false;
      if (kycFilter === "AADHAAR_ONLY" && !hasAadhaar) return false;
      if (kycFilter === "PAN_ONLY" && !hasPan) return false;
      if (kycFilter === "PENDING_KYC" && (hasAadhaar && hasPan && hasSelfie)) return false;

      // 5. Monthly Salary Bracket
      const salary = Number(String(l.monthly_income || l.salary || l.employment?.monthlyIncome || "0").replace(/[^0-9.]/g, ""));
      if (salaryFilter === "BELOW_25K" && (salary >= 25000 || salary === 0)) return false;
      if (salaryFilter === "25K_50K" && (salary < 25000 || salary > 50000)) return false;
      if (salaryFilter === "50K_1L" && (salary < 50000 || salary > 100000)) return false;
      if (salaryFilter === "ABOVE_1L" && salary < 100000) return false;

      // 6. Bureau Score Bracket (CRIF / CIBIL / Experian)
      const cibil = Number(l.crif_score || l.cibil_score || l.experian_score || l.creditBureau?.score || 0);
      if (cibilFilter === "750_PLUS" && cibil < 750) return false;
      if (cibilFilter === "700_749" && (cibil < 700 || cibil >= 750)) return false;
      if (cibilFilter === "600_699" && (cibil < 600 || cibil >= 700)) return false;
      if (cibilFilter === "BELOW_600" && (cibil >= 600 || cibil === 0)) return false;

      // 7. Bank Verification Status
      const isBankVerified = Boolean(l.bank_verified || l.banking?.verified || l.penny_drop_status === "SUCCESS");
      if (bankFilter === "VERIFIED" && !isBankVerified) return false;
      if (bankFilter === "PENDING" && isBankVerified) return false;

      // 8. Source Channel
      if (sourceFilter !== "ALL") {
        const src = (l.source || "").toLowerCase();
        if (!src.includes(sourceFilter.toLowerCase())) return false;
      }

      // 9. Date Range filter
      if (fromDate || toDate) {
        const leadDate = parseLeadDate(l.receivedOn || l.created_at || l.createdAt);
        if (leadDate) {
          if (fromDate) {
            const from = new Date(fromDate);
            from.setHours(0, 0, 0, 0);
            if (leadDate < from) return false;
          }
          if (toDate) {
            const to = new Date(toDate);
            to.setHours(23, 59, 59, 999);
            if (leadDate > to) return false;
          }
        }
      }

      // 10. Loan Amount Min / Max filter
      const amt = Number(String(l.loanAmount || l.loan_amount || "0").replace(/[^0-9.]/g, ""));
      if (minAmount && amt < Number(minAmount)) return false;
      if (maxAmount && amt > Number(maxAmount)) return false;

      // 11. Duplicate Lead filter
      if (duplicateOnly) {
        const isDup = (l.mobile && duplicateKeys[l.mobile] > 1) ||
          (l.email && duplicateKeys[l.email] > 1) ||
          (l.pan_number && duplicateKeys[l.pan_number] > 1);
        if (!isDup) return false;
      }

      return true;
    });
  }, [
    allLeads, selectedLeadStage, priorityFilter, cityStateFilter, kycFilter,
    salaryFilter, cibilFilter, bankFilter, sourceFilter, fromDate, toDate,
    minAmount, maxAmount, duplicateOnly, duplicateKeys
  ]);

  // Search Filter (Across Name, Lead Number, ID, Mobile, Email, City, State, PAN, Employer)
  const searchFiltered = useMemo(() => {
    if (!search.trim()) return filteredLeads;
    const q = search.toLowerCase().trim();
    return filteredLeads.filter(l => (
      (l.name && l.name.toLowerCase().includes(q)) ||
      (l.lead_number && l.lead_number.toLowerCase().includes(q)) ||
      (l.leadId && String(l.leadId).toLowerCase().includes(q)) ||
      (l.id && String(l.id).toLowerCase().includes(q)) ||
      (l.mobile && String(l.mobile).includes(q)) ||
      (l.city && l.city.toLowerCase().includes(q)) ||
      (l.state && l.state.toLowerCase().includes(q)) ||
      (l.email && l.email.toLowerCase().includes(q)) ||
      (l.pan_number && l.pan_number.toLowerCase().includes(q)) ||
      (l.company_name && l.company_name.toLowerCase().includes(q))
    ));
  }, [filteredLeads, search]);

  const sortedLeads = useMemo(() => {
    return [...searchFiltered].sort((a, b) => {
      const isANew = isLeadUntouched(a);
      const isBNew = isLeadUntouched(b);
      if (Number(isBNew) !== Number(isANew)) return Number(isBNew) - Number(isANew);

      const dateA = parseLeadDate(a.receivedOn || a.created_at)?.getTime() || 0;
      const dateB = parseLeadDate(b.receivedOn || b.created_at)?.getTime() || 0;
      if (dateA !== dateB) return dateB - dateA;
      return Number(b.id || 0) - Number(a.id || 0);
    });
  }, [searchFiltered, viewedLeads]);

  const totalPages = Math.ceil(sortedLeads.length / PER_PAGE);
  const paginated = sortedLeads.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const hasFilters = Boolean(
    search.trim() || selectedLeadStage || priorityFilter !== "ALL" ||
    cityStateFilter !== "ALL" || kycFilter !== "ALL" || salaryFilter !== "ALL" ||
    cibilFilter !== "ALL" || bankFilter !== "ALL" || sourceFilter !== "ALL" ||
    fromDate || toDate || minAmount || maxAmount || duplicateOnly
  );

  const rangeStart = sortedLeads.length ? (page - 1) * PER_PAGE + 1 : 0;
  const rangeEnd = Math.min(page * PER_PAGE, sortedLeads.length);

  const resetFilters = () => {
    setSearch("");
    setSelectedLeadStage(null);
    setPriorityFilter("ALL");
    setCityStateFilter("ALL");
    setKycFilter("ALL");
    setSalaryFilter("ALL");
    setCibilFilter("ALL");
    setBankFilter("ALL");
    setSourceFilter("ALL");
    setFromDate("");
    setToDate("");
    setMinAmount("");
    setMaxAmount("");
    setDuplicateOnly(false);
    setPage(1);
  };

  // CSV Export
  const handleExportCsv = () => {
    if (sortedLeads.length === 0) {
      toast.warning("No leads matching the current filters to export.");
      return;
    }
    const headers = ["Lead ID", "Name", "Mobile", "Email", "City", "Stage", "Source", "Loan Amount", "Received On"];
    const rows = sortedLeads.map(l => [
      `"${l.id || ''}"`,
      `"${l.name || ''}"`,
      `"${l.mobile || ''}"`,
      `"${l.email || ''}"`,
      `"${l.city || ''}"`,
      `"${l.stage || ''}"`,
      `"${l.source || ''}"`,
      `"${l.loanAmount || l.loan_amount || ''}"`,
      `"${l.receivedOn || ''}"`
    ]);
    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Friendly Salary_Leads_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${sortedLeads.length} leads to CSV successfully!`);
  };

  return (
    <div className="space-y-4 font-sans">

      {/* Top Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Open Leads", value: allLeads.length, color: "#0d9488" },
          { label: "Follow Up Pending", value: stageCounts["Follow Up"] || 0, color: "#1e1b4b" },
          { label: "Call Back Due", value: stageCounts["Call Back"] || 0, color: "#059669" },
          { label: "Other Follow-ups", value: Math.max(0, allLeads.length - ((stageCounts["Follow Up"] || 0) + (stageCounts["Call Back"] || 0))), color: "#f59e0b" },
        ].map(s => (
          <div key={s.label} className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl px-5 py-4 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] hover:shadow-[0_14px_30px_-6px_rgba(40,30,20,0.09)] hover:border-[#d8d0c2] hover:-translate-y-1 transition-all duration-300 relative overflow-hidden group cursor-default backdrop-blur-xs">
            <div className="absolute top-0 right-0 w-24 h-24 -mr-8 -mt-8 rounded-full bg-amber-500/5 blur-2xl group-hover:bg-amber-500/10 transition-all duration-500" />
            <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">{s.label}</p>
            <p className="text-2xl font-black mt-1 tracking-tight text-stone-900">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Expanded Multi-Filter Control Bar (All Options Direct on Top) */}
      <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-4 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] backdrop-blur-xs space-y-3">

        {/* Row 1: Core Search & Main Classifiers */}
        <div className="flex flex-wrap items-center gap-2.5">

          {/* Universal Search Box */}
          <div className="flex-1 min-w-[240px]">
            <div className="flex items-center gap-2 border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] focus-within:border-stone-400 focus-within:bg-white transition-all">
              <SearchIcon size={14} className="text-stone-400 shrink-0" />
              <input
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search by name, lead ID, mobile, PAN, company..."
                className="text-xs outline-hidden flex-1 bg-transparent text-stone-800 placeholder-stone-400 font-medium"
              />
              {search && (
                <button type="button" onClick={() => { setSearch(""); setPage(1); }} className="text-stone-400 hover:text-stone-600 cursor-pointer">
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* 1. Stage Dropdown */}
          <select
            value={selectedLeadStage || "ALL"}
            onChange={e => { setSelectedLeadStage(e.target.value === "ALL" ? null : e.target.value); setPage(1); }}
            className="min-w-[140px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">Filter by Stage</option>
            {dynamicStages.map(stage => (
              <option key={stage} value={stage}>{stage} ({stageCounts[stage] || 0})</option>
            ))}
          </select>

          {/* 2. Priority Dropdown */}
          <select
            value={priorityFilter}
            onChange={e => { setPriorityFilter(e.target.value); setPage(1); }}
            className="min-w-[125px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            {PRIORITIES.map(p => <option key={p} value={p}>{p === "ALL" ? "Lead Priority" : p}</option>)}
          </select>

          {/* 3. City / State Dropdown */}
          <select
            value={cityStateFilter}
            onChange={e => { setCityStateFilter(e.target.value); setPage(1); }}
            className="min-w-[130px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">City / State</option>
            {dynamicCities.map(item => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          {/* 4. KYC Status Dropdown */}
          <select
            value={kycFilter}
            onChange={e => { setKycFilter(e.target.value); setPage(1); }}
            className="min-w-[130px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">KYC Status</option>
            <option value="FULL_KYC">Full KYC Verified</option>
            <option value="AADHAAR_ONLY">Aadhaar Verified</option>
            <option value="PAN_ONLY">PAN Verified</option>
            <option value="PENDING_KYC">Pending KYC</option>
          </select>

          {/* 5. Salary Range Dropdown */}
          <select
            value={salaryFilter}
            onChange={e => { setSalaryFilter(e.target.value); setPage(1); }}
            className="min-w-[130px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">Salary Range</option>
            <option value="BELOW_25K">&lt; ₹25,000</option>
            <option value="25K_50K">₹25k - ₹50k</option>
            <option value="50K_1L">₹50k - ₹1 Lakh</option>
            <option value="ABOVE_1L">&gt; ₹1 Lakh</option>
          </select>
        </div>

        {/* Row 2: Credit, Dates, Loan Amount, Duplicates & Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#e8e3da]/60">

          {/* 6. CIBIL Score Dropdown */}
          <select
            value={cibilFilter}
            onChange={e => { setCibilFilter(e.target.value); setPage(1); }}
            className="min-w-[130px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">Bureau / CIBIL Score</option>
            <option value="750_PLUS">750+ (Excellent)</option>
            <option value="700_749">700 - 749 (Good)</option>
            <option value="600_699">600 - 699 (Fair)</option>
            <option value="BELOW_600">&lt; 600 (Sub-prime)</option>
          </select>

          {/* 7. Bank Verification Dropdown */}
          <select
            value={bankFilter}
            onChange={e => { setBankFilter(e.target.value); setPage(1); }}
            className="min-w-[125px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">Bank Status</option>
            <option value="VERIFIED">Verified</option>
            <option value="PENDING">Pending Verification</option>
          </select>

          {/* 8. Source Channel Dropdown */}
          <select
            value={sourceFilter}
            onChange={e => { setSourceFilter(e.target.value); setPage(1); }}
            className="min-w-[130px] text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-hidden font-medium cursor-pointer hover:border-stone-300 transition-all"
          >
            <option value="ALL">Source Channel</option>
            <option value="Desktop">Website - Laptop/Desktop</option>
            <option value="Mobile">Mobile Browser</option>
            <option value="Referral">Referral / Partner</option>
          </select>

          {/* 9. Date Range: From */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-stone-500 font-medium">From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={e => { setFromDate(e.target.value); setPage(1); }}
              className="text-xs border border-[#e8e3da] rounded-xl px-2.5 py-1.5 bg-[#fcfbf9] text-stone-800 outline-hidden cursor-pointer hover:border-stone-300 transition-all"
            />
          </div>

          {/* 10. Date Range: To */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-stone-500 font-medium">To:</span>
            <input
              type="date"
              value={toDate}
              onChange={e => { setToDate(e.target.value); setPage(1); }}
              className="text-xs border border-[#e8e3da] rounded-xl px-2.5 py-1.5 bg-[#fcfbf9] text-stone-800 outline-hidden cursor-pointer hover:border-stone-300 transition-all"
            />
          </div>

          {/* 11. Loan Amount Range: Min - Max */}
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              value={minAmount}
              onChange={e => { setMinAmount(e.target.value); setPage(1); }}
              placeholder="Min ₹"
              className="w-20 text-xs border border-[#e8e3da] rounded-xl px-2.5 py-1.5 bg-[#fcfbf9] text-stone-800 outline-hidden"
            />
            <span className="text-stone-300">-</span>
            <input
              type="number"
              min={0}
              value={maxAmount}
              onChange={e => { setMaxAmount(e.target.value); setPage(1); }}
              placeholder="Max ₹"
              className="w-20 text-xs border border-[#e8e3da] rounded-xl px-2.5 py-1.5 bg-[#fcfbf9] text-stone-800 outline-hidden"
            />
          </div>

          {/* 12. Duplicate Leads Checkbox */}
          <label className="flex items-center gap-1.5 text-xs text-stone-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={duplicateOnly}
              onChange={e => { setDuplicateOnly(e.target.checked); setPage(1); }}
              className="rounded-sm border-[#e8e3da] text-stone-800 focus:ring-stone-500 cursor-pointer"
            />
            Duplicate Leads
          </label>

          {/* Reset & Export Buttons */}
          <div className="ml-auto flex items-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 bg-rose-50/70 hover:bg-rose-100/70 cursor-pointer active:scale-95 transition-all"
              >
                <RotateCcw size={12} /> Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-xl border border-[#e8e3da] bg-stone-50/80 text-stone-700 hover:bg-[#FAF7F2] hover:border-stone-300 active:scale-95 shadow-2xs cursor-pointer transition-all"
            >
              <Download size={13} /> Export CSV
            </button>
          </div>

        </div>
      </div>

      {/* Main Leads Table Card */}
      <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl overflow-hidden shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] hover:shadow-[0_14px_30px_-6px_rgba(40,30,20,0.08)] transition-all duration-300">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-3.5 border-b border-[#e8e3da]/70 bg-gradient-to-r from-[#fbf9f5] via-white to-[#fbf9f5]">
          <div>
            <h3 className="text-base font-bold text-stone-900">New Leads</h3>
            <p className="text-xs text-stone-500 mt-0.5 font-medium">Manage new leads grouped by stage for faster follow-up and tracking.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200/80">
              {searchFiltered.length} leads
            </span>
            {Object.entries(stageCounts).map(([stage, count]) => {
              const isSelected = selectedLeadStage === stage;
              const col = STAGE_COLORS[stage] || STAGE_COLORS["Follow Up"];
              return (
                <button
                  key={stage}
                  onClick={() => { setSelectedLeadStage(isSelected ? null : stage); setPage(1); }}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer transition-all duration-200 active:scale-95 hover:opacity-90 shadow-2xs"
                  style={{
                    color: isSelected ? "white" : col.text,
                    backgroundColor: isSelected ? col.text : col.bg,
                    borderColor: isSelected ? col.text : col.border,
                  }}
                >
                  {stage}: {count}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[1040px]">
            <thead className="bg-[#f8f6f0]/90">
              <tr className="text-stone-600 border-b border-[#e8e3da]/80" style={{ backgroundColor: "#f8f6f0" }}>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">#</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Lead ID</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Name</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Contact</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">City</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Stage</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Source</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Received On</th>
                <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ece4]">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, index) => (
                  <tr key={`lead-skel-${index}`} className="animate-pulse bg-white">
                    <td className="px-4 py-3"><div className="h-4 w-4 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 bg-amber-100 rounded"></div></td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-28 bg-stone-200 rounded mb-1"></div>
                      <div className="h-3 w-16 bg-stone-100 rounded"></div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-24 bg-stone-200 rounded mb-1"></div>
                      <div className="h-3 w-32 bg-stone-100 rounded"></div>
                    </td>
                    <td className="px-4 py-3"><div className="h-4 w-16 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-6 w-20 bg-stone-200 rounded-full"></div></td>
                    <td className="px-4 py-3"><div className="h-4 w-14 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-8 w-14 bg-stone-200 rounded-lg"></div></td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <div className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center bg-stone-100 text-stone-400 mb-2.5">
                      <SearchIcon size={20} />
                    </div>
                    <p className="text-sm font-bold text-stone-800">No matching leads found</p>
                    <p className="text-xs text-stone-500 mt-1">Try changing the search term or adjusting filters.</p>
                    {hasFilters && (
                      <button
                        onClick={resetFilters}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-xl border border-stone-300 text-stone-700 bg-stone-50 hover:bg-stone-100 cursor-pointer active:scale-95 transition-all"
                      >
                        <RotateCcw size={12} /> Clear all filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginated.map((lead, i) => {
                  const isUntouched = isLeadUntouched(lead);
                  const displayStage = getLeadDisplayStage(lead);
                  const stageStyle = STAGE_COLORS[displayStage] || STAGE_COLORS["Follow Up"];
                  return (
                    <tr
                      key={`${lead.id || lead.lead_number || 'lead'}-${i}`}
                      onClick={() => handleView(lead)}
                      className={`group cursor-pointer transition-all duration-200 ${
                        isUntouched
                          ? "bg-amber-50/80 hover:bg-amber-100/70 border-l-4 border-l-amber-500 shadow-2xs font-semibold text-stone-900"
                          : "bg-white hover:bg-[#FAF7F2] border-l-4 border-l-transparent text-stone-800"
                      }`}
                    >
                      <td className="px-4 py-3 text-stone-400 font-semibold align-top">{(page - 1) * PER_PAGE + i + 1}</td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold whitespace-nowrap" style={{ color: BLUE }}>
                              {lead.lead_number || lead.leadId || `GP-LEAD-${lead.id}`}
                            </p>
                            {isUntouched && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white shadow-xs animate-pulse">
                                NEW
                              </span>
                            )}
                          </div>
                          {(lead.loan_id || lead.loanId) && (
                            <span className="inline-flex items-center w-fit rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-700 border border-emerald-200">
                              Loan ID: {lead.loan_id || lead.loanId}
                            </span>
                          )}
                          <span className="text-[10px] text-stone-400 font-mono">App #{lead.id}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className={`font-bold ${isUntouched ? "text-slate-950" : "text-stone-900"}`}>{lead.name}</p>
                          {(lead.is_cooling_reapplied || lead.previous_rejection) && (
                            <span 
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-[10px] font-black text-amber-900 shadow-2xs"
                              title={`Re-applied post 45-day cooling period. Previous Rejection: "${lead.previous_rejection_reason || lead.previous_rejection?.rejection_reason || 'Declined'}" (${lead.days_since_rejection || 45} days ago)`}
                            >
                              <RotateCcw size={10} className="text-amber-600" />
                              <span>Reapplied (Post 45D)</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5">{lead.city}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-semibold text-stone-700 whitespace-nowrap">{lead.mobile}</p>
                        <p className="text-[11px] text-stone-500 mt-1 max-w-[180px] truncate">{lead.email}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="text-stone-700 font-semibold">{lead.city}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border shadow-2xs"
                          style={{
                            backgroundColor: stageStyle.bg,
                            color: stageStyle.text,
                            borderColor: stageStyle.border
                          }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: stageStyle.dot }}></span>
                          {displayStage}
                        </span>
                        <div className="mt-1">
                          {Number(lead.crif_score || lead.cibil_score || lead.experian_score || 0) > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pink-50 text-pink-700 border border-pink-200 text-[10px] font-mono font-bold">
                              {[
                                Number(lead.crif_score || 0) > 0 ? `CRIF: ${lead.crif_score}` : null,
                                Number(lead.cibil_score || 0) > 0 ? `CIBIL: ${lead.cibil_score}` : null,
                                Number(lead.experian_score || 0) > 0 && Number(lead.crif_score || 0) <= 0 && Number(lead.cibil_score || 0) <= 0 ? `EXP: ${lead.experian_score}` : null
                              ].filter(Boolean).join(' | ')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 text-stone-500 border border-stone-200 text-[10px] font-mono font-bold">
                              {Number(lead.crif_score) === -1 || Number(lead.cibil_score) === -1
                                ? [
                                    Number(lead.crif_score) === -1 ? 'CRIF: -1' : null,
                                    Number(lead.cibil_score) === -1 ? 'CIBIL: -1' : null
                                  ].filter(Boolean).join(' | ')
                                : 'Bureau: N/A'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-stone-600 align-top whitespace-nowrap">
                        {(() => {
                          const s = lead.source || '';
                          if (!s || /dsa/i.test(s)) return 'Website (Direct Application)';
                          return s;
                        })()}
                      </td>
                      <td className="px-4 py-3 text-stone-600 whitespace-nowrap align-top">{lead.receivedOn}</td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleView(lead);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-white text-xs font-bold bg-gradient-to-r from-teal-600 to-emerald-700 shadow-md hover:brightness-110 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
                          >
                            <Eye size={13} /> <span>View</span>
                          </button>
                          {canReassignLeads() && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReassignTargetLead(lead);
                                setReassignModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                              title={lead.assigned_to ? "Reassign this lead to another telecaller" : "Assign this lead to a telecaller"}
                            >
                              <UserCheck size={12} />
                              <span>{lead.assigned_to ? "Reassign" : "Assign"}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-[#e8e3da]/70 bg-[#faf8f4]">
            <span className="text-xs text-stone-500 font-medium">
              Showing {rangeStart}-{rangeEnd} of {searchFiltered.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1.5 rounded-xl text-xs border border-[#e8e3da] disabled:opacity-40 text-stone-700 hover:bg-white active:scale-95 transition-all cursor-pointer"
              >
                Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`w-8 h-8 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 cursor-pointer ${p === page ? "bg-stone-900 text-white shadow-xs" : "text-stone-700 hover:bg-[#f2ece2]"}`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-3 py-1.5 rounded-xl text-xs border border-[#e8e3da] disabled:opacity-40 text-stone-700 hover:bg-white active:scale-95 transition-all cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Reassign Lead Modal */}
      {reassignTargetLead && (
        <ReassignLeadModal
          isOpen={reassignModalOpen}
          onClose={() => {
            setReassignModalOpen(false);
            setReassignTargetLead(null);
          }}
          loan={reassignTargetLead}
          onSuccess={() => {
            window.dispatchEvent(new CustomEvent('refresh-leads'));
          }}
        />
      )}
    </div>
  );
}
