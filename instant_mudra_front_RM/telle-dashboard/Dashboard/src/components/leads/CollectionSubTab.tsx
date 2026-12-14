import React from "react";
import { BLUE, GREEN_DARK } from "../../app/data";

interface Props {
  loan?: any;
  onReload?: () => void;
}

export function CollectionSubTab({ loan, onReload }: Props = {}) {
  // 1. Collections records STRICTLY from `collections` table ONLY
  const collectionsData = Array.isArray(loan?.collections) ? loan.collections : [];
  
  const collectionRows = collectionsData.map((col: any) => ({
    id: col.collectionId || (col.id ? `#COL-${col.id}` : "—"),
    customerName: col.customerName || loan?.name || "—",
    invoiceNo: col.invoiceNo || loan?.leadId || "—",
    assignedTo: col.assignedTo || "Collection Executive",
    lastFollowUp: col.lastFollowUp || col.createdAt || "—",
    nextFollowUp: col.nextFollowUp || "—",
    promiseDate: col.promiseDate || "—",
    paymentStatus: col.paymentStatus || col.followUpStatus || "PENDING",
    balanceDue: col.balanceDue !== undefined && col.balanceDue !== null ? `₹${Number(col.balanceDue).toLocaleString('en-IN')}` : (col.invoiceAmount ? `₹${Number(col.invoiceAmount).toLocaleString('en-IN')}` : "—"),
    remarks: col.remarks || "—"
  }));

  // 2. Field Visits from `fcu_field_verifications` table
  const fieldVisits = Array.isArray(loan?.field_visits) ? loan.field_visits : [];

  const getStatusBadge = (status: string) => {
    const s = (status || "").toUpperCase();
    if (s.includes("COMPLETED") || s.includes("VERIFIED") || s.includes("PAID") || s.includes("SUCCESS") || s.includes("CLEAR")) {
      return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-green-100 text-green-700 border border-green-200">{status}</span>;
    }
    if (s.includes("PENDING") || s.includes("DRAFT") || s.includes("NOT CONTACTED") || s.includes("PROMISE")) {
      return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-700 border border-amber-200">{status}</span>;
    }
    if (s.includes("PROGRESS") || s.includes("ASSIGNED") || s.includes("SCHEDULED")) {
      return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-blue-700 border border-blue-200">{status}</span>;
    }
    if (s.includes("OVERDUE") || s.includes("REJECT") || s.includes("FAILED") || s.includes("DEFAULT")) {
      return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-red-100 text-red-700 border border-red-200">{status}</span>;
    }
    return <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-700 border border-gray-200">{status || "—"}</span>;
  };

  const cols1 = ["Collection ID", "Customer / Ref", "Assigned Officer", "Last Followup", "Next Followup", "Promise Date", "Payment Status", "Balance Due", "Remarks"];
  const cols2 = ["Visit ID", "Visit Type", "Visit Requested By", "Visit Requested On", "Visit Remarks", "SCM Name", "Visit Status"];

  return (
    <div className="space-y-4">
      {/* 1. COLLECTION TABLE / FOLLOW-UP LEDGER */}
      <div className="bg-white border border-gray-200 rounded overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="text-xs w-full min-w-[700px]">
            <thead>
              <tr style={{ backgroundColor: BLUE }} className="text-white">
                {cols1.map(h => (
                  <th key={h} className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {collectionRows.length > 0 ? (
                collectionRows.map((f: any, i: number) => (
                  <tr key={f.id || i} className="hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2.5 font-medium text-slate-800 font-mono">{f.id}</td>
                    <td className="px-3 py-2.5 text-slate-700 font-medium">{f.customerName} ({f.invoiceNo})</td>
                    <td className="px-3 py-2.5 text-slate-700">{f.assignedTo}</td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{f.lastFollowUp}</td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{f.nextFollowUp}</td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{f.promiseDate}</td>
                    <td className="px-3 py-2.5">{getStatusBadge(f.paymentStatus)}</td>
                    <td className="px-3 py-2.5 font-bold text-slate-900">{f.balanceDue}</td>
                    <td className="px-3 py-2.5 text-slate-700 max-w-xs truncate" title={f.remarks}>{f.remarks}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={cols1.length} className="px-4 py-6 text-center text-gray-400 font-medium">
                    Record Not Found...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. REQUEST FIELD VISIT LEDGER */}
      <div className="bg-white border border-gray-200 rounded overflow-hidden shadow-sm">
        <div className="px-3 py-2 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-between" style={{ backgroundColor: GREEN_DARK }}>
          <span>REQUEST FIELD VISIT</span>
          <span className="text-[11px] font-normal opacity-90">{fieldVisits.length} Visit(s) Recorded</span>
        </div>
        <div className="overflow-x-auto">
          <table className="text-xs w-full min-w-[700px]">
            <thead>
              <tr style={{ backgroundColor: BLUE }} className="text-white">
                {cols2.map(h => (
                  <th key={h} className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {fieldVisits.length > 0 ? (
                fieldVisits.map((v: any, i: number) => (
                  <tr key={v.id || i} className="hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2.5 font-medium text-slate-800">{v.visitId || `#VST-${v.id}`}</td>
                    <td className="px-3 py-2.5 text-slate-700 font-medium">{v.visitType || "Field Verification"}</td>
                    <td className="px-3 py-2.5 text-slate-700">{v.requestedBy || "Credit Team"}</td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{v.requestedOn || "—"}</td>
                    <td className="px-3 py-2.5 text-slate-700 max-w-xs truncate" title={v.remarks}>{v.remarks || "—"}</td>
                    <td className="px-3 py-2.5 text-slate-700">{v.scmName || "Field Agent"}</td>
                    <td className="px-3 py-2.5">{getStatusBadge(v.status)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={cols2.length} className="px-4 py-6 text-center text-gray-400 font-medium">
                    Record Not Found...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
