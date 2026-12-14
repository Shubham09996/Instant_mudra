import React, { useState, useEffect } from "react";
import {
  PeriodKey,
  PERIOD_OPTIONS,
  formatDateInput,
  getPeriodDateRange,
} from "../../utils/datePeriodUtils";
import branchService from "../../services/branchService";

export interface BranchOption {
  id: number | string;
  name: string;
  code?: string;
}

export interface PeriodFilterRibbonProps {
  selectedPeriod: PeriodKey;
  onPeriodChange: (period: PeriodKey, startDate?: string, endDate?: string) => void;
  customStart?: string;
  customEnd?: string;
  onCustomDateChange?: (start: string, end: string) => void;
  totalLabel?: string;
  extraRightContent?: React.ReactNode;
  style?: React.CSSProperties;
  selectedBranch?: string;
  onBranchChange?: (branchId: string) => void;
  branches?: BranchOption[];
  showBranchFilter?: boolean;
}

export function PeriodFilterRibbon({
  selectedPeriod,
  onPeriodChange,
  customStart: propStart,
  customEnd: propEnd,
  onCustomDateChange,
  totalLabel = "All Time",
  extraRightContent,
  style,
  selectedBranch,
  onBranchChange,
  branches: propBranches,
  showBranchFilter = false,
}: PeriodFilterRibbonProps) {
  // Today's date string
  const todayStr = formatDateInput(new Date());

  // Derive initial range from active period or props
  const initialRange = getPeriodDateRange(selectedPeriod, propStart, propEnd);

  const [startDate, setStartDate] = useState<string>(() => propStart || initialRange.startDate || todayStr);
  const [endDate, setEndDate] = useState<string>(() => propEnd || initialRange.endDate || todayStr);
  const [fetchedBranches, setFetchedBranches] = useState<BranchOption[]>([]);

  // Automatically fetch branches strictly sorted A to Z if not provided as props
  useEffect(() => {
    if (showBranchFilter && (!propBranches || propBranches.length === 0)) {
      branchService.getBranches().then(res => {
        if (res?.data && Array.isArray(res.data)) {
          const sorted = [...res.data].sort((a: any, b: any) =>
            (a.name || "").localeCompare(b.name || "")
          );
          setFetchedBranches(sorted);
        }
      }).catch(() => {});
    }
  }, [showBranchFilter, propBranches]);

  const activeBranchList = (propBranches && propBranches.length > 0)
    ? [...propBranches].sort((a, b) => (a.name || "").localeCompare(b.name || ""))
    : fetchedBranches;

  // Sync internal dates when selectedPeriod changes
  useEffect(() => {
    if (selectedPeriod === "custom") {
      if (propStart) setStartDate(propStart);
      if (propEnd) setEndDate(propEnd);
    } else {
      const range = getPeriodDateRange(selectedPeriod);
      if (range.startDate) setStartDate(range.startDate);
      if (range.endDate) setEndDate(range.endDate);
    }
  }, [selectedPeriod, propStart, propEnd]);

  const handlePeriodClick = (key: PeriodKey) => {
    const range = getPeriodDateRange(key, startDate, endDate);
    if (range.startDate) setStartDate(range.startDate);
    if (range.endDate) setEndDate(range.endDate);
    onPeriodChange(key, range.startDate, range.endDate);
  };

  const handleFromChange = (newStart: string) => {
    setStartDate(newStart);
    if (onCustomDateChange) onCustomDateChange(newStart, endDate);
    onPeriodChange("custom", newStart, endDate);
  };

  const handleToChange = (newEnd: string) => {
    setEndDate(newEnd);
    if (onCustomDateChange) onCustomDateChange(startDate, newEnd);
    onPeriodChange("custom", startDate, newEnd);
  };

  const handleResetToToday = () => {
    setStartDate(todayStr);
    setEndDate(todayStr);
    if (onCustomDateChange) onCustomDateChange(todayStr, todayStr);
    onPeriodChange("today", todayStr, todayStr);
    if (onBranchChange) onBranchChange("all");
  };

  // Compute display range string for right side
  const getDisplayRangeText = () => {
    if (selectedPeriod === "total") {
      return "Range: All Time Records (IST)";
    }
    const s = startDate || todayStr;
    const e = endDate || todayStr;
    return `Range: ${s} to ${e} (IST)`;
  };

  // Filter out the 'custom' option from the top button row since custom range has its dedicated row
  const visibleOptions = PERIOD_OPTIONS.filter((opt) => opt.key !== "custom");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        marginBottom: 16,
        padding: "12px 16px",
        background: "var(--card-bg, #FFFFFF)",
        borderRadius: 14,
        border: "1px solid var(--border, #E2E8F0)",
        boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
        ...style,
      }}
    >
      {/* Row 1: Period Presets & Right Badge */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "0.74rem",
              fontWeight: 800,
              color: "#475569",
              letterSpacing: "0.04em",
              marginRight: 6,
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <span>🗓️</span> FILTER DATE:
          </span>

          {visibleOptions.map((opt) => {
            const isActive = selectedPeriod === opt.key;
            return (
              <button
                type="button"
                key={opt.key}
                onClick={() => handlePeriodClick(opt.key)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "6px 13px",
                  borderRadius: 8,
                  fontSize: "0.76rem",
                  fontWeight: isActive ? 800 : 600,
                  background: isActive
                    ? "linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)"
                    : "#FFFFFF",
                  color: isActive ? "#FFFFFF" : "#475569",
                  border: isActive ? "1px solid #7C3AED" : "1px solid #E2E8F0",
                  cursor: "pointer",
                  transition: "all 0.16s ease",
                  boxShadow: isActive ? "0 2px 8px rgba(124, 58, 237, 0.32)" : "none",
                }}
              >
                <span>{opt.icon}</span>
                <span>{opt.key === "total" ? totalLabel : opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right side: e.g. "Showing 133 Customers" */}
        {extraRightContent && (
          <div
            style={{
              fontSize: "0.76rem",
              fontWeight: 700,
              color: "#475569",
              background: "#F8FAFC",
              padding: "5px 12px",
              borderRadius: 8,
              border: "1px solid #E2E8F0",
              whiteSpace: "nowrap",
            }}
          >
            {extraRightContent}
          </div>
        )}
      </div>

      {/* Row 2: Custom Date Range Controls & IST Timestamp */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          paddingTop: 8,
          borderTop: "1px dashed var(--border, #F1F5F9)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "0.74rem",
              fontWeight: 700,
              color: "#64748B",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <span>🗓️</span> Custom Range:
          </span>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.74rem", color: "#64748B", fontWeight: 600 }}>From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleFromChange(e.target.value)}
              style={{
                padding: "4px 8px",
                borderRadius: 7,
                border: "1px solid #CBD5E1",
                background: selectedPeriod === "custom" ? "#f0fdfa" : "#FFFFFF",
                borderColor: selectedPeriod === "custom" ? "#7C3AED" : "#CBD5E1",
                color: "#0F172A",
                fontSize: "0.76rem",
                fontWeight: 600,
                outline: "none",
                cursor: "pointer",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.74rem", color: "#64748B", fontWeight: 600 }}>To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => handleToChange(e.target.value)}
              style={{
                padding: "4px 8px",
                borderRadius: 7,
                border: "1px solid #CBD5E1",
                background: selectedPeriod === "custom" ? "#f0fdfa" : "#FFFFFF",
                borderColor: selectedPeriod === "custom" ? "#7C3AED" : "#CBD5E1",
                color: "#0F172A",
                fontSize: "0.76rem",
                fontWeight: 600,
                outline: "none",
                cursor: "pointer",
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleResetToToday}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              padding: "4px 10px",
              borderRadius: 7,
              border: "1px solid #FECDD3",
              background: "#FFF1F2",
              color: "#E11D48",
              fontSize: "0.72rem",
              fontWeight: 700,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
            title="Reset date filter to today"
          >
            <span>🔄</span> Reset to Today
          </button>

          {/* Dynamic Branch Dropdown (Strictly Sorted A to Z) */}
          {(showBranchFilter || onBranchChange) && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 4 }}>
              <span style={{ fontSize: "0.74rem", color: "#64748B", fontWeight: 700 }}>🏢 Branch:</span>
              <select
                value={selectedBranch || "all"}
                onChange={(e) => onBranchChange?.(e.target.value)}
                style={{
                  padding: "4px 10px",
                  borderRadius: 7,
                  border: selectedBranch && selectedBranch !== "all" ? "1.5px solid #0f766e" : "1px solid #CBD5E1",
                  background: selectedBranch && selectedBranch !== "all" ? "#f0fdfa" : "#FFFFFF",
                  color: selectedBranch && selectedBranch !== "all" ? "#0f766e" : "#0F172A",
                  fontSize: "0.76rem",
                  fontWeight: selectedBranch && selectedBranch !== "all" ? 700 : 500,
                  outline: "none",
                  cursor: "pointer",
                  minWidth: 165
                }}
              >
                <option value="all">🏢 All Branches (A to Z)</option>
                {activeBranchList.map((b) => (
                  <option key={b.id || b.code || b.name} value={b.id || b.code || b.name}>
                    🏢 {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Range Label and Active Branch Indicator on the Right */}
        <div
          style={{
            fontSize: "0.72rem",
            fontWeight: 600,
            color: "#64748B",
            whiteSpace: "nowrap",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          {selectedBranch && selectedBranch !== "all" && (
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 700,
                color: "#0f766e",
                background: "#f0fdfa",
                border: "1px solid #99f6e4",
                borderRadius: 6,
                padding: "2px 8px",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              🏢 Branch:{" "}
              {activeBranchList.find(
                (b) => String(b.id) === selectedBranch || b.code === selectedBranch || b.name === selectedBranch
              )?.name || selectedBranch}
            </span>
          )}
          <strong style={{ color: "#0F172A" }}>{getDisplayRangeText()}</strong>
        </div>
      </div>
    </div>
  );
}
export default PeriodFilterRibbon;
