"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const fileStorageService_1 = require("../../services/fileStorageService");
const creditReportHelper_1 = require("../../utils/creditReportHelper");
class DocumentModel {
    static isUidaiAadhaarPhoto(rawType, fileName, uploadedBy) {
        const combined = `${rawType || ''} ${fileName || ''}`.toLowerCase();
        if (combined.includes('front') ||
            combined.includes('back') ||
            combined.includes('aadhaar_card') ||
            combined.includes('aadhar_card') ||
            combined.includes('.pdf')) {
            return false;
        }
        if (combined.includes('aadhaar_photo') ||
            combined.includes('aadhar_photo') ||
            combined.includes('uidai_photo') ||
            combined.includes('aadhaar photo') ||
            combined.includes('uidai_selfie') ||
            combined.includes('uidai selfie')) {
            return true;
        }
        const ub = String(uploadedBy || '').trim().toUpperCase();
        return ub === 'UIDAI' && !combined.includes('card');
    }
    static async saveDocument(data) {
        const pool = db_1.default;
        const rawUserId = data.customerId || data.userId;
        const cleanUserId = String(rawUserId || '0').replace(/\D/g, '') || String(rawUserId || '0');
        const numericUserId = (0, creditReportHelper_1.toPositiveInt)(cleanUserId);
        const leadId = data.leadId || `GP-LEAD-${cleanUserId}`;
        const docType = data.documentType || data.docType || 'OTHER';
        const fileName = data.storedFilename || data.fileName || data.file_name;
        const filePath = data.storagePath || data.filePath || data.url || `/customer_documents/${fileName}`;
        const filePassword = data.filePassword || null;
        const uploadedBy = data.uploadedBy || 'Customer';
        const verificationStatus = data.verificationStatus || 'VERIFIED';
        try {
            // Singleton upsert for UIDAI Aadhaar Photo so retries/re-verifications never create duplicate rows
            if (this.isUidaiAadhaarPhoto(docType, fileName, uploadedBy)) {
                const whereParts = [];
                const params = [];
                if (numericUserId) {
                    whereParts.push('user_id = ?');
                    params.push(numericUserId);
                }
                if (leadId) {
                    whereParts.push('(lead_id = ? AND (user_id IS NULL OR user_id = 0' + (numericUserId ? ' OR user_id = ?' : '') + '))');
                    params.push(leadId);
                    if (numericUserId)
                        params.push(numericUserId);
                }
                if (whereParts.length > 0) {
                    const [existingRows] = await pool.query(`SELECT id FROM customer_documents
             WHERE (${whereParts.join(' OR ')})
               AND (
                 UPPER(COALESCE(doc_type, '')) IN ('AADHAAR_PHOTO', 'AADHAR_PHOTO', 'AADHAAR PHOTO', 'UIDAI_PHOTO', 'AADHAR UIDAI SELFIE', 'AADHAAR PHOTO (UIDAI)')
                 OR LOWER(COALESCE(file_name, '')) LIKE '%aadhaar_photo%'
                 OR (UPPER(COALESCE(uploaded_by, '')) = 'UIDAI' AND LOWER(COALESCE(file_name, '')) NOT LIKE '%front%' AND LOWER(COALESCE(file_name, '')) NOT LIKE '%back%' AND LOWER(COALESCE(file_name, '')) NOT LIKE '%card%')
               )
             ORDER BY id DESC LIMIT 1`, params);
                    if (Array.isArray(existingRows) && existingRows.length > 0 && existingRows[0]?.id) {
                        await pool.query(`UPDATE customer_documents
               SET doc_type = ?, file_name = ?, file_path = ?, file_password = ?, uploaded_by = ?, panel_verification_status = ?
               WHERE id = ?`, [docType, fileName, filePath, filePassword, uploadedBy, verificationStatus, existingRows[0].id]);
                        return { insertId: existingRows[0].id, affectedRows: 1, updated: true };
                    }
                }
            }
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
    static async getDocumentsByCustomerId(customerId, applicationId) {
        return this.getDocuments(customerId, applicationId);
    }
    static async getDocumentById(docId) {
        const pool = db_1.default;
        try {
            const [rows] = await pool.query('SELECT * FROM customer_documents WHERE id = ? OR file_name = ? OR file_path LIKE ? LIMIT 1', [docId, docId, `%${docId}%`]);
            if (Array.isArray(rows) && rows.length > 0) {
                return rows[0];
            }
        }
        catch (_) { }
        return null;
    }
    static async getDocuments(userId, applicationId) {
        if (!userId && !applicationId)
            return [];
        const rawInput = String(userId || applicationId || '').trim();
        const cleanUserId = String(userId || '').replace(/\D/g, '').trim();
        const pool = db_1.default;
        // 1. Resolve exact customer user_id and lead_number (never conflating user_id with leads.id)
        const inputUid = (0, creditReportHelper_1.toPositiveInt)(userId);
        let resolvedUserId = null;
        let resolvedLeadNum = null;
        let resolvedLeadId = null;
        try {
            const appStr = applicationId !== undefined && applicationId !== null ? String(applicationId).trim() : '';
            const appNumericId = (0, creditReportHelper_1.extractNumericLeadId)(appStr);
            if (appStr) {
                const [appLeadRows] = await pool.query(`SELECT id, user_id, lead_number
           FROM leads
           WHERE lead_number = ? ${appNumericId ? 'OR id = ?' : ''}
           ORDER BY (lead_number = ?) DESC, id DESC
           LIMIT 1`, appNumericId ? [appStr, appNumericId, appStr] : [appStr, appStr]);
                if (Array.isArray(appLeadRows) && appLeadRows.length > 0) {
                    const l = appLeadRows[0];
                    resolvedLeadId = l.id ? Number(l.id) : null;
                    resolvedLeadNum = l.lead_number || null;
                    if (l.user_id && Number(l.user_id) > 0) {
                        resolvedUserId = Number(l.user_id);
                    }
                }
            }
            // If userId param was provided, verify against users table first
            if (!resolvedUserId && inputUid) {
                const [userRows] = await pool.query('SELECT id FROM users WHERE id = ? LIMIT 1', [inputUid]);
                if (Array.isArray(userRows) && userRows.length > 0) {
                    resolvedUserId = Number(userRows[0].id);
                }
            }
            // If still no lead resolved, look up latest lead belonging to resolvedUserId
            if (!resolvedLeadId && (resolvedUserId || inputUid)) {
                const targetUid = resolvedUserId || inputUid;
                const [uLeadRows] = await pool.query('SELECT id, user_id, lead_number FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [targetUid]);
                if (Array.isArray(uLeadRows) && uLeadRows.length > 0) {
                    const l = uLeadRows[0];
                    resolvedLeadId = l.id ? Number(l.id) : null;
                    resolvedLeadNum = l.lead_number || null;
                    if (l.user_id && Number(l.user_id) > 0) {
                        resolvedUserId = Number(l.user_id);
                    }
                }
            }
            // Fallback only if userId was actually a lead identifier (e.g. LEAD-123 or no user matched)
            if (!resolvedLeadId && !resolvedUserId && rawInput) {
                const rawLeadNumId = (0, creditReportHelper_1.extractNumericLeadId)(rawInput);
                const [fallbackLeadRows] = await pool.query(`SELECT id, user_id, lead_number
           FROM leads
           WHERE lead_number = ? ${rawLeadNumId ? 'OR id = ?' : ''}
           ORDER BY (lead_number = ?) DESC, id DESC
           LIMIT 1`, rawLeadNumId ? [rawInput, rawLeadNumId, rawInput] : [rawInput, rawInput]);
                if (Array.isArray(fallbackLeadRows) && fallbackLeadRows.length > 0) {
                    const l = fallbackLeadRows[0];
                    resolvedLeadId = l.id ? Number(l.id) : null;
                    resolvedLeadNum = l.lead_number || null;
                    resolvedUserId = (l.user_id && Number(l.user_id) > 0) ? Number(l.user_id) : null;
                }
            }
        }
        catch (_) { }
        // 2. Strict exact match candidates only (NEVER fuzzy LIKE on lead_id)
        const exactUserIds = [];
        if (resolvedUserId)
            exactUserIds.push(resolvedUserId);
        else if (inputUid && !resolvedLeadId)
            exactUserIds.push(inputUid);
        const exactLeadIds = [];
        if (resolvedLeadNum && !exactLeadIds.includes(resolvedLeadNum)) {
            exactLeadIds.push(resolvedLeadNum);
        }
        if (resolvedLeadId) {
            for (const cand of [String(resolvedLeadId), `GP-LEAD-${resolvedLeadId}`, `LEAD-${resolvedLeadId}`, `FL-LEAD-${resolvedLeadId}`]) {
                if (!exactLeadIds.includes(cand))
                    exactLeadIds.push(cand);
            }
        }
        if (resolvedUserId) {
            for (const cand of [`GP-LEAD-${resolvedUserId}`, `LEAD-${resolvedUserId}`, `FL-LEAD-${resolvedUserId}`]) {
                if (!exactLeadIds.includes(cand))
                    exactLeadIds.push(cand);
            }
        }
        if (applicationId) {
            const aStr = String(applicationId).trim();
            if (aStr && !exactLeadIds.includes(aStr) && !/^\d+$/.test(aStr)) {
                exactLeadIds.push(aStr);
            }
        }
        let dbDocs = [];
        try {
            const whereParts = [];
            const queryParams = [];
            if (exactUserIds.length > 0) {
                const uPlaceholders = exactUserIds.map(() => '?').join(',');
                whereParts.push(`user_id IN (${uPlaceholders})`);
                queryParams.push(...exactUserIds);
            }
            if (exactLeadIds.length > 0) {
                const lPlaceholders = exactLeadIds.map(() => '?').join(',');
                if (exactUserIds.length > 0) {
                    const uPlaceholders = exactUserIds.map(() => '?').join(',');
                    whereParts.push(`(lead_id IN (${lPlaceholders}) AND (user_id IS NULL OR user_id IN (${uPlaceholders})))`);
                    queryParams.push(...exactLeadIds, ...exactUserIds);
                }
                else {
                    whereParts.push(`lead_id IN (${lPlaceholders})`);
                    queryParams.push(...exactLeadIds);
                }
            }
            if (whereParts.length > 0) {
                const [rows] = await pool.query(`SELECT * FROM customer_documents 
           WHERE ${whereParts.join(' OR ')}
           ORDER BY id DESC`, queryParams);
                if (Array.isArray(rows)) {
                    dbDocs = rows;
                }
            }
        }
        catch (e) {
            console.warn('[DocumentModel] getDocuments db query note:', e?.message);
        }
        // Strict in-memory isolation check: reject any document recorded under a different user
        if (exactUserIds.length > 0) {
            dbDocs = dbDocs.filter(d => {
                if (!d.user_id)
                    return true;
                return exactUserIds.includes(Number(d.user_id));
            });
        }
        const mergedList = [];
        const seenFileNames = new Set();
        let seenUidaiPhoto = false;
        for (const d of dbDocs) {
            const fn = d.file_name || d.fileName || '';
            if (fn)
                seenFileNames.add(fn.toLowerCase());
            const rawType = d.doc_type || d.docType || d.document_type || '';
            const resolvedType = (0, fileStorageService_1.formatDocTypeTitle)(rawType, fn);
            const isUidaiPhoto = resolvedType === 'Aadhar UIDAI Selfie' ||
                this.isUidaiAadhaarPhoto(rawType, fn, d.uploaded_by || d.uploadedBy);
            if (isUidaiPhoto) {
                if (seenUidaiPhoto)
                    continue;
                seenUidaiPhoto = true;
            }
            const filePath = d.file_path || d.filePath || (fn ? `/customer_documents/${fn}` : '');
            mergedList.push({
                id: d.id,
                docId: `CD-${d.id}`,
                leadId: d.lead_id || (resolvedUserId ? `GP-LEAD-${resolvedUserId}` : `GP-LEAD-${cleanUserId}`),
                userId: d.user_id || resolvedUserId || cleanUserId,
                docType: resolvedType,
                doc_type: resolvedType,
                type: resolvedType,
                fileName: fn,
                file_name: fn,
                name: fn,
                filePath: filePath,
                file_path: filePath,
                path: filePath,
                url: filePath,
                filePassword: d.file_password || d.filePassword || null,
                uploadedBy: d.uploaded_by || d.uploadedBy || (resolvedType.includes('UIDAI') ? 'UIDAI' : 'Customer'),
                uploadedOn: d.created_at ? new Date(d.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '—',
                status: d.panel_verification_status || 'VERIFIED',
                panelVerificationStatus: d.panel_verification_status || 'VERIFIED',
                verifiedBy: d.verified_by || d.panel_verified_by || (resolvedType.includes('UIDAI') ? 'UIDAI Verified' : 'System'),
                rejectionReason: d.rejection_reason || null,
                createdAt: d.created_at,
                created_at: d.created_at,
                uploadedAt: d.created_at,
                uploaded_at: d.created_at
            });
        }
        // If genuine records exist in MySQL customer_documents, return ONLY those records
        if (mergedList.length > 0) {
            return mergedList;
        }
        // Fallback only if no database records exist at all (strict user ID disk scan)
        const diskIds = exactUserIds.length > 0 ? exactUserIds.map(String) : (cleanUserId && cleanUserId !== '0' ? [cleanUserId] : []);
        if (diskIds.length > 0) {
            const diskDocs = await fileStorageService_1.FileStorageService.listCustomerDocuments(diskIds);
            for (const diskDoc of diskDocs) {
                const fn = diskDoc.fileName || diskDoc.file_name || '';
                if (fn && !seenFileNames.has(fn.toLowerCase())) {
                    seenFileNames.add(fn.toLowerCase());
                    const resolvedType = (0, fileStorageService_1.formatDocTypeTitle)(diskDoc.docType, fn);
                    const isUidaiPhoto = resolvedType === 'Aadhar UIDAI Selfie' ||
                        this.isUidaiAadhaarPhoto(diskDoc.docType, fn, diskDoc.uploadedBy || diskDoc.uploaded_by);
                    if (isUidaiPhoto) {
                        if (seenUidaiPhoto)
                            continue;
                        seenUidaiPhoto = true;
                    }
                    mergedList.push({
                        ...diskDoc,
                        docType: resolvedType,
                        doc_type: resolvedType,
                        type: resolvedType
                    });
                }
            }
        }
        return mergedList;
    }
    static async verifyDocument(docId, verifiedBy, status, remarks, fileName) {
        const targetStatus = (status || 'VERIFIED').toUpperCase();
        // 1. Save directly to cPanel disk storage (doc_verifications.json)
        if (fileName) {
            fileStorageService_1.FileStorageService.saveDocumentVerification(fileName, targetStatus, verifiedBy, remarks);
        }
        if (docId) {
            fileStorageService_1.FileStorageService.saveDocumentVerification(String(docId), targetStatus, verifiedBy, remarks);
        }
        // 2. Safe non-blocking update to database table if available
        const pool = db_1.default;
        try {
            if (typeof docId === 'number' || (typeof docId === 'string' && /^\d+$/.test(docId))) {
                await pool.query(`UPDATE customer_documents 
           SET panel_verification_status = ?, verified_by = ?, panel_verified_by = ?, rejection_reason = ? 
           WHERE id = ?`, [targetStatus, verifiedBy, verifiedBy, targetStatus === 'REJECTED' ? remarks : null, docId]);
            }
            else if (fileName) {
                await pool.query(`UPDATE customer_documents 
           SET panel_verification_status = ?, verified_by = ?, panel_verified_by = ?, rejection_reason = ? 
           WHERE file_name = ? OR file_path LIKE ?`, [targetStatus, verifiedBy, verifiedBy, targetStatus === 'REJECTED' ? remarks : null, fileName, `%${fileName}%`]);
            }
        }
        catch (e) {
            console.warn('[DocumentModel] verifyDocument DB update note:', e?.message);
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
    static async saveCreditReport(userId, score, totalAccounts, activeAccounts, reportUrl, pdfPath, apiResponse, leadId) {
        const pool = db_1.default;
        const numericUserId = (0, creditReportHelper_1.toPositiveInt)(userId);
        const numericLeadId = (0, creditReportHelper_1.extractNumericLeadId)(leadId);
        const cleanUserId = numericUserId ? String(numericUserId) : '0';
        const scoreVal = score !== null && score !== undefined && !isNaN(Number(score)) ? Number(score) : null;
        const respStr = typeof apiResponse === 'string' ? apiResponse : (apiResponse ? JSON.stringify(apiResponse) : null);
        const pdf = pdfPath || reportUrl || null;
        const repUrl = reportUrl || pdfPath || null;
        const total = totalAccounts || 0;
        const active = activeAccounts || 0;
        if (!numericUserId && !numericLeadId)
            return;
        try {
            const existing = await (0, creditReportHelper_1.findLatestCreditReportRow)(pool, {
                userId: numericUserId,
                leadId: numericLeadId
            });
            if (existing) {
                await pool.query(`UPDATE credit_report_details 
           SET user_id = CASE WHEN (user_id IS NULL OR user_id = 0) AND ? > 0 THEN ? ELSE user_id END,
               lead_id = COALESCE(lead_id, ?),
               score = COALESCE(?, score),
               cibil_score = COALESCE(?, cibil_score),
               total_accounts = COALESCE(?, total_accounts),
               active_accounts = COALESCE(?, active_accounts),
               report_url = COALESCE(?, report_url),
               cibil_pdf_url = COALESCE(?, cibil_pdf_url),
               report_pdf_path = COALESCE(?, report_pdf_path),
               report_data = COALESCE(?, report_data),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`, [numericUserId || 0, numericUserId || 0, numericLeadId, scoreVal, scoreVal, total, active, repUrl, pdf, pdf, respStr, existing.id]);
            }
            else {
                await pool.query(`INSERT INTO credit_report_details (
            user_id, lead_id, bureau, score, cibil_score,
            total_accounts, active_accounts, report_url, cibil_pdf_url, report_pdf_path, report_data
          ) VALUES (?, ?, 'CIBIL', ?, ?, ?, ?, ?, ?, ?, ?)`, [numericUserId || 0, numericLeadId, scoreVal, scoreVal, total, active, repUrl, pdf, pdf, respStr]);
            }
            if (scoreVal !== null || pdf) {
                const setClauses = [];
                const setParams = [];
                if (scoreVal !== null) {
                    setClauses.push('cibil_score = COALESCE(?, cibil_score)');
                    setParams.push(scoreVal);
                }
                if (pdf) {
                    setClauses.push('cibil_pdf_url = COALESCE(?, cibil_pdf_url)');
                    setParams.push(pdf);
                }
                await (0, creditReportHelper_1.updateLeadsBureauFieldsStrict)(pool, {
                    userId: numericUserId,
                    leadId: numericLeadId,
                    setClauses,
                    setParams
                });
            }
            // Automated Bureau Contact & Address Extraction Engine
            if (apiResponse) {
                try {
                    const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
                    await BureauDataExtractor.extractAndStore({
                        userId: numericUserId,
                        leadId: numericLeadId,
                        bureau: 'CIBIL',
                        rawData: apiResponse,
                        sourceStage: 'DOCUMENT_MODEL_SAVE'
                    });
                }
                catch (extErr) {
                    console.warn('[DocumentModel] BureauDataExtractor notice:', extErr?.message);
                }
            }
        }
        catch (err) {
            console.warn('[DocumentModel] saveCreditReport error:', err?.message);
        }
    }
    static async updateCreditReportAi(userId, aiData = {}, leadId) {
        const pool = db_1.default;
        const numericUserId = (0, creditReportHelper_1.toPositiveInt)(userId);
        const numericLeadId = (0, creditReportHelper_1.extractNumericLeadId)(leadId);
        if (!numericUserId && !numericLeadId)
            return;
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
                const existing = await (0, creditReportHelper_1.findLatestCreditReportRow)(pool, {
                    userId: numericUserId,
                    leadId: numericLeadId
                });
                if (existing) {
                    values.push(existing.id);
                    await pool.query(`UPDATE credit_report_details SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, values);
                }
                else {
                    const insertObj = { user_id: numericUserId || 0, lead_id: numericLeadId, bureau: 'CIBIL', ...aiData };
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
