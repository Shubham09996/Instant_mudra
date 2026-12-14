import React, { useState, useMemo } from "react";

// Format currency in Indian Rupees (₹)
const formatInr = (num: number): string => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
};

// Date helper functions
const toDateInputString = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseLocalDate = (str: string): Date | null => {
  if (!str) return null;
  const [y, m, d] = str.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

const formatReadableDate = (dateStr: string): string => {
  if (!dateStr) return "-";
  const dt = parseLocalDate(dateStr);
  if (!dt) return "-";
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export function LoanCalculatorPage() {
  // Input parameters
  const [principal, setPrincipal] = useState<number | "">("");
  const [disbursalDate, setDisbursalDate] = useState<string>("2026-09-01");
  const [dueDate, setDueDate] = useState<string>("2026-10-01");
  const [regularDailyRate, setRegularDailyRate] = useState<number | "">("");

  const [paymentDate, setPaymentDate] = useState<string>("2026-10-06");
  const [overdueDailyRate, setOverdueDailyRate] = useState<number | "">("");

  const [showSchedule, setShowSchedule] = useState<boolean>(false);
  const [copiedToast, setCopiedToast] = useState<boolean>(false);

  // Effective rates with fallback defaults (1.0% and 2.0%)
  const effectiveRegularRate = useMemo(() => {
    if (regularDailyRate === "" || regularDailyRate === undefined) return 1.0;
    return Math.max(0, Number(regularDailyRate));
  }, [regularDailyRate]);

  const effectiveOverdueRate = useMemo(() => {
    if (overdueDailyRate === "" || overdueDailyRate === undefined) return 2.0;
    return Math.max(0, Number(overdueDailyRate));
  }, [overdueDailyRate]);

  // 1. Calculate Tenure Days: Disbursal ke agle din se lekar Due Date tak
  const tenureDays = useMemo(() => {
    if (!disbursalDate || !dueDate) return 0;
    const d1 = parseLocalDate(disbursalDate);
    const d2 = parseLocalDate(dueDate);
    if (!d1 || !d2) return 0;
    const diffTime = d2.getTime() - d1.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  }, [disbursalDate, dueDate]);

  // Effective Payment Date (defaults to Due Date if empty)
  const effectivePaymentDate = useMemo(() => {
    if (paymentDate) return paymentDate;
    if (dueDate) return dueDate;
    return "";
  }, [paymentDate, dueDate]);

  // 2. Calculate Overdue Days: Due Date se lekar Payment Date tak
  const overdueDays = useMemo(() => {
    if (!dueDate || !effectivePaymentDate) return 0;
    const d2 = parseLocalDate(dueDate);
    const dPay = parseLocalDate(effectivePaymentDate);
    if (!d2 || !dPay) return 0;
    const diffTime = dPay.getTime() - d2.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  }, [dueDate, effectivePaymentDate]);

  // Next day of disbursal (Interest Start Date)
  const interestStartDateFormatted = useMemo(() => {
    if (!disbursalDate) return "-";
    const dt = parseLocalDate(disbursalDate);
    if (!dt) return "-";
    dt.setDate(dt.getDate() + 1);
    return formatReadableDate(toDateInputString(dt));
  }, [disbursalDate]);

  // When Disbursal Date changes, sync Due Date if empty
  const handleDisbursalDateChange = (newDisbursalStr: string) => {
    setDisbursalDate(newDisbursalStr);
    if (newDisbursalStr && !dueDate) {
      const dt = parseLocalDate(newDisbursalStr);
      if (dt) {
        dt.setDate(dt.getDate() + 30);
        const newDue = toDateInputString(dt);
        setDueDate(newDue);
        if (!paymentDate) {
          setPaymentDate(newDue);
        }
      }
    }
  };

  // When Due Date changes, sync payment date if payment date was earlier
  const handleDueDateChange = (newDueStr: string) => {
    setDueDate(newDueStr);
    if (!paymentDate || paymentDate < newDueStr) {
      setPaymentDate(newDueStr);
    }
  };

  // Quick Preset Handlers
  const handleSetTenurePreset = (days: number) => {
    const baseDateStr = disbursalDate || toDateInputString(new Date());
    if (!disbursalDate) {
      setDisbursalDate(baseDateStr);
    }
    const dt = parseLocalDate(baseDateStr) || new Date();
    dt.setDate(dt.getDate() + days);
    const newDueDate = toDateInputString(dt);
    setDueDate(newDueDate);
    if (paymentDate && paymentDate < newDueDate) {
      setPaymentDate(newDueDate);
    }
  };

  const handleSetOverduePreset = (odDays: number) => {
    const baseDueStr = dueDate || toDateInputString(new Date());
    if (!dueDate) {
      setDueDate(baseDueStr);
    }
    const dt = parseLocalDate(baseDueStr) || new Date();
    dt.setDate(dt.getDate() + odDays);
    setPaymentDate(toDateInputString(dt));
  };

  const handleLoadExample = () => {
    setPrincipal(10000);
    setDisbursalDate("2026-09-01");
    setDueDate("2026-10-01"); // 30 Days (02-Sep to 01-Oct)
    setRegularDailyRate(1.0);
    setPaymentDate("2026-10-06"); // 5 Days Overdue (02-Oct to 06-Oct)
    setOverdueDailyRate(2.0);
  };

  const handleReset = () => {
    setPrincipal("");
    setDisbursalDate("");
    setDueDate("");
    setRegularDailyRate("");
    setPaymentDate("");
    setOverdueDailyRate("");
  };

  // Core Math Calculation (ALWAYS ON PRINCIPAL ONLY)
  const calc = useMemo(() => {
    const P = Math.max(0, Number(principal) || 0);
    const T = tenureDays;
    const R_reg = effectiveRegularRate;
    const OD = overdueDays;
    const R_od = effectiveOverdueRate;

    // Regular Interest = P * (R_reg / 100) * T
    const dailyInterest = (P * R_reg) / 100;
    const totalInterest = dailyInterest * T;
    const amountOnDueDate = P + totalInterest;

    // Overdue Penalty = P * (R_od / 100) * OD (Strictly on Principal Amount)
    const dailyPenalty = (P * R_od) / 100;
    const totalPenalty = dailyPenalty * OD;

    // Total Final Amount = Principal + Regular Interest + Overdue Penalty on Principal
    const totalPayable = P + totalInterest + totalPenalty;

    // Day-by-Day schedule starting from next day of disbursal
    const schedule = [];
    const totalDays = T + OD;
    let runningInterest = 0;

    if (disbursalDate && totalDays > 0) {
      for (let i = 1; i <= totalDays; i++) {
        const dt = parseLocalDate(disbursalDate);
        if (!dt) break;
        dt.setDate(dt.getDate() + i);
        const isLate = i > T;
        const dpd = isLate ? i - T : 0;
        const dayRate = isLate ? R_od : R_reg;
        const dayAmt = isLate ? dailyPenalty : dailyInterest;

        runningInterest += dayAmt;

        schedule.push({
          dayNumber: i,
          dateFormatted: formatReadableDate(toDateInputString(dt)),
          isLate,
          statusText: isLate ? `Overdue DPD +${dpd}` : `Tenure Day ${i}`,
          rate: dayRate,
          dailyAmount: dayAmt,
          runningTotal: P + runningInterest,
        });
      }
    }

    return {
      principal: P,
      tenureDays: T,
      dailyInterest,
      totalInterest,
      amountOnDueDate,
      overdueDays: OD,
      dailyPenalty,
      totalPenalty,
      totalPayable,
      schedule,
    };
  }, [principal, tenureDays, effectiveRegularRate, overdueDays, effectiveOverdueRate, disbursalDate]);

  // WhatsApp Quote Text
  const handleCopyWhatsApp = () => {
    if (!calc.principal) {
      alert("Please enter a principal loan amount first.");
      return;
    }

    const text =
      `*FRIENDLY SALARY LOAN REPAYMENT BREAKDOWN*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📅 Disbursal Date: ${formatReadableDate(disbursalDate)}\n` +
      `📅 Due Date: ${formatReadableDate(dueDate)} (${calc.tenureDays} Days Tenure)\n` +
      `📅 Payment Date: ${formatReadableDate(effectivePaymentDate)}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `💰 *Loan Principal:* ${formatInr(calc.principal)}\n` +
      `📈 *Interest (${effectiveRegularRate}%/day × ${calc.tenureDays}d):* ${formatInr(calc.totalInterest)}\n` +
      `📌 *Due Date Amount:* ${formatInr(calc.amountOnDueDate)}\n` +
      (calc.overdueDays > 0
        ? `⚠️ *Overdue Delay:* ${calc.overdueDays} Days Late\n` +
          `🚨 *Overdue Penalty (${effectiveOverdueRate}%/day on Principal):* ${formatInr(calc.totalPenalty)}\n`
        : `✅ *Overdue Delay:* 0 Days (On-Time)\n`) +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🔥 *TOTAL PAYABLE: ${formatInr(calc.totalPayable)}*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `_Friendly Salary Financial Services_`;

    navigator.clipboard.writeText(text);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2200);
  };

  return (
    <div style={{ maxWidth: 1140, margin: "0 auto", padding: "20px 24px 80px", color: "#0F172A" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          marginBottom: 22,
          background: "#FFFFFF",
          padding: "16px 20px",
          borderRadius: 12,
          border: "1px solid #E2E8F0",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 800, color: "#0F172A", display: "flex", alignItems: "center", gap: 8 }}>
            <span>🧮</span>
            <span>Loan & Overdue Repayment Calculator</span>
          </h1>
          <p style={{ margin: "3px 0 0", fontSize: "0.82rem", color: "#64748B" }}>
            Instant dynamic loan interest and late penalty calculator (strictly calculated on principal amount).
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={handleLoadExample}
            style={{
              background: "#EEF2FF",
              color: "#4F46E5",
              border: "1px solid #C7D2FE",
              padding: "7px 14px",
              borderRadius: 8,
              fontSize: "0.8rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ⚡ Load ₹10k Example (30d + 5d OD)
          </button>
          <button
            type="button"
            onClick={handleReset}
            style={{
              background: "#F8FAFC",
              color: "#475569",
              border: "1px solid #E2E8F0",
              padding: "7px 12px",
              borderRadius: 8,
              fontSize: "0.8rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            style={{
              background: "#059669",
              color: "#FFFFFF",
              border: "none",
              padding: "7px 14px",
              borderRadius: 8,
              fontSize: "0.8rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span>💬</span>
            <span>{copiedToast ? "Copied!" : "WhatsApp Slip"}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Left Inputs vs Right Slip */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr", gap: 22, alignItems: "start" }}>
        {/* ================================================================= */}
        {/* LEFT COLUMN: Clean Form Inputs */}
        {/* ================================================================= */}
        <div
          style={{
            background: "#FFFFFF",
            borderRadius: 14,
            border: "1px solid #E2E8F0",
            padding: 22,
            boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
            display: "flex",
            flexDirection: "column",
            gap: 18,
          }}
        >
          <div style={{ borderBottom: "1px solid #F1F5F9", paddingBottom: 10 }}>
            <h2 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 800, color: "#1E293B" }}>
              Loan Parameters
            </h2>
          </div>

          {/* Principal Amount */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 700, color: "#334155" }}>
                Loan Amount (₹)
              </label>
              <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#2563EB" }}>
                {calc.principal > 0 ? formatInr(calc.principal) : "₹0.00"}
              </span>
            </div>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#64748B", fontWeight: 700 }}>
                ₹
              </span>
              <input
                type="number"
                min={100}
                step={500}
                placeholder="Enter loan amount (e.g. 10000)"
                value={principal}
                onChange={e => setPrincipal(e.target.value === "" ? "" : Number(e.target.value))}
                style={{
                  width: "100%",
                  padding: "10px 12px 10px 30px",
                  background: "#F8FAFC",
                  border: "1.5px solid #CBD5E1",
                  borderRadius: 8,
                  fontSize: "1rem",
                  fontWeight: 700,
                  color: "#0F172A",
                  outline: "none",
                }}
              />
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              {[5000, 10000, 20000, 30000, 50000, 100000].map(amt => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setPrincipal(amt)}
                  style={{
                    background: principal === amt ? "#2563EB" : "#F1F5F9",
                    color: principal === amt ? "#FFFFFF" : "#475569",
                    border: "none",
                    padding: "3px 9px",
                    borderRadius: 6,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ₹{amt >= 100000 ? `${amt / 100000}L` : `${amt / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          {/* Disbursal Date & Due Date */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#334155", marginBottom: 5 }}>
                📅 Disbursal Date
              </label>
              <input
                type="date"
                value={disbursalDate}
                onChange={e => handleDisbursalDateChange(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  background: "#F8FAFC",
                  border: "1.5px solid #CBD5E1",
                  borderRadius: 8,
                  fontSize: "0.82rem",
                  color: "#0F172A",
                  fontWeight: 600,
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "#334155", marginBottom: 5 }}>
                📅 Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={e => handleDueDateChange(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  background: "#F8FAFC",
                  border: "1.5px solid #CBD5E1",
                  borderRadius: 8,
                  fontSize: "0.82rem",
                  color: "#0F172A",
                  fontWeight: 600,
                }}
              />
            </div>
          </div>

          {/* Auto-Calculated Tenure Display Box */}
          <div
            style={{
              background: "#F0FDF4",
              border: "1px solid #BBF7D0",
              borderRadius: 8,
              padding: "9px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 600 }}>
                Auto-Calculated Tenure (Day after disbursal up to due date):
              </div>
              <div style={{ fontSize: "0.74rem", color: "#15803D", marginTop: 2 }}>
                {disbursalDate && dueDate ? (
                  <>From <strong>{interestStartDateFormatted}</strong> to <strong>{formatReadableDate(dueDate)}</strong></>
                ) : (
                  <span style={{ color: "#64748B" }}>Select disbursal and due dates to calculate</span>
                )}
              </div>
            </div>
            <div
              style={{
                fontSize: "0.95rem",
                fontWeight: 800,
                color: "#166534",
                background: "#DCFCE7",
                padding: "3px 10px",
                borderRadius: 6,
                border: "1px solid #86EFAC",
              }}
            >
              {tenureDays} Days
            </div>
          </div>

          {/* Quick Tenure Preset Chips */}
          <div style={{ marginTop: -8 }}>
            <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
              Quick Tenure Presets (Auto-sets Due Date):
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[7, 15, 30, 45, 60, 90].map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleSetTenurePreset(d)}
                  style={{
                    background: tenureDays === d ? "#ECFDF5" : "#F8FAFC",
                    color: tenureDays === d ? "#059669" : "#64748B",
                    border: tenureDays === d ? "1px solid #10B981" : "1px solid #E2E8F0",
                    padding: "3px 8px",
                    borderRadius: 6,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {d} Days
                </button>
              ))}
            </div>
          </div>

          {/* Regular Interest Rate */}
          <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 8, border: "1px solid #E2E8F0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#334155" }}>
                📈 Regular Daily Interest Rate (% / day)
              </label>
              <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#059669" }}>
                +{formatInr(calc.dailyInterest)} / day ({effectiveRegularRate}%/d)
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                placeholder="1.0"
                value={regularDailyRate}
                onChange={e => setRegularDailyRate(e.target.value === "" ? "" : Number(e.target.value))}
                style={{
                  width: 90,
                  padding: "6px 8px",
                  background: "#FFFFFF",
                  border: "1.5px solid #CBD5E1",
                  borderRadius: 6,
                  fontSize: "0.85rem",
                  fontWeight: 800,
                  color: "#059669",
                  textAlign: "center",
                }}
              />
              <span style={{ fontSize: "0.78rem", color: "#64748B" }}>
                % per day on Principal (default: 1.0%)
              </span>
            </div>
          </div>

          {/* Payment Date & Overdue Delay (Always on Principal) */}
          <div style={{ background: "#FEF2F2", padding: 14, borderRadius: 10, border: "1px solid #FECACA" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 800, color: "#991B1B" }}>
                ⚠️ Actual Payment Date & Late Fee
              </label>
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  padding: "2px 7px",
                  borderRadius: 4,
                  background: overdueDays > 0 ? "#FEE2E2" : "#ECFDF5",
                  color: overdueDays > 0 ? "#DC2626" : "#059669",
                }}
              >
                {overdueDays > 0 ? `${overdueDays} Days Late` : "0 Days (On-Time)"}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 8 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", color: "#7F1D1D", fontWeight: 600, marginBottom: 3 }}>
                  📅 Payment Date
                </label>
                <input
                  type="date"
                  value={effectivePaymentDate}
                  onChange={e => setPaymentDate(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "6px 8px",
                    background: "#FFFFFF",
                    border: "1.5px solid #FCA5A5",
                    borderRadius: 6,
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    color: "#0F172A",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.74rem", color: "#7F1D1D", fontWeight: 600, marginBottom: 3 }}>
                  Late Penalty Rate (% / day)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  placeholder="2.0"
                  value={overdueDailyRate}
                  onChange={e => setOverdueDailyRate(e.target.value === "" ? "" : Number(e.target.value))}
                  style={{
                    width: "100%",
                    padding: "6px 8px",
                    background: "#FFFFFF",
                    border: "1.5px solid #FCA5A5",
                    borderRadius: 6,
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    color: "#DC2626",
                  }}
                />
              </div>
            </div>

            {/* Quick Overdue Preset Chips */}
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 8 }}>
              <button
                type="button"
                onClick={() => handleSetOverduePreset(0)}
                style={{
                  background: overdueDays === 0 ? "#DC2626" : "#FFFFFF",
                  color: overdueDays === 0 ? "#FFFFFF" : "#7F1D1D",
                  border: "1px solid #FECACA",
                  padding: "2px 7px",
                  borderRadius: 4,
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                On Due Date (0d)
              </button>
              {[1, 3, 5, 10, 15, 30].map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleSetOverduePreset(d)}
                  style={{
                    background: overdueDays === d ? "#DC2626" : "#FFFFFF",
                    color: overdueDays === d ? "#FFFFFF" : "#7F1D1D",
                    border: "1px solid #FECACA",
                    padding: "2px 7px",
                    borderRadius: 4,
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  +{d}d Late
                </button>
              ))}
            </div>

            {/* Clean Note confirming Penalty is strictly on Principal */}
            <div style={{ fontSize: "0.72rem", color: "#991B1B", fontWeight: 600, borderTop: "1px solid #FEE2E2", paddingTop: 6, display: "flex", alignItems: "center", gap: 5 }}>
              <span>🔒</span>
              <span>Late fee penalty is strictly calculated on the Principal amount{calc.principal > 0 ? ` (${formatInr(calc.principal)})` : ""}.</span>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* RIGHT COLUMN: Clean Customer Repayment Slip */}
        {/* ================================================================= */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Main Hero Card */}
          <div
            style={{
              background: "linear-gradient(135deg, #1E1B4B 0%, #0F172A 100%)",
              borderRadius: 14,
              padding: "20px 24px",
              color: "#FFFFFF",
              boxShadow: "0 4px 14px rgba(15, 23, 42, 0.15)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#C7D2FE", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                TOTAL AMOUNT TO PAY
              </span>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 800,
                  padding: "3px 8px",
                  borderRadius: 20,
                  background: calc.overdueDays > 0 ? "rgba(239, 68, 68, 0.25)" : "rgba(16, 185, 129, 0.25)",
                  color: calc.overdueDays > 0 ? "#FCA5A5" : "#6EE7B7",
                }}
              >
                {calc.overdueDays > 0 ? `⚠️ ${calc.overdueDays} Days Late Fee Included` : `✅ On-Time Repayment`}
              </span>
            </div>

            <div style={{ fontSize: "2.6rem", fontWeight: 900, color: "#FFFFFF", fontFamily: "var(--mono)", letterSpacing: "-0.02em" }}>
              {formatInr(calc.totalPayable)}
            </div>

            <div
              style={{
                marginTop: 10,
                background: "rgba(255, 255, 255, 0.08)",
                padding: "8px 12px",
                borderRadius: 6,
                fontSize: "0.78rem",
                color: "#E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 4,
              }}
            >
              <span>
                ₹{calc.principal.toLocaleString("en-IN")} (Principal) + ₹{calc.totalInterest.toLocaleString("en-IN")} ({calc.tenureDays}d Interest) + ₹{calc.totalPenalty.toLocaleString("en-IN")} ({calc.overdueDays}d Late Fee)
              </span>
              <span style={{ fontWeight: 800, color: "#93C5FD" }}>
                = {formatInr(calc.totalPayable)}
              </span>
            </div>
          </div>

          {/* 4 Summary Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
            <div style={{ background: "#FFFFFF", padding: "14px 16px", borderRadius: 10, border: "1px solid #E2E8F0" }}>
              <div style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                Principal Loan
              </div>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0F172A", margin: "3px 0" }}>
                {formatInr(calc.principal)}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#64748B" }}>
                Disbursed: {formatReadableDate(disbursalDate)}
              </div>
            </div>

            <div style={{ background: "#FFFFFF", padding: "14px 16px", borderRadius: 10, border: "1px solid #A7F3D0" }}>
              <div style={{ fontSize: "0.7rem", color: "#059669", fontWeight: 700, textTransform: "uppercase" }}>
                Regular Interest
              </div>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#059669", margin: "3px 0" }}>
                {formatInr(calc.totalInterest)}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#64748B" }}>
                {calc.tenureDays} Days ({interestStartDateFormatted} to {formatReadableDate(dueDate)})
              </div>
            </div>

            <div style={{ background: "#FFFFFF", padding: "14px 16px", borderRadius: 10, border: "1px solid #BAE6FD" }}>
              <div style={{ fontSize: "0.7rem", color: "#0284C7", fontWeight: 700, textTransform: "uppercase" }}>
                Due Date Total
              </div>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0284C7", margin: "3px 0" }}>
                {formatInr(calc.amountOnDueDate)}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#64748B" }}>
                Due on: {formatReadableDate(dueDate)}
              </div>
            </div>

            <div style={{ background: "#FFFFFF", padding: "14px 16px", borderRadius: 10, border: "1px solid #FECACA" }}>
              <div style={{ fontSize: "0.7rem", color: "#DC2626", fontWeight: 700, textTransform: "uppercase" }}>
                Late Fee Penalty
              </div>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#DC2626", margin: "3px 0" }}>
                {formatInr(calc.totalPenalty)}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#DC2626" }}>
                {calc.overdueDays} Days Late ({effectiveOverdueRate}%/day on Principal)
              </div>
            </div>
          </div>

          {/* Clean Itemized Invoice Table */}
          <div style={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", overflow: "hidden" }}>
            <div style={{ padding: "10px 16px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#334155" }}>
                📋 Detailed Repayment Statement
              </span>
              <span style={{ fontSize: "0.74rem", color: "#64748B" }}>
                Payment Date: {formatReadableDate(effectivePaymentDate)}
              </span>
            </div>

            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <tbody>
                <tr style={{ borderBottom: "1px solid #F1F5F9" }}>
                  <td style={{ padding: "10px 16px", color: "#334155", fontWeight: 600 }}>Loan Principal</td>
                  <td style={{ padding: "10px 16px", color: "#64748B", fontSize: "0.75rem" }}>Disbursed on {formatReadableDate(disbursalDate)}</td>
                  <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 700, color: "#0F172A" }}>
                    {formatInr(calc.principal)}
                  </td>
                </tr>

                <tr style={{ borderBottom: "1px solid #F1F5F9" }}>
                  <td style={{ padding: "10px 16px", color: "#059669", fontWeight: 600 }}>Regular Interest</td>
                  <td style={{ padding: "10px 16px", color: "#64748B", fontSize: "0.75rem" }}>
                    {calc.tenureDays} Days ({interestStartDateFormatted} to {formatReadableDate(dueDate)}) × {effectiveRegularRate}%/d
                  </td>
                  <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 700, color: "#059669" }}>
                    +{formatInr(calc.totalInterest)}
                  </td>
                </tr>

                <tr style={{ background: "#F0F9FF", borderBottom: "1px solid #BAE6FD" }}>
                  <td style={{ padding: "10px 16px", color: "#0369A1", fontWeight: 700 }}>Due Date Total</td>
                  <td style={{ padding: "10px 16px", color: "#0369A1", fontSize: "0.75rem" }}>Maturity Date: {formatReadableDate(dueDate)}</td>
                  <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 800, color: "#0369A1" }}>
                    {formatInr(calc.amountOnDueDate)}
                  </td>
                </tr>

                <tr style={{ borderBottom: "1px solid #F1F5F9" }}>
                  <td style={{ padding: "10px 16px", color: "#DC2626", fontWeight: 600 }}>Overdue Penalty</td>
                  <td style={{ padding: "10px 16px", color: "#64748B", fontSize: "0.75rem" }}>
                    {calc.overdueDays} Days Late × {effectiveOverdueRate}% per day strictly on Principal
                  </td>
                  <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 700, color: "#DC2626" }}>
                    +{formatInr(calc.totalPenalty)}
                  </td>
                </tr>

                <tr style={{ background: "#EEF2FF", borderTop: "2px solid #C7D2FE" }}>
                  <td style={{ padding: "12px 16px", fontWeight: 800, color: "#312E81", fontSize: "0.92rem" }}>
                    Total Amount Due
                  </td>
                  <td style={{ padding: "12px 16px", color: "#4338CA", fontSize: "0.75rem" }}>
                    Payable on {formatReadableDate(effectivePaymentDate)}
                  </td>
                  <td style={{ padding: "12px 16px", textAlign: "right", fontWeight: 900, color: "#312E81", fontSize: "1.15rem" }}>
                    {formatInr(calc.totalPayable)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Collapsible Day-by-Day Statement */}
          <div style={{ background: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0", padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <button
                type="button"
                onClick={() => setShowSchedule(v => !v)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#2563EB",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: 0,
                }}
              >
                <span>{showSchedule ? "▼" : "▶"}</span>
                <span>View Day-by-Day Accrual Statement ({calc.schedule.length} Days)</span>
              </button>
            </div>

            {showSchedule && (
              <div style={{ marginTop: 12, maxHeight: 260, overflowY: "auto", border: "1px solid #E2E8F0", borderRadius: 6 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.75rem" }}>
                  <thead style={{ position: "sticky", top: 0, background: "#F8FAFC", zIndex: 1 }}>
                    <tr style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <th style={{ padding: "8px 10px", textAlign: "left", color: "#64748B" }}>Day</th>
                      <th style={{ padding: "8px 10px", textAlign: "left", color: "#64748B" }}>Date</th>
                      <th style={{ padding: "8px 10px", textAlign: "left", color: "#64748B" }}>Status</th>
                      <th style={{ padding: "8px 10px", textAlign: "right", color: "#64748B" }}>Daily Charge</th>
                      <th style={{ padding: "8px 10px", textAlign: "right", color: "#64748B" }}>Running Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calc.schedule.length > 0 ? (
                      calc.schedule.map(row => (
                        <tr
                          key={row.dayNumber}
                          style={{
                            borderBottom: "1px solid #F1F5F9",
                            background: row.isLate ? "#FEF2F2" : "#FFFFFF",
                          }}
                        >
                          <td style={{ padding: "6px 10px", color: "#64748B" }}>Day {row.dayNumber}</td>
                          <td style={{ padding: "6px 10px", color: "#0F172A", fontWeight: 600 }}>{row.dateFormatted}</td>
                          <td style={{ padding: "6px 10px" }}>
                            <span
                              style={{
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                padding: "2px 6px",
                                borderRadius: 4,
                                background: row.isLate ? "#FEE2E2" : "#ECFDF5",
                                color: row.isLate ? "#DC2626" : "#059669",
                              }}
                            >
                              {row.statusText}
                            </span>
                          </td>
                          <td style={{ padding: "6px 10px", textAlign: "right", color: row.isLate ? "#DC2626" : "#059669", fontWeight: 600 }}>
                            +{formatInr(row.dailyAmount)}
                          </td>
                          <td style={{ padding: "6px 10px", textAlign: "right", fontWeight: 700, color: "#0F172A" }}>
                            {formatInr(row.runningTotal)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} style={{ padding: "12px", textAlign: "center", color: "#94A3B8" }}>
                          No schedule to display. Enter dates and loan amount.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoanCalculatorPage;
