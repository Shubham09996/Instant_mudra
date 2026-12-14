import { Router } from "express";
import { AuthController } from "../controllers/authController.js";
import { authenticateToken } from "../middleware/authMiddleware.js";

const router = Router();

// Public auth endpoints
router.post("/register", AuthController.register);
router.post("/login", AuthController.login);
router.post("/verify-otp", AuthController.verifyOtp);
router.post("/resend-otp", AuthController.resendOtp);
router.post("/logout", AuthController.logout);
router.get("/users", AuthController.listUsers);

// Protected auth endpoint
router.get("/me", authenticateToken, AuthController.getMe);

export default router;
