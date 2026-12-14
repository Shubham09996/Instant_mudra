"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.downloadDocument = exports.completeShareLink = exports.uploadCustomerDocument = exports.getShareLinkDetails = void 0;
const CustomerModel_1 = require("../models/CustomerModel");
const DocumentModel_1 = require("../models/DocumentModel");
const ApplicationModel_1 = require("../models/ApplicationModel");
const TelecallerSubModel_1 = require("../../telecaller/models/TelecallerSubModel");
const fileStorageService_1 = require("../../services/fileStorageService");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const TelecallerLeadModel_1 = require("../../telecaller/models/TelecallerLeadModel");
const db_1 = __importDefault(require("../../config/db"));
const normalizeDocKey = (str) => {
    let s = String(str || '').toLowerCase();
    s = s.replace(/aadhar/g, 'aadhaar');
    s = s.replace(/card/g, '');
    return s.replace(/[^a-z0-9]/g, '');
};
const doesDocumentMatch = (reqType, doc) => {
    if (!reqType || !doc)
        return false;
    const cleanReq = String(reqType || '').replace(/\s*\([A-Za-z0-9,\s\/]+\)$/, '').trim();
    const rawType = String(doc.doc_type || doc.docType || doc.document_type || '').replace(/\s*\([A-Za-z0-9,\s\/]+\)$/, '').trim();
    const fn = String(doc.fileName || doc.file_name || '');
    const reqNorm = normalizeDocKey(cleanReq);
    const docNorm = normalizeDocKey(rawType);
    const fnNorm = normalizeDocKey(fn);
    const formattedDoc = normalizeDocKey(fileStorageService_1.formatDocTypeTitle(rawType, fn));
    const formattedReq = normalizeDocKey(fileStorageService_1.formatDocTypeTitle(cleanReq));
    // Direct match on normalized strings
    if (reqNorm === docNorm || reqNorm === formattedDoc || formattedReq === docNorm || formattedReq === formattedDoc || reqNorm === fnNorm || (reqNorm && fnNorm.includes(reqNorm))) {
        return true;
    }
    const reqLower = cleanReq.toLowerCase();
    const docCombined = (rawType + ' ' + fn).toLowerCase();
    // Aadhaar Front / Back
    if ((reqLower.includes('aadhaar') || reqLower.includes('aadhar')) && reqLower.includes('front')) {
        if ((docCombined.includes('aadhaar') || docCombined.includes('aadhar')) && docCombined.includes('front'))
            return true;
    }
    if ((reqLower.includes('aadhaar') || reqLower.includes('aadhar')) && reqLower.includes('back')) {
        if ((docCombined.includes('aadhaar') || docCombined.includes('aadhar')) && docCombined.includes('back'))
            return true;
    }
    // PAN Card
    if (reqLower.includes('pan') && !reqLower.includes('company')) {
        if (docCombined.includes('pan') && !docCombined.includes('company'))
            return true;
    }
    // Bank Statement
    if (reqLower.includes('bank') && (reqLower.includes('statement') || reqLower.includes('stmt') || reqLower.includes('passbook'))) {
        const isBankDoc = docCombined.includes('bank') && (docCombined.includes('statement') || docCombined.includes('stmt') || docCombined.includes('passbook'));
        if (!isBankDoc)
            return false;
        let requestedMonth = null;
        for (let m = 1; m <= 6; m++) {
            if (reqLower.includes(`${m} month`) || reqLower.includes(`${m}_month`) || reqLower.includes(`${m}m`)) {
                requestedMonth = m;
                break;
            }
        }
        if (requestedMonth !== null) {
            return docCombined.includes(`${requestedMonth} month`) || docCombined.includes(`${requestedMonth}_month`) || docCombined.includes(`${requestedMonth}m`);
        }
        return true;
    }
    // Salary Slips
    if (reqLower.includes('salary') || reqLower.includes('payslip') || reqLower.includes('pay_slip')) {
        if (reqLower.includes('3 month') || reqLower.includes('3_month') || reqLower.includes('3month') || reqLower.includes('three month')) {
            return (docCombined.includes('salary') || docCombined.includes('payslip')) &&
                (docCombined.includes('3 month') || docCombined.includes('3_month') || docCombined.includes('3month') || docCombined.includes('three month'));
        }
        if (reqLower.includes('latest') || reqLower.includes('current')) {
            if (docCombined.includes('latest') || docCombined.includes('current'))
                return true;
        }
        else if (reqLower.includes('previous') || reqLower.includes('last month') || reqLower.includes('month before last')) {
            if (docCombined.includes('previous') || docCombined.includes('before'))
                return true;
        }
        else if (docCombined.includes('salary') || docCombined.includes('payslip')) {
            return true;
        }
    }
    // Ownership Proof / Utility Bill (Electricity / Water / Gas / WIFI Bill)
    if (reqLower.includes('ownership') || reqLower.includes('utility') || reqLower.includes('electric') || reqLower.includes('water') || reqLower.includes('gas') || reqLower.includes('wifi') || reqLower.includes('wi-fi') || reqLower.includes('broadband') || reqLower.includes('light_bill') || reqLower.includes('power_bill')) {
        if (docCombined.includes('ownership') || docCombined.includes('utility') || docCombined.includes('electric') || docCombined.includes('water') || docCombined.includes('gas') || docCombined.includes('wifi') || docCombined.includes('wi-fi') || docCombined.includes('broadband') || docCombined.includes('internet_bill') || docCombined.includes('light_bill') || docCombined.includes('power_bill'))
            return true;
    }
    // Rental Agreement
    if (reqLower.includes('rent') || reqLower.includes('lease')) {
        if (docCombined.includes('rent') || docCombined.includes('lease'))
            return true;
    }
    // Voter ID
    if (reqLower.includes('voter') || reqLower.includes('epic')) {
        if (docCombined.includes('voter') || docCombined.includes('epic'))
            return true;
    }
    // Driving License
    if (reqLower.includes('driving') || reqLower.includes('license') || reqLower.includes('licence') || reqLower.includes('_dl')) {
        if (docCombined.includes('driving') || docCombined.includes('license') || docCombined.includes('licence') || docCombined.includes('_dl'))
            return true;
    }
    // Offer Letter / Company ID Card
    if (reqLower.includes('offer') && (reqLower.includes('company') || reqLower.includes('id'))) {
        if (docCombined.includes('offer') || docCombined.includes('joining') || docCombined.includes('employment') || docCombined.includes('appointment') || docCombined.includes('company') || docCombined.includes('employee') || docCombined.includes('office_id') || docCombined.includes('id_card'))
            return true;
    }
    // Company ID / Employee ID
    if (reqLower.includes('company') || reqLower.includes('employee_id') || reqLower.includes('id_card')) {
        if (docCombined.includes('company') || docCombined.includes('employee') || docCombined.includes('office_id') || docCombined.includes('id_card'))
            return true;
    }
    // Joining / Employment / Offer Letter
    if (reqLower.includes('joining') || reqLower.includes('employment_letter') || reqLower.includes('offer_letter') || reqLower.includes('offer') || reqLower.includes('appointment')) {
        if (docCombined.includes('joining') || docCombined.includes('employment') || docCombined.includes('offer') || docCombined.includes('appointment'))
            return true;
    }
    // Cancelled Cheque
    if (reqLower.includes('cheque') || reqLower.includes('check_leaf')) {
        if (docCombined.includes('cheque') || docCombined.includes('check_leaf'))
            return true;
    }
    // Official Mail ID
    if (reqLower.includes('official') && (reqLower.includes('mail') || reqLower.includes('email'))) {
        if (docCombined.includes('official') && (docCombined.includes('mail') || docCombined.includes('email')))
            return true;
    }
    // Customer Selfie / Selfie / Photo
    if (reqLower.includes('selfie') || reqLower.includes('photo') || reqLower.includes('face')) {
        if (docCombined.includes('selfie') || docCombined.includes('photo') || docCombined.includes('face'))
            return true;
    }
    return false;
};
const getShareLinkDetails = async (req, res) => {
    const { leadId, linkId } = req.params;
    try {
        const cleanLeadId = String(leadId || '').replace(/^(GP-LEAD-|USR-|USER-|LEAD-)/i, '').trim();
        let lead = null;
        let customer = null;
        // 1. Resolve share link by linkId first
        let shareLink = null;
        try {
            shareLink = await TelecallerSubModel_1.TelecallerSubModel.getShareLink(linkId);
        }
        catch (_) { }
        // 2. Resolve lead from TelecallerLeadModel
        try {
            lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(cleanLeadId || leadId);
            if (!lead && cleanLeadId) {
                lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(cleanLeadId);
            }
            if (!lead && shareLink?.user_id) {
                lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(shareLink.user_id);
            }
        }
        catch (_) { }
        // 3. Resolve customer profile
        try {
            if (lead?.user_id) {
                customer = await CustomerModel_1.CustomerModel.getById(lead.user_id);
            }
            if (!customer && shareLink?.user_id) {
                customer = await CustomerModel_1.CustomerModel.getById(shareLink.user_id);
            }
            if (!customer) {
                customer = await CustomerModel_1.CustomerModel.getByIdentifier(leadId);
            }
            if (!customer && cleanLeadId) {
                customer = await CustomerModel_1.CustomerModel.getById(cleanLeadId);
            }
        }
        catch (_) { }
        // Secondary fallback for share link
        if (!shareLink) {
            try {
                if (customer) {
                    shareLink = await TelecallerSubModel_1.TelecallerSubModel.getShareLinkByIdAndUser(linkId, customer.id);
                }
                if (!shareLink && lead) {
                    shareLink = await TelecallerSubModel_1.TelecallerSubModel.getShareLinkByIdAndUser(linkId, lead.id);
                }
            }
            catch (_) { }
        }
        // 4. Check if link is disabled / expired
        if (shareLink && (shareLink.enabled === 0 || shareLink.enabled === false)) {
            return res.status(410).json({
                status: 'error',
                isExpired: true,
                message: 'This document upload link has expired or has been disabled by your loan manager.'
            });
        }
        // 5. Determine exact requested docs
        let rawDocTypes = null;
        if (shareLink && shareLink.doc_types) {
            if (typeof shareLink.doc_types === 'string') {
                try {
                    rawDocTypes = JSON.parse(shareLink.doc_types);
                }
                catch (_) {
                    rawDocTypes = [shareLink.doc_types];
                }
            }
            else if (Array.isArray(shareLink.doc_types)) {
                rawDocTypes = shareLink.doc_types;
            }
        }
        // If specific docs were requested on this share link, return ONLY those docs!
        let docTypes = [];
        if (Array.isArray(rawDocTypes) && rawDocTypes.length > 0) {
            docTypes = rawDocTypes.map(t => typeof t === 'string' ? t : (t?.name || t?.type || 'DOCUMENT'));
        }
        else {
            // Default fallback only if no specific list was requested
            docTypes = ['PAN_CARD', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'SALARY_SLIP', 'BANK_STATEMENT'];
        }
        // 6. Check if any documents are already uploaded for this applicant across exact identifiers
        const targetUserId = lead?.user_id || customer?.id || shareLink?.user_id || (/^\d+$/.test(cleanLeadId) ? Number(cleanLeadId) : null);
        const targetLeadNumber = lead?.lead_number || (leadId && String(leadId).startsWith('LEAD-') ? leadId : null);
        let allFoundDocs = [];
        const seenDocFileNames = new Set();
        // 6a. Query via DocumentModel.getDocuments with exact applicant identity
        try {
            const docs = await DocumentModel_1.DocumentModel.getDocuments(targetUserId || cleanLeadId, targetLeadNumber);
            if (Array.isArray(docs)) {
                for (const d of docs) {
                    const fn = d.fileName || d.file_name || '';
                    if (fn && !seenDocFileNames.has(fn.toLowerCase())) {
                        seenDocFileNames.add(fn.toLowerCase());
                        allFoundDocs.push(d);
                    }
                }
            }
        }
        catch (_) { }
        // 6b. Direct DB query with strict exact matching (NO fuzzy substring LIKE)
        try {
            const exactUserIds = targetUserId ? [Number(targetUserId)] : [];
            const exactLeadIds = [];
            if (targetUserId) {
                exactLeadIds.push(`GP-LEAD-${targetUserId}`);
                exactLeadIds.push(`LEAD-${targetUserId}`);
                exactLeadIds.push(String(targetUserId));
            }
            if (targetLeadNumber)
                exactLeadIds.push(targetLeadNumber);
            if (lead?.id && !exactLeadIds.includes(String(lead.id)))
                exactLeadIds.push(String(lead.id));
            const whereParts = [];
            const queryParams = [];
            if (exactUserIds.length > 0) {
                whereParts.push(`user_id IN (${exactUserIds.map(() => '?').join(',')})`);
                queryParams.push(...exactUserIds);
            }
            if (exactLeadIds.length > 0) {
                const lPh = exactLeadIds.map(() => '?').join(',');
                if (exactUserIds.length > 0) {
                    const uPh = exactUserIds.map(() => '?').join(',');
                    whereParts.push(`(lead_id IN (${lPh}) AND (user_id IS NULL OR user_id IN (${uPh})))`);
                    queryParams.push(...exactLeadIds, ...exactUserIds);
                }
                else {
                    whereParts.push(`lead_id IN (${lPh})`);
                    queryParams.push(...exactLeadIds);
                }
            }
            if (whereParts.length > 0) {
                const [dbRows] = await db_1.default.query(`SELECT * FROM customer_documents 
                     WHERE ${whereParts.join(' OR ')}
                     ORDER BY id DESC`, queryParams);
                if (Array.isArray(dbRows)) {
                    for (const r of dbRows) {
                        if (exactUserIds.length > 0 && r.user_id && !exactUserIds.includes(Number(r.user_id))) {
                            continue; // Guarantee document belongs to this user
                        }
                        const fn = r.file_name || '';
                        if (fn && !seenDocFileNames.has(fn.toLowerCase())) {
                            seenDocFileNames.add(fn.toLowerCase());
                            allFoundDocs.push({
                                id: r.id,
                                fileName: fn,
                                file_name: fn,
                                docType: r.doc_type,
                                doc_type: r.doc_type,
                                filePath: r.file_path,
                                file_path: r.file_path,
                                filePassword: r.file_password,
                                panelVerificationStatus: r.panel_verification_status || 'VERIFIED',
                                createdAt: r.created_at
                            });
                        }
                    }
                }
            }
        }
        catch (_) { }
        // 6c. Check disk storage files
        try {
            const diskDocs = await fileStorageService_1.FileStorageService.listCustomerDocuments(Array.from(candidateIds));
            if (Array.isArray(diskDocs)) {
                for (const dd of diskDocs) {
                    const fn = dd.fileName || dd.file_name || '';
                    if (fn && !seenDocFileNames.has(fn.toLowerCase())) {
                        seenDocFileNames.add(fn.toLowerCase());
                        allFoundDocs.push(dd);
                    }
                }
            }
        }
        catch (_) { }
        // 6d. Check if user/lead has a stored selfie
        try {
            const existingSelfie = lead?.selfie_path || lead?.selfie_url || customer?.selfie_url;
            if (existingSelfie) {
                const sfName = path_1.default.basename(existingSelfie) || 'customer_selfie.webp';
                if (!seenDocFileNames.has(sfName.toLowerCase())) {
                    seenDocFileNames.add(sfName.toLowerCase());
                    allFoundDocs.push({
                        id: 'selfie-profile',
                        fileName: sfName,
                        file_name: sfName,
                        docType: 'Customer Live Selfie / Photo',
                        doc_type: 'Customer Live Selfie / Photo',
                        filePath: existingSelfie,
                        file_path: existingSelfie,
                        panelVerificationStatus: 'VERIFIED',
                        createdAt: new Date().toISOString()
                    });
                }
            }
        }
        catch (_) { }
        const requestedDocs = docTypes.map(t => {
            const matchedDoc = allFoundDocs.find(d => doesDocumentMatch(t, d));
            const isUploaded = Boolean(matchedDoc);
            return {
                name: t,
                status: isUploaded ? 'UPLOADED' : 'PENDING',
                fileName: matchedDoc?.fileName || matchedDoc?.file_name || null,
                fileUrl: matchedDoc?.filePath || matchedDoc?.file_path || matchedDoc?.url || null,
                uploadedAt: matchedDoc?.createdAt || matchedDoc?.uploadedOn || null,
                password: matchedDoc?.filePassword || matchedDoc?.file_password || null
            };
        });
        const customerName = lead?.name || (customer ? `${customer.first_name || ''} ${customer.last_name || ''}`.trim() : `Applicant #${cleanLeadId || leadId}`);
        const customerCode = lead?.lead_number || customer?.customer_code || `GP-LEAD-${cleanLeadId || leadId}`;
        res.json({
            status: 'success',
            data: {
                shareLink: shareLink || { id: linkId, status: 'PENDING', enabled: 1, doc_types: docTypes },
                requestedDocs,
                customerName: customerName || 'Valued Customer',
                customerId: customerCode
            }
        });
    }
    catch (error) {
        console.error('Error fetching share link details:', error);
        res.status(500).json({ status: 'error', message: 'Internal server error' });
    }
};
exports.getShareLinkDetails = getShareLinkDetails;
const uploadCustomerDocument = async (req, res) => {
    const { leadId, linkId } = req.params;
    const { docName, filePassword, docPassword, password, file_password } = req.body;
    const file = req.file;
    try {
        if (!file || !file.buffer) {
            res.status(400).json({ status: 'error', message: 'No file uploaded' });
            return;
        }
        const cleanLeadParam = String(leadId || '').replace(/^(GP-LEAD-|USR-|USER-|LEAD-)/i, '').trim();
        let actualUserId = cleanLeadParam;
        let actualLeadNumber = `GP-LEAD-${cleanLeadParam}`;
        let actualLeadId = cleanLeadParam;
        // 1. Try TelecallerLeadModel resolution
        try {
            const leadObj = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(cleanLeadParam || leadId);
            if (leadObj) {
                if (leadObj.user_id)
                    actualUserId = String(leadObj.user_id);
                else if (leadObj.customer_id)
                    actualUserId = String(leadObj.customer_id);
                if (leadObj.id)
                    actualLeadId = String(leadObj.id);
                if (leadObj.lead_number)
                    actualLeadNumber = String(leadObj.lead_number);
            }
        }
        catch (_) { }
        // 2. Direct DB Query for leads & users table
        try {
            if (actualUserId === cleanLeadParam) {
                const [leadRows] = await db_1.default.query(`SELECT id, user_id, lead_number, mobile FROM leads 
                     WHERE id = ? OR lead_number = ? OR lead_number = ? OR lead_number = ? OR lead_number LIKE ? LIMIT 1`, [cleanLeadParam, cleanLeadParam, `LEAD-${cleanLeadParam}`, `GP-LEAD-${cleanLeadParam}`, `%${cleanLeadParam}%`]);
                if (Array.isArray(leadRows) && leadRows.length > 0) {
                    const lr = leadRows[0];
                    if (lr.user_id)
                        actualUserId = String(lr.user_id);
                    if (lr.id)
                        actualLeadId = String(lr.id);
                    if (lr.lead_number)
                        actualLeadNumber = String(lr.lead_number);
                    if (!lr.user_id && lr.mobile) {
                        const [uRows] = await db_1.default.query(`SELECT id FROM users WHERE mobile_number = ? OR phone = ? LIMIT 1`, [lr.mobile, lr.mobile]);
                        if (Array.isArray(uRows) && uRows.length > 0 && uRows[0].id) {
                            actualUserId = String(uRows[0].id);
                        }
                    }
                }
            }
        }
        catch (_) { }
        // 3. CustomerModel fallback
        try {
            if (actualUserId === cleanLeadParam) {
                const cust = await CustomerModel_1.CustomerModel.getById(cleanLeadParam) || await CustomerModel_1.CustomerModel.getByIdentifier(leadId);
                if (cust?.id) {
                    actualUserId = String(cust.id);
                }
            }
        }
        catch (_) { }
        // Extract clean numeric user ID (e.g. 1, 2, 3)
        const numericMatch = String(actualUserId).match(/\d+/);
        const finalUserId = numericMatch ? numericMatch[0] : String(actualUserId);
        const associatedPassword = (filePassword || docPassword || password || file_password || '').trim() || null;
        const ext = path_1.default.extname(file.originalname) || '.pdf';
        const cleanExt = ext.replace(/^\./, '').toLowerCase() || 'pdf';
        const cleanDocName = String(docName || 'document').replace(/\s*\([A-Za-z0-9,\s\/]+\)$/, '').trim() || 'document';
        // Direct Save to /home/friendlysalary/customer_documents with user_id prefix (e.g. 1_driving_license_...)
        const savedDoc = await fileStorageService_1.FileStorageService.saveCustomerDocument(finalUserId, cleanDocName, file.buffer, {
            ext: cleanExt,
            password: associatedPassword,
            originalFileName: file.originalname,
            mimeType: file.mimetype,
            uploadedBy: 'Customer',
            leadId: actualLeadNumber
        });
        // Optional non-blocking DB/log record (no dependency on DB)
        try {
            await DocumentModel_1.DocumentModel.saveDocument({
                customerId: finalUserId,
                leadId: actualLeadNumber || `GP-LEAD-${actualLeadId}`,
                documentType: cleanDocName,
                originalFilename: file.originalname,
                storedFilename: savedDoc.fileName,
                storagePath: savedDoc.filePath,
                filePassword: associatedPassword,
                mimeType: file.mimetype,
                fileSize: file.size,
                uploadedBy: 'Customer',
                verificationStatus: 'PENDING'
            });
        }
        catch (_) { }
        // If docName is a selfie, sync directly to leads and users record
        if (String(docName || '').toLowerCase().includes('selfie')) {
            try {
                await db_1.default.query(`UPDATE leads SET selfie_path = ?, selfie_url = ? WHERE (user_id = ? AND ? > 0) OR (? != '' AND lead_number = ?)`, [savedDoc.filePath, savedDoc.filePath, finalUserId, Number(finalUserId) || 0, actualLeadNumber || '', actualLeadNumber || '']);
                await db_1.default.query(`UPDATE users SET selfie_url = ? WHERE id = ?`, [savedDoc.filePath, finalUserId]);
            }
            catch (err) {
                console.warn('[uploadCustomerDocument] Note updating lead selfie_path:', err?.message || err);
            }
        }
        res.status(200).json({
            status: 'success',
            message: 'Document uploaded successfully directly to server',
            data: {
                docId: savedDoc.docId,
                leadId: actualLeadNumber,
                userId: finalUserId,
                filePath: savedDoc.filePath,
                fileName: savedDoc.fileName,
                filePassword: savedDoc.filePassword,
                url: savedDoc.filePath
            }
        });
    }
    catch (error) {
        console.error('uploadCustomerDocument error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to upload document' });
    }
};
exports.uploadCustomerDocument = uploadCustomerDocument;
const completeShareLink = async (req, res) => {
    const { linkId } = req.params;
    await TelecallerSubModel_1.TelecallerSubModel.updateShareLinkStatus(linkId, 'COMPLETED', 0);
    res.status(200).json({ status: 'success', message: 'All documents submitted successfully' });
};
exports.completeShareLink = completeShareLink;
const downloadDocument = async (req, res) => {
    try {
        const docId = req.params.docId;
        if (!docId || docId.includes('..') || docId.includes('/') || docId.includes('\\')) {
            return res.status(400).json({ status: 'error', message: 'Invalid or forbidden document identifier' });
        }
        // Require authentication or valid client key
        const hasAuth = Boolean(req.cookies?.token ||
            req.cookies?.telecaller_token ||
            req.headers.authorization ||
            (req.headers['x-client-signature'] && req.headers['x-client-signature'] === process.env.CLIENT_SECURITY_KEY));
        if (!hasAuth) {
            return res.status(401).json({ status: 'error', message: 'Authentication required to download document' });
        }
        const uploadDir = fileStorageService_1.FileStorageService.getUploadBaseDir();
        // 1. Direct file check on cPanel server disk
        let targetFileName = docId;
        let filePath = path_1.default.join(uploadDir, targetFileName);
        if (!fs_1.default.existsSync(filePath)) {
            // Check if stored under DB record
            const doc = await DocumentModel_1.DocumentModel.getDocumentById(docId).catch(() => null);
            if (doc) {
                targetFileName = doc.stored_filename || doc.file_name || path_1.default.basename(doc.storage_path || doc.file_path || '');
                filePath = path_1.default.join(uploadDir, targetFileName);
            }
        }
        if (!fs_1.default.existsSync(filePath)) {
            // Find file in directory by prefix or match
            if (fs_1.default.existsSync(uploadDir)) {
                const files = fs_1.default.readdirSync(uploadDir);
                const matched = files.find(f => f === docId || f.startsWith(`${docId}_`) || f.includes(docId));
                if (matched) {
                    targetFileName = matched;
                    filePath = path_1.default.join(uploadDir, targetFileName);
                }
            }
        }
        if (fs_1.default.existsSync(filePath)) {
            return res.download(filePath, targetFileName);
        }
        else {
            return res.status(404).json({ status: 'error', message: 'File not found on server disk' });
        }
    }
    catch (error) {
        console.error('downloadDocument error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to download document' });
    }
};
exports.downloadDocument = downloadDocument;
