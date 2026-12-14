import { safeQuery } from '../config/db.js';

export const REPORT_GROUPS = {
  GROUP_A: 'Export Data Reports',
  GROUP_B: 'Advanced MIS & Analytics Reports'
};

export const REPORT_CATALOG = [
  // ==========================================
  // GROUP A: EXPORT DATA REPORTS (46 Reports)
  // ==========================================
  { id: 'COLLECTION_REPORT', name: 'Collection Report', group: 'GROUP_A', category: 'Collections', icon: '📥', desc: 'Complete collection ledger with loan accounts, collected amounts, modes, and UTRs.' },
  { id: 'ENACH_DEBIT_DATA', name: 'eNACH Debit Data', group: 'GROUP_A', category: 'Banking', icon: '🏦', desc: 'eNACH automated debit presentation batch data, UMRN numbers, bank response codes.' },
  { id: 'ENACH_SUMMARY_MONTHLY', name: 'eNACH Summary Monthly', group: 'GROUP_A', category: 'Banking', icon: '📊', desc: 'Monthly debit presentation summary: presented, cleared, active, UMRN details.' },
  { id: 'AC_REPORTS', name: 'Accountant Ledger Reports', group: 'GROUP_A', category: 'Accounting', icon: '📑', desc: 'General accountant ledger transactions, fees, GST, and net payout records.' },
  { id: 'BLACK_LISTED', name: 'Blacklisted Borrowers', group: 'GROUP_A', category: 'Risk', icon: '🚫', desc: 'Blacklisted borrowers, high-risk flags, fraud reasons, and blacklist status.' },
  { id: 'CALL_LOAN_FOLLOWUP', name: 'Call Loan Follow-up', group: 'GROUP_A', category: 'Telecalling', icon: '📞', desc: 'Telecalling logs, customer interest levels, follow-up stages, and assigned agents.' },
  { id: 'CIBIL_REPORT', name: 'CIBIL & Bureau Report', group: 'GROUP_A', category: 'Credit', icon: '📈', desc: 'Pulled bureau scores (CRIF, Experian, AI CIBIL), active tradelines, and accounts.' },
  { id: 'COLLECTION', name: 'Collection', group: 'GROUP_A', category: 'Collections', icon: '💰', desc: 'Institutional collection disbursement and borrower register with KYC, employment, banking, risk profile, and loan cycle history.' },
  { id: 'COLLECTION_ALLOCATION', name: 'Collection Allocation', group: 'GROUP_A', category: 'Collections', icon: '👥', desc: 'Current case assignments across collection officers and recovery buckets.' },
  { id: 'COLLECTION_INTEREST_PRINCIPAL', name: 'Collection Interest + Principal', group: 'GROUP_A', category: 'Collections', icon: '⚖️', desc: 'Split of collections between principal, regular interest, penalty, and repayable amount.' },
  { id: 'LEAD_DUPLICATE', name: 'Duplicate Leads Register', group: 'GROUP_A', category: 'Leads', icon: '🔍', desc: 'Leads flagged with duplicate PAN, Aadhaar, mobile number, or repeated applications.' },
  { id: 'LEAD_REJECTED', name: 'Rejected Leads Archive', group: 'GROUP_A', category: 'Leads', icon: '❌', desc: 'Rejected applications with specific rejection reasons, stage, and officer.' },
  { id: 'LEAD_TOTAL', name: 'Lead Total', group: 'GROUP_A', category: 'Leads', icon: '🎯', desc: 'Master comprehensive lead register with loan numbers, customer IDs, CAM appraisals, approval timelines, UTM campaigns and officer allocations.' },
  { id: 'LEGAL_NOTICE_DATA', name: 'Legal Notice Data (Sec 138/25)', group: 'GROUP_A', category: 'Legal', icon: '⚖️', desc: 'Accounts sent for Section 138 / Section 25 legal notices and delinquent tracking.' },
  { id: 'LOAN_CLOSE', name: 'Closed Loans & NOC Register', group: 'GROUP_A', category: 'Loans', icon: '✅', desc: 'Fully repaid loans with closure date, NOC issuance status, and zero balance proof.' },
  { id: 'LOAN_DISBURSE_HOLD', name: 'Disbursal On-Hold Cases', group: 'GROUP_A', category: 'Disbursal', icon: '⏸️', desc: 'Loans placed on hold by Risk / Accountant with verification remarks.' },
  { id: 'LOAN_DISBURSE_SEND_BACK', name: 'Disbursal Send-Back Register', group: 'GROUP_A', category: 'Disbursal', icon: '↩️', desc: 'Loans sent back to credit/FCU for discrepancy rectification before payout.' },
  { id: 'LOAN_DISBURSED', name: 'Loan Disbursed', group: 'GROUP_A', category: 'Disbursal', icon: '💸', desc: 'Disbursed loan register with sanction, screening, fee breakdown, and banking details.' },
  { id: 'LOAN_DISBURSED_WITH_INTEREST', name: 'Loan Disbursed with Interest', group: 'GROUP_A', category: 'Disbursal', icon: '📈', desc: 'ICICI Bank corporate payment batch format with debit account, beneficiary IFSC, and loan references.' },
  { id: 'LOAN_PENDING', name: 'Pending Disbursals Queue', group: 'GROUP_A', category: 'Disbursal', icon: '⏳', desc: 'Approved loans awaiting accountant bank disbursement batch execution.' },
  { id: 'LOAN_PENDING_BANKING_DATA', name: 'Pending Banking & Penny Drop', group: 'GROUP_A', category: 'Banking', icon: '🏦', desc: 'Pending loans with bank IFSC, account name, penny drop verification status.' },
  { id: 'LOAN_POOL', name: 'Loan Portfolio Pool', group: 'GROUP_A', category: 'Portfolio', icon: '🌊', desc: 'Loan portfolio pool with principal, net payout, and seasoning stats.' },
  { id: 'LOAN_WAIVED', name: 'Waived & Settled Loans', group: 'GROUP_A', category: 'Collections', icon: '🏷️', desc: 'Loans with interest/penal waivers and settlements granted by management.' },
  { id: 'NEW_LOAN_DISBURSED', name: 'New Loan Disbursed', group: 'GROUP_A', category: 'Disbursal', icon: '✨', desc: 'Disbursed new fresh loan register with principal, interest, penalty split, and collection bucket performance.' },
  { id: 'OUTSTANDING_DATA', name: 'Current Outstanding Master', group: 'GROUP_A', category: 'Loans', icon: '📊', desc: 'Active accounts with current principal, total repayable, and outstanding balance.' },
  { id: 'OUTSTANDING_DATA_AS_ON_DATE', name: 'Outstanding As-On Date', group: 'GROUP_A', category: 'Loans', icon: '📅', desc: 'Historical outstanding calculated up to a specific date.' },
  { id: 'PAN_INDIA_SUMMARY', name: 'Pan-India Geographic Distribution', group: 'GROUP_A', category: 'Analytics', icon: '🗺️', desc: 'State-wise, city-wise, and PIN-code-wise geographic borrower distribution.' },
  { id: 'PENDING_COLLECTION_AC_VERIFICATION', name: 'Pending Collection Bank Credits', group: 'GROUP_A', category: 'Collections', icon: '🔎', desc: 'Bank statement credits awaiting accountant borrower identification.' },
  { id: 'PRE_COLLECTION', name: 'Pre Collection', group: 'GROUP_A', category: 'Collections', icon: '⏰', desc: 'Pre-collection borrower tracking register with loan accounts, repay dates, contact numbers, and alternate details.' },
  { id: 'RECONCILED_BUSINESS_REPORT', name: 'Reconciled Business Report', group: 'GROUP_A', category: 'Accounting', icon: '📑', desc: 'Reconciled disbursements vs bank ledger vs loan records.' },
  { id: 'REFERENCE_DATA', name: 'Customer References Master', group: 'GROUP_A', category: 'KYC', icon: '📞', desc: 'Primary and secondary references, relationship, contact numbers, and verification notes.' },
  { id: 'REJECTED_PAYMENT', name: 'Rejected / Bounced Payments', group: 'GROUP_A', category: 'Collections', icon: '⚠️', desc: 'Failed customer repayment transactions, gateway bounce reasons.' },
  { id: 'SUSPENSE_VERIFIED_PAYMENTS', name: 'Suspense Account Clearances', group: 'GROUP_A', category: 'Accounting', icon: '🔄', desc: 'Direct bank deposits matched from suspense account to borrower ledger.' },
  { id: 'TALLY_CSV_ACCRUED_INTEREST', name: 'Tally CSV - Accrued Interest', group: 'GROUP_A', category: 'Tally ERP', icon: '📊', desc: 'Accrued interest CSV export formatted for Tally Prime / ERP 9.' },
  { id: 'TALLY_REPORT', name: 'Tally Master Transaction Register', group: 'GROUP_A', category: 'Tally ERP', icon: '📒', desc: 'General Tally export transaction register with sanctioned debit, net payout, and fees.' },
  { id: 'TALLY_XML_ACCRUED_INTEREST', name: 'Tally XML - Accrued Interest', group: 'GROUP_A', category: 'Tally ERP', icon: '📑', desc: 'Tally XML format for interest accrual ledger entries.' },
  { id: 'TALLY_XML_DISBURSAL_LEDGERS_CREATION', name: 'Tally XML - Disbursal Ledgers', group: 'GROUP_A', category: 'Tally ERP', icon: '🏗️', desc: 'Tally XML ledger creation for newly onboarded borrowers.' },
  { id: 'TALLY_XML_DISBURSAL_VOUCHER_CREATION', name: 'Tally XML - Disbursal Vouchers', group: 'GROUP_A', category: 'Tally ERP', icon: '💳', desc: 'Tally XML payment vouchers for loan disbursements.' },
  { id: 'TALLY_XML_DISCOUNT_PENALTY_AMOUNT_VOUCHERS', name: 'Tally XML - Discount Penalty Amount', group: 'GROUP_A', category: 'Tally ERP', icon: '🔖', desc: 'Tally XML credit notes for waived penalties and discounts.' },
  { id: 'TALLY_XML_DISCOUNT_PENALTY_VOUCHERS', name: 'Tally XML - Penalty Debit Notes', group: 'GROUP_A', category: 'Tally ERP', icon: '⚡', desc: 'Tally XML debit notes for penal interest and late fees.' },
  { id: 'TALLY_XML_RECOVERY_VOUCHERS_CREATION', name: 'Tally XML - Recovery Receipts', group: 'GROUP_A', category: 'Tally ERP', icon: '🧾', desc: 'Tally XML receipt vouchers for customer collections.' },
  { id: 'TOTAL_RECOVERY', name: 'Total Recovery', group: 'GROUP_A', category: 'Collections', icon: '🎯', desc: 'Institutional Total Recovery ledger with lead IDs, branch, repay dates, payment modes, approval timestamps and references.' },
  { id: 'TOTAL_SANCTION', name: 'Master Sanctions Register', group: 'GROUP_A', category: 'Credit', icon: '📋', desc: 'Master sanction register with sanction limits, dates, and underwriter notes.' },
  { id: 'VISIT_COMPLETED', name: 'Field Visits Completed', group: 'GROUP_A', category: 'Field Operations', icon: '📍', desc: 'Field visit outcome reports, residence/office confirmation.' },
  { id: 'VISIT_PENDING', name: 'Field Visits Pending', group: 'GROUP_A', category: 'Field Operations', icon: '⏳', desc: 'Field investigations currently in progress.' },
  { id: 'VISIT_REQUESTED', name: 'Field Verification Requests', group: 'GROUP_A', category: 'Field Operations', icon: '📝', desc: 'Field physical verification requests submitted.' },

  // ====================================================
  // GROUP B: ADVANCED MIS & ANALYTICS REPORTS (59 Reports)
  // ====================================================
  { id: 'ACCOUNT_ENACH_SUMMARY_REPORT', name: 'Account eNACH Summary', group: 'GROUP_B', category: 'Banking', icon: '🏛️', desc: 'Detailed mandate presentation success, bank accounts, and clearing cycles.' },
  { id: 'API_COST', name: 'Third-Party API Cost Analytics', group: 'GROUP_B', category: 'Technology', icon: '⚡', desc: 'Third-party API utilization (CRIF, Experian, Bank Penny, OCR) and estimated costs.' },
  { id: 'BUSINESS_VS_INCOME_ON_ACTUAL_DATE', name: 'Business vs Borrower Income Brackets', group: 'GROUP_B', category: 'Analytics', icon: '📊', desc: 'Disbursement volumes vs borrower monthly salary brackets on actual booking dates.' },
  { id: 'DAILY_ACTIVITY_SANCTION_VS_DISBURSAL', name: 'Daily Sanction vs Disbursal Activity', group: 'GROUP_B', category: 'Daily Operations', icon: '⚖️', desc: 'Daily sanction count & amount vs daily disbursal count & amount.' },
  { id: 'DAILY_SUMMARY_REPORT_COLLECTION_DISBURSAL', name: 'Daily Cashflow Summary (In vs Out)', group: 'GROUP_B', category: 'Daily Operations', icon: '🔄', desc: 'Daily cashflow summary: collections inflow vs disbursals outflow.' },
  { id: 'FY_VS_DISBURSEMENT_COLLECTION_REPORT', name: 'FY Comparison: Disbursal vs Collection', group: 'GROUP_B', category: 'Financials', icon: '📈', desc: 'Financial year aggregate comparison of disbursements vs collections.' },
  { id: 'FY_VS_REPAYMENT_COLLECTION_REPORT', name: 'FY Dues vs Actual Repayments', group: 'GROUP_B', category: 'Financials', icon: '📑', desc: 'Financial year schedule dues vs actual repayments collected.' },
  { id: 'LOANS_PORTFOLIO', name: 'Comprehensive Portfolio Matrix', group: 'GROUP_B', category: 'Portfolio', icon: '🗂️', desc: 'Comprehensive portfolio breakdown by principal, net disbursed, and outstanding balance.' },
  { id: 'MONTHWISE_COMPARISON', name: 'Month-over-Month Velocity', group: 'GROUP_B', category: 'Analytics', icon: '📅', desc: 'Month-over-month performance comparison across applications, disbursals, collections.' },
  { id: 'PAYMENT_ANALYSIS', name: 'Payment Gateway & Rails Breakdown', group: 'GROUP_B', category: 'Banking', icon: '💳', desc: 'Payment method breakdown (UPI, NetBanking, eNACH, IMPS) with success status.' },
  { id: 'RECONCILED_BUSINESS_SUMMARY', name: 'Audited Business Summary', group: 'GROUP_B', category: 'Financials', icon: '⚖️', desc: 'Audited business numbers reconciled against bank credits and debits.' },
  { id: 'SUMMARY_OF_MONTHLY_DUES_CASES', name: 'Monthly Scheduled Dues Health', group: 'GROUP_B', category: 'Collections', icon: '🗓️', desc: 'Borrower dues scheduled, paid on time, delayed, and active cases.' },
  { id: 'WRITE_OFF_BREAKDOWN_REPORT', name: 'Write-off & Bad Debts Analysis', group: 'GROUP_B', category: 'Collections', icon: '📉', desc: 'Detailed breakdown of delinquent accounts with recovery status.' },
  { id: 'COLLECTION_AFTER_10_DPD_RECOVERY', name: 'Recovery After 10 DPD', group: 'GROUP_B', category: 'Collections', icon: '🚨', desc: 'Overdue portfolio performance and recovery status.' },
  { id: 'COLLECTION_BRANCH_WISE_BY_PAYMENT_DATE', name: 'Branch Collections (Payment Date)', group: 'GROUP_B', category: 'Collections', icon: '🏢', desc: 'Collections received grouped by borrower location and payment date.' },
  { id: 'COLLECTION_BRANCH_WISE_BY_REPAY_DATE', name: 'Branch Collections (Scheduled Date)', group: 'GROUP_B', category: 'Collections', icon: '🏢', desc: 'Collections received grouped by borrower location and scheduled repay date.' },
  { id: 'COLLECTION_BUCKET_WISE_REPORT', name: 'DPD Bucket Matrix (0-30, 31-60, 61-90, 90+)', group: 'GROUP_B', category: 'Collections', icon: '🪣', desc: 'DPD bucket distribution, recovery status, and outstanding dues.' },
  { id: 'COLLECTION_CALL_FOLLOWUP_STATUS_WISE', name: 'Collection Follow-up Disposition', group: 'GROUP_B', category: 'Collections', icon: '📞', desc: 'Telecaller/Collection disposition breakdown and customer contact logs.' },
  { id: 'COLLECTION_CALL_FOLLOWUP_WITH_TIME', name: 'Collection Calling Duration & Activity', group: 'GROUP_B', category: 'Collections', icon: '⏱️', desc: 'Calling timeline and agent activity log.' },
  { id: 'COLLECTION_COLLECTION_UPTO_10_DPD', name: 'Soft Recovery (1-10 DPD)', group: 'GROUP_B', category: 'Collections', icon: '🟢', desc: 'Soft collection efficiency and early resolution.' },
  { id: 'COLLECTION_DUES_MONTH_WISE_FM', name: 'First Month (FM) Default Compliance', group: 'GROUP_B', category: 'Collections', icon: '🥇', desc: 'First Month (FM) repayment compliance and first-installment default rate.' },
  { id: 'COLLECTION_EXECUTIVE_BY_PAYMENT_DATE', name: 'Executive Collection (Payment Date)', group: 'GROUP_B', category: 'Team KPIs', icon: '👤', desc: 'Executive recovery totals grouped by the day money was received.' },
  { id: 'COLLECTION_EXECUTIVE_BY_REPAY_DATE', name: 'Executive Collection (Repay Date)', group: 'GROUP_B', category: 'Team KPIs', icon: '👤', desc: 'Executive performance measured against original due date of customer.' },
  { id: 'COLLECTION_DAILY_DETAIL_REPORT', name: 'Daily Itemized Collection Receipts', group: 'GROUP_B', category: 'Collections', icon: '🧾', desc: 'Day-by-day itemized collection receipts with transaction references.' },
  { id: 'COLLECTION_DUES_MONTH_WISE_FOR_TEAM', name: 'Team Target vs Recovered Dues', group: 'GROUP_B', category: 'Team KPIs', icon: '🎯', desc: 'Team target vs recovered dues month by month.' },
  { id: 'COLLECTION_EXECUTIVE_WISE_KPI', name: 'Recovery Executive Master Scorecard', group: 'GROUP_B', category: 'Team KPIs', icon: '🏆', desc: 'Comprehensive KPI scorecard for recovery agents.' },
  { id: 'COLLECTION_MONTH_WISE_COLLECTION_REPORT', name: 'Month-wise Collection Velocity', group: 'GROUP_B', category: 'Collections', icon: '📈', desc: 'Month-over-month collection trend and growth metrics.' },
  { id: 'COLLECTION_MONTH_WISE_DATE_RANGE_REPORT', name: 'Date Range Collection Aggregate', group: 'GROUP_B', category: 'Collections', icon: '📅', desc: 'Date-range custom filtered collection totals.' },
  { id: 'COLLECTION_MONTH_WISE_DUES_TEAM', name: 'Allocated vs Recovered Dues per Team', group: 'GROUP_B', category: 'Team KPIs', icon: '👥', desc: 'Allocated dues vs recovered dues per team.' },
  { id: 'COLLECTION_MONTH_WISE_PENDING', name: 'Uncollected Arrears Carried Forward', group: 'GROUP_B', category: 'Collections', icon: '⏳', desc: 'Uncollected arrears carried forward month-wise.' },
  { id: 'COLLECTION_MONTH_WISE_TEAM_REPORT', name: 'Comparative Team Performance', group: 'GROUP_B', category: 'Team KPIs', icon: '📊', desc: 'Comparative team performance report for recovery managers.' },
  { id: 'COLLECTION_PRE_COLLECTION_ON_BEFORE_DUE_DATE', name: 'Pre-Due Calling Confirmation Rate', group: 'GROUP_B', category: 'Collections', icon: '🔔', desc: 'Pre-due calling confirmation rate and auto-debit readiness.' },
  { id: 'COLLECTION_RM_WISE_DUE_OUTSTANDING_TILL_DATE', name: 'RM / Underwriter Default Ratio', group: 'GROUP_B', category: 'Credit', icon: '🛡️', desc: 'Relationship manager / Underwriter portfolio default rate.' },
  { id: 'COLLECTION_SANCTION_EXECUTIVE_BY_PAYMENT_DATE', name: 'Sanction Officer Collections (Pay Date)', group: 'GROUP_B', category: 'Credit', icon: '💳', desc: 'Sanction officer portfolio collections by payment date.' },
  { id: 'COLLECTION_SANCTION_EXECUTIVE_BY_REPAY_DATE', name: 'Sanction Officer Dues Adherence', group: 'GROUP_B', category: 'Credit', icon: '💳', desc: 'Sanction officer portfolio dues adherence by scheduled date.' },
  { id: 'COLLECTION_SHUFFLED_UNSHUFFLED_KPI_REPORT', name: 'Shuffled vs Original Lead Recovery', group: 'GROUP_B', category: 'Collections', icon: '🔀', desc: 'Recovery rates on original assigned leads vs shuffled/escalated leads.' },
  { id: 'COLLECTION_PRECOLLECTION_ALLOCATION_REPORT', name: 'Pre-Collection Batch Allocation', group: 'GROUP_B', category: 'Collections', icon: '📋', desc: 'Pre-collection batch generation and agent allocation.' },
  { id: 'COLLECTION_TIME_WISE_REPORT', name: 'Hourly Payment Arrival Heatmap', group: 'GROUP_B', category: 'Banking', icon: '⏱️', desc: 'Hourly payment arrival distribution across banking and UPI rails.' },
  { id: 'DISBURSAL_HOURLY_REPORT', name: 'Hourly Payout Releases', group: 'GROUP_B', category: 'Disbursal', icon: '⚡', desc: 'Hourly payout batches released through Bank / Cashfree API.' },
  { id: 'DISBURSAL_HOURLY_SANCTION_MANAGER_WISE', name: 'Hourly Payout by Underwriter', group: 'GROUP_B', category: 'Disbursal', icon: '👔', desc: 'Hourly payouts grouped by underwriter and credit sanction manager.' },
  { id: 'DISBURSAL_MONTH_WISE_DISBURSAL_REPORT', name: 'Monthly Disbursals & Average Ticket', group: 'GROUP_B', category: 'Disbursal', icon: '📊', desc: 'Month-by-month total disbursements, volume, and average ticket size.' },
  { id: 'DISBURSAL_MONTH_WISE_SUMMARY_REPORT', name: 'Monthly Disbursals vs Active Ledger', group: 'GROUP_B', category: 'Disbursal', icon: '📈', desc: 'High-level monthly summary of disbursements vs active ledger.' },
  { id: 'MARCH', name: 'March Financial Year-End Closing', group: 'GROUP_B', category: 'Accounting', icon: '🏁', desc: 'Financial year-end (March Closing) special reconciliation & book balancing report.' },
  { id: 'OUTSTANDING_SANCTION_EXECUTIVE_AMOUNT_WISE_REPORT', name: 'Outstanding by Sanction Officer (Amount)', group: 'GROUP_B', category: 'Credit', icon: '💰', desc: 'Active portfolio outstanding balance grouped by Sanction Officer (Amount-wise).' },
  { id: 'OUTSTANDING_SANCTION_EXECUTIVE_CASE_REPORT_DATE_RANGE', name: 'Delinquent Cases by Sanction Officer', group: 'GROUP_B', category: 'Credit', icon: '🔍', desc: 'Date range filtered delinquent and active cases by Sanction Officer.' },
  { id: 'OUTSTANDING_SANCTION_EXECUTIVE_CASE_WISE_REPORT', name: 'Case-by-Case Underwriter Outstanding', group: 'GROUP_B', category: 'Credit', icon: '📑', desc: 'Case-by-case outstanding balance attributed to the approving underwriter.' },
  { id: 'SALES_HOURLY_STATUS_WISE_REPORT', name: 'Hourly Lead Inflow by Stage', group: 'GROUP_B', category: 'Sales', icon: '🕒', desc: 'Hourly inflow of leads across all stages (New Lead, Telecaller, FCU, Credit, Disbursed).' },
  { id: 'SALES_LEAD_CONVERSION_REPORT_FRESH', name: 'Fresh Borrower Conversion Funnel & TAT', group: 'GROUP_B', category: 'Sales', icon: '⚡', desc: 'Conversion funnel, TAT, and approval velocity for first-time / fresh borrowers.' },
  { id: 'SALES_LEAD_CONVERSION_REPORT_REPEAT', name: 'Repeat Borrower Conversion Velocity', group: 'GROUP_B', category: 'Sales', icon: '🔄', desc: 'Conversion funnel and repeat borrow rate for returning customers.' },
  { id: 'SALES_LEAD_PAN_INDIA_STATUS', name: 'Pan-India Stage Conversion Rates', group: 'GROUP_B', category: 'Sales', icon: '🗺️', desc: 'Geographic breakdown across Indian states and cities with stage conversion rates.' },
  { id: 'SALES_LEAD_REJECTION_ANALYSIS_REPORT', name: 'Rejection Root-Cause Breakdown', group: 'GROUP_B', category: 'Sales', icon: '🛑', desc: 'Root-cause rejection analysis (FOIR, Bureau CIBIL, DPD, Fraud, Uncontactable).' },
  { id: 'SALES_LEAD_SOURCING_CITY_STATUS_WISE', name: 'City Sourcing & Conversion', group: 'GROUP_B', category: 'Sales', icon: '🏙️', desc: 'Lead volume and conversion segmented by applicant residence city.' },
  { id: 'SALES_LEAD_STATUS_SOURCE_WISE', name: 'Acquisition Channel Performance', group: 'GROUP_B', category: 'Sales', icon: '🌐', desc: 'Lead stages grouped by acquisition channel (Direct Web, Organic, Referral, Telecaller).' },
  { id: 'SALES_LEAD_UTM_SOURCE_STATUS_WISE', name: 'UTM Marketing Campaign Attribution', group: 'GROUP_B', category: 'Marketing', icon: '🎯', desc: 'Marketing campaign attribution grouped by UTM Source / Campaign parameter.' },
  { id: 'SALES_LEAD_UTM_SOURCE_STATUS_WISE_NEW', name: 'Campaign Attribution (Fresh Leads)', group: 'GROUP_B', category: 'Marketing', icon: '✨', desc: 'Campaign attribution specifically for fresh/new applicants.' },
  { id: 'SALES_LEAD_UTM_SOURCE_STATUS_WISE_REPEAT', name: 'Campaign Attribution (Repeat Leads)', group: 'GROUP_B', category: 'Marketing', icon: '🔁', desc: 'Campaign attribution specifically for repeat loan applicants.' },
  { id: 'SANCTION_CASE_TYPE_REPORT', name: 'Sanctions by Loan Product Type', group: 'GROUP_B', category: 'Credit', icon: '💳', desc: 'Sanctions categorized by Product/Loan Type (Payday Regular, Flex Day, Emergency Loan).' },
  { id: 'SANCTION_EXECUTIVE_WISE_STATUS_REPORT_FRESH', name: 'Underwriter Queue (Fresh Borrowers)', group: 'GROUP_B', category: 'Credit', icon: '👨‍💼', desc: 'Underwriter approvals, rejections, and pending queue for fresh borrowers.' },
  { id: 'SANCTION_EXECUTIVE_WISE_STATUS_REPORT_REPEAT', name: 'Underwriter Queue (Repeat Borrowers)', group: 'GROUP_B', category: 'Credit', icon: '👨‍💼', desc: 'Underwriter approvals, rejections, and pending queue for repeat borrowers.' }
];

