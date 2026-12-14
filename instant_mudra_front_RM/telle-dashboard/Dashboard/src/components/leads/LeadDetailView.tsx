import React, { useEffect, useRef, useState, Fragment } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import {
  Phone,
  Mail,
  FileText,
  Sparkles,
  Clock3,
  CheckCheck,
  BellRing,
  ShieldAlert,
  ShieldCheck,
  AlertOctagon,
  CheckCircle2,
  Edit3,
  Lock,
  RefreshCw,
  Loader2,
  ArrowLeft,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
  Ban,
  X,
  UserCheck,
  RotateCcw,
  History
} from "lucide-react";
import { BLUE, BLUE_DARK, GREEN_DARK } from "../../app/data";
import type { Loan } from "../../app/data";
import { borrowerInitials, formatMobileWithPrefix, canReassignLeads, isRejectedLeadLocked } from "../../utils/helpers";
import { ApplicationSubTab } from "./ApplicationSubTab";
import { DocumentsSubTab } from "./DocumentsSubTab";
import { PersonalSubTab } from "./PersonalSubTab";
import { EkycSubTab } from "./EkycSubTab";
import { CustomerBankingSubTab } from "./CustomerBankingSubTab";
import { CreditBureauSubTab } from "./CreditBureauSubTab";
import { RepaymentSubTab } from "./RepaymentSubTab";
import { DisbursalSubTab } from "./DisbursalSubTab";
import { TelecallerSubTab } from "./TelecallerSubTab";
import { EditLeadModal } from "./EditLeadModal";
import { ReassignLeadModal } from "./ReassignLeadModal";
import { OfficerCustodyPanel } from "./OfficerCustodyPanel";
import { ReloanHistoryPanel } from "./ReloanHistoryPanel";
import { REJECTION_CHECKBOX_OPTIONS } from "./DetailView";
import { API_BASE_URL, apiFetch } from "../../utils/api";
import { toast } from "sonner";

export const LEAD_SUB_TABS = [
  "Application",
  "Documents",
  "Personal",
  "EKYC",
  "Banking",
  "Credit Bureau",
  "Loans & Repayments",
  "Telecaller"
];

