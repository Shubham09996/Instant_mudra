import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts';
import { useLeads } from '../context/LeadsContext';

export default function Charts() {
  const { leads = [] } = useLeads();

  const pieData = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let disbursed = 0;
    let rejected = 0;

    leads.forEach((l) => {
      const s = String(l.status || l.lead_status || '').toUpperCase();
      const st = String(l.stage || '').toUpperCase();
      if (s.includes('DISBURS') || st.includes('DISBURS') || s.includes('ACTIVE')) {
        disbursed++;
      } else if (s.includes('APPROV')) {
        approved++;
      } else if (s.includes('REJECT') || s.includes('DECLINE')) {
        rejected++;
      } else {
        pending++;
      }
    });

    return [
      { name: 'Approved', value: approved, color: '#0d9488' },
      { name: 'Pending Review', value: pending, color: '#2dd4bf' },
      { name: 'Disbursed', value: disbursed, color: '#0f766e' },
      { name: 'Rejected', value: rejected, color: '#ef4444' }
    ];
  }, [leads]);

  const barData = useMemo(() => {
    let r1 = 0, r2 = 0, r3 = 0, r4 = 0, r5 = 0;
    leads.forEach((l) => {
      const amt = Number(l.loanAmount || l.approved_amount || l.requested_amount || 0);
      if (amt <= 10000) r1++;
      else if (amt <= 25000) r2++;
      else if (amt <= 50000) r3++;
      else if (amt <= 100000) r4++;
      else r5++;
    });

    return [
      { range: '₹0-10K', count: r1 },
      { range: '₹10K-25K', count: r2 },
      { range: '₹25K-50K', count: r3 },
      { range: '₹50K-1L', count: r4 },
      { range: '>₹1L', count: r5 }
    ];
  }, [leads]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
      {/* Pipeline Status Distribution (Donut Chart) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Pipeline Status Distribution
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live case distribution by operational status
            </p>
          </div>
          <span className="text-[10px] font-bold bg-[#f0fdfa] text-[#0d9488] border border-[#2dd4bf] px-2.5 py-0.5 rounded-full uppercase">
            Portfolio Health
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                paddingAngle={4}
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(val) => [`${val} Leads`, 'Count']}
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderRadius: '12px',
                  border: 'none',
                  color: '#fff',
                  fontSize: '12px'
                }}
              />
              <Legend
                formatter={(val) => (
                  <span className="text-xs font-semibold text-slate-700">{val}</span>
                )}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Loan Amount Bracket Distribution (Bar Chart) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Loan Amount Bracket Distribution
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Borrower demand categorized by loan ticket size
            </p>
          </div>
          <span className="text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded-full uppercase">
            Ticket Sizing
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={barData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis allowDecimals={false} domain={[0, 'dataMax + 2']} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                formatter={(val) => [`${val} Applications`, 'Demand']}
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderRadius: '12px',
                  border: 'none',
                  color: '#fff',
                  fontSize: '12px'
                }}
              />
              <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
