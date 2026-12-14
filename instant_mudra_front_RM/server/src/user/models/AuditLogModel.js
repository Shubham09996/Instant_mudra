"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditLogModel = void 0;
const db_1 = __importDefault(require("../../config/db"));

class AuditLogModel {
    /**
     * Log an action in panel_logs
     */
    static async log(data) {
        let leadId = data.leadId || null;
        try {
            if (!leadId && data.entityId) {
                const entType = String(data.entityType || '').toUpperCase();
                if (entType === 'LEAD') {
                    leadId = data.entityId;
                } else {
                    const [lRows] = await db_1.default.query(
                        'SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1',
                        [data.entityId]
                    );
                    if (lRows && lRows.length > 0) {
                        leadId = lRows[0].id;
                    }
                }
            }
            if (!leadId) return;
            await db_1.default.query(
                `INSERT INTO panel_logs (
                    lead_id, panel_user_id, panel_name, user_name, action,
                    remarks, details, ip_address
                ) VALUES (?, ?, 'ADMIN', ?, ?, ?, ?, ?)`,
                [
                    leadId,
                    data.userId || null,
                    data.userName || 'System',
                    data.action || 'ACTIVITY',
                    data.remarks || data.description || null,
                    JSON.stringify(data.newValues || data.details || {}),
                    data.ipAddress || null
                ]
            );
        } catch (err) {
            console.warn('[AuditLogModel] Audit log record warning:', err.message);
        }
    }

    /**
     * Fetch audit logs for a lead from panel_logs
     */
    static async getLogs(entityType, entityId, limit = 50) {
        const [rows] = await db_1.default.query(
            `SELECT pl.*, pu.name as user_name, pu.email as user_email
             FROM panel_logs pl
             LEFT JOIN panel_users pu ON pl.panel_user_id = pu.id
             WHERE pl.lead_id = ?
             ORDER BY pl.created_at DESC
             LIMIT ?`,
            [entityId, Number(limit) || 50]
        );
        return rows;
    }

    /**
     * Fetch recent activity logs across all leads from panel_logs
     */
    static async getRecentLogs(limit = 100) {
        const [rows] = await db_1.default.query(
            `SELECT pl.*, pu.name as user_name, pu.email as user_email
             FROM panel_logs pl
             LEFT JOIN panel_users pu ON pl.panel_user_id = pu.id
             ORDER BY pl.created_at DESC
             LIMIT ?`,
            [Number(limit) || 100]
        );
        return rows;
    }
}

exports.AuditLogModel = AuditLogModel;

