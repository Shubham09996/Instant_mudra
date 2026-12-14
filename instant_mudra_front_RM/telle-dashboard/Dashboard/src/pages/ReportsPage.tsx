import React, { useMemo, useState } from "react";
import {
  Download,
  Calendar,
  Filter,
  TrendingUp,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  PieChart,
  MapPin,
  Users,
  Building2,
  DollarSign,
  ArrowUpRight,
  ShieldCheck
} from "lucide-react";
import { toast } from "sonner";
import type { Loan } from "../app/data";

interface ReportsPageProps {
  activeReport?: string | null;
  setActiveReport?: (report: string | null) => void;
  loansData?: Loan[];
}

export function ReportsPage({ loansData }: ReportsPageProps) {
  const [dateFilter, setDateFilter] = useState<"ALL" | "TODAY" | "YESTERDAY" | "7DAYS" | "30DAYS" | "CUSTOM">("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [activeTab, setActiveTab] = useState<"STATE" | "BUREAU" | "PURPOSE" | "DEMOGRAPHICS">("STATE");

  const rawList = useMemo(() => loansData || [], [loansData]);

  // Available States
  const availableStates = useMemo(() => {
    const s = new Set<string>();
    rawList.forEach(l => {
      const st = l.state || l.city;
      if (st && st !== "Unknown" && st !== "N/A") s.add(st);
    });
    return ["ALL", ...Array.from(s).sort()];
  }, [rawList]);

  // Date Filtering Logic
  const filteredList = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split("T")[0];

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 7);

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 30);

    return rawList.filter(l => {
      // 1. Status Filter
      if (statusFilter !== "ALL") {
        const s = (l.status || "").toUpperCase();
        if (statusFilter === "DISBURSED" && s !== "DISBURSED" && s !== "SENT_TO_ACCOUNTS") return false;
        if (statusFilter === "APPROVED" && s !== "APPROVED" && s !== "SENT TO CREDIT" && s !== "SENT_TO_CREDIT" && s !== "CREDIT_APPROVED" && s !== "SANCTIONED") return false;
        if (statusFilter === "PENDING" && (s === "APPROVED" || s === "DISBURSED" || s === "REJECTED" || s === "CLOSED")) return false;
        if (statusFilter === "REJECTED" && s !== "REJECTED" && s !== "CLOSED" && !l.rejection) return false;
      }

      // 2. State Filter
      if (stateFilter !== "ALL") {
        const st = l.state || l.city;
        if (st !== stateFilter) return false;
      }

      // 3. Date Filter
      const dateStr = l.appliedOn || l.receivedOn || l.created_at;
      if (!dateStr && dateFilter !== "ALL") return true; // keep if no date
      
      const itemDate = new Date(dateStr);

      if (dateFilter === "TODAY") {
        const itemDateStr = !isNaN(itemDate.getTime()) ? itemDate.toISOString().split("T")[0] : "";
        return itemDateStr === todayStr;
      } else if (dateFilter === "YESTERDAY") {
        const itemDateStr = !isNaN(itemDate.getTime()) ? itemDate.toISOString().split("T")[0] : "";
        return itemDateStr === yesterdayStr;
      } else if (dateFilter === "7DAYS") {
        return !isNaN(itemDate.getTime()) && itemDate >= sevenDaysAgo;
      } else if (dateFilter === "30DAYS") {
        return !isNaN(itemDate.getTime()) && itemDate >= thirtyDaysAgo;
      } else if (dateFilter === "CUSTOM") {
        if (customFrom && itemDate < new Date(customFrom)) return false;
        if (customTo && itemDate > new Date(`${customTo}T23:59:59`)) return false;
      }

      return true;
    });
  }, [rawList, dateFilter, statusFilter, stateFilter, customFrom, customTo]);

  // Totals & Status Metrics
  const totalCases = filteredList.length;

  const approvedCases = useMemo(() => {
    return filteredList.filter(l => {
      const s = (l.status || "").toUpperCase();
      return s === "APPROVED" || s === "SENT TO CREDIT" || s === "SENT_TO_CREDIT" || s === "CREDIT_APPROVED" || s === "SENT TO FCU" || s === "SANCTIONED" || s === "FCU_APPROVED";
    });
  }, [filteredList]);

  const disbursedCases = useMemo(() => {
    return filteredList.filter(l => {
      const s = (l.status || "").toUpperCase();
      return s === "DISBURSED" || s === "SENT_TO_ACCOUNTS" || s === "ACCOUNTS" || (Number(l.disbursed || 0) > 0);
    });
  }, [filteredList]);

  const rejectedCases = useMemo(() => {
    return filteredList.filter(l => {
      const s = (l.status || "").toUpperCase();
      return s === "REJECTED" || s === "CLOSED" || Boolean(l.rejection);
    });
  }, [filteredList]);

  const pendingCount = Math.max(0, totalCases - approvedCases.length - disbursedCases.length - rejectedCases.length);

  // Financial Volume Totals
  const totalRequestedVolume = useMemo(() => {
    return filteredList.reduce((acc, l) => acc + Number(l.loanAmount || 0), 0);
  }, [filteredList]);

  const totalDisbursedVolume = useMemo(() => {
    return disbursedCases.reduce((acc, l) => acc + (Number(l.disbursed || l.disbursed_amount || l.loanAmount || 0)), 0);
  }, [disbursedCases]);

  const avgTicketSize = totalCases > 0 ? Math.round(totalRequestedVolume / totalCases) : 0;

  // Operational Highlights
  const approvalRatio = totalCases > 0 ? Math.round(((approvedCases.length + disbursedCases.length) / totalCases) * 100) : 0;
  const rejectionRatio = totalCases > 0 ? Math.round((rejectedCases.length / totalCases) * 100) : 0;
  const disbursementRate = totalCases > 0 ? Math.round((disbursedCases.length / totalCases) * 100) : 0;

  // 1. State Breakdown
  const stateSummary = useMemo(() => {
    const map: Record<string, { assigned: number; approved: number; disbursed: number; rejected: number; pending: number; volume: number }> = {};
    for (const l of filteredList) {
      const st = (l.state && l.state !== "Unknown" && l.state !== "N/A") ? l.state : ((l.city && l.city !== "Unknown") ? l.city : "Other");
      if (!map[st]) map[st] = { assigned: 0, approved: 0, disbursed: 0, rejected: 0, pending: 0, volume: 0 };
      map[st].assigned += 1;
      map[st].volume += Number(l.loanAmount || 0);

      const s = (l.status || "").toUpperCase();
      if (s === "DISBURSED" || s === "SENT_TO_ACCOUNTS") {
        map[st].disbursed += 1;
      } else if (s === "APPROVED" || s === "SENT TO CREDIT" || s === "SENT_TO_CREDIT" || s === "CREDIT_APPROVED" || s === "SANCTIONED") {
        map[st].approved += 1;
      } else if (s === "REJECTED" || s === "CLOSED" || Boolean(l.rejection)) {
        map[st].rejected += 1;
      } else {
        map[st].pending += 1;
      }
    }
    return Object.entries(map).map(([state, counts]) => ({ state, ...counts })).sort((a, b) => b.assigned - a.assigned);
  }, [filteredList]);

  // 2. Bureau / Credit Score Breakdown
  const bureauSummary = useMemo(() => {
    const tiers: Record<string, { count: number; approved: number; disbursed: number; rejected: number; label: string; tone: string }> = {
      EXCELLENT: { count: 0, approved: 0, disbursed: 0, rejected: 0, label: "750+ (Excellent)", tone: "text-emerald-600 bg-emerald-50" },
      GOOD: { count: 0, approved: 0, disbursed: 0, rejected: 0, label: "700 - 749 (Good)", tone: "text-blue-600 bg-blue-50" },
      FAIR: { count: 0, approved: 0, disbursed: 0, rejected: 0, label: "650 - 699 (Fair)", tone: "text-amber-600 bg-amber-50" },
      POOR: { count: 0, approved: 0, disbursed: 0, rejected: 0, label: "< 650 (High Risk)", tone: "text-rose-600 bg-rose-50" },
      UNCHECKED: { count: 0, approved: 0, disbursed: 0, rejected: 0, label: "Not Checked / Fresh", tone: "text-slate-600 bg-slate-50" }
    };

    for (const l of filteredList) {
      const sc = Number(l.cibil_score || l.crif_score || l.experian_score || l.cibilScore || l.creditScore || 0);
      let tier = "UNCHECKED";
      if (sc >= 750) tier = "EXCELLENT";
      else if (sc >= 700) tier = "GOOD";
      else if (sc >= 650) tier = "FAIR";
      else if (sc > 0) tier = "POOR";

      tiers[tier].count += 1;
      const s = (l.status || "").toUpperCase();
      if (s === "DISBURSED" || s === "SENT_TO_ACCOUNTS") tiers[tier].disbursed += 1;
      else if (s === "APPROVED" || s === "SENT TO CREDIT" || s === "SANCTIONED") tiers[tier].approved += 1;
      else if (s === "REJECTED" || s === "CLOSED" || Boolean(l.rejection)) tiers[tier].rejected += 1;
    }

    return Object.entries(tiers).map(([tier, data]) => ({ tier, ...data }));
  }, [filteredList]);

  // 3. Purpose Distribution
  const purposeSummary = useMemo(() => {
    const map: Record<string, { count: number; volume: number }> = {};
    for (const l of filteredList) {
      const p = (l.purpose || "Personal Loan").toUpperCase().replace(/_/g, " ");
      if (!map[p]) map[p] = { count: 0, volume: 0 };
      map[p].count += 1;
      map[p].volume += Number(l.loanAmount || 0);
    }
    return Object.entries(map)
      .map(([purpose, data]) => ({ purpose, ...data }))
      .sort((a, b) => b.count - a.count);
  }, [filteredList]);

  // 4. Demographics (Gender & Age)
  const genderSummary = useMemo(() => {
    const map: Record<string, { count: number; approved: number; rejected: number }> = {
      Male: { count: 0, approved: 0, rejected: 0 },
      Female: { count: 0, approved: 0, rejected: 0 },
      Other: { count: 0, approved: 0, rejected: 0 }
    };
    for (const l of filteredList) {
      let g = (l.gender || "").trim().toLowerCase();
      let key = "Other";
      if (g.startsWith("m") || g === "male") key = "Male";
      else if (g.startsWith("f") || g === "female") key = "Female";

      map[key].count += 1;
      const s = (l.status || "").toUpperCase();
      if (s === "APPROVED" || s === "DISBURSED") map[key].approved += 1;
      else if (s === "REJECTED" || s === "CLOSED" || Boolean(l.rejection)) map[key].rejected += 1;
    }
    return Object.entries(map).map(([gender, data]) => ({ gender, ...data }));
  }, [filteredList]);

  // Export MIS Function
  const handleExportMIS = () => {
    if (filteredList.length === 0) {
      toast.warning("No applications to export in current filter view.");
      return;
    }

    const headers = [
      "Lead ID",
      "Loan ID",
      "Application No",
      "Borrower Name",
      "Mobile",
      "Email",
      "PAN Number",
      "Gender",
      "DOB",
      "City",
      "State",
      "Monthly Income (₹)",
      "Requested Loan Amount (₹)",
      "Disbursed Amount (₹)",
      "CIBIL / Bureau Score",
      "Purpose",
      "Status",
      "File Stage",
      "Bank Name",
      "Bank Account No",
      "IFSC Code",
      "Applied On"
    ];

    const rows = filteredList.map(l => [
      `"${l.lead_number || l.leadId || `GP-LEAD-${l.id}`}"`,
      `"${l.loan_id || l.loanNo || "N/A"}"`,
      `"${l.id}"`,
      `"${l.name || ""}"`,
      `"${l.mobile || l.phone || ""}"`,
      `"${l.email || ""}"`,
      `"${l.pan_number || l.pan || "N/A"}"`,
      `"${l.gender || "N/A"}"`,
      `"${l.dob || "N/A"}"`,
      `"${l.city || ""}"`,
      `"${l.state || ""}"`,
      `"${l.monthly_income || l.monthlySalary || 0}"`,
      `"${l.loanAmount || l.loan_amount || 0}"`,
      `"${l.disbursed || l.disbursed_amount || 0}"`,
      `"${(Number(l.cibil_score || l.crif_score || l.experian_score || l.cibilScore || 0) > 0 ? (l.cibil_score || l.crif_score || l.experian_score || l.cibilScore) : -1)}"`,
      `"${l.purpose || "Personal"}"`,
      `"${l.status || "IN REVIEW"}"`,
      `"${l.stage || l.file_stage || "Follow Up"}"`,
      `"${l.bank_name || l.bankName || "N/A"}"`,
      `"${l.account_number || l.accountNumber || "N/A"}"`,
      `"${l.ifsc || l.ifsc_code || "N/A"}"`,
      `"${l.appliedOn || l.receivedOn || l.created_at || ""}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Friendly Salary_Dynamic_MIS_Report_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredList.length} applications to MIS CSV successfully!`);
  };

  return (
    <div className="space-y-4">
      {/* Header & Export MIS */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-rose-600">
            <FileSpreadsheet size={15} />
            <span>Dynamic Reports & Analytics Engine</span>
          </div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight mt-1">Operational Reports & MIS</h2>
          <p className="text-xs text-slate-500 mt-0.5">Real-time financial performance, approval ratios, bureau tiers, and state volume metrics</p>
        </div>
        <button
          onClick={handleExportMIS}
          className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-md transition-all hover:scale-105 active:scale-95 cursor-pointer w-fit"
        >
          <Download size={14} className="text-amber-400" />
          <span>Export Full MIS Report ({filteredList.length})</span>
        </button>
      </div>

      {/* Dynamic Filter Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Filter size={14} className="text-rose-500" />
          <span>Filter By:</span>
        </div>

        {/* Date Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {[
            { id: "ALL", label: "All Time" },
            { id: "TODAY", label: "Today" },
            { id: "YESTERDAY", label: "Yesterday" },
            { id: "7DAYS", label: "Last 7 Days" },
            { id: "30DAYS", label: "Last 30 Days" },
            { id: "CUSTOM", label: "Custom" }
          ].map(d => (
            <button
              key={d.id}
              onClick={() => setDateFilter(d.id as any)}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                dateFilter === d.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Custom Date Pickers */}
        {dateFilter === "CUSTOM" && (
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <input
              type="date"
              value={customFrom}
              onChange={e => setCustomFrom(e.target.value)}
              className="text-xs outline-none bg-transparent text-slate-700 font-medium"
            />
            <span className="text-xs text-slate-400 font-bold">to</span>
            <input
              type="date"
              value={customTo}
              onChange={e => setCustomTo(e.target.value)}
              className="text-xs outline-none bg-transparent text-slate-700 font-medium"
            />
          </div>
        )}

        {/* Status Dropdown */}
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 outline-none cursor-pointer"
        >
          <option value="ALL">All Statuses</option>
          <option value="DISBURSED">Disbursed Only</option>
          <option value="APPROVED">Approved / Sanctioned</option>
          <option value="PENDING">Pending / Review</option>
          <option value="REJECTED">Rejected / Closed</option>
        </select>

        {/* State Dropdown */}
        <select
          value={stateFilter}
          onChange={e => setStateFilter(e.target.value)}
          className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 outline-none cursor-pointer max-w-[180px]"
        >
          {availableStates.map(st => (
            <option key={st} value={st}>{st === "ALL" ? "All States & Regions" : st}</option>
          ))}
        </select>

        {(dateFilter !== "ALL" || statusFilter !== "ALL" || stateFilter !== "ALL") && (
          <button
            onClick={() => {
              setDateFilter("ALL");
              setStatusFilter("ALL");
              setStateFilter("ALL");
              setCustomFrom("");
              setCustomTo("");
            }}
            className="text-xs font-bold text-teal-600 hover:text-teal-700 hover:underline cursor-pointer ml-auto"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Top 6 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* Total Cases */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">TOTAL CASES</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{totalCases}</p>
          <p className="text-[10px] text-slate-500 font-semibold mt-0.5">Vol: ₹{totalRequestedVolume.toLocaleString("en-IN")}</p>
        </div>

        {/* Disbursed Cases */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">DISBURSED</p>
          <p className="text-2xl font-black text-indigo-600 mt-1">{disbursedCases.length}</p>
          <p className="text-[10px] text-indigo-600 font-bold mt-0.5">₹{totalDisbursedVolume.toLocaleString("en-IN")}</p>
        </div>

        {/* Approved */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">APPROVED / SANCTIONED</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{approvedCases.length}</p>
          <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Ready for accounts</p>
        </div>

        {/* Pending / Review */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">PENDING / REVIEW</p>
          <p className="text-2xl font-black text-amber-500 mt-1">{pendingCount}</p>
          <p className="text-[10px] text-amber-600 font-semibold mt-0.5">In follow-up pipeline</p>
        </div>

        {/* Rejected / Closed */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">REJECTED / BAN</p>
          <p className="text-2xl font-black text-rose-500 mt-1">{rejectedCases.length}</p>
          <p className="text-[10px] text-rose-500 font-semibold mt-0.5">Cooling / Ineligible</p>
        </div>

        {/* Avg Ticket Size */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">AVG TICKET SIZE</p>
          <p className="text-2xl font-black text-slate-900 mt-1">₹{avgTicketSize.toLocaleString("en-IN")}</p>
          <p className="text-[10px] text-slate-500 font-semibold mt-0.5">Avg loan request</p>
        </div>
      </div>

      {/* Operational Highlights Banner */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">Live Conversion Ratios</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Approval Ratio</span>
              <ArrowUpRight size={16} className="text-emerald-600" />
            </div>
            <p className="text-3xl font-black text-emerald-600 mt-1">{approvalRatio}%</p>
            <p className="text-[10px] text-emerald-700 font-medium mt-1">Cases approved / disbursed vs total applications</p>
          </div>

          <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider">Disbursement Rate</span>
              <DollarSign size={16} className="text-indigo-600" />
            </div>
            <p className="text-3xl font-black text-indigo-600 mt-1">{disbursementRate}%</p>
            <p className="text-[10px] text-indigo-700 font-medium mt-1">Conversion of submitted cases to active loans</p>
          </div>

          <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider">Rejection Ratio</span>
              <AlertTriangle size={16} className="text-rose-500" />
            </div>
            <p className="text-3xl font-black text-rose-600 mt-1">{rejectionRatio}%</p>
            <p className="text-[10px] text-rose-700 font-medium mt-1">Ineligible or rejected profiles</p>
          </div>
        </div>
      </div>

      {/* Analytics Breakdown Navigation & Tables */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200/80 px-4 pt-3 bg-slate-50/60">
          {[
            { id: "STATE", label: "State & Region Summary", icon: <MapPin size={13} /> },
            { id: "BUREAU", label: "CIBIL / Bureau Score Tiers", icon: <ShieldCheck size={13} /> },
            { id: "PURPOSE", label: "Loan Purpose Breakdown", icon: <PieChart size={13} /> },
            { id: "DEMOGRAPHICS", label: "Demographics & Gender", icon: <Users size={13} /> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                activeTab === tab.id
                  ? "border-rose-600 text-rose-600 bg-white rounded-t-xl"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-4">
          {activeTab === "STATE" && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold">STATE / REGION</th>
                    <th className="px-4 py-3 text-left font-bold">TOTAL ASSIGNED</th>
                    <th className="px-4 py-3 text-left font-bold">APPROVED</th>
                    <th className="px-4 py-3 text-left font-bold">DISBURSED</th>
                    <th className="px-4 py-3 text-left font-bold">REJECTED</th>
                    <th className="px-4 py-3 text-left font-bold">PENDING</th>
                    <th className="px-4 py-3 text-left font-bold">TOTAL REQUESTED VOLUME</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {stateSummary.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No applications match current filters</td></tr>
                  ) : (
                    stateSummary.map((row, idx) => (
                      <tr key={row.state} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"}>
                        <td className="px-4 py-3 font-bold text-slate-900">{row.state}</td>
                        <td className="px-4 py-3 font-bold text-slate-700">{row.assigned}</td>
                        <td className="px-4 py-3 font-bold text-emerald-600">{row.approved}</td>
                        <td className="px-4 py-3 font-bold text-indigo-600">{row.disbursed}</td>
                        <td className="px-4 py-3 font-bold text-rose-500">{row.rejected}</td>
                        <td className="px-4 py-3 font-bold text-amber-500">{row.pending}</td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-800">₹{row.volume.toLocaleString("en-IN")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "BUREAU" && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold">CIBIL SCORE TIER</th>
                    <th className="px-4 py-3 text-left font-bold">APPLICANT COUNT</th>
                    <th className="px-4 py-3 text-left font-bold">APPROVED</th>
                    <th className="px-4 py-3 text-left font-bold">DISBURSED</th>
                    <th className="px-4 py-3 text-left font-bold">REJECTED</th>
                    <th className="px-4 py-3 text-left font-bold">APPROVAL CONVERSION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {bureauSummary.map((row, idx) => {
                    const conv = row.count > 0 ? Math.round(((row.approved + row.disbursed) / row.count) * 100) : 0;
                    return (
                      <tr key={row.tier} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"}>
                        <td className="px-4 py-3 font-bold">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-black ${row.tone}`}>
                            {row.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-800">{row.count}</td>
                        <td className="px-4 py-3 font-bold text-emerald-600">{row.approved}</td>
                        <td className="px-4 py-3 font-bold text-indigo-600">{row.disbursed}</td>
                        <td className="px-4 py-3 font-bold text-rose-500">{row.rejected}</td>
                        <td className="px-4 py-3 font-bold text-slate-800">
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${conv}%` }} />
                            </div>
                            <span>{conv}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "PURPOSE" && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold">LOAN PURPOSE</th>
                    <th className="px-4 py-3 text-left font-bold">COUNT</th>
                    <th className="px-4 py-3 text-left font-bold">TOTAL AMOUNT (₹)</th>
                    <th className="px-4 py-3 text-left font-bold">SHARE OF TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {purposeSummary.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No data available</td></tr>
                  ) : (
                    purposeSummary.map((row, idx) => {
                      const share = totalCases > 0 ? Math.round((row.count / totalCases) * 100) : 0;
                      return (
                        <tr key={row.purpose} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"}>
                          <td className="px-4 py-3 font-bold text-slate-800 capitalize">{row.purpose}</td>
                          <td className="px-4 py-3 font-bold text-slate-700">{row.count}</td>
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">₹{row.volume.toLocaleString("en-IN")}</td>
                          <td className="px-4 py-3 font-bold text-slate-800">
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div className="h-full bg-rose-500 rounded-full" style={{ width: `${share}%` }} />
                              </div>
                              <span>{share}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "DEMOGRAPHICS" && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold">GENDER</th>
                    <th className="px-4 py-3 text-left font-bold">APPLICANT COUNT</th>
                    <th className="px-4 py-3 text-left font-bold">APPROVED</th>
                    <th className="px-4 py-3 text-left font-bold">REJECTED</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {genderSummary.map((row, idx) => (
                    <tr key={row.gender} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"}>
                      <td className="px-4 py-3 font-bold text-slate-900">{row.gender}</td>
                      <td className="px-4 py-3 font-bold text-slate-700">{row.count}</td>
                      <td className="px-4 py-3 font-bold text-emerald-600">{row.approved}</td>
                      <td className="px-4 py-3 font-bold text-rose-500">{row.rejected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

