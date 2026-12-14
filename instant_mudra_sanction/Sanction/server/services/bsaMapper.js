/**
 * bsaMapper.js
 * Normalizes any incoming Bank Statement Analysis (BSA) JSON into the standard 16-field schema.
 */

// Standard schema keys
const STANDARD_FIELDS = [
  'applicant_id',
  'monthly_income',
  'average_monthly_credits',
  'total_credits_monthly',
  'total_debits_monthly',
  'total_emi_monthly',
  'emi_count',
  'emi_bounces',
  'average_balance',
  'zero_balance_days',
  'overdraft_days',
  'salary_delay_days',
  'income_gaps',
  'credit_frequency_monthly',
  'risky_upi_count',
  'cash_deposit_ratio'
];

// Synonyms dictionary for intelligent mapping
const SYNONYMS = {
  applicant_id: [
    'applicant_id', 'applicantid', 'app_id', 'appid', 'customer_id', 'customerid',
    'lead_id', 'leadid', 'user_id', 'userid', 'borrower_id', 'borrowerid',
    'account_holder', 'account_number', 'pan', 'customer_info_name', 'name'
  ],
  monthly_income: [
    'monthly_income', 'monthlyincome', 'salary', 'net_salary', 'netsalary',
    'monthly_salary', 'monthlysalary', 'income', 'earnings', 'basic_salary',
    'take_home_pay', 'inhand_salary', 'avg_salary', 'average_salary', 'declared_income',
    'total amount of salary paid transaction', 'total amount of salary credits',
    'average salary amount', 'amount_of_salary_credited_in_last_1_month', 'salary_amount'
  ],
  average_monthly_credits: [
    'average_monthly_credits', 'averagemonthlycredits', 'avg_monthly_credits',
    'avgmonthlycredits', 'avg_credits', 'avgcredits', 'monthly_credits',
    'average_credits', 'avg_monthly_credit', 'mean_monthly_credits', 'avg_salary_credit',
    'average credit amount', 'average bank credit amount',
    'total amount of credit transactions in last 30 days', 'total amount of business credit transactions in last 30 days'
  ],
  total_credits_monthly: [
    'total_credits_monthly', 'totalcreditsmonthly', 'total_credits', 'totalcredits',
    'monthly_credits_total', 'total_credit_amount', 'total_inflow', 'totalinflow',
    'total_deposit', 'credit_turnover', 'monthly_turnover', 'credits',
    'total net credit amount', 'total amount of all credit transactions', 'total amount of credit transactions',
    'total amount of net credit transactions'
  ],
  total_debits_monthly: [
    'total_debits_monthly', 'totaldebitsmonthly', 'total_debits', 'totaldebits',
    'monthly_debits_total', 'total_debit_amount', 'total_outflow', 'totaloutflow',
    'total_withdrawal', 'debit_turnover', 'monthly_expense', 'debits',
    'total net debit amount', 'total amount of all debit transactions', 'total amount of debit transactions',
    'total amount of net debit transactions'
  ],
  total_emi_monthly: [
    'total_emi_monthly', 'totalemimonthly', 'total_emi', 'totalemi', 'emi_amount',
    'emiamount', 'monthly_emi', 'monthlyemi', 'emi_outflow', 'total_loan_emi',
    'loan_emi', 'obligation', 'monthly_obligation', 'total_obligations',
    'average monthly emi', 'amount of loan(emi) payments last 1 month'
  ],
  emi_count: [
    'emi_count', 'emicount', 'active_loans', 'activeloans', 'loan_count',
    'loancount', 'total_emis', 'totalemis', 'number_of_emis', 'emi_number',
    'active_obligations', 'loans_active', 'total_loans', 'total_loans_count'
  ],
  emi_bounces: [
    'emi_bounces', 'emibounces', 'bounce_count', 'bouncecount', 'bounces',
    'emi_bounced', 'return_count', 'dishonour_count', 'cheque_bounces',
    'ecs_bounces', 'nach_bounces', 'total_bounces', 'bounce_transactions',
    'total no. of emi bounces', 'total_no_of_emi_bounces', 'total no. of i/w chq bounced',
    'total no. of i/w ecs bounced', 'total no. of i / w cheque bounce non technical'
  ],
  average_balance: [
    'average_balance', 'averagebalance', 'avg_balance', 'avgbalance', 'amb',
    'abb', 'avg_bank_balance', 'average_monthly_balance', 'averagemonthlybalance',
    'average_quarterly_balance', 'aqb', 'closing_balance', 'average bank balance',
    'average eod balance', 'average eod balance on 1st 5th 10th 15th 25th'
  ],
  zero_balance_days: [
    'zero_balance_days', 'zerobalancedays', 'zero_bal_days', 'days_zero_balance',
    'zero_balance_count', 'days_zero_bal', 'zero_days', 'count_zero_balance_days',
    'days_below_500', 'min balance last 1 month'
  ],
  overdraft_days: [
    'overdraft_days', 'overdraftdays', 'od_days', 'days_in_od', 'overdraft_count',
    'od_count', 'negative_balance_days', 'days_in_overdraft', 'negative_days',
    'days since last negative debit event', 'total -ve event transactions in last 3 months'
  ],
  salary_delay_days: [
    'salary_delay_days', 'salarydelaydays', 'delay_days', 'salary_delay',
    'salarydelay', 'pay_delay', 'late_salary_days', 'salary_delayed_by_days',
    'delay_in_salary', 'payment_delay_days'
  ],
  income_gaps: [
    'income_gaps', 'incomegaps', 'salary_gaps', 'gap_months', 'missed_salaries',
    'unpaid_months', 'income_gap_count', 'no_salary_months', 'salary_gap_count'
  ],
  credit_frequency_monthly: [
    'credit_frequency_monthly', 'creditfrequencymonthly', 'salary_credits_per_month',
    'credit_frequency', 'creditfrequency', 'credit_txn_count', 'salary_count_monthly',
    'frequency_of_credits', 'credits_per_month', 'salary_credit_count',
    'total no of salary credits', 'no. of salary credited in last 3 month'
  ],
  risky_upi_count: [
    'risky_upi_count', 'riskyupicount', 'betting_upi', 'gambling_upi',
    'suspicious_upi', 'risky_transactions', 'high_risk_upi', 'risky_upi',
    'betting_transactions', 'gambling_count', 'gaming_upi_count'
  ],
  cash_deposit_ratio: [
    'cash_deposit_ratio', 'cashdepositratio', 'cash_ratio', 'cashratio',
    'cash_deposit_pct', 'cash_to_total_deposit', 'cash_deposits_ratio',
    'cash_deposit_percentage', 'cash_inflow_ratio'
  ]
};

