import React, { useState, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  FileSpreadsheet,
  FileText,
  DownloadCloud,
  Package,
  Search,
  Zap,
  Building,
  ShieldCheck,
  Scale,
  Landmark,
} from 'lucide-react';
import { MisNavbar } from '../components/layout/MisNavbar';
import { DateRangePicker } from '../components/reports/DateRangePicker';
import { DEFAULT_REPORT_CATALOG, ReportDef } from '../data/reportCatalog';
import { misService } from '../services/misService';
import { MisLayoutContextType } from '../components/layout/MisLayout';

export const ExportCenterPage: React.FC = () => {
  const outletContext = useOutletContext<MisLayoutContextType | undefined>();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const handleDownload = async (reportId: string, fmt: 'xlsx' | 'csv') => {
    const key = `${reportId}_${fmt}`;
    setDownloadingKey(key);
    try {
      await misService.downloadReport(reportId, fmt, startDate, endDate);
    } catch (e) {
      console.error('[ExportCenterPage] Download error:', e);
    } finally {
      setTimeout(() => setDownloadingKey(null), 1200);
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    DEFAULT_REPORT_CATALOG.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, []);

  const filteredReports = useMemo(() => {
    return DEFAULT_REPORT_CATALOG.filter((report) => {
      if (selectedCategory !== 'ALL' && report.category !== selectedCategory) {
        return false;
      }
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        return (
          report.id.toLowerCase().includes(query) ||
          report.name.toLowerCase().includes(query) ||
          report.desc.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [selectedCategory, searchTerm]);

  // Pre-packaged Institutional Bundles
  const bundles = [
    {
      title: 'Auditor & Regulatory Core Package',
      desc: 'Complete portfolio underwriting, disbursals, loan agreements, and customer references.',
      reports: ['LOAN_DISBURSED', 'TOTAL_SANCTION', 'CIBIL_REPORT', 'REFERENCE_DATA'],
      icon: <Landmark size={22} color="#0D9488" />,
      badge: 'AUDIT & COMPLIANCE',
    },
    {
      title: 'Collections & Recovery Full Suite',
      desc: 'All collection ledgers, automated eNACH debits, bounced payments, and legal Sec 138 filings.',
      reports: ['COLLECTION_REPORT', 'ENACH_DEBIT_DATA', 'REJECTED_PAYMENT', 'LEGAL_NOTICE_DATA'],
      icon: <Scale size={22} color="#2563EB" />,
      badge: 'COLLECTIONS',
    },
    {
      title: 'Tally ERP & Financial Ledger Sync',
      desc: 'Accrued interest, recovery vouchers, discount penalties, and loan disbursement ledgers.',
      reports: ['TALLY_REPORT', 'TALLY_CSV_ACCRUED_INTEREST', 'TALLY_XML_RECOVERY_VOUCHERS_CREATION', 'LOAN_CLOSE'],
      icon: <FileText size={22} color="#059669" />,
      badge: 'FINANCE & ERP',
    },
    {
      title: 'Credit Bureau & Pan-India Underwriting',
      desc: 'Bureau scoring distribution, state-wise portfolio metrics, and customer verification data.',
      reports: ['CIBIL_REPORT', 'PAN_INDIA_SUMMARY', 'CREDIT_HEAD_MIS', 'DISBURSAL_ANALYSIS'],
      icon: <ShieldCheck size={22} color="#7C3AED" />,
      badge: 'RISK ANALYTICS',
    },
  ];

  return (
    <div>
      <MisNavbar
        title="Institutional Batch Export Center"
        subtitle="Zero-Fallback Server Downloads · Certified Excel (.xlsx) & CSV Data Streams"
        onToggleSidebar={outletContext?.toggleSidebar}
        sidebarCollapsed={outletContext?.collapsed}
      />

      <div style={{ padding: '24px 32px' }}>
        {/* Export Configuration Card */}
        <div
          className="mis-card"
          style={{
            marginBottom: 28,
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.01em' }}>
                Export Parameters &amp; Filtering Window
              </h2>
              <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 2 }}>
                Dates and formats selected here apply automatically to all single and batch downloads
              </p>
            </div>

            {/* Format Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#F1F5F9', padding: 4, borderRadius: 10 }}>
              <button
                onClick={() => setFormat('xlsx')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 14px',
                  borderRadius: 7,
                  border: 'none',
                  fontSize: '0.78125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: format === 'xlsx' ? '#0D9488' : 'transparent',
                  color: format === 'xlsx' ? '#FFFFFF' : '#475569',
                  boxShadow: format === 'xlsx' ? '0 1px 3px rgba(13, 148, 136, 0.3)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <FileSpreadsheet size={14} />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                onClick={() => setFormat('csv')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 14px',
                  borderRadius: 7,
                  border: 'none',
                  fontSize: '0.78125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: format === 'csv' ? '#0D9488' : 'transparent',
                  color: format === 'csv' ? '#FFFFFF' : '#475569',
                  boxShadow: format === 'csv' ? '0 1px 3px rgba(13, 148, 136, 0.3)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <FileText size={14} />
                <span>CSV (UTF-8)</span>
              </button>
            </div>
          </div>

          {/* Date Picker */}
          <div>
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
              }}
            />
          </div>
        </div>

        {/* Pre-Packaged Bundles Section */}
        <div style={{ marginBottom: 32 }}>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>
              Institutional Bundle Exports
            </h2>
            <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 2 }}>
              Recommended multi-report groupings for statutory audits, bank reviews, and monthly closures
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            {bundles.map((bundle, idx) => (
              <div
                key={idx}
                className="mis-card-elevated"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: 20,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {bundle.icon}
                    </div>
                    <span className="badge badge-teal" style={{ fontSize: '0.65625rem' }}>
                      {bundle.badge}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A', marginBottom: 6 }}>
                    {bundle.title}
                  </h3>
                  <p style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.45, marginBottom: 14 }}>
                    {bundle.desc}
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 16 }}>
                    {bundle.reports.map((rId) => {
                      const rep = DEFAULT_REPORT_CATALOG.find((r) => r.id === rId);
                      return (
                        <div
                          key={rId}
                          style={{
                            fontSize: '0.71875rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#F8FAFC',
                            padding: '5px 10px',
                            borderRadius: 7,
                            border: '1px solid #F1F5F9',
                          }}
                        >
                          <span style={{ fontWeight: 600, color: '#334155' }}>
                            {rep ? rep.name : rId}
                          </span>
                          <a
                            href={misService.getExportUrl(rId, format, startDate, endDate)}
                            onClick={(e) => {
                              e.preventDefault();
                              handleDownload(rId, format);
                            }}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: '#0D9488', fontWeight: 700, fontSize: '0.71875rem' }}
                          >
                            {downloadingKey === `${rId}_${format}` ? 'Downloading...' : 'Download ↗'}
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div style={{ paddingTop: 12, borderTop: '1px solid #F1F5F9' }}>
                  <button
                    onClick={() => {
                      bundle.reports.forEach((rId, i) => {
                        setTimeout(() => {
                          misService.downloadReport(rId, format, startDate, endDate);
                        }, i * 450);
                      });
                    }}
                    className="btn btn-primary"
                    style={{ width: '100%', fontSize: '0.78125rem', padding: '8px 12px' }}
                  >
                    <Zap size={14} />
                    <span>Download All in Bundle ({format.toUpperCase()})</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* All Reports Directory for Itemized Export */}
        <div className="mis-card" style={{ padding: 22 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 16,
            }}
          >
            <div>
              <h3 style={{ fontSize: '0.96875rem', fontWeight: 800, color: '#0F172A' }}>
                All 105 Reports Download Master
              </h3>
              <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 2 }}>
                Click any report to trigger direct backend generation with active date filters
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  color="#94A3B8"
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                />
                <input
                  type="text"
                  placeholder="Filter by report name or ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    padding: '6px 12px 6px 30px',
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.78125rem',
                    width: 240,
                    outline: 'none',
                    background: '#F8FAFC',
                  }}
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontSize: '0.78125rem',
                  background: '#FFFFFF',
                  outline: 'none',
                }}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'ALL' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="mis-table">
              <thead>
                <tr>
                  <th style={{ width: 44, textAlign: 'center' }}>#</th>
                  <th>Report Name</th>
                  <th>Category</th>
                  <th>Group</th>
                  <th style={{ textAlign: 'right' }}>Direct Download</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.map((report, idx) => (
                  <tr key={report.id}>
                    <td style={{ color: '#94A3B8', textAlign: 'center' }} className="mono">
                      {idx + 1}
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#0F172A' }}>
                        {report.icon} {report.name}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: '#94A3B8' }} className="mono">
                        {report.id}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-emerald">{report.category}</span>
                    </td>
                    <td>
                      <span className="badge badge-teal">
                        {report.group === 'GROUP_A' ? 'Group A' : 'Group B'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <a
                          href={misService.getExportUrl(report.id, 'xlsx', startDate, endDate)}
                          onClick={(e) => {
                            e.preventDefault();
                            handleDownload(report.id, 'xlsx');
                          }}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary"
                          style={{
                            fontSize: '0.71875rem',
                            padding: '4px 10px',
                            opacity: downloadingKey === `${report.id}_xlsx` ? 0.7 : 1,
                            pointerEvents: downloadingKey === `${report.id}_xlsx` ? 'none' : 'auto'
                          }}
                          title="Excel .xlsx"
                        >
                          <FileSpreadsheet size={13} color="#0D9488" />
                          <span>{downloadingKey === `${report.id}_xlsx` ? '...' : 'XLSX'}</span>
                        </a>
                        <a
                          href={misService.getExportUrl(report.id, 'csv', startDate, endDate)}
                          onClick={(e) => {
                            e.preventDefault();
                            handleDownload(report.id, 'csv');
                          }}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary"
                          style={{
                            fontSize: '0.71875rem',
                            padding: '4px 10px',
                            opacity: downloadingKey === `${report.id}_csv` ? 0.7 : 1,
                            pointerEvents: downloadingKey === `${report.id}_csv` ? 'none' : 'auto'
                          }}
                          title="CSV"
                        >
                          <FileText size={13} color="#2563EB" />
                          <span>{downloadingKey === `${report.id}_csv` ? '...' : 'CSV'}</span>
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExportCenterPage;
