"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreditFcuModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const emailService_1 = require("../../utils/emailService");

class CreditFcuModel {
    // ==========================================
    // FCU (Fraud Control Unit) Operations
    // ==========================================

    /**
     * Get or create FCU case for a lead
     */
    static async getOrCreateFcuCase(leadId, assignedTo = null) {
        const [rows] = await db_1.default.query('SELECT * FROM leads WHERE id = ? LIMIT 1', [leadId]);
        if (rows.length > 0) return { id: leadId, application_id: leadId, status: rows[0].status };
        return { id: leadId, application_id: leadId, status: 'SENT_TO_CREDIT' };
    }

    /**
     * Update FCU status on lead and log to fcu_panel_logs
     */
    static async updateFcuCaseStatus(leadId, status, remarks = null, officerId = null) {
        const clean = String(status || '').toUpperCase().trim();
        let validStatus = 'SENT_TO_CREDIT';
        if (clean === 'FCU_APPROVED' || clean === 'APPROVED' || clean === 'COMPLETED' || clean === 'FCU_COMPLETED') {
            validStatus = 'PROCEED_TO_CAM';
        } else if (clean === 'SENT_TO_FIELDVERIFICATION' || clean === 'SENT_TO_FIELD_VERIFICATION' || clean === 'FCU_FIELD_VERIFICATION' || clean === 'FIELD_VERIFICATION') {
            validStatus = clean.includes('SENT_TO_FIELD') ? 'Sent_to_fieldverification' : 'FCU_FIELD_VERIFICATION';
        } else if (clean === 'WAIVE_FIELDVERIFICATION' || clean === 'WAIVE_FIELDVERIFICATIONL' || clean === 'FCU_FIELD_WAIVE' || clean === 'FIELD_WAIVE' || clean === 'WAIVED') {
            validStatus = clean.includes('WAIVE_FIELDVERIFICATION') ? (clean.endsWith('L') ? 'Waive_fieldverificationl' : 'Waive_fieldverification') : 'FCU_FIELD_WAIVE';
        } else if (clean === 'FI_COMPLETE' || clean === 'FI_COMPLETED' || clean === 'FI COMPLETED') {
            validStatus = 'Fi_complete';
        } else if (clean === 'SENT_TO_CREDIT_BY_FCU' || clean === 'SENT_TO_CREDIT') {
            validStatus = 'SENT_TO_CREDIT';
        } else if (clean === 'REJECTED' || clean === 'REJECT') {
            validStatus = 'REJECTED';
        } else {
            validStatus = 'SENT_TO_CREDIT';
        }

        await db_1.default.query(
            'UPDATE leads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [validStatus, leadId]
        );

        // Auto-assign credit officer strictly within the same branch if forwarded to Credit
        if (validStatus === 'SENT_TO_CREDIT_BY_FCU' || validStatus === 'SENT_TO_CREDIT') {
            try {
                const { TelecallerLeadModel } = require('../../telecaller/models/TelecallerLeadModel');
                if (TelecallerLeadModel && typeof TelecallerLeadModel.assignCreditOfficerByBranch === 'function') {
                    await TelecallerLeadModel.assignCreditOfficerByBranch(leadId, officerId);
                }
            } catch (assignErr) {
                console.warn('[CreditFcuModel] Error in assignCreditOfficerByBranch:', assignErr.message);
            }
        }

        let staffName = 'FCU Officer';
        if (officerId) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [officerId]);
                if (pu.length > 0) staffName = pu[0].name;
            } catch (_) {}
        }

        try {
            await db_1.default.query(
                `INSERT INTO fcu_panel_logs (
                    lead_id, panel_user_id, user_name, action,
                    verification_type, verification_status, new_status, remarks
                ) VALUES (?, ?, ?, 'FCU_STATUS_UPDATE', 'OVERALL', ?, ?, ?)`,
                [leadId, officerId || null, staffName, status, validStatus, remarks || `FCU status: ${status}`]
            );
        } catch (_) {}

        // Send rejection email if status is changed to REJECTED by FCU
        if (validStatus === 'REJECTED') {
            try {
                const [leadRows] = await db_1.default.query(
                    'SELECT l.*, u.email as user_email, u.name as user_name, u.first_name, u.last_name FROM leads l LEFT JOIN users u ON l.user_id = u.id WHERE l.id = ? LIMIT 1',
                    [leadId]
                );
                if (leadRows && leadRows.length > 0) {
                    const l = leadRows[0];
                    const userEmail = l.email || l.user_email;
                    if (userEmail) {
                        const customerName = l.name || l.user_name || l.first_name || 'Applicant';
                        const appId = l.lead_number || `FL-${String(leadId).padStart(6, '0')}`;
                        const reqAmount = l.loan_amount || 50000;
                        const appDate = l.created_at ? new Date(l.created_at).toLocaleDateString('en-IN') : null;
                        (0, emailService_1.sendApplicationRejectionEmail)(userEmail, appId, customerName, reqAmount, appDate, null).then(sent => {
                            console.log(`[FCU Rejection Email] 📧 Dispatched to ${userEmail} for lead #${leadId} (Result: ${sent})`);
                        }).catch(err => {
                            console.warn('[FCU Rejection Email Error]:', err.message);
                        });
                    }
                }
            } catch (emailErr) {
                console.warn('[FCU Rejection Email Query Error]:', emailErr.message);
            }
        }
    }

    /**
     * Add FCU verification item into fcu_panel_logs
     */
    static async addFcuVerification(leadId, data) {
        let staffName = 'FCU Officer';
        const officerId = data.verifiedBy || null;
        if (officerId) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [officerId]);
                if (pu.length > 0) staffName = pu[0].name;
            } catch (_) {}
        }

        const [result] = await db_1.default.query(
            `INSERT INTO fcu_panel_logs (
                lead_id, panel_user_id, user_name, action,
                verification_type, verification_status, remarks
            ) VALUES (?, ?, ?, 'VERIFICATION_CHECK', ?, ?, ?)`,
            [
                leadId,
                officerId,
                staffName,
                data.verificationType || 'DOCUMENT',
                data.verificationStatus || 'VERIFIED',
                data.remarks || `${data.verificationType || 'Check'} completed`
            ]
        );
        return result.insertId;
    }

    /**
     * Get FCU verifications for a lead
     */
    static async getFcuVerifications(leadId) {
        const [rows] = await db_1.default.query(
            `SELECT fpl.*, fpl.user_name as verified_by_name
             FROM fcu_panel_logs fpl
             WHERE fpl.lead_id = ?
             ORDER BY fpl.created_at DESC`,
            [leadId]
        );
        return rows;
    }

    // ==========================================
    // Credit Underwriting Operations
    // ==========================================

    /**
     * Get or create Credit Case for a lead
     */
    static async getOrCreateCreditCase(leadId, assignedTo = null) {
        const [rows] = await db_1.default.query('SELECT * FROM leads WHERE id = ? LIMIT 1', [leadId]);
        if (rows.length > 0) return { id: leadId, application_id: leadId, status: rows[0].status };
        return { id: leadId, application_id: leadId, status: 'SENT_TO_CREDIT' };
    }

    /**
     * Record a Credit Decision in credit_panel_logs and update leads
     */
    static async recordCreditDecision(creditCaseId, leadId, decisionData) {
        const actualLeadId = leadId || creditCaseId;
        const decision = decisionData.decision || 'APPROVED';
        const approvedAmount = decisionData.approvedAmount ? Number(decisionData.approvedAmount) : null;
        const riskGrade = decisionData.riskGrade || 'A';
        const remarks = decisionData.remarks || `Decision: ${decision}`;
        const decidedBy = decisionData.decidedBy || null;

        let staffName = 'Credit Manager';
        if (decidedBy) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [decidedBy]);
                if (pu.length > 0) staffName = pu[0].name;
            } catch (_) {}
        }

        const cleanDec = String(decision).toUpperCase().trim();
        let newLeadStatus = 'SENT_TO_CREDIT';
        if (cleanDec === 'APPROVED' || cleanDec === 'PROCEED_TO_CAM' || cleanDec === 'CREDIT_APPROVED') {
            newLeadStatus = 'PROCEED_TO_CAM';
        } else if (cleanDec === 'SENT_TO_FCU' || cleanDec === 'SENT_TO_FCU_BY_CREDIT') {
            newLeadStatus = 'SENT_TO_FCU_BY_CREDIT';
        } else if (cleanDec === 'SENT_TO_ACCOUNTS') {
            newLeadStatus = 'SENT_TO_ACCOUNTS';
        } else if (cleanDec === 'REJECTED' || cleanDec === 'REJECT') {
            newLeadStatus = 'REJECTED';
        }

        // Update leads table
        await db_1.default.query(
            `UPDATE leads SET
                approved_amount = COALESCE(?, approved_amount),
                status = ?,
                rejection_reason = CASE WHEN ? = 'REJECTED' THEN ? ELSE rejection_reason END,
                rejected_by = CASE WHEN ? = 'REJECTED' THEN ? ELSE rejected_by END,
                rejected_at = CASE WHEN ? = 'REJECTED' THEN CURRENT_TIMESTAMP ELSE rejected_at END,
                updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [approvedAmount, newLeadStatus, decision, remarks, decision, staffName, decision, actualLeadId]
        );

        // Record in credit_panel_logs
        const [result] = await db_1.default.query(
            `INSERT INTO credit_panel_logs (
                lead_id, panel_user_id, user_name, action,
                approved_amount, risk_grade, old_status, new_status, remarks
            ) VALUES (?, ?, ?, 'CREDIT_DECISION', ?, ?, 'SENT_TO_CREDIT', ?, ?)`,
            [
                actualLeadId,
                decidedBy,
                staffName,
                approvedAmount,
                riskGrade,
                newLeadStatus,
                remarks
            ]
        );

        // Send rejection email if status is changed to REJECTED by Credit Manager
        if (newLeadStatus === 'REJECTED') {
            try {
                const [leadRows] = await db_1.default.query(
                    'SELECT l.*, u.email as user_email, u.name as user_name, u.first_name, u.last_name FROM leads l LEFT JOIN users u ON l.user_id = u.id WHERE l.id = ? LIMIT 1',
                    [actualLeadId]
                );
                if (leadRows && leadRows.length > 0) {
                    const l = leadRows[0];
                    const userEmail = l.email || l.user_email;
                    if (userEmail) {
                        const customerName = l.name || l.user_name || l.first_name || 'Applicant';
                        const appId = l.lead_number || `FL-${String(actualLeadId).padStart(6, '0')}`;
                        const reqAmount = approvedAmount || l.loan_amount || 50000;
                        const appDate = l.created_at ? new Date(l.created_at).toLocaleDateString('en-IN') : null;
                        (0, emailService_1.sendApplicationRejectionEmail)(userEmail, appId, customerName, reqAmount, appDate, null).then(sent => {
                            console.log(`[Credit Rejection Email] 📧 Dispatched to ${userEmail} for lead #${actualLeadId} (Result: ${sent})`);
                        }).catch(err => {
                            console.warn('[Credit Rejection Email Error]:', err.message);
                        });
                    }
                }
            } catch (emailErr) {
                console.warn('[Credit Rejection Email Query Error]:', emailErr.message);
            }
        }

        return result.insertId;
    }

    /**
     * Add note to credit case in panel_notes
     */
    static async addCreditNote(leadId, userId, note) {
        let staffName = 'Credit Manager';
        if (userId) {
            try {
                const [pu] = await db_1.default.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [userId]);
                if (pu.length > 0) staffName = pu[0].name;
            } catch (_) {}
        }

        const [result] = await db_1.default.query(
            `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note)
             VALUES (?, ?, 'CREDIT', ?, ?)`,
            [leadId, userId || null, staffName, note || '']
        );
        return result.insertId;
    }

    /**
     * Get credit details and decisions
     */
    static async getCreditDetails(leadId) {
        const [leads] = await db_1.default.query('SELECT * FROM leads WHERE id = ? LIMIT 1', [leadId]);
        if (leads.length === 0) return null;

        const [decisions] = await db_1.default.query(
            `SELECT cpl.*, cpl.user_name as decided_by_name, cpl.action as decision
             FROM credit_panel_logs cpl
             WHERE cpl.lead_id = ?
             ORDER BY cpl.created_at DESC`,
            [leadId]
        );

        const [notes] = await db_1.default.query(
            `SELECT pn.*, pn.user_name as author_name 
             FROM panel_notes pn
             WHERE pn.lead_id = ? AND pn.panel_name = 'CREDIT'
             ORDER BY pn.created_at DESC`,
            [leadId]
        );

        return {
            case: leads[0],
            decisions,
            notes
        };
    }
}

exports.CreditFcuModel = CreditFcuModel;

