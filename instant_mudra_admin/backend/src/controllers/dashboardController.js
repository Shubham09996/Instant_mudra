import dashboardModel from '../models/dashboardModel.js';

export const dashboardController = {
  async getDashboard(req, res) {
    try {
      const timeframe = req.query.timeframe || 'today';
      const data = await dashboardModel.getDashboardData(timeframe);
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
      const records = await dashboardModel.getDrilldownData(metric, timeframe);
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
  },

  async getLiveTracker(req, res) {
    try {
      const data = await dashboardModel.getLiveTrackerData();
      return res.status(200).json({
        success: true,
        data
      });
    } catch (error) {
      console.error('[Dashboard Controller LiveTracker Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch live real-time tracker data',
        error: error.message
      });
    }
  },

  async updateFollowup(req, res) {
    try {
      const { followupId, status, note } = req.body;
      if (!followupId) {
        return res.status(400).json({ success: false, message: 'followupId is required' });
      }
      const result = await dashboardModel.updateFollowupStatus(followupId, status || 'COMPLETED', note || '');
      return res.status(200).json({
        success: true,
        message: 'Follow-up status updated successfully',
        data: result
      });
    } catch (error) {
      console.error('[Dashboard Controller UpdateFollowup Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update follow-up status',
        error: error.message
      });
    }
  },

  async updateHold(req, res) {
    try {
      const { leadId, action, remarks } = req.body;
      if (!leadId) {
        return res.status(400).json({ success: false, message: 'leadId is required' });
      }
      const result = await dashboardModel.updateLeadHoldStatus(leadId, action || 'RELEASE_HOLD', remarks || '', req.user);
      return res.status(200).json({
        success: true,
        message: `Hold action ${action || 'RELEASE_HOLD'} executed successfully`,
        data: result
      });
    } catch (error) {
      console.error('[Dashboard Controller UpdateHold Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update lead hold status',
        error: error.message
      });
    }
  }
};

export default dashboardController;
