import { safeQuery } from '../config/db.js';
import { TC_ROLE_SQL } from '../utils/officerRoleHelper.js';

export const REPORT_GROUPS = {
  GROUP_A: 'Export Data Reports',
  GROUP_B: 'Advanced MIS & Analytics Reports'
};

export const REPORT_CATALOG = [
  // ==========================================
  // FLAGSHIP PIPELINE & BRANCH CONVERSION
  // ==========================================
  { id: 'LEAD_PROGRESSION_BRANCH_FUNNEL', name: 'A-Z Lead Progression & Branch Disbursal Funnel', group: 'GROUP_A', category: 'Pipeline & Conversion', icon: '⚡', badge: 'FLAGSHIP PIPELINE', desc: 'Comprehensive A-to-Z lead progression tracking: current holding desk, step-by-step milestone work completed, completion %, and branch conversion/disbursal rates.' },

  // ==========================================
  // GROUP A: EXPORT DATA REPORTS (46 Reports)
  // ==========================================
  { id: 'COLLECTION_REPORT', name: 'Collection Report', group: 'GROUP_A', category: 'Collections', icon: '📥', desc: 'Complete collection ledger with loan accounts, collected amounts, modes, and UTRs.' },
  { id: 'ENACH_DEBIT_DATA', name: 'eNACH Debit Data', group: 'GROUP_A', category: 'Banking', icon: '🏦', desc: 'eNACH automated debit presentation batch data, UMRN numbers, bank response codes.' },
  { id: 'ENACH_SUMMARY_MONTHLY', name: 'eNACH Summary Monthly', group: 'GROUP_A', category: 'Banking', icon: '📊', desc: 'Monthly debit presentation summary: presented, cleared, active, UMRN details.' },
  { id: 'AC_REPORTS', name: 'Accountant Ledger Reports', group: 'GROUP_A', category: 'Accounting', icon: '📑', desc: 'General accountant ledger transactions, fees, GST, and net payout records.' },
  { id: 'BLACK_LISTED', name: 'Blacklisted Borrowers', group: 'GROUP_A', category: 'Risk', icon: '🚫', desc: 'Blacklisted borrowers, high-risk flags, fraud reasons, and blacklist status.' },
  { id: 'TELECALLER_FOLLOWUP_REPORT', name: 'Telecaller Follow-Up Complete Report', group: 'GROUP_A', category: 'Telecalling', icon: '📲', badge: 'FOLLOW-UP', desc: 'Complete telecaller follow-up tracker with Branch, Team Leader (TL), RM Name, scheduled call date/time, remarks, KYC/salary & full lead details.' },
  { id: 'CALL_LOAN_FOLLOWUP', name: 'Call Loan Follow-up', group: 'GROUP_A', category: 'Telecalling', icon: '📞', desc: 'Telecalling logs, customer interest levels, follow-up stages, and assigned agents.' },
  { id: 'CIBIL_REPORT', name: 'CIBIL & Bureau Report', group: 'GROUP_A', category: 'Credit', icon: '📈', desc: 'Pulled bureau scores (CRIF, Experian, AI CIBIL), active tradelines, and accounts.' },
  { id: 'COLLECTION', name: 'Collection', group: 'GROUP_A', category: 'Collections', icon: '💰', desc: 'Institutional collection disbursement and borrower register with KYC, employment, banking, risk profile, and loan cycle history.' },
  { id: 'DISBURSEMENT_REPORT', name: 'Disbursement Report', group: 'GROUP_A', category: 'Disbursal', icon: '📊', badge: 'FORMAT READY', desc: 'Official GST-split disbursement report matching standard format: Loan No., State Type (Intra/Inter-State), State Name, Admin Fee, GST, IGST/CGST/SGST, Processing Fee, ROI(%), and Dates.' },
  { id: 'COLLECTION_ALLOCATION', name: 'Collection Allocation', group: 'GROUP_A', category: 'Collections', icon: '👥', desc: 'Current case assignments across collection officers and recovery buckets.' },
  { id: 'COLLECTION_INTEREST_PRINCIPAL', name: 'Collection Interest + Principal', group: 'GROUP_A', category: 'Collections', icon: '⚖️', desc: 'Split of collections between principal, regular interest, penalty, and repayable amount.' },
  { id: 'LEAD_DUPLICATE', name: 'Duplicate Leads Register', group: 'GROUP_A', category: 'Leads', icon: '🔍', desc: 'Leads flagged with duplicate PAN, Aadhaar, mobile number, or repeated applications.' },
  { id: 'LEAD_REJECTED', name: 'Rejected Leads Archive', group: 'GROUP_A', category: 'Leads', icon: '❌', desc: 'Rejected applications with specific rejection reasons, stage, and officer.' },
  { id: 'REJECTED_REAPPLY_TRACKER', name: 'Rejected Customer Re-Registration Tracker', group: 'GROUP_A', category: 'Leads', icon: '🔁', badge: 'COOL-OFF / BAN', desc: 'Tracks customers rejected for 45 days or permanently who re-register/re-apply, showing prior rejection reason, rejecting officer, old & new branches, and policy alerts.' },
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
  if (!str || str === '—' || str === 'N/A' || str === 'null' || str === 'undefined' || str === 'NULL') return '';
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

const formatDdMmYyyy = (dateVal, sep = '-') => {
  if (!dateVal) return '';
  try {
    if (typeof dateVal === 'string') {
      const str = dateVal.trim();
      const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (ymdMatch) {
        return `${ymdMatch[3].padStart(2, '0')}${sep}${ymdMatch[2].padStart(2, '0')}${sep}${ymdMatch[1]}`;
      }
      const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
      if (dmyMatch) {
        return `${dmyMatch[1].padStart(2, '0')}${sep}${dmyMatch[2].padStart(2, '0')}${sep}${dmyMatch[3]}`;
      }
    }
    const d = (dateVal instanceof Date) ? dateVal : new Date(dateVal);
    if (isNaN(d.getTime())) {
      return String(dateVal).trim();
    }
    const istStr = d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
    const istDate = new Date(istStr);
    const day = String(istDate.getDate()).padStart(2, '0');
    const m = String(istDate.getMonth() + 1).padStart(2, '0');
    const y = istDate.getFullYear();
    return `${day}${sep}${m}${sep}${y}`;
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

const normalizeBureauPhoneNumbers = (raw) => {
  if (!raw) return [];
  const parts = String(raw).split(/[,;|/]+/);
  const out = [];
  for (let p of parts) {
    p = p.trim().replace(/\.0+$/, '').replace(/\(\s*0\s*\)/g, '');
    const digits = p.replace(/\D/g, '');
    if (digits.length < 7 || /^0+$/.test(digits)) continue;
    if (/^(0091|091|91|0|011|0171)([6-9]\d{9})$/.test(digits)) {
      out.push(digits.slice(-10));
    } else {
      out.push(digits);
    }
  }
  return out;
};

const extractBureauContactsFromJson = (jsonInput, defaultBureau) => {
  const phones = [];
  const names = [];
  if (!jsonInput) return { phones, names };
  let parsed = null;
  try {
    parsed = typeof jsonInput === 'string' ? JSON.parse(jsonInput) : jsonInput;
  } catch {
    return { phones, names };
  }
  if (!parsed || typeof parsed !== 'object') return { phones, names };

  const walk = (node, parentKey = '') => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, parentKey);
      return;
    }
    const nodeType = String(node.TYPE || '').toUpperCase();
    if (parentKey === 'PHONES' || ['P01', 'P02', 'P03', 'P04'].includes(nodeType)) {
      if (node.VALUE) phones.push({ bureau: defaultBureau, phone: node.VALUE });
    }
    if (nodeType === 'PHONE-VARIATIONS' && Array.isArray(node.VARIATION)) {
      for (const v of node.VARIATION) {
        if (v?.VALUE) phones.push({ bureau: defaultBureau, phone: v.VALUE });
      }
    }
    if (node.PhoneNumber && node.PhoneNumber.Number) {
      phones.push({ bureau: 'CIBIL', phone: node.PhoneNumber.Number });
    }
    if (typeof node['APPLICANT-NAME'] === 'string' && node['APPLICANT-NAME'].trim()) {
      names.push(node['APPLICANT-NAME'].trim());
    }
    if (node.BorrowerName?.Name) {
      const n = node.BorrowerName.Name;
      const full = [n.Forename, n.MiddleName, n.Surname].filter(Boolean).join(' ').trim();
      if (full) names.push(full);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'PHONES' && Array.isArray(v)) {
        for (const p of v) {
          if (p?.VALUE) phones.push({ bureau: defaultBureau, phone: p.VALUE });
          else if (typeof p === 'string') phones.push({ bureau: defaultBureau, phone: p });
        }
      }
      walk(v, k);
    }
  };
  walk(parsed);
  return { phones, names };
};

const buildCollectionContactEnrichment = async (dbRows) => {
  const resultMap = new Map();
  if (!Array.isArray(dbRows) || dbRows.length === 0) return resultMap;

  const leadIds = [...new Set(dbRows.map(r => Number(r.lead_id)).filter(n => Number.isFinite(n) && n > 0))];
  const userIds = [...new Set(dbRows.map(r => Number(r.raw_user_id)).filter(n => Number.isFinite(n) && n > 0))];

  const buildWhere = () => {
    const clauses = [];
    const params = [];
    if (leadIds.length > 0) {
      clauses.push(`lead_id IN (${leadIds.map(() => '?').join(',')})`);
      params.push(...leadIds);
    }
    if (userIds.length > 0) {
      clauses.push(`user_id IN (${userIds.map(() => '?').join(',')})`);
      params.push(...userIds);
    }
    return { whereSql: clauses.join(' OR '), params };
  };

  let lrRows = [];
  let bpRows = [];
  let crdRows = [];

  if (leadIds.length > 0 || userIds.length > 0) {
    const { whereSql, params } = buildWhere();
    [lrRows, bpRows, crdRows] = await Promise.all([
      safeQuery(
        `SELECT id, lead_id, user_id, slot_index, name, relationship, mobile
         FROM lead_references
         WHERE ${whereSql}
         ORDER BY slot_index ASC, id ASC`,
        params
      ),
      safeQuery(
        `SELECT id, lead_id, user_id, bureau, phone_number, phone_type
         FROM bureau_reported_phones
         WHERE ${whereSql}
         ORDER BY id ASC`,
        params
      ),
      safeQuery(
        `SELECT id, lead_id, user_id, bureau, crif_data, report_data, experian_data
         FROM credit_report_details
         WHERE ${whereSql}
         ORDER BY id DESC`,
        params
      )
    ]);
  }

  const indexByIds = (rowsList) => {
    const byLead = new Map();
    const byUser = new Map();
    for (const item of rowsList) {
      const lid = Number(item.lead_id);
      const uid = Number(item.user_id);
      if (Number.isFinite(lid) && lid > 0) {
        if (!byLead.has(lid)) byLead.set(lid, []);
        byLead.get(lid).push(item);
      }
      if (Number.isFinite(uid) && uid > 0) {
        if (!byUser.has(uid)) byUser.set(uid, []);
        byUser.get(uid).push(item);
      }
    }
    return { byLead, byUser };
  };

  const collectUnique = (indexed, lid, uid) => {
    const merged = [];
    const seenIds = new Set();
    for (const src of [indexed.byLead.get(lid) || [], indexed.byUser.get(uid) || []]) {
      for (const row of src) {
        if (seenIds.has(row.id)) continue;
        seenIds.add(row.id);
        merged.push(row);
      }
    }
    return merged;
  };

  const lrIndex = indexByIds(lrRows);
  const bpIndex = indexByIds(bpRows);
  const crdIndex = indexByIds(crdRows);

  const isBureauTagged = (name, rel) => /\b(CRIF|CIBIL|EXPERIAN)\b/i.test(`${name || ''} ${rel || ''}`);
  const cleanText = (val) => {
    const s = String(val || '').trim();
    return (!s || s === '—' || s === '-' || s.toUpperCase() === 'NULL') ? '' : s;
  };

  for (const r of dbRows) {
    const lid = Number(r.lead_id) || 0;
    const uid = Number(r.raw_user_id) || 0;
    const key = `${lid}_${uid}`;
    if (resultMap.has(key)) continue;

    const rmList = [];
    const rmSeen = new Set();
    const addRm = (name, mobile, rel) => {
      const cleanedName = cleanText(name).toUpperCase();
      const rawPhone = cleanText(mobile);
      const nums = normalizeBureauPhoneNumbers(rawPhone);
      const numStr = nums[0] || rawPhone;
      if (!cleanedName && !numStr) return;
      const dedupeKey = numStr || cleanedName;
      if (rmSeen.has(dedupeKey)) return;
      rmSeen.add(dedupeKey);
      rmList.push({ name: cleanedName, phone: numStr, rel: cleanText(rel).toUpperCase() });
    };

    const bureauNames = [];
    const bureauNameBaseSeen = new Set();
    const addBureauName = (n) => {
      const cleaned = cleanText(n).toUpperCase();
      if (!cleaned) return;
      const base = cleaned.replace(/\s*\((CRIF|CIBIL|EXPERIAN)\)\s*$/i, '').trim();
      if (!base || bureauNameBaseSeen.has(base)) return;
      bureauNameBaseSeen.add(base);
      bureauNames.push(cleaned);
    };

    const cibilSet = new Set();
    const crifSet = new Set();
    const addBureauPhone = (bureau, raw) => {
      const b = String(bureau || '').toUpperCase();
      for (const n of normalizeBureauPhoneNumbers(raw)) {
        if (b === 'CIBIL') cibilSet.add(n);
        else crifSet.add(n);
      }
    };

    for (const lr of collectUnique(lrIndex, lid, uid)) {
      if (isBureauTagged(lr.name, lr.relationship)) {
        const b = /CIBIL/i.test(`${lr.name || ''} ${lr.relationship || ''}`) ? 'CIBIL' : 'CRIF';
        addBureauName(lr.name);
        addBureauPhone(b, lr.mobile);
      } else {
        addRm(lr.name, lr.mobile, lr.relationship);
      }
    }

    for (const [n, p, rel] of [
      [r.reference3_name, r.reference3_phone, r.reference3_relation],
      [r.reference4_name, r.reference4_phone, r.reference4_relation],
      [r.reference5_name, r.reference5_phone, r.reference5_relation]
    ]) {
      if (!cleanText(n) && !cleanText(p)) continue;
      if (isBureauTagged(n, rel)) {
        const b = /CIBIL/i.test(`${n || ''} ${rel || ''}`) ? 'CIBIL' : 'CRIF';
        addBureauName(n);
        addBureauPhone(b, p);
      } else {
        addRm(n, p, rel);
      }
    }

    for (const bp of collectUnique(bpIndex, lid, uid)) {
      addBureauPhone(bp.bureau, bp.phone_number);
    }

    for (const crd of collectUnique(crdIndex, lid, uid)) {
      const crifParsed = extractBureauContactsFromJson(crd.crif_data, 'CRIF');
      const reportParsed = extractBureauContactsFromJson(crd.report_data, String(crd.bureau || 'CIBIL').toUpperCase());
      const expParsed = extractBureauContactsFromJson(crd.experian_data, 'EXPERIAN');
      for (const x of [...crifParsed.phones, ...reportParsed.phones, ...expParsed.phones]) {
        addBureauPhone(x.bureau, x.phone);
      }
      for (const nm of [...crifParsed.names, ...reportParsed.names, ...expParsed.names]) {
        addBureauName(nm);
      }
    }

    const rm1 = rmList[0] || null;
    const rm2 = rmList[1] || null;
    const rmExtras = rmList.slice(2).map(x => `${x.name || 'REFERENCE'} (${x.phone})`).join('; ');

    resultMap.set(key, {
      ref1Name: cleanText(r.reference1_name).toUpperCase(),
      ref1Number: normalizeBureauPhoneNumbers(r.reference1_phone)[0] || cleanText(r.reference1_phone),
      ref2Name: cleanText(r.reference2_name).toUpperCase(),
      ref2Number: normalizeBureauPhoneNumbers(r.reference2_phone)[0] || cleanText(r.reference2_phone),
      rmRef1Name: rm1?.name || '',
      rmRef1Number: rm1?.phone || '',
      rmRef2Name: rm2?.name || '',
      rmRef2Number: rm2?.phone || '',
      rmOtherRefs: rmExtras,
      bureauRefName: bureauNames.join('; '),
      cibilNumbers: [...cibilSet].join(', '),
      crifNumbers: [...crifSet].join(', ')
    });
  }

  return resultMap;
};

const toIstDayMs = (dateInput) => {
  if (!dateInput) return null;
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
};

