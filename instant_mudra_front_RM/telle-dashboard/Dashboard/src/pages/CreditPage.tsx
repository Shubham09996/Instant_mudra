import React, { useEffect, useState, useMemo } from "react";
import {
  CreditCard,
  CheckCircle2,
  Clock,
  Filter,
  Search,
  ArrowRight,
  Download,
  Copy,
  TrendingUp,
  ShieldCheck,
  AlertCircle,
  FileText,
  UserCheck
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "../utils/api";

interface CreditPageProps {
  onView?: (loan: any) => void;
  onViewLead?: (lead: any) => void;
  dynamicLeads?: any[];
  initialTab?: "ALL" | "SANCTION" | "PENDING" | "HOLD" | "APPROVED" | "HIGH_VALUE";
}

export function CreditPage({ onView, onViewLead, dynamicLeads, initialTab = "ALL" }: CreditPageProps) {
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<"ALL" | "SANCTION" | "PENDING" | "HOLD" | "APPROVED" | "HIGH_VALUE">(initialTab);

  useEffect(() => {
    async function fetchCreditCases() {
      if (dynamicLeads && dynamicLeads.length > 0) {
        filterAndSet(dynamicLeads);
        return;
      }
      setLoading(true);
      try {
        const response = await apiFetch('/telecaller/leads');
        const result = await response.json();
        if (result.status === 'success' && Array.isArray(result.data)) {
          filterAndSet(result.data);
        }
      } catch (error) {
        console.error("Failed to fetch credit cases:", error);
      } finally {
        setLoading(false);
      }
    }

    function filterAndSet(leads: any[]) {
      // Filter leads sent from telecaller to credit underwriting or sanction
      const creditLeads = leads.filter((lead: any) => {
        const stageUpper = (lead.stage || '').toUpperCase();
        const statusUpper = (lead.status || '').toUpperCase();
        const custStatusUpper = (lead.customerStatus || lead.customer_status || '').toUpperCase();
        const fileStageUpper = (lead.fileStage || lead.file_stage || '').toUpperCase();

        // Telecaller preliminary stages (including COMPLETED) must not appear in Credit before being submitted
        if (
          (fileStageUpper === "NEW" || fileStageUpper === "IN PROGRESS" || fileStageUpper === "ON HOLD" || fileStageUpper === "COMPLETED" || statusUpper === "TELECALLER_COMPLETED") &&
          !statusUpper.includes("CREDIT") && !statusUpper.includes("APPROVED") &&
          !statusUpper.includes("SANCTION") && !statusUpper.includes("AGREEMENT") && !statusUpper.includes("VIDEO_KYC") &&
          !statusUpper.includes("ENACH") && !statusUpper.includes("ACCOUNT") && !statusUpper.includes("DISBURS")
        ) {
          return false;
        }

        return (
          statusUpper.includes("CREDIT") ||
          statusUpper.includes("APPROVED") ||
          statusUpper.includes("SANCTIONED") ||
          statusUpper.includes("DISBURSED") ||
          statusUpper.includes("CAM") ||
          stageUpper.includes("CREDIT") ||
          stageUpper.includes("SANCTION") ||
          stageUpper.includes("REVIEW") ||
          custStatusUpper.includes("CREDIT") ||
          custStatusUpper.includes("SANCTION") ||
          fileStageUpper.includes("REVIEW") ||
          fileStageUpper.includes("SANCTION") ||
          fileStageUpper === "SUBMITTED TO REVIEW" ||
          Boolean(lead.is_reloan) ||
          Boolean(lead.reloan_cycle) ||
          Boolean(lead.cibil_score) ||
          Boolean(lead.loan_agreement) ||
          Boolean(lead.sanction_letter)
        );
      });
      setCases(creditLeads);
    }

    fetchCreditCases();
  }, [dynamicLeads]);

  // Active Filtered Cases
  const filteredCases = useMemo(() => {
    let list = cases;

    if (activeTab === "SANCTION") {
      list = list.filter(c => {
        const s = (c.status || '').toUpperCase();
        const stage = (c.stage || '').toUpperCase();
        const fs = (c.fileStage || c.file_stage || '').toUpperCase();
        const cs = (c.customerStatus || c.customer_status || '').toUpperCase();
        return s.includes("SANCTION") || stage.includes("SANCTION") || fs.includes("SANCTION") || cs.includes("SANCTION");
      });
    } else if (activeTab === "HOLD") {
      list = list.filter(c => {
        const s = (c.status || '').toUpperCase();
        const stage = (c.stage || '').toUpperCase();
        const fs = (c.fileStage || c.file_stage || '').toUpperCase();
        const cs = (c.customerStatus || c.customer_status || '').toUpperCase();
        return s.includes("HOLD") || stage.includes("HOLD") || fs.includes("HOLD") || cs.includes("HOLD");
      });
    } else if (activeTab === "PENDING") {
      list = list.filter(c => {
        const s = (c.status || '').toUpperCase();
        return s !== "APPROVED" && s !== "DISBURSED" && s !== "SANCTIONED" && s !== "CREDIT_APPROVED" && !s.includes("SANCTION") && !s.includes("HOLD");
      });
    } else if (activeTab === "APPROVED") {
      list = list.filter(c => {
        const s = (c.status || '').toUpperCase();
        return s === "APPROVED" || s === "SANCTIONED" || s === "DISBURSED" || s === "CREDIT_APPROVED" || s.includes("SANCTION_APPROVED") || s.includes("AGREEMENT");
      });
    } else if (activeTab === "HIGH_VALUE") {
      list = list.filter(c => Number(c.loanAmount || c.loan_amount || 0) >= 50000);
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(c =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.id && String(c.id).includes(q)) ||
        (c.lead_number && c.lead_number.toLowerCase().includes(q)) ||
        (c.leadId && c.leadId.toLowerCase().includes(q)) ||
        (c.loan_id && c.loan_id.toLowerCase().includes(q)) ||
        (c.mobile && String(c.mobile).includes(q)) ||
        (c.pan_number && c.pan_number.toLowerCase().includes(q))
      );
    }

    return list;
  }, [cases, activeTab, searchTerm]);

  // Metrics
  const totalQueue = cases.length;
  const sanctionCount = cases.filter(c => {
    const s = (c.status || '').toUpperCase();
    const stage = (c.stage || '').toUpperCase();
    const fs = (c.fileStage || c.file_stage || '').toUpperCase();
    return s.includes("SANCTION") || stage.includes("SANCTION") || fs.includes("SANCTION");
  }).length;
  const sanctionHoldCount = cases.filter(c => {
    const s = (c.status || '').toUpperCase();
    const stage = (c.stage || '').toUpperCase();
    const fs = (c.fileStage || c.file_stage || '').toUpperCase();
    return s.includes("HOLD") || stage.includes("HOLD") || fs.includes("HOLD");
  }).length;
  const pendingReview = cases.filter(c => {
    const s = (c.status || '').toUpperCase();
    return s !== "APPROVED" && s !== "DISBURSED" && s !== "SANCTIONED" && s !== "CREDIT_APPROVED";
  }).length;
  const creditApproved = cases.filter(c => {
    const s = (c.status || '').toUpperCase();
    return s === "APPROVED" || s === "SANCTIONED" || s === "DISBURSED" || s === "CREDIT_APPROVED";
  }).length;
  const totalVolume = cases.reduce((acc, c) => acc + Number(c.loanAmount || c.loan_amount || 0), 0);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const handleExportCSV = () => {
    if (filteredCases.length === 0) {
      toast.warning("No credit cases to export.");
      return;
    }
    const headers = ["Lead ID", "Loan ID", "Borrower", "Mobile", "PAN", "Loan Amount (₹)", "Monthly Salary (₹)", "CIBIL", "Credit Status", "Assigned Telecaller", "Submitted Date"];
    const rows = filteredCases.map(c => [
      `"${c.lead_number || c.leadId || `GP-LEAD-${c.id}`}"`,
      `"${c.loan_id || "N/A"}"`,
      `"${c.name || ""}"`,
      `"${c.mobile || c.phone || ""}"`,
      `"${c.pan_number || c.pan || "N/A"}"`,
      `"${c.loanAmount || c.loan_amount || 0}"`,
      `"${c.monthly_income || c.monthlySalary || 0}"`,
      `"${(Number(c.cibil_score || c.crif_score || c.experian_score || c.cibilScore || 0) > 0 ? (c.cibil_score || c.crif_score || c.experian_score || c.cibilScore) : -1)}"`,
      `"${c.status || "IN REVIEW"}"`,
      `"${c.assigned_agent_name || c.telecaller_name || "Telecaller Team"}"`,
      `"${c.appliedOn || c.receivedOn || c.created_at || ""}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Friendly Salary_Credit_Queue_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredCases.length} credit cases to CSV!`);
  };

  const handleOpenLead = (item: any) => {
    if (onView) {
      onView(item);
    } else if (onViewLead) {
      onViewLead(item);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-rose-600">
            <CreditCard size={15} />
            <span>Credit Underwriting & Approvals Unit</span>
          </div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">Credit Review & Sanctions Queue</h2>
          <p className="text-xs text-slate-500">Live operational queue for files submitted by Telecallers for Credit assessment & Sanctioning</p>
        </div>
        <button
          onClick={handleExportCSV}
          className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer w-fit"
        >
          <Download size={13} className="text-amber-400" />
          <span>Export Credit Queue ({filteredCases.length})</span>
        </button>
      </div>

      {/* Top 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Credit Queue */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4.5 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">TOTAL IN CREDIT QUEUE</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{loading ? "..." : totalQueue}</p>
          <p className="text-[10px] text-slate-500 font-semibold mt-0.5">Vol: ₹{totalVolume.toLocaleString("en-IN")}</p>
        </div>

        {/* Pending Review */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4.5 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">UNDER REVIEW / PENDING</p>
          <p className="text-2xl font-black text-amber-500 mt-1">{loading ? "..." : pendingReview}</p>
          <p className="text-[10px] text-amber-600 font-semibold mt-0.5">Awaiting credit decision</p>
        </div>

        {/* Approved / Sanctioned */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4.5 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CREDIT APPROVED / SANCTIONED</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{loading ? "..." : creditApproved}</p>
          <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Ready for disbursal</p>
        </div>

        {/* Approval Rate */}
        <div className="bg-white border border-slate-200/70 rounded-2xl p-4.5 shadow-xs hover:border-slate-300 transition-all">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CREDIT CONVERSION RATE</p>
          <p className="text-2xl font-black text-indigo-600 mt-1">
            {totalQueue > 0 ? Math.round((creditApproved / totalQueue) * 100) : 0}%
          </p>
          <p className="text-[10px] text-indigo-600 font-semibold mt-0.5">Files successfully approved</p>
        </div>
      </div>

      {/* Filter Tabs & Search Omnibar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "ALL", label: `All Credit Queue (${totalQueue})` },
            { id: "SANCTION", label: `Sent to Sanction (${sanctionCount})` },
            { id: "PENDING", label: `Pending Underwriting (${pendingReview})` },
            { id: "HOLD", label: `Sanction / Credit Hold (${sanctionHoldCount})` },
            { id: "APPROVED", label: `Sanctioned & Approved (${creditApproved})` },
            { id: "HIGH_VALUE", label: "High Value (>₹50k)" }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search within Credit Queue */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 w-full md:w-72 focus-within:bg-white focus-within:border-rose-500 transition">
          <Search size={14} className="text-slate-400" />
          <input
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search borrower, PAN, lead ID..."
            className="w-full text-xs outline-none bg-transparent text-slate-800 placeholder-slate-400 font-medium"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm("")} className="text-[10px] font-bold text-slate-400 hover:text-slate-600">
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Credit Queue Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[900px]">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                <th className="px-4 py-3 text-left font-bold">Case / Lead ID</th>
                <th className="px-4 py-3 text-left font-bold">Borrower Details</th>
                <th className="px-4 py-3 text-left font-bold">Requested Loan</th>
                <th className="px-4 py-3 text-left font-bold">Monthly Income</th>
                <th className="px-4 py-3 text-left font-bold">Bureau Score</th>
                <th className="px-4 py-3 text-left font-bold">Credit Status</th>
                <th className="px-4 py-3 text-left font-bold">Owner / Telecaller</th>
                <th className="px-4 py-3 text-right font-bold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400 font-medium">Loading credit cases...</td></tr>
              ) : filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-slate-400 font-medium">
                    <AlertCircle size={32} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">No cases found in Credit Queue</p>
                    <p className="text-xs text-slate-400 mt-0.5">Submit files from Telecaller SubTab to route cases here for credit underwriting.</p>
                  </td>
                </tr>
              ) : (
                filteredCases.map((item, idx) => {
                  const leadId = item.lead_number || item.leadId || `GP-LEAD-${item.id}`;
                  const score = Number(item.cibil_score || item.crif_score || item.experian_score || item.cibilScore || item.creditScore || 0);
                  const isApp = (item.status || "").toUpperCase() === "APPROVED" || (item.status || "").toUpperCase() === "DISBURSED" || (item.status || "").toUpperCase() === "SANCTIONED";

                  return (
                    <tr key={`${item.id}-${idx}`} className={`hover:bg-rose-50/20 transition-colors ${idx % 2 === 0 ? "bg-white" : "bg-slate-50/40"}`}>
                      {/* Case / Lead ID */}
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{leadId}</span>
                          {(item.reloan_cycle || item.is_reloan) && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-purple-600 text-white shadow-2xs font-mono">
                              {item.reloan_cycle || "R1"}
                            </span>
                          )}
                          <button
                            onClick={() => handleCopy(leadId, "Lead ID")}
                            className="p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                            title="Copy Lead ID"
                          >
                            <Copy size={11} />
                          </button>
                        </div>
                        {item.loan_id ? (
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                              {item.loan_id}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-mono">App #{item.id}</span>
                        )}
                      </td>

                      {/* Borrower Details */}
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-slate-900 text-xs">{item.name || "N/A"}</p>
                          {(item.reloan_cycle || item.is_reloan) && (
                            <span className="text-[9px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200">
                              Reloan
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500">{item.mobile || item.phone || "—"}</p>
                        {item.pan_number && (
                          <p className="text-[9px] font-mono text-slate-400 uppercase">PAN: {item.pan_number}</p>
                        )}
                      </td>

                      {/* Requested Loan */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-mono font-bold text-slate-900 text-xs">
                          ₹{Number(item.reloan_amount || item.loanAmount || item.loan_amount || 0).toLocaleString("en-IN")}
                        </p>
                        <p className="text-[10px] text-slate-400 capitalize">
                          {item.is_reloan ? `Reloan (${item.reloan_cycle || 'R1'})` : (item.purpose || "Personal")}
                        </p>
                      </td>

                      {/* Monthly Income */}
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-mono font-bold text-slate-800 text-xs">
                          ₹{Number(item.monthly_income || item.monthlySalary || 0).toLocaleString("en-IN")}
                        </p>
                        <span className="text-[10px] text-emerald-600 font-semibold">Salaried</span>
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
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border shadow-2xs ${
                          isApp
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}>
                          {item.status || "SENT TO CREDIT"}
                        </span>
                      </td>

                      {/* Owner / Telecaller */}
                      <td className="px-4 py-3.5 align-middle text-slate-600 text-xs">
                        {item.is_reloan ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                            ⚡ Direct Reloan
                          </span>
                        ) : (
                          <p className="font-bold text-slate-800">{item.assigned_agent_name || item.telecaller_name || "Telecaller Team"}</p>
                        )}
                        <p className="text-[10px] text-slate-400">{item.appliedOn || item.receivedOn || item.created_at || "Recent"}</p>
                      </td>

                      {/* Action */}
                      <td className="px-4 py-3.5 align-middle text-right">
                        <button
                          onClick={() => handleOpenLead(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                          <span>Review Case</span>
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
