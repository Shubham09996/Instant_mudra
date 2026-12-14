const express = require('express');
const router = express.Router();
const leadController = require('../controllers/lead.controller');
const { universalSearch } = require('../controllers/universalSearch.controller');
const { authenticateToken } = require('../middlewares/auth.middleware');
const { enforceUserIdOwnership } = require('../middlewares/idor.middleware');
const { telecallerLeadLimiter } = require('../middlewares/rateLimiters');

// GET /api/leads - All leads filtered by DSA partner (Requires auth & rate limit)
router.get('/', authenticateToken, telecallerLeadLimiter, leadController.getLeads);

// GET /api/leads/universal-search?q=... - Cross-department universal search (must stay above /:userId)
router.get('/universal-search', authenticateToken, universalSearch);

// GET /api/leads/partner-stats - Dashboard KPI metrics for DSA partner
router.get('/partner-stats', authenticateToken, leadController.getPartnerStats);

// GET /api/leads/referral-stats - Referral counters for Exclusive Referral Modal
router.get('/referral-stats', authenticateToken, leadController.getReferralStats);

// POST /api/leads/referral-submit - Customer / Simulation referral submission
router.post('/referral-submit', leadController.submitReferralLead);

// GET /api/leads/:userId - Single lead details guarded by IDOR ownership check
router.get('/:userId', authenticateToken, enforceUserIdOwnership, leadController.getLeadById);

module.exports = router;
