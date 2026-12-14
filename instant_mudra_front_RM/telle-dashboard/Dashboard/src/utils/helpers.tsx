import {  } from "../app/data";
import type { Loan } from "../app/data";
import type { LoginHistoryEntry } from "../types/index";

const LOGIN_HISTORY_STORAGE_KEY = "friendlysalary-login-history";

export function getDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}


export function formatLoginTimestamp(date: Date) {
  return date.toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).replace(",", "");
}

export function formatISTDateTime(dateInput?: string | Date | number | null): string {
  if (!dateInput) return "—";
  try {
    let d: Date;
    if (dateInput instanceof Date) {
      d = dateInput;
    } else if (typeof dateInput === "number") {
      d = new Date(dateInput);
    } else {
      let str = String(dateInput).trim();
      // If date is like "2026-09-04 11:12:00" or "2026-09-04T11:12:00" from MySQL without timezone offset,
      // it was saved in UTC by MySQL CURRENT_TIMESTAMP. Append 'Z' so browser parses it as UTC:
      if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(str)) {
        str = str.replace(" ", "T") + "Z";
      }
      d = new Date(str);
    }
    if (isNaN(d.getTime())) {
      return String(dateInput);
    }
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).toUpperCase();
  } catch {
    return String(dateInput);
  }
}

export function formatISTDate(dateInput?: string | Date | number | null): string {
  if (!dateInput) return "—";
  try {
    let d: Date;
    if (dateInput instanceof Date) {
      d = dateInput;
    } else if (typeof dateInput === "number") {
      d = new Date(dateInput);
    } else {
      let str = String(dateInput).trim();
      if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(str)) {
        str = str.replace(" ", "T") + "Z";
      }
      d = new Date(str);
    }
    if (isNaN(d.getTime())) return String(dateInput);
    return d.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return String(dateInput);
  }
}


export function readStoredLoginHistory(): LoginHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(LOGIN_HISTORY_STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}


export function writeStoredLoginHistory(entries: LoginHistoryEntry[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LOGIN_HISTORY_STORAGE_KEY, JSON.stringify(entries));
}


import { API_BASE_URL } from "./api";

export function isRejectedLeadLocked(loan: any): boolean {
  if (!loan || typeof loan !== "object") return false;
  if (loan.is_rejected_locked === true) return true;
  const statusStr = String(
    loan.status || loan.lead_status || loan.application_status || loan.file_stage || ""
  ).toUpperCase().trim();
  const stageStr = String(loan.current_stage || loan.stage || "").toUpperCase().trim();
  const fraudStr = String(loan.fraud_status || loan.rejection?.fraudStatus || "").toUpperCase().trim();
  return (
    statusStr.includes("REJECT") ||
    statusStr.includes("BLACKLIST") ||
    statusStr.includes("FRAUD") ||
    stageStr.includes("REJECT") ||
    stageStr.includes("BLACKLIST") ||
    stageStr.includes("FRAUD") ||
    fraudStr === "REPORT_FRAUD" ||
    Boolean(loan.is_fraud) ||
    Boolean(loan.rejection?.isPermanentBan)
  );
}

export const logUserAction = async (userId: string | number, action: string, details: string = 'Action performed from dashboard') => {
  if (!userId) return;
  try {
    const uId = String(userId).replace('FL-LEAD-', '').replace('GP-LEAD-', '').replace('USR-', '');
    const token = typeof window !== 'undefined' ? (sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token')) : null;
    await fetch(`${API_BASE_URL}/telecaller/leads/${uId}/logs`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ action, details }),
      credentials: 'include'
    });
    window.dispatchEvent(new Event('refresh-logs'));
  } catch (err) {
    console.error('Failed to save log', err);
  }
};


export function formatDetailDate(value: string) {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3) return value;
  const [day, month, year] = parts[0] > 1900 ? [parts[2], parts[1], parts[0]] : parts;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (!day || !month || !year || month < 1 || month > 12) return value;
  return `${String(day).padStart(2, "0")} ${months[month - 1]} ${year}`;
}


export function borrowerInitials(name: string) {
  if (!name || typeof name !== "string") return "GP";
  return name.split(" ").filter(Boolean).slice(0, 2).map(part => part[0]).join("") || "GP";
}


export function getLeadCoordinates(loan: Loan) {
  const rawLat = Number(loan?.latitude);
  const rawLon = Number(loan?.longitude);

  return {
    latitude: !isNaN(rawLat) && rawLat !== 0 ? rawLat : 0,
    longitude: !isNaN(rawLon) && rawLon !== 0 ? rawLon : 0,
  };
}


export function formatMobileWithPrefix(mobile?: string | null) {
  const digits = (mobile ?? "").replace(/\D/g, "");
  if (!digits) return mobile ?? "—";
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.startsWith("91") && digits.length > 10) return `+${digits.slice(0, 2)} ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return `+${digits}`;
}

export function getCurrentUserRole(): string {
  try {
    const raw = localStorage.getItem('telecaller_user') || sessionStorage.getItem('telecaller_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.role) return String(parsed.role).toUpperCase();
    }
  } catch (_) {}
  return '';
}

/**
 * Lead assignment & reassignment permission check:
 * Telecallers / RMs are strictly NOT allowed to assign or reassign leads.
 * Incoming leads route directly to Team Leader (TL), Branch Manager (BM), or Admin for assignment.
 */
export function canReassignLeads(): boolean {
  const role = getCurrentUserRole();
  return ['ADMIN', 'SUPER_ADMIN', 'SUPERADMIN', 'BRANCH_MANAGER', 'BM', 'TEAM_LEADER', 'TL'].includes(role);
}



