import { Router } from "express";
import { OtpController } from "../controllers/otpController.js";

const router = Router();

// Email OTP Endpoints
router.post("/send-email-otp", OtpController.sendEmailOtp);
router.post("/verify-email-otp", OtpController.verifyEmailOtp);

export default router;
