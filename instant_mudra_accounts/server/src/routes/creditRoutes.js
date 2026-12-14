const express = require('express');
const router = express.Router();
const creditController = require('../controllers/creditController');
const { verifyAuthToken } = require('../middleware/auth');

// All Credit routes require authentication
router.use(verifyAuthToken);

// List leads (role-isolated: underwriter sees own, head sees all/unassigned)
router.get('/leads', creditController.getCreditLeads);

// Underwriters / managers list with online presence and active count
router.get('/officers', creditController.getCreditOfficers);

// Single lead details (strict 403 ownership enforcement)
router.get('/leads/:id', creditController.getCreditLeadById);

// Atomic queue claim
router.post('/claim-next', creditController.claimNextLead);

// Action submission (APPROVED handoff to Disbursal, REJECTED to Rejected, SENT_BACK to FCU/Telecaller, HOLD)
router.post('/action', creditController.submitAction);

// Head / Admin single & bulk reassignment
router.post('/reassign', creditController.reassignLead);
router.post('/reassign-bulk', creditController.bulkReassignLeads);

module.exports = router;
