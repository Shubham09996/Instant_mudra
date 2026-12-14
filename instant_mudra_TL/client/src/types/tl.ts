export type StaffRole =
  | 'TEAM_LEADER'
  | 'TELECALLER'
  | 'CREDIT'
  | 'SANCTION'
  | 'FIELD'
  | 'COLLECTION'
  | 'ACCOUNTANT'
  | 'ADMIN';

export type LiveStatus = 'ONLINE' | 'IDLE' | 'OFFLINE' | 'ON_BREAK';

export interface ActiveBreakInfo {
  id: number;
  telecaller_id?: number;
  break_type: string;
  reason?: string;
  start_time: string;
  end_time?: string | null;
  duration_seconds?: number;
  elapsed_seconds?: number;
  user_name?: string;
  role?: string;
  status?: string;
}

export interface BreakSummaryToday {
  totalCount: number;
  totalSeconds: number;
  totalMinutes: number;
}

export interface StaffSessionInfo {
  sessionId?: number;
  loginAt: string | null;
  lastHeartbeatAt: string | null;
  activeMinutes: number;
  idleMinutes: number;
  ipAddress?: string;
  deviceInfo?: string;
}

export interface TelecallerMetrics {
  assignedLeads: number;
  pendingLeads: number;
  inProgressLeads: number;
  convertedLeads: number;
  callsToday: number;
  talktimeMinutes: number;
  interested: number;
  rnr: number;
  callbacks: number;
}

export interface UnderwritingMetrics {
  verifiedCount: number;
  clearedCases?: number;
  flaggedFraud: number;
  clearVerified: number;
  pendingQueue: number;
  avgTatMinutes: number;
  rejectedCount?: number;
}

export type FcuMetrics = UnderwritingMetrics;

export interface CreditMetrics {
  camsGenerated: number;
  approvedCount: number;
  sanctionAmount: number;
  pendingQueue: number;
}

export interface CollectionMetrics {
  assignedCases: number;
  totalDue: number;
  recoveredCash: number;
  ptpToday: number;
}

export interface AccountsMetrics {
  disbursedCount: number;
  disbursedAmount: number;
  pendingPayouts: number;
}

export interface StaffFunnelMetrics {
  period?: string;
  startDate?: string | null;
  endDate?: string | null;
  startStage?: 'RM' | 'CREDIT' | 'SANCTION' | 'ACCOUNTS' | 'COLLECTION';
  rmCases?: number;
  sentToCredit?: number;
  sentToSanction?: number;
  disbursed: number;
  creditCases?: number;
  sanctionCases?: number;
  approvedCases?: number;
  creditConversionRate?: number;
  sanctionConversionRate?: number;
  disbursedConversionRate?: number;
  approvedConversionRate?: number;
}

export interface StaffFunnelSummary {
  period?: string;
  startDate?: string | null;
  endDate?: string | null;
  totalRmCases: number;
  totalSentToCredit: number;
  totalSentToSanction: number;
  totalDisbursed: number;
  overallConversionRate: number;
}

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  status: string;
  branchId: number;
  branchName?: string;
  branchCode?: string;
  liveStatus: LiveStatus;
  activeBreak?: ActiveBreakInfo | null;
  breaksToday?: BreakSummaryToday;
  funnel?: StaffFunnelMetrics;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  session: StaffSessionInfo;
  metrics: Partial<
    TelecallerMetrics &
    FcuMetrics &
    CreditMetrics &
    CollectionMetrics &
    AccountsMetrics
  >;
  [key: string]: any;
}

export interface BranchInfo {
  id: number;
  name: string;
  code: string;
  city?: string;
  state?: string;
}

export interface TlOverviewData {
  branch: BranchInfo;
  workforce: {
    totalStaff: number;
    online: number;
    idle: number;
    offline: number;
    departments: {
      telecalling: number;
      credit: number;
      sanction: number;
      collection: number;
      accounts: number;
    };
  };
  pipeline: {
    totalLeads: number;
    callingQueue: number;
    creditQueue: number;
    sanctionQueue: number;
    accountsQueue: number;
    disbursedCount: number;
    rejectedCount: number;
    totalDisbursedAmount: number;
    totalRequestedAmount: number;
    freshOnboardingCount?: number;
    unassignedOnboardingCount?: number;
    onboardingPendingCount?: number;
    unassignedOnboardingPendingCount?: number;
    conversionRate?: number;
  };
  collections: {
    totalCases: number;
    totalOutstanding: number;
    totalRecovered: number;
    ptpTodayCount: number;
    dpdBuckets: {
      dpd1_30: number;
      dpd31_60: number;
      dpd60_plus: number;
    };
  };
  [key: string]: any;
}

