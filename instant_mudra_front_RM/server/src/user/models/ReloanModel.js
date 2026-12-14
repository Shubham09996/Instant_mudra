"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReloanModel = void 0;

const db_1 = __importDefault(require("../../config/db"));

class ReloanModel {
    /**
     * Create or apply for a Reloan.
     * Inserts into `reloans` table and updates the customer's existing `leads` record directly to avoid duplicate lead rows.
     */
    static async applyReloan(customerId, reloanData = {}) {
        const cleanUserId = Number(customerId);
        let reloanCycle = 'R1';
        let previousLoanId = null;
        let previousApprovedAmount = null;

        // 1. Determine cycle from closed loans
        try {
            const [closedLoans] = await db_1.default.query(
                `SELECT id, principal_amount, total_payable FROM loans WHERE user_id = ? AND status = 'CLOSED' ORDER BY id DESC`,
                [cleanUserId]
            );
            const closedCount = Array.isArray(closedLoans) ? closedLoans.length : 0;
            const cycleNum = Math.max(1, closedCount);
            reloanCycle = `R${cycleNum}`;
            if (closedLoans.length > 0) {
                previousLoanId = closedLoans[0].id;
                previousApprovedAmount = closedLoans[0].principal_amount;
            }
        } catch (_) {}

        // Also check previous entries in reloans table to increment properly
        try {
            const [existingReloans] = await db_1.default.query(
                `SELECT reloan_cycle FROM reloans WHERE user_id = ? ORDER BY id DESC`,
                [cleanUserId]
            );
            if (Array.isArray(existingReloans) && existingReloans.length > 0) {
                const maxExisting = existingReloans.reduce((acc, l) => {
                    const match = String(l.reloan_cycle || '').match(/^R(\d+)$/i);
                    return match ? Math.max(acc, parseInt(match[1], 10)) : acc;
                }, 0);
                if (maxExisting >= 1) {
                    reloanCycle = `R${maxExisting + 1}`;
                }
            }
        } catch (_) {}

        // Fetch user info from users table
        let userRow = null;
        try {
            const [uRows] = await db_1.default.query('SELECT * FROM users WHERE id = ? LIMIT 1', [cleanUserId]);
            if (uRows.length > 0) userRow = uRows[0];
        } catch (_) {}

        const requestedAmount = Number(reloanData.requestedAmount || reloanData.loanAmount || reloanData.reloanAmount || previousApprovedAmount || 50000);
        const requestedTenure = Number(reloanData.tenureDays || reloanData.requestedTenureDays || 30);

        const userName = userRow?.name || `${userRow?.first_name || ''} ${userRow?.last_name || ''}`.trim() || 'Applicant';
        const userMobile = userRow?.mobile_number || userRow?.phone || '';
        const userEmail = userRow?.email || null;
        const userPan = userRow?.pan_number || null;
        const monthlyIncome = Number(reloanData.monthlyIncome || userRow?.monthly_income || 0);
        const employerName = reloanData.employerName || reloanData.companyName || userRow?.employer_name || null;
        const employmentType = reloanData.employmentType || userRow?.employment_type || 'Salaried';

        const ref1 = reloanData.reference1 || {};
        const ref2 = reloanData.reference2 || {};
        const ref1Name = reloanData.reference1Name || ref1.name || userRow?.reference1_name || null;
        const ref1Phone = (reloanData.reference1Phone || ref1.phone || ref1.mobile || userRow?.reference1_phone || '').replace(/\D/g, '').slice(-10);
        const ref1Rel = reloanData.reference1Relation || ref1.relation || ref1.relationship || userRow?.reference1_relation || 'Friend';
        const ref2Name = reloanData.reference2Name || ref2.name || userRow?.reference2_name || null;
        const ref2Phone = (reloanData.reference2Phone || ref2.phone || ref2.mobile || userRow?.reference2_phone || '').replace(/\D/g, '').slice(-10);
        const ref2Rel = reloanData.reference2Relation || ref2.relation || ref2.relationship || userRow?.reference2_relation || 'Colleague';

        const selfieUrl = reloanData.selfieUrl || null;
        const latitude = reloanData.latitude ? String(reloanData.latitude) : null;
        const longitude = reloanData.longitude ? String(reloanData.longitude) : null;

        // 2. Find customer's existing primary Lead in `leads` table
        let targetLeadId = null;
        let leadNumber = null;

        const [leadRows] = await db_1.default.query(
            `SELECT id, lead_number FROM leads WHERE user_id = ? ORDER BY id ASC LIMIT 1`,
            [cleanUserId]
        );

        const randNum = Math.floor(100000 + Math.random() * 900000);
        if (Array.isArray(leadRows) && leadRows.length > 0) {
            targetLeadId = leadRows[0].id;
            leadNumber = leadRows[0].lead_number;
        } else {
            leadNumber = `LEAD-${randNum}`;
            const appNo = `APP-${cleanUserId}-${reloanCycle}`;
            const leadRefNo = `BLP1MP0${cleanUserId}${reloanCycle}`;

            const [leadInsertRes] = await db_1.default.query(
                `INSERT INTO leads (
                    lead_number, application_no, lead_reference_no, user_id, name, mobile, email, pan_number,
                    monthly_income, requested_amount, loan_purpose, status, current_stage, credit_status,
                    source, priority, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Personal / Reloan', 'SENT_TO_SANCTION', 'SENT_TO_SANCTION', 'APPROVED', 'Reloan Portal', 'HIGH', NOW(), NOW())`,
                [leadNumber, appNo, leadRefNo, cleanUserId, userName, userMobile, userEmail, userPan, monthlyIncome, requestedAmount]
            );
            targetLeadId = leadInsertRes.insertId;
        }

        const reloanNumber = leadNumber || (targetLeadId ? `APP-${targetLeadId}` : `APP-${cleanUserId}-${reloanCycle}`);

        // 3. Insert detailed reloan application into `reloans` table
        const [reloanInsertRes] = await db_1.default.query(
            `INSERT INTO reloans (
                reloan_number, lead_id, user_id, previous_loan_id, reloan_cycle,
                requested_amount, approved_amount, tenure_days, interest_rate, overdue_interest_rate,
                status, current_stage, employment_type, employer_name, monthly_income,
                reference1_name, reference1_phone, reference1_relation,
                reference2_name, reference2_phone, reference2_relation,
                selfie_url, latitude, longitude, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1.00, 2.00, 'SENT_TO_SANCTION', 'SENT_TO_SANCTION', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [
                reloanNumber,
                targetLeadId,
                cleanUserId,
                previousLoanId,
                reloanCycle,
                requestedAmount,
                requestedAmount,
                requestedTenure,
                employmentType,
                employerName,
                monthlyIncome,
                ref1Name,
                ref1Phone,
                ref1Rel,
                ref2Name,
                ref2Phone,
                ref2Rel,
                selfieUrl,
                latitude,
                longitude
            ]
        );

        const newReloanId = reloanInsertRes.insertId;

        // 4. Update the primary `leads` row with reloan indicators (avoiding duplicates)
        await db_1.default.query(
            `UPDATE leads SET 
                is_reloan = 1,
                reloan_cycle = ?,
                previous_loan_id = ?,
                reloan_amount = ?,
                requested_amount = ?,
                current_reloan_id = ?,
                status = 'SENT_TO_SANCTION',
                current_stage = 'SENT_TO_SANCTION',
                credit_status = 'APPROVED',
                monthly_income = ?,
                updated_at = NOW()
             WHERE id = ?`,
            [
                reloanCycle,
                previousLoanId,
                requestedAmount,
                requestedAmount,
                newReloanId,
                monthlyIncome,
                targetLeadId
            ]
        );

        // 5. Update users profile table
        try {
            const userUpdates = {};
            if (monthlyIncome) userUpdates.monthly_income = monthlyIncome;
            if (employerName) userUpdates.employer_name = employerName;
            if (employmentType) userUpdates.employment_type = employmentType;
            if (ref1Name) userUpdates.reference1_name = ref1Name;
            if (ref1Phone) userUpdates.reference1_phone = ref1Phone;
            if (ref1Rel) userUpdates.reference1_relation = ref1Rel;
            if (ref2Name) userUpdates.reference2_name = ref2Name;
            if (ref2Phone) userUpdates.reference2_phone = ref2Phone;
            if (ref2Rel) userUpdates.reference2_relation = ref2Rel;
            if (selfieUrl) userUpdates.selfie_url = selfieUrl;
            if (latitude) userUpdates.latitude = latitude;
            if (longitude) userUpdates.longitude = longitude;

            if (Object.keys(userUpdates).length > 0) {
                const setClauses = Object.keys(userUpdates).map(k => `${k} = ?`).join(', ');
                const values = [...Object.values(userUpdates), cleanUserId];
                await db_1.default.query(`UPDATE users SET ${setClauses} WHERE id = ?`, values);
            }
        } catch (uErr) {
            console.warn('[ReloanModel] user update note:', uErr?.message);
        }

        // 6. Record in panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO panel_logs (lead_id, panel_name, user_name, action, old_status, new_status, remarks, details)
                 VALUES (?, 'SANCTION', 'System Reloan Engine', 'RELOAN_APPLICATION_SUBMITTED', 'CLOSED', 'SENT_TO_SANCTION', ?, ?)`,
                [
                    targetLeadId,
                    `Pre-approved Reloan (${reloanCycle}) of ₹${requestedAmount} recorded in reloans table (ID: ${newReloanId}) and routed directly to Sanction queue (Credit review bypassed)`,
                    JSON.stringify({ reloanId: newReloanId, reloanNumber, reloanCycle, requestedAmount, requestedTenure, previousLoanId, leadId: targetLeadId })
                ]
            );
        } catch (_) {}

