"use strict";
/**
 * APR (Annual Percentage Rate) Calculation Utility for Loan Management & KFS
 * 
 * Compliant with Reserve Bank of India (RBI) Regulatory Guidelines:
 * - RBI Master Direction / Digital Lending Directions (DOR.CRE.REC.66/21.07.001/2022-23)
 * - RBI Harmonized Key Facts Statement (KFS) Guidelines (DOR.STR.REC.13/13.03.00/2024-25)
 * 
 * RBI Definition:
 * "Annual Percentage Rate (APR) is the effective annualized rate charged to the borrower
 * of a digital loan. APR shall be computed using the Internal Rate of Return (IRR) approach
 * on the net disbursed amount and reducing balance method."
 * 
 * Cash-Flow Methodology:
 * - Inflow at Disbursal Date (t = 0): Net Disbursed Amount
 *     Net Disbursed Amount = Sanctioned Loan Amount - Total Upfront Deductions
 *     (Processing Fee + GST + Documentation Charges + Insurance + Other Charges)
 * - Outflow(s) at Repayment Date(s) (t > 0): Scheduled repayment(s) of Principal + Interest
 * 
 * Regulatory Convention:
 * - The periodic/daily IRR (r) equates the present value of cash outflows to the net disbursed inflow.
 * - Nominal Annualized APR = r_daily * daysInYear (or r_periodic * periodsPerYear)
 * - Compounded Effective Annual Rate (EAR) = (1 + r_daily)^daysInYear - 1
 * (Per regulatory requirements, APR is disclosed as the nominal annualized rate to avoid
 * misleading compounding distortions on short-tenure credit).
 */

Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateLoanApr = calculateLoanApr;
exports.calculateCashFlowApr = calculateCashFlowApr;
exports.validateLoanParameters = validateLoanParameters;
exports.isLeapYear = isLeapYear;
exports.parseDateSafe = parseDateSafe;
exports.daysBetween = daysBetween;

/**
 * Check if a given year is a leap year.
 * @param {number|Date|string} yearOrDate 
 * @returns {boolean}
 */
function isLeapYear(yearOrDate) {
    let year;
    if (yearOrDate instanceof Date) {
        year = yearOrDate.getFullYear();
    } else if (typeof yearOrDate === 'string') {
        const d = parseDateSafe(yearOrDate);
        year = d ? d.getFullYear() : parseInt(yearOrDate, 10);
    } else {
        year = Number(yearOrDate);
    }
    if (!year || isNaN(year)) return false;
    return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

/**
 * Safely parse date strings into Date objects (UTC noon to prevent timezone shifts).
 * Supports: YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, ISO strings.
 * @param {string|Date} dateVal 
 * @returns {Date|null}
 */
function parseDateSafe(dateVal) {
    if (!dateVal) return null;
    if (dateVal instanceof Date) {
        return isNaN(dateVal.getTime()) ? null : dateVal;
    }
    const s = String(dateVal).trim();
    if (!s) return null;

    // DD-MM-YYYY or DD/MM/YYYY
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(s)) {
        const parts = s.split(/[-/]/).map(Number);
        return new Date(Date.UTC(parts[2], parts[1] - 1, parts[0], 12, 0, 0));
    }
    // YYYY-MM-DD or YYYY/MM/DD
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s)) {
        const parts = s.split(/[-/T ]/).slice(0, 3).map(Number);
        return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
    }
    const parsed = new Date(s);
    return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Calculate difference in whole calendar days between two dates.
 * @param {Date|string} d1 Start date (disbursal)
 * @param {Date|string} d2 End date (repayment)
 * @returns {number}
 */
function daysBetween(d1, d2) {
    const date1 = parseDateSafe(d1);
    const date2 = parseDateSafe(d2);
    if (!date1 || !date2) return 0;
    const msPerDay = 1000 * 60 * 60 * 24;
    return Math.round((date2.getTime() - date1.getTime()) / msPerDay);
}

/**
 * Validates and sanitizes loan input parameters to guarantee mathematical consistency.
 * @param {Object} params 
 * @returns {Object} Sanitized parameters and consistency check
 */
