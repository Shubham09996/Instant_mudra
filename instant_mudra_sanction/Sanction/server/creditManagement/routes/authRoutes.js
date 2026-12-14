"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authController_1 = require("../controllers/authController");
const syncController_1 = require("../controllers/syncController");
const leadsController_1 = require("../controllers/leadsController");
const authMiddleware_1 = require("../middleware/authMiddleware");
const cacheMiddleware_1 = require("../../middleware/cacheMiddleware");
const extractedLeads_1 = require("../controllers/extractedLeads");
const enachController_1 = require("../controllers/enachController");
const bankController_1 = require("../controllers/bankController");
const lockController_1 = require("../controllers/lockController");
const { guardDisbursedLeadImmutable } = require("../middleware/disbursedLockMiddleware");
const documentController_1 = require("../../controllers/documentController");
const videoKycController_1 = require("../../controllers/videoKycController");
const idorMiddleware_1 = require("../../middleware/idorMiddleware");
const multer_1 = __importDefault(require("multer"));
const db_1 = __importDefault(require("../../config/db"));
const fileUtils_1 = require("../../utils/fileUtils");
const documentStorage = multer_1.default.diskStorage({
    destination: async (req, file, cb) => {
        cb(null, (0, fileUtils_1.getUploadsBaseDir)());
    },
    filename: async (req, file, cb) => {
        try {
            const rawLeadId = String(req.params.leadId || req.params.userId || req.body.leadId || '').trim();
            let userId = null;
            if (rawLeadId) {
                const cleanId = rawLeadId.replace(/^GP-LEAD-|^FL-LEAD-|^USR-|^user-/i, '');
                const isCleanDigits = /^\d+$/.test(cleanId);
                const cleanNum = isCleanDigits ? parseInt(cleanId, 10) : 0;
                const isExplicitLeadCode = /^(LEAD|FL-LEAD|GP-LEAD|APP|BLP)[-_]/i.test(rawLeadId) || !/^\d+$/.test(rawLeadId);

                let leadRows = [];
                if (isExplicitLeadCode) {
                    [leadRows] = await db_1.default.query(
                        'SELECT user_id, id FROM leads WHERE lead_number = ? OR application_no = ? OR lead_reference_no = ? ORDER BY id DESC LIMIT 1',
                        [rawLeadId, rawLeadId, rawLeadId]
                    );
                }
                if ((!Array.isArray(leadRows) || leadRows.length === 0) && cleanNum > 0) {
                    [leadRows] = await db_1.default.query(
                        'SELECT user_id, id FROM leads WHERE user_id = ? OR id = ? ORDER BY (user_id = ?) DESC, id DESC LIMIT 1',
                        [cleanNum, cleanNum, cleanNum]
                    );
                }
                if (Array.isArray(leadRows) && leadRows.length > 0) {
                    userId = leadRows[0].user_id || leadRows[0].id;
                } else if (cleanNum > 0) {
                    const [rows] = await db_1.default.query('SELECT id FROM users WHERE id = ? LIMIT 1', [cleanNum]);
                    if (Array.isArray(rows) && rows.length > 0) {
                        userId = rows[0].id;
                    }
                }
            }
            if (!userId) {
                return cb(new Error('Invalid or unresolvable lead/user ID for document upload'));
            }
            req.resolvedUserId = userId;
            const rawDocType = String(req.body.docType || req.body.type || 'doc').trim();
            const uniqueFileName = (0, fileUtils_1.generateUnifiedFilename)(userId, rawDocType, file.originalname);
            cb(null, uniqueFileName);
        }
        catch (err) {
            cb(err);
        }
    },
});
const uploadDocumentMulter = (0, multer_1.default)({
    storage: documentStorage,
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit
});
const router = (0, express_1.Router)();
router.post('/register', authController_1.register);
router.post('/login', authController_1.login);
router.post('/verify-otp', authController_1.verifyOtp);
router.post('/resend-otp', authController_1.resendOtp);
router.get('/session', authMiddleware_1.optionalCreditManagerAuth, authController_1.getSession);
router.post('/logout', authMiddleware_1.optionalCreditManagerAuth, authController_1.logout);
router.post(['/heartbeat', '/public/heartbeat'], authMiddleware_1.optionalCreditManagerAuth, authController_1.heartbeat);
router.get('/admins', (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'admins'), authController_1.getAdmins);
router.get('/leads', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'leads'), leadsController_1.getCreditManagerLeads);
router.get('/public/leads', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'leads'), leadsController_1.getCreditManagerLeads);
router.get('/universal-search', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.universalSearchLeads);
router.get('/public/universal-search', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.universalSearchLeads);

