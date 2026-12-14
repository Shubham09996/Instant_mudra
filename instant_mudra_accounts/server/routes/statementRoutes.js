const express = require('express');
const router = express.Router();
const statementController = require('../controllers/statementController');

router.get('/', statementController.getStatements);
router.get('/repayment-proof-file', statementController.serveRepaymentProofFile);
router.get('/:id/repayment-proofs', statementController.getRepaymentProofs);
router.get('/:id/download', statementController.downloadStatement);
router.post('/:id/close', statementController.closeLoanAccount);
router.post('/:id/proof', statementController.uploadPaymentProof);

module.exports = router;

