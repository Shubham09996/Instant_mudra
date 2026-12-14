import React from "react";
import { fmt } from "../../utils/formatters";

export interface ReloanCycleItem {
  cycle: string;
  reloan_number?: string;
  requested_amount?: number;
  approved_amount?: number;
  tenure_days?: number;
  interest_rate?: number;
  status: string;
  applied_on?: string;
  is_current?: boolean;
}

export interface OfficerCustodyData {
  tl?: string;
  rm?: string;
  credit?: string;
  sanction?: string;
  fcu?: string;
  accounts?: string;
  collection?: string;
  tl_id?: number | string | null;
  rm_id?: number | string | null;
  credit_id?: number | string | null;
  sanction_id?: number | string | null;
  fcu_id?: number | string | null;
  accounts_id?: number | string | null;
  collection_id?: number | string | null;
}

export interface CurrentActiveDesk {
  department: string;
  department_label: string;
  officer_name: string;
  officer_id?: number | string | null;
  status?: string;
  stage?: string;
  stage_description?: string;
  rejection_reason?: string | null;
}

export interface OfficerCustodyAndReloanPanelProps {
  officers?: OfficerCustodyData;
  currentActiveDesk?: CurrentActiveDesk | null;
  leadStatus?: string;
  leadStage?: string;
  rejectionReason?: string | null;
  tlName?: string;
  tlBranchName?: string;
  tlBranchCode?: string;
  branchName?: string;
  branchCode?: string;
  rmName?: string;
  creditOfficerName?: string;
  sanctionOfficerName?: string;
  fcuOfficerName?: string;
  accountsOfficerName?: string;
  collectionOfficerName?: string;
  isReloan?: boolean | number;
  reloanCycle?: string;
  reloanCycles?: ReloanCycleItem[];
  leadId?: string | number;
  onReassignTL?: () => void;
  onReassignRM?: () => void;
  onReassignCredit?: () => void;
  onReassignSanction?: () => void;
  onReassignFCU?: () => void;
  onReassignAccounts?: () => void;
  onReassignCollection?: () => void;
  onOpenAdminControl?: (mode: "route" | "restore" | "reject" | "reassign", defaultPanel?: string) => void;
}

