/**
 * Dynamic Daily Interest & Overdue Calculation Engine
 * 
 * Business Rules:
 * 1. Disbursal & Status Requirement: Eligible when status is active/disbursed and disbursal date is set.
 * 2. Disbursal Day (Day 0 - Excluded): 0% interest on day of disbursal. Accrued interest = ₹0.
 * 3. Standard Active Tenure (Day 1 to Due Date): Accrues 1.0%/day on Principal from next calendar day.
 * 4. Overdue Penalty (Post Due Date): Standard interest capped at full term + 2.0%/day penalty on Principal for overdue days.
 * 5. UI Labels: "(Disbursal Day • 0% ROI)" on Day 0, "(N days elapsed)" during active tenure.
 */

function parseDate(dateInput) {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    const d = new Date(dateInput.getTime());
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? null : d;
  }
  const s = String(dateInput).trim();
  if (!s || s === 'N/A' || s === 'null' || s === 'undefined') return null;

  // DD-MM-YYYY or DD/MM/YYYY
  if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(s)) {
    const parts = s.split(/[-\/]/);
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? null : d;
  }

  // YYYY-MM-DD or YYYY/MM/DD
  if (/^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}/.test(s)) {
    const parts = s.split(/[-\/T ]/);
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    d.setHours(0, 0, 0, 0);
    return d;
  }
  return null;
}

