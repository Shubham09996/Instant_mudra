/**
 * Universal Indian Standard Time (IST - Asia/Kolkata) Helper for Backend
 * Ensures all dates and timestamps across Friendly Salary CRM are 100% aligned with Indian Time.
 */

export const IST_TIMEZONE = 'Asia/Kolkata';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseSafeDate(val) {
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
export function hasTimeComponent(val) {
  if (!val) return false;
  if (val instanceof Date) {
    return val.getHours() !== 0 || val.getMinutes() !== 0 || val.getSeconds() !== 0;
  }
  const str = String(val).trim();
  return /[:\s](\d{1,2}:\d{2})|([ap]m)|(T\d{2}:\d{2})/i.test(str);
}

/**
 * Format any timestamp or date into Indian Standard Time (IST)
 * Full Format: "DD MMM YYYY, hh:mm a" (e.g., "16 Sep 2026, 06:30 pm")
 * If input has no time component, outputs date-only to avoid false "12:00 am".
 */
export function formatToIST(val, fallback = '—') {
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
 * Format date only into IST: "DD MMM YYYY" (e.g., "16 Sep 2026")
 */
export function formatDateIST(val, fallback = '—') {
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
 * Format time only into IST: "hh:mm a" (e.g., "06:30 pm")
 */
export function formatTimeIST(val, includeSeconds = false, fallback = '—') {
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
 * Safe date formatter with fallback, fully converting to Indian Standard Time (Asia/Kolkata)
 */
export function safeFormatDate(val, fallbackDate = null) {
  if (!val) {
    if (fallbackDate) return safeFormatDate(fallbackDate);
    return '—';
  }

  // Already parsed Date object
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toLocaleDateString('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  const str = String(val).trim();
  if (!str || str.toLowerCase() === 'null' || str.toLowerCase() === 'invalid date' || str === '—') {
    if (fallbackDate) return safeFormatDate(fallbackDate);
    return '—';
  }

  // If already standard text date like "16 Sept 2026" or "16 Sep 2026"
  if (/^\d{1,2}\s+[A-Za-z]{3,}\s+\d{4}$/.test(str)) {
    return str;
  }

  // Check DD-MM-YYYY or DD/MM/YYYY
  const parts = str.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[2].length === 4) {
      const day = parseInt(parts[0], 10);
      const monthNum = parseInt(parts[1], 10);
      const year = parseInt(parts[2], 10);
      if (monthNum >= 1 && monthNum <= 12 && day >= 1 && day <= 31) {
        return `${String(day).padStart(2, '0')} ${MONTH_NAMES[monthNum - 1]} ${year}`;
      }
    }
  }

  // Try parsing ISO or timestamp string with Indian Standard Time
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  if (fallbackDate) return safeFormatDate(fallbackDate);
  return str;
}

/**
 * Get current date in YYYY-MM-DD in IST
 */
export function getTodayISTDateString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

/**
 * Get yesterday date in YYYY-MM-DD in IST
 */
export function getYesterdayISTDateString() {
  const todayStr = getTodayISTDateString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const istDate = new Date(Date.UTC(y, m - 1, d));
  istDate.setUTCDate(istDate.getUTCDate() - 1);
  return istDate.toISOString().split('T')[0];
}

/**
 * Parse any date/object into standard YYYY-MM-DD key in IST
 */
export function parseCustomerISTDateKey(val) {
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
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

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
 * Universal IST Date Range Validator
 */
export function isDateInRange(dateVal, start, end) {
  if (!start && !end) return true;
  const key = parseCustomerISTDateKey(dateVal);
  if (!key) return false;
  const normStart = start ? (parseCustomerISTDateKey(start) || start.trim()) : '';
  const normEnd = end ? (parseCustomerISTDateKey(end) || end.trim()) : '';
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
export function calculateTenureDays(disbursedOn, dueDate, fallbackTenure = null) {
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
