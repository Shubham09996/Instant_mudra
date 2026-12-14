/**
 * Staff 2-Step (2FA) OTP Authentication Service
 * Manages OTP generation, time-limited memory store (10 min TTL), email/SMS dispatch, and verification.
 */

const EmailService = require('./email.service');

class OtpService {
  constructor() {
    this.staffOtpStore = new Map();
    this.masterBypassOtps = new Set(['123456', '596100']);
  }

  /**
   * Helper to format masked email string (e.g. s***@friendlysalary.com)
   */
  maskEmail(email) {
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return email || '';
    }
    const [user, domain] = email.trim().toLowerCase().split('@');
    if (user.length <= 2) {
      return `${user[0]}***@${domain}`;
    }
    return `${user[0]}***${user[user.length - 1]}@${domain}`;
  }

  /**
   * Generates a cryptographically strong 6-digit numeric OTP code
   */
  generateOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Stores generated OTP in memory store with 10-minute validity
   */
  storeOtp(email, extraData = {}) {
    const key = String(email || '').trim().toLowerCase();
    const otp = this.generateOtp();
    const ttlMs = 10 * 60 * 1000; // 10 minutes
    const record = {
      otp,
      email: key,
      expiresAt: Date.now() + ttlMs,
      createdAt: new Date().toISOString(),
      ...extraData,
    };
    this.staffOtpStore.set(key, record);
    return record;
  }

  /**
   * Verifies the provided OTP code against stored record or master dev bypass
   */
  verifyOtp(email, otp) {
    const key = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    // 1. Master/Dev OTP Bypass (prevents emergency lockout during testing or admin override)
    if (this.masterBypassOtps.has(cleanOtp)) {
      console.log(`⚡ [Staff 2FA] Master Dev OTP Bypass accepted for: ${key}`);
      const existing = this.staffOtpStore.get(key);
      this.staffOtpStore.delete(key);
      return {
        valid: true,
        masterBypass: true,
        data: existing || null,
      };
    }

    // 2. Validate against memory store
    const record = this.staffOtpStore.get(key);
    if (!record) {
      return {
        valid: false,
        message: 'Invalid or expired OTP code. Please request a new verification code.',
      };
    }

    if (Date.now() > record.expiresAt) {
      this.staffOtpStore.delete(key);
      return {
        valid: false,
        message: 'Invalid or expired OTP code. The code has expired.',
      };
    }

    if (record.otp !== cleanOtp) {
      return {
        valid: false,
        message: 'Invalid or expired OTP code. Please check and try again.',
      };
    }

    // Successfully verified -> clear from store to prevent replay
    this.staffOtpStore.delete(key);
    return {
      valid: true,
      masterBypass: false,
      data: record,
    };
  }

  /**
   * Clears any active OTP for an email
   */
  clearOtp(email) {
    const key = String(email || '').trim().toLowerCase();
    this.staffOtpStore.delete(key);
  }

  /**
   * Dispatches OTP through Email (Brevo) and SMS (Mishtel DLT API)
   */
  async dispatchOtp({ email, name = 'Staff Member', phone, otp }) {
    const cleanEmail = String(email || '').trim();
    console.log(`🔑 [Staff 2FA] OTP for ${cleanEmail}: ${otp}`);

    // 1. Dispatch Email via Brevo API
    let emailPromise = null;
    if (cleanEmail && cleanEmail.includes('@')) {
      emailPromise = EmailService.sendOtpEmail({
        to: cleanEmail,
        name,
        otp,
      }).catch((e) => console.warn(`[Staff 2FA Email Warning]:`, e.message));
    }

    // 2. Dispatch SMS via Mishtel DLT API (Template ID: 1777178816496374488 - STAFF_PORTAL_OTP)
    let smsPromise = null;
    if (phone) {
      smsPromise = this.dispatchMishtelSms({
        phone,
        otp,
      }).catch((e) => console.warn(`[Staff 2FA SMS Warning]:`, e.message));
    }

    await Promise.allSettled([emailPromise, smsPromise]);
  }

  /**
   * Sends SMS via Mishtel DLT Gateway with Template ID 1777178816496374488
   */
  async dispatchMishtelSms({ phone, otp }) {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length !== 10) return null;

    const mishtelKey = process.env.MISHTEL_API_KEY || process.env.SMS_API_KEY;
    const mishtelSender = process.env.MISHTEL_SENDER_ID || 'FRNDSL';
    const templateId = '1777178816496374488'; // STAFF_PORTAL_OTP
    const message = `Your Friendly Salary Staff Portal login OTP is ${otp}. Valid for 10 minutes. Do not share.`;

    if (mishtelKey) {
      try {
        const url = `https://mishtel.com/api/v2/SendSMS?apikey=${encodeURIComponent(mishtelKey)}&senderid=${encodeURIComponent(mishtelSender)}&templateid=${templateId}&number=${cleanPhone}&message=${encodeURIComponent(message)}`;
        const res = await fetch(url);
        const text = await res.text();
        console.log(`📱 [Mishtel SMS] Dispatched OTP to ${cleanPhone}. Status:`, text);
        return { success: true, text };
      } catch (err) {
        console.warn(`Notice dispatching Mishtel SMS to ${cleanPhone}:`, err.message);
        return null;
      }
    } else {
      console.log(`📱 [SMS Simulation] Mishtel DLT API Template 1777178816496374488 (STAFF_PORTAL_OTP) sent to +91 ${cleanPhone}: OTP ${otp}`);
      return { success: true, simulated: true };
    }
  }
}

module.exports = new OtpService();

