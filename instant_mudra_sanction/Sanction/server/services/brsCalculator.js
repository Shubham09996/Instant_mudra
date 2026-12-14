/**
 * brsCalculator.js
 * Bank Readiness Score (BRS) Calculator conforming to strict scorecard rules.
 */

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

/**
 * Compute individual parameter scores (0 - 100)
 */
function computeParameterScores(data) {
  const scores = {};

  // 1. income_stability
  // gaps==0 && delay<=3 -> 95 | gaps<=1 && delay<=7 -> 80 | gaps<=2 && delay<=15 -> 60 | gaps<=3 -> 40 | else 20
  const gaps = Number(data.income_gaps || 0);
  const delay = Number(data.salary_delay_days || 0);
  if (gaps === 0 && delay <= 3) {
    scores.income_stability = 95;
  } else if (gaps <= 1 && delay <= 7) {
    scores.income_stability = 80;
  } else if (gaps <= 2 && delay <= 15) {
    scores.income_stability = 60;
  } else if (gaps <= 3) {
    scores.income_stability = 40;
  } else {
    scores.income_stability = 20;
  }

  // 2. avg_monthly_credits = average_monthly_credits / monthly_income
  // >=1.0 -> 95 | >=0.9 -> 80 | >=0.7 -> 60 | >=0.5 -> 35 | else 15
  const income = Number(data.monthly_income || 0);
  const avgCredits = Number(data.average_monthly_credits || 0);
  const creditsRatio = income > 0 ? (avgCredits / income) : 0;
  if (creditsRatio >= 1.0) {
    scores.avg_monthly_credits = 95;
  } else if (creditsRatio >= 0.9) {
    scores.avg_monthly_credits = 80;
  } else if (creditsRatio >= 0.7) {
    scores.avg_monthly_credits = 60;
  } else if (creditsRatio >= 0.5) {
    scores.avg_monthly_credits = 35;
  } else {
    scores.avg_monthly_credits = 15;
  }

  // 3. disposable_income = monthly_income - total_debits_monthly - total_emi_monthly
  // surplus/income ratio: >=0.30 -> 95 | >=0.20 -> 80 | >=0.10 -> 60 | >=0 -> 35 | else 10
  const debits = Number(data.total_debits_monthly || 0);
  const emi = Number(data.total_emi_monthly || 0);
  const disposable = income - debits - emi;
  const dispRatio = income > 0 ? (disposable / income) : (disposable >= 0 ? 0 : -1);
  if (dispRatio >= 0.30) {
    scores.disposable_income = 95;
  } else if (dispRatio >= 0.20) {
    scores.disposable_income = 80;
  } else if (dispRatio >= 0.10) {
    scores.disposable_income = 60;
  } else if (dispRatio >= 0) {
    scores.disposable_income = 35;
  } else {
    scores.disposable_income = 10;
  }

  // 4. foir = total_emi_monthly / monthly_income
  // <0.30 -> 95 | <0.40 -> 80 | <0.50 -> 60 | <0.60 -> 35 | else 15
  const foirRatio = income > 0 ? (emi / income) : (emi === 0 ? 0 : 1.0);
  if (foirRatio < 0.30) {
    scores.foir = 95;
  } else if (foirRatio < 0.40) {
    scores.foir = 80;
  } else if (foirRatio < 0.50) {
    scores.foir = 60;
  } else if (foirRatio < 0.60) {
    scores.foir = 35;
  } else {
    scores.foir = 15;
  }

  // 5. total_emi (based on emi_count)
  // <=1 -> 95 | ==2 -> 80 | ==3 -> 60 | <=5 -> 35 | else 15
  const emiCount = Number(data.emi_count || 0);
  if (emiCount <= 1) {
    scores.total_emi = 95;
  } else if (emiCount === 2) {
    scores.total_emi = 80;
  } else if (emiCount === 3) {
    scores.total_emi = 60;
  } else if (emiCount <= 5) {
    scores.total_emi = 35;
  } else {
    scores.total_emi = 15;
  }

  // 6. emi_bounce (based on emi_bounces)
  // 0 -> 95 | 1 -> 55 | 2 -> 25 | else 5
  const bounces = Number(data.emi_bounces || 0);
  if (bounces === 0) {
    scores.emi_bounce = 95;
  } else if (bounces === 1) {
    scores.emi_bounce = 55;
  } else if (bounces === 2) {
    scores.emi_bounce = 25;
  } else {
    scores.emi_bounce = 5;
  }

  // 7. balance (average_balance / total_emi_monthly)
  // ratio>=2 && zero_balance_days==0 -> 95 | ratio>=1 && zero_balance_days<=2 -> 80 | ratio>=0.5 -> 60 | ratio>=0.2 -> 40 | else 15
  const avgBal = Number(data.average_balance || 0);
  const zeroDays = Number(data.zero_balance_days || 0);
  const balRatio = emi > 0 ? (avgBal / emi) : (avgBal > 0 ? 999 : 0);
  if (balRatio >= 2 && zeroDays === 0) {
    scores.balance = 95;
  } else if (balRatio >= 1 && zeroDays <= 2) {
    scores.balance = 80;
  } else if (balRatio >= 0.5) {
    scores.balance = 60;
  } else if (balRatio >= 0.2) {
    scores.balance = 40;
  } else {
    scores.balance = 15;
  }

  // 8. debit_credit = total_credits_monthly / total_debits_monthly
  // >=1.2 -> 95 | >=1.0 -> 75 | >=0.9 -> 55 | >=0.8 -> 30 | else 10
  const totCredits = Number(data.total_credits_monthly || 0);
  const dcRatio = debits > 0 ? (totCredits / debits) : (totCredits > 0 ? 999 : 1.0);
  if (dcRatio >= 1.2) {
    scores.debit_credit = 95;
  } else if (dcRatio >= 1.0) {
    scores.debit_credit = 75;
  } else if (dcRatio >= 0.9) {
    scores.debit_credit = 55;
  } else if (dcRatio >= 0.8) {
    scores.debit_credit = 30;
  } else {
    scores.debit_credit = 10;
  }

  // 9. upi_cash:
  // risky_upi_count==0 && cash_deposit_ratio<0.1 -> 90 | risky_upi_count==0 && cash_deposit_ratio<0.3 -> 70 | risky_upi_count<=2 -> 50 | <=5 -> 30 | else 10
  const riskyUpi = Number(data.risky_upi_count || 0);
  const cashRatio = Number(data.cash_deposit_ratio || 0);
  if (riskyUpi === 0 && cashRatio < 0.1) {
    scores.upi_cash = 90;
  } else if (riskyUpi === 0 && cashRatio < 0.3) {
    scores.upi_cash = 70;
  } else if (riskyUpi <= 2) {
    scores.upi_cash = 50;
  } else if (riskyUpi <= 5) {
    scores.upi_cash = 30;
  } else {
    scores.upi_cash = 10;
  }

  // 10. credit_frequency (credit_frequency_monthly)
  // ==1 -> 95 | <=2 -> 80 | <=4 -> 60 | <=6 -> 35 | else 15
  const credFreq = Number(data.credit_frequency_monthly || 0);
  if (credFreq === 1) {
    scores.credit_frequency = 95;
  } else if (credFreq <= 2) {
    scores.credit_frequency = 80;
  } else if (credFreq <= 4) {
    scores.credit_frequency = 60;
  } else if (credFreq <= 6) {
    scores.credit_frequency = 35;
  } else {
    scores.credit_frequency = 15;
  }

  return scores;
}

