import dashboardModel from '../models/dashboardModel.js';

export const dashboardController = {
  async getDashboard(req, res) {
    try {
      const timeframe = req.query.timeframe || 'today';
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await dashboardModel.getDashboardData(timeframe, branchId);
      return res.status(200).json({
        success: true,
        data
      });
    } catch (error) {
      console.error('[Dashboard Controller Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch dynamic dashboard data',
        error: error.message
      });
    }
  },

  async getDrilldown(req, res) {
    try {
      const metric = req.query.metric || 'leads';
      const timeframe = req.query.timeframe || 'today';
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const records = await dashboardModel.getDrilldownData(metric, timeframe, branchId);
      return res.status(200).json({
        success: true,
        data: records
      });
    } catch (error) {
      console.error('[Dashboard Controller Drilldown Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch metric drilldown records',
        error: error.message
      });
    }
  }
};

export default dashboardController;
