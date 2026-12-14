import express from 'express';
import branchController from '../controllers/branchController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Branch Manager personal branch info and live target % metrics
router.get('/my-branch', authenticateToken, branchController.getMyBranch);

// All branches distribution metrics
router.get('/', authenticateToken, branchController.getBranches);

// Branch Team Leaders
router.get('/tls', authenticateToken, branchController.getBranchTLs);
router.get('/:branchId/tls', authenticateToken, branchController.getBranchTLs);

export default router;

