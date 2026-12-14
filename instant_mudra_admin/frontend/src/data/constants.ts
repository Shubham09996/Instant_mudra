import { NavGroup } from "../types";

// ============================================================================
// Navigation Definition (Structured strictly by Payday Operations)
// ============================================================================
export const NAV: NavGroup[] = [
  {
    group: "OVERVIEW",
    items: [
      { k: "dashboard", label: "Dashboard", icon: "📊" },
      { k: "live_status", label: "Live Action Tracker (Hold/Follow/Docs)", icon: "🎯", badge: "REAL-TIME", badgeColor: "#F59E0B" },
    ],
  },
  {
    group: "LOAN ORIGINATION",
    items: [
      { k: "telecaller", label: "Telecalling & Leads (Telecaller)", icon: "📞" },
      { k: "credit", label: "Credit Underwriting (Credit)", icon: "🔎" },
      { k: "sanction", label: "Sanction Team (Sanction)", icon: "🏦" },
      { k: "rejected_loans", label: "Rejected Applications (Rejected)", icon: "🚫", badge: "LOG", badgeColor: "#EF4444" },
    ],
  },
  {
    group: "LOAN MANAGEMENT",
    items: [
      { k: "accountant", label: "Accounts & Disbursal (Accounts)", icon: "💸" },
      { k: "loans", label: "Active Loans", icon: "💳" },
      { k: "closed_loans", label: "Closed Loans", icon: "✅" },
      { k: "reloans", label: "Reloans (R1, R2+)", icon: "🔁", badge: "CYCLE", badgeColor: "#8B5CF6" },
    ],
  },
  {
    group: "LOAN COLLECTION",
    items: [
      { k: "collection", label: "Collection Team (Collection)", icon: "📞" },
      { k: "collection_manager", label: "Collection Manager (Manager)", icon: "⚖️" },
    ],
  },
  {
    group: "MASTER DIRECTORIES",
    items: [
      { k: "branches", label: "Branch & Lead Allocation", icon: "🏢", badge: "BRANCHES", badgeColor: "#0F766E" },
      { k: "customers", label: "Customers", icon: "🧑‍💼" },
      { k: "users", label: "Staff & Team Access (Users)", icon: "👥" },
      { k: "staff_logins", label: "Staff Login & IP Activity", icon: "🌐", badge: "LIVE", badgeColor: "#06B6D4" },
    ],
  },
  {
    group: "REPORTS & GOVERNANCE",
    items: [
      { k: "api_logs", label: "API Usage & Cost Logs", icon: "⚡", badge: "LIVE", badgeColor: "#10B981" },
      { k: "reports", label: "Download MIS Reports (Reports)", icon: "📄" },
      { k: "audit", label: "Live Audit Logs (Audit)", icon: "🔒", badge: "LIVE", badgeColor: "#10B981" },
    ],
  },
];

