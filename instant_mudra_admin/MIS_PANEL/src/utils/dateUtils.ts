/**
 * Universal Indian Standard Time (IST - Asia/Kolkata) Date & Time Utilities
 * Mandatory across the entire Friendly Salary Admin & CRM Ecosystem
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

export function parseSafeDate(val?: any): Date | null {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const str = String(val).trim();
  if (!str || str === '—' || str.toLowerCase() === 'invalid date' || str.toLowerCase() === 'null') return null;
  const cleanStr = str.replace(/\bSept\b/gi, 'Sep');

  // Match ISO / MySQL YYYY-MM-DD HH:mm:ss without timezone offset (assume IST)
  const mysqlMatch = cleanStr.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (mysqlMatch) {
    const d = new Date(`${mysqlMatch[1]}-${mysqlMatch[2]}-${mysqlMatch[3]}T${mysqlMatch[4]}:${mysqlMatch[5]}:${mysqlMatch[6] || '00'}+05:30`);
    if (!isNaN(d.getTime())) return d;
  }

  // Match Indian DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = cleanStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const hour = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
    const minute = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const second = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
    const d = new Date(year, month, day, hour, minute, second);
    if (!isNaN(d.getTime())) return d;
  }

  let d = new Date(cleanStr);
  if (!isNaN(d.getTime())) {
    const yr = d.getFullYear();
    if (yr < 2020 && !cleanStr.includes(String(yr))) {
      d.setFullYear(new Date().getFullYear());
    }
    return d;
  }
  return null;
}

/**
 * Checks if input has a genuine time component (hours/minutes)
 */
export function hasTimeComponent(val?: any): boolean {
  if (!val) return false;
  if (val instanceof Date) {
    return val.getHours() !== 0 || val.getMinutes() !== 0 || val.getSeconds() !== 0;
  }
  const str = String(val).trim();
  return /[:\s](\d{1,2}:\d{2})|([ap]m)|(T\d{2}:\d{2})/i.test(str);
}

/**
 * Format any timestamp or date into Indian Standard Time (IST)
 * Standard Full Format: "DD MMM YYYY, hh:mm A" (e.g., "11 Sep 2026, 02:30 PM")
 * If input has no time component, outputs date-only to avoid false "12:00 AM".
 */
