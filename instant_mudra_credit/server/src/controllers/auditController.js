import { ClickLogModel } from "../models/ClickLog.js";
import { ApiLogModel } from "../models/ApiLog.js";
import { pool } from "../config/db.js";

export const AuditController = {
  // POST /api/audit/click (Record single click or event)
  async recordClick(req, res) {
    try {
      const clientIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || req.ip || "127.0.0.1";
      const userAgent = req.headers["user-agent"] || "Unknown";

      const {
        leadId,
        lead_id,
        userId,
        userName,
        userEmail,
        userRole,
        action,
        eventType,
        targetTag,
        targetText,
        targetId,
        targetClass,
        pageUrl,
        section,
        remarks,
        details,
      } = req.body;

      const logId = await ClickLogModel.logSingle({
        leadId: leadId || lead_id || null,
        userId: userId || req.user?.id || null,
        userName: userName || req.user?.name || null,
        userEmail: userEmail || req.user?.email || null,
        userRole: userRole || req.user?.role || null,
        action: action || eventType || "CLICK",
        eventType: eventType || action || "CLICK",
        targetTag,
        targetText,
        targetId,
        targetClass,
        pageUrl,
        section,
        remarks,
        details,
        ipAddress: clientIp,
        userAgent,
      });

      return res.status(200).json({ success: true, logId: logId || 0 });
    } catch (err) {
      console.warn("AuditController.recordClick Non-fatal notice:", err.message);
      return res.status(200).json({ success: true, logId: 0 });
    }
  },

  // POST /api/audit/clicks (Record batch clicks for high performance)
  async recordBatchClicks(req, res) {
    try {
      const clientIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || req.ip || "127.0.0.1";
      const userAgent = req.headers["user-agent"] || "Unknown";
      const events = req.body.events || [];

      if (!Array.isArray(events) || events.length === 0) {
        return res.status(200).json({ success: true, count: 0 });
      }

      const affected = await ClickLogModel.logBatch(events, {
        userId: req.user?.id || req.body.userId,
        userName: req.user?.name || req.body.userName,
        userEmail: req.user?.email || req.body.userEmail,
        userRole: req.user?.role || req.body.userRole,
        ipAddress: clientIp,
        userAgent,
      });

      return res.status(200).json({ success: true, count: affected || 0 });
    } catch (err) {
      console.warn("AuditController.recordBatchClicks Non-fatal notice:", err.message);
      return res.status(200).json({ success: true, count: 0 });
    }
  },

  // GET /api/audit/clicks (View recent clicks for compliance / audit reports)
  async getRecentClicks(req, res) {
    try {
      const limit = Math.min(Number(req.query.limit) || 100, 500);
      const eventType = req.query.eventType || null;
      const logs = await ClickLogModel.getRecentLogs(limit, eventType);

      return res.status(200).json({
        success: true,
        count: logs.length,
        logs,
      });
    } catch (err) {
      console.error("AuditController.getRecentClicks Error:", err.message);
      return res.status(200).json({ success: true, count: 0, logs: [] });
    }
  },

  // POST /api/audit/logout (Log logout or auto-inactivity logout)
  async recordLogout(req, res) {
    try {
      const clientIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || req.ip || "127.0.0.1";
      const userAgent = req.headers["user-agent"] || "Unknown";

      const {
        userId,
        userName,
        userEmail,
        userRole,
        reason,
        details,
      } = req.body;

      const eventType = reason === "INACTIVITY_AUTO_LOGOUT" ? "AUTO_LOGOUT_10MIN" : "LOGOUT";
      const uId = userId || req.user?.id;

      await ClickLogModel.logSingle({
        userId: uId || null,
        userName: userName || req.user?.name || null,
        userEmail: userEmail || req.user?.email || null,
        userRole: userRole || req.user?.role || null,
        eventType,
        targetTag: "BUTTON",
        targetText: reason === "INACTIVITY_AUTO_LOGOUT" ? "10-Minute Inactivity Auto-Logout" : "Manual Officer Logout",
        pageUrl: "/logout",
        section: "session",
        details: { reason, ...(details || {}) },
        ipAddress: clientIp,
        userAgent,
      });

      return res.status(200).json({ success: true, message: "Logout logged successfully" });
    } catch (err) {
      console.warn("AuditController.recordLogout Error:", err.message);
      return res.status(200).json({ success: true });
    }
  },

  // GET /api/audit/api-logs (View recent API hits logged in api_logs table)
  async getApiLogs(req, res) {
    try {
      const limit = Math.min(Number(req.query.limit) || 100, 500);
      const apiName = req.query.apiName || null;
      const status = req.query.status || null;
      const logs = await ApiLogModel.getRecentLogs(limit, apiName, status);

      return res.status(200).json({
        success: true,
        count: logs.length,
        logs,
      });
    } catch (err) {
      console.error("AuditController.getApiLogs Error:", err.message);
      return res.status(200).json({ success: true, count: 0, logs: [] });
    }
  },
};
