import { pool } from "../config/db.js";

export const ClickLogModel = {
  async ensureTable() {
    // Uses pre-existing panel_logs table in friendlysalary_db
    return true;
  },

  async logSingle({
    leadId,
    lead_id,
    userId,
    userName,
    userEmail,
    userRole,
    panelName = "CREDIT",
    action,
    eventType = "CLICK",
    targetTag,
    targetText,
    targetId,
    targetClass,
    pageUrl,
    section,
    remarks,
    details,
    ipAddress,
    userAgent,
  }) {
    try {
      // 1. Resolve numeric lead id if leadId is string like 'LEAD-620444' or id
      let resolvedLeadId = leadId || lead_id || null;
      if (resolvedLeadId) {
        if (typeof resolvedLeadId === "string" && (resolvedLeadId.startsWith("LEAD-") || isNaN(Number(resolvedLeadId)))) {
          try {
            const [lRows] = await pool.query(
              "SELECT id FROM leads WHERE lead_number = ? LIMIT 1",
              [resolvedLeadId]
            );
            if (lRows && lRows.length > 0) {
              resolvedLeadId = lRows[0].id;
            } else {
              const numOnly = resolvedLeadId.replace(/\D/g, "");
              if (numOnly) resolvedLeadId = Number(numOnly);
            }
          } catch {
            // fallback
          }
        } else {
          resolvedLeadId = Number(resolvedLeadId) || null;
        }
      }

      const resolvedAction = action || eventType || "CLICK";
      const resolvedUser = userName || userEmail || "Credit Officer";
      const resolvedRemarks = remarks || (typeof details === "string" ? details : `[CREDIT] ${resolvedUser} performed ${resolvedAction}${section ? ` in ${section}` : ""}`);

      // Ensure details is strictly valid JSON for MySQL JSON column
      let cleanDetails = null;
      try {
        if (typeof details === "object" && details !== null) {
          cleanDetails = JSON.stringify(details);
        } else if (typeof details === "string" && (details.startsWith("{") || details.startsWith("["))) {
          JSON.parse(details);
          cleanDetails = details;
        } else {
          cleanDetails = JSON.stringify({
            action: resolvedAction,
            section: section || null,
            targetText: targetText || null,
            pageUrl: pageUrl || null,
            timestamp: new Date().toISOString(),
          });
        }
      } catch {
        cleanDetails = JSON.stringify({
          action: resolvedAction,
          section: section || null,
        });
      }

      const [res] = await pool.query(
        `INSERT INTO panel_logs 
          (lead_id, panel_user_id, panel_name, user_name, action, remarks, ip_address, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          resolvedLeadId,
          userId || null,
          panelName || "CREDIT",
          resolvedUser,
          resolvedAction,
          resolvedRemarks,
          ipAddress || null,
          cleanDetails,
        ]
      );

      // Also mirror to credit_panel_logs if lead_id is present
      if (resolvedLeadId) {
        try {
          await pool.query(
            `INSERT INTO credit_panel_logs
              (lead_id, panel_user_id, user_name, action, remarks, ip_address, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NOW())`,
            [
              resolvedLeadId,
              userId || null,
              resolvedUser,
              resolvedAction,
              resolvedRemarks,
              ipAddress || null,
            ]
          );
        } catch {
          // ignore credit_panel_logs notice
        }
      }

      return res.insertId;
    } catch (err) {
      console.warn("[ClickLogModel.logSingle] Non-fatal log notice:", err.message);
      return null;
    }
  },

  async logBatch(events, reqContext = {}) {
    if (!Array.isArray(events) || events.length === 0) return 0;
    let inserted = 0;
    for (const ev of events) {
      try {
        await this.logSingle({
          ...reqContext,
          ...ev,
        });
        inserted++;
      } catch {
        // continue batch
      }
    }
    return inserted;
  },

  async getRecentClicks(limit = 100, eventType = null) {
    try {
      let query = `SELECT id, lead_id, panel_user_id AS user_id, user_name, action AS event_type, remarks, details, ip_address, created_at 
         FROM panel_logs 
         WHERE panel_name = 'CREDIT'`;
      const params = [];
      if (eventType) {
        query += " AND action = ?";
        params.push(eventType);
      }
      query += " ORDER BY id DESC LIMIT ?";
      params.push(Number(limit) || 100);

      const [rows] = await pool.query(query, params);
      return rows;
    } catch {
      return [];
    }
  },

  async getRecentLogs(limit = 100, eventType = null) {
    return this.getRecentClicks(limit, eventType);
  },
};
