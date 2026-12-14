import { EmailService } from "../services/emailService.js";

export const OtpController = {
  // POST /api/otp/send-email-otp
  async sendEmailOtp(req, res) {
    try {
      const { email, name, purpose, expiryMinutes } = req.body;

      if (!email || !String(email).includes("@")) {
        return res.status(400).json({
          success: false,
          message: "A valid email address is required",
        });
      }

      const result = await EmailService.createAndSendOtp({
        email,
        name: name || "Customer",
        purpose: purpose || "Verification",
        expiryMinutes: expiryMinutes ? Number(expiryMinutes) : 10,
      });

      return res.status(200).json({
        success: true,
        message: result.message || "OTP sent successfully to email",
        email: result.email,
        expiresAt: result.expiresAt,
      });
    } catch (err) {
      console.error("Send Email OTP Error:", err);
      return res.status(500).json({
        success: false,
        message: err.message || "Failed to dispatch email OTP",
      });
    }
  },

  // POST /api/otp/verify-email-otp
  async verifyEmailOtp(req, res) {
    try {
      const { email, otp, purpose } = req.body;

      if (!email || !otp) {
        return res.status(400).json({
          success: false,
          message: "Both email and OTP code are required",
        });
      }

      const result = await EmailService.verifyOtp({
        email,
        otp,
        purpose,
      });

      if (!result.success) {
        return res.status(400).json({
          success: false,
          message: result.message || "Invalid or expired OTP",
        });
      }

      return res.status(200).json({
        success: true,
        message: result.message || "OTP verified successfully",
      });
    } catch (err) {
      console.error("Verify Email OTP Error:", err);
      return res.status(500).json({
        success: false,
        message: err.message || "Failed to verify email OTP",
      });
    }
  },
};
