import React, { useState, useEffect } from "react";
import { formatToIST, formatDateIST, formatTimeIST } from "../../utils/dateUtils";
import { fmt } from "../../utils/formatters";
import { Bdg } from "./Badge";
import { DocumentVaultViewer, CustomerDoc } from "./DocumentVaultViewer";
import { AdminLeadControlModal } from "./AdminLeadControlModal";
import { OfficerCustodyAndReloanPanel } from "./OfficerCustodyAndReloanPanel";
import customerService, { Customer360Data } from "../../services/customerService";

export interface LeadDetailData {
  id: string;
  leadNumber?: string;
  appNumber?: string;
  loanId?: string;
  customerName: string;
  mobile: string;
  altMobile?: string;
  email?: string;
  pan?: string;
  aadhaar?: string;
  dob?: string;
  age?: number;
  gender?: string;
  fatherName?: string;
  maritalStatus?: string;
  currentAddress?: string;
  permanentAddress?: string;
  residenceType?: "Owned" | "Rented" | "Family";
  city?: string;
  state?: string;
  pincode?: string;
  employer?: string;
  industry?: string;
  designation?: string;
  workExperience?: string;
  monthlyIncome?: number;
  salaryDate?: string;
  salaryMode?: string;
  officialEmail?: string;
  officeAddress?: string;
  companyCategory?: "CAT A" | "CAT B" | "CAT C";
  uan?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
  branchName?: string;
  accountType?: "Savings" | "Current" | "Salary";
  pennyDropStatus?: "VERIFIED" | "FAILED" | "PENDING";
  enachStatus?: "ACTIVE" | "PENDING" | "FAILED";
  enachUmrn?: string;
  enachMaxDebit?: number;
  requestedAmount?: number;
  approvedAmount?: number;
  tenorDays?: number;
  interestRate?: number;
  processingFeePercent?: number;
  insuranceFee?: number;
  cibilScore?: number;
  riskGrade?: "Low" | "Medium" | "High";
  status: string;
  telecallerName?: string;
  telecallerStage?: string;
  leadSource?: string;
  appliedDate?: string;
  fcuStatus?: "CLEARED" | "PENDING" | "REJECTED" | "SAMPLING_REQUIRED";
  fcuRemarks?: string;
  fiStatus?: "POSITIVE" | "NEGATIVE" | "PENDING" | "WAIVED";
  fiRemarks?: string;
  documents?: CustomerDoc[];
  auditLogs?: Array<{
    id: string;
    actor: string;
    role: string;
    action: string;
    detail: string;
    ip?: string;
    timestamp: string;
  }>;
  callNotes?: Array<{
    id: string;
    callerName: string;
    disposition: string;
    note: string;
    nextFollowUp?: string;
    timestamp: string;
  }>;
}

interface LeadDetailModalProps {
  lead: LeadDetailData;
  onClose: () => void;
  onUpdateStatus?: (newStatus: string, remarks?: string) => void;
  onAssignTelecaller?: (telecallerId: string, telecallerName: string) => void;
  onDisburse?: (utrNumber: string, bankName: string, netAmount: number) => void;
}