export interface AttendanceRecord {
  staffId: number;
  name: string;
  email: string;
  role: string;
  phone: string;
  staffStatus: string;
  loginAt: string | null;
  logoutAt: string | null;
  lastActiveAt: string | null;
  activeMinutes: number;
  idleMinutes: number;
  sessionStatus: 'ONLINE' | 'IDLE' | 'OFFLINE' | 'PRESENT' | 'ON_BREAK';
  activeBreak?: ActiveBreakInfo | null;
  breaksCount?: number;
  breaksMinutes?: number;
  ipAddress: string;
  deviceInfo: string;
  punchLocation: string;
  workingHours: number;
}

export interface PanelAssignmentOfficer {
  id?: number | null;
  name: string;
  role?: string;
  email?: string;
  phone?: string;
  status?: string;
  assignedAt?: string | null;
}

export interface PanelAssignments {
  telecaller: PanelAssignmentOfficer;
  credit: PanelAssignmentOfficer;
  sanction: PanelAssignmentOfficer;
  accounts: {
    status: string;
    disbursedAmount?: number | null;
    disbursedAt?: string | null;
    processedBy?: string;
  };
  collection: PanelAssignmentOfficer;
}

export interface LeadItem {
  id: number;
  leadId: number;
  userId?: number;
  leadNumber: string;
  customerName: string;
  mobile: string;
  mobileNumber?: string;
  email: string;
  panNumber: string;
  income: number;
  requestedAmount: number;
  loanAmount?: number;
  approvedAmount: number | null;
  disbursedAmount: number | null;
  stage: string;
  status: string;
  currentStage?: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assignedTo: number | null;
  assignedToName: string;
  assignedTelecallerId?: number | null;
  assignedTelecallerName?: string;
  assignedToEmail?: string;
  assignedToRole?: string;
  // Multi-Panel Ownership
  panelAssignments?: PanelAssignments;
  creditAssignedToName?: string;
  creditAssignedTo?: number | string | null;
  creditStatus?: string;
  // Rejection & Cooling Period
  rejection?: {
    reason: string;
    remarks?: string;
    canReapplyAfter?: string | null;
    isPermanentBan?: boolean;
    fraudStatus?: string | null;
    rejectedAt?: string | null;
    rejectedByName?: string | null;
  } | null;
  canReapplyAfter?: string | null;
  isPermanentBan?: boolean;
  rejectionReason?: string | null;
  rejectionRemarks?: string | null;
  rejectedAt?: string | null;
  rejectedByName?: string | null;
  sanctionAssignedToName?: string;
  sanctionAssignedTo?: number | string | null;
  sanctionStatus?: string;
  accountsStatus?: string;
  disbursalStatus?: string;
  actualDisbursedAmount?: number | null;
  actualDisbursedAt?: string | null;
  accountsOfficerName?: string;
  collectionOfficerName?: string;
  collectionAssignedTo?: number | string | null;
  collectionStatus?: string;
  isOnboarded?: boolean;
  onboardingCompleted?: boolean;
  onboardingStatus?: string;
  employmentType?: string;
  employerName?: string;
  hasSelfie?: boolean;
  isFreshOnboarding?: boolean;
  isReloan?: boolean;
  reloanTag?: string;
  dsaAgent?: string;
  city?: string;
  isStagnant?: boolean;
  hoursUntouched?: number;
  lastContact?: string | null;
  lastContactAt?: string | null;
  lastAction?: string | null;
  lastDisposition?: string | null;
  nextFollowupAt?: string | null;
  nextFollowupRemarks?: string | null;
  isTrulyUntouched?: boolean;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface LeadsPaginationResponse {
  leads: LeadItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface LeaderboardItem {
  rank: number;
  deptRank?: number;
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: string;
  department?: string;
  departmentName?: string;
  branchId?: number;
  branchName?: string;
  liveStatus?: 'ONLINE' | 'IDLE' | 'OFFLINE';
  activeMinutes?: number;
  performanceScore?: number;
  score: number;
  badge?: 'GOLD' | 'SILVER' | 'BRONZE' | 'STAR_ACHIEVER' | 'TOP_PERFORMER';
  metrics?: {
    primaryStatLabel?: string;
    primaryStatValue?: string;
    secondaryStatLabel?: string;
    secondaryStatValue?: string;
    [key: string]: any;
  };
  leadsProcessed: number;
  conversions: number;
  conversionRate: number;
  disbursedAmountToday?: number;
  disbursedCountToday?: number;
  sentToCreditToday?: number;
  callsToday?: number;
  avgTatMinutes?: number;
  [key: string]: any;
}

export type FloorLeaderboardItem = LeaderboardItem;

export interface FloorLeaderboardResponse {
  summary?: {
    totalOfficers: number;
    totalProcessed: number;
    totalConverted: number;
    totalDisbursedAmount: number;
    floorConversionRate: number;
    activeNowCount: number;
    period?: string;
    [key: string]: any;
  };
  champions?: {
    overallChampion?: LeaderboardItem | null;
    callChampion?: LeaderboardItem | null;
    creditChampion?: LeaderboardItem | null;
    sanctionChampion?: LeaderboardItem | null;
    collectionChampion?: LeaderboardItem | null;
    accountsChampion?: LeaderboardItem | null;
    topDisburser?: LeaderboardItem | null;
    [key: string]: any;
  };
  departments?: {
    all: LeaderboardItem[];
    telecalling: LeaderboardItem[];
    credit: LeaderboardItem[];
    sanction: LeaderboardItem[];
    collection: LeaderboardItem[];
    accounts: LeaderboardItem[];
    [key: string]: any;
  };
  leaderboard?: LeaderboardItem[];
  data: LeaderboardItem[];
  timestamp: string;
  [key: string]: any;
}

export interface AuditLogItem {
  id: number;
  leadId: string;
  action: string;
  performedByName: string;
  details: string;
  createdAt: string;
  ipAddress: string;
  [key: string]: any;
}

export interface UnderwritingMonitoringData {
  officers: any[];
  pendingQueue: LeadItem[];
  recentLogs: any[];
}

export type FcuMonitoringData = UnderwritingMonitoringData;

export interface CreditMonitoringData {
  officers: any[];
  cams: any[];
  pendingSanctions: LeadItem[];
}

export interface CollectionMonitoringData {
  officers: any[];
  records: any[];
  today_recovered?: number;
}

export interface AccountsMonitoringData {
  officers: any[];
  queue: any[];
  completed: any[];
}

// Backward Compatibility Types for Existing Modals & Pages
export interface TelecallerCaseloadItem {
  id: number;
  name: string;
  email: string;
  phone: string;
  totalAssigned: number;
  activeNow: boolean;
  caseloadPercentage?: number;
  untouchedLeadsCount?: number;
  activeLeadsCount?: number;
  todayLeadsCompleted?: number;
  todayCompletedCalls?: number;
  isOnline?: boolean;
  liveStatus?: string;
  [key: string]: any;
}

export interface InactivityWatchdogCaller {
  id: number;
  name: string;
  email: string;
  phone: string;
  liveStatus: 'ONLINE' | 'IDLE' | 'OFFLINE';
  lastHeartbeatAt: string | null;
  activeMinutes?: number;
  idleMinutes?: number;
  minutesSinceTouch?: number;
  pendingLeadsCount?: number;
  actionNeeded?: string;
  lastContact?: string | null;
  isIdleAlert?: boolean;
  leadsCompletedToday?: number;
  completedCallsToday?: number;
  sessionLoginAt?: string | null;
  lastNote?: string | null;
  lastMode?: string | null;
  lastFollowupAt?: string | null;
  [key: string]: any;
}

export interface InactivityWatchdogResponse {
  idleStaffCount?: number;
  idleStaff?: any[];
  totalActiveTelecallers?: number;
  stagnantFloorCaseload?: number;
  idleTelecallers?: InactivityWatchdogCaller[];
  [key: string]: any;
}

export interface DsaPerformanceItem {
  dsaCode: string;
  dsaName: string;
  leadsCount: number;
  conversionCount: number;
  conversionRate: number;
  totalSourced?: number;
  freshLeadsCount?: number;
  reloanLeadsCount?: number;
  disbursedCount?: number;
  disbursedTotalValue?: number;
  freshMetrics?: any;
  reloanMetrics?: any;
  dsaPartner?: any;
  sourcingMembers?: any[];
  assignedTelecallers?: any[];
  [key: string]: any;
}

export interface StagnantLeadItem {
  userId: number;
  leadNumber: string;
  customerName: string | null;
  mobileNumber: string;
  loanAmount: number;
  currentStage: string;
  telecallerName: string;
  hoursUntouched: number;
  createdAt: string;
  [key: string]: any;
}

export interface YesterdayCohortData {
  summary: {
    yesterdayTotalCases: number;
    breakdownYesterdayClose: any;
    statusDistributionToday: any;
    cohortConversionRateToday: number;
    todayTransitions?: any;
    [key: string]: any;
  };
  stagnantQueue?: StagnantLeadItem[];
  stagnantLeads?: StagnantLeadItem[];
  [key: string]: any;
}

export interface ReassignmentAuditItem {
  id: string;
  leadId?: string;
  userId?: number;
  leadPk?: any;
  customerName?: string;
  customerMobile?: string;
  loanAmount?: number;
  action: string;
  targetOfficerName?: string;
  targetOfficerEmail?: string;
  targetTelecallerName?: string;
  performedByRole?: string;
  assignedByName?: string;
  reassignedBy?: string;
  reason?: string;
  createdAt?: string;
  assignedAt?: string;
  timestamp?: string;
  [key: string]: any;
}

export interface TelecallerTransferCardItem {
  id: number;
  name: string;
  transfersIn: number;
  transfersOut: number;
  totalLogs?: number;
  [key: string]: any;
}

export interface ReassignmentAuditResponse {
  summary?: any;
  telecallerCards?: TelecallerTransferCardItem[];
  logs: ReassignmentAuditItem[];
  pagination: {
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  [key: string]: any;
}

export interface OnboardingStepInfo {
  step: number;
  code: string;
  title: string;
  completed: boolean;
  missing: string[];
}

export interface OnboardingProgress {
  currentStep: number;
  currentStepName: string;
  completionPercentage: number;
  completedStepsCount: number;
  totalSteps: number;
  pendingFields: string[];
  allPendingSteps: { step: number; title: string; missing: string[] }[];
  steps: OnboardingStepInfo[];
  uploadedDocuments?: {
    id: number;
    doc_type: string;
    file_name: string;
    file_path: string;
    created_at: string;
  }[];
}

export interface OnboardingPendingLeadItem {
  id: number;
  leadId: number;
  leadNumber: string;
  userId: number;
  customerName: string;
  mobile: string;
  email: string;
  panNumber: string;
  aadhaarNumber?: string;
  monthlyIncome: number;
  requestedAmount: number;
  status: string;
  stage: string;
  priority: string;
  assignedTo: number | null;
  assignedToName: string;
  assignedToEmail?: string;
  assignedToPhone?: string;
  isMyTeam: boolean;
  source: string;
  createdAt: string;
  updatedAt: string;
  onboarding: OnboardingProgress;
}

export interface OnboardingPendingResponse {
  leads: OnboardingPendingLeadItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalPending: number;
    unassignedCount: number;
    assignedCount: number;
    stepCounts: {
      step3: number;
      step4: number;
      step5: number;
      step6: number;
      step7: number;
      step8: number;
      step9: number;
    };
  };
}

export interface TlTelecallerItem {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  branchId: number;
  totalAssigned: number;
  pendingCount: number;
  inProgressCount: number;
  convertedCount: number;
  isOnline?: boolean;
  activeNow?: boolean;
  liveStatus?: string;
  live_status?: string;
}

export interface LeadCustomerDocument {
  id: number;
  docType: string;
  doc_type?: string;
  fileName: string;
  file_name?: string;
  filePath: string;
  file_path?: string;
  fileSize?: number;
  mimeType?: string;
  verificationStatus: string;
  rejectionReason?: string | null;
  createdAt: string;
}

export interface LeadReferenceItem {
  id: number;
  slot: number;
  name: string;
  phone: string;
  relation: string;
  address?: string;
  dob?: string;
  age?: string | number;
  gender?: string;
  pan?: string;
  email?: string;
  status: string;
  score?: number | null;
}

export interface LeadRepaymentRecord {
  id: number;
  orderId?: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentGroup?: string;
  bankReference?: string;
  status: string;
  paymentTime: string;
  waiverAmount?: number;
  balanceAfterPayment?: number | null;
}

export interface LeadTelecallerCallLog {
  id: number;
  action?: string;
  callDisposition?: string;
  callDurationSeconds?: number;
  oldStatus?: string;
  newStatus?: string;
  remarks?: string;
  agentName?: string;
  createdAt: string;
}

export interface ComprehensiveLeadDetail {
  id: number;
  leadId: number;
  lead_id?: number;
  leadNumber: string;
  lead_number?: string;
  applicationNo?: string | null;
  application_no?: string | null;
  leadReferenceNo?: string | null;
  loanId?: string | null;
  loan_id?: string | null;
  userId: number;
  user_id?: number;
  name: string;
  firstName?: string;
  lastName?: string;
  mobile: string;
  mobileNumber?: string;
  phone?: string;
  alternateMobile?: string | null;
  email: string;
  gender: string;
  dob?: string | null;
  dateOfBirth?: string | null;
  panNumber?: string | null;
  aadhaarNumber?: string | null;
  requestedAmount: number;
  approvedAmount?: number | null;
  disbursedAmount: number;
  loanAmount: number;
  tenureDays: number;
  roi: number;
  processingFee: number;
  loanPurpose: string;
  source: string;
  campaign?: string;
  dsaCode?: string | null;
  status: string;
  currentStage: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  isReloan: boolean;
  reloanCycle?: number | null;
  reloanAmount?: number | null;
  previousLoanId?: string | null;
  assignedTo?: number | null;
  assignedTelecallerId?: number | null;
  assignedTelecallerName: string;
  telecallerName: string;
  telecallerEmail?: string;
  telecallerPhone?: string;
  creditOfficerName: string;
  sanctionOfficerName?: string;
  accountsOfficerName?: string;
  collectionOfficerName: string;
  fcuOfficerName?: string;
  fi_assigned_at?: string | null;
  teamLeaderName: string;
  panelAssignments?: PanelAssignments;

  cibilScore?: number | string | null;
  cibil_score?: number | string | null;
  monthlyIncome?: number | string | null;
  monthly_income?: number | string | null;
  repaymentAmount?: number | null;
  repayment_amount?: number | null;
  repayment_date?: string | null;
  sanctioned_at?: string | null;
  sanction_letter?: any;

  latitude?: number | null;
  longitude?: number | null;
  lat?: number | null;
  lon?: number | null;
  lng?: number | null;
  ipAddress?: string | null;
  ip_address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  deviceModel?: string | null;
  device_model?: string | null;
  deviceType?: string | null;
  browser?: string | null;
  callLogs?: any[];
  auditLogs?: any[];
  logData?: any[];
  cam_details?: any;
  camDetails?: any;
  cam?: any;
  collections?: any[];
  penny_drop?: any;
  verification?: any;

  application: {
    id: number;
    leadNumber: string;
    applicationNo?: string | null;
    requestedAmount: number;
    approvedAmount?: number | null;
    disbursedAmount: number;
    tenureDays: number;
    roi: number;
    processingFee: number;
    loanPurpose: string;
    source: string;
    campaign?: string;
    status: string;
    currentStage: string;
    createdAt: string;
    updatedAt: string;
    rejection?: {
      reason: string;
      remarks?: string;
      fraudStatus?: string | null;
      isPermanentBan?: boolean;
      canReapplyAfter?: string | null;
      rejectedAt?: string | null;
      rejectedBy?: string | null;
    } | null;
    officers: {
      telecaller: string;
      credit: string;
      sanction?: string;
      accounts?: string;
      collection: string;
      teamLeader: string;
    };
    auditLogs: any[];
  };

  documents: LeadCustomerDocument[];

  personal: {
    name: string;
    firstName?: string;
    lastName?: string;
    gender: string;
    dob?: string | null;
    fatherName?: string | null;
    motherName?: string | null;
    maritalStatus: string;
    religion: string;
    education: string;
    mobile: string;
    alternateMobile?: string | null;
    email: string;
    currentAddress: string;
    city: string;
    state: string;
    pincode: string;
    residenceType: string;
    residenceSince?: string | null;
    employerName: string;
    employmentType: string;
    companyType?: string;
    industry?: string;
    designation?: string;
    officialEmail?: string;
    salaryDate?: string | number | null;
    salaryMode?: string;
    monthlyIncome: number;
    workAddress?: string;
    workCity?: string;
    workState?: string;
    workPincode?: string;
    middleName?: string | null;
    obligations?: number | string | null;
    references: LeadReferenceItem[];
  };

  ekyc: {
    pan: {
      number?: string | null;
      name?: string | null;
      fatherName?: string | null;
      dob?: string | null;
      status?: string | null;
      aadhaarLinked?: boolean;
      allotmentDate?: string | null;
      rawData?: any;
    };
    aadhaar: {
      number?: string | null;
      maskedNumber?: string | null;
      name?: string | null;
      careOf?: string | null;
      dob?: string | null;
      gender?: string | null;
      address?: string | null;
      profileImage?: string | null;
      verified?: boolean;
      rawData?: any;
    };
    uan: {
      number?: string | null;
      employerName?: string | null;
      nameInUan?: string | null;
      dateOfJoining?: string | null;
      dateOfExit?: string | null;
      isEmployed?: boolean;
      memberId?: string | null;
      officeLocation?: string | null;
      rawData?: any;
    };
    selfie: {
      url?: string | null;
      faceMatchScore?: number;
      faceMatchStatus?: string;
      faceMatchConfidence?: string;
    };
    device: {
      model?: string | null;
      type?: string | null;
      browser?: string | null;
      ipAddress?: string | null;
      userAgent?: string | null;
      latitude?: number | string | null;
      longitude?: number | string | null;
    };
  };

  banking: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolderName: string;
    branchName: string;
    accountType?: string | null;
    isVerified: boolean;
  };

  creditBureau: {
    cibilScore?: number | null;
    cibilPdfUrl?: string | null;
    cibilReportDate?: string | null;
    crifScore?: number | null;
    crifPdfUrl?: string | null;
    crifReportDate?: string | null;
    crifTotalAccounts?: number;
    crifActiveAccounts?: number;
    crifClosedAccounts?: number;
    crifOverdueAccounts?: number;
    crifTotalOverdueAmount?: number;
    crifData?: any;
    experianScore?: number | null;
    experianPdfUrl?: string | null;
    experianReportDate?: string | null;
    experianTotalAccounts?: number;
    experianActiveAccounts?: number;
    experianData?: any;
    totalAccounts?: number;
    activeAccounts?: number;
    closedAccounts?: number;
    overdueAccounts?: number;
    totalOverdueAmount?: number;
    totalEnquiries?: number;
    tradelines?: Array<{
      id: number | string;
      lender: string;
      facilityType: string;
      sanctionedAmount: string | number;
      balanceAmount?: string | number;
      reportedDate: string;
      repaymentDpd: string;
      last6MonthsDpd?: Array<{
        month?: string;
        dpd: string;
        status: string;
      }>;
      isOverdue: boolean;
      overdueAmount?: string | number;
      status: 'ACTIVE' | 'CLOSED' | 'SETTLED' | 'WRITTEN_OFF';
      accountNumber?: string;
    }>;
    inquiries?: Array<{
      id: number | string;
      institution: string;
      date: string;
      amount: string | number;
      purpose: string;
      ownership?: string;
    }>;
    aiSummary?: string | null;
    aiKeyFactors?: any;
    aiDpdAnalysis?: any;
    aiRiskFlag?: string | null;
  };

  loansAndRepayments: {
    isReloan: boolean;
    reloanCycle?: number | null;
    reloanAmount?: number | null;
    previousLoanId?: string | null;
    currentLoanId?: string | null;
    disbursedAmount: number;
    disbursementDate?: string | null;
    repaymentAmount: number;
    repaymentDate?: string | null;
    repayments: LeadRepaymentRecord[];
  };

  telecaller: {
    assignedTelecallerId?: number | null;
    assignedTelecallerName: string;
    assignedTelecallerEmail?: string;
    assignedTelecallerPhone?: string;
    callLogs: LeadTelecallerCallLog[];
  };

  onboarding: OnboardingProgress;
}
