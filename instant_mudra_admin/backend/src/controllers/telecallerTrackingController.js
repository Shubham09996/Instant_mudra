import telecallerTrackingModel from '../models/telecallerTrackingModel.js';
import pool from '../config/db.js';

export const telecallerTrackingController = {
  /**
   * Unified Dashboard Data for High-Performance single-trip loading
   * GET /api/v1/telecaller-monitoring?date=YYYY-MM-DD&telecallerId=all&role=all
   */
  async getDashboard(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const telecallerId = req.query.telecallerId || req.query.staffId || 'all';
      const role = req.query.role || req.query.panel || 'all';

      const [summary, liveTelecallers, dateActiveTelecallers, attendance, activityLogs, telecallersList] = await Promise.all([
        telecallerTrackingModel.getSummaryMetrics(dateKey, role),
        telecallerTrackingModel.getLiveTelecallers(role),
        telecallerTrackingModel.getDateActiveTelecallers(dateKey, role),
        telecallerTrackingModel.getDailyAttendance(dateKey, telecallerId, role),
        telecallerTrackingModel.getActivityAuditTrail(dateKey, telecallerId, 200, role),
        telecallerTrackingModel.getTelecallersList(role)
      ]);

      res.json({
        success: true,
        data: {
          dateKey,
          role,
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
        message: 'Failed to fetch staff monitoring dashboard data',
        error: err.message
      });
    }
  },

  /**
   * View 1: Live Staff Monitor
   * GET /api/v1/telecaller-monitoring/live?role=all
   */
  async getLiveMonitor(req, res) {
    try {
      const role = req.query.role || req.query.panel || 'all';
      const data = await telecallerTrackingModel.getLiveTelecallers(role);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getLiveMonitor error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch live staff monitor',
        error: err.message
      });
    }
  },

  /**
   * View 2: Daily Attendance Report
   * GET /api/v1/telecaller-monitoring/attendance?date=YYYY-MM-DD&telecallerId=...&role=...
   */
  async getAttendance(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const telecallerId = req.query.telecallerId || req.query.staffId || 'all';
      const role = req.query.role || req.query.panel || 'all';

      const data = await telecallerTrackingModel.getDailyAttendance(dateKey, telecallerId, role);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getAttendance error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch staff attendance report',
        error: err.message
      });
    }
  },

  /**
   * View 3: Activity Audit Trail
   * GET /api/v1/telecaller-monitoring/activity?date=YYYY-MM-DD&telecallerId=...&limit=200&role=...
   */
  async getActivityTrail(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const telecallerId = req.query.telecallerId || req.query.staffId || 'all';
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 200;
      const role = req.query.role || req.query.panel || 'all';

      const data = await telecallerTrackingModel.getActivityAuditTrail(dateKey, telecallerId, limit, role);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getActivityTrail error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch staff activity audit trail',
        error: err.message
      });
    }
  },

  /**
   * Summary Metrics
   * GET /api/v1/telecaller-monitoring/summary?date=YYYY-MM-DD&role=...
   */
  async getSummary(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const role = req.query.role || req.query.panel || 'all';
      const data = await telecallerTrackingModel.getSummaryMetrics(dateKey, role);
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
   * Date Active Staff Breakdown
   * GET /api/v1/telecaller-monitoring/active-today?date=YYYY-MM-DD&role=...
   */
  async getActiveOnDate(req, res) {
    try {
      const dateKey = req.query.date || new Date().toISOString().split('T')[0];
      const role = req.query.role || req.query.panel || 'all';
      const data = await telecallerTrackingModel.getDateActiveTelecallers(dateKey, role);
      res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] getActiveOnDate error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch active staff for selected date',
        error: err.message
      });
    }
  },

  /**
   * Force Staff Offline
   * POST /api/v1/telecaller-monitoring/force-offline/:id
   */
  async forceOffline(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.user?.name || 'Master Admin';
      const result = await telecallerTrackingModel.forceTelecallerOffline(id, adminName);
      res.json({
        success: true,
        message: `Staff EMP-${String(id).padStart(2, '0')} has been forced OFFLINE.`,
        data: result
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] forceOffline error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to force staff offline',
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
        message: 'Staff sessions reconciled successfully.'
      });
    } catch (err) {
      console.error('[TelecallerTrackingController] reconcileSessions error:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to reconcile staff sessions',
        error: err.message
      });
    }
  },

  /**
   * Real-time Heartbeat Ping: keep active browser tabs marked ONLINE in real-time
   * POST /api/v1/telecaller-monitoring/heartbeat
   */
  async heartbeat(req, res) {
    try {
      const userId = req.user?.id || req.userId;
      if (userId) {
        await pool.query('UPDATE panel_users SET last_seen_at = NOW() WHERE id = ?', [userId]);
      }
      return res.json({ success: true, timestamp: new Date().toISOString() });
    } catch (err) {
      return res.json({ success: false, error: err.message });
    }
  }
};

export default telecallerTrackingController;
