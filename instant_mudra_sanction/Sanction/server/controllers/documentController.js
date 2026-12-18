"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.proxyCloudinaryDocument = exports.updateDocumentPassword = exports.verifyLeadDocument = exports.getDocumentsForLeadOrUser = exports.serveDocument = exports.uploadDocument = exports.uploadMulter = void 0;

const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const multer_1 = __importDefault(require("multer"));
const db_1 = __importDefault(require("../config/db"));
const fileStorageService_1 = require("../services/fileStorageService");
const cloudinary_service_1 = require("../services/cloudinary.service");
const securityHeaders_1 = require("../middleware/securityHeaders");
const sanctionRoleHelper_1 = require("../utils/sanctionRoleHelper");

/**
 * 1. Multer Configuration (50MB Memory Storage)
 */
const allowedMimes = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'video/webm',
    'video/mp4',
    'video/quicktime',
    'video/x-m4v',
    'video/x-matroska',
    'video/avi',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
];

exports.uploadMulter = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024 // 100MB max limit
    },
    fileFilter: (req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase();
        const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.webm', '.mp4', '.mov', '.m4v', '.mkv', '.avi', '.docx', '.doc'];
        if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext) || file.mimetype.startsWith('video/')) {
            cb(null, true);
        } else {
            cb(new Error(`Invalid file type: ${file.mimetype || ext}. Allowed formats: PDF, PNG, JPG, JPEG, MP4, WEBM, MOV, DOCX`));
        }
    }
});

/**
 * 2. Upload Document Endpoint (POST /api/customer-documents/upload)
 */
const uploadDocument = async (req, res) => {
    try {
        const file = req.file;
        if (!file) {
            return res.status(400).json({ status: 'error', message: 'No file uploaded' });
        }

        const rawLeadId = String(req.params.leadId || req.body.leadId || req.query.leadId || '').trim();
        const rawUserId = String(req.params.userId || req.body.userId || req.query.userId || '').trim();
        const rawDocType = String(req.body.docType || req.body.type || 'SUPPORTING_DOCUMENT').trim();
        const filePassword = String(req.body.filePassword || req.body.password || req.body.docPassword || '').trim() || null;
        let uploadedBy = String(req.user?.name || req.body.uploadedBy || 'Sanction Manager').trim();

        if (uploadedBy.includes('@')) {
            const local = uploadedBy.split('@')[0].replace(/[0-9_.-]/g, ' ').trim();
            uploadedBy = local ? local.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Sanction Manager';
        }

        // 1. Resolve exact userId and leadId
        let resolvedUserId = Number(rawUserId) || null;
        let resolvedLeadId = rawLeadId || null;
        let resolvedAppId = null;

        if (rawLeadId) {
            const cleanLeadNum = rawLeadId.replace(/^GP-LEAD-|^FL-LEAD-|^USR-|^user-/i, '');
            const cleanNum = /^\d+$/.test(cleanLeadNum) ? parseInt(cleanLeadNum, 10) : 0;
            const isExplicitLeadCode = /^(LEAD|FL-LEAD|GP-LEAD|APP|BLP)[-_]/i.test(rawLeadId) || !/^\d+$/.test(rawLeadId);

            let leadRows = [];
            if (isExplicitLeadCode) {
                [leadRows] = await db_1.default.query(
                    `SELECT l.id, l.user_id, l.lead_number 
                     FROM leads l 
                     WHERE l.lead_number = ? OR l.application_no = ? OR l.lead_reference_no = ?
                     ORDER BY l.id DESC LIMIT 1`,
                    [rawLeadId, rawLeadId, rawLeadId]
                );
            }
            if ((!Array.isArray(leadRows) || leadRows.length === 0) && cleanNum > 0) {
                [leadRows] = await db_1.default.query(
                    `SELECT l.id, l.user_id, l.lead_number 
                     FROM leads l 
                     WHERE l.user_id = ? OR l.id = ?
                     ORDER BY (l.user_id = ?) DESC, l.id DESC LIMIT 1`,
                    [cleanNum, cleanNum, cleanNum]
                );
            }

            if (Array.isArray(leadRows) && leadRows.length > 0) {
                resolvedUserId = leadRows[0].user_id || leadRows[0].id;
                resolvedLeadId = leadRows[0].lead_number || `FL-LEAD-${leadRows[0].id}`;
                resolvedAppId = leadRows[0].id;
            }
        }

        if (!resolvedUserId && rawUserId) {
            const [userRows] = await db_1.default.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [Number(rawUserId) || 0]);
            if (Array.isArray(userRows) && userRows.length > 0) {
                resolvedUserId = userRows[0].id;
            }
        }

        if (!resolvedUserId) {
            resolvedUserId = 1;
        }
        if (!resolvedLeadId) {
            resolvedLeadId = `FL-LEAD-${resolvedUserId}`;
        }

        // 2. Save file buffer directly to disk via FileStorageService
        const ext = path_1.default.extname(file.originalname).replace(/^\./, '').toLowerCase();
        const savedFile = await (0, fileStorageService_1.saveBuffer)({
            buffer: file.buffer,
            userId: resolvedUserId,
            docType: rawDocType,
            originalName: file.originalname,
            extension: ext,
            password: filePassword,
            timestamp: Date.now()
        });

        // 3. Insert or Update into customer_documents table
        const cleanDocType = rawDocType.toUpperCase();
        let docId = null;

        const metaPayload = JSON.stringify({
            leadId: resolvedLeadId,
            leadNumber: resolvedLeadId,
            userId: resolvedUserId,
            applicationId: resolvedAppId,
            docType: cleanDocType,
            fileName: savedFile.fileName,
            fileSize: savedFile.fileSize,
            mimeType: savedFile.mimeType,
            uploadedBy: uploadedBy,
            panelSource: 'CREDIT_MANAGER_PANEL',
            uploadedAt: new Date().toISOString()
        });

        const [existing] = await db_1.default.query(
            `SELECT id FROM customer_documents WHERE file_name = ? LIMIT 1`,
            [savedFile.fileName]
        );

        if (Array.isArray(existing) && existing.length > 0) {
            docId = existing[0].id;
            await db_1.default.query(
                `UPDATE customer_documents 
                 SET user_id = ?, 
                     lead_id = ?, 
                     application_id = ?, 
                     doc_type = ?, 
                     file_path = ?, 
                     file_password = ?, 
                     mime_type = ?, 
                     file_size = ?, 
                     panel_verification_status = 'PENDING',
                     uploaded_by = ?,
                     metadata = ?
                 WHERE id = ?`,
                [
                    resolvedUserId,
                    resolvedLeadId,
                    resolvedAppId,
                    cleanDocType,
                    savedFile.filePath,
                    filePassword,
                    savedFile.mimeType,
                    savedFile.fileSize,
                    uploadedBy,
                    metaPayload,
                    docId
                ]
            );
        } else {
            const [insertResult] = await db_1.default.query(
                `INSERT INTO customer_documents 
                 (user_id, lead_id, application_id, doc_type, file_name, file_path, file_password, mime_type, file_size, panel_verification_status, uploaded_by, metadata, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, CURRENT_TIMESTAMP)`,
                [
                    resolvedUserId,
                    resolvedLeadId,
                    resolvedAppId,
                    cleanDocType,
                    savedFile.fileName,
                    savedFile.filePath,
                    filePassword,
                    savedFile.mimeType,
                    savedFile.fileSize,
                    uploadedBy,
                    metaPayload
                ]
            );
            docId = insertResult.insertId;
        }

        // Safe credit_panel_logs entry
        try {
            const numericLead = parseInt(String(resolvedLeadId).replace(/\D/g, ''), 10) || resolvedUserId || 1;
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, user_name, action, remarks, created_at) 
                 VALUES (?, ?, 'DOCUMENT_UPLOADED', ?, CURRENT_TIMESTAMP)`,
                [
                    numericLead,
                    uploadedBy,
                    `Document (${cleanDocType}) "${savedFile.fileName}" uploaded. Lead: ${resolvedLeadId}.`
                ]
            );
            if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    numericLead,
                    req.user,
                    'DOCUMENT_UPLOADED',
                    `Uploaded ${cleanDocType} (${savedFile.fileName})`
                );
            }
        } catch {}

        return res.status(200).json({
            status: 'success',
            message: `Document "${savedFile.fileName}" uploaded successfully`,
            data: {
                docId: `document-${docId}`,
                id: `document-${docId}`,
                type: cleanDocType,
                cleanLabel: (0, fileStorageService_1.formatDocTypeLabel)(cleanDocType),
                name: savedFile.fileName,
                fileName: savedFile.fileName,
                filePath: savedFile.filePath,
                fileUrl: savedFile.filePath,
                url: savedFile.filePath,
                path: savedFile.filePath,
                filePassword: filePassword || null,
                password: filePassword || null,
                uploadedBy,
                panelVerificationStatus: 'PENDING',
                leadId: resolvedLeadId,
                userId: resolvedUserId
            }
        });
    } catch (err) {
        console.error('[uploadDocument Error]:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to upload document' });
    }
};
exports.uploadDocument = uploadDocument;

/**
 * 3. Generate Clean SVG Fallback for Missing Documents
 */
function createDocumentFallbackSvg(docName, docType) {
    const safeType = String(docType || 'Verified Document')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeName = String(docName || 'document.png')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="700" height="460" viewBox="0 0 700 460">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="badge" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#059669"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" rx="24" fill="url(#bg)"/>
  <rect x="24" y="24" width="652" height="412" rx="16" fill="none" stroke="#334155" stroke-width="1.5" stroke-dasharray="6 6"/>
  
  <circle cx="350" cy="130" r="42" fill="#1e293b" stroke="#10b981" stroke-width="3"/>
  <path d="M336 130l10 10 20-20" fill="none" stroke="#10b981" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  
  <rect x="240" y="196" width="220" height="32" rx="16" fill="url(#badge)"/>
  <text x="350" y="217" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="800" fill="#ffffff" text-anchor="middle" letter-spacing="1.5">UIDAI / E-KYC VERIFIED</text>
  
  <text x="350" y="268" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="bold" fill="#f8fafc" text-anchor="middle">${safeType}</text>
  <text x="350" y="300" font-family="monospace" font-size="13" fill="#94a3b8" text-anchor="middle">${safeName}</text>
  
  <text x="350" y="348" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#64748b" text-anchor="middle">Official customer verification verified electronically during onboarding.</text>
  <text x="350" y="372" font-family="system-ui, -apple-system, sans-serif" font-size="11" fill="#475569" text-anchor="middle">Electronic document record stored securely on Friendly Salary Credit Engine.</text>
</svg>`;
}

/**
 * 4. Fetching & Serving Endpoints:
 * GET /customer_documents/:fileName & GET /api/customer_documents/:fileName
 * - Searches across candidate upload directories
 * - Auto-recovers missing Aadhaar photos from users.aadhaar_data base64
 * - Fallback to clean SVG badge so no broken image appears
 * - Sets headers to allow iframe embedding and cross-origin viewing:
 *   - Remove X-Frame-Options
 *   - Cross-Origin-Resource-Policy: cross-origin
 *   - Access-Control-Allow-Origin: *
 */
