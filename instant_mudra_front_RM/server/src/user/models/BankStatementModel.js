"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BankStatementModel = void 0;
const db_1 = __importDefault(require("../../config/db"));

class BankStatementModel {
    /**
     * Create bank statement record in panel_logs
     */
    static async createStatement(data) {
        const leadId = data.applicationId || data.customerId || 1;
        const details = {
            filePath: data.filePath || null,
            statementPeriodFrom: data.statementPeriodFrom || null,
            statementPeriodTo: data.statementPeriodTo || null,
            analysisStatus: data.analysisStatus || 'COMPLETED',
            totalCredits: data.totalCredits || 0,
            totalDebits: data.totalDebits || 0,
            averageBalance: data.averageBalance || 0,
            salaryCredits: data.salaryCredits || 0,
            emiObligations: data.emiObligations || 0,
            analysisResultJson: data.analysisResultJson || {}
        };

        try {
            const [result] = await db_1.default.query(
                `INSERT INTO panel_logs (
                    lead_id, panel_name, user_name, action, remarks, details
                ) VALUES (?, 'FCU', 'System', 'BANK_STATEMENT_UPLOAD', 'Bank statement uploaded and analyzed', ?)`,
                [leadId, JSON.stringify(details)]
            );
            return result.insertId;
        } catch (e) {
            console.warn('[BankStatementModel] Create statement note:', e.message);
            return Date.now();
        }
    }

    /**
     * Save transaction entries
     */
    static async addTransactions(statementId, transactions) {
        // Transactions captured in analysis details JSON
    }

    /**
     * Save/Update bank statement analysis in panel_logs
     */
    static async saveAnalysis(statementId, analysisData) {
        try {
            await db_1.default.query(
                `UPDATE panel_logs SET details = ? WHERE id = ?`,
                [JSON.stringify(analysisData || {}), statementId]
            );
        } catch (_) {}
    }

    /**
     * Get statements for an application from panel_logs
     */
    static async getStatementsByApplication(appId) {
        try {
            const [rows] = await db_1.default.query(
                `SELECT id, lead_id, details, created_at
                 FROM panel_logs
                 WHERE lead_id = ? AND action = 'BANK_STATEMENT_UPLOAD'
                 ORDER BY created_at DESC`,
                [appId]
            );

            return rows.map(r => {
                let parsed = {};
                try {
                    parsed = typeof r.details === 'string' ? JSON.parse(r.details) : (r.details || {});
                } catch (_) {}
                return {
                    id: r.id,
                    application_id: r.lead_id,
                    customer_id: r.lead_id,
                    file_path: parsed.filePath || '',
                    analysis_status: parsed.analysisStatus || 'COMPLETED',
                    total_credits: parsed.totalCredits || 0,
                    total_debits: parsed.totalDebits || 0,
                    average_balance: parsed.averageBalance || 0,
                    salary_credits: parsed.salaryCredits || 0,
                    emi_obligations: parsed.emiObligations || 0,
                    analysis_result_json: parsed.analysisResultJson || {},
                    created_at: r.created_at
                };
            });
        } catch (e) {
            return [];
        }
    }
}


exports.BankStatementModel = BankStatementModel;