/**
 * Recursively flattens an object to key-value pairs
 */
function flattenObject(obj, prefix = '', res = {}) {
  if (!obj || typeof obj !== 'object') return res;
  
  for (const [key, val] of Object.entries(obj)) {
    const newKey = prefix ? `${prefix}_${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      flattenObject(val, newKey, res);
      if (!(key in res)) {
        res[key] = val;
      }
    } else {
      res[newKey] = val;
      if (!(key in res)) {
        res[key] = val;
      }
    }
  }
  return res;
}

/**
 * Cleans and converts numeric values (handles commas, currency symbols, percentages)
 */
function parseNumeric(val, defaultValue = 0) {
  if (val === null || val === undefined) return defaultValue;
  if (typeof val === 'number') return isNaN(val) ? defaultValue : val;
  if (typeof val === 'string') {
    let cleaned = val.replace(/[^0-9.-]/g, '').trim();
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? defaultValue : parsed;
  }
  return defaultValue;
}

/**
 * Normalizes any incoming BSA JSON into standard schema
 */
function normalizeBsaInput(rawJson) {
  if (!rawJson || typeof rawJson !== 'object') {
    throw new Error('Invalid BSA input: Payload must be a valid JSON object');
  }

  // Handle case where body is wrapped in { data: ... } or { bsa: ... } or { statement: ... }
  let root = rawJson;
  if (rawJson.data && typeof rawJson.data === 'object') {
    root = { ...rawJson, ...rawJson.data };
  } else if (rawJson.bsa && typeof rawJson.bsa === 'object') {
    root = { ...rawJson, ...rawJson.bsa };
  }

  const overall = root?.analysis_data?.Overall || root?.Overall || {};
  const accounts = Array.isArray(root?.accounts) ? root.accounts : [];
  const primaryAccount = accounts[0] || {};
  const salaryAnalysis = Array.isArray(root?.salary_analysis) ? root.salary_analysis : [];
  const loanAnalysis = Array.isArray(root?.loan_analysis) ? root.loan_analysis : [];
  const fraudAnalysis = Array.isArray(root?.fraud_analysis) ? root.fraud_analysis : [];

  const flattened = flattenObject(root);
  const normalized = {};
  const matchedKeys = new Set();

  const allTxns = Array.isArray(primaryAccount?.transactions) ? primaryAccount.transactions : (Array.isArray(root?.transactions) ? root.transactions : []);
  
  // Calculate salary from NEFT / IMPS transactions if not already in overall or salaryAnalysis
  let detectedSalaryFromTxns = 0;
  let detectedSalaryTxnCount = 0;
  if (allTxns.length > 0) {
    const isNeft = (t) => `${t?.payment_mode || ''} ${t?.narration || ''} ${t?.category || ''}`.toUpperCase().includes('NEFT') || `${t?.payment_mode || ''} ${t?.narration || ''}`.toUpperCase().includes('RTGS');
    const isImps = (t) => `${t?.payment_mode || ''} ${t?.narration || ''} ${t?.category || ''}`.toUpperCase().includes('IMPS') || `${t?.payment_mode || ''} ${t?.narration || ''}`.toUpperCase().includes('MMT') || `${t?.payment_mode || ''} ${t?.narration || ''}`.toUpperCase().includes('P2A');
    const isCr = (t) => {
      const amt = Number(t?.amount || 0);
      const typ = String(t?.type || t?.transaction_type || '').toUpperCase();
      return typ === 'CREDIT' || typ === 'CR' || amt > 0;
    };
    const salCredits = [];
    allTxns.forEach(t => {
      if (!isCr(t)) return;
      const amt = Math.abs(Number(t?.amount || 0));
      if (amt < 5000) return;
      const narr = String(t?.narration || '').toUpperCase();
      const cat = String(t?.category || '').toUpperCase();
      const isN = isNeft(t);
      const isI = isImps(t);
      if (!isN && !isI && !narr.includes('SALARY') && !cat.includes('SALARY') && !narr.includes('PAYROLL') && !narr.includes('CMS')) return;
      const hasSalWord = ['SALARY', 'SAL', 'PAYROLL', 'WAGES', 'STIPEND', 'REMUNERATION', 'CMS', 'SAL CRED', 'ACH C', 'SAL/'].some(w => narr.includes(w) || cat.includes(w));
      const hasCorpWord = ['PVT', 'LTD', 'SERVICES', 'SOLUTIONS', 'TECHNOLOGIES', 'TECH', 'INFOTECH', 'ENTERPRISES', 'CONSULTANCY', 'CORPORATION', 'CORP', 'COMPANY', 'HOLDINGS', 'GLOBAL', 'LLP'].some(w => narr.includes(w));
      if (hasSalWord || (hasCorpWord && amt >= 8000)) {
        salCredits.push({ amount: amt, date: t?.date || t?.transaction_date || 'N/A' });
      }
    });
    if (salCredits.length > 0) {
      detectedSalaryTxnCount = salCredits.length;
      const monthMap = new Map();
      salCredits.forEach(sc => {
        let key = 'M1';
        if (sc.date && sc.date !== 'N/A') {
          const parts = String(sc.date).split(/[\/\-\.]/);
          if (parts.length === 3) {
            key = parts[0].length === 4 ? `${parts[0]}-${parts[1]}` : `${parts[2]}-${parts[1]}`;
          }
        }
        monthMap.set(key, (monthMap.get(key) || 0) + sc.amount);
      });
      const monthlyVals = Array.from(monthMap.values());
      const sum = monthlyVals.reduce((a, b) => a + b, 0);
      detectedSalaryFromTxns = Math.round(sum / (monthlyVals.length || 1));
    }
  }

  // Clean key helper for matching (lowercase, no underscores, hyphens, or spaces)
  const sanitize = (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '');

  const flatKeyMap = new Map();
  for (const k of Object.keys(flattened)) {
    flatKeyMap.set(sanitize(k), k);
  }

  // Check v2 schema sections if present
  const v2Summary = root?.summary || root?.data?.summary || {};
  const v2Overview = root?.overview || root?.data?.overview || {};
  const v2Emi = root?.emi || root?.data?.emi || {};
  const v2Bounces = root?.bounces || root?.data?.bounces || {};
  const v2Income = root?.income || root?.data?.income || {};
  const v2Expenses = root?.expenses || root?.data?.expenses || {};
  const v2Metadata = root?.metadata || root?.data?.metadata || {};

  const v2Months = Number(v2Summary.months_covered || v2Overview.months_covered || 1) || 1;
  const v2TotalCredits = Number(v2Summary.total_credits || v2Overview.total_credits || 0);
  const v2TotalDebits = Number(v2Summary.total_debits || v2Overview.total_debits || 0);
  const v2CashInflow = Array.isArray(v2Expenses?.inflow_modes) 
    ? v2Expenses.inflow_modes.find(m => m.channel === 'CASH') 
    : null;

  // 1. Direct structured extraction if available from analyzer Overall schema or v2 schema
  const directExtract = {
    applicant_id: root?.customer_info?.name || primaryAccount?.account_holder_name || root?.applicant_id || v2Metadata?.account_number_masked || root?.report_id,
    monthly_income: overall['Total Amount of Salary Paid Transaction'] ??
      overall['Total Amount of Salary Credits'] ??
      overall['Average Salary Amount'] ??
      v2Income?.salary_credits ??
      v2Emi?.foir_income_used ??
      salaryAnalysis[0]?.amount ??
      (detectedSalaryFromTxns > 0 ? detectedSalaryFromTxns : undefined) ??
      (v2TotalCredits > 0 ? Math.round(v2TotalCredits / v2Months) : undefined) ??
      root?.customer_info?.monthly_income,
    average_monthly_credits: overall['Average Credit Amount'] ??
      overall['Average Bank Credit Amount'] ??
      overall['Total Net Credit Amount'] ??
      (v2TotalCredits > 0 ? Math.round(v2TotalCredits / v2Months) : undefined),
    total_credits_monthly: overall['Total Net Credit Amount'] ??
      overall['Total Amount of All Credit Transactions'] ??
      overall['Total Amount of Net Credit Transactions'] ??
      (v2TotalCredits > 0 ? Math.round(v2TotalCredits / v2Months) : undefined),
    total_debits_monthly: overall['Total Net Debit Amount'] ??
      overall['Total Amount of All Debit Transactions'] ??
      overall['Total Amount of Net Debit Transactions'] ??
      (v2TotalDebits > 0 ? Math.round(v2TotalDebits / v2Months) : undefined),
    total_emi_monthly: overall['Amount of Loan(EMI) Payments Last 1 Month'] ??
      (overall['Amount of Loan(EMI) Payments Last 3 Month'] ? Math.round(Number(overall['Amount of Loan(EMI) Payments Last 3 Month']) / 3) : undefined) ??
      overall['Average Monthly EMI'] ??
      v2Emi?.estimated_monthly_emi ??
      overall['Total Amount of Loan Paid Transaction'] ??
      (loanAnalysis.length > 0 ? loanAnalysis.reduce((sum, item) => sum + Math.abs(Number(item.emi || item.amount || 0)), 0) : undefined),
    emi_count: overall['Total No. of Loan Paid Transaction'] ??
      overall['No. of Loan(EMI) Payments Last 1 Month'] ??
      v2Emi?.active_recurring_loan_count ??
      v2Emi?.recurring_loan_obligation_count ??
      loanAnalysis.length,
    emi_bounces: overall['Total No. of EMI Bounces'] ??
      v2Bounces?.confirmed_incident_count ??
      v2Bounces?.nach_ecs_return_count ??
      (overall['Total No. of I/W Chq Bounced'] !== undefined || overall['Total No. of I/W ECS Bounced'] !== undefined || overall['No. of Bounced ECS/NACH  Transaction Last 1 Month'] !== undefined || overall['No. of I/W Cheque Bounces 1M'] !== undefined
        ? Number(overall['Total No. of I/W Chq Bounced'] || overall['Total No. of I / W Cheque Bounce Non Technical'] || overall['No. of I/W Cheque Bounces 1M'] || 0) +
          Number(overall['Total No. of I/W ECS Bounced'] || overall['No. of Bounced ECS/NACH  Transaction Last 1 Month'] || 0)
        : undefined),
    average_balance: overall['Average Bank Balance'] ??
      overall['Average EOD Balance'] ??
      v2Overview?.average_daily_balance_estimate ??
      v2Overview?.average_daily_balance ??
      overall['Average EOD Balance on 1st 5th 10th 15th 25th'],
    zero_balance_days: overall['Zero Balance Days'] ?? (overall['Min Balance'] === 0 ? 1 : undefined) ?? (v2Overview?.min_observed_balance === '0.00' ? 1 : 0),
    overdraft_days: overall['Total -ve event transactions in last 3 months'] ?? overall['Overdraft Days'] ?? 0,
    salary_delay_days: overall['Salary Delay Days'] ?? 0,
    income_gaps: overall['Income Gaps'] ?? 0,
    credit_frequency_monthly: overall['Total No of Salary Credits'] ??
      overall['Total No. of Credit Transactions'] ??
      (v2Overview?.credit_count ? Math.round(Number(v2Overview.credit_count) / v2Months) : undefined) ??
      (salaryAnalysis.length > 0 ? salaryAnalysis.length : undefined),
    risky_upi_count: fraudAnalysis.length > 0
      ? fraudAnalysis.filter(f => String(f?.result || '').toLowerCase() === 'applicable').length
      : 0,
    cash_deposit_ratio: overall['Cash Deposit Ratio'] ??
      (v2CashInflow ? Number(v2CashInflow.pct) / 100 : undefined) ??
      (overall['Total Amount of Cash Deposits'] !== undefined && overall['Total Net Credit Amount']
        ? (Number(overall['Total Amount of Cash Deposits']) / Number(overall['Total Net Credit Amount']))
        : undefined)
  };

  // 2. Map each standard field
  for (const stdField of STANDARD_FIELDS) {
    let foundValue = directExtract[stdField];

    if (foundValue === undefined || foundValue === null) {
      const synonymsList = SYNONYMS[stdField] || [stdField];

      for (const syn of synonymsList) {
        const sanitizedSyn = sanitize(syn);
        if (flatKeyMap.has(sanitizedSyn)) {
          const originalKey = flatKeyMap.get(sanitizedSyn);
          foundValue = flattened[originalKey];
          matchedKeys.add(originalKey);
          break;
        }
      }
    }

    if (stdField === 'applicant_id') {
      normalized[stdField] = (foundValue !== undefined && foundValue !== null) 
        ? String(foundValue).trim() 
        : `APP_${Math.floor(100000 + Math.random() * 900000)}`;
    } else {
      let num = parseNumeric(foundValue, 0);
      // If cash_deposit_ratio was sent as percentage e.g. 15% or 25 (meaning 0.25)
      if (stdField === 'cash_deposit_ratio' && num > 1) {
        num = num / 100;
      }
      normalized[stdField] = num;
    }
  }

  // Identify unmapped fields for logging and transparency
  const unmappedFields = [];
  for (const [key, value] of Object.entries(flattened)) {
    if (!matchedKeys.has(key) && typeof value !== 'object') {
      unmappedFields.push({ key, value });
    }
  }

  return {
    normalized,
    unmappedFields
  };
}

module.exports = {
  STANDARD_FIELDS,
  SYNONYMS,
  normalizeBsaInput
};
