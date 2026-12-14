import telecallerTrackingModel from '../models/telecallerTrackingModel.js';

export const telecallerTrackingController = {
  /**
   * Unified Dashboard Data for High-Performance single-trip loading
   * GET /api/v1/telecaller-monitoring?date=YYYY-MM-DD&telecallerId=all
   */
  async getDashboard(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const telecallerId = req.query.telecallerId || 'all';
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;

      const [summary, liveTelecallers, dateActiveTelecallers, attendance, activityLogs, telecallersList] = await Promise.all([
        telecallerTrackingModel.getSummaryMetrics(dateKey, branchId),
        telecallerTrackingModel.getLiveTelecallers(branchId),
        telecallerTrackingModel.getDateActiveTelecallers(dateKey, branchId),
        telecallerTrackingModel.getDailyAttendance(dateKey, telecallerId, branchId),
        telecallerTrackingModel.getActivityAuditTrail(dateKey, telecallerId, 200, branchId),
        telecallerTrackingModel.getTelecallersList(branchId)
      ]);

      res.json({
        success: true,
        data: {
          dateKey,
          summary,
          liveTelecallers,
          dateActiveTelecallers,
          attendance,
          activityLogs,
          telecallers: telecallersList
        }
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getDashboard error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch telecaller monitoring dashboard data',
        error: err.message
      });
    }
  },

  /**
   * View 1: Live Telecallers Monitor
   * GET /api/v1/telecaller-monitoring/live
   */
  async getLiveMonitor(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await telecallerTrackingModel.getLiveTelecallers(branchId);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getLiveMonitor error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch live telecallers monitor',
        error: err.message
      });
    }
  },

  /**
   * View 2: Daily Attendance Report
   * GET /api/v1/telecaller-monitoring/attendance?date=YYYY-MM-DD&telecallerId=...
   */
  async getAttendance(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const telecallerId = req.query.telecallerId || 'all';
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;

      const data = await telecallerTrackingModel.getDailyAttendance(dateKey, telecallerId, branchId);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getAttendance error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch telecaller attendance report',
        error: err.message
      });
    }
  },

  /**
   * View 3: Activity Audit Trail
   * GET /api/v1/telecaller-monitoring/activity?date=YYYY-MM-DD&telecallerId=...&limit=200
   */
  async getActivityTrail(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const telecallerId = req.query.telecallerId || 'all';
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 200;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;

      const data = await telecallerTrackingModel.getActivityAuditTrail(dateKey, telecallerId, limit, branchId);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getActivityTrail error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch telecaller activity audit trail',
        error: err.message
      });
    }
  },

  /**
   * Summary Metrics
   * GET /api/v1/telecaller-monitoring/summary?date=YYYY-MM-DD
   */
  async getSummary(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await telecallerTrackingModel.getSummaryMetrics(dateKey, branchId);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getSummary error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch monitoring summary metrics',
        error: err.message
      });
    }
  },

  /**
   * Date Active Telecallers Breakdown
   * GET /api/v1/telecaller-monitoring/active-today?date=YYYY-MM-DD
   */
  async getActiveOnDate(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await telecallerTrackingModel.getDateActiveTelecallers(dateKey, branchId);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getActiveOnDate error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch active telecallers for selected date',
        error: err.message
      });
    }
  },

  /**
   * Force Telecaller Offline
   * POST /api/v1/telecaller-monitoring/force-offline/:id
   */
  async forceOffline(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';
      const result = await telecallerTrackingModel.forceTelecallerOffline(id, adminName, branchId);
      res.json({
        success: true,
        message: `Telecaller EMP-TC${String(id).padStart(2, '0')} has been forced OFFLINE.`,
        data: result
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] forceOffline error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to force telecaller offline',
        error: err.message
      });
    }
  },

  /**
   * Reconcile Stale Sessions
   * POST /api/v1/telecaller-monitoring/reconcile
   */
  async reconcileSessions(req, res) {
    try {
      await telecallerTrackingModel.reconcileStaleSessions();
      res.json({
        success: true,
        message: 'Telecaller sessions reconciled successfully.'
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] reconcileSessions error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to reconcile telecaller sessions',
        error: err.message
      });
    }
  }
};

export default telecallerTrackingController;