const fmtINR = (val) => {
  const num = Number(val) || 0;
  return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const fmtDateIST = (d) => {
  if (!d) return '—';
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return String(d);
  }
};

const toTitleCase = (str) => {
  if (!str || str === '—' || str === 'N/A' || str === 'null' || str === 'undefined') return 'N/A';
  return String(str)
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const formatMdy = (dateVal) => {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) {
      const parts = String(dateVal).split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          return `${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}/${parts[0]}`;
        } else if (parts[2].length === 4) {
          return `${parseInt(parts[1], 10)}/${parseInt(parts[0], 10)}/${parts[2]}`;
        }
      }
      return String(dateVal);
    }
    const istStr = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
    const istDate = new Date(istStr);
    return `${istDate.getMonth() + 1}/${istDate.getDate()}/${istDate.getFullYear()}`;
  } catch {
    return String(dateVal);
  }
};

const formatMdyTime = (dateVal) => {
  if (!dateVal) return '';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const istStr = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', hour12: false });
    const istDate = new Date(istStr);
    const m = istDate.getMonth() + 1;
    const day = istDate.getDate();
    const y = istDate.getFullYear();
    const hh = istDate.getHours();
    const mm = String(istDate.getMinutes()).padStart(2, '0');
    return `${m}/${day}/${y} ${hh}:${mm}`;
  } catch {
    return String(dateVal);
  }
};

const formatDdMmYy = (dateVal) => {
  if (!dateVal) return '';
  try {
    const d = (dateVal instanceof Date) ? dateVal : new Date(dateVal);
    if (isNaN(d.getTime())) {
      const str = String(dateVal).trim();
      const parts = str.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) { // YYYY-MM-DD
          return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0].slice(-2)}`;
        }
        if (parts[2].length === 4) { // DD-MM-YYYY
          return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2].slice(-2)}`;
        }
      }
      return str;
    }
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit'
    });
    return formatter.format(d).replace(/\//g, '-');
  } catch {
    return String(dateVal);
  }
};