function calculateLoanInterest(loan, targetDate = new Date()) {
  const tenureDays = Math.max(1, Number(loan.tenure || loan.tenure_days || loan.tenureDays || 8));
  const dailyRatePercent = (loan.interest_rate !== null && loan.interest_rate !== undefined ? Number(loan.interest_rate) : 1.0);
  const dailyRate = dailyRatePercent / 100;
  let principal = Number(loan.principal) || Number(loan.principal_amount) || 0;
  const explicitRepayable = Number(loan.total_repayable || loan.total_payable || 0);
  if (principal <= 0 && explicitRepayable > 0 && dailyRate >= 0) {
    principal = Math.round(explicitRepayable / (1 + dailyRate * tenureDays));
  }
  const penalRatePercent = 2.0;
  const penalRate = penalRatePercent / 100;
  const totalPaid = Number(loan.total_paid || loan.totalPaid || 0);

  const today = new Date(targetDate);
  today.setHours(0, 0, 0, 0);

  const disbDate = parseDate(
    loan.disbursed_on || 
    loan.disbursement_date || 
    loan.disbursementDate || 
    loan.disbursedDate || 
    loan.disbursed_at || 
    loan.created_at
  );

  let dueDate = parseDate(loan.due_date || loan.dueDate || loan.repay_date);
  if (!dueDate && disbDate) {
    dueDate = new Date(disbDate.getTime() + tenureDays * 24 * 60 * 60 * 1000);
    dueDate.setHours(0, 0, 0, 0);
  }

  // Calculate days elapsed from disbursal date
  let totalDaysFromDisbursal = 0;
  if (disbDate) {
    const diffTime = today.getTime() - disbDate.getTime();
    totalDaysFromDisbursal = Math.max(0, Math.floor(diffTime / (24 * 60 * 60 * 1000)));
  } else {
    totalDaysFromDisbursal = tenureDays;
  }

  // Overdue evaluation
  let isOverdue = false;
  let overdueDays = 0;
  let daysRemaining = tenureDays - totalDaysFromDisbursal;

  if (dueDate) {
    const diffToDue = dueDate.getTime() - today.getTime();
    const daysDiff = Math.round(diffToDue / (24 * 60 * 60 * 1000));
    daysRemaining = daysDiff;
    if (daysDiff < 0) {
      isOverdue = true;
      overdueDays = Math.abs(daysDiff);
    }
  } else if (totalDaysFromDisbursal > tenureDays) {
    isOverdue = true;
    overdueDays = totalDaysFromDisbursal - tenureDays;
  }

  const rawStatus = String(loan.status || 'Active').trim();
  const lowerStatus = rawStatus.toLowerCase();
  const isSettledOrClosed = ['closed', 'settled', 'paid', 'completed', 'cleared'].includes(lowerStatus) || Boolean(loan.closed_at || loan.settled_at);

  if (isSettledOrClosed) {
    isOverdue = false;
    overdueDays = 0;
  } else if (lowerStatus === 'overdue' && overdueDays === 0) {
    isOverdue = true;
    overdueDays = 1;
  }

  // 1. Day 0 (Disbursal Day): elapsedInterestDays = 0, standardInterestAccrued = 0
  // 2. Standard Active Tenure: elapsedInterestDays = min(tenureDays, totalDaysFromDisbursal)
  // 3. Overdue: elapsedInterestDays = tenureDays (full term capped)
  const isDisbursalDay = totalDaysFromDisbursal === 0;
  const elapsedInterestDays = isOverdue
    ? tenureDays
    : Math.max(0, Math.min(tenureDays, totalDaysFromDisbursal));

  const standardInterestAccrued = Math.round(principal * dailyRate * elapsedInterestDays);
  const fullTermStandardInterest = Math.round(principal * dailyRate * tenureDays);
  const fullTermRepayable = principal + fullTermStandardInterest;
  const penalFee = isOverdue && !isSettledOrClosed ? Math.round(principal * penalRate * overdueDays) : 0;
  const totalAccruedInterest = standardInterestAccrued + penalFee;

  // Total Repayable is the contractual amount payable after completion of the tenure days (+ penal fee if overdue)
  const totalRepayable = isOverdue ? (fullTermRepayable + penalFee) : fullTermRepayable;
  const calculatedTotalRepayable = totalRepayable;

  // Accrued amount up to today (Day 0 = Principal only, Day 1 = Principal + 1 day ROI, etc.)
  const accruedTotalTillDate = principal + totalAccruedInterest;

  const isPaid = isSettledOrClosed;
  const outstanding = isPaid ? 0 : Math.max(0, totalRepayable - totalPaid);

  // Determine standardized status
  let standardizedStatus = 'active';
  if (isPaid) {
    standardizedStatus = 'paid';
  } else if (isOverdue && overdueDays > 90) {
    standardizedStatus = 'defaulted';
  } else if (isOverdue && overdueDays > 60) {
    standardizedStatus = 'severe_overdue';
  } else if (isOverdue) {
    standardizedStatus = 'overdue';
  } else if (daysRemaining === 0) {
    standardizedStatus = 'due_today';
  } else if (lowerStatus === 'collection' || lowerStatus === 'in_collection' || lowerStatus === 'in collection') {
    standardizedStatus = 'in_collection';
  }

  // UI Label descriptor
  let tenurePeriodText = '';
  let interestBreakdownText = '';
  if (isDisbursalDay) {
    tenurePeriodText = '(Disbursal Day • 0% ROI)';
    interestBreakdownText = 'Disbursal Day (₹0.00 interest)';
  } else if (!isOverdue) {
    tenurePeriodText = `(${elapsedInterestDays} days elapsed @ ${dailyRatePercent.toFixed(2)}%/day)`;
    interestBreakdownText = `₹${standardInterestAccrued.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${elapsedInterestDays} days @ ${dailyRatePercent.toFixed(2)}%/day)`;
  } else {
    tenurePeriodText = `(${tenureDays} days full term + ${overdueDays} days overdue @ ${penalRatePercent.toFixed(2)}%/day)`;
    interestBreakdownText = `Regular: ₹${fullTermStandardInterest.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${tenureDays}d @ ${dailyRatePercent.toFixed(2)}%/day) + Penal: ₹${penalFee.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${overdueDays}d @ ${penalRatePercent.toFixed(2)}%/day)`;
  }

  const formulaApplied = isDisbursalDay
    ? `Principal ₹${principal.toLocaleString('en-IN')} (Disbursal Day • 0% ROI)`
    : isOverdue
    ? `Regular: ₹${principal.toLocaleString('en-IN')} × ${dailyRatePercent.toFixed(2)}% × ${tenureDays}d + Overdue: ₹${principal.toLocaleString('en-IN')} × ${penalRatePercent.toFixed(2)}% × ${overdueDays}d`
    : `Regular: ₹${principal.toLocaleString('en-IN')} × ${dailyRatePercent.toFixed(2)}% × ${elapsedInterestDays}d (${elapsedInterestDays} days elapsed)`;

  return {
    principal,
    tenureDays,
    dailyRatePercent,
    penalRatePercent,
    isDisbursalDay,
    totalDaysFromDisbursal,
    elapsedInterestDays,
    daysRemaining,
    isOverdue,
    overdueDays,
    standardInterestAccrued,
    regularInterest: standardInterestAccrued,
    fullTermStandardInterest,
    fullTermRepayable,
    penalFee,
    overdueInterest: penalFee,
    totalAccruedInterest,
    accruedTotalTillDate,
    calculatedTotalRepayable,
    totalRepayable,
    totalDue: totalRepayable,
    totalPaid,
    outstanding,
    currentOutstanding: outstanding,
    isPaid,
    standardizedStatus,
    tenurePeriodText,
    interestBreakdownText,
    formulaApplied,
    regularPeriodText: isDisbursalDay 
      ? `₹0.00 (Disbursal Day • 0% ROI)`
      : `₹${standardInterestAccrued.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${elapsedInterestDays} days @ ${dailyRatePercent.toFixed(2)}%/day)`,
    overduePeriodText: isOverdue 
      ? `₹${penalFee.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${overdueDays} days @ ${penalRatePercent.toFixed(2)}%/day)`
      : '₹0.00 (0 days overdue)',
  };
}

module.exports = {
  parseDate,
  calculateLoanInterest,
};