// ============================================================================
// Page Titles and Subtitles (Payday Loan Admin)
// ============================================================================
export const PAGE_TITLES: Record<string, { title: string; sub: string }> = {
  dashboard: { title: "Admin Dashboard", sub: "Friendly Salary · Portfolio overview & real-time status" },
  live_status: { title: "Live Operations Action Tracker", sub: "Real-time monitoring for Panel Holds, Due Follow-ups & Customer Document Requests across all teams" },
  action_tracker: { title: "Live Operations Action Tracker", sub: "Real-time monitoring for Panel Holds, Due Follow-ups & Customer Document Requests across all teams" },
  "live-tracker": { title: "Live Operations Action Tracker", sub: "Real-time monitoring for Panel Holds, Due Follow-ups & Customer Document Requests across all teams" },
  telecaller: { title: "Telecalling & Leads (Telecaller)", sub: "Incoming leads, calling awaitings, customer follow-ups & notes" },
  credit: { title: "Credit Underwriting & Verification (Credit)", sub: "KYC verification (Aadhaar/PAN), income appraisal, salary slip authenticity & fraud checks" },
  fcu: { title: "Credit Underwriting & Verification (Credit)", sub: "KYC verification (Aadhaar/PAN), income appraisal, salary slip authenticity & fraud checks" },
  field: { title: "Field Verification (Field)", sub: "Residential & workplace physical verification and geo-tag check" },
  sanction: { title: "Sanction Team Desk (Sanction)", sub: "Credit Appraisal Memo (CAM), CIBIL bureau evaluation, loan amount sanctioning & approval letter" },
  underwriting: { title: "Credit Underwriting & Verification (Credit)", sub: "KYC verification (Aadhaar/PAN), income appraisal, salary slip authenticity & fraud checks" },
  rejected_loans: { title: "Rejected Applications Desk (Rejected)", sub: "Rejection records by BRE / Credit / Sanction with root causes & restore options" },
  disbursement: { title: "Money Payouts & Disbursals (Disbursement)", sub: "Process approved loan transfers to customer bank accounts with UTR recording" },
  accountant: { title: "Accounts & Disbursal (Accounts)", sub: "Bank account verification, eNACH mandate, payout execution, UTR recording & settlements" },
  accounts: { title: "Accounts & Disbursal (Accounts)", sub: "Bank account verification, eNACH mandate, payout execution, UTR recording & settlements" },
  loans: { title: "Active Loans", sub: "Running payday loans, daily interest accrual, tenure days & repayment schedules" },
  closed_loans: { title: "Closed Loans", sub: "Fully settled & repaid payday loans and closure records" },
  "closed-loans": { title: "Closed Loans", sub: "Fully settled & repaid payday loans and closure records" },
  reloans: { title: "Reloans & Renewal Desk", sub: "Multi-cycle repeat loans (R1, R2, R3+), customer loan chains & retention analytics" },
  "repeat-loans": { title: "Reloans & Renewal Desk", sub: "Multi-cycle repeat loans (R1, R2, R3+), customer loan chains & retention analytics" },
  "loans/reloans": { title: "Reloans & Renewal Desk", sub: "Multi-cycle repeat loans (R1, R2, R3+), customer loan chains & retention analytics" },
  collection: { title: "Collection Team (Collection)", sub: "Overdue DPD buckets (1-30, 31-60, 60+), PTP tracking, call logs & field recovery" },
  collection_manager: { title: "Collection Manager Desk (Manager)", sub: "Collection supervisory desk, portfolio recovery allocation, overdue monitoring & supervisor controls" },
  "collection-manager": { title: "Collection Manager Desk (Manager)", sub: "Collection supervisory desk, portfolio recovery allocation, overdue monitoring & supervisor controls" },
  branches: { title: "Branch & Lead Distribution Management", sub: "Admin control of branch lead quotas, automatic zero-fallback distribution & team hierarchies" },
  customers: { title: "Customers", sub: "All customer records, KYC documents, loan history & profiles" },
  dsa: { title: "Partner Agents (DSA)", sub: "Channel partner onboarding, sourced leads, payout settlements & commissions" },
  users: { title: "Staff & Team Management (Users)", sub: "Role permissions, employee accounts & password management" },
  staff_logins: { title: "Staff Login & Session Activity", sub: "Live employee access logs, IP tracking, device telemetry & multi-role presence monitoring" },
  "staff-logins": { title: "Staff Login & Session Activity", sub: "Live employee access logs, IP tracking, device telemetry & multi-role presence monitoring" },
  "staff-activity": { title: "Staff Login & Session Activity", sub: "Live employee access logs, IP tracking, device telemetry & multi-role presence monitoring" },
  api_logs: { title: "API Usage & Cost Logs", sub: "Real-time gateway tracking, reconciliation & per-service financial breakdown" },
  "api-logs": { title: "API Usage & Cost Logs", sub: "Real-time gateway tracking, reconciliation & per-service financial breakdown" },
  reports: { title: "Download MIS Reports (Reports)", sub: "Customizable date range MIS, daily disbursal, collection efficiency & DPD aging exports" },
  audit: { title: "Staff Audit Logs & History (Audit)", sub: "Complete tamper-evident log of all employee actions, status edits & overrides" },
};


// ============================================================================
// Panel Meta Data (Theme & UI Tokens)
// ============================================================================
export const PANEL_META: Record<
  string,
  {
    label: string;
    icon: string;
    color: string;
    desc: string;
  }
