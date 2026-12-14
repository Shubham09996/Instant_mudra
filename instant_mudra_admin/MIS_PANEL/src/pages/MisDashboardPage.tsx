import React, { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  TrendingUp,
  Wallet,
  Users,
  AlertTriangle,
  ShieldCheck,
  Landmark,
  ArrowRight,
  FileSpreadsheet,
  Calendar,
  Building,
  CreditCard,
  FileText,
  MapPin,
  CheckCircle2,
  Activity,
  Layers,
  Sparkles,
  Zap,
} from 'lucide-react';
import { MisNavbar } from '../components/layout/MisNavbar';
import { misService, DashboardSummary, ReportDataResult } from '../services/misService';
import { fmt } from '../utils/formatters';
import { ReportGrid } from '../components/reports/ReportGrid';
import { MisLayoutContextType } from '../components/layout/MisLayout';

export const MisDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const outletContext = useOutletContext<MisLayoutContextType | undefined>();

  const [stats, setStats] = useState<DashboardSummary | null>(null);
  const [recentData, setRecentData] = useState<ReportDataResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadDashboardData = async () => {
    try {
      const [kpiStats, recentDisbursals] = await Promise.all([
        misService.getExecutiveStats(),
        misService.previewReport({ reportId: 'LOAN_DISBURSED', limit: 15 }),
      ]);
      setStats(kpiStats);
      setRecentData(recentDisbursals);
    } catch (e) {
      console.error('Failed to load MIS dashboard data:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  const topReports = [
    {
      id: 'LEAD_PROGRESSION_BRANCH_FUNNEL',
      name: 'A-Z Lead Progression & Branch Disbursal Funnel',
      icon: <Zap size={20} color="#F59E0B" />,
      desc: 'Lead location, milestone work %, and branch conversion rates',
      cat: 'Flagship Pipeline',
    },
    {
      id: 'COLLECTION_REPORT',
      name: 'Collection Ledger',
      icon: <Wallet size={20} color="#0D9488" />,
      desc: 'Real-time payment recoveries & UTR records',
      cat: 'Collections',
    },
    {
      id: 'LOAN_DISBURSED',
      name: 'Loan Disbursed',
      icon: <TrendingUp size={20} color="#10B981" />,
      desc: 'Active approved disbursals with fee split',
      cat: 'Disbursal',
    },
    {
      id: 'ENACH_DEBIT_DATA',
      name: 'eNACH Automated Debits',
      icon: <Building size={20} color="#2563EB" />,
      desc: 'NACH presentations, clearance & mandates',
      cat: 'Banking',
    },
    {
      id: 'CIBIL_REPORT',
      name: 'CIBIL / Bureau Analytics',
      icon: <ShieldCheck size={20} color="#7C3AED" />,
      desc: 'CRIF & Experian score verifications',
      cat: 'Underwriting',
    },
    {
      id: 'PAN_INDIA_SUMMARY',
      name: 'Pan-India Distribution',
      icon: <MapPin size={20} color="#06B6D4" />,
      desc: 'State-wise & city-wise portfolio penetration',
      cat: 'Geographics',
    },
    {
      id: 'OUTSTANDING_DATA',
      name: 'Principal Outstanding',
      icon: <CreditCard size={20} color="#D97706" />,
      desc: 'Active loan book & repayable balances',
      cat: 'Risk & Accounts',
    },
    {
      id: 'TALLY_REPORT',
      name: 'Tally ERP Ledger Export',
      icon: <FileText size={20} color="#059669" />,
      desc: 'Seamless accounting sync for finance team',
      cat: 'Tally Prime',
    },
    {
      id: 'DAILY_MIS',
      name: 'Daily Operational MIS',
      icon: <Calendar size={20} color="#3B82F6" />,
      desc: 'Hourly target tracking & daily run rate',
      cat: 'Operations',
      route: '/daily-mis',
    },
  ];

  return (
    <div style={{ background: '#F8FAFC', minHeight: '100vh' }}>
      <MisNavbar
        title="Executive Command Center"
        subtitle="Friendly Salary · Real-Time Institutional MIS & Risk Intelligence"
        onRefresh={handleRefresh}
        refreshing={refreshing}
        onToggleSidebar={outletContext?.toggleSidebar}
        sidebarCollapsed={outletContext?.collapsed}
      />

      <div style={{ padding: '24px 32px' }}>
        {/* Next-Gen Executive Command Hero Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #022C22 0%, #064E3B 40%, #042F2E 70%, #0B1329 100%)',
            borderRadius: 18,
            padding: '26px 32px',
            color: '#FFFFFF',
            marginBottom: 26,
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 12px 32px -4px rgba(2, 44, 34, 0.3), 0 0 0 1px rgba(255, 255, 255, 0.1) inset',
          }}
        >
          {/* Subtle Ambient Background Glows */}
          <div
            style={{
              position: 'absolute',
              top: '-40px',
              right: '10%',
              width: '280px',
              height: '280px',
              background: 'radial-gradient(circle, rgba(94, 234, 212, 0.18) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: '-30px',
              left: '30%',
              width: '240px',
              height: '240px',
              background: 'radial-gradient(circle, rgba(20, 184, 166, 0.12) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 20,
              position: 'relative',
              zIndex: 2,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.15) 0%, rgba(255, 255, 255, 0.05) 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
                  backdropFilter: 'blur(8px)',
                  flexShrink: 0,
                }}
              >
                <Landmark size={26} color="#5EEAD4" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span
                    style={{
                      fontSize: '0.6875rem',
                      fontWeight: 800,
                      background: 'rgba(94, 234, 212, 0.2)',
                      color: '#5EEAD4',
                      padding: '2px 8px',
                      borderRadius: 6,
                      border: '1px solid rgba(94, 234, 212, 0.3)',
                      letterSpacing: '0.05em',
                    }}
                  >
                    INSTITUTIONAL GRADE
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>•</span>
                  <span style={{ fontSize: '0.75rem', color: '#99F6E4', fontWeight: 600 }}>
                    Real-time Ledger Sync
                  </span>
                </div>
                <h1 style={{ fontWeight: 900, fontSize: '1.25rem', letterSpacing: '-0.025em', margin: 0, color: '#FFFFFF' }}>
                  Friendly Salary MIS &amp; Regulatory Command Center
                </h1>
                <p style={{ fontSize: '0.8125rem', color: '#CCFBF1', marginTop: 4, margin: 0, opacity: 0.9 }}>
                  105 Institutional Reports · Direct Bank Telemetry &amp; Pan-India Underwriting Intelligence
                </p>
              </div>
            </div>

            {/* Right Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                onClick={() => navigate('/catalog')}
                className="btn btn-secondary"
                style={{
                  fontSize: '0.8125rem',
                  padding: '9px 18px',
                  background: '#FFFFFF',
                  color: '#0F766E',
                  fontWeight: 800,
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.12)',
                  border: 'none',
                }}
              >
                <FileSpreadsheet size={16} />
                <span>Browse 105 Catalog</span>
              </button>
              <button
                onClick={() => navigate('/daily-mis')}
                className="btn btn-primary"
                style={{
                  fontSize: '0.8125rem',
                  padding: '9px 18px',
                  background: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 100%)',
                  boxShadow: '0 4px 16px rgba(20, 184, 166, 0.4)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                }}
              >
                <Calendar size={16} />
                <span>Daily MIS Grid</span>
              </button>
            </div>
          </div>
        </div>

        {/* Executive KPI Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 16,
            marginBottom: 28,
          }}
        >
          {/* Card 1: Total Disbursed */}
          <div className="kpi-card" style={{ '--accent-color': '#0D9488' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Disbursed Volume
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#F0FDFA', '--icon-color': '#0D9488', '--icon-border': '#CCFBF1' } as any}>
                <Wallet size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.625rem', fontWeight: 900, color: '#0F172A', marginTop: 12, letterSpacing: '-0.02em' }} className="mono">
              {loading ? '...' : fmt.curr(stats?.totalDisbursed || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#059669', marginTop: 8, display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
              <TrendingUp size={14} />
              <span>Direct customer disbursals</span>
            </div>
          </div>

          {/* Card 2: Total Collected */}
          <div className="kpi-card" style={{ '--accent-color': '#10B981' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Collections Cleared
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#ECFDF5', '--icon-color': '#059669', '--icon-border': '#A7F3D0' } as any}>
                <CheckCircle2 size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.625rem', fontWeight: 900, color: '#0F172A', marginTop: 12, letterSpacing: '-0.02em' }} className="mono">
              {loading ? '...' : fmt.curr(stats?.totalCollected || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#059669', marginTop: 8, display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
              <CheckCircle2 size={14} />
              <span>Confirmed bank reconciliations</span>
            </div>
          </div>

          {/* Card 3: Active Loans */}
          <div className="kpi-card" style={{ '--accent-color': '#2563EB' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Active Loan Accounts
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#EFF6FF', '--icon-color': '#2563EB', '--icon-border': '#BFDBFE' } as any}>
                <Users size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.625rem', fontWeight: 900, color: '#0F172A', marginTop: 12, letterSpacing: '-0.02em' }} className="mono">
              {loading ? '...' : fmt.num(stats?.activeLoans || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#2563EB', marginTop: 8, fontWeight: 700 }}>
              Live in active repayment cycle
            </div>
          </div>

          {/* Card 4: Overdue / NPA Cases */}
          <div className="kpi-card" style={{ '--accent-color': '#EF4444' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Overdue / DPD Cases
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#FEF2F2', '--icon-color': '#DC2626', '--icon-border': '#FECACA' } as any}>
                <AlertTriangle size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.625rem', fontWeight: 900, color: '#0F172A', marginTop: 12, letterSpacing: '-0.02em' }} className="mono">
              {loading ? '...' : fmt.num(stats?.overdueCases || 0)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#DC2626', marginTop: 8, fontWeight: 700 }}>
              Under active collection follow-up
            </div>
          </div>

          {/* Card 5: KYC Pass Rate */}
          <div className="kpi-card" style={{ '--accent-color': '#8B5CF6' } as any}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.71875rem', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Bureau &amp; KYC Pass Rate
              </span>
              <div className="kpi-icon-badge" style={{ '--icon-bg': '#F5F3FF', '--icon-color': '#7C3AED', '--icon-border': '#DDD6FE' } as any}>
                <ShieldCheck size={20} />
              </div>
            </div>
            <div style={{ fontSize: '1.625rem', fontWeight: 900, color: '#0F172A', marginTop: 12, letterSpacing: '-0.02em' }} className="mono">
              {loading ? '...' : `${stats?.kycPassRate || 91.2}%`}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#7C3AED', marginTop: 8, fontWeight: 700 }}>
              Aadhaar, PAN &amp; Penny Drop
            </div>
          </div>
        </div>

        {/* Flagship Spotlight MIS Hero Card */}
        <div
          onClick={() => navigate('/viewer?reportId=LEAD_PROGRESSION_BRANCH_FUNNEL')}
          style={{
            background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 50%, #0F766E 100%)',
            borderRadius: 16,
            padding: '22px 28px',
            color: '#FFFFFF',
            marginBottom: 28,
            cursor: 'pointer',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(255, 255, 255, 0.1) inset',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 16px 32px -4px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(94, 234, 212, 0.3) inset';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '0 10px 25px -5px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(255, 255, 255, 0.1) inset';
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flex: 1, minWidth: 300 }}>
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 6px 16px rgba(20, 184, 166, 0.4)',
                  flexShrink: 0,
                }}
              >
                <Zap size={26} color="#FFFFFF" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span
                    style={{
                      background: 'rgba(94, 234, 212, 0.2)',
                      border: '1px solid rgba(94, 234, 212, 0.4)',
                      color: '#5EEAD4',
                      padding: '3px 10px',
                      borderRadius: 9999,
                      fontSize: '0.6875rem',
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                    }}
                  >
                    ⭐ FLAGSHIP PIPELINE REPORT
                  </span>
                  <span style={{ fontSize: '0.71875rem', color: '#94A3B8' }}>37 Real-Time Data Dimensions</span>
                </div>
                <h3 style={{ fontSize: '1.1875rem', fontWeight: 900, color: '#FFFFFF', margin: 0, letterSpacing: '-0.02em' }}>
                  A-Z Lead Progression &amp; Branch Disbursal Funnel
                </h3>
                <p style={{ fontSize: '0.8125rem', color: '#CBD5E1', marginTop: 6, margin: 0, lineHeight: 1.5, maxWidth: 640 }}>
                  Track exactly where each lead is located, work completed so far, completion % (10% to 100%), and live branch conversion &amp; disbursal percentages.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', color: '#5EEAD4', background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: 6 }}>
                    ✓ Work Completion % Progress Bar
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#5EEAD4', background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: 6 }}>
                    ✓ Branch Disbursed &amp; Sanction %
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#5EEAD4', background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: 6 }}>
                    ✓ Desk Location &amp; Assigned Officers
                  </span>
                </div>
              </div>
            </div>

            <div>
              <button
                type="button"
                className="btn"
                style={{
                  background: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  padding: '10px 20px',
                  borderRadius: 10,
                  boxShadow: '0 4px 14px rgba(20, 184, 166, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  border: 'none',
                }}
              >
                <span>Open A-Z Funnel Report</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Section: Key Operational MIS Reports */}
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em', margin: 0 }}>
                Key Operational MIS Reports
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 2, margin: 0 }}>
                Instant access to core compliance, collections, and treasury data models
              </p>
            </div>
            <button
              onClick={() => navigate('/catalog')}
              className="btn btn-ghost"
              style={{ fontSize: '0.78125rem', color: '#0D9488', fontWeight: 700 }}
            >
              <span>View Full 105 Catalog</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 16,
            }}
          >
            {topReports.map((rep) => (
              <div
                key={rep.id}
                onClick={() => {
                  if (rep.route) {
                    navigate(rep.route);
                  } else {
                    navigate(`/viewer?reportId=${rep.id}`);
                  }
                }}
                className="mis-card-elevated"
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  background: '#FFFFFF',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        background: '#F0FDFA',
                        border: '1px solid #CCFBF1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {rep.icon}
                    </div>
                    <span className="badge badge-teal" style={{ fontSize: '0.65625rem' }}>
                      {rep.cat}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.90625rem', fontWeight: 800, color: '#0F172A', marginBottom: 4 }}>
                    {rep.name}
                  </div>
                  <p style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.45, margin: 0 }}>
                    {rep.desc}
                  </p>
                </div>

                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 10,
                    borderTop: '1px solid #F1F5F9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ fontSize: '0.6875rem', color: '#94A3B8' }} className="mono">
                    {rep.id}
                  </span>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0D9488', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>Preview</span>
                    <ArrowRight size={12} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section: Live Disbursal Activity Stream */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em', margin: 0 }}>
                Recent Disbursed Portfolio Activity
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 2, margin: 0 }}>
                Latest 15 disbursed loan accounts synchronized with institutional ledger
              </p>
            </div>
            <button
              onClick={() => navigate('/viewer?reportId=LOAN_DISBURSED')}
              className="btn btn-secondary"
              style={{ fontSize: '0.75rem', padding: '6px 14px' }}
            >
              <span>Open Full Disbursals View</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <ReportGrid
            reportId="LOAN_DISBURSED"
            reportName="Recent Loan Disbursals"
            headers={recentData?.headers || ['Loan ID', 'Customer Name', 'Mobile', 'Amount (₹)', 'Date', 'Status']}
            rows={recentData?.rows || []}
            loading={loading}
            onRefresh={handleRefresh}
            exportBaseFilename="recent_disbursals"
          />
        </div>
      </div>
    </div>
  );
};

export default MisDashboardPage;