export function formatToIST(val?: string | number | Date | null, fallback: string = '—'): string {
  if (!val) return fallback;
  const d = parseSafeDate(val);
  if (!d) return fallback;
  
  if (!hasTimeComponent(val)) {
    return formatDateIST(d, fallback);
  }

  return d.toLocaleString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

/**
 * Format date only into IST: "DD MMM YYYY" (e.g., "11 Sep 2026")
 */
export function formatDateIST(val?: string | number | Date | null, fallback: string = '—'): string {
  const d = parseSafeDate(val);
  if (!d) return fallback;
  
  return d.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Format time only into IST: "hh:mm A" or "hh:mm:ss A" (e.g., "02:30 PM" or "02:30:45 PM")
 */
export function formatTimeIST(val?: string | number | Date | null, includeSeconds: boolean = false, fallback: string = '—'): string {
  const d = parseSafeDate(val);
  if (!d) return fallback;
  
  return d.toLocaleTimeString('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true
  });
}

/**
 * Live Navbar Clock String: "DD MMM YYYY · hh:mm:ss AM/PM IST"
 */
export function getLiveClockIST(): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timeStr = now.toLocaleTimeString('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
  return `${dateStr} · ${timeStr} IST`;
}

/**
 * Get current date in YYYY-MM-DD format based on IST timezone
 */
export function getTodayISTString(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(now); // Output format: YYYY-MM-DD
}

/**
 * Get yesterday's date in YYYY-MM-DD format in IST
 */
export function getYesterdayISTString(): string {
  const todayStr = getTodayISTString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const istDate = new Date(Date.UTC(y, m - 1, d));
  istDate.setUTCDate(istDate.getUTCDate() - 1);
  return istDate.toISOString().split('T')[0];
}

/**
 * Get IST Date range for current week (Monday to Today)
 */
export function getThisWeekISTRange(): { start: string; end: string } {
  const todayStr = getTodayISTString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const istDate = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = istDate.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  istDate.setUTCDate(istDate.getUTCDate() - diffToMonday);
  const monStr = istDate.toISOString().split('T')[0];
  return { start: monStr, end: todayStr };
}

/**
 * Get IST Date range for last 7 days (today and prior 6 days)
 */
export function getLast7DaysISTRange(): { start: string; end: string } {
  const todayStr = getTodayISTString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const istDate = new Date(Date.UTC(y, m - 1, d));
  istDate.setUTCDate(istDate.getUTCDate() - 6);
  return { start: istDate.toISOString().split('T')[0], end: todayStr };
}

/**
 * Get IST Date range for current month (1st of month to Today)
 */
export function getThisMonthISTRange(): { start: string; end: string } {
  const todayStr = getTodayISTString();
  const [y, m] = todayStr.split('-');
  return { start: `${y}-${m}-01`, end: todayStr };
}

/**
 * Get IST Date range for previous month
 */
export function getPreviousMonthISTRange(): { start: string; end: string } {
  const todayStr = getTodayISTString();
  const [currY, currM] = todayStr.split('-').map(Number);
  let prevY = currY;
  let prevM = currM - 1;
  if (prevM === 0) {
    prevM = 12;
    prevY = currY - 1;
  }
  const lastDay = new Date(prevY, prevM, 0).getDate();
  const padM = String(prevM).padStart(2, '0');
  const padD = String(lastDay).padStart(2, '0');
  return { start: `${prevY}-${padM}-01`, end: `${prevY}-${padM}-${padD}` };
}

/**
 * Get IST Date range for current year (Jan 1 to Today)
 */
export function getThisYearISTRange(): { start: string; end: string } {
  const todayStr = getTodayISTString();
  const [y] = todayStr.split('-');
  return { start: `${y}-01-01`, end: todayStr };
}

/**
 * Parse customer object or date string into standard YYYY-MM-DD key in IST
 */
export function parseCustomerISTDateKey(val: any): string | null {
  if (!val) return null;
  const raw = typeof val === 'object' && !(val instanceof Date)
    ? (val.stageDate || val.disbursedAt || val.disbursed_on || val.disbursed_at || val.rejectedAt || val.rejected_at || val.creditAssignedAt || val.credit_assigned_at || val.fcu_assigned_at || val.appliedOn || val.submittedAt || val.created_at || val.createdAt || val.joined || val.dueDate || val.due_date || val.date || val.timestamp)
    : val;
  if (!raw || raw === '—') return null;

  if (raw instanceof Date) {
    if (isNaN(raw.getTime())) return null;
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(raw);
  }

  const str = String(raw).trim();
  // Already in YYYY-MM-DD format
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  // Text like "29 Sept 2026", "29-Sep-2026", "29 Sep 2026, 02:30 PM", "21 Aug 2026 (7d left)"
  const textMatch = str.match(/(\d{1,2})[\s-]+([A-Za-z]+)[\s-]+(\d{4})/);
  if (textMatch) {
    const day = textMatch[1].padStart(2, '0');
    const monKey = textMatch[2].toLowerCase().slice(0, 3);
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const mIdx = months.indexOf(monKey);
    if (mIdx !== -1) {
      return `${textMatch[3]}-${String(mIdx + 1).padStart(2, '0')}-${day}`;
    }
  }

  // If ISO or Date parseable or MySQL string "YYYY-MM-DD HH:mm:ss"
  const d = parseSafeDate(str);
  if (d && !isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
  }

  return null;
}

/**
 * Convert Date to IST ISO-like string
 */
export function toISTISOString(date: Date = new Date()): string {
  return date.toLocaleString('sv-SE', { timeZone: IST_TIMEZONE }).replace(' ', 'T') + '+05:30';
}

/**
 * Universal IST Date Range Validator
 */
export function isDateInRange(dateVal: any, start?: string, end?: string): boolean {
  if (!start && !end) return true;
  const key = parseCustomerISTDateKey(dateVal);
  if (!key) return false;
  const normStart = start ? (parseCustomerISTDateKey(start) || start.trim()) : "";
  const normEnd = end ? (parseCustomerISTDateKey(end) || end.trim()) : "";
  if (normStart && key < normStart) return false;
  if (normEnd && key > normEnd) return false;
  return true;
}

/**
 * Universal Loan Tenure Calculator
 * Rule: Tenure is calculated starting from the day AFTER disbursement date up to the scheduled due date (end date).
 * Formula: diffInDays(disbursalDate, dueDate)
 * Example: Disbursed on 03 Sept 2026, Due on 01 Oct 2026 -> 28 Days.
 */
export function calculateTenureDays(disbursedOn: any, dueDate: any, fallbackTenure: any = null): number {
  const d1Key = parseCustomerISTDateKey(disbursedOn);
  const d2Key = parseCustomerISTDateKey(dueDate);

  if (d1Key && d2Key) {
    const d1 = new Date(`${d1Key}T00:00:00Z`);
    const d2 = new Date(`${d2Key}T00:00:00Z`);
    const diffTime = d2.getTime() - d1.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays > 0) return diffDays;
  }

  if (fallbackTenure !== null && fallbackTenure !== undefined) {
    const num = parseInt(String(fallbackTenure).replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > 0) return num;
  }

  return 7;
}

