import React, { useState, useEffect, useMemo } from "react";
import {
  getTodayISTString,
  getYesterdayISTString,
  getThisWeekISTRange,
  getThisMonthISTRange,
  formatDateIST,
} from "../../utils/dateUtils";
import { branchService } from "../../services/branchService";

export type DatePreset = "all" | "today" | "yesterday" | "this_week" | "this_month" | "custom";

export interface BranchOption {
  id: number | string;
  name: string;
  code?: string;
  city?: string;
}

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
  // Branch filter props
  selectedBranch?: string;
  onBranchChange?: (branchId: string) => void;
  branches?: BranchOption[];
  showBranchFilter?: boolean;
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
  selectedBranch = "all",
  onBranchChange,
  branches,
  showBranchFilter = false,
}: DateRangeFilterProps) {
  const [internalBranches, setInternalBranches] = useState<BranchOption[]>([]);

  // If showBranchFilter is enabled or onBranchChange provided, but no branches list passed, fetch from branchService
  useEffect(() => {
    if ((showBranchFilter || onBranchChange) && (!branches || branches.length === 0)) {
      branchService.getBranches().then((res) => {
        if (res && res.data && Array.isArray(res.data)) {
          setInternalBranches(
            res.data.map((b) => ({
              id: b.id,
              name: b.name,
              code: b.code,
              city: b.city,
            }))
          );
        }
      }).catch((err) => {
        console.warn("[DateRangeFilter] Could not load branches:", err);
      });
    }
  }, [showBranchFilter, onBranchChange, branches]);

  // Combine passed branches or fetched branches, strictly sorted A-to-Z
  const effectiveBranches = useMemo(() => {
    const list = branches && branches.length > 0 ? branches : internalBranches;
    return [...list].sort((a, b) =>
      (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })
    );
  }, [branches, internalBranches]);

  const isBranchFiltered = Boolean(selectedBranch && selectedBranch !== "all");
  const isDateFiltered =
    (timeframe !== "all" && timeframe !== "") ||
    Boolean(startDate && startDate.trim()) ||
    Boolean(endDate && endDate.trim());
  const isFiltered = isDateFiltered || isBranchFiltered;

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
    if (onBranchChange) {
      onBranchChange("all");
    }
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

  const shouldRenderBranchFilter = Boolean(showBranchFilter || onBranchChange);

  return (
    <div
      className={`date-range-filter-bar ${className || ""}`}
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: compact ? 8 : 12,
        padding: compact ? "6px 10px" : "10px 14px",
        background: isFiltered ? "#F0FDF4" : "#F8FAFC",
        border: `1px solid ${isFiltered ? "#86EFAC" : "#E2E8F0"}`,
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
            color: isFiltered ? "#14532D" : "#475569",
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
                  background: isActive ? "#0d9488" : "#FFFFFF",
                  color: isActive ? "#FFFFFF" : "#475569",
                  border: `1px solid ${isActive ? "#0d9488" : "#CBD5E1"}`,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  boxShadow: isActive ? "0 1px 3px rgba(13, 148, 136, 0.25)" : "none",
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
              border: `1px solid ${startDate ? "#0d9488" : "#CBD5E1"}`,
              background: "#FFFFFF",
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
              border: `1px solid ${endDate ? "#0d9488" : "#CBD5E1"}`,
              background: "#FFFFFF",
              color: "#0F172A",
              fontWeight: 600,
              height: compact ? 28 : 32,
              minWidth: 125,
            }}
          />
        </div>
      </div>

      {/* Branch Selector (Sorted A-Z) */}
      {shouldRenderBranchFilter && (
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <label
            style={{
              fontSize: "0.72rem",
              color: "#64748B",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: 3,
              whiteSpace: "nowrap",
            }}
          >
            <span>🏢</span> Branch:
          </label>
          <select
            value={selectedBranch || "all"}
            onChange={(e) => onBranchChange?.(e.target.value)}
            style={{
              padding: compact ? "2px 8px" : "4px 10px",
              fontSize: "0.74rem",
              borderRadius: 6,
              border: `1px solid ${isBranchFiltered ? "#0d9488" : "#CBD5E1"}`,
              background: isBranchFiltered ? "#F0FDFA" : "#FFFFFF",
              color: isBranchFiltered ? "#0f766e" : "#0F172A",
              fontWeight: 700,
              height: compact ? 28 : 32,
              minWidth: 155,
              cursor: "pointer",
              outline: "none",
              boxShadow: isBranchFiltered ? "0 1px 3px rgba(13, 148, 136, 0.2)" : "none",
            }}
            title="Filter by Branch (Alphabetical A to Z)"
          >
            <option value="all">🏢 All Branches (A to Z)</option>
            {effectiveBranches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name} {b.code ? `(${b.code})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Active Range Preview Tag */}
      {isDateFiltered && (startDate || endDate) && (
        <span
          style={{
            fontSize: "0.7rem",
            fontWeight: 700,
            color: "#042f2e",
            background: "#99f6e4",
            padding: "3px 8px",
            borderRadius: 6,
            border: "1px solid #99f6e4",
            whiteSpace: "nowrap",
          }}
        >
          {startDate && endDate && startDate === endDate
            ? `📅 ${formatDisplayDate(startDate)}`
            : `📅 ${startDate ? formatDisplayDate(startDate) : "Start"} → ${endDate ? formatDisplayDate(endDate) : "Today"}`}
        </span>
      )}

      {/* Active Branch Tag */}
      {isBranchFiltered && (
        <span
          style={{
            fontSize: "0.7rem",
            fontWeight: 700,
            color: "#0f766e",
            background: "#ccfbf1",
            padding: "3px 8px",
            borderRadius: 6,
            border: "1px solid #99f6e4",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          🏢 {effectiveBranches.find((b) => String(b.id) === String(selectedBranch))?.name || `Branch #${selectedBranch}`}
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
          title="Reset date and branch filter"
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
              Showing <strong style={{ color: "#0d9488" }}>{filteredCount}</strong> of {totalCount} {itemLabel}
            </span>
          ) : (
            <span>
              Total: <strong style={{ color: "#0d9488" }}>{filteredCount}</strong> {itemLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
