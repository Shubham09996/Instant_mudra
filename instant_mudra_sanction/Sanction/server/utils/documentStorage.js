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
exports.saveCustomerDocument = saveCustomerDocument;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const db_1 = __importDefault(require("../config/db"));
const fileUtils_1 = require("./fileUtils");
const cloudinary_service_1 = require("../services/cloudinary.service");

async function saveCustomerDocument(opts) {
    const { userId, leadId, docType, pdfBuffer, mimeType = 'application/pdf', uploadedBy = 'System', panelSource = 'CREDIT_MANAGER_PANEL', metadata } = opts;
    const cleanLeadId = String(leadId || '').trim();
    let cleanUserId = Number(userId) || 0;
    let applicationId = null;
    let richMetadata = metadata || {};

    // 1. Pure database resolution for user_id, lead_id, and lead details snapshot
    try {
        const [uRows] = await db_1.default.query(`SELECT u.id as user_id, u.mobile_number,
              u.name as full_name, u.email as personal_email, u.current_address as user_address,
              u.pan_number, u.current_address as aadhaar_address,
              l.id as application_id, l.approved_amount as app_loan_amount
       FROM users u
       LEFT JOIN leads l ON l.user_id = u.id
       WHERE u.id = ? OR l.id = ? OR l.lead_number = ?
       LIMIT 1`, [cleanUserId, Number(cleanLeadId) || 0, cleanLeadId]);
        if (Array.isArray(uRows) && uRows.length > 0) {
            const u = uRows[0];
            if (u.user_id) {
                cleanUserId = Number(u.user_id);
            } else if (!cleanUserId) {
                cleanUserId = Number(u.user_id) || 0;
            }
            applicationId = Number(u.application_id) || null;
            // Fetch CAM terms for rich financial metadata
            let camData = {};
            try {
                const [cRows] = await db_1.default.query(`SELECT * FROM cam_details WHERE user_id = ? OR lead_id = ? OR application_id = ? ORDER BY id DESC LIMIT 1`, [cleanUserId, cleanLeadId, applicationId || 0]);
                if (Array.isArray(cRows) && cRows.length > 0) {
                    camData = cRows[0];
                }
            }
            catch { }
            richMetadata = {
                leadId: cleanLeadId,
                userId: cleanUserId,
                applicationId: applicationId,
                customerName: u.full_name || 'Customer',
                mobile: u.mobile_number || '',
                email: u.personal_email || '',
                pan: u.pan_number || '',
                address: u.aadhaar_address || u.user_address || '',
                loanAmount: Number(camData.loan_approved || camData.loan_amount || u.app_loan_amount || 0),
                roiDailyPercent: Number(camData.roi_daily_percent || 0),
                tenureDays: Number(camData.tenure_days || 0),
                processingFee: Number(camData.processing_fee || 0),
                gst: Number(camData.gst_on_processing_fee || 0),
                netDisbursed: Number(camData.net_disbursed_amount || 0),
                totalPayable: Number(camData.total_amount_payable || 0),
                disbursalDate: camData.disbursal_date || '',
                repayDate: camData.repay_date || '',
                apr: camData.apr_percent || '',
                uploadedBy,
                panelSource,
                uploadedAt: new Date().toISOString(),
                ...(metadata || {})
            };
        }
    }
    catch (err) {
        console.warn('[saveCustomerDocument] User snapshot query warning:', err);
    }

    // 2. Format filename strictly following canonical naming for contracts or unified naming for user KYC
    const cleanTypeUpper = String(docType || '').toUpperCase();
    const isSanction = cleanTypeUpper.includes('SANCTION');
    const isAgreement = cleanTypeUpper.includes('AGREEMENT');

    let finalFileName = opts.fileName || '';
    const ext = mimeType.includes('pdf') ? 'pdf' : mimeType.includes('mp4') ? 'mp4' : mimeType.includes('webm') ? 'webm' : mimeType.includes('mp3') ? 'mp3' : mimeType.includes('image') || mimeType.includes('jpg') || mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('png') ? 'png' : 'pdf';
    
    if (isSanction) {
        finalFileName = `${cleanUserId || 1}_sanction_letter_accepted.pdf`;
    } else if (isAgreement) {
        finalFileName = `${cleanUserId || 1}_signed_loan_agreement.pdf`;
    } else if (!finalFileName || !finalFileName.includes('_')) {
        finalFileName = (0, fileUtils_1.generateUnifiedFilename)(cleanUserId || 1, docType, ext);
    }

    // 3. Save directly to the single centralized customer_documents directory (outside public_html)
    const storageDir = (0, fileUtils_1.getStorageDir)();
    try {
        if (!fs.existsSync(storageDir)) {
            fs.mkdirSync(storageDir, { recursive: true, mode: 0o755 });
        }
        const destinationPath = path.join(storageDir, finalFileName);
        fs.writeFileSync(destinationPath, pdfBuffer);
        console.log(`✓ [cPanel Storage] Document written to ${destinationPath} for User ${cleanUserId} (${docType})`);
    } catch (saveErr) {
        console.error('[cPanel Storage] Error saving customer document:', saveErr);
    }

    let finalDocumentUrl = `/customer_documents/${finalFileName}`;
    try {
        if (cloudinary_service_1.isCloudinaryConfigured()) {
            const cloudRes = await cloudinary_service_1.uploadBufferToCloudinary(pdfBuffer, {
                folder: 'instant_mudra_documents/sanction_docs',
                publicId: finalFileName.replace(/\.[^/.]+$/, ''),
                fileName: finalFileName,
                mimeType: mimeType || 'application/pdf',
                userId: cleanUserId,
                resourceType: 'auto'
            });
            if (cloudRes && cloudRes.secureUrl) {
                finalDocumentUrl = cloudRes.secureUrl;
            }
        }
    } catch (cloudErr) {
        console.warn('[saveCustomerDocument] Cloudinary upload failed, falling back to local path:', cloudErr?.message || cloudErr);
    }
    const metadataJson = JSON.stringify(richMetadata);

    // 4. Persist in customer_documents database table with deduplication
    try {
        if (cleanLeadId || cleanUserId > 0) {
            let existing = [];
            if (isSanction || isAgreement) {
                const typePattern = isSanction ? '%SANCTION%' : '%AGREEMENT%';
                [existing] = await db_1.default.query(
                    `SELECT id, file_name, file_path FROM customer_documents 
                     WHERE (lead_id = ? OR lead_id = ? OR user_id = ? OR (application_id IS NOT NULL AND application_id = ?))
                       AND doc_type LIKE ?
                     ORDER BY id DESC`,
                    [cleanLeadId, String(cleanUserId), cleanUserId, applicationId || 0, typePattern]
                );
            } else if (cleanLeadId) {
                [existing] = await db_1.default.query(`SELECT id, file_name, file_path FROM customer_documents WHERE lead_id = ? AND doc_type = ? ORDER BY id DESC`, [cleanLeadId, docType]);
            } else {
                [existing] = await db_1.default.query(`SELECT id, file_name, file_path FROM customer_documents WHERE user_id = ? AND doc_type = ? ORDER BY id DESC`, [cleanUserId, docType]);
            }

            const standardDocType = isSanction ? 'SANCTION_LETTER' : isAgreement ? 'LOAN_AGREEMENT' : docType;
            const standardUploadedBy = (isSanction || isAgreement) ? 'Customer' : uploadedBy;
            const standardStatus = (isSanction || isAgreement) ? 'VERIFIED' : 'PENDING';

            if (Array.isArray(existing) && existing.length > 0) {
                const primaryId = existing[0].id;
                await db_1.default.query(
                    `UPDATE customer_documents 
                     SET file_name = ?, 
                         file_path = ?, 
                         file_size = ?, 
                         mime_type = ?, 
                         doc_type = ?,
                         uploaded_by = ?, 
                         panel_source = ?,
                         panel_verification_status = ?,
                         metadata = ?
                     WHERE id = ?`,
                    [finalFileName, finalDocumentUrl, pdfBuffer.length, mimeType, standardDocType, standardUploadedBy, panelSource, standardStatus, metadataJson, primaryId]
                );

                // Prune any redundant duplicate records for this document type
                if (existing.length > 1) {
                    const duplicateIds = existing.slice(1).map(r => r.id);
                    await db_1.default.query(`DELETE FROM customer_documents WHERE id IN (?)`, [duplicateIds]);
                    console.log(`✓ [cPanel Storage] Pruned ${duplicateIds.length} duplicate customer_documents for Lead ${cleanLeadId}: IDs ${duplicateIds.join(', ')}`);
                }
            } else {
                await db_1.default.query(
                    `INSERT INTO customer_documents (user_id, lead_id, application_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_by, panel_source, panel_verification_status, metadata, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                    [cleanUserId, cleanLeadId, applicationId, standardDocType, finalFileName, finalDocumentUrl, pdfBuffer.length, mimeType, standardUploadedBy, panelSource, standardStatus, metadataJson]
                );
            }
        }
    }
    catch (dbErr) {
        console.warn('[saveCustomerDocument] Database customer_documents insert/update warning:', dbErr);
    }

    return {
        fileName: finalFileName,
        filePath: finalDocumentUrl,
        secureUrl: finalDocumentUrl,
        fullPath: finalDocumentUrl
    };
}
