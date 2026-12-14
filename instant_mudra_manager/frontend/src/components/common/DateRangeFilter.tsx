import React from "react";
import {
  getTodayISTString,
  getYesterdayISTString,
  getThisWeekISTRange,
  getThisMonthISTRange,
  formatDateIST,
} from "../../utils/dateUtils";

export type DatePreset = "all" | "today" | "yesterday" | "this_week" | "this_month" | "custom";

export interface DateRangeFilterProps {
  startDate: string;
  endDate: string;
  timeframe?: DatePreset | string;
  onChange: (startDate: string, endDate: string, timeframe: DatePreset | string) => void;
  onReset?: () => void;
  totalCount?: number;
  filteredCount?: number;
  itemLabel?: string;
  presets?: DatePreset[];
  compact?: boolean;
  style?: React.CSSProperties;
  className?: string;
  showPresets?: boolean;
  label?: string;
}

export function DateRangeFilter({
  startDate,
  endDate,
  timeframe = "all",
  onChange,
  onReset,
  totalCount,
  filteredCount,
  itemLabel = "Records",
  presets = ["all", "today", "yesterday", "this_week", "this_month"],
  compact = false,
  style,
  className,
  showPresets = true,
  label = "🗓️ Filter by Date:",
}: DateRangeFilterProps) {
  const isFiltered =
    (timeframe !== "all" && timeframe !== "") ||
    Boolean(startDate && startDate.trim()) ||
    Boolean(endDate && endDate.trim());

  const handlePresetSelect = (preset: DatePreset) => {
    if (preset === "all") {
      onChange("", "", "all");
    } else if (preset === "today") {
      const today = getTodayISTString();
      onChange(today, today, "today");
    } else if (preset === "yesterday") {
      const yest = getYesterdayISTString();
      onChange(yest, yest, "yesterday");
    } else if (preset === "this_week") {
      const range = getThisWeekISTRange();
      onChange(range.start, range.end, "this_week");
    } else if (preset === "this_month") {
      const range = getThisMonthISTRange();
      onChange(range.start, range.end, "this_month");
    }
  };

  const handleStartDateChange = (val: string) => {
    const nextStart = val;
    let nextEnd = endDate;
    if (nextStart && nextEnd && nextStart > nextEnd) {
      nextEnd = nextStart;
    }
    onChange(nextStart, nextEnd, "custom");
  };

  const handleEndDateChange = (val: string) => {
    const nextEnd = val;
    let nextStart = startDate;
    if (nextStart && nextEnd && nextStart > nextEnd) {
      nextStart = nextEnd;
    }
    onChange(nextStart, nextEnd, "custom");
  };

  const handleReset = () => {
    if (onReset) {
      onReset();
    } else {
      onChange("", "", "all");
    }
  };

  const formatDisplayDate = (dStr: string) => {
    if (!dStr) return "";
    try {
      return formatDateIST(dStr);
    } catch {
      return dStr;
    }
  };

  return (
    <div
      className={`date-range-filter-bar ${className || ""}`}
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: compact ? 8 : 12,
        padding: compact ? "6px 10px" : "10px 14px",
        background: isFiltered ? "#F0F7FF" : "#F8FAFC",
        border: `1px solid ${isFiltered ? "#BFDBFE" : "#E2E8F0"}`,
        borderRadius: 10,
        transition: "all 0.2s ease",
        ...style,
      }}
    >
      {/* Title / Label */}
      {label && (
        <span
          style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            color: isFiltered ? "#1D4ED8" : "#475569",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      )}

      {/* Preset Pills */}
      {showPresets && presets && presets.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          {presets.map((p) => {
            const isActive = timeframe === p;
            let pLabel = "All Time";
            if (p === "today") pLabel = "Today";
            else if (p === "yesterday") pLabel = "Yesterday";
            else if (p === "this_week") pLabel = "This Week";
            else if (p === "this_month") pLabel = "This Month";

            return (
              <button
                key={p}
                type="button"
                onClick={() => handlePresetSelect(p)}
                style={{
                  fontSize: "0.72rem",
                  padding: compact ? "2px 8px" : "4px 10px",
                  borderRadius: 6,
                  fontWeight: isActive ? 700 : 600,
                  background: isActive ? "#0043C0" : "#FFFFFF",
                  color: isActive ? "#FFFFFF" : "#475569",
                  border: `1px solid ${isActive ? "#0043C0" : "#CBD5E1"}`,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  boxShadow: isActive ? "0 1px 3px rgba(0, 67, 192, 0.25)" : "none",
                  whiteSpace: "nowrap",
                }}
              >
                {pLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* From - To Date Pickers */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <label style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700 }}>From:</label>
          <input
            type="date"
            value={startDate || ""}
            onChange={(e) => handleStartDateChange(e.target.value)}
            style={{
              padding: compact ? "2px 6px" : "4px 8px",
              fontSize: "0.75rem",
              borderRadius: 6,
              border: `1px solid ${startDate ? "#0043C0" : "#CBD5E1"}`,
              background: startDate ? "#FFFFFF" : "#FFFFFF",
              color: "#0F172A",
              fontWeight: 600,
              height: compact ? 28 : 32,
              minWidth: 125,
            }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <label style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700 }}>To:</label>
          <input
            type="date"
            value={endDate || ""}
            onChange={(e) => handleEndDateChange(e.target.value)}
            style={{
              padding: compact ? "2px 6px" : "4px 8px",
              fontSize: "0.75rem",
              borderRadius: 6,
              border: `1px solid ${endDate ? "#0043C0" : "#CBD5E1"}`,
              background: endDate ? "#FFFFFF" : "#FFFFFF",
              color: "#0F172A",
              fontWeight: 600,
              height: compact ? 28 : 32,
              minWidth: 125,
            }}
          />
        </div>
      </div>

      {/* Active Range Preview Tag */}
      {isFiltered && (startDate || endDate) && (
        <span
          style={{
            fontSize: "0.7rem",
            fontWeight: 700,
            color: "#1D4ED8",
            background: "#DBEAFE",
            padding: "3px 8px",
            borderRadius: 6,
            border: "1px solid #BFDBFE",
            whiteSpace: "nowrap",
          }}
        >
          {startDate && endDate && startDate === endDate
            ? `📅 ${formatDisplayDate(startDate)}`
            : `📅 ${startDate ? formatDisplayDate(startDate) : "Start"} → ${endDate ? formatDisplayDate(endDate) : "Today"}`}
        </span>
      )}

      {/* Reset Filter Button */}
      {isFiltered && (
        <button
          type="button"
          onClick={handleReset}
          style={{
            fontSize: "0.72rem",
            padding: compact ? "2px 8px" : "4px 10px",
            borderRadius: 6,
            fontWeight: 700,
            background: "#FEE2E2",
            color: "#DC2626",
            border: "1px solid #FECACA",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            transition: "all 0.15s ease",
            height: compact ? 28 : 32,
            whiteSpace: "nowrap",
          }}
          title="Reset date filter"
        >
          <span>↺</span>
          <span>Reset</span>
        </button>
      )}

      {/* Item Count Display (Right-aligned if space permits) */}
      {typeof filteredCount === "number" && (
        <div
          style={{
            marginLeft: "auto",
            fontSize: "0.72rem",
            color: "#475569",
            fontWeight: 600,
            whiteSpace: "nowrap",
          }}
        >
          {typeof totalCount === "number" && filteredCount !== totalCount ? (
            <span>
              Showing <strong style={{ color: "#0043C0" }}>{filteredCount}</strong> of {totalCount} {itemLabel}
            </span>
          ) : (
            <span>
              Total: <strong style={{ color: "#0043C0" }}>{filteredCount}</strong> {itemLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