        return {
            id: targetLeadId,
            lead_id: targetLeadId,
            lead_number: leadNumber,
            reloan_id: newReloanId,
            reloan_number: reloanNumber,
            reloan_cycle: reloanCycle,
            reloan_amount: requestedAmount,
            status: 'SENT_TO_SANCTION',
            current_stage: 'SENT_TO_SANCTION',
            user_id: cleanUserId
        };
    }

    /**
     * Get all reloans for a user
     */
    static async getReloansByUserId(userId) {
        const [rows] = await db_1.default.query(
            `SELECT r.*, l.lead_number, l.status as lead_status, l.current_stage as lead_stage
             FROM reloans r
             LEFT JOIN leads l ON r.lead_id = l.id
             WHERE r.user_id = ?
             ORDER BY r.id DESC`,
            [Number(userId)]
        );
        return rows;
    }

    /**
     * Get all reloans for a lead
     */
    static async getReloansByLeadId(leadId) {
        const [rows] = await db_1.default.query(
            `SELECT * FROM reloans WHERE lead_id = ? ORDER BY id DESC`,
            [Number(leadId)]
        );
        return rows;
    }

    /**
     * Get single reloan by ID
     */
    static async getReloanById(reloanId) {
        const [rows] = await db_1.default.query(
            `SELECT * FROM reloans WHERE id = ? LIMIT 1`,
            [Number(reloanId)]
        );
        return rows[0] || null;
    }
}

exports.ReloanModel = ReloanModel;
exports.default = ReloanModel;
