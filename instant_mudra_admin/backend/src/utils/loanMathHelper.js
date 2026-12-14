/**
 * Shared real-time loan financial calculations (Maturity Total Due vs Accrued Till Today)
 * Strictly derives values from actual DB columns with zero fake numeric fallbacks
 * (never fabricates 5000, 3997, 5400, 1.08, 1.24, 1.3, 30000, or 8 days).
 */

const DAY_MS = 1000 * 60 * 60 * 24;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function toPositiveNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeDailyRatePercent(rawRate) {
  const n = toPositiveNum(rawRate);
  if (n <= 0) return 0;
  return n > 10 ? n / 365.0 : n;
}

/**
 * Computes IST calendar-day midnight timestamp (in ms) so elapsed days match IST dates.
 */
function toISTMidnightMs(dateInput) {
  if (!dateInput) return null;
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
}

/**
 * Computes:
 * - principal
 * - netDisbursed
 * - dailyRatePercent
 * - tenureDays
 * - fullTenureInterest
 * - totalPayable (Full Maturity Total Due)
 * - accruedDue (Aaj Tak Ka Total Due = Principal + Accrued Interest till today/closure)
 * - accruedInterest
 * - daysElapsed
 * - totalPaid
 * - totalWaiver
 * - outstandingToday (Current Outstanding till today)
 * - outstandingTotal (Total Remaining till maturity)
 * - dpd, isOverdue, daysRemaining
 */
export function computeLoanAmounts({
  principal = 0,
  netDisbursed = 0,
  feesAmount = 0,
  storedTotalPayable = 0,
  storedInterestAmount = 0,
  rawDailyRate = 0,
  tenureDays = 0,
  disbursedOn = null,
  dueDate = null,
  closedOn = null,
  totalPaid = 0,
  totalWaiver = 0,
  isClosed = false
} = {}) {
  const principalAmt = toPositiveNum(principal);
  const feeAmt = toPositiveNum(feesAmount);
  const netDisbursedAmt =
    toPositiveNum(netDisbursed) ||
    (principalAmt > 0 && feeAmt > 0 && principalAmt > feeAmt ? Math.round((principalAmt - feeAmt) * 100) / 100 : principalAmt);

  let resolvedTenure = Math.max(0, Math.round(toPositiveNum(tenureDays)));
  const disbMs = toISTMidnightMs(disbursedOn);
  const dueMs = toISTMidnightMs(dueDate);
  if (resolvedTenure === 0 && disbMs !== null && dueMs !== null && dueMs >= disbMs) {
    resolvedTenure = Math.round((dueMs - disbMs) / DAY_MS);
  }

  let dailyRatePercent = normalizeDailyRatePercent(rawDailyRate);
  const storedPayable = toPositiveNum(storedTotalPayable);
  const storedInt = toPositiveNum(storedInterestAmount);

  // If rate was missing in DB but storedTotalPayable & tenure exist, derive true daily rate from DB values
  if (dailyRatePercent === 0 && principalAmt > 0 && resolvedTenure > 0 && storedPayable > principalAmt) {
    dailyRatePercent = ((storedPayable - principalAmt) / (principalAmt * resolvedTenure)) * 100;
  } else if (dailyRatePercent === 0 && principalAmt > 0 && resolvedTenure > 0 && storedInt > 0) {
    dailyRatePercent = (storedInt / (principalAmt * resolvedTenure)) * 100;
  }

  const computedFullInterest =
    principalAmt > 0 && dailyRatePercent > 0 && resolvedTenure > 0
      ? Math.round(principalAmt * (dailyRatePercent / 100) * resolvedTenure)
      : 0;
  const fullTenureInterest =
    storedInt > 0
      ? storedInt
      : storedPayable > principalAmt
        ? Math.round((storedPayable - principalAmt) * 100) / 100
        : computedFullInterest;

  const totalPayable = storedPayable > 0 ? storedPayable : principalAmt + computedFullInterest;

  const nowIstMs = toISTMidnightMs(new Date());
  const closeMs = toISTMidnightMs(closedOn);
  const refEndMs = isClosed && closeMs !== null ? closeMs : nowIstMs;

  const daysElapsed =
    disbMs !== null && refEndMs !== null
      ? Math.max(0, Math.floor((refEndMs - disbMs) / DAY_MS))
      : 0;

  const accruedInterest =
    principalAmt > 0 && dailyRatePercent > 0
      ? Math.round(principalAmt * (dailyRatePercent / 100) * daysElapsed)
      : 0;

  const rawAccruedDue = principalAmt + accruedInterest;
  const accruedDue =
    totalPayable > 0 && (resolvedTenure === 0 || daysElapsed <= resolvedTenure)
      ? Math.min(rawAccruedDue, totalPayable)
      : rawAccruedDue;

  let dpd = 0;
  let isOverdue = false;
  let daysRemaining = 0;
  // A due date cannot precede disbursement date (e.g. a reloan sharing Cycle 0's lead_id); only use dueMs >= disbMs or derive from disbMs + resolvedTenure.
  const effectiveDueMs =
    dueMs !== null && (disbMs === null || dueMs >= disbMs)
      ? dueMs
      : (disbMs !== null && resolvedTenure > 0 ? disbMs + resolvedTenure * DAY_MS : null);
  if (!isClosed && effectiveDueMs !== null && nowIstMs !== null) {
    const diffDays = Math.floor((nowIstMs - effectiveDueMs) / DAY_MS);
    if (diffDays > 0) {
      dpd = diffDays;
      isOverdue = true;
    } else {
      daysRemaining = Math.abs(diffDays);
    }
  }

  const paidAmt = toPositiveNum(totalPaid);
  const waiverAmt = toPositiveNum(totalWaiver);
  const settlementCredit = paidAmt + waiverAmt;

  const outstandingToday = isClosed ? 0 : Math.max(0, accruedDue - settlementCredit);
  const outstandingTotal = isClosed ? 0 : Math.max(0, totalPayable - settlementCredit);

  return {
    principal: principalAmt,
    netDisbursed: netDisbursedAmt,
    dailyRatePercent,
    tenureDays: resolvedTenure,
    fullTenureInterest,
    totalPayable,
    accruedDue,
    accruedInterest,
    daysElapsed,
    totalPaid: paidAmt,
    totalWaiver: waiverAmt,
    settlementCredit,
    outstandingToday,
    outstandingTotal,
    dpd,
    isOverdue,
    daysRemaining
  };
}
