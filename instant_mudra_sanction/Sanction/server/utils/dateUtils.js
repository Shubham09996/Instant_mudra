"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatIndianDate = exports.formatDisplayDate = exports.formatDate = exports.parseDate = void 0;

/**
 * Robust Indian date parser.
 * Handles DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, ISO timestamps, and Date objects.
 * CRITICAL: Strictly preserves DD as Day and MM as Month. Never swaps month and days.
 */
function parseDate(str) {
    if (!str) return null;
    if (str instanceof Date) {
        return isNaN(str.getTime()) ? null : str;
    }
    const cleanStr = String(str).trim();
    if (!cleanStr || cleanStr === 'N/A' || cleanStr === '-') return null;

    // 1. DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Primary Indian format used in CRM / CAM)
    const dmyMatch = cleanStr.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/);
    if (dmyMatch) {
        const day = parseInt(dmyMatch[1], 10);
        const month = parseInt(dmyMatch[2], 10) - 1; // 0-indexed month
        let year = parseInt(dmyMatch[3], 10);
        if (year < 100) year += 2000;
        
        // Month must be 0-11, Day must be 1-31
        if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
            const d = new Date(year, month, day);
            if (!isNaN(d.getTime()) && d.getDate() === day) {
                return d;
            }
        }
    }

    // 2. YYYY-MM-DD or YYYY/MM/DD (SQL / ISO date format)
    const ymdMatch = cleanStr.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
    if (ymdMatch) {
        const year = parseInt(ymdMatch[1], 10);
        const month = parseInt(ymdMatch[2], 10) - 1;
        const day = parseInt(ymdMatch[3], 10);
        if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
            const d = new Date(year, month, day);
            if (!isNaN(d.getTime()) && d.getDate() === day) {
                return d;
            }
        }
    }

    // 3. Fallback standard Date parsing
    const parsed = new Date(cleanStr);
    if (!isNaN(parsed.getTime())) {
        return parsed;
    }

    return null;
}
exports.parseDate = parseDate;

/**
 * Formats a date into a clean display string, e.g. "06 Oct 2026"
 */
function formatDate(val, fallbackStr) {
    if (!val) {
        return fallbackStr !== undefined ? fallbackStr : new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    }
    const d = parseDate(val);
    if (!d) {
        return String(val);
    }
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
exports.formatDate = formatDate;

/**
 * Formats a date into "DD-MM-YYYY"
 */
function formatIndianDate(val) {
    const d = parseDate(val);
    if (!d) return String(val || '');
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
}
exports.formatIndianDate = formatIndianDate;

/**
 * Formats a date with long month, e.g. "06 October 2026"
 */
function formatDisplayDate(val) {
    const d = parseDate(val);
    if (!d) return String(val || '');
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
exports.formatDisplayDate = formatDisplayDate;
