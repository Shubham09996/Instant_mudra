export * from "./types/index";

export type ManagerTab = "overview" | "telecaller" | "fcu" | "credit";

export type TimeframeKey = "today" | "yesterday" | "this_week" | "this_month" | "previous_month" | "this_year" | "total" | string;

export interface DashboardStats {
  totalLeads: number;
  totalLoans: number;
  totalDisbursed: number;
  totalPrincipal: number;
  totalOutstanding: number;
  totalRepayable: number;
  totalCollected: number;
  activeLoansCount: number;
}

export interface ActivityLog {
  id: string | number;
  action: string;
  details: string;
  user: string;
  time: string;
  status?: string;
}

export interface StaffMember {
  id: string;
  dbId?: number;
  name: string;
  email: string;
  phone: string;
  status: "Active" | "Locked" | "Disabled";
  cases: number;
  assigned?: number;
  closed: number;
  lastLogin: string;
  lastActive?: string;
  joined?: string;
  perf: number;
  panel: "telecaller" | "fcu" | "credit" | string;
  isOnline?: boolean;
  isIdle?: boolean;
  isOffline?: boolean;
  presenceStatus?: string;
  callsToday?: number;
  sentToCredit?: number;
  hold?: number;
  rejected?: number;
  toCredit?: number;
  pending?: number;
  disbursed?: number;
  camSaved?: number;
}

export interface TelecallerLead {
  id: string;
  userId?: number | string;
  leadNumber: string;
  appNumber?: string;
  name?: string;
  customerName: string;
  mobile: string;
  email?: string;
  requestedAmount: number;
  loanAmount?: number;
  loanPurpose?: string;
  appliedDate: string;
  createdAt?: string;
  telecallerId?: number | string | null;
  telecallerName: string;
  stage: string;
  disposition?: string;
  lastRemarks?: string;
  lastActivity?: string;
  pan?: string;
  panVerified?: boolean;
  aadhaar?: string;
  aadhaarVerified?: boolean;
  salary?: number;
  employer?: string;
  city?: string;
  state?: string;
}

export interface FcuCase {
  id: string;
  workflowId?: number | string;
  applicationId?: number | string;
  appNumber?: string;
  userId?: number | string;
  leadId: string;
  leadNumber?: string;
  name?: string;
  customerName: string;
  mobile: string;
  email?: string;
  requestedAmount: number;
  loanAmount?: number;
  date: string;
  createdAt?: string;
  reviewedBy?: number | string | null;
  officerName: string;
  stage: string;
  rawStatus?: string;
  currentStage?: string;
  fcuStatus?: string;
  fcuCategory?: "SENT_TO_FCU" | "FCU_HOLD" | "FCU_APPROVED" | "DISBURSED" | "FCU_REJECTED" | string;
  fcuRemarks?: string;
  panStatus?: "VERIFIED" | "PENDING" | "REJECTED" | string;
  panVerified?: boolean;
  aadhaarStatus?: "VERIFIED" | "PENDING" | "REJECTED" | string;
  aadhaarVerified?: boolean;
  salarySlipStatus?: "VERIFIED" | "PENDING" | "REJECTED" | string;
  bankStatementStatus?: "VERIFIED" | "PENDING" | "REJECTED" | string;
  cibilScore?: number | string;
  fieldStatus?: string;
  lastRemarks?: string;
  lastActivity?: string;
  pan?: string;
  aadhaar?: string;
  employer?: string;
  salary?: number;
  city?: string;
}

export interface CreditCase {
  id: string;
  workflowId?: number | string;
  applicationId?: number | string;
  appNumber?: string;
  userId?: number | string;
  leadId: string;
  leadNumber?: string;
  name?: string;
  customerName: string;
  mobile: string;
  email?: string;
  monthlySalary: number;
  salary?: number;
  cibilScore: number;
  cibilGrade?: string;
  experianScore?: number | null;
  crifScore?: number | null;
  requestedAmount: number;
  loanAmount?: number;
  approvedAmount?: number;
  loanPurpose?: string;
  date: string;
  createdAt?: string;
  creditManagerId?: number | string | null;
  underwriterName: string;
  creditManagerName?: string;
  stage: string;
  category?: "PENDING" | "APPROVED" | "REJECTED" | string;
  rawStatus?: string;
  lastRemarks?: string;
  lastActivity?: string;
  pan?: string;
  aadhaar?: string;
  employer?: string;
  city?: string;
}

export interface ReassignModalData {
  isOpen: boolean;
  panel: "telecaller" | "fcu" | "credit";
  caseId?: string | null;
  caseTitle?: string;
  currentOfficerName?: string;
  currentOfficerId?: string | number | null;
}

export interface TelecallerCommandCenterData {
  roster: StaffMember[];
  staff: StaffMember[];
  queue: TelecallerLead[];
  leads: TelecallerLead[];
  activityLogs: ActivityLog[];
  summary: {
    totalLeads: number;
    freshLeads: number;
    inProgress: number;
    qualifiedLeads: number;
    activeCallers: number;
    onlineCallers: number;
    unassignedLeads: number;
    activeAgents?: number;
    totalAgents?: number;
  };
}

export interface FcuCommandCenterData {
  roster: StaffMember[];
  staff: StaffMember[];
  queue: FcuCase[];
  cases: FcuCase[];
  activityLogs: ActivityLog[];
  summary: {
    totalCases: number;
    currentlyInFcu: number;
    sentToFcu: number;
    fcuHold: number;
    passedLeads: number;
    fcuApproved: number;
    disbursed: number;
    fcuRejected: number;
    perfRate: number;
    activeOfficers: number;
    totalOfficers: number;
  };
  leadMetrics?: {
    totalLeads: number;
    currentlyInFcu: number;
    passedLeads: number;
    fcuApproved: number;
    disbursed: number;
    fcuHold: number;
    sentToFcu: number;
    fcuRejected: number;
    perfRate: number;
    tabs: Record<string, number>;
  };
}

export interface CreditCommandCenterData {
  roster: StaffMember[];
  staff: StaffMember[];
  queue: CreditCase[];
  cases: CreditCase[];
  activityLogs: ActivityLog[];
  summary: {
    totalCases: number;
    sentToCredit: number;
    hold: number;
    approved: number;
    rejected: number;
    activeUnderwriters: number;
    totalUnderwriters: number;
  };
}