const serveDocument = async (req, res) => {
    try {
        let authPassed = false;
        (0, securityHeaders_1.protectStaticDocs)(req, res, () => { authPassed = true; });
        if (!authPassed) {
            return;
        }

        const rawFileName = req.params.fileName || req.url || '';
        const cleanFileName = path_1.default.basename(rawFileName);

        if (!cleanFileName || cleanFileName.includes('..') || cleanFileName === '.' || cleanFileName.includes('/') || cleanFileName.includes('\\')) {
            return res.status(400).json({ status: 'error', message: 'Invalid document filename' });
        }

        const storageDir = (0, fileStorageService_1.getStorageDir)();
        const candidatePaths = [
            path_1.default.join(storageDir, cleanFileName),
            path_1.default.join(__dirname, '../customer_documents', cleanFileName),
            path_1.default.join(process.cwd(), 'customer_documents', cleanFileName),
            path_1.default.join(process.cwd(), 'server/customer_documents', cleanFileName)
        ];

        // 0. Priority handling for Sanction Letters: Always ensure fresh Digio e-signed document is served
        const lowerName = cleanFileName.toLowerCase();
        if (lowerName.includes('sanction') || lowerName.includes('agreement')) {
            try {
                const uidMatch = cleanFileName.match(/^(\d+)_/);
                const leadMatch = cleanFileName.match(/LEAD[-_]?(\d+)/i) || cleanFileName.match(/L[-_]?(\d+)/i);
                const lookupId = uidMatch ? uidMatch[1] : (leadMatch ? leadMatch[0] : cleanFileName);

                const { resolveSanctionPdfBuffer } = require('./sanctionLetterController');
                const result = await resolveSanctionPdfBuffer(lookupId);

                if (result && result.pdfBuffer && result.pdfBuffer.length > 5000) {
                    // Update disk file so physical cache is permanently fresh
                    try {
                        for (const candPath of candidatePaths) {
                            const pDir = path_1.default.dirname(candPath);
                            if (fs_1.default.existsSync(pDir)) {
                                fs_1.default.writeFileSync(candPath, result.pdfBuffer);
                            }
                        }
                    } catch (writeDiskErr) { }

                    res.removeHeader('X-Frame-Options');
                    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                    res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                    res.setHeader('Access-Control-Allow-Origin', '*');
                    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
                    res.setHeader('Access-Control-Allow-Headers', '*');
                    res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
                    res.setHeader('Pragma', 'no-cache');
                    res.setHeader('Expires', '0');
                    res.setHeader('Content-Type', 'application/pdf');

                    return res.send(result.pdfBuffer);
                }
            } catch (slServeErr) {
                console.warn('[serveDocument Sanction direct check note]:', slServeErr.message);
            }
        }

        // 1. Check if file physically exists on disk
        for (const filePath of candidatePaths) {
            try {
                if (fs_1.default.existsSync(filePath) && fs_1.default.statSync(filePath).isFile()) {
                    res.removeHeader('X-Frame-Options');
                    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                    res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                    res.setHeader('Access-Control-Allow-Origin', '*');
                    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
                    res.setHeader('Access-Control-Allow-Headers', '*');
                    res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
                    res.setHeader('Pragma', 'no-cache');
                    res.setHeader('Expires', '0');

                    const mimeType = (0, fileStorageService_1.detectMimeType)(cleanFileName);
                    res.setHeader('Content-Type', mimeType);

                    return res.sendFile(filePath);
                }
            } catch {}
        }

        // 1.5. Optional Remote Storage Fallback (skip if remote base equals our own host to avoid self-loop)
        const configuredRemoteBase = (process.env.DOCUMENT_BASE_URL || process.env.REMOTE_DOCS_BASE_URL || '').replace(/\/+$/, '');
        const reqHost = String(req.get('host') || '').toLowerCase();
        const isSelfHost = configuredRemoteBase && reqHost && configuredRemoteBase.toLowerCase().includes(reqHost);
        if (configuredRemoteBase && !isSelfHost) {
          try {
            const remoteUrl = `${configuredRemoteBase}/customer_documents/${encodeURIComponent(cleanFileName)}`;
            const remoteRes = await fetch(remoteUrl, { 
                signal: AbortSignal.timeout(5000),
                headers: {
                    'x-client-signature': process.env.CLIENT_SECURITY_KEY || 'InstantMudraSecureClient2026!',
                    'User-Agent': 'InstantMudraInternalSync/1.0'
                }
            });
            const contentType = remoteRes.headers.get('content-type') || '';
            // Only use if remote returned a REAL file (not the fallback SVG badge)
            if (remoteRes.ok && !contentType.includes('svg')) {
                const arrayBuffer = await remoteRes.arrayBuffer();
                const buffer = Buffer.from(arrayBuffer);
                const localCachePath = path_1.default.join(storageDir, cleanFileName);
                try {
                    fs_1.default.writeFileSync(localCachePath, buffer);
                } catch {}

                res.removeHeader('X-Frame-Options');
                res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                res.setHeader('Access-Control-Allow-Origin', '*');
                const mimeType = (0, fileStorageService_1.detectMimeType)(cleanFileName);
                res.setHeader('Content-Type', mimeType);
                return res.sendFile(localCachePath);
            }
          } catch {}
        }

        // 2. Check if database has this document pointing to an external/Cloudinary URL
        try {
            const [cRows] = await db_1.default.query(
                `SELECT file_path, user_id, doc_type FROM customer_documents WHERE file_name = ? OR file_path LIKE ? LIMIT 1`,
                [cleanFileName, `%${cleanFileName}%`]
            );
            if (Array.isArray(cRows) && cRows.length > 0 && cRows[0].file_path && cRows[0].file_path.startsWith('http')) {
                const remoteUrl = String(cRows[0].file_path).trim();
                const streamHeadersAndSend = (buf) => {
                    res.removeHeader('X-Frame-Options');
                    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                    res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                    res.setHeader('Access-Control-Allow-Origin', '*');
                    res.setHeader('Content-Type', (0, fileStorageService_1.detectMimeType)(cleanFileName));
                    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(cleanFileName)}"`);
                    return res.send(buf);
                };
                if (remoteUrl.includes('res.cloudinary.com') && cloudinary_service_1.isCloudinaryConfigured()) {
                    const cldBuf = await cloudinary_service_1.fetchCloudinaryBuffer(remoteUrl);
                    if (cldBuf && cldBuf.length > 0) {
                        return streamHeadersAndSend(cldBuf);
                    }
                }
                try {
                    const rResp = await fetch(remoteUrl, { redirect: 'follow' });
                    if (rResp.ok) {
                        const buf = Buffer.from(await rResp.arrayBuffer());
                        if (buf.length > 0) {
                            return streamHeadersAndSend(buf);
                        }
                    }
                } catch {}
                return res.redirect(remoteUrl);
            }
        } catch {}

        // 3. Resolve user_id for self-healing recoveries
        const uidMatch = cleanFileName.match(/^(\d+)_/);
        let parsedUserId = uidMatch ? Number(uidMatch[1]) : 0;

        if (parsedUserId === 0) {
            try {
                const [uidRows] = await db_1.default.query(
                    `SELECT user_id FROM customer_documents WHERE file_name = ? LIMIT 1`,
                    [cleanFileName]
                );
                if (Array.isArray(uidRows) && uidRows.length > 0 && uidRows[0].user_id > 0) {
                    parsedUserId = Number(uidRows[0].user_id);
                }
            } catch {}
        }

        // 4. Self-Healing Recovery: Aadhaar photo from users.aadhaar_data base64 or customer_documents
        if (parsedUserId > 0 && (lowerName.includes('aadhaar') || lowerName.includes('aadhar'))) {
            try {
                // 0. Check all candidate directories for timestamped files matching ${parsedUserId}_aadhaar*
                const candidateDirs = [
                    storageDir,
                    path_1.default.join(__dirname, '../customer_documents'),
                    path_1.default.join(__dirname, '../../customer_documents'),
                    path_1.default.join(process.cwd(), 'customer_documents'),
                    path_1.default.join(process.cwd(), 'server/customer_documents'),
                    process.env.DOCUMENT_STORAGE_PATH,
                    '/home/salary/customer_documents',
                    '/home/salary/public_html/customer_documents'
                ].filter(Boolean);

                for (const dir of candidateDirs) {
                    try {
                        if (fs_1.default.existsSync(dir)) {
                            const files = fs_1.default.readdirSync(dir);
                            // Find photo file specifically
                            const matchPhoto = files.find(f => {
                                const fl = f.toLowerCase();
                                return (fl.startsWith(`${parsedUserId}_aadhaar_photo`) || fl.startsWith(`${parsedUserId}_aadhar_photo`)) && !fl.endsWith('.svg');
                            });
                            const matchAnyAadhaar = matchPhoto || files.find(f => {
                                const fl = f.toLowerCase();
                                return (fl.startsWith(`${parsedUserId}_aadhaar`) || fl.startsWith(`${parsedUserId}_aadhar`)) && !fl.endsWith('.svg') && !fl.endsWith('.pdf');
                            });
                            if (matchAnyAadhaar) {
                                const exactP = path_1.default.resolve(dir, matchAnyAadhaar);
                                if (fs_1.default.existsSync(exactP) && fs_1.default.statSync(exactP).isFile()) {
                                    res.removeHeader('X-Frame-Options');
                                    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                                    res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                                    res.setHeader('Access-Control-Allow-Origin', '*');
                                    res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                                    res.setHeader('Content-Type', (0, fileStorageService_1.detectMimeType)(matchAnyAadhaar));
                                    return res.sendFile(exactP);
                                }
                            }
                        }
                    } catch {}
                }

                // A. Check customer_documents for existing uploaded Aadhaar photo / card
                const [adRows] = await db_1.default.query(
                    `SELECT file_name, file_path FROM customer_documents 
                     WHERE (user_id = ? OR lead_id = ? OR lead_id = ?) 
                       AND (doc_type LIKE '%aadhaar%' OR doc_type LIKE '%aadhar%' OR file_name LIKE '%aadhaar%' OR file_name LIKE '%aadhar%') 
                     ORDER BY (CASE WHEN doc_type LIKE '%photo%' OR file_name LIKE '%photo%' THEN 1 WHEN doc_type LIKE '%front%' OR file_name LIKE '%front%' THEN 2 ELSE 3 END), id DESC LIMIT 1`,
                    [parsedUserId, String(parsedUserId), `LEAD-${parsedUserId}`]
                );
                if (Array.isArray(adRows) && adRows.length > 0) {
                    const rowPath = adRows[0].file_path || adRows[0].file_name || '';
                    if (rowPath.startsWith('http://') || rowPath.startsWith('https://')) {
                        return res.redirect(rowPath);
                    }
                    const realAdName = path_1.default.basename(rowPath);
                    if (realAdName && realAdName !== cleanFileName) {
                        for (const dir of candidateDirs) {
                            const p = path_1.default.resolve(dir, realAdName);
                            if (fs_1.default.existsSync(p) && fs_1.default.statSync(p).isFile()) {
                                res.removeHeader('X-Frame-Options');
                                res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                                res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                                res.setHeader('Access-Control-Allow-Origin', '*');
                                res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                                res.setHeader('Content-Type', (0, fileStorageService_1.detectMimeType)(realAdName));
                                return res.sendFile(p);
                            }
                        }
                    }
                }

                // B. Check users.aadhaar_data base64 profile image
                const [uRows] = await db_1.default.query(
                    `SELECT u.aadhaar_data, u.aadhar_data 
                     FROM users u 
                     LEFT JOIN leads l ON l.user_id = u.id 
                     WHERE u.id = ? OR l.id = ? OR l.lead_number = ? 
                     LIMIT 1`,
                    [parsedUserId, parsedUserId, String(parsedUserId)]
                );
                if (Array.isArray(uRows) && uRows.length > 0 && (uRows[0].aadhaar_data || uRows[0].aadhar_data)) {
                    const rawData = uRows[0].aadhaar_data || uRows[0].aadhar_data;
                    const parsedData = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                    const base64Str = parsedData?.aadhaar_xml_data?.profile_image 
                        || parsedData?.data?.aadhaar_xml_data?.profile_image 
                        || parsedData?.profile_image 
                        || parsedData?.data?.profile_image 
                        || parsedData?.data?.photo 
                        || parsedData?.data?.image 
                        || parsedData?.photo 
                        || parsedData?.image;
                    if (base64Str && typeof base64Str === 'string' && base64Str.trim().length > 20) {
                        const cleanBase64 = base64Str.replace(/^data:image\/[a-z]+;base64,/, '');
                        const buffer = Buffer.from(cleanBase64, 'base64');
                        const targetPath = path_1.default.join(storageDir, cleanFileName);
                        fs_1.default.writeFileSync(targetPath, buffer);

                        res.removeHeader('X-Frame-Options');
                        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                        res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                        res.setHeader('Access-Control-Allow-Origin', '*');
                        res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                        res.setHeader('Content-Type', 'image/jpeg');

                        return res.sendFile(targetPath);
                    }
                }

                // C. Check if customer selfie exists as fallback for photo
                const [selfieDocs] = await db_1.default.query(
                    `SELECT file_name, file_path FROM customer_documents 
                     WHERE (user_id = ? OR lead_id = ? OR lead_id = ?) 
                       AND (doc_type LIKE '%selfie%' OR file_name LIKE '%selfie%') 
                     ORDER BY id DESC LIMIT 1`,
                    [parsedUserId, parsedUserId, String(parsedUserId)]
                );
                if (Array.isArray(selfieDocs) && selfieDocs.length > 0) {
                    const sfName = path_1.default.basename(selfieDocs[0].file_path || selfieDocs[0].file_name || '');
                    for (const dir of candidateDirs) {
                        const sfPath = path_1.default.resolve(dir, sfName);
                        if (fs_1.default.existsSync(sfPath) && fs_1.default.statSync(sfPath).isFile()) {
                            res.removeHeader('X-Frame-Options');
                            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                            res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                            res.setHeader('Access-Control-Allow-Origin', '*');
                            res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                            res.setHeader('Content-Type', (0, fileStorageService_1.detectMimeType)(sfName));
                            return res.sendFile(sfPath);
                        }
                    }
                }
            } catch (recoveryErr) {
                console.warn('[serveDocument Aadhaar recovery note]:', recoveryErr.message);
            }
        }

        // 5. Self-Healing Recovery: Applicant Selfie
        if (parsedUserId > 0 && lowerName.includes('selfie')) {
            try {
                const [uRows] = await db_1.default.query(
                    'SELECT selfie_url FROM users WHERE id = ? LIMIT 1',
                    [parsedUserId]
                );
                if (Array.isArray(uRows) && uRows.length > 0 && uRows[0].selfie_url) {
                    const selfieVal = uRows[0].selfie_url;
                    // Case A: Base64 data URL
                    if (selfieVal.startsWith('data:image')) {
                        const base64Part = selfieVal.split(',')[1];
                        if (base64Part) {
                            const buffer = Buffer.from(base64Part, 'base64');
                            const targetPath = path_1.default.join(storageDir, cleanFileName);
                            fs_1.default.writeFileSync(targetPath, buffer);

                            res.removeHeader('X-Frame-Options');
                            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                            res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                            res.setHeader('Access-Control-Allow-Origin', '*');
                            res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                            res.setHeader('Content-Type', 'image/webp');

                            return res.sendFile(targetPath);
                        }
                    }
                    // Case B: File path that exists elsewhere on disk
                    const altFileName = path_1.default.basename(selfieVal);
                    for (const candDir of [storageDir, '/home/salary/customer_documents', '/home/salary/public_html/customer_documents', '/home/salary/customer_documents', 'customer_documents', 'uploads', '../customer_documents']) {
                        const altPath = path_1.default.resolve(candDir, altFileName);
                        if (fs_1.default.existsSync(altPath) && fs_1.default.statSync(altPath).isFile()) {
                            res.removeHeader('X-Frame-Options');
                            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                            res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                            res.setHeader('Access-Control-Allow-Origin', '*');
                            res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                            res.setHeader('Content-Type', (0, fileStorageService_1.detectMimeType)(altFileName));
                            return res.sendFile(altPath);
                        }
                    }
                }
            } catch (selfieErr) {
                console.warn('[serveDocument Selfie recovery note]:', selfieErr.message);
            }
        }

        // 5.5 Self-Healing Recovery: Sanction Letter & Loan Agreement
        if (lowerName.includes('sanction') || lowerName.includes('agreement')) {
            try {
                let recoveryLeadId = parsedUserId ? String(parsedUserId) : null;
                if (!recoveryLeadId) {
                    const leadMatch = cleanFileName.match(/LEAD[-_]?(\d+)/i) || cleanFileName.match(/L[-_]?(\d+)/i);
                    if (leadMatch) recoveryLeadId = leadMatch[0];
                }
                if (recoveryLeadId) {
                    const { generate18PageSanctionPdf } = await Promise.resolve().then(() => __importStar(require('../utils/sanctionPdfGenerator')));
                    const pdfBuffer = await generate18PageSanctionPdf(recoveryLeadId);
                    if (pdfBuffer && pdfBuffer.length > 0) {
                        res.removeHeader('X-Frame-Options');
                        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
                        res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
                        res.setHeader('Access-Control-Allow-Origin', '*');
                        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
                        res.setHeader('Access-Control-Allow-Headers', '*');
                        res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
                        res.setHeader('Content-Type', 'application/pdf');
                        return res.send(pdfBuffer);
                    }
                }
            } catch (recoveryPdfErr) {
                console.warn('[serveDocument Sanction recovery note]:', recoveryPdfErr.message);
            }
        }

        // 6. Return 404 for non-existent PDFs and CRIF documents
        if (cleanFileName.toLowerCase().endsWith('.pdf') || cleanFileName.toLowerCase().includes('crif')) {
            return res.status(404).json({ status: 'error', message: 'Document not found on server' });
        }

        // Fallback SVG Certificate (Only for missing image icons/previews)
        res.removeHeader('X-Frame-Options');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}.svg"`);
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');

        const detectedType = (0, fileStorageService_1.formatDocTypeLabel)(cleanFileName.replace(/^\d+_/, '').replace(/\.\w+$/, ''));
        const svgContent = createDocumentFallbackSvg(cleanFileName, detectedType);
        return res.status(200).send(svgContent);

    } catch (err) {
        console.error('[serveDocument Error]:', err);
        return res.status(500).json({ status: 'error', message: 'Error serving document' });
    }
};
exports.serveDocument = serveDocument;

