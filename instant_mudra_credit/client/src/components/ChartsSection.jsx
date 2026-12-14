import React from 'react';

export default function ChartsSection({ chartData = {} }) {
  // 1. Daily Cases Data
  const dailyCases = (chartData.daily || chartData.dailyCasesData || []).map((d) => ({
    day: d.day || '—',
    assigned: Number(d.assigned || 0),
    completed: Number(d.completed || 0),
    pending: Number(d.pending || 0),
  }));

  const maxDaily = Math.max(
    1,
    ...dailyCases.map((d) => Math.max(d.assigned, d.completed, d.pending))
  );

  // 2. Average TAT Trend Data
  const tatTrend = (chartData.tatTrend || chartData.tatTrendData || []).map((t) => ({
    week: t.week || '—',
    tat: Number(t.tat || 0),
  }));

  const maxTat = Math.max(1, ...tatTrend.map((t) => t.tat));

  // 3. Monthly Trend Data
  const monthlyTrend = (chartData.monthly || chartData.approvalTrendData || []).map((m) => ({
    month: m.month || '—',
    approved: Number(m.approved || 0),
    rejected: Number(m.rejected || 0),
  }));

  const maxMonthly = Math.max(
    1,
    ...monthlyTrend.map((m) => Math.max(m.approved, m.rejected))
  );

  // 4. Case Status Split Data
  const rawStatus = chartData.statusSplit || chartData.caseStatusData || [];
  const statusLabels = {
    Approved: { label: 'Approved', color: '#059669', bgBar: 'bg-[#059669]' },
    Rejected: { label: 'Rejected', color: '#DC2626', bgBar: 'bg-[#DC2626]' },
    Pending: { label: 'Pending', color: '#D97706', bgBar: 'bg-[#D97706]' },
    Disbursed: { label: 'Disbursed', color: '#2563EB', bgBar: 'bg-[#2563EB]' },
  };

  const statusItems = ['Approved', 'Rejected', 'Pending', 'Disbursed'].map((name) => {
    const found = rawStatus.find(
      (r) =>
        (r.name && r.name.toLowerCase() === name.toLowerCase()) ||
        (r.label && r.label.toLowerCase() === name.toLowerCase())
    );
    const count = Number(found?.value ?? found?.count ?? 0);
    return {
      ...statusLabels[name],
      count,
    };
  });

  const totalStatusCount = statusItems.reduce((acc, s) => acc + s.count, 0);
  const statusSplit = statusItems.map((s) => ({
    ...s,
    percent: totalStatusCount > 0 ? Math.round((s.count / totalStatusCount) * 100) : 0,
  }));

  // Circumference for r=38 circle: 2 * PI * 38 ≈ 238.76
  const CIRCUMFERENCE = 238.76;
  let accumulatedOffset = 0;
  const donutArcs = statusSplit.map((s) => {
    const strokeDash = (s.percent / 100) * CIRCUMFERENCE;
    const offset = accumulatedOffset;
    accumulatedOffset += strokeDash;
    return {
      ...s,
      strokeDasharray: `${strokeDash} ${CIRCUMFERENCE}`,
      strokeDashoffset: -offset,
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* ── CHART 1: Daily Cases — Assigned vs Completed ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-bold text-[14px] text-slate-900">
              Daily Cases — Assigned vs Completed
            </h3>
            <p className="text-[11px] text-slate-400">
              Current week operational throughput breakdown
            </p>
          </div>
          <span className="border border-slate-200 text-slate-600 bg-slate-50 text-[10.5px] font-bold px-2 py-0.5 rounded-lg">
            {chartData.meta?.currentWeek || '7 Days'}
          </span>
        </div>

        <div className="h-44 w-full flex items-end justify-between px-2 pt-4 pb-2 border-b border-slate-100 relative">
          {/* Y Axis Guide lines */}
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[10px] text-slate-400">
            <div className="border-b border-dashed border-slate-100 w-full flex justify-between pr-2">
              <span>{maxDaily}</span>
            </div>
            <div className="border-b border-dashed border-slate-100 w-full flex justify-between pr-2">
              <span>{(maxDaily * 0.66).toFixed(1)}</span>
            </div>
            <div className="border-b border-dashed border-slate-100 w-full flex justify-between pr-2">
              <span>{(maxDaily * 0.33).toFixed(1)}</span>
            </div>
            <div className="w-full flex justify-between pr-2">
              <span>0</span>
            </div>
          </div>

          {/* Grouped Bars */}
          {dailyCases.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-semibold z-10">
              No daily case activity recorded
            </div>
          ) : (
            <div className="w-full h-full flex items-end justify-around pl-8 z-10">
              {dailyCases.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div className="flex items-end gap-1 h-32">
                    <div
                      style={{ height: `${(d.assigned / maxDaily) * 100}%` }}
                      className="w-2.5 bg-[#1E3A8A] rounded-t-sm transition-all duration-300 hover:brightness-110 min-h-[2px]"
                      title={`Assigned: ${d.assigned}`}
                    />
                    <div
                      style={{ height: `${(d.completed / maxDaily) * 100}%` }}
                      className="w-2.5 bg-[#EA580C] rounded-t-sm transition-all duration-300 hover:brightness-110 min-h-[2px]"
                      title={`Completed: ${d.completed}`}
                    />
                    <div
                      style={{ height: `${(d.pending / maxDaily) * 100}%` }}
                      className="w-2.5 bg-[#FBBF24] rounded-t-sm transition-all duration-300 hover:brightness-110 min-h-[2px]"
                      title={`Pending: ${d.pending}`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 mt-2">
                    {d.day}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-5 pt-3 text-[11px] font-bold text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#1E3A8A]"></span> Assigned
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#EA580C]"></span> Completed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#FBBF24]"></span> Pending
          </span>
        </div>
      </div>

      {/* ── CHART 2: Average TAT Trend ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-bold text-[14px] text-slate-900">
              Average TAT Trend
            </h3>
            <p className="text-[11px] text-slate-400">
              Turnaround time in days (past weeks)
            </p>
          </div>
          <span className="border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10.5px] font-bold px-2 py-0.5 rounded-lg">
            {chartData.meta?.slaLabel || 'Live TAT'}
          </span>
        </div>

        <div className="h-44 w-full relative pt-2 pb-2">
          <div className="absolute inset-0 flex flex-col justify-between text-[10px] text-slate-400 pr-2 pb-6">
            <div className="flex items-center gap-2">
              <span className="w-8 text-right">{maxTat.toFixed(1)}d</span>
              <div className="flex-1 border-b border-dashed border-slate-200"></div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-8 text-right">{(maxTat * 0.5).toFixed(1)}d</span>
              <div className="flex-1 border-b border-dashed border-slate-200"></div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-8 text-right">0d</span>
              <div className="flex-1 border-b border-slate-200"></div>
            </div>
          </div>

          {tatTrend.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
              No turnaround trend available
            </div>
          ) : (
            <>
              <svg className="w-full h-full pl-10 pr-4 pb-6 overflow-visible" viewBox={`0 0 ${Math.max(100, tatTrend.length * 60)} 120`}>
                {tatTrend.map((t, idx) => {
                  const x = (idx + 0.5) * (Math.max(100, tatTrend.length * 60) / tatTrend.length);
                  const y = 110 - (t.tat / maxTat) * 90;
                  return (
                    <g key={idx}>
                      <circle cx={x} cy={y} r="4" fill="#EA580C" stroke="#FFFFFF" strokeWidth="2" />
                      <text x={x} y={y - 8} textAnchor="middle" fontSize="10" fill="#EA580C" fontWeight="bold">
                        {t.tat}d
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="absolute bottom-1 left-12 right-4 flex justify-around text-[10.5px] font-bold text-slate-500">
                {tatTrend.map((t, i) => (
                  <span key={i}>{t.week}</span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── CHART 3: Approval & Rejection Trend ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-bold text-[14px] text-slate-900">
              Approval &amp; Rejection Trend
            </h3>
            <p className="text-[11px] text-slate-400">
              Monthly breakdown — past 6 months
            </p>
          </div>
          <span className="border border-slate-200 text-slate-600 bg-slate-50 text-[10.5px] font-bold px-2 py-0.5 rounded-lg">
            {chartData.meta?.trendPeriod || 'Trend'}
          </span>
        </div>

        <div className="h-44 w-full relative pt-2 pb-2">
          <div className="absolute inset-0 flex flex-col justify-between text-[10px] text-slate-400 pr-2 pb-6">
            <div className="flex items-center gap-2">
              <span className="w-6 text-right">{maxMonthly}</span>
              <div className="flex-1 border-b border-dashed border-slate-100"></div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-6 text-right">{Math.round(maxMonthly / 2)}</span>
              <div className="flex-1 border-b border-dashed border-slate-100"></div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-6 text-right">0</span>
              <div className="flex-1 border-b border-slate-200"></div>
            </div>
          </div>

          {monthlyTrend.length === 0 ? (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
              No historical trends recorded
            </div>
          ) : (
            <>
              <svg className="w-full h-full pl-8 pr-2 pb-6 overflow-visible" viewBox={`0 0 350 120`} preserveAspectRatio="none">
                {/* Approved Line */}
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  points={monthlyTrend
                    .map((m, i) => {
                      const x = (i / Math.max(1, monthlyTrend.length - 1)) * 340 + 5;
                      const y = 115 - (m.approved / maxMonthly) * 100;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {/* Rejection Line */}
                <polyline
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="2"
                  points={monthlyTrend
                    .map((m, i) => {
                      const x = (i / Math.max(1, monthlyTrend.length - 1)) * 340 + 5;
                      const y = 115 - (m.rejected / maxMonthly) * 100;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {monthlyTrend.map((m, i) => {
                  const x = (i / Math.max(1, monthlyTrend.length - 1)) * 340 + 5;
                  const yApp = 115 - (m.approved / maxMonthly) * 100;
                  const yRej = 115 - (m.rejected / maxMonthly) * 100;
                  return (
                    <g key={i}>
                      <circle cx={x} cy={yApp} r="3" fill="#059669" />
                      <circle cx={x} cy={yRej} r="3" fill="#DC2626" />
                    </g>
                  );
                })}
              </svg>

              <div className="absolute bottom-1 left-8 right-2 flex justify-between text-[10.5px] font-bold text-slate-500">
                {monthlyTrend.map((m, i) => (
                  <span key={i}>{m.month}</span>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-center gap-6 pt-3 text-[11px] font-bold text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#059669]"></span> Approved Cases
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#DC2626]"></span> Rejected Cases
          </span>
        </div>
      </div>

      {/* ── CHART 4: Case Status Split ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-bold text-[14px] text-slate-900">
              Case Status Split
            </h3>
            <p className="text-[11px] text-slate-400">
              Live applications in cycle
            </p>
          </div>
          <span className="border border-blue-200 bg-blue-50 text-blue-700 text-[10.5px] font-bold px-2 py-0.5 rounded-lg">
            {totalStatusCount} Total Cases
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2">
          {/* Donut Visual */}
          <div className="relative w-36 h-36 flex-shrink-0 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="15"
              />
              {totalStatusCount > 0 &&
                donutArcs.map((arc, i) => (
                  <circle
                    key={i}
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke={arc.color}
                    strokeWidth="15"
                    strokeDasharray={arc.strokeDasharray}
                    strokeDashoffset={arc.strokeDashoffset}
                    className="transition-all duration-500"
                  />
                ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-lg font-black text-slate-800">{totalStatusCount}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Cases</span>
            </div>
          </div>

          {/* Breakdown Bars */}
          <div className="flex-1 w-full space-y-3">
            {statusSplit.map((s, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    ></span>
                    {s.label}
                  </span>
                  <span className="font-mono text-slate-600">
                    {s.count}{' '}
                    <span className="text-[10px] text-slate-400 font-normal">
                      ({s.percent}%)
                    </span>
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${s.bgBar} rounded-full transition-all duration-500`}
                    style={{ width: `${s.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
