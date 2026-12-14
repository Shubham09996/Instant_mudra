"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enrichmentController_1 = require("../controllers/enrichmentController");
const authMiddleware_1 = require("../middleware/authMiddleware");

const router = (0, express_1.Router)();

// Apply auth middleware to all enrichment routes
router.use(authMiddleware_1.authMiddleware);

// 1. Identity & Bureau Verification
router.post('/pan', enrichmentController_1.verifyPan);
router.post('/aadhaar', enrichmentController_1.verifyAadhaar);
router.post('/cibil', enrichmentController_1.verifyCibil);
router.post('/experian', enrichmentController_1.verifyExperian);
router.post('/crif', enrichmentController_1.verifyCrif);

// 2. Bank & IFSC Verification
router.post('/bank-account', enrichmentController_1.verifyBankAccount);
router.post('/bank-details', enrichmentController_1.verifyBankAccount);
router.post('/ifsc', enrichmentController_1.lookupIfsc);
router.get('/ifsc/:ifsc', enrichmentController_1.lookupIfsc);

// 3. Employment & EPFO UAN Discovery
router.post('/uan', enrichmentController_1.verifyUan);
router.post('/uan-mobile', enrichmentController_1.discoverUanByMobile);
router.post('/uan-direct', enrichmentController_1.lookupUanDirect);

// 4. Reference & Credit Profile Prefill
router.post('/reference-prefill', enrichmentController_1.fetchReferencePrefill);

// 5. Fraud Prevention, Geolocation & Corporate Email Verification
router.post('/domain-age', enrichmentController_1.verifyDomainAge);
router.post('/ip-check', enrichmentController_1.checkIpFraud);
router.post('/reverse-geocode', enrichmentController_1.reverseGeocode);
router.get('/reverse-geocode', enrichmentController_1.reverseGeocode);

exports.default = router;
