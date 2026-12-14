/**
 * "Amount to Pay Till Date" Dynamic Accrual & Delay Penalty Calculation Engine
 * 
 * CORE BUSINESS RULES:
 * 1. Principal Basis Calculation: Accrual is calculated strictly on the principal loan amount (or bank_disbursed_amount).
 * 2. Dual-Tier Daily Interest Rates:
 *    - Within Contractual Tenure: Regular Daily ROI (e.g. 1.0% per day on Principal, or contractual ROI / 365).
 *    - Post-Due Delay (Overdue / DPD > 0): Contractual tenure gets capped at regular rate, and all subsequent overdue days accrue a Delay Penalty Interest of 2.0% per day on Principal.
 * 3. Calendar Days Elapsed:
 *    - Starts counting from the next calendar day following disbursal date (T0 + 1).
 *    - regularDays = Math.min(totalDaysPassed, tenureDaysLimit)
 *    - delayDays = Math.max(0, totalDaysPassed - tenureDaysLimit)
 * 4. Paid & Closed Protection:
 *    - If status is Closed, Preclosed, Settled, Paid, or if totalPaid >= grossPayable, amountToPayTillDate is strictly 0.
 * 5. Deduction of Prior Recoveries:
 *    - Any partial payment or prior recovery (totalPaid) is deducted from gross payable:
 *      amountToPayTillDate = Math.max(0, (principal + totalAccruedInterest) - totalPaid)
 * 6. Dynamic Future Settlement Simulation:
 *    - When an agent selects a future settlement date, the engine dynamically projects elapsed days, delay days, and interest up to that selected target date.
 */

/**
 * Robust date parser supporting DD-MM-YYYY, YYYY-MM-DD, and "DD Mon YYYY"
 */
function parseSafeDate(dStr) {
  if (!dStr) return null;
  if (dStr instanceof Date) return isNaN(dStr.getTime()) ? null : dStr;
  try {
    const str = String(dStr).trim();
    if (!str || str === 'N/A' || str === 'null' || str === 'undefined') return null;

    if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(str)) {
      const parts = str.split(/[-\/]/);
      return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
    }
    const monMatch = str.match(/^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s](\d{4})/);
    if (monMatch) {
      const months = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
      const mIdx = months.indexOf(monMatch[2].toLowerCase().slice(0, 3));
      if (mIdx !== -1) return new Date(Number(monMatch[3]), mIdx, Number(monMatch[1]));
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Pure calculation engine for Amount to Pay Till Date
 */
function calculateAmountToPayTillDate(params = {}) {
  const principal = Number(params.principal) || 0;
  const totalPaid = Number(params.totalPaid) || 0;
  const dailyRoiRate = params.dailyRoiPercent !== undefined && params.dailyRoiPercent !== null ? Number(params.dailyRoiPercent) : 1.0;
  const delayRoiRate = params.delayRoiPercent !== undefined && params.delayRoiPercent !== null ? Number(params.delayRoiPercent) : 2.0;
  const rawStatus = String(params.status || "").toLowerCase();
  const isClosedOrSettled = 
    rawStatus.includes("closed") || 
    rawStatus.includes("preclose") || 
    rawStatus.includes("settled") || 
    rawStatus.includes("paid");

  if (isClosedOrSettled || principal <= 0) {
    return {
      principal,
      totalDaysPassed: 0,
      regularDays: 0,
      delayDays: 0,
      regularInterest: 0,
      delayInterest: 0,
      totalInterestTillDate: 0,
      grossPayable: principal,
      totalPaid,
      amountToPayTillDate: 0,
      isDelayed: false,
      dailyRoiRate,
      delayRoiRate,
    };
  }

  const dDisb = parseSafeDate(params.disbursedDate);
  const dTarget = parseSafeDate(params.targetDate) || new Date();

  if (!dDisb) {
    return {
      principal,
      totalDaysPassed: 0,
      regularDays: 0,
      delayDays: 0,
      regularInterest: 0,
      delayInterest: 0,
      totalInterestTillDate: 0,
      grossPayable: principal,
      totalPaid,
      amountToPayTillDate: Math.max(0, principal - totalPaid),
      isDelayed: false,
      dailyRoiRate,
      delayRoiRate,
    };
  }

  // Normalize to start of day (midnight) to count calendar days
  const tDisb = new Date(dDisb.getFullYear(), dDisb.getMonth(), dDisb.getDate()).getTime();
  const tTarget = new Date(dTarget.getFullYear(), dTarget.getMonth(), dTarget.getDate()).getTime();
  const diffMs = tTarget - tDisb;
  const totalDaysPassed = diffMs > 0 ? Math.floor(diffMs / (1000 * 60 * 60 * 24)) : 0;

  // Resolve tenure limit (fall back to due date difference or default 30 days)
  let resolvedTenure = Number(params.tenureDays) || 0;
  if (resolvedTenure <= 0 && params.dueDate) {
    const dDue = parseSafeDate(params.dueDate);
    if (dDue) {
      const tDue = new Date(dDue.getFullYear(), dDue.getMonth(), dDue.getDate()).getTime();
      const schedDays = Math.round((tDue - tDisb) / (1000 * 60 * 60 * 24));
      if (schedDays > 0) resolvedTenure = schedDays;
    }
  }
  const tenureLimit = resolvedTenure > 0 ? resolvedTenure : 30;

  // Split elapsed days
  const regularDays = Math.min(totalDaysPassed, tenureLimit);
  const delayDays = Math.max(0, totalDaysPassed - tenureLimit);
  const isDelayed = delayDays > 0;

  // Calculate accrued interests
  const regularInterest = Math.round(principal * (dailyRoiRate / 100) * regularDays);
  const delayInterest = Math.round(principal * (delayRoiRate / 100) * delayDays);
  const totalInterestTillDate = regularInterest + delayInterest;
  const grossPayable = principal + totalInterestTillDate;
  const amountToPayTillDate = Math.max(0, grossPayable - totalPaid);

  return {
    principal,
    totalDaysPassed,
    regularDays,
    delayDays,
    regularInterest,
    delayInterest,
    totalInterestTillDate,
    grossPayable,
    totalPaid,
    amountToPayTillDate,
    isDelayed,
    dailyRoiRate,
    delayRoiRate,
  };
}

module.exports = {
  parseSafeDate,
  calculateAmountToPayTillDate,
};
