export interface LeadStatusContext {
  panel?: string;
  stage?: string;
  rejectedBy?: string;
  employeeName?: string;
  isSystem?: boolean;
}

export function formatLeadStatusWithPanel(raw: string, context?: LeadStatusContext): string {
  if (!raw) return "—";
  const s = String(raw).trim();
  const lower = s.toLowerCase().replace(/_/g, " ");

  // Skip standard KYC, score, or generic verification badges
  if (["verified", "pending", "low", "medium", "high", "active", "completed", "original", "suspicious", "tampered", "under review", "clean profile", "flagged fraud"].includes(lower)) {
    return s;
  }

  // 1. REJECTIONS & DECLINES (Accurately attributed by panel & officer)
  if (lower.includes("reject") || lower.includes("decline") || lower.includes("fraud") || lower.includes("blacklisted") || lower.includes("cooling")) {
    const ctxOfficer = context?.rejectedBy || context?.employeeName || "";

    // System / BRE Rejection
    if (lower.includes("system") || lower.includes("bre") || lower.includes("auto") || context?.isSystem) {
      return "Rejected (System BRE)";
    }

    // Fraud / Blacklist
    if (lower.includes("fraud") || lower.includes("blacklisted")) {
      return "Fraud Blacklisted";
    }

    // Cooling Period
    if (lower.includes("cooling")) {
      return "Rejected (Cooling Period)";
    }

    // Generic rejection with named officer
    if (ctxOfficer && !ctxOfficer.toLowerCase().includes("officer") && !ctxOfficer.toLowerCase().includes("desk") && !ctxOfficer.toLowerCase().includes("admin") && !ctxOfficer.toLowerCase().includes("system")) {
      return `Rejected by ${ctxOfficer}`;
    }

    if (s.includes("(") && s.includes(")")) return s;
    return "Rejected";
  }

  if (s.includes("(") && s.includes(")")) return s;

  // 2. ENACH / MANDATE STAGES
  if (lower.includes("enach") || lower.includes("mandate") || lower.includes("nach")) {
    if (lower.includes("active") || lower.includes("completed") || lower.includes("success") || lower.includes("approved")) {
      return "eNACH Active";
    } else if (lower.includes("pending")) {
      return "eNACH Pending";
    } else if (lower.includes("initiated") || lower.includes("sent")) {
      return "eNACH Initiated";
    } else if (lower.includes("failed") || lower.includes("error")) {
      return "eNACH Failed";
    } else if (lower.includes("rejected") || lower.includes("declined")) {
      return "eNACH Rejected";
    }
    return "eNACH Mandate";
  }

  // 3. VIDEO KYC STAGES
  if (lower.includes("video kyc") || lower.includes("video_kyc") || lower.includes("vkyc")) {
    if (lower.includes("completed") || lower.includes("approved") || lower.includes("verified") || lower.includes("success")) {
      return "Video KYC Verified";
    } else if (lower.includes("pending")) {
      return "Video KYC Pending";
    } else if (lower.includes("initiated") || lower.includes("sent")) {
      return "Video KYC Sent";
    } else if (lower.includes("failed") || lower.includes("rejected")) {
      return "Video KYC Failed";
    }
    return "Video KYC";
  }

  // 4. LOAN AGREEMENT / SANCTION LETTER STAGES
  if (lower.includes("agreement") || lower.includes("loan agreement")) {
    if (lower.includes("accepted")) {
      return "Agreement Accepted";
    } else if (lower.includes("signed") || lower.includes("confirmed") || lower.includes("completed")) {
      return "Agreement Signed";
    } else if (lower.includes("pending")) {
      return "Agreement Pending";
    } else if (lower.includes("sent")) {
      return "Agreement Sent";
    } else if (lower.includes("rejected") || lower.includes("declined")) {
      return "Agreement Declined";
    }
    return "Agreement Accepted";
  }

  // 5. SANCTION TEAM STAGES (Replaced Old Credit)
  if (lower.includes("sanction") || lower.includes("cam") || lower.includes("credit decision") || lower === "approved") {
    if (lower.includes("sent to sanction")) return "Sent to Sanction";
    if (lower.includes("sanction hold")) return "Sanction Hold";
    if (lower.includes("cam approved")) return "CAM Approved";
    if (lower.includes("cam saved")) return "CAM Saved";
    if (lower.includes("proceed to cam") || lower.includes("cam pending")) return "Proceed to CAM";
    if (lower.includes("sanction accepted")) return "Sanction Accepted";
    if (lower.includes("sanction approved") || lower.includes("sanction confirmed")) return "Sanction Approved";
    if (lower.includes("sanction pending") || lower.includes("sanction sent")) return "Sanction Pending";
    if (lower.includes("sanction rejected")) return "Sanction Rejected";
    if (lower === "approved") return "Sanction Approved";
    return s.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
  }

  // 6. CREDIT UNDERWRITING (Replaced Old FCU Document Check)
  if (
    lower.includes("credit") ||
    lower.includes("fcu") ||
    lower.includes("document verification") ||
    lower.includes("doc verif")
  ) {
    if (lower.includes("sent to sanction")) return "Sent to Sanction";
    if (lower.includes("sanction hold")) return "Sanction Hold";
    if (lower.includes("credit hold") || lower.includes("fcu hold")) return "Credit Hold";
    if (lower.includes("credit approved") || lower.includes("fcu approved") || lower.includes("cleared")) return "Credit Approved";
    if (lower.includes("sent to credit") || lower.includes("sent to fcu")) return "Sent to Credit";
    if (lower.includes("in progress")) return "Credit in Progress";
    if (lower.includes("credit rejected") || lower.includes("fcu rejected")) return "Credit Rejected";
    if (lower.includes("credit review")) return "Credit Review";
    return s.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
  }

  // 7. ACCOUNTS / DISBURSAL PANEL
  if (
    lower.includes("account") ||
    lower.includes("disburs") ||
    lower.includes("ready to disburse") ||
    lower.includes("ready for disburs") ||
    lower === "closed"
  ) {
    if (lower.includes("disburs")) return "Disbursed";
    if (lower.includes("sent to account") || lower.includes("sent to accounts")) return "Sent to Accounts";
    if (lower.includes("ready")) return "Ready to Disburse";
    if (lower === "closed") return "Closed";
    return "Disbursed";
  }

  // 8. TELECALLER / LOS DESK / NEW LEADS
  if (
    lower.includes("telecaller") ||
    lower.includes("new lead") ||
    lower.includes("on hold") ||
    lower === "hold" ||
    lower.includes("in review") ||
    lower.includes("fresh") ||
    lower.includes("calling") ||
    lower.includes("onboarding") ||
    lower === "applied"
  ) {
    if (lower.includes("new lead") || lower.includes("fresh") || lower === "applied") return "New Lead";
    if (lower.includes("telecaller pending")) return "Telecaller Pending";
    if (lower.includes("hold")) return "On Hold";
    if (lower.includes("in review")) return "In Review";
    if (lower.includes("calling") || lower.includes("in progress")) return "In Calling";
    return s.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
  }

  // 9. COLLECTION PANEL
  if (
    lower.includes("overdue") ||
    lower.includes("recovery") ||
    lower.includes("collection") ||
    lower.includes("ptp")
  ) {
    if (lower.includes("overdue")) return "Overdue";
    if (lower.includes("recovery")) return "In Recovery";
    return "Collection";
  }

  // 10. ACTIVE LOAN
  if (lower === "active") {
    return "Active Loan";
  }

  // Fallback: Format snake_case cleanly to Title Case
  return s.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export interface BdgProps {
  t?: string;
  lead?: any;
  context?: LeadStatusContext;
}

export function Bdg({ t, lead, context }: BdgProps) {
  const rawStatus = t || lead?.status || lead?.rawStatus || "";
  if (!rawStatus) return <span className="badge b-gray">—</span>;

  const ctx: LeadStatusContext | undefined = context || (lead ? {
    panel: lead.rejectingPanel || lead.panelKey || lead.panelName || lead.panel,
    stage: lead.lifecycleStage || lead.stage || lead.current_stage || lead.telecallerStage,
    rejectedBy: lead.rejectedBy || lead.rejected_by,
    employeeName: lead.employeeName,
    isSystem: lead.rejectionCategory === "SYSTEM"
  } : undefined);

  const s = formatLeadStatusWithPanel(String(rawStatus).trim(), ctx);
  const lower = s.toLowerCase();

  let colorClass = "b-gray";

  if (
    lower.includes("reject") ||
    lower.includes("fraud") ||
    lower.includes("npa") ||
    lower.includes("blacklisted") ||
    lower.includes("locked") ||
    lower.includes("disabled") ||
    lower.includes("critical") ||
    lower === "high" ||
    lower.includes("negative") ||
    lower.includes("failed") ||
    lower.includes("fail") ||
    lower.includes("decline")
  ) {
    colorClass = "b-red";
  } else if (
    lower.includes("pend") ||
    lower.includes("hold") ||
    lower.includes("idle") ||
    lower.includes("flag") ||
    lower.includes("sent") ||
    lower.includes("initiated") ||
    lower.includes("under review")
  ) {
    colorClass = "b-yellow";
  } else if (
    lower.includes("disburs") ||
    lower.includes("accounts")
  ) {
    colorClass = "b-teal";
  } else if (
    lower.includes("approv") ||
    lower.includes("active") ||
    lower.includes("complet") ||
    lower.includes("verif") ||
    lower.includes("clear") ||
    lower.includes("online") ||
    lower.includes("positive") ||
    lower === "low" ||
    lower.includes("signed")
  ) {
    colorClass = "b-green";
  } else if (
    lower.includes("fcu") ||
    lower.includes("credit") ||
    lower.includes("video kyc") ||
    lower.includes("video_kyc")
  ) {
    colorClass = "b-purple";
  } else if (
    lower.includes("onboard") ||
    lower.includes("in progress") ||
    lower.includes("in_progress") ||
    lower.includes("in review") ||
    lower.includes("process")
  ) {
    colorClass = "b-blue";
  } else if (
    lower.includes("new") ||
    lower.includes("schedul") ||
    lower.includes("telecaller")
  ) {
    colorClass = "b-sky";
  } else if (
    lower.includes("overdue")
  ) {
    colorClass = "b-red";
  }

  return <span className={`badge ${colorClass}`}>{s}</span>;
}
