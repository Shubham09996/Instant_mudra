import XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import misReportModel, { REPORT_CATALOG } from '../models/misReportModel.js';
import searchModel from '../models/searchModel.js';
import userModel from '../models/userModel.js';

export const misReportController = {
  /**
   * Get Report Catalog (105 Reports)
   */
  async getCatalog(req, res) {
    try {
      const catalog = misReportModel.getCatalog();
      return res.status(200).json(catalog);
    } catch (error) {
      console.error('[MIS Catalog Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Preview Report Data
   */
  async previewReport(req, res) {
    try {
      const { reportId = 'COLLECTION_REPORT', startDate, endDate, search, limit } = req.query;
      const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50000, 1), 100000);
      const data = await misReportModel.getReportData(reportId, { startDate, endDate, search, limit: parsedLimit });
      return res.status(200).json(data);
    } catch (error) {
      console.error('[MIS Preview Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Download / Export Report Data (Institutional Grade XLSX & UTF-8 CSV with Summary Totals)
   */
  async downloadReport(req, res) {
    try {
      const { reportId = 'COLLECTION_REPORT', format = 'csv', startDate, endDate } = req.query;
      // Fetch full records (up to 50,000) for exports
      const data = await misReportModel.getReportData(reportId, { startDate, endDate, limit: 50000 });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const isXlsx = String(format).toLowerCase() === 'xlsx';
      const dateRangeText = startDate && endDate ? `${startDate} to ${endDate}` : 'All Time';

      // Build Summary Totals Row
      const summaryRow = new Array(data.headers.length).fill('');
      summaryRow[0] = 'TOTAL SUMMARY';
      if (data.headers.length > 1) {
        summaryRow[1] = `Total Records: ${data.rows.length}`;
      }

      data.headers.forEach((h, colIdx) => {
        const headerLower = String(h).toLowerCase();
        if (
          headerLower.includes('(₹)') || 
          headerLower.includes('amount') || 
          headerLower.includes('principal') || 
          headerLower.includes('payout') || 
          headerLower.includes('collected') || 
          headerLower.includes('outstanding') || 
          headerLower.includes('salary') || 
          headerLower.includes('income') || 
          headerLower.includes('repayable')
        ) {
          let sum = 0;
          let hasNumber = false;
          data.rows.forEach(r => {
            const raw = String(r[colIdx] || '').replace(/[₹,]/g, '').trim();
            const n = parseFloat(raw);
            if (!isNaN(n) && isFinite(n)) {
              sum += n;
              hasNumber = true;
            }
          });
          if (hasNumber && sum > 0) {
            summaryRow[colIdx] = '₹' + sum.toLocaleString('en-IN', { maximumFractionDigits: 2 });
          }
        }
      });

      const isLoanClose = reportId === 'LOAN_CLOSE';
      const isCollectionReport = reportId === 'COLLECTION_REPORT';
      const isCollection = reportId === 'COLLECTION';
      const isLoanDisbursedWithInterest = reportId === 'LOAN_DISBURSED_WITH_INTEREST';
      const isLoanDisbursed = reportId === 'LOAN_DISBURSED';
      const isNewLoanDisbursed = reportId === 'NEW_LOAN_DISBURSED';
      const isLeadRejected = reportId === 'LEAD_REJECTED' || reportId === 'SALES_LEAD_REJECTION_ANALYSIS_REPORT';
      const isCollectionInterestPrincipal = reportId === 'COLLECTION_INTEREST_PRINCIPAL';
      const isTotalRecovery = reportId === 'TOTAL_RECOVERY';
      const isLeadTotal = reportId === 'LEAD_TOTAL';
      const isPreCollection = reportId === 'PRE_COLLECTION';
      const isCollectionAllocation = reportId === 'COLLECTION_ALLOCATION';
      const isTelecallerFollowup = reportId === 'TELECALLER_FOLLOWUP_REPORT';
      const isRejectedReapply = reportId === 'REJECTED_REAPPLY_TRACKER';
      const isDisbursementReport = reportId === 'DISBURSEMENT_REPORT';
      const isInstitutional = isLoanClose || isCollectionReport || isCollection || isDisbursementReport || isNewLoanDisbursed || isLoanDisbursed || isLoanDisbursedWithInterest || isLeadRejected || isCollectionInterestPrincipal || isTotalRecovery || isLeadTotal || isPreCollection || isCollectionAllocation || isTelecallerFollowup || isRejectedReapply;
      let filename;

      const formatDateDDMMYYYY = (dStr) => {
        if (!dStr || dStr === 'all' || dStr === '2025-01-01') {
          const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
          const d = String(now.getDate()).padStart(2, '0');
          const m = String(now.getMonth() + 1).padStart(2, '0');
          const y = now.getFullYear();
          return `${d}-${m}-${y}`;
        }
        const parts = String(dStr).split(/[-/]/);
        if (parts.length === 3 && parts[0].length === 4) {
          return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
        }
        return String(dStr);
      };

      const getIsoDate = (dStr) => {
        if (!dStr || dStr === 'all') {
          const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
          const y = now.getFullYear();
          const m = String(now.getMonth() + 1).padStart(2, '0');
          const d = String(now.getDate()).padStart(2, '0');
          return `${y}-${m}-${d}`;
        }
        const parts = String(dStr).split(/[-/]/);
        if (parts.length === 3) {
          if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
          if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
        return String(dStr);
      };

      const nowIST = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      const yyyy = nowIST.getFullYear();
      const mm = String(nowIST.getMonth() + 1).padStart(2, '0');
      const dd = String(nowIST.getDate()).padStart(2, '0');
      const hh = String(nowIST.getHours()).padStart(2, '0');
      const min = String(nowIST.getMinutes()).padStart(2, '0');
      const ss = String(nowIST.getSeconds()).padStart(2, '0');
      const tsFormatted = `${yyyy}${mm}${dd}${hh}${min}${ss}`;

      if (isLeadRejected) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Lead Rejected_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isCollectionReport) {
        const startIso = getIsoDate(startDate);
        const endIso = getIsoDate(endDate || startDate);
        filename = `Collection_Report_${startIso}_to_${endIso}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isLoanClose) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Loan Close_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isCollectionInterestPrincipal) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Collection Interest + Principal_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isTotalRecovery) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Total Recovery_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isLeadTotal) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Lead Total_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isPreCollection) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Pre Collection_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isCollectionAllocation) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Collection Allocation_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isCollection) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Collection_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isLoanDisbursedWithInterest) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Loan Disbursed with Interest_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isLoanDisbursed) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Loan Disbursed_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isNewLoanDisbursed) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `New Loan Disbursed_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isTelecallerFollowup) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Telecaller Follow-Up_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isRejectedReapply) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Rejected Customer Re-Registration_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else if (isDisbursementReport) {
        const startFormatted = formatDateDDMMYYYY(startDate);
        const endFormatted = formatDateDDMMYYYY(endDate || startDate);
        filename = `Disbursement Report_${startFormatted} _ ${endFormatted}_download_${tsFormatted}.${isXlsx ? 'xlsx' : 'csv'}`;
      } else {
        filename = `FriendlySalary_${reportId.toLowerCase()}_${timestamp}.${isXlsx ? 'xlsx' : 'csv'}`;
      }

      if (isXlsx && isDisbursementReport) {
        // Exact styled template match to Disbursement Report Format.xlsx
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Sheet1');
        const colConfigs = [
          { header: 'Loan No.', align: 'center', width: 18, num: false },
          { header: 'State Type', align: 'center', width: 14, num: false },
          { header: 'State Name', align: 'left', width: 18, num: false },
          { header: 'Customer Name', align: 'left', width: 26, num: false },
          { header: 'Mob No', align: 'center', width: 14, num: false },
          { header: 'Loan Amount', align: 'right', width: 14, num: true },
          { header: 'Disbursed Amount', align: 'right', width: 16, num: true },
          { header: 'Admin Fee', align: 'right', width: 12, num: true },
          { header: 'Admin Fee GST', align: 'right', width: 14, num: true },
          { header: 'Total Admin Fee', align: 'right', width: 15, num: true },
          { header: 'IGST', align: 'center', width: 11, num: true },
          { header: 'CGST', align: 'center', width: 11, num: true },
          { header: 'SGST', align: 'center', width: 11, num: true },
          { header: 'Processing\nFee', align: 'center', width: 12, num: true },
          { header: 'Tenure', align: 'center', width: 10, num: true },
          { header: 'ROI(%)', align: 'center', width: 10, num: true },
          { header: 'Loan Repay Amount', align: 'right', width: 16, num: true },
          { header: 'Disbursement Date', align: 'center', width: 16, num: false },
          { header: 'Repayment Date', align: 'center', width: 16, num: false }
        ];

        ws.columns = colConfigs.map((cfg, idx) => {
          let maxLen = String(cfg.header).replace(/\n/g, ' ').length;
          data.rows.forEach(r => {
            const len = String(r[idx] ?? '').length;
            if (len > maxLen) maxLen = len;
          });
          return { width: Math.min(Math.max(cfg.width, maxLen + 3), 38) };
        });

        const headerRow = ws.addRow(colConfigs.map(c => c.header));
        headerRow.height = 38.25;
        headerRow.eachCell((cell, colNumber) => {
          const cfg = colConfigs[colNumber - 1];
          cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Calibri', family: 2 };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } };
          cell.alignment = { horizontal: cfg.align, vertical: 'middle', wrapText: true };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF0D3349' } },
            bottom: { style: 'thin', color: { argb: 'FF0D3349' } },
            left: { style: 'thin', color: { argb: 'FF0D3349' } },
            right: { style: 'thin', color: { argb: 'FF0D3349' } }
          };
        });

        const dataBorder = {
          top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
          bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } },
          left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
          right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
        };

        data.rows.forEach(r => {
          const row = ws.addRow(r);
          row.height = 22;
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            const cfg = colConfigs[colNumber - 1];
            cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };
            cell.border = dataBorder;
            cell.alignment = { vertical: 'middle', horizontal: cfg.align };
            if (cfg.num && typeof cell.value === 'number') {
              cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.##';
            }
          });
        });

        const buffer = await workbook.xlsx.writeBuffer();
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Type');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.status(200).send(Buffer.from(buffer));
      }

      if (isXlsx) {
        const wb = XLSX.utils.book_new();

        const sheetData = isInstitutional
          ? [
              data.headers,
              ...data.rows
            ]
          : [
              ['FRIENDLYSALARY FINANCIAL SERVICES PRIVATE LIMITED - MANAGEMENT INFORMATION SYSTEM (MIS)'],
              [`Report: ${data.reportName} | Code: ${data.reportId} | Category: ${data.category} | Classification: ${data.group}`],
              [`Filter Date Range: ${dateRangeText} | Generated At: ${data.generatedAt} (IST) | Total Records: ${data.rows.length}`],
              [],
              data.headers,
              ...data.rows,
              [],
              summaryRow
            ];

        const ws = XLSX.utils.aoa_to_sheet(sheetData);

        // Calculate and apply dynamic column widths so cells never render as ###
        const colWidths = data.headers.map((h, colIdx) => {
          let maxLen = String(h).length;
          data.rows.forEach(r => {
            if (r[colIdx] !== undefined && r[colIdx] !== null) {
              const len = String(r[colIdx]).length;
              if (len > maxLen) maxLen = len;
            }
          });
          const summaryLen = String(summaryRow[colIdx] || '').length;
          if (summaryLen > maxLen) maxLen = summaryLen;
          return { wch: Math.min(Math.max(maxLen + 4, 14), 45) };
        });
        ws['!cols'] = colWidths;

        let sheetTitle = 'MIS Report';
        if (isNewLoanDisbursed) sheetTitle = 'New Loan Disbursed';
        else if (isLoanDisbursed) sheetTitle = 'Loan Disbursed';
        else if (isLoanDisbursedWithInterest) sheetTitle = 'Loan Disbursed with Interest';
        else if (isLoanClose) sheetTitle = 'Loan Close';
        else if (isCollectionReport) sheetTitle = 'Collection Report';
        else if (isCollection) sheetTitle = 'Collection';
        else if (isLeadRejected) sheetTitle = 'Lead Rejected';
        else if (isCollectionInterestPrincipal) sheetTitle = 'Collection Interest + Principal';
        else if (isTotalRecovery) sheetTitle = 'Total Recovery';
        else if (isLeadTotal) sheetTitle = 'Lead Total';
        else if (isPreCollection) sheetTitle = 'Pre Collection';
        else if (isCollectionAllocation) sheetTitle = 'Collection Allocation';
        else if (isTelecallerFollowup) sheetTitle = 'Telecaller Follow-Up';
        else if (isRejectedReapply) sheetTitle = 'Rejected Re-Registration';
        XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Type');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.status(200).send(buffer);
      }

      // Default CSV Export
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Type');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      if (isInstitutional) {
        const csvLines = [];
        csvLines.push(data.headers.map(h => `"${h}"`).join(','));
        data.rows.forEach(r => {
          csvLines.push(r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','));
        });
        return res.status(200).send(csvLines.join('\n'));
      }

      // Build CSV String with UTF-8 BOM
      const csvLines = [];
      csvLines.push('\uFEFF"FRIENDLYSALARY FINANCIAL SERVICES PRIVATE LIMITED - MANAGEMENT INFORMATION SYSTEM (MIS)"');
      csvLines.push(`"Report: ${data.reportName} | Code: ${data.reportId} | Category: ${data.category} | Group: ${data.group}"`);
      csvLines.push(`"Filter Period: ${dateRangeText} | Generated: ${data.generatedAt} (IST) | Total Records: ${data.rows.length}"`);
      csvLines.push('');
      csvLines.push(data.headers.map(h => `"${h}"`).join(','));
      data.rows.forEach(r => {
        csvLines.push(r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','));
      });
      csvLines.push('');
      csvLines.push(summaryRow.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','));

      return res.status(200).send(csvLines.join('\n'));
    } catch (error) {
      console.error('[MIS Download Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Daily MIS endpoint - 100% dynamic from database
   */
  async getDailyMIS(req, res) {
    try {
      const { fromDate, toDate } = req.query;
      const result = await misReportModel.getDailyMIS({ fromDate, toDate });
      return res.status(200).json(result);
    } catch (error) {
      console.error('[MIS Report Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Universal Search for MIS Panel (Lead ID, Loan No, PAN, Mobile, Email, Name)
   */
  async universalSearch(req, res) {
    try {
      const q = String(req.query?.q || '').trim();
      const data = await searchModel.misUniversalSearch(q);
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[MIS Universal Search Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Full A-to-Z 360° Lead & Customer Profile for MIS Panel
   */
  async getLeadProfile360(req, res) {
    try {
      const { id } = req.params;
      const { leadId } = req.query;
      const profile = await userModel.getCustomer360(id, leadId || null);
      if (!profile) {
        return res.status(404).json({ success: false, message: 'No matching lead or customer profile found.' });
      }
      return res.status(200).json({ success: true, profile });
    } catch (error) {
      console.error('[MIS Lead Profile 360 Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default misReportController;
