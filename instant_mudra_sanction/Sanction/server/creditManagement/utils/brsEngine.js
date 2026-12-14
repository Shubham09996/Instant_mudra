/**
 * brsEngine.js
 * Comprehensive Bank Statement Analysis (BSA) Normalization,
 * Bank Readiness Score (BRS) Calculator, and Loan Underwriting Recommendation Engine.
 */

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

const SYNONYMS = {
  applicant_id: [
    'applicant_id', 'applicantid', 'app_id', 'appid', 'customer_id', 'customerid',
    'lead_id', 'leadid', 'user_id', 'userid', 'borrower_id', 'borrowerid',
    'account_holder', 'account_number', 'pan'
  ],
  monthly_income: [
    'monthly_income', 'monthlyincome', 'salary', 'net_salary', 'netsalary',
    'monthly_salary', 'monthlysalary', 'income', 'earnings', 'basic_salary',
    'take_home_pay', 'inhand_salary', 'avg_salary', 'average_salary', 'declared_income',
    'amount_of_salary_credited_in_last_1_month', 'amount of salary credited in last 1 month',
    'total amount of salary credited in last 3 months', 'salary_amount'
  ],
  average_monthly_credits: [
    'average_monthly_credits', 'averagemonthlycredits', 'avg_monthly_credits',
    'avgmonthlycredits', 'avg_credits', 'avgcredits', 'monthly_credits',
    'average_credits', 'avg_monthly_credit', 'mean_monthly_credits', 'avg_salary_credit',
    'total amount of credit transactions in last 30 days', 'total amount of business credit transactions in last 30 days'
  ],
  total_credits_monthly: [
    'total_credits_monthly', 'totalcreditsmonthly', 'total_credits', 'totalcredits',
    'monthly_credits_total', 'total_credit_amount', 'total_inflow', 'totalinflow',
    'total_deposit', 'credit_turnover', 'monthly_turnover', 'credits',
    'total amount of credit transactions in last 30 days', 'total_amount_of_credit_transactions_in_last_30_days'
  ],
  total_debits_monthly: [
    'total_debits_monthly', 'totaldebitsmonthly', 'total_debits', 'totaldebits',
    'monthly_debits_total', 'total_debit_amount', 'total_outflow', 'totaloutflow',
    'total_withdrawal', 'debit_turnover', 'monthly_expense', 'debits',
    'total amount of debit transactions in last 30 days', 'total_amount_of_debit_transactions_in_last_30_days'
  ],
  total_emi_monthly: [
    'total_emi_monthly', 'totalemimonthly', 'total_emi', 'totalemi', 'emi_amount',
    'emiamount', 'monthly_emi', 'monthlyemi', 'emi_outflow', 'total_loan_emi',
    'loan_emi', 'obligation', 'monthly_obligation', 'total_obligations',
    'amount of loan(emi) payments last 1 month', 'amount_of_loan_emi_payments_last_1_month',
    'amount of loan(emi) payments last 3 month'
  ],
  emi_count: [
    'emi_count', 'emicount', 'active_loans', 'activeloans', 'loan_count',
    'loancount', 'total_emis', 'totalemis', 'number_of_emis', 'emi_number',
    'active_obligations', 'loans_active', 'total_loans',
    'no. of loan(emi) payments last 1 month', 'no_of_loan_emi_payments_last_1_month',
    'no. of loan credited last 1 month'
  ],
  emi_bounces: [
    'emi_bounces', 'emibounces', 'bounce_count', 'bouncecount', 'bounces',
    'emi_bounced', 'return_count', 'dishonour_count', 'cheque_bounces',
    'ecs_bounces', 'nach_bounces', 'total_bounces', 'bounce_transactions',
    'total no. of emi bounces', 'total_no_of_emi_bounces',
    'no. of bounced ecs/nach  transaction last 1 month', 'no. of i/w cheque bounces 1m'
  ],
  average_balance: [
    'average_balance', 'averagebalance', 'avg_balance', 'avgbalance', 'amb',
    'abb', 'avg_bank_balance', 'average_monthly_balance', 'averagemonthlybalance',
    'average_quarterly_balance', 'aqb', 'closing_balance',
    'average eod balance in last 30 days', 'average_eod_balance_in_last_30_days',
    'avg median abb daily balance'
  ],
  zero_balance_days: [
    'zero_balance_days', 'zerobalancedays', 'zero_bal_days', 'days_zero_balance',
    'zero_balance_count', 'days_zero_bal', 'zero_days', 'count_zero_balance_days',
    'days_below_500', 'min balance last 1 month'
  ],
  overdraft_days: [
    'overdraft_days', 'overdraftdays', 'od_days', 'days_in_od', 'overdraft_count',
    'od_count', 'negative_balance_days', 'days_in_overdraft', 'negative_days',
    'days since last negative debit event'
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
    'no. of salary credited in last 3 month'
  ],
  risky_upi_count: [
    'risky_upi_count', 'riskyupicount', 'betting_upi', 'gambling_upi',
    'suspicious_upi', 'risky_transactions', 'high_risk_upi', 'risky_upi',
    'betting_transactions', 'gambling_count', 'gaming_upi_count',
    'immediate loan/share market/gaming payment after taking credit line'
  ],
  cash_deposit_ratio: [
    'cash_deposit_ratio', 'cashdepositratio', 'cash_ratio', 'cashratio',
    'cash_deposit_pct', 'cash_to_total_deposit', 'cash_deposits_ratio',
    'cash_deposit_percentage', 'cash_inflow_ratio'
  ]
};

