import express from 'express';
import loanController from '../controllers/loanController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Enforce Zero-Trust Authentication Gate for all loan routes
router.use(authenticateToken);

// Specific routes first before /:id
router.get('/rejected', loanController.getRejectedLoans);
router.get('/rejected/:id', loanController.getRejectedLoanById);
router.patch('/rejected/:id', loanController.updateRejectedLoan);
router.post('/rejected/:id/restore', loanController.restoreRejectedLoan);
router.post('/rejected/:id/reopen', loanController.restoreRejectedLoan);

router.get('/closed', loanController.getClosedLoans);
router.post('/:id/close', loanController.closeLoan);

router.get('/reloans', loanController.getReloans);
router.get('/repeat', loanController.getReloans);
router.get('/reloan-customers', loanController.getReloans);

router.get('/', loanController.getLoans);
router.patch('/:id/audit', loanController.updateLoanAudit);

export default router;
