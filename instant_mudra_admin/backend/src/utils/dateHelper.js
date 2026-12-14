/**
 * Universal Indian Standard Time (IST - Asia/Kolkata) Helper for Backend
 * Ensures all dates and timestamps across Friendly Salary Admin CRM are 100% aligned with Indian Time.
 */

export const IST_TIMEZONE = 'Asia/Kolkata';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseSafeDate(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const str = String(val).trim();
  if (!str || str === '—' || str.toLowerCase() === 'invalid date' || str.toLowerCase() === 'null') return null;

  // Handle DD-MM-YYYY or DD/MM/YYYY (common Indian date format)
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const d = new Date(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
    return isNaN(d.getTime()) ? null : d;
  }

  // Handle YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const d = new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  const cleanStr = str.replace(/\bSept\b/gi, 'Sep');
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
 * Format any timestamp or date into Indian Standard Time (IST)
 * Full Format: "DD MMM YYYY, hh:mm a" (e.g., "16 Sep 2026, 06:30 pm")
 */
export function formatToIST(val, fallback = '—') {
  const d = parseSafeDate(val);
  if (!d) return fallback;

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
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(yesterday);
}
