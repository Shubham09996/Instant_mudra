import React from 'react';
import { Calendar, Check } from 'lucide-react';
import {
  getTodayISTString,
  getYesterdayISTString,
  getLast7DaysISTRange,
  getThisMonthISTRange,
  getPreviousMonthISTRange,
} from '../../utils/dateUtils';

export interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (start: string, end: string) => void;
  onApply?: () => void;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  startDate,
  endDate,
  onChange,
  onApply,
}) => {
  const today = getTodayISTString();
  const yesterday = getYesterdayISTString();
  const last7 = getLast7DaysISTRange();
  const thisMonth = getThisMonthISTRange();
  const lastMonth = getPreviousMonthISTRange();

  const handlePreset = (type: 'today' | 'yesterday' | '7days' | 'month' | 'last_month' | 'all') => {
    if (type === 'today') {
      onChange(today, today);
    } else if (type === 'yesterday') {
      onChange(yesterday, yesterday);
    } else if (type === '7days') {
      onChange(last7.start, last7.end);
    } else if (type === 'month') {
      onChange(thisMonth.start, thisMonth.end);
    } else if (type === 'last_month') {
      onChange(lastMonth.start, lastMonth.end);
    } else {
      onChange('', '');
    }
  };

  const isAll = !startDate && !endDate;
  const isToday = startDate === today && endDate === today;
  const isYesterday = startDate === yesterday && endDate === yesterday;
  const is7Days = startDate === last7.start && endDate === last7.end;
  const isMonth = startDate === thisMonth.start && endDate === thisMonth.end;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: 10,
        padding: '5px 10px',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handlePreset('all')}
          style={{
            padding: '4px 9px',
            fontSize: '0.71875rem',
            borderRadius: 6,
            background: isAll ? '#0D9488' : undefined,
            color: isAll ? '#FFFFFF' : '#475569',
            fontWeight: isAll ? 700 : 600,
          }}
        >
          All Time
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handlePreset('today')}
          style={{
            padding: '4px 9px',
            fontSize: '0.71875rem',
            borderRadius: 6,
            background: isToday ? '#0D9488' : undefined,
            color: isToday ? '#FFFFFF' : '#475569',
            fontWeight: isToday ? 700 : 600,
          }}
        >
          Today
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handlePreset('yesterday')}
          style={{
            padding: '4px 9px',
            fontSize: '0.71875rem',
            borderRadius: 6,
            background: isYesterday ? '#0D9488' : undefined,
            color: isYesterday ? '#FFFFFF' : '#475569',
            fontWeight: isYesterday ? 700 : 600,
          }}
        >
          Yesterday
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handlePreset('7days')}
          style={{
            padding: '4px 9px',
            fontSize: '0.71875rem',
            borderRadius: 6,
            background: is7Days ? '#0D9488' : undefined,
            color: is7Days ? '#FFFFFF' : '#475569',
            fontWeight: is7Days ? 700 : 600,
          }}
        >
          Last 7 Days
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => handlePreset('month')}
          style={{
            padding: '4px 9px',
            fontSize: '0.71875rem',
            borderRadius: 6,
            background: isMonth ? '#0D9488' : undefined,
            color: isMonth ? '#FFFFFF' : '#475569',
            fontWeight: isMonth ? 700 : 600,
          }}
        >
          This Month
        </button>
      </div>

      <div style={{ height: 18, width: 1, background: '#E2E8F0', margin: '0 4px' }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: '#64748B' }}>
        <Calendar size={13} color="#0D9488" />
        <span style={{ fontWeight: 600 }}>From:</span>
        <input
          type="date"
          value={startDate}
          onChange={(e) => onChange(e.target.value, endDate)}
          style={{
            padding: '3px 8px',
            borderRadius: 6,
            border: '1px solid #CBD5E1',
            fontSize: '0.75rem',
            color: '#0F172A',
            outline: 'none',
            background: '#F8FAFC',
          }}
        />
        <span style={{ fontWeight: 600 }}>To:</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => onChange(startDate, e.target.value)}
          style={{
            padding: '3px 8px',
            borderRadius: 6,
            border: '1px solid #CBD5E1',
            fontSize: '0.75rem',
            color: '#0F172A',
            outline: 'none',
            background: '#F8FAFC',
          }}
        />

        {onApply && (
          <button
            type="button"
            onClick={onApply}
            className="btn btn-primary"
            style={{ padding: '4px 10px', fontSize: '0.71875rem', borderRadius: 6, marginLeft: 4 }}
          >
            <Check size={12} />
            <span>Apply</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default DateRangePicker;
