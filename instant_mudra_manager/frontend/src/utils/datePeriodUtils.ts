export type PeriodKey = "today" | "yesterday" | "week" | "month" | "prev_month" | "year" | "total" | "custom";

export interface PeriodOption {
  key: PeriodKey;
  label: string;
  icon: string;
  statSuffix: string;
}

export const PERIOD_OPTIONS: PeriodOption[] = [
  { key: "today", label: "Today", icon: "⚡", statSuffix: "today" },
  { key: "yesterday", label: "Yesterday", icon: "⏪", statSuffix: "yesterday" },
  { key: "week", label: "This Week", icon: "🗓️", statSuffix: "this week" },
  { key: "month", label: "This Month", icon: "🗓️", statSuffix: "this month" },
  { key: "prev_month", label: "Prev Month", icon: "🗓️", statSuffix: "previous month" },
  { key: "year", label: "This Year", icon: "📈", statSuffix: "this year" },
  { key: "total", label: "All Time", icon: "🌐", statSuffix: "total" },
  { key: "custom", label: "Custom Range", icon: "🗓️", statSuffix: "selected period" },
];

export const formatDateInput = (d: Date): string => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

/**
 * Checks if a given date string or Date falls within the selected period.
 */
export function isDateInPeriod(
  dateVal: string | Date | number | null | undefined,
  period: PeriodKey,
  customStart?: string,
  customEnd?: string
): boolean {
  if (period === "total") return true;
  if (!dateVal) return false;

  let d: Date;
  if (typeof dateVal === "string") {
    const trimmed = dateVal.trim();
    if (!trimmed || trimmed === "—" || trimmed === "-" || trimmed === "null" || trimmed === "undefined") {
      return false;
    }
    // Handle formats like "DD-MM-YYYY", "DD/MM/YYYY", "DD-MM-YYYY HH:mm:ss"
    if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(trimmed)) {
      const sep = trimmed.includes("-") ? "-" : "/";
      const parts = trimmed.split(" ")[0].split(sep);
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      d = new Date(year, month, day);
    } else {
      d = new Date(trimmed);
    }
  } else if (typeof dateVal === "number") {
    d = new Date(dateVal);
  } else {
    d = dateVal;
  }

  if (isNaN(d.getTime())) return false;

  const now = new Date();
  const year = d.getFullYear();
  const month = d.getMonth();
  const date = d.getDate();

  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth();
  const nowDate = now.getDate();

  const itemMidnight = new Date(year, month, date).getTime();
  const todayMidnight = new Date(nowYear, nowMonth, nowDate).getTime();

  switch (period) {
    case "today":
      return itemMidnight === todayMidnight;

    case "yesterday": {
      const yesterdayMidnight = todayMidnight - 86400000;
      return itemMidnight === yesterdayMidnight;
    }

    case "week": {
      // Current week (Monday to Sunday)
      const dayOfWeek = (now.getDay() + 6) % 7;
      const weekStartMidnight = todayMidnight - dayOfWeek * 86400000;
      const weekEndMidnight = weekStartMidnight + 7 * 86400000 - 1;
      return itemMidnight >= weekStartMidnight && itemMidnight <= weekEndMidnight;
    }

    case "month": {
      return year === nowYear && month === nowMonth;
    }

    case "prev_month": {
      const prevMonth = nowMonth === 0 ? 11 : nowMonth - 1;
      const prevYear = nowMonth === 0 ? nowYear - 1 : nowYear;
      return year === prevYear && month === prevMonth;
    }

    case "year": {
      return year === nowYear;
    }

    case "custom": {
      if (!customStart && !customEnd) return true;
      let startMs = 0;
      let endMs = Infinity;

      if (customStart) {
        const [sY, sM, sD] = customStart.split("-").map(Number);
        startMs = new Date(sY, sM - 1, sD, 0, 0, 0, 0).getTime();
      }
      if (customEnd) {
        const [eY, eM, eD] = customEnd.split("-").map(Number);
        endMs = new Date(eY, eM - 1, eD, 23, 59, 59, 999).getTime();
      }

      const itemFullMs = d.getTime();
      return (itemMidnight >= startMs && itemMidnight <= endMs) || (itemFullMs >= startMs && itemFullMs <= endMs);
    }

    default:
      return true;
  }
}

/**
 * Returns date range start & end strings (YYYY-MM-DD) for a given period
 */
export function getPeriodDateRange(
  period: PeriodKey,
  customStart?: string,
  customEnd?: string
): { startDate?: string; endDate?: string; label: string } {
  const now = new Date();
  const fmt = formatDateInput;

  switch (period) {
    case "today":
      return { startDate: fmt(now), endDate: fmt(now), label: "Today" };
    case "yesterday": {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      return { startDate: fmt(yest), endDate: fmt(yest), label: "Yesterday" };
    }
    case "week": {
      const dayOfWeek = (now.getDay() + 6) % 7;
      const start = new Date(now);
      start.setDate(now.getDate() - dayOfWeek);
      return { startDate: fmt(start), endDate: fmt(now), label: "This Week" };
    }
    case "month": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { startDate: fmt(start), endDate: fmt(now), label: "This Month" };
    }
    case "prev_month": {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { startDate: fmt(start), endDate: fmt(end), label: "Previous Month" };
    }
    case "year": {
      const start = new Date(now.getFullYear(), 0, 1);
      return { startDate: fmt(start), endDate: fmt(now), label: "This Year" };
    }
    case "total":
      return { label: "Total" };
    case "custom":
      return {
        startDate: customStart,
        endDate: customEnd,
        label: customStart && customEnd ? `${customStart.split("-").reverse().join("-")} to ${customEnd.split("-").reverse().join("-")}` : "Custom Date",
      };
    default:
      return { label: "All" };
  }
}
