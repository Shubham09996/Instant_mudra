import express from 'express';
import loanController from '../controllers/loanController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { telecallerLeadLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(telecallerLeadLimiter);
router.use(authenticateToken);

router.get('/', loanController.getRejectedLoans);
router.get('/:id', loanController.getRejectedLoanById);
router.patch('/:id', loanController.updateRejectedLoan);
router.post('/:id/restore', loanController.restoreRejectedLoan);
router.post('/:id/reopen', loanController.restoreRejectedLoan);

export default router;

