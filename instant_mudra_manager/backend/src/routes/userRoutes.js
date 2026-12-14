import express from 'express';
import userController from '../controllers/userController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { enforceUserIdOwnership, handleUserIdParam } from '../middlewares/idorMiddleware.js';

const router = express.Router();

// Enforce access on every route containing :userId or :id
router.param('userId', handleUserIdParam);
router.param('id', handleUserIdParam);

router.get('/', authenticateToken, userController.getCustomers);
router.get('/:id/360', authenticateToken, enforceUserIdOwnership, userController.getCustomer360);
router.get('/:id', authenticateToken, enforceUserIdOwnership, userController.getCustomer360);
router.post('/:id/applications', authenticateToken, enforceUserIdOwnership, userController.createApplication);
router.delete('/:id', authenticateToken, userController.deleteCustomer);
router.delete('/:userId', authenticateToken, userController.deleteCustomer);

export default router;