// Multi-User Lead Assignment & Stage Handoff
router.post('/leads/claim-next', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.claimNextCreditLead);
router.post('/public/leads/claim-next', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.claimNextCreditLead);
router.post('/leads/reassign', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.reassignCreditLead);
router.post('/public/leads/reassign', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.reassignCreditLead);
router.post('/leads/reassign-bulk', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.bulkReassignCreditLeads);
router.post('/public/leads/reassign-bulk', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.bulkReassignCreditLeads);
router.get('/underwriters', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.listCreditUnderwriters);
router.get('/officers', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.listCreditUnderwriters);
router.get('/public/underwriters', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.listCreditUnderwriters);
router.get(['/credit-managers', '/public/credit-managers'], authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getCreditManagersList);
router.get(['/sanction-officers', '/public/sanction-officers'], authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getSanctionOfficersList);
router.get(['/branches', '/public/branches'], authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getBranchesList);
router.post(['/leads/:leadId/assign-credit-manager', '/public/leads/:leadId/assign-credit-manager', '/leads/assign', '/public/leads/assign'], authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.assignCreditManagerLead);
router.get('/leads/:leadId/assignment-history', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getCreditAssignmentHistory);
router.get('/public/leads/:leadId/assignment-history', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getCreditAssignmentHistory);

// Real-time Concurrency Lead Locks
router.post('/leads/:leadId/lock', authMiddleware_1.optionalCreditManagerAuth, lockController_1.acquireLock);
router.post('/leads/:leadId/unlock', authMiddleware_1.optionalCreditManagerAuth, lockController_1.releaseLock);
router.post('/leads/:leadId/lock-heartbeat', authMiddleware_1.optionalCreditManagerAuth, lockController_1.lockHeartbeat);
router.get('/leads/:leadId/locks', authMiddleware_1.optionalCreditManagerAuth, lockController_1.getActiveLocks);
router.get('/leads/locks', authMiddleware_1.optionalCreditManagerAuth, lockController_1.getActiveLocks);

// Customer Location Reverse Geocoding
router.get('/reverse-geocode', leadsController_1.getReverseGeocode);
router.get('/public/reverse-geocode', leadsController_1.getReverseGeocode);
router.get('/leads/:leadId/reverse-geocode', leadsController_1.getReverseGeocode);
router.get('/public/leads/:leadId/reverse-geocode', leadsController_1.getReverseGeocode);

// Reloan Location & Requester IP Capture
router.post('/leads/:leadId/sync-reloan-location', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.syncReloanLocation);
router.post('/public/leads/:leadId/sync-reloan-location', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.syncReloanLocation);
router.get('/leads/:leadId/sync-reloan-location', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.syncReloanLocation);
router.get('/public/leads/:leadId/sync-reloan-location', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.syncReloanLocation);

