import { useState, useMemo, useEffect } from "react";
import { Search, Filter, Download, Eye, CalendarDays, X, ArrowUpDown, UserCheck, RotateCcw } from "lucide-react";
import { allLoans, BLUE, GREEN, BLUE_DARK, GREEN_DARK } from "./data";
import type { Loan, LoanStatus } from "./data";
import { ReassignLeadModal } from "../components/leads/ReassignLeadModal";
import { canReassignLeads } from "../utils/helpers";

const STATUS_STYLE: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  "PENDING": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  "TELECALLER_PENDING": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  "TELECALLER_IN_PROGRESS": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "NEW_LEAD": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "NEW LEAD": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "SENT TO CREDIT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "SENT_TO_CREDIT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "SENT_TO_CREDIT_BY_FCU": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "CREDIT_IN_PROGRESS": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "CREDIT_APPROVED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "SENT TO SANCTION": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0", dot: "#10b981" },
  "SENT_TO_SANCTION": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0", dot: "#10b981" },
  "SANCTION_HOLD": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
  "SANCTION HOLD": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
  "CREDIT_HOLD": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  "CREDIT HOLD": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  "Sent_to_fieldverification": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
  "Waive_fieldverification": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
  "Waive_fieldverificationl": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
  "Fi_complete": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "PROCEED_TO_CAM": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "CAM_SAVED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "APPROVED": { bg: "#eff6ff", text: "#1e40af", border: "#bfdbfe", dot: "#3b82f6" },
  "DISBURSED": { bg: "#f0fdf4", text: "#047857", border: "#bbf7d0", dot: "#10b981" },
  "REJECTED": { bg: "#f0fdfa", text: "#be123c", border: "#fecdd3", dot: "#0d9488" },
  "CLOSED": { bg: "#f8fafc", text: "#475569", border: "#e2e8f0", dot: "#94a3b8" },
  "DOCUMENT PENDING": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" },
  "UNDER REVIEW": { bg: "#f0fdfa", text: "#86198f", border: "#f5d0fe", dot: "#d946ef" },
  "SUBMITTED TO REVIEW": { bg: "#f0fdfa", text: "#86198f", border: "#f5d0fe", dot: "#d946ef" },
  "COMPLETED": { bg: "#ecfdf5", text: "#059669", border: "#a7f3d0", dot: "#10b981" },
  "TELECALLER_COMPLETED": { bg: "#ecfdf5", text: "#059669", border: "#a7f3d0", dot: "#10b981" },
  "SANCTIONED": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
  "SANCTION_SENT": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
  "SANCTION_ACCEPTED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "AGREEMENT_SENT": { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" },
  "AGREEMENT_ACCEPTED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "ENACH_PENDING": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  "ENACH_ACTIVE": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "ENACH_COMPLETED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "VIDEO_KYC": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "VIDEO_KYC_SENT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "VIDEO_KYC_APPROVED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0", dot: "#10b981" },
  "VIDEO_KYC_PENDING": { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" },
  "VKYC": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe", dot: "#3b82f6" },
  "SENT_TO_ACCOUNTS": { bg: "#f0fdf4", text: "#047857", border: "#bbf7d0", dot: "#10b981" },
};

function StatusBadge({ status }: { status: string }) {
  const normalized = String(status || '').toUpperCase();
  const style = STATUS_STYLE[normalized] || { bg: "#f8fafc", text: "#475569", border: "#e2e8f0", dot: "#94a3b8" };
  return (
    <span
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap border shadow-2xs"
      style={{ backgroundColor: style.bg, color: style.text, borderColor: style.border }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: style.dot }}></span>
      {status}
    </span>
  );
}

function MetricChip({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="rounded-2xl bg-white/95 border border-[#e8e3da]/80 p-4.5 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] hover:shadow-[0_14px_30px_-6px_rgba(40,30,20,0.09)] hover:border-[#d8d0c2] hover:-translate-y-1 transition-all duration-300 relative overflow-hidden group cursor-default backdrop-blur-xs">
      <div className="absolute top-0 right-0 w-24 h-24 -mr-8 -mt-8 rounded-full bg-amber-500/5 blur-2xl group-hover:bg-amber-500/10 transition-all duration-500" />
      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-black text-stone-900 tracking-tight">{value}</p>
    </div>
  );
}