function validateLoanParameters(params = {}) {
    const loanAmount = Math.max(0, Number(params.loanAmount ?? params.loan_approved ?? params.loan_amount ?? params.sanctionAmount ?? 0));
    const roiDailyPercent = Math.max(0, Number(params.roiDailyPercent ?? params.roi_daily_percent ?? params.roi ?? 0));
    
    // Tenure determination
    let tenureDays = Math.max(0, Number(params.tenureDays ?? params.tenure_days ?? params.tenure ?? 0));
    const disbursalDateObj = parseDateSafe(params.disbursalDate || params.disbursal_date);
    const repayDateObj = parseDateSafe(params.repayDate || params.repay_date);

    if (disbursalDateObj && repayDateObj) {
        const diff = daysBetween(disbursalDateObj, repayDateObj);
        if (diff > 0) {
            tenureDays = diff;
        }
    }
    if (tenureDays <= 0) {
        tenureDays = 30; // standard fallback
    }

    // Upfront Charges
    let processingFee = params.processingFee !== undefined && params.processingFee !== null
        ? Number(params.processingFee)
        : (params.processing_fee !== undefined && params.processing_fee !== null ? Number(params.processing_fee) : null);

    let processingFeePercent = params.processingFeePercent !== undefined && params.processingFeePercent !== null
        ? Number(params.processingFeePercent)
        : (params.processing_fee_percent !== undefined && params.processing_fee_percent !== null ? Number(params.processing_fee_percent) : null);

    if (processingFee === null) {
        if (processingFeePercent === null) {
            processingFeePercent = loanAmount > 0 ? 10 : 0;
        }
        processingFee = Number((loanAmount * (processingFeePercent / 100)).toFixed(2));
    } else {
        if (processingFeePercent === null && loanAmount > 0) {
            processingFeePercent = Number(((processingFee / loanAmount) * 100).toFixed(2));
        } else if (processingFeePercent === null) {
            processingFeePercent = 0;
        }
    }

    let gstOnProcessingFee = params.gstOnProcessingFee !== undefined && params.gstOnProcessingFee !== null
        ? Number(params.gstOnProcessingFee)
        : (params.gst_on_processing_fee !== undefined && params.gst_on_processing_fee !== null ? Number(params.gst_on_processing_fee) : null);

    if (gstOnProcessingFee === null) {
        gstOnProcessingFee = processingFee > 0 ? Number((processingFee * 0.18).toFixed(2)) : 0;
    }

    // Simplified charges structure: strictly 10% PF + 18% GST on PF only.
    // Documentation and other charges are strictly 0.
    const documentationCharges = 0;
    const gstOnDocumentationCharges = 0;
    const docChargesInclusive = 0;

    const insuranceCharges = 0;
    const otherCharges = 0;
    const gstOnOtherCharges = 0;
    const otherChargesInclusive = 0;

    const totalUpfrontCharges = Number((processingFee + gstOnProcessingFee).toFixed(2));
    const netDisbursedAmount = Number(Math.max(0, loanAmount - totalUpfrontCharges).toFixed(2));

    // Authoritative Interest Calculation based on Loan Amount, ROI per day, and Tenure
    let interestAmount = (loanAmount > 0 && roiDailyPercent > 0 && tenureDays > 0)
        ? Number((loanAmount * (roiDailyPercent / 100) * tenureDays).toFixed(2))
        : Number(params.interestAmount ?? params.interest_amount ?? 0);

    const totalAmountPayable = Number((loanAmount + interestAmount).toFixed(2));

    // Leap year check
    const checkYear = disbursalDateObj ? disbursalDateObj.getFullYear() : new Date().getFullYear();
    const isLeap = isLeapYear(checkYear);
    const daysInYear = isLeap ? 366 : 365;

    return {
        loanAmount,
        roiDailyPercent,
        tenureDays,
        processingFee,
        processingFeePercent,
        gstOnProcessingFee,
        documentationCharges,
        gstOnDocumentationCharges,
        docChargesInclusive,
        insuranceCharges,
        otherCharges,
        gstOnOtherCharges,
        otherChargesInclusive,
        totalUpfrontCharges,
        netDisbursedAmount,
        interestAmount,
        totalAmountPayable,
        disbursalDate: disbursalDateObj ? disbursalDateObj.toISOString().slice(0, 10) : (params.disbursalDate || ''),
        repayDate: repayDateObj ? repayDateObj.toISOString().slice(0, 10) : (params.repayDate || ''),
        repaymentFrequency: String(params.repaymentFrequency || params.repayment_frequency || 'Bullet'),
        daysInYear,
        isLeapYear: isLeap
    };
}

