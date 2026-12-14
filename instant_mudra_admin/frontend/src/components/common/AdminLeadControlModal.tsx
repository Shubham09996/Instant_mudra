import React, { useState, useEffect } from "react";
import { Modal } from "./Modal";
import staffService from "../../services/staffService";

export interface AdminLeadControlModalProps {
  leadId: string | number; // User numeric ID or Lead ID
  leadNumber?: string;
  customerName?: string;
  mobile?: string;
  currentPanel?: string;
  defaultPanel?: string;
  currentStage?: string;
  isRejected?: boolean;
  initialMode?: "route" | "restore" | "reject" | "reassign";
  onClose: () => void;
  onSuccess?: (result: any) => void;
}

const PANEL_STAGES: Record<string, { label: string; stages: Array<{ value: string; label: string }> }> = {
  team_leader: {
    label: "👔 Team Leader (Lead Custody & Allocation)",
    stages: [
      { value: "TL_ASSIGNED", label: "TL Custody (Awaiting Telecaller Allocation)" },
      { value: "IN_PROGRESS", label: "In Team Allocation" },
    ],
  },
  telecaller: {
    label: "📞 Calling Team (Telecaller RM)",
    stages: [
      { value: "NEW_LEAD", label: "New Lead (Fresh Awaiting)" },
      { value: "IN_PROGRESS", label: "In Progress (Calling & Follow-up)" },
      { value: "CONNECTED", label: "Connected / Talked to Customer" },
      { value: "FOLLOW_UP", label: "Follow Up Scheduled" },
      { value: "CALL_BACK", label: "Customer Asked to Call Back" },
      { value: "DOCUMENTS_PENDING", label: "Documents Pending" },
      { value: "ON_HOLD", label: "On Hold" },
      { value: "SENT_TO_CREDIT", label: "Send to Credit Underwriting" },
      { value: "COMPLETED", label: "Calling Completed" },
    ],
  },
  credit: {
    label: "🛡️ Credit Underwriting (Credit)",
    stages: [
      { value: "SENT_TO_CREDIT", label: "Sent for Credit Review (In Awaiting)" },
      { value: "CREDIT_PENDING", label: "Credit Review In Progress" },
      { value: "CREDIT_HOLD", label: "Credit On Hold (Need Docs)" },
      { value: "DOCUMENT_REVIEW", label: "Checking ID & Salary Slips" },
      { value: "CREDIT_APPROVED", label: "Credit Verified & Cleared" },
      { value: "SENT_TO_SANCTION", label: "Send to Sanction Team" },
    ],
  },
  sanction: {
    label: "⚖️ Sanction Team (Sanction)",
    stages: [
      { value: "SENT_TO_SANCTION", label: "Sent for Sanction Approval (SENT_TO_SANCTION)" },
      { value: "SANCTION_PENDING", label: "Sanction Review In Progress" },
      { value: "SANCTION_HOLD", label: "Sanction On Hold (SANCTION_HOLD)" },
      { value: "CAM_SAVED", label: "CAM Prepared / Appraised (CAM_SAVED)" },
      { value: "SANCTION_SENT", label: "⚡ Sanction Sent (Dispatch Email & APK Link to Borrower)" },
      { value: "SANCTION_ACCEPTED", label: "Sanction Accepted by Customer" },
      { value: "SANCTION_APPROVED", label: "Sanction Approved" },
      { value: "AGREEMENT_SENT", label: "Loan Agreement Sent to Customer" },
      { value: "SENT_TO_ACCOUNTS", label: "Send for Money Payout (Accounts)" },
      { value: "ON_HOLD", label: "Decision On Hold" },
    ],
  },
  accountant: {
    label: "💰 Accounts & Payouts",
    stages: [
      { value: "SENT_TO_ACCOUNTS", label: "Sent to Accounts / Fresh (SENT_TO_ACCOUNTS)" },
      { value: "BANK_VERIFIED", label: "Bank Account Verified (BANK_VERIFIED)" },
      { value: "ENACH_PENDING", label: "Auto-Debit (eNACH) Pending (ENACH_PENDING)" },
      { value: "ENACH_ACTIVE", label: "Auto-Debit (eNACH) Active (ENACH_ACTIVE)" },
      { value: "READY_FOR_DISBURSEMENT", label: "Ready for Disbursement (READY_FOR_DISBURSEMENT)" },
      { value: "DISBURSEMENT_INITIATED", label: "Disbursement Initiated (DISBURSEMENT_INITIATED)" },
      { value: "DISBURSED", label: "Loan Disbursed / Money Sent (DISBURSED)" },
      { value: "ON_HOLD", label: "Accounts On Hold (ON_HOLD)" },
      { value: "COMPLETED", label: "Loan Completed & Closed (COMPLETED)" },
    ],
  },
  collection: {
    label: "📞 Collection & Recovery Team",
    stages: [
      { value: "STANDARD_QUEUE", label: "Standard Recovery Queue" },
      { value: "OVERDUE_BUCKET_1", label: "Bucket 1 (1-30 Days DPD)" },
      { value: "OVERDUE_BUCKET_2", label: "Bucket 2 (31-60 Days DPD)" },
      { value: "LEGAL_RECOVERY", label: "Legal / Escalation Desk" },
    ],
  },
};

