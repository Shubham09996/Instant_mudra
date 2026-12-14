import React, { useState, useEffect } from 'react';

export default function BottomStatusBar() {
  const [syncTime, setSyncTime] = useState('');

  useEffect(() => {
    const updateSync = () => {
      const now = new Date();
      setSyncTime(
        now.toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };
    updateSync();
    const interval = setInterval(updateSync, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <footer className="mt-8 border-t border-[#D5E8E2] bg-[#F7FAF9] px-4 md:px-8 py-2.5 flex flex-col sm:flex-row items-center justify-between text-[11px] font-mono text-slate-500 gap-2">
      {/* Left System Metrics */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-1.5 font-bold text-[#059669]">
          <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
          <span>Credit Underwriting Engine Online</span>
        </div>
        <span className="hidden sm:inline text-slate-400">•</span>
        <span>Rules Engine: v11.4-creamy</span>
        <span className="hidden sm:inline text-slate-400">•</span>
        <span>Model: fraud-lgbm-2026</span>
      </div>

      {/* Right Compliance & Sync */}
      <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500 flex-wrap">
        <span>Friendly Salary Credit Security</span>
        <span>ISO 27001 Certified</span>
        <span className="font-mono font-bold text-slate-700">
          Sync: {syncTime || '—'}
        </span>
      </div>
    </footer>
  );
}
