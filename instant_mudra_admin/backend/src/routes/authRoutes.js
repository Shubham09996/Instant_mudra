import express from 'express';
import authController from '../controllers/authController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { authLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

// Admin Registration (Postman / Backend Only - Not in UI)
router.post('/register', authLimiter, authController.register);

// Admin Login
router.post('/login', authLimiter, authController.login);

// MIS Portal Login (Dedicated to MIS role)
router.post('/mis-login', authLimiter, authController.misLogin);

// 2FA OTP Resend
router.post('/resend-otp', authLimiter, authController.resendOtp);

// Borrower Mobile & Email OTP Auth (For FriendlySalary Mobile App)
router.post('/send-otp', authLimiter, authController.sendOtp);
router.post('/verify-otp', authLimiter, authController.verifyOtp);

// Borrower In-App Document Verification (Email OTP) & Digital Acceptance
router.post('/send-doc-otp', authLimiter, authController.sendDocOtp);
router.post('/verify-doc-otp', authLimiter, authController.verifyDocOtp);
router.post('/accept-doc', authController.acceptDoc);

// Borrower Contacts Sync (Strictly isolated per user_id)
router.post('/save-contacts', authController.saveUserContacts);
router.get('/contacts/:userId', authController.getUserContacts);

// Logout (Clear secure cookie)
router.post('/logout', authController.logout);
router.get('/logout', authController.logout);

// Verify Session / Get Admin Profile
router.get('/me', authenticateToken, authController.getMe);

// Change Password
router.post('/change-password', authenticateToken, authController.changePassword);

// Update Profile
router.put('/profile', authenticateToken, authController.updateProfile);

export default router;
