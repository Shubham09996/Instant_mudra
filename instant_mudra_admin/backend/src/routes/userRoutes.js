import express from 'express';
import userController from '../controllers/userController.js';
import { enforceUserIdOwnership, staffLeadParamGuard } from '../middlewares/idorGuard.js';
import { customerOnboardingLimiter } from '../middlewares/rateLimiters.js';
import { authenticateToken, requireAdmin } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Apply rate limiting & authentication to all customer endpoints
router.use(customerOnboardingLimiter);
router.use(authenticateToken);

// Customer routes with IDOR ownership verification
router.get('/', requireAdmin, userController.getCustomers);
router.get('/:id/360', enforceUserIdOwnership, staffLeadParamGuard, userController.getCustomer360);
router.get('/:userId/360', enforceUserIdOwnership, staffLeadParamGuard, userController.getCustomer360);
router.get('/:id', enforceUserIdOwnership, staffLeadParamGuard, userController.getCustomer360);
router.post('/:id/applications', enforceUserIdOwnership, userController.createApplication);
router.post('/:userId/applications', enforceUserIdOwnership, userController.createApplication);
router.put('/:id/bank-account', requireAdmin, enforceUserIdOwnership, userController.updateBankAccount);
router.put('/:userId/bank-account', requireAdmin, enforceUserIdOwnership, userController.updateBankAccount);

// Complete Customer Deletion (Admin only)
router.post('/bulk-delete', requireAdmin, userController.bulkDeleteCustomers);
router.delete('/:id', requireAdmin, userController.deleteCustomer);
router.delete('/:userId/complete', requireAdmin, userController.deleteCustomer);

export default router;