export function LeadDetailView({ loan: initialLoan, onBack }: { loan: Loan; onBack: () => void }) {
  const [loan, setLoan] = useState<any>(initialLoan);
  const isLeadRejectedLocked = isRejectedLeadLocked(loan);
  const [activeSubTab, setActiveSubTab] = useState(0);
  const [copiedLeadId, setCopiedLeadId] = useState(false);

  // Universal RM Lead Editor Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editModalInitialTab, setEditModalInitialTab] = useState(0);

  const getInitialFraudStatus = (r: any): 'REPORT_FRAUD' | 'NOT_FRAUD' | null => {
    if (r?.fraudStatus === 'REPORT_FRAUD' || r?.isPermanentBan) return 'REPORT_FRAUD';
    if (r?.fraudStatus === 'NOT_FRAUD') return 'NOT_FRAUD';
    return null;
  };

  const [fraudStatus, setFraudStatus] = useState<'REPORT_FRAUD' | 'NOT_FRAUD' | null>(
    getInitialFraudStatus(initialLoan?.rejection)
  );
  const [selectedFraudAction, setSelectedFraudAction] = useState<'REPORT_FRAUD' | 'NOT_FRAUD' | null>(
    getInitialFraudStatus(initialLoan?.rejection)
  );
  const [isPermanentBan, setIsPermanentBan] = useState<boolean>(
    initialLoan?.rejection?.isPermanentBan ?? (getInitialFraudStatus(initialLoan?.rejection) === 'REPORT_FRAUD')
  );
  const [canReapplyAfter, setCanReapplyAfter] = useState<string | null>(initialLoan?.rejection?.canReapplyAfter || null);
  const [remarks, setRemarks] = useState<string>(initialLoan?.rejection?.remarks || '');
  const [savedRemarks, setSavedRemarks] = useState<string>(initialLoan?.rejection?.remarks || '');
  const [selectedCheckboxes, setSelectedCheckboxes] = useState<string[]>([]);
  const [customRemark, setCustomRemark] = useState<string>(initialLoan?.rejection?.remarks || '');
  const [isSavingFraud, setIsSavingFraud] = useState(false);
  const [isSavingRemarks, setIsSavingRemarks] = useState(false);
  const [fraudConfirmModal, setFraudConfirmModal] = useState<{ open: boolean; targetStatus: 'REPORT_FRAUD' | 'NOT_FRAUD' | null }>({ open: false, targetStatus: null });

  const handleToggleCheckbox = (reason: string) => {
    setSelectedCheckboxes(prev =>
      prev.includes(reason) ? prev.filter(r => r !== reason) : [...prev, reason]
    );
  };

  const getEffectiveRemarks = () => {
    const parts = [...selectedCheckboxes];
    if (customRemark.trim()) {
      parts.push(`Note: ${customRemark.trim()}`);
    }
    return parts.join('; ');
  };

  const [subTabRefreshKey, setSubTabRefreshKey] = useState(0);
  const [isSubTabRefreshing, setIsSubTabRefreshing] = useState(false);

  // Loan ID edit modal state
  const [loanIdModalOpen, setLoanIdModalOpen] = useState(false);
  const [newLoanIdInput, setNewLoanIdInput] = useState<string>((initialLoan?.loan_id || initialLoan?.loanId || "") as string);
  const [isSavingLoanId, setIsSavingLoanId] = useState(false);

  useEffect(() => {
    const handleOpenEdit = (e: any) => {
      if (isRejectedLeadLocked(loan)) {
        toast.error("Lead is rejected. Editing fields is permanently locked.");
        return;
      }
      const targetTab = typeof e?.detail?.tab === 'number' ? e.detail.tab : 0;
      setEditModalInitialTab(targetTab);
      setIsEditModalOpen(true);
    };
    window.addEventListener('open-lead-edit' as any, handleOpenEdit);
    return () => {
      window.removeEventListener('open-lead-edit' as any, handleOpenEdit);
    };
  }, [loan]);

  const handleRefreshActiveSubTab = async () => {
    setIsSubTabRefreshing(true);
    const leadIdentifier = loan?.lead_number || loan?.leadId || loan?.id;
    if (leadIdentifier) {
      try {
        const response = await apiFetch(`/telecaller/lead/${leadIdentifier}?_t=${Date.now()}`, {
          cache: 'no-store'
        });
        const result = await response.json();
        if (result.status === 'success' && result.data) {
          setLoan(result.data);
          if (result.data.rejection) {
            const rawStatus = getInitialFraudStatus(result.data.rejection);
            setFraudStatus(rawStatus);
            setSelectedFraudAction(rawStatus);
            setIsPermanentBan(result.data.rejection.isPermanentBan ?? (rawStatus === 'REPORT_FRAUD'));
            setCanReapplyAfter(result.data.rejection.canReapplyAfter || null);
            setRemarks(result.data.rejection.remarks || '');
            setSavedRemarks(result.data.rejection.remarks || '');
          }
          toast.success("Lead data refreshed with latest server updates!");
        }
      } catch (err) {
        console.error('Failed to refresh subtab data:', err);
        toast.error("Failed to refresh lead data");
      }
    }
    setSubTabRefreshKey((k) => k + 1);
    setIsSubTabRefreshing(false);
  };

  useEffect(() => {
    setLoan(initialLoan);
    if (initialLoan?.rejection) {
      const rawStatus = getInitialFraudStatus(initialLoan.rejection);
      setFraudStatus(rawStatus);
      setSelectedFraudAction(rawStatus);
      setIsPermanentBan(initialLoan.rejection.isPermanentBan ?? (rawStatus === 'REPORT_FRAUD'));
      setCanReapplyAfter(initialLoan.rejection.canReapplyAfter || null);
      setRemarks(initialLoan.rejection.remarks || '');
      setSavedRemarks(initialLoan.rejection.remarks || '');
    }
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const leadIdentifier = initialLoan?.lead_number || initialLoan?.leadId || initialLoan?.id;
    if (leadIdentifier) {
      const pollAutoCrif = (delayMs: number, isFinalPoll = false) => {
        const t = setTimeout(() => {
          if (cancelled) return;
          apiFetch(`/telecaller/lead/${leadIdentifier}`)
            .then(r => r.json())
            .then(res => {
              if (cancelled || res?.status !== 'success' || !res?.data) return;
              const d = res.data;
              if (d.crif_score || d.crif_pdf_url || d.crif_data) {
                setLoan(d);
                window.dispatchEvent(new CustomEvent('refresh-leads'));
              } else if (!isFinalPoll) {
                pollAutoCrif(5000, true);
              }
            })
            .catch(() => {});
        }, delayMs);
        timers.push(t);
      };

      apiFetch(`/telecaller/lead/${leadIdentifier}`)
        .then(r => r.json())
        .then(data => {
          if (cancelled) return;
          if (data && data.status === 'success' && data.data) {
            setLoan(data.data);
            if (data.data.auto_crif_triggered && !isRejectedLeadLocked(data.data) && !data.data.crif_score && !data.data.crif_data) {
              pollAutoCrif(3500, false);
            }
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [initialLoan]);

  const handleUpdateFraud = async (newStatus: 'NOT_FRAUD' | 'REPORT_FRAUD', remarksToSave?: string) => {
    if (isLeadRejectedLocked) {
      toast.error("Lead is already rejected. All actions are locked.");
      return;
    }
    setIsSavingFraud(true);
    try {
      const finalRemarks = remarksToSave || getEffectiveRemarks() || remarks || (newStatus === 'REPORT_FRAUD' ? 'Permanent Reject' : 'Reject (45-Day Cooling Period)');
      const res = await apiFetch(`/telecaller/lead/${loan.id}/update-fraud`, {
        method: 'POST',
        body: JSON.stringify({ fraudStatus: newStatus, remarks: finalRemarks })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setFraudStatus(newStatus);
        setSelectedFraudAction(newStatus);
        const isBanned = newStatus === 'REPORT_FRAUD';
        setIsPermanentBan(isBanned);
        if (isBanned) {
          setCanReapplyAfter(null);
        } else {
          const d = new Date();
          d.setDate(d.getDate() + 45);
          setCanReapplyAfter(d.toISOString());
        }
        setSavedRemarks(finalRemarks);
        setRemarks(finalRemarks);
        setActiveSubTab(0);
        if (newStatus === 'NOT_FRAUD') {
          toast.warning('Applicant marked as Rejected (45-Day Cooling Lock applied). Non-application sections are locked for 45 days.');
        } else {
          toast.error('Applicant marked as Permanent Reject. Non-application sections are locked permanently.');
        }
        setFraudConfirmModal({ open: false, targetStatus: null });
        handleRefreshActiveSubTab();
        window.dispatchEvent(new CustomEvent('refresh-leads'));
      } else {
        toast.error(data.message || 'Failed to update rejection status');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error updating rejection status');
    } finally {
      setIsSavingFraud(false);
    }
  };

  const handleSaveRemarks = async () => {
    if (isLeadRejectedLocked) {
      toast.error("Lead is already rejected. Saving remarks is locked.");
      return;
    }
    const effectiveStatus = selectedFraudAction || fraudStatus;
    if (!effectiveStatus) {
      toast.warning("Please choose either 'Reject (45 Days Cooling Period)' or 'Permanent Reject' first before saving remarks.");
      return;
    }

    setIsSavingRemarks(true);
    try {
      const finalRemarks = getEffectiveRemarks() || remarks || (effectiveStatus === 'REPORT_FRAUD' ? 'Permanent Reject' : 'Reject (45-Day Cooling Period)');
      const res = await apiFetch(`/telecaller/lead/${loan.id}/update-fraud`, {
        method: 'POST',
        body: JSON.stringify({ fraudStatus: effectiveStatus, remarks: finalRemarks })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setFraudStatus(effectiveStatus);
        setSelectedFraudAction(effectiveStatus);
        setSavedRemarks(finalRemarks);
        setRemarks(finalRemarks);
        const isBanned = effectiveStatus === 'REPORT_FRAUD';
        setIsPermanentBan(isBanned);
        if (isBanned) {
          setCanReapplyAfter(null);
        } else {
          const d = new Date();
          d.setDate(d.getDate() + 45);
          setCanReapplyAfter(d.toISOString());
        }
        setActiveSubTab(0);
        toast.success(`Remarks and ${effectiveStatus === 'REPORT_FRAUD' ? 'Permanent Ban' : '45-Day Cooling Lock'} saved successfully.`);
        handleRefreshActiveSubTab();
        window.dispatchEvent(new CustomEvent('refresh-leads'));
      } else {
        toast.error(data.message || 'Failed to save remarks');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error saving remarks');
    } finally {
      setIsSavingRemarks(false);
    }
  };

  const isFraudFrozen = fraudStatus === 'REPORT_FRAUD' || isPermanentBan;
  const is45DayCooling = fraudStatus === 'NOT_FRAUD';
  const isTabsLocked = isFraudFrozen || is45DayCooling;

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("Customer Not Interested / Declined");
  const [customRejectionReason, setCustomRejectionReason] = useState("");
  const [rejectionRemarks, setRejectionRemarks] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  const handleRejectLead = async () => {
    if (isLeadRejectedLocked) {
      toast.error("Lead is already rejected. All actions are locked.");
      return;
    }
    setIsRejecting(true);
    try {
      const finalReason = rejectionReason === "Other (Specify Custom Reason)"
        ? (customRejectionReason.trim() || "Rejected by Telecaller")
        : (rejectionReason || "Rejected by Telecaller");
      const finalRemarks = rejectionRemarks.trim() || finalReason;
      const targetId = loan.id || (loan as any).leadId || (loan as any).lead_number;

      const res = await apiFetch(`/telecaller/leads/${targetId}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'rejected by telecaller',
          file_stage: 'REJECTED',
          rejectionReason: finalReason,
          rejection_reason: finalReason,
          remarks: finalRemarks,
          panelName: 'telecaller'
        })
      });
      const resJson = await res.json();
      if (resJson.status === 'success') {
        try {
          await apiFetch(`/telecaller/lead/${targetId}/details`, {
            method: 'PUT',
            body: JSON.stringify({
              file_stage: "REJECTED",
              customer_status: "Rejected by Telecaller",
              status: "REJECTED",
              stage: "Rejected",
              rejection_reason: finalReason,
              remarks: finalRemarks,
              panelName: "telecaller"
            })
          });
        } catch (_) {}

        setRejectModalOpen(false);
        setLoan((prev: any) => ({
          ...prev,
          status: 'REJECTED',
          stage: 'Rejected',
          customer_status: 'Rejected by Telecaller',
          rejection_reason: finalReason,
          rejection: {
            reasons: [finalReason],
            remarks: finalRemarks,
            rejectedAt: new Date().toISOString()
          }
        }));
        window.dispatchEvent(new CustomEvent('refresh-leads'));
        toast.error(`Loan rejected (${finalReason}) and moved to Rejected/Closed tab.`);
        handleRefreshActiveSubTab();
      } else {
        toast.error(resJson.message || "Failed to reject loan");
      }
    } catch (err) {
      console.error('Failed to reject loan:', err);
      toast.error("Error rejecting loan");
    } finally {
      setIsRejecting(false);
    }
  };

  useEffect(() => {
    setNewLoanIdInput((loan.loan_id || loan.loanId || "") as string);
  }, [loan.loan_id, loan.loanId]);

  const handleSaveLoanId = async () => {
    if (isLeadRejectedLocked) {
      toast.error("Lead is rejected. Updating Loan ID is locked.");
      return;
    }
    try {
      setIsSavingLoanId(true);
      const res = await apiFetch(`/telecaller/lead/${loan.id}/loan-id`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loanId: newLoanIdInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        toast.success(data.message || "Loan ID updated successfully");
        setLoanIdModalOpen(false);
        const updatedVal = newLoanIdInput.trim() || null;
        setLoan((prev: any) => ({
          ...prev,
          loan_id: updatedVal,
          loanId: updatedVal,
          loan_account_number: updatedVal
        }));
        handleRefreshActiveSubTab();
        window.dispatchEvent(new CustomEvent("refresh-leads"));
      } else {
        toast.error(data.message || "Failed to update Loan ID");
      }
    } catch (e: any) {
      toast.error(e.message || "Error updating Loan ID");
    } finally {
      setIsSavingLoanId(false);
    }
  };

  useEffect(() => {
    if (isTabsLocked && activeSubTab !== 0) {
      setActiveSubTab(0);
    }
  }, [isTabsLocked, activeSubTab]);

  const tabContent = [
    <ApplicationSubTab key={`app-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <DocumentsSubTab key={`doc-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <PersonalSubTab key={`pers-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <EkycSubTab key={`ekyc-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <CustomerBankingSubTab key={`bank-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <CreditBureauSubTab key={`cb-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <RepaymentSubTab key={`rep-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
    <TelecallerSubTab key={`tc-${subTabRefreshKey}`} loan={loan} onReload={handleRefreshActiveSubTab} />,
  ];
  const activeTab = LEAD_SUB_TABS[activeSubTab];
  const headerStats = [
    { label: "Lead Stage", value: loan.stage ?? "N/A", sub: loan.status, color: BLUE },
    { label: "Priority", value: loan.priority ?? "Medium", sub: "Lead priority", color: GREEN_DARK },
    { label: "Source", value: loan.source, sub: "Acquisition channel", color: BLUE_DARK },
    { label: "Received On", value: loan.receivedOn, sub: loan.city, color: "#8b5cf6" },
  ];

  const progressSteps = [
    "Application Submitted",
    "Documents Received",
    "Qualification",
    "Follow-up / Conversion",
    "Verification in Progress",
    "Sent to Credit Panel",
    "Credit Underwriting & Verification",
    "Sanctioned / Offer Ready",
    "Agreement Signing",
    "Disbursement in Process",
    "Disbursed",
  ];

  const isRejected = loan.stage?.toLowerCase().includes('reject') ||
    loan.status?.toUpperCase().includes('REJECT') ||
    isPermanentBan ||
    fraudStatus === 'REPORT_FRAUD' ||
    Boolean(loan.rejection?.isPermanentBan) ||
    loan.rejection?.fraudStatus === 'REPORT_FRAUD';

  const currentStepIndex = (() => {
    const rawStatus = String(loan.status || "").toUpperCase().trim();
    const rawCustStatus = String(loan.customerStatus || loan.customer_status || "").toUpperCase().trim();
    const stage = String(loan.stage || "").toLowerCase().trim();
    const rawStage = String(loan.stage || "").toUpperCase().trim();

    // 10. Disbursed / Active / Repaid
    if (
      rawStatus === 'DISBURSED' ||
      rawStatus === 'CLOSED' ||
      rawStatus === 'REPAID' ||
      rawStatus === 'ACTIVE' ||
      rawCustStatus === 'DISBURSED' ||
      rawCustStatus === 'ACTIVE' ||
      rawStage === 'DISBURSED'
    ) {
      return 10;
    }

    // 9. Disbursement in Process / Accounts
    if (
      rawStatus === 'DISBURSEMENT IN PROCESS' ||
      rawStatus === 'DISBURSEMENT_IN_PROCESS' ||
      rawStatus === 'DISBURSING' ||
      rawStatus === 'PAYOUT_INITIATED' ||
      rawStatus === 'SENT_TO_ACCOUNTS' ||
      rawStatus === 'SENT TO ACCOUNTS' ||
      rawStage.includes('DISBURSEMENT')
    ) {
      return 9;
    }

    // 8. Agreement Signing / e-Sign / e-NACH
    if (
      rawStatus === 'AGREEMENT SIGNING' ||
      rawStatus === 'AGREEMENT_SENT' ||
      rawStatus === 'AGREEMENT_ACCEPTED' ||
      rawStatus === 'ESIGN_PENDING' ||
      rawStatus === 'E-SIGN' ||
      rawStatus === 'MANDATE_PENDING' ||
      rawStatus === 'ENACH_PENDING' ||
      rawStatus === 'ENACH_ACTIVE' ||
      rawStatus === 'VIDEO_KYC_SENT' ||
      rawStatus === 'VIDEO_KYC_ACCEPTED' ||
      rawStage.includes('AGREEMENT') ||
      rawStage.includes('ESIGN')
    ) {
      return 8;
    }

    // 7. Sanctioned / Approved / Offer Ready
    if (
      rawStatus === 'SANCTIONED' ||
      rawStatus === 'SANCTION_SENT' ||
      rawStatus === 'SANCTION_ACCEPTED' ||
      rawStatus === 'APPROVED' ||
      stage.includes('sanction') ||
      rawStage.includes('SANCTION')
    ) {
      return 7;
    }

    // 6. Credit Underwriting & Verification
    if (
      rawStatus === 'UNDER REVIEW' ||
      rawStatus === 'IN REVIEW' ||
      rawStatus === 'UNDERWRITING' ||
      rawStatus === 'CREDIT_IN_PROGRESS' ||
      rawStatus === 'CREDIT_HOLD' ||
      rawStatus === 'SANCTION_HOLD' ||
      rawStatus.includes('FIELDVERIFICATION') ||
      rawStatus.includes('FI_COMPLETE') ||
      rawStatus === 'PROCEED_TO_CAM' ||
      rawStatus === 'CAM_SAVED' ||
      rawStage.includes('UNDERWRITING') ||
      rawStage.includes('CREDIT')
    ) {
      return 6;
    }

    // 5. Sent to Credit Panel
    if (
      rawStatus === 'SENT_TO_CREDIT' ||
      rawStatus === 'SENT TO CREDIT' ||
      rawStatus === 'SENT_TO_CREDIT_BY_FCU' ||
      rawStatus === 'CREDIT_PENDING' ||
      rawStatus === 'TELECALLER_COMPLETED' ||
      rawStatus === 'COMPLETED' ||
      rawStage.includes('CREDIT')
    ) {
      return 5;
    }

    // 4. Verification in Progress (Aadhaar/PAN/Bank verified or Telecaller In Progress)
    if (
      rawStatus === 'TELECALLER_IN_PROGRESS' ||
      stage.includes('in progress') ||
      stage.includes('verification') ||
      Boolean(loan.ekyc?.aadhaar?.verified) ||
      Boolean(loan.banking?.verified) ||
      loan.banking?.pennyDropStatus === 'SUCCESS' ||
      Boolean(loan.ekyc?.selfie)
    ) {
      return 4;
    }

    // 3. Follow-up / Conversion (Telecaller Pending / Callback / Calling)
    if (
      rawStatus === 'TELECALLER_PENDING' ||
      stage.includes('follow') ||
      stage.includes('call back') ||
      stage.includes('callback') ||
      stage.includes('call') ||
      stage.includes('ringing') ||
      stage.includes('interested') ||
      stage.includes('busy')
    ) {
      return 3;
    }

    // 2. Qualification
    if (
      Number(loan.salary || loan.monthly_income || 0) > 0 ||
      loan.incomeType ||
      loan.employerName ||
      loan.employer_name ||
      loan.pan ||
      loan.pan_number
    ) {
      return 2;
    }

    // 1. Documents Received
    if (
      (Array.isArray(loan.customer_documents) && loan.customer_documents.length > 0) ||
      loan.ekyc?.aadhaar?.number ||
      loan.aadhaar_number
    ) {
      return 1;
    }

    // 0. Application Submitted (Default for NEW_LEAD)
    return 0;
  })();

  const dynamicStepHelper = (() => {
    if (isPermanentBan || fraudStatus === 'REPORT_FRAUD') {
      return "⛔ Case blocked under Permanent Fraud Policy. Account is restricted.";
    }
    if (isRejected) {
      return "⚠️ Application rejected based on triggered credit/risk criteria.";
    }
    switch (currentStepIndex) {
      case 10:
        return "✅ Loan successfully disbursed to customer bank account. Active in repayment lifecycle.";
      case 9:
        return "⚡ Disbursal payout initiated via IMPS channel. Awaiting bank settlement confirmation.";
      case 8:
        return "✍️ Loan approved. Customer is completing loan agreement e-signature and mandate.";
      case 7:
        return "🎉 Sanctioned & Approved. Case ready for final agreement execution.";
      case 6:
        return "🔍 Case Under Review / Underwriting. Credit team analyzing verification profile.";
      case 5:
        return "📊 Credit Bureau report generated. Review CIBIL score & active loan obligations.";
      case 4:
        return "🛡️ Verification in Progress: Aadhaar E-KYC, Face Match, and Bank Verification active.";
      case 3:
        return "📞 Telecaller follow-up active: Connecting with applicant for document completion.";
      case 2:
        return "📝 Qualification checked: Reviewing income and employment criteria.";
      case 1:
        return "📂 Customer documents received. Proceed to verification & KYC checks.";
      default:
        return "📋 New application submitted. Initiate initial contact and document checklist.";
    }
  })();

  const nextActionLabel = loan.stage?.toLowerCase().includes("follow") || loan.stage?.toLowerCase().includes("call back")
    ? "Schedule callback and verify commitment"
    : loan.stage?.toLowerCase().includes("reject")
      ? "Archive and review reason code"
      : "Prepare KYC and document checklist";

  const healthLabel = loan.priority === "High"
    ? "High-touch review"
    : loan.priority === "Medium"
      ? "Standard monitoring"
      : "Low-touch lead";

  const rawMobile = String(loan.mobile || loan.phone || "").replace(/[^0-9]/g, "");
  const waNumber = rawMobile.length === 10 ? `91${rawMobile}` : rawMobile;

  const rawAltMobile = String((loan as any).alternate_mobile || (loan as any).alternateMobile || "").replace(/[^0-9]/g, "");
  const altWaNumber = rawAltMobile.length === 10 ? `91${rawAltMobile}` : rawAltMobile;
  const isAltWhatsapp = (loan as any).is_whatsapp === true || (loan as any).is_whatsapp === 1 || (loan as any).is_whatsapp === '1' || (loan as any).isWhatsapp === true || (loan as any).isWhatsapp === 1 || (loan as any).isWhatsapp === undefined;
  const crifScore = Number(loan.crif_score || (loan as any).creditReport?.crif_score || 0);
  const cibilScore = Number(loan.cibil_score || loan.creditBureau?.score || loan.creditReport?.cibil_score || 0);
  const experianScore = Number(loan.experian_score || (loan as any).creditReport?.experian_score || 0);
  const loanAmt = Number(loan.loanAmount || loan.loan_amount || loan.requested_amount || 0);
  const requestedLoanAmount = loanAmt;
  const monthlySalary = Number(loan.monthly_income || loan.salary || loan.employment?.monthlyIncome || 0);

  const handleCopyId = (id: string, label: string = "ID") => {
    if (!id) return;
    navigator.clipboard.writeText(id);
    setCopiedLeadId(true);
    toast.success(`${label} copied to clipboard!`);
    setTimeout(() => setCopiedLeadId(false), 2000);
  };

  return (
    <div className="space-y-4 p-1 md:p-2 font-sans">
      {/* TOP ACTION BAR: Back button & Direct calling controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/95 border border-[#e8e3da]/80 rounded-2xl px-4 py-3 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] backdrop-blur-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#e8e3da] bg-[#fcfbf9] hover:bg-[#FAF7F2] text-stone-800 text-xs font-bold shadow-2xs transition-all cursor-pointer hover:border-stone-300 active:scale-95"
        >
          <ArrowLeft size={15} className="text-stone-500" />
          <span>Back to Leads</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isLeadRejectedLocked && rawMobile && (
            <>
              <a
                href={`tel:${rawMobile}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 hover:brightness-110 text-white text-xs font-extrabold shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
                title="Direct Phone Call"
              >
                <Phone size={13} />
                <span>Call Applicant</span>
              </a>

              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-500/10 via-pink-500/10 to-rose-500/10 hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-extrabold shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
                title="Open WhatsApp Chat"
              >
                <MessageCircle size={13} className="text-rose-600" />
                <span>WhatsApp</span>
              </a>
            </>
          )}

          {!isLeadRejectedLocked && rawAltMobile && (
            <>
              <a
                href={`tel:${rawAltMobile}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
                title={`Call Alternate: ${rawAltMobile}`}
              >
                <Phone size={13} />
                <span>Call (Alt)</span>
              </a>

              {isAltWhatsapp && (
                <a
                  href={`https://wa.me/${altWaNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 text-xs font-extrabold shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
                  title={`Open Alternate WhatsApp Chat: ${rawAltMobile}`}
                >
                  <MessageCircle size={13} className="text-emerald-700" />
                  <span>WhatsApp (Alt)</span>
                </a>
              )}
            </>
          )}

          {canReassignLeads() && !isLeadRejectedLocked && (
            <button
              type="button"
              onClick={() => setReassignModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 hover:brightness-110 text-white text-xs font-black shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
              title="Internally reassign this lead to another Telecaller"
            >
              <UserCheck size={13} />
              <span>Reassign Lead</span>
            </button>
          )}

          {!isLeadRejectedLocked && (
          <button
            type="button"
            onClick={() => setRejectModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 hover:brightness-110 text-white text-xs font-black shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
            title="Reject this lead application"
          >
            <Ban size={13} />
            <span>Reject Lead</span>
          </button>
          )}

          {!isLeadRejectedLocked && (
          <button
            type="button"
            onClick={() => {
              setEditModalInitialTab(0);
              setIsEditModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:brightness-110 text-white text-xs font-black shadow-xs hover:-translate-y-0.5 active:scale-95 transition cursor-pointer"
            title="Open RM Lead Editor to modify any field in DB"
          >
            <Edit3 size={13} />
            <span>Edit Lead (RM)</span>
          </button>
          )}

          {isLeadRejectedLocked && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs font-black">
              <Lock size={13} className="text-rose-600" />
              <span>Rejected Lead — All Actions &amp; APIs Locked</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleRefreshActiveSubTab}
            disabled={isSubTabRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#e8e3da] bg-[#fcfbf9] hover:bg-[#FAF7F2] text-stone-700 text-xs font-bold shadow-2xs hover:border-stone-300 active:scale-95 transition cursor-pointer"
            title="Refresh lead details"
          >
            <RefreshCw size={13} className={isSubTabRefreshing ? "animate-spin text-stone-800" : "text-stone-500"} />
            <span>{isSubTabRefreshing ? "Syncing..." : "Sync Data"}</span>
          </button>
        </div>
      </div>

      {/* HERO APPLICANT CARD (Next-Level Design) */}
      <div className="overflow-hidden rounded-3xl border border-[#e8e3da]/80 bg-white shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)]">
        <div className="border-b border-stone-800/80 bg-[#0c1017] px-5 py-6 md:px-8 relative">
          <div className="absolute top-0 right-0 w-80 h-80 -mr-20 -mt-20 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between relative z-10">
            {/* Left Info */}
            <div className="flex min-w-0 items-center gap-4">
              <div className="relative">
                <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-rose-500 via-pink-600 to-indigo-600 text-xl font-black text-white shadow-lg ring-4 ring-white/10">
                  {borrowerInitials(loan.name)}
                </div>
                <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-rose-500 ring-4 ring-[#0c1017]" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">{loan.name}</h2>
                  {(loan.is_cooling_reapplied || loan.previous_rejection) && (
                    <span 
                      className="rounded-full border border-amber-400/70 bg-amber-500/25 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-200 shadow-xs flex items-center gap-1.5"
                      title={`Re-applied post 45-day cooling period. Previous rejection reason: ${loan.previous_rejection_reason || loan.previous_rejection?.rejection_reason || 'N/A'}`}
                    >
                      <RotateCcw size={12} className="text-amber-300" />
                      <span>RE-APPLIED (POST 45-DAY COOLING)</span>
                    </span>
                  )}
                  {(loan.reloan_cycle || loan.is_reloan) && (
                    <span className="rounded-full border border-purple-400/40 bg-purple-600/30 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-purple-200 shadow-2xs">
                      ⚡ RELOAN ({loan.reloan_cycle || 'R1'})
                    </span>
                  )}
                  <span className="rounded-full border border-rose-400/30 bg-rose-500/20 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-teal-300 shadow-2xs">
                    <Sparkles size={11} className="mr-1.5 inline" /> {loan.stage || "New Lead"}
                  </span>
                  {!isLeadRejectedLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditModalInitialTab(0);
                      setIsEditModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 px-3 py-1 text-xs font-black text-teal-200 border border-rose-400/30 transition cursor-pointer active:scale-95"
                    title="Click to edit any field in DB"
                  >
                    <Edit3 size={11} />
                    <span>Quick Edit</span>
                  </button>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-stone-300 font-medium">
                  {/* Copyable Lead ID */}
                  <button
                    type="button"
                    onClick={() => handleCopyId(loan.lead_number || loan.leadId || loan.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 font-mono font-bold text-white border border-white/15 transition cursor-pointer active:scale-95"
                    title="Click to copy Lead ID"
                  >
                    <span>{loan.lead_number || loan.leadId || `LEAD-${loan.id}`}</span>
                    {copiedLeadId ? <Check size={12} className="text-rose-400" /> : <Copy size={12} className="text-stone-400" />}
                  </button>

                  {/* Disbursed / Sanctioned Unique Loan ID */}
                  {(loan.loan_id || loan.loanId) ? (
                    <button
                      type="button"
                      disabled={isLeadRejectedLocked}
                      onClick={() => {
                        if (isLeadRejectedLocked) return;
                        setNewLoanIdInput(loan.loan_id || loan.loanId || "");
                        setLoanIdModalOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1 font-mono font-black text-teal-300 border border-rose-400/30 transition ${isLeadRejectedLocked ? "opacity-75 cursor-not-allowed" : "hover:bg-rose-500/30 cursor-pointer"}`}
                      title={isLeadRejectedLocked ? "Loan ID editing locked on rejected lead" : "Click to edit manual Loan ID"}
                    >
                      💰 Loan ID: {loan.loan_id || loan.loanId}
                      {!isLeadRejectedLocked && <Edit3 size={11} className="ml-1 opacity-70" />}
                    </button>
                  ) : null}

                  {loan.city && loan.city !== 'Unknown' && loan.city !== 'N/A' && (
                    <span className="rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-stone-300">
                      📍 {loan.city}{loan.state && loan.state !== 'Unknown' ? `, ${loan.state}` : ''}
                    </span>
                  )}

                  {loan.incomeType && loan.incomeType !== 'N/A' && (
                    <span className="rounded-full bg-white/5 border border-white/10 px-2.5 py-1 capitalize text-stone-300">
                      💼 {loan.incomeType}
                    </span>
                  )}

                  <span className={`rounded-full px-2.5 py-1 font-bold border ${crifScore >= 750
                      ? "bg-pink-500/20 text-pink-200 border-pink-400/40"
                      : crifScore >= 700
                        ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                        : crifScore > 0
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : "bg-white/10 text-stone-300 border-white/15"
                    }`}>
                    📊 CRIF: {crifScore > 0 ? crifScore : -1}
                  </span>

                  <span className={`rounded-full px-2.5 py-1 font-bold border ${cibilScore >= 750
                      ? "bg-rose-500/20 text-teal-300 border-rose-500/40"
                      : cibilScore >= 700
                        ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                        : cibilScore > 0
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : "bg-white/10 text-stone-300 border-white/15"
                    }`}>
                    📊 CIBIL: {cibilScore > 0 ? cibilScore : -1}
                  </span>

                  {experianScore > 0 && crifScore <= 0 && cibilScore <= 0 && (
                    <span className="rounded-full px-2.5 py-1 font-bold border bg-purple-500/20 text-purple-200 border-purple-400/40">
                      📊 EXPERIAN: {experianScore}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <a
                    href={`tel:${rawMobile}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-1 text-xs font-bold text-stone-100 transition"
                  >
                    <Phone size={12} className="text-rose-400" />
                    <span>{formatMobileWithPrefix(loan.mobile || loan.phone)}</span>
                  </a>

                  {rawAltMobile && (
                    <a
                      href={`tel:${rawAltMobile}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/40 bg-teal-500/20 hover:bg-teal-500/30 px-3 py-1 text-xs font-bold text-teal-100 transition"
                      title="Alternate Contact Number"
                    >
                      <Phone size={12} className="text-teal-300" />
                      <span>Alt: {formatMobileWithPrefix(rawAltMobile)}</span>
                      {isAltWhatsapp && (
                        <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.5 rounded-full font-black">
                          WA
                        </span>
                      )}
                    </a>
                  )}

                  {loan.email && loan.email !== 'N/A' && (
                    <a
                      href={`mailto:${loan.email}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 px-3 py-1 text-xs font-medium text-stone-100 transition"
                    >
                      <Mail size={12} className="text-teal-300" />
                      <span>{loan.email}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Key Amount & Priority Highlight */}
            <div className="flex flex-row lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 border-white/10 pt-3 lg:pt-0">
              <div className="text-left lg:text-right">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
                  {['CLOSED', 'DISBURSED', 'SETTLED', 'ACTIVE'].includes(String(loan.status || '').toUpperCase()) ? 'Disbursed Amount' : ['SANCTIONED', 'APPROVED'].includes(String(loan.status || '').toUpperCase()) ? 'Sanctioned Amount' : 'Requested Amount'}
                </p>
                <p className="text-2xl md:text-3xl font-black text-white tracking-tight mt-0.5">
                  ₹{loanAmt > 0 ? loanAmt.toLocaleString('en-IN') : '—'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold text-stone-100">
                  <Clock3 size={13} /> {healthLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-extrabold text-teal-300">
                  <CheckCheck size={13} /> {loan.priority ?? "Medium"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 md:p-6 bg-[#faf8f4]/60 border-b border-[#e8e3da]/60">
          <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-2xl border border-[#e8e3da]/80 bg-white/95 p-4.5 shadow-[0_2px_10px_-2px_rgba(40,30,20,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(40,30,20,0.08)] hover:border-[#d8d0c2] transition-all duration-300 backdrop-blur-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">Customer Snapshot</p>
                  <p className="mt-1 text-sm font-bold text-stone-900">{nextActionLabel}</p>
                </div>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-700 shadow-2xs">Ready for follow-up</span>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-[#e8e3da]/70 bg-[#fcfbf9] p-3 hover:border-stone-300 transition-colors">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-stone-500">Priority</p>
                  <p className="mt-1 text-sm font-extrabold text-stone-900">{loan.priority ?? "Medium"}</p>
                </div>
                <div className="rounded-xl border border-[#e8e3da]/70 bg-[#fcfbf9] p-3 hover:border-stone-300 transition-colors">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-stone-500">Channel</p>
                  <p className="mt-1 text-sm font-extrabold text-stone-900">{(!loan.source || /dsa/i.test(loan.source)) ? 'Website (Direct Application)' : loan.source}</p>
                </div>
                <div className="rounded-xl border border-[#e8e3da]/70 bg-[#fcfbf9] p-3 hover:border-stone-300 transition-colors">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-stone-500">City</p>
                  <p className="mt-1 text-sm font-extrabold text-stone-900">{loan.city || '—'}</p>
                </div>
              </div>
            </div>

            <div className={`rounded-2xl border p-4.5 shadow-[0_2px_10px_-2px_rgba(40,30,20,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(40,30,20,0.08)] transition-all duration-300 backdrop-blur-xs ${isPermanentBan || fraudStatus === 'REPORT_FRAUD'
                ? 'border-teal-200 bg-teal-50/60'
                : isRejected
                  ? 'border-amber-200 bg-amber-50/60'
                  : 'border-[#e8e3da]/80 hover:border-[#d8d0c2] bg-white/95'
              }`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">Case Progress</p>
                <span className={`text-[11px] font-bold px-3 py-0.5 rounded-full border ${isPermanentBan || fraudStatus === 'REPORT_FRAUD'
                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                    : isRejected
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : currentStepIndex === 10
                        ? 'bg-rose-100 text-rose-800 border-rose-200'
                        : 'bg-stone-100 text-stone-800 border-stone-200'
                  }`}>
                  {isPermanentBan || fraudStatus === 'REPORT_FRAUD' ? 'Fraud Blacklisted' : isRejected ? 'Rejected' : progressSteps[currentStepIndex]}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {progressSteps.map((step, index) => {
                  const isDone = index < currentStepIndex;
                  const isCurrent = index === currentStepIndex;
                  const barColor = (isPermanentBan || fraudStatus === 'REPORT_FRAUD')
                    ? (index <= currentStepIndex ? "bg-rose-600" : "bg-[#f4f0e8]")
                    : isRejected
                      ? (index <= currentStepIndex ? "bg-amber-500" : "bg-[#f4f0e8]")
                      : isDone
                        ? "bg-gradient-to-r from-teal-600 to-emerald-700"
                        : isCurrent
                          ? "bg-gradient-to-r from-teal-600 to-emerald-700"
                          : "bg-[#f4f0e8]";

                  return (
                    <div key={step} className="min-w-[120px] flex-1 basis-[calc(50%-0.5rem)] sm:basis-[calc(25%-0.5rem)] xl:basis-[calc(16.666%-0.5rem)]">
                      <div className="h-2 rounded-full bg-[#f4f0e8] overflow-hidden">
                        <div
                          className={`h-2 rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: (isDone || (currentStepIndex === 10 && isCurrent)) ? "100%" : isCurrent ? "75%" : "0%" }}
                        />
                      </div>
                      <p className={`mt-2 text-[10px] font-bold leading-4 transition-colors ${isCurrent ? "text-stone-900 font-extrabold" : isDone ? "text-stone-700" : "text-stone-400"
                        }`}>{step}</p>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs font-bold text-stone-800 flex items-center gap-1.5">
                {dynamicStepHelper}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-4">
            {[
              { label: "Lead stage", value: loan.stage ?? "New", icon: <BellRing size={13} /> },
              { label: "Follow-up mode", value: loan.stage?.toLowerCase().includes("call back") ? "Callback" : "Standard", icon: <Phone size={13} /> },
              { label: "Service line", value: "Personal Loan", icon: <FileText size={13} /> },
              { label: "Owner", value: loan.rm_name || (loan as any).officers?.rm || (loan as any).assigned_agent_name || loan.rm || "Unassigned", icon: <CheckCheck size={13} /> },
            ].map((chip) => (
              <div key={chip.label} className="rounded-2xl border border-[#e8e3da]/80 bg-[#fcfbf9] px-3 py-3 hover:border-stone-300 transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-stone-500">
                    {chip.icon}
                    <span>{chip.label}</span>
                  </div>
                  {chip.label === "Owner" && canReassignLeads() && (
                    <button
                      type="button"
                      onClick={() => setReassignModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 hover:text-indigo-900 text-[10px] font-bold border border-indigo-200/80 transition-all cursor-pointer active:scale-95 shadow-2xs"
                      title="Reassign to another telecaller"
                    >
                      <UserCheck size={10} />
                      <span>Reassign</span>
                    </button>
                  )}
                </div>
                <p className="mt-2 text-sm font-semibold text-stone-900 truncate">{chip.value}</p>
              </div>
            ))}
          </div>

          {/* 45-DAY COOLING RE-APPLICATION BANNER */}
          {(loan.is_cooling_reapplied || loan.previous_rejection) && (
            <div className="mt-4 rounded-2xl border-2 border-amber-500/80 bg-gradient-to-r from-[#2a1708] via-[#1f1610] to-[#121622] p-5 shadow-lg text-white">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0 text-amber-300 shadow-inner">
                    <RotateCcw size={24} />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-extrabold text-amber-200 tracking-tight">
                        Applicant Re-applied (Post 45-Day Cooling Period)
                      </h3>
                      <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        ✓ Cooldown Completed ({loan.days_since_rejection || loan.previous_rejection?.days_since_rejection || 45}+ Days Ago)
                      </span>
                    </div>
                    <p className="text-xs text-stone-300 leading-relaxed max-w-2xl">
                      This applicant previously had a declined application. After completing the mandatory 45-day cooling-off period, they have submitted this fresh loan application for review.
                    </p>
                  </div>
                </div>

                <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-2 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 shrink-0">
                  <span className="text-[10px] text-stone-400 uppercase tracking-wider font-bold">Previous Lead Ref</span>
                  <span className="font-mono text-xs font-black text-amber-300">
                    {loan.previous_lead_number || loan.previous_rejection?.lead_number || `LEAD-${loan.previous_rejection?.id || '—'}`}
                  </span>
                </div>
              </div>

              {/* Exact Rejection Reason Box */}
              <div className="mt-4 pt-3.5 border-t border-amber-500/30 grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="lg:col-span-2 bg-rose-950/60 border border-rose-500/40 rounded-xl p-3.5 shadow-inner">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-300 block mb-1">
                    Previous Rejection Reason (Verbatim):
                  </span>
                  <p className="text-sm font-bold text-rose-100 leading-snug">
                    "{loan.previous_rejection_reason || loan.previous_rejection?.rejection_reason || 'Criteria under internal underwriting policy not met'}"
                  </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 flex flex-col justify-center space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-stone-400">Rejected By:</span>
                    <span className="font-bold text-stone-200">
                      {loan.previous_rejected_by || loan.previous_rejection?.rejected_by || 'Credit Department'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-stone-400">Previous Rejection Date:</span>
                    <span className="font-medium text-amber-200">
                      {loan.previous_rejected_at || loan.previous_rejection?.rejected_at
                        ? new Date(loan.previous_rejected_at || loan.previous_rejection?.rejected_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-stone-400">Days Elapsed:</span>
                    <span className="font-bold text-emerald-400">
                      {loan.days_since_rejection || loan.previous_rejection?.days_since_rejection || 45} Days (Cooling Fulfilled)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* OFFICER CUSTODY PANEL */}
          <div className="mt-4">
            <OfficerCustodyPanel loan={loan} onOpenReassign={isLeadRejectedLocked ? undefined : () => setReassignModalOpen(true)} />
          </div>

          {/* RELOAN HISTORY PANEL */}
          <div className="mt-4">
            <ReloanHistoryPanel loan={loan} />
          </div>

          {/* Rejection & Fraud Policy Panel */}
          {(() => {
            const isRejected = loan.stage?.toLowerCase().includes('reject') || loan.status?.toUpperCase().includes('REJECT') || isPermanentBan || fraudStatus === 'REPORT_FRAUD';
            return (
              <div className={`mt-4 border rounded-2xl p-4.5 shadow-2xs transition-all ${isFraudFrozen
                  ? 'bg-rose-50/90 border-rose-300'
                  : is45DayCooling
                    ? 'bg-gradient-to-r from-amber-50/80 via-white to-orange-50/50 border-amber-200'
                    : 'bg-white border-slate-200/90'
                }`}>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isFraudFrozen ? 'bg-rose-200 text-rose-700' : is45DayCooling ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                      }`}>
                      {isFraudFrozen ? <AlertOctagon size={22} /> : is45DayCooling ? <ShieldAlert size={22} /> : <ShieldCheck size={22} />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900">
                          Application Decision & Rejection Policy
                        </h3>
                        {isFraudFrozen ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-600 text-white shadow-xs">
                            🚨 PERMANENT REJECT
                          </span>
                        ) : is45DayCooling ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                            🛡️ REJECTED (45-DAY COOLING PERIOD)
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-300">
                            🛡️ ACTIVE / UNDER REVIEW
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFraudFrozen
                          ? 'This applicant is permanently rejected. Any future application from this profile will be automatically blocked.'
                          : is45DayCooling
                            ? `This applicant is rejected with a 45-day cooling lock. Reapplication allowed after ${canReapplyAfter ? new Date(canReapplyAfter).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '45 days from rejection'}.`
                            : 'Choose Reject (45 Days Cooling Period) for standard cooling or Permanent Reject for irreversible rejection.'}
                      </p>
                    </div>
                  </div>

                  {!isLeadRejectedLocked && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setFraudConfirmModal({ open: true, targetStatus: 'NOT_FRAUD' })}
                      disabled={isSavingFraud}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${is45DayCooling
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-white border border-amber-300 text-amber-700 hover:bg-amber-50 shadow-2xs'
                        }`}
                    >
                      {isSavingFraud && fraudConfirmModal.targetStatus === 'NOT_FRAUD' ? <Loader2 size={14} className="animate-spin" /> : <ShieldAlert size={14} />}
                      {is45DayCooling ? 'Rejected (45 Days Cooling Period Active)' : 'Reject (45 Days Cooling Period)'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setFraudConfirmModal({ open: true, targetStatus: 'REPORT_FRAUD' })}
                      disabled={isSavingFraud}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${isFraudFrozen
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-white border border-rose-300 text-rose-600 hover:bg-rose-50 shadow-2xs'
                        }`}
                    >
                      {isSavingFraud && fraudConfirmModal.targetStatus === 'REPORT_FRAUD' ? <Loader2 size={14} className="animate-spin" /> : <AlertOctagon size={14} />}
                      {isFraudFrozen ? 'Permanent Reject (Active Ban)' : 'Permanent Reject'}
                    </button>
                  </div>
                  )}
                </div>

                {/* Direct Rejection Reason from Leads Table */}
                {loan.rejection_reason && (
                  <div className="mt-3 p-3 bg-rose-50/90 border border-rose-200 rounded-xl">
                    <p className="text-[11px] font-bold text-rose-700 uppercase tracking-wider mb-1">
                      Recorded Rejection Reason:
                    </p>
                    <p className="text-xs font-bold text-rose-950">
                      "{loan.rejection_reason}"
                    </p>
                    {loan.rejected_by && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        Decided by: <span className="font-semibold">{loan.rejected_by}</span>
                        {loan.rejected_at && ` on ${new Date(loan.rejected_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`}
                      </p>
                    )}
                  </div>
                )}

                {!isLeadRejectedLocked && (
                <>
                {/* Rejection Reasons Checkboxes Section */}
                <div className="mt-3.5 pt-3 border-t border-slate-200/80">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText size={13} className="text-slate-500" />
                      Select Rejection Reason(s):
                    </p>
                    {selectedCheckboxes.length > 0 && (
                      <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                        {selectedCheckboxes.length} selected
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {REJECTION_CHECKBOX_OPTIONS.map((opt) => {
                      const isChecked = selectedCheckboxes.includes(opt);
                      return (
                        <label
                          key={opt}
                          className={`flex items-start gap-2 p-2 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                            isChecked
                              ? 'bg-rose-50/90 border-rose-300 text-rose-900 font-semibold'
                              : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleCheckbox(opt)}
                            className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                          />
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Remarks & Save */}
                <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 whitespace-nowrap">
                    <Edit3 size={13} className="text-slate-500" />
                    Custom Remarks / Notes:
                  </div>
                  <input
                    type="text"
                    value={customRemark}
                    onChange={(e) => {
                      setCustomRemark(e.target.value);
                      setRemarks(e.target.value);
                    }}
                    placeholder="Enter custom remarks or specific internal comments..."
                    className="flex-1 text-xs px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-teal-500 focus:border-teal-600"
                  />
                  <button
                    type="button"
                    onClick={handleSaveRemarks}
                    disabled={isSavingRemarks}
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-teal-600 to-emerald-700 hover:brightness-110 text-white transition-all whitespace-nowrap cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {isSavingRemarks ? 'Saving...' : 'Save Remarks & Reasons'}
                  </button>
                </div>
                </>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e8e3da]/80 bg-white/95 shadow-[0_2px_12px_-3px_rgba(40,30,20,0.04)] hover:shadow-[0_14px_30px_-6px_rgba(40,30,20,0.08)] transition-all duration-300 space-y-2 backdrop-blur-xs">
        {isTabsLocked && (
          <div className={`mx-3 mt-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shadow-xs ${isFraudFrozen
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
            <div className="flex items-center gap-2">
              <Lock size={15} className={isFraudFrozen ? 'text-rose-600' : 'text-amber-600'} />
              <span>
                {isFraudFrozen ? (
                  <><strong>ACCOUNT FROZEN:</strong> This customer is marked under <strong>PERMANENT REJECT (Permanent Ban)</strong>. All non-application sections (Docs, Banking, Bureau, Loans, Disbursal, Telecaller) are locked.</>
                ) : (
                  <><strong>COOLING PERIOD LOCK (45 DAYS):</strong> This applicant is marked as <strong>REJECTED (45-Day Cooling Period)</strong>. Reapplication allowed after <strong>{canReapplyAfter ? new Date(canReapplyAfter).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '45 days from rejection'}</strong>. Non-application sections are locked.</>
                )}
              </span>
            </div>
            <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-md ${isFraudFrozen ? 'bg-rose-200 text-rose-950' : 'bg-amber-200 text-amber-950'
              }`}>
              {isFraudFrozen ? 'Permanent Reject' : '45-Day Cooling Lock'}
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e8e3da]/70 bg-[#faf8f4]/80 p-2">
          <div className="overflow-x-auto flex min-w-max items-center gap-1.5 no-scrollbar">
            {LEAD_SUB_TABS.map((tab, i) => {
              const isLocked = isTabsLocked && i > 0;
              const isActive = activeSubTab === i;
              return (
                <button
                  key={tab}
                  disabled={isLocked}
                  onClick={() => {
                    if (isLocked) {
                      toast.warning(isFraudFrozen
                        ? `Section "${tab}" is frozen because this customer is marked under Permanent Fraud Ban.`
                        : `Section "${tab}" is locked because this applicant is under a 45-day cooling period.`);
                      return;
                    }
                    setActiveSubTab(i);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-all duration-200 ${isLocked
                      ? "opacity-50 cursor-not-allowed bg-stone-100 text-stone-400"
                      : isActive
                        ? "bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 text-white shadow-md ring-1 ring-white/10 active:scale-95"
                        : "text-stone-600 hover:text-stone-900 hover:bg-[#f2ece2] active:scale-95 cursor-pointer"
                    }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${isLocked
                          ? "bg-stone-200 text-stone-500"
                          : isActive
                            ? "bg-white/20 text-white"
                            : "bg-stone-200/80 text-stone-600"
                        }`}
                    >
                      {isLocked ? <Lock size={10} className="text-stone-500" /> : i + 1}
                    </span>
                    <span>{tab}</span>
                    {isLocked && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ml-1 ${isFraudFrozen
                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                          : 'bg-amber-100 text-amber-800 border-amber-200'
                        }`}>
                        {isFraudFrozen ? 'Frozen' : 'Locked'}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="shrink-0 flex items-center gap-2 pl-2">
            {canReassignLeads() && !isLeadRejectedLocked && (
              <button
                type="button"
                onClick={() => setReassignModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 hover:brightness-110 text-white text-xs font-bold shadow-md hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer select-none"
                title="Internally reassign this lead to another Telecaller"
              >
                <UserCheck size={13} />
                <span>Reassign</span>
              </button>
            )}

            {!isLeadRejectedLocked && (
            <button
              type="button"
              onClick={() => setRejectModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 hover:brightness-110 text-white text-xs font-bold shadow-md hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer select-none"
              title="Reject this lead and move to Rejected / Closed"
            >
              <Ban size={13} />
              <span>Reject Lead</span>
            </button>
            )}

            {!["Documents", "Personal", "Banking", "Loans & Repayments", "Repayment"].includes(LEAD_SUB_TABS[activeSubTab]) && (
              <button
                type="button"
                onClick={handleRefreshActiveSubTab}
                disabled={isSubTabRefreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-sm hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer select-none disabled:opacity-60"
                title={`Fetch latest ${LEAD_SUB_TABS[activeSubTab]} and documents from server`}
              >
                <RefreshCw size={13} className={isSubTabRefreshing ? "animate-spin" : ""} />
                <span>{isSubTabRefreshing ? "Refreshing..." : `Reload ${LEAD_SUB_TABS[activeSubTab]}`}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3">{tabContent[activeSubTab]}</div>

      {/* Assign / Edit Loan ID Modal Dialog */}
      {loanIdModalOpen && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          style={{ zIndex: 9999999 }}
        >
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-600 via-teal-700 to-emerald-800 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                  💰
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Assign Unique Loan ID</h3>
                  <p className="text-xs text-slate-500">Official Sanction / Disbursal Account Number</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoanIdModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1.5 hover:bg-slate-100 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">
                Loan ID / Loan Account Number
              </label>
              <input
                type="text"
                value={newLoanIdInput}
                onChange={(e) => setNewLoanIdInput(e.target.value)}
                placeholder="e.g. LN-315473 or FL-2026-001"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 focus:border-teal-600 focus:outline-hidden focus:ring-1 focus:ring-teal-500"
                autoFocus
              />
              <p className="text-[11px] text-slate-500">
                Assigning a Loan ID tags this lead as sanctioned/disbursed across all telecaller and customer portals.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLoanIdModalOpen(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveLoanId}
                disabled={isSavingLoanId}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 hover:brightness-110 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isSavingLoanId ? (
                  <>
                    <div className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Saving...</span>
                  </>
                ) : (
                  'Save Loan ID'
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Confirmation Modal for Report Fraud / Not Fraud */}
      {fraudConfirmModal.open && fraudConfirmModal.targetStatus && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          style={{ zIndex: 9999999 }}
        >
          <div className="relative bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3.5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                fraudConfirmModal.targetStatus === 'REPORT_FRAUD'
                  ? 'bg-rose-100 text-rose-600'
                  : 'bg-amber-100 text-amber-700'
              }`}>
                {fraudConfirmModal.targetStatus === 'REPORT_FRAUD' ? (
                  <AlertOctagon size={26} />
                ) : (
                  <ShieldAlert size={26} />
                )}
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  {fraudConfirmModal.targetStatus === 'REPORT_FRAUD'
                    ? 'Confirm Permanent Rejection?'
                    : 'Confirm Rejection (45-Day Cooling Period)?'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {fraudConfirmModal.targetStatus === 'REPORT_FRAUD'
                    ? 'This action will place a Permanent Ban on this applicant. All subsequent applications from this user will be automatically rejected and all edit sections will be locked permanently.'
                    : 'This action will reject this applicant with a 45-Day Cooling Lock. Reapplication will be allowed after 45 days.'}
                </p>
              </div>
            </div>

            {selectedCheckboxes.length > 0 && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Selected Reasons ({selectedCheckboxes.length}):
                </p>
                <div className="flex flex-wrap gap-1">
                  {selectedCheckboxes.map(c => (
                    <span key={c} className="text-[11px] bg-rose-50 border border-rose-200 text-rose-700 px-2 py-0.5 rounded-md font-semibold">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                Remarks / Additional Notes:
              </label>
              <input
                type="text"
                value={customRemark}
                onChange={(e) => {
                  setCustomRemark(e.target.value);
                  setRemarks(e.target.value);
                }}
                placeholder={
                  fraudConfirmModal.targetStatus === 'REPORT_FRAUD'
                    ? 'e.g. Fake documents, forged salary slips, fraudulent claims...'
                    : 'e.g. Low credit score, policy mismatch, cooling period required...'
                }
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSavingFraud}
                onClick={() => setFraudConfirmModal({ open: false, targetStatus: null })}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingFraud}
                onClick={() => handleUpdateFraud(fraudConfirmModal.targetStatus!, getEffectiveRemarks() || customRemark)}
                className={`inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-bold text-white rounded-xl shadow-md cursor-pointer transition-all disabled:opacity-50 ${
                  fraudConfirmModal.targetStatus === 'REPORT_FRAUD'
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 hover:brightness-110 shadow-teal-500/20'
                    : 'bg-gradient-to-r from-amber-600 to-orange-600 hover:brightness-110 shadow-amber-500/20'
                }`}
              >
                {isSavingFraud ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <span>
                    {fraudConfirmModal.targetStatus === 'REPORT_FRAUD'
                      ? 'Yes, Confirm Permanent Reject'
                      : 'Yes, Confirm 45-Day Cooling Reject'}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Quick Lead Rejection Modal */}
      {rejectModalOpen && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          style={{ zIndex: 9999999 }}
          onClick={() => setRejectModalOpen(false)}
        >
          <div 
            className="relative bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-rose-100 text-rose-600">
                <AlertOctagon size={26} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Reject Loan Application
                  </h3>
                  <button
                    type="button"
                    onClick={() => setRejectModalOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-all"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Rejecting application for <strong className="text-slate-800">{loan.name || "Applicant"}</strong> ({loan.lead_number || loan.id}). This case will be marked as <strong>REJECTED</strong> and moved to the <strong>Rejected / Closed</strong> tab.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Rejection Reason <span className="text-rose-500">*</span>
                </label>
                <select
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600 cursor-pointer"
                >
                  <option value="Customer Not Interested / Declined">Customer Not Interested / Declined</option>
                  <option value="Fraud / Fake Documents / Impersonation">Fraud / Fake Documents / Impersonation</option>
                  <option value="Low CIBIL / Default History / Overdue Loans">Low CIBIL / Default History / Overdue Loans</option>
                  <option value="Salary / Income Below Policy Threshold">Salary / Income Below Policy Threshold</option>
                  <option value="Unreachable / Invalid Mobile / Wrong Number">Unreachable / Invalid Mobile / Wrong Number</option>
                  <option value="Customer Requested Cancellation">Customer Requested Cancellation</option>
                  <option value="Duplicate Application">Duplicate Application</option>
                  <option value="Out of Area / Negative Pincode">Out of Area / Negative Pincode</option>
                  <option value="Other (Specify Custom Reason)">Other (Specify Custom Reason)</option>
                </select>
              </div>

              {rejectionReason === "Other (Specify Custom Reason)" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Specific Reason <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={customRejectionReason}
                    onChange={(e) => setCustomRejectionReason(e.target.value)}
                    placeholder="Enter custom rejection reason..."
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Remarks / Notes (Optional)
                </label>
                <textarea
                  value={rejectionRemarks}
                  onChange={(e) => setRejectionRemarks(e.target.value)}
                  placeholder="e.g. Discussed with customer, customer refused or salary criteria not matched..."
                  rows={3}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600 resize-none"
                />
              </div>

              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-700 flex items-start gap-2">
                <Ban size={15} className="shrink-0 mt-0.5 text-rose-600" />
                <span>
                  Confirming will update lead status to <strong>REJECTED</strong>, record the rejection reason, and move it out of the active telecaller queue.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isRejecting}
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={handleRejectLead}
                className="inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-700 hover:brightness-110 rounded-xl shadow-md shadow-teal-900/20 cursor-pointer transition-all disabled:opacity-50"
              >
                {isRejecting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Processing Rejection...</span>
                  </>
                ) : (
                  <>
                    <Ban size={13} />
                    <span>Confirm &amp; Reject Loan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* REASSIGN LEAD MODAL (Telecaller to Telecaller) */}
      <ReassignLeadModal
        isOpen={reassignModalOpen}
        onClose={() => setReassignModalOpen(false)}
        loan={loan}
        onSuccess={(updated) => {
          setLoan((prev: any) => ({
            ...prev,
            assigned_to: updated.assigned_to,
            assigned_agent_name: updated.assigned_agent_name,
            rm: updated.assigned_agent_name,
            rm_name: updated.assigned_agent_name
          }));
          handleRefreshActiveSubTab();
        }}
      />

      {/* RM UNIVERSAL LEAD EDIT MODAL */}
      <EditLeadModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        loan={loan}
        initialTab={editModalInitialTab}
        onSuccess={(updatedLead) => {
          setLoan(updatedLead);
          handleRefreshActiveSubTab();
        }}
      />
    </div>
  );
}
