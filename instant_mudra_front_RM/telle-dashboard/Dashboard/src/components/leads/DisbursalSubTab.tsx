import React from "react";
import { SimpleGridTab } from "./SimpleGridTab";

export function DisbursalSubTab({ loan }: { loan?: any }) {
  const activeLoan = (loan?.loans && loan.loans.length > 0) ? loan.loans[0] : null;
  const isApproved = Boolean(activeLoan?.isApproved || ['APPROVED', 'DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes((activeLoan?.status || '').toUpperCase()));
  const isDisbursed = Boolean(activeLoan?.isDisbursed || ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes((activeLoan?.status || '').toUpperCase()));
  
  const principal = Number(activeLoan?.loanAmount || loan?.loanAmount || 0);
  const pf = activeLoan?.processingFee || Math.round(principal * 0.098);
  const gst = activeLoan?.gstOnPf || Math.round(pf * 0.18);
  const totalDeductions = activeLoan?.totalDeductions || (pf + gst);
  const netDisbursed = activeLoan?.netDisbursedAmount || Math.max(0, principal - totalDeductions);
  const bank = loan?.banking || {};

  const rows = [
    [
      { label: "Loan ID", value: loan?.loan_id || loan?.loanId || activeLoan?.loan_id || activeLoan?.loanNo || "— (Not Assigned)" },
      { label: "Customer Name", value: (loan?.name || activeLoan?.bankAccount?.accountHolder || "Customer").toUpperCase() }
    ],
    [
      { label: isApproved ? "Loan Sanctioned (Gross)" : "Loan Requested (Gross)", value: principal > 0 ? `₹${principal.toLocaleString("en-IN")}` : "—" },
      { label: "Net Principal Disbursed", value: isDisbursed ? `₹${netDisbursed.toLocaleString("en-IN")}` : "Pending Disbursal" }
    ],
    [
      { label: "Processing Fee (9.8%)", value: principal > 0 ? `₹${pf.toLocaleString("en-IN")}` : "—" },
      { label: "GST on PF (18%)", value: principal > 0 ? `₹${gst.toLocaleString("en-IN")}` : "—" }
    ],
    [
      { label: "Total Upfront Deductions", value: principal > 0 ? `₹${totalDeductions.toLocaleString("en-IN")}` : "—" },
      { label: "Daily Rate of Interest (ROI)", value: isApproved ? (activeLoan?.roi || "1.0% / day (Fixed)") : "1.0% / day (Standard)" }
    ],
    [
      { label: "Tenure Approved", value: (activeLoan?.tenureDays || loan?.tenure) ? `${activeLoan?.tenureDays || loan?.tenure} Days` : "—" },
      { label: "Overdue Penal ROI (p.d.)", value: "2.0% / day (Post-Due Date)" }
    ],
    [
      { label: "Disbursal Channel", value: isDisbursed ? "IMPS Payout (Instant Direct Credit)" : "Pending Disbursal" },
      { label: "Payable Account", value: bank.accountNumber || activeLoan?.bankAccount?.accountNumber || "Not Provided" }
    ],
    [
      { label: "Bank IFSC Code", value: bank.ifsc || activeLoan?.bankAccount?.ifsc || "—" },
      { label: "Account Holder Name", value: bank.accountName || activeLoan?.bankAccount?.accountHolder || loan?.name || "—" }
    ],
    [
      { label: "Disbursal Status", value: (activeLoan?.status || loan?.stage || loan?.status || "IN REVIEW").toUpperCase() },
      { label: "Disbursal Reference No. / UTR", value: isDisbursed ? (bank.utr || activeLoan?.bankAccount?.utr || "Pending UTR") : "Pending Disbursal" }
    ],
  ];

  return <SimpleGridTab rows={rows} />;
}
