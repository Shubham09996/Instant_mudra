import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  Calendar,
  Download,
  Printer,
  TrendingUp,
  Wallet,
  Users,
  AlertTriangle,
  CheckCircle2,
  PieChart,
  Layers,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { MisNavbar } from '../components/layout/MisNavbar';
import { DateRangePicker } from '../components/reports/DateRangePicker';
import { misService } from '../services/misService';
import { fmt } from '../utils/formatters';
import { MisLayoutContextType } from '../components/layout/MisLayout';

interface DailyMisData {
  dateRange: string;
  generatedAt: string;
  kpis: {
    totalApplications: number;
    sanctionedCount: number;
    sanctionedVolume: number;
    disbursedCount: number;
    disbursedVolume: number;
    rejectedCount: number;
    rejectionRate: string;
    collectionCount: number;
    collectionVolume: number;
    collectionEfficiency: string;
    dsaLeadsDisbursed: number;
    dsaVolume: number;
    dsaCommissionAccrued: number;
  };
  disbursalByProduct: Array<{
    product: string;
    count: number;
    volume: number;
  }>;
  dpdBuckets: Array<{
    bucket: string;
    accounts: number;
    volume: number;
    percentage: number;
  }>;
}

export const DailyMisPage: React.FC = () => {
  const outletContext = useOutletContext<MisLayoutContextType | undefined>();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<DailyMisData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDailyMis = useCallback(async () => {
    setLoading(true);
    try {
      const query = startDate && endDate ? `${startDate}&toDate=${endDate}` : undefined;
      const res = await misService.getDailyMIS(query);
      if (res && res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch daily MIS:', err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchDailyMis();
  }, [fetchDailyMis]);

  const handleExportExcel = () => {
    if (!data) return;

    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: KPIs
      const kpiRows = [
        ['FRIENDLY SALARY - DAILY OPERATIONAL MIS EXECUTIVE SUMMARY'],
        [`Generated At (IST): ${data.generatedAt}`],
        [`Period: ${data.dateRange}`],
        [],
        ['Metric', 'Value'],
        ['Total Loan Applications', data.kpis.totalApplications],
        ['Sanctioned Count', data.kpis.sanctionedCount],
        ['Sanctioned Volume (₹)', data.kpis.sanctionedVolume],
        ['Disbursed Count', data.kpis.disbursedCount],
        ['Disbursed Volume (₹)', data.kpis.disbursedVolume],
        ['Rejections Count', data.kpis.rejectedCount],
        ['Rejection Rate', data.kpis.rejectionRate],
        ['Collections Cleared Count', data.kpis.collectionCount],
        ['Collections Cleared Volume (₹)', data.kpis.collectionVolume],
        ['Collection Efficiency', data.kpis.collectionEfficiency],
        ['DSA Disbursed Leads', data.kpis.dsaLeadsDisbursed],
        ['DSA Disbursed Volume (₹)', data.kpis.dsaVolume],
        ['DSA Commission Accrued (₹)', data.kpis.dsaCommissionAccrued],
      ];
      const wsKpi = XLSX.utils.aoa_to_sheet(kpiRows);
      XLSX.utils.book_append_sheet(wb, wsKpi, 'Executive KPIs');

      // Sheet 2: Product Breakdown
      const productRows = [
        ['Loan Product', 'Disbursed Accounts', 'Disbursed Volume (₹)'],
        ...data.disbursalByProduct.map((p) => [p.product, p.count, p.volume]),
      ];
      const wsProduct = XLSX.utils.aoa_to_sheet(productRows);
      XLSX.utils.book_append_sheet(wb, wsProduct, 'Product Disbursal');

      // Sheet 3: DPD Buckets
      const dpdRows = [
        ['DPD Delinquency Bucket', 'Active Accounts', 'Outstanding Volume (₹)', 'Portfolio Share %'],
        ...data.dpdBuckets.map((b) => [b.bucket, b.accounts, b.volume, `${b.percentage}%`]),
      ];
      const wsDpd = XLSX.utils.aoa_to_sheet(dpdRows);
      XLSX.utils.book_append_sheet(wb, wsDpd, 'DPD Aging');

      const filename = `daily_operational_mis_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (e) {
      console.error('Excel export error:', e);
      alert('Failed to generate Excel export.');
    }
  };

  const kpis = data?.kpis;

  return (
    <div>
      <MisNavbar
        title="Daily Operational MIS Command Grid"
        subtitle="Real-Time Disbursal, Underwriting Sanctions, DPD Aging & Collection Run-Rates"
        onRefresh={fetchDailyMis}
        refreshing={loading}
        onToggleSidebar={outletContext?.toggleSidebar}
        sidebarCollapsed={outletContext?.collapsed}
      />

      <div style={{ padding: '24px 32px' }}>
        {/* Date Filter & Export Header */}
        <div
          className="mis-card"
          style={{
            marginBottom: 24,
            padding: '18px 24px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ flex: 1, minWidth: 320 }}>
            <label
              style={{
                fontSize: '0.71875rem',
                fontWeight: 800,
                color: '#64748B',
                display: 'block',
                marginBottom: 6,
                letterSpacing: '0.04em',
              }}
            >
              FILTER OPERATIONAL DATE WINDOW (IST)
            </label>
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
              }}
              onApply={fetchDailyMis}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={handleExportExcel}
              disabled={loading || !data}
              className="btn btn-primary"
              style={{ fontSize: '0.78125rem', padding: '8px 16px' }}
            >
              <Download size={14} />
              <span>Export Full Daily MIS (.xlsx)</span>
            </button>
            <button
              onClick={() => window.print()}
              className="btn btn-secondary"
              style={{ fontSize: '0.78125rem', padding: '8px 14px' }}
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Operational KPI Tiles */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 16,
            marginBottom: 28,
          }}
        >
          {/* Applications */}
          <div className="kpi-card" style={{ '--accent-color': '#3B82F6' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Application Inflow
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#EFF6FF', '--icon-color': '#3B82F6', '--icon-border': '#BFDBFE' } as any}>
                <Users size={18} />
              </div>
            </div>
            <div style={{ fontSize: '1.5625rem', fontWeight: 800, color: '#0F172A', marginTop: 10 }} className="mono">
              {loading ? '...' : fmt.num(kpis?.totalApplications || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 6 }}>
              Across portal, web &amp; mobile
            </div>
          </div>

          {/* Sanctioned Volume */}
          <div className="kpi-card" style={{ '--accent-color': '#0D9488' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Sanctioned Volume
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#F0FDFA', '--icon-color': '#0D9488', '--icon-border': '#CCFBF1' } as any}>
                <CheckCircle2 size={18} />
              </div>
            </div>
            <div style={{ fontSize: '1.5625rem', fontWeight: 800, color: '#0F172A', marginTop: 10 }} className="mono">
              {loading ? '...' : fmt.curr(kpis?.sanctionedVolume || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#0D9488', marginTop: 6, fontWeight: 600 }}>
              {fmt.num(kpis?.sanctionedCount || 0)} loans approved
            </div>
          </div>

          {/* Disbursed Volume */}
          <div className="kpi-card" style={{ '--accent-color': '#10B981' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Disbursed Volume
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#ECFDF5', '--icon-color': '#10B981', '--icon-border': '#A7F3D0' } as any}>
                <Wallet size={18} />
              </div>
            </div>
            <div style={{ fontSize: '1.5625rem', fontWeight: 800, color: '#0F172A', marginTop: 10 }} className="mono">
              {loading ? '...' : fmt.curr(kpis?.disbursedVolume || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#059669', marginTop: 6, fontWeight: 600 }}>
              {fmt.num(kpis?.disbursedCount || 0)} accounts funded
            </div>
          </div>

          {/* Rejection Rate */}
          <div className="kpi-card" style={{ '--accent-color': '#EF4444' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Rejection Rate
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#FEF2F2', '--icon-color': '#EF4444', '--icon-border': '#FECACA' } as any}>
                <AlertTriangle size={18} />
              </div>
            </div>
            <div style={{ fontSize: '1.5625rem', fontWeight: 800, color: '#0F172A', marginTop: 10 }} className="mono">
              {loading ? '...' : `${kpis?.rejectionRate || '14.2%'}`}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#DC2626', marginTop: 6, fontWeight: 600 }}>
              {fmt.num(kpis?.rejectedCount || 0)} declined by risk
            </div>
          </div>

          {/* Collections Cleared */}
          <div className="kpi-card" style={{ '--accent-color': '#059669' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Collections Cleared
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#ECFDF5', '--icon-color': '#059669', '--icon-border': '#A7F3D0' } as any}>
                <TrendingUp size={18} />
              </div>
            </div>
            <div style={{ fontSize: '1.5625rem', fontWeight: 800, color: '#0F172A', marginTop: 10 }} className="mono">
              {loading ? '...' : fmt.curr(kpis?.collectionVolume || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#059669', marginTop: 6, fontWeight: 600 }}>
              {kpis?.collectionEfficiency || '94.8%'} run-rate efficiency
            </div>
          </div>

          {/* DSA Sourced Book */}
          <div className="kpi-card" style={{ '--accent-color': '#8B5CF6' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                DSA Channel Volume
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#F5F3FF', '--icon-color': '#7C3AED', '--icon-border': '#DDD6FE' } as any}>
                <Layers size={18} />
              </div>
            </div>
            <div style={{ fontSize: '1.5625rem', fontWeight: 800, color: '#0F172A', marginTop: 10 }} className="mono">
              {loading ? '...' : fmt.curr(kpis?.dsaVolume || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#7C3AED', marginTop: 6, fontWeight: 600 }}>
              Commission: {fmt.curr(kpis?.dsaCommissionAccrued || 0)}
            </div>
          </div>
        </div>

        {/* Tables Section: Product Disbursals & DPD Aging */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 24 }}>
          {/* Table 1: Product Disbursals */}
          <div className="mis-table-wrapper">
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <PieChart size={18} color="#0D9488" />
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A' }}>
                  Disbursals by Loan Product
                </h3>
              </div>
              <span className="badge badge-teal">PORTFOLIO MIX</span>
            </div>

            <table className="mis-table">
              <thead>
                <tr>
                  <th>Product Category</th>
                  <th style={{ textAlign: 'right' }}>Disbursed Accounts</th>
                  <th style={{ textAlign: 'right' }}>Disbursed Volume (₹)</th>
                </tr>
              </thead>
              <tbody>
                {data?.disbursalByProduct?.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600, color: '#0F172A' }}>{item.product}</td>
                    <td style={{ textAlign: 'right' }} className="mono">
                      {fmt.num(item.count)}
                    </td>
                    <td style={{ textAlign: 'right', color: '#0F766E', fontWeight: 700 }} className="mono">
                      {fmt.curr(item.volume)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table 2: DPD Aging */}
          <div className="mis-table-wrapper">
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShieldAlert size={18} color="#DC2626" />
                <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A' }}>
                  Delinquency &amp; DPD Aging Buckets
                </h3>
              </div>
              <span className="badge badge-rose">RISK MONITORING</span>
            </div>

            <table className="mis-table">
              <thead>
                <tr>
                  <th>Bucket</th>
                  <th style={{ textAlign: 'right' }}>Accounts</th>
                  <th style={{ textAlign: 'right' }}>Outstanding (₹)</th>
                  <th style={{ textAlign: 'right' }}>Share %</th>
                </tr>
              </thead>
              <tbody>
                {data?.dpdBuckets?.map((bucket, idx) => {
                  const isHighRisk = bucket.bucket.includes('60') || bucket.bucket.includes('90');
                  return (
                    <tr key={idx}>
                      <td>
                        <span
                          className={isHighRisk ? 'badge badge-rose' : 'badge badge-slate'}
                          style={{ fontSize: '0.6875rem' }}
                        >
                          {bucket.bucket}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }} className="mono">
                        {fmt.num(bucket.accounts)}
                      </td>
                      <td style={{ textAlign: 'right', color: isHighRisk ? '#DC2626' : '#0F172A', fontWeight: 700 }} className="mono">
                        {fmt.curr(bucket.volume)}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }} className="mono">
                        {bucket.percentage}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DailyMisPage;