/**
 * Calculate penalties based on red flag rules
 */
function computePenalties(data) {
  const penalties = [];

  // emi_bounces == 1 -> -50 | emi_bounces >= 2 -> -100
  const bounces = Number(data.emi_bounces || 0);
  if (bounces === 1) {
    penalties.push({ reason: '1 EMI Bounce in statement', penalty: -50 });
  } else if (bounces >= 2) {
    penalties.push({ reason: `${bounces} Multiple EMI Bounces in statement`, penalty: -100 });
  }

  // risky_upi_count > 0 -> -75
  const riskyUpi = Number(data.risky_upi_count || 0);
  if (riskyUpi > 0) {
    penalties.push({ reason: `Risky / Betting UPI activity detected (${riskyUpi} txn)`, penalty: -75 });
  }

  // foir > 0.60 -> -50
  const income = Number(data.monthly_income || 0);
  const emi = Number(data.total_emi_monthly || 0);
  const foir = income > 0 ? (emi / income) : 1.0;
  if (foir > 0.60) {
    penalties.push({ reason: `High FOIR obligation (${(foir * 100).toFixed(1)}% > 60%)`, penalty: -50 });
  }

  // disposable_income negative -> -50
  const debits = Number(data.total_debits_monthly || 0);
  const disposable = income - debits - emi;
  if (disposable < 0) {
    penalties.push({ reason: `Negative Monthly Disposable Income (Surplus: ₹${disposable.toFixed(0)})`, penalty: -50 });
  }

  // salary_delay_days > 15 -> -30
  const delay = Number(data.salary_delay_days || 0);
  if (delay > 15) {
    penalties.push({ reason: `Excessive Salary Delay (${delay} days > 15 days)`, penalty: -30 });
  }

  // overdraft_days > 0 -> -30
  const odDays = Number(data.overdraft_days || 0);
  if (odDays > 0) {
    penalties.push({ reason: `Account entered Overdraft / Negative balance (${odDays} days)`, penalty: -30 });
  }

  // cash_deposit_ratio > 0.3 -> -20
  const cashRatio = Number(data.cash_deposit_ratio || 0);
  if (cashRatio > 0.3) {
    penalties.push({ reason: `High Cash Deposit Ratio (${(cashRatio * 100).toFixed(1)}% > 30%)`, penalty: -20 });
  }

  const total_penalty = penalties.reduce((sum, p) => sum + p.penalty, 0);

  return { penalties, total_penalty };
}

