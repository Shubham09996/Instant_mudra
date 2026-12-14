import React, { useState } from 'react';
import { Calendar, ChevronDown, Zap, CheckCircle2 } from 'lucide-react';
import {
  format,
  subDays,
  startOfWeek,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfYear,
} from 'date-fns';

export interface DateRange {
  startDate: string;
  endDate: string;
  label: string;
}

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({ value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [customStart, setCustomStart] = useState(value.startDate);
  const [customEnd, setCustomEnd] = useState(value.endDate);

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  const weekStartStr = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const monthStartStr = format(startOfMonth(new Date()), 'yyyy-MM-dd');
  const monthEndStr = format(endOfMonth(new Date()), 'yyyy-MM-dd');
  const prevMonthStartStr = format(startOfMonth(subMonths(new Date(), 1)), 'yyyy-MM-dd');
  const prevMonthEndStr = format(endOfMonth(subMonths(new Date(), 1)), 'yyyy-MM-dd');
  const yearStartStr = format(startOfYear(new Date()), 'yyyy-MM-dd');

  const presets = [
    { label: 'All Time (Total)', startDate: '', endDate: '' },
    { label: 'Today', startDate: todayStr, endDate: todayStr },
    { label: 'Yesterday', startDate: yesterdayStr, endDate: yesterdayStr },
    { label: 'This Week', startDate: weekStartStr, endDate: todayStr },
    { label: 'This Month', startDate: monthStartStr, endDate: monthEndStr },
    { label: 'Previous Month', startDate: prevMonthStartStr, endDate: prevMonthEndStr },
    { label: 'This Year', startDate: yearStartStr, endDate: todayStr },
  ];

  const handleSelectPreset = (p: typeof presets[0]) => {
    onChange({
      startDate: p.startDate,
      endDate: p.endDate,
      label: p.label
    });
    setIsOpen(false);
  };

  const handleApplyCustom = () => {
    if (customStart && customEnd) {
      onChange({
        startDate: customStart,
        endDate: customEnd,
        label: `${customStart} to ${customEnd}`
      });
      setIsOpen(false);
    }
  };

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-300 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5 text-blue-600" />
        <span>Custom Date</span>
        <ChevronDown className="w-3 h-3 text-slate-400" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/10 backdrop-blur-2xs" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl p-3.5 sm:p-4 z-50 shadow-xl border border-slate-200 text-slate-800 animate-float-up">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2.5 px-0.5 font-display">
              Select Range (Quick Presets)
            </p>
            <div className="grid grid-cols-2 gap-1.5 mb-3.5">
              {presets.map((p) => {
                const isSelected = value.startDate === p.startDate && value.endDate === p.endDate;
                return (
                  <button
                    key={p.label}
                    onClick={() => handleSelectPreset(p)}
                    className={`px-2.5 sm:px-3 py-1.5 text-xs rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white font-semibold shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium border border-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 px-0.5 font-display">
                Custom Date Range
              </p>
              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] text-slate-600 font-medium block mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600 font-medium block mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCustom}
                  className="w-full mt-1.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Apply Range
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

interface PeriodFilterBarProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

export const PeriodFilterBar: React.FC<PeriodFilterBarProps> = ({ value, onChange }) => {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  const weekStartStr = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const monthStartStr = format(startOfMonth(new Date()), 'yyyy-MM-dd');
  const monthEndStr = format(endOfMonth(new Date()), 'yyyy-MM-dd');
  const prevMonthStartStr = format(startOfMonth(subMonths(new Date(), 1)), 'yyyy-MM-dd');
  const prevMonthEndStr = format(endOfMonth(subMonths(new Date(), 1)), 'yyyy-MM-dd');
  const yearStartStr = format(startOfYear(new Date()), 'yyyy-MM-dd');

  const periodButtons = [
    { label: 'All Time (Total)', startDate: '', endDate: '' },
    { label: 'Today', startDate: todayStr, endDate: todayStr },
    { label: 'Yesterday', startDate: yesterdayStr, endDate: yesterdayStr },
    { label: 'This Week', startDate: weekStartStr, endDate: todayStr },
    { label: 'This Month', startDate: monthStartStr, endDate: monthEndStr },
    { label: 'Previous Month', startDate: prevMonthStartStr, endDate: prevMonthEndStr },
    { label: 'This Year', startDate: yearStartStr, endDate: todayStr },
  ];

  const getPeriodBadge = () => {
    if (value.label === 'All Time (Total)' || (!value.startDate && !value.endDate)) return 'All Time (Total)';
    if (value.label === 'Today') return `Today (${format(new Date(), 'dd MMM yyyy')})`;
    if (value.label === 'Yesterday') return `Yesterday (${format(subDays(new Date(), 1), 'dd MMM yyyy')})`;
    return value.label;
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 py-1">
      {/* Pills */}
      <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
        <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1 font-display">
          Time Period:
        </span>
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {periodButtons.map((btn) => {
            const isActive =
              btn.label === 'All Time (Total)'
                ? value.label === 'All Time (Total)' || (!value.startDate && !value.endDate)
                : value.label === btn.label && value.startDate === btn.startDate;
            return (
              <button
                key={btn.label}
                onClick={() =>
                  onChange({
                    startDate: btn.startDate,
                    endDate: btn.endDate,
                    label: btn.label,
                  })
                }
                className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200/90 font-medium'
                }`}
              >
                <span>{btn.label}</span>
              </button>
            );
          })}
          <DateRangePicker value={value} onChange={onChange} />
        </div>
      </div>

      {/* Filter Status Badge */}
      <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-100/90 border border-slate-200 rounded-xl text-xs text-slate-600">
        <span className="text-slate-500 font-medium">Selected Period:</span>
        <span className="font-bold text-slate-800">{getPeriodBadge()}</span>
      </div>
    </div>
  );
};
