import express from 'express';
import applicationController from '../controllers/applicationController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);
router.get('/', applicationController.getApplications);

export default router;
