export type Page =
  | "dashboard" | "action_tracker" | "live_status" | "live_tracker" | "live-tracker" | "search" | "users" | "branches" | "customers" | "applications" | "loans" | "closed_loans" | "reloans" | "repeat_loans" | "repeat-loans" | "rejected_loans"
  | "telecaller" | "telecaller_tracking" | "telecaller_attendance" | "fcu" | "field" | "credit" | "sanction" | "sanction_team" | "sanction-team" | "disbursement" | "accountant" | "collection" | "collection_manager" | "collection-manager" | "dsa"
  | "products" | "pricing" | "workflow" | "documents" | "notifications"
  | "risk" | "integrations" | "reports" | "analytics" | "audit" | "api_logs" | "api-logs" | "staff_logins" | "staff-logins" | "staff_activity" | "staff-activity" | "security" | "settings";

export interface LiveTrackerSummary {
  totalHolds: number;
  telecallerHolds?: number;
  creditHolds?: number;
  sanctionHolds?: number;
  operationsHolds?: number;
  totalFollowups: number;
  pendingFollowups?: number;
  dueFollowups: number;
  todayFollowups?: number;
  completedFollowups?: number;
  totalDocsRequired: number;
  rejectedDocsCount?: number;
  onboardingPendingCount?: number;
  creditDocRequestsCount?: number;
}

export interface HoldCase {
  id: string | number;
  lead_id: string | number;
  lead_number: string;
  customer_name: string;
  mobile: string;
  lead_status: string;
  credit_status?: string | null;
  sanction_status?: string | null;
  requested_amount: number;
  approved_amount: number;
  hold_reason: string;
  updated_at: string;
  created_at: string;
  panel_source: string;
  officer_name: string;
  telecaller_name?: string | null;
  credit_name?: string | null;
  sanction_name?: string | null;
}

