import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams, useOutletContext } from 'react-router-dom';
import {
  Search,
  X,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  ArrowRight,
  Database,
} from 'lucide-react';
import { MisNavbar } from '../components/layout/MisNavbar';
import { DEFAULT_REPORT_CATALOG } from '../data/reportCatalog';
import { misService } from '../services/misService';
import { MisLayoutContextType } from '../components/layout/MisLayout';

export const MisCatalogPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const outletContext = useOutletContext<MisLayoutContextType | undefined>();

  const initialSearch = searchParams.get('search') || '';
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [selectedGroup, setSelectedGroup] = useState<'ALL' | 'GROUP_A' | 'GROUP_B'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const handleDownload = async (reportId: string, fmt: 'xlsx' | 'csv') => {
    const key = `${reportId}_${fmt}`;
    setDownloadingKey(key);
    try {
      await misService.downloadReport(reportId, fmt);
    } catch (e) {
      console.error('[MisCatalogPage] Download error:', e);
    } finally {
      setTimeout(() => setDownloadingKey(null), 1200);
    }
  };

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) setSearchTerm(q);
  }, [searchParams]);

  // Extract unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    DEFAULT_REPORT_CATALOG.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, []);

  // Filtered reports
  const filteredReports = useMemo(() => {
    return DEFAULT_REPORT_CATALOG.filter((report) => {
      // Group filter
      if (selectedGroup !== 'ALL' && report.group !== selectedGroup) {
        return false;
      }
      // Category filter
      if (selectedCategory !== 'ALL' && report.category !== selectedCategory) {
        return false;
      }
      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchId = report.id.toLowerCase().includes(query);
        const matchName = report.name.toLowerCase().includes(query);
        const matchDesc = report.desc.toLowerCase().includes(query);
        const matchCat = report.category.toLowerCase().includes(query);
        if (!matchId && !matchName && !matchDesc && !matchCat) {
          return false;
        }
      }
      return true;
    });
  }, [selectedGroup, selectedCategory, searchTerm]);

  const groupACount = useMemo(
    () => DEFAULT_REPORT_CATALOG.filter((r) => r.group === 'GROUP_A').length,
    []
  );
  const groupBCount = useMemo(
    () => DEFAULT_REPORT_CATALOG.filter((r) => r.group === 'GROUP_B').length,
    []
  );

  return (
    <div>
      <MisNavbar
        title={`${DEFAULT_REPORT_CATALOG.length} Institutional MIS Report Catalog`}
        subtitle="Comprehensive Directory of Regulatory, Portfolio, Disbursal, and Accounting Reports"
        onToggleSidebar={outletContext?.toggleSidebar}
        sidebarCollapsed={outletContext?.collapsed}
      />

      <div style={{ padding: '24px 32px' }}>
        {/* Filter Controls Toolbar */}
        <div
          className="mis-card"
          style={{
            marginBottom: 24,
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {/* Top Row: Group Tabs & Search Bar */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
            }}
          >
            {/* Group Tabs */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                onClick={() => setSelectedGroup('ALL')}
                className={`btn ${selectedGroup === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.78125rem', padding: '7px 14px' }}
              >
                All Reports ({DEFAULT_REPORT_CATALOG.length})
              </button>

              <button
                onClick={() => setSelectedGroup('GROUP_A')}
                className={`btn ${selectedGroup === 'GROUP_A' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.78125rem', padding: '7px 14px' }}
              >
                <Database size={14} />
                <span>Group A: Export Data ({groupACount})</span>
              </button>

              <button
                onClick={() => setSelectedGroup('GROUP_B')}
                className={`btn ${selectedGroup === 'GROUP_B' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.78125rem', padding: '7px 14px' }}
              >
                <Layers size={14} />
                <span>Group B: Executive MIS ({groupBCount})</span>
              </button>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
              <Search
                size={15}
                color="#94A3B8"
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                placeholder="Search by name, ID, or description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 34px 8px 36px',
                  borderRadius: 10,
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8125rem',
                  outline: 'none',
                  background: '#F8FAFC',
                }}
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94A3B8',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Bottom Row: Category Filter Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748B', marginRight: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
              <Filter size={12} color="#0D9488" />
              <span>Category:</span>
            </span>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  border: selectedCategory === cat ? '1px solid #0D9488' : '1px solid #E2E8F0',
                  background: selectedCategory === cat ? '#F0FDFA' : '#FFFFFF',
                  color: selectedCategory === cat ? '#0D9488' : '#64748B',
                  borderRadius: 20,
                  padding: '4px 12px',
                  fontSize: '0.71875rem',
                  fontWeight: selectedCategory === cat ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Results Counter */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ fontSize: '0.8125rem', color: '#64748B' }}>
            Showing <strong style={{ color: '#0F172A' }}>{filteredReports.length}</strong> reports
            {selectedGroup !== 'ALL' && ` in ${selectedGroup === 'GROUP_A' ? 'Group A' : 'Group B'}`}
            {selectedCategory !== 'ALL' && ` under category "${selectedCategory}"`}
            {searchTerm && ` matching "${searchTerm}"`}
          </div>
          {(searchTerm || selectedGroup !== 'ALL' || selectedCategory !== 'ALL') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedGroup('ALL');
                setSelectedCategory('ALL');
              }}
              className="btn btn-ghost"
              style={{ fontSize: '0.75rem', color: '#DC2626' }}
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* Reports Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: 16,
          }}
        >
          {filteredReports.map((report) => (
            <div
              key={report.id}
              className="mis-card-elevated"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: 20,
              }}
            >
              <div>
                {/* Header: Icon, Category & Group */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
                        fontSize: '1.25rem',
                      }}
                    >
                      {report.icon}
                    </div>
                    <div>
                      <div style={{ fontSize: '0.90625rem', fontWeight: 800, color: '#0F172A', lineHeight: 1.3 }}>
                        {report.name}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: '#94A3B8', marginTop: 1 }} className="mono">
                        {report.id}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Badges */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                  {report.badge && (
                    <span
                      style={{
                        fontSize: '0.65625rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 9999,
                        background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
                        color: '#FFFFFF',
                        boxShadow: '0 2px 6px rgba(245, 158, 11, 0.3)',
                      }}
                    >
                      ⭐ {report.badge}
                    </span>
                  )}
                  <span
                    className={`badge ${report.group === 'GROUP_A' ? 'badge-blue' : 'badge-teal'}`}
                    style={{ fontSize: '0.65625rem' }}
                  >
                    {report.group === 'GROUP_A' ? 'Group A: Export' : 'Group B: MIS'}
                  </span>
                  <span className="badge badge-emerald" style={{ fontSize: '0.65625rem' }}>
                    {report.category}
                  </span>
                </div>

                {/* Description */}
                <p style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.45 }}>
                  {report.desc}
                </p>
              </div>

              {/* Action Buttons Footer */}
              <div
                style={{
                  marginTop: 16,
                  paddingTop: 12,
                  borderTop: '1px solid #F1F5F9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <button
                  onClick={() => navigate(`/viewer?reportId=${report.id}`)}
                  className="btn btn-primary"
                  style={{ flex: 1, fontSize: '0.75rem', padding: '7px 10px' }}
                >
                  <Eye size={13} />
                  <span>Preview Data</span>
                </button>

                <a
                  href={misService.getExportUrl(report.id, 'xlsx')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleDownload(report.id, 'xlsx');
                  }}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary"
                  style={{
                    fontSize: '0.75rem',
                    padding: '7px 11px',
                    opacity: downloadingKey === `${report.id}_xlsx` ? 0.7 : 1,
                    pointerEvents: downloadingKey === `${report.id}_xlsx` ? 'none' : 'auto'
                  }}
                  title="Direct Download Excel"
                >
                  <FileSpreadsheet size={13} color="#0D9488" />
                  <span>{downloadingKey === `${report.id}_xlsx` ? '...' : 'XLSX'}</span>
                </a>

                <a
                  href={misService.getExportUrl(report.id, 'csv')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleDownload(report.id, 'csv');
                  }}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary"
                  style={{
                    fontSize: '0.75rem',
                    padding: '7px 11px',
                    opacity: downloadingKey === `${report.id}_csv` ? 0.7 : 1,
                    pointerEvents: downloadingKey === `${report.id}_csv` ? 'none' : 'auto'
                  }}
                  title="Direct Download CSV"
                >
                  <FileText size={13} color="#2563EB" />
                  <span>{downloadingKey === `${report.id}_csv` ? '...' : 'CSV'}</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MisCatalogPage;