// Live Database Credit Bureau Endpoint
router.get('/leads/:leadId/credit-bureau', authMiddleware_1.optionalCreditManagerAuth, extractedLeads_1.getLeadCreditBureau);
router.get('/public/leads/:leadId/credit-bureau', extractedLeads_1.getLeadCreditBureau);
router.put('/leads/:leadId/status', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditManagerLeadStatus);
router.post('/leads/:leadId/status', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditManagerLeadStatus);
router.put('/public/leads/:leadId/status', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditManagerLeadStatus);
router.post('/public/leads/:leadId/status', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditManagerLeadStatus);
router.put('/leads/:leadId/cam-save', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.saveCreditManagerCam);
router.post('/leads/:leadId/cam-save', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.saveCreditManagerCam);
router.put('/public/leads/:leadId/cam-save', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.saveCreditManagerCam);
router.post('/public/leads/:leadId/cam-save', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.saveCreditManagerCam);
router.post(['/leads/:leadId/update-field', '/public/leads/:leadId/update-field'], authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditLeadField);
router.put(['/leads/:leadId/update-field', '/public/leads/:leadId/update-field'], authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditLeadField);
router.post('/sync-lead', syncController_1.syncLeadData);
// Customer Banking Multi-Bank Accounts Routes
router.get('/leads/:leadId/bank-accounts', authMiddleware_1.optionalCreditManagerAuth, enachController_1.getLeadBankAccounts);
router.get('/public/leads/:leadId/bank-accounts', authMiddleware_1.optionalCreditManagerAuth, enachController_1.getLeadBankAccounts);
router.post('/leads/:leadId/bank-accounts', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.addLeadBankAccount);
router.post('/public/leads/:leadId/bank-accounts', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.addLeadBankAccount);
router.delete('/leads/:leadId/bank-accounts/:accountId', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.deleteLeadBankAccount);
router.delete('/public/leads/:leadId/bank-accounts/:accountId', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.deleteLeadBankAccount);
router.post('/leads/:leadId/bank-accounts/:accountId/delete', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.deleteLeadBankAccount);
router.post('/public/leads/:leadId/bank-accounts/:accountId/delete', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.deleteLeadBankAccount);
// eNACH Mandate Routes (Razorpay & Hosted Portal)
router.get('/leads/:leadId/enach', authMiddleware_1.optionalCreditManagerAuth, enachController_1.getEnachDetails);
router.get('/public/leads/:leadId/enach', authMiddleware_1.optionalCreditManagerAuth, enachController_1.getEnachDetails);
router.post('/leads/:leadId/enach/create', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.createEnachMandate);
router.post('/public/leads/:leadId/enach/create', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.createEnachMandate);
router.post('/leads/:leadId/enach/simulate-auth', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.simulateEnachAuth);
router.post('/public/leads/:leadId/enach/simulate-auth', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.simulateEnachAuth);
router.post('/leads/:leadId/enach/resend', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.resendEnachNotification);
router.post('/public/leads/:leadId/enach/resend', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.resendEnachNotification);
router.post('/leads/:leadId/enach/sync', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.syncEnachStatus);
router.post('/public/leads/:leadId/enach/sync', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.syncEnachStatus);
router.post('/leads/:leadId/enach/reset', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.resetEnachMandate);
router.post('/public/leads/:leadId/enach/reset', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.resetEnachMandate);
router.post('/leads/:leadId/enach/cancel-subscription', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.cancelSpecificEnachSubscription);
router.post('/public/leads/:leadId/enach/cancel-subscription', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.cancelSpecificEnachSubscription);
router.post('/leads/:leadId/enach/activate', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.simulateEnachAuth);
router.post('/public/leads/:leadId/enach/activate', authMiddleware_1.requireCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.simulateEnachAuth);
router.get('/leads/:leadId/previous-loans', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getCustomerReloanHistory);
router.get('/public/leads/:leadId/previous-loans', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getCustomerReloanHistory);
router.get('/leads/:leadId/customer-contacts', authMiddleware_1.optionalCreditManagerAuth, enachController_1.getLeadCustomerContacts);
router.get('/public/leads/:leadId/customer-contacts', authMiddleware_1.optionalCreditManagerAuth, enachController_1.getLeadCustomerContacts);
// Customer-Facing Public eNACH Endpoints
router.get('/public/enach/auth-details/:subscriptionId', enachController_1.getPublicEnachAuthDetails);
router.post('/public/enach/authorize/:subscriptionId', enachController_1.publicAuthorizeEnachMandate);
router.get('/public/enach/cashfree-checkout/:subscriptionId', enachController_1.renderCashfreeCheckout);
router.get('/public/enach/cashfree-return', enachController_1.handleCashfreeReturn);
router.post('/leads/:leadId/enach/bank-accounts', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.addLeadBankAccount);
router.post('/public/leads/:leadId/enach/bank-accounts', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, enachController_1.addLeadBankAccount);
// Cashfree & Razorpay Webhook Endpoints
router.post('/cashfree/webhook', enachController_1.cashfreeWebhookHandler);
router.post('/public/cashfree/webhook', enachController_1.cashfreeWebhookHandler);
router.post('/razorpay/webhook', enachController_1.razorpayWebhookHandler);
router.post('/public/razorpay/webhook', enachController_1.razorpayWebhookHandler);
// Document Upload Routes
router.post('/leads/:leadId/documents/upload', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.uploadMulter.single('file'), documentController_1.uploadDocument);
router.post('/public/leads/:leadId/documents/upload', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.uploadMulter.single('file'), documentController_1.uploadDocument);
router.post('/customer-documents/upload', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.uploadMulter.single('file'), documentController_1.uploadDocument);
// Manual Video KYC Upload Routes for Credit Manager
router.post('/leads/:leadId/video-kyc/manual-upload', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.uploadMulter.single('file'), videoKycController_1.uploadManualVideoKyc);
router.post('/public/leads/:leadId/video-kyc/manual-upload', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.uploadMulter.single('file'), videoKycController_1.uploadManualVideoKyc);
// Document Verification & Password Routes (supports both PUT and POST, public and authenticated)
router.put('/leads/:userId/documents/:documentId/verify', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.verifyLeadDocument);
router.post('/leads/:userId/documents/:documentId/verify', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.verifyLeadDocument);
router.put('/public/leads/:userId/documents/:documentId/verify', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.verifyLeadDocument);
router.post('/public/leads/:userId/documents/:documentId/verify', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.verifyLeadDocument);
router.put('/leads/:userId/documents/:documentId/password', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.updateDocumentPassword);
router.post('/leads/:userId/documents/:documentId/password', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.updateDocumentPassword);
router.put('/public/leads/:userId/documents/:documentId/password', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.updateDocumentPassword);
router.post('/public/leads/:userId/documents/:documentId/password', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.updateDocumentPassword);
// Lead Details, Logs, Documents (Guarded with optionalCreditManagerAuth & staffLeadAccessGuard)
// Reference Contacts Management (Add / Delete / List)
router.get('/leads/:leadId/references', authMiddleware_1.optionalCreditManagerAuth, leadsController_1.getLeadReferences);
router.post('/leads/:leadId/references', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.addLeadReference);
router.delete('/leads/:leadId/references/:refId', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.deleteLeadReference);
router.delete('/leads/:leadId/references', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.deleteLeadReference);

