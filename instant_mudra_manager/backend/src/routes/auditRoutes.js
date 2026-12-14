import express from 'express';
import auditController from '../controllers/auditController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);
router.get('/', auditController.getLogs);

export default router;