/**
 * Determine Grade, Risk Level, and Decision based on Final BRS
 */
function getGradeAndDecision(finalBrs) {
  if (finalBrs >= 800) {
    return {
      grade: 'A+',
      risk_level: 'Very Low',
      decision: 'Auto Approve'
    };
  } else if (finalBrs >= 750) {
    return {
      grade: 'A',
      risk_level: 'Low',
      decision: 'Approve'
    };
  } else if (finalBrs >= 700) {
    return {
      grade: 'B',
      risk_level: 'Medium',
      decision: 'Approve with Conditions'
    };
  } else if (finalBrs >= 650) {
    return {
      grade: 'C',
      risk_level: 'Medium-High',
      decision: 'Manual Review / Lower Amount'
    };
  } else if (finalBrs >= 600) {
    return {
      grade: 'D',
      risk_level: 'High',
      decision: 'Collateral / Reject'
    };
  } else {
    return {
      grade: 'E',
      risk_level: 'Very High',
      decision: 'Reject'
    };
  }
}

/**
 * Full BRS Score calculation
 */
function calculateBRS(normalizedData) {
  const parameter_scores = computeParameterScores(normalizedData);

  // weighted_score = Σ (parameter_score × weight)
  let weighted_score = 0;
  for (const [key, weight] of Object.entries(WEIGHTS)) {
    const score = parameter_scores[key] || 0;
    weighted_score += score * weight;
  }
  weighted_score = Number(weighted_score.toFixed(2));

  // base_brs = 300 + (weighted_score / 100) × 600
  const base_brs = Number((300 + (weighted_score / 100) * 600).toFixed(2));

  // Red flag penalties
  const { penalties, total_penalty } = computePenalties(normalizedData);

  // final_brs = max(300, round(base_brs + total_penalty))
  const rawFinal = Math.round(base_brs + total_penalty);
  const final_brs = Math.min(900, Math.max(300, rawFinal));

  // Grade & Decision
  const { grade, risk_level, decision } = getGradeAndDecision(final_brs);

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
    decision
  };
}

module.exports = {
  WEIGHTS,
  computeParameterScores,
  computePenalties,
  getGradeAndDecision,
  calculateBRS
};
