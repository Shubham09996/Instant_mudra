import {
  IST_TIMEZONE,
  getTodayISTString,
  getYesterdayISTString,
  getThisWeekISTRange,
  getThisMonthISTRange,
  getPreviousMonthISTRange,
  getThisYearISTRange,
  parseCustomerISTDateKey,
} from "./dateUtils";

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
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
};

/**
 * Checks if a given date string or Date falls within the selected IST period.
 */
export function isDateInPeriod(
  dateVal: string | Date | number | null | undefined,
  period: PeriodKey,
  customStart?: string,
  customEnd?: string
): boolean {
  if (period === "total") return true;
  if (!dateVal) return false;

  const itemKey =
    typeof dateVal === "number"
      ? formatDateInput(new Date(dateVal))
      : parseCustomerISTDateKey(dateVal);

  if (!itemKey) return false;

  const todayKey = getTodayISTString();

  switch (period) {
    case "today":
      return itemKey === todayKey;

    case "yesterday":
      return itemKey === getYesterdayISTString();

    case "week": {
      const { start, end } = getThisWeekISTRange();
      return itemKey >= start && itemKey <= end;
    }

    case "month": {
      const { start, end } = getThisMonthISTRange();
      return itemKey >= start && itemKey <= end;
    }

    case "prev_month": {
      const { start, end } = getPreviousMonthISTRange();
      return itemKey >= start && itemKey <= end;
    }

    case "year": {
      const { start, end } = getThisYearISTRange();
      return itemKey >= start && itemKey <= end;
    }

    case "custom": {
      if (!customStart && !customEnd) return true;
      const startKey = customStart ? (parseCustomerISTDateKey(customStart) || customStart.trim()) : "";
      const endKey = customEnd ? (parseCustomerISTDateKey(customEnd) || customEnd.trim()) : "";
      if (startKey && itemKey < startKey) return false;
      if (endKey && itemKey > endKey) return false;
      return true;
    }

    default:
      return true;
  }
}

/**
 * Returns date range start & end strings (YYYY-MM-DD in IST) for a given period
 */
export function getPeriodDateRange(
  period: PeriodKey,
  customStart?: string,
  customEnd?: string
): { startDate?: string; endDate?: string; label: string } {
  switch (period) {
    case "today": {
      const today = getTodayISTString();
      return { startDate: today, endDate: today, label: "Today" };
    }
    case "yesterday": {
      const yest = getYesterdayISTString();
      return { startDate: yest, endDate: yest, label: "Yesterday" };
    }
    case "week": {
      const { start, end } = getThisWeekISTRange();
      return { startDate: start, endDate: end, label: "This Week" };
    }
    case "month": {
      const { start, end } = getThisMonthISTRange();
      return { startDate: start, endDate: end, label: "This Month" };
    }
    case "prev_month": {
      const { start, end } = getPreviousMonthISTRange();
      return { startDate: start, endDate: end, label: "Previous Month" };
    }
    case "year": {
      const { start, end } = getThisYearISTRange();
      return { startDate: start, endDate: end, label: "This Year" };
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
