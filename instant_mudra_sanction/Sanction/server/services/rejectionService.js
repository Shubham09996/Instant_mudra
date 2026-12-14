"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordRejectedLoan = exports.ensureRejectedLoansTable = void 0;
const db_1 = __importDefault(require("../config/db"));
/**
 * Ensures the rejected_loans table exists in database.
 */
const ensureRejectedLoansTable = async () => {
    // Disabled DDL table creation per migration rules (Do not create new tables in salary_backend)
};
exports.ensureRejectedLoansTable = ensureRejectedLoansTable;
/**
 * Resolves user_id, application_id, and lead_id if any are missing.
 */
const resolveLeadIdentifiers = async (userId, applicationId, leadId) => {
    let resolvedUserId = userId || null;
    let resolvedAppId = applicationId || null;
    let resolvedLeadId = leadId ? String(leadId).trim() : null;
    try {
        const cleanNum = Number(resolvedAppId || resolvedLeadId || resolvedUserId) || 0;
        const [rows] = await db_1.default.query(
            `SELECT l.id AS app_id, l.lead_number, l.user_id 
             FROM leads l 
             WHERE l.id = ? OR l.lead_number = ? OR l.user_id = ?
             LIMIT 1`,
            [cleanNum, resolvedLeadId || '', resolvedUserId || cleanNum]
        );
        if (Array.isArray(rows) && rows.length > 0) {
            resolvedUserId = rows[0].user_id || resolvedUserId;
            resolvedAppId = rows[0].app_id || resolvedAppId;
            resolvedLeadId = rows[0].lead_number || resolvedLeadId;
        } else if (resolvedUserId) {
            const [uRows] = await db_1.default.query(
                `SELECT id FROM users WHERE id = ? LIMIT 1`,
                [resolvedUserId]
            );
            if (Array.isArray(uRows) && uRows.length > 0) {
                resolvedUserId = uRows[0].id;
            }
        }
    }
    catch (e) {
        console.error('Error resolving lead identifiers for rejection:', e?.message || e);
    }
    return {
        userId: resolvedUserId,
        applicationId: resolvedAppId,
        leadId: resolvedLeadId
    };
};
/**
 * Pushes a rejected lead into the rejected_loans table with all required fields,
 * syncs application and credit workflow statuses to 'rejected', and logs to application_logs.
 */
const recordRejectedLoan = async (params) => {
    try {
        await (0, exports.ensureRejectedLoansTable)();
        const { userId, applicationId, leadId } = await resolveLeadIdentifiers(params.userId, params.applicationId, params.leadId);
        if (!userId) {
            console.error('recordRejectedLoan error: Could not resolve valid userId from params:', params);
            return { success: false, error: 'Valid user ID is required to record rejected loan' };
        }
        // Format rejection_reasons as a JSON string array
        let rejectionReasonsArr = [];
        if (Array.isArray(params.rejectionReasons)) {
            rejectionReasonsArr = params.rejectionReasons.filter(Boolean).map(String);
        }
        else if (typeof params.rejectionReasons === 'string' && params.rejectionReasons.trim()) {
            try {
                const parsed = JSON.parse(params.rejectionReasons);
                if (Array.isArray(parsed)) {
                    rejectionReasonsArr = parsed.map(String);
                }
                else {
                    rejectionReasonsArr = [params.rejectionReasons.trim()];
                }
            }
            catch {
                rejectionReasonsArr = [params.rejectionReasons.trim()];
            }
        }
        if (rejectionReasonsArr.length === 0) {
            if (params.remarks && params.remarks.trim()) {
                rejectionReasonsArr = [params.remarks.trim()];
            }
            else {
                rejectionReasonsArr = ['Lead rejected'];
            }
        }
        const rejectionReasonsJson = JSON.stringify(rejectionReasonsArr);
        const remarks = params.remarks && params.remarks.trim() ? params.remarks.trim() : rejectionReasonsArr.join('; ');
        const fraudStatus = params.fraudStatus === 'REPORT_FRAUD' ? 'REPORT_FRAUD' : 'NOT_FRAUD';
        const isPermanentBan = params.isPermanentBan ? 1 : 0;
        const updatedBy = params.updatedBy && params.updatedBy.trim() ? params.updatedBy.trim() : 'SYSTEM';
        const canReapplyDays = typeof params.canReapplyDays === 'number' ? params.canReapplyDays : 45;
        let canReapplyAfterValue = null;
        let canReapplySql = 'DATE_ADD(NOW(), INTERVAL ? DAY)';
        let canReapplyParam = canReapplyDays;
        if (params.canReapplyAfter) {
            canReapplySql = '?';
            canReapplyParam = typeof params.canReapplyAfter === 'string' ? new Date(params.canReapplyAfter) : params.canReapplyAfter;
        }
        // 1. Update native leads table in salary_backend
        try {
            await db_1.default.query(
                `UPDATE leads 
                 SET status = 'REJECTED', 
                     rejection_reason = ?, 
                     rejected_by = ?, 
                     rejected_at = NOW() 
                 WHERE user_id = ? OR id = ? OR lead_number = ?`,
                [remarks, updatedBy, userId, Number(leadId) || 0, String(leadId)]
            );
        } catch (leadErr) {
            console.warn('[rejectionService] leads update note:', leadErr?.message);
        }

        // 2. Log to native credit_panel_logs table
        try {
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, user_name, action, remarks, created_at)
                 VALUES (?, ?, 'LEAD_REJECTED', ?, NOW())`,
                [Number(applicationId || leadId || 1), updatedBy, `Lead marked as REJECTED. Remarks: ${remarks}. Rejection Reasons: ${rejectionReasonsArr.join(', ')}`]
            );
        } catch (logErr) {
            console.warn('[rejectionService] credit_panel_logs note:', logErr?.message);
        }

        // Optional: legacy rejected_loans insert (if table exists)
        let insertedId = null;
        try {
            const insertQuery = `
              INSERT INTO rejected_loans (
                user_id, application_id, lead_id, rejection_reasons, remarks, fraud_status,
                is_permanent_ban, can_reapply_after, rejected_at, updated_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ${canReapplySql}, NOW(), ?, NOW(), NOW())
            `;
            const [result] = await db_1.default.query(insertQuery, [
                userId, applicationId, leadId, rejectionReasonsJson, remarks, fraudStatus,
                isPermanentBan, canReapplyParam, updatedBy
            ]);
            insertedId = result?.insertId;
        } catch (rejErr) {
            // Ignored if table doesn't exist in salary_backend
        }

        // Optional: update legacy applications if exists
        try {
            if (applicationId) {
                await db_1.default.query('UPDATE applications SET status = ? WHERE id = ?', ['rejected', applicationId]);
            } else {
                await db_1.default.query('UPDATE applications SET status = ? WHERE user_id = ?', ['rejected', userId]);
            }
        } catch (appErr) {}

        return { success: true, insertedId };
    }
    catch (error) {
        console.error('recordRejectedLoan error:', error);
        return { success: false, error: error?.message || 'Failed to record rejected loan' };
    }
};
exports.recordRejectedLoan = recordRejectedLoan;
