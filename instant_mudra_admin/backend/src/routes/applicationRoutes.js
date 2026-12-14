import express from 'express';
import applicationController from '../controllers/applicationController.js';
import authController from '../controllers/authController.js';
import staffController from '../controllers/staffController.js';
import { authenticateToken, requireAdmin } from '../middlewares/authMiddleware.js';
import { telecallerLeadLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(telecallerLeadLimiter);
router.get('/', authenticateToken, requireAdmin, applicationController.getApplications);
router.get('/:id', authenticateToken, requireAdmin, applicationController.getApplicationById);

// In-App Document Verification (Email OTP) & Acceptance
router.post('/:id/send-doc-otp', authController.sendDocOtp);
router.post('/:id/verify-doc-otp', authController.verifyDocOtp);
router.post('/:id/accept-doc', authController.acceptDoc);
router.post('/:id/send-sanction', authenticateToken, requireAdmin, staffController.sendSanctionDirect);

export default router;