const STANDARD_REJECTION_REASONS = [
  "BRE Policy: Risk Score & Bureau Cut-off",
  "Monthly Salary < ₹25,000 Criteria",
  "PAN / Aadhaar / Digilocker Name Mismatch",
  "Corporate Official Email Unverified",
  "Unserviceable Pincode / Geo-Risk Area",
  "Negative Field Physical Verification Report",
  "High Debt-to-Income (DTI) / Active Overdues",
  "Suspected Document Tampering / Forgery",
  "Customer Unreachable / Withdrawn Interest",
];

export function AdminLeadControlModal({
  leadId,
  leadNumber,
  customerName,
  mobile,
  currentPanel = "telecaller",
  defaultPanel,
  currentStage = "IN_PROGRESS",
  isRejected = false,
  initialMode,
  onClose,
  onSuccess,
}: AdminLeadControlModalProps) {
  const numericId = String(leadId).replace(/[^0-9]/g, "");

  // Determine active tab
  const [activeTab, setActiveTab] = useState<"route" | "restore" | "reject" | "reassign">(
    initialMode || (isRejected ? "restore" : "route")
  );

  // Staff officers list
  const [officers, setOfficers] = useState<{
    team_leaders: any[];
    telecallers: any[];
    fcu: any[];
    field: any[];
    credit: any[];
    sanction?: any[];
    accountant: any[];
    collection: any[];
    all: any[];
    branches?: any[];
  }>({
    team_leaders: [],
    telecallers: [],
    fcu: [],
    field: [],
    credit: [],
    accountant: [],
    collection: [],
    all: [],
    branches: [],
  });
  const [officersLoading, setOfficersLoading] = useState(true);

  // Form State
  const [selectedPanel, setSelectedPanel] = useState<string>(
    defaultPanel || (isRejected ? "telecaller" : currentPanel || "team_leader")
  );
  const [selectedStage, setSelectedStage] = useState<string>("");
  const [selectedOfficerId, setSelectedOfficerId] = useState<string>("");
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");

  // Sync props changes if modal stays mounted
  useEffect(() => {
    if (initialMode) setActiveTab(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (defaultPanel) setSelectedPanel(defaultPanel);
  }, [defaultPanel]);

  // Rejection Form State
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [customReason, setCustomReason] = useState<string>("");
  const [fraudStatus, setFraudStatus] = useState<"NOT_FRAUD" | "SUSPECTED_FRAUD" | "REPORT_FRAUD">("NOT_FRAUD");
  const [isPermanentBan, setIsPermanentBan] = useState<boolean>(false);
  const [cooldownDays, setCooldownDays] = useState<number>(45);

  // Status & Feedback
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Fetch all staff officers on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      setOfficersLoading(true);
      const data = await staffService.getAllStaffOfficers();
      if (isMounted) {
        setOfficers(data);
        setOfficersLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  // Update stage when panel changes
  useEffect(() => {
    const pInfo = PANEL_STAGES[selectedPanel];
    if (pInfo && pInfo.stages.length > 0) {
      setSelectedStage(pInfo.stages[0].value);
    }
    setSelectedOfficerId("");
  }, [selectedPanel]);

  const toggleReason = (reason: string) => {
    setSelectedReasons(prev =>
      prev.includes(reason) ? prev.filter(r => r !== reason) : [...prev, reason]
    );
  };

  const handleExecuteAction = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      let payload: any = {};

      if (activeTab === "route" || activeTab === "restore") {
        payload = {
          actionType: activeTab === "restore" ? "RESTORE_AND_ROUTE" : "MOVE_PANEL",
          targetPanel: selectedPanel,
          targetStage: selectedStage,
          assignedStaffId: selectedOfficerId ? Number(selectedOfficerId) : null,
          leadNumber: leadNumber || undefined,
          remarks:
            remarks.trim() ||
            (activeTab === "restore"
              ? `Super Admin restored lead to ${selectedPanel.toUpperCase()} (${selectedStage})`
              : `Super Admin routed lead to ${selectedPanel.toUpperCase()} (${selectedStage})`),
        };
      } else if (activeTab === "reject") {
        const finalReasons = [...selectedReasons];
        if (customReason.trim()) {
          finalReasons.push(customReason.trim());
        }
        if (finalReasons.length === 0) {
          finalReasons.push("Super Admin Manual Rejection");
        }

        const cooldownDate = isPermanentBan
          ? null
          : new Date(Date.now() + cooldownDays * 24 * 60 * 60 * 1000).toISOString();

        payload = {
          actionType: "REJECT_LEAD",
          targetPanel: "rejected",
          rejectionReasons: finalReasons,
          fraudStatus,
          isPermanentBan,
          canReapplyAfter: cooldownDate,
          leadNumber: leadNumber || undefined,
          remarks: remarks.trim() || "Rejected by Super Admin",
        };
      } else if (activeTab === "reassign") {
        if (!selectedOfficerId) {
          setErrorMsg("Please select an officer from the list to reassign.");
          setSubmitting(false);
          return;
        }

        let finalTargetPanel = selectedPanel;
        if (selectedOfficerObj) {
          const roleLower = String(selectedOfficerObj.role || "").toLowerCase();
          if (roleLower === "team_leader" || roleLower === "tl") finalTargetPanel = "team_leader";
          else if (roleLower.includes("caller") || roleLower === "rm") finalTargetPanel = "telecaller";
          else if (roleLower.includes("credit") || roleLower.includes("fcu") || roleLower.includes("field")) finalTargetPanel = "credit";
          else if (roleLower.includes("sanction")) finalTargetPanel = "sanction";
          else if (roleLower.includes("account") || roleLower.includes("disburs")) finalTargetPanel = "accountant";
          else if (roleLower.includes("collection") || roleLower.includes("recovery")) finalTargetPanel = "collection";
          else if (finalTargetPanel === "all" || !finalTargetPanel) finalTargetPanel = "team_leader";
        }

        const computedStage = finalTargetPanel === "team_leader"
          ? "TL_ASSIGNED"
          : (finalTargetPanel === "credit"
            ? "SENT_TO_CREDIT"
            : (finalTargetPanel === "sanction"
              ? "SENT_TO_SANCTION"
              : (finalTargetPanel === "accountant"
                ? "SENT_TO_ACCOUNTS"
                : (finalTargetPanel === "fcu"
                  ? "SENT_TO_CREDIT"
                  : (finalTargetPanel === "telecaller"
                    ? "IN_PROGRESS"
                    : currentStage)))));

        payload = {
          actionType: "REASSIGN_OFFICER",
          targetPanel: finalTargetPanel,
          targetStage: computedStage,
          assignedStaffId: Number(selectedOfficerId),
          leadNumber: leadNumber || undefined,
          remarks: remarks.trim() || `Super Admin reassigned lead to ${finalTargetPanel.toUpperCase()} staff #${selectedOfficerId} (${selectedOfficerObj?.name || 'Officer'})`,
        };
      }

      const targetIdToPass = numericId || (leadNumber ? String(leadNumber).replace(/\D/g, '') : String(leadId));
      const result = await staffService.executeLeadOmniAction(targetIdToPass, payload);

      if (result.success) {
        setSuccessMsg(result.message);
        setTimeout(() => {
          if (onSuccess) onSuccess(result);
          onClose();
        }, 1100);
      } else {
        setErrorMsg(result.message || "Failed to execute action. Please check parameters.");
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "An unexpected error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  // Get staff for selected panel
  const getPanelOfficers = () => {
    switch (selectedPanel) {
      case "all":
        return officers.all || [];
      case "team_leader":
      case "tl":
        return officers.team_leaders || [];
      case "telecaller":
        return officers.telecallers || [];
      case "credit":
      case "fcu":
      case "field":
        return officers.credit || [];
      case "sanction":
        return (officers as any).sanction && (officers as any).sanction.length > 0 ? (officers as any).sanction : [];
      case "accountant":
      case "disbursal":
        return officers.accountant || [];
      case "collection":
      case "recovery":
        return (officers as any).collection || [];
      default:
        return officers.all || [];
    }
  };

  const currentPanelOfficers = getPanelOfficers();
  const otherOfficers = (officers.all || []).filter(
    (u: any) => !currentPanelOfficers.some((p: any) => p.id === u.id)
  );

  // Operational branches list (from API or derived from employees)
  const operationalBranches = React.useMemo(() => {
    const list = (officers as any).branches || [];
    if (list.length > 0) return list;
    const bMap = new Map();
    (officers.all || []).forEach((o: any) => {
      if (o.branch_id && o.branch_name) {
        bMap.set(String(o.branch_id), {
          id: o.branch_id,
          name: o.branch_name,
          code: o.branch_code || `BR-${o.branch_id}`,
          city: o.branch_city || "",
        });
      }
    });
    return Array.from(bMap.values());
  }, [officers]);

  // Selected officer full details
  const selectedOfficerObj = React.useMemo(() => {
    if (!selectedOfficerId) return null;
    return (officers.all || []).find((o: any) => String(o.id) === String(selectedOfficerId)) || null;
  }, [selectedOfficerId, officers]);

  // Filtered officers list for branch-wise display & live direct search
  const filteredOfficers = React.useMemo(() => {
    let pool = (selectedPanel === "all" || !selectedPanel)
      ? (officers.all || [])
      : getPanelOfficers();

    // If specific panel pool is empty but search query is provided, search across all officers
    if (searchQuery.trim() && pool.length === 0) {
      pool = officers.all || [];
    }

    // Branch filter
    if (selectedBranchFilter !== "ALL") {
      pool = pool.filter((o: any) =>
        String(o.branch_id) === String(selectedBranchFilter) ||
        String(o.branch_name || "").toLowerCase() === String(selectedBranchFilter).toLowerCase() ||
        String(o.branch_code || "").toLowerCase() === String(selectedBranchFilter).toLowerCase()
      );
    }

    // Direct search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      let matched = pool.filter((o: any) => {
        const name = (o.name || "").toLowerCase();
        const email = (o.email || "").toLowerCase();
        const phone = (o.phone || "").toLowerCase();
        const role = (o.role || "").toLowerCase();
        const bName = (o.branch_name || "").toLowerCase();
        const bCode = (o.branch_code || "").toLowerCase();
        const bCity = (o.branch_city || "").toLowerCase();
        return (
          name.includes(q) ||
          email.includes(q) ||
          phone.includes(q) ||
          role.includes(q) ||
          bName.includes(q) ||
          bCode.includes(q) ||
          bCity.includes(q)
        );
      });

      // If no matches found in current pool, also search across all staff as fallback
      if (matched.length === 0 && pool !== officers.all && (officers.all || []).length > 0) {
        matched = (officers.all || []).filter((o: any) => {
          const name = (o.name || "").toLowerCase();
          const email = (o.email || "").toLowerCase();
          const phone = (o.phone || "").toLowerCase();
          const role = (o.role || "").toLowerCase();
          const bName = (o.branch_name || "").toLowerCase();
          const bCode = (o.branch_code || "").toLowerCase();
          const bCity = (o.branch_city || "").toLowerCase();
          return (
            name.includes(q) ||
            email.includes(q) ||
            phone.includes(q) ||
            role.includes(q) ||
            bName.includes(q) ||
            bCode.includes(q) ||
            bCity.includes(q)
          );
        });
      }
      return matched;
    }

    return pool;
  }, [selectedPanel, selectedBranchFilter, searchQuery, officers]);

  return (
    <Modal
      title="⚡ Admin Actions & Panel Transfer"
      onClose={onClose}
      maxWidth={780}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 18, fontFamily: "inherit" }}>
        {/* Top Borrower Context Bar */}
        <div
          style={{
            background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
            borderRadius: 10,
            padding: "14px 18px",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: "50%",
                background: "linear-gradient(135deg, #8B5CF6 0%, #042f2e 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.1rem",
                fontWeight: 800,
                color: "#FFF",
                boxShadow: "0 2px 6px rgba(139, 92, 246, 0.4)",
              }}
            >
              {(customerName || "Lead").charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "0.95rem", fontWeight: 800, color: "#F8FAFC" }}>
                  {customerName || `Applicant #${numericId}`}
                </span>
                <span
                  style={{
                    background: "rgba(255,255,255,0.15)",
                    padding: "2px 7px",
                    borderRadius: 4,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    letterSpacing: 0.5,
                  }}
                >
                  {leadNumber || `FL-LEAD-${numericId}`}
                </span>
              </div>
              <div style={{ fontSize: "0.76rem", color: "#94A3B8", marginTop: 2 }}>
                📱 {mobile || "—"} &nbsp;•&nbsp; User ID: #{numericId}
              </div>
            </div>
          </div>

          {/* Current Status Pill */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
            <span style={{ fontSize: "0.68rem", color: "#94A3B8", textTransform: "uppercase", letterSpacing: 0.5 }}>
              Current Status
            </span>
            <span
              style={{
                background: isRejected ? "#DC2626" : "rgba(34, 197, 94, 0.2)",
                color: isRejected ? "#FFFFFF" : "#4ADE80",
                border: `1px solid ${isRejected ? "#EF4444" : "rgba(34, 197, 94, 0.4)"}`,
                padding: "3px 10px",
                borderRadius: 6,
                fontSize: "0.75rem",
                fontWeight: 800,
              }}
            >
              {isRejected ? "🚫 REJECTED" : `● ${currentStage || "ACTIVE"}`}
            </span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: 8,
            background: "#F1F5F9",
            padding: 5,
            borderRadius: 10,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("route")}
            style={{
              padding: "9px 12px",
              borderRadius: 7,
              fontSize: "0.78rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              transition: "all 0.15s ease",
              background: activeTab === "route" ? "#FFFFFF" : "transparent",
              color: activeTab === "route" ? "#042f2e" : "#64748B",
              boxShadow: activeTab === "route" ? "0 2px 6px rgba(0,0,0,0.08)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <span>🚀</span>
            <span>Transfer to Panel</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("restore")}
            style={{
              padding: "9px 12px",
              borderRadius: 7,
              fontSize: "0.78rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              transition: "all 0.15s ease",
              background: activeTab === "restore" ? "#10B981" : "transparent",
              color: activeTab === "restore" ? "#FFFFFF" : "#64748B",
              boxShadow: activeTab === "restore" ? "0 2px 6px rgba(16, 185, 129, 0.3)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <span>♻️</span>
            <span>Restore Rejected Loan</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("reject")}
            style={{
              padding: "9px 12px",
              borderRadius: 7,
              fontSize: "0.78rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              transition: "all 0.15s ease",
              background: activeTab === "reject" ? "#DC2626" : "transparent",
              color: activeTab === "reject" ? "#FFFFFF" : "#64748B",
              boxShadow: activeTab === "reject" ? "0 2px 6px rgba(220, 38, 38, 0.3)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <span>🚫</span>
            <span>Reject Loan</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("reassign")}
            style={{
              padding: "9px 12px",
              borderRadius: 7,
              fontSize: "0.78rem",
              fontWeight: 800,
              border: "none",
              cursor: "pointer",
              transition: "all 0.15s ease",
              background: activeTab === "reassign" ? "#FFFFFF" : "transparent",
              color: activeTab === "reassign" ? "#0F172A" : "#64748B",
              boxShadow: activeTab === "reassign" ? "0 2px 6px rgba(0,0,0,0.08)" : "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <span>👤</span>
            <span>Assign to Staff</span>
          </button>
        </div>

        {/* TAB 1 & 2: ROUTE TO PANEL or UN-REJECT & RESTORE */}
        {(activeTab === "route" || activeTab === "restore") && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {activeTab === "restore" && (
              <div
                style={{
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                  borderRadius: 8,
                  padding: "12px 16px",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  fontSize: "0.82rem",
                  color: "#065F46",
                }}
              >
                <span style={{ fontSize: "1.2rem" }}>♻️</span>
                <div>
                  <strong>Lead Restoration Mode:</strong> This action will permanently remove this
                  lead from the Rejected Loans database and restore its active application status into
                  the destination panel and stage selected below.
                </div>
              </div>
            )}

            {/* Target Panel Selector */}
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 8 }}>
                SELECT TARGET OPERATIONAL PANEL <span style={{ color: "#DC2626" }}>*</span>
              </label>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  gap: 8,
                }}
              >
                {Object.entries(PANEL_STAGES).map(([key, p]) => {
                  const isSelected = selectedPanel === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedPanel(key)}
                      style={{
                        padding: "10px 8px",
                        borderRadius: 8,
                        border: isSelected ? "2px solid #042f2e" : "1px solid #E2E8F0",
                        background: isSelected ? "#f0fdfa" : "#FFFFFF",
                        color: isSelected ? "#042f2e" : "#334155",
                        fontSize: "0.76rem",
                        fontWeight: isSelected ? 800 : 600,
                        cursor: "pointer",
                        textAlign: "center",
                        transition: "all 0.12s ease",
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target Stage & Staff Assignment Row */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {/* Target Stage */}
              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                  TARGET STAGE <span style={{ color: "#DC2626" }}>*</span>
                </label>
                <select
                  className="select"
                  style={{ width: "100%", fontSize: "0.82rem", fontWeight: 600 }}
                  value={selectedStage}
                  onChange={e => setSelectedStage(e.target.value)}
                >
                  {PANEL_STAGES[selectedPanel]?.stages.map(s => (
                    <option key={s.value} value={s.value}>
                      {s.label} ({s.value})
                    </option>
                  ))}
                </select>
              </div>

              {/* Assign Officer */}
              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                  ASSIGN OFFICER / STAFF ({PANEL_STAGES[selectedPanel]?.label.split(" ")[1] || "Officer"})
                </label>
                <select
                  className="select"
                  style={{ width: "100%", fontSize: "0.82rem", fontWeight: 600 }}
                  value={selectedOfficerId}
                  onChange={e => setSelectedOfficerId(e.target.value)}
                  disabled={officersLoading}
                >
                  <option value="">-- Keep Current / Unassigned --</option>
                  {currentPanelOfficers.length > 0 && (
                    <optgroup label={`📁 ${PANEL_STAGES[selectedPanel]?.label || selectedPanel} Officers (${currentPanelOfficers.length})`}>
                      {currentPanelOfficers.map(off => (
                        <option key={off.id} value={off.id}>
                          {off.name} {off.branch_name ? `🏢 [${off.branch_code || off.branch_name}]` : ""} {off.phone ? `(📞 ${off.phone})` : off.email ? `(✉️ ${off.email})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherOfficers.length > 0 && (
                    <optgroup label={`👥 All Other Staff Members (${otherOfficers.length})`}>
                      {otherOfficers.map(off => (
                        <option key={off.id} value={off.id}>
                          {off.name} [{off.role}] {off.branch_name ? `🏢 [${off.branch_code || off.branch_name}]` : ""} {off.phone ? `(📞 ${off.phone})` : off.email ? `(✉️ ${off.email})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </div>

            {/* Admin Remarks */}
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                ADMIN JUSTIFICATION / AUDIT REMARK
              </label>
              <textarea
                className="input"
                style={{ width: "100%", minHeight: 64, fontSize: "0.82rem", resize: "vertical" }}
                placeholder="e.g. Lead documents verified by admin, routing directly to Credit Underwriting for sanction generation."
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* TAB 3: REJECT LEAD */}
        {activeTab === "reject" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: 8,
                padding: "12px 16px",
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                fontSize: "0.82rem",
                color: "#991B1B",
              }}
            >
              <span style={{ fontSize: "1.2rem" }}>⚠️</span>
              <div>
                <strong>Rejection Authority:</strong> Rejecting this lead will lock its active state,
                record immutable rejection telemetry in the audit logs, and move the customer profile
                into the Rejected Loans directory.
              </div>
            </div>

            {/* Standard Rejection Reasons Multi-Selector */}
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 8 }}>
                STANDARD REJECTION REASONS (Select all applicable)
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {STANDARD_REJECTION_REASONS.map(r => {
                  const isChecked = selectedReasons.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleReason(r)}
                      style={{
                        padding: "6px 11px",
                        borderRadius: 6,
                        border: isChecked ? "1px solid #DC2626" : "1px solid #E2E8F0",
                        background: isChecked ? "#FEE2E2" : "#F8FAFC",
                        color: isChecked ? "#991B1B" : "#475569",
                        fontSize: "0.74rem",
                        fontWeight: isChecked ? 800 : 500,
                        cursor: "pointer",
                        transition: "all 0.1s ease",
                      }}
                    >
                      {isChecked ? "✓ " : "+ "}
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Reason Write-in */}
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                ADDITIONAL SPECIFIC REASON / DETAILS
              </label>
              <input
                type="text"
                className="input"
                style={{ width: "100%", fontSize: "0.82rem" }}
                placeholder="e.g. Applicant salary slips forged, employer confirmed no employee with this name."
                value={customReason}
                onChange={e => setCustomReason(e.target.value)}
              />
            </div>

            {/* Fraud & Cooldown Flags */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {/* Fraud Tag */}
              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                  FRAUD TAGGING
                </label>
                <select
                  className="select"
                  style={{ width: "100%", fontSize: "0.82rem", fontWeight: 700 }}
                  value={fraudStatus}
                  onChange={e => setFraudStatus(e.target.value as any)}
                >
                  <option value="NOT_FRAUD">✅ Clean / Standard Risk (Not Fraud)</option>
                  <option value="SUSPECTED_FRAUD">⚠️ Suspected Fraud (Under Watch)</option>
                  <option value="REPORT_FRAUD">🚨 Confirmed Fraud (Blacklist)</option>
                </select>
              </div>

              {/* Cooldown Period */}
              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                  COOLDOWN & REAPPLY ELIGIBILITY
                </label>
                {isPermanentBan ? (
                  <div
                    style={{
                      background: "#450A0A",
                      color: "#FECACA",
                      padding: "8px 12px",
                      borderRadius: 6,
                      fontSize: "0.78rem",
                      fontWeight: 800,
                    }}
                  >
                    ⛔ Permanent Blacklist (Never Reapply)
                  </div>
                ) : (
                  <select
                    className="select"
                    style={{ width: "100%", fontSize: "0.82rem", fontWeight: 600 }}
                    value={cooldownDays}
                    onChange={e => setCooldownDays(Number(e.target.value))}
                  >
                    <option value={30}>30 Days Cooldown</option>
                    <option value={45}>45 Days Cooldown (Standard)</option>
                    <option value={90}>90 Days Cooldown (High Risk)</option>
                    <option value={180}>180 Days Cooldown</option>
                    <option value={365}>1 Year Cooldown</option>
                  </select>
                )}
              </div>
            </div>

            {/* Blacklist Checkbox */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.82rem",
                fontWeight: 700,
                color: "#DC2626",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isPermanentBan}
                onChange={e => setIsPermanentBan(e.target.checked)}
                style={{ width: 16, height: 16, cursor: "pointer" }}
              />
              Mark as Blacklisted (Applicant can never re-apply on Friendly Salary)
            </label>
          </div>
        )}

        {/* TAB 4: REASSIGN STAFF */}
        {activeTab === "reassign" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Context Note */}
            <div
              style={{
                padding: "8px 12px",
                borderRadius: 6,
                background: "#EFF6FF",
                border: "1px solid #BFDBFE",
                fontSize: "0.76rem",
                color: "#1E40AF",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span>🏢</span>
              <span>
                Search employee directly or filter by Operational Branch. Reassigning a Team Leader or Telecaller automatically links the lead to their operational branch.
              </span>
            </div>

            {/* Top Filter Bar: Department + Operational Branch */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {/* Department */}
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: 800, color: "#334155", marginBottom: 5 }}>
                  DEPARTMENT / ROLE
                </label>
                <select
                  className="select"
                  style={{ width: "100%", fontSize: "0.82rem", fontWeight: 700 }}
                  value={selectedPanel}
                  onChange={e => setSelectedPanel(e.target.value)}
                >
                  <option value="all">👥 All Staff / All Roles ({(officers.all || []).length})</option>
                  {Object.entries(PANEL_STAGES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Branch Filter */}
              <div>
                <label style={{ display: "block", fontSize: "0.76rem", fontWeight: 800, color: "#334155", marginBottom: 5 }}>
                  OPERATIONAL BRANCH
                </label>
                <select
                  className="select"
                  style={{ width: "100%", fontSize: "0.82rem", fontWeight: 700 }}
                  value={selectedBranchFilter}
                  onChange={e => setSelectedBranchFilter(e.target.value)}
                >
                  <option value="ALL">🌐 All Operational Branches (All Locations)</option>
                  {operationalBranches.map((b: any) => (
                    <option key={b.id || b.code} value={b.id}>
                      🏢 {b.name} [{b.code}]{b.city ? ` — ${b.city}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Direct Employee Search Bar */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <label style={{ fontSize: "0.76rem", fontWeight: 800, color: "#334155" }}>
                  DIRECT EMPLOYEE SEARCH
                </label>
                {searchQuery && (
                  <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                    Filtered {filteredOfficers.length} result(s)
                  </span>
                )}
              </div>
              <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                <input
                  type="text"
                  className="input"
                  style={{
                    width: "100%",
                    fontSize: "0.84rem",
                    paddingLeft: 34,
                    paddingRight: searchQuery ? 32 : 12,
                    fontWeight: 600,
                  }}
                  placeholder="🔍 Search employee by name, mobile, email, branch or role..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                <span
                  style={{
                    position: "absolute",
                    left: 10,
                    fontSize: "0.88rem",
                    color: "#94A3B8",
                    pointerEvents: "none",
                  }}
                >
                  🔍
                </span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    style={{
                      position: "absolute",
                      right: 8,
                      background: "transparent",
                      border: "none",
                      color: "#94A3B8",
                      cursor: "pointer",
                      fontSize: "0.9rem",
                      fontWeight: 800,
                      padding: "2px 6px",
                    }}
                    title="Clear Search"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Selected Officer Summary Banner */}
            {selectedOfficerObj && (
              <div
                style={{
                  background: "linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 100%)",
                  border: "1.5px solid #10B981",
                  borderRadius: 8,
                  padding: "10px 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#065F46", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span>✅ Selected Assignee:</span>
                    <span>{selectedOfficerObj.name}</span>
                    <span
                      style={{
                        background: "#D1FAE5",
                        color: "#047857",
                        padding: "1px 6px",
                        borderRadius: 4,
                        fontSize: "0.7rem",
                        fontWeight: 700,
                      }}
                    >
                      {selectedOfficerObj.role || "Officer"}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.74rem", color: "#047857", marginTop: 3 }}>
                    🏢 Branch: <strong>{selectedOfficerObj.branch_name || "—"} {selectedOfficerObj.branch_code ? `[${selectedOfficerObj.branch_code}]` : ""}</strong>
                    {selectedOfficerObj.phone ? ` • 📞 ${selectedOfficerObj.phone}` : ""}
                    {selectedOfficerObj.email ? ` • ✉️ ${selectedOfficerObj.email}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOfficerId("")}
                  style={{
                    background: "#FEE2E2",
                    color: "#DC2626",
                    border: "1px solid #FCA5A5",
                    padding: "4px 8px",
                    borderRadius: 5,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title="Unselect"
                >
                  Change ✕
                </button>
              </div>
            )}

            {/* Officers List / Grid */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: "0.76rem", fontWeight: 800, color: "#334155" }}>
                  AVAILABLE OFFICERS ({filteredOfficers.length}) <span style={{ color: "#DC2626" }}>*</span>
                </span>
                {officersLoading && (
                  <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Loading staff roster...</span>
                )}
              </div>

              <div
                style={{
                  maxHeight: 220,
                  overflowY: "auto",
                  border: "1px solid #E2E8F0",
                  borderRadius: 8,
                  padding: 6,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  background: "#F8FAFC",
                }}
              >
                {filteredOfficers.length === 0 ? (
                  <div style={{ padding: "20px 16px", textAlign: "center", color: "#64748B", fontSize: "0.8rem" }}>
                    🔍 No staff officers found matching criteria.
                    <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginTop: 4 }}>
                      Try selecting "All Staff / All Roles" or switching the branch filter.
                    </div>
                  </div>
                ) : (
                  filteredOfficers.map((off: any) => {
                    const isSelected = String(selectedOfficerId) === String(off.id);
                    const bDisplay = off.branch_name
                      ? `${off.branch_name}${off.branch_code ? ` [${off.branch_code}]` : ""}`
                      : "—";

                    return (
                      <div
                        key={off.id}
                        onClick={() => setSelectedOfficerId(String(off.id))}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: 6,
                          background: isSelected ? "#F0FDF4" : "#FFFFFF",
                          border: isSelected ? "2px solid #10B981" : "1px solid #E2E8F0",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                          boxShadow: isSelected ? "0 1px 4px rgba(16,185,129,0.15)" : "none",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {/* Avatar Circle */}
                          <div
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: "50%",
                              background: isSelected
                                ? "#10B981"
                                : "linear-gradient(135deg, #475569 0%, #1E293B 100%)",
                              color: "#FFFFFF",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "0.78rem",
                              fontWeight: 800,
                              flexShrink: 0,
                            }}
                          >
                            {(off.name || "U").charAt(0).toUpperCase()}
                          </div>

                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0F172A" }}>
                                {off.name}
                              </span>
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  background: "#EEF2FF",
                                  color: "#4338CA",
                                  padding: "1px 6px",
                                  borderRadius: 4,
                                  border: "1px solid #C7D2FE",
                                }}
                              >
                                {off.role || "STAFF"}
                              </span>
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 700,
                                  background: "#EFF6FF",
                                  color: "#1D4ED8",
                                  padding: "1px 6px",
                                  borderRadius: 4,
                                  border: "1px solid #BFDBFE",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 3,
                                }}
                              >
                                <span>🏢</span>
                                <span>{bDisplay}</span>
                              </span>
                            </div>

                            <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 2 }}>
                              {off.phone ? `📞 ${off.phone}` : ""}
                              {off.phone && off.email ? " • " : ""}
                              {off.email ? `✉️ ${off.email}` : ""}
                            </div>
                          </div>
                        </div>

                        <div style={{ flexShrink: 0, marginLeft: 8 }}>
                          {isSelected ? (
                            <span
                              style={{
                                fontSize: "0.72rem",
                                fontWeight: 800,
                                color: "#059669",
                                background: "#D1FAE5",
                                padding: "3px 8px",
                                borderRadius: 4,
                                border: "1px solid #6EE7B7",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              ✓ Selected
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedOfficerId(String(off.id));
                              }}
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                color: "#3B82F6",
                                background: "#EFF6FF",
                                border: "1px solid #BFDBFE",
                                padding: "3px 8px",
                                borderRadius: 4,
                                cursor: "pointer",
                              }}
                            >
                              Select
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Reason */}
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 800, color: "#334155", marginBottom: 6 }}>
                REASSIGNMENT JUSTIFICATION
              </label>
              <textarea
                className="input"
                style={{ width: "100%", minHeight: 60, fontSize: "0.82rem" }}
                placeholder="e.g. Workload rebalancing, branch change, or officer shift hand-over."
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Messages */}
        {errorMsg && (
          <div
            style={{
              background: "#FEF2F2",
              border: "1px solid #EF4444",
              color: "#B91C1C",
              padding: "10px 14px",
              borderRadius: 8,
              fontSize: "0.82rem",
              fontWeight: 700,
            }}
          >
            ❌ {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            style={{
              background: "#ECFDF5",
              border: "1px solid #10B981",
              color: "#047857",
              padding: "10px 14px",
              borderRadius: 8,
              fontSize: "0.82rem",
              fontWeight: 800,
            }}
          >
            ✅ {successMsg}
          </div>
        )}

        {/* Footer Buttons */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 10,
            paddingTop: 12,
            borderTop: "1px solid #E2E8F0",
          }}
        >
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={submitting}
            style={{ fontSize: "0.82rem" }}
          >
            Cancel
          </button>

          <button
            type="button"
            className="btn"
            disabled={submitting}
            onClick={handleExecuteAction}
            style={{
              background:
                activeTab === "reject"
                  ? "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)"
                  : activeTab === "restore"
                    ? "linear-gradient(135deg, #10B981 0%, #059669 100%)"
                    : "linear-gradient(135deg, #042f2e 0%, #042f2e 100%)",
              color: "#FFFFFF",
              fontWeight: 800,
              fontSize: "0.84rem",
              padding: "9px 20px",
              borderRadius: 7,
              border: "none",
              cursor: submitting ? "not-allowed" : "pointer",
              boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            {submitting ? (
              <>
                <div
                  className="spinner"
                  style={{ width: 16, height: 16, border: "2px solid #FFF", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.6s linear infinite" }}
                />
                <span>Executing Action…</span>
              </>
            ) : activeTab === "reject" ? (
              <>
                <span>🚫</span>
                <span>Confirm & Reject Lead</span>
              </>
            ) : activeTab === "restore" ? (
              <>
                <span>♻️</span>
                <span>Confirm Un-Reject & Restore</span>
              </>
            ) : activeTab === "reassign" ? (
              <>
                <span>👤</span>
                <span>Confirm Reassignment</span>
              </>
            ) : (
              <>
                <span>⚡</span>
                <span>Confirm Panel Routing</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default AdminLeadControlModal;
