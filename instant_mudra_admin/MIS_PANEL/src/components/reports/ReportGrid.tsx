import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  X,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Info,
  HelpCircle,
  Zap,
} from 'lucide-react';
import { fmt } from '../../utils/formatters';

const COLUMN_EXPLANATIONS: Record<string, string> = {
  'work completion %': 'Lead Lifecycle: 10% (Fresh) → 25% (Telecaller) → 40% (KYC/Bureau) → 55% (CAM Credit) → 70% (Sanction) → 80% (Agreement/eNACH) → 90% (Accounts Queue) → 100% (Disbursed)',
  'branch disbursed %': 'Branch Final Conversion Rate = (Disbursed Leads ÷ Total Branch Leads) × 100. Payout hone par badhta hai.',
  'branch sanction %': 'Branch Credit Sanction Rate = (Sanctioned Leads ÷ Total Branch Leads) × 100. Limit approve hone par badhta hai.',
  'branch in-process %': 'Branch Pipeline Rate = (Leads Under Review ÷ Total Branch Leads) × 100. Abhi pipeline me chal rahi leads.',
  'branch rejection %': 'Branch Rejection Rate = (Rejected Leads ÷ Total Branch Leads) × 100. Disqualified leads.',
  'branch total leads': 'Branch ko allocate hui total applications ki sankhya.',
  'assigned desk / current location': 'Lead sequence me abhi kis operational desk ya officer ke paas held hai.',
  'work done so far': 'Abhi tak lead par step-by-step kya-kya action complete hua hai.',
  'requested amount (₹)': 'Customer dwara mangi gayi loan rashi.',
  'sanctioned amount (₹)': 'Credit team dwara approve ki gayi loan rashi.',
  'disbursed amount (₹)': 'Bank se customer ke account me credit hui actual net rashi.',
};

interface ReportGridProps {
  reportId?: string;
  reportName?: string;
  headers: string[];
  rows: (string | number)[][];
  loading?: boolean;
  onRefresh?: () => void;
  exportBaseFilename?: string;
}

