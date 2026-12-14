const express = require('express');
const router = express.Router();
const fcuController = require('../controllers/fcuController');
const { verifyAuthToken } = require('../middleware/auth');

// All FCU routes require authentication
router.use(verifyAuthToken);

// List leads (role-isolated: officer sees own, manager sees all/unassigned)
router.get('/leads', fcuController.getFcuLeads);

// Officers list with online presence and active count
router.get('/officers', fcuController.getFcuOfficers);

// Single lead details (strict 403 ownership enforcement)
router.get('/leads/:id', fcuController.getFcuLeadById);

// Atomic queue claim
router.post('/claim-next', fcuController.claimNextLead);

// Action submission (VERIFIED handoff to Credit, FAILED to Rejected, QUERY_RAISED)
router.post('/action', fcuController.submitAction);

// Manager single & bulk reassignment
router.post('/reassign', fcuController.reassignLead);
router.post('/reassign-bulk', fcuController.bulkReassignLeads);

module.exports = router;
