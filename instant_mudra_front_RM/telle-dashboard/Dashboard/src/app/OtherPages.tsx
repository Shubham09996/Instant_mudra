import { useState, useMemo } from "react";
import { Search, Plus, Download, Eye, CheckCircle, Clock, AlertCircle, Filter } from "lucide-react";
import { tasks, allDocuments, BLUE, GREEN, BLUE_DARK, GREEN_DARK } from "./data";

// ── TASKS PAGE ────────────────────────────────────────────────────────────────
const PRIORITY_COLOR: Record<string, string> = { HIGH: "#475569", MEDIUM: "#9ca3af", LOW: "#6b7280" };
const TASK_STATUS_COLOR: Record<string, string> = { PENDING: "#9ca3af", "IN PROGRESS": BLUE, COMPLETED: GREEN };

function parseDisplayDate(value: string) {
  const parts = value.split("-");
  if (parts.length !== 3) return null;
  const [year, month, day] = parts.map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function isWithinDateRange(value: string, fromDate?: string, toDate?: string) {
  const parsed = parseDisplayDate(value);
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

export function TasksPage() {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filtered = useMemo(() => {
    let list = tasks;
    if (filter !== "ALL") list = list.filter(t => t.status === filter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(t => t.title.toLowerCase().includes(q) || t.assignedTo.toLowerCase().includes(q) || t.type.toLowerCase().includes(q));
    }
    if (fromDate || toDate) list = list.filter(t => isWithinDateRange(t.dueDate, fromDate, toDate));
    return list;
  }, [filter, search, fromDate, toDate]);

  const counts = { ALL: tasks.length, PENDING: tasks.filter(t=>t.status==="PENDING").length, "IN PROGRESS": tasks.filter(t=>t.status==="IN PROGRESS").length, COMPLETED: tasks.filter(t=>t.status==="COMPLETED").length };

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Tasks",   value: counts.ALL,          color: BLUE_DARK, icon: <Clock size={16}/> },
          { label: "Pending",       value: counts.PENDING,      color: "#9ca3af", icon: <AlertCircle size={16}/> },
          { label: "In Progress",   value: counts["IN PROGRESS"], color: BLUE,    icon: <Clock size={16}/> },
          { label: "Completed",     value: counts.COMPLETED,    color: GREEN,     icon: <CheckCircle size={16}/> },
        ].map(s => (
          <div key={s.label} className="bg-white border border-slate-200/60 rounded-2xl px-4 py-3 flex items-center gap-3 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(15,23,42,0.08)] hover:-translate-y-1 hover:border-slate-300/80 transition-all duration-300 group cursor-default">
            <div className="p-2 rounded-xl transition-transform duration-300 group-hover:scale-110" style={{ backgroundColor: s.color + "18", color: s.color }}>{s.icon}</div>
            <div>
              <p className="text-xs text-slate-500 font-medium">{s.label}</p>
              <p className="text-lg font-black" style={{ color: s.color }}>{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="bg-white border border-slate-200/60 rounded-2xl p-3.5 flex flex-wrap items-center gap-3 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <Search size={13} className="text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks..."
            className="text-xs outline-none flex-1 bg-transparent text-gray-700 placeholder-gray-400" />
        </div>
        <div className="flex gap-1">
          {["ALL","PENDING","IN PROGRESS","COMPLETED"].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className="px-3 py-1 rounded text-xs font-medium transition-colors"
              style={filter === s ? { backgroundColor: BLUE, color: "white" } : { backgroundColor: "#f3f4f6", color: "#4b5563" }}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-600">From
            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="ml-1 border border-gray-200 rounded px-2 py-1 text-xs text-gray-700 outline-none" />
          </label>
          <label className="text-xs text-gray-600">To
            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="ml-1 border border-gray-200 rounded px-2 py-1 text-xs text-gray-700 outline-none" />
          </label>
          {(fromDate || toDate) && <button onClick={() => { setFromDate(""); setToDate(""); }} className="text-xs text-gray-500 hover:text-gray-700">Clear</button>}
        </div>
        <button className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded text-white" style={{ backgroundColor: GREEN }}>
          <Plus size={13} /> Add Task
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[700px]">
            <thead>
              <tr style={{ backgroundColor: BLUE }} className="text-white">
                {["#","Task","Type","Assigned To","Due Date","Priority","Status","Action"].map(h => (
                  <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((task, i) => (
                <tr key={task.id} className={`border-b border-gray-100 ${i%2===0?"bg-white":"bg-blue-50/20"}`}>
                  <td className="px-3 py-2 text-gray-400">{task.id}</td>
                  <td className="px-3 py-2 text-gray-800 max-w-xs">{task.title}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded text-xs font-medium text-white" style={{ backgroundColor: "#6b7280" }}>{task.type}</span>
                  </td>
                  <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{task.assignedTo}</td>
                  <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{task.dueDate}</td>
                  <td className="px-3 py-2">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: PRIORITY_COLOR[task.priority] }}>
                      {task.priority}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: TASK_STATUS_COLOR[task.status] }}>
                      {task.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <button className="p-1 rounded hover:bg-blue-50" style={{ color: BLUE }}><Eye size={13}/></button>
                      {task.status !== "COMPLETED" && (
                        <button className="px-2 py-0.5 rounded text-xs text-white font-medium" style={{ backgroundColor: GREEN_DARK }}>Done</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── DOCS PAGE ─────────────────────────────────────────────────────────────────
export function DocsPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const docTypes = ["ALL", ...Array.from(new Set(allDocuments.map(d => d.type)))];

  const filtered = useMemo(() => {
    let list = allDocuments;
    if (typeFilter !== "ALL") list = list.filter(d => d.type === typeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(d => d.borrower.toLowerCase().includes(q) || d.name.toLowerCase().includes(q) || d.appId.toLowerCase().includes(q));
    }
    if (fromDate || toDate) list = list.filter(d => isWithinDateRange(d.uploadedOn, fromDate, toDate));
    return list;
  }, [search, typeFilter, fromDate, toDate]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Documents", value: allDocuments.length, color: BLUE },
          { label: "PAN Cards",        value: allDocuments.filter(d=>d.type==="PAN").length,            color: "#6b7280" },
          { label: "Aadhaar",          value: allDocuments.filter(d=>d.type==="AADHAR").length,         color: "#9ca3af" },
          { label: "Bank Statements",  value: allDocuments.filter(d=>d.type==="BANK STATEMENT").length,  color: GREEN },
        ].map(s => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-lg px-4 py-3">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-lg font-bold" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <Search size={13} className="text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by borrower, app no, doc name..."
            className="text-xs outline-none flex-1 bg-transparent text-gray-700 placeholder-gray-400" />
        </div>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="text-xs border border-gray-200 rounded px-2 py-1 bg-white text-gray-700 outline-none">
          {docTypes.map(t => <option key={t}>{t === "ALL" ? "All Types" : t}</option>)}
        </select>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-600">From
            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="ml-1 border border-gray-200 rounded px-2 py-1 text-xs text-gray-700 outline-none" />
          </label>
          <label className="text-xs text-gray-600">To
            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="ml-1 border border-gray-200 rounded px-2 py-1 text-xs text-gray-700 outline-none" />
          </label>
          {(fromDate || toDate) && <button onClick={() => { setFromDate(""); setToDate(""); }} className="text-xs text-gray-500 hover:text-gray-700">Clear</button>}
        </div>
        <button className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded text-white" style={{ backgroundColor: GREEN }}>
          <Plus size={13} /> Upload Doc
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
          <h3 className="text-sm font-bold" style={{ color: BLUE_DARK }}>All Documents</h3>
          <span className="text-xs text-gray-400">{filtered.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[700px]">
            <thead>
              <tr style={{ backgroundColor: BLUE }} className="text-white">
                {["DOC ID","App No","Borrower","Doc Type","Doc Name","Uploaded By","Uploaded On","Action"].map(h => (
                  <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((doc, i) => (
                <tr key={doc.docId} className={`border-b border-gray-100 ${i%2===0?"bg-white":"bg-blue-50/20"}`}>
                  <td className="px-3 py-2 font-medium" style={{ color: BLUE }}>{doc.docId}</td>
                  <td className="px-3 py-2 text-gray-700">{doc.appId}</td>
                  <td className="px-3 py-2 font-medium text-gray-800">{doc.borrower}</td>
                  <td className="px-3 py-2">
                    <span className="px-2 py-0.5 rounded text-xs font-medium text-white" style={{ backgroundColor: "#6b7280" }}>{doc.type}</span>
                  </td>
                  <td className="px-3 py-2 text-gray-700">{doc.name}</td>
                  <td className="px-3 py-2 text-gray-600">{doc.uploadedBy || "—"}</td>
                  <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{doc.uploadedOn}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1.5">
                      <button className="p-1 rounded hover:bg-gray-100" style={{ color: BLUE }}><Eye size={13}/></button>
                      <button className="p-1 rounded hover:bg-gray-100" style={{ color: GREEN_DARK }}><Download size={13}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── SEARCH PAGE ───────────────────────────────────────────────────────────────
import type { Loan } from "./data";
import { toast } from "sonner";
import { Copy, FileSpreadsheet, ArrowRight, CheckCircle2, User, Phone, Mail, MapPin as MapPinIcon } from "lucide-react";

export function SearchPage({ onView, loansData, initialQuery = "" }: { onView: (loan: Loan) => void; loansData?: Loan[]; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState("ALL");
  const [minAmt, setMinAmt] = useState("");
  const [maxAmt, setMaxAmt] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [bureauFilter, setBureauFilter] = useState("ALL");
  const [activeChip, setActiveChip] = useState<string | null>(null);

  const currentDataset = useMemo(() => loansData || allLoans, [loansData]);

  // Dynamically extract states
  const states = useMemo(() => {
    const raw = currentDataset.map(l => l.state || l.city).filter(b => b && b !== 'N/A' && b !== 'Unknown');
    return ["ALL", ...Array.from(new Set(raw)).sort()];
  }, [currentDataset]);

  // Filtered live results
  const results = useMemo(() => {
    let list = currentDataset;

    // Quick chip filter
    if (activeChip === "DISBURSED") {
      list = list.filter(l => (l.status || "").toUpperCase() === "DISBURSED" || (l.status || "").toUpperCase() === "SENT_TO_ACCOUNTS");
    } else if (activeChip === "HIGH_VALUE") {
      list = list.filter(l => Number(l.loanAmount || 0) >= 50000);
    } else if (activeChip === "CREDIT_APPROVED") {
      list = list.filter(l => ["APPROVED", "SENT TO CREDIT", "SENT_TO_CREDIT", "CREDIT_APPROVED", "SANCTIONED"].includes((l.status || "").toUpperCase()));
    } else if (activeChip === "PENDING") {
      list = list.filter(l => !["DISBURSED", "APPROVED", "REJECTED", "CLOSED"].includes((l.status || "").toUpperCase()));
    }

    // Text search query across 12+ fields
    if (query.trim()) {
      const q = query.toLowerCase().trim();
      list = list.filter(l =>
        (l.name && l.name.toLowerCase().includes(q)) ||
        (l.id !== undefined && String(l.id).toLowerCase().includes(q)) ||
        (l.leadId && l.leadId.toLowerCase().includes(q)) ||
        (l.lead_number && l.lead_number.toLowerCase().includes(q)) ||
        (l.loan_id && l.loan_id.toLowerCase().includes(q)) ||
        (l.loanNo && l.loanNo.toLowerCase().includes(q)) ||
        (l.mobile && String(l.mobile).includes(q)) ||
        (l.phone && String(l.phone).includes(q)) ||
        (l.email && l.email.toLowerCase().includes(q)) ||
        (l.city && l.city.toLowerCase().includes(q)) ||
        (l.state && l.state.toLowerCase().includes(q)) ||
        (l.pan_number && l.pan_number.toLowerCase().includes(q)) ||
        (l.pan && l.pan.toLowerCase().includes(q)) ||
        (l.bank_name && l.bank_name.toLowerCase().includes(q)) ||
        (l.bankName && l.bankName.toLowerCase().includes(q)) ||
        (l.company_name && l.company_name.toLowerCase().includes(q)) ||
        (l.purpose && l.purpose.toLowerCase().includes(q))
      );
    }

    // Status filter
    if (status !== "ALL") {
      const sTarget = status.toUpperCase();
      list = list.filter(l => (l.status || "").toUpperCase() === sTarget);
    }

    // Amount range
    if (minAmt) list = list.filter(l => Number(l.loanAmount || 0) >= Number(minAmt));
    if (maxAmt) list = list.filter(l => Number(l.loanAmount || 0) <= Number(maxAmt));

    // State filter
    if (stateFilter !== "ALL") list = list.filter(l => (l.state || l.city) === stateFilter);

    // Bureau score tier filter
    if (bureauFilter !== "ALL") {
      list = list.filter(l => {
        const sc = Number(l.cibil_score || l.crif_score || l.experian_score || l.cibilScore || l.creditScore || 0);
        if (bureauFilter === "750+") return sc >= 750;
        if (bureauFilter === "700-749") return sc >= 700 && sc < 750;
        if (bureauFilter === "650-699") return sc >= 650 && sc < 700;
        if (bureauFilter === "<650") return sc > 0 && sc < 650;
        if (bureauFilter === "UNCHECKED") return sc === 0;
        return true;
      });
    }

    return list;
  }, [query, status, minAmt, maxAmt, stateFilter, bureauFilter, activeChip, currentDataset]);

  // Aggregated results metrics
  const totalAmountFound = useMemo(() => {
    return results.reduce((acc, l) => acc + Number(l.loanAmount || 0), 0);
  }, [results]);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  const handleExportSearchResults = () => {
    if (results.length === 0) {
      toast.warning("No search results to export.");
      return;
    }

    const headers = [
      "Lead ID",
      "Loan ID",
      "Application No",
      "Borrower Name",
      "Mobile",
      "Email",
      "PAN",
      "City",
      "State",
      "Loan Amount (₹)",
      "Purpose",
      "Status",
      "Bureau Score",
      "Applied On"
    ];

    const rows = results.map(l => [
      `"${l.lead_number || l.leadId || `GP-LEAD-${l.id}`}"`,
      `"${l.loan_id || l.loanNo || "N/A"}"`,
      `"${l.id}"`,
      `"${l.name || ""}"`,
      `"${l.mobile || l.phone || ""}"`,
      `"${l.email || ""}"`,
      `"${l.pan_number || l.pan || "N/A"}"`,
      `"${l.city || ""}"`,
      `"${l.state || ""}"`,
      `"${l.loanAmount || 0}"`,
      `"${l.purpose || "Personal"}"`,
      `"${l.status || "IN REVIEW"}"`,
      `"${(Number(l.cibil_score || l.crif_score || l.experian_score || l.cibilScore || 0) > 0 ? (l.cibil_score || l.crif_score || l.experian_score || l.cibilScore) : -1)}"`,
      `"${l.appliedOn || l.receivedOn || l.created_at || ""}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Friendly Salary_Search_Results_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${results.length} search records to CSV!`);
  };

  const handleReset = () => {
    setQuery("");
    setStatus("ALL");
    setMinAmt("");
    setMaxAmt("");
    setStateFilter("ALL");
    setBureauFilter("ALL");
    setActiveChip(null);
  };

  return (
    <div className="space-y-4">
      {/* Header Search Box */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-rose-600">
              <Search size={14} />
              <span>Multi-Index Search Engine</span>
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight mt-0.5">Advanced Application & Lead Search</h2>
            <p className="text-xs text-slate-500">Live search across Borrower Name, Mobile, Loan ID, Lead ID, PAN, Bank, City, State, & Purpose</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportSearchResults}
              disabled={results.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet size={13} className="text-amber-400" />
              <span>Export Results ({results.length})</span>
            </button>
            <button
              onClick={handleReset}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Big Omnibar Input */}
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Type anything to search: Applicant Name, Mobile, Loan ID (e.g. FL-LN-1234), Lead No, PAN Number, Bank..."
            className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl pl-11 pr-24 py-3.5 text-sm text-slate-900 placeholder-slate-400 font-medium outline-none transition focus:bg-white focus:border-teal-600 focus:ring-4 focus:ring-teal-500/10 shadow-xs"
            autoFocus
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600 bg-white border border-slate-200 px-2 py-1 rounded-lg"
            >
              Clear
            </button>
          )}
        </div>

        {/* Quick Search Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs font-bold text-slate-400 mr-1">Quick Filters:</span>
          {[
            { id: "DISBURSED", label: "💰 Disbursed Leads" },
            { id: "HIGH_VALUE", label: "🔥 High Value (>₹50k)" },
            { id: "CREDIT_APPROVED", label: "✨ Credit Approved" },
            { id: "PENDING", label: "⏳ Pending Pipeline" }
          ].map(chip => (
            <button
              key={chip.id}
              onClick={() => setActiveChip(activeChip === chip.id ? null : chip.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeChip === chip.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Multi-Dimensional Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {/* Status */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Loan Status</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 outline-none cursor-pointer focus:bg-white focus:border-teal-600"
            >
              {["ALL", "PENDING", "IN REVIEW", "SENT TO CREDIT", "APPROVED", "SANCTIONED", "DISBURSED", "REJECTED", "CLOSED"].map(s => (
                <option key={s} value={s}>{s === "ALL" ? "All Statuses" : s}</option>
              ))}
            </select>
          </div>

          {/* Amount Range */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Amount Range (₹)</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={minAmt}
                onChange={e => setMinAmt(e.target.value)}
                placeholder="Min ₹"
                className="w-1/2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 outline-none focus:bg-white focus:border-teal-600"
              />
              <span className="text-xs text-slate-400 font-bold">-</span>
              <input
                type="number"
                value={maxAmt}
                onChange={e => setMaxAmt(e.target.value)}
                placeholder="Max ₹"
                className="w-1/2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 outline-none focus:bg-white focus:border-teal-600"
              />
            </div>
          </div>

          {/* State Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">State / Region</label>
            <select
              value={stateFilter}
              onChange={e => setStateFilter(e.target.value)}
              className="w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 outline-none cursor-pointer focus:bg-white focus:border-teal-600"
            >
              {states.map(st => (
                <option key={st} value={st}>{st === "ALL" ? "All States & Cities" : st}</option>
              ))}
            </select>
          </div>

          {/* CIBIL Score Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Bureau / CIBIL Tier</label>
            <select
              value={bureauFilter}
              onChange={e => setBureauFilter(e.target.value)}
              className="w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700 outline-none cursor-pointer focus:bg-white focus:border-teal-600"
            >
              <option value="ALL">All Score Brackets</option>
              <option value="750+">750+ (Excellent Tier)</option>
              <option value="700-749">700 - 749 (Good Tier)</option>
              <option value="650-699">650 - 699 (Fair Tier)</option>
              <option value="<650">&lt; 650 (High Risk)</option>
              <option value="UNCHECKED">Not Generated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Search Results Summary Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-800">
            Search Matches: <strong className="text-rose-600 text-sm">{results.length}</strong> applications found
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-xs font-bold text-slate-600">
            Total Volume: <strong className="text-slate-900 font-mono">₹{totalAmountFound.toLocaleString("en-IN")}</strong>
          </span>
        </div>

        {(query || status !== "ALL" || minAmt || maxAmt || stateFilter !== "ALL" || bureauFilter !== "ALL" || activeChip) && (
          <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
            <CheckCircle2 size={12} />
            Live Filtering Active
          </span>
        )}
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[900px]">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                <th className="px-4 py-3 text-left font-bold">Lead & Loan No</th>
                <th className="px-4 py-3 text-left font-bold">Borrower Details</th>
                <th className="px-4 py-3 text-left font-bold">Contact & Email</th>
                <th className="px-4 py-3 text-left font-bold">Location</th>
                <th className="px-4 py-3 text-left font-bold">Requested Loan</th>
                <th className="px-4 py-3 text-left font-bold">Bureau Score</th>
                <th className="px-4 py-3 text-left font-bold">Status</th>
                <th className="px-4 py-3 text-left font-bold">Applied Date</th>
                <th className="px-4 py-3 text-right font-bold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center text-slate-400 font-medium">
                    <Search size={36} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">No applications match your search query</p>
                    <p className="text-xs text-slate-400 mt-0.5">Try searching by a different name, mobile number, or reset filters.</p>
                  </td>
                </tr>
              ) : (
                results.map((loan, i) => {
                  const leadId = loan.lead_number || loan.leadId || `GP-LEAD-${loan.id}`;
                  const score = Number(loan.cibil_score || loan.crif_score || loan.experian_score || loan.cibilScore || loan.creditScore || 0);

                  let statusBg = "bg-slate-100 text-slate-700 border-slate-200";
                  const s = (loan.status || "").toUpperCase();
                  if (s === "DISBURSED" || s === "SENT_TO_ACCOUNTS") statusBg = "bg-indigo-50 text-indigo-700 border-indigo-200";
                  else if (s === "APPROVED" || s === "SENT TO CREDIT" || s === "SANCTIONED") statusBg = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  else if (s === "REJECTED" || s === "CLOSED") statusBg = "bg-teal-50 text-teal-700 border-teal-200";
                  else if (s === "PENDING" || s === "IN REVIEW") statusBg = "bg-amber-50 text-amber-700 border-amber-200";

                  return (
                    <tr key={`${loan.id}-${i}`} className={`hover:bg-rose-50/20 transition-colors ${i % 2 === 0 ? "bg-white" : "bg-slate-50/40"}`}>
                      {/* Lead & Loan ID */}
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{leadId}</span>
                          <button
                            onClick={() => handleCopy(leadId, "Lead ID")}
                            className="p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                            title="Copy Lead ID"
                          >
                            <Copy size={11} />
                          </button>
                        </div>
                        {loan.loan_id ? (
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                              {loan.loan_id}
                            </span>
                            <button
                              onClick={() => handleCopy(loan.loan_id, "Loan ID")}
                              className="text-slate-400 hover:text-indigo-700 transition cursor-pointer"
                              title="Copy Loan ID"
                            >
                              <Copy size={10} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-mono">App #{loan.id}</span>
                        )}
                      </td>

                      {/* Borrower */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-bold text-slate-900 text-xs">{loan.name || "N/A"}</p>
                        {loan.pan_number && (
                          <p className="text-[10px] font-mono text-slate-400 uppercase">PAN: {loan.pan_number}</p>
                        )}
                      </td>

                      {/* Contact & Email */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-semibold text-slate-800 text-xs">{loan.mobile || loan.phone || "—"}</p>
                        <p className="text-[10px] text-slate-400 truncate max-w-[150px]">{loan.email || "—"}</p>
                      </td>

                      {/* Location */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-medium text-slate-700 text-xs">{loan.city || "—"}</p>
                        <p className="text-[10px] text-slate-400">{loan.state || ""}</p>
                      </td>

                      {/* Loan Amount */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-mono font-bold text-slate-900 text-xs">
                          ₹{Number(loan.loanAmount || loan.loan_amount || 0).toLocaleString("en-IN")}
                        </p>
                        <p className="text-[10px] text-slate-400 capitalize">{loan.purpose || "Personal"}</p>
                      </td>

                      {/* Bureau Score */}
                      <td className="px-4 py-3.5 align-middle">
                        {score > 0 ? (
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-black font-mono border ${
                            score >= 750
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : score >= 700
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : score >= 650
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-teal-50 text-teal-700 border-teal-200"
                          }`}>
                            {score}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-black font-mono border bg-slate-100 text-slate-500 border-slate-200">
                            -1
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 align-middle">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border shadow-2xs ${statusBg}`}>
                          {loan.status || "IN REVIEW"}
                        </span>
                      </td>

                      {/* Applied Date */}
                      <td className="px-4 py-3.5 align-middle text-slate-500 text-[11px] font-medium whitespace-nowrap">
                        {loan.appliedOn || loan.receivedOn || loan.created_at || "—"}
                      </td>

                      {/* Action */}
                      <td className="px-4 py-3.5 align-middle text-right">
                        <button
                          onClick={() => onView(loan)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                          <span>Open</span>
                          <ArrowRight size={11} />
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
    </div>
  );
}

