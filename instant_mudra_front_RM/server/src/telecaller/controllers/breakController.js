"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBreakHistory = exports.getBreakStatus = exports.endBreak = exports.startBreak = void 0;

const db_1 = __importDefault(require("../../config/db"));

let tableEnsured = false;
const ensureTableExists = async () => {
    if (tableEnsured) return;
    try {
        await db_1.default.query(`
            CREATE TABLE IF NOT EXISTS telecaller_breaks (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                telecaller_id VARCHAR(100) NOT NULL,
                user_name VARCHAR(150),
                role VARCHAR(50) DEFAULT 'TELECALLER',
                break_type VARCHAR(50) NOT NULL DEFAULT 'TEA',
                reason TEXT,
                start_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                end_time DATETIME NULL,
                duration_seconds INT UNSIGNED DEFAULT 0,
                status ENUM('ACTIVE', 'COMPLETED') DEFAULT 'ACTIVE',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_tc_breaks_user (telecaller_id, status),
                KEY idx_tc_breaks_date (start_time)
            ) ENGINE=InnoDB
        `);
        tableEnsured = true;
    } catch (_) {}
};

/**
 * 1. Start a Break
 * POST /telecaller/break/start
 * Body: { break_type, reason }
 */
const startBreak = async (req, res) => {
    try {
        await ensureTableExists();
        const telecaller = req.telecaller;
        const telecallerId = telecaller?.id || telecaller?.userId || req.body.telecallerId;
        if (!telecallerId) {
            return res.status(401).json({ status: 'error', message: 'Unauthorized: Telecaller ID required' });
        }

        const userName = telecaller?.name || telecaller?.fullName || req.body.userName || 'Telecaller';
        const userRole = telecaller?.role || 'TELECALLER';
        const breakType = String(req.body.break_type || req.body.breakType || 'TEA').toUpperCase();
        const reason = String(req.body.reason || req.body.remarks || '').trim();

        // 1. Close any existing active break for this telecaller
        const [existing] = await db_1.default.query(
            "SELECT id, start_time FROM telecaller_breaks WHERE telecaller_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1",
            [telecallerId]
        );

        if (existing && existing.length > 0) {
            await db_1.default.query(
                "UPDATE telecaller_breaks SET end_time = NOW(), duration_seconds = TIMESTAMPDIFF(SECOND, start_time, NOW()), status = 'COMPLETED' WHERE id = ?",
                [existing[0].id]
            );
        }

        // 2. Insert new active break
        const [result] = await db_1.default.query(
            `INSERT INTO telecaller_breaks (telecaller_id, user_name, role, break_type, reason, start_time, status)
             VALUES (?, ?, ?, ?, ?, NOW(), 'ACTIVE')`,
            [telecallerId, userName, userRole, breakType, reason]
        );

        const newBreakId = result.insertId;

        // 3. Log to telecaller_panel_logs for audit
        try {
            await db_1.default.query(
                `INSERT INTO telecaller_panel_logs (panel_user_id, user_name, action, new_status, remarks, created_at)
                 VALUES (?, ?, 'BREAK_START', 'ON_BREAK', ?, NOW())`,
                [telecallerId, userName, `Staff started ${breakType} Break${reason ? `: ${reason}` : ''}`]
            );
        } catch (_) {}

        // 4. Return new break details
        const [rows] = await db_1.default.query(
            `SELECT *, 
                    TIMESTAMPDIFF(SECOND, start_time, NOW()) as elapsed_seconds,
                    DATE_FORMAT(start_time, '%h:%i:%s %p') as start_time_formatted
             FROM telecaller_breaks WHERE id = ?`,
            [newBreakId]
        );

        return res.status(200).json({
            status: 'success',
            message: `Break started: ${breakType}`,
            data: rows[0]
        });
    } catch (error) {
        console.error('[startBreak] error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to start break' });
    }
};
exports.startBreak = startBreak;

/**
 * 2. End Active Break
 * POST /telecaller/break/end
 */
