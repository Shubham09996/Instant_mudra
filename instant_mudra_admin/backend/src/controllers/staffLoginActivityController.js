import { staffLoginActivityModel, extractClientIp } from '../models/staffLoginActivityModel.js';

export const staffLoginActivityController = {
  /**
   * Get filtered staff login activities with live status and metrics
   * GET /api/staff-logins
   */
  async getLoginActivities(req, res) {
    try {
      const {
        role = 'ALL',
        staffId = 'ALL',
        staffName = '',
        branchId = 'ALL',
        search = '',
        dateFrom = '',
        dateTo = '',
        quickDate = '',
        status = 'ALL',
        loginStatus = 'ALL',
        page = 1,
        limit = 50
      } = req.query;

      const data = await staffLoginActivityModel.getLoginActivities({
        role,
        staffId,
        staffName,
        branchId,
        search,
        dateFrom,
        dateTo,
        quickDate,
        status,
        loginStatus,
        page,
        limit
      });

      return res.status(200).json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[StaffLoginActivityController getLoginActivities Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve staff login activities',
        error: err.message
      });
    }
  },

  /**
   * Get list of staff for individual dropdown filtering
   * GET /api/staff-logins/staff-list
   */
  async getStaffDropdown(req, res) {
    try {
      const staff = await staffLoginActivityModel.getStaffDropdown();
      return res.status(200).json({
        success: true,
        data: staff
      });
    } catch (err) {
      console.error('[StaffLoginActivityController getStaffDropdown Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve staff dropdown options',
        error: err.message
      });
    }
  },

  /**
   * Export filtered login activity records as CSV
   * GET /api/staff-logins/export-csv
   */
  async exportCsv(req, res) {
    try {
      const {
        role = 'ALL',
        staffId = 'ALL',
        staffName = '',
        branchId = 'ALL',
        search = '',
        dateFrom = '',
        dateTo = '',
        quickDate = '',
        status = 'ALL',
        loginStatus = 'ALL'
      } = req.query;

      const data = await staffLoginActivityModel.getLoginActivities({
        role,
        staffId,
        staffName,
        branchId,
        search,
        dateFrom,
        dateTo,
        quickDate,
        status,
        loginStatus,
        page: 1,
        limit: 5000
      });

      const records = data.records || [];
      const headers = [
        'ID',
        'Staff Name',
        'Email',
        'Phone',
        'Role',
        'Role Display',
        'Branch',
        'IP Address',
        'Device Type',
        'Browser',
        'Operating System',
        'Login Timestamp (IST)',
        'Last Active (IST)',
        'Presence Status',
        'Login Result',
        'Failure Reason'
      ];

      const csvRows = [headers.join(',')];

      for (const r of records) {
        const loginStr = r.login_at ? new Date(r.login_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '';
        const lastSeenStr = r.last_seen_at ? new Date(r.last_seen_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '';

        const row = [
          r.id,
          `"${(r.staff_name || '').replace(/"/g, '""')}"`,
          `"${(r.email || '').replace(/"/g, '""')}"`,
          `"${(r.phone || '').replace(/"/g, '""')}"`,
          `"${(r.role || '').replace(/"/g, '""')}"`,
          `"${(r.role_display || '').replace(/"/g, '""')}"`,
          `"${(r.branch_name || '').replace(/"/g, '""')}"`,
          `"${(r.ip_address || '').replace(/"/g, '""')}"`,
          `"${(r.device_type || '').replace(/"/g, '""')}"`,
          `"${(r.browser || '').replace(/"/g, '""')}"`,
          `"${(r.os || '').replace(/"/g, '""')}"`,
          `"${loginStr}"`,
          `"${lastSeenStr}"`,
          `"${r.live_presence || r.status || ''}"`,
          `"${r.login_status || ''}"`,
          `"${(r.failure_reason || '').replace(/"/g, '""')}"`
        ];
        csvRows.push(row.join(','));
      }

      const csvContent = csvRows.join('\n');
      const filename = `staff_login_audit_${new Date().toISOString().split('T')[0]}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).send(csvContent);
    } catch (err) {
      console.error('[StaffLoginActivityController exportCsv Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to generate CSV export',
        error: err.message
      });
    }
  },

  /**
   * Heartbeat endpoint for real-time presence ping
   * POST /api/staff-logins/heartbeat
   */
  async heartbeat(req, res) {
    try {
      const userId = req.user?.id || req.userId;
      if (userId) {
        const ip = extractClientIp(req);
        await staffLoginActivityModel.recordHeartbeat(userId, ip);
      }
      return res.status(200).json({ success: true, timestamp: new Date().toISOString() });
    } catch {
      return res.status(200).json({ success: true });
    }
  }
};

export default staffLoginActivityController;
