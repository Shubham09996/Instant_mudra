"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelecallerActivityModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));

// In-memory active telecaller session store
const activeSessions = new Map();

class TelecallerActivityModel {
    /**
     * Start a telecaller work session
     */
    static async startSession(telecallerId, telecallerName, ipAddress, browserInfo, deviceInfo) {
        const sessionId = `SES-${crypto_1.default.randomUUID()}`;
        const sessionData = {
            telecallerId,
            telecallerName,
            sessionId,
            loginAt: new Date(),
            lastHeartbeatAt: new Date(),
            ipAddress,
            browserInfo,
            deviceInfo,
            totalActiveSeconds: 0,
            totalIdleSeconds: 0,
            status: 'ONLINE'
        };
        activeSessions.set(sessionId, sessionData);

        // Update last_login_at and last_seen_at in panel_users
        try {
            await db_1.default.query(
                'UPDATE panel_users SET last_login_at = CURRENT_TIMESTAMP, last_seen_at = CURRENT_TIMESTAMP WHERE id = ?',
                [telecallerId]
            );
        } catch (_) {}

        // Persist session to telecaller_sessions
        try {
            const cleanIp = ipAddress || '127.0.0.1';
            const cleanDev = String(browserInfo || deviceInfo || 'Chrome Browser').slice(0, 250);
            await db_1.default.query(
                `INSERT INTO telecaller_sessions 
                 (panel_user_id, telecaller_id, login_at, last_heartbeat_at, status, ip_address, device_info, active_seconds, idle_seconds)
                 VALUES (?, ?, NOW(), NOW(), 'ONLINE', ?, ?, 0, 0)`,
                [telecallerId, telecallerId, cleanIp, cleanDev]
            );
        } catch (e) {
            console.warn('[ActivityModel] startSession db note:', e.message);
        }

        return sessionId;
    }

    /**
     * End a telecaller work session
     */
    static async endSession(telecallerId, sessionId, reason = 'MANUAL', ipAddress = '127.0.0.1') {
        const session = activeSessions.get(sessionId);
        if (session) {
            session.status = 'OFFLINE';
            session.logoutAt = new Date();
            session.logoutReason = reason;
        }

        activeSessions.delete(sessionId);

        // Update database session
        try {
            await db_1.default.query(
                `UPDATE telecaller_sessions 
                 SET logout_at = NOW(), status = 'OFFLINE'
                 WHERE panel_user_id = ? AND logout_at IS NULL
                 ORDER BY id DESC LIMIT 1`,
                [telecallerId]
            );
        } catch (_) {}
    }


    /**
     * Process session heartbeat
     */
    static async processHeartbeat(telecallerId, sessionId, isIdle = false, secondsDelta = 60) {
        let session = activeSessions.get(sessionId);
        if (!session) {
            session = {
                telecallerId,
                sessionId,
                loginAt: new Date(),
                lastHeartbeatAt: new Date(),
                totalActiveSeconds: 0,
                totalIdleSeconds: 0,
                status: isIdle ? 'IDLE' : 'ONLINE'
            };
            activeSessions.set(sessionId, session);
        }

        session.lastHeartbeatAt = new Date();
        session.status = isIdle ? 'IDLE' : 'ONLINE';
        if (isIdle) {
            session.totalIdleSeconds += secondsDelta;
        } else {
            session.totalActiveSeconds += secondsDelta;
        }

        // Persist heartbeat in DB
        try {
            await db_1.default.query(
                'UPDATE panel_users SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?',
                [telecallerId]
            );
            await db_1.default.query(
                `UPDATE telecaller_sessions 
                 SET last_heartbeat_at = NOW(), 
                     status = ?, 
                     active_seconds = active_seconds + ?, 
                     idle_seconds = idle_seconds + ?
                 WHERE panel_user_id = ? AND logout_at IS NULL AND login_at >= CURDATE() AND login_at < CURDATE() + INTERVAL 1 DAY
                 ORDER BY id DESC LIMIT 1`,
                [isIdle ? 'IDLE' : 'ONLINE', isIdle ? 0 : secondsDelta, isIdle ? secondsDelta : 0, telecallerId]
            );
        } catch (e) {
            console.warn('[ActivityModel] processHeartbeat db note:', e.message);
        }
    }

    /**
     * Log user activity in telecaller_panel_logs
     */
    static async logActivity(data) {
        if (!data.leadId) return;
        try {
            await db_1.default.query(
                `INSERT INTO telecaller_panel_logs (
                    lead_id, panel_user_id, action, remarks, ip_address
                ) VALUES (?, ?, ?, ?, ?)`,
                [
                    data.leadId,
                    data.telecallerId || null,
                    data.actionType || 'ACTIVITY',
                    data.description || JSON.stringify(data.metadata || {}),
                    data.ipAddress || null
                ]
            );
        } catch (e) {
            console.warn('[Activity] Log activity note:', e.message);
        }
    }

    /**
     * Get live telecallers status for admin
     */
    static async getLiveTelecallerStatus() {
        const result = [];
        for (const [_, sess] of activeSessions.entries()) {
            const idleMs = Date.now() - new Date(sess.lastHeartbeatAt).getTime();
            const currentStatus = idleMs > 180000 ? 'AWAY' : sess.status;
            result.push({
                ...sess,
                status: currentStatus,
                idleMinutes: Math.round(idleMs / 60000)
            });
        }
        return result;
    }

    /**
     * Get daily sessions history
     */
    static async getDailySessionHistory(dateKey, telecallerId) {
        let query = `
            SELECT tpl.*, pu.name as telecaller_name, pu.email as telecaller_email
            FROM telecaller_panel_logs tpl
            JOIN panel_users pu ON tpl.panel_user_id = pu.id
            WHERE 1=1
        `;
        const params = [];
        if (telecallerId) {
            query += ' AND tpl.panel_user_id = ?';
            params.push(telecallerId);
        }
        if (dateKey) {
            query += ' AND tpl.created_at >= ? AND tpl.created_at < DATE_ADD(?, INTERVAL 1 DAY)';
            params.push(dateKey, dateKey);
        }
        query += ' ORDER BY tpl.created_at DESC LIMIT 50';

        const [rows] = await db_1.default.query(query, params);
        return rows;
    }

    /**
     * Get activity logs from telecaller_panel_logs
     */
    static async getActivityLogs(dateKey, telecallerId, limit = 100) {
        let query = `
            SELECT tpl.*, pu.name as telecaller_name, pu.email as telecaller_email
            FROM telecaller_panel_logs tpl
            LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
            WHERE 1=1
        `;
        const params = [];
        if (telecallerId) {
            query += ' AND tpl.panel_user_id = ?';
            params.push(telecallerId);
        }
        if (dateKey) {
            query += ' AND tpl.created_at >= ? AND tpl.created_at < DATE_ADD(?, INTERVAL 1 DAY)';
            params.push(dateKey, dateKey);
        }
        query += ' ORDER BY tpl.created_at DESC LIMIT ?';
        params.push(Number(limit) || 100);

        const [rows] = await db_1.default.query(query, params);
        return rows;
    }

}

exports.TelecallerActivityModel = TelecallerActivityModel;