> = {
  telecaller: {
    label: "Calling Team",
    icon: "📞",
    color: "#0d9488",
    desc: "First contact point for incoming customer leads, basic details & call notes.",
  },
  credit: {
    label: "Credit Underwriting",
    icon: "🔎",
    color: "#0f766e",
    desc: "Verify KYC, PAN, Aadhaar, salary slips, bank statements & fraud prevention.",
  },
  fcu: {
    label: "Credit Underwriting",
    icon: "🔎",
    color: "#0f766e",
    desc: "Verify KYC, PAN, Aadhaar, salary slips, bank statements & fraud prevention.",
  },
  field: {
    label: "Field Visit",
    icon: "🗺️",
    color: "#0f766e",
    desc: "Physical visit to applicant home address and office location.",
  },
  sanction: {
    label: "Sanction Team",
    icon: "🏦",
    color: "#042f2e",
    desc: "CAM Appraisal Memo, CIBIL score check, loan limit sanctioning & final approval letter.",
  },
  disbursement: {
    label: "Money Payout",
    icon: "💸",
    color: "#0d9488",
    desc: "Send approved loan money to customer bank account and record UTR numbers.",
  },
  accountant: {
    label: "Accounts & Payments",
    icon: "🧾",
    color: "#0f766e",
    desc: "Bank account transfers, customer payment matches & fees accounts.",
  },
  accounts: {
    label: "Accounts & Payments",
    icon: "🧾",
    color: "#0f766e",
    desc: "Bank account transfers, customer payment matches & fees accounts.",
  },
  collection: {
    label: "Collection Team",
    icon: "📞",
    color: "#E11D48",
    desc: "Follow up on late payments, send reminders & recover overdue amounts.",
  },
  collection_manager: {
    label: "Collection Manager",
    icon: "⚖️",
    color: "#9A3412",
    desc: "Supervisory oversight of collection officers, portfolio risk allocation & recovery management.",
  },
  dsa: {
    label: "Partner Agents",
    icon: "🤝",
    color: "#BE185D",
    desc: "DSA partner agents, leads brought by them & their commission payouts.",
  },
};

// ============================================================================
// Official Credit Underwriting & Sanction Team Status Enums & Definitions
// ============================================================================
export const CREDIT_STATUS_ENUMS = [
  "SENT_TO_CREDIT",
  "CREDIT_PENDING",
  "CREDIT_IN_PROGRESS",
  "CREDIT_APPROVED",
  "CREDIT_REJECTED",
  "CREDIT_HOLD",
  "SENT_TO_SANCTION",
  "SANCTION_HOLD",
  "SENT_TO_CREDIT_BY_SANCTION",
] as const;

export type CreditStatusEnum = typeof CREDIT_STATUS_ENUMS[number];
export const FCU_STATUS_ENUMS = CREDIT_STATUS_ENUMS; // Backward-compatibility
export type FCUStatusEnum = CreditStatusEnum;

export const CREDIT_STATUS_DEFINITIONS = [
  { key: "SENT_TO_CREDIT", label: "SENT TO CREDIT 📥", name: "Sent To Credit", color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE", desc: "Incoming cases queued for credit verification & document review" },
  { key: "CREDIT_PENDING", label: "CREDIT PENDING ⏳", name: "Credit Pending", color: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", desc: "Awaiting initial review by assigned Credit Underwriter" },
  { key: "CREDIT_IN_PROGRESS", label: "CREDIT IN PROGRESS 🔍", name: "Credit In Progress", color: "#7C3AED", bg: "#F5F3FF", border: "#DDD6FE", desc: "Underwriter verifying PAN, Aadhaar, salary slips & company details" },
  { key: "CREDIT_HOLD", label: "CREDIT HOLD ⏸️", name: "Credit Hold", color: "#D97706", bg: "#FEF3C7", border: "#FDE68A", desc: "Held awaiting customer document clarity or additional KYC proof" },
  { key: "CREDIT_APPROVED", label: "CREDIT APPROVED ✓", name: "Credit Approved", color: "#059669", bg: "#ECFDF5", border: "#A7F3D0", desc: "Passed document & income verification, cleared for Sanction" },
  { key: "CREDIT_REJECTED", label: "CREDIT REJECTED ✕", name: "Credit Rejected", color: "#DC2626", bg: "#FEF2F2", border: "#FECACA", desc: "Declined due to forged docs, fake employer or fraud" },
  { key: "SENT_TO_SANCTION", label: "SENT TO SANCTION 🚀", name: "Sent To Sanction", color: "#10B981", bg: "#ECFDF5", border: "#A7F3D0", desc: "Approved by Credit Desk and forwarded to Sanction Team" },
  { key: "SANCTION_HOLD", label: "SANCTION HOLD ⏸️", name: "Sanction Hold", color: "#EA580C", bg: "#FFF7ED", border: "#FFEDD5", desc: "Held by Sanction Team for appraisal or policy clarification" },
  { key: "SENT_TO_CREDIT_BY_SANCTION", label: "RETURNED BY SANCTION 🔄", name: "Returned By Sanction", color: "#D97706", bg: "#FFFBEB", border: "#FDE68A", desc: "Returned by Sanction Desk for re-verification" },
] as const;

export const FCU_STATUS_DEFINITIONS = CREDIT_STATUS_DEFINITIONS; // Backward-compatibility alias