const buildCollectionLoanMetricsMap = async (dbRows) => {
  const metricsMap = new Map();
  if (!Array.isArray(dbRows) || dbRows.length === 0) return metricsMap;

  const leadIds = [...new Set(dbRows.map(r => Number(r.lead_id)).filter(n => Number.isFinite(n) && n > 0))];
  const userIds = [...new Set(dbRows.map(r => Number(r.raw_user_id)).filter(n => Number.isFinite(n) && n > 0))];
  const loanDbIds = [...new Set(dbRows.map(r => Number(r.loan_pk)).filter(n => Number.isFinite(n) && n > 0))];
  const loanNos = [...new Set(
    dbRows.flatMap(r => [r.loan_no, r.la_id, r.la_account_no, r.lead_number])
      .map(v => String(v || '').trim())
      .filter(Boolean)
  )];

  const [payRows, lrPayRows, logRows, reloanRows] = await Promise.all([
    (loanDbIds.length > 0 || leadIds.length > 0)
      ? safeQuery(
          `SELECT id, loan_id, lead_id, amount, payment_method, transaction_reference, payment_date, remarks, waiver_amount, discount_amount, created_at
           FROM payments
           WHERE status = 'SUCCESS'
             AND (${[
               loanDbIds.length > 0 ? `loan_id IN (${loanDbIds.map(() => '?').join(',')})` : null,
               leadIds.length > 0 ? `lead_id IN (${leadIds.map(() => '?').join(',')})` : null
             ].filter(Boolean).join(' OR ')})
           ORDER BY id DESC`,
          [...loanDbIds, ...leadIds]
        )
      : Promise.resolve([]),
    (loanNos.length > 0 || loanDbIds.length > 0 || userIds.length > 0)
      ? safeQuery(
          `SELECT id, user_id, loan_id, order_id, bank_reference, razorpay_payment_id, amount, payment_method, payment_message, payment_time, waiver_amount, payment_type, created_at
           FROM loan_repayments
           WHERE status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
             AND (${[
               loanNos.length > 0 ? `loan_id IN (${loanNos.map(() => '?').join(',')})` : null,
               loanDbIds.length > 0 ? `loan_id IN (${loanDbIds.map(() => '?').join(',')})` : null,
               userIds.length > 0 ? `user_id IN (${userIds.map(() => '?').join(',')})` : null
             ].filter(Boolean).join(' OR ')})
           ORDER BY id DESC`,
          [...loanNos, ...loanDbIds.map(String), ...userIds]
        )
      : Promise.resolve([]),
    leadIds.length > 0
      ? safeQuery(
          `SELECT id, lead_id, action, new_status, remarks, details, created_at
           FROM panel_logs
           WHERE lead_id IN (${leadIds.map(() => '?').join(',')})
             AND (UPPER(COALESCE(action, '')) REGEXP 'SETTL|PRECLOS|CLOS|WAIV'
                  OR UPPER(COALESCE(new_status, '')) REGEXP 'SETTL|PRECLOS|CLOS|WAIV')
           ORDER BY id DESC`,
          leadIds
        )
      : Promise.resolve([]),
    (leadIds.length > 0 || userIds.length > 0)
      ? safeQuery(
          `SELECT id, user_id, lead_id, reloan_number, approved_amount, requested_amount, tenure_days, interest_rate, overdue_interest_rate, status, current_stage
           FROM reloans
           WHERE ${[
             leadIds.length > 0 ? `lead_id IN (${leadIds.map(() => '?').join(',')})` : null,
             userIds.length > 0 ? `user_id IN (${userIds.map(() => '?').join(',')})` : null
           ].filter(Boolean).join(' OR ')}
           ORDER BY id DESC`,
          [...leadIds.map(String), ...userIds.map(String)]
        )
      : Promise.resolve([])
  ]);

  const todayIstMs = toIstDayMs(new Date());

  for (let idx = 0; idx < dbRows.length; idx++) {
    const r = dbRows[idx];
    const lid = Number(r.lead_id) || 0;
    const uid = Number(r.raw_user_id) || 0;
    const loanPk = Number(r.loan_pk) || 0;
    const laId = String(r.la_id || '').trim();
    const lnAccNo = String(r.loan_no || '').trim();
    const leadNum = String(r.lead_number || '').trim();
    const isReloanAccount = /-R\d+$/i.test(laId);

    const matchedReloan = reloanRows.find(rel =>
      (isReloanAccount && String(rel.reloan_number || '').trim().toUpperCase() === laId.toUpperCase()) ||
      (isReloanAccount && (Number(rel.lead_id) === lid || (uid > 0 && Number(rel.user_id) === uid)))
    ) || null;

    // Match repayments strictly to this cycle so Cycle 0 and Cycle R1 never double-count
    const cycleRepays = lrPayRows.filter(lr => {
      const lrLoan = String(lr.loan_id || '').trim().toUpperCase();
      const lrIsReloan = /-R\d+$/i.test(lrLoan);
      if (isReloanAccount) {
        return lrLoan === laId.toUpperCase();
      }
      if (lrIsReloan) return false;
      return (
        (lnAccNo && lrLoan === lnAccNo.toUpperCase()) ||
        (leadNum && lrLoan === leadNum.toUpperCase()) ||
        (loanPk > 0 && lrLoan === String(loanPk)) ||
        (uid > 0 && Number(lr.user_id) === uid)
      );
    });

    const cyclePayments = payRows.filter(p => {
      if (Number(p.lead_id) !== lid && !(loanPk > 0 && Number(p.loan_id) === loanPk)) return false;
      if (!isReloanAccount) {
        // Exclude payment rows that explicitly correspond to a reloan repayment amount when la_total_paid is separate
        const pAmt = Number(p.amount || 0);
        const laPaid = Number(r.la_total_paid || 0);
        const reloanPaidMatches = lrPayRows.some(lr =>
          /-R\d+$/i.test(String(lr.loan_id || '')) &&
          Number(lr.user_id) === uid &&
          Number(lr.amount || 0) === pAmt
        );
        if (reloanPaidMatches && laPaid > 0 && pAmt !== laPaid) return false;
        return true;
      }
      const pAmt = Number(p.amount || 0);
      return cycleRepays.some(lr => Number(lr.amount || 0) === pAmt) ||
        (Number(r.la_total_paid || 0) > 0 && pAmt === Number(r.la_total_paid || 0));
    });

    // Deduplicate combined payments + loan_repayments
    let txnPaid = 0;
    let txnWaiver = 0;
    let txnDiscount = 0;
    let latestPayType = '';
    let latestPayDate = null;
    let latestRemark = '';
    const seenRefs = new Set();

    for (const p of cyclePayments) {
      const amt = Number(p.amount || 0);
      const ref = String(p.transaction_reference || '').trim();
      if (ref) seenRefs.add(ref);
      const dKey = p.payment_date ? new Date(p.payment_date).toISOString().slice(0, 10) : '';
      seenRefs.add(`${amt}_${dKey}`);
      txnPaid += amt;
      txnWaiver += Number(p.waiver_amount || 0);
      txnDiscount += Number(p.discount_amount || 0);
      if (!latestPayDate && (p.payment_date || p.created_at)) latestPayDate = p.payment_date || p.created_at;
      if (!latestRemark && p.remarks) latestRemark = String(p.remarks).trim();
    }

    for (const lr of cycleRepays) {
      const amt = Number(lr.amount || 0);
      const dKey = lr.payment_time ? new Date(lr.payment_time).toISOString().slice(0, 10) : '';
      const refs = [lr.bank_reference, lr.razorpay_payment_id, lr.order_id].map(x => String(x || '').trim()).filter(Boolean);
      const alreadyCounted = refs.some(rf => seenRefs.has(rf)) || seenRefs.has(`${amt}_${dKey}`);
      if (!alreadyCounted) {
        refs.forEach(rf => seenRefs.add(rf));
        seenRefs.add(`${amt}_${dKey}`);
        txnPaid += amt;
        txnWaiver += Number(lr.waiver_amount || 0);
      }
      if (!latestPayType && lr.payment_type) latestPayType = String(lr.payment_type).trim().toUpperCase();
      if (!latestPayDate && (lr.payment_time || lr.created_at)) latestPayDate = lr.payment_time || lr.created_at;
      if (!latestRemark && lr.payment_message) latestRemark = String(lr.payment_message).trim();
    }

    const rowLogs = logRows.filter(lg => Number(lg.lead_id) === lid);
    let matchedLog = null;
    for (const lg of rowLogs) {
      let det = null;
      try {
        det = lg.details ? (typeof lg.details === 'string' ? JSON.parse(lg.details) : lg.details) : null;
      } catch { det = null; }
      const detLoan = String(det?.loanId || '').trim().toUpperCase();
      if (isReloanAccount && detLoan && detLoan === laId.toUpperCase()) {
        matchedLog = { ...lg, det };
        break;
      }
      if (!isReloanAccount && (!detLoan || detLoan === lnAccNo.toUpperCase() || detLoan === leadNum.toUpperCase())) {
        matchedLog = { ...lg, det };
        break;
      }
    }

    const laPaid = Number(r.la_total_paid || 0);
    const settlementAmount = txnPaid > 0 ? txnPaid : laPaid;
    const cycleLogDiscount = Number(matchedLog?.det?.waiverAmount || 0) + Number(matchedLog?.det?.discountAmount || 0);
    const waiverDiscountAmount = Math.round(
      (txnPaid > 0
        ? Math.max(txnWaiver + txnDiscount, cycleLogDiscount)
        : Math.max(
            Number(r.la_waiver || 0) + Number(r.la_discount || 0),
            Number(r.ln_waiver || 0) + Number(r.ln_discount || 0),
            cycleLogDiscount
          )
      ) * 100
    ) / 100;

    const firstPosNum = (...vals) => {
      for (const v of vals) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) return n;
      }
      return 0;
    };

    // Sanction, Applied Loan Amount, PF, GST, Net Disbursed reconciliation
    const lnPrincipal = Number(r.ln_principal || 0);
    const camLoanAmt = Number(r.cam_loan_amount || 0);
    const camMismatchCycle0 = !isReloanAccount && lnPrincipal > 0 && camLoanAmt > 0 && lnPrincipal !== camLoanAmt;

    let sanctionedAmount = 0;
    if (isReloanAccount && matchedReloan) {
      sanctionedAmount = firstPosNum(matchedReloan.approved_amount, r.cam_loan_approved, r.cam_loan_amount, r.lead_approved, r.loan_amount);
    } else if (camMismatchCycle0) {
      sanctionedAmount = lnPrincipal;
    } else {
      sanctionedAmount = firstPosNum(r.cam_loan_approved, r.lead_approved, r.cam_loan_recommended, lnPrincipal, camLoanAmt, r.loan_amount);
    }

    const appliedLoanAmount = isReloanAccount && matchedReloan
      ? firstPosNum(matchedReloan.requested_amount, r.lead_requested, r.user_loan_amount, sanctionedAmount)
      : firstPosNum(r.lead_requested, r.user_loan_amount, sanctionedAmount);

    let processingFee = 0;
    let taxGst = 0;
    const lnFees = Number(r.ln_fees || 0);
    const camPf = firstPosNum(r.cam_pf, r.cam_admin_fee);
    const camGst = Number(r.cam_gst || 0);

    if (isReloanAccount && camLoanAmt !== sanctionedAmount) {
      const relNet = Number(r.la_bank_disbursed || 0);
      const totalDiff = relNet > 0 && sanctionedAmount > relNet ? Math.round((sanctionedAmount - relNet) * 100) / 100 : 0;
      if (totalDiff > 0) {
        processingFee = Math.round((totalDiff / 1.18) * 100) / 100;
        taxGst = Math.round((totalDiff - processingFee) * 100) / 100;
      }
    } else if (!camMismatchCycle0 && (camPf > 0 || camGst > 0)) {
      processingFee = camPf;
      taxGst = camGst;
      if (taxGst === 0 && lnFees > processingFee) {
        taxGst = Math.round((lnFees - processingFee) * 100) / 100;
      } else if (taxGst === 0 && Number(r.cam_total_charges || 0) > processingFee) {
        taxGst = Math.round((Number(r.cam_total_charges) - processingFee) * 100) / 100;
      }
    } else if (lnFees > 0) {
      const div118 = lnFees / 1.18;
      if (Math.abs(div118 - Math.round(div118)) < 0.05 || (sanctionedAmount > 0 && (lnFees / sanctionedAmount) > 0.105)) {
        processingFee = Math.round(div118 * 100) / 100;
        taxGst = Math.round((lnFees - processingFee) * 100) / 100;
      } else {
        processingFee = lnFees;
        taxGst = 0;
      }
    } else if (Number(r.lead_pf || 0) > 0) {
      processingFee = Number(r.lead_pf);
      taxGst = 0;
    }

    const totalFeeAndTax = Math.round((processingFee + taxGst) * 100) / 100;

    let netDisbursed = 0;
    if (isReloanAccount) {
      netDisbursed = firstPosNum(
        r.la_bank_disbursed,
        camLoanAmt === sanctionedAmount ? r.cam_net_disbursed : 0,
        camLoanAmt === sanctionedAmount ? r.cam_net_disbursal : 0,
        Math.max(0, sanctionedAmount - totalFeeAndTax)
      );
    } else if (camMismatchCycle0) {
      netDisbursed = firstPosNum(r.la_bank_disbursed, Math.max(0, sanctionedAmount - totalFeeAndTax));
    } else {
      netDisbursed = firstPosNum(
        r.cam_net_disbursed,
        r.cam_net_disbursal,
        r.lead_disbursed,
        r.disb_tbl_amount,
        r.la_bank_disbursed,
        Math.max(0, sanctionedAmount - totalFeeAndTax)
      );
    }

    // Status resolution (SETTLED, PRECLOSED, OVERDUE, CLOSED, WRITTEN_OFF, CANCELLED, PENDING, PARTIAL PAID, ACTIVE, DISBURSED)
    const lnStatus = isReloanAccount ? String(matchedReloan?.status || '').trim().toUpperCase() : String(r.ln_status || '').trim().toUpperCase();
    const laStatus = String(r.la_status || '').trim().toUpperCase();
    const lStatus = isReloanAccount ? String(matchedReloan?.status || '').trim().toUpperCase() : String(r.lead_status || '').trim().toUpperCase();
    const lStage = isReloanAccount ? String(matchedReloan?.current_stage || '').trim().toUpperCase() : String(r.lead_stage || '').trim().toUpperCase();
    const settType = String(r.la_settlement_type || '').trim().toUpperCase();
    const logAction = String(matchedLog?.action || '').trim().toUpperCase();
    const logClosureTiming = String(matchedLog?.det?.closureTiming || '').trim().toUpperCase();

    const isWrittenOff = [lnStatus, laStatus, lStatus].some(s => s === 'WRITTEN_OFF' || s === 'WRITE_OFF');
    const isCancelled = [lnStatus, laStatus, lStatus].some(s => s === 'CANCELLED');
    const isPreclosed =
      [lnStatus, laStatus, lStatus, lStage].some(s => ['PRECLOSED', 'PRE_CLOSED', 'PRE-CLOSED', 'FORECLOSED'].includes(s)) ||
      settType === 'EARLY_REPAYMENT' ||
      latestPayType === 'PRECLOSED' ||
      logAction === 'MANUAL_LOAN_PRECLOSED' ||
      logClosureTiming === 'PRECLOSED';
    const isClosedOrPaid =
      [lnStatus, laStatus, lStatus].some(s => ['CLOSED', 'COMPLETED', 'PAID'].includes(s)) ||
      settType === 'FULL_CLOSURE' ||
      latestPayType === 'FULL_CLOSURE' ||
      logAction === 'MANUAL_LOAN_CLOSED';
    const isSettled =
      [lnStatus, laStatus, lStatus, lStage].some(s => s === 'SETTLED') ||
      settType.includes('SETTLEMENT') ||
      ((isClosedOrPaid || isPreclosed) && waiverDiscountAmount > 0 && !isPreclosed);
    const isPendingDisbursal =
      lnStatus === 'PENDING' &&
      !r.ln_disbursement_date &&
      !r.disb_tbl_at &&
      !isReloanAccount &&
      !['DISBURSED', 'ACTIVE'].includes(lStatus) &&
      !['DISBURSED', 'ACTIVE'].includes(laStatus);

    const dueIstMs = toIstDayMs(r.repayment_date);
    const isTerminal = isWrittenOff || isCancelled || isPreclosed || isSettled || isClosedOrPaid;
    const dpd = (!isTerminal && !isPendingDisbursal && dueIstMs !== null && todayIstMs !== null && todayIstMs > dueIstMs)
      ? Math.floor((todayIstMs - dueIstMs) / 86400000)
      : 0;

    let repayAmt = Number(r.loan_repay_amount || 0) || sanctionedAmount;
    if (isReloanAccount) {
      if (camLoanAmt === sanctionedAmount && Number(r.cam_repay || 0) > 0) {
        repayAmt = Number(r.cam_repay);
      } else if (matchedReloan?.tenure_days > 0) {
        const rRate = parseFloat(matchedReloan.interest_rate) || 1;
        repayAmt = sanctionedAmount + Math.round(sanctionedAmount * (rRate / 100) * Number(matchedReloan.tenure_days));
      }
    }
    const remainingBeforePenal = (isTerminal || isPendingDisbursal) ? 0 : Math.max(0, repayAmt - settlementAmount - waiverDiscountAmount);
    const penalRatePercent = parseFloat(r.cam_panel_roi || r.cam_penal_roi || matchedReloan?.overdue_interest_rate) || 2;
    const penalCharges = (!isTerminal && !isPendingDisbursal && dpd > 0 && remainingBeforePenal > 0)
      ? Math.round(remainingBeforePenal * (penalRatePercent / 100) * dpd * 100) / 100
      : 0;
    const totalOutstanding = (isTerminal || isPendingDisbursal)
      ? 0
      : Math.round((remainingBeforePenal + penalCharges) * 100) / 100;

    let finalStatus = 'DISBURSED';
    if (isWrittenOff) finalStatus = 'WRITTEN_OFF';
    else if (isCancelled) finalStatus = 'CANCELLED';
    else if (isPreclosed) finalStatus = 'PRECLOSED';
    else if (isSettled) finalStatus = 'SETTLED';
    else if (isClosedOrPaid) finalStatus = 'CLOSED';
    else if (isPendingDisbursal) finalStatus = 'PENDING';
    else if (
      [lnStatus, laStatus, lStatus].some(s => s === 'OVERDUE' || s === 'DEFAULT') ||
      (dpd > 0 && totalOutstanding > 0)
    ) finalStatus = 'OVERDUE';
    else if (settlementAmount > 0 && totalOutstanding > 0) finalStatus = 'PARTIAL PAID';
    else if ([lnStatus, laStatus, lStatus].some(s => s === 'ACTIVE') || (isReloanAccount && matchedReloan?.status === 'DISBURSED')) finalStatus = 'ACTIVE';
    else if ([lnStatus, laStatus, lStatus].some(s => s === 'DISBURSED')) finalStatus = 'DISBURSED';

    const effectiveRoi = finalStatus === 'OVERDUE'
      ? String(penalRatePercent)
      : (r.roi || '');
    const effectiveRepayAmt = (finalStatus === 'OVERDUE' && penalCharges > 0)
      ? Math.round((repayAmt + penalCharges) * 100) / 100
      : repayAmt;

    const settlementDate = isTerminal
      ? (r.la_settled_at || r.la_closed_at || latestPayDate || matchedLog?.created_at || null)
      : (settlementAmount > 0 ? latestPayDate : null);

    const settlementRemarks =
      String(r.la_closing_remarks || '').trim() ||
      latestRemark ||
      String(matchedLog?.remarks || '').trim() ||
      (isPreclosed ? 'Preclosed' : isSettled ? 'Settled' : isClosedOrPaid ? 'Closed' : '');

    metricsMap.set(idx, {
      loanNoDisplay: isReloanAccount ? laId : (r.loan_no || ''),
      loanAmount: appliedLoanAmount,
      sanctionedAmount,
      processingFee,
      taxGst,
      totalFeeAndTax,
      netDisbursed,
      roiDisplay: effectiveRoi,
      repayAmt: effectiveRepayAmt,
      finalStatus,
      settlementAmount,
      waiverDiscountAmount,
      penalCharges,
      totalOutstanding,
      dpd,
      settlementDate,
      settlementRemarks
    });
  }

  return metricsMap;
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

  async getReportData(reportId, { startDate, endDate, search = '', limit = 50000 } = {}) {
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

    // Shared helper for Disbursed Loans Register (used by DISBURSEMENT_REPORT & COLLECTION)
    const fetchDisbursedRegisterRows = async (dateMode = 'collection') => {
      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          l.user_id AS raw_user_id,
          l.lead_number AS lead_number,
          l.status AS lead_status,
          l.current_stage AS lead_stage,
          COALESCE(l.requested_amount, 0) AS lead_requested,
          COALESCE(u.loan_amount, 0) AS user_loan_amount,
          COALESCE(l.approved_amount, 0) AS lead_approved,
          COALESCE(l.disbursed_amount, 0) AS lead_disbursed,
          COALESCE(l.processing_fee, 0) AS lead_pf,
          ln.id AS loan_pk,
          ln.disbursement_date AS ln_disbursement_date,
          COALESCE(ln.principal_amount, 0) AS ln_principal,
          COALESCE(ln.fees_amount, 0) AS ln_fees,
          COALESCE(ln.status, '') AS ln_status,
          COALESCE(ln.waiver_amount, 0) AS ln_waiver,
          COALESCE(ln.discount_amount, 0) AS ln_discount,
          COALESCE(cam.loan_approved, 0) AS cam_loan_approved,
          COALESCE(cam.loan_recommended, 0) AS cam_loan_recommended,
          COALESCE(cam.loan_amount, 0) AS cam_loan_amount,
          COALESCE(cam.admin_fee, 0) AS cam_admin_fee,
          COALESCE(cam.processing_fee, 0) AS cam_pf,
          COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,
          COALESCE(cam.total_charges, 0) AS cam_total_charges,
          COALESCE(cam.net_disbursed_amount, 0) AS cam_net_disbursed,
          COALESCE(cam.net_disbursal, 0) AS cam_net_disbursal,
          COALESCE(cam.total_amount_payable, 0) AS cam_repay,
          COALESCE(cam.panel_roi, '') AS cam_panel_roi,
          COALESCE(cam.penal_roi, '') AS cam_penal_roi,
          COALESCE(d.amount, 0) AS disb_tbl_amount,
          d.disbursed_at AS disb_tbl_at,
          COALESCE(la.id, '') AS la_id,
          COALESCE(la.loan_account_number, '') AS la_account_no,
          COALESCE(la.status, '') AS la_status,
          COALESCE(la.settlement_type, '') AS la_settlement_type,
          COALESCE(la.total_paid, 0) AS la_total_paid,
          COALESCE(la.waiver_amount, 0) AS la_waiver,
          COALESCE(la.discount_amount, 0) AS la_discount,
          COALESCE(la.bank_disbursed_amount, 0) AS la_bank_disbursed,
          la.closed_at AS la_closed_at,
          la.settled_at AS la_settled_at,
          COALESCE(la.closing_remarks, '') AS la_closing_remarks,
          COALESCE(u.reference1_name, '') AS reference1_name,
          COALESCE(u.reference1_phone, '') AS reference1_phone,
          COALESCE(u.reference2_name, '') AS reference2_name,
          COALESCE(u.reference2_phone, '') AS reference2_phone,
          COALESCE(u.reference3_name, '') AS reference3_name,
          COALESCE(u.reference3_phone, '') AS reference3_phone,
          COALESCE(u.reference3_relation, '') AS reference3_relation,
          COALESCE(u.reference4_name, '') AS reference4_name,
          COALESCE(u.reference4_phone, '') AS reference4_phone,
          COALESCE(u.reference4_relation, '') AS reference4_relation,
          COALESCE(u.reference5_name, '') AS reference5_name,
          COALESCE(u.reference5_phone, '') AS reference5_phone,
          COALESCE(u.reference5_relation, '') AS reference5_relation,
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), u.state, u.city, '') AS branch_name,
          COALESCE(NULLIF(TRIM(u.state), ''), NULLIF(TRIM(l.work_state), ''), NULLIF(TRIM(b.state), ''), '') AS state_name,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          COALESCE(u.gender, '') AS gender,
          CAST(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(cam.admin_fee, 0), NULLIF(cam.processing_fee, 0), NULLIF(ln.fees_amount, 0), NULLIF(l.processing_fee, 0), 0) AS DECIMAL(15,2)) AS admin_fee,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(la.tenure, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.disbursement_date, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS repayment_date,
          COALESCE(u.current_address, u.city, '') AS permanent_address,
          COALESCE(u.employer_name, '') AS company_name,
          COALESCE(u.work_address, u.current_address, u.city, '') AS office_address,
          COALESCE(u.pincode, '') AS pincode,
          UPPER(COALESCE(u.residence_type, '')) AS residence_type,
          'Online' AS mode_of_payment,
          '' AS company_bank_account_number,
          COALESCE(u.date_of_birth, '') AS dob,
          COALESCE(NULLIF(cam.cibil_score, 0), NULLIF(l.cibil_score, 0), NULLIF(l.crif_score, 0), NULLIF(crd.score, 0), NULLIF(crd.cibil_score, 0), '') AS cibil_score,
          COALESCE(cba.account_number, u.account_number, '') AS customer_bank_account_number,
          COALESCE(cba.bank_name, u.bank_name, '') AS customer_bank_name,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS customer_bank_ifsc,
          COALESCE(la.bank_utr, '') AS refrence_no_of_disbursement,
          UPPER(COALESCE(ln.status, l.status, la.status, 'DISBURSED')) AS disbursement_status,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
            ELSE 'NEW'
          END AS repeat_type,
          l.created_at AS lead_initiated_date,
          l.created_at AS lead_initiated_datetime,
          UPPER(COALESCE(cam.risk_profile, '')) AS risk_profile,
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
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.disbursement_date, l.created_at) AS final_disbursed_date,
          COALESCE(l.campaign, l.source_reference, '') AS utm_source,
          DATE_FORMAT(COALESCE(cam.next_pay_date, u.salary_date, l.created_at), '%d-%m-%Y') AS salary_date,
          CAST(COALESCE(NULLIF(u.monthly_income, 0), NULLIF(cam.appraised_salary, 0), NULLIF(l.monthly_income, 0), 0) AS DECIMAL(15,2)) AS salary_amount,
          COALESCE(l.source, '') AS lead_source,
          UPPER(COALESCE(u.designation, '')) AS emp_designation,
          '' AS emp_department,
          UPPER(COALESCE(u.company_type, u.industry, '')) AS emp_sector,
          '' AS emp_website,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.reference1_phone, '') AS alternate_mobile,
          COALESCE(l.email, u.email, '') AS email,
          COALESCE(u.official_email, '') AS alternate_email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
        LEFT JOIN credit_report_details crd ON (crd.lead_id = l.id OR (crd.user_id = l.user_id AND l.user_id IS NOT NULL))
        LEFT JOIN customer_bank_accounts cba ON (cba.user_id = l.user_id OR cba.lead_id = l.id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (
          d.disbursed_at IS NOT NULL
          OR (la.id IS NOT NULL AND (la.status NOT IN ('APPROVED', 'CANCELLED', 'REJECTED') OR COALESCE(la.bank_disbursed_amount, 0) > 0 OR COALESCE(la.total_paid, 0) > 0))
          OR l.status IN ('DISBURSED', 'ACTIVE', 'COLLECTION', 'DEFAULT', 'OVERDUE', 'PRECLOSED', 'CLOSED', 'SETTLED')
          OR (ln.id IS NOT NULL AND ln.status NOT IN ('PENDING', 'CANCELLED') AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'))
        )
        AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL AND COALESCE(la.bank_disbursed_amount, 0) = 0 AND COALESCE(la.total_paid, 0) = 0)
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateFilter = normStart && normEnd && startDate !== 'all';

      if (hasDateFilter) {
        if (dateMode === 'disbursal') {
          sql += ` AND DATE(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.disbursement_date, l.created_at)) BETWEEN ? AND ?`;
          params.push(normStart, normEnd);
        } else {
          sql += ` AND (
            DATE(COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date)) BETWEEN ? AND ?
            OR DATE(COALESCE(ln.maturity_date, cam.repay_date, la.due_date)) BETWEEN ? AND ?
          )`;
          params.push(normStart, normEnd, normStart, normEnd);
        }
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;
      return safeQuery(sql, params);
    };

    // 0. FLAGSHIP: A-Z LEAD PROGRESSION & BRANCH DISBURSAL FUNNEL
    if (reportId === 'LEAD_PROGRESSION_BRANCH_FUNNEL') {
      headers = [
        'Lead ID',
        'Loan Account No',
        'Customer Name',
        'Mobile Number',
        'PAN Number',
        'Branch Name',
        'Branch Code',
        'Branch Manager',
        'Team Leader (TL)',
        'Assigned Desk / Current Location',
        'Work Done So Far',
        'Work Completion %',
        'Branch Disbursed %',
        'Branch Sanction %',
        'Branch In-Process %',
        'Branch Rejection %',
        'Branch Total Leads',
        'Current Stage',
        'Lead Status',
        'Rejection Mode',
        'Rejected By',
        'Rejection Panel',
        'Rejection Remarks',
        'Requested Amount (₹)',
        'Sanctioned Amount (₹)',
        'Disbursed Amount (₹)',
        'Monthly Income (₹)',
        'CIBIL / CRIF Score',
        'Tenure (Days)',
        'ROI (% Daily)',
        'Processing Fee (₹)',
        'Repayment Amount (₹)',
        'Repayment Date',
        'Telecaller Name',
        'Credit Underwriter',
        'Sanction Officer',
        'Accounts Officer',
        'Lead Created Date',
        'Last Action Date',
        'City',
        'State'
      ];

      let sql = `
        SELECT 
          l.id AS lead_id,
          l.lead_number,
          COALESCE(ln.loan_account_number, l.loan_id, '') AS loan_no,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
          COALESCE(u.mobile_number, l.mobile, '') AS mobile,
          UPPER(COALESCE(u.pan_number, l.pan_number, '')) AS pan_number,
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), 'Unallocated') AS branch_name,
          COALESCE(b.code, '') AS branch_code,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl LEFT JOIN panel_users pu_p2 ON pl.panel_user_id = pu_p2.id WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' AND (pu_p2.id IS NULL OR UPPER(pu_p2.role) IN ${TC_ROLE_SQL}) ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            NULLIF(l.credit_manager_id, ''),
            NULLIF(l.reviewed_by, ''),
            NULLIF(cam.cam_owner, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS sanction_officer,
          COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name IN ('ACCOUNTANT', 'ACCOUNTS') OR pl.action LIKE '%DISBURS%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS accounts_officer,
          l.current_stage,
          l.status,
          l.rejection_reason,
          l.rejected_by,
          l.rejected_at,
          l.notes,
          rej_log.panel_name AS rej_panel,
          rej_log.user_name AS rej_user,
          rej_log.remarks AS rej_remarks,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_applied,
          CAST(COALESCE(NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) AS loan_approved,
          CAST(COALESCE(NULLIF(ln.principal_amount, 0), NULLIF(l.disbursed_amount, 0), 0) AS DECIMAL(15,2)) AS loan_disbursed,
          CAST(COALESCE(NULLIF(u.monthly_income, 0), NULLIF(l.monthly_income, 0), cam.avg_median_salary, cam.appraised_salary, 0) AS DECIMAL(15,2)) AS monthly_income,
          COALESCE(NULLIF(l.cibil_score, 0), NULLIF(l.crif_score, 0), NULLIF(crd.score, 0), NULLIF(crd.cibil_score, 0), NULLIF(cam.cibil_score, 0), '') AS cibil,
          COALESCE(NULLIF(cam.tenure_days, 0), NULLIF(ln.tenure_days, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS interest,
          CAST(COALESCE(NULLIF(cam.admin_fee, 0), NULLIF(cam.processing_fee, 0), NULLIF(ln.fees_amount, 0), NULLIF(l.processing_fee, 0), 0) AS DECIMAL(15,2)) AS processing_fee,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS repayment_amount,
          COALESCE(ln.maturity_date, cam.repay_date, l.repayment_date) AS repayment_date,
          COALESCE(NULLIF(u.city, ''), NULLIF(l.work_city, ''), b.city, '') AS city,
          COALESCE(NULLIF(u.state, ''), NULLIF(l.work_state, ''), b.state, '') AS state,
          l.created_at,
          l.updated_at,
          bstats.b_total,
          bstats.b_disbursed,
          bstats.b_sanction,
          bstats.b_in_process,
          bstats.b_rejected
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
        ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
        LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_loan_id FROM loans GROUP BY lead_id
        ) ln_max ON (ln_max.lead_id = l.id OR ln_max.lead_id = l.lead_number)
        LEFT JOIN loans ln ON ln.id = ln_max.max_loan_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_crd_id FROM credit_report_details GROUP BY lead_id
        ) crd_max ON crd_max.lead_id = l.id
        LEFT JOIN credit_report_details crd ON crd.id = crd_max.max_crd_id
        LEFT JOIN (
          SELECT 
            b_sub.id as b_id,
            COUNT(l_sub.id) as b_total,
            SUM(CASE WHEN l_sub.status IN ('DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED') OR l_sub.disbursement_date IS NOT NULL OR l_sub.disbursed_amount > 0 THEN 1 ELSE 0 END) as b_disbursed,
            SUM(CASE WHEN l_sub.status IN ('SANCTIONED', 'SANCTION', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_ACCEPTED', 'DISBURSED', 'ACTIVE') OR l_sub.approved_amount > 0 THEN 1 ELSE 0 END) as b_sanction,
            SUM(CASE WHEN l_sub.status LIKE '%REJECT%' OR l_sub.rejected_at IS NOT NULL THEN 1 ELSE 0 END) as b_rejected,
            SUM(CASE WHEN l_sub.status NOT IN ('DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED') AND (l_sub.disbursement_date IS NULL AND (l_sub.disbursed_amount IS NULL OR l_sub.disbursed_amount = 0)) AND l_sub.status NOT LIKE '%REJECT%' AND l_sub.rejected_at IS NULL THEN 1 ELSE 0 END) as b_in_process
          FROM branches b_sub
          LEFT JOIN leads l_sub ON l_sub.branch_id = b_sub.id
          GROUP BY b_sub.id
        ) bstats ON bstats.b_id = b.id
        LEFT JOIN (
          SELECT pl.lead_id, pl.panel_name, pl.user_name, pl.remarks
          FROM panel_logs pl
          INNER JOIN (
            SELECT lead_id, MAX(id) AS max_id 
            FROM panel_logs 
            WHERE action LIKE '%REJECT%' OR new_status LIKE '%REJECT%' OR remarks LIKE '%reject%'
            GROUP BY lead_id
          ) max_pl ON pl.id = max_pl.max_id
        ) rej_log ON rej_log.lead_id = l.id
        WHERE 1=1
      `;

      const params = [];
      if (hasDateRange) {
        sql += ` AND l.created_at BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      if (search && search.trim() !== '') {
        const s = `%${search.trim()}%`;
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR l.name LIKE ? OR u.name LIKE ? OR l.mobile LIKE ? OR u.mobile_number LIKE ? OR l.pan_number LIKE ? OR u.pan_number LIKE ? OR b.name LIKE ?)`;
        params.push(s, s, s, s, s, s, s, s, s);
      }

      sql += ` GROUP BY l.id ORDER BY l.id DESC LIMIT ${parseInt(limit, 10)}`;
      const dbRows = await safeQuery(sql, params);

      rows = dbRows.map(r => {
        let locationDesk = 'Sourcing Queue (Fresh Lead)';
        let workDone = 'Application Submitted';
        let workPct = '10%';
        const statusUpper = (r.status || '').toUpperCase();
        const stageUpper = (r.current_stage || '').toUpperCase();

        const isDisbursed = ['DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED'].includes(statusUpper) || Number(r.loan_disbursed) > 0;
        const isAccounts = ['ACCOUNTS', 'DISBURSAL'].includes(stageUpper) || ['SENT_TO_ACCOUNTS', 'DISBURSAL_PENDING', 'BANK_DISBURSAL'].includes(statusUpper);
        const isAgreement = ['SANCTION_ACCEPTED', 'AGREEMENT_ACCEPTED', 'ENACH_ACTIVE', 'ENACH_PENDING'].includes(statusUpper) || stageUpper === 'ENACH';
        const isSanction = ['SANCTIONED', 'SANCTION_APPROVED', 'SANCTION'].includes(statusUpper) || stageUpper === 'SANCTION' || (Number(r.loan_approved) > 0 && r.sanction_officer);
        const isCredit = stageUpper === 'CREDIT' || statusUpper === 'SENT_TO_CREDIT' || Number(r.loan_approved) > 0 || !!r.credit_manager;
        const isKyc = !!r.cibil || ['VERIFICATION', 'FCU'].includes(stageUpper);
        const isTelecaller = stageUpper === 'TELECALLER' || !!r.telecaller_name || ['TELECALLER_PENDING', 'CALL_SCHEDULED', 'IN_PROGRESS'].includes(statusUpper);
        const isRejected = statusUpper.includes('REJECT') || !!r.rejection_reason || !!r.rejected_at;

        let rejectionMode = '—';
        let rejectedByName = '—';
        let rejectionPanel = '—';
        let rejectionRemarks = '—';

        if (isRejected) {
          const rawBy = (r.rejected_by || r.rej_user || '').trim();
          const rawByLower = rawBy.toLowerCase();
          const isAutoSystem = !rawBy || 
                               rawByLower.includes('system') || 
                               rawByLower.includes('bre') || 
                               rawByLower.includes('engine') || 
                               rawByLower.includes('auto') || 
                               rawByLower.includes('rule');

          rejectionMode = isAutoSystem ? 'Auto System Rejected' : 'Staff Rejected';
          rejectedByName = isAutoSystem ? (rawBy || 'System (BRE Policy Engine)') : rawBy;

          if (isAutoSystem) {
            rejectionPanel = 'System / Policy Engine';
          } else {
            const pUpper = (r.rej_panel || '').toUpperCase();
            if (pUpper.includes('CREDIT')) rejectionPanel = 'Credit Desk (Underwriting)';
            else if (pUpper.includes('TELECALLER') || pUpper.includes('SCREEN')) rejectionPanel = 'Telecaller / Screener Desk';
            else if (pUpper.includes('SANCTION')) rejectionPanel = 'Sanction Desk';
            else if (pUpper.includes('FCU') || pUpper.includes('VERIF')) rejectionPanel = 'Credit Desk (Underwriting)';
            else if (pUpper.includes('ADMIN')) rejectionPanel = 'Apex Admin / Management';
            else if (pUpper.includes('OPERAT') || pUpper.includes('ACCOUNT')) rejectionPanel = 'Accounts & Disbursal Desk';
            else if (stageUpper.includes('CREDIT')) rejectionPanel = 'Credit Desk (Underwriting)';
            else if (stageUpper.includes('TELECALLER')) rejectionPanel = 'Telecaller / Screener Desk';
            else if (stageUpper.includes('SANCTION')) rejectionPanel = 'Sanction Desk';
            else rejectionPanel = r.rej_panel ? `${r.rej_panel} Desk` : `${r.current_stage || 'Operations'} Desk`;
          }

          rejectionRemarks = r.rejection_reason || r.rej_remarks || r.notes || '—';
        }

        if (isRejected) {
          locationDesk = 'Rejected Archive';
          workDone = r.rejection_reason ? `Rejected (${r.rejection_reason})` : `Rejected at ${stageUpper || 'Screening'}`;
          workPct = 'Rejected';
        } else if (isDisbursed) {
          locationDesk = 'Disbursed & Live Portfolio';
          workDone = 'Sourced → Telecaller Screened → KYC/CIBIL Verified → CAM Appraised → Sanction Approved → Agreement/eNACH Signed → Disbursed';
          workPct = '100%';
        } else if (isAccounts) {
          locationDesk = 'Accounts Desk (Disbursal Queue)';
          workDone = 'Sourced → Telecaller Screened → KYC/CIBIL Verified → CAM Appraised → Sanction Approved → Agreement/eNACH Signed';
          workPct = '90%';
        } else if (isAgreement) {
          locationDesk = 'Customer Agreement & eNACH Desk';
          workDone = 'Sourced → Telecaller Screened → KYC/CIBIL Verified → CAM Appraised → Sanction Approved';
          workPct = '80%';
        } else if (isSanction) {
          locationDesk = 'Sanction Desk (Letter Issued)';
          workDone = 'Sourced → Telecaller Screened → KYC/CIBIL Verified → CAM Appraised → Sanction Approved';
          workPct = '70%';
        } else if (isCredit) {
          locationDesk = 'Credit Underwriting Desk (CAM)';
          workDone = 'Sourced → Telecaller Screened → KYC/CIBIL Verified → Underwriting In-Process';
          workPct = '55%';
        } else if (isKyc) {
          locationDesk = 'Verification & Bureau Desk';
          workDone = 'Sourced → Telecaller Contacted → KYC/CIBIL Pulled';
          workPct = '40%';
        } else if (isTelecaller) {
          locationDesk = 'Telecalling & Screener Desk';
          workDone = 'Sourced → Assigned to Telecaller → Screening In-Process';
          workPct = '25%';
        }

        const bTotal = Number(r.b_total) || 0;
        const bDisbursedPct = bTotal > 0 ? ((Number(r.b_disbursed) / bTotal) * 100).toFixed(1) + '%' : '0.0%';
        const bSanctionPct = bTotal > 0 ? ((Number(r.b_sanction) / bTotal) * 100).toFixed(1) + '%' : '0.0%';
        const bInProcessPct = bTotal > 0 ? ((Number(r.b_in_process) / bTotal) * 100).toFixed(1) + '%' : '0.0%';
        const bRejectedPct = bTotal > 0 ? ((Number(r.b_rejected) / bTotal) * 100).toFixed(1) + '%' : '0.0%';

        const amt = Number(r.loan_disbursed) || Number(r.loan_approved) || Number(r.loan_applied) || 0;
        totalAmount += amt;

        return [
          r.lead_number || `LEAD-${r.lead_id}`,
          r.loan_no || '-',
          r.customer_name || '',
          r.mobile || '',
          r.pan_number || '',
          r.branch_name || 'Unallocated',
          r.branch_code || '-',
          r.branch_manager || '-',
          r.team_leader || '-',
          locationDesk,
          workDone,
          workPct,
          bDisbursedPct,
          bSanctionPct,
          bInProcessPct,
          bRejectedPct,
          bTotal,
          r.current_stage || '-',
          r.status || '-',
          rejectionMode,
          rejectedByName,
          rejectionPanel,
          rejectionRemarks,
          Number(r.loan_applied) || 0,
          Number(r.loan_approved) || 0,
          Number(r.loan_disbursed) || 0,
          Number(r.monthly_income) || 0,
          r.cibil || '-',
          r.tenure || '-',
          r.interest || '-',
          Number(r.processing_fee) || 0,
          Number(r.repayment_amount) || 0,
          r.repayment_date ? new Date(r.repayment_date).toISOString().slice(0, 10) : '-',
          r.telecaller_name || '-',
          r.credit_manager || '-',
          r.sanction_officer || '-',
          r.accounts_officer || '-',
          r.created_at ? new Date(r.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-',
          r.updated_at ? new Date(r.updated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-',
          r.city || '-',
          r.state || '-'
        ];
      });
    }

    // 1. DUPLICATE LEADS REGISTER
    else if (reportId === 'LEAD_DUPLICATE') {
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
          COALESCE(l.name, u.name, '') AS applicant_name,
          u.mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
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
          COALESCE(u.name, '') AS borrower_name,
          COALESCE(u.mobile_number, '') AS borrower_mobile,
          COALESCE(u.email, '') AS borrower_email,
          COALESCE(u.pan_number, '') AS borrower_pan,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.current_address, '') AS address,
          COALESCE(u.reference1_name, 'Primary Reference') AS ref1_name,
          COALESCE(u.reference1_relation, 'Family') AS ref1_relation,
          COALESCE(u.reference1_phone, '') AS ref1_phone,
          COALESCE(u.reference2_name, 'Secondary Reference') AS ref2_name,
          COALESCE(u.reference2_relation, 'Colleague') AS ref2_relation,
          COALESCE(u.reference2_phone, '') AS ref2_phone,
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
          COALESCE(u.name, '') AS customer_name,
          COALESCE(u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, '') AS email,
          COALESCE(u.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(crd.crif_score, '') AS crif_score,
          COALESCE(crd.experian_score, '') AS experian_score,
          COALESCE(crd.cibil_score, '') AS ai_cibil_score,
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
          COALESCE(al.lead_id, CONCAT('USER-', al.user_id), '') AS lead_id,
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
          COALESCE(u.name, '') AS customer_name,
          COALESCE(u.mobile_number, l.mobile, '') AS customer_phone,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(cba.bank_name, '') AS bank_name,
          COALESCE(cba.account_number, '') AS bank_account_number,
          COALESCE(cba.ifsc_code, '') AS bank_ifsc,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS mandate_amount,
          CAST(COALESCE(cba.enach_max_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS max_amount,
          COALESCE(cba.enach_urn, cba.enach_mandate_id, '') AS urn,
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.current_address, 'Address on file') AS address,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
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

    // 7A. TELECALLER FOLLOW-UP COMPLETE REPORT (With Branch, TL, RM & Full Lead Details)
    else if (reportId === 'TELECALLER_FOLLOWUP_REPORT') {
      const parseLatestRemarkText = (raw) => {
        let cleaned = String(raw ?? '').replace(/\s+/g, ' ').trim();
        if (!cleaned) return '';
        if (cleaned.startsWith('[')) {
          try {
            const parsed = JSON.parse(cleaned);
            if (Array.isArray(parsed)) {
              const items = parsed
                .map(item => String(item ?? '').replace(/\s+/g, ' ').trim())
                .filter(Boolean);
              if (items.length > 0) cleaned = items[items.length - 1];
            }
          } catch { /* treat as plain text */ }
        }
        // Extract only the single latest remark/note when multiple rejection reasons are concatenated
        const noteMatch = cleaned.match(/(?:^|[;:\s])Note\s*:\s*(.+)$/i);
        if (noteMatch && noteMatch[1].trim()) {
          return noteMatch[1].trim();
        }
        const remarksMatch = cleaned.match(/(?:^|[-\s])Remarks\s*:\s*(.+)$/i);
        if (remarksMatch && remarksMatch[1].trim()) {
          return remarksMatch[1].trim();
        }
        const bracketCoolOffMatch = cleaned.match(/^\[(?:45-Days|Permanent)[^\]]*\]\s*(.+)$/i);
        if (bracketCoolOffMatch && bracketCoolOffMatch[1].trim()) {
          return bracketCoolOffMatch[1].trim();
        }
        const creditAppRejMatch = cleaned.match(/^\[CREDIT\]\s*Rejected\s+application\s*\([^)]*\)\s*:\s*.+?\s-\s+(.+)$/i);
        if (creditAppRejMatch && creditAppRejMatch[1].trim()) {
          return creditAppRejMatch[1].trim();
        }
        const withoutPrefix = cleaned.replace(/^Reject\s*(?:\([^)]*\))?\s*:\s*/i, '').trim();
        if (withoutPrefix.includes(';')) {
          const parts = withoutPrefix.split(';').map(p => p.trim()).filter(Boolean);
          if (parts.length > 0) return parts[parts.length - 1];
        }
        return withoutPrefix || cleaned;
      };
      const toEpochMs = (val) => {
        if (!val) return 0;
        const ms = new Date(val).getTime();
        return Number.isFinite(ms) ? ms : 0;
      };

      headers = [
        'Follow-Up ID',
        'Follow-Up Date & Time (IST)',
        'Scheduled Follow-Up (IST)',
        'Follow-Up Mode',
        'Follow-Up Status',
        'Total Attempts',
        'Follow-Up Note / Remarks',
        'Last Follow-Up Remark',
        'Next Action',
        'RM / Telecaller Name',
        'RM Employee Code',
        'Team Leader (TL) Name',
        'Branch Name',
        'Branch Code',
        'Branch Manager',
        'Lead ID',
        'Customer ID',
        'Loan Account No',
        'Applicant Name',
        'Mobile Number',
        'Alternate / WhatsApp',
        'Email',
        'PAN Number',
        'City',
        'State',
        'Company / Employer',
        'Monthly Salary (₹)',
        'Requested Amount (₹)',
        'Approved Amount (₹)',
        'CIBIL Score',
        'Lead Stage',
        'Lead Status',
        'Rejection Type (Auto / Manual)',
        'Rejected By',
        'Rejection Remarks / Reason',
        'Last Rejection Remark',
        'Current Custodian / Handler',
        'Lead Notes',
        'Acquisition Source',
        'Campaign',
        'Lead Created Date (IST)'
      ];

      let sql = `
        SELECT
          tfu.row_ref_id,
          tfu.raw_lead_or_user_id AS tfu_ref_id,
          tfu.raw_tc_id AS tfu_tc_id,
          tfu.followed_by,
          tfu.scheduled_on,
          tfu.initiated_on,
          tfu.created_at AS tfu_created_at,
          tfu.mode AS follow_mode,
          tfu.status AS follow_status,
          tfu.note AS follow_note,
          tfu.next_action AS follow_next_action,
          l.id AS lead_db_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id), CONCAT('REF-', tfu.raw_lead_or_user_id)) AS lead_number,
          u.id AS user_db_id,
          COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), 'Customer') AS applicant_name,
          COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), '—') AS mobile_number,
          COALESCE(NULLIF(TRIM(l.alternate_mobile), ''), NULLIF(TRIM(l.whatsapp_number), ''), '—') AS alt_mobile,
          COALESCE(NULLIF(TRIM(u.email), ''), NULLIF(TRIM(l.email), ''), '—') AS email,
          COALESCE(NULLIF(TRIM(u.pan_number), ''), NULLIF(TRIM(l.pan_number), ''), '—') AS pan_number,
          COALESCE(NULLIF(TRIM(u.city), ''), NULLIF(TRIM(l.work_city), ''), '—') AS city,
          COALESCE(NULLIF(TRIM(u.state), ''), NULLIF(TRIM(l.work_state), ''), '—') AS state,
          COALESCE(NULLIF(TRIM(u.employer_name), ''), '—') AS employer_name,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.cibil_score, l.crif_score, l.experian_score, 0) AS cibil_score,
          COALESCE(l.current_stage, 'TELECALLER') AS current_stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          l.rejected_at,
          l.rejection_reason AS raw_lead_rejection_reason,
          l.updated_at AS lead_updated_at,
          COALESCE(
            NULLIF(TRIM(l.rejected_by), ''),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS rejected_by,
          COALESCE(
            NULLIF(TRIM(l.rejection_reason), ''),
            (SELECT pl.remarks FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS rejection_reason,
          COALESCE(l.notes, '') AS lead_notes,
          COALESCE(l.source, 'Direct Web') AS lead_source,
          COALESCE(l.campaign, '—') AS campaign,
          l.created_at AS lead_created_at,
          ln.loan_account_number,
          COALESCE(NULLIF(TRIM(pu_rm.name), ''), NULLIF(TRIM(tfu.followed_by), ''), NULLIF(TRIM(pu_assigned.name), ''), 'Unassigned') AS rm_name,
          COALESCE(NULLIF(TRIM(pu_rm.member_code), ''), NULLIF(TRIM(pu_assigned.member_code), ''), '') AS rm_code,
          COALESCE(tfu.raw_tc_id, l.assigned_to) AS effective_rm_id,
          COALESCE(NULLIF(TRIM(pu_tl_lead.name), ''), NULLIF(TRIM(pu_tl_rm.name), ''), 'Unassigned') AS tl_name,
          COALESCE(NULLIF(TRIM(b_lead.name), ''), NULLIF(TRIM(b_rm.name), ''), NULLIF(TRIM(b_tl.name), ''), 'Unassigned') AS branch_name,
          COALESCE(NULLIF(TRIM(b_lead.code), ''), NULLIF(TRIM(b_rm.code), ''), NULLIF(TRIM(b_tl.code), ''), '—') AS branch_code,
          COALESCE(NULLIF(TRIM(pu_bm.name), ''), '—') AS bm_name,
          COALESCE(
            NULLIF(TRIM(pu_sn.name), ''),
            NULLIF(TRIM(pu_cr.name), ''),
            NULLIF(TRIM(pu_assigned.name), ''),
            NULLIF(TRIM(pu_rm.name), ''),
            NULLIF(TRIM(tfu.followed_by), ''),
            'Unassigned'
          ) AS current_handler,
          (
            (SELECT COUNT(*) FROM telecaller_follow_ups tfu2 WHERE tfu2.user_id = COALESCE(l.id, tfu.raw_lead_or_user_id) OR (l.user_id IS NOT NULL AND tfu2.user_id = l.user_id))
            +
            (SELECT COUNT(*) FROM telecaller_panel_logs tpl2 WHERE tpl2.action = 'FOLLOW_UP' AND tpl2.created_at < COALESCE((SELECT MIN(t_min2.created_at) FROM telecaller_follow_ups t_min2), '9999-12-31') AND tpl2.lead_id = COALESCE(l.id, tfu.raw_lead_or_user_id))
          ) AS lead_followup_count
        FROM (
          SELECT
            CONCAT('TFU-', tfu_raw.id) AS row_ref_id,
            tfu_raw.id AS sort_id,
            tfu_raw.user_id AS raw_lead_or_user_id,
            tfu_raw.telecaller_id AS raw_tc_id,
            tfu_raw.followed_by,
            tfu_raw.scheduled_on,
            tfu_raw.initiated_on,
            tfu_raw.created_at,
            tfu_raw.mode,
            tfu_raw.status,
            tfu_raw.note,
            tfu_raw.next_action
          FROM telecaller_follow_ups tfu_raw
          UNION ALL
          SELECT
            CONCAT('TPL-', tpl.id) AS row_ref_id,
            tpl.id AS sort_id,
            tpl.lead_id AS raw_lead_or_user_id,
            COALESCE(
              tpl.panel_user_id,
              (SELECT pu_n.id FROM panel_users pu_n WHERE LOWER(TRIM(pu_n.name)) = LOWER(TRIM(tpl.user_name)) ORDER BY pu_n.id DESC LIMIT 1)
            ) AS raw_tc_id,
            tpl.user_name AS followed_by,
            NULL AS scheduled_on,
            tpl.created_at AS initiated_on,
            tpl.created_at,
            COALESCE(NULLIF(TRIM(tpl.call_disposition), ''), 'CALL') AS mode,
            COALESCE(NULLIF(TRIM(tpl.new_status), ''), 'LOGGED') AS status,
            tpl.remarks AS note,
            NULL AS next_action
          FROM telecaller_panel_logs tpl
          WHERE tpl.action = 'FOLLOW_UP'
            AND tpl.created_at < COALESCE((SELECT MIN(t_min.created_at) FROM telecaller_follow_ups t_min), '9999-12-31')
        ) tfu
        LEFT JOIN leads l ON l.id = COALESCE(
          (SELECT l1.id FROM leads l1 WHERE l1.id = tfu.raw_lead_or_user_id LIMIT 1),
          (SELECT l2.id FROM leads l2 WHERE l2.user_id = tfu.raw_lead_or_user_id ORDER BY l2.id DESC LIMIT 1)
        )
        LEFT JOIN users u ON u.id = COALESCE(l.user_id, tfu.raw_lead_or_user_id)
        LEFT JOIN loans ln ON ln.id = (SELECT ln2.id FROM loans ln2 WHERE ln2.lead_id = l.id ORDER BY ln2.id DESC LIMIT 1)
        LEFT JOIN panel_users pu_rm ON pu_rm.id = tfu.raw_tc_id
        LEFT JOIN panel_users pu_assigned ON pu_assigned.id = l.assigned_to
        LEFT JOIN panel_users pu_tl_lead ON (pu_tl_lead.id = l.team_leader_id AND UPPER(pu_tl_lead.role) IN ('TEAM_LEADER', 'TL'))
        LEFT JOIN panel_users pu_tl_rm ON (pu_tl_rm.id = COALESCE(pu_rm.team_leader_id, pu_assigned.team_leader_id) AND UPPER(pu_tl_rm.role) IN ('TEAM_LEADER', 'TL'))
        LEFT JOIN branches b_lead ON b_lead.id = l.branch_id
        LEFT JOIN branches b_rm ON b_rm.id = COALESCE(pu_rm.branch_id, pu_assigned.branch_id)
        LEFT JOIN branches b_tl ON b_tl.id = COALESCE(pu_tl_lead.branch_id, pu_tl_rm.branch_id)
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(l.branch_manager_id, b_lead.manager_id, b_rm.manager_id)
        LEFT JOIN panel_users pu_cr ON pu_cr.id = COALESCE(l.credit_assigned_to, l.credit_manager_id)
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(l.sanction_assigned_to, l.sanction_manager_id)
        WHERE 1=1
      `;

      const params = [];
      if (hasDateRange) {
        sql += ` AND COALESCE(tfu.initiated_on, tfu.created_at) BETWEEN ? AND ?`;
        params.push(startStr, endStr);
      }
      if (search && search.trim()) {
        const qLike = `%${search.trim()}%`;
        sql += ` AND (
          COALESCE(l.lead_number, '') LIKE ?
          OR COALESCE(l.name, u.name, '') LIKE ?
          OR COALESCE(l.mobile, u.mobile_number, '') LIKE ?
          OR COALESCE(u.pan_number, l.pan_number, '') LIKE ?
          OR COALESCE(b_lead.name, b_rm.name, b_tl.name, '') LIKE ?
          OR COALESCE(pu_tl_lead.name, pu_tl_rm.name, '') LIKE ?
          OR COALESCE(pu_rm.name, tfu.followed_by, '') LIKE ?
          OR COALESCE(tfu.note, '') LIKE ?
          OR COALESCE(l.rejected_by, '') LIKE ?
          OR COALESCE(l.rejection_reason, '') LIKE ?
        )`;
        params.push(qLike, qLike, qLike, qLike, qLike, qLike, qLike, qLike, qLike, qLike);
      }

      const requestedLimit = parseInt(limit, 10) || 50000;
      const sqlFetchLimit = Math.max(requestedLimit * 20, 50000);
      sql += ` ORDER BY COALESCE(tfu.initiated_on, tfu.created_at) DESC, tfu.sort_id DESC LIMIT ${sqlFetchLimit}`;
      const rawDbRows = await safeQuery(sql, params);

      // Show each lead once (latest follow-up event), since all remarks and total attempts are already aggregated per lead
      const seenLeadKeys = new Set();
      const dbRows = [];
      for (const r of rawDbRows) {
        const dedupeKey = r.lead_db_id !== null && r.lead_db_id !== undefined
          ? `L:${r.lead_db_id}`
          : (r.lead_number ? `N:${r.lead_number}` : `R:${r.tfu_ref_id ?? r.row_ref_id}`);
        if (seenLeadKeys.has(dedupeKey)) continue;
        seenLeadKeys.add(dedupeKey);
        dbRows.push(r);
        if (dbRows.length >= requestedLimit) break;
      }

      // Aggregate all chronological follow-up remarks (" / "-separated), total attempts, and latest rejection remarks
      const leadAttemptsMap = new Map();
      const leadLogRejMap = new Map();
      const userLatestRejMap = new Map();

      if (dbRows.length > 0) {
        const candidateIdSet = new Set();
        const leadIdSet = new Set();
        const userIdSet = new Set();

        for (const r of dbRows) {
          if (r.lead_db_id !== null && r.lead_db_id !== undefined) {
            candidateIdSet.add(r.lead_db_id);
            leadIdSet.add(r.lead_db_id);
          }
          if (r.user_db_id !== null && r.user_db_id !== undefined) {
            candidateIdSet.add(r.user_db_id);
            userIdSet.add(r.user_db_id);
          }
          if (r.tfu_ref_id !== null && r.tfu_ref_id !== undefined) {
            candidateIdSet.add(r.tfu_ref_id);
            if (r.lead_db_id === null || r.lead_db_id === undefined) {
              leadIdSet.add(r.tfu_ref_id);
            }
          }
        }

        const candidateIds = Array.from(candidateIdSet).filter(id => String(id).trim() !== '');
        const userIds = Array.from(userIdSet).filter(id => String(id).trim() !== '');

        const attemptsPromise = candidateIds.length > 0
          ? (() => {
              const placeholders = candidateIds.map(() => '?').join(',');
              const attemptsSql = `
                SELECT
                  COALESCE(
                    (SELECT l1.id FROM leads l1 WHERE l1.id = all_tfu.raw_id LIMIT 1),
                    (SELECT l2.id FROM leads l2 WHERE l2.user_id = all_tfu.raw_id ORDER BY l2.id DESC LIMIT 1),
                    all_tfu.raw_id
                  ) AS canonical_lead_key,
                  all_tfu.note,
                  all_tfu.event_time,
                  all_tfu.sort_id
                FROM (
                  SELECT
                    tfu_raw.id AS sort_id,
                    tfu_raw.user_id AS raw_id,
                    tfu_raw.note,
                    COALESCE(tfu_raw.initiated_on, tfu_raw.created_at) AS event_time
                  FROM telecaller_follow_ups tfu_raw
                  WHERE tfu_raw.user_id IN (${placeholders})
                  UNION ALL
                  SELECT
                    tpl.id AS sort_id,
                    tpl.lead_id AS raw_id,
                    tpl.remarks AS note,
                    tpl.created_at AS event_time
                  FROM telecaller_panel_logs tpl
                  WHERE tpl.action = 'FOLLOW_UP'
                    AND tpl.created_at < COALESCE((SELECT MIN(t_min.created_at) FROM telecaller_follow_ups t_min), '9999-12-31')
                    AND tpl.lead_id IN (${placeholders})
                ) all_tfu
                ORDER BY all_tfu.event_time ASC, all_tfu.sort_id ASC
              `;
              return safeQuery(attemptsSql, [...candidateIds, ...candidateIds]);
            })()
          : Promise.resolve([]);

        const userRejLeadsPromise = userIds.length > 0
          ? (() => {
              const userPlaceholders = userIds.map(() => '?').join(',');
              const userRejSql = `
                SELECT id, user_id, rejection_reason, rejected_at, updated_at, created_at
                FROM leads
                WHERE user_id IN (${userPlaceholders})
                  AND (
                    (rejection_reason IS NOT NULL AND TRIM(rejection_reason) != '')
                    OR rejected_at IS NOT NULL
                    OR UPPER(COALESCE(status, '')) LIKE '%REJECT%'
                  )
                ORDER BY COALESCE(rejected_at, updated_at, created_at) DESC, id DESC
              `;
              return safeQuery(userRejSql, userIds);
            })()
          : Promise.resolve([]);

        const [attemptRows, userRejLeads] = await Promise.all([attemptsPromise, userRejLeadsPromise]);

        for (const a of attemptRows) {
          const key = String(a.canonical_lead_key ?? '');
          if (!key) continue;
          if (!leadAttemptsMap.has(key)) leadAttemptsMap.set(key, []);
          leadAttemptsMap.get(key).push(a);
        }

        for (const ul of userRejLeads) {
          if (ul.id !== null && ul.id !== undefined) leadIdSet.add(ul.id);
        }

        const allRejLeadIds = Array.from(leadIdSet).filter(id => String(id).trim() !== '');
        if (allRejLeadIds.length > 0) {
          const rejPlaceholders = allRejLeadIds.map(() => '?').join(',');
          const REJ_LOG_TABLES = [
            'panel_logs',
            'telecaller_panel_logs',
            'credit_panel_logs',
            'sanction_panel_logs',
            'fcu_panel_logs'
          ];
          const rejLogBatches = await Promise.all(
            REJ_LOG_TABLES.map(tbl =>
              safeQuery(
                `SELECT lead_id, remarks, created_at, id
                 FROM ${tbl}
                 WHERE lead_id IN (${rejPlaceholders})
                   AND (
                     action LIKE '%REJECT%'
                     OR new_status LIKE '%REJECT%'
                     OR remarks LIKE 'Reject%'
                     OR remarks LIKE '[CREDIT] Rejected%'
                     OR remarks LIKE '[45-Days%'
                     OR remarks LIKE '[Permanent%'
                   )
                   AND remarks IS NOT NULL
                   AND TRIM(remarks) != ''`,
                allRejLeadIds
              )
            )
          );

          for (const batch of rejLogBatches) {
            for (const lg of batch) {
              const lid = String(lg.lead_id ?? '').trim();
              const text = parseLatestRemarkText(lg.remarks);
              if (!lid || !text) continue;
              const timeMs = toEpochMs(lg.created_at);
              const idNum = Number(lg.id) || 0;
              const prev = leadLogRejMap.get(lid);
              if (!prev || timeMs > prev.timeMs || (timeMs === prev.timeMs && idNum > prev.idNum)) {
                leadLogRejMap.set(lid, { text, timeMs, idNum });
              }
            }
          }
        }

        for (const ul of userRejLeads) {
          const uid = String(ul.user_id ?? '').trim();
          const lid = String(ul.id ?? '').trim();
          if (!uid || !lid) continue;
          const logCand = leadLogRejMap.get(lid);
          const leadText = parseLatestRemarkText(ul.rejection_reason);
          const leadTimeMs = toEpochMs(ul.rejected_at || ul.updated_at || ul.created_at);
          let resolved = null;
          if (logCand && (!leadText || logCand.timeMs > leadTimeMs + 2000)) {
            resolved = { text: logCand.text, timeMs: logCand.timeMs, idNum: Number(ul.id) || 0 };
          } else if (leadText) {
            resolved = { text: leadText, timeMs: leadTimeMs, idNum: Number(ul.id) || 0 };
          } else if (logCand) {
            resolved = { text: logCand.text, timeMs: logCand.timeMs, idNum: Number(ul.id) || 0 };
          }
          if (!resolved) continue;
          const prevUserRej = userLatestRejMap.get(uid);
          if (!prevUserRej || resolved.timeMs > prevUserRej.timeMs || (resolved.timeMs === prevUserRej.timeMs && resolved.idNum > prevUserRej.idNum)) {
            userLatestRejMap.set(uid, resolved);
          }
        }
      }

      const resolveLeadLatestRejection = (leadId, rawLeadRejReason, rejAt, updatedAt, createdAt) => {
        const lid = String(leadId ?? '').trim();
        const logCand = lid ? leadLogRejMap.get(lid) : null;
        const leadText = parseLatestRemarkText(rawLeadRejReason);
        const leadTimeMs = toEpochMs(rejAt || updatedAt || createdAt);
        if (logCand && (!leadText || logCand.timeMs > leadTimeMs + 2000)) {
          return logCand.text;
        }
        if (leadText) return leadText;
        if (logCand) return logCand.text;
        return '';
      };

      rows = dbRows.map(r => {
        const reqAmt = Number(r.requested_amount) || 0;
        const appAmt = Number(r.approved_amount) || 0;
        totalAmount += (appAmt > 0 ? appAmt : reqAmt);

        const leadKey = String(r.lead_db_id ?? r.tfu_ref_id ?? '');
        const leadAttempts = leadAttemptsMap.get(leadKey) || [];
        const allRemarks = leadAttempts
          .map(a => String(a.note || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        const fallbackFollowNote = String(r.follow_note || '').replace(/\s+/g, ' ').trim();
        const combinedRemarks = allRemarks.length > 0
          ? allRemarks.join(' / ')
          : (fallbackFollowNote || '—');
        const lastFollowUpRemark = allRemarks.length > 0
          ? allRemarks[allRemarks.length - 1]
          : (fallbackFollowNote || '—');
        const totalAttempts = leadAttempts.length > 0
          ? leadAttempts.length
          : Number(r.lead_followup_count || 1);

        const statusUpper = String(r.lead_status || '').toUpperCase();
        const rawRejBy = String(r.rejected_by || '').trim();
        const rawRejReason = String(r.rejection_reason || '').trim();
        const isRejected = statusUpper.includes('REJECT') || !!rawRejReason || !!r.rejected_at;
        let rejectionType = 'Not Rejected';
        let rejectedByLabel = '—';
        let rejectionRemarks = '—';
        if (isRejected) {
          const rawByLower = rawRejBy.toLowerCase();
          const reasonLower = rawRejReason.toLowerCase();
          const isAutoSystem =
            !rawRejBy ||
            rawByLower.includes('system') ||
            rawByLower.includes('bre') ||
            rawByLower.includes('engine') ||
            rawByLower.includes('auto') ||
            rawByLower.includes('rule') ||
            reasonLower.includes('[bre policy]');
          rejectionType = isAutoSystem ? 'Auto Rejected' : 'Manual Rejected';
          rejectedByLabel = isAutoSystem ? (rawRejBy || 'System (BRE Engine)') : toTitleCase(rawRejBy);
          rejectionRemarks = rawRejReason || r.lead_notes || '—';
        }

        const leadLastRej = resolveLeadLatestRejection(
          r.lead_db_id ?? r.tfu_ref_id,
          r.raw_lead_rejection_reason,
          r.rejected_at,
          r.lead_updated_at,
          r.lead_created_at
        );
        const lastRejectionRemark =
          leadLastRej ||
          (isRejected ? parseLatestRemarkText(r.lead_notes) : '') ||
          userLatestRejMap.get(String(r.user_db_id ?? ''))?.text ||
          '—';

        return [
          r.row_ref_id,
          fmtDateIST(r.initiated_on || r.tfu_created_at),
          r.scheduled_on ? fmtDateIST(r.scheduled_on) : '—',
          r.follow_mode || 'CALL',
          r.follow_status || 'PENDING',
          totalAttempts,
          combinedRemarks,
          lastFollowUpRemark,
          r.follow_next_action || '—',
          toTitleCase(r.rm_name),
          r.rm_code || (r.effective_rm_id ? `TC-${r.effective_rm_id}` : '—'),
          toTitleCase(r.tl_name),
          r.branch_name || 'Unassigned',
          r.branch_code || '—',
          toTitleCase(r.bm_name),
          r.lead_number,
          r.user_db_id ? `CUST-${String(r.user_db_id).padStart(3, '0')}` : '—',
          r.loan_account_number || '—',
          toTitleCase(r.applicant_name),
          r.mobile_number,
          r.alt_mobile,
          r.email,
          r.pan_number,
          r.city,
          r.state,
          r.employer_name,
          fmtINR(r.monthly_income),
          fmtINR(reqAmt),
          fmtINR(appAmt),
          r.cibil_score || '—',
          r.current_stage,
          r.lead_status,
          rejectionType,
          rejectedByLabel,
          rejectionRemarks,
          lastRejectionRemark,
          toTitleCase(r.current_handler),
          r.lead_notes || '—',
          r.lead_source,
          r.campaign,
          fmtDateIST(r.lead_created_at)
        ];
      });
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
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          COALESCE(l.notes, 'Interested - Awaiting Salary Slip') AS disposition_notes,
          COALESCE(
            pu.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' ORDER BY tpl.id DESC LIMIT 1),
            'Telecaller Team'
          ) AS reviewer,
          COALESCE(l.source, 'Direct Web') AS source,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN panel_users pu ON (l.assigned_to = pu.id AND UPPER(pu.role) IN ${TC_ROLE_SQL})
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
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

    // 9. REJECTED LEADS ARCHIVE (Strictly Rejected Leads Only + CIBIL/CRIF + Auto/Manual + Kisne/Kab/Remarks)
    else if (reportId === 'LEAD_REJECTED' || reportId === 'SALES_LEAD_REJECTION_ANALYSIS_REPORT') {
      headers = [
        'Lead ID',
        'Lead Reference',
        'Customer Name',
        'Mobile',
        'PanCard',
        'Monthly Salary',
        'Loan Applied',
        'Customer CIBIL',
        'Customer CRIF',
        'Branch',
        'Team Leader (TL)',
        'City',
        'State',
        'Rejection Type',
        'Rejected By',
        'Rejection Panel',
        'Rejection Remarks',
        'Rejected Date & Time (IST)',
        'Status',
        'User Type',
        'Obligations',
        'Lead Source',
        'UTM Source',
        'DOB',
        'Gender',
        'Branch Manager',
        'Telecaller / RM',
        'Credit Manager',
        'Sanction Officer',
        'Initiated Date',
        'Email'
      ];
      let sql = `
        SELECT 
          l.id AS lead_id,
          COALESCE(l.lead_number, '') AS lead_number,
          UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          UPPER(COALESCE(u.pan_number, l.pan_number, '')) AS pancard,
          CAST(COALESCE(NULLIF(u.monthly_income, 0), NULLIF(l.monthly_income, 0), (SELECT MAX(sc.amount) FROM salary_credits sc WHERE sc.lead_id = l.id OR sc.user_id = l.user_id), cam.avg_median_salary, cam.appraised_salary, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_applied,
          COALESCE(
            NULLIF(l.cibil_score, 0),
            NULLIF(cam.cibil_score, 0),
            crd_l.cibil_score,
            crd_u.cibil_score,
            crd_l.cibil_alt,
            crd_u.cibil_alt,
            ''
          ) AS customer_cibil,
          COALESCE(
            NULLIF(l.crif_score, 0),
            crd_l.crif_score,
            crd_u.crif_score,
            crd_l.crif_alt,
            crd_u.crif_alt,
            ''
          ) AS customer_crif,
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), '') AS branch,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.action IN ('TL_ASSIGNED', 'LEAD_REASSIGNED') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(NULLIF(u.city, ''), NULLIF(l.work_city, ''), NULLIF(u.work_city, ''), '') AS city,
          COALESCE(NULLIF(u.state, ''), NULLIF(l.work_state, ''), NULLIF(u.work_state, ''), '') AS state,
          COALESCE(
            NULLIF(l.rejected_by, ''),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND (tpl.action LIKE '%REJECT%' OR tpl.new_status LIKE '%REJECT%') ORDER BY tpl.id DESC LIMIT 1),
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND (cpl.action LIKE '%REJECT%' OR cpl.new_status LIKE '%REJECT%') ORDER BY cpl.id DESC LIMIT 1),
            ''
          ) AS rejected_by,
          (SELECT pl.action FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1) AS rej_action,
          (SELECT pl.panel_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1) AS rej_panel,
          COALESCE(
            NULLIF(l.rejection_reason, ''),
            (SELECT pl.remarks FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') AND pl.remarks IS NOT NULL AND pl.remarks != '' ORDER BY pl.id DESC LIMIT 1),
            (SELECT tpl.remarks FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND (tpl.action LIKE '%REJECT%' OR tpl.new_status LIKE '%REJECT%') AND tpl.remarks IS NOT NULL AND tpl.remarks != '' ORDER BY tpl.id DESC LIMIT 1),
            ''
          ) AS reason,
          COALESCE(
            l.rejected_at,
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%') ORDER BY pl.id DESC LIMIT 1),
            l.updated_at,
            l.created_at
          ) AS rejected_date,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(NULLIF(cam.appraised_obligations, 0), 0) AS DECIMAL(15,2)) AS obligations,
          UPPER(COALESCE(l.source, '')) AS lead_source,
          COALESCE(l.campaign, l.source_reference, '') AS utm_source,
          COALESCE(u.date_of_birth, pan.dob) AS dob,
          UPPER(COALESCE(u.gender, '')) AS gender,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' ORDER BY tpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent OR pu.name = l.assigned_to LIMIT 1),
            NULLIF(l.assigned_to, ''),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id OR pu.name = l.credit_assigned_to LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            ''
          ) AS sanction_officer,
          l.created_at AS initiated_date,
          UPPER(COALESCE(l.email, u.email, '')) AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN (
          SELECT user_id, MAX(id) as max_pan_id FROM pan_card_details GROUP BY user_id
        ) pan_max ON pan_max.user_id = u.id
        LEFT JOIN pan_card_details pan ON pan.id = pan_max.max_pan_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
        ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
        LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
        LEFT JOIN (
          SELECT
            lead_id,
            MAX(NULLIF(cibil_score, 0)) AS cibil_score,
            MAX(NULLIF(crif_score, 0)) AS crif_score,
            MAX(CASE WHEN UPPER(COALESCE(bureau, '')) LIKE '%CIBIL%' THEN NULLIF(score, 0) END) AS cibil_alt,
            MAX(CASE WHEN UPPER(COALESCE(bureau, '')) LIKE '%CRIF%' THEN NULLIF(score, 0) END) AS crif_alt
          FROM credit_report_details
          WHERE lead_id IS NOT NULL
          GROUP BY lead_id
        ) crd_l ON crd_l.lead_id = l.id
        LEFT JOIN (
          SELECT
            user_id,
            MAX(NULLIF(cibil_score, 0)) AS cibil_score,
            MAX(NULLIF(crif_score, 0)) AS crif_score,
            MAX(CASE WHEN UPPER(COALESCE(bureau, '')) LIKE '%CIBIL%' THEN NULLIF(score, 0) END) AS cibil_alt,
            MAX(CASE WHEN UPPER(COALESCE(bureau, '')) LIKE '%CRIF%' THEN NULLIF(score, 0) END) AS crif_alt
          FROM credit_report_details
          WHERE user_id IS NOT NULL AND user_id > 0
          GROUP BY user_id
        ) crd_u ON crd_u.user_id = l.user_id
        WHERE (
          UPPER(COALESCE(l.status, '')) IN ('REJECTED', 'FCU_REJECTED', 'CREDIT_REJECTED', 'SANCTION_REJECTED', 'AUTO_REJECTED', 'REJECT', 'FRAUD BLACKLISTED')
          OR UPPER(COALESCE(l.status, '')) LIKE '%REJECT%'
        )
      `;

      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeRej = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeRej) {
        sql += ` AND DATE(COALESCE(l.rejected_at, l.updated_at, l.created_at)) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` GROUP BY l.id ORDER BY COALESCE(l.rejected_at, l.updated_at, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const inc = Number(r.monthly_income) || 0;
        const applied = Number(r.loan_applied) || 0;
        const oblg = Number(r.obligations) || 0;
        totalAmount += applied;

        let sanctionOfficerName = r.sanction_officer;
        if (sanctionOfficerName) {
          const norm = String(sanctionOfficerName).trim().toLowerCase();
          if (norm.includes('mohd azad') || norm.includes('kaif ali') || norm.includes('trishita nandy')) {
            sanctionOfficerName = '';
          }
        }

        const rawBy = String(r.rejected_by || '').trim();
        const cleanedBy = rawBy.replace(/^REJECTED\s+BY\s+/i, '').trim();
        const rawByLower = cleanedBy.toLowerCase();
        const reasonText = String(r.reason || '').trim();
        const actionText = String(r.rej_action || '').toUpperCase();
        const isAutoSystem = !cleanedBy ||
                             rawByLower.includes('system') ||
                             rawByLower.includes('bre') ||
                             rawByLower.includes('engine') ||
                             rawByLower.includes('auto') ||
                             rawByLower.includes('rule') ||
                             actionText.includes('BRE_AUTO') ||
                             reasonText.includes('[BRE Policy]');

        const rejectionType = isAutoSystem ? 'Auto Rejection' : 'Manual Rejection';
        const rejectedByName = isAutoSystem ? (cleanedBy || 'System (BRE Engine)') : cleanedBy;

        let rejectionPanel = 'System / BRE Policy Engine';
        if (!isAutoSystem) {
          const pUpper = String(r.rej_panel || '').toUpperCase();
          if (pUpper.includes('CREDIT')) rejectionPanel = 'Credit Desk (Underwriting)';
          else if (pUpper.includes('TELECALLER') || pUpper.includes('SCREEN')) rejectionPanel = 'Telecaller / RM Desk';
          else if (pUpper.includes('SANCTION')) rejectionPanel = 'Sanction Desk';
          else if (pUpper.includes('FCU') || pUpper.includes('VERIF')) rejectionPanel = 'FCU Desk';
          else if (pUpper.includes('ADMIN')) rejectionPanel = 'Admin Desk';
          else if (pUpper.includes('OPERAT') || pUpper.includes('ACCOUNT')) rejectionPanel = 'Accounts & Disbursal Desk';
          else rejectionPanel = r.rej_panel ? `${r.rej_panel} Desk` : 'RM / Operations Desk';
        }

        const cibilVal = r.customer_cibil ? Number(r.customer_cibil) || r.customer_cibil : '—';
        const crifVal = r.customer_crif ? Number(r.customer_crif) || r.customer_crif : '—';

        return [
          r.lead_id || '',
          r.lead_number || '',
          r.customer_name || '',
          r.mobile || '',
          r.pancard || '',
          inc > 0 ? inc : '',
          applied,
          cibilVal,
          crifVal,
          toTitleCase(r.branch) || '—',
          toTitleCase(r.team_leader) || '—',
          toTitleCase(r.city) || '—',
          toTitleCase(r.state) || '—',
          rejectionType,
          rejectedByName,
          rejectionPanel,
          reasonText || '—',
          fmtDateIST(r.rejected_date),
          'REJECTED',
          r.user_type || 'NEW',
          oblg,
          r.lead_source || '',
          r.utm_source || '',
          formatDdMmYyyy(r.dob, '/') || '',
          r.gender || '',
          toTitleCase(r.branch_manager),
          toTitleCase(r.telecaller_name),
          toTitleCase(r.credit_manager),
          toTitleCase(sanctionOfficerName),
          fmtDateIST(r.initiated_date),
          r.email || ''
        ];
      });
    }

    // 9A. REJECTED CUSTOMER RE-REGISTRATION TRACKER (45-Day Cooling & Permanent Ban Re-Applies)
    else if (reportId === 'REJECTED_REAPPLY_TRACKER') {
      headers = [
        'Match Key',
        'Rejection Policy Type',
        'Re-Registration Policy Alert',
        'Customer Name (New Reg)',
        'PAN Number',
        'Previous Lead ID',
        'Previous Customer Name',
        'Previous Mobile',
        'Previous Email',
        'Previous Branch',
        'Previous Branch Code',
        'Previous Branch Manager',
        'Previous Team Leader (TL)',
        'Previous RM / Telecaller',
        'Previous Stage at Rejection',
        'Previous Rejected Date (IST)',
        'Rejection Mode',
        'Rejected By',
        'Rejection Panel',
        'Previous Rejection Reason / Remarks',
        'Previous Requested Amount (₹)',
        'Previous CIBIL Score',
        'New Lead / User ID',
        'Re-Registered Date (IST)',
        'Days Since Rejection',
        'New Mobile',
        'New Email',
        'New Branch',
        'New Branch Code',
        'New Branch Manager',
        'New Team Leader (TL)',
        'New RM / Telecaller',
        'New Credit Manager',
        'New Sanction Officer',
        'New Current Custodian / Handler',
        'New Requested Amount (₹)',
        'New Monthly Salary (₹)',
        'New CIBIL Score',
        'New Lead Stage',
        'New Lead Status',
        'New Acquisition Source',
        'Total Applications by Customer'
      ];

      const normMobile10 = (val) => {
        const digits = String(val || '').replace(/\D/g, '');
        return digits.length >= 10 ? digits.slice(-10) : '';
      };
      const normPan = (val) => {
        const clean = String(val || '').trim().toUpperCase();
        return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(clean) ? clean : (clean.length >= 8 ? clean : '');
      };
      const normEmail = (val) => {
        const clean = String(val || '').trim().toLowerCase();
        return clean.includes('@') ? clean : '';
      };
      const normAadhaar = (val) => {
        const digits = String(val || '').replace(/\D/g, '');
        return digits.length >= 8 ? digits : '';
      };
      const resolvePanelDesc = (panelRaw, isAuto) => {
        if (isAuto) return 'System / Policy Engine';
        const pUpper = String(panelRaw || '').toUpperCase();
        if (pUpper.includes('CREDIT') || pUpper.includes('FCU') || pUpper.includes('VERIF')) return 'Credit Desk (Underwriting)';
        if (pUpper.includes('TELECALLER') || pUpper.includes('SCREEN')) return 'Telecaller / Screener Desk';
        if (pUpper.includes('SANCTION')) return 'Sanction Desk';
        if (pUpper.includes('ADMIN')) return 'Apex Admin / Management';
        if (pUpper.includes('OPERAT') || pUpper.includes('ACCOUNT')) return 'Accounts & Disbursal Desk';
        return panelRaw ? `${panelRaw} Desk` : 'Operations Desk';
      };

      const [allLeadsRows, rejLogsRows, leadlessUsersRows] = await Promise.all([
        safeQuery(`
          SELECT
            l.id AS lead_db_id,
            COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) AS lead_number,
            l.user_id AS user_db_id,
            COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), 'Customer') AS customer_name,
            COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), '') AS mobile,
            COALESCE(NULLIF(TRIM(l.alternate_mobile), ''), NULLIF(TRIM(l.whatsapp_number), ''), '') AS alt_mobile,
            COALESCE(NULLIF(TRIM(u.email), ''), NULLIF(TRIM(l.email), ''), '') AS email,
            UPPER(COALESCE(NULLIF(TRIM(u.pan_number), ''), NULLIF(TRIM(l.pan_number), ''), NULLIF(TRIM(pan.pan_number), ''), '')) AS pan_number,
            COALESCE(NULLIF(TRIM(u.aadhaar_number), ''), '') AS aadhaar_number,
            CAST(COALESCE(NULLIF(u.monthly_income, 0), NULLIF(l.monthly_income, 0), 0) AS DECIMAL(15,2)) AS monthly_income,
            CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
            COALESCE(NULLIF(l.cibil_score, 0), NULLIF(l.crif_score, 0), NULLIF(l.experian_score, 0), 0) AS cibil_score,
            COALESCE(l.current_stage, 'TELECALLER') AS current_stage,
            COALESCE(l.status, 'NEW_LEAD') AS lead_status,
            COALESCE(l.source, 'Direct Web') AS lead_source,
            l.rejected_at,
            COALESCE(NULLIF(TRIM(l.rejected_by), ''), '') AS rejected_by,
            COALESCE(NULLIF(TRIM(l.rejection_reason), ''), '') AS rejection_reason,
            COALESCE(l.notes, '') AS lead_notes,
            l.created_at,
            COALESCE(b.name, 'Unassigned') AS branch_name,
            COALESCE(b.code, '—') AS branch_code,
            COALESCE(NULLIF(TRIM(pu_bm.name), ''), '—') AS bm_name,
            COALESCE(NULLIF(TRIM(pu_tl.name), ''), NULLIF(TRIM(pu_tl_rm.name), ''), 'Unassigned') AS tl_name,
            COALESCE(
              NULLIF(TRIM(pu_tc.name), ''),
              (SELECT tpl.user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' ORDER BY tpl.id DESC LIMIT 1),
              'Unassigned'
            ) AS rm_name,
            COALESCE(NULLIF(TRIM(pu_cm.name), ''), 'Unassigned') AS credit_manager,
            COALESCE(NULLIF(TRIM(pu_sn.name), ''), 'Unassigned') AS sanction_officer,
            COALESCE(
              NULLIF(TRIM(pu_sn.name), ''),
              NULLIF(TRIM(pu_cm.name), ''),
              NULLIF(TRIM(pu_tc.name), ''),
              'Unassigned'
            ) AS current_handler
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN (
            SELECT user_id, MAX(id) AS max_pan_id FROM pan_card_details GROUP BY user_id
          ) pan_max ON pan_max.user_id = u.id
          LEFT JOIN pan_card_details pan ON pan.id = pan_max.max_pan_id
          LEFT JOIN branches b ON l.branch_id = b.id
          LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, 0), NULLIF(l.branch_manager_id, 0))
          LEFT JOIN panel_users pu_tl ON (pu_tl.id = l.team_leader_id AND UPPER(pu_tl.role) IN ('TEAM_LEADER', 'TL'))
          LEFT JOIN panel_users pu_tc ON pu_tc.id = COALESCE(NULLIF(l.assigned_to, 0), NULLIF(l.FC_agent, 0))
          LEFT JOIN panel_users pu_tl_rm ON (pu_tl_rm.id = pu_tc.team_leader_id AND UPPER(pu_tl_rm.role) IN ('TEAM_LEADER', 'TL'))
          LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, 0), NULLIF(l.credit_manager_id, 0))
          LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, 0), NULLIF(l.sanction_manager_id, 0))
          ORDER BY l.created_at ASC, l.id ASC
        `),
        safeQuery(`
          SELECT pl.lead_id, pl.panel_name, pl.user_name, pl.remarks, pl.action, pl.new_status, pl.created_at
          FROM panel_logs pl
          WHERE pl.action LIKE '%REJECT%' OR pl.new_status LIKE '%REJECT%'
          ORDER BY pl.id DESC
        `),
        safeQuery(`
          SELECT
            u.id AS user_db_id,
            COALESCE(NULLIF(TRIM(u.name), ''), 'Applicant') AS customer_name,
            COALESCE(NULLIF(TRIM(u.mobile_number), ''), '') AS mobile,
            COALESCE(NULLIF(TRIM(u.email), ''), '') AS email,
            UPPER(COALESCE(NULLIF(TRIM(u.pan_number), ''), '')) AS pan_number,
            COALESCE(NULLIF(TRIM(u.aadhaar_number), ''), '') AS aadhaar_number,
            CAST(COALESCE(u.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
            u.created_at
          FROM users u
          LEFT JOIN leads l ON l.user_id = u.id
          WHERE l.id IS NULL
          ORDER BY u.created_at ASC, u.id ASC
        `)
      ]);

      const rejLogByLeadId = new Map();
      for (const lg of rejLogsRows) {
        const lid = String(lg.lead_id || '');
        if (lid && !rejLogByLeadId.has(lid)) {
          rejLogByLeadId.set(lid, lg);
        }
      }

      const records = [];
      for (const r of allLeadsRows) {
        const createdMs = r.created_at ? new Date(r.created_at).getTime() : 0;
        const rejLog = rejLogByLeadId.get(String(r.lead_db_id)) || null;
        const statusUpper = String(r.lead_status || '').toUpperCase();
        const isRejected = statusUpper.includes('REJECT') || !!r.rejected_at;
        records.push({
          isLead: true,
          rawId: Number(r.lead_db_id) || 0,
          displayId: r.lead_number,
          userId: r.user_db_id ? Number(r.user_db_id) : null,
          customerName: r.customer_name || 'Customer',
          mobile: r.mobile || '',
          mobileKey: normMobile10(r.mobile) || normMobile10(r.alt_mobile),
          email: r.email || '',
          emailKey: normEmail(r.email),
          pan: r.pan_number || '',
          panKey: normPan(r.pan_number),
          aadhaarKey: normAadhaar(r.aadhaar_number),
          monthlyIncome: Number(r.monthly_income) || 0,
          requestedAmount: Number(r.requested_amount) || 0,
          cibilScore: Number(r.cibil_score) || 0,
          currentStage: r.current_stage || 'TELECALLER',
          leadStatus: r.lead_status || 'NEW_LEAD',
          leadSource: r.lead_source || 'Direct Web',
          branchName: r.branch_name || 'Unassigned',
          branchCode: r.branch_code || '—',
          bmName: r.bm_name || '—',
          tlName: r.tl_name || 'Unassigned',
          rmName: r.rm_name || 'Unassigned',
          creditManager: r.credit_manager || 'Unassigned',
          sanctionOfficer: r.sanction_officer || 'Unassigned',
          currentHandler: r.current_handler || 'Unassigned',
          createdAt: r.created_at,
          createdAtMs: createdMs,
          isRejected,
          rejectedAt: r.rejected_at || (isRejected ? (rejLog?.created_at || r.created_at) : null),
          rejectedBy: r.rejected_by || rejLog?.user_name || '',
          rejectionReason: r.rejection_reason || rejLog?.remarks || '',
          leadNotes: r.lead_notes || '',
          rejPanel: rejLog?.panel_name || '',
          rejAction: rejLog?.action || ''
        });
      }

      for (const u of leadlessUsersRows) {
        const createdMs = u.created_at ? new Date(u.created_at).getTime() : 0;
        records.push({
          isLead: false,
          rawId: Number(u.user_db_id) || 0,
          displayId: `USER-${u.user_db_id} (Web Signup Only)`,
          userId: Number(u.user_db_id) || null,
          customerName: u.customer_name || 'Applicant',
          mobile: u.mobile || '',
          mobileKey: normMobile10(u.mobile),
          email: u.email || '',
          emailKey: normEmail(u.email),
          pan: u.pan_number || '',
          panKey: normPan(u.pan_number),
          aadhaarKey: normAadhaar(u.aadhaar_number),
          monthlyIncome: Number(u.monthly_income) || 0,
          requestedAmount: 0,
          cibilScore: 0,
          currentStage: 'REGISTRATION',
          leadStatus: 'WEB_SIGNUP_ONLY',
          leadSource: 'Direct Web',
          branchName: 'Unassigned',
          branchCode: '—',
          bmName: '—',
          tlName: 'Unassigned',
          rmName: 'Unassigned',
          creditManager: 'Unassigned',
          sanctionOfficer: 'Unassigned',
          currentHandler: 'Unassigned',
          createdAt: u.created_at,
          createdAtMs: createdMs,
          isRejected: false,
          rejectedAt: null,
          rejectedBy: '',
          rejectionReason: '',
          leadNotes: '',
          rejPanel: '',
          rejAction: ''
        });
      }

      // Union-Find across PAN, Mobile, Email, Aadhaar, and User ID
      const parent = records.map((_, idx) => idx);
      const find = (x) => {
        while (parent[x] !== x) {
          parent[x] = parent[parent[x]];
          x = parent[x];
        }
        return x;
      };
      const union = (a, b) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[rb] = ra;
      };

      const keyToIndex = new Map();
      const linkByKey = (key, idx) => {
        if (!key) return;
        if (keyToIndex.has(key)) {
          union(keyToIndex.get(key), idx);
        } else {
          keyToIndex.set(key, idx);
        }
      };

      records.forEach((rec, idx) => {
        if (rec.panKey) linkByKey(`PAN:${rec.panKey}`, idx);
        if (rec.mobileKey) linkByKey(`MOB:${rec.mobileKey}`, idx);
        if (rec.emailKey) linkByKey(`EML:${rec.emailKey}`, idx);
        if (rec.aadhaarKey) linkByKey(`AAD:${rec.aadhaarKey}`, idx);
        if (rec.userId) linkByKey(`UID:${rec.userId}`, idx);
      });

      const clusters = new Map();
      records.forEach((rec, idx) => {
        const root = find(idx);
        if (!clusters.has(root)) clusters.set(root, []);
        clusters.get(root).push(rec);
      });

      const startMsFilter = hasDateRange ? new Date(startStr).getTime() : null;
      const endMsFilter = hasDateRange ? new Date(endStr).getTime() : null;
      const matchedEvents = [];

      for (const group of clusters.values()) {
        if (group.length < 2) continue;
        group.sort((a, b) => {
          if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
          if (a.isLead !== b.isLead) return a.isLead ? -1 : 1;
          return a.rawId - b.rawId;
        });

        let latestPrevRejected = null;
        for (const rec of group) {
          if (latestPrevRejected) {
            const prev = latestPrevRejected;
            const passesDate = !hasDateRange || (
              rec.createdAtMs >= startMsFilter && rec.createdAtMs <= endMsFilter
            );

            if (passesDate) {
              const matchedOn = [];
              if (prev.panKey && rec.panKey && prev.panKey === rec.panKey) matchedOn.push(`PAN (${rec.panKey})`);
              if (prev.mobileKey && rec.mobileKey && prev.mobileKey === rec.mobileKey) matchedOn.push(`Mobile (${rec.mobileKey})`);
              if (prev.emailKey && rec.emailKey && prev.emailKey === rec.emailKey) matchedOn.push(`Email (${rec.emailKey})`);
              if (prev.aadhaarKey && rec.aadhaarKey && prev.aadhaarKey === rec.aadhaarKey) matchedOn.push(`Aadhaar (${rec.aadhaarKey})`);
              if (matchedOn.length === 0) matchedOn.push('Linked Profile / User ID');

              const textPool = `${prev.rejAction} ${prev.rejectionReason} ${prev.leadNotes} ${prev.leadStatus}`.toLowerCase();
              const isExplicitNotFraud = textPool.includes('not_fraud') || textPool.includes('not fraud') || textPool.includes('clean profile') || textPool.includes('not_a_fraud');
              const isFraud = !isExplicitNotFraud && (
                textPool.includes('report_fraud') ||
                textPool.includes('suspected_fraud') ||
                textPool.includes('flagged fraud') ||
                textPool.includes('fraud blacklisted') ||
                textPool.includes('fraud')
              );
              const isPermanentBan = isFraud ||
                textPool.includes('permanent') ||
                textPool.includes('blacklist') ||
                textPool.includes('permanent_ban') ||
                textPool.includes('all time') ||
                textPool.includes('all-time') ||
                textPool.includes('blocked');
              const has45DayTag = textPool.includes('45') || textPool.includes('cool');
              const rejectionPolicyType = isPermanentBan
                ? 'Permanent / All-Time Ban'
                : (has45DayTag ? '45-Day Cooling Period' : 'Standard Rejection (45-Day Policy)');

              const prevRejMs = prev.rejectedAt ? new Date(prev.rejectedAt).getTime() : prev.createdAtMs;
              const daysSinceRej = Math.round((rec.createdAtMs - prevRejMs) / (1000 * 60 * 60 * 24));

              let policyAlert;
              if (rec.createdAtMs < prevRejMs) {
                policyAlert = '🔍 Parallel Re-Registration (Before Prior Rejection Finalized)';
              } else if (isPermanentBan) {
                policyAlert = '🚨 Permanent / All-Time Ban Violation';
              } else if (daysSinceRej <= 45) {
                policyAlert = '⚠️ Re-Registered Within 45-Day Cooling Period';
              } else {
                policyAlert = '✅ Cooling Period Completed (>45 Days)';
              }

              const rawBy = String(prev.rejectedBy || '').trim();
              const rawByLower = rawBy.toLowerCase();
              const isAutoSystem = !rawBy ||
                rawByLower.includes('system') ||
                rawByLower.includes('bre') ||
                rawByLower.includes('engine') ||
                rawByLower.includes('auto') ||
                rawByLower.includes('rule');
              const rejectionMode = isAutoSystem ? 'Auto System Rejected' : 'Staff Rejected';
              const rejectedByName = isAutoSystem ? (rawBy || 'System (BRE Policy Engine)') : toTitleCase(rawBy);
              const rejectionPanel = resolvePanelDesc(prev.rejPanel || prev.currentStage, isAutoSystem);
              const prevRemarks = prev.rejectionReason || prev.leadNotes || '—';

              matchedEvents.push({
                sortMs: rec.createdAtMs,
                sortId: rec.rawId,
                newReqAmt: rec.requestedAmount,
                row: [
                  matchedOn.join(' + '),
                  rejectionPolicyType,
                  policyAlert,
                  toTitleCase(rec.customerName),
                  rec.pan || prev.pan || '—',
                  prev.displayId,
                  toTitleCase(prev.customerName),
                  prev.mobile || '—',
                  prev.email || '—',
                  prev.branchName,
                  prev.branchCode,
                  toTitleCase(prev.bmName),
                  toTitleCase(prev.tlName),
                  toTitleCase(prev.rmName),
                  prev.currentStage,
                  fmtDateIST(prev.rejectedAt || prev.createdAt),
                  rejectionMode,
                  rejectedByName,
                  rejectionPanel,
                  prevRemarks,
                  fmtINR(prev.requestedAmount),
                  prev.cibilScore || '—',
                  rec.displayId,
                  fmtDateIST(rec.createdAt),
                  daysSinceRej,
                  rec.mobile || '—',
                  rec.email || '—',
                  rec.branchName,
                  rec.branchCode,
                  toTitleCase(rec.bmName),
                  toTitleCase(rec.tlName),
                  toTitleCase(rec.rmName),
                  toTitleCase(rec.creditManager),
                  toTitleCase(rec.sanctionOfficer),
                  toTitleCase(rec.currentHandler),
                  fmtINR(rec.requestedAmount),
                  fmtINR(rec.monthlyIncome),
                  rec.cibilScore || '—',
                  rec.currentStage,
                  rec.leadStatus,
                  rec.leadSource,
                  group.length
                ]
              });
            }
          }

          if (rec.isRejected) {
            latestPrevRejected = rec;
          }
        }
      }

      matchedEvents.sort((a, b) => (b.sortMs - a.sortMs) || (b.sortId - a.sortId));
      const limitedEvents = matchedEvents.slice(0, parseInt(limit, 10) || 50000);
      rows = limitedEvents.map(ev => {
        totalAmount += ev.newReqAmt;
        return ev.row;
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
        'Branch Manager',
        'Team Leader (TL)',
        'Telecaller',
        'Credit Manager',
        'Sanction Officer',
        'Accounts / Disbursal',
        'Collection Officer',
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
          COALESCE(ln.loan_account_number, la.loan_account_number, la.id, l.loan_id, '') AS loan_no,
          COALESCE(u.id, l.user_id, '') AS customer_id,
          UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
          COALESCE(u.religion, '') AS religion,
          UPPER(COALESCE(u.pan_number, l.pan_number, pan.pan_number, '')) AS pancard,
          'YES' AS otp_verification,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(NULLIF(u.monthly_income, 0), NULLIF(l.monthly_income, 0), (SELECT MAX(sc.amount) FROM salary_credits sc WHERE sc.lead_id = l.id OR sc.user_id = l.user_id), cam.avg_median_salary, cam.appraised_salary, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_applied,
          CAST(COALESCE(NULLIF(cam.loan_recommended, 0), NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.approved_amount, 0), NULLIF(ln.principal_amount, 0), 0) AS DECIMAL(15,2)) AS loan_recommended,
          CAST(COALESCE(NULLIF(cam.admin_fee, 0), NULLIF(cam.processing_fee, 0), NULLIF(ln.fees_amount, 0), NULLIF(l.processing_fee, 0), 0) AS DECIMAL(15,2)) AS admin_fee,
          COALESCE(NULLIF(cam.tenure_days, 0), NULLIF(ln.tenure_days, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS interest,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS repayment_amount,
          COALESCE(ln.maturity_date, cam.repay_date, l.repayment_date) AS repayment_date,
          COALESCE(NULLIF(l.cibil_score, 0), NULLIF(l.crif_score, 0), NULLIF(crd.score, 0), NULLIF(crd.cibil_score, 0), NULLIF(crd.crif_score, 0), NULLIF(crd.experian_score, 0), NULLIF(cam.cibil_score, 0), '') AS cibil,
          CAST(COALESCE(NULLIF(cam.appraised_obligations, 0), 0) AS DECIMAL(15,2)) AS obligations,
          UPPER(COALESCE(l.source, '')) AS lead_source,
          COALESCE(l.campaign, l.source_reference, '') AS utm_source,
          COALESCE(l.campaign, l.source_reference, '') AS utm_campaign,
          COALESCE(u.date_of_birth, pan.dob, uan.date_of_birth) AS dob,
          UPPER(COALESCE(NULLIF(u.gender, ''), NULLIF(uan.gender, ''), '')) AS gender,
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), '') AS branch,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl LEFT JOIN panel_users pu_p2 ON pl.panel_user_id = pu_p2.id WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' AND (pu_p2.id IS NULL OR UPPER(pu_p2.role) IN ${TC_ROLE_SQL}) ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            NULLIF(l.credit_manager_id, ''),
            NULLIF(l.reviewed_by, ''),
            NULLIF(cam.cam_owner, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            NULLIF(l.sanction_manager_id, ''),
            ''
          ) AS sanction_officer,
          COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name IN ('ACCOUNTANT', 'ACCOUNTS') OR pl.action LIKE '%DISBURS%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS accounts_officer,
          COALESCE(
            pu_col.name,
            (SELECT copl.user_name FROM collection_panel_logs copl WHERE copl.lead_id = l.id AND copl.user_name IS NOT NULL AND copl.user_name != '' AND copl.user_name != 'System' ORDER BY copl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.collection_agent, ''),
            ''
          ) AS collection_officer,
          COALESCE(NULLIF(u.state, ''), NULLIF(l.work_state, ''), NULLIF(u.work_state, ''), '') AS state,
          COALESCE(NULLIF(u.city, ''), NULLIF(l.work_city, ''), NULLIF(u.work_city, ''), '') AS city,
          CASE
            WHEN l.status = 'NEW_LEAD' OR l.status IS NULL OR l.status = 'NEW' THEN 'LEAD-NEW'
            WHEN l.status = 'IN_PROCESS' THEN 'LEAD-IN PROCESS'
            WHEN l.status = 'SANCTIONED' THEN 'SANCTION'
            WHEN l.status = 'DISBURSED' THEN 'DISBURSED'
            WHEN l.status = 'REJECTED' THEN 'REJECT'
            ELSE UPPER(l.status)
          END AS status,
          l.created_at AS initiated_date,
          UPPER(COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl LEFT JOIN panel_users pu_p2 ON pl.panel_user_id = pu_p2.id WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' AND (pu_p2.id IS NULL OR UPPER(pu_p2.role) IN ${TC_ROLE_SQL}) ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS screen_by,
          COALESCE(
            (SELECT tpl.created_at FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id ORDER BY tpl.id ASC LIMIT 1),
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER') ORDER BY pl.id ASC LIMIT 1),
            l.credit_assigned_at,
            l.created_at
          ) AS screener_assign_date,
          CAST(COALESCE(NULLIF(cam.loan_recommended, 0), NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.approved_amount, 0), l.requested_amount, 0) AS DECIMAL(15,2)) AS screener_recommended,
          UPPER(COALESCE(
            pu_cm.name,
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.reviewed_by, ''),
            ''
          )) AS sanction_by,
          COALESCE(
            (SELECT cpl.created_at FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id ORDER BY cpl.id ASC LIMIT 1),
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id ASC LIMIT 1),
            l.sanction_assigned_at,
            l.credit_assigned_at,
            cam.created_at,
            l.updated_at
          ) AS sanction_assign_date,
          CAST(COALESCE(NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) AS sanction_recommended,
          UPPER(COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            NULLIF(l.reviewed_by, ''),
            ''
          )) AS sanction_approved_by,
          COALESCE(
            (SELECT pl.created_at 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
             ORDER BY pl.id DESC LIMIT 1),
            l.sanction_assigned_at,
            cam.created_at
          ) AS sanction_approved_date,
          COALESCE(cam.created_at, l.credit_assigned_at) AS cam_save_datetime,
          CASE 
            WHEN l.status IN ('APPROVED', 'DISBURSED', 'ACTIVE', 'SANCTIONED') THEN 'YES'
            ELSE ''
          END AS customer_acceptance,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTS' OR pl.action LIKE '%DISBURS%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS disbursal_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'ACCOUNTS' OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            ln.disbursement_date,
            l.disbursement_date
          ) AS disbursal_assign_date,
          CAST(COALESCE(NULLIF(cam.net_disbursed_amount, 0), NULLIF(d.amount, 0), NULLIF(l.disbursed_amount, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) AS disbursal_recommended,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%DISBURS%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS disbursal_approved_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, l.disbursement_date, la.disbursed_on) AS final_disbursed_date,
          COALESCE(l.rejection_reason, '') AS rejected_reason,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN panel_users pu_col ON pu_col.id = NULLIF(l.collection_agent, '')
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_loan_id FROM loans GROUP BY lead_id
        ) ln_max ON (ln_max.lead_id = l.id OR ln_max.lead_id = l.lead_number)
        LEFT JOIN loans ln ON ln.id = ln_max.max_loan_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_la_id FROM loan_accounts GROUP BY lead_id
        ) la_max ON la_max.lead_id = l.id
        LEFT JOIN loan_accounts la ON la.id = la_max.max_la_id
        LEFT JOIN (
          SELECT user_id, MAX(id) as max_pan_id FROM pan_card_details GROUP BY user_id
        ) pan_max ON pan_max.user_id = u.id
        LEFT JOIN pan_card_details pan ON pan.id = pan_max.max_pan_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
        ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
        LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_crd_id FROM credit_report_details GROUP BY lead_id
        ) crd_max ON crd_max.lead_id = l.id
        LEFT JOIN credit_report_details crd ON crd.id = crd_max.max_crd_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_uan_id FROM uan_details GROUP BY lead_id
        ) uan_max ON uan_max.lead_id = l.id
        LEFT JOIN uan_details uan ON uan.id = uan_max.max_uan_id
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE 1=1
      `;

      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeTot = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeTot) {
        sql += ` AND DATE(l.created_at) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s, s);
      }
      sql += ` GROUP BY l.id ORDER BY l.id DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const inc = Number(r.monthly_income) || 0;
        const applied = Number(r.loan_applied) || 0;
        const rec = Number(r.loan_recommended) || 0;
        const fee = Number(r.admin_fee) || 0;
        const repay = Number(r.repayment_amount) || 0;
        const oblg = Number(r.obligations) || 0;
        const scrRec = Number(r.screener_recommended) || 0;
        const sncRec = Number(r.sanction_recommended) || 0;
        const dsbRec = Number(r.disbursal_recommended) || 0;
        totalAmount += applied;

        let sanctionOfficerName = r.sanction_officer;
        if (sanctionOfficerName) {
          const norm = String(sanctionOfficerName).trim().toLowerCase();
          if (norm.includes('mohd azad') || norm.includes('kaif ali') || norm.includes('trishita nandy')) {
            sanctionOfficerName = '';
          }
        }
        let sanctionApprovedBy = r.sanction_approved_by;
        if (sanctionApprovedBy) {
          const normApp = String(sanctionApprovedBy).trim().toLowerCase();
          if (normApp.includes('mohd azad') || normApp.includes('kaif ali') || normApp.includes('trishita nandy')) {
            sanctionApprovedBy = '';
          }
        }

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
          rec > 0 ? rec : '',
          fee > 0 ? fee : '',
          r.tenure || '',
          r.interest || '',
          repay > 0 ? repay : '',
          formatMdy(r.repayment_date),
          r.cibil || '',
          oblg > 0 ? oblg : '',
          r.lead_source || '',
          r.utm_source || '',
          r.utm_campaign || '',
          formatMdy(r.dob),
          r.gender || '',
          toTitleCase(r.branch),
          toTitleCase(r.branch_manager),
          toTitleCase(r.team_leader),
          toTitleCase(r.telecaller_name),
          toTitleCase(r.credit_manager),
          toTitleCase(sanctionOfficerName),
          toTitleCase(r.accounts_officer),
          toTitleCase(r.collection_officer),
          toTitleCase(r.state),
          toTitleCase(r.city),
          r.status || '',
          formatMdyTime(r.initiated_date),
          r.screen_by || '',
          formatMdyTime(r.screener_assign_date),
          scrRec > 0 ? scrRec : '',
          r.sanction_by || '',
          formatMdyTime(r.sanction_assign_date),
          sncRec > 0 ? sncRec : '',
          sanctionApprovedBy || '',
          formatMdyTime(r.sanction_approved_date),
          formatMdyTime(r.cam_save_datetime),
          r.customer_acceptance || '',
          r.disbursal_by || '',
          formatMdyTime(r.disbursal_assign_date),
          dsbRec > 0 ? dsbRec : '',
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.current_address, u.city, '') AS address,
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(u.state, l.work_state, '') AS state,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
          CAST(COALESCE(la.outstanding, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
          CASE 
            WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
            ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
          END AS dpd_status,
          'Section 138 / Section 25 NIA Notice' AS notice_type,
          COALESCE(la.due_date, ln.maturity_date) AS due_date,
          CASE WHEN l.status IN ('OVERDUE', 'Overdue') THEN 'Overdue' ELSE 'Active' END AS status,
          COALESCE(l.reviewed_by, '') AS agent,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.phone = l.mobile)
        LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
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
          COALESCE(u.state, '') AS state_name,
          COALESCE(u.city, '') AS city_name,
          COALESCE(
            ln.loan_account_number, 
            la.id, 
            l.loan_id,
            l.lead_number,
            ''
          ) AS loan_no,
          UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
          UPPER(COALESCE(u.pan_number, l.pan_number, '')) AS pancard,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(d.disbursed_at, ln.disbursement_date, l.disbursement_date, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, l.repayment_date) AS loan_repay_date,
          COALESCE(p.payment_date, lr.payment_time, l.updated_at, ln.updated_at) AS date_of_receive,
          'CLOSED' AS loan_status,
          UPPER(COALESCE(p.payment_method, lr.payment_method, '')) AS payment_mode,
          CAST(COALESCE(NULLIF(p.discount_amount, 0), ln.discount_amount, 0) + COALESCE(NULLIF(p.waiver_amount, 0), ln.waiver_amount, 0) AS DECIMAL(15,2)) AS discount,
          CAST(COALESCE(p.amount, lr.amount, GREATEST(0, COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) - (COALESCE(NULLIF(p.discount_amount, 0), ln.discount_amount, 0) + COALESCE(NULLIF(p.waiver_amount, 0), ln.waiver_amount, 0)))) AS DECIMAL(15,2)) AS total_received_amount,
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
          COALESCE(p.transaction_reference, lr.bank_reference, lr.razorpay_payment_id, '') AS refrence_number,
          UPPER(COALESCE(p.remarks, '')) AS remark,
          'NO' AS noc,
          '' AS noc_sent_by,
          '' AS noc_sent_datetime
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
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
          r.remark || '',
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
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(cam.tenure_days, 30) AS tenure_days,
          COALESCE(cam.roi_daily_percent, '1.0') AS roi_percent,
          CAST(COALESCE(cam.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
          COALESCE(cba.bank_name, u.bank_name, '') AS bank_name,
          COALESCE(cba.account_number, u.account_number, '') AS account_no,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS ifsc_code,
          COALESCE(l.current_stage, 'ACCOUNTS') AS stage,
          COALESCE(l.status, 'SENT_TO_ACCOUNTS') AS lead_status,
          COALESCE(l.reviewed_by, 'Accounts Team') AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN customer_bank_accounts cba ON cba.user_id = l.user_id
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(u.state, l.work_state, '') AS state,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
          CAST(COALESCE(cam.interest_amount, l.waiver_amount, 0) AS DECIMAL(15,2)) AS waived_amount,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_paid,
          0 AS outstanding,
          COALESCE(l.reviewed_by, '') AS approver,
          'Full & Final Settlement Granted' AS settlement_remarks,
          'Settled & Closed' AS status,
          COALESCE(l.updated_at, l.created_at) AS settlement_date
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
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
        'Branch',
        'Branch Manager',
        'Team Leader (TL)',
        'Telecaller',
        'Credit Manager',
        'Sanction Officer',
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
        'Net Disbursal (₹)',
        'Total Repayable (₹)',
        'CIBIL / CRIF Score',
        'Current Stage',
        'Decision Status',
        'Sourcing Channel',
        'Underwriter / Reviewer',
        'Sanction Date (IST)'
      ];
      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), '') AS branch,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' ORDER BY tpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent OR pu.name = l.assigned_to LIMIT 1),
            NULLIF(l.assigned_to, ''),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id OR pu.name = l.credit_assigned_to LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            NULLIF(cam.cam_owner, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            ''
          ) AS sanction_officer,
          COALESCE(NULLIF(u.city, ''), NULLIF(l.work_city, ''), '') AS city,
          COALESCE(NULLIF(u.state, ''), NULLIF(l.work_state, ''), '') AS state,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(NULLIF(u.monthly_income, 0), NULLIF(l.monthly_income, 0), (SELECT MAX(sc.amount) FROM salary_credits sc WHERE sc.lead_id = l.id OR sc.user_id = l.user_id), cam.avg_median_salary, cam.appraised_salary, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(NULLIF(ln.principal_amount, 0), NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), '') AS tenure_days,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi_percent,
          CAST(COALESCE(NULLIF(cam.processing_fee, 0), NULLIF(cam.admin_fee, 0), NULLIF(ln.fees_amount, 0), NULLIF(l.processing_fee, 0), 0) AS DECIMAL(15,2)) AS processing_fee,
          CAST(COALESCE(NULLIF(cam.gst_on_processing_fee, 0), 0) AS DECIMAL(15,2)) AS gst_amount,
          CAST(COALESCE(NULLIF(cam.net_disbursed_amount, 0), NULLIF(ln.principal_amount, 0), NULLIF(l.disbursed_amount, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) AS net_disbursed,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS total_repayable,
          COALESCE(NULLIF(l.crif_score, 0), NULLIF(l.cibil_score, 0), NULLIF(crd.score, 0), NULLIF(crd.cibil_score, 0), NULLIF(crd.crif_score, 0), NULLIF(crd.experian_score, 0), NULLIF(cam.cibil_score, 0), '') AS bureau_score,
          COALESCE(l.current_stage, 'SANCTION') AS current_stage,
          COALESCE(l.status, 'SANCTIONED') AS status,
          UPPER(COALESCE(l.source, '')) AS source,
          COALESCE(
            pu_cm.name,
            (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
            NULLIF(cam.cam_owner, ''),
            ''
          ) AS reviewer,
          COALESCE(COALESCE(l.sanction_assigned_at, cam.created_at, l.updated_at), cam.created_at, l.updated_at) AS sanction_date
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_loan_id FROM loans GROUP BY lead_id
        ) ln_max ON (ln_max.lead_id = l.id OR ln_max.lead_id = l.lead_number)
        LEFT JOIN loans ln ON ln.id = ln_max.max_loan_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
        ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
        LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_crd_id FROM credit_report_details GROUP BY lead_id
        ) crd_max ON crd_max.lead_id = l.id
        LEFT JOIN credit_report_details crd ON crd.id = crd_max.max_crd_id
        WHERE (
          l.current_stage IN ('SANCTION', 'SANCTION_APPROVED', 'DISBURSED', 'SANCTIONED') 
          OR l.status IN ('SANCTIONED', 'SANCTION', 'DISBURSED')
          OR cam.id IS NOT NULL
        )
      `;
      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeTotSanc = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeTotSanc) {
        sql += ` AND DATE(COALESCE(COALESCE(l.sanction_assigned_at, cam.created_at, l.updated_at), cam.created_at, l.updated_at)) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (isRepeatFilter) {
        sql += ` AND (COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != ''))`;
      }
      if (isFreshFilter) {
        sql += ` AND (COALESCE(l.is_reloan, 0) = 0 AND (l.reloan_cycle IS NULL OR l.reloan_cycle = 0 OR l.reloan_cycle = '0' OR l.reloan_cycle = ''))`;
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` GROUP BY l.id ORDER BY COALESCE(COALESCE(l.sanction_assigned_at, cam.created_at, l.updated_at), cam.created_at, l.updated_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const sancAmt = Number(r.sanctioned_amount) || 0;
        totalAmount += sancAmt;

        let sanctionOfficerName = r.sanction_officer;
        if (sanctionOfficerName) {
          const norm = String(sanctionOfficerName).trim().toLowerCase();
          if (norm.includes('mohd azad') || norm.includes('kaif ali') || norm.includes('trishita nandy')) {
            sanctionOfficerName = '';
          }
        }

        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email, 
          r.pan_number,
          toTitleCase(r.branch),
          toTitleCase(r.branch_manager),
          toTitleCase(r.team_leader),
          toTitleCase(r.telecaller_name),
          toTitleCase(r.credit_manager),
          toTitleCase(sanctionOfficerName),
          toTitleCase(r.city),
          toTitleCase(r.state),
          toTitleCase(r.employer),
          fmtINR(r.monthly_income),
          fmtINR(r.requested_amount), 
          fmtINR(sancAmt), 
          r.tenure_days ? r.tenure_days + ' Days' : '', 
          r.roi_percent ? (String(r.roi_percent).includes('%') ? r.roi_percent : r.roi_percent + '%') : '', 
          fmtINR(r.processing_fee),
          fmtINR(r.gst_amount),
          fmtINR(r.net_disbursed),
          fmtINR(r.total_repayable),
          String(r.bureau_score || ''),
          r.current_stage || '',
          r.status || '',
          r.source || '',
          r.reviewer || '',
          fmtDateIST(r.sanction_date)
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
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.pincode, '') AS pincode,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          COALESCE(l.source, 'Direct') AS source,
          COALESCE(l.cibil_score, l.crif_score, '') AS bureau_score,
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
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          COALESCE(l.source, l.campaign, 'Direct Web') AS source_channel,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          CASE WHEN l.existing_loan = '1' THEN 'Repeat Borrower' ELSE 'Fresh Borrower' END AS borrower_profile,
          COALESCE(l.cibil_score, l.crif_score, '') AS bureau_score,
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
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(u.state, '') AS state,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, 'TELECALLER') AS stage,
          COALESCE(l.status, 'NEW_LEAD') AS lead_status,
          CASE WHEN l.existing_loan = '1' THEN 'Repeat Borrower' ELSE 'Fresh Borrower' END AS borrower_profile,
          COALESCE(l.source, 'Direct') AS source,
          COALESCE(l.cibil_score, l.crif_score, '') AS bureau_score,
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
          COALESCE(l.name, u.name, '') AS customer_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.city, '') AS city,
          COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) AS disbursed_on,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
          CAST(COALESCE(c.processing_fee, 0) AS DECIMAL(15,2)) AS processing_fee,
          CAST(COALESCE(c.gst_on_processing_fee, 0) AS DECIMAL(15,2)) AS gst_amount,
          CAST(COALESCE(d.amount, ln.principal_amount, c.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
          CAST(COALESCE(ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
          CAST(COALESCE(la.total_paid, 0) AS DECIMAL(15,2)) AS total_paid,
          CAST(COALESCE(la.outstanding, ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
          COALESCE(cba.bank_name, u.bank_name, '') AS bank_name,
          COALESCE(cba.account_number, u.account_number, '') AS bank_account_no,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
          COALESCE(
            NULLIF(la.bank_utr, ''),
            (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS bank_utr,
          CONCAT('TALLY-DR-', l.id) AS tally_code,
          COALESCE(l.status, 'DISBURSED') AS status,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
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
        'Branch',
        'Branch Manager',
        'Team Leader (TL)',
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
        'Telecaller',
        'Credit Manager',
        'Sanction Officer',
        'Disbursal Officer',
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
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), '') AS branch,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(
            pu_tc.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent OR pu.name = l.assigned_to LIMIT 1),
            NULLIF(l.assigned_to, ''),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id OR pu.name = l.credit_assigned_to LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            ''
          ) AS sanction_officer,
          COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name IN ('ACCOUNTANT', 'ACCOUNTS') OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS accounts_officer,
          COALESCE(
            pu_col.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.collection_agent, ''),
            ''
          ) AS collection_officer,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
            ELSE 'NEW'
          END AS user_type,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS repayment_amount,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(la.tenure, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.disbursement_date, l.created_at) AS disbursal_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS repayment_date,
          coll.payment_date AS date_of_received,
          UPPER(COALESCE(ln.status, l.status, la.status, '')) AS status,
          UPPER(COALESCE(coll.payment_method, '')) AS payment_mode,
          CAST(COALESCE(coll.discount_amount, 0) + COALESCE(coll.waiver_amount, 0) + COALESCE(ln.discount_amount, 0) AS DECIMAL(15,2)) AS discount,
          UPPER(COALESCE(
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            NULLIF(l.collection_agent, ''),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          )) AS collection_executive,
          coll.created_at AS collection_executive_payment_created_on,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%CLOSE%' OR pl.action LIKE '%VERIF%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = coll.created_by LIMIT 1),
            ''
          )) AS closer_verified_by,
          COALESCE(ln.updated_at, l.updated_at, coll.created_at) AS closure_payment_updated,
          UPPER(COALESCE(coll.remarks, '')) AS remarks,
          COALESCE(coll.transaction_reference, '') AS reference_no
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
            0 AS waiver_amount
          FROM loan_repayments lr
          LEFT JOIN loans ln2 ON lr.loan_id = ln2.id
          LEFT JOIN leads l2 ON ln2.lead_id = l2.id
          WHERE lr.status IN ('SUCCESS', 'PAID', 'COMPLETED')
        ) coll
        LEFT JOIN leads l ON l.id = coll.lead_id
        LEFT JOIN loans ln ON (ln.id = coll.loan_id OR ln.lead_id = l.id)
        LEFT JOIN users u ON (u.id = l.user_id OR u.id = ln.user_id)
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN panel_users pu_col ON pu_col.id = NULLIF(l.collection_agent, '')
        LEFT JOIN (
          SELECT lead_id, id, loan_account_number, phone, borrower, principal, total_repayable, tenure, disbursed_on, due_date, status, total_paid, outstanding, bank_utr,
                 ROW_NUMBER() OVER (PARTITION BY lead_id ORDER BY id DESC) as rn
          FROM loan_accounts
        ) la ON la.lead_id = l.id AND la.rn = 1
        LEFT JOIN (
          SELECT lead_id, user_id, risk_profile, appraised_salary, loan_approved, loan_amount, tenure_days, roi_daily_percent, roi_percent, processing_fee, admin_fee, gst_on_processing_fee, net_disbursed_amount, total_amount_payable, cibil_score, cam_owner, repay_date, disbursal_date, documentation_charges, other_charges, insurance_charges, interest_amount, avg_median_salary, created_at,
                 ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
          FROM cam_details
        ) cam ON (cam.rn = 1 AND (cam.lead_id = l.id OR cam.lead_id = l.lead_number))
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE 1=1
      `;

      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeColl = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeColl) {
        sql += ` AND DATE(coll.payment_date) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR coll.transaction_reference LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s);
      }
      sql += ` ORDER BY coll.payment_date DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const lnAmt = Number(r.loan_amount) || 0;
        const repAmt = Number(r.repayment_amount) || 0;
        const disc = Number(r.discount) || 0;
        totalAmount += repAmt;

        let sanctionOfficerName = r.sanction_officer;
        if (sanctionOfficerName) {
          const norm = String(sanctionOfficerName).trim().toLowerCase();
          if (norm.includes('mohd azad') || norm.includes('kaif ali') || norm.includes('trishita nandy')) {
            sanctionOfficerName = '';
          }
        }

        return [
          r.lead_id || '',
          r.loan_no || '',
          toTitleCase(r.branch),
          toTitleCase(r.branch_manager),
          toTitleCase(r.team_leader),
          r.customer_name || '',
          r.user_type || 'NEW',
          lnAmt,
          repAmt,
          r.roi || '',
          r.tenure || '',
          formatMdy(r.disbursal_date),
          formatMdy(r.repayment_date),
          formatMdyTime(r.date_of_received),
          r.status || '',
          r.payment_mode || '',
          disc,
          toTitleCase(r.telecaller_name),
          toTitleCase(r.credit_manager),
          toTitleCase(sanctionOfficerName),
          toTitleCase(r.accounts_officer),
          r.collection_executive || '',
          formatMdyTime(r.collection_executive_payment_created_on),
          r.closer_verified_by || '',
          formatMdyTime(r.closure_payment_updated),
          r.remarks || '',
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
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(u.state, l.work_state, '') AS state,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.disbursement_date, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS loan_repay_date,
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
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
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
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(u.state, l.work_state, '') AS state,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.disbursement_date, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS loan_repay_date,
          CAST(COALESCE(coll.amount, 0) AS DECIMAL(15,2)) AS received_amount,
          COALESCE(coll.payment_date, coll.created_at) AS date_of_received,
          UPPER(COALESCE(ln.status, l.status, la.status, 'CLOSED')) AS loan_status,
          UPPER(COALESCE(coll.payment_method, '')) AS payment_mode,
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
          UPPER(COALESCE(coll.remarks, '')) AS collection_remarks,
          UPPER(CASE
            WHEN ln.status IN ('CLOSED', 'COMPLETED', 'SETTLED', 'PAID') OR l.status IN ('Closed', 'CLOSED', 'COMPLETED', 'Completed', 'SETTLED', 'PAID') THEN 'CLOSED'
            ELSE COALESCE(ln.status, l.status, 'CLOSED')
          END) AS closure_remark,
          COALESCE(coll.payment_type, '') AS collection_type,
          0 AS noc,
          UPPER(COALESCE(l.source, '')) AS source,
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
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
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
          r.collection_remarks || '',
          r.closure_remark || 'CLOSED',
          r.collection_type || '',
          0,
          r.source || '',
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
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(u.state, l.work_state, '') AS state,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.disbursement_date, l.created_at) AS loan_disburse_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS loan_repay_date,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            l.reviewed_by,
            ''
          )) AS sanction_by,
          UPPER(COALESCE(NULLIF(l.source, ''), '')) AS source,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(u.phone, u.reference1_phone, u.reference2_phone, '') AS alternate_mobile,
          COALESCE(l.email, u.email, '') AS email,
          COALESCE(u.official_email, '') AS alternate_email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (
          d.disbursed_at IS NOT NULL
          OR (la.id IS NOT NULL AND (la.status NOT IN ('APPROVED', 'CANCELLED', 'REJECTED') OR COALESCE(la.bank_disbursed_amount, 0) > 0 OR COALESCE(la.total_paid, 0) > 0))
          OR l.status IN ('DISBURSED', 'ACTIVE')
          OR (ln.id IS NOT NULL AND ln.status IN ('DISBURSED', 'ACTIVE') AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'))
        )
        AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL AND COALESCE(la.bank_disbursed_amount, 0) = 0 AND COALESCE(la.total_paid, 0) = 0)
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
          r.source || '',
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
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), u.state, u.city, '') AS branch,
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(la.tenure, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.disbursement_date, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS repayment_date,
          UPPER(COALESCE(ln.status, l.status, la.status, 'DISBURSED')) AS disbursement_status,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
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
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (
          d.disbursed_at IS NOT NULL
          OR (la.id IS NOT NULL AND (la.status NOT IN ('APPROVED', 'CANCELLED', 'REJECTED') OR COALESCE(la.bank_disbursed_amount, 0) > 0 OR COALESCE(la.total_paid, 0) > 0))
          OR l.status IN ('COLLECTION', 'DEFAULT', 'OVERDUE')
          OR (ln.id IS NOT NULL AND ln.status NOT IN ('PENDING', 'CANCELLED') AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'))
        )
        AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL AND COALESCE(la.bank_disbursed_amount, 0) = 0 AND COALESCE(la.total_paid, 0) = 0)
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

    // 20.55 OFFICIAL DISBURSEMENT REPORT (Exact GST-Split 19-Column Format)
    else if (reportId === 'DISBURSEMENT_REPORT') {
      headers = [
        'Loan No.',
        'State Type',
        'State Name',
        'Customer Name',
        'Mob No',
        'Loan Amount',
        'Disbursed Amount',
        'Admin Fee',
        'Admin Fee GST',
        'Total Admin Fee',
        'IGST',
        'CGST',
        'SGST',
        'Processing Fee',
        'Tenure',
        'ROI(%)',
        'Loan Repay Amount',
        'Disbursement Date',
        'Repayment Date'
      ];

      const dbRows = await fetchDisbursedRegisterRows('disbursal');
      const loanMetricsMap = await buildCollectionLoanMetricsMap(dbRows);
      rows = dbRows.map((r, idx) => {
        const m = loanMetricsMap.get(idx) || {};
        const sanctionedAmt = m.sanctionedAmount ?? (Number(r.loan_amount) || 0);
        const netDisbursed = m.netDisbursed ?? 0;
        const adminFee = m.processingFee ?? (Number(r.admin_fee) || 0);
        const taxGst = m.taxGst ?? 0;
        const totalAdminFee = m.totalFeeAndTax ?? Math.round((adminFee + taxGst) * 100) / 100;
        const repayAmt = m.repayAmt ?? (Number(r.loan_repay_amount) || 0);

        const rawState = String(r.state_name || '').trim();
        const stateDisplay = rawState ? toTitleCase(rawState) : '—';
        const isDelhi = /(^|\b)(new\s*)?delhi(\b|$)|nct\s*of\s*delhi/i.test(rawState);
        const stateType = rawState ? (isDelhi ? 'Intra-State' : 'Inter-State') : 'Inter-State';
        const igst = isDelhi ? 0 : Math.round(taxGst * 100) / 100;
        const cgst = isDelhi ? Math.round((taxGst / 2) * 100) / 100 : 0;
        const sgst = isDelhi ? Math.round((taxGst - cgst) * 100) / 100 : 0;
        const processingFee = adminFee;

        const tenureVal = r.tenure !== '' && r.tenure !== null && r.tenure !== undefined ? Number(r.tenure) || r.tenure : '';
        const roiVal = m.roiDisplay ? (Number(m.roiDisplay) || m.roiDisplay) : (Number(r.roi) || 1);

        totalAmount += sanctionedAmt;

        return [
          m.loanNoDisplay || r.loan_no || '',
          stateType,
          stateDisplay,
          (r.customer_name || '').toUpperCase(),
          r.mobile || '',
          sanctionedAmt,
          netDisbursed,
          adminFee,
          taxGst,
          totalAdminFee,
          igst,
          cgst,
          sgst,
          processingFee,
          tenureVal,
          roiVal,
          repayAmt,
          formatDdMmYyyy(r.disbursement_date, '/'),
          formatDdMmYyyy(r.repayment_date, '/')
        ];
      });
    }

    // 20.6 INSTITUTIONAL COLLECTION DISBURSEMENT & RECOVERY REGISTER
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
        'Sanctioned Amount',
        'Processing Fee',
        'Tax / GST (18%)',
        'Total Fee with GST',
        'Net Disbursed Amount',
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
        'Settlement Amount',
        'Waiver / Discount Amount',
        'Penal Charges',
        'Total Outstanding',
        'DPD',
        'Settlement / Closure Date',
        'Settlement Remarks',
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
        'Alternate Email',
        'Reference 1 Name',
        'Reference 1 Number',
        'Reference 2 Name',
        'Reference 2 Number',
        'RM Reference 1 Name',
        'RM Reference 1 Number',
        'RM Reference 2 Name',
        'RM Reference 2 Number',
        'RM Other References',
        'CIBIL / CRIF Reference Name',
        'CIBIL Numbers',
        'CRIF Numbers'
      ];

      const dbRows = await fetchDisbursedRegisterRows('collection');
      const [contactEnrichmentMap, loanMetricsMap] = await Promise.all([
        buildCollectionContactEnrichment(dbRows),
        buildCollectionLoanMetricsMap(dbRows)
      ]);
      rows = dbRows.map((r, idx) => {
        const m = loanMetricsMap.get(idx) || {};
        const amt = m.loanAmount ?? (Number(r.loan_amount) || 0);
        const sanctionedAmt = m.sanctionedAmount ?? amt;
        const adminFee = m.processingFee ?? (Number(r.admin_fee) || 0);
        const taxGst = m.taxGst ?? 0;
        const totalFeeAndTax = m.totalFeeAndTax ?? (adminFee + taxGst);
        const netDisbursed = m.netDisbursed ?? 0;
        const repayAmt = m.repayAmt ?? (Number(r.loan_repay_amount) || 0);
        const salaryAmt = Number(r.salary_amount) || 0;
        const contactInfo = contactEnrichmentMap.get(`${Number(r.lead_id) || 0}_${Number(r.raw_user_id) || 0}`) || {};
        totalAmount += sanctionedAmt;

        return [
          r.lead_id || '',
          r.customer_id || '',
          toTitleCase(r.branch_name),
          (r.pan_number || '').toUpperCase(),
          m.loanNoDisplay || r.loan_no || '',
          (r.customer_name || '').toUpperCase(),
          (r.gender || '').toUpperCase(),
          amt > 0 ? amt : '',
          sanctionedAmt > 0 ? sanctionedAmt : '',
          adminFee > 0 ? adminFee : '',
          taxGst > 0 ? taxGst : 0,
          totalFeeAndTax > 0 ? totalFeeAndTax : '',
          netDisbursed > 0 ? netDisbursed : '',
          r.tenure || '',
          m.roiDisplay || r.roi || '',
          repayAmt > 0 ? repayAmt : '',
          formatMdy(r.disbursement_date),
          formatMdy(r.repayment_date),
          (r.permanent_address || '').toUpperCase(),
          (r.company_name || '').toUpperCase(),
          (r.office_address || '').toUpperCase(),
          r.pincode || '',
          (r.residence_type || '').toUpperCase(),
          r.mode_of_payment || 'Online',
          r.company_bank_account_number || '',
          formatMdy(r.dob),
          r.cibil_score ? Number(r.cibil_score) : '',
          r.customer_bank_account_number || '',
          (r.customer_bank_name || '').toUpperCase(),
          (r.customer_bank_ifsc || '').toUpperCase(),
          r.refrence_no_of_disbursement || '',
          (m.finalStatus || r.disbursement_status || 'DISBURSED').toUpperCase(),
          m.settlementAmount > 0 ? m.settlementAmount : 0,
          m.waiverDiscountAmount > 0 ? m.waiverDiscountAmount : 0,
          m.penalCharges > 0 ? m.penalCharges : 0,
          m.totalOutstanding > 0 ? m.totalOutstanding : 0,
          m.dpd > 0 ? m.dpd : 0,
          m.settlementDate ? formatMdy(m.settlementDate) : '',
          m.settlementRemarks || '',
          r.repeat_type || 'NEW',
          formatMdy(r.lead_initiated_date),
          formatMdyTime(r.lead_initiated_datetime),
          (r.risk_profile || '').toUpperCase(),
          (r.sanctioned_by || '').toUpperCase(),
          (r.approved_by || '').toUpperCase(),
          formatMdyTime(r.sanction_date),
          (r.loan_initiated_by || '').toUpperCase(),
          formatMdyTime(r.loan_initiated_date),
          (r.loan_disbursed_by || '').toUpperCase(),
          formatMdyTime(r.final_disbursed_date),
          r.utm_source || '',
          formatDdMmYyyy(r.salary_date),
          salaryAmt > 0 ? salaryAmt : '',
          (r.lead_source || '').toUpperCase(),
          (r.emp_designation || '').toUpperCase(),
          (r.emp_department || '').toUpperCase(),
          (r.emp_sector || '').toUpperCase(),
          r.emp_website || '',
          r.mobile || '',
          r.alternate_mobile || '',
          (r.email || '').toUpperCase(),
          (r.alternate_email || '').toUpperCase(),
          contactInfo.ref1Name || '',
          contactInfo.ref1Number || '',
          contactInfo.ref2Name || '',
          contactInfo.ref2Number || '',
          contactInfo.rmRef1Name || '',
          contactInfo.rmRef1Number || '',
          contactInfo.rmRef2Name || '',
          contactInfo.rmRef2Number || '',
          contactInfo.rmOtherRefs || '',
          contactInfo.bureauRefName || '',
          contactInfo.cibilNumbers || '',
          contactInfo.crifNumbers || ''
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
            COALESCE(u.name, la.borrower, l.name, '') AS borrower_name,
            COALESCE(u.mobile_number, la.phone, l.mobile, '') AS mobile_number,
            COALESCE(u.email, l.email, la.email, '') AS email,
            COALESCE(u.city, '') AS city,
            COALESCE(u.state, '') AS state,
            COALESCE(u.employer_name, '') AS employer,
            CAST(COALESCE(la.principal, ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS principal_amount,
            CAST(COALESCE(la.total_repayable, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            CAST(COALESCE(lr.amount, p.amount, col.amount_received, la.total_paid, 0) AS DECIMAL(15,2)) AS collected_amount,
            CAST(COALESCE(la.outstanding, ln.total_payable, 0) AS DECIMAL(15,2)) AS outstanding,
            CASE 
              WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
              ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
            END AS dpd_status,
            COALESCE(lr.payment_method, p.payment_method, col.payment_method, 'Online / UPI') AS payment_mode,
            COALESCE(lr.bank_reference, lr.razorpay_payment_id, p.transaction_reference, la.bank_utr, '') AS bank_utr,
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
          LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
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
            r.borrower_name || '', 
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
            COALESCE(la.borrower, u.name, l.name, '') AS customer_name,
            COALESCE(la.phone, u.mobile_number, l.mobile, '') AS mobile,
            COALESCE(u.email, l.email, la.email, '') AS email,
            COALESCE(u.city, '') AS city,
            COALESCE(u.state, '') AS state,
            COALESCE(u.employer_name, '') AS employer,
            CAST(COALESCE(la.principal, ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS principal_amount,
            CAST(COALESCE(la.total_repayable, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            CAST(COALESCE(la.outstanding, ln.total_payable, cam.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS outstanding,
            CASE 
              WHEN DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())) <= 0 THEN 'Current (0 DPD)'
              ELSE CONCAT('DPD ', DATEDIFF(CURDATE(), COALESCE(la.due_date, ln.maturity_date, CURDATE())))
            END AS dpd_status,
            COALESCE(la.status, l.status, 'Active') AS status,
            COALESCE(la.assigned_agent, pu.name, 'Collection Team') AS agent,
            COALESCE(la.due_date, ln.maturity_date, '') AS due_date,
            COALESCE(la.disbursed_on, d.disbursed_at, l.created_at) AS disbursed_on
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-', l.lead_number))
          LEFT JOIN disbursements d ON (d.user_id = l.user_id OR d.user_id = u.id)
          LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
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
            COALESCE(la.borrower, u.name, l.name, '') AS borrower_name,
            COALESCE(la.phone, u.mobile_number, l.mobile, '') AS mobile_number,
            COALESCE(u.email, l.email, la.email, '') AS email,
            COALESCE(u.city, '') AS city,
            COALESCE(u.state, '') AS state,
            COALESCE(u.employer_name, '') AS employer,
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
              ''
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
          LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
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
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.phone = l.mobile)
        LEFT JOIN cam_details cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
        LEFT JOIN customer_bank_accounts cba ON (cba.user_id = l.user_id OR cba.lead_id = l.id)
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (
          d.disbursed_at IS NOT NULL
          OR (la.id IS NOT NULL AND (la.status NOT IN ('APPROVED', 'CANCELLED', 'REJECTED') OR COALESCE(la.bank_disbursed_amount, 0) > 0 OR COALESCE(la.total_paid, 0) > 0))
          OR l.status IN ('DISBURSED', 'ACTIVE', 'CLOSED')
          OR (ln.id IS NOT NULL AND ln.status NOT IN ('PENDING', 'CANCELLED') AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'))
        )
        AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL AND COALESCE(la.bank_disbursed_amount, 0) = 0 AND COALESCE(la.total_paid, 0) = 0)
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
        'Branch Manager',
        'Team Leader (TL)',
        'Telecaller',
        'Credit Manager',
        'Sanction Officer',
        'Accounts / Disbursal',
        'Collection Officer',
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
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), '') AS branch,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(
            pu_tc.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent OR pu.name = l.assigned_to LIMIT 1),
            NULLIF(l.assigned_to, ''),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id OR pu.name = l.credit_assigned_to LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            ''
          ) AS sanction_officer,
          COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name IN ('ACCOUNTANT', 'ACCOUNTS') OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS accounts_officer,
          COALESCE(
            pu_col.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.collection_agent, ''),
            ''
          ) AS collection_officer,
          COALESCE(u.city, b.city, l.work_city, '') AS city,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(ln.loan_account_number, l.loan_id, la.id, l.lead_number, '') AS loan_no,
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(cam.net_disbursed_amount, 0), NULLIF(d.amount, 0), NULLIF(ln.principal_amount, 0), 0) AS DECIMAL(15,2)) AS net_disbursed_amount,
          CAST(COALESCE(NULLIF(cam.admin_fee, 0), NULLIF(cam.processing_fee, 0), NULLIF(ln.fees_amount, 0), NULLIF(l.processing_fee, 0), 0) AS DECIMAL(15,2)) AS admin_fee,
          CAST(COALESCE(cam.documentation_charges, 0.00) AS DECIMAL(15,2)) AS doc_fee_raw,
          CAST(COALESCE(cam.other_charges, 0.00) AS DECIMAL(15,2)) AS ocf_fee_raw,
          CAST(COALESCE(cam.insurance_charges, 0.00) AS DECIMAL(15,2)) AS sc_fee_raw,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(la.tenure, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.disbursement_date, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS repayment_date,
          'Online' AS mode_of_payment,
          '' AS company_bank_account,
          COALESCE(cba.account_number, u.account_number, '') AS customer_bank_account,
          COALESCE(cba.bank_name, u.bank_name, '') AS customer_bank_name,
          COALESCE(cba.ifsc_code, u.ifsc_code, '') AS customer_bank_ifsc,
          COALESCE(la.bank_utr, '') AS refrence_no_of_disbursement,
          'DISBURSED' AS disbursement_status,
          CASE 
            WHEN COALESCE(l.is_reloan, 0) = 1 OR (l.reloan_cycle IS NOT NULL AND l.reloan_cycle != 0 AND l.reloan_cycle != '0' AND l.reloan_cycle != '') THEN 'REPEAT'
            WHEN EXISTS (SELECT 1 FROM loans ln_prev WHERE ln_prev.user_id = l.user_id AND ln_prev.status IN ('DISBURSED', 'CLOSED', 'ACTIVE', 'SETTLED') AND ln_prev.lead_id != l.id) THEN 'REPEAT'
            ELSE 'NEW'
          END AS repeat_type,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%' OR pl.action LIKE '%APPROV%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id LIMIT 1),
            ''
          )) AS sanctioned_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS sanction_date,
          l.created_at AS loan_initiated_date,
          UPPER(COALESCE(cam.risk_profile, '')) AS risk_profile,
          UPPER(COALESCE(l.source, '')) AS lead_source,
          UPPER(COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent LIMIT 1),
            ''
          )) AS screen_by,
          COALESCE(
            (SELECT pl.created_at FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%SANCTION%') ORDER BY pl.id DESC LIMIT 1),
            d.disbursed_at,
            l.created_at
          ) AS sanction_datetime,
          UPPER(COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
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
            ''
          )) AS loan_disbursed_by,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.created_at) AS final_disbursed_date,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile,
          COALESCE(l.email, u.email, '') AS email
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN panel_users pu_col ON pu_col.id = NULLIF(l.collection_agent, '')
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_loan_id FROM loans GROUP BY lead_id
        ) ln_max ON ln_max.lead_id = l.id
        LEFT JOIN loans ln ON ln.id = ln_max.max_loan_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_la_id FROM loan_accounts GROUP BY lead_id
        ) la_max ON la_max.lead_id = l.id
        LEFT JOIN loan_accounts la ON la.id = la_max.max_la_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
        ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
        LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
        LEFT JOIN (
          SELECT COALESCE(lead_id, user_id) as acc_key, MAX(id) as max_cba_id FROM customer_bank_accounts GROUP BY COALESCE(lead_id, user_id)
        ) cba_max ON (cba_max.acc_key = l.id OR cba_max.acc_key = l.user_id)
        LEFT JOIN customer_bank_accounts cba ON cba.id = cba_max.max_cba_id
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (
          d.disbursed_at IS NOT NULL
          OR (la.id IS NOT NULL AND (la.status NOT IN ('APPROVED', 'CANCELLED', 'REJECTED') OR COALESCE(la.bank_disbursed_amount, 0) > 0 OR COALESCE(la.total_paid, 0) > 0))
          OR l.status IN ('DISBURSED', 'ACTIVE', 'CLOSED')
          OR (ln.id IS NOT NULL AND ln.status NOT IN ('PENDING', 'CANCELLED') AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'))
        )
        AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL AND COALESCE(la.bank_disbursed_amount, 0) = 0 AND COALESCE(la.total_paid, 0) = 0)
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
      sql += ` GROUP BY l.id ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        let adminFee = Number(r.admin_fee) || 0;
        let docFee = Number(r.doc_fee_raw) || 0;
        let ocfFee = Number(r.ocf_fee_raw) || 0;
        let scFee = Number(r.sc_fee_raw) || 0;
        let netDisb = Number(r.net_disbursed_amount) || 0;
        let repayAmt = Number(r.loan_repay_amount) || 0;
        totalAmount += amt;

        let sanctionOfficerName = r.sanction_officer;
        if (sanctionOfficerName) {
          const norm = String(sanctionOfficerName).trim().toLowerCase();
          if (norm.includes('mohd azad') || norm.includes('kaif ali') || norm.includes('trishita nandy')) {
            sanctionOfficerName = '';
          }
        }
        let sanctionApprovedBy = r.sanction_approved_by;
        if (sanctionApprovedBy) {
          const normApp = String(sanctionApprovedBy).trim().toLowerCase();
          if (normApp.includes('mohd azad') || normApp.includes('kaif ali') || normApp.includes('trishita nandy')) {
            sanctionApprovedBy = '';
          }
        }

        return [
          r.lead_id || '',                                // 1. Lead Id
          r.customer_id || '',                            // 2. Customer Id
          toTitleCase(r.branch),                          // 3. Branch
          toTitleCase(r.branch_manager),                  // 4. Branch Manager
          toTitleCase(r.team_leader),                     // 5. Team Leader (TL)
          toTitleCase(r.telecaller_name),                 // 6. Telecaller
          toTitleCase(r.credit_manager),                  // 7. Credit Manager
          toTitleCase(sanctionOfficerName),               // 8. Sanction Officer
          toTitleCase(r.accounts_officer),                // 9. Accounts / Disbursal
          toTitleCase(r.collection_officer),              // 10. Collection Officer
          toTitleCase(r.city),                            // 11. City
          (r.pan_number || '').toUpperCase(),             // 12. Pan Number
          r.loan_no || '',                                // 13. Loan No
          (r.customer_name || '').toUpperCase(),          // 14. Customer Name
          amt > 0 ? amt : '',                             // 15. Loan Amount
          netDisb > 0 ? netDisb : '',                     // 16. Net Disbused Amount
          adminFee > 0 ? adminFee : '',                   // 17. Admin Fee
          docFee > 0 ? docFee : '',                       // 18. Doc Fee
          ocfFee > 0 ? ocfFee : '',                       // 19. Ocf Fee
          scFee > 0 ? scFee : '',                         // 20. Sc Fee
          r.tenure || '',                                 // 21. Tenure
          r.roi || '',                                    // 22. ROI
          repayAmt > 0 ? repayAmt : '',                   // 23. Loan Repay Amount
          formatMdy(r.disbursement_date),                 // 24. Disbursement Date
          formatMdy(r.repayment_date),                    // 25. Repayment Date
          r.mode_of_payment || 'Online',                  // 26. Mode Of Payment
          r.company_bank_account || '',                   // 27. Company Bank Account
          r.customer_bank_account || '',                  // 28. Customer Bank Account
          (r.customer_bank_name || '').toUpperCase(),     // 29. Customer Bank Name
          (r.customer_bank_ifsc || '').toUpperCase(),     // 30. Customer Bank IFSC
          r.refrence_no_of_disbursement || '',            // 31. Refrence No Of Disbursement
          r.disbursement_status || 'DISBURSED',           // 32. Disbursement Status
          r.repeat_type || 'NEW',                         // 33. Repeat Type
          (r.sanctioned_by || '').toUpperCase(),          // 34. Sanctioned By
          formatMdyTime(r.sanction_date),                 // 35. Sanction Date
          formatMdyTime(r.loan_initiated_date),           // 36. Loan Initiated Date
          (r.risk_profile || '').toUpperCase(),           // 37. Risk Profile
          (r.lead_source || '').toUpperCase(),            // 38. Lead Source
          (r.screen_by || '').toUpperCase(),              // 39. Screen By
          formatMdyTime(r.sanction_datetime),             // 40. Sanction DateTime
          (sanctionApprovedBy || '').toUpperCase(),       // 41. Sanction Approved By
          (r.loan_initiated_by || '').toUpperCase(),      // 42. Loan Initiated By
          formatMdyTime(r.loan_initiated_datetime),       // 43. Loan Initiated DateTime
          formatMdyTime(r.loan_recommanded_datetime),     // 44. Loan Recommanded DateTime
          (r.loan_disbursed_by || '').toUpperCase(),      // 45. Loan Disbursed By
          formatMdy(r.final_disbursed_date),              // 46. Final Disbursed Date
          r.mobile || '',                                 // 47. Mobile
          r.email || ''                                   // 48. Email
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
          UPPER(COALESCE(u.name, l.name, la.borrower, '')) AS customer_name,
          CAST(COALESCE(ln.principal_amount, cam.loan_amount, l.approved_amount, la.principal, l.requested_amount, 0) AS DECIMAL(15,2)) AS loan_amount,
          CAST(COALESCE(NULLIF(cam.admin_fee, 0), NULLIF(cam.processing_fee, 0), NULLIF(ln.fees_amount, 0), NULLIF(l.processing_fee, 0), 0) AS DECIMAL(15,2)) AS admin_fee,
          COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(la.tenure, 0), NULLIF(l.tenure_days, 0), '') AS tenure,
          COALESCE(NULLIF(cam.roi_daily_percent, ''), NULLIF(cam.roi_percent, ''), NULLIF(ln.interest_rate, ''), NULLIF(l.roi, ''), '') AS roi,
          CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) AS loan_repay_amount,
          COALESCE(d.disbursed_at, ln.disbursement_date, cam.disbursal_date, la.disbursed_on, l.disbursement_date, l.created_at) AS disbursement_date,
          COALESCE(ln.maturity_date, cam.repay_date, la.due_date, l.repayment_date) AS repayment_date,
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
          UPPER(COALESCE(NULLIF(l.source, ''), '')) AS lead_source,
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
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_la_id FROM loan_accounts GROUP BY lead_id
        ) la_max ON la_max.lead_id = l.id
        LEFT JOIN loan_accounts la ON la.id = la_max.max_la_id
        LEFT JOIN (
          SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
        ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
        LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
        LEFT JOIN (
          SELECT COALESCE(lead_id, user_id) as acc_key, MAX(id) as max_cba_id FROM customer_bank_accounts GROUP BY COALESCE(lead_id, user_id)
        ) cba_max ON (cba_max.acc_key = l.id OR cba_max.acc_key = l.user_id)
        LEFT JOIN customer_bank_accounts cba ON cba.id = cba_max.max_cba_id
        LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
        WHERE (
          d.disbursed_at IS NOT NULL
          OR (la.id IS NOT NULL AND (la.status NOT IN ('APPROVED', 'CANCELLED', 'REJECTED') OR COALESCE(la.bank_disbursed_amount, 0) > 0 OR COALESCE(la.total_paid, 0) > 0))
          OR l.status IN ('DISBURSED', 'ACTIVE', 'CLOSED')
          OR (ln.id IS NOT NULL AND ln.status NOT IN ('PENDING', 'CANCELLED') AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'))
        )
        AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL AND COALESCE(la.bank_disbursed_amount, 0) = 0 AND COALESCE(la.total_paid, 0) = 0)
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
      sql += ` GROUP BY l.id ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.created_at) DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const amt = Number(r.loan_amount) || 0;
        const adminFee = Number(r.admin_fee) || 0;
        const netDisb = amt > 0 ? (amt - adminFee) : 0;
        const tenure = r.tenure || '';
        const roi = r.roi || '';
        const interestPayable = (amt > 0 && Number(roi) > 0 && Number(tenure) > 0) ? Math.round(amt * (Number(roi) / 100) * Number(tenure)) : 0;
        const repayAmt = Number(r.loan_repay_amount) || (interestPayable > 0 ? (amt + interestPayable) : 0);

        const totalPaid = Number(r.total_paid) || 0;
        const totalDiscount = Number(r.discount_amount) || 0;

        let principalRcvd = 0;
        let interestRcvd = 0;
        let penaltyRcvd = 0;

        if (repayAmt > 0 && totalPaid >= repayAmt) {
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
          amt > 0 ? amt : '',                             // 8. Loan Amount
          netDisb > 0 ? netDisb : '',                     // 9. Net Disbused Amount
          adminFee > 0 ? adminFee : '',                   // 10. Admin Fee
          tenure,                                         // 11. Tenure
          roi,                                            // 12. ROI
          repayAmt > 0 ? repayAmt : '',                   // 13. Loan Repay Amount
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
          (r.risk_profile || '').toUpperCase(),           // 27. Risk Profile
          (r.lead_source || '').toUpperCase(),            // 28. Lead Source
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
            COALESCE(l.name, u.name, '') AS customer_name,
            COALESCE(l.mobile, u.mobile_number, '') AS mobile,
            COALESCE(u.email, l.email, '') AS email,
            COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
            COALESCE(u.city, '') AS city,
            COALESCE(u.state, '') AS state,
            COALESCE(u.employer_name, '') AS employer,
            CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS sanctioned_amount,
            CAST(COALESCE(c.processing_fee, 0) AS DECIMAL(15,2)) AS processing_fee,
            CAST(COALESCE(c.gst_on_processing_fee, 0) AS DECIMAL(15,2)) AS gst_amount,
            CAST(COALESCE(d.amount, ln.principal_amount, c.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS net_disbursed,
            CAST(COALESCE(ln.interest_amount, c.interest_amount, 0) AS DECIMAL(15,2)) AS interest_amount,
            CAST(COALESCE(ln.total_payable, c.total_amount_payable, l.approved_amount, 0) AS DECIMAL(15,2)) AS total_repayable,
            COALESCE(cba.bank_name, u.bank_name, '') AS bank_name,
            COALESCE(cba.account_number, u.account_number, '') AS bank_account_no,
            COALESCE(
              NULLIF(la.bank_utr, ''),
              (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
              (SELECT lr.bank_reference FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.bank_reference IS NOT NULL ORDER BY lr.id DESC LIMIT 1),
              ''
            ) AS bank_utr,
            COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) AS disbursed_on,
            COALESCE(ln.maturity_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(ln.tenure_days, 30) DAY)) AS due_date,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN (
            SELECT lead_id, id, loan_account_number, phone, borrower, principal, total_repayable, tenure, disbursed_on, due_date, status, total_paid, outstanding, bank_utr,
                   ROW_NUMBER() OVER (PARTITION BY lead_id ORDER BY id DESC) as rn
            FROM loan_accounts
          ) la ON la.lead_id = l.id AND la.rn = 1
          LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
          LEFT JOIN (
            SELECT user_id, lead_id, account_number, bank_name, ifsc_code,
                   ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
            FROM customer_bank_accounts
          ) cba ON (cba.rn = 1 AND (cba.lead_id = l.id OR cba.user_id = l.user_id))
          LEFT JOIN (
            SELECT lead_id, user_id, risk_profile, appraised_salary, loan_approved, loan_amount, tenure_days, roi_daily_percent, roi_percent, processing_fee, admin_fee, gst_on_processing_fee, net_disbursed_amount, total_amount_payable, cibil_score, cam_owner, repay_date, disbursal_date, documentation_charges, other_charges, insurance_charges, interest_amount, avg_median_salary, created_at,
                   ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
            FROM cam_details
          ) c ON (c.rn = 1 AND (c.lead_id = l.id OR c.lead_id = l.lead_number))
          WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED'))
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND l.created_at BETWEEN ? AND ?`;
          params.push(startStr, endStr);
        }
        sql += ` GROUP BY l.id ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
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
            COALESCE(l.name, u.name, '') AS customer_name,
            COALESCE(l.mobile, u.mobile_number, '') AS mobile,
            COALESCE(u.email, l.email, '') AS email,
            COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
            COALESCE(u.city, '') AS city,
            COALESCE(u.state, '') AS state,
            COALESCE(u.employer_name, '') AS employer,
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
            COALESCE(cba.bank_name, u.bank_name, '') AS bank_name,
            COALESCE(cba.account_number, u.account_number, '') AS bank_account_no,
            COALESCE(cba.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
            COALESCE(
              NULLIF(la.bank_utr, ''),
              (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
              (SELECT lr.bank_reference FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.bank_reference IS NOT NULL ORDER BY lr.id DESC LIMIT 1),
              ''
            ) AS bank_utr,
            CASE WHEN l.status IN ('CLOSED', 'COMPLETED') THEN 'Closed' ELSE 'DISBURSED' END AS status,
            COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) AS disbursed_on,
            COALESCE(ln.maturity_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(ln.tenure_days, 30) DAY)) AS due_date,
            COALESCE(pu.name, l.reviewed_by, '') AS reviewed_by,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN (
            SELECT lead_id, id, loan_account_number, phone, borrower, principal, total_repayable, tenure, disbursed_on, due_date, status, total_paid, outstanding, bank_utr,
                   ROW_NUMBER() OVER (PARTITION BY lead_id ORDER BY id DESC) as rn
            FROM loan_accounts
          ) la ON la.lead_id = l.id AND la.rn = 1
          LEFT JOIN (SELECT user_id, MAX(disbursed_at) AS disbursed_at, MAX(amount) AS amount FROM disbursements GROUP BY user_id) d ON d.user_id = l.user_id
          LEFT JOIN (
            SELECT user_id, lead_id, account_number, bank_name, ifsc_code,
                   ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
            FROM customer_bank_accounts
          ) cba ON (cba.rn = 1 AND (cba.lead_id = l.id OR cba.user_id = l.user_id))
          LEFT JOIN (
            SELECT lead_id, user_id, risk_profile, appraised_salary, loan_approved, loan_amount, tenure_days, roi_daily_percent, roi_percent, processing_fee, admin_fee, gst_on_processing_fee, net_disbursed_amount, total_amount_payable, cibil_score, cam_owner, repay_date, disbursal_date, documentation_charges, other_charges, insurance_charges, interest_amount, avg_median_salary, created_at,
                   ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
            FROM cam_details
          ) c ON (c.rn = 1 AND (c.lead_id = l.id OR c.lead_id = l.lead_number))
          LEFT JOIN panel_users pu ON pu.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''), NULLIF(l.assigned_to, ''))
          WHERE (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED') OR l.current_stage = 'DISBURSED' OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED'))
        `;
        const params = [];
        if (hasDateRange) {
          sql += ` AND l.created_at BETWEEN ? AND ?`;
          params.push(startStr, endStr);
        }
        sql += ` GROUP BY l.id ORDER BY l.created_at DESC LIMIT ${parseInt(limit, 10)}`;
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
        'Branch',
        'Branch Manager',
        'Team Leader (TL)',
        'Telecaller',
        'Credit Manager',
        'Sanction Officer',
        'Accounts / Disbursal',
        'Collection Officer',
        'City', 
        'State', 
        'Pincode', 
        'Company / Employer', 
        'Monthly Income (₹)',
        'Loan Purpose',
        'Requested Amount (₹)', 
        'Approved Amount (₹)', 
        'Current Stage', 
        'Status', 
        'Sourcing Channel', 
        'Bureau Score', 
        'Reviewer', 
        'Created Date (IST)'
      ];

      let sql = `
        SELECT 
          COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) AS lead_id,
          COALESCE(l.name, u.name, '') AS applicant_name,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          COALESCE(u.email, l.email, '') AS email,
          COALESCE(u.pan_number, l.pan_number, '') AS pan_number,
          COALESCE(u.aadhaar_number, '') AS aadhaar_number,
          COALESCE(b.name, (SELECT b2.name FROM branches b2 WHERE b2.id = l.branch_id LIMIT 1), '') AS branch,
          COALESCE(
            pu_bm.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = b.manager_id LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.branch_manager_id LIMIT 1),
            ''
          ) AS branch_manager,
          COALESCE(
            CASE
              WHEN pu_tl.id IS NOT NULL
                AND pu_tl.role IN ('TEAM_LEADER', 'TL')
                AND (l.branch_id IS NULL OR pu_tl.branch_id = l.branch_id)
              THEN pu_tl.name
              ELSE NULL
            END,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = pu_tc.team_leader_id AND (l.branch_id IS NULL OR pu.branch_id = l.branch_id) LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.team_leader_id LIMIT 1),
            ''
          ) AS team_leader,
          COALESCE(
            pu_tc.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER' OR pl.action LIKE '%SCREEN%') ORDER BY pl.id ASC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.assigned_to OR pu.id = l.FC_agent OR pu.name = l.assigned_to LIMIT 1),
            NULLIF(l.assigned_to, ''),
            ''
          ) AS telecaller_name,
          COALESCE(
            pu_cm.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.credit_assigned_to OR pu.id = l.credit_manager_id OR pu.name = l.credit_assigned_to LIMIT 1),
            NULLIF(l.credit_assigned_to, ''),
            ''
          ) AS credit_manager,
          COALESCE(
            pu_sn.name,
            (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
            (SELECT pl.user_name 
             FROM panel_logs pl 
             LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id 
             WHERE pl.lead_id = l.id 
               AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
               AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
               AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
             ORDER BY pl.id DESC LIMIT 1),
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.sanction_assigned_to LIMIT 1),
            NULLIF(l.sanction_assigned_to, ''),
            ''
          ) AS sanction_officer,
          COALESCE(
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name IN ('ACCOUNTANT', 'ACCOUNTS') OR pl.action LIKE '%DISBURS%') ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS accounts_officer,
          COALESCE(
            pu_col.name,
            (SELECT pu.name FROM panel_users pu WHERE pu.id = l.collection_agent OR pu.name = l.collection_agent LIMIT 1),
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'COLLECTION' OR pl.action LIKE '%COLLECT%') ORDER BY pl.id DESC LIMIT 1),
            NULLIF(l.collection_agent, ''),
            ''
          ) AS collection_officer,
          COALESCE(u.city, l.work_city, '') AS city,
          COALESCE(u.state, l.work_state, '') AS state,
          COALESCE(u.pincode, '') AS pincode,
          COALESCE(u.employer_name, '') AS employer,
          CAST(COALESCE(u.monthly_income, l.monthly_income, 0) AS DECIMAL(15,2)) AS monthly_income,
          COALESCE(l.loan_purpose, '') AS loan_purpose,
          CAST(COALESCE(l.requested_amount, 0) AS DECIMAL(15,2)) AS requested_amount,
          CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) AS approved_amount,
          COALESCE(l.current_stage, '') AS stage,
          COALESCE(l.status, '') AS lead_status,
          UPPER(COALESCE(l.source, '')) AS source,
          COALESCE(l.cibil_score, l.crif_score, '') AS cibil_score,
          COALESCE(
            pu_cm.name,
            (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') ORDER BY pl.id DESC LIMIT 1),
            ''
          ) AS reviewer,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(b.manager_id, ''), NULLIF(l.branch_manager_id, ''))
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN panel_users pu_tc ON (pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, '')) AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
        LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        LEFT JOIN panel_users pu_col ON pu_col.id = NULLIF(l.collection_agent, '')
        WHERE 1=1
      `;

      const params = [];
      const normStart = normalizeDateToYmd(startDate);
      const normEnd = normalizeDateToYmd(endDate);
      const hasDateRangeGen = normStart && normEnd && startDate !== 'all';

      if (hasDateRangeGen) {
        sql += ` AND DATE(l.created_at) BETWEEN ? AND ?`;
        params.push(normStart, normEnd);
      }
      if (search) {
        sql += ` AND (l.id LIKE ? OR l.lead_number LIKE ? OR u.name LIKE ? OR l.name LIKE ? OR u.mobile_number LIKE ? OR l.mobile LIKE ? OR u.pan_number LIKE ? OR l.pan_number LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s, s);
      }
      sql += ` GROUP BY l.id ORDER BY l.id DESC LIMIT ${parseInt(limit, 10)}`;

      const dbRows = await safeQuery(sql, params);
      rows = dbRows.map(r => {
        const reqAmt = Number(r.requested_amount) || 0;
        totalAmount += reqAmt;

        let sanctionOfficerName = r.sanction_officer;
        if (sanctionOfficerName) {
          const norm = String(sanctionOfficerName).trim().toLowerCase();
          if (norm.includes('mohd azad') || norm.includes('kaif ali') || norm.includes('trishita nandy')) {
            sanctionOfficerName = '';
          }
        }

        return [
          r.lead_id, 
          r.applicant_name, 
          r.mobile_number, 
          r.email, 
          r.pan_number, 
          r.aadhaar_number, 
          toTitleCase(r.branch),
          toTitleCase(r.branch_manager),
          toTitleCase(r.team_leader),
          toTitleCase(r.telecaller_name),
          toTitleCase(r.credit_manager),
          toTitleCase(sanctionOfficerName),
          toTitleCase(r.accounts_officer),
          toTitleCase(r.collection_officer),
          toTitleCase(r.city), 
          toTitleCase(r.state), 
          r.pincode, 
          toTitleCase(r.employer), 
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

    // Global cleanup across ALL reports: exclude test lead rows and strip +91 from phone numbers
    const isPhoneCol = headers.map(h => {
      const hs = String(h || '');
      return /(mobile|phone|contact|whatsapp|cibil numbers|crif numbers|reference.*number|other references)/i.test(hs) &&
        !/(pan|account|loan|lead|ifsc|utr|refrence|reference\s*no|pincode|application|summary|count|total|date|amount)/i.test(hs);
    });

    const cleanReportPhoneValue = (val, isPhoneHeader) => {
      if (val === null || val === undefined || val === '') return val;
      if (typeof val !== 'string') return val;
      let s = val;
      if (isPhoneHeader || /(^|[,;\s(])\+91[\s-]*[6-9]\d{4}\s*\d{5}\b/.test(s)) {
        s = s
          .replace(/(^|[,;\s(])\+91[\s-]*/g, '$1')
          .replace(/\b([6-9]\d{4})\s+(\d{5})\b/g, '$1$2')
          .trim();
        if (isPhoneHeader && /^91([6-9]\d{9})$/.test(s)) {
          s = s.slice(2);
        }
      }
      return s;
    };

    const isTestRow = (row) => row.some(cell => {
      const s = String(cell || '').trim();
      return /test\.lead|@friendlysalary\.site|^TESTP\d+|^9111000\d+$/i.test(s);
    });

    if (Array.isArray(rows) && rows.length > 0) {
      rows = rows
        .filter(row => !isTestRow(row))
        .map(row => row.map((cell, colIdx) => cleanReportPhoneValue(cell, isPhoneCol[colIdx])));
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
