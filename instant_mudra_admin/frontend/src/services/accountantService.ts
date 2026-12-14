import { API_ACCOUNTANT_URL, getHeaders } from './apiConfig';

export interface AccountantKPI {
  totalDisbursedAmount: number;
  totalPrincipalAmount?: number;
  totalDisbursedCount: number;
  readyToDisburseCount: number;
  readyToDisburseAmount: number;
  totalRepaidAmount: number;
  totalRepaymentsCount: number;
  totalOutstanding: number;
  activeLoansCount: number;
  dsaSourcedVolume: number;
  dsaDisbursedVolume: number;
  dsaCommissionAccrued: number;
  dsaCommissionSettled: number;
  dsaCommissionPending: number;
  processingFeeRevenue: number;
  gstCollected: number;
  escrowFloatBalance: number;
  accountingOfficersCount: number;
}

export interface DisbursalRecord {
  id: string;
  leadDbId: number;
  loanReferenceNo: string;
  applicationId: string;
  borrowerName: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  productType: string;
  principalAmount: number;
  processingFee: number;
  gstOnFee: number;
  netDisbursedAmount: number;
  totalRepayable: number;
  outstandingAmount: number;
  totalPaid: number;
  disbursalStatus: 'DISBURSED' | 'READY_TO_DISBURSE';
  loanStatus?: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  bankBranch: string;
  bankUtr: string;
  payoutGateway: string;
  disbursedAt: string;
  rawDisbursedAt?: string;
  dueDate?: string;
  rawDueDate?: string;
  tenureDays?: number;
  dailyRate?: number;
  overdueRate?: number;
  waiverAmount?: number;
  userId?: number;
  disbursedBy: string;
  referredBy: string;
  creditScore: number;
  branchId?: number | null;
  branchName?: string;
  branchCode?: string;
}

export interface DSASettlementRecord {
  id: string;
  dbId: number;
  dsaCode: string;
  partnerName: string;
  agencyName: string;
  phone: string;
  email: string;
  panNumber: string;
  gstNumber: string;
  city: string;
  state: string;
  commissionRate: number;
  billingCycleDays: number;
  sourcedLeadsCount: number;
  disbursedLeadsCount?: number;
  totalSourcedAmount: number;
  totalDisbursedAmount: number;
  grossCommission: number;
  tdsDeduction: number;
  netPayableAmount: number;
  settlementStatus: 'SETTLED' | 'PENDING' | 'NO_PAYOUT_DUE';
  settlementBank: {
    accountHolder: string;
    accountNumber: string;
    ifsc: string;
    bankName: string;
    branch: string;
    accountType: string;
  };
  lastPayoutUtr: string;
  lastPayoutDate: string;
}

export interface RepaymentRecord {
  id: string | number;
  orderId: string;
  paymentId: string;
  loanId: string;
  borrowerName: string;
  phone: string;
  email: string;
  principalAmount?: number;
  totalRepayable?: number;
  amount: number;
  outstandingAmount?: number;
  principalComponent: number;
  interestComponent: number;
  paymentMethod: string;
  paymentGroup: string;
  bankReference: string;
  status: string;
  paymentMessage?: string;
  dueDate?: string;
  paidAt: string;
  receiptUrl?: string | null;
  isWebhookLog?: boolean;
  eventType?: string;
  rawPayload?: any;
  errorReason?: string;
}

export interface AccountingOfficer {
  id: number;
  name: string;
  email: string;
  username: string;
  role: string;
  status: string;
  createdAt: string;
}

export const accountantService = {
  /**
   * Fetch Overview KPIs
   */
  async getOverview(): Promise<{ success: boolean; kpi: AccountantKPI }> {
    const res = await fetch(`${API_ACCOUNTANT_URL}/overview`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch accounting overview');
    return res.json();
  },

  /**
   * Fetch Disbursals List
   */
  async getDisbursals(params: { status?: string; search?: string; page?: number; limit?: number } = {}): Promise<{
    success: boolean;
    data: DisbursalRecord[];
    total: number;
    page: number;
    limit: number;
  }> {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const res = await fetch(`${API_ACCOUNTANT_URL}/disbursals?${query.toString()}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch disbursals');
    return res.json();
  },

  /**
   * Execute / Mark Disbursal
   */
  async executeDisbursal(data: {
    leadDbId: number;
    bankUtr: string;
    paymentMode?: string;
    officerName?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string; loanId: string; bankUtr: string }> {
    const res = await fetch(`${API_ACCOUNTANT_URL}/disbursals/execute`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to execute disbursal');
    return json;
  },

  /**
   * Fetch DSA Commercial Settlements
   */
  async getDSASettlements(params: { search?: string; page?: number; limit?: number } = {}): Promise<{
    success: boolean;
    data: DSASettlementRecord[];
    total: number;
    page: number;
    limit: number;
  }> {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const res = await fetch(`${API_ACCOUNTANT_URL}/dsa-settlements?${query.toString()}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch DSA settlements');
    return res.json();
  },

  /**
   * Settle DSA Commission Payout
   */
  async settleDSAPayout(data: {
    dsaDbId: number;
    utrNumber: string;
    amount: number;
    paymentMode?: string;
    officerName?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string; utrNumber: string; partnerName: string }> {
    const res = await fetch(`${API_ACCOUNTANT_URL}/dsa-settlements/settle`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to settle DSA payout');
    return json;
  },

  /**
   * Fetch Repayments & Collections
   */
  async getRepayments(params: { search?: string; status?: string; paymentMode?: string; page?: number; limit?: number } = {}): Promise<{
    success: boolean;
    data: RepaymentRecord[];
    total: number;
    page: number;
    limit: number;
  }> {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.status) query.set('status', params.status);
    if (params.paymentMode) query.set('paymentMode', params.paymentMode);
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));

    const res = await fetch(`${API_ACCOUNTANT_URL}/repayments?${query.toString()}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch repayments');
    return res.json();
  },

  /**
   * Record Manual Repayment & Account Settlement
   */
  async recordManualRepayment(data: {
    loanId: string;
    amount: number;
    waiverAmount?: number;
    paymentDate?: string;
    paymentMode?: string;
    bankReference?: string;
    settleAndClose?: boolean;
    interestAccrued?: number;
    interestSaved?: number;
    officerName?: string;
    remarks?: string;
  }): Promise<{
    success: boolean;
    message: string;
    loanId: string;
    repaymentId?: number;
    amount: number;
    waiverAmount: number;
    interestAccrued: number;
    interestSaved: number;
    loanStatus: string;
    newOutstanding: number;
    newPaid: number;
  }> {
    const res = await fetch(`${API_ACCOUNTANT_URL}/repayments/record`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to record manual repayment');
    return json;
  },

  /**
   * Fetch Accounting Personnel
   */
  async getPersonnel(): Promise<{ success: boolean; data: AccountingOfficer[] }> {
    const res = await fetch(`${API_ACCOUNTANT_URL}/personnel`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch accounting personnel');
    return res.json();
  }
};
