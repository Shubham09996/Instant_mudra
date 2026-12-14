export const BLUE = "#0f766e"; // Friendly Salary Deep Teal Navy
export const GREEN = "#0d9488"; // Friendly Salary Primary Teal
export const BLUE_DARK = "#042f2e"; // Deep Velvet Ink
export const GREEN_DARK = "#0f766e"; // Friendly Salary Teal Dark
export const SAFFRON = "#d97706"; // Friendly Salary Primary Saffron/Teal
export const MARIGOLD = "#f59e0b"; // Warm Amber


export type LoanStatus =
  | "PENDING" | "APPROVED" | "DISBURSED" | "REJECTED"
  | "CLOSED" | "DOCUMENT PENDING" | "UNDER REVIEW" | "SANCTIONED";

export interface Loan {
  id: string; leadId: string; cif: string; name: string;
  mobile: string; email: string; loanAmount: number; disbursed: number;
  status: LoanStatus; appliedOn: string; branch: string; rm: string;
  purpose: string; city: string; tenure: number; roi: number; source: string;
  assigned_to?: number | string | null;
  assigned_agent_name?: string | null;
  rm_name?: string | null;
  rmName?: string | null;
  credit_officer_name?: string | null;
  fcu_officer_name?: string | null;
  accounts_officer_name?: string | null;
  collection_officer_name?: string | null;
  officers?: {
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
  };
  is_reloan?: boolean | number;
  reloan_cycle?: string | null;
  reloan_amount?: number | null;
  previous_loan_id?: number | string | null;
  reloan_count?: number;
  reloan_cycles?: Array<{
    id?: number | string;
    cycle: string;
    reloan_number?: string;
    loan_account_number?: string;
    requested_amount?: number;
    approved_amount?: number;
    principal_amount?: number;
    tenure_days?: number;
    interest_rate?: number;
    status: string;
    applied_on?: string;
    disbursed_on?: string;
    previous_loan_id?: number | string | null;
    is_current?: boolean;
    source_table?: string;
  }>;
  latitude?: number;
  longitude?: number;
  corporateEmail?: string;
  official_email?: string;
  stage?: string;
  priority?: "High" | "Medium" | "Low" | string;
  receivedOn?: string;
  references?: any[];
  mobile_prefill_data?: any;
  gender?: string;
  fatherName?: string;
  religion?: string;
  maritalStatus?: string;
  dob?: string;
  incomeType?: string;
  salary?: number;
  state?: string;
  isNew?: boolean;
  campaign?: string;
  applicationNo?: string;
  loans?: any[];
  crif_pdf_url?: string | null;
  crif_score?: number | null;
  crif_report_date?: string | null;
  crif_total_accounts?: number | null;
  crif_active_accounts?: number | null;
  crif_data?: any;
  experian_pdf_url?: string | null;
  experian_score?: number | null;
  experian_report_date?: string | null;
  experian_data?: any;
  deviceModel?: string;
  deviceType?: string;
  browser?: string;
  ipAddress?: string;
  device_model?: string;
  device_type?: string;
  user_agent?: string;
  rejection?: {
    reasons?: string[];
    remarks?: string | null;
    fraudStatus?: 'NOT_FRAUD' | 'REPORT_FRAUD' | string | null;
    isPermanentBan?: boolean;
    canReapplyAfter?: string | null;
    rejectedAt?: string | null;
  } | null;
}

export const allLoans: Loan[] = [];

export interface Task {
  id: number; title: string; assignedTo: string; dueDate: string;
  priority: "HIGH" | "MEDIUM" | "LOW"; status: "PENDING" | "IN PROGRESS" | "COMPLETED"; type: string;
}

export const tasks: Task[] = [];

export const monthlyDisbursement: { month: string; amount: number; count: number }[] = [];

export const DisbursementData: { appId: string; borrower: string; amount: number; date: string; status: string; rm: string }[] = [];

export const statusPieData: { name: string; value: number; color: string }[] = [];

export const collectionTrend: { day: string; rate: number }[] = [];

export const allDocuments: any[] = [];

export const ConversionData: { stage: string; count: number; percentage: number }[] = [];

export const RejectionReasons: Record<string, number> = {};

export const DailyReportData: any[] = [];

export const SourceData: any[] = [];

export const TelecallerPerfData: any[] = [];