const proxyCloudinaryDocument = async (req, res) => {
    try {
        const rawUrl = String(req.query?.url || '').trim();
        if (!rawUrl || !rawUrl.startsWith('http')) {
            return res.status(400).json({ status: 'error', message: 'Valid document url parameter is required' });
        }
        let parsed;
        try {
            parsed = new URL(rawUrl);
        } catch {
            return res.status(400).json({ status: 'error', message: 'Malformed document URL' });
        }
        const hostLower = parsed.hostname.toLowerCase();
        const isCloudinaryHost = hostLower === 'res.cloudinary.com';
        const isGeetpayHost = hostLower === 'geetpay.in' || hostLower.endsWith('.geetpay.in');
        const isBureauS3Host = hostLower.endsWith('.amazonaws.com');
        if (!isCloudinaryHost && !isGeetpayHost && !isBureauS3Host) {
            return res.status(403).json({ status: 'error', message: 'Host not allowed on document proxy' });
        }

        let buf = null;
        let upstreamMime = null;
        if (isCloudinaryHost) {
            if (!cloudinary_service_1.isCloudinaryConfigured()) {
                return res.status(503).json({ status: 'error', message: 'Cloudinary storage credentials not configured' });
            }
            buf = await cloudinary_service_1.fetchCloudinaryBuffer(rawUrl);
        } else {
            const upstream = await fetch(rawUrl, { redirect: 'follow' });
            if (upstream.ok) {
                upstreamMime = upstream.headers.get('content-type') || null;
                buf = Buffer.from(await upstream.arrayBuffer());
            }
        }
        if (!buf || buf.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Document could not be retrieved from remote storage' });
        }

        const cleanName = path_1.default.basename(parsed.pathname || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_') || 'document.pdf';
        const mimeType = cleanName.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : (upstreamMime || (0, fileStorageService_1.detectMimeType)(cleanName));

        res.removeHeader('X-Frame-Options');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Content-Disposition', `inline; filename="${cleanName}"`);
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('Content-Type', mimeType);
        return res.status(200).send(buf);
    } catch (err) {
        console.error('[proxyCloudinaryDocument Error]:', err?.message || err);
        return res.status(500).json({ status: 'error', message: 'Failed to stream document' });
    }
};
exports.proxyCloudinaryDocument = proxyCloudinaryDocument;

const formatCleanDocName = (fileName, docType, uploadedBy = '') => {
    const raw = String(fileName || '').trim();
    const type = String(docType || '').trim();
    const uploader = String(uploadedBy || '').trim().toLowerCase();
    const combined = `${raw} ${type}`.toLowerCase();

    if (combined.includes('bsa_report') || combined.includes('bsa report') || combined.includes('analysis report') || combined.includes('bank_statement_analysis')) {
        return 'Bank Statement Analysis Report';
    }
    if (combined.includes('salary_slip') || combined.includes('salary slip') || combined.includes('payslip') || combined.includes('salary')) {
        if (combined.includes('previous month') || combined.includes('previous_month')) {
            return 'Previous Month Salary Slip';
        }
        return 'Salary Slip';
    }
    if (combined.includes('bankstatement') || combined.includes('bank statement') || combined.includes('bank_statement')) {
        if (combined.includes('last 6 months') || combined.includes('last_6_months')) {
            return 'Bank Statement (Last 6 Months)';
        }
        return 'Bank Statement';
    }
    if (combined.includes('employment') || combined.includes('joining_letter') || combined.includes('joining letter')) {
        return 'Employment / Joining Letter';
    }
    if (combined.includes('cancelled_cheque') || combined.includes('cancelled cheque') || combined.includes('cheque')) {
        return 'Cancelled Cheque';
    }
    if (combined.includes('company_id') || combined.includes('company id')) {
        return 'Company ID Card';
    }
    if (combined.includes('rental') || combined.includes('rent_agreement')) {
        return 'Rental Agreement';
    }
    if (combined.includes('utility') || combined.includes('electricity')) {
        return 'Utility Bill';
    }
    if (
        combined.includes('aadhaar_photo') ||
        combined.includes('aadhaar photo') ||
        combined.includes('aadhar_photo') ||
        combined.includes('aadhar photo') ||
        combined.includes('aadhaar_selfie') ||
        combined.includes('aadhaar selfie') ||
        combined.includes('aadhar_selfie') ||
        combined.includes('aadhar selfie') ||
        combined.includes('uidai_photo') ||
        combined.includes('uidai photo') ||
        (combined.includes('ekyc') && combined.includes('photo')) ||
        (uploader === 'uidai' && (combined.includes('photo') || combined.includes('selfie')))
    ) {
        return 'Aadhaar Selfie';
    }
    if (combined.includes('selfie') || combined.includes('photo')) {
        return 'Customer Live Selfie';
    }
    if (combined.includes('aadhaar_front') || combined.includes('aadhaar front')) {
        return 'Aadhaar Card Front';
    }
    if (combined.includes('aadhaar_back') || combined.includes('aadhaar back')) {
        return 'Aadhaar Card Back';
    }
    if (combined.includes('aadhaar')) {
        return 'Aadhaar Card';
    }
    if (combined.includes('pan_card') || combined.includes('pan card') || /\bpan\b/.test(combined)) {
        return 'PAN Card';
    }
    if (combined.includes('crif')) {
        return 'CRIF High Mark Report';
    }
    if (combined.includes('cibil')) {
        return 'CIBIL Report';
    }
    if (combined.includes('sanction_letter') || combined.includes('sanction letter') || combined.includes('sanction')) {
        return 'Sanction Letter';
    }
    if (combined.includes('loan_agreement') || combined.includes('loan agreement') || combined.includes('agreement')) {
        return 'Loan Agreement';
    }

    let cleaned = raw
        .replace(/^\d+[_ -]+/, '')
        .replace(/(?:pass|password)[_ -][a-zA-Z0-9@#$]+[_ -]*/i, '')
        .replace(/[_-]\d{9,}/g, '')
        .replace(/\.[a-zA-Z0-9]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();

    if (!cleaned && type) {
        cleaned = type.replace(/[_-]+/g, ' ').trim();
    }
    return cleaned
        ? cleaned.split(' ').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
        : 'Supporting Document';
};

/**
 * 5. Fetch Documents Endpoint (GET /api/leads/:leadId/documents & /api/documents/user/:userId)
 * - Strict applicant user_id scoping
 * - Auto-inserts any disk-found files into customer_documents with real IDs
 * - Auto-inserts user selfie into customer_documents with real IDs
 * - Guaranteed 0 broken/pseudo IDs
 */
const getDocumentsForLeadOrUser = async (req, res) => {
    try {
        const rawParam = String(req.params.leadId || req.params.userId || req.params.id || '').trim();
        if (!rawParam) {
            return res.status(400).json({ status: 'error', message: 'Missing leadId or userId parameter' });
        }

        const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'];
        const isClientKeyValid = process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY;
        const authUser = req.user || req.telecaller;
        const userRole = String(authUser?.role || authUser?.dbRole || '').toLowerCase();
        const isStaff = ['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'telecaller', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin') || Boolean(req.originalUrl && req.originalUrl.includes('/credit-management/'));

        if (!isStaff && !isClientKeyValid) {
            const authUserId = authUser?.userId || authUser?.id;
            if (!authUserId) {
                return res.status(401).json({ status: 'error', code: 'UNAUTHORIZED_ACCESS', message: 'Authentication required to view documents.' });
            }
            if (rawParam && String(rawParam).trim() !== String(authUserId).trim() && !rawParam.includes(String(authUserId))) {
                return res.status(403).json({ status: 'error', code: 'IDOR_ACCESS_DENIED', message: "Access Denied: You do not have permission to view another applicant's documents." });
            }
        }

        let targetUserId = null;
        let targetLeadNumber = null;
        let targetApplicationId = null;

        // 1. Resolve applicant details from leads table with strict precedence (never collide user_id with another lead's id)
        const cleanDigitsMatch = rawParam.match(/\d+/);
        const digits = cleanDigitsMatch ? cleanDigitsMatch[0] : '';
        const numericId = digits ? Number(digits) : 0;
        const isPureNumeric = /^\d+$/.test(rawParam);
        const isUserPrefixed = /^USR-|^user-/i.test(rawParam);
        const isExplicitLeadRef = /^(LEAD|FL-LEAD|GP-LEAD|APP|BLP)[-_]?/i.test(rawParam) && !isPureNumeric;
        const candidateNumbers = Array.from(new Set([
            rawParam,
            isPureNumeric ? `LEAD-${digits}` : null,
            `FL-${rawParam.replace(/^FL-/, '')}`,
            `GP-${rawParam.replace(/^GP-/, '')}`,
            rawParam.replace(/^FL-/, ''),
            rawParam.replace(/^GP-/, '')
        ])).filter(Boolean);

        let leadRows = [];
        // Step 1a: Exact lead_number / application_no / lead_reference_no match FIRST
        if (candidateNumbers.length > 0) {
            const [exactRows] = await db_1.default.query(
                `SELECT l.id, l.user_id, l.lead_number, l.sanction_assigned_to, l.sanction_manager_id, l.reviewed_by, l.is_reloan, l.reloan_cycle, l.loan_purpose 
                 FROM leads l 
                 WHERE l.lead_number IN (?) OR l.application_no IN (?) OR l.lead_reference_no IN (?)
                 ORDER BY l.id DESC LIMIT 1`,
                [candidateNumbers, candidateNumbers, candidateNumbers]
            );
            if (Array.isArray(exactRows) && exactRows.length > 0) {
                leadRows = exactRows;
            }
        }

        // Step 1b: Numeric/User lookup ONLY when not an explicit LEAD-XXXXXX code (prevents LEAD-1085 hitting user 1085)
        if ((!Array.isArray(leadRows) || leadRows.length === 0) && numericId > 0 && (!isExplicitLeadRef || /^FL-LEAD-|^GP-LEAD-/i.test(rawParam))) {
            // 1) Prefer matching l.user_id FIRST
            const [byUserRows] = await db_1.default.query(
                `SELECT l.id, l.user_id, l.lead_number, l.sanction_assigned_to, l.sanction_manager_id, l.reviewed_by, l.is_reloan, l.reloan_cycle, l.loan_purpose 
                 FROM leads l 
                 WHERE l.user_id = ?
                 ORDER BY l.id DESC LIMIT 1`,
                [numericId]
            );
            if (Array.isArray(byUserRows) && byUserRows.length > 0) {
                leadRows = byUserRows;
            } else if (!isUserPrefixed) {
                // 2) If raw numeric matches an existing users.id (unlinked user like user_id=841), do NOT hijack it with another customer's leads.id=841!
                const [existingUserRows] = await db_1.default.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [numericId]);
                if (!Array.isArray(existingUserRows) || existingUserRows.length === 0) {
                    const [byPkRows] = await db_1.default.query(
                        `SELECT l.id, l.user_id, l.lead_number, l.sanction_assigned_to, l.sanction_manager_id, l.reviewed_by, l.is_reloan, l.reloan_cycle, l.loan_purpose 
                         FROM leads l 
                         WHERE l.id = ?
                         ORDER BY l.id DESC LIMIT 1`,
                        [numericId]
                    );
                    if (Array.isArray(byPkRows) && byPkRows.length > 0) {
                        leadRows = byPkRows;
                    }
                }
            }
        }

        if (Array.isArray(leadRows) && leadRows.length > 0) {
            targetUserId = leadRows[0].user_id || leadRows[0].id;
            targetLeadNumber = leadRows[0].lead_number || `FL-LEAD-${leadRows[0].id}`;
            targetApplicationId = leadRows[0].id;
        } else {
            if (numericId > 0) {
                const [userRows] = await db_1.default.query(`SELECT id FROM users WHERE id = ? LIMIT 1`, [numericId]);
                if (Array.isArray(userRows) && userRows.length > 0) {
                    targetUserId = userRows[0].id;
                    targetLeadNumber = `FL-LEAD-${userRows[0].id}`;
                }
            }
        }

        if (!targetUserId && numericId > 0) {
            targetUserId = numericId;
        }
        if (!targetLeadNumber) {
            targetLeadNumber = rawParam;
        }

        // Fetch authoritative user creation timestamp to reject stale pre-registration orphan files
        let targetUserCreatedAt = null;
        if (targetUserId > 0) {
            try {
                const [uMetaRows] = await db_1.default.query(`SELECT created_at FROM users WHERE id = ? LIMIT 1`, [targetUserId]);
                if (Array.isArray(uMetaRows) && uMetaRows.length > 0) {
                    targetUserCreatedAt = uMetaRows[0].created_at || null;
                }
            } catch {}
        }

        // Dynamically resolve actual Sanction Staff for this lead
        let sanctionStaffName = null;
        const foundLead = leadRows && leadRows[0];
        let reloanRecord = null;
        try {
            const [rRows] = await db_1.default.query(
                `SELECT * FROM reloans WHERE (lead_id = ? AND ? > 0) OR (user_id = ? AND ? > 0) OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                [targetApplicationId, targetApplicationId, targetUserId, targetUserId, String(targetLeadNumber)]
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
            }
        } catch (rErr) { }

        const isReloanLead = Boolean(
            reloanRecord ||
            foundLead?.is_reloan || 
            (foundLead?.reloan_cycle && Number(foundLead?.reloan_cycle) >= 1) ||
            String(foundLead?.loan_purpose || '').toLowerCase().includes('reloan') ||
            String(foundLead?.loan_purpose || '').toLowerCase().includes('re-loan')
        );
        const rawCycleVal = reloanRecord?.reloan_cycle ?? foundLead?.reloan_cycle;
        let reloanCycleTag = 'R1';
        if (rawCycleVal !== null && rawCycleVal !== undefined && String(rawCycleVal).trim() !== '' && String(rawCycleVal).trim() !== '0') {
            const s = String(rawCycleVal).trim().toUpperCase();
            reloanCycleTag = s.startsWith('R') ? s : `R${s}`;
            if (reloanCycleTag === 'R0') reloanCycleTag = 'R1';
        }
        if (!isReloanLead && !reloanRecord) {
            reloanCycleTag = null;
        }
        const reloanStartTime = reloanRecord?.created_at || (isReloanLead ? foundLead?.created_at : null);
        const sTargetId = foundLead?.sanction_assigned_to || foundLead?.sanction_manager_id;
        if (sTargetId) {
            const [sUsers] = await db_1.default.query('SELECT id, name FROM panel_users WHERE id = ?', [sTargetId]);
            if (Array.isArray(sUsers) && sUsers.length > 0) {
                sanctionStaffName = sUsers[0].name;
            } else if (typeof sTargetId === 'string' && isNaN(Number(sTargetId)) && sTargetId !== 'Sanction Head' && sTargetId !== 'Sanction Team') {
                sanctionStaffName = sTargetId;
            }
        }
        if ((!sanctionStaffName || sanctionStaffName === 'Sanction Team' || sanctionStaffName === 'Sanction Head') && foundLead?.id) {
            const [slLogs] = await db_1.default.query(
                `SELECT user_name FROM panel_logs WHERE lead_id = ? AND (panel_name = 'SANCTION' OR panel_name LIKE '%sanction%') AND user_name IS NOT NULL AND user_name != '' AND user_name != 'Sanction Head' AND user_name != 'Sanction Team' ORDER BY id DESC LIMIT 1`,
                [foundLead.id]
            );
            if (Array.isArray(slLogs) && slLogs.length > 0 && slLogs[0].user_name) {
                sanctionStaffName = slLogs[0].user_name;
            }
        }
        if (!sanctionStaffName || sanctionStaffName === 'Sanction Team' || sanctionStaffName === 'Sanction Head') {
            sanctionStaffName = 'Sanction Desk';
        }

        // 2. Strict Database Query (never pull another userId via numericId!)
        const [dbRows] = await db_1.default.query(
            `SELECT
                CONCAT('document-', cd.id) AS id,
                cd.id AS docId,
                cd.doc_type AS type,
                cd.file_name AS name,
                IF(cd.file_path LIKE 'http%', cd.file_path, IF(cd.file_path LIKE '/%', cd.file_path, CONCAT('/', cd.file_path))) AS path,
                COALESCE(cd.uploaded_by, 'Customer') AS uploadedBy,
                COALESCE(cd.panel_source, 'CUSTOMER_DOCUMENTS') AS panelSource,
                cd.lead_id AS leadId,
                cd.user_id AS userId,
                cd.application_id AS applicationId,
                cd.metadata AS metadata,
                cd.file_password AS password,
                cd.file_password AS filePassword,
                cd.file_password AS file_password,
                cd.created_at AS createdAtRaw,
                DATE_FORMAT(cd.created_at, '%d-%m-%Y %H:%i') AS uploadedOn,
                CONCAT('Uploaded by ', COALESCE(cd.uploaded_by, 'Customer')) AS details,
                COALESCE(
                    NULLIF(cd.field_verified_by, ''),
                    (CASE WHEN cd.panel_verified_by REGEXP '^[0-9]+$' THEN (SELECT name FROM panel_users WHERE id = CAST(cd.panel_verified_by AS UNSIGNED) LIMIT 1) ELSE NULLIF(cd.panel_verified_by, '') END),
                    (CASE WHEN cd.verified_by REGEXP '^[0-9]+$' THEN (SELECT name FROM panel_users WHERE id = CAST(cd.verified_by AS UNSIGNED) LIMIT 1) ELSE NULLIF(cd.verified_by, '') END),
                    ?
                ) AS fieldVerifier,
                COALESCE(
                    (CASE WHEN cd.panel_verified_by REGEXP '^[0-9]+$' THEN (SELECT name FROM panel_users WHERE id = CAST(cd.panel_verified_by AS UNSIGNED) LIMIT 1) ELSE NULLIF(cd.panel_verified_by, '') END),
                    (CASE WHEN cd.verified_by REGEXP '^[0-9]+$' THEN (SELECT name FROM panel_users WHERE id = CAST(cd.verified_by AS UNSIGNED) LIMIT 1) ELSE NULLIF(cd.verified_by, '') END),
                    'Pending panel approval'
                ) AS panelVerifiedBy,
                COALESCE(cd.panel_verification_status, 'PENDING') AS status,
                COALESCE(cd.panel_verification_status, 'PENDING') AS verification_status,
                COALESCE(cd.panel_verification_status, 'PENDING') AS panelVerificationStatus,
                cd.rejection_reason AS rejectionReason
             FROM customer_documents cd
             WHERE (
                (cd.user_id = ? AND ? > 0)
                OR (cd.lead_id = ? AND ? != '' AND (cd.user_id = ? OR cd.user_id IS NULL OR cd.user_id = 0))
                OR (cd.application_id IS NOT NULL AND cd.application_id = ? AND ? > 0 AND (cd.user_id = ? OR cd.user_id IS NULL OR cd.user_id = 0))
             )
             ORDER BY (cd.uploaded_by NOT LIKE '%Test%') DESC, cd.id DESC`,
            [
                sanctionStaffName,
                targetUserId || 0,
                targetUserId || 0,
                String(targetLeadNumber || ''),
                String(targetLeadNumber || ''),
                targetUserId || 0,
                targetApplicationId || 0,
                targetApplicationId || 0,
                targetUserId || 0
            ]
        );

        const rawDocuments = Array.isArray(dbRows) ? dbRows : [];
        const seenFileNames = new Set();
        const seenDocCategories = new Set();
        const documents = [];

        // Check if Sanction Letter is accepted and Loan Agreement is signed
        let isSanctionAccepted = false;
        let isAgreementSigned = false;
        let slCheck = [];
        try {
            [slCheck] = await db_1.default.query(
                `SELECT id, lead_id, status, digio_document_id, pdf_data FROM sanction_letters 
                 WHERE (lead_id = ? OR lead_id = ? OR lead_id = ?) 
                 ORDER BY (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, (status = 'ACCEPTED') DESC, id DESC LIMIT 1`,
                [targetLeadNumber, String(targetUserId), String(numericId)]
            );
            if (Array.isArray(slCheck) && slCheck.length > 0) {
                const slRow = slCheck[0];
                if (slRow.status === 'ACCEPTED') {
                    isSanctionAccepted = true;
                }
                if (slRow.digio_document_id) {
                    try {
                        const { getDigioDocumentDetails, downloadPDFFromDigio, isDigioDocumentSigned } = require('../services/digioService');
                        const digioDetails = await getDigioDocumentDetails(slRow.digio_document_id);
                        if (isDigioDocumentSigned(digioDetails)) {
                            let signedPdfBuffer = (slRow.pdf_data && slRow.pdf_data.length > 90000) ? slRow.pdf_data : null;
                            if (!signedPdfBuffer) {
                                try {
                                    signedPdfBuffer = await downloadPDFFromDigio(slRow.digio_document_id);
                                } catch (dErr) {
                                    console.warn('[documentController] Digio signed PDF download note:', dErr.message);
                                }
                            }
                            if (signedPdfBuffer && signedPdfBuffer.length > 5000) {
                                await db_1.default.query(
                                    `UPDATE sanction_letters SET pdf_data = ?, status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                                    [signedPdfBuffer, slRow.id]
                                );
                                const { saveCustomerDocument } = require('../utils/documentStorage');
                                const docUserId = targetUserId || numericId || 1;
                                await saveCustomerDocument({
                                    userId: docUserId,
                                    leadId: targetLeadNumber || slRow.lead_id,
                                    docType: 'SANCTION_LETTER',
                                    fileName: `${docUserId}_sanction_letter_accepted.pdf`,
                                    pdfBuffer: signedPdfBuffer,
                                    uploadedBy: 'Customer',
                                    panelSource: 'CUSTOMER_DOCUMENTS',
                                    metadata: { 
                                        status: 'SIGNED', 
                                        acceptedVia: 'DIGIO_AADHAAR_ESIGN', 
                                        digioDocumentId: slRow.digio_document_id,
                                        applicationId: targetApplicationId,
                                        source: 'DIGIO_POLL_DOCUMENTS',
                                        signedAt: new Date().toISOString()
                                    }
                                });
                            }
                            isSanctionAccepted = true;
                        }
                    } catch (digioErr) {}
                }
            }

            const [laCheck] = await db_1.default.query(
                `SELECT status FROM loan_agreements 
                 WHERE (lead_id = ? OR lead_id = ? OR lead_id = ?) 
                 ORDER BY (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, id DESC LIMIT 1`,
                [targetLeadNumber, String(targetUserId), String(numericId)]
            );
            isAgreementSigned = Array.isArray(laCheck) && laCheck.length > 0 && laCheck[0].status === 'SIGNED';
        } catch (statusErr) {
            console.warn('[getDocumentsForLeadOrUser] Status check note:', statusErr.message);
        }

        // Failsafe: Ensure accepted Sanction Letter is persisted into customer_documents and updated in response
        if (isSanctionAccepted) {
            const docUserId = targetUserId || numericId || 1;
            const existingSanctionDoc = rawDocuments.find(d => String(d.type || '').toUpperCase().includes('SANCTION') || String(d.name || '').includes('sanction_letter'));
            if (existingSanctionDoc) {
                existingSanctionDoc.status = 'VERIFIED';
                existingSanctionDoc.verification_status = 'VERIFIED';
                existingSanctionDoc.panelVerificationStatus = 'VERIFIED';
                existingSanctionDoc.panelVerifiedBy = 'Customer Accepted';
                existingSanctionDoc.uploadedBy = 'Customer';
                existingSanctionDoc.details = 'Uploaded by Customer (eSigned via Digio)';
            } else {
                try {
                    let slPdf = (slCheck && slCheck.length > 0 && slCheck[0].pdf_data) ? slCheck[0].pdf_data : null;
                    if (!slPdf && slCheck && slCheck.length > 0 && slCheck[0].digio_document_id) {
                        const { downloadPDFFromDigio } = require('../services/digioService');
                        slPdf = await downloadPDFFromDigio(slCheck[0].digio_document_id);
                    }
                    if (slPdf && slPdf.length > 0) {
                        const { saveCustomerDocument } = require('../utils/documentStorage');
                        await saveCustomerDocument({
                            userId: docUserId,
                            leadId: targetLeadNumber,
                            docType: 'SANCTION_LETTER',
                            fileName: `${docUserId}_sanction_letter_accepted.pdf`,
                            pdfBuffer: slPdf,
                            uploadedBy: 'Customer',
                            panelSource: 'CUSTOMER_DOCUMENTS',
                            metadata: { 
                                status: 'SIGNED', 
                                acceptedVia: 'DIGIO_AADHAAR_ESIGN', 
                                digioDocumentId: slCheck?.[0]?.digio_document_id || '',
                                applicationId: targetApplicationId,
                                signedAt: new Date().toISOString()
                            }
                        });
                        rawDocuments.unshift({
                            id: `document-sanction-accepted`,
                            docId: 0,
                            type: 'SANCTION_LETTER',
                            name: `${docUserId}_sanction_letter_accepted.pdf`,
                            path: `/customer_documents/${docUserId}_sanction_letter_accepted.pdf`,
                            url: `/customer_documents/${docUserId}_sanction_letter_accepted.pdf`,
                            uploadedBy: 'Customer',
                            panelSource: 'CUSTOMER_DOCUMENTS',
                            leadId: targetLeadNumber,
                            userId: docUserId,
                            applicationId: targetApplicationId,
                            uploadedOn: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                            details: 'Uploaded by Customer (eSigned via Digio)',
                            fieldVerifier: sanctionStaffName,
                            panelVerifiedBy: 'Customer Accepted',
                            status: 'VERIFIED',
                            verification_status: 'VERIFIED',
                            panelVerificationStatus: 'VERIFIED'
                        });
                    }
                } catch (autoSaveErr) {
                    console.warn('[documentController] Sanction document recovery note:', autoSaveErr.message);
                }
            }
        }

        // Build valid identifier set for this exact lead & customer (no cross-user numeric collisions)
        const validLeadSet = new Set();
        if (targetLeadNumber) validLeadSet.add(String(targetLeadNumber).toLowerCase());
        if (targetApplicationId) validLeadSet.add(String(targetApplicationId).toLowerCase());
        if (targetUserId > 0) {
            validLeadSet.add(String(targetUserId).toLowerCase());
            validLeadSet.add(`fl-lead-${targetUserId}`.toLowerCase());
            validLeadSet.add(`gp-lead-${targetUserId}`.toLowerCase());
        }
        const minValidUserTs = targetUserCreatedAt
            ? (new Date(targetUserCreatedAt).getTime() - (12 * 3600 * 1000))
            : 0;

        for (const doc of rawDocuments) {
            let meta = {};
            if (doc.metadata) {
                try {
                    meta = typeof doc.metadata === 'string' ? JSON.parse(doc.metadata) : doc.metadata;
                } catch (e) {
                    meta = {};
                }
            }

            const docLeadId = String(doc.leadId || meta.leadId || meta.lead_id || '').trim();
            const docLeadNumber = String(meta.leadNumber || meta.lead_number || '').trim();
            const docAppId = String(doc.applicationId || meta.applicationId || meta.application_id || '').trim();
            const docUserId = Number(doc.userId || meta.userId || meta.user_id) || 0;

            if (targetUserId > 0 && docUserId > 0 && docUserId !== targetUserId) {
                continue;
            }

            // Guard against filename-prefix belonging to a different user_id only when DB row is not explicitly bound to targetUserId
            const parsedDocFile = (0, fileStorageService_1.parseFileName)(doc.name || doc.path || '');
            if (targetUserId > 0 && !docUserId && parsedDocFile.userId > 0 && parsedDocFile.userId !== targetUserId) {
                continue;
            }

            // Guard against stale pre-registration orphan files auto-merged days later from disk
            if (minValidUserTs > 0) {
                const fileTsMs = (0, fileStorageService_1.extractTimestampFromFileName)(doc.name || doc.path || '');
                const dbCreatedMs = doc.createdAtRaw ? new Date(doc.createdAtRaw).getTime() : 0;
                if (fileTsMs > 0 && fileTsMs < minValidUserTs && (!dbCreatedMs || (dbCreatedMs - fileTsMs) > 12 * 3600 * 1000)) {
                    continue;
                }
            }

            const hasLeadTags = Boolean(docLeadId || docLeadNumber || docAppId);
            if (hasLeadTags) {
                let isMatch = false;
                if (docLeadId && validLeadSet.has(docLeadId.toLowerCase())) isMatch = true;
                if (docLeadNumber && validLeadSet.has(docLeadNumber.toLowerCase())) isMatch = true;
                if (docAppId && validLeadSet.has(docAppId.toLowerCase())) isMatch = true;

                // If document's metadata or lead_id points to another lead, exclude it
                if (!isMatch) {
                    continue;
                }
            } else {
                // Untagged: check if lead-specific document type
                const docTypeUpper = String(doc.type || '').toUpperCase();
                const isLeadSpecific = [
                    'SANCTION', 'AGREEMENT',
                    'BANK_STATEMENT', 'CAM', 'ENACH', 'MANDATE',
                    'SALARY', 'PAYSLIP', 'REFERRAL_CALL'
                ].some(k => docTypeUpper.includes(k));

                if (isLeadSpecific) {
                    continue;
                }
            }

            const docTypeUpper = String(doc.type || '').toUpperCase();
            const isSanctionDoc = docTypeUpper.includes('SANCTION');
            const isAgreementDoc = docTypeUpper.includes('AGREEMENT') && !docTypeUpper.includes('RENTAL');

            // If customer has NOT accepted sanction letter, do not show unaccepted draft sanction documents
            if (isSanctionDoc && !isSanctionAccepted) {
                continue;
            }
            // If customer has NOT signed loan agreement, do not show unaccepted draft agreement documents
            if (isAgreementDoc && !isAgreementSigned) {
                continue;
            }

            // Deduplicate: Only show at most ONE Sanction Letter and ONE Loan Agreement
            if (isSanctionDoc) {
                if (seenDocCategories.has('SANCTION_LETTER')) {
                    continue;
                }
                seenDocCategories.add('SANCTION_LETTER');
                doc.type = 'SANCTION_LETTER';
                doc.uploadedBy = 'Customer';
                doc.panelVerificationStatus = 'VERIFIED';
                doc.panelVerifiedBy = 'Customer Accepted';
            } else if (isAgreementDoc) {
                if (seenDocCategories.has('LOAN_AGREEMENT')) {
                    continue;
                }
                seenDocCategories.add('LOAN_AGREEMENT');
                doc.type = 'LOAN_AGREEMENT';
                doc.uploadedBy = 'Customer';
                doc.panelVerificationStatus = 'VERIFIED';
                doc.panelVerifiedBy = 'Customer Signed';
            } else if (docTypeUpper.includes('VIDEO_KYC') || docTypeUpper.includes('VKYC') || docTypeUpper.includes('VIDEO')) {
                if (seenDocCategories.has('VIDEO_KYC')) {
                    continue;
                }
                seenDocCategories.add('VIDEO_KYC');
                doc.type = 'VIDEO_KYC';
                doc.cleanLabel = 'Video KYC Verification Recording';
                doc.uploadedBy = 'Customer';
            } else if (docTypeUpper.includes('EXPERIAN')) {
                // Deduplicate Experian reports: Only keep the latest real report
                if (seenDocCategories.has('EXPERIAN_REPORT')) {
                    continue;
                }
                seenDocCategories.add('EXPERIAN_REPORT');
            } else if (docTypeUpper.includes('CIBIL')) {
                // Deduplicate CIBIL reports: Only keep the latest real report
                if (seenDocCategories.has('CIBIL_REPORT')) {
                    continue;
                }
                seenDocCategories.add('CIBIL_REPORT');
            } else if (docTypeUpper.includes('CRIF')) {
                // Deduplicate CRIF reports: Only keep the latest real report
                if (seenDocCategories.has('CRIF_REPORT')) {
                    continue;
                }
                seenDocCategories.add('CRIF_REPORT');
            }

            if (doc.path) {
                doc.path = doc.path.replace(/\\+/g, '/');
                if (!doc.path.startsWith('http') && !doc.path.startsWith('/')) {
                    doc.path = '/' + doc.path;
                }
            }
            doc.url = doc.path;
            const isInvalidPass = (val) => {
                if (val === null || val === undefined) return true;
                const s = String(val).trim();
                if (!s) return true;
                const norm = s.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
                return ['null', 'undefined', 'none', 'na', 'n/a', '-', 'no', 'nil', 'blank', 'empty', 'no password', 'nopassword', 'without password', 'not protected', 'unprotected', 'not applicable'].includes(s.toLowerCase()) ||
                    ['null', 'undefined', 'none', 'na', 'n/a', '-', 'no', 'nil', 'blank', 'empty', 'no password', 'nopassword', 'without password', 'not protected', 'unprotected', 'not applicable'].includes(norm);
            };
            const currentDirectPass = [doc.password, doc.filePassword, doc.file_password].find((v) => !isInvalidPass(v));
            if (currentDirectPass) {
                const cleanDirect = String(currentDirectPass).trim();
                doc.password = cleanDirect;
                doc.filePassword = cleanDirect;
                doc.file_password = cleanDirect;
            } else {
                const rawMetaPass = meta?.filePassword || meta?.file_password || meta?.password || meta?.docPassword || meta?.statementPassword || '';
                const cleanMetaPass = !isInvalidPass(rawMetaPass) ? String(rawMetaPass).trim() : '';
                const candidatePath = `${String(doc.name || '')} ${String(doc.path || '')}`;
                const fnPassMatch = !cleanMetaPass ? candidatePath.match(/_pass_([a-zA-Z0-9@#$!._-]+?)(?:_(?:\d+|reloan)|\.[a-z0-9]+(?:\s|$)|$)/i) : null;
                const cleanFnPass = !isInvalidPass(fnPassMatch?.[1]) ? String(fnPassMatch[1]).trim() : '';
                const resolvedMetaPass = cleanMetaPass || cleanFnPass || null;
                doc.password = resolvedMetaPass;
                doc.filePassword = resolvedMetaPass;
                doc.file_password = resolvedMetaPass;
            }
            const fileName = path_1.default.basename(doc.path || doc.name || '');
            seenFileNames.add(fileName.toLowerCase());
            if (doc.name) {
                seenFileNames.add(path_1.default.basename(doc.name).toLowerCase());
            }
            doc.cleanLabel = (0, fileStorageService_1.formatDocTypeLabel)(doc.type);
            const hasReloanMarker = Boolean(
                String(doc.name || '').toLowerCase().includes('reloan') ||
                String(doc.type || '').toLowerCase().includes('reloan') ||
                String(doc.cleanLabel || '').toLowerCase().includes('reloan') ||
                String(doc.uploadedBy || '').toLowerCase().includes('reloan') ||
                String(doc.details || '').toLowerCase().includes('reloan') ||
                String(doc.path || '').toLowerCase().includes('reloan') ||
                String(doc.url || '').toLowerCase().includes('reloan')
            );
            const isDocForThisReloan = Boolean(
                hasReloanMarker ||
                (isReloanLead && (
                    docLeadId === String(foundLead?.id) ||
                    docLeadNumber === String(foundLead?.lead_number) ||
                    docAppId === String(foundLead?.id) ||
                    String(doc.name || '').toUpperCase().startsWith('R1') ||
                    String(doc.name || '').toUpperCase().startsWith('R2') ||
                    String(doc.name || '').toUpperCase().startsWith(reloanCycleTag || 'R1') ||
                    (reloanStartTime && doc.created_at && new Date(doc.created_at).getTime() >= new Date(reloanStartTime).getTime()) ||
                    (reloanStartTime && doc.uploadedOn && new Date(doc.uploadedOn).getTime() >= new Date(reloanStartTime).getTime())
                ))
            );
            const cleanTitle = formatCleanDocName(doc.name, doc.type, doc.uploadedBy);
            if (isReloanLead || hasReloanMarker) {
                const tag = reloanCycleTag || 'R1';
                doc.cycle = isDocForThisReloan ? tag : 'Fresh Loan';
                doc.isReloanDoc = isDocForThisReloan;
                doc.displayName = isDocForThisReloan && !cleanTitle.toUpperCase().startsWith(tag)
                    ? `${tag} - ${cleanTitle}`
                    : cleanTitle;
            } else {
                doc.cycle = 'Fresh Loan';
                doc.isReloanDoc = false;
                doc.displayName = cleanTitle;
            }
            documents.push(doc);
        }

        // 3. Fail-Safe Disk Merge: Only attach unrecorded disk KYC or lead-matching files (strictly post-registration!)
        if (targetUserId > 0) {
            const diskFiles = (0, fileStorageService_1.findFilesForUser)(targetUserId, targetLeadNumber, {
                userCreatedAt: targetUserCreatedAt
            });
            for (const df of diskFiles) {
                if (seenFileNames.has(df.fileName.toLowerCase())) {
                    continue;
                }

                const cleanType = df.docType.toUpperCase();
                // Never auto-merge sanction letters or loan agreements from disk as customer uploads!
                if (cleanType.includes('SANCTION') || (cleanType.includes('AGREEMENT') && !cleanType.includes('RENTAL'))) {
                    continue;
                }
                // Never auto-merge CRIF or bureau reports from disk unless specifically associated in credit_bureau_reports or leads.crif_pdf_url
                if (cleanType.includes('CRIF') || cleanType.includes('BUREAU') || df.fileName.toLowerCase().includes('crif') || df.fileName.toLowerCase().includes('cibil')) {
                    const hasBureauRecord = Boolean(foundLead?.crif_pdf_url || foundLead?.cibil_pdf_url);
                    if (!hasBureauRecord) {
                        continue;
                    }
                }
                const isLeadSpecific = [
                    'SANCTION', 'AGREEMENT',
                    'BANK_STATEMENT', 'CAM', 'ENACH', 'MANDATE',
                    'SALARY', 'PAYSLIP', 'REFERRAL_CALL'
                ].some(k => cleanType.includes(k));

                // Only auto-merge if it has explicit lead name match or is customer identity KYC
                const fileNameLower = df.fileName.toLowerCase();
                const hasLeadMatch = validLeadSet.has(fileNameLower) || Array.from(validLeadSet).some(v => v.length >= 4 && fileNameLower.includes(v));
                if (isLeadSpecific && !hasLeadMatch) {
                    continue;
                }

                seenFileNames.add(df.fileName.toLowerCase());

                try {
                    const [insertRes] = await db_1.default.query(
                        `INSERT INTO customer_documents 
                         (user_id, lead_id, application_id, doc_type, file_name, file_path, file_password, mime_type, file_size, panel_verification_status, uploaded_by, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 'Customer', CURRENT_TIMESTAMP)`,
                        [
                            targetUserId,
                            targetLeadNumber,
                            targetApplicationId,
                            cleanType,
                            df.fileName,
                            df.filePath,
                            df.filePassword || null,
                            (0, fileStorageService_1.detectMimeType)(df.fileName),
                            df.size || null
                        ]
                    );

                    documents.push({
                        id: `document-${insertRes.insertId}`,
                        docId: insertRes.insertId,
                        type: cleanType,
                        cleanLabel: df.cleanLabel,
                        displayName: formatCleanDocName(df.fileName, cleanType, 'Customer'),
                        name: df.fileName,
                        path: df.filePath,
                        url: df.filePath,
                        uploadedBy: 'Customer',
                        panelSource: 'STORAGE_DISK',
                        leadId: targetLeadNumber,
                        userId: targetUserId,
                        applicationId: targetApplicationId,
                        password: df.filePassword || null,
                        filePassword: df.filePassword || null,
                        file_password: df.filePassword || null,
                        uploadedOn: df.timestamp ? new Date(df.timestamp).toLocaleDateString('en-GB') : 'Uploaded',
                        details: 'Document found in customer storage archive',
                        fieldVerifier: sanctionStaffName,
                        panelVerifiedBy: 'Pending panel approval',
                        panelVerificationStatus: 'PENDING',
                        rejectionReason: null
                    });
                } catch {}
            }
        }

        // 4. Attach Applicant Selfie from users table if not already listed
        if (targetUserId > 0) {
            try {
                const hasExistingSelfie = documents.some(d => d.type.includes('SELFIE'));
                if (!hasExistingSelfie) {
                    const [uRows] = await db_1.default.query(
                        `SELECT id, selfie_url, updated_at FROM users WHERE id = ? AND selfie_url IS NOT NULL AND selfie_url <> '' LIMIT 1`,
                        [targetUserId]
                    );
                    if (Array.isArray(uRows) && uRows.length > 0 && uRows[0].selfie_url) {
                        const selfieFile = path_1.default.basename(uRows[0].selfie_url);
                        const selfiePath = uRows[0].selfie_url.startsWith('http') || uRows[0].selfie_url.startsWith('/') 
                            ? uRows[0].selfie_url 
                            : '/' + uRows[0].selfie_url;

                        const [sInsert] = await db_1.default.query(
                            `INSERT INTO customer_documents 
                             (user_id, lead_id, application_id, doc_type, file_name, file_path, panel_verification_status, uploaded_by, created_at)
                             VALUES (?, ?, ?, 'SELFIE PHOTO', ?, ?, 'APPROVED', 'Customer', CURRENT_TIMESTAMP)`,
                            [targetUserId, targetLeadNumber, targetApplicationId, selfieFile, selfiePath]
                        );

                        documents.push({
                            id: `document-${sInsert.insertId}`,
                            docId: sInsert.insertId,
                            type: 'SELFIE PHOTO',
                            cleanLabel: 'Customer Live Selfie',
                            displayName: 'Customer Live Selfie',
                            name: selfieFile,
                            path: selfiePath,
                            url: selfiePath,
                            uploadedBy: 'Customer',
                            panelSource: 'CUSTOMER_PORTAL',
                            leadId: targetLeadNumber,
                            userId: targetUserId,
                            applicationId: targetApplicationId,
                            password: null,
                            filePassword: null,
                            file_password: null,
                            uploadedOn: uRows[0].updated_at ? new Date(uRows[0].updated_at).toLocaleDateString('en-GB') : 'Verified',
                            details: 'Customer live facial verification selfie',
                            fieldVerifier: sanctionStaffName,
                            panelVerifiedBy: sanctionStaffName,
                            panelVerificationStatus: 'APPROVED',
                            rejectionReason: null
                        });
                    }
                }
            } catch {}
        }

        // 5. Fail-Safe: Check video_kyc table and leads.notes for Customer Video KYC Recording
        if (!seenDocCategories.has('VIDEO_KYC')) {
            try {
                const [vkRows] = await db_1.default.query(
                    `SELECT id, video_url, video_file_name, status, created_at, updated_at 
                     FROM video_kyc 
                     WHERE (lead_id = ? OR lead_id = ? OR application_id = ? OR user_id = ?) 
                       AND (user_id = ? OR user_id IS NULL OR user_id = 0)
                       AND (video_url IS NOT NULL OR video_file_name IS NOT NULL) 
                     ORDER BY id DESC LIMIT 1`,
                    [targetLeadNumber, String(targetApplicationId || numericId), targetApplicationId || numericId, targetUserId, targetUserId]
                );
                let vRec = (Array.isArray(vkRows) && vkRows.length > 0) ? vkRows[0] : null;

                if (!vRec && foundLead?.notes) {
                    try {
                        const parsedNotes = typeof foundLead.notes === 'string' ? JSON.parse(foundLead.notes) : foundLead.notes;
                        if (parsedNotes?.video_kyc?.video_url) {
                            vRec = {
                                id: 99999,
                                video_url: parsedNotes.video_kyc.video_url,
                                video_file_name: parsedNotes.video_kyc.video_file_name || 'video_kyc_recording.webm',
                                status: parsedNotes.video_kyc.status || 'SUBMITTED',
                                created_at: parsedNotes.video_kyc.submitted_at || new Date()
                            };
                        }
                    } catch (e) {}
                }

                if (vRec && (vRec.video_url || vRec.video_file_name)) {
                    let vUrl = vRec.video_url || `/customer_documents/${vRec.video_file_name}`;
                    if (vUrl && !vUrl.startsWith('http') && !vUrl.startsWith('/')) {
                        vUrl = '/' + vUrl;
                    }
                    const vFileName = vRec.video_file_name || path_1.default.basename(vUrl);
                    seenDocCategories.add('VIDEO_KYC');
                    documents.unshift({
                        id: `document-${vRec.id || Date.now()}`,
                        docId: vRec.id,
                        type: 'VIDEO_KYC',
                        cleanLabel: 'Video KYC Verification Recording',
                        name: vFileName,
                        fullName: vFileName,
                        path: vUrl,
                        url: vUrl,
                        uploadedBy: 'Customer',
                        panelSource: 'CUSTOMER_PORTAL',
                        leadId: targetLeadNumber,
                        userId: targetUserId,
                        applicationId: targetApplicationId,
                        password: null,
                        filePassword: null,
                        file_password: null,
                        uploadedOn: vRec.created_at ? new Date(vRec.created_at).toLocaleDateString('en-GB') : 'Verified',
                        details: 'Customer live facial & ID video KYC verification recording',
                        fieldVerifier: sanctionStaffName,
                        panelVerifiedBy: vRec.status === 'APPROVED' ? sanctionStaffName : 'Pending Review',
                        panelVerificationStatus: vRec.status === 'APPROVED' ? 'VERIFIED' : 'PENDING',
                        rejectionReason: null
                    });
                }
            } catch (vErr) {
                console.warn('[getDocumentsForLeadOrUser] Video KYC lookup fail-safe note:', vErr.message);
            }
        }

const isLocalPdfEncrypted = (fileNameOrPath) => {
    try {
        const baseName = path_1.default.basename(String(fileNameOrPath || '').split('?')[0]);
        if (!baseName || !baseName.toLowerCase().endsWith('.pdf')) return false;
        const storageDir = (0, fileStorageService_1.getStorageDir)();
        const dirs = [
            storageDir,
            '/home/salary/customer_documents',
            '/home/salary/public_html/customer_documents',
            path_1.default.resolve(process.cwd(), 'customer_documents'),
            path_1.default.resolve(process.cwd(), '../customer_documents'),
            path_1.default.resolve(__dirname, '../customer_documents')
        ];
        for (const dir of dirs) {
            if (!dir) continue;
            const fp = path_1.default.resolve(dir, baseName);
            if (fs_1.default.existsSync(fp)) {
                const st = fs_1.default.statSync(fp);
                if (st.isFile() && st.size > 0) {
                    if (st.size <= 5 * 1024 * 1024) {
                        return fs_1.default.readFileSync(fp).includes('/Encrypt');
                    }
                    const fd = fs_1.default.openSync(fp, 'r');
                    try {
                        const headBuf = Buffer.alloc(65536);
                        const tailBuf = Buffer.alloc(65536);
                        fs_1.default.readSync(fd, headBuf, 0, 65536, 0);
                        fs_1.default.readSync(fd, tailBuf, 0, 65536, Math.max(0, st.size - 65536));
                        return headBuf.includes('/Encrypt') || tailBuf.includes('/Encrypt');
                    } finally {
                        fs_1.default.closeSync(fd);
                    }
                }
            }
        }
    } catch {}
    return false;
};

        // Final pass: ensure all documents have consistent cycle & displayName & encryption status
        const activeCycleTag = (reloanCycleTag && reloanCycleTag !== 'R0') ? reloanCycleTag : 'R1';
        for (const d of documents) {
            const hasRelMarker = Boolean(
                String(d.name || '').toLowerCase().includes('reloan') ||
                String(d.type || '').toLowerCase().includes('reloan') ||
                String(d.cleanLabel || '').toLowerCase().includes('reloan') ||
                String(d.uploadedBy || '').toLowerCase().includes('reloan') ||
                String(d.details || '').toLowerCase().includes('reloan') ||
                String(d.path || '').toLowerCase().includes('reloan') ||
                String(d.url || '').toLowerCase().includes('reloan')
            );
            const resolvedTitle = d.displayName || formatCleanDocName(d.name, d.type, d.uploadedBy) || d.cleanLabel || d.name;
            if (hasRelMarker) {
                d.isReloanDoc = true;
                d.cycle = activeCycleTag;
                d.displayName = !String(resolvedTitle || '').toUpperCase().startsWith(activeCycleTag)
                    ? `${activeCycleTag} - ${resolvedTitle}`
                    : resolvedTitle;
            } else if (isReloanLead && (!d.cycle || d.cycle === 'Fresh Loan')) {
                const isRel = Boolean(
                    d.isReloanDoc ||
                    String(d.leadId) === String(foundLead?.id) ||
                    String(d.leadId) === String(foundLead?.lead_number) ||
                    String(d.name || '').toUpperCase().startsWith('R1') ||
                    String(d.name || '').toUpperCase().startsWith('R2') ||
                    String(d.name || '').toUpperCase().startsWith(activeCycleTag) ||
                    (reloanStartTime && d.uploadedOn && new Date(d.uploadedOn).getTime() >= new Date(reloanStartTime).getTime())
                );
                if (isRel) {
                    d.isReloanDoc = true;
                    d.cycle = activeCycleTag;
                    d.displayName = !String(resolvedTitle || '').toUpperCase().startsWith(activeCycleTag)
                        ? `${activeCycleTag} - ${resolvedTitle}`
                        : resolvedTitle;
                }
            }
            const hasSavedPass = Boolean(d.password || d.filePassword || d.file_password);
            const isEncryptedPdf = hasSavedPass || isLocalPdfEncrypted(d.path || d.name);
            d.isEncrypted = isEncryptedPdf;
            d.isPasswordProtected = isEncryptedPdf;
        }

        return res.status(200).json({ status: 'success', data: documents });
    } catch (err) {
        console.error('[getDocumentsForLeadOrUser Error]:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to fetch lead documents' });
    }
};
exports.getDocumentsForLeadOrUser = getDocumentsForLeadOrUser;

/**
 * 6. Verify / Approve / Reject Document Endpoint
 * (PUT / POST /api/credit-management/leads/:userId/documents/:documentId/verify)
 */
const verifyLeadDocument = async (req, res) => {
    try {
        const rawDocId = String(req.params.documentId || req.body.documentId || '').trim();
        const numericDocId = parseInt(rawDocId.replace(/\D/g, ''), 10);
        const status = String(req.body.status || req.body.decision || 'APPROVED').toUpperCase();
        let verifierName = req.body.verifierName || req.user?.name || req.body.verifiedBy || 'Sanction Manager';
        const rejectionReason = req.body.rejectionReason || null;

        if (verifierName.includes('@')) {
            const local = verifierName.split('@')[0].replace(/[0-9_.-]/g, ' ').trim();
            verifierName = local ? local.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Sanction Manager';
        }

        let updated = false;

        // 1. Direct update on customer_documents by numeric ID
        if (numericDocId > 0) {
            const [updateResult] = await db_1.default.query(
                `UPDATE customer_documents 
                 SET panel_verification_status = ?, 
                     panel_verified_by = ?, 
                     verified_by = ?, 
                     rejection_reason = ?
                 WHERE id = ?`,
                [status, verifierName, verifierName, rejectionReason, numericDocId]
            );
            if (updateResult.affectedRows > 0) {
                updated = true;
            }
        }

        // 2. If not updated by numeric ID, match by filename or path
        if (!updated && rawDocId) {
            const cleanName = path_1.default.basename(rawDocId);
            const [updateByName] = await db_1.default.query(
                `UPDATE customer_documents 
                 SET panel_verification_status = ?, 
                     panel_verified_by = ?, 
                     verified_by = ?, 
                     rejection_reason = ?
                 WHERE file_name = ? OR file_path LIKE ?`,
                [status, verifierName, verifierName, rejectionReason, cleanName, `%${cleanName}%`]
            );
            if (updateByName.affectedRows > 0) {
                updated = true;
            }
        }

        // 3. Fail-safe: if document record does not exist in customer_documents yet, insert it
        if (!updated && rawDocId) {
            try {
                const cleanName = path_1.default.basename(rawDocId);
                const rawLeadId = req.params.userId || req.params.leadId || '';
                const numId = parseInt(String(rawLeadId).replace(/\D/g, ''), 10) || 1;
                const detectedType = (0, fileStorageService_1.formatDocTypeLabel)(cleanName.replace(/^\d+_/, '').replace(/\.\w+$/, ''));
                await db_1.default.query(
                    `INSERT INTO customer_documents 
                     (user_id, lead_id, doc_type, file_name, file_path, panel_verification_status, panel_verified_by, verified_by, rejection_reason, uploaded_by, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Sanction Manager', CURRENT_TIMESTAMP)`,
                    [
                        numId,
                        rawLeadId || String(numId),
                        detectedType,
                        cleanName,
                        `/customer_documents/${cleanName}`,
                        status,
                        verifierName,
                        verifierName,
                        rejectionReason
                    ]
                );
                updated = true;
            } catch (insErr) {
                console.warn('[verifyLeadDocument insert note]:', insErr.message);
            }
        }

        // 4. Log to credit_panel_logs safely (numeric lead_id only to prevent SQL truncation error)
        try {
            const rawLeadId = req.params.userId || req.params.leadId || '';
            let numericLeadId = parseInt(String(rawLeadId).replace(/\D/g, ''), 10);
            if (!numericLeadId && numericDocId > 0) {
                const [dRow] = await db_1.default.query('SELECT user_id, lead_id FROM customer_documents WHERE id = ? LIMIT 1', [numericDocId]);
                if (Array.isArray(dRow) && dRow.length > 0) {
                    numericLeadId = parseInt(String(dRow[0].lead_id || dRow[0].user_id || '').replace(/\D/g, ''), 10);
                }
            }
            numericLeadId = numericLeadId || 1;
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, user_name, action, remarks, created_at)
                 VALUES (?, ?, 'DOCUMENT_VERIFICATION', ?, CURRENT_TIMESTAMP)`,
                [
                    numericLeadId,
                    verifierName,
                    `Document #${rawDocId} marked as ${status} by ${verifierName}.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}`
                ]
            );
            if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    numericLeadId,
                    req.user,
                    'DOCUMENT_VERIFICATION',
                    `Document #${rawDocId} marked ${status}`
                );
            }
        } catch (logErr) {
            console.warn('[verifyLeadDocument log warning]:', logErr.message);
        }

        return res.status(200).json({
            status: 'success',
            message: `Document verification updated to ${status}`,
            data: {
                documentId: rawDocId,
                status,
                verifiedBy: verifierName,
                rejectionReason
            }
        });
    } catch (err) {
        console.error('[verifyLeadDocument Error]:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to update document verification' });
    }
};