export interface FollowupItem {
  id: string;
  panel: string;
  user_id?: number | null;
  lead_id?: string | number | null;
  lead_number: string;
  customer_name: string;
  mobile: string;
  requested_amount?: number;
  lead_status?: string;
  officer_name: string;
  officer_role: string;
  followup_time: string;
  mode: string;
  remarks: string;
  purpose: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface DocRequiredItem {
  id: string;
  doc_id?: number | null;
  request_id?: number | null;
  user_id?: number | null;
  lead_id?: string | number | null;
  lead_number: string;
  customer_name: string;
  mobile: string;
  doc_type: string;
  file_name?: string | null;
  upload_status: string;
  reason: string;
  requirement_type: "REUPLOAD_REQUIRED" | "ONBOARDING_INCOMPLETE" | "DIRECT_REQUEST" | string;
  token?: string | null;
  created_at: string;
  expires_at?: string | null;
}

export interface LiveTrackerData {
  summary: LiveTrackerSummary;
  holds: HoldCase[];
  followups: FollowupItem[];
  docRequests: DocRequiredItem[];
  timestamp: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: "Active" | "Locked" | "Disabled";
  cases: number;
  closed: number;
  lastLogin: string;
  joined: string;
  perf: number;
  panel?: string;
  role?: string;
  branch_id?: number | null;
  branch_name?: string | null;
  branch_code?: string | null;
  team_leader_id?: number | null;
  team_leader_name?: string | null;
  branch_manager_id?: number | null;
  branch_manager_name?: string | null;
}

export interface Customer {
  id: string;
  dbId?: number;
  leadId?: number | string;
  leadNumber?: string;
  appNumber?: string | null;
  loanId?: string | null;
  name: string;
  mobile: string;
  email: string;
  pan: string;
  panName?: string;
  panVerified?: boolean;
  aadhaar: string;
  aadhaarVerified?: boolean;
  address?: string;
  currentAddress?: string | null;
  city: string;
  state?: string;
  pincode?: string;
  branchId?: number | null;
  branchName?: string | null;
  branchCode?: string | null;
  branchCity?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  ipAddress?: string | null;
  deviceModel?: string | null;
  gender?: string;
  dob: string;
  employer: string;
  companyType?: string;
  role?: string;
  officialEmail?: string | null;
  professionalEmail?: string | null;
  emailDomain?: string | null;
  domainAge?: string | null;
  domainAgeYears?: number | null;
  domainCreationDate?: string | null;
  corporateEmailStatus?: string;
  salary: number;
  bankName?: string;
  accountNumber?: string;
  accountNumberFull?: string;
  ifscCode?: string;
  branchName?: string;
  bankVerified?: boolean;
  leadSource?: string;
  referralChannel?: 'Direct' | 'Telecaller' | 'DSA';
  referredByName?: string;
  referralCode?: string | null;
  dsaPartnerName?: string | null;
  dsaAgencyName?: string | null;
  telecallerName?: string | null;
  assignedTelecaller?: string | null;
  creditManagerName?: string | null;
  assignedCreditManager?: string | null;
  status: string;
  telecallerStage?: string;
  rejectionReason?: string | null;
  loans: number;
  closedLoans?: number;
  activeLoans?: number;
  isReloan?: boolean;
  reloanCycle?: string | null;
  cycleTag?: string | null;
  hasPendingReloan?: boolean;
  pendingReloanTag?: string | null;
  pendingReloanStage?: string | null;
  pendingReloanNumber?: string | null;
  pendingReloanAmount?: number;
  loanAmount?: number;
  disbursedAmount?: number;
  outstanding: number;
  requestedAmount?: number;
  loanPurpose?: string;
  apiSpent?: number;
  apiChecksCount?: number;
  isEligibleForApiTracking?: boolean;
  kyc: string;
  risk: string;
  joined: string;
  createdAt?: string;
  created_at?: string;
}

export interface CustomerStats {
  total: number;
  active: number;
  inProgress: number;
  rejected?: number;
  kycVerified: number;
  totalOutstanding: number;
}

export interface CustomerLog {
  id: string;
  ts: string;
  panel: string;
  officer: string;
  empId: string;
  action: string;
  note: string;
  status: string;
  color: string;
  icon: string;
}

export interface Loan {
  id: string;
  cid: string;
  customer: string;
  product: string;
  applied: number;
  approved: number;
  disbursed: number;
  totalPayable?: number;
  accruedDue?: number;
  accruedInterest?: number;
  daysElapsed?: number;
  totalPaid?: number;
  totalWaiver?: number;
  outstanding: number;
  outstandingToday?: number;
  outstandingTotal?: number;
  tenure: string;
  rate: string;
  status: string;
  assigned: string;
  disburseDate: string;
  dueDate: string;
  dpd: number;
  branchId?: number | null;
  branchName?: string | null;
  branchCode?: string | null;
  isReloan?: boolean;
  reloanCycle?: string | null;
  createdAt?: string;
  created_at?: string;
  phone?: string;
  email?: string;
}

export interface ClosedLoanRepayment {
  id: string;
  dbId?: number | string;
  amount: number;
  paymentMethod: string;
  transactionRef: string;
  paymentDate: string;
  paymentTime: string;
  remarks: string;
  proofUrl?: string | null;
  discountAmount?: number;
  waiverAmount?: number;
  status: string;
}

export interface ClosedLoan {
  id: string;
  dbId?: number | string;
  loanDbId?: number | string;
  leadDbId?: number | string;
  leadNumber?: string;
  cid: string;
  userId?: number | string;
  customer: string;
  phone: string;
  email: string;
  product: string;
  cycleTag?: string;
  isReloan?: boolean;
  reloanCycle?: string | null;
  principal: number;
  processingFee?: number;
  gst?: number;
  disbursed: number;
  rate: string;
  dailyRatePercent?: number;
  tenure: string;
  tenureDays?: number;
  disburseDate: string;
  disburseTime?: string;
  dueDate?: string;
  dueDateTime?: string;
  closedDate: string;
  closedTime?: string;
  daysElapsed?: number;
  maturityPayable?: number;
  accruedInterest?: number;
  accruedDue?: number;
  totalPaid: number;
  outstanding?: number;
  interestEarned: number;
  interestSaved?: number;
  discountGiven?: number;
  waiverGiven?: number;
  totalBenefitGiven?: number;
  closureType: string;
  closureTypeBadge?: string;
  status: string;
  closedOfficer: string;
  repaymentTrack?: string;
  dpd?: number;
  nocStatus: string;
  nocNumber: string;
  nocIssuedAt: string;
  bankReference?: string;
  paymentMethod?: string;
  paymentRemarks?: string;
  proofUrl?: string | null;
  repayments?: ClosedLoanRepayment[];
  createdAt?: string;

