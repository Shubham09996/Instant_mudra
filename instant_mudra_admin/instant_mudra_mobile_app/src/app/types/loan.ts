export interface User {
  id: string;
  email: string;
  name: string;
  phone: string;
  dateJoined: string;
  creditScore: number;
  creditLimit?: number;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  avatar?: string;
  kycVerified?: boolean;
  employment?: string;
  monthlyIncome?: number;
  panNumber?: string;
  aadharNumber?: string;
}

export interface Loan {
  id: string;
  userId: string;
  amount: number;
  purpose: string;
  duration: number; // in days (7, 15, 30, 45, 60, 90)
  interestRate: number;
  status: 'pending' | 'approved' | 'active' | 'completed' | 'rejected';
  appliedDate: string;
  approvedDate?: string;
  totalAmount: number; // principal + interest
  dailyInterest: number;
  paidAmount: number;
  remainingAmount: number;
  nextPaymentDate?: string;
  creditScoreImpact?: number;
  loanType?: string;
  emiAmount?: number;
}

export interface Repayment {
  id: string;
  loanId: string;
  amount: number;
  date: string;
  method: string;
  transactionId: string;
  status: 'success' | 'pending' | 'failed';
  utr?: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: 'loan_disbursed' | 'payment_made' | 'interest_charged' | 'late_fee' | 'cashback';
  amount: number;
  date: string;
  description: string;
  loanId?: string;
  referenceId?: string;
  status?: 'success' | 'pending' | 'failed';
}

export interface LoanApplication {
  amount: number;
  purpose: string;
  duration: number;
  employment: string;
  monthlyIncome: number;
}

export interface PaymentMethod {
  id: string;
  type: 'upi' | 'bank_transfer' | 'debit_card' | 'net_banking';
  name: string;
  icon: string;
}