export const ReportGrid: React.FC<ReportGridProps> = ({
  reportId = 'MIS_REPORT',
  reportName = 'MIS Enterprise Data Grid',
  headers,
  rows,
  loading = false,
  onRefresh,
  exportBaseFilename,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(true);

  // Filter rows based on search term
  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const term = searchTerm.toLowerCase();
    return rows.filter((row) =>
      row.some((cell) => cell !== null && cell !== undefined && String(cell).toLowerCase().includes(term))
    );
  }, [rows, searchTerm]);

  // Sort rows
  const sortedRows = useMemo(() => {
    if (sortCol === null) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const valA = a[sortCol];
      const valB = b[sortCol];

      const numA = typeof valA === 'number' ? valA : Number(valA);
      const numB = typeof valB === 'number' ? valB : Number(valB);

      if (!isNaN(numA) && !isNaN(numB) && typeof valA !== 'boolean' && typeof valB !== 'boolean') {
        return sortAsc ? numA - numB : numB - numA;
      }

      const strA = (valA ?? '').toString().toLowerCase();
      const strB = (valB ?? '').toString().toLowerCase();
      return sortAsc ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });
  }, [filteredRows, sortCol, sortAsc]);

  // Pagination calculation
  const totalRecords = sortedRows.length;
  const effectivePageSize = pageSize === -1 ? totalRecords : pageSize;
  const totalPages = effectivePageSize > 0 ? Math.ceil(totalRecords / effectivePageSize) : 1;
  const safePage = Math.min(Math.max(1, currentPage), totalPages || 1);

  const paginatedRows = useMemo(() => {
    if (pageSize === -1) return sortedRows;
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, safePage, pageSize]);

  // Column summaries for numeric columns
  const columnSums = useMemo(() => {
    if (rows.length === 0 || headers.length === 0) return {};
    const sums: Record<number, number> = {};
    headers.forEach((h, colIdx) => {
      const headerLower = h.toLowerCase();
      const isMonetaryOrQty =
        headerLower.includes('amount') ||
        headerLower.includes('principal') ||
        headerLower.includes('disburs') ||
        headerLower.includes('collect') ||
        headerLower.includes('fee') ||
        headerLower.includes('interest') ||
        headerLower.includes('penalty') ||
        headerLower.includes('balance') ||
        headerLower.includes('net') ||
        headerLower.includes('count');

      if (isMonetaryOrQty) {
        let sum = 0;
        let count = 0;
        rows.forEach((r) => {
          const val = r[colIdx];
          const num = typeof val === 'number' ? val : Number(String(val).replace(/[^0-9.-]+/g, ''));
          if (!isNaN(num) && val !== '' && val !== null && val !== undefined) {
            sum += num;
            count++;
          }
        });
        if (count > 0) {
          sums[colIdx] = sum;
        }
      }
    });
    return sums;
  }, [rows, headers]);

  // Handle Sort Toggle
  const handleSort = (colIdx: number) => {
    if (sortCol === colIdx) {
      if (sortAsc) {
        setSortAsc(false);
      } else {
        setSortCol(null);
        setSortAsc(true);
      }
    } else {
      setSortCol(colIdx);
      setSortAsc(true);
    }
  };

  // Export to Excel (.xlsx)
  const handleExportXLSX = () => {
    if (rows.length === 0) return;
    setIsExporting(true);

    try {
      const exportData = [headers, ...rows];
      const ws = XLSX.utils.aoa_to_sheet(exportData);

      // Auto-size columns
      const colWidths = headers.map((h, i) => {
        let maxLen = h.length;
        rows.slice(0, 100).forEach((r) => {
          const len = String(r[i] ?? '').length;
          if (len > maxLen) maxLen = len;
        });
        return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
      });
      ws['!cols'] = colWidths;

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Report Data');

      const filename = `${exportBaseFilename || reportId || 'mis_export'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (err) {
      console.error('XLSX Export Error:', err);
      alert('Failed to generate Excel file.');
    } finally {
      setIsExporting(false);
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (rows.length === 0) return;
    try {
      const escape = (val: any) => {
        const s = String(val ?? '');
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };

      const csvLines = [
        headers.map(escape).join(','),
        ...rows.map((row) => row.map(escape).join(',')),
      ];

      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${exportBaseFilename || reportId || 'mis_export'}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('CSV Export Error:', err);
    }
  };

  // Render Status Badge
  const renderBadge = (val: string) => {
    const v = val.toLowerCase();
    if (v.includes('approv') || v.includes('disburs') || v.includes('success') || v.includes('active') || v.includes('cleared')) {
      return <span className="status-badge status-approved">{val}</span>;
    }
    if (v.includes('pend') || v.includes('wait') || v.includes('in-process') || v.includes('review') || v.includes('hold')) {
      return <span className="status-badge status-pending">{val}</span>;
    }
    if (v.includes('reject') || v.includes('failed') || v.includes('bounced') || v.includes('overdue') || v.includes('default')) {
      return <span className="status-badge status-rejected">{val}</span>;
    }
    if (v.includes('close') || v.includes('settled') || v.includes('waived')) {
      return <span className="status-badge status-closed">{val}</span>;
    }
    return val;
  };

  return (
    <div
      style={{
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: 14,
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
      }}
    >
      {/* Table Toolbar Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '16px 20px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
              color: '#0D9488',
            }}
          >
            <Database size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.01em' }}>
                {reportName}
              </h3>
              <span className="badge badge-teal" style={{ fontSize: '0.6875rem' }}>
                {totalRecords.toLocaleString()} rows
              </span>
            </div>
            <p style={{ fontSize: '0.71875rem', color: '#64748B', marginTop: 2 }}>
              Synchronized data model with instant search, sorting &amp; high-precision export
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', width: 220 }}>
            <Search
              size={14}
              color="#94A3B8"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              placeholder="Search all columns..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                width: '100%',
                paddingLeft: 30,
                paddingRight: 28,
                paddingTop: 6,
                paddingBottom: 6,
                fontSize: '0.75rem',
                borderRadius: 8,
                border: '1px solid #CBD5E1',
                background: '#F8FAFC',
                color: '#0F172A',
                outline: 'none',
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: 2,
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Export Buttons */}
          <button
            type="button"
            onClick={handleExportXLSX}
            disabled={isExporting || rows.length === 0}
            className="btn btn-primary"
            style={{ fontSize: '0.75rem', padding: '6px 13px' }}
            title="Download full dataset in Excel (.xlsx)"
          >
            <FileSpreadsheet size={14} />
            <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={rows.length === 0}
            className="btn btn-secondary"
            style={{ fontSize: '0.75rem', padding: '6px 12px' }}
            title="Download CSV format"
          >
            <FileText size={14} />
            <span>CSV</span>
          </button>

          {reportId === 'LEAD_PROGRESSION_BRANCH_FUNNEL' && (
            <button
              type="button"
              onClick={() => setShowGuide(!showGuide)}
              className="btn btn-secondary"
              style={{
                fontSize: '0.75rem',
                padding: '6px 12px',
                background: showGuide ? '#F0FDFA' : '#FFFFFF',
                color: '#0F766E',
                borderColor: '#99F6E4',
                fontWeight: 700,
              }}
              title="Toggle Funnel Metrics Guide"
            >
              <Info size={14} color="#0D9488" />
              <span>{showGuide ? 'Hide Guide' : 'Metrics Guide (Samjhein)'}</span>
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="btn btn-secondary"
              style={{ padding: '6px 10px', fontSize: '0.75rem' }}
              title="Refresh Report Data"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} color="#475569" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Guide Banner for Flagship Funnel Report */}
      {reportId === 'LEAD_PROGRESSION_BRANCH_FUNNEL' && showGuide && (
        <div
          style={{
            background: 'linear-gradient(135deg, #042F2E 0%, #0F172A 100%)',
            color: '#FFFFFF',
            padding: '18px 24px',
            borderBottom: '1px solid #134E4A',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: 'rgba(94, 234, 212, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#5EEAD4',
                }}
              >
                <Zap size={18} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.875rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.01em' }}>
                  A-Z Lead Progression &amp; Branch Funnel Metrics Guide (Inn Sabka Matlab)
                </h4>
                <p style={{ margin: 0, fontSize: '0.71875rem', color: '#99F6E4', marginTop: 2 }}>
                  Har metric ka exact operational matlab aur calculation formula neeche detail me samjhaya gaya hai
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              style={{
                background: 'rgba(255, 255, 255, 0.1)',
                border: 'none',
                color: '#CBD5E1',
                padding: '4px 10px',
                borderRadius: 6,
                fontSize: '0.72rem',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              ✕ Hide Guide
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            {/* Column 1: Work Completion % Ladder */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 10,
                padding: '12px 16px',
              }}
            >
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#5EEAD4', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                📌 Work Completion % (Lead par kitna kaam hua)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.72rem', color: '#E2E8F0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#94A3B8' }}>10% Fresh Lead:</span>
                  <span>Form submit hua, abhi sourcing queue me hai</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#FBBF24', fontWeight: 700 }}>25% Telecaller:</span>
                  <span>Screening &amp; customer calling in-progress</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#60A5FA', fontWeight: 700 }}>40% Verification:</span>
                  <span>KYC done, CIBIL/CRIF pull ho gaya</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#38BDF8', fontWeight: 700 }}>55% Credit CAM:</span>
                  <span>Credit manager salary &amp; eligibility check kar raha hai</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#818CF8', fontWeight: 700 }}>70% Sanction:</span>
                  <span>Sanction letter issue &amp; loan approved</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#A78BFA', fontWeight: 700 }}>80% Agreement:</span>
                  <span>Customer ne agreement accept kiya &amp; eNACH mandate lagaya</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                  <span style={{ color: '#2DD4BF', fontWeight: 700 }}>90% Accounts:</span>
                  <span>Bank payout batch queue me laga hai</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 2 }}>
                  <span style={{ color: '#4ADE80', fontWeight: 800 }}>100% Disbursed:</span>
                  <span style={{ color: '#4ADE80', fontWeight: 800 }}>Paisa customer ke account me credit ho gaya</span>
                </div>
              </div>
            </div>

            {/* Column 2: Branch Level Metrics */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 10,
                padding: '12px 16px',
              }}
            >
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#5EEAD4', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                🏢 Branch Level Metrics (Branch Funnel Conversion)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.72rem', color: '#E2E8F0' }}>
                <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>
                  <span style={{ color: '#FFFFFF', fontWeight: 700 }}>Branch Total Leads:</span>
                  <span style={{ color: '#CBD5E1', marginLeft: 6 }}>Branch ko assign hui kul applications ki sankhya (Jaise screenshot me 65).</span>
                </div>
                <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>
                  <span style={{ color: '#C084FC', fontWeight: 700 }}>Branch In-Process % (98.5%):</span>
                  <span style={{ color: '#CBD5E1', marginLeft: 6 }}>
                    Active pipeline rate = (Review chal rahi leads ÷ Total Leads) × 100. Abhi 64/65 leads processing me hain.
                  </span>
                </div>
                <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>
                  <span style={{ color: '#4ADE80', fontWeight: 700 }}>Branch Disbursed % (0.0%):</span>
                  <span style={{ color: '#CBD5E1', marginLeft: 6 }}>
                    Actual payout conversion = (Disbursed Leads ÷ Total Leads) × 100. Payout hone par ye badhega.
                  </span>
                </div>
                <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 4 }}>
                  <span style={{ color: '#60A5FA', fontWeight: 700 }}>Branch Sanction % (0.0%):</span>
                  <span style={{ color: '#CBD5E1', marginLeft: 6 }}>
                    Credit approval rate = (Approved Leads ÷ Total Leads) × 100.
                  </span>
                </div>
                <div style={{ paddingTop: 2 }}>
                  <span style={{ color: '#F87171', fontWeight: 700 }}>Branch Rejection % (1.5%):</span>
                  <span style={{ color: '#CBD5E1', marginLeft: 6 }}>
                    Rejection rate = (Reject hui leads ÷ Total Leads) × 100. Screenshot me 1 lead reject hui (1/65 = 1.5%).
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Table View */}
      <div style={{ overflowX: 'auto', maxHeight: 580, position: 'relative' }}>
        {loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(255, 255, 255, 0.85)',
              backdropFilter: 'blur(3px)',
              zIndex: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  border: '3px solid #0D9488',
                  borderTopColor: 'transparent',
                  borderRadius: '50%',
                }}
                className="animate-spin"
              />
              <p style={{ fontSize: '0.78125rem', color: '#0F766E', fontWeight: 700 }}>
                Loading report records from database...
              </p>
            </div>
          </div>
        )}

        <table className="mis-table" style={{ width: '100%', minWidth: 640 }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 10, background: '#F8FAFC' }}>
            <tr>
              <th style={{ width: 48, textAlign: 'center' }}>#</th>
              {headers.map((header, idx) => {
                const headerLower = (header || '').toLowerCase().trim();
                const explanation =
                  COLUMN_EXPLANATIONS[headerLower] ||
                  Object.entries(COLUMN_EXPLANATIONS).find(([k]) => headerLower.includes(k))?.[1];

                return (
                  <th
                    key={idx}
                    onClick={() => handleSort(idx)}
                    title={explanation || `Click to sort by ${header}`}
                    style={{
                      cursor: 'pointer',
                      userSelect: 'none',
                      transition: 'background-color 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F1F5F9')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#F8FAFC')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{header}</span>
                      {explanation && (
                        <span title={explanation} style={{ color: '#0D9488', opacity: 0.85, cursor: 'help' }}>
                          <HelpCircle size={12} />
                        </span>
                      )}
                      <span style={{ color: sortCol === idx ? '#0D9488' : '#94A3B8' }}>
                        {sortCol === idx ? (
                          sortAsc ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                        ) : (
                          <ArrowUpDown size={11} />
                        )}
                      </span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={headers.length + 1} style={{ padding: '60px 20px', textAlign: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 12,
                        background: '#F1F5F9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#94A3B8',
                      }}
                    >
                      <Database size={24} />
                    </div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#334155' }}>
                      No records found
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#64748B', maxWidth: 360 }}>
                      {searchTerm
                        ? `No records matching "${searchTerm}". Try resetting the search.`
                        : 'No records available in this report for the selected parameters.'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedRows.map((row, rIdx) => {
                const globalIdx = (safePage - 1) * (pageSize === -1 ? 0 : pageSize) + rIdx + 1;
                return (
                  <tr key={rIdx}>
                    <td
                      style={{
                        textAlign: 'center',
                        color: '#94A3B8',
                        fontSize: '0.75rem',
                      }}
                      className="mono"
                    >
                      {globalIdx}
                    </td>
                    {row.map((cell, cIdx) => {
                      const cellStr = cell !== null && cell !== undefined ? String(cell) : '—';
                      const colHeader = (headers[cIdx] || '').toLowerCase();
                      const isAmount =
                        colHeader.includes('amount') ||
                        colHeader.includes('principal') ||
                        colHeader.includes('fee') ||
                        colHeader.includes('collected') ||
                        colHeader.includes('disburs') ||
                        colHeader.includes('applied');

                      const isStatus = colHeader.includes('status');
                      const isWorkCompletion = colHeader.includes('completion %');
                      const isDisbursedPct = colHeader.includes('disbursed %');
                      const isSanctionPct = colHeader.includes('sanction %');
                      const isRejectionPct = colHeader.includes('rejection %');
                      const isProcessPct = colHeader.includes('in-process %');
                      const isLocationDesk = colHeader.includes('location') || colHeader.includes('assigned desk');
                      const isWorkDone = colHeader.includes('work done');

                      let renderedContent: React.ReactNode = cellStr;

                      if (isWorkCompletion) {
                        if (cellStr.toLowerCase().includes('reject')) {
                          renderedContent = (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '4px 10px',
                                borderRadius: 9999,
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                background: '#FEE2E2',
                                color: '#991B1B',
                                border: '1px solid #FCA5A5',
                              }}
                            >
                              ✕ Rejected
                            </span>
                          );
                        } else {
                          const pct = parseFloat(cellStr) || 0;
                          renderedContent = (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120 }}>
                              <div
                                style={{
                                  flex: 1,
                                  height: 7,
                                  borderRadius: 4,
                                  background: '#E2E8F0',
                                  overflow: 'hidden',
                                  minWidth: 50,
                                }}
                              >
                                <div
                                  style={{
                                    width: `${Math.min(pct, 100)}%`,
                                    height: '100%',
                                    borderRadius: 4,
                                    background:
                                      pct === 100
                                        ? 'linear-gradient(90deg, #10B981, #059669)'
                                        : pct >= 80
                                        ? 'linear-gradient(90deg, #0D9488, #0F766E)'
                                        : pct >= 50
                                        ? 'linear-gradient(90deg, #3B82F6, #2563EB)'
                                        : pct >= 25
                                        ? 'linear-gradient(90deg, #F59E0B, #D97706)'
                                        : '#94A3B8',
                                    transition: 'width 0.3s ease',
                                  }}
                                />
                              </div>
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 800,
                                  color:
                                    pct === 100
                                      ? '#059669'
                                      : pct >= 80
                                      ? '#0D9488'
                                      : pct >= 50
                                      ? '#2563EB'
                                      : pct >= 25
                                      ? '#D97706'
                                      : '#64748B',
                                }}
                                className="mono"
                              >
                                {cellStr}
                              </span>
                            </div>
                          );
                        }
                      } else if (isDisbursedPct) {
                        renderedContent = (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              background: '#ECFDF5',
                              color: '#047857',
                              border: '1px solid #A7F3D0',
                            }}
                            className="mono"
                          >
                            {cellStr}
                          </span>
                        );
                      } else if (isSanctionPct) {
                        renderedContent = (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              background: '#EFF6FF',
                              color: '#1D4ED8',
                              border: '1px solid #BFDBFE',
                            }}
                            className="mono"
                          >
                            {cellStr}
                          </span>
                        );
                      } else if (isProcessPct) {
                        renderedContent = (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              background: '#F5F3FF',
                              color: '#6D28D9',
                              border: '1px solid #DDD6FE',
                            }}
                            className="mono"
                          >
                            {cellStr}
                          </span>
                        );
                      } else if (isRejectionPct) {
                        renderedContent = (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              background: '#FFF1F2',
                              color: '#BE123C',
                              border: '1px solid #FECDD3',
                            }}
                            className="mono"
                          >
                            {cellStr}
                          </span>
                        );
                      } else if (isLocationDesk) {
                        const isDisb = cellStr.includes('Disbursed');
                        const isCred = cellStr.includes('Credit') || cellStr.includes('CAM');
                        const isTele = cellStr.includes('Telecaller');
                        const isAcc = cellStr.includes('Accounts');
                        const isRej = cellStr.includes('Reject');
                        renderedContent = (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 9px',
                              borderRadius: 6,
                              fontSize: '0.73rem',
                              fontWeight: 700,
                              background: isDisb
                                ? '#ECFDF5'
                                : isCred
                                ? '#EFF6FF'
                                : isTele
                                ? '#FFFBEB'
                                : isAcc
                                ? '#F0FDFA'
                                : isRej
                                ? '#FEF2F2'
                                : '#F1F5F9',
                              color: isDisb
                                ? '#047857'
                                : isCred
                                ? '#1D4ED8'
                                : isTele
                                ? '#B45309'
                                : isAcc
                                ? '#0F766E'
                                : isRej
                                ? '#B91C1C'
                                : '#475569',
                              border: `1px solid ${
                                isDisb
                                  ? '#A7F3D0'
                                  : isCred
                                  ? '#BFDBFE'
                                  : isTele
                                  ? '#FDE68A'
                                  : isAcc
                                  ? '#CCFBF1'
                                  : isRej
                                  ? '#FECACA'
                                  : '#E2E8F0'
                              }`,
                            }}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: isDisb
                                  ? '#10B981'
                                  : isCred
                                  ? '#3B82F6'
                                  : isTele
                                  ? '#F59E0B'
                                  : isAcc
                                  ? '#14B8A6'
                                  : isRej
                                  ? '#EF4444'
                                  : '#94A3B8',
                              }}
                            />
                            {cellStr}
                          </span>
                        );
                      } else if (isWorkDone) {
                        renderedContent = (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              color: '#334155',
                              background: '#F8FAFC',
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: '1px solid #E2E8F0',
                              display: 'inline-block',
                              maxWidth: 360,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={cellStr}
                          >
                            {cellStr}
                          </span>
                        );
                      } else if (isStatus) {
                        renderedContent = renderBadge(cellStr);
                      }

                      return (
                        <td
                          key={cIdx}
                          style={{
                            whiteSpace: 'nowrap',
                            textAlign: isAmount ? 'right' : 'left',
                            color: isAmount ? '#0F766E' : '#1E293B',
                            fontWeight: isAmount ? 700 : 500,
                          }}
                          className={isAmount ? 'mono' : undefined}
                        >
                          {renderedContent}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>

          {/* Footer Totals Row */}
          {Object.keys(columnSums).length > 0 && paginatedRows.length > 0 && (
            <tfoot style={{ position: 'sticky', bottom: 0, zIndex: 10 }}>
              <tr>
                <td style={{ textAlign: 'center', color: '#0D9488', fontWeight: 800 }}>
                  TOTAL
                </td>
                {headers.map((_, cIdx) => {
                  const sum = columnSums[cIdx];
                  if (sum !== undefined) {
                    return (
                      <td key={cIdx} style={{ textAlign: 'right', color: '#0D9488', fontWeight: 800 }} className="mono">
                        {fmt.curr(sum)}
                      </td>
                    );
                  }
                  return <td key={cIdx}></td>;
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Pagination Footer */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 20px',
          background: '#F8FAFC',
          borderTop: '1px solid #E2E8F0',
          fontSize: '0.75rem',
          color: '#64748B',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span>
            Showing{' '}
            <strong style={{ color: '#0F172A' }}>
              {totalRecords === 0 ? 0 : (safePage - 1) * (pageSize === -1 ? 0 : pageSize) + 1}
            </strong>{' '}
            to{' '}
            <strong style={{ color: '#0F172A' }}>
              {pageSize === -1 ? totalRecords : Math.min(safePage * pageSize, totalRecords)}
            </strong>{' '}
            of <strong style={{ color: '#0F172A' }}>{totalRecords.toLocaleString()}</strong> records
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 6,
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                fontSize: '0.75rem',
                color: '#0F172A',
                outline: 'none',
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={-1}>All</option>
            </select>
          </div>
        </div>

        {pageSize !== -1 && totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
            >
              <ChevronLeft size={14} />
              <span>Prev</span>
            </button>

            <span style={{ padding: '0 6px', fontWeight: 700, color: '#0F172A' }}>
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReportGrid;