interface Props {
  filter?: LoanStatus | null | string;
  title: string;
  onView: (loan: Loan) => void;
  loansData?: any[];
  isLoading?: boolean;
}

type SortKey = "id" | "name" | "mobile" | "loanAmount" | "branch" | "status" | "appliedOn";
type SortDirection = "asc" | "desc";

const TABLE_COLUMNS: { label: string; sortKey?: SortKey }[] = [
  { label: "#" },
  { label: "Application", sortKey: "id" },
  { label: "Borrower", sortKey: "name" },
  { label: "Contact", sortKey: "mobile" },
  { label: "Loan Details", sortKey: "loanAmount" },
  { label: "Assigned RM", sortKey: "branch" },
  { label: "Status", sortKey: "status" },
  { label: "Applied", sortKey: "appliedOn" },
  { label: "Action" },
];

function parseDisplayDate(value: any) {
  if (!value || typeof value !== "string") return null;
  const parts = value.split("-");
  if (parts.length !== 3) return null;
  const nums = parts.map(Number);
  const [day, month, year] = nums[0] > 1900 ? [nums[2], nums[1], nums[0]] : nums;
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatAppliedDate(value: any) {
  if (!value) return "—";
  const parsed = parseDisplayDate(String(value));
  if (!parsed) return String(value);
  return `${String(parsed.getDate()).padStart(2, "0")} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`;
}

function getInitials(name: any) {
  if (!name || typeof name !== "string") return "GP";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join("") || "GP";
}

function getSortValue(loan: any, key: SortKey) {
  if (key === "loanAmount") return Number(loan.loanAmount || 0);
  if (key === "appliedOn") return parseDisplayDate(loan.appliedOn || loan.receivedOn)?.getTime() ?? 0;
  const val = loan[key];
  if (val === null || val === undefined) return "";
  return String(val).toLowerCase();
}

function isWithinDateRange(value: any, fromDate?: string, toDate?: string) {
  const parsed = parseDisplayDate(String(value || ""));
  if (!parsed) return true;
  if (fromDate) {
    const from = parseDisplayDate(fromDate);
    if (from && parsed < from) return false;
  }
  if (toDate) {
    const to = parseDisplayDate(toDate);
    if (to && parsed > to) return false;
  }
  return true;
}

export default function LoanListPage({ filter, title, onView, loansData, isLoading = false }: Props) {
  const [search, setSearch] = useState("");
  const [purposeFilter, setPurposeFilter] = useState("ALL");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("appliedOn");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("");
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [reassignTargetLoan, setReassignTargetLoan] = useState<any>(null);
  const PER_PAGE = 8;

  useEffect(() => {
    setPage(1);
    setSelectedStatusFilter("");
  }, [filter]);

  const loans = useMemo(() => {
    const dataSource = loansData || [];
    let list = filter ? dataSource.filter(l => {
      const s = String(l.status || "").toUpperCase();
      const stage = String(l.stage || "").toUpperCase();
      const rawStage = String(l.telecallerStage || l.fileStage || "").toUpperCase();
      const cs = String(l.customer_status || l.customerStatus || "").toUpperCase();

      const isRejected = Boolean(
        s.includes("REJECT") ||
        s.includes("DROP") ||
        s.includes("FRAUD") ||
        s.includes("CANCEL") ||
        s === "CLOSED" ||
        s.includes("CLOSED") ||
        stage.includes("REJECT") ||
        stage.includes("DROP") ||
        stage.includes("FRAUD") ||
        stage.includes("CLOSED") ||
        rawStage.includes("REJECT") ||
        rawStage.includes("CLOSED") ||
        cs.includes("REJECT") ||
        cs.includes("CLOSED") ||
        Boolean(l.rejection) ||
        Boolean(l.rejection_reasons) ||
        Boolean(l.rejection_remarks) ||
        Boolean(l.isPermanentBan) ||
        Boolean(l.is_permanent_ban) ||
        Boolean(l.rejected_at) ||
        Boolean(l.rejectedAt) ||
        l.fraudStatus === "REPORT_FRAUD" ||
        l.fraud_status === "REPORT_FRAUD"
      );

      const isDisbursed = !isRejected && Boolean(
        s.includes("DISBURS") ||
        s === "SETTLED" ||
        stage.includes("DISBURS") ||
        rawStage.includes("DISBURS") ||
        (Number(l.disbursed || l.disbursed_amount || 0) > 0) ||
        Boolean(l.disbursed_at)
      );

      const isApproved = !isRejected && !isDisbursed && Boolean(
        s.includes("APPROV") ||
        s.includes("SANCTION") ||
        s.includes("CREDIT") ||
        s.includes("AGREEMENT") ||
        s.includes("CAM") ||
        s.includes("ACCOUNT") ||
        s.includes("VIDEO_KYC") ||
        s.includes("VIDEO KYC") ||
        s.includes("VKYC") ||
        s.includes("ENACH") ||
        s.includes("NACH") ||
        s.includes("FCU") ||
        s === "SENT_TO_CREDIT" ||
        s === "SENT TO CREDIT" ||
        s === "SENT_TO_CREDIT_BY_FCU" ||
        s === "CREDIT_APPROVED" ||
        s === "FCU_APPROVED" ||
        s === "SANCTIONED" ||
        s === "PROCEED_TO_CAM" ||
        s === "CAM_SAVED" ||
        s === "SANCTION_SENT" ||
        s === "SANCTION_ACCEPTED" ||
        s === "AGREEMENT_SENT" ||
        s === "AGREEMENT_ACCEPTED" ||
        s === "VIDEO_KYC_SENT" ||
        s === "VIDEO_KYC_APPROVED" ||
        s === "VIDEO_KYC_PENDING" ||
        s === "ENACH_PENDING" ||
        s === "ENACH_ACTIVE" ||
        s === "SENT_TO_ACCOUNTS" ||
        stage.includes("APPROV") ||
        stage.includes("SANCTION") ||
        stage.includes("CREDIT") ||
        stage.includes("AGREEMENT") ||
        stage.includes("VIDEO_KYC") ||
        stage.includes("VIDEO KYC") ||
        stage.includes("VKYC") ||
        stage.includes("ENACH") ||
        stage.includes("NACH") ||
        stage.includes("FCU") ||
        rawStage.includes("CREDIT") ||
        rawStage.includes("FCU") ||
        rawStage.includes("VIDEO_KYC") ||
        rawStage.includes("VKYC") ||
        rawStage === "SUBMITTED TO REVIEW" ||
        cs.includes("CREDIT") ||
        cs.includes("APPROV") ||
        cs.includes("SANCTION") ||
        cs.includes("VIDEO_KYC") ||
        cs.includes("VKYC") ||
        cs.includes("ENACH")
      );

      if (filter === "REJECTED") return isRejected;
      if (isRejected) return false;

      if (filter === "DISBURSED") return isDisbursed;
      if (isDisbursed) return false;

      if (filter === "APPROVED" || filter === "SENT TO CREDIT") return isApproved;
      if (filter === "PENDING") return !isApproved && !isRejected && !isDisbursed;
      return s === filter;
    }) : dataSource;
    
    if (selectedStatusFilter) list = list.filter(l => l.status === selectedStatusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(l =>
        (l.name && String(l.name).toLowerCase().includes(q)) ||
        (l.id !== undefined && l.id !== null && String(l.id).toLowerCase().includes(q)) ||
        (l.leadId !== undefined && l.leadId !== null && String(l.leadId).toLowerCase().includes(q)) ||
        (l.loanNo !== undefined && l.loanNo !== null && String(l.loanNo).toLowerCase().includes(q)) ||
        (l.mobile && String(l.mobile).toLowerCase().includes(q)) ||
        (l.phone && String(l.phone).toLowerCase().includes(q)) ||
        (l.city && String(l.city).toLowerCase().includes(q)) ||
        (l.email && String(l.email).toLowerCase().includes(q))
      );
    }
    if (purposeFilter !== "ALL") list = list.filter(l => l.purpose === purposeFilter);
    if (branchFilter !== "ALL") list = list.filter(l => l.branch === branchFilter);
    if (fromDate || toDate) list = list.filter(l => isWithinDateRange(l.appliedOn || l.receivedOn, fromDate, toDate));
    return [...list].sort((a, b) => {
      const aValue = getSortValue(a, sortKey);
      const bValue = getSortValue(b, sortKey);
      if (aValue < bValue) return sortDirection === "asc" ? -1 : 1;
      if (aValue > bValue) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
  }, [filter, search, purposeFilter, branchFilter, fromDate, toDate, sortKey, sortDirection, selectedStatusFilter, loansData]);

  const totalPages = Math.max(1, Math.ceil(loans.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paginated = loans.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const dataSource = loansData || allLoans;
  const purposes = ["ALL", ...Array.from(new Set(dataSource.map(l => l.purpose).filter(Boolean)))];
  const branches = ["ALL", ...Array.from(new Set(dataSource.map(l => l.branch).filter(Boolean)))];

  const totalAmt = loans.reduce((s, l) => s + (Number(l.loanAmount) || 0), 0);
  const disbAmt = loans.filter(l => l.status === "DISBURSED").reduce((s, l) => s + (Number(l.disbursed) || 0), 0);
  const statusCounts = loans.reduce<Record<string, number>>((acc, loan) => {
    if (loan.status) {
      acc[loan.status] = (acc[loan.status] || 0) + 1;
    }
    return acc;
  }, {});
  const hasFilters = Boolean(search.trim() || purposeFilter !== "ALL" || branchFilter !== "ALL" || fromDate || toDate || selectedStatusFilter);
  const rangeStart = loans.length ? (page - 1) * PER_PAGE + 1 : 0;
  const rangeEnd = Math.min(page * PER_PAGE, loans.length);

  const resetFilters = () => {
    setSearch("");
    setPurposeFilter("ALL");
    setBranchFilter("ALL");
    setFromDate("");
    setToDate("");
    setSelectedStatusFilter(null);
    setPage(1);
  };

  const toggleSort = (key: SortKey) => {
    setSortKey(current => {
      if (current === key) {
        setSortDirection(direction => direction === "asc" ? "desc" : "asc");
        return current;
      }
      setSortDirection(key === "appliedOn" || key === "loanAmount" ? "desc" : "asc");
      return key;
    });
    setPage(1);
  };

  return (
    <div className="space-y-3">

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricChip label="Total Records" value={String(loans.length)} accent={BLUE} />
        <MetricChip label="Total Loan Amount" value={`₹${(totalAmt / 100000).toFixed(1)}L`} accent={BLUE_DARK} />
        <MetricChip label="Disbursed Amount" value={`₹${(disbAmt / 100000).toFixed(1)}L`} accent={GREEN_DARK} />
        <MetricChip label="Avg Ticket Size" value={loans.length ? `₹${Math.round(totalAmt / loans.length).toLocaleString("en-IN")}` : "—"} accent="#6b7280" />
      </div>

      {/* Filters Row */}
      <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-4 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] backdrop-blur-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[260px] border border-[#e8e3da] rounded-xl px-4 py-2.5 bg-[#fcfbf9] focus-within:border-stone-400 focus-within:bg-white transition-all">
            <Search size={15} className="text-stone-400 flex-shrink-0" />
            <input
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by name, app no, mobile, city..."
              className="text-xs outline-none flex-1 bg-transparent text-stone-800 placeholder-stone-400 font-medium"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={13} className="text-stone-400" />
            <select
              value={purposeFilter}
              onChange={e => { setPurposeFilter(e.target.value); setPage(1); }}
              className="text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-none hover:border-stone-300 font-medium transition-all cursor-pointer"
            >
              {purposes.map(p => <option key={p}>{p === "ALL" ? "All Purposes" : p}</option>)}
            </select>
            <select
              value={branchFilter}
              onChange={e => { setBranchFilter(e.target.value); setPage(1); }}
              className="text-xs border border-[#e8e3da] rounded-xl px-3 py-2 bg-[#fcfbf9] text-stone-800 outline-none hover:border-stone-300 font-medium transition-all cursor-pointer"
            >
              {branches.map(b => <option key={b}>{b === "ALL" ? "All Branches" : b}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays size={13} className="text-stone-400" />
            <label className="text-xs text-stone-600 font-medium">From
              <input type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); setPage(1); }} className="ml-1.5 border border-[#e8e3da] rounded-xl px-2.5 py-1.5 text-xs text-stone-800 bg-[#fcfbf9] outline-none hover:border-stone-300 transition-all cursor-pointer" />
            </label>
            <label className="text-xs text-stone-600 font-medium">To
              <input type="date" value={toDate} onChange={e => { setToDate(e.target.value); setPage(1); }} className="ml-1.5 border border-[#e8e3da] rounded-xl px-2.5 py-1.5 text-xs text-stone-800 bg-[#fcfbf9] outline-none hover:border-stone-300 transition-all cursor-pointer" />
            </label>
          </div>
          {hasFilters && (
            <button onClick={resetFilters} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-rose-200 text-rose-600 bg-rose-50/70 hover:bg-rose-100/70 active:scale-95 transition-all cursor-pointer">
              <X size={13} /> Reset
            </button>
          )}
          <button className="flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#e8e3da] text-stone-700 bg-stone-50/80 hover:bg-[#FAF7F2] hover:border-stone-300 active:scale-95 transition-all cursor-pointer">
            <Download size={13} /> Export
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl overflow-hidden shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] hover:shadow-[0_14px_30px_-6px_rgba(40,30,20,0.08)] transition-all duration-300">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-6 py-4 border-b border-[#e8e3da]/70 bg-gradient-to-r from-[#fbf9f5] via-white to-[#fbf9f5]">
          <div>
            <h3 className="text-lg md:text-xl font-extrabold text-stone-900">{title}</h3>
            <p className="text-xs text-stone-500 mt-0.5 font-medium">Application queue grouped for faster review and cleaner scanning.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200/80">{loans.length} records</span>
            {Object.entries(statusCounts).slice(0, 5).map(([status, count]) => (
              <button key={status}
                onClick={() => { setSelectedStatusFilter(selectedStatusFilter === status ? null : status); setPage(1); }}
                className="text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer transition-all duration-200 active:scale-95 hover:opacity-90 shadow-2xs"
                style={{
                  color: selectedStatusFilter === status ? "white" : (STATUS_STYLE[status] || STATUS_STYLE.CLOSED).text,
                  backgroundColor: selectedStatusFilter === status ? (STATUS_STYLE[status] || STATUS_STYLE.CLOSED).text : (STATUS_STYLE[status] || STATUS_STYLE.CLOSED).bg,
                  borderColor: selectedStatusFilter === status ? (STATUS_STYLE[status] || STATUS_STYLE.CLOSED).text : (STATUS_STYLE[status] || STATUS_STYLE.CLOSED).border,
                }}>
                {status}: {count}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1040px] border-separate border-spacing-0">
            <thead className="bg-[#f8f6f0]/90">
              <tr className="text-stone-600 border-b border-[#e8e3da]/80 sticky top-0 z-10" style={{ backgroundColor: "#f8f6f0" }}>
                {TABLE_COLUMNS.map(column => (
                  <th key={column.label} className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-stone-500 whitespace-nowrap">
                    {column.sortKey ? (
                      <button
                        onClick={() => column.sortKey && toggleSort(column.sortKey)}
                        className="inline-flex items-center gap-1 uppercase transition-colors hover:text-stone-900"
                        style={{ color: sortKey === column.sortKey ? BLUE_DARK : undefined }}
                      >
                        {column.label}
                        <ArrowUpDown size={11} className={sortKey === column.sortKey ? "text-amber-600" : "text-stone-400"} />
                        {sortKey === column.sortKey && <span className="text-[10px]">{sortDirection}</span>}
                      </button>
                    ) : (
                      <span>{column.label}</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ece4]">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, index) => (
                  <tr key={`app-skel-${index}`} className="animate-pulse bg-white">
                    <td className="px-5 py-4"><div className="h-4 w-4 bg-stone-200 rounded"></div></td>
                    <td className="px-5 py-4">
                      <div className="h-4 w-20 bg-amber-100 rounded mb-1"></div>
                      <div className="h-3 w-16 bg-stone-100 rounded"></div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-stone-200 shrink-0"></div>
                        <div>
                          <div className="h-4 w-28 bg-stone-200 rounded mb-1"></div>
                          <div className="h-3 w-16 bg-stone-100 rounded"></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-24 bg-stone-200 rounded mb-1"></div>
                      <div className="h-3 w-32 bg-stone-100 rounded"></div>
                    </td>
                    <td className="px-4 py-3"><div className="h-4 w-20 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-4 w-16 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-6 w-20 bg-stone-200 rounded-full"></div></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 bg-stone-200 rounded"></div></td>
                    <td className="px-4 py-3"><div className="h-8 w-14 bg-stone-200 rounded-lg"></div></td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <div className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center bg-stone-100 text-stone-400 mb-2.5">
                      <Search size={20} />
                    </div>
                    <p className="text-sm font-bold text-stone-800">No records found</p>
                    <p className="text-xs text-stone-500 mt-1">Try changing the search term or filters.</p>
                  </td>
                </tr>
              ) : (
                paginated.map((loan, i) => (
                  <tr key={loan.id ?? loan.leadId ?? i}
                    className="group cursor-pointer transition-colors duration-200 hover:bg-[#FAF7F2] bg-white text-stone-800"
                    onClick={() => onView(loan)}
                  >
                    <td className="px-5 py-4 text-stone-400 font-semibold align-top">{(page - 1) * PER_PAGE + i + 1}</td>
                    <td className="px-5 py-4 align-top">
                      <p className="font-bold whitespace-nowrap" style={{ color: BLUE }}>{loan.id ?? loan.loanNo ?? '—'}</p>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-stone-500">
                        <span>Lead {loan.leadId ?? loan.id ?? '—'}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 align-top">
                      <div className="flex items-center gap-3 min-w-[180px]">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-sm" style={{ background: `linear-gradient(135deg, ${BLUE}, ${GREEN})` }}>
                          {getInitials(loan.name)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-stone-900 whitespace-nowrap">{loan.name || 'Unknown'}</p>
                            {(loan.is_cooling_reapplied || loan.previous_rejection) && (
                              <span 
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-[10px] font-black text-amber-900 shadow-2xs"
                                title={`Re-applied post 45-day cooling period. Previous Rejection: "${loan.previous_rejection_reason || loan.previous_rejection?.rejection_reason || 'Declined'}" (${loan.days_since_rejection || 45} days ago)`}
                              >
                                <RotateCcw size={10} className="text-amber-600" />
                                <span>Reapplied (Post 45D)</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-stone-500 mt-0.5">{loan.city || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-stone-700 whitespace-nowrap">{loan.mobile || loan.phone || '—'}</p>
                      <p className="text-[11px] text-stone-500 mt-1 max-w-[180px] truncate">{loan.email || '—'}</p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-bold text-stone-900 whitespace-nowrap">₹{Number(loan.loanAmount || 0).toLocaleString("en-IN")}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-medium">{loan.purpose || 'Personal'}</span>
                        <span className="text-[11px] text-stone-500">{loan.tenure || 30}d / 1%/day</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-semibold text-stone-800 whitespace-nowrap">{(loan as any).assigned_agent_name || loan.rm || 'Unassigned'}</p>
                        {canReassignLeads() && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setReassignTargetLoan(loan);
                              setReassignModalOpen(true);
                            }}
                            className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold px-1.5 py-0.5 rounded-md hover:bg-indigo-50 cursor-pointer transition border border-transparent hover:border-indigo-200"
                            title={Number((loan as any).assigned_to) ? "Reassign to another telecaller" : "Assign to telecaller"}
                          >
                            {Number((loan as any).assigned_to) ? "Reassign" : "Assign"}
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">Telecaller Officer</p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StatusBadge status={loan.status || 'PENDING'} />
                      <p className="text-[11px] text-stone-500 mt-1">
                        {(!loan.source || /dsa/i.test(loan.source)) ? 'Website (Direct Application)' : loan.source}
                      </p>
                      {Number((loan as any).crif_score || (loan as any).cibil_score || (loan as any).experian_score || 0) > 0 ? (
                        <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-md bg-pink-50 text-pink-700 border border-pink-200 text-[10px] font-mono font-bold">
                          {[
                            Number((loan as any).crif_score || 0) > 0 ? `CRIF: ${(loan as any).crif_score}` : null,
                            Number((loan as any).cibil_score || 0) > 0 ? `CIBIL: ${(loan as any).cibil_score}` : null,
                            Number((loan as any).experian_score || 0) > 0 && Number((loan as any).crif_score || 0) <= 0 && Number((loan as any).cibil_score || 0) <= 0 ? `EXP: ${(loan as any).experian_score}` : null
                          ].filter(Boolean).join(' | ')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-md bg-stone-100 text-stone-500 border border-stone-200 text-[10px] font-mono font-bold">
                          {Number((loan as any).crif_score) === -1 || Number((loan as any).cibil_score) === -1
                            ? [
                                Number((loan as any).crif_score) === -1 ? 'CRIF: -1' : null,
                                Number((loan as any).cibil_score) === -1 ? 'CIBIL: -1' : null
                              ].filter(Boolean).join(' | ')
                            : 'Bureau: N/A'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-stone-600 whitespace-nowrap align-top">
                      <p className="font-semibold text-stone-700">{formatAppliedDate(loan.appliedOn || loan.receivedOn)}</p>
                      <p className="text-[11px] text-stone-400 mt-1">{loan.appliedOn || loan.receivedOn || '—'}</p>
                    </td>
                    <td className="px-5 py-4 align-top whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); onView(loan); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-teal-600 to-emerald-700 hover:brightness-110 shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
                        >
                          <Eye size={13} /> View
                        </button>
                        {canReassignLeads() && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setReassignTargetLoan(loan);
                              setReassignModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs"
                            title={Number((loan as any).assigned_to) ? "Reassign this lead to another telecaller" : "Assign this lead to a telecaller"}
                          >
                            <UserCheck size={12} />
                            <span>{Number((loan as any).assigned_to) ? "Reassign" : "Assign"}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-[#e8e3da]/70 bg-[#faf8f4]">
            <span className="text-xs text-stone-500 font-medium">
              Showing {rangeStart}-{rangeEnd} of {loans.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 rounded-xl text-xs border border-[#e8e3da] disabled:opacity-40 text-stone-700 hover:bg-white active:scale-95 transition-all cursor-pointer">
                Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} onClick={() => setPage(p)}
                  className={`w-8 h-8 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 ${p === page ? "bg-stone-900 text-white shadow-xs" : "text-stone-700 hover:bg-[#f2ece2]"}`}>
                  {p}
                </button>
              ))}
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-3 py-1.5 rounded-xl text-xs border border-[#e8e3da] disabled:opacity-40 text-stone-700 hover:bg-white active:scale-95 transition-all cursor-pointer">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Reassign Lead Modal */}
      {reassignTargetLoan && (
        <ReassignLeadModal
          isOpen={reassignModalOpen}
          onClose={() => {
            setReassignModalOpen(false);
            setReassignTargetLoan(null);
          }}
          loan={reassignTargetLoan}
          onSuccess={() => {
            window.dispatchEvent(new CustomEvent('refresh-leads'));
          }}
        />
      )}
    </div>
  );
}
