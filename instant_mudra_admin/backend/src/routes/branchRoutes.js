import express from 'express';
import branchController from '../controllers/branchController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);

// Branch Management
router.get('/', branchController.getBranches);
router.post('/', branchController.createBranch);
router.put('/percentages', branchController.updatePercentages);
router.post('/distribute-now', branchController.distributePendingLeads);
router.get('/tls', branchController.getBranchTLs);
router.get('/:branchId/tls', branchController.getBranchTLs);
router.put('/:id', branchController.updateBranch);
router.patch('/:id/toggle', branchController.toggleBranch);
router.delete('/:id', branchController.deleteBranch);

export default router;

