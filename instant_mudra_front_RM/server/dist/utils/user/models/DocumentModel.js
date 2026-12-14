"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const fileStorageService_1 = require("../../services/fileStorageService");
class DocumentModel {
    static async saveDocument(data) {
        const pool = db_1.default;
        const cleanUserId = String(data.customerId || data.userId || '0').replace(/\D/g, '') || String(data.customerId || data.userId);
        const leadId = data.leadId || `GP-LEAD-${cleanUserId}`;
        const docType = data.documentType || data.docType || 'OTHER';
        const fileName = data.storedFilename || data.fileName || data.file_name;
        const filePath = data.storagePath || data.filePath || data.url || `/customer_documents/${fileName}`;
        const filePassword = data.filePassword || null;
        const uploadedBy = data.uploadedBy || 'Customer';
        const verificationStatus = data.verificationStatus || 'VERIFIED';
        try {
            const [res] = await pool.query(`INSERT INTO customer_documents (
          user_id, lead_id, doc_type, file_name, file_path, file_password,
          uploaded_by, panel_verification_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [cleanUserId, leadId, docType, fileName, filePath, filePassword, uploadedBy, verificationStatus]);
            return res;
        }
        catch (err) {
            console.warn('[DocumentModel] DB insert note:', err?.message);
            return null;
        }
    }
    static async getDocuments(userId, applicationId) {
        return fileStorageService_1.FileStorageService.listCustomerDocuments([String(userId)]);
    }
    static async verifyDocument(docId, verifiedBy, status, remarks) {
        const pool = db_1.default;
        try {
            await pool.query(`UPDATE customer_documents 
         SET panel_verification_status = ?, verified_by = ?, panel_verified_by = ?, rejection_reason = ? 
         WHERE id = ?`, [status, verifiedBy, verifiedBy, status === 'REJECTED' ? remarks : null, docId]);
        }
        catch (e) {
            console.warn('[DocumentModel] verifyDocument error:', e?.message);
        }
    }
    static async deleteDocument(docId, customerId) {
        const pool = db_1.default;
        try {
            await pool.query('DELETE FROM customer_documents WHERE id = ?', [docId]);
            await pool.query('DELETE FROM panel_logs WHERE id = ?', [docId]);
        }
        catch (_) { }
    }
    static async saveCreditReport(userId, score, totalAccounts, activeAccounts, reportUrl, pdfPath, apiResponse) {
        const pool = db_1.default;
        const cleanUserId = String(userId || '0').replace(/\D/g, '') || String(userId);
        const scoreVal = score !== null && score !== undefined && !isNaN(Number(score)) ? Number(score) : null;
        const respStr = typeof apiResponse === 'string' ? apiResponse : (apiResponse ? JSON.stringify(apiResponse) : null);
        const pdf = pdfPath || reportUrl || null;
        const repUrl = reportUrl || pdfPath || null;
        const total = totalAccounts || 0;
        const active = activeAccounts || 0;
        try {
            const [existing] = await pool.query('SELECT id FROM credit_report_details WHERE user_id = ? ORDER BY id DESC LIMIT 1', [cleanUserId]);
            const [ownLead] = await pool.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [cleanUserId]);
            const numericLeadId = (ownLead && ownLead.length > 0) ? ownLead[0].id : null;
            if (existing && existing.length > 0) {
                await pool.query(`UPDATE credit_report_details 
           SET score = COALESCE(?, score),
               cibil_score = COALESCE(?, cibil_score),
               total_accounts = COALESCE(?, total_accounts),
               active_accounts = COALESCE(?, active_accounts),
               report_url = COALESCE(?, report_url),
               cibil_pdf_url = COALESCE(?, cibil_pdf_url),
               report_pdf_path = COALESCE(?, report_pdf_path),
               report_data = COALESCE(?, report_data),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`, [scoreVal, scoreVal, total, active, repUrl, pdf, pdf, respStr, existing[0].id]);
            }
            else {
                await pool.query(`INSERT INTO credit_report_details (
            user_id, lead_id, bureau, score, cibil_score,
            total_accounts, active_accounts, report_url, cibil_pdf_url, report_pdf_path, report_data
          ) VALUES (?, ?, 'CIBIL', ?, ?, ?, ?, ?, ?, ?, ?)`, [cleanUserId, numericLeadId, scoreVal, scoreVal, total, active, repUrl, pdf, pdf, respStr]);
            }
            if (scoreVal !== null) {
                await pool.query('UPDATE leads SET cibil_score = ? WHERE user_id = ? OR lead_number = ?', [scoreVal, cleanUserId, String(userId)]);
            }
        }
        catch (err) {
            console.warn('[DocumentModel] saveCreditReport error:', err?.message);
        }
    }
    static async updateCreditReportAi(userId, aiData = {}) {
        const pool = db_1.default;
        const cleanUserId = String(userId || '0').replace(/\D/g, '') || String(userId);
        try {
            const [cols] = await pool.query('SHOW COLUMNS FROM credit_report_details');
            const validCols = new Set((cols || []).map((c) => c.Field));
            const fields = [];
            const values = [];
            for (const [key, val] of Object.entries(aiData)) {
                if (validCols.has(key)) {
                    fields.push(`${key} = ?`);
                    values.push(val);
                }
            }
            if (fields.length > 0) {
                const [existing] = await pool.query('SELECT id FROM credit_report_details WHERE user_id = ? ORDER BY id DESC LIMIT 1', [cleanUserId]);
                if (existing && existing.length > 0) {
                    values.push(existing[0].id);
                    await pool.query(`UPDATE credit_report_details SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, values);
                }
                else {
                    const [ownLead] = await pool.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [cleanUserId]);
                    const numericLeadId = (ownLead && ownLead.length > 0) ? ownLead[0].id : null;
                    const insertObj = { user_id: cleanUserId, lead_id: numericLeadId, bureau: 'CIBIL', ...aiData };
                    const insFields = Object.keys(insertObj).filter(k => validCols.has(k) || k === 'user_id' || k === 'lead_id');
                    const placeholders = insFields.map(() => '?').join(', ');
                    const insVals = insFields.map(k => insertObj[k]);
                    await pool.query(`INSERT INTO credit_report_details (${insFields.join(', ')}) VALUES (${placeholders})`, insVals);
                }
            }
        }
        catch (err) {
            console.warn('[DocumentModel] updateCreditReportAi error:', err?.message);
        }
    }
}
exports.DocumentModel = DocumentModel;
exports.default = DocumentModel;
