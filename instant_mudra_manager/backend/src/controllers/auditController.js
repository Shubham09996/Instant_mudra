import auditModel from '../models/auditModel.js';

export const auditController = {
  async getLogs(req, res) {
    try {
      const { page, limit, search, action, role, officer, timeframe, startDate, endDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const result = await auditModel.getAllLogs({
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 100,
        search: search || '',
        action: action || 'all',
        role: role || 'all',
        officer: officer || 'all',
        timeframe: timeframe || 'all',
        startDate: startDate || '',
        endDate: endDate || '',
        branchId
      });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Audit Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default auditController;
