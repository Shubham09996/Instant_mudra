"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLatestBankStatementAnalysis = exports.cancelBankStatementRequest = exports.checkBankStatementStatus = exports.analyzeBankStatement = exports.uploadBankStatement = exports.getBankStatementSource = exports.fetchFileBuffer = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const axios_1 = __importDefault(require("axios"));
const form_data_1 = __importDefault(require("form-data"));
const pdf_lib_1 = require("pdf-lib");
const db_1 = __importDefault(require("../../config/db"));
const fileUtils_1 = require("../../utils/fileUtils");
const extractedLeads_1 = require("./extractedLeads");
const apiLogger_1 = require("../../services/apiLogger");
const cloudinary_service_1 = require("../../services/cloudinary.service");
const fetchFileBuffer = async (filePathOrUrl) => {
    if (!filePathOrUrl) {
        throw new Error("No file path or URL provided");
    }
    if (filePathOrUrl.startsWith("http://") || filePathOrUrl.startsWith("https://")) {
        const urlFilename = path_1.default.basename(filePathOrUrl.split("?")[0]);
        if (filePathOrUrl.includes("res.cloudinary.com") && cloudinary_service_1.isCloudinaryConfigured()) {
            const cldBuf = await cloudinary_service_1.fetchCloudinaryBuffer(filePathOrUrl);
            if (cldBuf && cldBuf.length > 0) {
                return {
                    buffer: cldBuf,
                    filename: urlFilename || "document.pdf",
                };
            }
        }
        const res = await axios_1.default.get(filePathOrUrl, { responseType: "arraybuffer", timeout: 30000 });
        return {
            buffer: Buffer.from(res.data),
            filename: urlFilename || "document.pdf",
        };
    }
    const cleanBasename = path_1.default.basename(filePathOrUrl);
    const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
    const candidatePaths = [
        filePathOrUrl,
        path_1.default.join(uploadsDir, cleanBasename),
        path_1.default.resolve(process.cwd(), filePathOrUrl.replace(/^\/+/, '')),
        path_1.default.resolve(process.cwd(), 'customer_documents', cleanBasename)
    ];
    for (const p of candidatePaths) {
        if (fs_1.default.existsSync(p)) {
            return {
                buffer: fs_1.default.readFileSync(p),
                filename: cleanBasename || "document.pdf",
            };
        }
    }
    return {
        buffer: fs_1.default.readFileSync(filePathOrUrl),
        filename: cleanBasename || "document.pdf",
    };
};
exports.fetchFileBuffer = fetchFileBuffer;
const convertImageToPdfBuffer = async (imageBuffer, filename) => {
    // If already a valid PDF
    if (imageBuffer && imageBuffer.length >= 4 && imageBuffer[0] === 0x25 && imageBuffer[1] === 0x50 && imageBuffer[2] === 0x44 && imageBuffer[3] === 0x46) {
        return { buffer: imageBuffer, filename: filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf` };
    }
    try {
        const isPng = imageBuffer && imageBuffer.length >= 4 && imageBuffer[0] === 0x89 && imageBuffer[1] === 0x50 && imageBuffer[2] === 0x4E && imageBuffer[3] === 0x47;
        const pdfDoc = await pdf_lib_1.PDFDocument.create();
        let embeddedImage;
        if (isPng) {
            embeddedImage = await pdfDoc.embedPng(imageBuffer);
        } else {
            embeddedImage = await pdfDoc.embedJpg(imageBuffer);
        }
        const { width, height } = embeddedImage.scale(1);
        const page = pdfDoc.addPage([width, height]);
        page.drawImage(embeddedImage, {
            x: 0,
            y: 0,
            width,
            height
        });
        const pdfBytes = await pdfDoc.save();
        return {
            buffer: Buffer.from(pdfBytes),
            filename: `${filename.replace(/\.[^/.]+$/, '')}.pdf`
        };
    } catch (err) {
        console.warn("Could not wrap image into PDF, using raw buffer:", err.message);
        return { buffer: imageBuffer, filename: filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf` };
    }
};
/**
 * Resolves numeric user_id from leadId string/number
 */
const resolveUserId = async (leadId) => {
    try {
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(leadId);
        return context.primaryUserId || null;
    }
    catch (err) {
        console.error("Error resolving user id:", err);
    }
    return null;
};
/**
 * Locate a file on disk from relative / absolute, customer_documents, or uploads path
 */
const resolveFilePath = (storedPathOrName) => {
    if (!storedPathOrName)
        return null;
    const clean = storedPathOrName.replace(/^(\/|\\)+/, "").replace(/\\+/g, "/");
    const filename = path_1.default.basename(clean);
    const uploadsBase = (0, fileUtils_1.getUploadsBaseDir)();
    const storageBase = (0, fileUtils_1.getStorageDir)();
    const possiblePaths = [
        clean,
        storedPathOrName,
        path_1.default.join(storageBase, filename),
        path_1.default.join(storageBase, clean),
        path_1.default.join('/home/salary/customer_documents', filename),
        path_1.default.join('/home/salary/public_html/customer_documents', filename),
        path_1.default.resolve(process.cwd(), 'customer_documents', filename),
        path_1.default.resolve(process.cwd(), 'uploads', filename),
        path_1.default.join(uploadsBase, filename),
        path_1.default.join(uploadsBase, clean),
        path_1.default.resolve(process.cwd(), clean),
        path_1.default.join(__dirname, '../../customer_documents', filename),
        path_1.default.join(__dirname, '../../../customer_documents', filename),
        path_1.default.join('C:/sanction panel/customer_documents', filename),
        path_1.default.join('C:/Sanction_NEW/sanction panel/server/customer_documents', filename),
        path_1.default.join('C:/sanction panel/sanction panel/server/customer_documents', filename),
    ];
    for (const p of possiblePaths) {
        try {
            if (fs_1.default.existsSync(p) && fs_1.default.statSync(p).isFile()) {
                return p;
            }
        } catch (e) {}
    }
    return null;
};
/**
 * Statement Analyzer API Credentials from .env with automatic invalid-key filtering
 */