const WEIGHTS = {
  income_stability: 0.15,
  avg_monthly_credits: 0.10,
  disposable_income: 0.10,
  foir: 0.15,
  total_emi: 0.10,
  emi_bounce: 0.15,
  balance: 0.10,
  debit_credit: 0.05,
  upi_cash: 0.05,
  credit_frequency: 0.05
};

function flattenObject(obj, prefix = '', res = {}) {
  if (!obj || typeof obj !== 'object') return res;
  for (const [key, val] of Object.entries(obj)) {
    const newKey = prefix ? `${prefix}_${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      flattenObject(val, newKey, res);
      if (!(key in res)) res[key] = val;
    } else {
      res[newKey] = val;
      if (!(key in res)) res[key] = val;
    }
  }
  return res;
}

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

function normalizeBsaInput(rawJson) {
  if (!rawJson || typeof rawJson !== 'object') {
    throw new Error('Invalid BSA input: Payload must be a valid JSON object');
  }

  let root = rawJson;
  if (rawJson.data && typeof rawJson.data === 'object') {
    root = { ...rawJson, ...rawJson.data };
  } else if (rawJson.bsa && typeof rawJson.bsa === 'object') {
    root = { ...rawJson, ...rawJson.bsa };
  }

  const flattened = flattenObject(root);
  const normalized = {};
  const sanitize = (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '');

  const flatKeyMap = new Map();
  for (const k of Object.keys(flattened)) {
    flatKeyMap.set(sanitize(k), k);
  }

  for (const stdField of STANDARD_FIELDS) {
    const synonymsList = SYNONYMS[stdField] || [stdField];
    let foundValue = undefined;

    for (const syn of synonymsList) {
      const sanitizedSyn = sanitize(syn);
      if (flatKeyMap.has(sanitizedSyn)) {
        foundValue = flattened[flatKeyMap.get(sanitizedSyn)];
        break;
      }
    }

    if (stdField === 'applicant_id') {
      normalized[stdField] = (foundValue !== undefined && foundValue !== null) 
        ? String(foundValue).trim() 
        : `APP_${Math.floor(100000 + Math.random() * 900000)}`;
    } else {
      let num = parseNumeric(foundValue, 0);
      if (stdField === 'cash_deposit_ratio' && num > 1) {
        num = num / 100;
      }
      normalized[stdField] = num;
    }
  }

  // Fallback for monthly income if only turnover exists
  if (!normalized.monthly_income || normalized.monthly_income <= 0) {
    if (normalized.total_credits_monthly > 0) {
      normalized.monthly_income = Math.round(normalized.total_credits_monthly * 0.25);
    } else if (normalized.average_monthly_credits > 0) {
      normalized.monthly_income = Math.round(normalized.average_monthly_credits * 0.25);
    } else {
      normalized.monthly_income = 0;
    }
  }

  return { normalized };
}

function computeParameterScores(data) {
  const scores = {};

  // 1. income_stability
  const gaps = Number(data.income_gaps || 0);
  const delay = Number(data.salary_delay_days || 0);
  if (gaps === 0 && delay <= 3) scores.income_stability = 95;
  else if (gaps <= 1 && delay <= 7) scores.income_stability = 80;
  else if (gaps <= 2 && delay <= 15) scores.income_stability = 60;
  else if (gaps <= 3) scores.income_stability = 40;
  else scores.income_stability = 20;

  // 2. avg_monthly_credits
  const income = Number(data.monthly_income || 0);
  const avgCredits = Number(data.average_monthly_credits || 0);
  const creditsRatio = income > 0 ? (avgCredits / income) : 0;
  if (creditsRatio >= 1.0) scores.avg_monthly_credits = 95;
  else if (creditsRatio >= 0.9) scores.avg_monthly_credits = 80;
  else if (creditsRatio >= 0.7) scores.avg_monthly_credits = 60;
  else if (creditsRatio >= 0.5) scores.avg_monthly_credits = 35;
  else scores.avg_monthly_credits = 15;

  // 3. disposable_income
  const debits = Number(data.total_debits_monthly || 0);
  const emi = Number(data.total_emi_monthly || 0);
  const disposable = income - debits - emi;
  const dispRatio = income > 0 ? (disposable / income) : (disposable >= 0 ? 0 : -1);
  if (dispRatio >= 0.30) scores.disposable_income = 95;
  else if (dispRatio >= 0.20) scores.disposable_income = 80;
  else if (dispRatio >= 0.10) scores.disposable_income = 60;
  else if (dispRatio >= 0) scores.disposable_income = 35;
  else scores.disposable_income = 10;

  // 4. foir
  const foirRatio = income > 0 ? (emi / income) : (emi === 0 ? 0 : 1.0);
  if (foirRatio < 0.30) scores.foir = 95;
  else if (foirRatio < 0.40) scores.foir = 80;
  else if (foirRatio < 0.50) scores.foir = 60;
  else if (foirRatio < 0.60) scores.foir = 35;
  else scores.foir = 15;

  // 5. total_emi
  const emiCount = Number(data.emi_count || 0);
  if (emiCount <= 1) scores.total_emi = 95;
  else if (emiCount === 2) scores.total_emi = 80;
  else if (emiCount === 3) scores.total_emi = 60;
  else if (emiCount <= 5) scores.total_emi = 35;
  else scores.total_emi = 15;

  // 6. emi_bounce
  const bounces = Number(data.emi_bounces || 0);
  if (bounces === 0) scores.emi_bounce = 95;
  else if (bounces === 1) scores.emi_bounce = 55;
  else if (bounces === 2) scores.emi_bounce = 25;
  else scores.emi_bounce = 5;

  // 7. balance
  const avgBal = Number(data.average_balance || 0);
  const zeroDays = Number(data.zero_balance_days || 0);
  const balRatio = emi > 0 ? (avgBal / emi) : (avgBal > 0 ? 999 : 0);
  if (balRatio >= 2 && zeroDays === 0) scores.balance = 95;
  else if (balRatio >= 1 && zeroDays <= 2) scores.balance = 80;
  else if (balRatio >= 0.5) scores.balance = 60;
  else if (balRatio >= 0.2) scores.balance = 40;
  else scores.balance = 15;

  // 8. debit_credit
  const totCredits = Number(data.total_credits_monthly || 0);
  const dcRatio = debits > 0 ? (totCredits / debits) : (totCredits > 0 ? 999 : 1.0);
  if (dcRatio >= 1.2) scores.debit_credit = 95;
  else if (dcRatio >= 1.0) scores.debit_credit = 75;
  else if (dcRatio >= 0.9) scores.debit_credit = 55;
  else if (dcRatio >= 0.8) scores.debit_credit = 30;
  else scores.debit_credit = 10;

  // 9. upi_cash
  const riskyUpi = Number(data.risky_upi_count || 0);
  const cashRatio = Number(data.cash_deposit_ratio || 0);
  if (riskyUpi === 0 && cashRatio < 0.1) scores.upi_cash = 90;
  else if (riskyUpi === 0 && cashRatio < 0.3) scores.upi_cash = 70;
  else if (riskyUpi <= 2) scores.upi_cash = 50;
  else if (riskyUpi <= 5) scores.upi_cash = 30;
  else scores.upi_cash = 10;

  // 10. credit_frequency
  const credFreq = Number(data.credit_frequency_monthly || 0);
  if (credFreq === 1) scores.credit_frequency = 95;
  else if (credFreq <= 2) scores.credit_frequency = 80;
  else if (credFreq <= 4) scores.credit_frequency = 60;
  else if (credFreq <= 6) scores.credit_frequency = 35;
  else scores.credit_frequency = 15;

  return scores;
}

function computePenalties(data) {
  const penalties = [];
  const bounces = Number(data.emi_bounces || 0);
  if (bounces === 1) {
    penalties.push({ reason: '1 EMI Bounce in statement', penalty: -50 });
  } else if (bounces >= 2) {
    penalties.push({ reason: `${bounces} Multiple EMI Bounces in statement`, penalty: -100 });
  }

  const riskyUpi = Number(data.risky_upi_count || 0);
  if (riskyUpi > 0) {
    penalties.push({ reason: `Risky / Betting UPI activity detected (${riskyUpi} txn)`, penalty: -75 });
  }

  const income = Number(data.monthly_income || 0);
  const emi = Number(data.total_emi_monthly || 0);
  const foir = income > 0 ? (emi / income) : 1.0;
  if (foir > 0.60) {
    penalties.push({ reason: `High FOIR obligation (${(foir * 100).toFixed(1)}% > 60%)`, penalty: -50 });
  }

  const debits = Number(data.total_debits_monthly || 0);
  const disposable = income - debits - emi;
  if (disposable < 0) {
    penalties.push({ reason: `Negative Monthly Disposable Income (Surplus: ₹${disposable.toFixed(0)})`, penalty: -50 });
  }

  const delay = Number(data.salary_delay_days || 0);
  if (delay > 15) {
    penalties.push({ reason: `Excessive Salary Delay (${delay} days > 15 days)`, penalty: -30 });
  }

  const odDays = Number(data.overdraft_days || 0);
  if (odDays > 0) {
    penalties.push({ reason: `Account entered Overdraft / Negative balance (${odDays} days)`, penalty: -30 });
  }

  const cashRatio = Number(data.cash_deposit_ratio || 0);
  if (cashRatio > 0.3) {
    penalties.push({ reason: `High Cash Deposit Ratio (${(cashRatio * 100).toFixed(1)}% > 30%)`, penalty: -20 });
  }

  const total_penalty = penalties.reduce((sum, p) => sum + p.penalty, 0);
  return { penalties, total_penalty };
}

function getGradeAndDecision(finalBrs) {
  if (finalBrs >= 800) {
    return { grade: 'A+', risk_level: 'Very Low', decision: 'Auto Approve' };
  } else if (finalBrs >= 750) {
    return { grade: 'A', risk_level: 'Low', decision: 'Approve' };
  } else if (finalBrs >= 700) {
    return { grade: 'B', risk_level: 'Medium', decision: 'Approve with Conditions' };
  } else if (finalBrs >= 650) {
    return { grade: 'C', risk_level: 'Medium-High', decision: 'Manual Review / Lower Amount' };
  } else if (finalBrs >= 600) {
    return { grade: 'D', risk_level: 'High', decision: 'Collateral / Reject' };
  } else {
    return { grade: 'E', risk_level: 'Very High', decision: 'Reject' };
  }
}

function computeLoanRecommendations(finalBrs, grade, data) {
  const income = Number(data.monthly_income || 0);
  const debits = Number(data.total_debits_monthly || 0);
  const emi = Number(data.total_emi_monthly || 0);
  const surplus = Math.max(0, income - debits - emi);
  const foir = income > 0 ? (emi / income) : 1;
  const bounces = Number(data.emi_bounces || 0);
  const riskyUpi = Number(data.risky_upi_count || 0);

  let maxLoan = 0;
  let maxEmiCapacity = 0;
  let suggestedTenure = 'N/A';
  let interestRate = 'N/A';
  let conditions = [];
  let approvalStatus = 'REJECT';

  if (grade === 'A+') {
    maxLoan = Math.min(500000, Math.max(25000, Math.round((surplus * 8) / 5000) * 5000));
    maxEmiCapacity = Math.round(surplus * 0.5);
    suggestedTenure = '6 – 12 Months';
    interestRate = '14% – 16% p.a.';
    approvalStatus = 'INSTANT APPROVE';
    conditions = ['Zero collateral required', 'Digital eNACH auto-debit', 'Paperless Instant Sanction'];
  } else if (grade === 'A') {
    maxLoan = Math.min(300000, Math.max(20000, Math.round((surplus * 6) / 5000) * 5000));
    maxEmiCapacity = Math.round(surplus * 0.45);
    suggestedTenure = '3 – 9 Months';
    interestRate = '16% – 20% p.a.';
    approvalStatus = 'STANDARD APPROVE';
    conditions = ['Digital eNACH mandatory', 'Basic KYC verification', 'Disbursal within 2 hours'];
  } else if (grade === 'B') {
    maxLoan = Math.min(150000, Math.max(15000, Math.round((surplus * 4.5) / 5000) * 5000));
    maxEmiCapacity = Math.round(surplus * 0.35);
    suggestedTenure = '3 – 6 Months';
    interestRate = '20% – 24% p.a.';
    approvalStatus = 'CONDITIONAL APPROVAL';
    conditions = ['Requires 1 recent salary slip', 'Strict eNACH mandate on salary account', 'Cap tenure to 6 months max'];
  } else if (grade === 'C') {
    maxLoan = Math.min(75000, Math.max(10000, Math.round((surplus * 3) / 5000) * 5000));
    maxEmiCapacity = Math.round(surplus * 0.25);
    suggestedTenure = '1 – 3 Months';
    interestRate = '24% – 28% p.a.';
    approvalStatus = 'MANUAL REVIEW';
    conditions = ['Manual credit manager review', 'Reduce requested loan ticket by 40%', 'Secondary contact / co-borrower recommended'];
  } else if (grade === 'D') {
    maxLoan = Math.min(35000, Math.max(5000, Math.round((surplus * 2) / 5000) * 5000));
    maxEmiCapacity = Math.round(surplus * 0.2);
    suggestedTenure = '1 Month Bullet / 60 Days';
    interestRate = '28% – 36% p.a.';
    approvalStatus = 'COLLATERAL REQUIRED';
    conditions = ['Past bounce/overdraft record detected', 'Security deposit or gold/asset guarantee required', 'High default probability'];
  } else {
    maxLoan = 0;
    maxEmiCapacity = 0;
    suggestedTenure = 'Not Eligible';
    interestRate = 'N/A';
    approvalStatus = 'HARD REJECT';
    conditions = [
      bounces > 0 ? `Unacceptable track: ${bounces} EMI Bounces` : 'High credit delinquency risk',
      riskyUpi > 0 ? `Betting / Gambling UPI activity (${riskyUpi} txns)` : 'Excessive indebtedness',
      foir > 0.6 ? `Critical FOIR (${(foir * 100).toFixed(0)}% > 60%)` : 'Insufficient disposable cashflow'
    ];
  }

  return {
    max_loan_limit: maxLoan,
    max_emi_capacity: maxEmiCapacity,
    suggested_tenure: suggestedTenure,
    interest_rate: interestRate,
    approval_status: approvalStatus,
    stipulations: conditions
  };
}

function calculateLeadBRS(rawJson) {
  const { normalized } = normalizeBsaInput(rawJson);
  const parameter_scores = computeParameterScores(normalized);

  let weighted_score = 0;
  for (const [key, weight] of Object.entries(WEIGHTS)) {
    weighted_score += (parameter_scores[key] || 0) * weight;
  }
  weighted_score = Number(weighted_score.toFixed(2));
  const base_brs = Number((300 + (weighted_score / 100) * 600).toFixed(2));
  const { penalties, total_penalty } = computePenalties(normalized);
  const final_brs = Math.min(900, Math.max(300, Math.round(base_brs + total_penalty)));
  const { grade, risk_level, decision } = getGradeAndDecision(final_brs);
  const loan_recommendations = computeLoanRecommendations(final_brs, grade, normalized);

  const income = Number(normalized.monthly_income || 0);
  const debits = Number(normalized.total_debits_monthly || 0);
  const emi = Number(normalized.total_emi_monthly || 0);
  const surplus = income - debits - emi;
  const foirPercent = income > 0 ? Math.round((emi / income) * 100) : 0;

  return {
    parameter_scores,
    weights: WEIGHTS,
    weighted_score,
    base_brs,
    penalties,
    total_penalty,
    final_brs,
    grade,
    risk_level,
    decision,
    loan_recommendations,
    cash_flow: {
      monthly_income: income,
      total_credits: Number(normalized.total_credits_monthly || 0),
      total_debits: debits,
      total_emi: emi,
      disposable_surplus: surplus,
      foir_percent: foirPercent
    },
    banking_profile: normalized
  };
}

module.exports = {
  STANDARD_FIELDS,
  SYNONYMS,
  WEIGHTS,
  normalizeBsaInput,
  calculateLeadBRS
};
