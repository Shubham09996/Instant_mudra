"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RejectedLoanModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const ApplicationModel_1 = require("./ApplicationModel");

class RejectedLoanModel {
    /**
     * Record rejection on application
     */
    static async recordRejection(data) {
        const customerId = data.userId || data.customerId;
        const reasons = data.rejectionReasons || [];
        const reasonText = Array.isArray(reasons) ? reasons.join('; ') : String(reasons);
        const remarks = data.remarks ? `${reasonText} - Remarks: ${data.remarks}` : reasonText;

        const latestApp = data.applicationId ? await ApplicationModel_1.ApplicationModel.getApplicationById(data.applicationId) : await ApplicationModel_1.ApplicationModel.getLatestApplication(customerId);
        if (latestApp) {
            await ApplicationModel_1.ApplicationModel.updateApplicationStatus(
                latestApp.id,
                'REJECTED',
                null,
                remarks
            );
            await ApplicationModel_1.ApplicationModel.updateApplicationDetails(latestApp.id, {
                rejectionReason: remarks
            });
        }
    }

    /**
     * Get rejection details for a customer
     */
    static async getRejectionByUserId(userId) {
        const [rows] = await db_1.default.query(
            `SELECT l.id as application_id, l.rejection_reason, l.status, l.rejected_at, l.rejected_by
             FROM leads l
             WHERE (l.user_id = ? OR l.id = ?) AND l.status = 'REJECTED'
             ORDER BY l.updated_at DESC LIMIT 1`,
            [userId, userId]
        );
        if (rows.length === 0) return null;
        const row = rows[0];
        return {
            id: row.application_id,
            status: 'REJECTED',
            rejection_reasons: [row.rejection_reason || 'Application rejected'],
            remarks: row.rejection_reason,
            fraud_status: 'NOT_FRAUD',
            is_permanent_ban: 0,
            rejected_at: row.rejected_at
        };
    }

    /**
     * Update fraud status on application
     */
    static async updateFraudStatus(userId, fraudStatus, remarks, updatedBy = 'TELECALLER') {
        const latestApp = await ApplicationModel_1.ApplicationModel.getLatestApplication(userId);
        if (latestApp) {
            const reason = `Fraud Status: ${fraudStatus} - ${remarks || ''}`;
            await ApplicationModel_1.ApplicationModel.updateApplicationStatus(
                latestApp.id,
                'REJECTED',
                null,
                reason
            );
            await db_1.default.query(
                'UPDATE leads SET rejected_by = ?, rejection_reason = ?, rejected_at = CURRENT_TIMESTAMP WHERE id = ?',
                [updatedBy, reason, latestApp.id]
            );
        }
    }

    static async updateRemarks(userId, remarks, updatedBy = 'TELECALLER') {
        const latestApp = await ApplicationModel_1.ApplicationModel.getLatestApplication(userId);
        if (latestApp) {
            await ApplicationModel_1.ApplicationModel.addNote(latestApp.id, null, updatedBy, remarks);
        }
    }

    static async getRejectionStats() {
        const [rows] = await db_1.default.query(
            "SELECT COUNT(id) as total FROM leads WHERE status = 'REJECTED'"
        );
        return {
            total: rows[0]?.total || 0,
            reasonCounts: {}
        };
    }


    static async hasRejectionWhatsAppSent(userId) {
        return false;
    }

    static async markRejectionWhatsAppSent(userId) {
        // No-op
    }
}

exports.RejectedLoanModel = RejectedLoanModel;
