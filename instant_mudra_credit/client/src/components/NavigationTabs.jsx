import React, { useState, useRef, useEffect } from 'react';
import { Calendar, RotateCw, ChevronDown, Check } from 'lucide-react';

const DATE_RANGES = [
  'Today',
  'Yesterday',
  'Last 7 Days',
  'This Month',
  'Last Month',
  'This Year',
  'All Time',
];

export default function NavigationTabs({
  activeTab,
  setActiveTab,
  counts = { applications: 0, pending: 0, approved: 0, disbursed: 0, rejected: 0 },
  timeRange = 'This Month',
  setTimeRange,
  onRefresh,
  loading = false,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const tabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'applications', label: 'Applications', badge: counts.applications },
    { id: 'only_leads', label: 'Only Leads', badge: counts.onlyLeads ?? counts.only_leads },
    { id: 'pending', label: 'Pending / Hold', badge: counts.pending },
    { id: 'approved', label: 'Approved', badge: counts.approved },
    { id: 'disbursed', label: 'Disbursed', badge: counts.disbursed },
    { id: 'rejected', label: 'Rejected/Closed', badge: counts.rejected },
    { id: 'reports', label: 'Reports' },
  ];

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 pb-1">
      {/* Segmented Tab Pills Container */}
      <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1 rounded-2xl bg-white/80 border border-slate-200/80 shadow-2xs">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-[12px] font-extrabold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-gradient-to-r from-[#004D40] to-[#046A55] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`text-[9.5px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-white/20 text-teal-100 border border-white/20'
                      : 'bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Right Controls: Date Selector Dropdown & Refresh */}
      <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0 relative">
        {/* Date Selector Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 bg-white border border-slate-200/90 rounded-xl px-3 py-1.5 text-[11.5px] font-bold text-slate-700 shadow-2xs hover:border-slate-300 transition-colors cursor-pointer select-none"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <span>{timeRange}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-1 text-[10px] font-black uppercase text-slate-400 tracking-wider border-b border-slate-100 mb-1">
                Filter Timeframe
              </div>
              {DATE_RANGES.map((range) => {
                const isSelected = timeRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    onClick={() => {
                      if (setTimeRange) setTimeRange(range);
                      setDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-[12px] font-semibold text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 text-teal-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span>{range}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-teal-600" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Refresh Button */}
        <button
          onClick={onRefresh}
          className="p-2 bg-white border border-slate-200/90 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all shadow-2xs cursor-pointer active:scale-95"
          title="Refresh Data"
        >
          <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
        </button>
      </div>
    </div>
  );
}
