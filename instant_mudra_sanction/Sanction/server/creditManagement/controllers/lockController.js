"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveLocks = exports.lockHeartbeat = exports.releaseLock = exports.acquireLock = void 0;
const db_1 = __importDefault(require("../../config/db"));
/**
 * Acquire lock on a lead for a specific credit manager
 */
const acquireLock = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || req.body?.leadId || '').trim();
        const userName = String(req.body?.userName || req.user?.name || req.user?.fullName || '').trim();
        const userEmail = String(req.body?.userEmail || req.user?.email || '').trim();
        if (!leadId || !userName) {
            res.status(400).json({ status: 'error', message: 'leadId and userName are required' });
            return;
        }
        // Delete locks that have expired (no heartbeat for 3 minutes)
        await db_1.default.query(`DELETE FROM lead_locks WHERE last_heartbeat < NOW() - INTERVAL 3 MINUTE`);
        // Check if lead is currently locked
        const [existingLocks] = await db_1.default.query(`SELECT * FROM lead_locks WHERE lead_id = ?`, [leadId]);
        if (existingLocks.length > 0) {
            const currentLock = existingLocks[0];
            // If locked by someone else
            if (currentLock.user_name !== userName) {
                res.status(200).json({
                    status: 'locked_by_other',
                    isLocked: true,
                    isLockedByOther: true,
                    lockedBy: currentLock.user_name,
                    userEmail: currentLock.user_email,
                    lockedAt: currentLock.locked_at,
                    message: `Lead is currently being reviewed by ${currentLock.user_name}`
                });
                return;
            }
            // If locked by same user, refresh heartbeat
            await db_1.default.query(`UPDATE lead_locks SET last_heartbeat = NOW() WHERE lead_id = ? AND user_name = ?`, [leadId, userName]);
            res.status(200).json({
                status: 'success',
                isLocked: true,
                isLockedByOther: false,
                lockedBy: userName,
                message: 'Lock refreshed for user'
            });
            return;
        }
        // Create new lock
        await db_1.default.query(`INSERT INTO lead_locks (lead_id, user_name, user_email, locked_at, last_heartbeat) 
       VALUES (?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE 
       user_name = VALUES(user_name), 
       user_email = VALUES(user_email), 
       locked_at = NOW(), 
       last_heartbeat = NOW()`, [leadId, userName, userEmail || null]);
        res.status(200).json({
            status: 'success',
            isLocked: true,
            isLockedByOther: false,
            lockedBy: userName,
            message: 'Lock acquired successfully'
        });
    }
    catch (error) {
        console.error('acquireLock error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to acquire lock', error: error?.message });
    }
};
exports.acquireLock = acquireLock;
/**
 * Release lock on a lead
 */
const releaseLock = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || req.body?.leadId || '').trim();
        const userName = String(req.body?.userName || req.user?.name || req.user?.fullName || '').trim();
        if (!leadId || !userName) {
            res.status(400).json({ status: 'error', message: 'leadId and userName are required' });
            return;
        }
        await db_1.default.query(`DELETE FROM lead_locks WHERE lead_id = ? AND user_name = ?`, [leadId, userName]);
        res.status(200).json({
            status: 'success',
            message: 'Lock released successfully'
        });
    }
    catch (error) {
        console.error('releaseLock error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to release lock' });
    }
};
exports.releaseLock = releaseLock;
/**
 * Send heartbeat for active lock
 */
const lockHeartbeat = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || req.body?.leadId || '').trim();
        const userName = String(req.body?.userName || req.user?.name || req.user?.fullName || '').trim();
        if (!leadId || !userName) {
            res.status(400).json({ status: 'error', message: 'leadId and userName are required' });
            return;
        }
        const [result] = await db_1.default.query(`UPDATE lead_locks SET last_heartbeat = NOW() WHERE lead_id = ? AND user_name = ?`, [leadId, userName]);
        if (result.affectedRows === 0) {
            // Re-acquire lock if deleted by expiration
            await db_1.default.query(`INSERT INTO lead_locks (lead_id, user_name, locked_at, last_heartbeat) 
         VALUES (?, ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE user_name = VALUES(user_name), last_heartbeat = NOW()`, [leadId, userName]);
        }
        res.status(200).json({ status: 'success', message: 'Heartbeat updated' });
    }
    catch (error) {
        console.error('lockHeartbeat error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to update lock heartbeat' });
    }
};
exports.lockHeartbeat = lockHeartbeat;
/**
 * Get all active locks (active within last 3 minutes)
 */
const getActiveLocks = async (_req, res) => {
    try {
        // Delete expired locks
        await db_1.default.query(`DELETE FROM lead_locks WHERE last_heartbeat < NOW() - INTERVAL 3 MINUTE`);
        const [rows] = await db_1.default.query(`SELECT lead_id, user_name, user_email, DATE_FORMAT(locked_at, '%H:%i:%s') as locked_at_time FROM lead_locks`);
        const locksMap = {};
        rows.forEach((row) => {
            locksMap[row.lead_id] = {
                leadId: row.lead_id,
                lockedBy: row.user_name,
                lockedAt: row.locked_at_time,
            };
        });
        res.status(200).json({
            status: 'success',
            data: locksMap
        });
    }
    catch (error) {
        console.error('getActiveLocks error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch active locks' });
    }
};
exports.getActiveLocks = getActiveLocks;