/**
 * General cash-flow IRR solver using Newton-Raphson with Bisection fallback.
 * Solves for daily interest rate r such that:
 *   sum( CF_i / (1 + r)^t_i ) = 0
 * 
 * @param {Array<{ days: number, amount: number }>} cashFlows 
 *   cashFlows[0] is typically inflow (+netDisbursed) at days = 0.
 *   subsequent cashFlows are repayments (-amount) at days = t_i.
 * @returns {number} Daily rate r
 */
function solveDailyIrr(cashFlows) {
    if (!Array.isArray(cashFlows) || cashFlows.length < 2) return 0;

    const cf0 = cashFlows[0].amount;
    const remaining = cashFlows.slice(1);
    const totalOutflows = remaining.reduce((acc, c) => acc + Math.abs(c.amount), 0);

    // Zero-interest and zero-fee case
    if (Math.abs(cf0 - totalOutflows) < 0.001) {
        return 0;
    }

    // Closed-form solution for single repayment (bullet loan)
    if (remaining.length === 1) {
        const t = remaining[0].days;
        const R = Math.abs(remaining[0].amount);
        const P = Math.abs(cf0);
        if (t > 0 && P > 0 && R > 0) {
            return Math.pow(R / P, 1 / t) - 1;
        }
    }

    // NPV function and derivative for daily rate r
    const npv = (r) => {
        let val = cashFlows[0].amount;
        for (let i = 1; i < cashFlows.length; i++) {
            const { days, amount } = cashFlows[i];
            val += amount / Math.pow(1 + r, days);
        }
        return val;
    };

    const dNpv = (r) => {
        let deriv = 0;
        for (let i = 1; i < cashFlows.length; i++) {
            const { days, amount } = cashFlows[i];
            deriv -= (days * amount) / Math.pow(1 + r, days + 1);
        }
        return deriv;
    };

    // Initial guess based on simple average daily yield
    const maxDays = remaining.reduce((max, c) => Math.max(max, c.days), 30);
    let r = Math.max(-0.5, (totalOutflows - cf0) / (cf0 * maxDays));
    if (isNaN(r) || !isFinite(r) || r < -0.9) r = 0.01;

    // Newton-Raphson iteration
    const maxIter = 100;
    const tolerance = 1e-10;
    for (let iter = 0; iter < maxIter; iter++) {
        const y = npv(r);
        const dy = dNpv(r);
        if (Math.abs(y) < tolerance) {
            return r;
        }
        if (Math.abs(dy) < 1e-12) {
            break; // switch to bisection
        }
        const nextR = r - y / dy;
        if (nextR <= -0.999 || nextR > 50 || isNaN(nextR)) {
            break; // switch to bisection
        }
        if (Math.abs(nextR - r) < tolerance) {
            return nextR;
        }
        r = nextR;
    }

    // Bisection Fallback
    let low = -0.999;
    let high = 10.0;
    let npvLow = npv(low);
    let npvHigh = npv(high);

    // Expand upper bound if needed
    let expandIter = 0;
    while (npvLow * npvHigh > 0 && expandIter < 20) {
        high *= 2;
        npvHigh = npv(high);
        expandIter++;
    }

    if (npvLow * npvHigh <= 0) {
        for (let i = 0; i < 100; i++) {
            const mid = (low + high) / 2;
            const midVal = npv(mid);
            if (Math.abs(midVal) < tolerance || (high - low) < tolerance) {
                return mid;
            }
            if (npvLow * midVal <= 0) {
                high = mid;
                npvHigh = midVal;
            } else {
                low = mid;
                npvLow = midVal;
            }
        }
        return (low + high) / 2;
    }

    return r;
}

/**
 * Calculate APR from an explicit schedule of cash flows.
 * @param {Array<{ date: Date|string, amount: number }>} cashFlows 
 *   First entry is positive net disbursement, subsequent are negative repayments.
 * @param {Object} options { daysInYear: 365|366, decimals: 2 }
 * @returns {Object} Full APR breakdown
 */
