import misReportModel, { REPORT_CATALOG } from '../models/misReportModel.js';

export const misReportController = {
  /**
   * Get Report Catalog (54+ Reports)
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
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await misReportModel.getReportData(reportId, { startDate, endDate, search, limit, branchId });
      return res.status(200).json(data);
    } catch (error) {
      console.error('[MIS Preview Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Download / Export Report Data
   */
  async downloadReport(req, res) {
    try {
      const { reportId = 'COLLECTION_REPORT', format = 'csv', startDate, endDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await misReportModel.getReportData(reportId, { startDate, endDate, branchId });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `friendly_salary_${reportId.toLowerCase()}_${timestamp}.${format === 'xlsx' ? 'csv' : 'csv'}`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      // Build CSV String with UTF-8 BOM
      const csvLines = [];
      csvLines.push(`\uFEFF"${data.reportName} - Generated on ${data.generatedAt} (IST)"`);
      csvLines.push(`"Report ID: ${data.reportId} | Category: ${data.category} | Group: ${data.group}"`);
      csvLines.push('');
      csvLines.push(data.headers.map(h => `"${h}"`).join(','));
      data.rows.forEach(r => {
        csvLines.push(r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','));
      });

      return res.status(200).send(csvLines.join('\n'));
    } catch (error) {
      console.error('[MIS Download Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Daily MIS endpoint
   */
  async getDailyMIS(req, res) {
    try {
      const { fromDate, toDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const result = await misReportModel.getDailyMIS({ fromDate, toDate, branchId });
      return res.status(200).json(result);
    } catch (error) {
      console.error('[MIS Report Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default misReportController;
