"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const authController_1 = require("./controllers/authController");
const authMiddleware_1 = require("./authMiddleware");
const leadsController_1 = require("./controllers/leadsController");
const telecallerSubController_1 = require("./controllers/telecallerSubController");
const multer = require("multer");
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 }
});
const router = (0, express_1.Router)();
// Middleware to handle validation errors
const validate = (req, res, next) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
    }
    next();
};
// Public auth routes
router.post('/auth/login', (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required'), (0, express_validator_1.body)('password').isString().notEmpty().withMessage('Password is required'), (0, express_validator_1.body)('secure_pin').optional({ checkFalsy: true }).isString(), (0, express_validator_1.body)('otp').optional({ checkFalsy: true }).isString(), validate, authController_1.login);
router.post('/auth/verify-otp', (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required'), (0, express_validator_1.body)('otp').isString().notEmpty().withMessage('OTP code is required'), validate, authController_1.verifyOtp);
router.post('/auth/resend-otp', (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required'), validate, authController_1.resendOtp);
router.post('/auth/register', (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required'), (0, express_validator_1.body)('password').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'), (0, express_validator_1.body)('secure_pin').isString().notEmpty().withMessage('Secure PIN is required'), (0, express_validator_1.body)('name').isString().notEmpty().withMessage('Name is required'), (0, express_validator_1.body)('phone').optional({ checkFalsy: true }).isString().withMessage('Valid phone number is optional'), validate, authController_1.register); // Used for initial setup
// Auth & Session routes
router.post('/auth/logout', authMiddleware_1.requireTelecallerAuth, authController_1.logout);
router.post('/auth/auto-logout', authController_1.autoLogout);
router.post('/activity/heartbeat', authMiddleware_1.requireTelecallerAuth, authController_1.heartbeat);
router.post('/activity/log', authMiddleware_1.requireTelecallerAuth, authController_1.recordActivity);
// Admin Reporting & Activity Ledger endpoints (shared DB - Protected)
router.get('/admin/live-telecallers', authMiddleware_1.requireTelecallerAuth, authController_1.getLiveTelecallers);
router.get('/admin/daily-sessions', authMiddleware_1.requireTelecallerAuth, authController_1.getDailySessions);
router.get('/admin/activity-logs', authMiddleware_1.requireTelecallerAuth, authController_1.getActivityLogs);
const dashboardController_1 = require("./controllers/dashboardController");
const UserModel_1 = require("../user/models/UserModel");
const idorMiddleware_1 = require("../middleware/idorMiddleware");
const { requireNotRejectedLead } = require("./rejectedLeadLock");
// Public CIBIL V6 async callback webhook (strictly validates client_ref_num & PAN against target lead)
router.post('/cibil/v6-callback', telecallerSubController_1.handleTransUnionV6Callback);
// Staff / Lead Routes Guard: Enforce access control on every route containing :userId or :id
const guardLeadAccessParam = async (req, res, next, rawParamVal) => {
    try {
        const ignoredKeywords = [
            'ip-geolocation',
            'reverse-geocode',
            'domain-age',
            'verify-work-email',
            'reference-prefill',
            'stats',
            'export',
            'all',
            'search',
            'list',
            'undefined',
            'null'
        ];
        if (ignoredKeywords.includes(String(rawParamVal).toLowerCase())) {
            return next();
        }
        // Skip /dsas/:id DSA partner admin routes (not customer leads)
        if (String(req.path || '').startsWith('/dsas/')) {
            return next();
        }
        // Ensure telecaller authentication has executed before validating lead access
        if (!req.telecaller && !req.user) {
            await new Promise((resolve) => {
                let done = false;
                const finish = () => { if (!done) {
                    done = true;
                    resolve(true);
                } };
                res.once('finish', finish);
                res.once('close', finish);
                Promise.resolve(authMiddleware_1.requireTelecallerAuth(req, res, finish)).catch(finish);
            });
            if (res.headersSent)
                return;
        }
        const staffUser = req.telecaller || req.user;
        if (!staffUser) {
            return res.status(401).json({
                status: 'error',
                code: 'UNAUTHORIZED_ACCESS',
                message: 'Authentication required to access lead records.'
            });
        }
        const hasAccess = await (0, idorMiddleware_1.canStaffAccessLead)(staffUser, rawParamVal);
        if (!hasAccess) {
            return res.status(403).json({
                status: 'error',
                code: 'FORBIDDEN_LEAD_ACCESS',
                message: 'Access Denied: This lead is assigned to another officer.'
            });
        }
        next();
    }
    catch (err) {
        console.error('[Telecaller param guard] Error:', err);
        next(err);
    }
};
router.param('userId', guardLeadAccessParam);
router.param('id', guardLeadAccessParam);
// Protected routes
router.get('/dashboard', authMiddleware_1.requireTelecallerAuth, dashboardController_1.getDashboardStats);
router.get('/leads', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeads);
router.get('/lead/:userId', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadByIdHandler);
router.get('/leads/:userId', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadByIdHandler);
router.get('/lead/:userId/documents', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadDocumentsHandler);
router.get('/leads/:userId/documents', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadDocumentsHandler);
router.get('/leads/:userId/logs', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadLogs);
router.get('/lead/:userId/logs', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadLogs);
router.post('/leads/:userId/logs', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.addLeadLog);
router.post('/lead/:userId/logs', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.addLeadLog);
router.put('/leads/:userId/status', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadStatus);
router.put('/lead/:userId/status', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadStatus);
router.put('/lead/:userId/loan-id', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadLoanId);
router.put('/lead/:userId/edit', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadDetailsHandler);
router.put('/leads/:userId/edit', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadDetailsHandler);
router.post('/lead/:userId/edit', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadDetailsHandler);
router.post('/leads/:userId/edit', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadDetailsHandler);
router.put('/lead/:userId', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadDetailsHandler);
router.put('/leads/:userId', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadDetailsHandler);
router.post('/lead/:userId/mark-viewed', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.markLeadViewedHandler);
router.post('/leads/:userId/mark-viewed', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.markLeadViewedHandler);
router.get('/lead/:userId/loans', authMiddleware_1.requireTelecallerAuth, leadsController_1.getLeadLoansHandler);
router.post('/lead/:userId/record-repayment', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.recordManualRepaymentHandler);
router.get('/notifications', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.getNotifications);
router.post('/notifications/read', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.markNotificationRead);
router.post('/notifications/read-all', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.markAllNotificationsRead);
// Telecaller dynamic subtab routes
router.get('/lead/:userId/telecaller-data', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.getTelecallerData);
router.put('/lead/:userId/details', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.updateTelecallerDetails);
router.post('/lead/:userId/follow-up', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.addFollowUp);
router.post('/lead/:userId/share-link', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.addShareLink);
router.post('/lead/:userId/share-link/:linkId/send', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.sendShareLinkWhatsApp);
router.put('/lead/:userId/share-link/:linkId/status', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.updateShareLinkStatus);
router.post('/lead/:userId/note', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.addNote);
router.post('/lead/:userId/salary-credit', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.addSalaryCredit);
router.put('/lead/:userId/salary-credit/:creditId', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.updateSalaryCredit);
router.delete('/lead/:userId/salary-credit/:creditId', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.deleteSalaryCredit);
router.post('/lead/:userId/upload-doc', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, upload.single('file'), telecallerSubController_1.uploadDocument);
router.post('/lead/:userId/check-cibil', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.checkCibilTelecaller);
router.post('/lead/:userId/manual-credit-report', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.uploadManualCreditReportTelecaller);
router.post('/lead/:userId/check-crif', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.checkCrifCibilTelecaller);
router.post('/lead/:userId/check-experian', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.checkExperianCibilTelecaller);
router.post('/lead/:userId/analyze-cibil', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.analyzeCibilTelecaller);
// Bureau Contact & Address Extraction routes
router.get('/lead/:userId/bureau-contacts', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.getBureauContactsHandler);
router.get('/lead/:userId/bureau-addresses', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.getBureauAddressesHandler);
router.post('/lead/:userId/extract-bureau', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.triggerBureauExtractionHandler);
// Reference Management (Telecaller Manual Addition) & Mobile Intelligence
router.post('/lead/:userId/mobile-intelligence', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.fetchMobileIntelligenceHandler);
router.get('/lead/:userId/mobile-intelligence', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.fetchMobileIntelligenceHandler);
router.post('/lead/:userId/reference/prefill', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.prefillReferenceLookup);
router.post('/lead/:userId/reference-prefill', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.prefillReferenceLookup);
router.post('/lead/:userId/reference', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.addLeadReference);
router.delete('/lead/:userId/reference/:referenceId', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.deleteLeadReference);
// Prefill CKYC Data
router.get('/lead/:id/ckyc-prefill', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.fetchCkycPrefillData);
// Download Loan Agreement, Sanction Letter, and TransUnion CIBIL PDFs (Protected)
router.get('/lead/:userId/agreement-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadAgreementPdf);
router.get('/lead/:userId/sanction-letter-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadSanctionLetterPdf);
router.get('/lead/:userId/transunion-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadTransUnionPdf);
router.get('/leads/:userId/transunion-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadTransUnionPdf);
router.get('/lead/:userId/crif-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadCrifPdf);
router.get('/leads/:userId/crif-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadCrifPdf);
router.get('/lead/:userId/experian-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadExperianPdf);
router.get('/leads/:userId/experian-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadExperianPdf);
router.get('/lead/:userId/cibil-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadTransUnionPdf);
router.get('/leads/:userId/cibil-pdf', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.downloadTransUnionPdf);
// Fetch UAN Direct
router.post('/lead/:userId/fetch-uan', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.fetchUanDirect);
router.post('/leads/:userId/fetch-uan', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.fetchUanDirect);
// AI Face Match Analysis (OpenAI Vision)
router.post('/lead/:userId/analyze-face-match', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.analyzeFaceMatchTelecaller);
// AI Combined Underwriting & KYC Analysis
router.post('/lead/:userId/analyze-combined-underwriting', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.analyzeCombinedUnderwritingTelecaller);
// Fraud, Rejection and Remarks routes
router.post('/lead/:id/update-fraud', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadFraudStatus);
router.post('/leads/:id/update-fraud', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadFraudStatus);
router.post('/lead/:id/rejection-remarks', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadRejectionRemarks);
router.post('/leads/:id/rejection-remarks', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.updateLeadRejectionRemarks);
router.get('/rejection-stats', authMiddleware_1.requireTelecallerAuth, leadsController_1.getRejectionReportStats);
router.post('/doc/:docId/verify', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, leadsController_1.verifyCustomerDocHandler);
// Telecaller management & reassignment routes
router.get('/list', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.getTelecallersList);
router.get('/telecallers-list', authMiddleware_1.requireTelecallerAuth, telecallerSubController_1.getTelecallersList);
router.put('/lead/:userId/assign', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.assignTelecaller);
router.put('/leads/:userId/assign', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.assignTelecaller);
router.post('/lead/:userId/assign', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.assignTelecaller);
router.post('/leads/:userId/assign', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.assignTelecaller);
// Referral Link routes
const referralController_1 = require("./controllers/referralController");
router.get('/referral-info', authMiddleware_1.requireTelecallerAuth, referralController_1.getTelecallerReferralInfo);
router.put('/referral-code', authMiddleware_1.requireTelecallerAuth, referralController_1.updateTelecallerReferralCode);
// Direct Gateway Geolocation & Reverse Geocoding (Protected)
router.post('/lead/reverse-geocode', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.reverseGeocodeLocation);
router.post('/leads/reverse-geocode', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.reverseGeocodeLocation);
router.get('/lead/reverse-geocode', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.reverseGeocodeLocation);
router.post('/lead/ip-geolocation', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupIpGeolocation);
router.post('/leads/ip-geolocation', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupIpGeolocation);
router.get('/lead/ip-geolocation', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupIpGeolocation);
// Domain Age & WHOIS Verification routes (Protected)
router.post('/domain-age', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupDomainAge);
router.post('/lead/domain-age', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupDomainAge);
router.get('/domain-age', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupDomainAge);
router.get('/lead/domain-age', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.lookupDomainAge);
// Work Email Verifier Plus routes (Protected)
router.post('/verify-corporate-email', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.verifyOfficeEmailHandler);
router.post('/lead/verify-work-email', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.verifyOfficeEmailHandler);
router.post('/leads/verify-work-email', authMiddleware_1.requireTelecallerAuth, requireNotRejectedLead, telecallerSubController_1.verifyOfficeEmailHandler);
// Admin DSA Partner Management routes
const dsaAdminController_1 = require("./controllers/dsaAdminController");
router.get('/dsas', authMiddleware_1.requireTelecallerAuth, dsaAdminController_1.listDsasAdmin);
router.get('/dsas/:id', authMiddleware_1.requireTelecallerAuth, dsaAdminController_1.getDsaDetailsAdmin);
router.patch('/dsas/:id/status', authMiddleware_1.requireTelecallerAuth, dsaAdminController_1.updateDsaStatusAdmin);
// Telecaller Break Management routes (Protected)
const breakController = require("./controllers/breakController");
router.get('/break/status', authMiddleware_1.requireTelecallerAuth, breakController.getBreakStatus);
router.post('/break/start', authMiddleware_1.requireTelecallerAuth, breakController.startBreak);
router.post('/break/end', authMiddleware_1.requireTelecallerAuth, breakController.endBreak);
router.get('/break/history', authMiddleware_1.requireTelecallerAuth, breakController.getBreakHistory);
exports.default = router;