router.get('/leads/:userId', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-detail'), idorMiddleware_1.staffLeadAccessGuard, extractedLeads_1.getLeadById);
router.get('/public/leads/:userId', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-detail'), idorMiddleware_1.staffLeadAccessGuard, extractedLeads_1.getLeadById);
router.get('/leads/:userId/logs', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-logs'), idorMiddleware_1.staffLeadAccessGuard, extractedLeads_1.getLeadLogs);
router.get('/public/leads/:userId/logs', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-logs'), idorMiddleware_1.staffLeadAccessGuard, extractedLeads_1.getLeadLogs);
router.get('/leads/:userId/documents', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-docs'), idorMiddleware_1.staffLeadAccessGuard, documentController_1.getDocumentsForLeadOrUser);
router.get('/public/leads/:userId/documents', authMiddleware_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-docs'), idorMiddleware_1.staffLeadAccessGuard, documentController_1.getDocumentsForLeadOrUser);
router.get('/logs', authMiddleware_1.requireCreditManagerAuth, extractedLeads_1.getAllLogs);
router.get('/public/logs', authMiddleware_1.requireCreditManagerAuth, extractedLeads_1.getAllLogs);
// Video KYC Endpoints
router.post('/video-kyc/send-link', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, videoKycController_1.sendVideoKycLink);
router.post('/public/video-kyc/send-link', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, videoKycController_1.sendVideoKycLink);
router.get('/video-kyc/token/:token', videoKycController_1.getVideoKycDetailsByToken);
router.get('/public/video-kyc/token/:token', videoKycController_1.getVideoKycDetailsByToken);
// Video KYC Upload is handled centrally in server/src/index.ts to properly parse tokens
router.get('/video-kyc/status/:leadId', authMiddleware_1.optionalCreditManagerAuth, videoKycController_1.getVideoKycStatusByLead);
router.get('/public/video-kyc/status/:leadId', authMiddleware_1.optionalCreditManagerAuth, videoKycController_1.getVideoKycStatusByLead);
router.post('/video-kyc/review', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, videoKycController_1.reviewVideoKyc);
router.post('/public/video-kyc/review', authMiddleware_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, videoKycController_1.reviewVideoKyc);
exports.default = router;