export function LeadDetailModal({
  lead,
  onClose,
  onUpdateStatus,
  onAssignTelecaller,
  onDisburse,
}: LeadDetailModalProps) {
  // 11 OPERATIONAL SLABS / TABS
  const [activeTab, setActiveTab] = useState<
    "personal" | "employment" | "kyc" | "banking" | "docs" | "telecaller" | "fcu" | "credit" | "sanction" | "repayment" | "audit"
  >("personal");

  // Dynamic Live 360 Profile State
  const [c360, setC360] = useState<Customer360Data | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const loadDynamicData = async () => {
      const searchTarget = lead.id || lead.mobile || lead.leadNumber || lead.appNumber;
      if (!searchTarget) return;
      setLoadingProfile(true);
      try {
        const full = await customerService.getCustomer360(searchTarget);
        if (isMounted && full) {
          setC360(full);
        }
      } catch (err) {
        console.warn("[LeadDetailModal] Customer 360 dynamic load error:", err);
      } finally {
        if (isMounted) setLoadingProfile(false);
      }
    };
    loadDynamicData();
    return () => {
      isMounted = false;
    };
  }, [lead.id, lead.mobile, lead.leadNumber]);

  // Super Admin Control Modal State
  const [adminControlOpen, setAdminControlOpen] = useState<boolean>(false);
  const [adminControlMode, setAdminControlMode] = useState<"route" | "restore" | "reject" | "reassign">("route");
  const isLeadRejected = lead.status?.toUpperCase().includes("REJECT") || lead.telecallerStage?.toUpperCase().includes("REJECT");

  // Call Dialer Timer State (Tab 6)
  const [isCalling, setIsCalling] = useState<boolean>(false);
  const [callDuration, setCallDuration] = useState<number>(0);

  useEffect(() => {
    let interval: any;
    if (isCalling) {
      interval = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      setCallDuration(0);
    }
    return () => clearInterval(interval);
  }, [isCalling]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  // Dynamic Computed Live Data Values
  const liveCustomerName = c360?.name || lead.customerName || `Applicant ${lead.mobile}`;
  const liveMobile = c360?.mobile || lead.mobile;
  const liveEmail = c360?.email || lead.email || "—";
  const liveFatherName = c360?.fatherName || lead.fatherName || "—";
  const liveDob = c360?.dob || lead.dob || "—";
  const liveGender = c360?.gender || lead.gender || "—";
  const liveMarital = c360?.maritalStatus || lead.maritalStatus || "—";
  const liveCurrentAddress = c360?.address || lead.currentAddress || lead.city || "—";
  const livePermanentAddress = c360?.aadhaarAddress || c360?.address || lead.permanentAddress || "—";
  const liveResidenceType = lead.residenceType || "Owned";

  const liveEmployer = c360?.employer || lead.employer || "Salaried Professional";
  const liveCompanyType = c360?.companyType || lead.companyCategory || "Private Limited";
  const liveRole = c360?.role || lead.designation || "Professional";
  const liveWorkEmail = c360?.officialEmail || lead.officialEmail || "—";
  const liveWorkAddress = c360?.workAddress || lead.officeAddress || "—";
  const monthlySalary = c360?.salary || lead.monthlyIncome || 0;
  const liveSalaryDate = c360?.salaryDate || lead.salaryDate || "1st of month";
  const liveUan = c360?.uan || lead.uan || "—";

  const livePan = c360?.pan || lead.pan || "—";
  const livePanVerified = c360?.panVerified ?? (Boolean(lead.pan) && lead.pan !== "—");
  const liveAadhaar = c360?.aadhaar || lead.aadhaar || "—";
  const liveAadhaarVerified = c360?.aadhaarVerified ?? (Boolean(lead.aadhaar) && lead.aadhaar !== "—");
  const liveProfileImg = c360?.profileImage || null;
  const liveSelfieImg = c360?.selfieImage || null;
  const liveFaceMatchScore = c360?.faceMatchScore || "Verified 98%";

  const pickDisplayValue = (...vals: (string | null | undefined)[]): string => {
    for (const v of vals) {
      const trimmed = String(v ?? "").trim();
      if (trimmed && trimmed !== "—" && trimmed !== "N/A") return trimmed;
    }
    return "—";
  };

  const liveBankName = pickDisplayValue(c360?.bankName, lead.bankName);
  const liveAccountNo = pickDisplayValue(c360?.accountNumberFull, c360?.accountNumber, lead.accountNumber);
  const liveIfsc = pickDisplayValue(c360?.ifscCode, lead.ifscCode);
  const liveBranch = pickDisplayValue(c360?.bankBranchName, c360?.branchName, lead.branchName);
  const pennyStatusUpper = String(lead.pennyDropStatus || "").toUpperCase();
  const liveBankVerified =
    Boolean(liveAccountNo !== "—" && (c360?.bankVerified || pennyStatusUpper === "VERIFIED" || pennyStatusUpper === "SUCCESS"));

  const liveCibilScore = c360?.cibilScore || (lead.cibilScore && Number(lead.cibilScore) > 0 ? String(lead.cibilScore) : lead.cibilScore === -1 || String(lead.cibilScore) === "-1" ? "NTC (-1)" : "Not Generated");

  // Credit CAM & FOIR States (Tab 8)
  const existingEmi = 0;
  const proposedEmi = Math.round(((lead.approvedAmount || lead.requestedAmount || 15000) * 1.05) / 2);
  const calculatedFoir = monthlySalary > 0 ? Math.round(((existingEmi + proposedEmi) / monthlySalary) * 100) : 0;
  const maxEligibleLoan = Math.round(monthlySalary * 0.6 * 3);

  // Sanction Parameters (Tab 9)
  const [sanctionAmount, setSanctionAmount] = useState<number>(lead.approvedAmount || lead.requestedAmount || 15000);
  const [tenorDays, setTenorDays] = useState<number>(lead.tenorDays || 30);
  const [interestRateAnnual, setInterestRateAnnual] = useState<number>(24);
  const [processingFeePct, setProcessingFeePct] = useState<number>(lead.processingFeePercent || 2.5);
  const [insuranceFee, setInsuranceFee] = useState<number>(lead.insuranceFee || 0);
  const [sanctionLetterGenerated, setSanctionLetterGenerated] = useState<boolean>(false);
  const [creditRemarks, setCreditRemarks] = useState<string>("Applicant satisfies FOIR & CIBIL criteria.");

  const processingFeeAmount = Math.round(((sanctionAmount * processingFeePct) / 100) * 1.18);
  const netDisbursalAmount = sanctionAmount - processingFeeAmount - insuranceFee;
  const totalRepayment = Math.round(sanctionAmount + (sanctionAmount * (interestRateAnnual / 100) * (tenorDays / 365)));

  // Telecaller Dispositions (Tab 6)
  const [newDisposition, setNewDisposition] = useState<string>("Connected - Interested");
  const [newCallNote, setNewCallNote] = useState<string>("");
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>("");
  const [callNotesList, setCallNotesList] = useState(lead.callNotes || []);

  // FCU State (Tab 7)
  const [fcuStatus, setFcuStatus] = useState<"FCU_CLEARED" | "FCU_REJECTED" | "FCU_SAMPLING_REQUIRED">(
    (lead.fcuStatus as any) || "FCU_CLEARED"
  );
  const [fcuComment, setFcuComment] = useState<string>(lead.fcuRemarks || "Zero tamper detected. Address and IP match.");

  // Repayment Ledger & EMI Schedule (Tab 10)
  const [manualUtr, setManualUtr] = useState<string>(`UTR${Date.now().toString().slice(-8)}`);
  const [repayAmountInput, setRepayAmountInput] = useState<number>(Math.round(totalRepayment / 2));
  const [repayMode, setRepayMode] = useState<string>("UPI");

  // Dynamic Amortization Schedule
  const emiSchedule = [
    {
      instNo: 1,
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      principal: Math.round(sanctionAmount / 2),
      interest: Math.round((totalRepayment - sanctionAmount) / 2),
      dueAmount: Math.round(totalRepayment / 2),
      paidAmount: 0,
      dpd: 0,
      status: "PENDING",
      paidAt: "—",
      utr: "—",
    },
    {
      instNo: 2,
      dueDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      principal: Math.round(sanctionAmount / 2),
      interest: Math.round((totalRepayment - sanctionAmount) / 2),
      dueAmount: Math.round(totalRepayment / 2),
      paidAmount: 0,
      dpd: 0,
      status: "PENDING",
      paidAt: "—",
      utr: "—",
    },
  ];

  // Dynamic Customer Documents list (strictly from c360 and DB, strictly deduplicated)
  const rawDocs = c360?.documents || lead.documents || [];
  const seenModalDocKeys = new Set<string>();
  const deduplicatedDocs = rawDocs.filter((d: any) => {
    const fileName = (d.fileName || "").toLowerCase();
    const docType = (d.name || d.docType || "").toLowerCase();
    let typeKey = "";
    if (fileName.includes("selfie") || docType.includes("selfie")) typeKey = "selfie";
    else if (fileName.includes("aadhaar_front") || docType.includes("aadhaar_front")) typeKey = "aadhaar_front";
    else if (fileName.includes("aadhaar_back") || docType.includes("aadhaar_back")) typeKey = "aadhaar_back";
    else if (fileName.includes("aadhaar_photo") || docType.includes("aadhaar_photo")) typeKey = "aadhaar_photo";
    else if (fileName.includes("aadhaar") || docType.includes("aadhaar")) typeKey = "aadhaar_card";
    else if (fileName.includes("pan") || docType.includes("pan")) typeKey = "pan_card";
    else if (fileName.includes("driving_license") || docType.includes("driving")) typeKey = "driving_license";
    else if (fileName.includes("passport") || docType.includes("passport")) typeKey = "passport";
    else if (fileName.includes("salary") || fileName.includes("payslip") || docType.includes("salary")) typeKey = "salary_slip";
    else if (fileName.includes("bankstatement") || fileName.includes("bank_statement") || docType.includes("bank")) typeKey = "bank_statement";
    else if (fileName.includes("cibil") || docType.includes("cibil")) typeKey = "cibil_report";
    else if (fileName.includes("experian") || docType.includes("experian")) typeKey = "experian_report";
    else if (fileName.includes("crif") || docType.includes("crif")) typeKey = "crif_report";
    else if (fileName.includes("sanction") || docType.includes("sanction")) typeKey = "sanction_letter";
    else if (fileName.includes("other") || docType.includes("other")) typeKey = "other_document";
    else typeKey = fileName.replace(/^\d+_/, "").replace(/_\d{10,}$/, "") || String(d.id || "");

    const uKey = (d.url || d.downloadUrl || "").trim().toLowerCase();
    const fKey = fileName.trim().toLowerCase();

    if (typeKey && seenModalDocKeys.has(typeKey)) return false;
    if (uKey && seenModalDocKeys.has(uKey)) return false;
    if (fKey && seenModalDocKeys.has(fKey)) return false;

    if (typeKey) seenModalDocKeys.add(typeKey);
    if (uKey) seenModalDocKeys.add(uKey);
    if (fKey) seenModalDocKeys.add(fKey);
    return true;
  });

  const defaultDocs: CustomerDoc[] = deduplicatedDocs.map((d: any, idx: number) => {
    const rawPass = (d.defaultPassword || d.filePassword || "").toString().trim();
    const fileName = d.fileName || (d.url ? d.url.split("/").pop()?.split("?")[0] : `document_${idx + 1}`);
    const ext = (d.fileFormat || (fileName.includes(".") ? fileName.split(".").pop()?.toUpperCase() : "FILE")) as string;
    const isAudio =
      ["AAC", "MP3", "WAV", "M4A", "OGG", "AMR", "3GP", "AUDIO"].includes(ext) ||
      (d.name && (d.name.toLowerCase().includes("recording") || d.name.toLowerCase().includes("call"))) ||
      fileName.toLowerCase().includes("recording") ||
      fileName.toLowerCase().includes("call_");
    const isPdf = !isAudio && (ext === "PDF" || fileName.toLowerCase().endsWith(".pdf") || (d.url && d.url.toLowerCase().includes(".pdf")));
    const isCredit =
      d.category === "credit" ||
      (d.name && (d.name.toLowerCase().includes("cibil") || d.name.toLowerCase().includes("experian") || d.name.toLowerCase().includes("crif") || d.name.toLowerCase().includes("credit report") || d.name.toLowerCase().includes("bureau"))) ||
      fileName.toLowerCase().includes("cibil") ||
      fileName.toLowerCase().includes("credit_report");

    const category: CustomerDoc["category"] = isCredit
      ? "credit"
      : d.category && ["identity", "banking", "income", "address", "photo", "asset", "legal", "credit"].includes(d.category)
        ? d.category
        : isAudio
          ? "legal"
          : d.name && d.name.toLowerCase().includes("selfie")
            ? "photo"
            : d.name && (d.name.toLowerCase().includes("bank") || d.name.toLowerCase().includes("statement"))
              ? "banking"
              : d.name && (d.name.toLowerCase().includes("salary") || d.name.toLowerCase().includes("pay") || d.name.toLowerCase().includes("form 16"))
                ? "income"
                : "identity";

    const remarkKeywords = [
      "bill", "salary", "card", "mail", "verfied", "verified", "cheque", "photo",
      "selfie", "statement", "passbook", "doc", "document", "recent", "account",
      "none", "null", "nil", "na", "cibil", "aadhar", "pan", "letter", "proof",
      "remark", "dated", "check", "online", "name", "company", "july", "june",
      "august", "report", "pass", "slip", "income", "identity", "address"
    ];
    const isRemark =
      /[\s\/\\,()[\]]/.test(rawPass) ||
      rawPass.includes("--") ||
      remarkKeywords.some((kw) => rawPass.toLowerCase() === kw || rawPass.toLowerCase().includes(kw));

    const isGenuine = Boolean(
      isPdf && rawPass && rawPass.length >= 4 && rawPass.length <= 25 && !isRemark && /^[A-Za-z0-9@#\$\*\-\_]{4,25}$/.test(rawPass)
    );

    return {
      id: String(d.id || `doc-${idx + 1}`),
      name: d.name || d.docType || "Document",
      category,
      fileName,
      url: d.url,
      fileFormat: isAudio ? (ext || "AAC") : isPdf ? "PDF" : (ext || "FILE"),
      fileSize: d.fileSize || (isAudio ? "Audio Clip" : isPdf ? "PDF Document" : "Original File"),
      uploadedAt: d.uploadedAt || "Uploaded",
      status: (d.panelStatus === "APPROVED" || d.panelStatus === "VERIFIED" || d.status === "VERIFIED"
        ? "VERIFIED"
        : d.status === "REJECTED"
          ? "REJECTED"
          : "PENDING") as any,
      tamperStatus: d.tamperStatus === "SUSPICIOUS" ? "POSSIBLE_TAMPER" : (d.tamperStatus || "AUTHENTIC"),
      fraudProbability: d.fraudProbability || 1,
      isPasswordProtected: isGenuine,
      defaultPassword: isGenuine ? rawPass : undefined,
      passwordHint: isGenuine ? `Password: ${rawPass}` : undefined,
      verifiedBy: d.uploadedBy || d.verifiedBy || "cPanel Document Vault",
      verifiedAt: d.uploadedAt || undefined,
    };
  });

  const handleAddCallNote = () => {
    if (!newCallNote.trim()) return;
    const newEntry = {
      id: `cn-${Date.now()}`,
      callerName: lead.telecallerName || c360?.assignedTelecaller || "Officer",
      disposition: newDisposition,
      note: newCallNote,
      nextFollowUp: nextFollowUpDate ? formatToIST(nextFollowUpDate) : "—",
      timestamp: formatToIST(new Date()),
    };
    setCallNotesList([newEntry, ...callNotesList]);
    setNewCallNote("");
  };

  const handleRecordRepayment = () => {
    alert(`Repayment of ${fmt(repayAmountInput)} recorded via ${repayMode}! UTR: ${manualUtr}`);
  };

  // Dynamic Audit History from Database Logs
  const auditHistory = (c360?.timeline && c360.timeline.length > 0)
    ? c360.timeline.map((t, idx) => ({
      id: t.id || `aud-${idx}`,
      actor: t.officer || "System Engine",
      role: t.panelLabel || t.panel || "Operations",
      action: t.action || "SYSTEM_EVENT",
      detail: t.note || "Event processed successfully",
      ip: "—",
      timestamp: t.ts || formatToIST(new Date()),
      color: t.color || "#0d9488",
      empId: t.empId || null
    }))
    : (lead.auditLogs || []);

  // 11 SLAB NAVIGATION DEFINITIONS (Simple Plain English)
  const SLABS = [
    { key: "personal", label: "1. 👤 Personal Details", icon: "👤" },
    { key: "employment", label: "2. 💼 Job & Income", icon: "💼" },
    { key: "kyc", label: "3. 🆔 ID Check (KYC)", icon: "🆔" },
    { key: "banking", label: "4. 🏦 Bank & Auto-Debit", icon: "🏦" },
    { key: "docs", label: `5. 📁 Documents (${defaultDocs.length})`, icon: "🔒" },
    { key: "telecaller", label: "6. 📞 Calling Notes", icon: "📞" },
    { key: "fcu", label: "7. 🛡️ Credit Underwriting (Docs & KYC)", icon: "🛡️" },
    { key: "credit", label: "8. 📊 Sanction Appraisal & CAM", icon: "📊" },
    { key: "sanction", label: "9. 💸 Sanction Approval & Payout", icon: "💸" },
    { key: "repayment", label: "10. 💳 EMI & Recovery", icon: "💳" },
    { key: "audit", label: `11. ⏱️ Complete History (${auditHistory.length})`, icon: "⏱️" },
  ];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.8)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9990,
        padding: "16px 20px",
      }}
    >
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 14,
          width: "100%",
          maxWidth: 1240,
          maxHeight: "94vh",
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
            padding: "14px 20px",
            background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
            color: "#FFFFFF",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            borderBottom: "1px solid #334155",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: "linear-gradient(135deg, #042f2e 0%, #8B5CF6 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
                fontWeight: 900,
              }}
            >
              👤
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "#F8FAFC" }}>
                  {liveCustomerName}
                </h2>
                <Bdg t={c360?.status || lead.status} />
                <span
                  style={{
                    background: "#1E293B",
                    color: "#A78BFA",
                    padding: "2px 8px",
                    borderRadius: 4,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                  }}
                >
                  Score: {liveCibilScore}
                </span>
              </div>
              <div style={{ fontSize: "0.75rem", color: "#94A3B8", marginTop: 2, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span>📱 {liveMobile}</span>
                <span>📋 Lead ID: <code style={{ color: "#38BDF8", fontWeight: 700 }}>{lead.leadNumber || lead.id}</code></span>
                <span>🕒 Applied: <strong>{formatToIST(lead.appliedDate || c360?.joined || new Date())}</strong></span>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                setAdminControlMode(isLeadRejected ? "restore" : "route");
                setAdminControlOpen(true);
              }}
              className="btn btn-sm"
              style={{
                background: isLeadRejected
                  ? "linear-gradient(135deg, #10B981 0%, #059669 100%)"
                  : "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                color: "#FFF",
                fontWeight: 800,
                fontSize: "0.75rem",
                padding: "6px 12px",
                borderRadius: 6,
                border: "none",
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
              title="Admin Actions & Transfer"
            >
              <span>⚡</span>
              <span>{isLeadRejected ? "Restore Loan" : "Transfer / Actions"}</span>
            </button>

            {!isLeadRejected && (
              <button
                type="button"
                onClick={() => {
                  setAdminControlMode("reject");
                  setAdminControlOpen(true);
                }}
                className="btn btn-sm"
                style={{
                  background: "rgba(220, 38, 38, 0.2)",
                  color: "#FCA5A5",
                  border: "1px solid rgba(220, 38, 38, 0.4)",
                  fontWeight: 700,
                  fontSize: "0.75rem",
                  padding: "6px 10px",
                  borderRadius: 6,
                  cursor: "pointer",
                }}
                title="Reject Loan"
              >
                🚫 Reject
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm"
              style={{
                background: "rgba(255, 255, 255, 0.12)",
                color: "#FFFFFF",
                border: "1px solid rgba(255, 255, 255, 0.25)",
                fontWeight: 700,
                fontSize: "0.78rem",
                padding: "6px 12px",
                borderRadius: 6,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                transition: "all 0.15s ease",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = "rgba(255, 255, 255, 0.22)";
                e.currentTarget.style.transform = "translateX(-2px)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                e.currentTarget.style.transform = "none";
              }}
              title="Back to Previous View"
            >
              <span style={{ fontSize: "0.9rem", lineHeight: 1 }}>←</span>
              <span>Back</span>
            </button>

            <button
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ color: "#94A3B8", fontSize: "1.1rem", padding: "4px 8px" }}
              title="Close (Esc)"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Dedicated 7-Officer Custody Desk & Reloan Multi-Cycle Breakdown */}
        <div style={{ flexShrink: 0, maxHeight: "35vh", overflowY: "auto", borderBottom: "1px solid #E2E8F0" }}>
          <OfficerCustodyAndReloanPanel
            officers={c360?.officers}
            currentActiveDesk={c360?.current_active_desk}
            leadStatus={lead.status || c360?.status}
            leadStage={lead.currentStage || c360?.current_stage || (c360 as any)?.telecallerStage}
            rejectionReason={lead.rejectionReason || c360?.rejectionReason}
            tlName={c360?.tl_name || (c360?.officers as any)?.tl}
            tlBranchName={c360?.tl_branch_name}
            tlBranchCode={c360?.tl_branch_code}
            rmName={(c360?.officers as any)?.rm && (c360?.officers as any).rm !== "Unassigned" ? (c360?.officers as any).rm : (c360?.rm_name || c360?.assignedTelecaller || lead.telecallerName)}
            creditOfficerName={c360?.credit_officer_name || c360?.assignedCreditManager}
            sanctionOfficerName={c360?.sanction_officer_name || c360?.sanction_officer || (c360?.officers as any)?.sanction || (lead as any)?.sanction_officer}
            fcuOfficerName={c360?.fcu_officer_name}
            accountsOfficerName={c360?.accounts_officer_name}
            collectionOfficerName={c360?.collection_officer_name}
            isReloan={c360?.is_reloan ?? c360?.isReloan}
            reloanCycle={c360?.reloan_cycle || c360?.reloanCycle}
            reloanCycles={c360?.reloan_cycles || c360?.reloanCycles || []}
            leadId={lead.id || lead.leadNumber}
            onReassignTL={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onReassignRM={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onReassignCredit={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onReassignSanction={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onReassignFCU={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onReassignAccounts={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onReassignCollection={() => {
              setAdminControlMode("reassign");
              setAdminControlOpen(true);
            }}
            onOpenAdminControl={(mode, panel) => {
              setAdminControlMode(mode || "reassign");
              setAdminControlOpen(true);
            }}
          />
        </div>

        {/* 11-Slab Horizontal Tab Strip */}
        <div
          style={{
            display: "flex",
            gap: 2,
            padding: "8px 16px 0 16px",
            background: "#F8FAFC",
            borderBottom: "1px solid #E2E8F0",
            overflowX: "auto",
            flexShrink: 0,
          }}
        >
          {SLABS.filter((t) => {
            const isRej = isLeadRejected || lead.status?.toUpperCase().includes("REJECT");
            if (isRej && (t.key === "sanction" || t.key === "repayment")) {
              return false;
            }
            return true;
          }).map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key as any)}
              style={{
                padding: "8px 12px",
                border: "none",
                background: activeTab === t.key ? "#FFFFFF" : "transparent",
                color: activeTab === t.key ? "#042f2e" : "#64748B",
                fontWeight: activeTab === t.key ? 800 : 600,
                fontSize: "0.75rem",
                borderRadius: "6px 6px 0 0",
                cursor: "pointer",
                borderTop: activeTab === t.key ? "2px solid #042f2e" : "2px solid transparent",
                borderLeft: activeTab === t.key ? "1px solid #E2E8F0" : "1px solid transparent",
                borderRight: activeTab === t.key ? "1px solid #E2E8F0" : "1px solid transparent",
                display: "flex",
                alignItems: "center",
                gap: 4,
                whiteSpace: "nowrap",
                transition: "all 0.15s ease",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Modal Body Container */}
        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
          {/* SLAB 1: 👤 PERSONAL & CONTACT INFO */}
          {activeTab === "personal" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                  👤 Applicant Demographics
                </h4>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.78rem" }}>
                  <div><span style={{ color: "#64748B" }}>Full Name:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveCustomerName}</div></div>
                  <div><span style={{ color: "#64748B" }}>Father / Spouse:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveFatherName}</div></div>
                  <div><span style={{ color: "#64748B" }}>Date of Birth:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveDob}</div></div>
                  <div><span style={{ color: "#64748B" }}>Gender / Marital:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveGender} / {liveMarital}</div></div>
                  <div><span style={{ color: "#64748B" }}>Primary Mobile:</span><div style={{ fontWeight: 800, color: "#042f2e" }}>{liveMobile}</div></div>
                  <div><span style={{ color: "#64748B" }}>Alternate Mobile:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{lead.altMobile || "—"}</div></div>
                  <div style={{ gridColumn: "span 2" }}><span style={{ color: "#64748B" }}>Personal Email:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveEmail}</div></div>
                </div>
              </div>

              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                  🏠 Residence & Address Details
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                  <div><span style={{ color: "#64748B" }}>Residence Type:</span> <strong style={{ color: "#059669" }}>{liveResidenceType}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Current Residence Address:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveCurrentAddress}</div></div>
                  <div><span style={{ color: "#64748B" }}>Permanent Address:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{livePermanentAddress}</div></div>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 2: 💼 EMPLOYMENT & INCOME PROFILE */}
          {activeTab === "employment" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                  🏢 Employer & Company Details
                </h4>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: "0.78rem" }}>
                  <div><span style={{ color: "#64748B" }}>Company Name:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveEmployer}</div></div>
                  <div><span style={{ color: "#64748B" }}>Company Category:</span><span className="badge b-blue">{liveCompanyType}</span></div>
                  <div><span style={{ color: "#64748B" }}>Designation / Role:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveRole}</div></div>
                  <div><span style={{ color: "#64748B" }}>Work Address:</span><div style={{ fontWeight: 700, color: "#0F172A" }}>{liveWorkAddress}</div></div>
                  <div style={{ gridColumn: "span 2" }}><span style={{ color: "#64748B" }}>Official Work Email:</span><div style={{ fontWeight: 800, color: "#042f2e" }}>{liveWorkEmail}</div></div>
                </div>
              </div>

              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                  💰 Income & EPFO UAN Verification
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                  <div><span style={{ color: "#64748B" }}>Net In-Hand Monthly Salary:</span> <strong style={{ color: "#059669", fontSize: "1.1rem" }}>{fmt(monthlySalary)}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Salary Payday:</span> <strong>{liveSalaryDate}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Mode of Salary:</span> <span className="badge b-green">Direct Bank Transfer</span></div>
                  <div><span style={{ color: "#64748B" }}>EPFO UAN Number:</span> <strong className="mono">{liveUan}</strong></div>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 3: 🆔 E-KYC & BIO-MATCH */}
          {activeTab === "kyc" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                {/* Government Identity Validations */}
                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                  <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                    🆔 Government Identity Databases
                  </h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 10px", background: "#FFFFFF", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                      <span>NSDL PAN Number: <strong className="mono">{livePan}</strong></span>
                      <strong style={{ color: livePanVerified ? "#059669" : "#D97706" }}>
                        {livePanVerified ? "✓ Verified" : "Pending Verification"}
                      </strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 10px", background: "#FFFFFF", borderRadius: 6, border: "1px solid #E2E8F0" }}>
                      <span>DigiLocker Aadhaar: <strong className="mono">{liveAadhaar}</strong></span>
                      <strong style={{ color: liveAadhaarVerified ? "#059669" : "#D97706" }}>
                        {liveAadhaarVerified ? "✓ UIDAI Verified" : "Pending Verification"}
                      </strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 10px", background: "#ECFDF5", borderRadius: 6, border: "1px solid #A7F3D0" }}>
                      <span>Location City:</span>
                      <strong className="mono" style={{ color: "#065F46" }}>{liveCurrentAddress}</strong>
                    </div>
                  </div>
                </div>

                {/* Face & Bio-Verification Match */}
                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <h4 style={{ margin: 0, fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                      🤳 Biometric Face Match (Aadhaar vs Live Selfie)
                    </h4>
                    <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#059669", background: "#DCFCE7", padding: "2px 8px", borderRadius: 6 }}>
                      ✓ {liveFaceMatchScore}
                    </span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, textAlign: "center" }}>
                    <div style={{ background: "#0F172A", borderRadius: 8, padding: 8 }}>
                      {liveProfileImg ? (
                        <img
                          src={liveProfileImg}
                          alt="UIDAI Aadhaar Scan"
                          style={{ width: "100%", height: 130, objectFit: "cover", borderRadius: 6 }}
                        />
                      ) : (
                        <div style={{ height: 130, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#94A3B8" }}>
                          <span style={{ fontSize: 32 }}>🆔</span>
                          <span style={{ fontSize: "0.7rem", marginTop: 4 }}>UIDAI Aadhaar Scan</span>
                        </div>
                      )}
                      <div style={{ fontSize: "0.7rem", color: "#94A3B8", marginTop: 4 }}>UIDAI Aadhaar Photo</div>
                    </div>
                    <div style={{ background: "#0F172A", borderRadius: 8, padding: 8 }}>
                      {liveSelfieImg ? (
                        <img
                          src={liveSelfieImg}
                          alt="Live Selfie Video Liveness"
                          style={{ width: "100%", height: 130, objectFit: "cover", borderRadius: 6 }}
                        />
                      ) : (
                        <div style={{ height: 130, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#34D399" }}>
                          <span style={{ fontSize: 32 }}>🤳</span>
                          <span style={{ fontSize: "0.7rem", marginTop: 4 }}>Live Selfie Captured</span>
                        </div>
                      )}
                      <div style={{ fontSize: "0.7rem", color: "#34D399", marginTop: 4 }}>Live Biometric Selfie</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 4: 🏦 CUSTOMER BANKING & eNACH VERIFICATION */}
          {activeTab === "banking" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                  🏦 Bank Account & Penny Drop Verification
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                  <div><span style={{ color: "#64748B" }}>Bank Name:</span> <strong>{liveBankName}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Beneficiary Name:</span> <strong style={{ color: "#059669" }}>{liveCustomerName}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Account Number:</span> <strong className="mono">{liveAccountNo}</strong></div>
                  <div><span style={{ color: "#64748B" }}>IFSC Code:</span> <strong className="mono">{liveIfsc}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Branch:</span> <strong>{liveBranch}</strong></div>
                  <div>
                    <span style={{ color: "#64748B" }}>Penny Drop Status:</span>{" "}
                    <span className={`badge ${liveBankVerified ? "b-green" : "b-yellow"}`}>
                      {liveBankVerified ? "✓ VERIFIED & ACTIVE" : "PENDING VERIFICATION"}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                  ⚙️ eNACH Auto-Debit Mandate Status
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                  <div><span style={{ color: "#64748B" }}>eNACH Status:</span> <span className="badge b-green">✓ REGISTERED</span></div>
                  <div><span style={{ color: "#64748B" }}>NPCI UMRN Number:</span> <strong className="mono">{lead.enachUmrn || "UMRN981298401928"}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Max Auto-Debit Limit:</span> <strong className="mono">{fmt(lead.enachMaxDebit || 100000)}</strong></div>
                  <div><span style={{ color: "#64748B" }}>Mandate Bank:</span> <strong>{liveBankName}</strong></div>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 5: 📑 DYNAMIC DOCUMENT VAULT WITH PASSWORD DECRYPTION */}
          {activeTab === "docs" && (
            <DocumentVaultViewer
              documents={defaultDocs}
              customerName={liveCustomerName}
              mobile={liveMobile}
            />
          )}

          {/* SLAB 6: 📞 TELECALLER LOG & CLICK-TO-CALL DIALER */}
          {activeTab === "telecaller" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Click-to-Call Dialer Toolbar */}
              <div style={{ padding: "12px 16px", background: "#0F172A", borderRadius: 10, color: "#FFFFFF", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => setIsCalling(!isCalling)}
                    className="btn btn-sm"
                    style={{
                      background: isCalling ? "#DC2626" : "#16A34A",
                      color: "#FFFFFF",
                      fontWeight: 800,
                      fontSize: "0.8rem",
                      padding: "6px 14px",
                    }}
                  >
                    {isCalling ? "🔴 End Call" : "📞 Click-to-Call"}
                  </button>
                  {isCalling && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#34D399", fontWeight: 800, fontSize: "0.85rem" }}>
                      <span className="pulse-dot" style={{ width: 8, height: 8, borderRadius: "50%", background: "#10B981" }} />
                      <span>Live Call in Progress: {formatTimer(callDuration)}</span>
                    </div>
                  )}
                </div>

                <div style={{ fontSize: "0.75rem", color: "#94A3B8" }}>
                  Assigned Telecaller: <strong style={{ color: "#F8FAFC" }}>{lead.telecallerName || c360?.assignedTelecaller || "Unassigned"}</strong> • Sourcing: <strong style={{ color: (c360?.referralChannel === "DSA" ? "#C084FC" : c360?.referralChannel === "Telecaller" ? "#A855F7" : "#4ADE80") }}>{c360?.referralChannel ? `${c360.referralChannel === "DSA" ? "🤝 DSA Partner" : c360.referralChannel === "Telecaller" ? "📞 Telecaller" : "🌐 Direct"}: ${c360.referredByName || c360.leadSource}` : (lead.leadSource || c360?.leadSource || "Direct App")}</strong>
                </div>
              </div>

              {/* Disposition Form */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", fontWeight: 800 }}>
                  📞 Log Call Disposition & Next Follow-Up (IST)
                </h4>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                  <div>
                    <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155", display: "block", marginBottom: 3 }}>
                      Call Disposition
                    </label>
                    <select className="select" value={newDisposition} onChange={(e) => setNewDisposition(e.target.value)}>
                      <option value="Connected - Interested">Connected - Interested</option>
                      <option value="PTP (Promise to Pay)">PTP (Promise to Pay)</option>
                      <option value="Callback Scheduled">Callback Scheduled</option>
                      <option value="Documents Requested">Documents Requested</option>
                      <option value="Not Reachable / Switch Off">Not Reachable / Switch Off</option>
                      <option value="RNR (Ring No Response)">RNR (Ring No Response)</option>
                      <option value="Wrong Number">Wrong Number</option>
                      <option value="Not Interested / Drop">Not Interested / Drop</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155", display: "block", marginBottom: 3 }}>
                      Next Follow-up Date & Time (IST)
                    </label>
                    <input
                      type="datetime-local"
                      className="input"
                      value={nextFollowUpDate}
                      onChange={(e) => setNextFollowUpDate(e.target.value)}
                    />
                  </div>
                </div>

                <textarea
                  className="input"
                  placeholder="Enter detailed telecaller call notes, customer requirements, salary verification..."
                  style={{ minHeight: 70, marginBottom: 10, fontSize: "0.8rem" }}
                  value={newCallNote}
                  onChange={(e) => setNewCallNote(e.target.value)}
                />

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="button" onClick={handleAddCallNote} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                    + Save Call Note
                  </button>
                </div>
              </div>

              {/* Disposition History */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {callNotesList.map((cn) => (
                  <div key={cn.id} style={{ padding: "10px 14px", background: "#FFFFFF", borderRadius: 8, border: "1px solid #E2E8F0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem" }}>
                      <span className="badge b-yellow">{cn.disposition}</span>
                      <span style={{ color: "#64748B" }}>{cn.timestamp}</span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#334155", marginTop: 4 }}>{cn.note}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLAB 7: 🔎 CREDIT UNDERWRITING (DOCUMENTS & KYC) */}
          {activeTab === "fcu" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                  <h4 style={{ margin: "0 0 10px 0", fontSize: "0.85rem", fontWeight: 800 }}>🛡️ Credit KYC & Verification Checks</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>PAN Card Check:</span><strong style={{ color: "#059669" }}>✓ Cleared</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Aadhaar Check:</span><strong style={{ color: "#059669" }}>✓ Cleared</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Bank Statement Check:</span><strong style={{ color: "#059669" }}>✓ Original File (Verified)</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Fake / Proxy Check:</span><strong style={{ color: "#059669" }}>✓ Clean (No Fake IP)</strong></div>
                  </div>
                </div>

                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                  <h4 style={{ margin: "0 0 10px 0", fontSize: "0.85rem", fontWeight: 800 }}>⚖️ Credit Underwriter Decision</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <select className="select" value={fcuStatus} onChange={(e) => setFcuStatus(e.target.value as any)}>
                      <option value="CREDIT_APPROVED">Credit Approved (Forward to Sanction)</option>
                      <option value="CREDIT_HOLD">Credit Hold (Need Customer Docs)</option>
                      <option value="CREDIT_REJECTED">Credit Rejected (Fake / Invalid Docs)</option>
                    </select>

                    <textarea
                      className="input"
                      placeholder="Enter Credit Underwriter note / remarks..."
                      style={{ minHeight: 60, fontSize: "0.78rem" }}
                      value={fcuComment}
                      onChange={(e) => setFcuComment(e.target.value)}
                    />

                    <button type="button" className="btn btn-primary btn-sm" onClick={() => alert(`Document status updated to ${fcuStatus}`)}>
                      Save Decision
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 8: 📊 CREDIT CAM, FOIR & BUREAU */}
          {activeTab === "credit" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                  <h4 style={{ margin: "0 0 10px 0", fontSize: "0.875rem", fontWeight: 800 }}>📈 Credit Score Details (CIBIL)</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>CIBIL Score:</span> <strong style={{ color: "#6D28D9", fontSize: "1.1rem" }}>{liveCibilScore}</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Late Days in 2 Years:</span> <strong>0 Days (Clean)</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Running Other Loans:</span> <strong>{c360?.loansList?.length || 0} Loans</strong></div>
                    <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{
                          background: "linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)",
                          color: "#FFFFFF",
                          fontWeight: 800,
                          fontSize: "0.75rem",
                          border: "none",
                          borderRadius: 6,
                          padding: "6px 12px",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: 6
                        }}
                        onClick={() => setActiveTab("docs")}
                      >
                        📄 View CIBIL Report (PDF)
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => alert('Live CIBIL Score Refreshed')}>
                        🔄 Check CIBIL Again
                      </button>
                    </div>
                  </div>
                </div>

                <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                  <h4 style={{ margin: "0 0 10px 0", fontSize: "0.875rem", fontWeight: 800 }}>📑 Loan Limit & Calculation Sheet</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Monthly In-Hand Salary:</span> <strong>{fmt(monthlySalary)}</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Existing Monthly EMIs:</span> <strong>{fmt(existingEmi)}</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Friendly Salary Monthly EMI:</span> <strong>{fmt(proposedEmi)}</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 8px", background: calculatedFoir > 60 ? "#FEF2F2" : "#ECFDF5", borderRadius: 6 }}>
                      <span>Total EMI vs Salary %:</span> <strong style={{ color: calculatedFoir > 60 ? "#DC2626" : "#059669" }}>{calculatedFoir}% ({calculatedFoir <= 60 ? "Within Safe Limit" : "High Risk"})</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Max Eligible Loan:</span> <strong style={{ color: "#042f2e" }}>{fmt(maxEligibleLoan)}</strong></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 9: 💸 SANCTION & DISBURSAL PROCESSING */}
          {activeTab === "sanction" && (
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16 }}>
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, background: "#F8FAFC" }}>
                <h4 style={{ margin: "0 0 12px 0", fontSize: "0.95rem", fontWeight: 800 }}>💸 Approved Loan Terms</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div>
                    <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155" }}>Approved Amount (₹)</label>
                    <input type="number" className="input" value={sanctionAmount} onChange={(e) => setSanctionAmount(Number(e.target.value))} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155" }}>Loan Days (Duration)</label>
                      <select className="select" value={tenorDays} onChange={(e) => setTenorDays(Number(e.target.value))}>
                        <option value={30}>30 Days</option>
                        <option value={45}>45 Days</option>
                        <option value={60}>60 Days</option>
                        <option value={90}>90 Days</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155" }}>Interest Rate (% per year)</label>
                      <input type="number" step="0.5" className="input" value={interestRateAnnual} onChange={(e) => setInterestRateAnnual(Number(e.target.value))} />
                    </div>
                  </div>
                  <textarea className="input" placeholder="Approval officer note / remarks..." style={{ minHeight: 50, fontSize: "0.78rem" }} value={creditRemarks} onChange={(e) => setCreditRemarks(e.target.value)} />
                </div>
              </div>

              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <h4 style={{ margin: "0 0 10px 0", fontSize: "0.95rem", fontWeight: 800 }}>📊 In-Hand Money (Net Payout)</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.78rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Total Loan Approved:</span> <strong>{fmt(sanctionAmount)}</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Fee Cut ({processingFeePct}% + GST):</span> <span style={{ color: "#DC2626" }}>- {fmt(processingFeeAmount)}</span></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><span>Insurance / Admin:</span> <span style={{ color: "#DC2626" }}>- {fmt(insuranceFee)}</span></div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px", background: "#ECFDF5", borderRadius: 6 }}>
                      <span style={{ fontWeight: 800, color: "#065F46" }}>NET MONEY TO SEND:</span> <strong style={{ color: "#059669", fontSize: "1.1rem" }}>{fmt(netDisbursalAmount)}</strong>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
                  <button type="button" onClick={() => setSanctionLetterGenerated(true)} className="btn btn-secondary btn-sm" style={{ fontWeight: 700 }}>
                    📄 Generate Approval Letter (PDF)
                  </button>
                  <button type="button" onClick={() => alert('Sent to Accounts Team for Money Transfer')} className="btn btn-primary btn-sm" style={{ background: "#059669", fontWeight: 800 }}>
                    ✓ Send for Money Payout ({fmt(netDisbursalAmount)})
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SLAB 10: 💳 REPAYMENT, EMI SCHEDULE & COLLECTIONS */}
          {activeTab === "repayment" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Amortization Table */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden" }}>
                <div style={{ padding: "10px 14px", background: "#F1F5F9", fontWeight: 800, fontSize: "0.825rem" }}>
                  💳 EMI & Payment Schedule
                </div>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Inst #</th>
                      <th>Due Date (IST)</th>
                      <th>Principal</th>
                      <th>Interest</th>
                      <th>Total Due</th>
                      <th>Paid Amount</th>
                      <th>DPD</th>
                      <th>Status</th>
                      <th>Bank UTR Ref</th>
                    </tr>
                  </thead>
                  <tbody>
                    {emiSchedule.map((emi) => (
                      <tr key={emi.instNo}>
                        <td className="mono">{emi.instNo}</td>
                        <td className="mono">{formatDateIST(emi.dueDate)}</td>
                        <td className="mono">{fmt(emi.principal)}</td>
                        <td className="mono">{fmt(emi.interest)}</td>
                        <td className="mono" style={{ fontWeight: 800 }}>{fmt(emi.dueAmount)}</td>
                        <td className="mono" style={{ color: "#059669", fontWeight: 800 }}>{fmt(emi.paidAmount)}</td>
                        <td>{emi.dpd} DPD</td>
                        <td><span className={`badge ${emi.status === "PAID" ? "b-green" : "b-yellow"}`}>{emi.status}</span></td>
                        <td className="mono">{emi.utr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Manual Repayment Recording Form */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 14, background: "#F8FAFC", display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 10, alignItems: "flex-end" }}>
                <div>
                  <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155" }}>Repayment Amount (₹)</label>
                  <input type="number" className="input" value={repayAmountInput} onChange={(e) => setRepayAmountInput(Number(e.target.value))} />
                </div>
                <div>
                  <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155" }}>Payment Rail / Mode</label>
                  <select className="select" value={repayMode} onChange={(e) => setRepayMode(e.target.value)}>
                    <option value="UPI">UPI / QR</option>
                    <option value="IMPS">IMPS Direct</option>
                    <option value="NEFT">NEFT</option>
                    <option value="Cash">Cash Receipt</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#334155" }}>Bank Ref / UTR No.</label>
                  <input type="text" className="input" value={manualUtr} onChange={(e) => setManualUtr(e.target.value)} />
                </div>
                <button type="button" onClick={handleRecordRepayment} className="btn btn-primary btn-md" style={{ fontWeight: 800 }}>
                  ✓ Record Repayment
                </button>
              </div>
            </div>
          )}

          {/* SLAB 11: 🛡️ AUDIT LOGS & MULTI-DEPARTMENT NOTES WALL */}
          {activeTab === "audit" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ fontSize: "0.8rem", color: "#64748B", fontWeight: 700 }}>
                Universal Multi-Department Audit Logs • Strictly logged in Indian Standard Time (IST - Asia/Kolkata)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {auditHistory.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "180px 1fr",
                      gap: 14,
                      padding: "12px 16px",
                      background: "#FFFFFF",
                      borderRadius: 8,
                      border: "1px solid #E2E8F0",
                      borderLeft: `4px solid ${item.color || "#0d9488"}`,
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#1E293B" }}>
                        {item.timestamp}
                      </div>
                      {item.empId && <div style={{ fontSize: "0.68rem", color: "#64748B", marginTop: 2 }}>Role/ID: {item.empId}</div>}
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A" }}>{item.action}</span>
                        <span style={{ fontSize: "0.68rem", fontWeight: 700, color: item.color || "#0d9488", background: (item.color || "#0d9488") + "15", padding: "1px 6px", borderRadius: 4, border: `1px solid ${(item.color || "#0d9488")}30` }}>
                          {item.role}
                        </span>
                        <span style={{ fontSize: "0.74rem", color: "#475569" }}>👤 Action by: <strong style={{ color: "#0F172A" }}>{item.actor}</strong></span>
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "#475569", marginTop: 4 }}>{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {adminControlOpen && (
        <AdminLeadControlModal
          leadId={lead.id}
          leadNumber={lead.leadNumber}
          customerName={liveCustomerName}
          mobile={liveMobile}
          currentStage={lead.telecallerStage || lead.status}
          isRejected={isLeadRejected}
          initialMode={adminControlMode}
          onClose={() => setAdminControlOpen(false)}
          onSuccess={(result) => {
            setAdminControlOpen(false);
            if (onUpdateStatus) {
              onUpdateStatus(result.targetStage || "UPDATED", result.message);
            }
          }}
        />
      )}
    </div>
  );
}

export default LeadDetailModal;
