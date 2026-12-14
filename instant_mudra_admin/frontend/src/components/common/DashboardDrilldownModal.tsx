import React, { useState, useEffect, useMemo } from "react";
import dashboardService from "../../services/dashboardService";
import { branchService } from "../../services/branchService";
import { CanonicalBranch, sortBranchesAlphabetically, createBranchMatcher } from "../../utils/branchUtils";
import { fmt } from "../../utils/formatters";
import { Bdg } from "./Badge";

export interface DashboardDrilldownModalProps {
  isOpen: boolean;
  onClose: () => void;
  metric: "leads" | "loans_approved" | "disbursement" | "outstanding" | "received_collection" | string;
  metricLabel: string;
  metricIcon: string;
  metricColor?: string;
  timeframe: string;
  timeframeLabel: string;
  onOpenCustomerProfile: (customer: any) => void;
  onOpenLeadDetail: (lead: any) => void;
}

function formatDirectSource(raw: string): string {
  if (!raw) return "—";
  return String(raw).trim();
}

export function DashboardDrilldownModal({
  isOpen,
  onClose,
  metric,
  metricLabel,
  metricIcon,
  metricColor = "#0f766e",
  timeframe,
  timeframeLabel,
  onOpenCustomerProfile,
  onOpenLeadDetail,
}: DashboardDrilldownModalProps) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [branches, setBranches] = useState<CanonicalBranch[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const pageSize = 20;

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res?.data) setBranches(sortBranchesAlphabetically(res.data));
    }).catch(() => {});
  }, []);

  const matchesBranch = useMemo(() => {
    return createBranchMatcher(branchFilter, branches);
  }, [branchFilter, branches]);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setLoading(true);
    setSearchQuery("");
    setChannelFilter("ALL");
    setCurrentPage(1);

    dashboardService
      .getDrilldownData(metric, timeframe)
      .then((data) => {
        if (isMounted) {
          const rawList = Array.isArray(data) ? data : [];
          const seen = new Set<string>();
          const deduped = rawList.filter((item: any) => {
            const key = String(item.loanId || item.leadNumber || item.utr || item.id || JSON.stringify(item));
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          setRecords(deduped);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn("[DashboardDrilldownModal] Error fetching drilldown data:", err);
        if (isMounted) {
          setRecords([]);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, metric, timeframe]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const copyToClipboard = (text: string, id: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // Filter records based on search and channel
  const filteredRecords = useMemo(() => {
    let result = records;

    if (channelFilter !== "ALL") {
      result = result.filter((r) => String(r.referralChannel || "").toUpperCase() === channelFilter.toUpperCase());
    }

    result = result.filter((r) => matchesBranch(r));

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((r) => {
        const name = String(r.customerName || "").toLowerCase();
        const mobile = String(r.mobile || "").toLowerCase();
        const email = String(r.email || "").toLowerCase();
        const leadNum = String(r.leadNumber || "").toLowerCase();
        const appNum = String(r.appNumber || "").toLowerCase();
        const loanId = String(r.loanId || r.id || "").toLowerCase();
        const status = String(r.status || "").toLowerCase();
        const city = String(r.city || "").toLowerCase();
        const dsa = String(r.dsaPartnerName || r.dsaAgencyName || r.referredByName || "").toLowerCase();
        const utr = String(r.utr || "").toLowerCase();
        const bank = String(r.bankName || "").toLowerCase();
        const staffText = [
          r.telecallerStaff?.name,
          r.creditStaff?.name,
          r.sanctionStaff?.name,
          r.accountsStaff?.name,
          r.collectionStaff?.name
        ].filter(Boolean).join(" ").toLowerCase();

        return (
          name.includes(q) ||
          mobile.includes(q) ||
          email.includes(q) ||
          leadNum.includes(q) ||
          appNum.includes(q) ||
          loanId.includes(q) ||
          status.includes(q) ||
          city.includes(q) ||
          dsa.includes(q) ||
          utr.includes(q) ||
          bank.includes(q) ||
          staffText.includes(q)
        );
      });
    }

    return result;
  }, [records, searchQuery, channelFilter, matchesBranch]);

  // Reset page to 1 whenever search query, channel filter, or branch changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, channelFilter, branchFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedRecords = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, validPage, pageSize]);

  // Aggregate stats
  const totalAmount = useMemo(() => {
    return filteredRecords.reduce((sum, r) => {
      const val = Number(r.amount || r.grossAmount || r.principal || r.invoiceAmount || r.amountReceived || 0);
      return sum + val;
    }, 0);
  }, [filteredRecords]);

  const totalNetAmount = useMemo(() => {
    return filteredRecords.reduce((sum, r) => {
      const val = Number(r.netAmount || r.netDisbursed || r.balanceDue || 0);
      return sum + val;
    }, 0);
  }, [filteredRecords]);

  const channelCounts = useMemo(() => {
    const counts: Record<string, number> = { DIRECT: 0, DSA: 0, TELECALLER: 0 };
    records.forEach((r) => {
      const ch = String(r.referralChannel || "DIRECT").toUpperCase();
      if (counts[ch] !== undefined) {
        counts[ch]++;
      } else {
        counts.DIRECT++;
      }
    });
    return counts;
  }, [records]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999,
        background: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 16,
          width: "100%",
          maxWidth: 1220,
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 60px -15px rgba(0, 0, 0, 0.35)",
          border: "1px solid #CBD5E1",
          overflow: "hidden",
          animation: "fadeInModal 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div
          style={{
            padding: "16px 24px",
            background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
            color: "#FFFFFF",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 14,
            borderBottom: "1px solid #334155",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: metricColor + "28",
                border: `1px solid ${metricColor}55`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 22,
                flexShrink: 0,
              }}
            >
              {metricIcon}
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "#F8FAFC", letterSpacing: "-0.01em" }}>
                  {metricLabel} Overview
                </h3>
                <span
                  style={{
                    background: "rgba(139, 92, 246, 0.2)",
                    color: "#C084FC",
                    border: "1px solid rgba(139, 92, 246, 0.4)",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 6,
                  }}
                >
                  ⚡ Period: {timeframeLabel}
                </span>
                <span
                  style={{
                    background: "rgba(16, 185, 129, 0.2)",
                    color: "#6EE7B7",
                    border: "1px solid rgba(16, 185, 129, 0.4)",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 6,
                  }}
                >
                  {filteredRecords.length} {filteredRecords.length === 1 ? "Record" : "Records"}
                </span>
              </div>
              <p style={{ margin: "3px 0 0 0", fontSize: "0.75rem", color: "#94A3B8" }}>
                Live verified records from database with full applicant KYC, sourcing channels, and lifecycle status.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              onClick={onClose}
              type="button"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "rgba(255, 255, 255, 0.1)",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                color: "#CBD5E1",
                fontSize: "1.1rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "all 0.15s",
              }}
              title="Close (Esc)"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Action Bar / Search & Filter Controls */}
        <div
          style={{
            padding: "12px 24px",
            background: "#F8FAFC",
            borderBottom: "1px solid #E2E8F0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          {/* Quick Metrics Bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                padding: "4px 12px",
                borderRadius: 8,
                fontSize: "0.78rem",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span style={{ color: "#64748B", fontWeight: 600 }}>Total Value:</span>
              <strong style={{ color: "#0F172A", fontWeight: 800 }}>{fmt(totalAmount)}</strong>
            </div>

            {totalNetAmount > 0 && totalNetAmount !== totalAmount && (
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E2E8F0",
                  padding: "4px 12px",
                  borderRadius: 8,
                  fontSize: "0.78rem",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span style={{ color: "#64748B", fontWeight: 600 }}>
                  {metric === "outstanding" ? "Balance Due:" : "Net Transferred:"}
                </span>
                <strong style={{ color: metric === "outstanding" ? "#DC2626" : "#059669", fontWeight: 800 }}>
                  {fmt(totalNetAmount)}
                </strong>
              </div>
            )}

            {/* Sourcing Channel Pills */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {[
                { k: "ALL", label: `All (${records.length})` },
                { k: "TELECALLER", label: `🎧 Telecaller (${channelCounts.TELECALLER || 0})` },
                { k: "DIRECT", label: `🌐 Direct (${channelCounts.DIRECT || 0})` },
              ].map((pill) => (
                <button
                  key={pill.k}
                  type="button"
                  onClick={() => setChannelFilter(pill.k)}
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    padding: "4px 10px",
                    borderRadius: 6,
                    border: channelFilter === pill.k ? "1px solid #0f766e" : "1px solid #E2E8F0",
                    background: channelFilter === pill.k ? "#f0fdfa" : "#FFFFFF",
                    color: channelFilter === pill.k ? "#042f2e" : "#64748B",
                    cursor: "pointer",
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {/* Branch Filter Dropdown (Sorted strictly A to Z) */}
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              style={{
                fontSize: "0.74rem",
                padding: "4px 10px",
                borderRadius: 8,
                border: branchFilter !== "all" ? "1px solid #0f766e" : "1px solid #CBD5E1",
                background: branchFilter !== "all" ? "#f0fdfa" : "#FFFFFF",
                color: branchFilter !== "all" ? "#0f766e" : "#0F172A",
                fontWeight: 700,
                outline: "none",
                cursor: "pointer",
                height: 34,
                boxShadow: branchFilter !== "all" ? "0 1px 3px rgba(15, 118, 110, 0.15)" : "none",
              }}
              title="Filter records by branch (A to Z)"
            >
              <option value="all">🏢 All Branches (A to Z)</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} {b.code ? `(${b.code})` : ""}
                </option>
              ))}
            </select>

            {/* Search Box */}
            <div style={{ position: "relative", width: 280, maxWidth: "100%" }}>
            <span
              style={{
                position: "absolute",
                left: 10,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: "0.85rem",
                color: "#94A3B8",
              }}
            >
              🔍
            </span>
            <input
              type="text"
              placeholder="Search name, phone, lead ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "6px 12px 6px 32px",
                fontSize: "0.78rem",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#0F172A",
                outline: "none",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                style={{
                  position: "absolute",
                  right: 8,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  fontSize: "0.75rem",
                  color: "#94A3B8",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

        {/* Modal Scrollable Table Body */}
        <div style={{ flex: 1, overflowY: "auto", overflowX: "auto", padding: "0 0 16px 0", minHeight: 320 }}>
          {loading ? (
            <div style={{ padding: "60px 20px", textAlign: "center", color: "#64748B" }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  border: "3px solid #E2E8F0",
                  borderTopColor: "#0f766e",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite",
                  margin: "0 auto 12px auto",
                }}
              />
              <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#1E293B" }}>
                Loading live {metricLabel} records...
              </div>
              <div style={{ fontSize: "0.75rem", color: "#94A3B8", marginTop: 4 }}>
                Fetching database data for {timeframeLabel}
              </div>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div style={{ padding: "60px 20px", textAlign: "center", color: "#64748B" }}>
              <div style={{ fontSize: 42, marginBottom: 8 }}>📭</div>
              <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1E293B" }}>
                No records found for {timeframeLabel}
              </div>
              <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: 4 }}>
                {searchQuery
                  ? "Try changing your search keywords or clear filters."
                  : "There are no entries logged in this period filter."}
              </div>
            </div>
          ) : (
            <table className="admin-table" style={{ width: "100%", minWidth: 1650, borderCollapse: "collapse" }}>
              <thead style={{ position: "sticky", top: 0, zIndex: 10, background: "#F1F5F9" }}>
                <tr>
                  <th style={{ width: 44, textAlign: "center", whiteSpace: "nowrap" }}>#</th>
                  <th style={{ whiteSpace: "nowrap" }}>Lead & Application ID</th>
                  <th style={{ whiteSpace: "nowrap" }}>Applicant Name & Contact</th>
                  <th style={{ whiteSpace: "nowrap" }}>Sourcing / Channel</th>
                  <th style={{ whiteSpace: "nowrap" }}>Branch</th>
                  <th style={{ whiteSpace: "nowrap" }}>
                    {metric === "disbursement"
                      ? "Disbursed / Net Amount"
                      : metric === "loans_approved" || metric === "loans" || metric === "active_loans"
                        ? "Sanction / Net Disbursed"
                        : metric === "outstanding"
                          ? "Due / Balance"
                          : metric === "received_collection"
                            ? "Collected / Mode"
                            : "Amount / Limit"}
                  </th>
                  <th style={{ whiteSpace: "nowrap" }}>Lifecycle Status</th>
                  <th style={{ whiteSpace: "nowrap" }}>Telecaller</th>
                  <th style={{ whiteSpace: "nowrap" }}>Credit Staff</th>
                  <th style={{ whiteSpace: "nowrap" }}>Sanction Staff</th>
                  <th style={{ whiteSpace: "nowrap" }}>Accounts Staff</th>
                  <th style={{ whiteSpace: "nowrap" }}>Collection Staff</th>
                  <th style={{ whiteSpace: "nowrap" }}>Date & Time (IST)</th>
                  <th style={{ whiteSpace: "nowrap", textAlign: "right", paddingRight: 24 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRecords.map((item, idx) => {
                  const itemIndex = (validPage - 1) * pageSize + idx + 1;
                  const leadId = item.leadNumber || item.leadId || (item.id?.startsWith('LEAD') ? item.id : (item.userId ? `LEAD-${item.userId}` : item.id));
                  const loanAccId = item.loanId || item.rawLoanId;

                  return (
                    <tr
                      key={item.id || item.userId || idx}
                      style={{
                        background: idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
                        borderBottom: "1px solid #E2E8F0",
                        transition: "background 0.1s",
                      }}
                      className="hover-row"
                    >
                      {/* 1. Index */}
                      <td
                        style={{
                          textAlign: "center",
                          color: "#64748B",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {itemIndex}
                      </td>

                      {/* 2. Reference IDs */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenCustomerProfile(item);
                              }}
                              className="mono"
                              style={{
                                fontSize: "0.75rem",
                                fontWeight: 800,
                                color: "#042f2e",
                                background: "#F5EEFD",
                                border: "1px solid #D8B4FE",
                                padding: "2px 8px",
                                borderRadius: 5,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                width: "fit-content",
                                transition: "all 0.15s ease",
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = "#EDE9FE";
                                e.currentTarget.style.borderColor = "#7C3AED";
                                e.currentTarget.style.color = "#0d9488";
                                e.currentTarget.style.transform = "translateY(-1px)";
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = "#F5EEFD";
                                e.currentTarget.style.borderColor = "#D8B4FE";
                                e.currentTarget.style.color = "#042f2e";
                                e.currentTarget.style.transform = "translateY(0)";
                              }}
                              title="Click to open Customer Profile"
                            >
                              <span>{leadId}</span>
                              <span style={{ fontSize: "0.7rem", color: "#0f766e" }}>↗</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyToClipboard(leadId, `lead-${idx}`);
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                padding: "2px 4px",
                                fontSize: "0.75rem",
                                color: copiedId === `lead-${idx}` ? "#059669" : "#94A3B8",
                              }}
                              title="Copy Lead ID"
                            >
                              {copiedId === `lead-${idx}` ? "✓" : "📋"}
                            </button>
                          </div>

                          {loanAccId && (
                            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenCustomerProfile(item);
                                }}
                                className="mono"
                                style={{
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                  color: "#0D9488",
                                  background: "#F0FDFA",
                                  border: "1px solid #99F6E4",
                                  padding: "2px 7px",
                                  borderRadius: 5,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  width: "fit-content",
                                  transition: "all 0.15s ease",
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.background = "#CCFBF1";
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.background = "#F0FDFA";
                                }}
                                title="Click to open Customer Profile"
                              >
                                <span>{loanAccId}</span>
                                <span style={{ fontSize: "0.65rem", opacity: 0.8 }}>↗</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyToClipboard(loanAccId, `loan-${idx}`);
                                }}
                                style={{
                                  background: "none",
                                  border: "none",
                                  cursor: "pointer",
                                  padding: "2px 4px",
                                  fontSize: "0.75rem",
                                  color: copiedId === `loan-${idx}` ? "#059669" : "#94A3B8",
                                }}
                                title="Copy Loan ID"
                              >
                                {copiedId === `loan-${idx}` ? "✓" : "📋"}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 3. Applicant / Contact */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenCustomerProfile(item);
                            }}
                            style={{
                              fontWeight: 800,
                              fontSize: "0.82rem",
                              color: item.customerName ? "#0F172A" : "#64748B",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              width: "fit-content",
                              transition: "color 0.15s ease"
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = "#0f766e";
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = item.customerName ? "#0F172A" : "#64748B";
                            }}
                            title="Click to open Customer Profile"
                          >
                            <span>{item.customerName || `Applicant (${item.mobile})`}</span>
                            <span style={{ fontSize: "0.7rem", color: "#0f766e" }}>↗</span>
                          </div>
                          <div style={{ fontSize: "0.75rem", color: "#64748B", display: "flex", alignItems: "center", gap: 8 }}>
                            <span
                              onClick={() => copyToClipboard(item.mobile, `phone-${idx}`)}
                              style={{ cursor: "pointer", color: "#0d9488", fontWeight: 600 }}
                              title="Click to copy phone number"
                            >
                              📞 {item.mobile}
                              {copiedId === `phone-${idx}` && <span style={{ fontSize: "0.65rem", color: "#059669" }}> ✓</span>}
                            </span>
                            {item.city && item.city !== "—" && (
                              <span style={{ color: "#94A3B8" }}>📍 {item.city}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 4. Sourcing Channel */}
                      <td style={{ whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        {item.referralChannel === "DSA" ? (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              color: "#6D28D9",
                              background: "#F5F3FF",
                              border: "1px solid #99f6e4",
                              padding: "3px 9px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              whiteSpace: "nowrap",
                            }}
                            title={`DSA Referral: ${item.dsaPartnerName || item.referredByName} ${item.dsaAgencyName ? `(${item.dsaAgencyName})` : ""}`}
                          >
                            <span>🏢</span>
                            <span>
                              DSA: <strong>{item.dsaPartnerName || item.referredByName || "Partner"}</strong>
                              {item.dsaAgencyName && !String(item.dsaPartnerName || "").toLowerCase().includes(String(item.dsaAgencyName).toLowerCase()) && (
                                <span style={{ color: "#7C3AED", fontWeight: 600, marginLeft: 4 }}>
                                  ({item.dsaAgencyName})
                                </span>
                              )}
                            </span>
                            {item.referralCode && (
                              <span
                                style={{
                                  background: "#EDE9FE",
                                  color: "#0d9488",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                  fontSize: "0.65rem",
                                  fontFamily: "var(--mono)",
                                  fontWeight: 800,
                                }}
                              >
                                {item.referralCode}
                              </span>
                            )}
                          </span>
                        ) : item.referralChannel === "Telecaller" ? (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              color: "#042f2e",
                              background: "#f0fdfa",
                              border: "1px solid #99f6e4",
                              padding: "3px 9px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              whiteSpace: "nowrap",
                            }}
                            title={`Telecaller Referral: ${item.telecallerName || item.referredByName}`}
                          >
                            <span>🎧</span>
                            <span>Telecaller: <strong>{item.telecallerName || item.referredByName || "Telecaller"}</strong></span>
                            {item.referralCode && (
                              <span
                                style={{
                                  background: "#99f6e4",
                                  color: "#0d9488",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                  fontSize: "0.65rem",
                                  fontFamily: "var(--mono)",
                                  fontWeight: 800,
                                }}
                              >
                                {item.referralCode}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              color: "#166534",
                              background: "#F0FDF4",
                              border: "1px solid #BBF7D0",
                              padding: "3px 9px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              whiteSpace: "nowrap",
                            }}
                            title={`Direct Online Sourcing: ${item.referredByName || item.leadSource || "Website"}`}
                          >
                            <span>🌐</span>
                            <span>Direct: <strong style={{ color: "#14532D" }}>{formatDirectSource(item.referredByName || item.leadSource)}</strong></span>
                          </span>
                        )}
                      </td>

                      {/* 4b. Operational Branch */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {(item.branchCity || item.branchName) ? (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              background: "#F0FDFA",
                              color: "#0F766E",
                              padding: "3px 8px",
                              borderRadius: 6,
                              border: "1px solid #99F6E4",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4
                            }}
                            title={`Operational Branch: ${item.branchName || item.branchCity}${item.branchCode ? ` [${item.branchCode}]` : ""}`}
                          >
                            <span>🏛️</span>
                            <span>{item.branchCity || item.branchName}</span>
                            {item.branchCode && (
                              <span
                                style={{
                                  background: "#CCFBF1",
                                  color: "#0F766E",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                  fontSize: "0.65rem",
                                  fontFamily: "var(--mono)",
                                  fontWeight: 800
                                }}
                              >
                                {item.branchCode}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>
                            — Unassigned
                          </span>
                        )}
                      </td>

                      {/* 5. Amount / Financials */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {metric === "loans_approved" || metric === "loans" || metric === "active_loans" ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0F172A" }}>
                              {fmt(item.sanctionLimit || item.amount)}
                            </div>
                            <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                              Net: {fmt(item.netDisbursed || item.netAmount || item.sanctionLimit || item.amount)}
                            </div>
                            {item.bankName && item.bankName !== "—" && (
                              <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                                🏦 {item.bankName}
                              </div>
                            )}
                          </div>
                        ) : metric === "disbursement" ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0F172A" }}>
                              {fmt(item.grossAmount || item.amount)}
                            </div>
                            <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                              Net: {fmt(item.netAmount || item.netDisbursed || item.grossAmount || item.amount)}
                            </div>
                            {item.bankName && item.bankName !== "—" && (
                              <div style={{ fontSize: "0.68rem", color: "#64748B" }}>
                                🏦 {item.bankName}
                              </div>
                            )}
                          </div>
                        ) : metric === "outstanding" ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#DC2626" }}>
                              {fmt(item.balanceDue ?? item.outstanding ?? item.amount)}
                            </div>
                            <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                              Total: {fmt(item.totalRepayable ?? item.invoiceAmount ?? item.amount)}
                            </div>
                            {item.dpd > 0 && (
                              <span
                                style={{
                                  fontSize: "0.68rem",
                                  fontWeight: 800,
                                  color: "#991B1B",
                                  background: "#FEE2E2",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                  width: "fit-content",
                                }}
                              >
                                ⚠️ {item.dpd} DPD Overdue
                              </span>
                            )}
                          </div>
                        ) : metric === "received_collection" ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#059669" }}>
                              {fmt(item.amountReceived || item.amount)}
                            </div>
                            <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                              Mode: {item.paymentMode || "Online"}
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            {Number(item.amount || item.requestedAmount || 0) > 0 ? (
                              <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0F172A" }}>
                                {fmt(item.amount || item.requestedAmount)}
                              </div>
                            ) : (
                              <span style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>
                                Not Applied
                              </span>
                            )}
                            {Number(item.sanctionLimit || 0) > 0 && (
                              <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                Sanction: {fmt(item.sanctionLimit)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 6. Lifecycle Status */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <Bdg t={item.status || "NEW_LEAD"} lead={item} />
                          {item.rejectionReasons && Array.isArray(item.rejectionReasons) && item.rejectionReasons.length > 0 && (
                            <span
                              style={{
                                fontSize: "0.68rem",
                                color: "#DC2626",
                                fontWeight: 600,
                                maxWidth: 200,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                              title={item.rejectionReasons.join(" • ")}
                            >
                              ⚠️ {item.rejectionReasons[0]}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 7. Telecaller Column */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {item.telecallerStaff?.name ? (
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              background:
                                item.telecallerStaff?.status === "COMPLETED" || item.telecallerStaff?.status === "APPROVED" || item.telecallerStaff?.status === "CLEARED"
                                  ? "#ECFDF5"
                                  : item.telecallerStaff?.status === "REJECTED"
                                    ? "#FEF2F2"
                                    : item.telecallerStaff?.status === "IN_PROGRESS"
                                      ? "#FFFBEB"
                                      : "#EFF6FF",
                              border: `1px solid ${
                                item.telecallerStaff?.status === "COMPLETED" || item.telecallerStaff?.status === "APPROVED" || item.telecallerStaff?.status === "CLEARED"
                                  ? "#A7F3D0"
                                  : item.telecallerStaff?.status === "REJECTED"
                                    ? "#FECACA"
                                    : item.telecallerStaff?.status === "IN_PROGRESS"
                                      ? "#FDE68A"
                                      : "#DBEAFE"
                              }`,
                              padding: "4px 9px",
                              borderRadius: 6,
                            }}
                          >
                            <span style={{ fontSize: "0.85rem" }}>🎧</span>
                            <span style={{ fontWeight: 700, fontSize: "0.78rem", color: "#0F172A" }}>
                              {item.telecallerStaff.name}
                            </span>
                            {item.telecallerStaff?.status && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  background:
                                    item.telecallerStaff.status === "COMPLETED" || item.telecallerStaff.status === "APPROVED" || item.telecallerStaff.status === "CLEARED"
                                      ? "#DCFCE7"
                                      : item.telecallerStaff.status === "REJECTED"
                                        ? "#FEE2E2"
                                        : item.telecallerStaff.status === "IN_PROGRESS"
                                          ? "#FEF3C7"
                                          : "#DBEAFE",
                                  color:
                                    item.telecallerStaff.status === "COMPLETED" || item.telecallerStaff.status === "APPROVED" || item.telecallerStaff.status === "CLEARED"
                                      ? "#166534"
                                      : item.telecallerStaff.status === "REJECTED"
                                        ? "#991B1B"
                                        : item.telecallerStaff.status === "IN_PROGRESS"
                                          ? "#92400E"
                                          : "#1E40AF",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                }}
                              >
                                {item.telecallerStaff.status}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>
                            —
                          </span>
                        )}
                      </td>

                      {/* 8. Credit Staff Column */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {item.creditStaff?.name ? (
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              background: item.creditStaff.status === "APPROVED" ? "#ECFDF5" : item.creditStaff.status === "REJECTED" ? "#FEF2F2" : "#f0fdfa",
                              border: `1px solid ${item.creditStaff.status === "APPROVED" ? "#A7F3D0" : item.creditStaff.status === "REJECTED" ? "#FECACA" : "#99f6e4"}`,
                              padding: "4px 9px",
                              borderRadius: 6,
                            }}
                          >
                            <span style={{ fontSize: "0.85rem" }}>💳</span>
                            <span style={{ fontWeight: 700, fontSize: "0.78rem", color: "#0F172A" }}>
                              {item.creditStaff.name}
                            </span>
                            {item.creditStaff.status && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  background: item.creditStaff.status === "APPROVED" ? "#DCFCE7" : item.creditStaff.status === "REJECTED" ? "#FEE2E2" : "#EDE9FE",
                                  color: item.creditStaff.status === "APPROVED" ? "#166534" : item.creditStaff.status === "REJECTED" ? "#991B1B" : "#0d9488",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                }}
                              >
                                {item.creditStaff.status}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>
                            —
                          </span>
                        )}
                      </td>

                      {/* 9. Sanction Staff Column */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {item.sanctionStaff?.name ? (
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              background: item.sanctionStaff.status === "APPROVED" ? "#F5F3FF" : item.sanctionStaff.status === "REJECTED" ? "#FEF2F2" : "#F8FAFC",
                              border: `1px solid ${item.sanctionStaff.status === "APPROVED" ? "#C4B5FD" : item.sanctionStaff.status === "REJECTED" ? "#FECACA" : "#E2E8F0"}`,
                              padding: "4px 9px",
                              borderRadius: 6,
                            }}
                          >
                            <span style={{ fontSize: "0.85rem" }}>✍️</span>
                            <span style={{ fontWeight: 700, fontSize: "0.78rem", color: "#1E1B4B" }}>
                              {item.sanctionStaff.name}
                            </span>
                            {item.sanctionStaff.status && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  background: item.sanctionStaff.status === "APPROVED" ? "#EDE9FE" : item.sanctionStaff.status === "REJECTED" ? "#FEE2E2" : "#F1F5F9",
                                  color: item.sanctionStaff.status === "APPROVED" ? "#6D28D9" : item.sanctionStaff.status === "REJECTED" ? "#991B1B" : "#475569",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                }}
                              >
                                {item.sanctionStaff.status}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>
                            —
                          </span>
                        )}
                      </td>

                      {/* 10. Accounts Staff Column */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {item.accountsStaff?.name ? (
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              background: item.accountsStaff.status === "DISBURSED" ? "#ECFDF5" : "#FFFBEB",
                              border: `1px solid ${item.accountsStaff.status === "DISBURSED" ? "#A7F3D0" : "#FDE68A"}`,
                              padding: "4px 9px",
                              borderRadius: 6,
                            }}
                          >
                            <span style={{ fontSize: "0.85rem" }}>🏦</span>
                            <span style={{ fontWeight: 700, fontSize: "0.78rem", color: "#0F172A" }}>
                              {item.accountsStaff.name}
                            </span>
                            {item.accountsStaff.status && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  background: item.accountsStaff.status === "DISBURSED" ? "#DCFCE7" : "#FEF3C7",
                                  color: item.accountsStaff.status === "DISBURSED" ? "#166534" : "#92400E",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                }}
                              >
                                {item.accountsStaff.status}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>
                            —
                          </span>
                        )}
                      </td>

                      {/* 11. Collection Staff Column */}
                      <td style={{ whiteSpace: "nowrap" }}>
                        {item.collectionStaff?.name ? (
                          <div
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              background: item.collectionStaff.status === "CLOSED" ? "#ECFDF5" : "#FFF1F2",
                              border: `1px solid ${item.collectionStaff.status === "CLOSED" ? "#A7F3D0" : "#FECDD3"}`,
                              padding: "4px 9px",
                              borderRadius: 6,
                            }}
                          >
                            <span style={{ fontSize: "0.85rem" }}>📞</span>
                            <span style={{ fontWeight: 700, fontSize: "0.78rem", color: "#0F172A" }}>
                              {item.collectionStaff.name}
                            </span>
                            {item.collectionStaff.status && (
                              <span
                                style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  background: item.collectionStaff.status === "CLOSED" ? "#DCFCE7" : "#FFE4E6",
                                  color: item.collectionStaff.status === "CLOSED" ? "#166534" : "#9F1239",
                                  padding: "1px 5px",
                                  borderRadius: 4,
                                }}
                              >
                                {item.collectionStaff.status}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>
                            —
                          </span>
                        )}
                      </td>

                      {/* 10. Date IST */}
                      <td style={{ whiteSpace: "nowrap", fontSize: "0.75rem", color: "#334155" }}>
                        <span style={{ fontWeight: 600 }}>
                          {item.dateTimeIST || (metric === "outstanding"
                            ? (item.dueDate || item.createdAt || "—")
                            : (item.createdAt || item.disbursedAt || item.paymentDate || item.dueDate || "—"))}
                        </span>
                      </td>

                      {/* 8. Action Buttons */}
                      <td style={{ whiteSpace: "nowrap", textAlign: "right", paddingRight: 24 }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
                          <button
                            type="button"
                            onClick={() => onOpenCustomerProfile(item)}
                            className="btn btn-primary btn-sm"
                            style={{
                              padding: "5px 12px",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                              color: "#FFFFFF",
                              border: "none",
                              boxShadow: "0 1px 3px rgba(13, 148, 136, 0.3)",
                              cursor: "pointer",
                            }}
                            title="Open Customer Profile & Verified Documents"
                          >
                            <span>📄</span>
                            <span>View File</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: "12px 24px",
            background: "#F8FAFC",
            borderTop: "1px solid #E2E8F0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ fontSize: "0.78rem", color: "#64748B" }}>
            Showing{" "}
            <strong style={{ color: "#0F172A" }}>
              {filteredRecords.length > 0 ? (validPage - 1) * pageSize + 1 : 0}–{Math.min(validPage * pageSize, filteredRecords.length)}
            </strong>{" "}
            of <strong style={{ color: "#0F172A" }}>{filteredRecords.length}</strong> records (20 / page)
            {totalPages > 1 && (
              <span style={{ marginLeft: 6, color: "#94A3B8" }}>
                • Page {validPage} of {totalPages}
              </span>
            )}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <button
                type="button"
                disabled={validPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  borderRadius: 6,
                  border: "1px solid #CBD5E1",
                  background: validPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                  color: validPage <= 1 ? "#94A3B8" : "#1E293B",
                  cursor: validPage <= 1 ? "not-allowed" : "pointer",
                }}
              >
                ‹ Prev
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={`page-${pageNum}`}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  style={{
                    minWidth: 28,
                    height: 28,
                    padding: "0 6px",
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    borderRadius: 6,
                    border: validPage === pageNum ? "1px solid #0f766e" : "1px solid #CBD5E1",
                    background: validPage === pageNum ? "#0f766e" : "#FFFFFF",
                    color: validPage === pageNum ? "#FFFFFF" : "#334155",
                    cursor: "pointer",
                  }}
                >
                  {pageNum}
                </button>
              ))}

              <button
                type="button"
                disabled={validPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  borderRadius: 6,
                  border: "1px solid #CBD5E1",
                  background: validPage >= totalPages ? "#F1F5F9" : "#FFFFFF",
                  color: validPage >= totalPages ? "#94A3B8" : "#1E293B",
                  cursor: validPage >= totalPages ? "not-allowed" : "pointer",
                }}
              >
                Next ›
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ padding: "6px 14px", fontWeight: 700, fontSize: "0.75rem" }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DashboardDrilldownModal;
