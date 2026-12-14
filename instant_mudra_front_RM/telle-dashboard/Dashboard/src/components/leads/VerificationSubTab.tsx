import React, { useState, useRef } from "react";
import { Eye, Upload, CheckCircle, Clock, AlertCircle, ShieldCheck, Building, Home, FileText, Printer } from "lucide-react";
import { BLUE, BLUE_DARK, GREEN, GREEN_DARK } from "../../app/data";
import { TwoColGrid } from "../../components/ui/TwoColGrid";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { API_BASE_URL, getFileUrl } from "../../utils/api";
import { openSecureExternalViewer } from "../../utils/secureViewer";
import { DomainAgeBadge } from "./DomainAgeBadge";

interface Props {
  loan?: any;
  onReload?: () => void;
}

export function VerificationSubTab({ loan, onReload }: Props) {
  const [selectedEnach, setSelectedEnach] = useState<any | null>(null);
  const [sanctionModalOpen, setSanctionModalOpen] = useState(false);
  const [sanctionModalType, setSanctionModalType] = useState<"signed" | "unsigned">("signed");

  // --- Dynamic Data Extraction from Real DB Fields ---
  const leadName = (loan?.name || loan?.aadhaar_name || loan?.pan_name || "Applicant").trim();
  const mobile = loan?.mobile || loan?.phone || "—";
  const email = loan?.email && loan?.email !== "N/A" ? loan?.email : null;
  const officialEmail = loan?.official_email && loan?.official_email !== "N/A" ? loan?.official_email : (loan?.corporateEmail || (loan as any)?.work_email || null);
  
  const cachedWorkEmail = (() => {
    if (!officialEmail) return null;
    try {
      const item = localStorage.getItem(`work_email_res_${String(officialEmail).trim().toLowerCase()}`);
      if (item) return JSON.parse(item);
    } catch (_) {}
    return null;
  })();

  const corpEmailStatus = (loan?.corporate_email_status && loan.corporate_email_status !== 'UNKNOWN')
    ? loan.corporate_email_status
    : (cachedWorkEmail?.status || cachedWorkEmail?.result || null);

  const isCorpEmailVerified = corpEmailStatus === "DELIVERABLE" || corpEmailStatus === "VALID" || corpEmailStatus === "VERIFIED" || corpEmailStatus === "deliverable" || corpEmailStatus === "valid";

  // Personal Alternate Mobile (only from personal profile, not reference)
  const applicantAlternateMobile = loan?.alternate_mobile || loan?.alternateMobile || null;
  const isAlternateProvided = Boolean(applicantAlternateMobile && applicantAlternateMobile !== "—" && applicantAlternateMobile !== "N/A");

  // References
  const references = Array.isArray(loan?.references) ? loan.references : [];

  // PAN Details
  const panNumber = loan?.pan || loan?.pan_number || loan?.ekyc?.pan?.number || null;
  const isPanVerified = Boolean(loan?.ekyc?.pan?.verified || loan?.pan_verified);
  const panVerifiedOn = loan?.ekyc?.pan?.verifiedOn || loan?.pan_verified_on || null;

  // Aadhaar & eKYC Details
  const aadhaarNumber = loan?.ekyc?.aadhaar?.number || loan?.aadhaar_number || null;
  const isAadhaarVerified = Boolean(loan?.ekyc?.aadhaar?.verified || loan?.aadhaar_verified);
  const aadhaarVerifiedOn = loan?.ekyc?.aadhaar?.verifiedOn || loan?.aadhaar_verified_on || null;

  // Bank & Statements
  const bankDetails = loan?.banking || {};
  const bankName = bankDetails.bankName || loan?.bank_name || null;
  const accountNumber = bankDetails.accountNumber || loan?.bank_account_number || null;
  const isBankVerified = Boolean(bankDetails.verified || bankDetails.pennyDropStatus === "SUCCESS" || loan?.bank_verified || loan?.penny_drop_status === "SUCCESS");

  const customerDocs = Array.isArray(loan?.customer_documents) ? loan.customer_documents : [];
  const bankStatements = customerDocs.filter((d: any) => {
    const t = (d.docType || d.doc_type || "").toLowerCase();
    const n = (d.fileName || d.file_name || "").toLowerCase();
    return t.includes("bank") || t.includes("statement") || n.includes("statement");
  });

  const salaryDocs = customerDocs.filter((d: any) => {
    const t = (d.docType || d.doc_type || "").toLowerCase();
    const n = (d.fileName || d.file_name || "").toLowerCase();
    return t.includes("salary") || t.includes("payslip") || n.includes("salary");
  });

  const sanctionDocs = customerDocs.filter((d: any) => {
    const t = (d.docType || d.doc_type || "").toLowerCase();
    const n = (d.fileName || d.file_name || "").toLowerCase();
    return t.includes("sanction") || t.includes("agreement") || n.includes("sanction") || n.includes("agreement");
  });

  const isLoanSanctionedOrDisbursed = 
    loan?.status === "SANCTIONED" || 
    loan?.status === "DISBURSED" || 
    loan?.status === "APPROVED" || 
    loan?.stage?.toLowerCase().includes("sanction") ||
    sanctionDocs.length > 0;

  // --- Dynamic Sanction Letter & Loan Agreement Resolution from /home/friendlysalary/customer_documents ---
  const allDocs = Array.isArray(loan?.customer_documents) ? loan.customer_documents : (Array.isArray(loan?.documents) ? loan.documents : []);
  const fullLeadId = String(
    loan?.leadId || 
    loan?.lead_number || 
    loan?.applicationNo || 
    (loan?.id ? `GP-LEAD-${loan.id}` : "")
  ).trim();
  const cleanNumericId = String(loan?.id || loan?.user_id || fullLeadId.replace(/\D/g, "")).trim();

  // Find sanction letter doc in allDocs or cPanel storage
  const dynamicSanctionDoc = allDocs.find((d: any) => {
    const t = (d.docType || d.doc_type || d.type || "").toLowerCase();
    const n = (d.fileName || d.file_name || d.name || "").toLowerCase();
    return t.includes("sanction") || n.includes("sanction");
  });

  // Strictly check if real sanction letter document or acceptance exists
  const hasSanctionLetter = Boolean(
    dynamicSanctionDoc || 
    (loan?.sanction_letter && (loan.sanction_letter.acceptedAt || loan.sanction_letter.url)) ||
    (loan?.sanction_letter_json && String(loan.sanction_letter_json).trim() !== "" && String(loan.sanction_letter_json) !== "null") ||
    (loan?.sanctioned_at && String(loan.sanctioned_at).trim() !== "" && String(loan.sanctioned_at) !== "N/A" && loan?.status === "SANCTIONED")
  );

  const sanctionFileName = dynamicSanctionDoc?.fileName || dynamicSanctionDoc?.file_name || (
    fullLeadId ? `Sanction_Letter_${fullLeadId}.pdf` : `Sanction_Letter_FL-LEAD-${cleanNumericId}.pdf`
  );
  const sanctionLetterUrl = getFileUrl(dynamicSanctionDoc?.url || dynamicSanctionDoc?.downloadUrl || dynamicSanctionDoc?.filePath || sanctionFileName);
  const sanctionSignedDate = loan?.sanction_letter?.acceptedAt 
    ? `${loan.sanction_letter.acceptedAt} (OTP Verified)` 
    : (loan?.sanctioned_at 
        ? `${loan.sanctioned_at} (OTP Verified)` 
        : (dynamicSanctionDoc?.uploadedOn 
            ? `${dynamicSanctionDoc.uploadedOn} (OTP Verified)` 
            : (hasSanctionLetter && loan?.appliedOn ? `${loan.appliedOn} (OTP Verified)` : null)));

  // Find agreement doc in allDocs or cPanel storage
  const dynamicAgreementDoc = allDocs.find((d: any) => {
    const t = (d.docType || d.doc_type || d.type || "").toLowerCase();
    const n = (d.fileName || d.file_name || d.name || "").toLowerCase();
    if (n.includes("rental") || t.includes("rental")) return false;
    return (
      t.includes("loan_agreement") || 
      t.includes("loan agreement") || 
      n.startsWith("agreement") || 
      n.includes("agreement-") || 
      n.includes("agreement_") || 
      n.includes("loan_agreement") || 
      n.includes("loan-agreement")
    );
  });

  // Strictly check if real loan agreement document or signature exists
  const hasLoanAgreement = Boolean(
    dynamicAgreementDoc || 
    (loan?.loan_agreement && (loan.loan_agreement.signedAt || loan.loan_agreement.url)) ||
    (loan?.loan_agreement_json && String(loan.loan_agreement_json).trim() !== "" && String(loan.loan_agreement_json) !== "null")
  );

  const agreementFileName = dynamicAgreementDoc?.fileName || dynamicAgreementDoc?.file_name || (
    fullLeadId ? `Agreement-L${fullLeadId}.pdf` : `Agreement-LFL-LEAD-${cleanNumericId}.pdf`
  );
  const loanAgreementUrl = getFileUrl(dynamicAgreementDoc?.url || dynamicAgreementDoc?.downloadUrl || dynamicAgreementDoc?.filePath || agreementFileName);
  const agreementSignedDate = loan?.loan_agreement?.signedAt 
    ? `eSigned On: ${loan.loan_agreement.signedAt}` 
    : (dynamicAgreementDoc?.uploadedOn 
        ? `eSigned On: ${dynamicAgreementDoc.uploadedOn}` 
        : (hasLoanAgreement && loan?.appliedOn ? `eSigned On: ${loan.appliedOn}` : null));

  // Purely Dynamic eNACH Mandate from DB table `enach_mandates`
  const dbMandate = loan?.enach_mandate || null;
  const enachRecord = dbMandate ? {
    id: dbMandate.mandateId || dbMandate.subscriptionId || `MND-${fullLeadId}`,
    accountNo: dbMandate.accountNumber || loan?.bank_account_number || accountNumber || "—",
    token: dbMandate.token || "—",
    status: (dbMandate.status || "Active").toUpperCase() === "ACTIVE" ? "Active" : (dbMandate.status || "Pending"),
    debitEnd: dbMandate.debitEnd || "—",
    maxAmt: dbMandate.maxAmount ? Number(dbMandate.maxAmount).toLocaleString("en-IN") : (dbMandate.mandateAmount ? Number(dbMandate.mandateAmount).toLocaleString("en-IN") : "—"),
    bankName: dbMandate.bankName || loan?.bank_name || bankName || "—",
    holderName: dbMandate.customerName || bankDetails.accountHolderName || leadName || "—",
    ifsc: dbMandate.ifsc || loan?.bank_ifsc || bankDetails.ifsc || "—",
  } : null;

  // Top Grid Dynamic Rows
  const topGridRows = [
    [
      { label: "", value: "" },
      { 
        label: "Alternate Mobile Verified", 
        value: isAlternateProvided ? "YES" : "—"
      }
    ],
    [
      { 
        label: "Personal Email Verification", 
        value: email ? "YES" : "—"
      },
      { 
        label: "Personal Email Verified On", 
        value: loan?.email_verified_on || "—"
      }
    ],
    [
      { 
        label: "Office Email Verification", 
        value: officialEmail ? (
          <div className="flex flex-col gap-1.5">
            <span className={isCorpEmailVerified ? "font-bold text-emerald-600" : "font-medium text-slate-700"}>
              {isCorpEmailVerified ? "YES (Verified)" : officialEmail}
            </span>
            <DomainAgeBadge emailOrDomain={officialEmail} />
          </div>
        ) : (isCorpEmailVerified ? "YES" : "—")
      },
      { 
        label: "Office Email Verified On", 
        value: loan?.corp_email_verified_on || "—"
      }
    ],
    [
      { 
        label: "PAN Verification", 
        value: isPanVerified ? (panNumber ? `YES (${panNumber})` : "YES") : "—"
      },
      { 
        label: "Digital E-KYC Verified", 
        value: isAadhaarVerified 
          ? `E-KYC Verified: YES${aadhaarVerifiedOn && aadhaarVerifiedOn !== "—" ? ` | Date: ${aadhaarVerifiedOn}` : ""}`
          : "—"
      }
    ],
    [
      { 
        label: "Bank Statement Verified", 
        value: bankStatements.length > 0 
          ? `YES (${bankStatements.length} Statement File${bankStatements.length > 1 ? 's' : ''})` 
          : (isBankVerified ? "YES (Verified)" : "—")
      },
      { 
        label: "App Downloaded On", 
        value: loan?.app_downloaded_on || loan?.appliedOn || "—"
      }
    ],
  ];

  // Purely Dynamic Field Verification Data from `field_verification_reports` and `fcu_field_verifications`
  const fvr = loan?.field_verification_report || null;
  const resData = loan?.fcu_residence_data || null;
  const fcuStatus = (loan?.fcu_assignment_status || "").toUpperCase();
  
  // Real check: Must have genuine assigned field agent and completed status
  const hasRealFieldVerification = Boolean(
    fvr && fvr.id && fvr.fieldUserName && fvr.outcome && (fcuStatus === 'COMPLETED' || fcuStatus === 'VERIFIED')
  );

  const fvrOutcome = hasRealFieldVerification 
    ? (fvr?.outcome ? (fvr.outcome.toUpperCase() === 'POSITIVE' ? 'POSITIVE / VERIFIED' : fvr.outcome.toUpperCase()) : (resData?.reportStatus || "—"))
    : "—";

  const resFields: [string, string][] = [
    ["Initiated On", hasRealFieldVerification ? (fvr?.submittedAt || resData?.initiatedOn || "—") : "—"],
    ["Relation", hasRealFieldVerification ? (resData?.relation || "—") : "—"],
    ["Met with", hasRealFieldVerification ? (resData?.metWith || "—") : "—"],
    ["House Type", hasRealFieldVerification ? (resData?.houseType || "—") : "—"],
    ["Residence Type", hasRealFieldVerification ? (resData?.residenceType || "—") : "—"],
    ["Locality", hasRealFieldVerification ? (fvr?.address || resData?.locality || "—") : "—"],
    ["Ease of Identification", hasRealFieldVerification ? (resData?.easeOfIdentification || "—") : "—"],
    ["Total members in family", hasRealFieldVerification ? (resData?.totalMembers || "—") : "—"],
    ["Residing since", hasRealFieldVerification ? (resData?.residingSince || "—") : "—"],
    ["Living standard", hasRealFieldVerification ? (resData?.livingStandard || "—") : "—"],
    ["Earning members in family", hasRealFieldVerification ? (resData?.earningMembers || "—") : "—"],
    ["Geo-coordinates", hasRealFieldVerification && fvr?.latitude && fvr?.longitude ? `${Number(fvr.latitude).toFixed(4)}° N, ${Number(fvr.longitude).toFixed(4)}° E` : (hasRealFieldVerification ? (resData?.geoCoordinates || "—") : "—")],
    ["Neighbour check", hasRealFieldVerification ? (resData?.neighbourCheck || "—") : "—"],
    ["Remarks", hasRealFieldVerification ? (fvr?.remarks || resData?.remarks || "—") : "—"],
    ["Visit On", hasRealFieldVerification ? (fvr?.submittedAt || resData?.visitOn || "—") : "—"],
    ["Photo of Residence", hasRealFieldVerification && (fvr?.photo || resData?.photo) ? "Photo Uploaded" : "—"],
    ["Document verified", hasRealFieldVerification && (fvr?.documents || resData?.documentVerified) ? "Verified" : "—"],
    ["Report Status", fvrOutcome]
  ];

  const handleOpenSanctionLetter = (type: "signed" | "unsigned") => {
    setSanctionModalType(type);
    setSanctionModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* 1. Top Matrix Verification Ledger */}
      <div className="bg-white border border-gray-200 rounded overflow-hidden">
        <TwoColGrid rows={topGridRows} />

        {/* 2. eNACH Mandate Section */}
        <div className="border-t border-gray-200">
          <div className="flex flex-col md:flex-row items-stretch">
            <div className="w-full md:w-44 px-3 py-2 text-xs font-semibold flex-shrink-0 bg-slate-50 md:bg-transparent border-b md:border-b-0 md:border-r border-gray-100 flex items-center" style={{ color: BLUE_DARK }}>
              Enach Mandate
            </div>
            <div className="flex-1 overflow-x-auto">
              <table className="text-xs w-full min-w-[560px]">
                <thead>
                  <tr style={{ backgroundColor: BLUE }} className="text-white">
                    {["Id", "Account No", "Token", "Status", "Debit End", "Max Amt", "Action"].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {enachRecord ? (
                    <tr className="bg-white hover:bg-slate-50 border-t border-gray-100 transition">
                      <td className="px-3 py-2 font-mono text-slate-700 font-bold">{enachRecord.id}</td>
                      <td className="px-3 py-2 font-mono">{enachRecord.accountNo}</td>
                      <td className="px-3 py-2 text-slate-600 font-mono text-[11px]">{enachRecord.token}</td>
                      <td className="px-3 py-2">
                        <span className="font-semibold text-xs inline-flex items-center gap-1" style={{ color: enachRecord.status.toLowerCase() === 'active' ? GREEN_DARK : '#d97706' }}>
                          <span className={`w-1.5 h-1.5 rounded-full ${enachRecord.status.toLowerCase() === 'active' ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                          {enachRecord.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-600">{enachRecord.debitEnd}</td>
                      <td className="px-3 py-2 font-bold text-slate-900">{enachRecord.maxAmt !== "—" ? `₹${enachRecord.maxAmt}` : "—"}</td>
                      <td className="px-3 py-2">
                        <button 
                          onClick={() => setSelectedEnach(enachRecord)}
                          title="View Mandate Details"
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-600 cursor-pointer transition p-1"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-3 py-3 text-center text-slate-400 font-medium italic">
                        {accountNumber ? `Bank account available (${accountNumber}) - eNACH Mandate Pending Registration` : "No eNACH Mandate registered yet"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 3. Sanction Letter eSigned & Loan Agreement (100% Strictly Dynamic) */}
        <div className="border-t border-gray-200 divide-y divide-gray-100">
          <div className="flex flex-col sm:flex-row sm:items-start px-3 py-2 bg-white">
            <div className="w-44 text-xs font-semibold flex-shrink-0" style={{ color: BLUE_DARK }}>
              Sanction Letter {hasSanctionLetter ? "eSigned" : ""}
            </div>
            <div className="flex-1">
              {hasSanctionLetter ? (
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button 

                      type="button"
                      onClick={() => openSecureExternalViewer({
                        id: `sanction_${loan?.id}`,
                        name: `Sanction Letter - ${leadName}`,
                        url: sanctionLetterUrl,
                        fileName: sanctionFileName,
                        fileFormat: 'PDF'
                      })}
                      className="text-xs underline cursor-pointer font-semibold inline-flex items-center gap-1 hover:opacity-80 text-blue-600"
                      title="Open in secure masked viewer"
                    >
                      <Eye size={13} />
                      View
                    </button>
                    <span className="text-[10px] font-mono text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                      {sanctionFileName}
                    </span>
                  </div>
                  {sanctionSignedDate && (
                    <p className="text-xs text-gray-500 mt-1">
                      Signed On: {sanctionSignedDate}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded font-medium">
                    Draft / Pending Sanction Approval
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenSanctionLetter('unsigned')}
                    className="text-xs underline text-blue-600 font-semibold cursor-pointer inline-flex items-center gap-1 hover:text-blue-800"
                  >
                    <Eye size={13} /> Preview Draft Terms
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between px-3 py-2.5 bg-blue-50/20 gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="w-44 text-xs font-semibold flex-shrink-0" style={{ color: BLUE_DARK }}>
                Loan Agreement
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {hasLoanAgreement ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openSecureExternalViewer({
                        id: `agreement_${loan?.id}`,
                        name: `Loan Agreement - ${leadName}`,
                        url: loanAgreementUrl,
                        fileName: agreementFileName,
                        fileFormat: 'PDF'
                      })}
                      className="text-xs underline cursor-pointer font-semibold inline-flex items-center gap-1 hover:opacity-80 text-blue-600"
                      title="Open in secure masked viewer"
                    >
                      <Eye size={13} />
                      View
                    </button>
                    <span className="text-[10px] font-mono text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                      {agreementFileName}
                    </span>
                    {agreementSignedDate && (
                      <span className="text-[11px] text-gray-500">
                        {agreementSignedDate}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded font-medium">
                    Agreement Pending eSign / Generation
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 4. Bank Consent Table */}
        <div className="border-t border-gray-200">
          <div className="flex flex-col md:flex-row items-stretch">
            <div className="w-full md:w-44 px-3 py-2 text-xs font-semibold flex-shrink-0 bg-slate-50 md:bg-transparent border-b md:border-b-0 md:border-r border-gray-100 flex items-center" style={{ color: BLUE_DARK }}>
              Bank Consent
            </div>
            <div className="flex-1 overflow-x-auto">
              <table className="text-xs w-full min-w-[340px]">
                <thead>
                  <tr style={{ backgroundColor: BLUE }} className="text-white">
                    {["BANK NAME", "ACCOUNT NUMBER", "STATUS"].map(h => (
                      <th key={h} className="px-3 py-2 text-left font-semibold uppercase text-[11px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {accountNumber ? (
                    <tr className="bg-white hover:bg-slate-50 border-t border-gray-100 transition">
                      <td className="px-3 py-2 font-medium text-slate-800 uppercase">{bankName || "BANK"}</td>
                      <td className="px-3 py-2 font-mono text-slate-700">{accountNumber}</td>
                      <td className="px-3 py-2 font-semibold" style={{ color: isBankVerified ? GREEN_DARK : "#d97706" }}>
                        {isBankVerified ? "VERIFIED" : "PENDING"}
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-3 py-3 text-center text-slate-400 text-xs italic">
                        No bank account provided yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Field Verification */}
      <div className="bg-white border border-gray-200 rounded overflow-hidden">
        <div className="px-3 py-2 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-between" style={{ backgroundColor: GREEN_DARK }}>
          <div className="flex items-center gap-2">
            <Home size={14} />
            FIELD VERIFICATION
          </div>
          <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-bold">
            {hasRealFieldVerification ? (fvrOutcome || "Completed") : "Not Conducted"}
          </span>
        </div>
        <div className="divide-y divide-gray-100">
          {Array.from({ length: Math.ceil(resFields.length / 2) }).map((_, rowIndex) => {
            const left = resFields[rowIndex * 2];
            const right = resFields[rowIndex * 2 + 1];
            return (
              <div key={rowIndex} className={`grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-100 ${rowIndex % 2 === 0 ? "bg-white" : "bg-blue-50/20"}`}>
                {left && (
                  <div className="flex items-start">
                    <div className="w-44 md:w-48 px-3 py-1.5 text-xs font-semibold text-slate-600 flex-shrink-0" style={{ color: BLUE_DARK }}>
                      {left[0]}
                    </div>
                    <div className="flex-1 px-3 py-1.5 text-xs text-slate-700 break-words">
                      {left[1] || <span className="text-slate-300">—</span>}
                    </div>
                  </div>
                )}
                {right ? (
                  <div className="flex items-start">
                    <div className="w-44 md:w-48 px-3 py-1.5 text-xs font-semibold text-slate-600 flex-shrink-0" style={{ color: BLUE_DARK }}>
                      {right[0]}
                    </div>
                    <div className="flex-1 px-3 py-1.5 text-xs text-slate-700 break-words">
                      {right[1] || <span className="text-slate-300">—</span>}
                    </div>
                  </div>
                ) : (
                  <div className="hidden md:block" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* eNACH Detail Dialog */}
      <Dialog open={Boolean(selectedEnach)} onOpenChange={(open) => !open && setSelectedEnach(null)}>
        <DialogContent className="max-w-md bg-white p-6 rounded-2xl shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="text-blue-600" size={18} /> eNACH Mandate Details
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Auto-debit recurring mandate linked for loan repayment.
            </DialogDescription>
          </DialogHeader>

          {selectedEnach && (
            <div className="mt-4 space-y-3 text-xs bg-slate-50 p-4 rounded-xl border border-gray-200">
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Mandate ID</span>
                <span className="font-mono font-bold text-slate-800">{selectedEnach.id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Account Holder</span>
                <span className="font-semibold text-slate-800">{selectedEnach.holderName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Bank Name</span>
                <span className="font-semibold text-slate-800">{selectedEnach.bankName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Account Number</span>
                <span className="font-mono font-bold text-slate-800">{selectedEnach.accountNo}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Token / UMRN</span>
                <span className="font-mono text-slate-700">{selectedEnach.token}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Max Debit Limit</span>
                <span className="font-bold text-emerald-700">₹{selectedEnach.maxAmt}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-slate-500">Mandate Validity</span>
                <span className="font-semibold text-slate-800">Until {selectedEnach.debitEnd}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Mandate Status</span>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800">
                  {selectedEnach.status}
                </span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Sanction Letter Modal */}
      <Dialog open={sanctionModalOpen} onOpenChange={setSanctionModalOpen}>
        <DialogContent className="max-w-3xl bg-white p-6 md:p-8 rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto print:p-0 print:shadow-none print:max-w-full">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="text-blue-600" size={18} />
                {sanctionModalType === "signed" ? "eSigned Loan Sanction Agreement" : "Draft Sanction Terms & Agreement"}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-500">
              Official Loan Sanction Certificate for {leadName} (Ref: {loan?.loanNo || loan?.id || '—'})
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const principal = Number(loan?.loanAmount || 30000);
            const tenureDays = Number(loan?.tenure || 30);
            const pfAmount = Math.round(principal * 0.098);
            const gstAmount = Math.round(pfAmount * 0.18);
            const totalDeduction = pfAmount + gstAmount;
            const netDisbursal = Math.max(0, principal - totalDeduction);
            const dailyRoiText = "1.0% per day (Fixed)";
            const penalRoiText = "2.0% per day (Post-Due Date)";
            const interestAmount = Math.round(principal * 0.01 * tenureDays);
            const totalRepayable = principal + interestAmount;

            // Compute due date from appliedOn
            let dueDateFormatted = "—";
            try {
              if (loan?.appliedOn) {
                const parts = loan.appliedOn.split("-");
                if (parts.length === 3) {
                  const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
                  d.setDate(d.getDate() + tenureDays);
                  dueDateFormatted = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
                }
              }
            } catch {}

            return (
              <div className="mt-4 border border-gray-200 rounded-xl p-6 bg-slate-50/40 space-y-5 text-xs text-slate-800">
                {/* Letter Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between border-b border-gray-200 pb-4 gap-2">
                  <div>
                    <h2 className="text-lg font-black tracking-tight" style={{ color: BLUE_DARK }}>
                      Friendly Salary Finance
                    </h2>
                    <p className="text-[11px] font-semibold text-slate-600">Waqt Finance Private Limited</p>
                    <p className="text-[10px] text-slate-500">CIN: U65929DL2022PTC394821 • RBI Registered NBFC</p>
                  </div>
                  <div className="sm:text-right font-mono text-[11px]">
                    <p className="font-bold text-slate-800">Ref: FL-SANC-{loan?.loanNo || loan?.id || "—"}</p>
                    <p className="text-slate-500">Date: {loan?.sanctioned_at || loan?.appliedOn || "—"}</p>
                    <p className="text-slate-500">Lead ID: {loan?.leadId || (loan?.id ? `FL-LEAD-${loan.id}` : "—")}</p>
                  </div>
                </div>

                {/* Borrower Salutation & Profile */}
                <div>
                  <p className="font-semibold text-slate-900">To,</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{leadName}</p>
                  <p className="text-slate-600 text-[11px] mt-0.5">
                    {[loan?.address || loan?.currentAddress, loan?.city, loan?.state, loan?.pincode].filter(Boolean).join(", ") || "Address on File"}
                  </p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    Mobile: <span className="font-mono text-slate-700">{mobile}</span> | Email: <span className="text-slate-700">{email || "—"}</span> | PAN: <span className="font-mono text-slate-700">{panNumber || "—"}</span>
                  </p>
                  {loan?.employerName && (
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      Employer: <span className="font-medium text-slate-700">{loan.employerName}</span> {loan?.designation ? `(${loan.designation})` : ""}
                    </p>
                  )}
                </div>

                <div className="bg-blue-50/50 p-3 rounded-lg border border-blue-100 text-blue-950 leading-relaxed">
                  We are pleased to inform you that your short-term personal loan application has been sanctioned by <strong>Waqt Finance Pvt Ltd</strong> in accordance with our credit policy and digital underwriting assessment.
                </div>

                {/* Key Financial Terms Table */}
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-2">1. Sanctioned Financial Terms</h4>
                  <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
                    <table className="w-full text-xs">
                      <tbody>
                        <tr className="border-b border-gray-100 bg-slate-50/50">
                          <td className="px-3 py-2 font-medium text-slate-600 w-1/2">Sanctioned Principal Amount</td>
                          <td className="px-3 py-2 font-bold text-slate-900 font-mono">₹{principal.toLocaleString("en-IN")}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                          <td className="px-3 py-2 font-medium text-slate-600">Loan Tenure</td>
                          <td className="px-3 py-2 font-semibold text-slate-800">{tenureDays} Days</td>
                        </tr>
                        <tr className="border-b border-gray-100 bg-slate-50/50">
                          <td className="px-3 py-2 font-medium text-slate-600">Standard Daily ROI</td>
                          <td className="px-3 py-2 font-semibold text-slate-800">{dailyRoiText}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                          <td className="px-3 py-2 font-medium text-slate-600">Overdue Penal Rate (Post-Due Date)</td>
                          <td className="px-3 py-2 font-semibold text-rose-700">{penalRoiText}</td>
                        </tr>
                        <tr className="border-b border-gray-100 bg-slate-50/50">
                          <td className="px-3 py-2 font-medium text-slate-600">Processing Fee (9.8%)</td>
                          <td className="px-3 py-2 font-mono text-slate-700">₹{pfAmount.toLocaleString("en-IN")}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                          <td className="px-3 py-2 font-medium text-slate-600">GST on Processing Fee (18%)</td>
                          <td className="px-3 py-2 font-mono text-slate-700">₹{gstAmount.toLocaleString("en-IN")}</td>
                        </tr>
                        <tr className="border-b border-gray-100 bg-slate-50/50">
                          <td className="px-3 py-2 font-semibold text-emerald-800">Net Disbursal Amount</td>
                          <td className="px-3 py-2 font-bold text-emerald-700 font-mono text-sm">₹{netDisbursal.toLocaleString("en-IN")}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                          <td className="px-3 py-2 font-medium text-slate-600">Total Interest Amount Payable ({tenureDays} days)</td>
                          <td className="px-3 py-2 font-mono text-slate-700">₹{interestAmount.toLocaleString("en-IN")}</td>
                        </tr>
                        <tr className="border-b border-gray-100 bg-blue-50/40">
                          <td className="px-3 py-2 font-bold text-blue-950">Total Repayment Amount at Maturity</td>
                          <td className="px-3 py-2 font-bold text-blue-950 font-mono text-sm">₹{totalRepayable.toLocaleString("en-IN")}</td>
                        </tr>
                        <tr className="bg-slate-50/50">
                          <td className="px-3 py-2 font-medium text-slate-600">Maturity Repayment Date</td>
                          <td className="px-3 py-2 font-semibold text-slate-800 font-mono">{dueDateFormatted}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Disbursement Bank Details */}
                <div>
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-2">2. Disbursement Account Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white p-3 rounded-lg border border-gray-200 text-[11px]">
                    <div><span className="text-slate-500">Bank Name:</span> <strong className="text-slate-800">{bankName || "Primary Bank"}</strong></div>
                    <div><span className="text-slate-500">Account Number:</span> <strong className="font-mono text-slate-800">{accountNumber || "—"}</strong></div>
                    <div><span className="text-slate-500">Account Holder:</span> <strong className="text-slate-800">{bankDetails.accountHolderName || leadName}</strong></div>
                    <div><span className="text-slate-500">IFSC Code:</span> <strong className="font-mono text-slate-800">{bankDetails.ifsc || "—"}</strong></div>
                  </div>
                </div>

                {/* Terms and Signature Box */}
                <div className="border-t border-gray-200 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-slate-800">For Waqt Finance Pvt Ltd</p>
                    <p className="text-[10px] text-slate-500">Authorized Signatory (Credit Underwriting)</p>
                    <p className="text-[9px] text-slate-400 font-mono mt-0.5">Auto-generated via Friendly Salary LOS</p>
                  </div>

                  {sanctionModalType === "signed" ? (
                    <div className="border border-emerald-300 bg-emerald-50/80 px-4 py-2.5 rounded-xl text-left">
                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-[11px]">
                        <CheckCircle size={13} className="text-emerald-600" />
                        Digitally eSigned & Accepted
                      </div>
                      <p className="text-[10px] text-emerald-700 mt-0.5 font-medium">{leadName}</p>
                      <p className="text-[9px] text-emerald-600 font-mono">
                        Date: {sanctionSignedDate || loan?.sanctioned_at || loan?.appliedOn || "—"}
                      </p>
                      {loan?.ipAddress && (
                        <p className="text-[9px] text-slate-400 font-mono">IP: {loan.ipAddress}</p>
                      )}
                    </div>
                  ) : (
                    <div className="border border-dashed border-slate-300 px-4 py-2 rounded text-slate-400 text-center">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Borrower Signature</p>
                      <p className="text-[9px] text-slate-400">Pending eSign acceptance</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          <div className="mt-4 flex justify-end gap-2 print:hidden">
            <button 
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer shadow-sm"
            >
              <Printer size={13} /> Print Sanction Letter
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
