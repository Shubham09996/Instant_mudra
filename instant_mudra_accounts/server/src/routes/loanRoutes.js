const express = require('express');
const router = express.Router();
const loanController = require('../controllers/loanController');
const statementController = require('../controllers/statementController');

router.get('/overview', loanController.getLoanOverview);
router.get('/repayment-proof-file', statementController.serveRepaymentProofFile);
router.get('/:id/repayment-proofs', statementController.getRepaymentProofs);
router.put('/:id', loanController.updateLoan);
router.post('/:id/close', statementController.closeLoanAccount);

module.exports = router;