const getAnalyzerCredentials = () => {
    let baseUrl = process.env.STATEMENT_ANALYZER_BASE_URL || process.env.IDSPAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com/api/v1/bank-statement-analyzer-v2';
    
    // If set to legacy statement-analyzer on hostinger gateway, automatically use active v2 direct analyzer
    if (baseUrl.includes('brown-goldfish-546701.hostingersite.com') && baseUrl.endsWith('/api/v1/statement-analyzer')) {
        baseUrl = 'https://brown-goldfish-546701.hostingersite.com/api/v1/bank-statement-analyzer-v2';
    }
    
    let apiId = process.env.STATEMENT_ANALYZER_API_ID || process.env.BHARAT_API_ID || process.env.IDSPAY_API_ID || process.env.APIid || 'APIDDBCA70';
    let apiKey = process.env.STATEMENT_ANALYZER_KEY || process.env.STATEMENT_ANALYZER_API_KEY || process.env.BHARAT_API_KEY || process.env.IDSPAY_API_KEY || process.env.APIkey || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4';
    let tokenId = process.env.STATEMENT_ANALYZER_TOKEN_ID || process.env.BHARAT_TOKEN_ID || process.env.IDSPAY_TOKEN_ID || process.env.PENNY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf';
    let token = process.env.STATEMENT_ANALYZER_TOKEN || process.env.IDSPAY_TOKEN || '';

    if (!baseUrl || !apiId || !apiKey || !tokenId) {
        throw new Error('Bank statement analyzer credentials are not fully configured in environment variables.');
    }
    return { baseUrl, apiId, apiKey, tokenId, token };
};
// Endpoint 1: Get source of Bank Statement (from customer_documents)
const getBankStatementSource = async (req, res) => {
    try {
        const { leadId } = req.params;
        const leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(leadIdStr);
        const { userIds, leadIds, primaryUserId, primaryLeadNumber, userCreatedAt, applicationIds = [] } = context;
        const minValidUserTs = userCreatedAt ? (new Date(userCreatedAt).getTime() - (12 * 3600 * 1000)) : 0;
        // 1. Primary Check: customer_documents table for 'Bank Statement'
        try {
            const metadataLikePatterns = [];
            if (primaryLeadNumber && primaryLeadNumber.length >= 6) metadataLikePatterns.push(`%${primaryLeadNumber}%`);
            leadIds.forEach(lid => { if (lid && lid.length >= 6) metadataLikePatterns.push(`%${lid}%`); });
            const [docRows] = await db_1.default.query(`SELECT id, user_id, lead_id, application_id, doc_type, file_name, file_path, file_password, uploaded_by, created_at, metadata
         FROM customer_documents 
         WHERE (
           (lead_id IN (?) AND (user_id IN (?) OR user_id IS NULL OR user_id = 0))
           OR (application_id IS NOT NULL AND application_id IN (?) AND (user_id IN (?) OR user_id IS NULL OR user_id = 0))
           OR user_id IN (?)
           ${metadataLikePatterns.length > 0 ? `OR (${metadataLikePatterns.map(() => 'metadata LIKE ?').join(' OR ')})` : ''}
         )
           AND (doc_type = 'Bank Statement' OR doc_type LIKE '%Bank Statement%' OR doc_type LIKE '%statement%' OR doc_type LIKE '%bank_statement%' OR file_name LIKE '%statement%' OR file_name LIKE '%bank%')
         AND file_name NOT LIKE '%bsa_report%' AND file_name NOT LIKE '%_report.pdf%' AND doc_type NOT LIKE '%Report%' AND doc_type NOT LIKE '%BSA_REPORT%'
         ORDER BY id DESC`, [leadIds.length ? leadIds : ['__NO_MATCH__'], userIds, applicationIds.length ? applicationIds : [0], userIds, userIds, ...metadataLikePatterns]);
            
            const matchedDocs = (Array.isArray(docRows) ? docRows : []).filter(d => (0, extractedLeads_1.matchesLeadDocument)(d, context));
            if (matchedDocs.length > 0) {
                const doc = matchedDocs[0];
                const isRemote = doc.file_path && (doc.file_path.startsWith('http://') || doc.file_path.startsWith('https://'));
                const foundPath = isRemote ? doc.file_path : (resolveFilePath(doc.file_path || doc.file_name) || doc.file_path || doc.file_name);
                res.json({
                    success: true,
                    source: 'DATABASE',
                    fileName: doc.file_name || path_1.default.basename(foundPath),
                    filePath: doc.file_path || foundPath,
                    url: doc.file_path || foundPath,
                    filePassword: doc.file_password || null,
                    password: doc.file_password || null,
                    isCloudinary: Boolean(isRemote),
                    uploadedAt: doc.created_at,
                    uploadedBy: doc.uploaded_by || 'Customer'
                });
                return;
            }
        }
        catch (errDocs) {
            console.warn("Error querying customer_documents:", errDocs);
        }
        // 2. Secondary Check: telecaller_missing_docs table
        try {
            const [missingRows] = await db_1.default.query(`SELECT customer_update FROM telecaller_missing_docs 
         WHERE user_id IN (?) AND name LIKE '%Bank Statement%' AND status = 'UPLOADED'
         ORDER BY requested_on DESC LIMIT 1`, [userIds]);
            if (Array.isArray(missingRows) && missingRows.length > 0) {
                const doc = missingRows[0];
                if (doc.customer_update && doc.customer_update.startsWith('Uploaded: ')) {
                    const filePath = doc.customer_update.replace('Uploaded: ', '').trim();
                    const foundPath = resolveFilePath(filePath);
                    if (foundPath) {
                        res.json({
                            success: true,
                            source: 'DATABASE',
                            fileName: path_1.default.basename(foundPath),
                            filePath: foundPath,
                            uploadedAt: new Date()
                        });
                        return;
                    }
                }
            }
        }
        catch (errMissing) { }
        // 3. Third Check: bank_statement_analysis table for previous upload
        try {
            const [bsaRows] = await db_1.default.query(`SELECT file_name, created_at FROM bank_statement_analysis 
         WHERE (lead_id IN (?) OR lead_id IN (?)) AND file_name NOT LIKE '%bsa_report%' ORDER BY id DESC LIMIT 1`, [leadIds, userIds.map(String)]);
            if (Array.isArray(bsaRows) && bsaRows.length > 0) {
                const bsa = bsaRows[0];
                const foundPath = resolveFilePath(bsa.file_name);
                if (foundPath) {
                    res.json({
                        success: true,
                        source: 'DATABASE',
                        fileName: bsa.file_name,
                        filePath: foundPath,
                        uploadedAt: bsa.created_at
                    });
                    return;
                }
            }
        }
        catch (errBsa) { }
        // 4. Fourth Check: Scan disk in public_html/customer_documents for statement files
        try {
            const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
            if (fs_1.default.existsSync(uploadsDir)) {
                const files = fs_1.default.readdirSync(uploadsDir);
                for (const file of files) {
                    const fLower = file.toLowerCase();
                    if (fLower.includes('statement') || fLower.includes('bank')) {
                        const prefixMatch = String(file).match(/^(\d+)_/);
                        if (prefixMatch && primaryUserId > 0 && Number(prefixMatch[1]) !== Number(primaryUserId)) {
                            continue;
                        }
                        if (minValidUserTs > 0) {
                            const tsMatch = String(file).match(/_(\d{10,13})(?:\.[a-z0-9]+)?$/i);
                            if (tsMatch) {
                                const ft = tsMatch[1].length === 10 ? Number(tsMatch[1]) * 1000 : Number(tsMatch[1]);
                                if (ft > 0 && ft < minValidUserTs) continue;
                            }
                        }
                        const matchesUser = userIds.some(uid => file.startsWith(`${uid}_`));
                        const matchesLead = Boolean(primaryLeadNumber && primaryLeadNumber.length >= 6 && fLower.includes(primaryLeadNumber.toLowerCase()));
                        if (matchesUser || matchesLead) {
                            const fullP = path_1.default.join(uploadsDir, file);
                            if (fs_1.default.existsSync(fullP) && fs_1.default.statSync(fullP).isFile()) {
                                res.json({
                                    success: true,
                                    source: 'STORAGE',
                                    fileName: file,
                                    filePath: `/customer_documents/${file}`,
                                    url: `/customer_documents/${file}`,
                                    uploadedAt: fs_1.default.statSync(fullP).mtime,
                                    uploadedBy: 'Telecaller / Customer'
                                });
                                return;
                            }
                        }
                    }
                }
            }
        }
        catch (diskErr) { }
        // If not found anywhere in DB or on disk
        res.json({
            success: true,
            source: 'UPLOAD_REQUIRED',
            message: 'Bank statement PDF is not present in database (customer_documents). Please upload statement.'
        });
    }
    catch (error) {
        console.error("Error in getBankStatementSource:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};
exports.getBankStatementSource = getBankStatementSource;
// Endpoint 2: Handle PDF upload and save to customer_documents
const uploadBankStatement = async (req, res) => {
    try {
        const { leadId } = req.params;
        if (!req.file) {
            res.status(400).json({ success: false, message: "No PDF file provided" });
            return;
        }
        const leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(leadIdStr);
        const userId = req.resolvedUserId || context.primaryUserId || (context.userIds && context.userIds[0]) || (await resolveUserId(leadIdStr));
        const filePassword = (req.body?.password || req.body?.filePassword || '').trim() || null;
        const fileName = req.file.filename || req.file.originalname;
        const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
        if (req.file.buffer) {
            try {
                if (!fs_1.default.existsSync(uploadsDir)) {
                    fs_1.default.mkdirSync(uploadsDir, { recursive: true });
                }
                fs_1.default.writeFileSync(path_1.default.join(uploadsDir, fileName), req.file.buffer);
            } catch (wErr) {
                console.warn('[uploadBankStatement] Write to cPanel storage disk warning:', wErr);
            }
        }
        const relativeFilePath = `customer_documents/${fileName}`;
        let storedPathOrUrl = `/${relativeFilePath}`;
        try {
            if (cloudinary_service_1.isCloudinaryConfigured()) {
                const publicId = fileName.replace(/\.[^/.]+$/, '');
                let cloudRes = null;
                if (req.file.buffer) {
                    cloudRes = await cloudinary_service_1.uploadBufferToCloudinary(req.file.buffer, {
                        folder: 'instant_mudra_documents/bank_statements',
                        publicId,
                        fileName,
                        mimeType: req.file.mimetype || 'application/pdf',
                        userId,
                        resourceType: 'auto'
                    });
                } else if (req.file.path && fs_1.default.existsSync(req.file.path)) {
                    cloudRes = await cloudinary_service_1.uploadFilePathToCloudinary(req.file.path, {
                        folder: 'instant_mudra_documents/bank_statements',
                        publicId,
                        fileName,
                        mimeType: req.file.mimetype || 'application/pdf',
                        userId,
                        resourceType: 'auto'
                    });
                }
                if (cloudRes && cloudRes.secureUrl) {
                    storedPathOrUrl = cloudRes.secureUrl;
                }
            }
        } catch (cloudErr) {
            console.warn('[uploadBankStatement] Cloudinary upload note, falling back to local path:', cloudErr?.message || cloudErr);
        }

        // Save or update into customer_documents table so it persists in DB without duplicates
        if (userId) {
            try {
                const [existingDocs] = await db_1.default.query(`SELECT id FROM customer_documents 
           WHERE user_id = ? 
             AND (doc_type = 'Bank Statement' OR doc_type LIKE '%Bank Statement%' OR doc_type LIKE '%statement%')
           ORDER BY id DESC LIMIT 1`, [userId]);
                if (Array.isArray(existingDocs) && existingDocs.length > 0) {
                    await db_1.default.query(`UPDATE customer_documents 
             SET file_name = ?, file_path = ?, file_password = ?, uploaded_by = 'Credit Manager', created_at = NOW() 
             WHERE id = ?`, [fileName, storedPathOrUrl, filePassword, existingDocs[0].id]);
                }
                else {
                    await db_1.default.query(`INSERT INTO customer_documents (user_id, lead_id, doc_type, file_name, file_path, file_password, uploaded_by) 
             VALUES (?, ?, 'Bank Statement', ?, ?, ?, 'Credit Manager')`, [userId, leadIdStr, fileName, storedPathOrUrl, filePassword]);
                }
            }
            catch (docErr) {
                console.warn("Could not insert/update customer_documents:", docErr);
            }
        }
        // Save or update in bank_statement_analysis table without creating duplicate entries for the same lead
        try {
            const bsaLeadNum = context?.primaryLeadNumber || leadIdStr;
            const bsaAppIdStr = context?.primaryApplicationId ? String(context.primaryApplicationId) : leadIdStr;
            const [existingBsa] = await db_1.default.query(`SELECT id FROM bank_statement_analysis 
         WHERE lead_id = ? OR lead_id = ? 
         ORDER BY id DESC LIMIT 1`, [bsaLeadNum, bsaAppIdStr]);
            if (Array.isArray(existingBsa) && existingBsa.length > 0) {
                await db_1.default.query(`UPDATE bank_statement_analysis 
           SET lead_id = ?, source = 'UPLOAD', file_name = ?, status = 'PENDING', request_id = NULL, txn_id = NULL, analysis_data = NULL, completed_at = NULL, created_at = NOW() 
           WHERE id = ?`, [leadIdStr, fileName, existingBsa[0].id]);
            }
            else {
                await db_1.default.query(`INSERT INTO bank_statement_analysis (lead_id, source, file_name, status) VALUES (?, 'UPLOAD', ?, 'PENDING')`, [leadIdStr, fileName]);
            }
        }
        catch (bsaErr) {
            console.warn("Could not insert/update bank_statement_analysis:", bsaErr);
        }

        // Sync leads table bank_statement_file
        try {
            await db_1.default.query(`
                UPDATE leads 
                SET bank_statement_file = ?, updated_at = NOW() 
                WHERE (id = ? OR lead_number = ? OR (id = 0 AND ? = '' AND user_id = ?))
            `, [fileName, leadIdStr, leadIdStr, leadIdStr, userId]);
        } catch (lSyncErr) {
            console.warn("Could not update leads bank_statement_file:", lSyncErr);
        }

        res.json({
            success: true,
            fileName: fileName,
            originalName: req.file.originalname,
            filePath: storedPathOrUrl,
            url: storedPathOrUrl,
            filePassword: filePassword,
            message: `Bank statement uploaded and saved to customer_documents successfully.`
        });
    }
    catch (error) {
        console.error("Error in uploadBankStatement:", error);
        res.status(500).json({ success: false, message: error.message || "Upload failed" });
    }
};
exports.uploadBankStatement = uploadBankStatement;

// Endpoint 3: Analyze the statement (Step 1, 2, 3)
const analyzeBankStatement = async (req, res) => {
    let leadIdStr = '';
    let userIds = [];
    try {
        const { leadId } = req.params;
        leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        let filePathToAnalyze = "";
        let fromDb = false;
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(leadIdStr);
        userIds = context.userIds.length > 0 ? context.userIds : [context.primaryUserId || 0];
        const leadIds = context.leadIds.length > 0 ? context.leadIds : [leadIdStr];
        const userId = context.primaryUserId || userIds[0] || 0;
        // Check if explicit path/url was passed in req.body
        if (req.body?.filePath || req.body?.url) {
            const candidate = req.body.filePath || req.body.url;
            const isRem = candidate.startsWith('http://') || candidate.startsWith('https://');
            const resolved = isRem ? candidate : resolveFilePath(candidate);
            if (resolved) {
                try {
                    const testBuf = await (0, exports.fetchFileBuffer)(resolved);
                    if (testBuf && testBuf.buffer && testBuf.buffer.length > 0) {
                        filePathToAnalyze = resolved;
                        fromDb = true;
                    }
                } catch (e) {}
            }
        }

        // 1. Check customer_documents (preferring PDF files and testing reachability)
        if (!filePathToAnalyze) {
            try {
                const metadataLikePatterns = (context.cleanNumbers || []).map(n => `%${n}%`);
                leadIds.forEach(lid => metadataLikePatterns.push(`%${lid}%`));
                const [docRows] = await db_1.default.query(`SELECT file_name, file_path FROM customer_documents 
               WHERE (
                 user_id IN (?) 
                 OR lead_id IN (?)
                 ${metadataLikePatterns.length > 0 ? `OR (${metadataLikePatterns.map(() => 'metadata LIKE ?').join(' OR ')})` : ''}
               ) 
                 AND (doc_type = 'Bank Statement' OR doc_type LIKE '%Bank Statement%' OR doc_type LIKE '%statement%' OR doc_type LIKE '%bank_statement%' OR file_name LIKE '%statement%' OR file_name LIKE '%bank%')
            AND file_name NOT LIKE '%bsa_report%' AND file_name NOT LIKE '%_report.pdf%' AND doc_type NOT LIKE '%Report%' AND doc_type NOT LIKE '%BSA_REPORT%'
            AND file_name NOT LIKE '%bsa_report%' AND file_name NOT LIKE '%_report.pdf%' AND doc_type NOT LIKE '%Report%' AND doc_type NOT LIKE '%BSA_REPORT%'
               ORDER BY (CASE WHEN file_name LIKE '%.pdf%' OR file_path LIKE '%.pdf%' THEN 1 ELSE 0 END) DESC, id DESC`, [userIds, leadIds, ...metadataLikePatterns]);
                if (Array.isArray(docRows) && docRows.length > 0) {
                    for (const doc of docRows) {
                        try {
                            const isRemote = doc.file_path && (doc.file_path.startsWith('http://') || doc.file_path.startsWith('https://'));
                            let candidatePath = isRemote ? doc.file_path : resolveFilePath(doc.file_path || doc.file_name);
                            if (candidatePath) {
                                const testBuf = await (0, exports.fetchFileBuffer)(candidatePath);
                                if (testBuf && testBuf.buffer && testBuf.buffer.length > 0) {
                                    filePathToAnalyze = candidatePath;
                                    fromDb = true;
                                    break;
                                }
                            }
                        }
                        catch (docFetchErr) { }
                    }
                }
            }
            catch (e) { }
        }
        // 2. Check telecaller_missing_docs
        if (!filePathToAnalyze && userId) {
            try {
                const [missingRows] = await db_1.default.query(`SELECT customer_update FROM telecaller_missing_docs 
            WHERE user_id = ? AND name LIKE '%Bank Statement%' AND status = 'UPLOADED'
            ORDER BY requested_on DESC`, [userId]);
                if (Array.isArray(missingRows) && missingRows.length > 0) {
                    for (const doc of missingRows) {
                        if (doc.customer_update && doc.customer_update.startsWith('Uploaded: ')) {
                            const rawP = doc.customer_update.replace('Uploaded: ', '').trim();
                            const foundPath = resolveFilePath(rawP);
                            if (foundPath) {
                                try {
                                    const testBuf = await (0, exports.fetchFileBuffer)(foundPath);
                                    if (testBuf && testBuf.buffer && testBuf.buffer.length > 0) {
                                        filePathToAnalyze = foundPath;
                                        fromDb = true;
                                        break;
                                    }
                                }
                                catch (errF) { }
                            }
                        }
                    }
                }
            }
            catch (e) { }
        }
        // 3. Check bank_statement_analysis table
        if (!filePathToAnalyze) {
            try {
                const [bsaRows] = await db_1.default.query(`SELECT file_name FROM bank_statement_analysis 
             WHERE (lead_id IN (?) OR lead_id IN (?)) AND file_name NOT LIKE '%bsa_report%' ORDER BY id DESC LIMIT 1`, [leadIds, userIds.map(String)]);
                if (Array.isArray(bsaRows) && bsaRows.length > 0) {
                    const bsa = bsaRows[0];
                    const foundPath = resolveFilePath(bsa.file_name);
                    if (foundPath) {
                        try {
                            const testBuf = await (0, exports.fetchFileBuffer)(foundPath);
                            if (testBuf && testBuf.buffer && testBuf.buffer.length > 0) {
                                filePathToAnalyze = foundPath;
                                fromDb = true;
                            }
                        } catch (errF) {}
                    }
                }
            } catch (e) {}
        }
        const isRemote = Boolean(filePathToAnalyze && (filePathToAnalyze.startsWith('http://') || filePathToAnalyze.startsWith('https://')));
        if (!filePathToAnalyze || (!isRemote && !fs_1.default.existsSync(filePathToAnalyze))) {
            res.status(400).json({
                success: false,
                message: "Valid bank statement file was not found on server or Cloudinary. Please upload a PDF statement."
            });
            return;
        }
        // Credentials strictly read from .env
        const baseCreds = getAnalyzerCredentials();

        // Caller context for audit logging
        const callerName = req.user?.name || req.body?.officerName || 'Credit Manager';
        const callerRole = req.user?.role || 'CREDIT';
        const callerIp = req.ip || req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';

        // ── DIRECT SUBMISSION FOR BHARAT API V2 (Async Background Job to avoid 504 Proxy Timeouts) ──
        if (baseCreds.baseUrl.includes('bank-statement-analyzer-v2')) {
            const activeRequestId = `BSA-${Date.now()}-${leadIdStr.replace(/[^a-zA-Z0-9_-]/g, '') || 'JOB'}`;
            const activeTxnId = activeRequestId;
            const stmtFileName = path_1.default.basename(filePathToAnalyze);

            try {
                const [existingBsa] = await db_1.default.query(
                    `SELECT id FROM bank_statement_analysis WHERE lead_id = ? ORDER BY id DESC LIMIT 1`,
                    [leadIdStr]
                );
                if (Array.isArray(existingBsa) && existingBsa.length > 0) {
                    await db_1.default.query(
                        `UPDATE bank_statement_analysis SET status = 'PROCESSING', request_id = ?, txn_id = ?, file_name = ?, analysis_data = NULL, completed_at = NULL, created_at = NOW() WHERE id = ?`,
                        [activeRequestId, activeTxnId, stmtFileName, existingBsa[0].id]
                    );
                } else {
                    await db_1.default.query(
                        `INSERT INTO bank_statement_analysis (lead_id, source, file_name, request_id, txn_id, status) VALUES (?, 'UPLOAD', ?, ?, ?, 'PROCESSING')`,
                        [leadIdStr, stmtFileName, activeRequestId, activeTxnId]
                    );
                }
            } catch (initDbErr) {
                console.warn('[bankStatementController] Failed to persist PROCESSING job:', initDbErr.message);
            }

            // Respond immediately so Render/Cloudflare never cuts off with 504; UI polls /status/:requestId every 3s
            res.json({
                success: true,
                status: 'PROCESSING',
                requestId: activeRequestId,
                txnId: activeTxnId,
                message: 'Statement submitted to Bharat API Statement Analyzer v2. Processing in background...'
            });

            setImmediate(async () => {
                try {
                    const rawFileData = await (0, exports.fetchFileBuffer)(filePathToAnalyze);
                    const fileData = await convertImageToPdfBuffer(rawFileData.buffer, rawFileData.filename);

                    let effectivePdfBuffer = fileData.buffer;
                    try {
                        const cleanScript = path_1.default.join(__dirname, '../../scripts/clean_pdf.py');
                        if (fs_1.default.existsSync(cleanScript)) {
                            const osMod = require('os');
                            const tempIn = path_1.default.join(osMod.tmpdir(), `raw_stmt_${Date.now()}.pdf`);
                            const tempOut = path_1.default.join(osMod.tmpdir(), `clean_stmt_${Date.now()}.pdf`);
                            fs_1.default.writeFileSync(tempIn, fileData.buffer);
                            const { execSync } = require('child_process');
                            let pyCmd = 'python';
                            if (process.platform !== 'win32') {
                                try {
                                    execSync('python3 --version', { stdio: 'ignore' });
                                    pyCmd = 'python3';
                                } catch (e) {
                                    pyCmd = 'python';
                                }
                            }
                            execSync(`${pyCmd} "${cleanScript}" "${tempIn}" "${tempOut}"`, { timeout: 15000 });
                            if (fs_1.default.existsSync(tempOut) && fs_1.default.statSync(tempOut).size > 1000) {
                                effectivePdfBuffer = fs_1.default.readFileSync(tempOut);
                                console.log(`[bankStatementController] Normalized statement PDF: stripped encryption (${effectivePdfBuffer.length} bytes)`);
                            }
                            try { fs_1.default.unlinkSync(tempIn); } catch (e) {}
                            try { fs_1.default.unlinkSync(tempOut); } catch (e) {}
                        }
                    } catch (cleanErr) {
                        console.warn('[bankStatementController] PDF normalization warning:', cleanErr.message);
                    }

                    const leadRefNum = leadIdStr ? `LEAD-${String(leadIdStr).replace(/[^0-9]/g, '')}` : `STMT_${Date.now()}`;
                    const form = new form_data_1.default();
                    form.append('api_id', baseCreds.apiId);
                    form.append('api_key', baseCreds.apiKey);
                    form.append('token_id', baseCreds.tokenId);
                    form.append('client_ref_num', leadRefNum);
                    form.append('file', effectivePdfBuffer, {
                        filename: fileData.filename,
                        contentType: 'application/pdf',
                    });

                    let v2Res = null;
                    let v2ErrorObj = null;
                    try {
                        v2Res = await (0, apiLogger_1.trackThirdPartyApi)({
                            moduleStage: 'CREDIT',
                            apiCategory: 'BANK_ANALYSIS',
                            apiName: 'Bharat API Statement Analyzer v2',
                            serviceProvider: 'Bharat API Cloud',
                            leadId: leadIdStr,
                            userId: userId || null,
                            callerName,
                            callerRole,
                            callerIp,
                            httpMethod: 'POST',
                            endpointUrl: baseCreds.baseUrl,
                            requestPayload: {
                                api_id: baseCreds.apiId,
                                client_ref_num: leadRefNum,
                                file_name: fileData.filename,
                                file_size_bytes: effectivePdfBuffer?.length
                            }
                        }, () => axios_1.default.post(baseCreds.baseUrl, form, {
                            headers: form.getHeaders(),
                            timeout: 120000
                        }));
                    } catch (v2Err) {
                        v2ErrorObj = v2Err;
                        const v2ErrData = v2Err?.response?.data;
                        const v2ErrStatus = v2Err?.response?.status;
                        console.error(`[analyzeBankStatement] Bharat API v2 error (${v2ErrStatus}):`, v2ErrData || v2Err.message);

                        // Local fallback parser (only if it extracts real transactions or structured output)
                        try {
                            const localScriptPath = path_1.default.join(__dirname, '../../scripts/parse_statement.py');
                            if (fs_1.default.existsSync(localScriptPath)) {
                                const osMod = require('os');
                                const targetLocalPdf = (filePathToAnalyze && fs_1.default.existsSync(filePathToAnalyze))
                                    ? filePathToAnalyze
                                    : path_1.default.join(osMod.tmpdir(), `temp_stmt_${Date.now()}.pdf`);
                                const isTempFile = targetLocalPdf !== filePathToAnalyze;
                                if (isTempFile) {
                                    fs_1.default.writeFileSync(targetLocalPdf, effectivePdfBuffer);
                                }

                                console.log(`[analyzeBankStatement] Attempting local statement parser fallback on ${path_1.default.basename(targetLocalPdf)}...`);
                                const { execSync } = require('child_process');
                                let pyCmd = 'python';
                                if (process.platform !== 'win32') {
                                    try {
                                        execSync('python3 --version', { stdio: 'ignore' });
                                        pyCmd = 'python3';
                                    } catch (e) {
                                        pyCmd = 'python';
                                    }
                                }
                                const pyOutput = execSync(`${pyCmd} "${localScriptPath}" "${targetLocalPdf}"`, {
                                    maxBuffer: 60 * 1024 * 1024,
                                    timeout: 45000
                                }).toString();

                                if (isTempFile && fs_1.default.existsSync(targetLocalPdf)) {
                                    try { fs_1.default.unlinkSync(targetLocalPdf); } catch (uErr) {}
                                }

                                const pyResult = JSON.parse(pyOutput);
                                const parsedTxCount = Number(pyResult?.data?.summary?.transaction_count || pyResult?.data?.transactions?.length || 0);
                                if (pyResult && (pyResult.success || pyResult.status === 200) && pyResult.data && parsedTxCount > 0) {
                                    console.log(`[analyzeBankStatement] Local statement parser succeeded: Report ID ${pyResult.data.report_id || pyResult.report_id}, Txns: ${parsedTxCount}`);
                                    v2Res = { data: pyResult.data };
                                }
                            }
                        } catch (fallbackErr) {
                            console.error('[analyzeBankStatement] Local fallback parser error:', fallbackErr.message);
                        }
                    }

                    if (!v2Res || !v2Res.data) {
                        const upstreamStatus = v2ErrorObj?.response?.status;
                        const upstreamData = v2ErrorObj?.response?.data;
                        const errDetail = (typeof upstreamData === 'string' && upstreamData.includes('504 Gateway'))
                            ? 'Bharat API Statement Analyzer timed out (504 Gateway Time-out). Scanned or very large PDFs can exceed upstream timeout; please upload a digital e-statement PDF from NetBanking.'
                            : (upstreamData?.message || upstreamData?.msg || v2ErrorObj?.message || 'Statement analysis failed at Bharat API v2.');
                        await db_1.default.query(
                            `UPDATE bank_statement_analysis SET status = 'FAILED', analysis_data = ?, completed_at = NOW() WHERE request_id = ?`,
                            [JSON.stringify({ status: 'FAILED', statusCode: upstreamStatus || 504, message: errDetail }), activeRequestId]
                        );
                        return;
                    }

                    const v2Data = v2Res.data;
                    const finalTxnId = String(v2Data?.client_ref_num || v2Data?.txn_id || v2Data?.data?.txn_id || activeRequestId);

                    const upstreamPdfUrl = v2Data?.pdf_url ||
                                           v2Data?.download_url ||
                                           v2Data?.report_url ||
                                           v2Data?.report_pdf_url ||
                                           v2Data?.data?.pdf_url ||
                                           v2Data?.data?.download_url ||
                                           v2Data?.data?.report_url ||
                                           v2Data?.data?.report_pdf_url;
                    let savedReportPdfUrl = upstreamPdfUrl;
                    let savedReportPdfName = null;

                    if (upstreamPdfUrl) {
                        let downloadTarget = upstreamPdfUrl;
                        if (!downloadTarget.startsWith('http://') && !downloadTarget.startsWith('https://') && !downloadTarget.startsWith('/customer_documents/')) {
                            try {
                                const parsedBase = new URL(baseCreds.baseUrl);
                                downloadTarget = `${parsedBase.origin}${downloadTarget.startsWith('/') ? '' : '/'}${downloadTarget}`;
                            } catch (uErr) {}
                        }

                        if (downloadTarget.startsWith('http://') || downloadTarget.startsWith('https://')) {
                            try {
                                const pdfDownRes = await axios_1.default.get(downloadTarget, { responseType: 'arraybuffer', timeout: 45000 });
                                const pdfBuffer = Buffer.from(pdfDownRes.data);
                                if (pdfBuffer && pdfBuffer.length > 0) {
                                    const effectiveTargetId = userId || leadIdStr || 'bsa';
                                    savedReportPdfName = `${effectiveTargetId}_bsa_report_${Date.now()}.pdf`;
                                    savedReportPdfUrl = `/customer_documents/${savedReportPdfName}`;

                                    if (cloudinary_service_1.isCloudinaryConfigured()) {
                                        try {
                                            const cldRes = await cloudinary_service_1.uploadBufferToCloudinary(pdfBuffer, {
                                                folder: 'instant_mudra_documents/bsa_reports',
                                                publicId: savedReportPdfName.replace(/\.[^/.]+$/, ''),
                                                fileName: savedReportPdfName,
                                                mimeType: 'application/pdf',
                                                userId,
                                                resourceType: 'auto'
                                            });
                                            if (cldRes?.secureUrl) savedReportPdfUrl = cldRes.secureUrl;
                                        } catch (cErr) {
                                            console.warn('[bankStatementController] Cloudinary BSA report upload note:', cErr?.message);
                                        }
                                    }

                                    const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
                                    try {
                                        if (!fs_1.default.existsSync(uploadsDir)) fs_1.default.mkdirSync(uploadsDir, { recursive: true });
                                        fs_1.default.writeFileSync(path_1.default.join(uploadsDir, savedReportPdfName), pdfBuffer);
                                    } catch (_) {}

                                    const fileSize = pdfBuffer.length;
                                    const [existingDoc] = await db_1.default.query(
                                        `SELECT id FROM customer_documents WHERE (lead_id = ? OR (user_id = ? AND ? > 0)) AND (doc_type = 'Bank Statement Analysis Report' OR file_name LIKE '%bsa_report%') ORDER BY id DESC LIMIT 1`,
                                        [leadIdStr, userId || 0, userId || 0]
                                    );
                                    if (existingDoc && existingDoc.length > 0) {
                                        await db_1.default.query(
                                            `UPDATE customer_documents SET file_name = ?, file_path = ?, file_size = ?, mime_type = 'application/pdf', panel_verification_status = 'VERIFIED', created_at = NOW() WHERE id = ?`,
                                            [savedReportPdfName, savedReportPdfUrl, fileSize, existingDoc[0].id]
                                        );
                                    } else {
                                        await db_1.default.query(
                                            `INSERT INTO customer_documents (user_id, lead_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_by, panel_source, panel_verification_status, metadata, created_at) VALUES (?, ?, 'Bank Statement Analysis Report', ?, ?, ?, 'application/pdf', 'Bharat API Analyzer', 'SANCTION', 'VERIFIED', ?, NOW())`,
                                            [userId || 0, leadIdStr, savedReportPdfName, savedReportPdfUrl, fileSize, JSON.stringify({ requestId: activeRequestId, reportId: v2Data?.report_id, generatedBy: 'Bharat API Statement Analyzer v2' })]
                                        );
                                    }
                                }
                            } catch (pdfErr) {
                                console.warn('[bankStatementController] Note downloading upstream report PDF:', pdfErr.message);
                            }
                        }
                    }

                    v2Data.report_pdf_url = savedReportPdfUrl || null;
                    v2Data.report_pdf_name = savedReportPdfName || null;
                    v2Data.report_url = savedReportPdfUrl || null;
                    if (v2Data.data && typeof v2Data.data === 'object') {
                        v2Data.data.report_pdf_url = savedReportPdfUrl || null;
                        v2Data.data.report_pdf_name = savedReportPdfName || null;
                        v2Data.data.report_url = savedReportPdfUrl || null;
                    }

                    await db_1.default.query(
                        `UPDATE bank_statement_analysis SET status = 'COMPLETED', txn_id = ?, file_name = ?, analysis_data = ?, completed_at = NOW() WHERE request_id = ?`,
                        [finalTxnId, stmtFileName, JSON.stringify(v2Data), activeRequestId]
                    );

                    try {
                        const detectedBank = v2Data?.metadata?.bank_name || v2Data?.summary?.bank_name || '';
                        const detectedAcct = v2Data?.metadata?.account_number_masked || '';
                        const detectedIfsc = v2Data?.metadata?.ifsc || '';
                        if (userId && (detectedBank || detectedAcct)) {
                            await db_1.default.query(
                                `UPDATE users SET bank_name = COALESCE(NULLIF(bank_name, ''), ?), account_number = COALESCE(NULLIF(account_number, ''), ?), ifsc_code = COALESCE(NULLIF(ifsc_code, ''), ?), updated_at = NOW() WHERE id = ?`,
                                [detectedBank, detectedAcct, detectedIfsc, userId]
                            );
                        }
                    } catch (_) {}
                } catch (bgErr) {
                    console.error('[bankStatementController] Background analysis error:', bgErr?.message || bgErr);
                    try {
                        await db_1.default.query(
                            `UPDATE bank_statement_analysis SET status = 'FAILED', analysis_data = ?, completed_at = NOW() WHERE request_id = ?`,
                            [JSON.stringify({ status: 'FAILED', message: bgErr?.message || 'Background statement analysis failed' }), activeRequestId]
                        );
                    } catch (_) {}
                }
            });
            return;
        }

        // ── 1ST STEP: INITIATE_UPLOAD with automatic failover on 401/auth failure ──
        let activeCredentials = baseCreds;
        let initData = null;
        let lastInitError = null;
        const candidateCredentialSets = [baseCreds];

        for (let i = 0; i < candidateCredentialSets.length; i++) {
            const creds = candidateCredentialSets[i];
            // Skip duplicate sets
            if (i > 0 && creds.apiId === baseCreds.apiId && creds.apiKey === baseCreds.apiKey && creds.tokenId === baseCreds.tokenId) {
                continue;
            }
            const initPayload = {
                api_id: creds.apiId,
                api_key: creds.apiKey,
                token_id: creds.tokenId,
                method: "INITIATE_UPLOAD",
                acceptance_policy: "atLeastOneTransactionInRange",
                client_ref_num: leadIdStr ? `LEAD-${String(leadIdStr).replace(/[^0-9]/g, '')}` : `STMT_${Date.now()}`
            };
            try {
                const initRes = await (0, apiLogger_1.trackThirdPartyApi)({
                    moduleStage: 'CREDIT',
                    apiCategory: 'BANK_ANALYSIS',
                    apiName: 'Statement Analyzer AI (Advance) - Initiate',
                    serviceProvider: 'Bharat API Cloud',
                    leadId: leadIdStr,
                    userId: userId || null,
                    callerName,
                    callerRole,
                    callerIp,
                    httpMethod: 'POST',
                    endpointUrl: creds.baseUrl,
                    requestPayload: initPayload
                }, () => axios_1.default.post(creds.baseUrl, initPayload, { timeout: 30000 }));

                initData = initRes.data;
                activeCredentials = creds;
                break;
            }
            catch (initErr) {
                lastInitError = initErr;
                const errStatus = initErr?.response?.status;
                const errData = initErr?.response?.data;
                const errCode = errData?.result_code;
                console.warn(`[analyzeBankStatement] Handshake attempt ${i + 1} (${creds.apiId}) failed with status ${errStatus}:`, errData?.message || initErr?.message);
                // If error is not authentication/authorization related (e.g. 500/timeout/wallet), rethrow immediately
                if (errStatus !== 401 && errStatus !== 403 && errCode !== 103) {
                    throw initErr;
                }
            }
        }

        if (!initData) {
            throw lastInitError || new Error("Statement analyzer handshake failed with all credential sets");
        }

        const baseUrl = activeCredentials.baseUrl;
        const apiId = activeCredentials.apiId;
        const apiKey = activeCredentials.apiKey;
        const tokenId = activeCredentials.tokenId;
        const reqToken = initData?.data?.token || activeCredentials.token || '';
        const requestId = initData?.data?.request_id || initData?.data?.requestId || initData?.request_id;
        const txnId = initData?.data?.txn_id || initData?.data?.txnId || initData?.txn_id || requestId;
        const uploadTargetUrl = initData?.data?.url || initData?.url || baseUrl;

        if (!requestId && !txnId) {
            res.status(500).json({
                success: false,
                message: "INITIATE_UPLOAD failed to return request_id or txn_id",
                data: initData
            });
            return;
        }
        const activeRequestId = String(requestId || txnId);
        const activeTxnId = String(txnId || requestId);

        // Save or update initial record to bank_statement_analysis table with txn_id
        try {
            const [existingBsa] = await db_1.default.query(`SELECT id FROM bank_statement_analysis 
         WHERE lead_id = ? 
         ORDER BY id DESC LIMIT 1`, [leadIdStr]);
            if (Array.isArray(existingBsa) && existingBsa.length > 0) {
                await db_1.default.query(`UPDATE bank_statement_analysis 
           SET status = 'PROCESSING', request_id = ?, txn_id = ?, file_name = ?, created_at = NOW() 
           WHERE id = ?`, [activeRequestId, activeTxnId, path_1.default.basename(filePathToAnalyze), existingBsa[0].id]);
            }
            else {
                await db_1.default.query(`INSERT INTO bank_statement_analysis (lead_id, source, file_name, request_id, txn_id, status) VALUES (?, 'UPLOAD', ?, ?, ?, 'PROCESSING')`, [leadIdStr, path_1.default.basename(filePathToAnalyze), activeRequestId, activeTxnId]);
            }
        }
        catch (err) {
            console.warn("Could not save initial request to bank_statement_analysis:", err);
        }
        // ── 2ND STEP: UPLOAD (Upload statement file to uploadTargetUrl) ──
        const rawFileData = await (0, exports.fetchFileBuffer)(filePathToAnalyze);
        const fileData = await convertImageToPdfBuffer(rawFileData.buffer, rawFileData.filename);

        const form = new form_data_1.default();
        if (reqToken) form.append('token', reqToken);
        if (activeTxnId) form.append('txn_id', activeTxnId);
        if (activeRequestId) form.append('request_id', activeRequestId);
        if (apiId) form.append('api_id', apiId);
        if (apiKey) form.append('api_key', apiKey);
        if (tokenId) form.append('token_id', tokenId);
        if (uploadTargetUrl === baseUrl) {
            form.append('method', 'UPLOAD');
        }
        form.append('file', fileData.buffer, {
            filename: fileData.filename,
            contentType: 'application/pdf',
        });

        await (0, apiLogger_1.trackThirdPartyApi)({
            moduleStage: 'CREDIT',
            apiCategory: 'BANK_ANALYSIS',
            apiName: 'Statement Analyzer AI (Advance) - Upload',
            serviceProvider: 'Bharat API Cloud',
            leadId: leadIdStr,
            userId: userId || null,
            callerName,
            callerRole,
            callerIp,
            httpMethod: 'POST',
            endpointUrl: uploadTargetUrl,
            requestPayload: {
                target_url: uploadTargetUrl,
                method: uploadTargetUrl === baseUrl ? 'UPLOAD' : undefined,
                request_id: activeRequestId,
                txn_id: activeTxnId,
                file_name: fileData.filename,
                file_size_bytes: fileData.buffer?.length
            }
        }, () => axios_1.default.post(uploadTargetUrl, form, {
            headers: {
                ...form.getHeaders()
            },
            timeout: 60000
        }));

        // ── 3RD STEP: COMPLETE_UPLOAD ──
        const completePayload = {
            api_id: apiId,
            api_key: apiKey,
            token_id: tokenId,
            method: "COMPLETE_UPLOAD",
            request_id: activeRequestId,
            txn_id: activeTxnId
        };
        try {
            await (0, apiLogger_1.trackThirdPartyApi)({
                moduleStage: 'CREDIT',
                apiCategory: 'BANK_ANALYSIS',
                apiName: 'Statement Analyzer AI (Advance) - Complete',
                serviceProvider: 'Bharat API Cloud',
                leadId: leadIdStr,
                userId: userId || null,
                callerName,
                callerRole,
                callerIp,
                httpMethod: 'POST',
                endpointUrl: baseUrl,
                requestPayload: completePayload
            }, () => axios_1.default.post(baseUrl, completePayload, { timeout: 30000 }));
        } catch (completeErr) {
            console.warn('[bankStatementController] COMPLETE_UPLOAD notice:', completeErr?.response?.data || completeErr.message);
        }

        res.json({
            success: true,
            requestId: activeRequestId,
            txnId: activeTxnId,
            status: 'PROCESSING',
            message: 'Statement successfully submitted for Bharat API AI analysis.'
        });
    }
    catch (error) {
        const respData = error?.response?.data;
        const errCode = String(respData?.code || respData?.error?.code || '').trim();
        let errMsg = respData?.msg || 
                     respData?.message || 
                     respData?.error?.msg || 
                     (typeof respData?.error === 'string' ? respData.error : null) ||
                     respData?.status?.message || 
                     respData?.status_message || 
                     error?.message || 
                     "Analysis initiation failed";

        if (errCode === 'NoFilePassword' || String(errMsg).toLowerCase().includes('no password') || String(errMsg).includes('083')) {
            errMsg = 'This bank statement PDF is password-protected. Please provide the PDF password to proceed.';
        } else if (errCode === 'IncorrectPassword' || String(errMsg).toLowerCase().includes('incorrect password')) {
            errMsg = 'Incorrect PDF password provided. Please verify the password and try again.';
        }

        if (typeof errMsg === 'string' && errMsg.includes('<!DOCTYPE html>')) {
            errMsg = 'Statement analyzer service returned an unexpected response. Please verify the bank statement PDF.';
        }
        console.error("[bankStatementController] Live analyzer error:", errMsg);
        if (respData?.http_response_code === 402 || String(errMsg).toLowerCase().includes('wallet')) {
            res.status(402).json({
                success: false,
                status: 'FAILED',
                message: respData?.message || 'Insufficient Bharat API Cloud wallet balance. Please recharge your wallet.',
                details: respData
            });
            return;
        }
        const isClientFileError = respData?.error?.code === 'AutoDetectionError' || 
                                  respData?.error?.code === 'InvalidFile' || 
                                  respData?.error?.code === 'RequiredToken' ||
                                  errCode === 'NoFilePassword' ||
                                  errCode === 'IncorrectPassword' ||
                                  String(errMsg).toLowerCase().includes('password') ||
                                  String(errMsg).toLowerCase().includes('detect the bank') ||
                                  String(errMsg).toLowerCase().includes('valid bank pdf');
        let httpStatus = isClientFileError ? 422 : (error?.response?.status || 500);
        if (httpStatus === 401) {
            httpStatus = 502;
            errMsg = `Statement Analyzer provider upstream authentication failed: ${errMsg}. Please verify API credentials.`;
        }
        res.status(httpStatus).json({
            success: false,
            message: errMsg,
            code: errCode || undefined,
            details: respData || error?.message || String(error)
        });
    }
};
exports.analyzeBankStatement = analyzeBankStatement;
// Endpoint 4: Check Status & Retrieve Report (Step 4 & 5)
const checkBankStatementStatus = async (req, res) => {
    try {
        const { requestId } = req.params;
        const reqKey = String(requestId || '');
        let bsaLeadId = null;
        let bsaUserId = null;
        // Check DB first for cached completed / async v2 job status
        try {
            const [rows] = await db_1.default.query(`SELECT lead_id, status, analysis_data, file_name FROM bank_statement_analysis WHERE request_id = ? OR txn_id = ? ORDER BY id DESC LIMIT 1`, [requestId, requestId]);
            if (Array.isArray(rows) && rows.length > 0) {
                bsaLeadId = rows[0].lead_id;
                bsaUserId = await resolveUserId(bsaLeadId);
                const record = rows[0];
                let parsed = record.analysis_data;
                if (typeof parsed === 'string') {
                    try {
                        parsed = JSON.parse(parsed);
                    }
                    catch { }
                }
                if (record.status === 'COMPLETED' && parsed) {
                    res.json({
                        status: 'COMPLETED',
                        data: parsed,
                        report_url: parsed?.report_url || parsed?.report_pdf_url || parsed?.data?.report_url || null,
                        report_pdf_url: parsed?.report_pdf_url || parsed?.report_url || parsed?.data?.report_pdf_url || null,
                        report_pdf_name: parsed?.report_pdf_name || null
                    });
                    return;
                }
                if (record.status === 'FAILED') {
                    res.json({
                        status: 'FAILED',
                        message: parsed?.message || 'Bank statement analysis failed.'
                    });
                    return;
                }
                if (reqKey.startsWith('BSA-') && record.status === 'PROCESSING') {
                    res.json({
                        status: 'PROCESSING',
                        message: 'Analyzing bank statement via Bharat API AI...'
                    });
                    return;
                }
            }
        }
        catch (e) { }

        if (reqKey.startsWith('BSA-')) {
            res.json({
                status: 'PROCESSING',
                message: 'Analyzing bank statement via Bharat API AI...'
            });
            return;
        }

        const callerName = req.user?.name || 'Credit Manager';
        const callerRole = req.user?.role || 'CREDIT';
        const callerIp = req.ip || req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
        const { baseUrl, apiId, apiKey, tokenId } = getAnalyzerCredentials();

        // ── 4TH STEP: CHECK_STATUS ──
        let bsaTxnId = null;
        try {
            const [bRows] = await db_1.default.query(`SELECT txn_id, request_id FROM bank_statement_analysis WHERE request_id = ? OR txn_id = ? LIMIT 1`, [requestId, requestId]);
            if (Array.isArray(bRows) && bRows.length > 0) {
                bsaTxnId = bRows[0].txn_id || bRows[0].request_id;
            }
        } catch (e) {}
        const effectiveTxnId = bsaTxnId || requestId;

        const checkPayload = {
            api_id: apiId,
            api_key: apiKey,
            token_id: tokenId,
            method: "CHECK_STATUS",
            request_id: String(requestId),
            txn_id: String(effectiveTxnId)
        };
        let statusData = null;
        try {
            const statusRes = await (0, apiLogger_1.trackThirdPartyApi)({
                moduleStage: 'CREDIT',
                apiCategory: 'BANK_ANALYSIS',
                apiName: 'Statement Analyzer AI (Advance) - Status',
                serviceProvider: 'Bharat API Cloud',
                leadId: bsaLeadId,
                userId: bsaUserId,
                callerName,
                callerRole,
                callerIp,
                httpMethod: 'POST',
                endpointUrl: baseUrl,
                requestPayload: checkPayload
            }, () => axios_1.default.post(baseUrl, checkPayload, { timeout: 30000 }));
            statusData = statusRes.data;
        }
        catch (statusErr) {
            const errResponse = statusErr?.response?.data;
            const errMsg = String(errResponse?.message || errResponse?.status?.message || statusErr?.message || '');
            if (errResponse?.http_response_code === 402 || errMsg.toLowerCase().includes('wallet')) {
                res.status(402).json({
                    status: 'FAILED',
                    message: errResponse?.message || 'Insufficient wallet balance in Bharat API Cloud. Please recharge wallet.',
                    details: errResponse
                });
                return;
            }
            // When report is still preparing, Bharat API/Digitap may return 400/500/502 or in-progress message
            if (errMsg.toLowerCase().includes('progress') ||
                errMsg.toLowerCase().includes('processing') ||
                errMsg.toLowerCase().includes('pending') ||
                errMsg.toLowerCase().includes('not ready') ||
                statusErr?.response?.status === 400 ||
                statusErr?.response?.status === 500 ||
                statusErr?.response?.status === 502) {
                res.json({
                    status: 'PROCESSING',
                    message: 'Bank statement analysis is in progress. Polling status...'
                });
                return;
            }
            throw statusErr;
        }
        if (statusData?.http_response_code === 402 || String(statusData?.message || '').toLowerCase().includes('wallet')) {
            res.status(402).json({
                status: 'FAILED',
                message: statusData?.message || 'Insufficient wallet balance in Bharat API Cloud. Please recharge wallet.',
                details: statusData
            });
            return;
        }
        const statusCode = statusData?.status?.code ?? statusData?.code ?? statusData?.http_response_code ?? 200;
        const statusMsg = String(statusData?.status?.message || statusData?.message || '').toLowerCase();
        const currentStatus = String(statusData?.data?.status || statusData?.status || '').toUpperCase();
        // If report is still processing
        if (currentStatus === 'PROCESSING' ||
            currentStatus === 'PENDING' ||
            currentStatus === 'IN_PROGRESS' ||
            statusMsg.includes('in progress') ||
            statusMsg.includes('processing')) {
            res.json({ status: 'PROCESSING', message: 'Analysis is currently processing' });
            return;
        }
        const finalTxnId = statusData?.data?.txn_id || statusData?.data?.transaction_id || effectiveTxnId || requestId;
        // ── 5TH STEP: RETRIEVE_STATEMENT ──
        const retrievePayload = {
            api_id: apiId,
            api_key: apiKey,
            token_id: tokenId,
            method: "RETRIEVE_STATEMENT",
            txn_id: String(finalTxnId),
            request_id: String(requestId),
            report_type: "json",
            report_subtype: "type3"
        };
        let analysisData = null;
        try {
            const retrieveRes = await (0, apiLogger_1.trackThirdPartyApi)({
                moduleStage: 'CREDIT',
                apiCategory: 'BANK_ANALYSIS',
                apiName: 'Statement Analyzer AI (Advance)',
                serviceProvider: 'Bharat API Cloud',
                leadId: bsaLeadId,
                userId: bsaUserId,
                callerName,
                callerRole,
                callerIp,
                httpMethod: 'POST',
                endpointUrl: baseUrl,
                requestPayload: retrievePayload
            }, () => axios_1.default.post(baseUrl, retrievePayload, { timeout: 45000 }));
            analysisData = retrieveRes.data;
        }
        catch (retErr) {
            const retErrMsg = String(retErr?.response?.data?.message || retErr?.message || '');
            if (retErr?.response?.data?.http_response_code === 402 || retErrMsg.toLowerCase().includes('wallet')) {
                res.status(402).json({
                    status: 'FAILED',
                    message: retErr?.response?.data?.message || 'Insufficient wallet balance in Bharat API Cloud. Please recharge wallet.',
                    details: retErr?.response?.data
                });
                return;
            }
            if (retErrMsg.toLowerCase().includes('progress') || retErrMsg.toLowerCase().includes('processing')) {
                res.json({ status: 'PROCESSING', message: 'Analysis report is being finalized...' });
                return;
            }
            throw retErr;
        }
        // ── SAVE REPORT PDF TO DISK & CUSTOMER_DOCUMENTS ──
        let reportPdfUrl = null;
        let reportPdfFilename = null;
        try {
            const rawPdfData = analysisData?.data?.report_url ||
                               analysisData?.data?.pdf_url ||
                               analysisData?.data?.download_url ||
                               analysisData?.data?.pdf ||
                               analysisData?.report_url ||
                               analysisData?.pdf_url ||
                               analysisData?.download_url ||
                               analysisData?.pdf ||
                               analysisData?.data?.file ||
                               analysisData?.file;

            let pdfBuffer = null;
            if (rawPdfData) {
                if (typeof rawPdfData === 'string' && (rawPdfData.startsWith('http://') || rawPdfData.startsWith('https://'))) {
                    const downRes = await axios_1.default.get(rawPdfData, { responseType: 'arraybuffer', timeout: 45000 });
                    pdfBuffer = Buffer.from(downRes.data);
                } else if (typeof rawPdfData === 'string' && rawPdfData.length > 100) {
                    const cleanB64 = rawPdfData.replace(/^data:application\/pdf;base64,/, '').trim();
                    pdfBuffer = Buffer.from(cleanB64, 'base64');
                }
            }

            // If not found in primary response, query Bharat API with report_type = 'pdf'
            if (!pdfBuffer) {
                try {
                    const pdfRetrievePayload = {
                        api_id: apiId,
                        api_key: apiKey,
                        token_id: tokenId,
                        method: "RETRIEVE_STATEMENT",
                        txn_id: String(finalTxnId),
                        request_id: String(requestId),
                        report_type: "pdf"
                    };
                    const pdfRes = await axios_1.default.post(baseUrl, pdfRetrievePayload, { timeout: 35000 });
                    const secPdfData = pdfRes.data?.data?.report_url || pdfRes.data?.data?.pdf_url || pdfRes.data?.data?.download_url || pdfRes.data?.data?.pdf || pdfRes.data?.pdf || pdfRes.data?.report_url;
                    if (secPdfData) {
                        if (typeof secPdfData === 'string' && (secPdfData.startsWith('http://') || secPdfData.startsWith('https://'))) {
                            const secDown = await axios_1.default.get(secPdfData, { responseType: 'arraybuffer', timeout: 45000 });
                            pdfBuffer = Buffer.from(secDown.data);
                        } else if (typeof secPdfData === 'string' && secPdfData.length > 100) {
                            const cleanB64 = secPdfData.replace(/^data:application\/pdf;base64,/, '').trim();
                            pdfBuffer = Buffer.from(cleanB64, 'base64');
                        }
                    }
                } catch (secErr) {
                    console.warn('[bankStatementController] Secondary PDF retrieve note:', secErr?.message);
                }
            }

            if (pdfBuffer && pdfBuffer.length > 0) {
                const effectiveTargetId = bsaUserId || bsaLeadId || requestId;
                const fileName = `${effectiveTargetId}_bsa_report_${Date.now()}.pdf`;
                const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
                if (!fs_1.default.existsSync(uploadsDir)) {
                    fs_1.default.mkdirSync(uploadsDir, { recursive: true });
                }
                const fullDiskPath = path_1.default.join(uploadsDir, fileName);
                fs_1.default.writeFileSync(fullDiskPath, pdfBuffer);

                const publicDocPath = `/customer_documents/${fileName}`;
                reportPdfUrl = publicDocPath;
                reportPdfFilename = fileName;

                // Insert or update in customer_documents table
                const fileSize = pdfBuffer.length;
                const [existingDoc] = await db_1.default.query(
                    `SELECT id FROM customer_documents WHERE (lead_id = ? OR (user_id = ? AND ? > 0)) AND (doc_type = 'Bank Statement Analysis Report' OR file_name LIKE '%bsa_report%') ORDER BY id DESC LIMIT 1`,
                    [String(bsaLeadId || bsaUserId || ''), bsaUserId || 0, bsaUserId || 0]
                );
                if (existingDoc && existingDoc.length > 0) {
                    await db_1.default.query(
                        `UPDATE customer_documents 
                         SET file_name = ?, file_path = ?, file_size = ?, mime_type = 'application/pdf', panel_verification_status = 'VERIFIED', created_at = NOW() 
                         WHERE id = ?`,
                        [fileName, publicDocPath, fileSize, existingDoc[0].id]
                    );
                } else {
                    await db_1.default.query(
                        `INSERT INTO customer_documents 
                         (user_id, lead_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_by, panel_source, panel_verification_status, metadata, created_at)
                         VALUES (?, ?, 'Bank Statement Analysis Report', ?, ?, ?, 'application/pdf', 'Bharat API Analyzer', 'SANCTION', 'VERIFIED', ?, NOW())`,
                        [bsaUserId || 0, String(bsaLeadId || bsaUserId || ''), fileName, publicDocPath, fileSize, JSON.stringify({ requestId, txnId: String(finalTxnId), generatedBy: 'Bharat API Statement Analyzer v2' })]
                    );
                }

                if (typeof analysisData === 'object' && analysisData !== null) {
                    analysisData.report_pdf_url = publicDocPath;
                    analysisData.report_pdf_name = fileName;
                    analysisData.report_url = publicDocPath;
                }
            }
        } catch (pdfSaveErr) {
            console.warn('[bankStatementController] Error saving report PDF to customer_documents:', pdfSaveErr?.message);
        }

        // Save to DB
        try {
            await db_1.default.query(`UPDATE bank_statement_analysis 
         SET status = 'COMPLETED', txn_id = ?, analysis_data = ?, completed_at = NOW() 
         WHERE request_id = ? OR txn_id = ?`, [String(finalTxnId), JSON.stringify(analysisData), requestId, String(finalTxnId)]);
        }
        catch (dbErr) {
            console.warn("Could not save completed analysis to DB:", dbErr);
        }
        // Automatically sync verified statement bank details into bank_details table
        try {
            const parsedData = analysisData?.data || analysisData;
            const custInfo = parsedData?.customer_info || {};
            const primaryAcct = (parsedData?.accounts || [])[0] || {};
            const verifiedHolder = custInfo.name || '';
            const detectedBank = primaryAcct.bank || '';
            const detectedAcctNum = primaryAcct.account_number || '';
            const detectedIfsc = primaryAcct.ifsc_code || primaryAcct.ifscCode || '';
            const detectedBranch = primaryAcct.location || '';
            const detectedType = primaryAcct.account_type || 'Savings';
            const [bsaRows] = await db_1.default.query(`SELECT lead_id FROM bank_statement_analysis WHERE request_id = ? LIMIT 1`, [requestId]);
            if (Array.isArray(bsaRows) && bsaRows.length > 0) {
                const leadId = bsaRows[0].lead_id;
                const userId = await resolveUserId(leadId);
                if (userId && (detectedBank || detectedAcctNum)) {
                    await db_1.default.query(`
                        UPDATE users 
                        SET bank_name = COALESCE(NULLIF(bank_name, ''), ?),
                            account_number = COALESCE(NULLIF(account_number, ''), ?),
                            ifsc_code = COALESCE(NULLIF(ifsc_code, ''), ?),
                            account_holder_name = COALESCE(NULLIF(account_holder_name, ''), ?),
                            branch_name = COALESCE(NULLIF(branch_name, ''), ?),
                            updated_at = NOW()
                        WHERE id = ?
                    `, [detectedBank, detectedAcctNum, detectedIfsc, verifiedHolder, detectedBranch, userId]);
                }
            }
        }
        catch (syncErr) {
            console.warn("Could not sync verified bank details to DB:", syncErr);
        }
        res.json({
            status: 'COMPLETED',
            data: analysisData,
            report_url: reportPdfUrl,
            report_pdf_url: reportPdfUrl,
            report_pdf_name: reportPdfFilename
        });
    }
    catch (error) {
        console.error("Error in checkBankStatementStatus:", error?.response?.data || error?.message || error);
        res.status(500).json({
            success: false,
            message: "Failed to check status",
            details: error?.response?.data || error?.message || String(error)
        });
    }
};
exports.checkBankStatementStatus = checkBankStatementStatus;
// Endpoint 5: Cancel Analysis Request (Step 6)
const cancelBankStatementRequest = async (req, res) => {
    try {
        const { requestId } = req.params;
        let bsaLeadId = null;
        let bsaUserId = null;
        try {
            const [bRows] = await db_1.default.query(`SELECT lead_id FROM bank_statement_analysis WHERE request_id = ? LIMIT 1`, [requestId]);
            if (bRows?.length > 0) {
                bsaLeadId = bRows[0].lead_id;
                bsaUserId = await resolveUserId(bsaLeadId);
            }
        } catch(e) {}
        const callerName = req.user?.name || 'Credit Manager';
        const callerRole = req.user?.role || 'CREDIT';
        const callerIp = req.ip || req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';

        const { baseUrl, apiId, apiKey, tokenId } = getAnalyzerCredentials();
        // ── 6TH STEP: CANCEL_REQUEST ──
        const cancelPayload = {
            api_id: apiId,
            api_key: apiKey,
            token_id: tokenId,
            method: "CANCEL_REQUEST",
            request_id: String(requestId)
        };
        const cancelRes = await (0, apiLogger_1.trackThirdPartyApi)({
            moduleStage: 'CREDIT',
            apiCategory: 'BANK_ANALYSIS',
            apiName: 'Statement Analyzer AI (Advance) - Cancel',
            serviceProvider: 'Bharat API Cloud',
            leadId: bsaLeadId,
            userId: bsaUserId,
            callerName,
            callerRole,
            callerIp,
            httpMethod: 'POST',
            endpointUrl: baseUrl,
            requestPayload: cancelPayload
        }, () => axios_1.default.post(baseUrl, cancelPayload, { timeout: 30000 }));
        try {
            await db_1.default.query(`UPDATE bank_statement_analysis SET status = 'CANCELLED' WHERE request_id = ?`, [requestId]);
        }
        catch (e) { }
        res.json({ success: true, message: 'Request cancelled', data: cancelRes.data });
    }
    catch (error) {
        console.error("Error in cancelBankStatementRequest:", error?.response?.data || error);
        res.status(500).json({ success: false, message: "Cancel failed" });
    }
};
exports.cancelBankStatementRequest = cancelBankStatementRequest;
// Endpoint 6: Get latest completed statement analysis for lead
const getLatestBankStatementAnalysis = async (req, res) => {
    try {
        const { leadId } = req.params;
        const leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(leadIdStr);
        const { userIds, leadIds, cleanNumbers } = context;
        const allCandidates = Array.from(new Set([...leadIds, ...userIds.map(String), ...cleanNumbers, leadIdStr]));

        const [rows] = await db_1.default.query(`
            SELECT id, lead_id, source, file_name, request_id, txn_id, status, analysis_data, created_at, completed_at
            FROM bank_statement_analysis 
            WHERE (lead_id IN (?) OR lead_id IN (?)) AND status = 'COMPLETED' AND analysis_data IS NOT NULL
            ORDER BY id DESC LIMIT 1
        `, [allCandidates, userIds.map(String)]);

        if (Array.isArray(rows) && rows.length > 0) {
            const row = rows[0];
            let parsed = row.analysis_data;
            if (typeof parsed === 'string') {
                try {
                    parsed = JSON.parse(parsed);
                } catch (parseErr) {
                    console.warn("[getLatestBankStatementAnalysis] JSON parse warning:", parseErr.message);
                }
            }

            let reportPdfUrl = parsed?.report_pdf_url || parsed?.report_url || parsed?.data?.report_url || null;
            let reportPdfName = parsed?.report_pdf_name || (reportPdfUrl ? path_1.default.basename(reportPdfUrl) : null);
            if (!reportPdfUrl) {
                try {
                    const [docRows] = await db_1.default.query(
                        `SELECT file_name, file_path FROM customer_documents 
                         WHERE (lead_id IN (?) OR user_id IN (?)) AND (doc_type = 'Bank Statement Analysis Report' OR file_name LIKE '%bsa_report%') 
                         ORDER BY id DESC LIMIT 1`,
                        [allCandidates, userIds.length ? userIds : [0]]
                    );
                    if (docRows && docRows.length > 0) {
                        reportPdfUrl = docRows[0].file_path.startsWith('/') ? docRows[0].file_path : `/${docRows[0].file_path}`;
                        reportPdfName = docRows[0].file_name;
                    }
                } catch(e) {}
            }

            return res.json({
                success: true,
                data: parsed,
                fileName: row.file_name || 'Statement.pdf',
                report_url: reportPdfUrl,
                report_pdf_url: reportPdfUrl,
                report_pdf_name: reportPdfName,
                completedAt: row.completed_at || row.created_at,
                requestId: row.request_id || `BSA-${row.id}`,
                status: 'COMPLETED'
            });
        }
        return res.json({ success: true, data: null, message: "No completed bank statement analysis found." });
    }
    catch (error) {
        console.error("Error in getLatestBankStatementAnalysis:", error);
        return res.json({ success: true, data: null, message: error?.message });
    }
};
exports.getLatestBankStatementAnalysis = getLatestBankStatementAnalysis;