  // Exact 28 Canonical Institutional Closed Loan Ledger Fields
  leadId?: number | string;
  stateName?: string;
  cityName?: string;
  loanNo?: string;
  customerName?: string;
  pancard?: string;
  userType?: string;
  loanAmount?: number;
  loanRepayAmount?: number;
  roi?: number;
  loanDisburseDate?: string;
  loanRepayDate?: string;
  dateOfReceive?: string;
  loanStatus?: string;
  paymentMode?: string;
  discount?: number;
  totalReceivedAmount?: number;
  recoveryBy?: string;
  recoveryDate?: string;
  verifiedBy?: string;
  verifiedDate?: string;
  companyAccount?: string;
  refrenceNumber?: string;
  remark?: string;
  noc?: string;
  nocSentBy?: string;
  nocSentDateTime?: string;
}

export interface PreviousLoanRecord {
  loanId: string;
  leadNumber: string;
  cycleLabel: string;
  cycleTag: string;
  cycleIndex: number;
  principal?: number;
  sanctionAmount?: number;
  disbursedAmount: number;
  totalPaid: number;
  waivedAmount?: number;
  tenurePayable?: number;
  accruedDue?: number;
  accruedInterest?: number;
  daysElapsed?: number;
  roiDaily?: number;
  tenure: string;
  roi: string;
  disbursedDate: string;
  closedDate: string;
  repaymentStatus: string;
  repaymentScore: string;
  dpd: number;
  nocNumber: string;
  officer: string;
}

export interface ReloanItem {
  id: string;
  dbId: number;
  leadNumber: string;
  userId: number;
  cid: string;
  borrower: string;
  phone: string;
  email: string;
  pan: string;
  city: string;
  state: string;
  employer: string;
  salary: number;
  cycleTag: string; // 'R1', 'R2', 'R3', 'R4'
  cycleNumber: number; // 1, 2, 3
  isReloan: boolean;
  totalCompletedCycles: number;
  requestedAmount: number;
  approvedAmount: number;
  disbursedAmount: number;
  totalPayable?: number;
  accruedDue?: number;
  accruedInterest?: number;
  daysElapsed?: number;
  totalPaid?: number;
  outstanding?: number;
  outstandingToday?: number;
  outstandingTotal?: number;
  dpd?: number;
  tenure: string;
  rate: string;
  status: string;
  lifecycleStage: string;
  repaymentTrack: string;
  assignedTelecaller: string;
  assignedCredit: string;
  sourcingChannel: string;
  disburseDate: string;
  dueDate: string;
  createdAt: string;
  creditLimitBoost?: string;
  previousLoans: PreviousLoanRecord[];
}

export interface ReloanStats {
  totalReloans: number;
  totalReloanAmount: number;
  r1Count: number;
  r1Amount: number;
  r2Count: number;
  r2Amount: number;
  r3PlusCount: number;
  r3PlusAmount: number;
  activeCount: number;
  closedCount: number;
  onTimeRepaymentRate: number;
  avgTicketSize: number;
  avgTenure: string;
}

export interface RejectedLoanStats {
  total: number;
  systemCount: number;
  panelCount: number;
  officerCount: number;
  fraudCount: number;
  permanentBanCount: number;
  allTimeTotal?: number;
}

export interface RejectedLoan {
  id: string;
  dbId: number;
  userId: number;
  leadNumber: string;
  applicationNumber: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  pan: string;
  panVerified: boolean;
  aadhaar: string;
  aadhaarVerified: boolean;
  city: string;
  pincode: string;
  companyName: string;
  monthlyIncome: number;
  requestedAmount: number;
  loanPurpose: string;
  branchId?: number | string | null;
  branchName?: string | null;
  branchCode?: string | null;
  branchCity?: string | null;
  rejectionCategory: "SYSTEM" | "PANEL" | "OFFICER";
  category?: "SYSTEM" | "PANEL" | "OFFICER";
  panelKey: "system" | "telecaller" | "fcu" | "field" | "credit" | "accountant" | "collection" | "dsa" | "admin";
  panelName: string;
  employeeName: string;
  employeeRole: string;
  employeeEmail: string;
  employeePhone: string;
  employeeId: string;
  reasons: string[];
  remarks: string;
  fraudStatus: "NOT_FRAUD" | "REPORT_FRAUD";
  isPermanentBan: boolean;
  canReapplyAfter: string;
  rejectedAt: string;
  rawRejectedAt?: string;
  rejectedDateKey?: string | null;
  waNotificationSent: boolean;
  sourceTable: string;
}

export interface DSAPartner {
  id: string;
  dbId: number;
  dsaCode: string;
  name: string;
  agencyName: string;
  email: string;
  phone: string;
  role: string;
  status: "PENDING" | "ACTIVE" | "REJECTED" | "LOCKED" | "SUSPENDED";
  panNumber: string;
  gstNumber: string;
  city: string;
  state: string;
  pincode: string;
  address: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankName: string;
  bankBranch: string;
  bankAccountHolder: string;
  bankAccountType: "Savings" | "Current";
  billingCycleDays: number;
  commissionPercentage: number;
  rejectionReason: string | null;
  rejectionRemarks: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  createdAt: string;
  rawCreatedAt?: string;
  sourcedLeadsCount: number;
  sourcedBookAmount: number;
  disbursedAmount: number;
  earnedCommission: number;
  totalPaid?: number;
}

export interface DSAStats {
  total: number;
  pendingCount: number;
  activeCount: number;
  rejectedCount: number;
  lockedCount: number;
  totalSourcedBook: number;
  totalDisbursedBook: number;
  totalCommissionEarned: number;
  totalPayoutsTransferred?: number;
  totalCommissionDisbursed?: number;
}

export interface Application {
  id: string;
  customer: string;
  mobile: string;
  amount: number;
  product: string;
  stage: string;
  assigned: string;
  applied: string;
  status: string;
}

export interface AuditLog {
  id: string;
  action: string;
  module: string;
  target: string;
  detail: string;
  ip: string;
  time: string;
}

export interface PanelMetaItem {
  label: string;
  icon: string;
  color: string;
  desc: string;
  kpis: { label: string; value: string; alert?: boolean }[];
  caseHeaders: string[];
  caseRows: string[][];
}

export interface NavItem {
  k: Page;
  icon: string;
  label: string;
  badge?: string;
  badgeColor?: string;
}

export interface NavGroup {
  group: string;
  badge?: string;
  badgeColor?: string;
  items: NavItem[];
}

export interface ApiLogItem {
  id: string;
  dbId: number;
  requestId: string;
  moduleStage: 'ONBOARDING' | 'TELECALLER' | 'FCU' | 'CREDIT' | 'ACCOUNTANT' | 'SYSTEM' | string;
  apiCategory: string;
  apiName: string;
  serviceProvider: string;
  userId?: number | null;
  leadId?: string | null;
  appId?: string | null;
  customerName?: string | null;
  customerMobile?: string | null;
  customerLabel?: string;
  callerName: string;
  callerRole: string;
  callerIp: string;
  httpMethod: string;
  endpointUrl: string;
  responseStatusCode: number;
  status: 'SUCCESS' | 'FAILED' | 'TIMEOUT' | 'ERROR' | string;
  errorMessage?: string | null;
  baseCost: number;
  unitCost: number;
  gstCost: number;
  executionTimeMs: number;
  time: string;
  timeAgo: string;
  dateGroup: string;
  dateKey: string;
  rawTime: string;
  requestPayload?: any;
  responsePayload?: any;
}

export interface ApiModuleCostSummary {
  hits: number;
  baseCost: number;
  cost: number;
  gstCost: number;
  successHits: number;
  failedHits: number;
  sharePct: string;
}

export interface ApiSummaryStats {
  today: { hits: number; baseCost: number; cost: number; gstCost: number };
  yesterday: { hits: number; baseCost: number; cost: number; gstCost: number };
  thisWeek: { hits: number; baseCost: number; cost: number; gstCost: number };
  thisMonth: { hits: number; baseCost: number; cost: number; gstCost: number };
  thisYear: { hits: number; baseCost: number; cost: number; gstCost: number };
  allTime: { hits: number; baseCost: number; cost: number; gstCost: number };
  filtered: {
    timeframe: string;
    startDate: string;
    endDate: string;
    totalHits: number;
    totalBaseCost: number;
    totalCost: number;
    totalGst: number;
    successHits: number;
    failedHits: number;
    failedCost: number;
    successRate: number;
    avgCostPerUser: number;
    distinctUsers: number;
    avgLatencyMs: number;
  };
  modules: {
    onboarding: ApiModuleCostSummary;
    telecaller: ApiModuleCostSummary;
    fcu: ApiModuleCostSummary;
    sanction?: ApiModuleCostSummary;
    credit: ApiModuleCostSummary;
    accountant?: ApiModuleCostSummary;
    system?: ApiModuleCostSummary;
  };
  rejectedAccounts?: {
    accountsCount: number;
    totalChecks: number;
    baseSpent: number;
    gstSpent: number;
    totalSpent: number;
    sharePct: number;
    avgPerLead?: number;
    services?: Array<{
      apiName: string;
      moduleStage: string;
      baseRate: number;
      gstRate: number;
      totalRate: number;
      checksDone: number;
      baseSpent: number;
      gstSpent: number;
      totalSpent: number;
    }>;
  };
  benchmark?: {
    onboardingBase: number;
    onboardingWithGst: number;
    telecallerBase: number;
    telecallerWithGst: number;
    fcuBase: number;
    fcuWithGst: number;
    sanctionBase?: number;
    sanctionWithGst?: number;
    creditBase: number;
    creditWithGst: number;
    totalBasePerCustomer: number;
    totalWithGstPerCustomer: number;
  };
}

export interface ApiRateCardItem {
  id: number;
  apiName: string;
  apiCategory: string;
  moduleStage: string;
  serviceProvider: string;
  baseCostInr: number;
  gstPct: number;
  defaultCostInr: number;
  isActive: boolean;
  description?: string;
  updatedAt?: string;
}

export interface ApiServiceBreakdown {
  apiName: string;
  apiCategory: string;
  moduleStage: string;
  serviceProvider: string;
  baseCost: number;
  unitCost: number;
  gstPct: number;
  totalHits: number;
  totalBaseCost: number;
  totalCost: number;
  totalGstCost: number;
  successHits: number;
  failedHits: number;
  successRate: number;
  avgLatencyMs: number;
}
