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
  rm?: string;
  credit?: string;
  fcu?: string;
  accounts?: string;
  collection?: string;
  rm_id?: number | string | null;
  credit_id?: number | string | null;
  fcu_id?: number | string | null;
  accounts_id?: number | string | null;
  collection_id?: number | string | null;
}

export interface OfficerCustodyAndReloanPanelProps {
  officers?: OfficerCustodyData;
  rmName?: string;
  creditOfficerName?: string;
  fcuOfficerName?: string;
  accountsOfficerName?: string;
  collectionOfficerName?: string;
  isReloan?: boolean | number;
  reloanCycle?: string;
  reloanCycles?: ReloanCycleItem[];
  leadId?: string | number;
  onReassignRM?: () => void;
  onOpenAdminControl?: (mode: "route" | "restore" | "reject" | "reassign") => void;
}

export const OfficerCustodyAndReloanPanel: React.FC<OfficerCustodyAndReloanPanelProps> = ({
  officers,
  rmName,
  creditOfficerName,
  fcuOfficerName,
  accountsOfficerName,
  collectionOfficerName,
  isReloan,
  reloanCycle,
  reloanCycles = [],
  onReassignRM,
  onOpenAdminControl,
}) => {
  // Prioritize role-isolated canonical `officers.*` resolution over fallback props
  const cleanOfficerName = (primary?: string, fallback?: string, defaultVal = "Unassigned") => {
    const isValid = (v?: string) => {
      if (!v) return false;
      const s = String(v).trim();
      const low = s.toLowerCase();
      if (!s || /^\d+$/.test(s)) return false;
      return ![
        "unassigned",
        "null",
        "undefined",
        "—",
        "-",
        "telecaller support",
        "credit underwriting desk",
        "credit officer",
        "pending trigger / unassigned",
        "pending disbursal",
        "standard queue",
      ].includes(low);
    };
    if (isValid(primary)) return String(primary).trim();
    if (isValid(fallback)) return String(fallback).trim();
    return defaultVal;
  };
  const rm = cleanOfficerName(officers?.rm, rmName, "Unassigned");
  const credit = cleanOfficerName(officers?.credit, creditOfficerName, "Unassigned");
  const fcu = cleanOfficerName(officers?.fcu, fcuOfficerName, "Pending Trigger / Unassigned");
  const accounts = cleanOfficerName(officers?.accounts, accountsOfficerName, "Pending Disbursal");
  const collection = cleanOfficerName(officers?.collection, collectionOfficerName, "Standard Queue");

  const isRmAssigned = Boolean(rm && rm !== "Unassigned" && rm !== "null" && rm !== "—" && !rm.toLowerCase().includes("unassigned"));
  const isCreditAssigned = Boolean(credit && credit !== "Unassigned" && credit !== "null" && credit !== "—" && !credit.toLowerCase().includes("unassigned"));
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

  // Cycle gradient palettes
  const getCycleBadgeStyle = (cycleName: string) => {
    const upper = String(cycleName || "").toUpperCase();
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
    if (s.includes("DISBURSED") || s.includes("ACTIVE") || s.includes("COMPLETED")) {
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
                Officer Custody Desk (5 Departments)
              </h4>
              <p style={{ margin: 0, fontSize: "0.7rem", color: "#64748B" }}>
                Live active case handlers across Relationship Calling, Underwriting, FCU, Disbursal & Recovery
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
                onClick={() => onOpenAdminControl("reassign")}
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

        {/* 5 Department Officer Cards Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 10,
          }}
        >
          {/* 1. RM / Telecaller */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: isRmAssigned ? "linear-gradient(180deg, #f0fdfa 0%, #F5F3FF 100%)" : "#F8FAFC",
              border: isRmAssigned ? "1px solid #99f6e4" : "1px dashed #CBD5E1",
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
                  background: isRmAssigned ? "#EDE9FE" : "#F1F5F9",
                  color: isRmAssigned ? "#0d9488" : "#64748B",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {isRmAssigned ? "Active Sourcing" : "Unassigned"}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 }}>
              <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isRmAssigned ? "#1E1B4B" : "#94A3B8" }}>
                {rm}
              </div>
              {onReassignRM && (
                <button
                  type="button"
                  onClick={onReassignRM}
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

          {/* 2. Credit Underwriting */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: isCreditAssigned ? "linear-gradient(180deg, #F0FDF4 0%, #DCFCE7 100%)" : "#F8FAFC",
              border: isCreditAssigned ? "1px solid #BBF7D0" : "1px dashed #CBD5E1",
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
                  background: isCreditAssigned ? "#DCFCE7" : "#F1F5F9",
                  color: isCreditAssigned ? "#166534" : "#64748B",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {isCreditAssigned ? "Assigned" : "Pending Queue"}
              </span>
            </div>

            <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isCreditAssigned ? "#064E3B" : "#94A3B8", marginTop: 2 }}>
              {credit}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              Credit Manager • CAM & Sanction
            </div>
          </div>

          {/* 3. FCU / Field Verification */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: isFcuAssigned ? "linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)" : "#F8FAFC",
              border: isFcuAssigned ? "1px solid #BFDBFE" : "1px dashed #CBD5E1",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: "0.95rem" }}>🛡️</span>
                <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#1D4ED8", textTransform: "uppercase" }}>
                  FCU / Verification
                </span>
              </div>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  background: isFcuAssigned ? "#DBEAFE" : "#F1F5F9",
                  color: isFcuAssigned ? "#1E40AF" : "#64748B",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {isFcuAssigned ? "Cleared / Investigating" : "Field Waived"}
              </span>
            </div>

            <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isFcuAssigned ? "#1E3A8A" : "#94A3B8", marginTop: 2 }}>
              {fcu}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              Fraud Control Unit • Physical / Digital FI
            </div>
          </div>

          {/* 4. Accounts & Disbursal */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: isAccountsAssigned ? "linear-gradient(180deg, #FEF3C7 0%, #FDE68A 100%)" : "#F8FAFC",
              border: isAccountsAssigned ? "1px solid #FCD34D" : "1px dashed #CBD5E1",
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
                  background: isAccountsAssigned ? "#FEF3C7" : "#F1F5F9",
                  color: isAccountsAssigned ? "#92400E" : "#64748B",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {isAccountsAssigned ? "Disbursal Handled" : "Pre-Disbursal"}
              </span>
            </div>

            <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isAccountsAssigned ? "#78350F" : "#94A3B8", marginTop: 2 }}>
              {accounts}
            </div>
            <div style={{ fontSize: "0.65rem", color: "#6B7280" }}>
              {isAccountsAssigned ? "Accounts Officer • Banking & Treasury" : "Treasury Desk • Pending Disbursal"}
            </div>
          </div>

          {/* 5. Collection Desk */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 8,
              background: isCollectionActive ? "linear-gradient(180deg, #FFF1F2 0%, #FFE4E6 100%)" : "#F8FAFC",
              border: isCollectionActive ? "1px solid #FECDD3" : "1px dashed #CBD5E1",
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
                  background: isCollectionActive ? "#FFE4E6" : "#F1F5F9",
                  color: isCollectionActive ? "#9F1239" : "#64748B",
                  padding: "1px 6px",
                  borderRadius: 4,
                }}
              >
                {isCollectionActive ? "Portfolio Track" : "Standard Queue"}
              </span>
            </div>

            <div style={{ fontSize: "0.9rem", fontWeight: 800, color: isCollectionActive ? "#881337" : "#94A3B8", marginTop: 2 }}>
              {collection}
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
                        ⚡ {cycle.cycle}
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
                        <div style={{ fontSize: "0.65rem", color: "#64748B" }}>Approved / Disbursed</div>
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