const endBreak = async (req, res) => {
    try {
        const telecaller = req.telecaller;
        const telecallerId = telecaller?.id || telecaller?.userId || req.body.telecallerId;
        if (!telecallerId) {
            return res.status(401).json({ status: 'error', message: 'Unauthorized: Telecaller ID required' });
        }

        const userName = telecaller?.name || telecaller?.fullName || req.body.userName || 'Telecaller';

        // 1. Find active break
        const [existing] = await db_1.default.query(
            "SELECT * FROM telecaller_breaks WHERE telecaller_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1",
            [telecallerId]
        );

        if (!existing || existing.length === 0) {
            return res.status(200).json({
                status: 'success',
                message: 'No active break found',
                onBreak: false
            });
        }

        const activeBreak = existing[0];

        // 2. End the break
        await db_1.default.query(
            "UPDATE telecaller_breaks SET end_time = NOW(), duration_seconds = TIMESTAMPDIFF(SECOND, start_time, NOW()), status = 'COMPLETED' WHERE id = ?",
            [activeBreak.id]
        );

        const [updatedRows] = await db_1.default.query("SELECT * FROM telecaller_breaks WHERE id = ?", [activeBreak.id]);
        const updatedBreak = updatedRows[0] || {};
        const durationMins = Math.ceil((updatedBreak.duration_seconds || 0) / 60);

        // 3. Log to telecaller_panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO telecaller_panel_logs (panel_user_id, user_name, action, new_status, remarks, created_at)
                 VALUES (?, ?, 'BREAK_END', 'AVAILABLE', ?, NOW())`,
                [telecallerId, userName, `Staff ended ${activeBreak.break_type} Break (Duration: ${durationMins} mins)`]
            );
        } catch (_) {}

        return res.status(200).json({
            status: 'success',
            message: 'Break ended successfully. Welcome back!',
            onBreak: false,
            data: updatedBreak
        });
    } catch (error) {
        console.error('[endBreak] error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to end break' });
    }
};
exports.endBreak = endBreak;

/**
 * 3. Get Break Status
 * GET /telecaller/break/status
 */
const getBreakStatus = async (req, res) => {
    try {
        await ensureTableExists();
        const telecaller = req.telecaller;
        const telecallerId = telecaller?.id || telecaller?.userId || req.query.telecallerId;
        if (!telecallerId) {
            return res.status(401).json({ status: 'error', message: 'Unauthorized' });
        }

        // Active break
        let [activeRows] = await db_1.default.query(
            `SELECT *, 
                    TIMESTAMPDIFF(SECOND, start_time, NOW()) as elapsed_seconds,
                    DATE_FORMAT(start_time, '%h:%i:%s %p') as start_time_formatted
             FROM telecaller_breaks 
             WHERE telecaller_id = ? AND status = 'ACTIVE' 
             ORDER BY id DESC LIMIT 1`,
            [telecallerId]
        );

        // Auto-close stale active breaks older than 8 hours (28,800s)
        if (activeRows && activeRows.length > 0 && Number(activeRows[0].elapsed_seconds || 0) > 28800) {
            await db_1.default.query(
                "UPDATE telecaller_breaks SET end_time = NOW(), duration_seconds = 3600, status = 'COMPLETED' WHERE id = ?",
                [activeRows[0].id]
            );
            activeRows = [];
        }

        // Today's total breaks
        const [statsRows] = await db_1.default.query(
            `SELECT COUNT(*) as total_count, COALESCE(SUM(duration_seconds), 0) as total_seconds 
             FROM telecaller_breaks 
             WHERE telecaller_id = ? AND start_time >= CURDATE() AND start_time < CURDATE() + INTERVAL 1 DAY`,
            [telecallerId]
        );

        const onBreak = activeRows && activeRows.length > 0;
        const currentBreak = onBreak ? activeRows[0] : null;
        const stats = statsRows[0] || { total_count: 0, total_seconds: 0 };

        return res.status(200).json({
            status: 'success',
            onBreak: Boolean(onBreak),
            currentBreak: currentBreak,
            todayStats: {
                totalCount: Number(stats.total_count || 0),
                totalSeconds: Number(stats.total_seconds || 0),
                totalMinutes: Math.round(Number(stats.total_seconds || 0) / 60)
            }
        });
    } catch (error) {
        console.error('[getBreakStatus] error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to get break status' });
    }
};
exports.getBreakStatus = getBreakStatus;

/**
 * 4. Get Break History
 * GET /telecaller/break/history
 */
const getBreakHistory = async (req, res) => {
    try {
        const telecaller = req.telecaller;
        const telecallerId = telecaller?.id || telecaller?.userId || req.query.telecallerId;
        if (!telecallerId) {
            return res.status(401).json({ status: 'error', message: 'Unauthorized' });
        }

        const [rows] = await db_1.default.query(
            `SELECT id, break_type, reason, start_time, end_time, duration_seconds, status, created_at,
                    DATE_FORMAT(start_time, '%h:%i:%s %p') as start_formatted,
                    DATE_FORMAT(end_time, '%h:%i:%s %p') as end_formatted
             FROM telecaller_breaks 
             WHERE telecaller_id = ? 
             ORDER BY id DESC LIMIT 30`,
            [telecallerId]
        );

        return res.status(200).json({
            status: 'success',
            data: rows || []
        });
    } catch (error) {
        console.error('[getBreakHistory] error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to fetch break history' });
    }
};
exports.getBreakHistory = getBreakHistory;
