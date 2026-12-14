"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OtpModel = void 0;
// In-memory OTP storage to avoid modifying DB schema
const inMemoryOtpStore = new Map();
class OtpModel {
    static async saveOtp(mobileNumber, otp, expiresAt) {
        const cleanMobile = String(mobileNumber).replace(/\D/g, '').slice(-10);
        inMemoryOtpStore.set(cleanMobile, {
            otp: String(otp),
            expires_at: expiresAt || new Date(Date.now() + 10 * 60000)
        });
    }
    static async getOtp(mobileNumber) {
        const cleanMobile = String(mobileNumber).replace(/\D/g, '').slice(-10);
        const record = inMemoryOtpStore.get(cleanMobile);
        if (!record)
            return null;
        return record;
    }
    static async deleteOtp(mobileNumber) {
        const cleanMobile = String(mobileNumber).replace(/\D/g, '').slice(-10);
        inMemoryOtpStore.delete(cleanMobile);
    }
}
exports.OtpModel = OtpModel;