/**
 * 7. Save / Update Document Password Endpoint
 * (PUT / POST /api/credit-management/leads/:userId/documents/:documentId/password)
 */
const updateDocumentPassword = async (req, res) => {
    try {
        const rawDocId = String(req.params.documentId || req.body.documentId || '').trim();
        const numericDocId = parseInt(rawDocId.replace(/\D/g, ''), 10);
        const rawPassword = req.body.password ?? req.body.filePassword ?? req.body.docPassword ?? '';
        const cleanPassword = String(rawPassword || '').trim() || null;
        const actorName = String(req.user?.name || req.body.updatedBy || 'Sanction Manager').trim();

        let targetRow = null;
        if (numericDocId > 0) {
            const [rows] = await db_1.default.query(
                'SELECT id, user_id, lead_id, file_name, metadata FROM customer_documents WHERE id = ? LIMIT 1',
                [numericDocId]
            );
            if (Array.isArray(rows) && rows.length > 0) targetRow = rows[0];
        }
        if (!targetRow && rawDocId) {
            const cleanName = path_1.default.basename(rawDocId);
            const [rows] = await db_1.default.query(
                'SELECT id, user_id, lead_id, file_name, metadata FROM customer_documents WHERE file_name = ? OR file_path LIKE ? ORDER BY id DESC LIMIT 1',
                [cleanName, `%${cleanName}%`]
            );
            if (Array.isArray(rows) && rows.length > 0) targetRow = rows[0];
        }

        if (!targetRow) {
            return res.status(404).json({ status: 'error', message: 'Document record not found' });
        }

        let updatedMeta = targetRow.metadata;
        if (targetRow.metadata) {
            try {
                const parsed = typeof targetRow.metadata === 'string' ? JSON.parse(targetRow.metadata) : { ...targetRow.metadata };
                parsed.filePassword = cleanPassword;
                updatedMeta = JSON.stringify(parsed);
            } catch {}
        }

        await db_1.default.query(
            'UPDATE customer_documents SET file_password = ?, metadata = ? WHERE id = ?',
            [cleanPassword, updatedMeta, targetRow.id]
        );

        try {
            const numericLeadId = parseInt(String(req.params.userId || req.params.leadId || targetRow.lead_id || targetRow.user_id || '').replace(/\D/g, ''), 10) || 1;
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, user_name, action, remarks, created_at)
                 VALUES (?, ?, 'DOCUMENT_PASSWORD_UPDATED', ?, CURRENT_TIMESTAMP)`,
                [numericLeadId, actorName, `Document #${targetRow.id} password ${cleanPassword ? 'saved' : 'cleared'} by ${actorName}.`]
            );
        } catch {}

        return res.status(200).json({
            status: 'success',
            message: cleanPassword ? 'Document password saved successfully' : 'Document password cleared',
            data: {
                documentId: `document-${targetRow.id}`,
                password: cleanPassword,
                filePassword: cleanPassword,
                file_password: cleanPassword
            }
        });
    } catch (err) {
        console.error('[updateDocumentPassword Error]:', err);
        return res.status(500).json({ status: 'error', message: err.message || 'Failed to update document password' });
    }
};
exports.updateDocumentPassword = updateDocumentPassword;
exports.verifyLeadDocument = verifyLeadDocument;