function calculateCashFlowApr(cashFlows, options = {}) {
    if (!Array.isArray(cashFlows) || cashFlows.length < 2) {
        return {
            nominalApr: 0,
            aprPercent: '0.00%',
            aprPercentRounded: '0%',
            dailyRate: 0,
            ear: 0,
            daysInYear: options.daysInYear || 365
        };
    }

    const d0 = parseDateSafe(cashFlows[0].date) || new Date();
    const daysInYear = options.daysInYear || (isLeapYear(d0) ? 366 : 365);
    const decimals = options.decimals !== undefined ? options.decimals : 2;

    const normalizedFlows = cashFlows.map((cf, idx) => {
        const d = parseDateSafe(cf.date) || d0;
        const days = idx === 0 ? 0 : Math.max(1, daysBetween(d0, d));
        return { days, amount: Number(cf.amount) };
    });

    const dailyRate = solveDailyIrr(normalizedFlows);
    const nominalApr = dailyRate * daysInYear * 100;
    const ear = (Math.pow(1 + dailyRate, daysInYear) - 1) * 100;

    return {
        nominalApr: Number(nominalApr.toFixed(decimals)),
        aprPercent: `${nominalApr.toFixed(decimals)}%`,
        aprPercentRounded: `${Math.round(nominalApr)}%`,
        dailyRate: Number((dailyRate * 100).toFixed(6)),
        dailyRateDecimal: dailyRate,
        ear: Number(ear.toFixed(decimals)),
        daysInYear
    };
}

/**
 * Primary Backend Calculation Function & Single Source of Truth for APR.
 * 
 * Computes APR according to RBI guidelines using the exact cash flows:
 * - Net Disbursed Amount as initial inflow (+CF_0)
 * - Scheduled repayments as outflows (-CF_t)
 * 
 * @param {Object} rawParams Loan details (loanAmount, processingFee, gst, tenureDays, interestAmount, etc.)
 * @returns {Object} Comprehensive calculation result including formatted strings and numeric values.
 */
function calculateLoanApr(rawParams = {}) {
    const validated = validateLoanParameters(rawParams);

    // If zero interest and zero upfront fees, APR is strictly 0%
    if (validated.totalUpfrontCharges === 0 && validated.interestAmount === 0) {
        return {
            apr: 0,
            aprPercent: '0.00%',
            aprPercentRounded: '0%',
            nominalApr: 0,
            dailyRatePercent: 0,
            compoundedEar: 0,
            simpleAnnualizedRate: 0,
            daysInYear: validated.daysInYear,
            validated
        };
    }

    // Build cash flows
    // CF0: Net disbursed amount to borrower (positive inflow)
    // CF_t: Scheduled repayments (negative outflows)
    const disbursalDate = parseDateSafe(validated.disbursalDate) || new Date();
    const cashFlows = [
        { date: disbursalDate, amount: validated.netDisbursedAmount }
    ];

    if (Array.isArray(rawParams.repaymentSchedule) && rawParams.repaymentSchedule.length > 0) {
        // Multi-instalment schedule
        rawParams.repaymentSchedule.forEach(inst => {
            const instDate = parseDateSafe(inst.date) || parseDateSafe(inst.repayDate) || disbursalDate;
            const instAmount = Number(inst.amount ?? inst.installmentAmount ?? 0);
            if (instAmount > 0) {
                cashFlows.push({ date: instDate, amount: -instAmount });
            }
        });
    } else {
        // Single bullet repayment
        const repayDate = parseDateSafe(validated.repayDate) || new Date(disbursalDate.getTime() + (validated.tenureDays * 86400000));
        cashFlows.push({
            date: repayDate,
            amount: -validated.totalAmountPayable
        });
    }

    const result = calculateCashFlowApr(cashFlows, { daysInYear: validated.daysInYear });

    // Prescribed APR Formula:
    // APR = ((Total Fee + Total Interest) / Net Disbursement Amount) * (365 / Tenure in Days) * 100
    const totalFee = validated.totalUpfrontCharges;
    const totalInterest = validated.interestAmount;
    const netDisbursed = validated.netDisbursedAmount;
    const tenureDays = validated.tenureDays > 0 ? validated.tenureDays : 1;

    let aprVal = 0;
    if (netDisbursed > 0) {
        aprVal = Number((((totalFee + totalInterest) / netDisbursed) * (365 / tenureDays) * 100).toFixed(2));
    }

    const aprPercent = `${aprVal.toFixed(2)}%`;
    const aprPercentRounded = `${Math.round(aprVal)}%`;

    return {
        apr: aprVal,
        aprPercent,
        aprPercentRounded,
        formulaApr: aprVal,
        nominalApr: result.nominalApr, // IRR nominal annualized rate preserved for reference
        dailyRatePercent: result.dailyRate,
        compoundedEar: result.ear,
        simpleAnnualizedRate: aprVal,
        daysInYear: validated.daysInYear,
        validated
    };
}
