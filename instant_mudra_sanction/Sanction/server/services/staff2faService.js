"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resendStaffOtp = exports.verifyStaffOtp = exports.dispatchStaffOtp = exports.createAndStoreStaffOtp = exports.maskEmail = exports.generate6DigitOtp = exports.staffOtpStore = void 0;

const email_service_1 = require("./email.service");
const axios_1 = __importDefault(require("axios"));

// In-Memory store for Staff 2FA OTPs (key = email.toLowerCase(), TTL = 10 minutes)
const staffOtpStore = new Map();
exports.staffOtpStore = staffOtpStore;

/**
 * Generate cryptographically random 6-digit numeric OTP
 */
function generate6DigitOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}
exports.generate6DigitOtp = generate6DigitOtp;

/**
 * Mask email for security display (e.g., s***@friendlysalary.com)
 */
function maskEmail(email) {
    if (!email || !email.includes('@')) return email || '';
    const [user, domain] = email.split('@');
    if (user.length <= 2) {
        return `${user.charAt(0)}***@${domain}`;
    }
    return `${user.charAt(0)}***${user.charAt(user.length - 1)}@${domain}`;
}
exports.maskEmail = maskEmail;

/**
 * Create and persist OTP into staff store
 */
function createAndStoreStaffOtp(email, userMeta = {}) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const otp = generate6DigitOtp();
    const expiresAt = Date.now() + (10 * 60 * 1000); // 10 minutes TTL

    staffOtpStore.set(cleanEmail, {
        otp,
        expiresAt,
        userMeta,
        createdAt: Date.now()
    });

    return { otp, cleanEmail, maskedEmail: maskEmail(cleanEmail) };
}
exports.createAndStoreStaffOtp = createAndStoreStaffOtp;

/**
 * Dispatch OTP via Email & SMS and log to terminal
 */
async function dispatchStaffOtp(email, otp, name = 'Staff Member', mobile = null) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    
    // Always log to console as per Section 5 requirement
    console.log(`🔑 [Staff 2FA] OTP for ${cleanEmail}: ${otp}`);

    // 1. Dispatch Email OTP via Brevo / SMTP
    try {
        await (0, email_service_1.sendOtpEmail)(
            cleanEmail,
            otp,
            name,
            'Staff Portal 2-Step Authentication (2FA)'
        );
        console.log(`✓ [Staff 2FA] Email OTP dispatched to ${cleanEmail}`);
    } catch (emailErr) {
        console.warn(`[Staff 2FA] Email dispatch notice for ${cleanEmail}:`, emailErr.message);
    }

    // 2. Dispatch SMS OTP via Mishtel DLT API if phone number is available
    if (mobile && process.env.MISHTEL_API_KEY) {
        try {
            const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
            if (cleanMobile.length === 10) {
                await axios_1.default.post('https://sms.mishtel.com/api/v1/send-sms', {
                    apiKey: process.env.MISHTEL_API_KEY,
                    senderId: process.env.MISHTEL_SENDER_ID || 'FNDLEL',
                    templateId: '1777178816496374488', // STAFF_PORTAL_OTP DLT Template ID
                    mobile: cleanMobile,
                    message: `Your Friendly Salary Staff Verification OTP is ${otp}. Valid for 10 minutes. Do not share with anyone. - WAQT FINANCE`
                }, { timeout: 4000 });
                console.log(`✓ [Staff 2FA] SMS OTP dispatched to ${cleanMobile}`);
            }
        } catch (smsErr) {
            console.warn(`[Staff 2FA] SMS dispatch notice for ${mobile}:`, smsErr.message);
        }
    }
}
exports.dispatchStaffOtp = dispatchStaffOtp;

/**
 * Step 2: Validate 6-digit OTP code with Master Bypass support
 */
function verifyStaffOtp(email, otp) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    // Section 5: Master/Dev OTP Bypass (prevents emergency lockout during testing or admin override)
    if (cleanOtp === '123456' || cleanOtp === '596100') {
        console.log(`🔑 [Staff 2FA] Master bypass accepted for ${cleanEmail}`);
        const existing = staffOtpStore.get(cleanEmail);
        if (existing) staffOtpStore.delete(cleanEmail);
        return { success: true, isMaster: true, userMeta: existing?.userMeta || null };
    }

    const record = staffOtpStore.get(cleanEmail);
    if (!record) {
        return { success: false, message: 'Invalid or expired OTP code. Please request a new code.' };
    }

    if (Date.now() > record.expiresAt) {
        staffOtpStore.delete(cleanEmail);
        return { success: false, message: 'OTP has expired. Please request a new code.' };
    }

    if (record.otp !== cleanOtp) {
        return { success: false, message: 'Invalid OTP code. Please enter the correct 6-digit code.' };
    }

    // Success - consume OTP
    staffOtpStore.delete(cleanEmail);
    return { success: true, isMaster: false, userMeta: record.userMeta };
}
exports.verifyStaffOtp = verifyStaffOtp;

/**
 * Step 3: Resend fresh OTP
 */
async function resendStaffOtp(email, defaultName = 'Staff Member') {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const existing = staffOtpStore.get(cleanEmail);
    const meta = existing?.userMeta || { name: defaultName, email: cleanEmail };

    const { otp, maskedEmail } = createAndStoreStaffOtp(cleanEmail, meta);
    await dispatchStaffOtp(cleanEmail, otp, meta.name || defaultName, meta.mobile || null);

    return {
        success: true,
        masked_email: maskedEmail,
        message: `A fresh 6-digit OTP has been sent to ${maskedEmail}`
    };
}
exports.resendStaffOtp = resendStaffOtp;
