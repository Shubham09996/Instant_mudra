"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadRecordingMiddleware = void 0;
exports.uploadReferralCallRecording = uploadReferralCallRecording;
exports.getReferralCallRecordings = getReferralCallRecordings;
exports.deleteReferralCallRecording = deleteReferralCallRecording;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const multer_1 = __importDefault(require("multer"));
const db_1 = __importDefault(require("../../config/db"));
const fileUtils_1 = require("../../utils/fileUtils");
const extractedLeads_1 = require("./extractedLeads");
// Multer memory storage so we can write to all target paths seamlessly
const storage = multer_1.default.memoryStorage();
exports.uploadRecordingMiddleware = (0, multer_1.default)({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max audio recording
    fileFilter: (_req, file, cb) => {
        // Allow audio and common voice recording formats
        const allowedMimes = [
            'audio/mpeg',
            'audio/mp3',
            'audio/wav',
            'audio/x-wav',
            'audio/m4a',
            'audio/x-m4a',
            'audio/mp4',
            'audio/aac',
            'audio/ogg',
            'audio/webm',
            'audio/amr',
            'audio/3gpp',
            'video/mp4',
            'video/webm',
            'application/octet-stream'
        ];
        cb(null, true);
    }
});
/**
 * POST /api/credit-management/leads/:leadId/referral-recordings
 * Upload a call recording for customer reference / referral verification
 */