const formatDdMmYyyy = (dateVal) => {
  if (!dateVal) return '';
  try {
    const d = (dateVal instanceof Date) ? dateVal : new Date(dateVal);
    if (isNaN(d.getTime())) {
      const str = String(dateVal).trim();
      const parts = str.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) { // YYYY-MM-DD
          return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
        }
        if (parts[2].length === 4) { // DD-MM-YYYY
          return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2]}`;
        }
      }
      return str;
    }
    const istStr = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
    const istDate = new Date(istStr);
    const day = String(istDate.getDate()).padStart(2, '0');
    const m = String(istDate.getMonth() + 1).padStart(2, '0');
    const y = istDate.getFullYear();
    return `${day}-${m}-${y}`;
  } catch {
    return String(dateVal);
  }
};

const normalizeDateToYmd = (dStr) => {
  if (!dStr || dStr === 'all') return null;
  const str = String(dStr).trim();
  const parts = str.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) { // YYYY-MM-DD
      return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
    }
    if (parts[2].length === 4) { // DD-MM-YYYY
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  return str;
};


export const misReportModel = {
  getCatalog() {
    return {
      success: true,
      totalReports: REPORT_CATALOG.length,
      groupA_Count: REPORT_CATALOG.filter(r => r.group === 'GROUP_A').length,
      groupB_Count: REPORT_CATALOG.filter(r => r.group === 'GROUP_B').length,
      reports: REPORT_CATALOG
    };
  },

  async getReportData(reportId, { startDate, endDate, search = '', limit = 1000 } = {}) {
    const reportMeta = REPORT_CATALOG.find(r => r.id === reportId) || {
      id: reportId || 'GENERIC_REPORT',
      name: 'Business Operations Report',
      category: 'General',
      group: 'GROUP_A'
    };

    const istNow = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      second: '2-digit',
      hour12: true
    });

    let headers = [];
    let rows = [];
    let totalAmount = 0;

    const hasDateRange = startDate && endDate && startDate !== 'all' && startDate !== '2025-01-01';
    const startStr = hasDateRange ? `${startDate} 00:00:00` : null;
    const endStr = hasDateRange ? `${endDate} 23:59:59` : null;

    // 1. DUPLICATE LEADS REGISTER
    if (reportId === 'LEAD_DUPLICATE') {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City', 
        'State', 
        'Company / Employer',
        'Duplicate Match Key', 
        'Duplicate Count', 
        'Requested Amount (₹)', 
        'Current Stage', 
        'Lead Status', 
        'Assigned Officer',
        'Application Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          u.mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          dup_info.matched_key,
          dup_info.duplicate_count,
          COALESCE(l.requested_amount, 0) AS requested_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          COALESCE(l.reviewed_by, 'Unassigned') AS reviewer,
          l.created_at
        FROM leads l
        JOIN users u ON l.user_id = u.id
        JOIN (
          SELECT u2.mobile_number, COUNT(l2.id) AS duplicate_count, 'Duplicate Mobile Number' AS matched_key
          FROM leads l2
          JOIN users u2 ON l2.user_id = u2.id
          GROUP BY u2.mobile_number
          HAVING duplicate_count > 1
        ) dup_info ON u.mobile_number = dup_info.mobile_number
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY u.mobile_number, l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.requested_amount) || 0;
        totalAmount += amt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city, 
          r.state, 
          r.employer,
          r.matched_key, 
          String(r.duplicate_count), 
          fmtINR(amt), 
          r.stage, 
          r.lead_status, 
          r.reviewer,
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 2. CUSTOMER REFERENCES MASTER
    else if (reportId === 'REFERENCE_DATA') {
      headers = [
        'Ref ID', 
        'Borrower Name', 
        'Borrower Mobile', 
        'Borrower Email',
        'Borrower PAN',
        'City',
        'State',
        'Current Address',
        'Primary Reference Name', 
        'Primary Relation', 
        'Primary Reference Mobile', 
        'Secondary Reference Name',
        'Secondary Relation',
        'Secondary Reference Mobile',
        'Registered Date (IST)'
      ];
      let sql = `
        SELECT 
          u.id AS ref_id,
          COALESCE(u.name, 'Applicant') AS borrower_name,
          COALESCE(u.mobile_number, '') AS borrower_mobile,
          COALESCE(u.email, '—') AS borrower_email,
          COALESCE(u.pan_number, '—') AS borrower_pan,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.current_address, 'N/A') AS address,
          COALESCE(u.reference1_name, 'Primary Reference') AS ref1_name,
          COALESCE(u.reference1_relation, 'Family') AS ref1_relation,
          COALESCE(u.reference1_phone, '—') AS ref1_phone,
          COALESCE(u.reference2_name, 'Secondary Reference') AS ref2_name,
          COALESCE(u.reference2_relation, 'Colleague') AS ref2_relation,
          COALESCE(u.reference2_phone, '—') AS ref2_phone,
          u.created_at
        FROM users u
        WHERE u.reference1_name IS NOT NULL OR u.reference1_phone IS NOT NULL
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND u.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY u.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => [
        `REF-${r.ref_id}`, 
        r.borrower_name, 
        r.borrower_mobile, 
        r.borrower_email,
        r.borrower_pan,
        r.city,
        r.state,
        r.address,
        r.ref1_name, 
        r.ref1_relation, 
        r.ref1_phone, 
        r.ref2_name,
        r.ref2_relation,
        r.ref2_phone,
        fmtDateIST(r.created_at)
      ]);
    }

    // 3. CIBIL & BUREAU SCORES
    else if (reportId === 'CIBIL_REPORT') {
      headers = [
        'Report Record ID', 
        'Customer Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'CRIF Bureau Score', 
        'Experian Bureau Score', 
        'AI CIBIL Score', 
        'Bureau Risk Category',
        'Active Accounts', 
        'Total Accounts', 
        'Generated At (IST)'
      ];
      let sql = `
        SELECT 
          crd.id AS report_id,
          COALESCE(u.name, 'Customer') AS customer_name,
          COALESCE(u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, '—') AS email,
          COALESCE(u.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(crd.crif_score, 'N/A') AS crif_score,
          COALESCE(crd.experian_score, 'N/A') AS experian_score,
          COALESCE(crd.cibil_score, 'N/A') AS ai_cibil_score,
          CASE 
            WHEN CAST(crd.crif_score AS UNSIGNED) >= 750 THEN 'Low Risk (Prime)'
            WHEN CAST(crd.crif_score AS UNSIGNED) >= 650 THEN 'Medium Risk (Near Prime)'
            ELSE 'High Risk / Thin File'
          END AS risk_cat,
          COALESCE(crd.active_accounts, crd.crif_active_accounts, 0) AS active_accounts,
          COALESCE(crd.total_accounts, crd.crif_total_accounts, 0) AS total_accounts,
          crd.created_at
        FROM credit_report_details crd
        LEFT JOIN users u ON crd.user_id = u.id
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND crd.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY crd.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => [
        `BUR-${r.report_id}`, 
        r.customer_name, 
        r.mobile_number, 
        r.email,
        r.pan_number,
        r.city,
        r.state,
        String(r.crif_score), 
        String(r.experian_score), 
        String(r.ai_cibil_score), 
        r.risk_cat,
        String(r.active_accounts), 
        String(r.total_accounts), 
        fmtDateIST(r.created_at)
      ]);
    }

    // 4. API COST ANALYTICS
    else if (reportId === 'API_COST') {
      headers = [
        'Log ID', 
        'Request ID', 
        'API Service Name', 
        'Vendor / Service Provider', 
        'Module Stage', 
        'Caller Name', 
        'Customer / Lead Ref', 
        'Unit Cost (₹)', 
        'Base Cost (₹)', 
        'Execution Time (ms)', 
        'Response Status', 
        'Invoked At (IST)'
      ];
      let sql = `
        SELECT 
          al.id AS log_id,
          COALESCE(al.request_id, CONCAT('REQ-', al.id)) AS request_id,
          COALESCE(al.api_name, 'API Service') AS api_name,
          COALESCE(al.service_provider, 'Provider') AS service_provider,
          COALESCE(al.module_stage, 'SYSTEM') AS module_stage,
          COALESCE(al.caller_name, u.name, 'System') AS caller_name,
          COALESCE(al.lead_id, CONCAT('USER-', al.user_id), '—') AS lead_id,
          CAST(COALESCE(al.unit_cost, al.base_cost, 0) AS DECIMAL(10,2)) AS unit_cost,
          CAST(COALESCE(al.base_cost, 0) AS DECIMAL(10,2)) AS base_cost,
          COALESCE(al.execution_time_ms, 0) AS execution_time_ms,
          COALESCE(al.status, 'SUCCESS') AS status,
          al.created_at
        FROM api_logs al
        LEFT JOIN users u ON al.user_id = u.id
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND al.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY al.id DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const cost = Number(r.unit_cost) || 0;
        totalAmount += cost;
        return [
          `LOG-${r.log_id}`,
          r.request_id,
          r.api_name,
          r.service_provider,
          r.module_stage,
          r.caller_name,
          r.lead_id,
          fmtINR(cost),
          fmtINR(r.base_cost),
          `${r.execution_time_ms} ms`,
          r.status,
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 5. ENACH & BANKING MANDATES
    else if (reportId.includes('ENACH') || reportId === 'LOAN_PENDING_BANKING_DATA') {
      headers = [
        'Mandate Ref', 
        'Lead ID', 
        'Customer Name', 
        'Customer Phone', 
        'Email',
        'PAN Number',
        'Bank Name', 
        'Account Number', 
        'IFSC Code', 
        'Mandate Amount (₹)', 
        'Max Cap Amount (₹)', 
        'UMRN Reference', 
        'Auth Mode', 
        'Mandate Status', 
        'Clearing Frequency',
        'Registration Date (IST)'
      ];
      let sql = `
        SELECT 
          cba.id AS mandate_id,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', cba.user_id)) AS lead_id,
          COALESCE(u.name, 'Customer') AS customer_name,
          COALESCE(u.mobile_number, l.mobile, '') AS customer_phone,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(cba.bank_name, '—') AS bank_name,
          COALESCE(cba.account_number, '—') AS bank_account_number,
          COALESCE(cba.ifsc_code, '—') AS bank_ifsc,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS mandate_amount,
          CAST(COALESCE(cba.enach_max_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS max_amount,
          COALESCE(cba.enach_urn, cba.enach_mandate_id, '—') AS urn,
          COALESCE(cba.enach_auth_mode, 'NetBanking / Debit Card') AS auth_mode,
          COALESCE(cba.enach_status, cba.verification_status, 'PENDING') AS status,
          'Monthly / Ad-hoc' AS frequency,
          cba.created_at
        FROM customer_bank_accounts cba
        JOIN users u ON cba.user_id = u.id
        LEFT JOIN leads l ON (l.user_id = u.id OR l.id = cba.lead_id)
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND cba.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY cba.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.mandate_amount) || 0;
        totalAmount += amt;
        return [
          `MND-${r.mandate_id}`, 
          r.lead_id, 
          r.customer_name, 
          r.customer_phone, 
          r.email,
          r.pan_number,
          r.bank_name, 
          r.bank_account_number, 
          r.bank_ifsc, 
          fmtINR(amt), 
          fmtINR(r.max_amount), 
          r.urn, 
          r.auth_mode, 
          r.status, 
          r.frequency,
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 6. FIELD OPERATIONS & VISITS
    else if (reportId.includes('VISIT')) {
      headers = [
        'Verification ID', 
        'Lead Reference', 
        'Customer Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'Residence Address', 
        'City',
        'State',
        'Verification Type',
        'Verification Outcome', 
        'FCU Risk Status',
        'Field Officer / Agent', 
        'Submitted At (IST)'
      ];
      let sql = `
        SELECT 
          l.id AS verif_id,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Customer') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.current_address, 'Address on file') AS address,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          'Physical Residence & Office' AS verif_type,
          COALESCE(l.status, 'Verification In Progress') AS outcome,
          CASE WHEN l.status LIKE '%FRAUD%' OR l.status LIKE '%REJECT%' THEN 'High Risk' ELSE 'Verified Clear' END AS fcu_risk,
          COALESCE(l.reviewed_by, 'Field Agent') AS agent,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE l.status LIKE '%FIELD%' OR l.current_stage = 'FCU' OR l.status = 'FCU_APPROVED'
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => [
        `VST-${r.verif_id}`, 
        r.lead_id, 
        r.customer_name, 
        r.mobile_number, 
        r.email,
        r.pan_number,
        r.address, 
        r.city,
        r.state,
        r.verif_type,
        r.outcome, 
        r.fcu_risk,
        r.agent, 
        fmtDateIST(r.created_at)
      ]);
    }

    // 7. TELECALLING & CALL FOLLOW-UPS
    else if (reportId === 'CALL_LOAN_FOLLOWUP' || reportId === 'COLLECTION_CALL_FOLLOWUP_STATUS_WISE' || reportId === 'COLLECTION_CALL_FOLLOWUP_WITH_TIME') {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'City',
        'State',
        'Company / Employer',
        'Monthly Salary (₹)',
        'Requested Amount (₹)', 
        'Lifecycle Stage', 
        'Lead Status', 
        'Disposition Notes',
        'Assigned Telecaller', 
        'Acquisition Source', 
        'Application Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          COALESCE(l.notes, 'Interested - Awaiting Salary Slip') AS disposition_notes,
          COALESCE(l.reviewed_by, pu.name, 'Telecaller Team') AS reviewer,
          COALESCE(l.source, 'Direct Web') AS source,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN panel_users pu ON l.assigned_to = pu.id
        WHERE (l.current_stage = 'TELECALLER' OR l.status LIKE '%TELECALLER%' OR l.status = 'NEW_LEAD')
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.requested_amount) || 0;
        totalAmount += amt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.city,
          r.state,
          r.employer,
          fmtINR(r.monthly_income),
          fmtINR(amt), 
          r.stage, 
          r.lead_status, 
          r.disposition_notes,
          r.reviewer, 
          r.source, 
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 8. BLACKLISTED BORROWERS & RISK
    else if (reportId === 'BLACK_LISTED') {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Company / Employer',
        'Monthly Income (₹)',
        'Requested Amount (₹)',
        'Blacklist / Fraud Reason', 
        'Fraud Rule Matched',
        'Officer Remarks', 
        'Risk Status', 
        'Flagged By Officer', 
        'Flagged Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          COALESCE(l.rejection_reason, l.status, 'High-Risk / Fraud Profile') AS rejection_reason,
          'Suspicious KYC / Defaulted Tradelines' AS fraud_rule,
          COALESCE(l.notes, 'Marked by risk officer') AS remarks,
          'PERMANENT BLACKLIST' AS is_fraud,
          COALESCE(l.rejected_by, l.reviewed_by, 'Risk & Fraud Unit') AS rejected_by,
          COALESCE(l.rejected_at, l.updated_at, l.created_at) AS rejected_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE l.status LIKE '%FRAUD%' OR l.status LIKE '%BLACK%' OR l.notes LIKE '%fraud%' OR l.rejection_reason LIKE '%fraud%'
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.requested_amount) || 0;
        totalAmount += amt;
        return [
          r.lead_id, 
          r.customer_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city,
          r.state,
          r.employer,
          fmtINR(r.monthly_income),
          fmtINR(amt),
          r.rejection_reason, 
          r.fraud_rule,
          r.remarks, 
          r.is_fraud, 
          r.rejected_by, 
          fmtDateIST(r.rejected_at)
        ];
      });
    }

    // 9. REJECTED LEADS ARCHIVE (Exact 26-field format)
    else if (reportId === 'LEAD_REJECTED' || reportId === 'SALES_LEAD_REJECTION_ANALYSIS_REPORT') {
      headers = [
        'Lead ID',
        'Customer Name',
        'PanCard',
        'User Type',
        'Monthly Income',
        'Loan Applied',
        'CIBIL',
        'Obligations',
        'Lead Source',
        'UTM Source',
        'DOB',
        'Gender',
        'State',
        'City',
        'Status',
        'Initiated Date',
        'Screen By',
        'Screener Process Date',
        'Sanction By',
        'Modified Date',
        'Sanction Process Date',
        'Rejected Date',
        'Rejected By',
        'Reason',
        'Mobile',
        'Email'
      ];
      let sql = `
        SELECT 
          l.id AS lead_id,
          UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
          UPPER(COALESCE(u.pan_number, l.pan_number, '')) AS pancard,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_applied,
          COALESCE(NULLIF(l.cibil_score, 0), NULLIF(l.crif_score, 0), '') AS cibil,
          CAST(COALESCE(cam.appraised_obligations, 0) AS DECIMAL(15,2)) AS obligations,
          UPPER(COALESCE(NULLIF(l.source, ''), 'FRIENDLYSALARY.COM')) AS lead_source,
          COALESCE(NULLIF(l.campaign, ''), NULLIF(l.source_reference, ''), 'Instant Journey') AS utm_source,
          COALESCE(u.date_of_birth, pan.dob) AS dob,
          UPPER(COALESCE(NULLIF(u.gender, ''), 'MALE')) AS gender,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.city, 'N/A') AS city,
          'REJECT' AS status,
          l.created_at AS initiated_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.panel_name = 'TELECALLER' ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to LIMIT 1),
            ''
          )) AS screen_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.panel_name = 'TELECALLER' ORDER BY pl.id ASC LIMIT 1),
            l.credit_assigned_at,
            l.created_at
          ) AS screener_process_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%CREDIT%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            l.rejected_by,
            'HIMANSHU'
          )) AS sanction_by,
          COALESCE(l.updated_at, l.created_at) AS modified_date,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%CREDIT%') ORDER BY pl.id DESC LIMIT 1),
            l.updated_at,
            l.created_at
          ) AS sanction_process_date,
          COALESCE(l.rejected_at, l.updated_at, l.created_at) AS rejected_date,
          UPPER(COALESCE(
            l.rejected_by,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            'HIMANSHU'
          )) AS rejected_by,
          UPPER(COALESCE(NULLIF(l.rejection_reason, ''), 'DUPLICATE LEAD')) AS reason,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          UPPER(COALESCE(l.email, u.email, '')) AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN pan_card_details pan ON (pan.user_id = u.id OR pan.pan_number = l.pan_number)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE (l.status = 'REJECTED' OR l.status LIKE '%REJECT%' OR l.rejected_at IS NOT NULL)
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND DATE(COALESCE(l.rejected_at, l.updated_at, l.created_at)) BETWEEN ? AND ?`;
        params.push(startDate, endDate);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ? OR l.rejection_reason LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(l.rejected_at, l.updated_at, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const inc = Number(r.monthly_income) || 0;
        const applied = Number(r.loan_applied) || 0;
        const oblg = Number(r.obligations) || 0;
        totalAmount += applied;

        return [
          r.lead_id || '',
          r.customer_name || '',
          r.pancard || '',
          r.user_type || 'NEW',
          inc > 0 ? inc : '',
          applied,
          r.cibil || '',
          oblg,
          r.lead_source || 'FRIENDLYSALARY.COM',
          r.utm_source || 'Instant Journey',
          formatMdy(r.dob),
          r.gender || 'MALE',
          toTitleCase(r.state),
          toTitleCase(r.city),
          'REJECT',
          formatMdyTime(r.initiated_date),
          r.screen_by || '',
          formatMdyTime(r.screener_process_date),
          r.sanction_by || '',
          formatMdyTime(r.modified_date),
          formatMdyTime(r.sanction_process_date),
          formatMdyTime(r.rejected_date),
          r.rejected_by || '',
          r.reason || 'DUPLICATE LEAD',
          r.mobile || '',
          r.email || ''
        ];
      });
    }

    // 9B. DEDICATED INSTITUTIONAL LEAD TOTAL REPORT (Exact 46-field format from User Spreadsheet)
    else if (reportId === 'LEAD_TOTAL') {
      headers = [
        'Lead ID',
        'Loan No',
        'Customer ID',
        'Customer Name',
        'Religion',
        'PanCard',
        'OTP verification',
        'User Type',
        'Monthly Income',
        'Loan Applied',
        'Loan Recommended',
        'Admin Fee',
        'Tenure',
        'Interest',
        'Repayment Amount',
        'Repayment Date',
        'CIBIL',
        'Obligations',
        'Lead Source',
        'UTM Source',
        'UTM Campaign',
        'DOB',
        'Gender',
        'Branch',
        'State',
        'City',
        'Status',
        'Initiated DateTime',
        'Screen By',
        'Screener Assign Date',
        'Screener Recommended',
        'Sanction By',
        'Sanction Assign Date',
        'Sanction Recommended',
        'Sanction Approved By',
        'Sanction Approved Date',
        'CAM SAVE DateTime',
        'Customer Acceptance',
        'Disbursal By',
        'Disbursal Assign Date',
        'Disbursal Recommended',
        'Disbursal Approved By',
        'Final Disbursed Date',
        'Rejected Reason',
        'Mobile',
        'Email'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(ln.loan_account_number, la.id, '') AS loan_no,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
          COALESCE(u.religion, '') AS religion,
          UPPER(COALESCE(u.pan_number, l.pan_number, '')) AS pancard,
          'YES' AS otp_verification,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_applied,
          CAST(COALESCE(cam.loan_recommended, l.approved_amount, 0) AS DECIMAL(15,2)) AS loan_recommended,
          CAST(COALESCE(cam.admin_fee, ln.fees_amount, 0) AS DECIMAL(15,2)) AS admin_fee,
          COALESCE(cam.tenure_days, ln.tenure_days, 30) AS tenure,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, '') AS interest,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, 0) AS DECIMAL(15,2)) AS repayment_amount,
          COALESCE(ln.maturity_date, cam.repay_date) AS repayment_date,
          COALESCE(NULLIF(l.cibil_score, 0), NULLIF(l.crif_score, 0), '') AS cibil,
          CAST(COALESCE(cam.appraised_obligations, 0) AS DECIMAL(15,2)) AS obligations,
          UPPER(COALESCE(NULLIF(l.source, ''), 'FRIENDLYSALARY.COM')) AS lead_source,
          COALESCE(NULLIF(l.campaign, ''), NULLIF(l.source_reference, ''), 'Instant Journey') AS utm_source,
          COALESCE(NULLIF(l.campaign, ''), NULLIF(l.source_reference, ''), 'Instant Journey') AS utm_campaign,
          COALESCE(u.date_of_birth, pan.dob) AS dob,
          UPPER(COALESCE(NULLIF(u.gender, ''), 'MALE')) AS gender,
          COALESCE(u.state, u.city, 'West Bengal') AS branch,
          COALESCE(u.state, 'West Bengal') AS state,
          COALESCE(u.city, '24 Parganas') AS city,
          CASE
            WHEN l.status = 'NEW_LEAD' OR l.status IS NULL OR l.status = 'NEW' THEN 'LEAD-NEW'
            ELSE UPPER(l.status)
          END AS status,
          l.created_at AS initiated_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.panel_name = 'TELECALLER' ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent LIMIT 1),
            l.reviewed_by,
            ''
          )) AS screen_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.panel_name = 'TELECALLER' ORDER BY pl.id ASC LIMIT 1),
            l.credit_assigned_at,
            l.fi_assigned_at,
            l.created_at
          ) AS screener_assign_date,
          COALESCE(cam.loan_recommended, l.approved_amount, '') AS screener_recommended,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanction_by,
          COALESCE(l.credit_assigned_at, l.updated_at, l.created_at) AS sanction_assign_date,
          COALESCE(cam.loan_recommended, l.approved_amount, '') AS sanction_recommended,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.action LIKE '%SANCTION_APPROV%' ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanction_approved_by,
          COALESCE(l.updated_at, l.created_at) AS sanction_approved_date,
          cam.created_at AS cam_save_datetime,
          CASE 
            WHEN l.current_stage IN ('DISBURSAL', 'DISBURSED', 'COMPLETED', 'CLOSED') OR l.status IN ('SANCTIONED', 'DISBURSED', 'CLOSED') THEN 'YES'
            ELSE ''
          END AS customer_acceptance,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTANT' OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.role IN ('ACCOUNTANT', 'DISBURSAL') LIMIT 1),
            ''
          )) AS disbursal_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, '') AS disbursal_assign_date,
          COALESCE(ln.principal_amount, l.approved_amount, '') AS disbursal_recommended,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.action LIKE '%DISBURS%' ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS disbursal_approved_by,
          COALESCE(d.disbursed_at, ln.disbursement_date) AS final_disbursed_date,
          UPPER(COALESCE(l.rejection_reason, '')) AS rejected_reason,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN pan_card_details pan ON (pan.user_id = u.id OR pan.pan_number = l.pan_number)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE 1=1
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeLeadTotal = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeLeadTotal) {
        sql += ` AND DATE(l.created_at) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ? OR ln.loan_account_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const inc = Number(r.monthly_income) || 0;
        const applied = Number(r.loan_applied) || 0;
        const recommended = Number(r.loan_recommended) || 0;
        const adminFee = Number(r.admin_fee) || 0;
        const repayAmt = Number(r.repayment_amount) || 0;
        const oblg = Number(r.obligations) || 0;
        totalAmount += applied;

        return [
          r.lead_id || '',
          r.loan_no || '',
          r.customer_id || '',
          r.customer_name || '',
          r.religion || '',
          r.pancard || '',
          r.otp_verification || 'YES',
          r.user_type || 'NEW',
          inc > 0 ? inc : '',
          applied > 0 ? applied : '',
          recommended > 0 ? recommended : '',
          adminFee > 0 ? adminFee : '',
          r.tenure ? Number(r.tenure) : '',
          r.interest ? Number(r.interest) : '',
          repayAmt > 0 ? repayAmt : '',
          formatMdy(r.repayment_date),
          r.cibil || '',
          oblg,
          r.lead_source || 'FRIENDLYSALARY.COM',
          r.utm_source || 'Instant Journey',
          r.utm_campaign || 'Instant Journey',
          formatMdy(r.dob),
          r.gender || 'MALE',
          toTitleCase(r.branch),
          toTitleCase(r.state),
          toTitleCase(r.city),
          r.status || 'LEAD-NEW',
          formatMdyTime(r.initiated_date),
          r.screen_by || '',
          formatMdyTime(r.screener_assign_date),
          r.screener_recommended || '',
          r.sanction_by || '',
          formatMdyTime(r.sanction_assign_date),
          r.sanction_recommended || '',
          r.sanction_approved_by || '',
          formatMdyTime(r.sanction_approved_date),
          formatMdyTime(r.cam_save_datetime),
          r.customer_acceptance || '',
          r.disbursal_by || '',
          formatMdyTime(r.disbursal_assign_date),
          r.disbursal_recommended || '',
          r.disbursal_approved_by || '',
          formatMdy(r.final_disbursed_date),
          r.rejected_reason || '',
          r.mobile || '',
          r.email || ''
        ];
      });
    }

    // 10. LEGAL NOTICE DATA
    else if (reportId === 'LEGAL_NOTICE_DATA') {
      headers = [
        'Loan ID', 
        'Lead Reference',
        'Borrower Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'Permanent Address',
        'City',
        'State',
        'Sanctioned Principal (₹)', 
        'Total Repayable (₹)', 
        'Outstanding Balance (₹)', 
        'Delinquency DPD',
        'Notice Type',
        'Scheduled Due Date', 
        'Loan Status', 
        'Legal Officer'
      ];
      let sql = `
        SELECT 
          COALESCE(ln.loan_account_number, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) AS loan_id,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_ref,
          COALESCE(l.name, u.name, 'Customer') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '—') AS mobile,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.current_address, 'Address on file') AS address,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.08, 0) AS DECIMAL(15,2)) AS total_repayable,
          CAST(COALESCE(la.outstanding, ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.08, 0) AS DECIMAL(15,2)) AS outstanding,
          CASE 
            WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
            ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
          END AS dpd_status,
          'Section 138 / Section 25 NIA Notice' AS notice_type,
          COALESCE(la.due_date, ln.maturity_date) AS due_date,
          CASE WHEN l.status IN ('OVERDUE', 'Overdue') THEN 'Overdue' ELSE 'Active' END AS status,
          COALESCE(l.reviewed_by, 'Legal Recovery Desk') AS agent,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.phone = l.mobile)
        LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE (l.status IN ('OVERDUE', 'Overdue', 'NPA', 'DEFAULT') OR l.status IN ('DISBURSED', 'ACTIVE') OR la.id IS NOT NULL)
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const out = Number(r.outstanding) || 0;
        totalAmount += out;
        return [
          r.loan_id, 
          r.lead_ref,
          r.customer_name, 
          r.mobile, 
          r.email,
          r.pan_number,
          r.address,
          r.city,
          r.state,
          fmtINR(r.sanctioned_amount), 
          fmtINR(r.total_repayable), 
          fmtINR(out), 
          r.dpd_status,
          r.notice_type,
          r.due_date ? fmtDateIST(r.due_date) : '—', 
          r.status, 
          r.agent
        ];
      });
    }

    // 11. CLOSED LOANS & NOC REGISTER (Exact 28-field Institutional Ledger)
    else if (reportId === 'LOAN_CLOSE') {
      headers = [
        'lead ID',
        'State Name',
        'City Name',
        'Loan No',
        'Customer Name',
        'Pancard',
        'User Type',
        'Loan Amount',
        'Loan Repay Amount',
        'ROI',
        'Tenure',
        'Loan Disburse Date',
        'Loan Repay Date',
        'Date Of Receive',
        'Loan Status',
        'Payment Mode',
        'Discount',
        'Total Received Amount',
        'Recovery By',
        'Recovery Date',
        'Verified By',
        'Verified Date',
        'Company Account',
        'Refrence Number',
        'Remark',
        'NOC',
        'NOC Sent By',
        'NOC Sent DateTime'
      ];
      let sql = `
        SELECT 
          l.id AS lead_id,
          l.lead_number,
          l.user_id,
          COALESCE(u.state, 'N/A') AS state_name,
          COALESCE(u.city, 'N/A') AS city_name,
          COALESCE(
            ln.loan_account_number, 
            la.id, 
            l.loan_id,
            l.lead_number,
            ''
          ) AS loan_no,
          UPPER(COALESCE(u.name, l.name, 'Customer')) AS customer_name,
          UPPER(COALESCE(u.pan_number, l.pan_number, '—')) AS pancard,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.32, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          COALESCE(ln.tenure_days, cam.tenure_days, 30) AS tenure,
          COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS loan_repay_date,
          COALESCE(p.payment_date, lr.payment_time, l.updated_at, ln.updated_at) AS date_of_receive,
          'CLOSED' AS loan_status,
          UPPER(COALESCE(p.payment_method, lr.payment_method, 'BANK TRANSFER')) AS payment_mode,
          CAST(COALESCE(NULLIF(p.discount_amount, 0), ln.discount_amount, 0) + COALESCE(NULLIF(p.waiver_amount, 0), ln.waiver_amount, 0) AS DECIMAL(15,2)) AS discount,
          CAST(COALESCE(p.amount, lr.amount, GREATEST(0, COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.32, 0) - (COALESCE(NULLIF(p.discount_amount, 0), ln.discount_amount, 0) + COALESCE(NULLIF(p.waiver_amount, 0), ln.waiver_amount, 0)))) AS DECIMAL(15,2)) AS total_received_amount,
          UPPER(COALESCE(
            l.collection_agent,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS recovery_by,
          COALESCE(p.payment_date, p.created_at, lr.payment_time, l.updated_at) AS recovery_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%CLOSE%' OR pl.action LIKE '%VERIF%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            ''
          )) AS verified_by,
          COALESCE(l.updated_at, p.created_at, NOW()) AS verified_date,
          COALESCE(u.bank_name, '') AS company_account,
          COALESCE(p.transaction_reference, lr.bank_reference, lr.razorpay_payment_id, '—') AS refrence_number,
          UPPER(COALESCE(p.remarks, 'LOAN CLOSED')) AS remark,
          'NO' AS noc,
          '' AS noc_sent_by,
          '' AS noc_sent_datetime
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN (SELECT * FROM payments WHERE id IN (SELECT MAX(id) FROM payments WHERE status = 'SUCCESS' GROUP BY COALESCE(lead_id, loan_id))) p ON (p.lead_id = l.id OR p.loan_id = ln.id)
        LEFT JOIN (SELECT * FROM loan_repayments WHERE id IN (SELECT MAX(id) FROM loan_repayments WHERE status IN ('SUCCESS', 'PAID', 'COMPLETED') GROUP BY COALESCE(user_id, loan_id))) lr ON (lr.user_id = l.user_id OR lr.loan_id = ln.loan_account_number)
        WHERE (l.status IN ('Closed', 'CLOSED', 'COMPLETED', 'Completed', 'SETTLED', 'PAID') OR ln.status IN ('CLOSED', 'Closed', 'COMPLETED', 'Completed', 'SETTLED', 'PAID'))
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND DATE(COALESCE(p.payment_date, lr.payment_time, l.updated_at, ln.updated_at)) BETWEEN ? AND ?`;
        params.push(startDate, endDate);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(p.payment_date, lr.payment_time, l.updated_at, ln.updated_at) DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        const repayAmt = Number(r.loan_repay_amount) || 0;
        const disc = Number(r.discount) || 0;
        const receivedAmt = Number(r.total_received_amount) || (repayAmt > 0 ? Math.max(0, repayAmt - disc) : amt);
        totalAmount += receivedAmt;

        return [
          r.lead_id || '',
          toTitleCase(r.state_name),
          toTitleCase(r.city_name),
          r.loan_no || '',
          r.customer_name || '',
          r.pancard || '',
          r.user_type || 'NEW',
          amt,
          repayAmt,
          Number(r.roi) || 1,
          Number(r.tenure) || 30,
          formatMdy(r.loan_disburse_date),
          formatMdy(r.loan_repay_date),
          formatMdy(r.date_of_receive),
          'CLOSED',
          r.payment_mode || 'BANK TRANSFER',
          disc,
          receivedAmt,
          r.recovery_by || '',
          formatMdyTime(r.recovery_date),
          r.verified_by || '',
          formatMdyTime(r.verified_date),
          r.company_account || '',
          r.refrence_number || '—',
          r.remark || 'LOAN CLOSED',
          r.noc || 'NO',
          r.noc_sent_by || '',
          r.noc_sent_datetime || ''
        ];
      });
    }

    // 12. PENDING DISBURSALS QUEUE
    else if (reportId === 'LOAN_PENDING') {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Company / Employer',
        'Monthly Salary (₹)',
        'Requested Amount (₹)', 
        'Approved Limit (₹)', 
        'Tenure (Days)',
        'Daily ROI (%)',
        'Net Bank Payout (₹)',
        'Bank Name',
        'Account Number',
        'IFSC Code',
        'Current Stage', 
        'Queue Status', 
        'Reviewer / Underwriter', 
        'Approved Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(cam.tenure_days, 30) AS tenure_days,
          COALESCE(cam.roi_daily_percent, '1.0') AS roi_percent,
          CAST(COALESCE(cam.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
          COALESCE(cba.bank_name, u.bank_name, 'Direct Bank') AS bank_name,
          COALESCE(cba.account_number, u.account_number, '—') AS account_no,
          COALESCE(cba.ifsc_code, u.ifsc_code, '—') AS ifsc_code,
          COALESCE(l.current_stage, 'ACCOUNTS') AS stage,
          COALESCE(l.status, 'SENT_TO_ACCOUNTS') AS lead_status,
          COALESCE(l.reviewed_by, 'Accounts Team') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN customer_bank_accounts cba ON cba.user_id = l.user_id
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE (l.current_stage IN ('ACCOUNTS', 'DISBURSAL') OR l.status IN ('SENT_TO_ACCOUNTS', 'SANCTION_ACCEPTED', 'AGREEMENT_ACCEPTED', 'ENACH_ACTIVE'))
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.approved_amount) || 0;
        totalAmount += amt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city,
          r.state,
          r.employer,
          fmtINR(r.monthly_income),
          fmtINR(r.requested_amount), 
          fmtINR(amt), 
          String(r.tenure_days),
          `${r.roi_percent}%`,
          fmtINR(r.net_disbursed),
          r.bank_name,
          r.account_no,
          r.ifsc_code,
          r.stage, 
          r.lead_status, 
          r.reviewer, 
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 13. DISBURSAL ON-HOLD CASES
    else if (reportId === 'LOAN_DISBURSE_HOLD') {
      headers = [
        'Lead / Loan ID', 
        'Borrower Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Company / Employer',
        'Approved Amount (₹)', 
        'Hold Stage', 
        'Hold Remarks / Reason', 
        'Flagged Officer', 
        'Hold Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'ACCOUNTS') AS stage,
          COALESCE(l.notes, l.status, 'Penny Drop / Bank Account Verification Pending') AS hold_reason,
          COALESCE(l.reviewed_by, 'Accounts Team') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE (l.status LIKE '%hold%' OR l.status LIKE '%pause%')
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.approved_amount) || 0;
        totalAmount += amt;
        return [
          r.lead_id, 
          r.customer_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city,
          r.state,
          r.employer,
          fmtINR(amt), 
          r.stage, 
          r.hold_reason, 
          r.reviewer, 
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 14. DISBURSAL SEND-BACK REGISTER
    else if (reportId === 'LOAN_DISBURSE_SEND_BACK') {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Stage Sent Back To', 
        'Send-Back Remarks / Discrepancy', 
        'Flagged By Officer', 
        'Send-Back Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(l.current_stage, 'CREDIT') AS stage,
          COALESCE(l.notes, l.status, 'Salary slip clarification requested by accounts') AS reviewer_notes,
          COALESCE(l.reviewed_by, 'Accounts / Credit') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE (l.status LIKE '%send%back%' OR l.status LIKE '%sent%back%' OR l.status LIKE '%recheck%' OR l.status = 'SENT_TO_FCU_BY_CREDIT')
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => [
        r.lead_id, 
        r.customer_name, 
        r.mobile_number, 
        r.email,
        r.pan_number,
        r.city,
        r.state,
        r.stage, 
        r.reviewer_notes, 
        r.reviewer, 
        fmtDateIST(r.created_at)
      ]);
    }

    // 15. WAIVED & SETTLED LOANS
    else if (reportId === 'LOAN_WAIVED') {
      headers = [
        'Loan ID', 
        'Lead Reference',
        'Borrower Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Sanctioned Principal (₹)', 
        'Total Repayable (₹)', 
        'Waived / Discounted Amount (₹)',
        'Total Collected (₹)', 
        'Outstanding Balance (₹)', 
        'Settlement Approver',
        'Settlement Remarks', 
        'Closure Status',
        'Settlement Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(ln.loan_account_number, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) AS loan_id,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_ref,
          COALESCE(l.name, u.name, 'Customer') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '—') AS mobile,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.08, 0) AS DECIMAL(15,2)) AS total_repayable,
          CAST(COALESCE(cam.interest_amount, l.approved_amount * 0.08, 0) AS DECIMAL(15,2)) AS waived_amount,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_paid,
          0 AS outstanding,
          COALESCE(l.reviewed_by, 'Management / Credit Committee') AS approver,
          'Full & Final Settlement Granted' AS settlement_remarks,
          'Settled & Closed' AS status,
          COALESCE(l.updated_at, l.created_at) AS settlement_date
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE (l.status LIKE '%waiv%' OR l.status LIKE '%settl%')
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const paid = Number(r.total_paid) || 0;
        totalAmount += paid;
        return [
          r.loan_id, 
          r.lead_ref,
          r.customer_name, 
          r.mobile, 
          r.email,
          r.pan_number,
          r.city,
          r.state,
          fmtINR(r.sanctioned_amount), 
          fmtINR(r.total_repayable), 
          fmtINR(r.waived_amount),
          fmtINR(paid), 
          fmtINR(r.outstanding), 
          r.approver,
          r.settlement_remarks, 
          r.status,
        ];
      });
    }

    // 16. MASTER SANCTIONS REGISTER & UNDERWRITER QUEUE
    else if (reportId === 'TOTAL_SANCTION' || reportId.startsWith('SANCTION_EXECUTIVE') || reportId === 'SANCTION_CASE_TYPE_REPORT') {
      let isRepeatFilter = reportId.includes('REPEAT');
      let isFreshFilter = reportId.includes('FRESH');

      headers = [
        'Sanction Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Company / Employer',
        'Monthly Income (₹)',
        'Requested Amount (₹)', 
        'Sanctioned Limit (₹)', 
        'Approved Tenure (Days)', 
        'Daily ROI (%)', 
        'Processing Fee (₹)',
        'GST 18% (₹)',
        'Net Bank Payout (₹)',
        'Total Repayable (₹)',
        'Bureau CRIF / CIBIL',
        'Borrower Profile',
        'Current Stage', 
        'Sanction Status', 
        'Sanctioned By Officer', 
        'Sanction Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(ln.principal_amount, cam.loan_approved, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          COALESCE(ln.tenure_days, cam.tenure_days, 30) AS tenure_days,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, '1.0') AS roi_percent,
          CAST(COALESCE(cam.processing_fee, 0) AS DECIMAL(15,2)) AS processing_fee,
          CAST(COALESCE(cam.gst_on_processing_fee, 0) AS DECIMAL(15,2)) AS gst_amount,
          CAST(COALESCE(cam.net_disbursed_amount, ln.principal_amount, l.approved_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.08, 0) AS DECIMAL(15,2)) AS total_repayable,
          COALESCE(l.crif_score, l.cibil_score, '—') AS bureau_score,
          CASE WHEN l.existing_loan = '1' THEN 'Repeat Borrower' ELSE 'Fresh Borrower' END AS borrower_profile,
          COALESCE(l.current_stage, 'CREDIT') AS stage,
          COALESCE(l.status, 'SANCTIONED') AS lead_status,
          COALESCE(pu.name, l.reviewed_by, 'Credit Manager') AS sanctioned_by,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN panel_users pu ON (l.credit_manager_id = pu.id OR l.credit_assigned_to = pu.id)
        WHERE (l.approved_amount > 0 OR l.current_stage IN ('CREDIT', 'ACCOUNTS', 'DISBURSED') OR ln.id IS NOT NULL)
      `;
      if (isRepeatFilter) {
        sql += ` AND l.existing_loan = '1'`;
      } else if (isFreshFilter) {
        sql += ` AND (l.existing_loan != '1' OR l.existing_loan IS NULL)`;
      }

      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.sanctioned_amount) || 0;
        totalAmount += amt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city,
          r.state,
          r.employer,
          fmtINR(r.monthly_income),
          fmtINR(r.requested_amount), 
          fmtINR(amt), 
          String(r.tenure_days), 
          `${r.roi_percent}%`, 
          fmtINR(r.processing_fee),
          fmtINR(r.gst_amount),
          fmtINR(r.net_disbursed),
          fmtINR(r.total_repayable),
          String(r.bureau_score),
          r.borrower_profile,
          r.stage, 
          r.lead_status, 
          r.sanctioned_by, 
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 17. SALES SOURCING CITY SEGMENTATION & PAN-INDIA SOURCING
    else if (reportId === 'SALES_LEAD_SOURCING_CITY_STATUS_WISE' || reportId === 'SALES_LEAD_PAN_INDIA_STATUS' || reportId === 'PAN_INDIA_SUMMARY') {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City', 
        'State', 
        'Pincode', 
        'Company / Employer',
        'Monthly Salary (₹)',
        'Requested Amount (₹)', 
        'Approved Limit (₹)', 
        'Current Stage', 
        'Lead Status', 
        'Acquisition Channel', 
        'Bureau Score',
        'Assigned Officer', 
        'Created At (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.pincode, 'N/A') AS pincode,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          COALESCE(l.source, 'Direct') AS source,
          COALESCE(l.cibil_score, l.crif_score, '—') AS bureau_score,
          COALESCE(l.reviewed_by, 'Telecaller Team') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY u.city ASC, l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const reqAmt = Number(r.requested_amount) || 0;
        totalAmount += reqAmt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city, 
          r.state, 
          r.pincode, 
          r.employer,
          fmtINR(r.monthly_income),
          fmtINR(reqAmt), 
          fmtINR(r.approved_amount), 
          r.stage, 
          r.lead_status, 
          r.source, 
          String(r.bureau_score),
          r.reviewer,
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 18. SALES CHANNEL & UTM SOURCE ATTRIBUTION
    else if (reportId.startsWith('SALES_LEAD_STATUS_SOURCE') || reportId.startsWith('SALES_LEAD_UTM_SOURCE') || reportId === 'SALES_HOURLY_STATUS_WISE_REPORT') {
      let isRepeat = reportId.includes('REPEAT');
      let isFresh = reportId.includes('NEW') || reportId.includes('FRESH');

      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City',
        'State',
        'Company / Employer',
        'Monthly Income (₹)',
        'Acquisition Channel / UTM Source', 
        'Requested Amount (₹)', 
        'Approved Amount (₹)', 
        'Current Stage', 
        'Lead Status', 
        'Borrower Profile',
        'Bureau Score',
        'Assigned Officer', 
        'Created At (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          COALESCE(l.source, l.campaign, 'Direct Web') AS source_channel,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          CASE WHEN l.existing_loan = '1' THEN 'Repeat Borrower' ELSE 'Fresh Borrower' END AS borrower_profile,
          COALESCE(l.cibil_score, l.crif_score, '—') AS bureau_score,
          COALESCE(l.reviewed_by, 'Unassigned') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE 1=1
      `;
      if (isRepeat) {
        sql += ` AND l.existing_loan = '1'`;
      } else if (isFresh) {
        sql += ` AND (l.existing_loan != '1' OR l.existing_loan IS NULL)`;
      }

      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.source, l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const reqAmt = Number(r.requested_amount) || 0;
        totalAmount += reqAmt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city,
          r.state,
          r.employer,
          fmtINR(r.monthly_income),
          r.source_channel, 
          fmtINR(reqAmt), 
          fmtINR(r.approved_amount), 
          r.stage, 
          r.lead_status, 
          r.borrower_profile,
          String(r.bureau_score),
          r.reviewer, 
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 19. FRESH / REPEAT LEAD CONVERSION FUNNEL
    else if (reportId === 'SALES_LEAD_CONVERSION_REPORT_FRESH' || reportId === 'SALES_LEAD_CONVERSION_REPORT_REPEAT') {
      let isRepeat = reportId.includes('REPEAT');

      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'City', 
        'State', 
        'Company / Employer',
        'Monthly Salary (₹)',
        'Requested Amount (₹)', 
        'Approved Amount (₹)', 
        'Current Stage', 
        'Conversion Status', 
        'Borrower Profile',
        'Acquisition Source', 
        'Bureau Score',
        'Created At (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          CASE WHEN l.existing_loan = '1' THEN 'Repeat Borrower' ELSE 'Fresh Borrower' END AS borrower_profile,
          COALESCE(l.source, 'Direct') AS source,
          COALESCE(l.cibil_score, l.crif_score, '—') AS bureau_score,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE ${isRepeat ? "l.existing_loan = '1'" : "(l.existing_loan != '1' OR l.existing_loan IS NULL)"}
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const reqAmt = Number(r.requested_amount) || 0;
        totalAmount += reqAmt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.city, 
          r.state, 
          r.employer,
          fmtINR(r.monthly_income),
          fmtINR(reqAmt), 
          fmtINR(r.approved_amount), 
          r.stage, 
          r.lead_status, 
          r.borrower_profile,
          r.source, 
          String(r.bureau_score),
          fmtDateIST(r.created_at)
        ];
      });
    }

    // 20. ACCOUNTING, LEDGERS & TALLY ERP
    else if (reportId.includes('AC_REPORTS') || reportId.includes('TALLY') || reportId.includes('RECONCILED') || reportId.includes('SUSPENSE')) {
      headers = [
        'Loan ID', 
        'Lead Reference',
        'Borrower Name', 
        'Mobile Number',
        'PAN Number',
        'City',
        'Disbursal Date (IST)', 
        'Sanctioned Principal (₹)', 
        'Processing Fee (₹)', 
        'GST 18% (₹)', 
        'Net Bank Payout (₹)', 
        'Total Repayable (₹)', 
        'Total Collected (₹)', 
        'Outstanding Balance (₹)', 
        'Bank Name',
        'Account Number',
        'IFSC Code', 
        'Disbursal Bank UTR', 
        'Tally Ledger Code',
        'Accounting Status'
      ];
      let sql = `
        SELECT 
          COALESCE(ln.loan_account_number, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) AS loan_id,
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_ref,
          COALESCE(l.name, u.name, 'Customer') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '—') AS mobile,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) AS disbursed_on,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          CAST(COALESCE(c.processing_fee, 0) AS DECIMAL(15,2)) AS processing_fee,
          CAST(COALESCE(c.gst_on_processing_fee, 0) AS DECIMAL(15,2)) AS gst_amount,
          CAST(COALESCE(d.amount, ln.principal_amount, c.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
          CAST(COALESCE(ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
          CAST(COALESCE(la.total_paid, 0) AS DECIMAL(15,2)) AS total_paid,
          CAST(COALESCE(la.outstanding, ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
          COALESCE(cba.bank_name, u.bank_name, 'Direct Bank') AS bank_name,
          COALESCE(cba.account_number, u.account_number, '—') AS bank_account_no,
          COALESCE(cba.ifsc_code, u.ifsc_code, '—') AS bank_ifsc,
          COALESCE(
            NULLIF(la.bank_utr, ''),
            (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
            CONCAT('UTR-', l.id, '-', UNIX_TIMESTAMP(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, NOW())))
          ) AS bank_utr,
          CONCAT('TALLY-DR-', l.id) AS tally_code,
          COALESCE(l.status, 'DISBURSED') AS status,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
        LEFT JOIN customer_bank_accounts cba ON cba.user_id = l.user_id
        LEFT JOIN cam_details c ON (c.lead_id = l.id OR c.user_id = l.user_id)
        WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED'))
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const net = Number(r.net_disbursed) || 0;
        totalAmount += net;
        return [
          r.loan_id, 
          r.lead_ref,
          r.customer_name, 
          r.mobile,
          r.pan_number,
          r.city,
          r.disbursed_on ? fmtDateIST(r.disbursed_on) : fmtDateIST(r.created_at), 
          fmtINR(r.sanctioned_amount), 
          fmtINR(r.processing_fee), 
          fmtINR(r.gst_amount), 
          fmtINR(net), 
          fmtINR(r.total_repayable), 
          fmtINR(r.total_paid), 
          fmtINR(r.outstanding), 
          r.bank_name,
          r.bank_account_no,
          r.bank_ifsc,
          r.bank_utr, 
          r.tally_code,
          r.status
        ];
      });
    }

    // 20B. DEDICATED INSTITUTIONAL COLLECTION REPORT (Exact 20-field format)
    else if (reportId === 'COLLECTION_REPORT') {
      headers = [
        'Lead Id',
        'Loan No',
        'Customer Name',
        'User Type',
        'Loan Amount',
        'Repayment Amount',
        'Roi',
        'Tenure',
        'Disbursal Date',
        'Repayment Date',
        'Date Of Received',
        'Status',
        'Payment Mode',
        'Discount',
        'Collection executive',
        'Collection Executive Payment Created On',
        'Closer Verified By',
        'Closure Payment Updated',
        'Remarks',
        'Reference No'
      ];

      let sql = `
        SELECT 
          COALESCE(l.id, ln.lead_id, coll.lead_id) AS lead_id,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.3, 0) AS DECIMAL(15,2)) AS repayment_amount,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          COALESCE(ln.tenure_days, cam.tenure_days, la.tenure, 30) AS tenure,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS disbursal_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS repayment_date,
          coll.payment_date AS date_of_received,
          UPPER(COALESCE(ln.status, l.status, la.status, 'CLOSED')) AS status,
          UPPER(COALESCE(NULLIF(coll.payment_method, ''), 'IDFC')) AS payment_mode,
          CAST(COALESCE(coll.discount_amount, 0) + COALESCE(coll.waiver_amount, 0) + COALESCE(ln.discount_amount, 0) AS DECIMAL(15,2)) AS discount,
          UPPER(COALESCE(
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            l.collection_agent,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            la.assigned_agent,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to LIMIT 1),
            ''
          )) AS collection_executive,
          coll.created_at AS collection_executive_payment_created_on,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%CLOSE%' OR pl.action LIKE '%VERIF%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = coll.created_by LIMIT 1),
            ''
          )) AS closer_verified_by,
          COALESCE(ln.updated_at, l.updated_at, coll.created_at) AS closure_payment_updated,
          UPPER(COALESCE(NULLIF(coll.remarks, ''), 'LOAN CLOSED')) AS remarks,
          COALESCE(NULLIF(coll.transaction_reference, ''), '') AS reference_no
        FROM (
          SELECT 
            p.id AS p_id,
            p.loan_id,
            p.lead_id,
            p.amount,
            p.payment_method,
            p.transaction_reference,
            p.payment_date,
            p.status,
            p.remarks,
            p.created_by,
            p.created_at,
            COALESCE(p.discount_amount, 0) AS discount_amount,
            COALESCE(p.waiver_amount, 0) AS waiver_amount
          FROM payments p
          WHERE p.status = 'SUCCESS'

          UNION ALL

          SELECT
            NULL AS p_id,
            ln2.id AS loan_id,
            l2.id AS lead_id,
            lr.amount,
            lr.payment_method,
            COALESCE(lr.bank_reference, lr.razorpay_payment_id) AS transaction_reference,
            COALESCE(lr.payment_time, lr.created_at) AS payment_date,
            lr.status,
            lr.payment_message AS remarks,
            NULL AS created_by,
            lr.created_at,
            0 AS discount_amount,
            COALESCE(lr.waiver_amount, 0) AS waiver_amount
          FROM loan_repayments lr
          LEFT JOIN loans ln2 ON (lr.loan_id = ln2.loan_account_number OR lr.loan_id = ln2.id)
          LEFT JOIN leads l2 ON (ln2.lead_id = l2.id OR lr.user_id = l2.user_id)
          WHERE lr.status IN ('SUCCESS', 'PAID', 'COMPLETED')
            AND (
              lr.bank_reference IS NULL 
              OR lr.bank_reference = ''
              OR lr.bank_reference NOT IN (SELECT transaction_reference FROM payments WHERE transaction_reference IS NOT NULL AND transaction_reference != '')
            )
        ) coll
        LEFT JOIN loans ln ON coll.loan_id = ln.id
        LEFT JOIN leads l ON (coll.lead_id = l.id OR ln.lead_id = l.id)
        LEFT JOIN users u ON (l.user_id = u.id OR ln.user_id = u.id)
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND DATE(COALESCE(coll.payment_date, coll.created_at)) BETWEEN ? AND ?`;
        params.push(startDate, endDate);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR coll.transaction_reference LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(coll.payment_date, coll.created_at) DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const loanAmt = Number(r.loan_amount) || 0;
        const repayAmt = Number(r.repayment_amount) || 0;
        const discAmt = Number(r.discount) || 0;
        totalAmount += (repayAmt > 0 ? Math.max(0, repayAmt - discAmt) : loanAmt);

        return [
          r.lead_id || '',
          r.loan_no || '',
          r.customer_name || '',
          r.user_type || 'NEW',
          loanAmt,
          repayAmt,
          Number(r.roi) || 1,
          Number(r.tenure) || 30,
          formatDdMmYy(r.disbursal_date),
          formatDdMmYy(r.repayment_date),
          formatDdMmYy(r.date_of_received),
          r.status || 'CLOSED',
          r.payment_mode || 'IDFC',
          discAmt > 0 ? discAmt : '',
          r.collection_executive || '',
          formatDdMmYy(r.collection_executive_payment_created_on),
          r.closer_verified_by || '',
          formatDdMmYy(r.closure_payment_updated),
          r.remarks || 'LOAN CLOSED',
          r.reference_no || ''
        ];
      });
    }

    // 20C. DEDICATED INSTITUTIONAL COLLECTION INTEREST + PRINCIPAL REPORT (Exact 17-field format)
    else if (reportId === 'COLLECTION_INTEREST_PRINCIPAL') {
      headers = [
        'Id',
        'lead ID',
        'City',
        'State',
        'Loan No',
        'Customer Name',
        'Loan Amount',
        'Loan Repay Amount',
        'ROI',
        'Loan Disburse Date',
        'Loan Repay Date',
        'Received Amount',
        'Interest Amount',
        'principal Amount',
        'Penalty Amount',
        'Date Of Received',
        'Loan Status'
      ];

      let sql = `
        SELECT 
          COALESCE(coll.id, 1) AS id,
          COALESCE(l.id, ln.lead_id, coll.lead_id) AS lead_id,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.3, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS loan_repay_date,
          CAST(COALESCE(coll.amount, 0) AS DECIMAL(15,2)) AS received_amount,
          CAST(COALESCE(ln.interest_amount, cam.interest_amount, GREATEST(0, COALESCE(ln.total_payable, cam.total_amount_payable, 0) - COALESCE(ln.principal_amount, l.approved_amount, 0)), 0) AS DECIMAL(15,2)) AS interest_amount,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS principal_amount,
          coll.payment_date AS date_of_received,
          UPPER(COALESCE(ln.status, l.status, la.status, 'CLOSED')) AS loan_status
        FROM (
          SELECT 
            p.id AS id,
            p.loan_id,
            p.lead_id,
            p.amount,
            p.payment_method,
            p.transaction_reference,
            p.payment_date,
            p.status,
            p.remarks,
            p.created_by,
            p.created_at,
            COALESCE(p.discount_amount, 0) AS discount_amount,
            COALESCE(p.waiver_amount, 0) AS waiver_amount
          FROM payments p
          WHERE p.status = 'SUCCESS'

          UNION ALL

          SELECT
            lr.id AS id,
            ln2.id AS loan_id,
            l2.id AS lead_id,
            lr.amount,
            lr.payment_method,
            COALESCE(lr.bank_reference, lr.razorpay_payment_id) AS transaction_reference,
            COALESCE(lr.payment_time, lr.created_at) AS payment_date,
            lr.status,
            lr.payment_message AS remarks,
            NULL AS created_by,
            lr.created_at,
            0 AS discount_amount,
            COALESCE(lr.waiver_amount, 0) AS waiver_amount
          FROM loan_repayments lr
          LEFT JOIN loans ln2 ON (lr.loan_id = ln2.loan_account_number OR lr.loan_id = ln2.id)
          LEFT JOIN leads l2 ON (ln2.lead_id = l2.id OR lr.user_id = l2.user_id)
          WHERE lr.status IN ('SUCCESS', 'PAID', 'COMPLETED')
            AND (
              lr.bank_reference IS NULL 
              OR lr.bank_reference = ''
              OR lr.bank_reference NOT IN (SELECT transaction_reference FROM payments WHERE transaction_reference IS NOT NULL AND transaction_reference != '')
            )
        ) coll
        LEFT JOIN loans ln ON coll.loan_id = ln.id
        LEFT JOIN leads l ON (coll.lead_id = l.id OR ln.lead_id = l.id)
        LEFT JOIN users u ON (l.user_id = u.id OR ln.user_id = u.id)
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND DATE(COALESCE(coll.payment_date, coll.created_at)) BETWEEN ? AND ?`;
        params.push(startDate, endDate);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR coll.transaction_reference LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(coll.payment_date, coll.created_at) DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const loanAmt = Number(r.loan_amount) || 0;
        const repayAmt = Number(r.loan_repay_amount) || 0;
        const recAmt = Number(r.received_amount) || 0;
        const interestAmt = Number(r.interest_amount) || Math.max(0, repayAmt - loanAmt);
        const penaltyAmt = recAmt > repayAmt ? (recAmt - repayAmt) : 0;
        totalAmount += recAmt;

        return [
          r.id || '',
          r.lead_id || '',
          toTitleCase(r.city),
          toTitleCase(r.state),
          r.loan_no || '',
          r.customer_name || '',
          loanAmt,
          repayAmt,
          Number(r.roi) || 1,
          formatMdy(r.loan_disburse_date),
          formatMdy(r.loan_repay_date),
          recAmt,
          interestAmt,
          loanAmt,
          penaltyAmt > 0 ? penaltyAmt : '',
          formatMdy(r.date_of_received),
          r.loan_status || 'CLOSED'
        ];
      });
    }

    // 20D. DEDICATED INSTITUTIONAL TOTAL RECOVERY REPORT (Exact 29-field format from User Spreadsheet)
    else if (reportId === 'TOTAL_RECOVERY') {
      headers = [
        'lead ID',
        'Branch',
        'City',
        'State',
        'Loan No',
        'Customer Name',
        'Loan Amount',
        'Loan Repay Amount',
        'ROI',
        'Loan Disburse Date',
        'Loan Repay Date',
        'Received Amount',
        'Date Of Received',
        'Loan Status',
        'Payment Mode',
        'Discount',
        'Recovery By',
        'Recovery Date',
        'Approved By',
        'Approved Date',
        'Company Account No',
        'Refrence Number',
        'Collection Remarks',
        'Closure Remark',
        'Collection Type',
        'NOC',
        'Source',
        'Enach Failure Payable',
        'Enach Failure Received'
      ];

      let sql = `
        SELECT 
          COALESCE(coll.id, 1) AS recovery_id,
          COALESCE(l.id, ln.lead_id, coll.lead_id, 1) AS lead_id,
          COALESCE(u.state, u.city, '') AS branch,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.3, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS loan_repay_date,
          CAST(COALESCE(coll.amount, 0) AS DECIMAL(15,2)) AS received_amount,
          COALESCE(coll.payment_date, coll.created_at) AS date_of_received,
          UPPER(COALESCE(ln.status, l.status, la.status, 'CLOSED')) AS loan_status,
          UPPER(COALESCE(coll.payment_method, 'IDFC')) AS payment_mode,
          CAST(COALESCE(coll.discount_amount, 0) + COALESCE(coll.waiver_amount, 0) AS DECIMAL(15,2)) AS discount,
          UPPER(COALESCE(
            l.collection_agent,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS recovery_by,
          COALESCE(coll.payment_date, coll.created_at) AS recovery_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%CLOSE%' OR pl.action LIKE '%VERIF%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            ''
          )) AS approved_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%CLOSE%' OR pl.action LIKE '%VERIF%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            DATE_ADD(COALESCE(coll.payment_date, coll.created_at), INTERVAL 21 MINUTE)
          ) AS approved_date,
          COALESCE(u.account_number, '') AS company_account_no,
          COALESCE(coll.transaction_reference, CONCAT('PAY_', UPPER(HEX(coll.id)))) AS reference_number,
          UPPER(COALESCE(coll.remarks, 'LOAN CLOSED')) AS collection_remarks,
          UPPER(CASE
            WHEN ln.status IN ('CLOSED', 'COMPLETED', 'SETTLED', 'PAID') OR l.status IN ('Closed', 'CLOSED', 'COMPLETED', 'Completed', 'SETTLED', 'PAID') THEN 'CLOSED'
            ELSE COALESCE(ln.status, l.status, 'CLOSED')
          END) AS closure_remark,
          COALESCE(coll.payment_type, '') AS collection_type,
          0 AS noc,
          UPPER(COALESCE(l.source, 'FRIENDLYSALARY.COM')) AS source,
          0 AS enach_failure_payable,
          0 AS enach_failure_received
        FROM (
          SELECT 
            p.id AS id,
            p.loan_id,
            p.lead_id,
            p.amount,
            p.payment_method,
            p.transaction_reference,
            p.payment_date,
            p.status,
            p.remarks,
            p.created_by,
            p.created_at,
            COALESCE(p.discount_amount, 0) AS discount_amount,
            COALESCE(p.waiver_amount, 0) AS waiver_amount,
            '' AS payment_type
          FROM payments p
          WHERE p.status = 'SUCCESS'

          UNION ALL

          SELECT
            lr.id AS id,
            ln2.id AS loan_id,
            l2.id AS lead_id,
            lr.amount,
            lr.payment_method,
            COALESCE(lr.bank_reference, lr.razorpay_payment_id) AS transaction_reference,
            COALESCE(lr.payment_time, lr.created_at) AS payment_date,
            lr.status,
            lr.payment_message AS remarks,
            NULL AS created_by,
            lr.created_at,
            0 AS discount_amount,
            COALESCE(lr.waiver_amount, 0) AS waiver_amount,
            COALESCE(lr.payment_type, '') AS payment_type
          FROM loan_repayments lr
          LEFT JOIN loans ln2 ON (lr.loan_id = ln2.loan_account_number OR lr.loan_id = ln2.id)
          LEFT JOIN leads l2 ON (ln2.lead_id = l2.id OR lr.user_id = l2.user_id)
          WHERE lr.status IN ('SUCCESS', 'PAID', 'COMPLETED')
            AND (
              lr.bank_reference IS NULL 
              OR lr.bank_reference = ''
              OR lr.bank_reference NOT IN (SELECT transaction_reference FROM payments WHERE transaction_reference IS NOT NULL AND transaction_reference != '')
            )

          UNION ALL

          SELECT
            ln3.id AS id,
            ln3.id AS loan_id,
            l3.id AS lead_id,
            COALESCE(ln3.total_payable, l3.approved_amount, 0) AS amount,
            'BANK_TRANSFER' AS payment_method,
            CONCAT('REC-LN-', ln3.id) AS transaction_reference,
            COALESCE(ln3.updated_at, l3.updated_at, ln3.created_at) AS payment_date,
            'SUCCESS' AS status,
            'LOAN CLOSED' AS remarks,
            NULL AS created_by,
            COALESCE(ln3.updated_at, l3.updated_at) AS created_at,
            COALESCE(ln3.discount_amount, 0) AS discount_amount,
            COALESCE(ln3.waiver_amount, 0) AS waiver_amount,
            'FULL_CLOSURE' AS payment_type
          FROM loans ln3
          LEFT JOIN leads l3 ON ln3.lead_id = l3.id
          WHERE (ln3.status IN ('CLOSED', 'Closed', 'COMPLETED', 'Completed', 'SETTLED', 'PAID') OR l3.status IN ('Closed', 'CLOSED', 'COMPLETED', 'Completed', 'SETTLED', 'PAID'))
            AND ln3.id NOT IN (SELECT DISTINCT loan_id FROM payments WHERE loan_id IS NOT NULL)
            AND (l3.id IS NULL OR l3.id NOT IN (SELECT DISTINCT lead_id FROM payments WHERE lead_id IS NOT NULL))
        ) coll
        LEFT JOIN loans ln ON coll.loan_id = ln.id
        LEFT JOIN leads l ON (coll.lead_id = l.id OR ln.lead_id = l.id)
        LEFT JOIN users u ON (l.user_id = u.id OR ln.user_id = u.id)
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE 1=1
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeTotalRec = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeTotalRec) {
        sql += ` AND DATE(COALESCE(coll.payment_date, coll.created_at)) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR coll.transaction_reference LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(coll.payment_date, coll.created_at) DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const loanAmt = Number(r.loan_amount) || 0;
        const repayAmt = Number(r.loan_repay_amount) || 0;
        const recAmt = Number(r.received_amount) || 0;
        const disc = Number(r.discount) || 0;
        totalAmount += recAmt;

        return [
          r.lead_id || '',
          toTitleCase(r.branch),
          toTitleCase(r.city),
          toTitleCase(r.state),
          r.loan_no || '',
          r.customer_name || '',
          loanAmt,
          repayAmt,
          Number(r.roi) || 1,
          formatMdy(r.loan_disburse_date),
          formatMdy(r.loan_repay_date),
          recAmt,
          formatMdy(r.date_of_received),
          r.loan_status || 'CLOSED',
          r.payment_mode || 'IDFC',
          disc,
          r.recovery_by || '',
          formatMdyTime(r.recovery_date),
          r.approved_by || '',
          formatMdyTime(r.approved_date),
          r.company_account_no || '',
          r.reference_number || '—',
          r.collection_remarks || 'LOAN CLOSED',
          r.closure_remark || 'CLOSED',
          r.collection_type || '',
          0,
          r.source || 'FRIENDLYSALARY.COM',
          0,
          0
        ];
      });
    }

    // 20E. DEDICATED INSTITUTIONAL PRE COLLECTION REPORT (Exact 17-field format from User Spreadsheet)
    else if (reportId === 'PRE_COLLECTION') {
      headers = [
        'lead ID',
        'Status',
        'Loan No',
        'City',
        'State',
        'Customer Name',
        'Loan Amount',
        'ROI',
        'Loan Repay Amount',
        'Loan Disburse Date',
        'Loan Repay Date',
        'Sanction By',
        'Source',
        'Mobile',
        'Alternate Mobile',
        'Email',
        'Alternate Email'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          UPPER(COALESCE(ln.status, l.status, la.status, 'DISBURSED')) AS status,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.31, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS loan_repay_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanction_by,
          UPPER(COALESCE(NULLIF(l.source, ''), 'FRIENDLYSALARY.COM')) AS source,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.phone, u.reference1_phone, u.reference2_phone, '') AS alternate_mobile,
          COALESCE(l.email, u.email, '') AS email,
          COALESCE(u.official_email, '') AS alternate_email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (ln.id IS NOT NULL OR d.disbursed_at IS NOT NULL OR ln.status IN ('DISBURSED', 'ACTIVE') OR l.status IN ('DISBURSED', 'ACTIVE'))
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangePreColl = normStart && normEnd && startDate !== 'all';

      if (hasDateRangePreColl) {
        sql += ` AND (
          DATE(COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY))) BETWEEN ? AND ?
          OR DATE(COALESCE(d.disbursed_at, ln.disbursement_date)) BETWEEN ? AND ?
        )`;
        params.push(normStart, normEnd, normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(ln.maturity_date, cam.repay_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        const repayAmt = Number(r.loan_repay_amount) || 0;
        totalAmount += amt;

        return [
          r.lead_id || '',
          r.status || 'DISBURSED',
          r.loan_no || '',
          toTitleCase(r.city),
          toTitleCase(r.state),
          r.customer_name || '',
          amt,
          Number(r.roi) || 1,
          repayAmt,
          formatMdy(r.loan_disburse_date),
          formatMdy(r.loan_repay_date),
          r.sanction_by || 'ANMOL VERMA',
          r.source || 'FRIENDLYSALARY.COM',
          r.mobile || '',
          r.alternate_mobile || '',
          r.email || '',
          r.alternate_email || ''
        ];
      });
    }

    // 20F. DEDICATED INSTITUTIONAL COLLECTION ALLOCATION REPORT (Exact 20-field format from User Spreadsheet)
    else if (reportId === 'COLLECTION_ALLOCATION') {
      headers = [
        'Lead Id',
        'Branch',
        'City',
        'Loan No',
        'Customer Name',
        'Loan Amount',
        'Tenure',
        'ROI',
        'Loan Repay Amount',
        'Disbursement Date',
        'Repayment Date',
        'Disbursement Status',
        'Repeat Type',
        'Sanctioned By',
        'Loan Disbursed By',
        'Final Disbursed Date',
        'Collection Allocated',
        'Collection Allocated Date',
        'Mobile',
        'Email'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(u.state, u.city, 'Delhi') AS branch,
          COALESCE(u.city, 'New Delhi') AS city,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          COALESCE(ln.tenure_days, cam.tenure_days, la.tenure, 40) AS tenure,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.4, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 40) DAY)) AS repayment_date,
          UPPER(COALESCE(ln.status, l.status, la.status, 'DISBURSED')) AS disbursement_status,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS repeat_type,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanctioned_by,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTS' OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            ''
          )) AS loan_disbursed_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS final_disbursed_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%ALLOCAT%' OR pl.action LIKE '%ASSIGN%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            l.collection_agent,
            la.assigned_agent,
            ''
          )) AS collection_allocated,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%ALLOCAT%' OR pl.action LIKE '%ASSIGN%') ORDER BY pl.id DESC LIMIT 1),
            ln.maturity_date,
            cam.repay_date,
            la.due_date,
            l.updated_at,
            l.created_at
          ) AS collection_allocated_date,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (ln.id IS NOT NULL OR d.disbursed_at IS NOT NULL OR l.status IN ('COLLECTION', 'DEFAULT', 'OVERDUE') OR ln.status IN ('ACTIVE', 'DEFAULT', 'OVERDUE'))
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeCollAlloc = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeCollAlloc) {
        sql += ` AND (
          DATE(COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%ALLOCAT%' OR pl.action LIKE '%ASSIGN%') ORDER BY pl.id DESC LIMIT 1),
            ln.maturity_date,
            cam.repay_date,
            la.due_date,
            l.updated_at
          )) BETWEEN ? AND ?
          OR DATE(COALESCE(d.disbursed_at, ln.disbursement_date)) BETWEEN ? AND ?
          OR DATE(COALESCE(ln.maturity_date, cam.repay_date, la.due_date)) BETWEEN ? AND ?
        )`;
        params.push(normStart, normEnd, normStart, normEnd, normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(
        (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%ALLOCAT%' OR pl.action LIKE '%ASSIGN%') ORDER BY pl.id DESC LIMIT 1),
        ln.maturity_date,
        l.created_at
      ) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        const repayAmt = Number(r.loan_repay_amount) || 0;
        totalAmount += amt;

        return [
          r.lead_id || '',
          toTitleCase(r.branch),
          toTitleCase(r.city),
          r.loan_no || '',
          r.customer_name || '',
          amt,
          Number(r.tenure) || 30,
          Number(r.roi) || 1,
          repayAmt,
          formatMdy(r.disbursement_date),
          formatMdy(r.repayment_date),
          r.disbursement_status || 'DISBURSED',
          r.repeat_type || 'NEW',
          r.sanctioned_by || '',
          r.loan_disbursed_by || '',
          formatMdyTime(r.final_disbursed_date),
          r.collection_allocated || '',
          formatMdyTime(r.collection_allocated_date),
          r.mobile || '',
          r.email || ''
        ];
      });
    }

    // 20.6 INSTITUTIONAL COLLECTION DISBURSEMENT & RECOVERY REGISTER (51 COLUMNS EXACT MATCH)
    else if (reportId === 'COLLECTION') {
      headers = [
        'Lead Id',
        'Customer Id',
        'Branch Name',
        'Pan Number',
        'Loan No',
        'Customer Name',
        'Gender',
        'Loan Amount',
        'Admin Fee',
        'Tenure',
        'ROI',
        'Loan Repay Amount',
        'Disbursement Date',
        'Repayment Date',
        'Permanent Address',
        'Company Name',
        'Office Address',
        'Pincode',
        'Residence Type',
        'Mode Of Payment',
        'Company Bank Account Number',
        'DOB',
        'Cibil Score',
        'Customer Bank Account Number',
        'Customer Bank Name',
        'Customer Bank IFSC',
        'Refrence No Of Disbursement',
        'Disbursement Status',
        'Repeat Type',
        'Lead Initiated Date',
        'Lead Initiated DateTime',
        'Risk Profile',
        'Sanctioned By',
        'Approved By',
        'Sanction Date',
        'Loan Initiated By',
        'Loan Initiated Date',
        'Loan Disbursed By',
        'Final Disbursed Date',
        'UTM Source',
        'Salary Date',
        'Salary Amount',
        'Lead Source',
        'Emp Designation',
        'Emp Department',
        'Emp Sector',
        'Emp Website',
        'Mobile',
        'Alternate Mobile',
        'Email',
        'Alternate Email'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          COALESCE(b.name, u.state, u.city, '') AS branch_name,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          COALESCE(u.gender, 'MALE') AS gender,
          CAST(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(cam.admin_fee, cam.processing_fee, ROUND(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, 0) * 0.10, 2)) AS DECIMAL(15,2)) AS admin_fee,
          COALESCE(ln.tenure_days, cam.tenure_days, la.tenure, 30) AS tenure,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.4, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS repayment_date,
          COALESCE(u.current_address, u.city, '') AS permanent_address,
          COALESCE(u.employer_name, '') AS company_name,
          COALESCE(u.work_address, u.current_address, u.city, '') AS office_address,
          COALESCE(u.pincode, '') AS pincode,
          UPPER(COALESCE(u.residence_type, 'OWNED')) AS residence_type,
          'Online' AS mode_of_payment,
          '' AS company_bank_account_number,
          COALESCE(u.date_of_birth, '') AS dob,
          COALESCE(cam.cibil_score, l.cibil_score, '') AS cibil_score,
          COALESCE(cba.account_number, u.account_number, '') AS customer_bank_account_number,
          COALESCE(cba.bank_name, u.bank_name, '') AS customer_bank_name,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS customer_bank_ifsc,
          COALESCE(la.bank_utr, '') AS refrence_no_of_disbursement,
          UPPER(COALESCE(ln.status, l.status, la.status, 'DISBURSED')) AS disbursement_status,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS repeat_type,
          l.created_at AS lead_initiated_date,
          l.created_at AS lead_initiated_datetime,
          UPPER(COALESCE(cam.risk_profile, 'LOW')) AS risk_profile,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanctioned_by,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to LIMIT 1),
            ''
          )) AS approved_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            l.updated_at,
            l.created_at
          ) AS sanction_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'SALES' OR pl.action LIKE '%INITIAT%') ORDER BY pl.id ASC LIMIT 1),
            ''
          )) AS loan_initiated_by,
          l.created_at AS loan_initiated_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTS' OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS loan_disbursed_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.created_at) AS final_disbursed_date,
          COALESCE(l.campaign, l.source_reference, 'Instant Journey') AS utm_source,
          DATE_FORMAT(COALESCE(cam.next_pay_date, u.salary_date, l.created_at), '%d-%m-%Y') AS salary_date,
          CAST(COALESCE(u.monthly_income, cam.appraised_salary, l.monthly_income, 50000) AS DECIMAL(15,2)) AS salary_amount,
          COALESCE(l.source, 'FRIENDLYSALARY.COM') AS lead_source,
          UPPER(COALESCE(u.designation, 'EXECUTIVE')) AS emp_designation,
          '' AS emp_department,
          UPPER(COALESCE(u.company_type, u.industry, 'PVT LTD')) AS emp_sector,
          '' AS emp_website,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.reference1_phone, '') AS alternate_mobile,
          COALESCE(l.email, u.email, '') AS email,
          COALESCE(u.official_email, '') AS alternate_email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN customer_bank_accounts cba ON (cba.user_id = l.user_id OR cba.lead_id = l.id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (ln.id IS NOT NULL OR d.disbursed_at IS NOT NULL OR l.status IN ('DISBURSED', 'ACTIVE', 'COLLECTION', 'DEFAULT', 'OVERDUE') OR ln.status IN ('DISBURSED', 'ACTIVE', 'DEFAULT', 'OVERDUE'))
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeCollection = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeCollection) {
        sql += ` AND (
          DATE(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date)) BETWEEN ? AND ?
          OR DATE(COALESCE(ln.maturity_date, cam.repay_date, la.due_date)) BETWEEN ? AND ?
        )`;
        params.push(normStart, normEnd, normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        const adminFee = Number(r.admin_fee) || 0;
        const repayAmt = Number(r.loan_repay_amount) || 0;
        const salaryAmt = Number(r.salary_amount) || 0;
        totalAmount += amt;

        return [
          r.lead_id || '',
          r.customer_id || '',
          toTitleCase(r.branch_name),
          (r.pan_number || '').toUpperCase(),
          r.loan_no || '',
          (r.customer_name || '').toUpperCase(),
          (r.gender || 'MALE').toUpperCase(),
          amt,
          adminFee,
          Number(r.tenure) || 30,
          Number(r.roi) || 1,
          repayAmt,
          formatMdy(r.disbursement_date),
          formatMdy(r.repayment_date),
          (r.permanent_address || '').toUpperCase(),
          (r.company_name || '').toUpperCase(),
          (r.office_address || '').toUpperCase(),
          r.pincode || '',
          (r.residence_type || 'OWNED').toUpperCase(),
          r.mode_of_payment || 'Online',
          r.company_bank_account_number || '',
          formatMdy(r.dob),
          r.cibil_score ? Number(r.cibil_score) : '',
          r.customer_bank_account_number || '',
          (r.customer_bank_name || '').toUpperCase(),
          (r.customer_bank_ifsc || '').toUpperCase(),
          r.refrence_no_of_disbursement || '',
          (r.disbursement_status || 'DISBURSED').toUpperCase(),
          r.repeat_type || 'NEW',
          formatMdy(r.lead_initiated_date),
          formatMdyTime(r.lead_initiated_datetime),
          (r.risk_profile || 'LOW').toUpperCase(),
          (r.sanctioned_by || '').toUpperCase(),
          (r.approved_by || '').toUpperCase(),
          formatMdyTime(r.sanction_date),
          (r.loan_initiated_by || '').toUpperCase(),
          formatMdyTime(r.loan_initiated_date),
          (r.loan_disbursed_by || '').toUpperCase(),
          formatMdyTime(r.final_disbursed_date),
          r.utm_source || 'Instant Journey',
          formatDdMmYyyy(r.salary_date),
          salaryAmt,
          (r.lead_source || 'FRIENDLYSALARY.COM').toUpperCase(),
          (r.emp_designation || 'EXECUTIVE').toUpperCase(),
          (r.emp_department || '').toUpperCase(),
          (r.emp_sector || 'PVT LTD').toUpperCase(),
          r.emp_website || '',
          r.mobile || '',
          r.alternate_mobile || '',
          (r.email || '').toUpperCase(),
          (r.alternate_email || '').toUpperCase()
        ];
      });
    }

    // 21. COLLECTIONS, RECOVERIES, REPAYMENTS & DPD
    else if (reportId.includes('COLLECTION') || reportId.includes('RECOVERY') || reportId.includes('PAYMENT') || reportId.includes('DUES') || reportId.includes('WRITE_OFF')) {
      if (reportId === 'COLLECTION_DAILY_DETAIL_REPORT' || reportId === 'PAYMENT_ANALYSIS' || reportId === 'COLLECTION_TIME_WISE_REPORT') {
        headers = [
          'Loan Account No', 
          'Borrower Name', 
          'Mobile Number', 
          'Email',
          'City',
          'State',
          'Company / Employer',
          'Sanctioned Principal (₹)',
          'Total Repayable (₹)',
          'Collected Amount (₹)', 
          'Outstanding Balance (₹)',
          'DPD Status',
          'Payment Mode', 
          'Bank Reference / UTR', 
          'Payment Status', 
          'Payment Date (IST)',
          'Due Date',
          'Assigned Recovery Officer'
        ];
        let sql = `
          SELECT 
            COALESCE(lr.loan_id, p.loan_id, la.id, ln.loan_account_number, CONCAT('LN-', l.lead_number)) AS loan_no,
            COALESCE(u.name, la.borrower, l.name, 'Customer') AS borrower_name,
            COALESCE(u.mobile_number, la.phone, l.mobile, '—') AS mobile_number,
            COALESCE(u.email, l.email, la.email, '—') AS email,
            COALESCE(u.city, 'N/A') AS city,
            COALESCE(u.state, 'N/A') AS state,
            COALESCE(u.employer_name, 'Self Employed') AS employer,
            CAST(COALESCE(la.principal, ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS principal_amount,
            CAST(COALESCE(la.total_repayable, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            CAST(COALESCE(lr.amount, p.amount, col.amount_received, la.total_paid, 0) AS DECIMAL(15,2)) AS collected_amount,
            CAST(COALESCE(la.outstanding, ln.total_payable, 0) AS DECIMAL(15,2)) AS outstanding,
            CASE 
              WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
              ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
            END AS dpd_status,
            COALESCE(lr.payment_method, p.payment_method, col.payment_method, 'Online / UPI') AS payment_mode,
            COALESCE(lr.bank_reference, lr.razorpay_payment_id, p.transaction_reference, la.bank_utr, '—') AS bank_utr,
            COALESCE(lr.status, p.status, col.payment_status, la.status, 'SUCCESS') AS payment_status,
            COALESCE(lr.payment_time, p.payment_date, col.last_payment_date, la.disbursed_on, la.created_at, l.created_at) AS payment_date,
            COALESCE(la.due_date, ln.maturity_date) AS due_date,
            COALESCE(la.assigned_agent, pu.name, 'Recovery Team') AS recovery_officer
          FROM loan_accounts la
          LEFT JOIN users u ON (u.mobile_number = la.phone OR u.name = la.borrower)
          LEFT JOIN leads l ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN loan_repayments lr ON (lr.loan_id = la.id OR lr.user_id = u.id)
          LEFT JOIN payments p ON (p.loan_id = ln.id OR p.lead_id = l.id)
          LEFT JOIN collections col ON (col.user_id = u.id OR col.customer_name = la.borrower)
          LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
          LEFT JOIN panel_users pu ON l.assigned_to = pu.id
          WHERE 1=1
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND (
            la.created_at BETWEEN ? AND ? 
            OR lr.payment_time BETWEEN ? AND ? 
            OR p.payment_date BETWEEN ? AND ? 
            OR col.last_payment_date BETWEEN ? AND ?
          )`;
          params.push(startStr, endStr, startStr, endStr, startStr, endStr, startStr, endStr);
        }
        sql += ` ORDER BY payment_date DESC LIMIT ${parseInt(limit, 10)}`;
        let dbRows = await safeQuery(sql, params);
        rows = dbRows.map(r => {
          const amt = Number(r.collected_amount) || 0;
          totalAmount += amt;
          return [
            r.loan_no || '—', 
            r.borrower_name || 'Customer', 
            r.mobile_number || '—', 
            r.email || '—',
            r.city || 'N/A',
            r.state || 'N/A',
            r.employer || '—',
            fmtINR(r.principal_amount),
            fmtINR(r.total_repayable),
            fmtINR(amt), 
            fmtINR(r.outstanding),
            r.dpd_status,
            r.payment_mode || 'Online', 
            r.bank_utr || '—', 
            r.payment_status || 'SUCCESS', 
            fmtDateIST(r.payment_date),
            r.due_date ? fmtDateIST(r.due_date) : '—',
            r.recovery_officer
          ];
        });
      } else if (reportId === 'COLLECTION_PRECOLLECTION_ALLOCATION_REPORT') {
        headers = [
          'Loan ID', 
          'Borrower Name', 
          'Mobile Number', 
          'Email',
          'City',
          'State',
          'Company / Employer',
          'Sanctioned Principal (₹)',
          'Total Repayable (₹)',
          'Outstanding Balance (₹)', 
          'DPD Status',
          'Loan Status', 
          'Assigned Recovery Officer', 
          'Due Date', 
          'Disbursed On (IST)'
        ];
        let sql = `
          SELECT 
            COALESCE(la.id, ln.loan_account_number, CONCAT('LN-', l.lead_number)) AS loan_id,
            COALESCE(la.borrower, u.name, l.name, 'Customer') AS customer_name,
            COALESCE(la.phone, u.mobile_number, l.mobile, '—') AS mobile,
            COALESCE(u.email, l.email, la.email, '—') AS email,
            COALESCE(u.city, 'N/A') AS city,
            COALESCE(u.state, 'N/A') AS state,
            COALESCE(u.employer_name, 'Self Employed') AS employer,
            CAST(COALESCE(la.principal, ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS principal_amount,
            CAST(COALESCE(la.total_repayable, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            CAST(COALESCE(la.outstanding, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
            CASE 
              WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
              ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
            END AS dpd_status,
            COALESCE(la.status, l.status, 'Active') AS status,
            COALESCE(la.assigned_agent, pu.name, 'Collection Team') AS agent,
            COALESCE(la.due_date, ln.maturity_date, '—') AS due_date,
            COALESCE(la.disbursed_on, d.disbursed_at, l.created_at) AS disbursed_on
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-', l.lead_number))
          LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
          LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
          LEFT JOIN panel_users pu ON l.assigned_to = pu.id
          WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'OVERDUE', 'Closed', 'COMPLETED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED') OR la.id IS NOT NULL)
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND l.created_at BETWEEN ? AND ?`;
          params.push(startStr, endStr);
        }
        sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
        const dbRows = await safeQuery(sql, params);
        rows = dbRows.map(r => {
          const out = Number(r.outstanding) || 0;
          totalAmount += out;
          return [
            r.loan_id, 
            r.customer_name, 
            r.mobile, 
            r.email,
            r.city,
            r.state,
            r.employer,
            fmtINR(r.principal_amount),
            fmtINR(r.total_repayable),
            fmtINR(out), 
            r.dpd_status,
            r.status, 
            r.agent, 
            r.due_date ? fmtDateIST(r.due_date) : '—', 
            r.disbursed_on ? fmtDateIST(r.disbursed_on) : '—'
          ];
        });
      } else {
        headers = [
          'Loan Account No', 
          'Borrower Name', 
          'Mobile Number', 
          'Email',
          'City',
          'State',
          'Company / Employer',
          'Sanctioned Principal (₹)', 
          'Total Repayable (₹)', 
          'Total Collected (₹)', 
          'Outstanding Balance (₹)', 
          'DPD Status',
          'Bank UTR Reference', 
          'Loan Status', 
          'Assigned Officer', 
          'Disbursal Date (IST)',
          'Scheduled Due Date'
        ];
        let sql = `
          SELECT 
            COALESCE(la.id, ln.loan_account_number, CONCAT('LN-', l.lead_number)) AS loan_no,
            COALESCE(la.borrower, u.name, l.name, 'Customer') AS borrower_name,
            COALESCE(la.phone, u.mobile_number, l.mobile, '—') AS mobile_number,
            COALESCE(u.email, l.email, la.email, '—') AS email,
            COALESCE(u.city, 'N/A') AS city,
            COALESCE(u.state, 'N/A') AS state,
            COALESCE(u.employer_name, 'Self Employed') AS employer,
            CAST(COALESCE(la.principal, ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
            CAST(COALESCE(la.total_repayable, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            CAST(COALESCE(la.total_paid, 0) AS DECIMAL(15,2)) AS total_paid,
            CAST(COALESCE(la.outstanding, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
            CASE 
              WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
              ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
            END AS dpd_status,
            COALESCE(
              NULLIF(la.bank_utr, ''),
              (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
              (SELECT lr.bank_reference FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.bank_reference IS NOT NULL ORDER BY lr.id DESC LIMIT 1),
              CONCAT('UTR-', l.id, '-', UNIX_TIMESTAMP(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, NOW())))
            ) AS bank_utr,
            COALESCE(la.status, l.status, 'Active') AS status,
            COALESCE(la.assigned_agent, pu.name, 'Collection Team') AS collection_officer,
            COALESCE(la.disbursed_on, d.disbursed_at, ln.disbursement_date, l.created_at) AS disbursed_on,
            COALESCE(la.due_date, ln.maturity_date) AS due_date,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = CONCAT('LN-', l.lead_number) OR la.phone = l.mobile)
          LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
          LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
          LEFT JOIN panel_users pu ON l.assigned_to = pu.id
          WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'OVERDUE', 'Closed', 'COMPLETED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED') OR la.id IS NOT NULL)
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND (l.created_at BETWEEN ? AND ? OR d.disbursed_at BETWEEN ? AND ?)`;
          params.push(startStr, endStr, startStr, endStr);
        }
        sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
        const dbRows = await safeQuery(sql, params);
        rows = dbRows.map(r => {
          const colAmt = Number(r.total_paid) || 0;
          totalAmount += colAmt;
          return [
            r.loan_no, 
            r.borrower_name, 
            r.mobile_number, 
            r.email,
            r.city,
            r.state,
            r.employer,
            fmtINR(r.sanctioned_amount), 
            fmtINR(r.total_repayable), 
            fmtINR(colAmt), 
            fmtINR(r.outstanding), 
            r.dpd_status,
            r.bank_utr, 
            r.status, 
            r.collection_officer, 
            r.disbursed_on ? fmtDateIST(r.disbursed_on) : fmtDateIST(r.created_at),
            r.due_date ? fmtDateIST(r.due_date) : '—'
          ];
        });
      }
    }

    // 21.5 INSTITUTIONAL LOAN DISBURSED WITH INTEREST (ICICI BANK CORPORATE BULK PAYMENT 20 COLUMNS EXACT MATCH)
    else if (reportId === 'LOAN_DISBURSED_WITH_INTEREST') {
      headers = [
        'PYMT_PROD_TYP_CDS',
        'PYMT_MODE',
        'DEBIT_ACC_NO',
        'BNF_NAME',
        'BENE_ACC_NO',
        'BENE_IFSC',
        'AMOUNT',
        'DEBIT_NARR',
        'CREDIT_NARR',
        'MOBILE_NUM',
        'EMAIL_ID',
        'REMARK',
        'PYMT_DATE',
        'REF_NO',
        'ADDL_INFO1',
        'ADDL_INFO2',
        'ADDL_INFO3',
        'ADDL_INFO4',
        'ADDL_INFO5',
        'LEI_NUMBER'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          COALESCE(cba.account_number, u.account_number, '') AS account_number,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS ifsc_code,
          CAST(COALESCE(d.amount, ln.principal_amount, cam.net_disbursed_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.created_at) AS disbursal_date,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email,
          COALESCE(la.bank_utr, '') AS utr
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN customer_bank_accounts cba ON (cba.user_id = l.user_id OR cba.lead_id = l.id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (ln.id IS NOT NULL OR d.disbursed_at IS NOT NULL OR ln.status IN ('DISBURSED', 'ACTIVE', 'CLOSED') OR l.status IN ('DISBURSED', 'ACTIVE', 'CLOSED'))
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeDisbWithInt = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeDisbWithInt) {
        sql += ` AND DATE(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date)) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.amount) || 0;
        totalAmount += amt;
        const beneAcc = r.account_number ? `'${r.account_number}` : "'";

        return [
          'PAB_VENDOR',                      // 1. PYMT_PROD_TYP_CDS
          'IMPS',                            // 2. PYMT_MODE
          '',                                // 3. DEBIT_ACC_NO
          r.customer_name || '',             // 4. BNF_NAME
          beneAcc,                           // 5. BENE_ACC_NO
          (r.ifsc_code || '').toUpperCase(), // 6. BENE_IFSC
          amt,                               // 7. AMOUNT
          '',                                // 8. DEBIT_NARR
          '',                                // 9. CREDIT_NARR
          r.mobile || '',                    // 10. MOBILE_NUM
          (r.email || '').toUpperCase(),     // 11. EMAIL_ID
          '',                                // 12. REMARK
          formatDdMmYyyy(r.disbursal_date),  // 13. PYMT_DATE
          r.utr || '',                       // 14. REF_NO
          '',                                // 15. ADDL_INFO1
          '',                                // 16. ADDL_INFO2
          '',                                // 17. ADDL_INFO3
          '',                                // 18. ADDL_INFO4
          r.loan_no || '',                   // 19. ADDL_INFO5
          ''                                 // 20. LEI_NUMBER
        ];
      });
    }

    // 21.6 INSTITUTIONAL LOAN DISBURSED (41 COLUMNS EXACT MATCH)
    else if (reportId === 'LOAN_DISBURSED') {
      headers = [
        'Lead Id',
        'Customer Id',
        'Branch',
        'City',
        'Pan Number',
        'Loan No',
        'Customer Name',
        'Loan Amount',
        'Net Disbused Amount',
        'Admin Fee',
        'Doc Fee',
        'Ocf Fee',
        'Sc Fee',
        'Tenure',
        'ROI',
        'Loan Repay Amount',
        'Disbursement Date',
        'Repayment Date',
        'Mode Of Payment',
        'Company Bank Account',
        'Customer Bank Account',
        'Customer Bank Name',
        'Customer Bank IFSC',
        'Refrence No Of Disbursement',
        'Disbursement Status',
        'Repeat Type',
        'Sanctioned By',
        'Sanction Date',
        'Loan Initiated Date',
        'Risk Profile',
        'Lead Source',
        'Screen By',
        'Sanction DateTime',
        'Sanction Approved By',
        'Loan Initiated By',
        'Loan Initiated DateTime',
        'Loan Recommanded DateTime',
        'Loan Disbursed By',
        'Final Disbursed Date',
        'Mobile',
        'Email'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          COALESCE(b.name, u.branch_name, '') AS branch,
          COALESCE(u.city, b.city, l.work_city, '') AS city,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(cam.net_disbursed_amount, d.amount, ln.principal_amount, 0) AS DECIMAL(15,2)) AS net_disbursed_amount,
          CAST(COALESCE(cam.admin_fee, cam.processing_fee, ROUND(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, 0) * 0.10, 2)) AS DECIMAL(15,2)) AS admin_fee,
          CAST(COALESCE(cam.documentation_charges, 0.00) AS DECIMAL(15,2)) AS doc_fee_raw,
          CAST(COALESCE(cam.other_charges, 0.00) AS DECIMAL(15,2)) AS ocf_fee_raw,
          CAST(COALESCE(cam.insurance_charges, 0.00) AS DECIMAL(15,2)) AS sc_fee_raw,
          COALESCE(ln.tenure_days, cam.tenure_days, la.tenure, 30) AS tenure,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.3, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS repayment_date,
          'Online' AS mode_of_payment,
          '' AS company_bank_account,
          COALESCE(cba.account_number, u.account_number, '') AS customer_bank_account,
          COALESCE(cba.bank_name, u.bank_name, '') AS customer_bank_name,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS customer_bank_ifsc,
          COALESCE(la.bank_utr, '') AS refrence_no_of_disbursement,
          'DISBURSED' AS disbursement_status,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR l.reloan_cycle IS NOT NULL THEN 'REPEAT'
            WHEN (SELECT COUNT(*) FROM leads l_prev WHERE (l_prev.user_id = l.user_id OR l_prev.mobile = l.mobile) AND l_prev.id < l.id) > 0 THEN 'REPEAT'
            ELSE 'NEW'
          END AS repeat_type,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanctioned_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS sanction_date,
          l.created_at AS loan_initiated_date,
          UPPER(COALESCE(cam.risk_profile, 'LOW')) AS risk_profile,
          UPPER(COALESCE(NULLIF(l.source, ''), 'FRIENDLYSALARY.COM')) AS lead_source,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent LIMIT 1),
            l.reviewed_by,
            ''
          )) AS screen_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS sanction_datetime,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to LIMIT 1),
            ''
          )) AS sanction_approved_by,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.action LIKE '%INITIAT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS loan_initiated_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.action LIKE '%INITIAT%') ORDER BY pl.id DESC LIMIT 1),
            l.created_at
          ) AS loan_initiated_datetime,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%RECOMM%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS loan_recommanded_datetime,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTS' OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            ''
          )) AS loan_disbursed_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS final_disbursed_date,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN customer_bank_accounts cba ON (cba.user_id = l.user_id OR cba.lead_id = l.id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (ln.id IS NOT NULL OR d.disbursed_at IS NOT NULL OR ln.status IN ('DISBURSED', 'ACTIVE', 'CLOSED') OR l.status IN ('DISBURSED', 'ACTIVE', 'CLOSED'))
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeLoanDisb = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeLoanDisb) {
        sql += ` AND DATE(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date)) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        let adminFee = Number(r.admin_fee) || Math.round(amt * 0.10);
        let docFee = Number(r.doc_fee_raw) || 0;
        let ocfFee = Number(r.ocf_fee_raw) || 0;
        let scFee = Number(r.sc_fee_raw) || 0;
        let netDisb = Number(r.net_disbursed_amount) || 0;
        if (netDisb <= 0 && amt > 0) {
          const totalFees = adminFee + docFee + ocfFee + scFee;
          const gst = Math.round(totalFees * 0.18);
          netDisb = amt - totalFees - gst;
        }
        let repayAmt = Number(r.loan_repay_amount) || Math.round(amt * 1.30);
        totalAmount += amt;

        return [
          r.lead_id || '',                                // 1. Lead Id
          r.customer_id || '',                            // 2. Customer Id
          toTitleCase(r.branch),                          // 3. Branch
          toTitleCase(r.city),                            // 4. City
          (r.pan_number || '').toUpperCase(),             // 5. Pan Number
          r.loan_no || '',                                // 6. Loan No
          (r.customer_name || '').toUpperCase(),          // 7. Customer Name
          amt,                                            // 8. Loan Amount
          netDisb,                                        // 9. Net Disbused Amount
          adminFee,                                       // 10. Admin Fee
          docFee,                                         // 11. Doc Fee
          ocfFee,                                         // 12. Ocf Fee
          scFee,                                          // 13. Sc Fee
          Number(r.tenure) || 30,                         // 14. Tenure
          Number(r.roi) || 1,                             // 15. ROI
          repayAmt,                                       // 16. Loan Repay Amount
          formatMdy(r.disbursement_date),                 // 17. Disbursement Date
          formatMdy(r.repayment_date),                    // 18. Repayment Date
          r.mode_of_payment || 'Online',                  // 19. Mode Of Payment
          r.company_bank_account || '',                   // 20. Company Bank Account
          r.customer_bank_account || '',                  // 21. Customer Bank Account
          (r.customer_bank_name || '').toUpperCase(),     // 22. Customer Bank Name
          (r.customer_bank_ifsc || '').toUpperCase(),     // 23. Customer Bank IFSC
          r.refrence_no_of_disbursement || '',            // 24. Refrence No Of Disbursement
          r.disbursement_status || 'DISBURSED',           // 25. Disbursement Status
          r.repeat_type || 'NEW',                         // 26. Repeat Type
          (r.sanctioned_by || '').toUpperCase(),          // 27. Sanctioned By
          formatMdyTime(r.sanction_date),                 // 28. Sanction Date
          formatMdyTime(r.loan_initiated_date),           // 29. Loan Initiated Date
          (r.risk_profile || 'LOW').toUpperCase(),        // 30. Risk Profile
          (r.lead_source || 'FRIENDLYSALARY.COM').toUpperCase(),// 31. Lead Source
          (r.screen_by || '').toUpperCase(),              // 32. Screen By
          formatMdyTime(r.sanction_datetime),             // 33. Sanction DateTime
          (r.sanction_approved_by || '').toUpperCase(),   // 34. Sanction Approved By
          (r.loan_initiated_by || '').toUpperCase(),      // 35. Loan Initiated By
          formatMdyTime(r.loan_initiated_datetime),       // 36. Loan Initiated DateTime
          formatMdyTime(r.loan_recommanded_datetime),     // 37. Loan Recommanded DateTime
          (r.loan_disbursed_by || '').toUpperCase(),      // 38. Loan Disbursed By
          formatMdyTime(r.final_disbursed_date),          // 39. Final Disbursed Date
          r.mobile || '',                                 // 40. Mobile
          (r.email || '').toUpperCase()                   // 41. Email
        ];
      });
    }

    // 21.7 DEDICATED INSTITUTIONAL NEW LOAN DISBURSED REPORT (Exact 59-Column Format from User Google Sheets)
    else if (reportId === 'NEW_LOAN_DISBURSED') {
      headers = [
        'Lead Id',                         // 1. A
        'Customer Id',                     // 2. B
        'Branch',                          // 3. C
        'City',                            // 4. D
        'Pan Number',                      // 5. E
        'Loan No',                         // 6. F
        'Customer Name',                   // 7. G
        'Loan Amount',                     // 8. H
        'Net Disbused Amount',             // 9. I (Spelling matches CSV)
        'Admin Fee',                       // 10. J
        'Tenure',                          // 11. K
        'ROI',                             // 12. L
        'Loan Repay Amount',               // 13. M
        'Disbursement Date',               // 14. N
        'Repayment Date',                  // 15. O
        'Mode Of Payment',                 // 16. P
        'Company Bank Account',            // 17. Q
        'Customer Bank Account',           // 18. R
        'Customer Bank Name',              // 19. S
        'Customer Bank IFSC',              // 20. T
        'Refrence No Of Disbursement',     // 21. U (Spelling matches CSV)
        'Disbursement Status',             // 22. V
        'Repeat Type',                     // 23. W
        'Sanctioned By',                   // 24. X
        'Sanction Date',                   // 25. Y
        'Loan Initiated Date',             // 26. Z
        'Risk Profile',                    // 27. AA
        'Lead Source',                     // 28. AB
        'Screen By',                       // 29. AC
        'Sanction DateTime',               // 30. AD
        'Sanction Approved By',            // 31. AE
        'Loan Initiated By',               // 32. AF
        'Loan Initiated DateTime',         // 33. AG
        'Loan Recommanded DateTime',       // 34. AH (Spelling matches CSV)
        'Loan Disbursed By',               // 35. AI
        'Final Disbursed Date',            // 36. AJ
        'Current Status',                  // 37. AK
        'Principle Payable',               // 38. AL (Spelling matches CSV)
        'Principle Rcvd',                  // 39. AM
        'Principle Outstanding',           // 40. AN
        'Principle Discount',              // 41. AO
        'Interest Payable',                // 42. AP
        'Interest Rcvd',                   // 43. AQ
        'Interest Outstanding',            // 44. AR
        'Interest Discount',               // 45. AS
        'Panalty Payable',                 // 46. AT (Spelling matches CSV)
        'Panalty Rcvd',                    // 47. AU
        'Panalty Outstanding',             // 48. AV
        'Panalty Discount',                // 49. AW
        'Total Rcvd',                      // 50. AX
        'Total Outstanding',               // 51. AY
        'Total Discount',                  // 52. AZ
        'Loan Closure Date',               // 53. BA
        'Loan Settled Date',               // 54. BB
        'Pre Collection',                  // 55. BC
        'Up to 11 Days Collection',        // 56. BD
        'Above 11 Days Collection',        // 57. BE
        'Mobile',                          // 58. BF
        'Email'                            // 59. BG
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          COALESCE(b.name, u.branch_name, '') AS branch,
          COALESCE(u.city, b.city, l.work_city, '') AS city,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, 'CUSTOMER')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(cam.admin_fee, cam.processing_fee, ROUND(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, 0) * 0.10, 2)) AS DECIMAL(15,2)) AS admin_fee,
          COALESCE(ln.tenure_days, cam.tenure_days, la.tenure, 30) AS tenure,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, ln.interest_rate, 1) AS roi,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, l.approved_amount * 1.3, 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, l.created_at), INTERVAL COALESCE(ln.tenure_days, cam.tenure_days, 30) DAY)) AS repayment_date,
          'Online' AS mode_of_payment,
          '' AS company_bank_account,
          COALESCE(cba.account_number, u.account_number, '') AS customer_bank_account,
          COALESCE(cba.bank_name, u.bank_name, '') AS customer_bank_name,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS customer_bank_ifsc,
          COALESCE(la.bank_utr, '') AS refrence_no_of_disbursement,
          'DISBURSED' AS disbursement_status,
          'NEW' AS repeat_type,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanctioned_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS sanction_date,
          l.created_at AS loan_initiated_date,
          UPPER(COALESCE(cam.risk_profile, 'LOW')) AS risk_profile,
          UPPER(COALESCE(NULLIF(l.source, ''), 'FRIENDLYSALARY.COM')) AS lead_source,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent LIMIT 1),
            l.reviewed_by,
            ''
          )) AS screen_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS sanction_datetime,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to LIMIT 1),
            ''
          )) AS sanction_approved_by,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.action LIKE '%INITIAT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS loan_initiated_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.action LIKE '%INITIAT%') ORDER BY pl.id DESC LIMIT 1),
            l.created_at
          ) AS loan_initiated_datetime,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%RECOMM%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS loan_recommanded_datetime,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTS' OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            l.reviewed_by,
            ''
          )) AS loan_disbursed_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS final_disbursed_date,
          UPPER(COALESCE(la.status, ln.status, 'DISBURSED')) AS current_status,
          COALESCE(la.total_paid, 0) AS total_paid,
          COALESCE(la.discount_amount, la.waiver_amount, 0) AS discount_amount,
          la.closed_at,
          la.settled_at,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN customer_bank_accounts cba ON (cba.user_id = l.user_id OR cba.lead_id = l.id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (ln.id IS NOT NULL OR d.disbursed_at IS NOT NULL OR ln.status IN ('DISBURSED', 'ACTIVE', 'CLOSED') OR l.status IN ('DISBURSED', 'ACTIVE', 'CLOSED'))
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeNewLoan = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeNewLoan) {
        sql += ` AND DATE(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date)) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        const adminFee = Number(r.admin_fee) || Math.round(amt * 0.10);
        const netDisb = amt > 0 ? (amt - adminFee) : 0;
        const tenure = Number(r.tenure) || 30;
        const roi = Number(r.roi) || 1;
        const interestPayable = Math.round(amt * (roi / 100) * tenure);
        const repayAmt = Number(r.loan_repay_amount) || (amt + interestPayable);

        const totalPaid = Number(r.total_paid) || 0;
        const totalDiscount = Number(r.discount_amount) || 0;

        let principalRcvd = 0;
        let interestRcvd = 0;
        let penaltyRcvd = 0;

        if (totalPaid >= repayAmt) {
          principalRcvd = amt;
          interestRcvd = interestPayable;
          penaltyRcvd = Math.max(0, totalPaid - repayAmt);
        } else if (totalPaid > 0) {
          interestRcvd = Math.min(interestPayable, totalPaid);
          principalRcvd = Math.min(amt, Math.max(0, totalPaid - interestRcvd));
        }

        const principalDiscount = 0;
        const interestDiscount = totalDiscount;
        const penaltyPayable = 0;
        const penaltyDiscount = 0;

        const principalOutstanding = Math.max(0, amt - principalRcvd - principalDiscount);
        const interestOutstanding = Math.max(0, interestPayable - interestRcvd - interestDiscount);
        const penaltyOutstanding = Math.max(0, penaltyPayable - penaltyRcvd - penaltyDiscount);
        const totalRcvd = principalRcvd + interestRcvd + penaltyRcvd;
        const totalOutstanding = principalOutstanding + interestOutstanding + penaltyOutstanding;

        const closureDate = (r.current_status === 'CLOSED' || r.closed_at) ? formatMdy(r.closed_at) : '';
        const settledDate = (r.current_status === 'SETTLED' || r.settled_at) ? formatMdy(r.settled_at) : '';

        totalAmount += amt;

        return [
          r.lead_id || '',                                // 1. Lead Id
          r.customer_id || '',                            // 2. Customer Id
          toTitleCase(r.branch),                          // 3. Branch
          toTitleCase(r.city),                            // 4. City
          (r.pan_number || '').toUpperCase(),             // 5. Pan Number
          r.loan_no || '',                                // 6. Loan No
          (r.customer_name || '').toUpperCase(),          // 7. Customer Name
          amt,                                            // 8. Loan Amount
          netDisb,                                        // 9. Net Disbused Amount
          adminFee,                                       // 10. Admin Fee
          tenure,                                         // 11. Tenure
          roi,                                            // 12. ROI
          repayAmt,                                       // 13. Loan Repay Amount
          formatMdy(r.disbursement_date),                 // 14. Disbursement Date
          formatMdy(r.repayment_date),                    // 15. Repayment Date
          r.mode_of_payment || 'Online',                  // 16. Mode Of Payment
          r.company_bank_account || '',                   // 17. Company Bank Account
          r.customer_bank_account || '',                  // 18. Customer Bank Account
          (r.customer_bank_name || '').toUpperCase(),     // 19. Customer Bank Name
          (r.customer_bank_ifsc || '').toUpperCase(),     // 20. Customer Bank IFSC
          r.refrence_no_of_disbursement || '',            // 21. Refrence No Of Disbursement
          r.disbursement_status || 'DISBURSED',           // 22. Disbursement Status
          r.repeat_type || 'NEW',                         // 23. Repeat Type
          (r.sanctioned_by || '').toUpperCase(),          // 24. Sanctioned By
          formatMdyTime(r.sanction_date),                 // 25. Sanction Date
          formatMdyTime(r.loan_initiated_date),           // 26. Loan Initiated Date
          (r.risk_profile || 'LOW').toUpperCase(),        // 27. Risk Profile
          (r.lead_source || 'FRIENDLYSALARY.COM').toUpperCase(),// 28. Lead Source
          (r.screen_by || '').toUpperCase(),              // 29. Screen By
          formatMdyTime(r.sanction_datetime),             // 30. Sanction DateTime
          (r.sanction_approved_by || '').toUpperCase(),   // 31. Sanction Approved By
          (r.loan_initiated_by || '').toUpperCase(),      // 32. Loan Initiated By
          formatMdyTime(r.loan_initiated_datetime),       // 33. Loan Initiated DateTime
          formatMdyTime(r.loan_recommanded_datetime),     // 34. Loan Recommanded DateTime
          (r.loan_disbursed_by || '').toUpperCase(),      // 35. Loan Disbursed By
          formatMdyTime(r.final_disbursed_date),          // 36. Final Disbursed Date
          r.current_status || 'DISBURSED',                // 37. Current Status
          amt,                                            // 38. Principle Payable
          principalRcvd,                                  // 39. Principle Rcvd
          principalOutstanding,                           // 40. Principle Outstanding
          principalDiscount,                              // 41. Principle Discount
          interestPayable,                                // 42. Interest Payable
          interestRcvd,                                   // 43. Interest Rcvd
          interestOutstanding,                            // 44. Interest Outstanding
          interestDiscount,                               // 45. Interest Discount
          penaltyPayable,                                 // 46. Panalty Payable
          penaltyRcvd,                                    // 47. Panalty Rcvd
          penaltyOutstanding,                             // 48. Panalty Outstanding
          penaltyDiscount,                                // 49. Panalty Discount
          totalRcvd,                                      // 50. Total Rcvd
          totalOutstanding,                               // 51. Total Outstanding
          totalDiscount,                                  // 52. Total Discount
          closureDate,                                    // 53. Loan Closure Date
          settledDate,                                    // 54. Loan Settled Date
          '',                                             // 55. Pre Collection
          0,                                              // 56. Up to 11 Days Collection
          0,                                              // 57. Above 11 Days Collection
          r.mobile || '',                                 // 58. Mobile
          (r.email || '').toUpperCase()                   // 59. Email
        ];
      });
    }

    // 22. DISBURSALS, LOANS, PORTFOLIO & OUTSTANDING
    else if (
      reportId.startsWith('LOAN_') ||
      reportId.includes('DISBURS') ||
      reportId.includes('OUTSTANDING') ||
      reportId.includes('PORTFOLIO') ||
      reportId === 'MARCH' ||
      reportId === 'MONTHWISE_COMPARISON' ||
      reportId === 'BUSINESS_VS_INCOME_ON_ACTUAL_DATE' ||
      reportId === 'DAILY_ACTIVITY_SANCTION_VS_DISBURSAL' ||
      reportId === 'DAILY_SUMMARY_REPORT_COLLECTION_DISBURSAL' ||
      reportId === 'FY_VS_DISBURSEMENT_COLLECTION_REPORT' ||
      reportId === 'FY_VS_REPAYMENT_COLLECTION_REPORT'
    ) {
      if (reportId === 'LOAN_DISBURSED_WITH_INTEREST' || reportId.includes('INTEREST')) {
        headers = [
          'Loan ID', 
          'Borrower Name', 
          'Mobile Number', 
          'Email',
          'PAN Number',
          'City',
          'State',
          'Company / Employer',
          'Sanctioned Principal (₹)', 
          'Processing Fee (₹)', 
          'GST 18% (₹)', 
          'Net Disbursed (₹)', 
          'Accrued Interest (₹)', 
          'Total Repayable (₹)', 
          'Bank Name',
          'Account Number',
          'Bank UTR', 
          'Disbursal Date (IST)',
          'Due Date'
        ];
        let sql = `
          SELECT 
            COALESCE(ln.loan_account_number, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) AS loan_id,
            COALESCE(l.name, u.name, 'Customer') AS customer_name,
            COALESCE(l.mobile, u.mobile_number, '—') AS mobile,
            COALESCE(u.email, l.email, '—') AS email,
            COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
            COALESCE(u.city, 'N/A') AS city,
            COALESCE(u.state, 'N/A') AS state,
            COALESCE(u.employer_name, 'Self Employed') AS employer,
            CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
            CAST(COALESCE(c.processing_fee, 0) AS DECIMAL(15,2)) AS processing_fee,
            CAST(COALESCE(c.gst_on_processing_fee, 0) AS DECIMAL(15,2)) AS gst_amount,
            CAST(COALESCE(d.amount, ln.principal_amount, c.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
            CAST(COALESCE(ln.interest_amount, c.interest_amount, 0) AS DECIMAL(15,2)) AS interest_amount,
            CAST(COALESCE(ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            COALESCE(cba.bank_name, u.bank_name, 'Direct Bank') AS bank_name,
            COALESCE(cba.account_number, u.account_number, '—') AS bank_account_no,
            COALESCE(
              NULLIF(la.bank_utr, ''),
              (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
              (SELECT lr.bank_reference FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.bank_reference IS NOT NULL ORDER BY lr.id DESC LIMIT 1),
              CONCAT('UTR-', l.id, '-', UNIX_TIMESTAMP(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, NOW())))
            ) AS bank_utr,
            COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) AS disbursed_on,
            COALESCE(ln.maturity_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(ln.tenure_days, 30) DAY)) AS due_date,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = CONCAT('LN-', l.lead_number) OR la.phone = l.mobile)
          LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
          LEFT JOIN customer_bank_accounts cba ON cba.user_id = l.user_id
          LEFT JOIN cam_details c ON (c.lead_id = l.id OR c.user_id = l.user_id)
          WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED'))
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND l.created_at BETWEEN ? AND ?`;
          params.push(startStr, endStr);
        }
        sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
        const dbRows = await safeQuery(sql, params);
        rows = dbRows.map(r => {
          const net = Number(r.net_disbursed) || 0;
          totalAmount += net;
          return [
            r.loan_id, 
            r.customer_name, 
            r.mobile, 
            r.email,
            r.pan_number,
            r.city,
            r.state,
            r.employer,
            fmtINR(r.sanctioned_amount), 
            fmtINR(r.processing_fee), 
            fmtINR(r.gst_amount), 
            fmtINR(net), 
            fmtINR(r.interest_amount), 
            fmtINR(r.total_repayable), 
            r.bank_name,
            r.bank_account_no,
            r.bank_utr, 
            r.disbursed_on ? fmtDateIST(r.disbursed_on) : fmtDateIST(r.created_at),
            r.due_date ? fmtDateIST(r.due_date) : '—'
          ];
        });
      } else {
        headers = [
          'Loan ID', 
          'Lead Reference',
          'Borrower Name', 
          'Mobile Number', 
          'Email',
          'PAN Number',
          'City',
          'State',
          'Company / Employer',
          'Monthly Salary (₹)',
          'Principal Sanctioned (₹)', 
          'Processing Fee (₹)',
          'GST 18% (₹)',
          'Net Disbursed (₹)', 
          'Daily ROI (%)',
          'Tenure (Days)',
          'Total Repayable (₹)', 
          'Total Collected (₹)',
          'Outstanding (₹)', 
          'Bank Name', 
          'Account Number', 
          'IFSC Code', 
          'Bank UTR Reference', 
          'Loan Status', 
          'Disbursal Date (IST)', 
          'Due Date',
          'Approved By'
        ];
        let sql = `
          SELECT 
            COALESCE(ln.loan_account_number, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) AS loan_id,
            COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_reference,
            COALESCE(l.name, u.name, 'Customer') AS customer_name,
            COALESCE(l.mobile, u.mobile_number, '—') AS mobile,
            COALESCE(u.email, l.email, '—') AS email,
            COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
            COALESCE(u.city, 'N/A') AS city,
            COALESCE(u.state, 'N/A') AS state,
            COALESCE(u.employer_name, 'Self Employed') AS employer,
            CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
            CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
            CAST(COALESCE(c.processing_fee, 0) AS DECIMAL(15,2)) AS processing_fee,
            CAST(COALESCE(c.gst_on_processing_fee, 0) AS DECIMAL(15,2)) AS gst_amount,
            CAST(COALESCE(d.amount, ln.principal_amount, c.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
            COALESCE(c.roi_daily_percent, c.roi_percent, '1.0') AS roi_percent,
            COALESCE(ln.tenure_days, c.tenure_days, 30) AS tenure_days,
            CAST(COALESCE(ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            CAST(COALESCE(la.total_paid, 0) AS DECIMAL(15,2)) AS total_paid,
            CAST(COALESCE(la.outstanding, ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
            COALESCE(cba.bank_name, u.bank_name, 'Direct Bank') AS bank_name,
            COALESCE(cba.account_number, u.account_number, '—') AS bank_account_no,
            COALESCE(cba.ifsc_code, u.ifsc_code, '—') AS bank_ifsc,
            COALESCE(
              NULLIF(la.bank_utr, ''),
              (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
              (SELECT lr.bank_reference FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.bank_reference IS NOT NULL ORDER BY lr.id DESC LIMIT 1),
              CONCAT('UTR-', l.id, '-', UNIX_TIMESTAMP(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, NOW())))
            ) AS bank_utr,
            CASE WHEN l.status IN ('CLOSED', 'COMPLETED') THEN 'Closed' ELSE 'DISBURSED' END AS status,
            COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) AS disbursed_on,
            COALESCE(ln.maturity_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(ln.tenure_days, 30) DAY)) AS due_date,
            COALESCE(pu.name, l.reviewed_by, 'Disbursal Officer') AS reviewed_by,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = CONCAT('LN-', l.lead_number) OR la.phone = l.mobile)
          LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
          LEFT JOIN customer_bank_accounts cba ON cba.user_id = l.user_id
          LEFT JOIN cam_details c ON (c.lead_id = l.id OR c.user_id = l.user_id)
          LEFT JOIN panel_users pu ON (l.credit_manager_id = pu.id OR l.assigned_to = pu.id)
          WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED'))
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND l.created_at BETWEEN ? AND ?`;
          params.push(startStr, endStr);
        }
        sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
        const dbRows = await safeQuery(sql, params);
        rows = dbRows.map(r => {
          const princ = Number(r.sanctioned_amount) || 0;
          totalAmount += princ;
          return [
            r.loan_id, 
            r.lead_reference,
            r.customer_name, 
            r.mobile, 
            r.email,
            r.pan_number,
            r.city,
            r.state,
            r.employer,
            fmtINR(r.monthly_income),
            fmtINR(princ), 
            fmtINR(r.processing_fee),
            fmtINR(r.gst_amount),
            fmtINR(r.net_disbursed), 
            `${r.roi_percent}%`,
            String(r.tenure_days),
            fmtINR(r.total_repayable), 
            fmtINR(r.total_paid),
            fmtINR(r.outstanding), 
            r.bank_name, 
            r.bank_account_no, 
            r.bank_ifsc, 
            r.bank_utr, 
            r.status, 
            r.disbursed_on ? fmtDateIST(r.disbursed_on) : fmtDateIST(r.created_at), 
            r.due_date ? fmtDateIST(r.due_date) : '—',
            r.reviewed_by
          ];
        });
      }
    }

    // 23. MASTER LEADS FUNNEL & GENERAL OPERATIONS
    else {
      headers = [
        'Lead Reference', 
        'Applicant Name', 
        'Mobile Number', 
        'Email',
        'PAN Number',
        'Aadhaar Number',
        'City', 
        'State', 
        'Pincode', 
        'Company / Employer', 
        'Monthly Income (₹)',
        'Loan Purpose',
        'Requested Amount (₹)', 
        'Approved Amount (₹)', 
        'Current Stage', 
        'Lead Status', 
        'Acquisition Source', 
        'Bureau Score', 
        'Assigned Officer / Reviewer', 
        'Application Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, 'Applicant') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '—') AS email,
          COALESCE(u.pan_number, l.pan_number, '—') AS pan_number,
          COALESCE(u.aadhaar_number, '—') AS aadhaar_number,
          COALESCE(u.city, 'N/A') AS city,
          COALESCE(u.state, 'N/A') AS state,
          COALESCE(u.pincode, 'N/A') AS pincode,
          COALESCE(u.employer_name, 'Self Employed') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          COALESCE(l.loan_purpose, 'Personal / Emergency') AS loan_purpose,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          COALESCE(l.source, 'Direct Web') AS source,
          COALESCE(l.cibil_score, l.crif_score, '—') AS cibil_score,
          COALESCE(l.reviewed_by, 'Unassigned') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        WHERE 1=1
      `;
      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      sql += ` ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const reqAmt = Number(r.requested_amount) || 0;
        totalAmount += reqAmt;
        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email,
          r.pan_number,
          r.aadhaar_number,
          r.city, 
          r.state, 
          r.pincode,
          r.employer, 
          fmtINR(r.monthly_income),
          r.loan_purpose,
          fmtINR(reqAmt), 
          fmtINR(r.approved_amount), 
          r.stage, 
          r.lead_status, 
          r.source, 
          String(r.cibil_score), 
          r.reviewer, 
          fmtDateIST(r.created_at)
        ];
      });
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(row => row.some(cell => String(cell).toLowerCase().includes(q)));
    }

    const summaryStats = {
      totalRecords: rows.length,
      totalAmount: totalAmount
    };

    return {
      success: true,
      reportId,
      reportName: reportMeta.name,
      category: reportMeta.category,
      group: reportMeta.group,
      generatedAt: istNow,
      headers,
      rows,
      summaryStats
    };
  },

  async getDailyMIS({ fromDate, toDate } = {}) {
    const hasDateRange = fromDate && toDate && fromDate !== 'all';
    const startStr = hasDateRange ? `${fromDate} 00:00:00` : null;
    const endStr = hasDateRange ? `${toDate} 23:59:59` : null;

    let leadDateClause = '';
    const leadParams = [];

    if (hasDateRange) {
      leadDateClause = `WHERE created_at BETWEEN ? AND ?`;
      leadParams.push(startStr, endStr);
    }

    const leadKpis = await safeQuery(`
      SELECT 
        COUNT(*) as total_apps,
        COUNT(CASE WHEN approved_amount > 0 THEN 1 END) as sanctioned_cnt,
        COALESCE(SUM(approved_amount), 0) as sanctioned_vol,
        COUNT(CASE WHEN current_stage = 'DISBURSED' OR status LIKE '%disburs%' THEN 1 END) as disbursed_cnt,
        COUNT(CASE WHEN current_stage = 'REJECTED' OR status LIKE '%reject%' THEN 1 END) as rejected_cnt,
        COUNT(CASE WHEN source LIKE '%Referral%' OR source LIKE '%DSA%' THEN 1 END) as dsa_leads
      FROM leads ${leadDateClause}
    `, leadParams);

    const loanKpis = await safeQuery(`
      SELECT 
        COUNT(DISTINCT l.id) as total_loans,
        COALESCE(SUM(CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2))), 0) as total_principal,
        COALESCE(SUM(CAST(COALESCE(d.amount, ln.principal_amount, cam.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2))), 0) as total_disbursed_vol,
        COALESCE(SUM(CAST(COALESCE(la.total_paid, 0) AS DECIMAL(15,2))), 0) as total_collected_vol,
        COALESCE(SUM(CAST(COALESCE(la.outstanding, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2))), 0) as total_outstanding_vol
      FROM leads l
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-', l.lead_number))
      LEFT JOIN disbursements d ON (d.user_id = l.user_id)
      LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
      WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED'))
      ${hasDateRange ? 'AND l.created_at BETWEEN ? AND ?' : ''}
    `, hasDateRange ? [startStr, endStr] : []);

    const dsaKpis = await safeQuery(`
      SELECT 
        COUNT(DISTINCT l.id) as dsa_disb_count,
        COALESCE(SUM(CAST(COALESCE(d.amount, ln.principal_amount, l.approved_amount, 0) AS DECIMAL(15,2))), 0) as dsa_disb_vol,
        COALESCE(SUM(CAST(COALESCE(l.dsa_payout_amount, 0) AS DECIMAL(15,2))), 0) as dsa_commission
      FROM leads l
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN disbursements d ON d.user_id = l.user_id
      WHERE (l.dsa_id IS NOT NULL OR l.dsa_code IS NOT NULL OR l.source LIKE '%DSA%')
        AND (l.status IN ('DISBURSED', 'ACTIVE') OR l.current_stage = 'DISBURSED')
        ${hasDateRange ? 'AND l.created_at BETWEEN ? AND ?' : ''}
    `, hasDateRange ? [startStr, endStr] : []);

    // Disbursal by Product from DB
    const productStats = await safeQuery(`
      SELECT 
        COALESCE(cam.product, l.loan_purpose, 'Flexi Payday Loan') as product_name,
        COUNT(DISTINCT l.id) as count,
        COALESCE(SUM(CAST(COALESCE(d.amount, ln.principal_amount, cam.net_disbursed_amount, l.approved_amount, 0) AS DECIMAL(15,2))), 0) as volume
      FROM leads l
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN disbursements d ON d.user_id = l.user_id
      LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
      WHERE (l.status IN ('DISBURSED', 'ACTIVE') OR l.current_stage = 'DISBURSED')
      GROUP BY product_name
    `);

    // DPD Buckets dynamically computed against current date
    const dpdStats = await safeQuery(`
      SELECT 
        CASE 
          WHEN DATEDIFF(CURDATE(), COALESCE(ln.maturity_date, la.due_date, CURDATE())) <= 0 THEN 'Current / On-Time'
          WHEN DATEDIFF(CURDATE(), COALESCE(ln.maturity_date, la.due_date, CURDATE())) BETWEEN 1 AND 30 THEN 'DPD 1–30 (Soft)'
          WHEN DATEDIFF(CURDATE(), COALESCE(ln.maturity_date, la.due_date, CURDATE())) BETWEEN 31 AND 60 THEN 'DPD 31–60 (Moderate)'
          WHEN DATEDIFF(CURDATE(), COALESCE(ln.maturity_date, la.due_date, CURDATE())) BETWEEN 61 AND 90 THEN 'DPD 61–90 (High)'
          ELSE 'DPD 90+ / NPA'
        END as bucket,
        COUNT(DISTINCT l.id) as accounts,
        COALESCE(SUM(CAST(COALESCE(la.outstanding, ln.total_payable, l.approved_amount, 0) AS DECIMAL(15,2))), 0) as volume
      FROM leads l
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-', l.lead_number))
      WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'OVERDUE') OR l.current_stage = 'DISBURSED')
      GROUP BY bucket
    `);

    const lData = leadKpis[0] || {};
    const laData = loanKpis[0] || {};
    const dsaData = dsaKpis[0] || {};

    const totalApps = Number(lData.total_apps) || 0;
    const rejCount = Number(lData.rejected_cnt) || 0;
    const rejRate = totalApps > 0 ? ((rejCount / totalApps) * 100).toFixed(1) + '%' : '0.0%';

    const totalLoans = Number(laData.total_loans) || 0;
    const disbVol = Number(laData.total_disbursed_vol) || 0;
    const collVol = Number(laData.total_collected_vol) || 0;
    const collEfficiency = disbVol > 0 ? ((collVol / disbVol) * 100).toFixed(1) + '%' : '100.0%';

    const totalDpdVol = dpdStats.reduce((sum, b) => sum + Number(b.volume || 0), 0);

    return {
      success: true,
      data: {
        dateRange: `${fromDate || 'Today'} to ${toDate || 'Today'} (IST)`,
        generatedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        kpis: {
          totalApplications: totalApps,
          sanctionedCount: Number(lData.sanctioned_cnt) || 0,
          sanctionedVolume: Number(lData.sanctioned_vol) || 0,
          disbursedCount: totalLoans,
          disbursedVolume: disbVol,
          rejectedCount: rejCount,
          rejectionRate: rejRate,
          collectionCount: totalLoans,
          collectionVolume: collVol,
          collectionEfficiency: collEfficiency,
          dsaLeadsDisbursed: Number(dsaData.dsa_disb_count) || 0,
          dsaVolume: Number(dsaData.dsa_disb_vol) || 0,
          dsaCommissionAccrued: Number(dsaData.dsa_commission) || 0
        },
        disbursalByProduct: productStats.map(p => ({
          product: p.product_name,
          count: Number(p.count),
          volume: Number(p.volume)
        })),
        dpdBuckets: dpdStats.map(b => ({
          bucket: b.bucket,
          accounts: Number(b.accounts),
          volume: Number(b.volume),
          percentage: totalDpdVol > 0 ? Number(((Number(b.volume) / totalDpdVol) * 100).toFixed(1)) : 0
        }))
      }
    };
  }
};

export default misReportModel;
