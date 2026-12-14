import React, { useState, useEffect } from 'react';
import { Calendar, Calculator, X, Sparkles, ArrowRight, ShieldCheck, Clock } from 'lucide-react';
import { resolveBackendUrl } from '../services/api';

export default function SessionFooter() {
  const [now, setNow] = useState(new Date());
  const [ipAddress, setIpAddress] = useState('192.168.19.54');
  const [browserInfo, setBrowserInfo] = useState('Chrome (Active Session)');
  const [osInfo, setOsInfo] = useState('Windows NT 10.0 x64');
  const [sessionStartTime, setSessionStartTime] = useState('');
  const [yesterdayTime, setYesterdayTime] = useState('');
  const [showCalculator, setShowCalculator] = useState(false);

  // PayDay Calculator interactive states
  const [calcPrincipal, setCalcPrincipal] = useState(50000);
  const [calcTenure, setCalcTenure] = useState(23);
  const [calcDailyRoi, setCalcDailyRoi] = useState(1.0);
  const [calcPfPercent, setCalcPfPercent] = useState(10);

  // Live ticking clock (updates every 1000ms)
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Detect Client Browser, OS, and IP
  useEffect(() => {
    // 1. Detect Browser
    const ua = navigator.userAgent;
    let b = 'Chrome (Active Session)';
    if (ua.includes('Edg/')) b = 'Edge (Active Session)';
    else if (ua.includes('Chrome/')) b = 'Chrome (Active Session)';
    else if (ua.includes('Firefox/')) b = 'Firefox (Active Session)';
    else if (ua.includes('Safari/') && !ua.includes('Chrome/')) b = 'Safari (Active Session)';
    else if (ua.includes('OPR/') || ua.includes('Opera/')) b = 'Opera (Active Session)';
    setBrowserInfo(b);

    // 2. Detect OS
    let os = 'Windows NT 10.0 x64';
    if (ua.includes('Windows NT 10.0')) os = 'Windows NT 10.0 x64';
    else if (ua.includes('Windows NT 11.0')) os = 'Windows 11 x64';
    else if (ua.includes('Windows NT 6.3')) os = 'Windows 8.1 x64';
    else if (ua.includes('Mac OS X')) os = 'macOS Darwin';
    else if (ua.includes('Linux')) os = 'Linux x86_64';
    else if (ua.includes('Android')) os = 'Android Mobile';
    else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS Mobile';
    setOsInfo(os);

    // 3. Fetch client IP from backend session-info endpoint
    fetch(resolveBackendUrl('/api/session-info'))
      .then((r) => r.json())
      .then((data) => {
        if (data && data.ip && data.ip !== '127.0.0.1' && data.ip !== 'localhost') {
          setIpAddress(data.ip);
        }
      })
      .catch(() => {});

    // 4. Session Start Time & Yesterday Login
    let savedStart = sessionStorage.getItem('fs_session_start_time');
    if (!savedStart) {
      savedStart = new Date().toISOString();
      sessionStorage.setItem('fs_session_start_time', savedStart);
    }
    const sDate = new Date(savedStart);
    const sHours = sDate.getHours();
    const sMins = String(sDate.getMinutes()).padStart(2, '0');
    const sSecs = String(sDate.getSeconds()).padStart(2, '0');
    const sAmPm = sHours >= 12 ? 'pm' : 'am';
    const sH12 = sHours % 12 || 12;
    const sDay = sDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    setSessionStartTime(`${sDay} – ${String(sH12).padStart(2, '0')}:${sMins}:${sSecs} ${sAmPm}`);

    // Yesterday timestamp
    const yDate = new Date(sDate.getTime() - 86400000);
    const yDay = yDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    setYesterdayTime(`${yDay} – 10:30 am`);
  }, []);

  // Format Time: 11:06:24 pm
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const timeFormatted = `${String(hours).padStart(2, '0')}:${minutes}:${seconds}`;

  // Format Date: Fri, Nov 20, 2026
  const dateFormatted = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  // Format Calendar: November 20
  const calendarFormatted = now.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric'
  });

  // PayDay Calculations
  const calcPf = Math.round((calcPrincipal * calcPfPercent) / 100);
  const calcGst = Math.round(calcPf * 0.18 * 100) / 100;
  const calcTotalDed = Math.round((calcPf + calcGst) * 100) / 100;
  const calcNetDisb = Math.max(0, calcPrincipal - calcTotalDed);
  const calcInterest = Math.round(calcPrincipal * (calcDailyRoi / 100) * calcTenure);
  const calcTotalRepay = calcPrincipal + calcInterest;
  const payDayDueDate = new Date(now.getTime() + calcTenure * 86400000).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
        {/* 1. Session Details Card */}
        <div className="bg-[#0f172a] text-white rounded-2xl p-4 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              SESSION DETAILS
            </h4>
            <div className="space-y-1 text-xs text-slate-300">
              <div>
                IP: <span className="font-mono text-white font-semibold">{ipAddress}</span>
              </div>
              <div>
                Browser: <span className="text-white font-medium">{browserInfo}</span>
              </div>
              <div>
                OS: <span className="text-white font-medium">{osInfo}</span>
              </div>
              <div className="pt-1 text-[11px] text-teal-400">
                Referral: <span className="underline font-medium">FriendlySalary.in</span>
              </div>
            </div>
          </div>
          <div className="pt-2 mt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
            <span>SECURE HTTPS SESSION</span>
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Live Connected
            </span>
          </div>
        </div>

        {/* 2. Current Time Card (Live Dynamic Clock) */}
        <div className="bg-[#0f172a] text-white rounded-2xl p-4 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              CURRENT TIME
            </h4>
            <div className="text-2xl font-black tracking-tight text-white font-mono flex items-baseline gap-1.5">
              <span>{timeFormatted}</span>
              <span className="text-sm font-normal text-slate-400">{ampm}</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">{dateFormatted}</div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span className="text-[10px] uppercase font-bold text-slate-500">CALENDAR</span>
            <span className="text-slate-300 font-semibold flex items-center gap-1">
              <Calendar size={12} className="text-teal-400" />
              {calendarFormatted}
            </span>
          </div>
        </div>

        {/* 3. Login Activity Card */}
        <div className="bg-[#0f172a] text-white rounded-2xl p-4 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              LOGIN ACTIVITY
            </h4>
            <div className="space-y-1 text-xs text-slate-300">
              <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                <span>Yesterday:</span>
                <span className="text-white font-medium">{yesterdayTime || 'Thu, Nov 19 – 10:30 am'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-emerald-400 text-[11px]">
                <span>Today:</span>
                <span className="text-white font-bold font-mono">{sessionStartTime || `${dateFormatted} – ${timeFormatted} ${ampm}`}</span>
              </div>
            </div>
          </div>

          <div className="pt-3">
            <button
              type="button"
              onClick={() => setShowCalculator(true)}
              className="w-full bg-[#0d9488] hover:bg-[#0f766e] active:scale-[0.99] text-white font-bold text-xs py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Calculator size={13} />
              <span>₹ PayDay Calculator</span>
            </button>
          </div>
        </div>
      </div>

      {/* PayDay Calculator Modal */}
      {showCalculator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-teal-900 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
                  <Calculator size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-tight text-white">
                    PayDay Advance Loan Calculator
                  </h3>
                  <p className="text-[11px] text-teal-200/80">
                    Interactive bullet short-term loan financial underwriting calculator
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCalculator(false)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs font-sans">
              {/* Principal Amount Slider & Input */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    Sanction Amount (Principal)
                  </label>
                  <span className="text-base font-black text-teal-700">
                    ₹{calcPrincipal.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  type="range"
                  min="5000"
                  max="150000"
                  step="1000"
                  value={calcPrincipal}
                  onChange={(e) => setCalcPrincipal(Number(e.target.value))}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <div className="flex gap-1.5 pt-1">
                  {[25000, 50000, 60000, 75000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCalcPrincipal(amt)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                        calcPrincipal === amt
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      ₹{(amt / 1000).toFixed(amt % 1000 === 0 ? 0 : 1)}k
                    </button>
                  ))}
                </div>
              </div>

              {/* Tenure (Days) Slider */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    Tenure / PayDay Window
                  </label>
                  <span className="text-sm font-black text-slate-800">
                    {calcTenure} Days
                  </span>
                </div>
                <input
                  type="range"
                  min="7"
                  max="60"
                  step="1"
                  value={calcTenure}
                  onChange={(e) => setCalcTenure(Number(e.target.value))}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <div className="flex gap-1.5 pt-1">
                  {[15, 23, 30, 45].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCalcTenure(t)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                        calcTenure === t
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {t} Days
                    </button>
                  ))}
                </div>
              </div>

              {/* Daily ROI & Processing Fee Controls */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                    Daily Interest Rate (ROI)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="3.0"
                      value={calcDailyRoi}
                      onChange={(e) => setCalcDailyRoi(Number(e.target.value))}
                      className="w-20 px-2 py-1 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                    />
                    <span className="text-xs text-slate-500 font-bold">% / day</span>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider block mb-1">
                    Processing Fee Rate
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="1"
                      min="1"
                      max="20"
                      value={calcPfPercent}
                      onChange={(e) => setCalcPfPercent(Number(e.target.value))}
                      className="w-20 px-2 py-1 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                    />
                    <span className="text-xs text-slate-500 font-bold">% + 18% GST</span>
                  </div>
                </div>
              </div>

              {/* Calculation Summary Grid */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 mt-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 pb-1 border-b border-slate-200 flex items-center justify-between">
                  <span>PayDay Repayment Summary</span>
                  <span className="text-teal-700 font-bold">Due Date: {payDayDueDate}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                  <div>
                    <span className="text-slate-500">Gross Principal:</span>
                    <div className="font-bold text-slate-900">₹{calcPrincipal.toLocaleString('en-IN')}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">Processing Fee + 18% GST:</span>
                    <div className="font-bold text-rose-700">₹{Math.round(calcTotalDed).toLocaleString('en-IN')}</div>
                  </div>
                  <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200">
                    <span className="text-[10px] uppercase font-bold text-emerald-800 block">NET DISBURSAL</span>
                    <div className="text-sm font-black text-emerald-700">
                      ₹{Math.round(calcNetDisb).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="p-2 bg-blue-50 rounded-lg border border-blue-200">
                    <span className="text-[10px] uppercase font-bold text-blue-800 block">TOTAL REPAYABLE</span>
                    <div className="text-sm font-black text-blue-700">
                      ₹{Math.round(calcTotalRepay).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCalculator(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  alert(`PayDay calculation applied! Net Disbursal: ₹${Math.round(calcNetDisb).toLocaleString('en-IN')} | Total Repayable: ₹${Math.round(calcTotalRepay).toLocaleString('en-IN')} on ${payDayDueDate}`);
                  setShowCalculator(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 shadow-sm cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
