import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate, useOutletContext } from 'react-router-dom';
import {
  FileSpreadsheet,
  FileText,
  ArrowRight,
  Filter,
  Layers,
  Database,
  ExternalLink,
} from 'lucide-react';
import { MisNavbar } from '../components/layout/MisNavbar';
import { DateRangePicker } from '../components/reports/DateRangePicker';
import { ReportGrid } from '../components/reports/ReportGrid';
import { misService, ReportDataResult } from '../services/misService';
import { DEFAULT_REPORT_CATALOG, ReportDef } from '../data/reportCatalog';
import { MisLayoutContextType } from '../components/layout/MisLayout';

export const MisViewerPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const outletContext = useOutletContext<MisLayoutContextType | undefined>();

  const currentReportId = searchParams.get('reportId') || 'COLLECTION_REPORT';
  const currentStartDate = searchParams.get('startDate') || '';
  const currentEndDate = searchParams.get('endDate') || '';

  const [startDate, setStartDate] = useState(currentStartDate);
  const [endDate, setEndDate] = useState(currentEndDate);
  const [data, setData] = useState<ReportDataResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<'xlsx' | 'csv' | null>(null);

  const handleDownload = async (fmt: 'xlsx' | 'csv') => {
    setDownloadingFormat(fmt);
    try {
      await misService.downloadReport(currentReportId, fmt, startDate, endDate);
    } catch (e) {
      console.error('[MisViewerPage] Download error:', e);
    } finally {
      setTimeout(() => setDownloadingFormat(null), 1200);
    }
  };

  // Find metadata for current report
  const currentReportDef: ReportDef = useMemo(() => {
    return (
      DEFAULT_REPORT_CATALOG.find((r) => r.id === currentReportId) || {
        id: currentReportId,
        name: currentReportId.replace(/_/g, ' '),
        group: 'GROUP_A',
        category: 'Custom Reports',
        icon: '📑',
        desc: 'Institutional regulatory and operational data stream.',
      }
    );
  }, [currentReportId]);

  const fetchReportData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await misService.previewReport({
        reportId: currentReportId,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        limit: 50000,
      });
      setData(res);
    } catch (err) {
      console.error('Failed to preview report:', err);
    } finally {
      setLoading(false);
    }
  }, [currentReportId, startDate, endDate]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  const handleReportChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newId = e.target.value;
    const params: Record<string, string> = { reportId: newId };
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    setSearchParams(params);
  };

  const handleDateChange = (start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
    const params: Record<string, string> = { reportId: currentReportId };
    if (start) params.startDate = start;
    if (end) params.endDate = end;
    setSearchParams(params);
  };

  return (
    <div>
      <MisNavbar
        title={`Report Viewer: ${currentReportDef.name}`}
        subtitle={`Live Data Stream · ${currentReportDef.category} (${currentReportDef.group === 'GROUP_A' ? 'Group A: Export Data' : 'Group B: Executive MIS'})`}
        onRefresh={fetchReportData}
        refreshing={loading}
        onToggleSidebar={outletContext?.toggleSidebar}
        sidebarCollapsed={outletContext?.collapsed}
      />

      <div style={{ padding: '24px 32px' }}>
        {/* Controls Bar: Report Selector & Date Range Filter */}
        <div
          className="mis-card"
          style={{
            marginBottom: 20,
            padding: '18px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {/* Top Row: Report Switcher & Quick Navigation */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 280 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: '#F0FDFA',
                  border: '1px solid #CCFBF1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.4rem',
                  flexShrink: 0,
                }}
              >
                {currentReportDef.icon}
              </div>
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    fontSize: '0.71875rem',
                    fontWeight: 800,
                    color: '#64748B',
                    display: 'block',
                    marginBottom: 4,
                    letterSpacing: '0.04em',
                  }}
                >
                  ACTIVE REPORT MODEL (106 CATALOG)
                </label>
                <select
                  value={currentReportId}
                  onChange={handleReportChange}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    color: '#0F172A',
                    background: '#FFFFFF',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  <optgroup label="⭐ FEATURED FLAGSHIP WORKFLOW">
                    {DEFAULT_REPORT_CATALOG.filter((r) => r.badge === 'FLAGSHIP PIPELINE').map((r) => (
                      <option key={r.id} value={r.id}>
                        ⚡ {r.name} ({r.id})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="GROUP A: EXPORT DATA REPORTS">
                    {DEFAULT_REPORT_CATALOG.filter((r) => r.group === 'GROUP_A' && r.badge !== 'FLAGSHIP PIPELINE').map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.icon} {r.name} ({r.id})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="GROUP B: EXECUTIVE MIS REPORTS">
                    {DEFAULT_REPORT_CATALOG.filter((r) => r.group === 'GROUP_B').map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.icon} {r.name} ({r.id})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* Direct Backend Download Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <a
                href={misService.getExportUrl(currentReportId, 'xlsx', startDate, endDate)}
                onClick={(e) => {
                  e.preventDefault();
                  handleDownload('xlsx');
                }}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{
                  fontSize: '0.78125rem',
                  padding: '8px 14px',
                  opacity: downloadingFormat === 'xlsx' ? 0.7 : 1,
                  pointerEvents: downloadingFormat === 'xlsx' ? 'none' : 'auto'
                }}
                title="Direct Server XLSX Stream"
              >
                <FileSpreadsheet size={14} color="#0D9488" />
                <span>{downloadingFormat === 'xlsx' ? 'Downloading...' : 'Server Excel'}</span>
              </a>
              <a
                href={misService.getExportUrl(currentReportId, 'csv', startDate, endDate)}
                onClick={(e) => {
                  e.preventDefault();
                  handleDownload('csv');
                }}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{
                  fontSize: '0.78125rem',
                  padding: '8px 14px',
                  opacity: downloadingFormat === 'csv' ? 0.7 : 1,
                  pointerEvents: downloadingFormat === 'csv' ? 'none' : 'auto'
                }}
                title="Direct Server CSV Stream"
              >
                <FileText size={14} color="#2563EB" />
                <span>{downloadingFormat === 'csv' ? 'Downloading...' : 'Server CSV'}</span>
              </a>
              <button
                onClick={() => navigate('/catalog')}
                className="btn btn-ghost"
                style={{ fontSize: '0.78125rem', padding: '8px 12px', color: '#0D9488', fontWeight: 700 }}
              >
                <span>105 Catalog</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {/* Bottom Row: Date Filter & Report Meta Badges */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              paddingTop: 12,
              borderTop: '1px solid #F1F5F9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                className={`badge ${currentReportDef.group === 'GROUP_A' ? 'badge-blue' : 'badge-teal'}`}
              >
                {currentReportDef.group === 'GROUP_A' ? 'Group A: Operational Export' : 'Group B: Executive MIS'}
              </span>
              <span className="badge badge-emerald">{currentReportDef.category}</span>
              <span className="badge badge-slate mono">{currentReportDef.id}</span>
            </div>

            {/* Date Range Picker */}
            <div>
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onChange={handleDateChange}
                onApply={fetchReportData}
              />
            </div>
          </div>
        </div>

        {/* Live Grid Table View */}
        <ReportGrid
          reportId={currentReportId}
          reportName={currentReportDef.name}
          headers={data?.headers || []}
          rows={data?.rows || []}
          loading={loading}
          onRefresh={fetchReportData}
          exportBaseFilename={`${currentReportId.toLowerCase()}_${startDate || 'all'}_${endDate || 'all'}`}
        />
      </div>
    </div>
  );
};

export default MisViewerPage;