export const OfficerCustodyAndReloanPanel: React.FC<OfficerCustodyAndReloanPanelProps> = ({
  officers,
  currentActiveDesk,
  leadStatus,
  leadStage,
  rejectionReason,
  tlName,
  tlBranchName,
  tlBranchCode,
  branchName,
  branchCode,
  rmName,
  creditOfficerName,
  sanctionOfficerName,
  fcuOfficerName,
  accountsOfficerName,
  collectionOfficerName,
  isReloan,
  reloanCycle,
  reloanCycles = [],
  onReassignTL,
  onReassignRM,
  onReassignCredit,
  onReassignSanction,
  onReassignFCU,
  onReassignAccounts,
  onReassignCollection,
  onOpenAdminControl,
}) => {
  // Resolve authentic officers (no hardcoded fake fallbacks or cross-role leakage)
  const cleanOfficerName = (primary?: string | null, secondary?: string | null) => {
    const pick = (v?: string | null) => {
      const s = String(v || "").trim();
      if (!s || s === "null" || s === "undefined" || s === "—" || /^\d+$/.test(s)) return null;
      const lower = s.toLowerCase();
      if ([
        "unassigned", "telecalling desk", "telecaller support", "telecaller team",
        "credit underwriting desk", "sanction desk", "accounts desk", "standard queue",
        "pending disbursal", "pending sanction"
      ].includes(lower)) return null;
      return s;
    };
    return pick(primary) || pick(secondary) || "Unassigned";
  };

  const tl = cleanOfficerName(officers?.tl, tlName);
  const rm = cleanOfficerName(officers?.rm, rmName);
  const credit = cleanOfficerName(officers?.credit, creditOfficerName);
  const sanction = cleanOfficerName(officers?.sanction, sanctionOfficerName);
  const fcu = cleanOfficerName(officers?.fcu, fcuOfficerName);
  const accounts = cleanOfficerName(officers?.accounts, accountsOfficerName);
  const collection = cleanOfficerName(officers?.collection, collectionOfficerName);

  const tlBranchDisplay = tlBranchName
    ? `${tlBranchName}${tlBranchCode ? ` [${tlBranchCode}]` : ""}`
    : (branchName ? `${branchName}${branchCode ? ` [${branchCode}]` : ""}` : "");

  const isTlAssigned = Boolean(tl && tl !== "Unassigned" && tl !== "null" && tl !== "—" && !tl.toLowerCase().includes("unassigned"));
  const isRmAssigned = Boolean(rm && rm !== "Unassigned" && rm !== "null" && rm !== "—" && !rm.toLowerCase().includes("unassigned"));
  const isCreditAssigned = Boolean(credit && credit !== "Unassigned" && credit !== "null" && credit !== "—" && !credit.toLowerCase().includes("unassigned"));
  const isSanctionAssigned = Boolean(sanction && !sanction.toLowerCase().includes("unassigned") && !sanction.toLowerCase().includes("pending") && sanction !== "—");
  const isFcuAssigned = Boolean(fcu && !fcu.toLowerCase().includes("unassigned") && !fcu.toLowerCase().includes("pending") && fcu !== "—");
  const isAccountsAssigned = Boolean(accounts && !accounts.toLowerCase().includes("pending") && !accounts.toLowerCase().includes("unassigned") && accounts !== "—");
  const isCollectionActive = Boolean(
    collection &&
    collection !== "—" &&
    collection !== "null" &&
    collection !== "Standard Queue" &&
    collection !== "Unassigned" &&
    !collection.toLowerCase().includes("queue") &&
    !collection.toLowerCase().includes("unassigned")
  );

  const hasReloans = Boolean(isReloan || (reloanCycles && reloanCycles.length > 0));

  // Determine Live Active Custodian & Pipeline Position
  const stUpper = String(leadStatus || currentActiveDesk?.status || "").toUpperCase();
  const stgUpper = String(leadStage || currentActiveDesk?.stage || "").toUpperCase();
  const isRejected = stUpper.includes("REJECT") || stgUpper.includes("REJECT") || currentActiveDesk?.department === "REJECTED";
  const isClosed = stUpper.includes("CLOSED") || currentActiveDesk?.department === "CLOSED";

  let resolvedActiveDept = currentActiveDesk?.department;
  if (!resolvedActiveDept) {
    if (isRejected) resolvedActiveDept = "REJECTED";
    else if (isClosed) resolvedActiveDept = "CLOSED";
    else if (stUpper.includes("DISBURSED") || stUpper.includes("ACTIVE")) resolvedActiveDept = "DISBURSED";
    else if (stUpper.includes("ACCOUNT") || stgUpper.includes("ACCOUNT") || stUpper.includes("DISBURSAL_PENDING")) resolvedActiveDept = "ACCOUNTS";
    else if (stUpper.includes("SANCTION") || stgUpper.includes("SANCTION") || stUpper.includes("AGREEMENT")) resolvedActiveDept = "SANCTION";
    else if (stUpper.includes("CREDIT") || stgUpper.includes("CREDIT") || stUpper.includes("TELECALLER_COMPLETED") || stUpper.includes("DOCUMENTS_VERIFIED")) resolvedActiveDept = "CREDIT";
    else if (stgUpper.includes("RING") || stgUpper.includes("TELECALLER") || stgUpper.includes("CALLING") || stgUpper.includes("DOC") || stUpper.includes("PENDING")) resolvedActiveDept = "RM";
    else resolvedActiveDept = "TEAM_LEADER";
  }

  let activeDeptLabel = currentActiveDesk?.department_label;
  let activeOfficerDisplay = currentActiveDesk?.officer_name;
  let stageDesc = currentActiveDesk?.stage_description;

  if (!activeDeptLabel) {
    if (resolvedActiveDept === "TEAM_LEADER") {
      activeDeptLabel = "Team Leader Desk";
      activeOfficerDisplay = tl;
      stageDesc = "Initial Lead Allocation & RM Assignment";
    } else if (resolvedActiveDept === "RM") {
      activeDeptLabel = "RM / Telecaller Desk";
      activeOfficerDisplay = rm;
      stageDesc = "Customer Onboarding & Pre-Screening Calling";
    } else if (resolvedActiveDept === "CREDIT") {
      activeDeptLabel = "Credit Underwriting Desk";
      activeOfficerDisplay = credit;
      stageDesc = "CAM Assessment & Financial Eligibility Check";
    } else if (resolvedActiveDept === "SANCTION") {
      activeDeptLabel = "Sanction Authority Desk";
      activeOfficerDisplay = sanction;
      stageDesc = "Loan Terms, Interest Rate & Sanction Approval";
    } else if (resolvedActiveDept === "ACCOUNTS") {
      activeDeptLabel = "Accounts & Disbursal Desk";
      activeOfficerDisplay = accounts;
      stageDesc = "Bank Account Verification & Disbursal Release";
    } else if (resolvedActiveDept === "DISBURSED") {
      activeDeptLabel = "Portfolio Management & Collection Desk";
      activeOfficerDisplay = collection;
      stageDesc = "Active Loan Repayment Tracking";
    } else if (resolvedActiveDept === "REJECTED") {
      activeDeptLabel = "Rejected Case Desk";
      activeOfficerDisplay = "Case Terminated";
      stageDesc = rejectionReason || "Lead disqualified during underwriting checks";
    } else if (resolvedActiveDept === "CLOSED") {
      activeDeptLabel = "Settled & Closed Desk";
      activeOfficerDisplay = "Loan Closed";
      stageDesc = "All principal and interest received in full";
    } else {
      activeDeptLabel = "Processing Desk";
      activeOfficerDisplay = "In Process";
      stageDesc = "Active Case Lifecycle";
    }
  }

  if (!activeOfficerDisplay || activeOfficerDisplay === "—" || activeOfficerDisplay === "null") {
    activeOfficerDisplay = "Unassigned / Pending Action";
  }

  const getDeptCardState = (deptKey: "TEAM_LEADER" | "RM" | "CREDIT" | "SANCTION" | "FCU" | "ACCOUNTS" | "COLLECTION", isAssigned: boolean) => {
    const pipelineOrder: Record<string, number> = {
      TEAM_LEADER: 1,
      RM: 2,
      CREDIT: 3,
      SANCTION: 4,
      ACCOUNTS: 5,
      DISBURSED: 6,
      CLOSED: 7
    };

    if (isRejected) {
      const isRejectionDept = resolvedActiveDept === deptKey;
      if (isRejectionDept) {
        return {
          isCurrent: true,
          statusBadge: "❌ REJECTED HERE",
          badgeBg: "#FEE2E2",
          badgeColor: "#991B1B",
          cardBorder: "2px solid #EF4444",
          cardBg: "linear-gradient(180deg, #FEF2F2 0%, #FEE2E2 100%)",
          cardGlow: "0 0 0 2px rgba(239, 68, 68, 0.25)"
        };
      }
      return {
        isCurrent: false,
        statusBadge: isAssigned ? "Archived" : "Unassigned",
        badgeBg: "#F1F5F9",
        badgeColor: "#64748B",
        cardBorder: "1px solid #E2E8F0",
        cardBg: "#F8FAFC",
        cardGlow: "none"
      };
    }

    if (deptKey === "FCU") {
      return {
        isCurrent: false,
        statusBadge: isAssigned ? "Field Verified" : "Field Waived",
        badgeBg: isAssigned ? "#DBEAFE" : "#F1F5F9",
        badgeColor: isAssigned ? "#1E40AF" : "#64748B",
        cardBorder: isAssigned ? "1px solid #BFDBFE" : "1px dashed #CBD5E1",
        cardBg: isAssigned ? "linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)" : "#F8FAFC",
        cardGlow: "none"
      };
    }

    if (deptKey === "COLLECTION") {
      const isDisbursed = resolvedActiveDept === "DISBURSED" || stUpper.includes("DISBURSED");
      if (isDisbursed) {
        return {
          isCurrent: true,
          statusBadge: "🟢 ACTIVE TRACKING",
          badgeBg: "#FFE4E6",
          badgeColor: "#9F1239",
          cardBorder: "2px solid #E11D48",
          cardBg: "linear-gradient(180deg, #FFF1F2 0%, #FFE4E6 100%)",
          cardGlow: "0 0 0 3px rgba(225, 29, 72, 0.25)"
        };
      }
      return {
        isCurrent: false,
        statusBadge: isAssigned ? "Queue Assigned" : "Post-Disbursal Queue",
        badgeBg: "#F1F5F9",
        badgeColor: "#64748B",
        cardBorder: "1px dashed #CBD5E1",
        cardBg: "#F8FAFC",
        cardGlow: "none"
      };
    }

    const currentIdx = pipelineOrder[resolvedActiveDept] || 1;
    const cardIdx = pipelineOrder[deptKey] || 1;

    if (cardIdx === currentIdx) {
      return {
        isCurrent: true,
        statusBadge: "🟢 LIVE CUSTODY (ACTIVE NOW)",
        badgeBg: "#DBEAFE",
        badgeColor: "#1D4ED8",
        cardBorder: "2px solid #2563EB",
        cardBg: "linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)",
        cardGlow: "0 0 0 3px rgba(37, 99, 235, 0.25)"
      };
    } else if (cardIdx < currentIdx) {
      return {
        isCurrent: false,
        statusBadge: "✅ COMPLETED",
        badgeBg: "#DCFCE7",
        badgeColor: "#166534",
        cardBorder: "1px solid #86EFAC",
        cardBg: "linear-gradient(180deg, #F0FDF4 0%, #DCFCE7 100%)",
        cardGlow: "none"
      };
    } else {
      return {
        isCurrent: false,
        statusBadge: "⏳ PENDING PIPELINE",
        badgeBg: "#F1F5F9",
        badgeColor: "#64748B",
        cardBorder: "1px dashed #CBD5E1",
        cardBg: "#F8FAFC",
        cardGlow: "none"
      };
    }
  };

  const tlState = getDeptCardState("TEAM_LEADER", isTlAssigned);
  const rmState = getDeptCardState("RM", isRmAssigned);
  const creditState = getDeptCardState("CREDIT", isCreditAssigned);
  const sanctionState = getDeptCardState("SANCTION", isSanctionAssigned);
  const accountsState = getDeptCardState("ACCOUNTS", isAccountsAssigned);
  const collectionState = getDeptCardState("COLLECTION", isCollectionActive);

  // Cycle gradient palettes
  const getCycleBadgeStyle = (cycleName: string) => {
    const upper = String(cycleName || "").toUpperCase();
    if (upper.includes("R0") || upper.includes("FRESH")) {
      return {
        background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
        color: "#FFFFFF",
        border: "1px solid #065F46",
      };
    }
    if (upper.includes("R1")) {
      return {
        background: "linear-gradient(135deg, #7C3AED 0%, #042f2e 100%)",
        color: "#FFFFFF",
        border: "1px solid #6D28D9",
      };
    }
    if (upper.includes("R2")) {
      return {
        background: "linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)",
        color: "#FFFFFF",
        border: "1px solid #1D4ED8",
      };
    }
    if (upper.includes("R3")) {
      return {
        background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
        color: "#FFFFFF",
        border: "1px solid #065F46",
      };
    }
    return {
      background: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
      color: "#FFFFFF",
      border: "1px solid #92400E",
    };
  };

  const getStatusBadgeStyle = (status: string) => {
    const s = String(status || "").toUpperCase();
    if (s.includes("DISBURSED") || s.includes("ACTIVE") || s.includes("COMPLETED") || s.includes("CLOSED")) {
      return { bg: "#ECFDF5", text: "#065F46", border: "#A7F3D0" };
    }
    if (s.includes("SANCTION") || s.includes("APPROV")) {
      return { bg: "#F5F3FF", text: "#6D28D9", border: "#99f6e4" };
    }
    if (s.includes("REJECT")) {
      return { bg: "#FEF2F2", text: "#991B1B", border: "#FECACA" };
    }
    return { bg: "#FFFBEB", text: "#92400E", border: "#FDE68A" };
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "14px 18px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
      {/* ========================================================================= */}
      {/* SECTION 1: 5-OFFICER CUSTODY DESK (RM, CREDIT, FCU, ACCOUNTS, COLLECTION) */}
      {/* ========================================================================= */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 10,
          border: "1px solid #E2E8F0",
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
          padding: "12px 14px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: "1.1rem" }}>🏢</span>
            <div>
              <h4 style={{ margin: 0, fontSize: "0.85rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Officer Custody Desk (6 Departments)
              </h4>
              <p style={{ margin: 0, fontSize: "0.7rem", color: "#64748B" }}>
                Live active case handlers: Team Leader (First Custody) ➔ RM Calling ➔ Credit Underwriting ➔ Sanction Team ➔ Disbursal ➔ Recovery
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span
              style={{
                fontSize: "0.68rem",
                fontWeight: 700,
                background: "#F1F5F9",
                color: "#475569",
                padding: "3px 8px",
                borderRadius: 4,
                border: "1px solid #CBD5E1",
              }}
            >
              Audited Desk Roster
            </span>
            {onOpenAdminControl && (
              <button
                type="button"
                onClick={() => onOpenAdminControl("reassign", "team_leader")}
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 800,
                  background: "linear-gradient(135deg, #7C3AED 0%, #0d9488 100%)",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 5,
                  padding: "4px 9px",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
                }}
                title="Super Admin: Reassign Any Department Desk"
              >
                <span>⚡</span>
                <span>Reassign Desk</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Active Custodian Banner */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            borderRadius: 8,
            marginBottom: 12,
            background: isRejected
              ? "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)"
              : isClosed
              ? "linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)"
              : "linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)",
            border: isRejected ? "1px solid #FCA5A5" : isClosed ? "1px solid #86EFAC" : "1px solid #93C5FD",
            boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: "50%",
                background: isRejected ? "#EF4444" : isClosed ? "#10B981" : "#2563EB",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.05rem",
                fontWeight: 900,
                boxShadow: "0 2px 5px rgba(0,0,0,0.15)",
                flexShrink: 0,
              }}
            >
              {isRejected ? "✕" : isClosed ? "✓" : "⚡"}
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: isRejected ? "#991B1B" : isClosed ? "#166534" : "#1E40AF",
                  }}
                >
                  {isRejected ? "CURRENT STATUS: REJECTED CASE" : isClosed ? "CURRENT STATUS: LOAN CLOSED & SETTLED" : "CURRENT ACTIVE CUSTODIAN (LIVE DESK)"}
                </span>
                <span
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: 12,
                    background: isRejected ? "#FEE2E2" : isClosed ? "#DCFCE7" : "#2563EB",
                    color: isRejected ? "#991B1B" : isClosed ? "#166534" : "#FFFFFF",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: isRejected ? "#EF4444" : isClosed ? "#10B981" : "#A7F3D0", display: "inline-block" }}></span>
                  {isRejected ? "REJECTED" : isClosed ? "CLOSED" : "ACTIVE NOW"}
                </span>
              </div>
              <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                {activeDeptLabel} ➔ <span style={{ color: isRejected ? "#B91C1C" : isClosed ? "#15803D" : "#1D4ED8" }}>{activeOfficerDisplay}</span>
              </div>
              <div style={{ fontSize: "0.7rem", color: "#475569", marginTop: 2 }}>
                {stageDesc}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, alignSelf: "center" }}>
            <span
              style={{
                fontSize: "0.68rem",
                fontWeight: 700,
                color: "#64748B",
                background: "#FFFFFF",
                padding: "3px 8px",
                borderRadius: 4,
                border: "1px solid #CBD5E1",
              }}
            >
              Audited Case Workflow
            </span>
          </div>
        </div>

        {/* 7 Department Officer Cards Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 10,
          }}
        >
          {/* 1. TEAM LEADER (TL) */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: tlState.cardBg,
              border: tlState.cardBorder,
              boxShadow: tlState.cardGlow,
              display: "flex",
              flexDirection: "column",
              gap: 4,
              position: "relative",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>👔</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#1D4ED8", textTransform: "uppercase" }}>
                  Team Leader (TL)
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: tlState.badgeBg,
                  color: tlState.badgeColor,
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {tlState.statusBadge}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div>
                <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isTlAssigned ? "#1E293B" : "#94A3B8" }}>
                  {tl}
                </div>
                {tlBranchDisplay && (
                  <div
                    style={{
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      color: "#1D4ED8",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      background: "#EFF6FF",
                      padding: "1px 6px",
                      borderRadius: 4,
                      border: "1px solid #BFDBFE",
                      marginTop: 2,
                    }}
                  >
                    <span>🏢</span>
                    <span>{tlBranchDisplay}</span>
                  </div>
                )}
              </div>
              {(onReassignTL || onOpenAdminControl) && (
                <button
                  type="button"
                  onClick={() => onReassignTL ? onReassignTL() : onOpenAdminControl?.("reassign", "team_leader")}
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    background: "#FFFFFF",
                    color: "#2563EB",
                    border: "1px solid #93C5FD",
                    borderRadius: 4,
                    padding: "2px 7px",
                    cursor: "pointer",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                  }}
                  title="Reassign Team Leader & Branch Custody"
                >
                  Change
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              Lead Custody • Telecaller Allocation
            </div>
          </div>

          {/* 2. RM / Telecaller */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: rmState.cardBg,
              border: rmState.cardBorder,
              boxShadow: rmState.cardGlow,
              display: "flex",
              flexDirection: "column",
              gap: 4,
              position: "relative",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>🎧</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#6D28D9", textTransform: "uppercase" }}>
                  RM / Telecaller
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: rmState.badgeBg,
                  color: rmState.badgeColor,
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {rmState.statusBadge}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isRmAssigned ? "#1E1B4B" : "#94A3B8" }}>
                {rm}
              </div>
              {(onReassignRM || onOpenAdminControl) && (
                <button
                  type="button"
                  onClick={() => onReassignRM ? onReassignRM() : onOpenAdminControl?.("reassign", "telecaller")}
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    background: "#FFFFFF",
                    color: "#7C3AED",
                    border: "1px solid #C4B5FD",
                    borderRadius: 4,
                    padding: "1px 6px",
                    cursor: "pointer",
                  }}
                  title="Reassign Telecaller RM"
                >
                  Change
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              Calling Team • Customer Onboarding
            </div>
          </div>

          {/* 3. Credit Underwriting */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: creditState.cardBg,
              border: creditState.cardBorder,
              boxShadow: creditState.cardGlow,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>⚖️</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#15803D", textTransform: "uppercase" }}>
                  Credit Underwriting
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: creditState.badgeBg,
                  color: creditState.badgeColor,
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {creditState.statusBadge}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isCreditAssigned ? "#064E3B" : "#94A3B8" }}>
                {credit}
              </div>
              {(onReassignCredit || onOpenAdminControl) && (
                <button
                  type="button"
                  onClick={() => onReassignCredit ? onReassignCredit() : onOpenAdminControl?.("reassign", "credit")}
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    background: "#FFFFFF",
                    color: "#15803D",
                    border: "1px solid #BBF7D0",
                    borderRadius: 4,
                    padding: "1px 6px",
                    cursor: "pointer",
                  }}
                  title="Reassign Credit Underwriter"
                >
                  Change
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              Credit Manager • CAM &amp; Credit Assessment
            </div>
          </div>

          {/* 4. Sanction Team / Sanction Desk */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: sanctionState.cardBg,
              border: sanctionState.cardBorder,
              boxShadow: sanctionState.cardGlow,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>🏛️</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#A21CAF", textTransform: "uppercase" }}>
                  Sanction Team
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: sanctionState.badgeBg,
                  color: sanctionState.badgeColor,
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {sanctionState.statusBadge}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isSanctionAssigned ? "#701A75" : "#94A3B8" }}>
                {sanction}
              </div>
              {(onReassignSanction || onOpenAdminControl) && (
                <button
                  type="button"
                  onClick={() => onReassignSanction ? onReassignSanction() : onOpenAdminControl?.("reassign", "sanction")}
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    background: "#FFFFFF",
                    color: "#A21CAF",
                    border: "1px solid #F0ABFC",
                    borderRadius: 4,
                    padding: "1px 6px",
                    cursor: "pointer",
                  }}
                  title="Reassign Sanction Officer"
                >
                  Change
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              Sanction Authority • Terms &amp; Approval
            </div>
          </div>

          {/* 5. Accounts & Disbursal */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: accountsState.cardBg,
              border: accountsState.cardBorder,
              boxShadow: accountsState.cardGlow,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>🏦</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#B45309", textTransform: "uppercase" }}>
                  Accounts & Disbursal
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: accountsState.badgeBg,
                  color: accountsState.badgeColor,
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {accountsState.statusBadge}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isAccountsAssigned ? "#78350F" : "#94A3B8" }}>
                {accounts}
              </div>
              {(onReassignAccounts || onOpenAdminControl) && (
                <button
                  type="button"
                  onClick={() => onReassignAccounts ? onReassignAccounts() : onOpenAdminControl?.("reassign", "accountant")}
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    background: "#FFFFFF",
                    color: "#B45309",
                    border: "1px solid #FCD34D",
                    borderRadius: 4,
                    padding: "1px 6px",
                    cursor: "pointer",
                  }}
                  title="Reassign Accounts Officer"
                >
                  Change
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              {isAccountsAssigned ? "Accounts Officer • Banking & Treasury" : "Treasury Desk • Pending Disbursal"}
            </div>
          </div>

          {/* 7. Collection Desk */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: collectionState.cardBg,
              border: collectionState.cardBorder,
              boxShadow: collectionState.cardGlow,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>📞</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#BE123C", textTransform: "uppercase" }}>
                  Collection & Recovery
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: collectionState.badgeBg,
                  color: collectionState.badgeColor,
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {collectionState.statusBadge}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isCollectionActive ? "#881337" : "#94A3B8" }}>
                {collection}
              </div>
              {(onReassignCollection || onOpenAdminControl) && (
                <button
                  type="button"
                  onClick={() => onReassignCollection ? onReassignCollection() : onOpenAdminControl?.("reassign", "collection")}
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    background: "#FFFFFF",
                    color: "#BE123C",
                    border: "1px solid #FECDD3",
                    borderRadius: 4,
                    padding: "1px 6px",
                    cursor: "pointer",
                  }}
                  title="Reassign Collection Officer"
                >
                  Change
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              {isCollectionActive ? "Collection Officer • Due & Recovery Track" : "General Portfolio • Standard Recovery Desk"}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 2: RELOAN MULTI-CYCLE HISTORY (R1, R2, R3...) OR FRESH LOAN (R0) */}
      {/* ========================================================================= */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 10,
          border: "1px solid #E2E8F0",
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
          padding: "12px 14px",
        }}
      >
        {hasReloans && reloanCycles.length > 0 ? (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "1.1rem" }}>⚡</span>
                <div>
                  <h4 style={{ margin: 0, fontSize: "0.85rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Reloan Multi-Cycle History ({reloanCycles.length} Cycles Recorded)
                  </h4>
                  <p style={{ margin: 0, fontSize: "0.7rem", color: "#64748B" }}>
                    Repeat borrower lifecycle tracking across consecutive disbursement cycles
                  </p>
                </div>
              </div>

              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  background: "#f0fdfa",
                  color: "#6D28D9",
                  border: "1px solid #99f6e4",
                  padding: "3px 10px",
                  borderRadius: 6,
                }}
              >
                Repeat Borrower • Current: {reloanCycle || `R${reloanCycles.length}`}
              </span>
            </div>

            {/* Reloan Cycle Cards Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: 12,
              }}
            >
              {reloanCycles.map((cycle, idx) => {
                const bStyle = getCycleBadgeStyle(cycle.cycle);
                const stStyle = getStatusBadgeStyle(cycle.status);

                return (
                  <div
                    key={`${cycle.cycle}-${idx}`}
                    style={{
                      background: cycle.is_current ? "linear-gradient(180deg, #f0fdfa 0%, #FFFFFF 100%)" : "#FFFFFF",
                      border: cycle.is_current ? "2px solid #8B5CF6" : "1px solid #E2E8F0",
                      borderRadius: 8,
                      padding: "10px 12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      position: "relative",
                      boxShadow: cycle.is_current ? "0 4px 12px -2px rgba(139, 92, 246, 0.15)" : undefined,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span
                        style={{
                          ...bStyle,
                          fontWeight: 900,
                          fontSize: "0.75rem",
                          padding: "2px 8px",
                          borderRadius: 5,
                          boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
                        }}
                      >
                        ⚡ {cycle.cycle === "R0" ? "R0 (Fresh Loan)" : cycle.cycle}
                      </span>

                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        {cycle.is_current && (
                          <span
                            style={{
                              fontSize: "0.62rem",
                              fontWeight: 800,
                              background: "#10B981",
                              color: "#FFFFFF",
                              padding: "1px 6px",
                              borderRadius: 4,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#FFFFFF", display: "inline-block" }} />
                            Current Active
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: "0.62rem",
                            fontWeight: 800,
                            background: stStyle.bg,
                            color: stStyle.text,
                            border: `1px solid ${stStyle.border}`,
                            padding: "1px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {cycle.status}
                        </span>
                      </div>
                    </div>

                    {/* Financial Terms */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, paddingTop: 4, borderTop: "1px solid #F1F5F9" }}>
                      <div>
                        <div style={{ fontSize: "0.65rem", color: "#64748B" }}>
                          {cycle.status === "CLOSED" || String(cycle.status || "").toUpperCase().includes("DISBURS") ? "Disbursed / Principal" : "Sanction / Approved"}
                        </div>
                        <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A" }}>
                          {fmt(cycle.approved_amount || cycle.requested_amount || 0)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.65rem", color: "#64748B" }}>Tenure & Interest</div>
                        <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#334155" }}>
                          {cycle.tenure_days || 30} Days @ {cycle.interest_rate || 1.0}%/day
                        </div>
                      </div>
                    </div>

                    {/* Reference & Applied Date */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.68rem", color: "#64748B", paddingTop: 4, borderTop: "1px dashed #E2E8F0" }}>
                      <span>Ref: <code style={{ color: "#7C3AED", fontWeight: 700 }}>{cycle.reloan_number || `CYCLE-${cycle.cycle}`}</code></span>
                      <span>Applied: <strong>{cycle.applied_on || "—"}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* First-time applicant clean R0 card */
          <div
            style={{
              padding: "12px 14px",
              background: "linear-gradient(135deg, #F0FDF4 0%, #ECFDF5 50%, #F5F3FF 100%)",
              borderRadius: 8,
              border: "1px solid #BBF7D0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 8,
                  background: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  fontWeight: 900,
                  boxShadow: "0 2px 4px rgba(16, 185, 129, 0.2)",
                  flexShrink: 0,
                }}
              >
                🌱
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      background: "#059669",
                      color: "#FFFFFF",
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      padding: "2px 7px",
                      borderRadius: 4,
                    }}
                  >
                    Fresh Loan (Cycle R0 / Initial Application)
                  </span>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#065F46" }}>
                    First-Time Borrower
                  </span>
                </div>
                <p style={{ margin: "4px 0 0 0", fontSize: "0.74rem", color: "#166534", maxWidth: 780, lineHeight: 1.4 }}>
                  This borrower is on their first loan cycle. When repeat loans are applied after repayment, subsequent cycles (R1, R2, R3...) will automatically appear here with complete loan terms, disbursement details, and approval track.
                </p>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  background: "#FFFFFF",
                  color: "#6D28D9",
                  border: "1px solid #99f6e4",
                  padding: "4px 10px",
                  borderRadius: 6,
                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                }}
              >
                Next Cycle: <strong>R1</strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OfficerCustodyAndReloanPanel;