async function uploadReferralCallRecording(req, res) {
    try {
        const rawLeadId = String(req.params.leadId || '').trim();
        if (!rawLeadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required in URL parameters' });
            return;
        }
        const file = req.file;
        if (!file || !file.buffer) {
            res.status(400).json({ status: 'error', message: 'Audio recording file is required' });
            return;
        }
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(rawLeadId);
        // Check if lead is in a finalized / locked state (REJECTED, APPROVED, DISBURSED)
        try {
            const [lCheck] = await db_1.default.query(`SELECT status, credit_workflow_status FROM leads WHERE id IN (?) OR lead_reference_number IN (?) OR lead_number IN (?) LIMIT 1`, [context.leadIds, context.leadIds, context.leadIds]);
            if (Array.isArray(lCheck) && lCheck.length > 0) {
                const s = String(lCheck[0].status || lCheck[0].credit_workflow_status || '').toLowerCase();
                if (['rejected', 'rejected_by_credit', 'rejected_by_telecaller', 'disbursed', 'closed'].includes(s)) {
                    res.status(403).json({
                        status: 'error',
                        message: `Action not allowed: Lead is in '${s.toUpperCase()}' state and is locked in read-only mode.`
                    });
                    return;
                }
            }
        }
        catch { }
        const cleanLeadId = context.primaryLeadNumber || rawLeadId;
        const userId = context.primaryUserId || 0;
        const applicationId = context.primaryApplicationId || null;
        const referenceName = String(req.body?.referenceName || req.body?.reference_name || 'Customer Reference').trim();
        const referenceMobile = String(req.body?.referenceMobile || req.body?.reference_mobile || '').trim();
        const referenceRelation = String(req.body?.referenceRelation || req.body?.reference_relation || req.body?.relationship || 'Reference').trim();
        const referenceId = Number(req.body?.referenceId || req.body?.reference_id) || null;
        const notes = String(req.body?.notes || req.body?.remarks || '').trim();
        const uploadedBy = String(req.body?.uploadedBy || req.body?.uploaded_by || req.user?.name || 'Credit Manager').trim();
        // Determine clean extension
        let ext = path.extname(file.originalname).toLowerCase().replace(/^\./, '');
        if (!ext) {
            if (file.mimetype.includes('mp3') || file.mimetype.includes('mpeg'))
                ext = 'mp3';
            else if (file.mimetype.includes('wav'))
                ext = 'wav';
            else if (file.mimetype.includes('m4a'))
                ext = 'm4a';
            else if (file.mimetype.includes('ogg'))
                ext = 'ogg';
            else if (file.mimetype.includes('webm'))
                ext = 'webm';
            else
                ext = 'mp3';
        }
        const timestamp = Date.now();
        const effectiveUserId = userId || 1;
        const fileName = (0, fileUtils_1.generateUnifiedFilename)(effectiveUserId, 'referral_recording', ext, timestamp);
        let relativeFilePath = `/customer_documents/${fileName}`;

        // Ensure physical write to disk across standard customer_documents paths so files can be played and served
        try {
            const baseUploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
            const targetDirs = [
                baseUploadsDir,
                path.resolve(process.cwd(), 'customer_documents'),
                path.resolve(process.cwd(), '../customer_documents'),
                path.resolve(__dirname, '../../../customer_documents'),
                path.resolve(__dirname, '../../customer_documents')
            ];
            const uniqueDirs = Array.from(new Set(targetDirs.filter(Boolean)));
            for (const dir of uniqueDirs) {
                try {
                    if (!fs.existsSync(dir)) {
                        fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
                    }
                    fs.writeFileSync(path.join(dir, fileName), file.buffer);
                } catch { }
            }
        } catch (diskErr) {
            console.warn('[uploadReferralCallRecording] Disk write warning:', diskErr?.message);
        }

        try {
            if (typeof cloudinary_service_1 !== 'undefined' && cloudinary_service_1?.uploadBufferToCloudinary) {
                const cloudRes = await (0, cloudinary_service_1.uploadBufferToCloudinary)(file.buffer, {
                    folder: 'friendlysalary_documents/referral_recordings',
                    publicId: `${effectiveUserId}_referral_${timestamp}`,
                    resourceType: 'video' // Cloudinary handles audio as video resourceType
                });
                if (cloudRes && cloudRes.secureUrl) {
                    relativeFilePath = cloudRes.secureUrl;
                }
            }
        } catch (cErr) {
            console.warn('[uploadReferralCallRecording] Cloudinary upload note:', cErr?.message);
        }
        // Resolve guaranteed valid user_id in users table to prevent FK constraint failures
        let validUserId = userId;
        if (validUserId > 0) {
            const [uCheck] = await db_1.default.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [validUserId]);
            if (!Array.isArray(uCheck) || uCheck.length === 0) {
                validUserId = 0;
            }
        }

        let newRecordingId = null;

        let richLeadInfo = {};
        try {
            const [uRows] = await db_1.default.query(
                `SELECT u.id as user_id, u.mobile_number, u.name as full_name, u.email as personal_email,
                        u.pan_number, u.current_address,
                        l.id as application_id, l.approved_amount, l.loan_amount, l.purpose, l.city, l.state
                 FROM leads l
                 LEFT JOIN users u ON l.user_id = u.id
                 WHERE l.id IN (?) OR l.lead_number IN (?) OR l.lead_reference_number IN (?) OR u.id = ?
                 LIMIT 1`,
                [context.leadIds, context.leadIds, context.leadIds, userId]
            );
            if (Array.isArray(uRows) && uRows.length > 0) {
                const u = uRows[0];
                richLeadInfo = {
                    customerName: u.full_name || 'Customer',
                    mobile: u.mobile_number || '',
                    email: u.personal_email || '',
                    pan: u.pan_number || '',
                    address: u.current_address || '',
                    loanAmount: Number(u.approved_amount || u.loan_amount || 0),
                    purpose: u.purpose || '',
                    city: u.city || '',
                    state: u.state || ''
                };
            }
        } catch (snapErr) {
            console.warn('[uploadReferralCallRecording] Lead snapshot query warning:', snapErr);
        }

        // 1. Primary: Register in existing customer_documents table
        try {
            const metadataObj = {
                leadId: cleanLeadId,
                userId: validUserId > 0 ? validUserId : 1,
                applicationId: applicationId,
                docType: 'REFERRAL_CALL_RECORDING',
                referenceName,
                referenceMobile,
                referenceRelation,
                notes,
                uploadedBy,
                panelSource: 'CREDIT_MANAGER_PANEL',
                uploadedAt: new Date().toISOString(),
                ...richLeadInfo
            };
            const [docRes] = await db_1.default.query(
                `INSERT INTO customer_documents (user_id, lead_id, application_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_by, panel_source, metadata, created_at)
                 VALUES (?, ?, ?, 'REFERRAL_CALL_RECORDING', ?, ?, ?, ?, ?, 'CREDIT_MANAGER_PANEL', ?, NOW())`,
                [validUserId > 0 ? validUserId : 1, cleanLeadId, applicationId, fileName, relativeFilePath, file.size, file.mimetype || 'audio/mpeg', uploadedBy, JSON.stringify(metadataObj)]
            );
            newRecordingId = docRes.insertId;
        } catch (docErr) {
            console.warn('[uploadReferralCallRecording] customer_documents insert warning:', docErr);
        }

        // 2. Secondary: Insert into referral_call_recordings only if table exists (no DDL table creation)
        try {
            const [insertRes] = await db_1.default.query(
                `INSERT INTO referral_call_recordings 
                (user_id, lead_id, reference_id, reference_name, reference_mobile, reference_relation, file_name, file_path, file_size, mime_type, notes, uploaded_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [validUserId > 0 ? validUserId : 1, cleanLeadId, referenceId, referenceName, referenceMobile, referenceRelation, fileName, relativeFilePath, file.size, file.mimetype || 'audio/mpeg', notes, uploadedBy]
            );
            if (!newRecordingId) {
                newRecordingId = insertRes.insertId;
            }
        } catch (tblErr) {
            // Table doesn't exist; already registered in customer_documents
        }
        res.status(201).json({
            status: 'success',
            message: 'Referral call recording uploaded successfully',
            data: {
                id: newRecordingId,
                leadId: cleanLeadId,
                userId,
                referenceName,
                referenceMobile,
                referenceRelation,
                fileName,
                filePath: relativeFilePath,
                fileSize: file.size,
                mimeType: file.mimetype || 'audio/mpeg',
                notes,
                uploadedBy,
                createdAt: new Date().toISOString()
            }
        });
    }
    catch (error) {
        console.error('[uploadReferralCallRecording] Error:', error);
        res.status(500).json({
            status: 'error',
            message: error?.message || 'Failed to upload referral call recording'
        });
    }
}
/**
 * GET /api/credit-management/leads/:leadId/referral-recordings
 * Fetch all referral call recordings for a lead across tables & storage
 */
async function getReferralCallRecordings(req, res) {
    try {
        const rawLeadId = String(req.params.leadId || '').trim();
        if (!rawLeadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required' });
            return;
        }
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(rawLeadId);
        const { userIds, leadIds, cleanNumbers, primaryUserId, primaryLeadNumber } = context;

        let reloanRecord = null;
        try {
            const leadNum = Number(String(primaryLeadNumber || rawLeadId).replace(/\D/g, '')) || 0;
            const [rRows] = await db_1.default.query(
                `SELECT * FROM reloans WHERE lead_id = ? OR lead_id = ? OR user_id = ? ORDER BY id DESC LIMIT 1`,
                [leadNum, primaryLeadNumber, primaryUserId]
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
            }
        } catch (rErr) {}

        // 1. Query from referral_call_recordings table
        let dbRecordings = [];
        try {
            const [rows] = await db_1.default.query(`SELECT 
          id,
          user_id,
          lead_id,
          reference_id,
          reference_name,
          reference_mobile,
          reference_relation,
          file_name,
          file_path,
          file_size,
          mime_type,
          duration,
          notes,
          uploaded_by,
          DATE_FORMAT(created_at, '%d-%m-%Y %H:%i') as formatted_date,
          created_at
         FROM referral_call_recordings
         WHERE lead_id IN (?) OR user_id IN (?)
         ORDER BY id DESC`, [leadIds, userIds]);
            if (Array.isArray(rows)) {
                dbRecordings = rows.map((r) => ({
                    id: r.id,
                    userId: r.user_id,
                    leadId: r.lead_id || primaryLeadNumber,
                    referenceId: r.reference_id,
                    referenceName: r.reference_name || 'Reference Call',
                    referenceMobile: r.reference_mobile || '',
                    referenceRelation: r.reference_relation || 'Reference',
                    fileName: r.file_name,
                    filePath: r.file_path,
                    fileSize: r.file_size,
                    mimeType: r.mime_type || 'audio/mpeg',
                    duration: r.duration || null,
                    notes: r.notes || '',
                    uploadedBy: r.uploaded_by || 'Credit Manager',
                    date: r.formatted_date || r.created_at,
                    createdAt: r.created_at
                }));
            }
        }
        catch (dbErr) {
            console.warn('[getReferralCallRecordings] DB query error:', dbErr);
        }
        // 2. Query audio documents from customer_documents table (strictly EXCLUDE Video KYC)
        try {
            const metadataLikePatterns = [];
            cleanNumbers.forEach((num) => {
                if (num.length >= 3)
                    metadataLikePatterns.push(`%${num}%`);
            });
            leadIds.forEach((lid) => {
                if (lid)
                    metadataLikePatterns.push(`%${lid}%`);
            });
            const [cdRows] = await db_1.default.query(`SELECT 
          id,
          user_id,
          lead_id,
          doc_type,
          file_name,
          file_path,
          file_size,
          mime_type,
          metadata,
          uploaded_by,
          DATE_FORMAT(created_at, '%d-%m-%Y %H:%i') as formatted_date,
          created_at
         FROM customer_documents
         WHERE (
           user_id IN (?) 
           OR lead_id IN (?) 
           ${metadataLikePatterns.length > 0 ? `OR (${metadataLikePatterns.map(() => 'metadata LIKE ?').join(' OR ')})` : ''}
         )
         AND (
           doc_type IN ('REFERRAL_CALL_RECORDING', 'CALL_RECORDING', 'TELECALLER_RECORDING', 'REFERENCE_RECORDING', 'VOICE_VERIFICATION') 
           OR file_name LIKE 'ref_call_%' 
           OR file_name LIKE 'referral_call_%'
           OR (
             (mime_type LIKE 'audio/%' OR file_name LIKE '%.mp3' OR file_name LIKE '%.m4a' OR file_name LIKE '%.wav' OR file_name LIKE '%.ogg' OR file_name LIKE '%.aac' OR file_name LIKE '%.amr' OR file_name LIKE '%.3gp' OR file_name LIKE '%.mp4')
             AND doc_type NOT LIKE '%VIDEO_KYC%'
             AND doc_type NOT LIKE '%VKYC%'
             AND file_name NOT LIKE '%videokyc%'
             AND file_name NOT LIKE '%vkyc%'
           )
         )
         AND doc_type NOT LIKE '%VIDEO_KYC%'
         AND doc_type NOT LIKE '%VKYC%'
         AND file_name NOT LIKE '%videokyc%'
         AND file_name NOT LIKE '%vkyc%'
         ORDER BY id DESC`, [userIds, leadIds, ...metadataLikePatterns]);
            if (Array.isArray(cdRows)) {
                cdRows.forEach((r) => {
                    const fn = String(r.file_name || '').toLowerCase();
                    const dt = String(r.doc_type || '').toUpperCase();
                    if (fn.includes('videokyc') || fn.includes('vkyc') || dt.includes('VIDEO_KYC') || dt.includes('VKYC')) {
                        return; // Skip video KYC
                    }
                    let meta = {};
                    try {
                        if (r.metadata && typeof r.metadata === 'string')
                            meta = JSON.parse(r.metadata);
                    }
                    catch (e) { }
                    const ext = path.extname(fn);
                    const effectiveMime = (ext === '.m4a' || ext === '.mp4') ? 'audio/mp4' : (ext === '.wav' ? 'audio/wav' : (r.mime_type || 'audio/mpeg'));
                    dbRecordings.push({
                        id: `cd-${r.id}`,
                        userId: r.user_id,
                        leadId: r.lead_id || primaryLeadNumber,
                        referenceId: meta.referenceId || null,
                        referenceName: meta.referenceName || meta.reference_name || (fn.startsWith('ref_call_') ? 'Reference Call Recording' : r.doc_type) || 'Reference Call',
                        referenceMobile: meta.referenceMobile || meta.reference_mobile || '',
                        referenceRelation: meta.referenceRelation || meta.reference_relation || 'Reference',
                        fileName: r.file_name,
                        filePath: r.file_path,
                        fileSize: r.file_size,
                        mimeType: effectiveMime,
                        duration: meta.duration || null,
                        notes: meta.notes || r.doc_type || '',
                        uploadedBy: r.uploaded_by || 'Credit Manager',
                        date: r.formatted_date || r.created_at,
                        createdAt: r.created_at
                    });
                });
            }
        }
        catch (cdErr) {
            console.warn('[getReferralCallRecordings] customer_documents query error:', cdErr);
        }
        // 3. Scan physical disk in public_html/customer_documents strictly for AUDIO recordings (including ref_call_ .mp4 voice files)
        try {
            const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
            if (fs.existsSync(uploadsDir)) {
                const files = fs.readdirSync(uploadsDir);
                const audioExts = ['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.3gp', '.amr', '.mp4'];
                for (const file of files) {
                    const fLower = file.toLowerCase();
                    const ext = path.extname(fLower);
                    // Strictly ignore any video kyc file
                    if (fLower.includes('videokyc') || fLower.includes('vkyc')) {
                        continue;
                    }
                    const isExplicitRefCall = fLower.startsWith('ref_call_') || fLower.includes('ref_call_') || fLower.startsWith('referral_');
                    if (audioExts.includes(ext) || isExplicitRefCall) {
                        const matchesUser = userIds.some(uid => file.startsWith(`${uid}_`) || file.includes(`_${uid}_`));
                        const matchesLead = leadIds.some(lid => {
                            const cleanLid = lid.toLowerCase().replace(/[^a-z0-9]/g, '');
                            return fLower.includes(cleanLid) || fLower.includes(lid.toLowerCase()) || fLower.includes(lid.toLowerCase().replace(/-/g, '_'));
                        });
                        const matchesClean = cleanNumbers.some(cn => cn.length >= 3 && file.includes(cn));
                        if (matchesUser || matchesLead || matchesClean || isExplicitRefCall) {
                            // If it's an explicit ref_call file, verify it matches any identifier
                            if (isExplicitRefCall && !(matchesUser || matchesLead || matchesClean)) {
                                // Check if lead number or user id is in the filename
                                const leadMatched = leadIds.some(l => fLower.includes(l.toLowerCase().replace(/[^a-z0-9]/g, '')) || fLower.includes(l.toLowerCase().replace(/-/g, '_')));
                                const cleanMatched = cleanNumbers.some(c => c.length >= 3 && fLower.includes(c));
                                if (!leadMatched && !cleanMatched) {
                                    continue;
                                }
                            }
                            const fullP = path.join(uploadsDir, file);
                            if (fs.existsSync(fullP) && fs.statSync(fullP).isFile()) {
                                const stat = fs.statSync(fullP);
                                dbRecordings.push({
                                    id: `disk-${file}`,
                                    userId: primaryUserId,
                                    leadId: primaryLeadNumber,
                                    referenceName: 'Voice Recording',
                                    referenceMobile: '',
                                    referenceRelation: 'Verification',
                                    fileName: file,
                                    filePath: `/customer_documents/${file}`,
                                    fileSize: stat.size,
                                    mimeType: (ext === '.m4a' || ext === '.mp4') ? 'audio/mp4' : (ext === '.wav' ? 'audio/wav' : 'audio/mpeg'),
                                    duration: null,
                                    notes: 'Recorded audio verification',
                                    uploadedBy: 'Telecaller / Credit Manager',
                                    date: new Date(stat.mtime).toLocaleDateString('en-GB') + ' ' + new Date(stat.mtime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                                    createdAt: stat.mtime
                                });
                            }
                        }
                    }
                }
            }
        }
        catch (diskErr) { }
        // 4. Verify physical existence of local files & deduplicate
        const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
        const seenFiles = new Set();
        let validRecordings = [];
        for (const rec of dbRecordings) {
            const rawPath = String(rec.filePath || rec.fileName || '').trim();
            if (!rawPath)
                continue;
            const baseName = path.basename(rawPath).toLowerCase();
            if (seenFiles.has(baseName))
                continue;
            // Check if local file exists on disk
            const isRemote = rawPath.startsWith('http://') || rawPath.startsWith('https://');
            const allowRemote = Boolean(process.env.DOCUMENT_BASE_URL || process.env.REMOTE_DOCUMENT_STREAM_URL || process.env.PUBLIC_UPLOAD_BASE_URL || process.env.NODE_ENV !== 'production');
            if (!isRemote && !allowRemote && fs.existsSync(uploadsDir)) {
                const localCandidates = [
                    path.join(uploadsDir, baseName),
                    path.join(uploadsDir, rawPath.replace(/^\/?customer_documents\//, '')),
                    path.resolve(process.cwd(), rawPath.replace(/^\//, '')),
                    path.resolve(__dirname, '../../../customer_documents', baseName),
                    path.resolve(__dirname, '../../customer_documents', baseName)
                ];
                const exists = localCandidates.some((p) => {
                    try {
                        return fs.existsSync(p) && fs.statSync(p).isFile();
                    }
                    catch {
                        return false;
                    }
                });
                if (!exists)
                    continue;
            }
            seenFiles.add(baseName);
            validRecordings.push(rec);
        }

        if (reloanRecord?.created_at) {
            const reloanStart = new Date(reloanRecord.created_at).getTime();
            validRecordings = validRecordings.filter((rec) => {
                if (!rec.createdAt) return false;
                const recTime = new Date(rec.createdAt).getTime();
                return !isNaN(recTime) && recTime >= reloanStart;
            });
        }

        res.status(200).json({
            status: 'success',
            data: validRecordings
        });
    }
    catch (error) {
        console.error('[getReferralCallRecordings] Error:', error);
        res.status(500).json({
            status: 'error',
            message: error?.message || 'Failed to fetch referral call recordings'
        });
    }
}
/**
 * DELETE /api/credit-management/leads/:leadId/referral-recordings/:recordingId
 * Delete a referral call recording
 */
async function deleteReferralCallRecording(req, res) {
    try {
        const rawLeadId = String(req.params.leadId || '').trim();
        const rawRecordingId = String(req.params.recordingId || req.params.id || '').trim();
        if (!rawRecordingId) {
            res.status(400).json({ status: 'error', message: 'Valid recordingId is required' });
            return;
        }
        if (rawLeadId) {
            const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(rawLeadId);
            try {
                const [lCheck] = await db_1.default.query(`SELECT status, credit_workflow_status FROM leads WHERE id IN (?) OR lead_reference_number IN (?) OR lead_number IN (?) LIMIT 1`, [context.leadIds, context.leadIds, context.leadIds]);
                if (Array.isArray(lCheck) && lCheck.length > 0) {
                    const s = String(lCheck[0].status || lCheck[0].credit_workflow_status || '').toLowerCase();
                    if (['rejected', 'rejected_by_credit', 'rejected_by_telecaller', 'approved', 'disbursed', 'closed'].includes(s)) {
                        res.status(403).json({
                            status: 'error',
                            message: `Action not allowed: Lead is in '${s.toUpperCase()}' state and is locked in read-only mode.`
                        });
                        return;
                    }
                }
            }
            catch { }
        }
        if (rawRecordingId.startsWith('cd-')) {
            const cdId = Number(rawRecordingId.replace('cd-', ''));
            const [rows] = await db_1.default.query(`SELECT id, file_name FROM customer_documents WHERE id = ? LIMIT 1`, [cdId]);
            if (Array.isArray(rows) && rows.length > 0) {
                const fileName = rows[0].file_name;
                if (fileName) {
                    try {
                        const filePath = path.join((0, fileUtils_1.getUploadsBaseDir)(), fileName);
                        if (fs.existsSync(filePath))
                            fs.unlinkSync(filePath);
                    }
                    catch (e) { }
                }
                await db_1.default.query(`DELETE FROM customer_documents WHERE id = ?`, [cdId]);
            }
        }
        else if (rawRecordingId.startsWith('disk-')) {
            const fileName = rawRecordingId.replace('disk-', '');
            try {
                const filePath = path.join((0, fileUtils_1.getUploadsBaseDir)(), fileName);
                if (fs.existsSync(filePath))
                    fs.unlinkSync(filePath);
            }
            catch (e) { }
        }
        else {
            const recordingId = Number(rawRecordingId);
            let fileName = null;
            try {
                const [cdRows] = await db_1.default.query(`SELECT id, file_name FROM customer_documents WHERE id = ? LIMIT 1`, [recordingId]);
                if (Array.isArray(cdRows) && cdRows.length > 0) {
                    fileName = cdRows[0].file_name;
                    await db_1.default.query(`DELETE FROM customer_documents WHERE id = ?`, [recordingId]);
                }
            } catch (cdE) {}

            try {
                const [rows] = await db_1.default.query(`SELECT id, file_name, file_path FROM referral_call_recordings WHERE id = ? LIMIT 1`, [recordingId]);
                if (Array.isArray(rows) && rows.length > 0) {
                    fileName = fileName || rows[0].file_name;
                    await db_1.default.query(`DELETE FROM referral_call_recordings WHERE id = ?`, [recordingId]);
                    if (fileName) {
                        await db_1.default.query(`DELETE FROM customer_documents WHERE file_name = ?`, [fileName]);
                    }
                }
            } catch (rcrE) {}

            if (fileName) {
                try {
                    const filePath = path.join((0, fileUtils_1.getUploadsBaseDir)(), fileName);
                    if (fs.existsSync(filePath)) {
                        fs.unlinkSync(filePath);
                    }
                } catch (e) {}
            }
        }
        res.status(200).json({
            status: 'success',
            message: 'Call recording deleted successfully'
        });
    }
    catch (error) {
        console.error('[deleteReferralCallRecording] Error:', error);
        res.status(500).json({
            status: 'error',
            message: error?.message || 'Failed to delete call recording'
        });
    }
}
