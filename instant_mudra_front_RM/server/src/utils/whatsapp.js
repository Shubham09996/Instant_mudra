"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWhatsAppLoanRepaymentConfirmation = exports.sendWhatsAppDocumentRequest = exports.sendWhatsAppApplicationRejection = exports.sendWhatsAppApplicationCompletion = exports.sendWhatsAppOTP = void 0;
const emailService_1 = require("./emailService");
const smsService_1 = require("./smsService");
const db_1 = __importDefault(require("../config/db"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();

const WA_AUTHKEY = (process.env.WA_AUTHKEY || '183e26064c10ae40').trim();
const WA_TEMPLATE_ID = (process.env.WA_TEMPLATE_ID || '54698').trim();
const WA_COUNTRY_CODE = (process.env.WA_COUNTRY_CODE || '91').trim();
const WA_BASE_URL = (process.env.WA_BASE_URL || 'https://console.messageinbox.io/restapi/request.php').trim();

/**
 * Helper to find user email from mobile, application ID or user ID
 */
async function findUserEmail(mobileOrId) {
    try {
        if (!mobileOrId) return null;
        const str = String(mobileOrId).trim();
        if (str.includes('@')) return str;

        const cleanMobile = str.replace(/\D/g, '').slice(-10);
        if (cleanMobile) {
            const [rows] = await db_1.default.query(
                'SELECT email, personal_email FROM users WHERE mobile_number LIKE ? OR phone LIKE ? ORDER BY id DESC LIMIT 1',
                [`%${cleanMobile}`, `%${cleanMobile}`]
            );
            if (rows && rows.length > 0) {
                return rows[0].email || rows[0].personal_email || null;
            }
        }
    } catch (_) {}
    return null;
}

/**
 * Dispatch OTP via MessageInbox WhatsApp API
 * Approved Template wid: 54698 (Authentication - otp)
 * Text: "{{1}} is your verification code.For your security, do not share this code. This code expires in 5 minutes."
 */
const sendWhatsAppOTP = async (mobile, otp, name) => {
    if (!mobile || !otp) {
        console.warn('[WhatsAppService] Mobile number and OTP are required');
        return { success: false, error: 'Mobile number and OTP are required' };
    }

    const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
    const cleanOtp = String(otp).trim();

    if (cleanMobile.length !== 10) {
        console.warn('[WhatsAppService] Invalid 10-digit mobile number:', mobile);
        return { success: false, error: 'Invalid 10-digit mobile number' };
    }

    console.log(`[WhatsAppService] 💬 Dispatching WhatsApp OTP (${cleanOtp}) to +${WA_COUNTRY_CODE} ${cleanMobile} via MessageInbox [wid: ${WA_TEMPLATE_ID}]...`);

    const queryParams = new URLSearchParams({
        authkey: WA_AUTHKEY,
        mobile: cleanMobile,
        country_code: WA_COUNTRY_CODE,
        wid: WA_TEMPLATE_ID,
        '1': cleanOtp,
        '2': cleanOtp
    });

    const requestUrl = `${WA_BASE_URL}?${queryParams.toString()}`;

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        const res = await fetch(requestUrl, {
            method: 'GET',
            headers: {
                'User-Agent': 'FriendlySalary-WhatsApp/1.0',
                'Accept': 'application/json'
            },
            signal: controller.signal
        });
        clearTimeout(timeoutId);

        const responseText = await res.text();
        console.log(`[WhatsAppService] API Response (${res.status}):`, responseText);

        let data = {};
        try {
            data = JSON.parse(responseText);
        } catch (_) {}

        const isSuccess = res.ok && (
            data.Message === 'Submitted Successfully' ||
            data.LogID ||
            responseText.includes('Submitted Successfully')
        );

        if (isSuccess) {
            return { success: true, logId: data.LogID || null };
        }

        return { success: false, error: data.Message || responseText };
    } catch (err) {
        console.error('[WhatsAppService] Error sending WhatsApp OTP:', err.message);
        return { success: false, error: err.message };
    }
};
exports.sendWhatsAppOTP = sendWhatsAppOTP;

/**
 * Replaced WhatsApp Application Completion with Email Notification
 */
const sendWhatsAppApplicationCompletion = async (mobile, applicationId, customerName, loanAmount, applicationDate) => {
    console.log(`[Notification] Dispatching Application Completion via Email for #${applicationId}`);
    const email = await findUserEmail(mobile || applicationId);
    if (email) {
        return (0, emailService_1.sendApplicationCompletionEmail)(email, applicationId, customerName, loanAmount, applicationDate);
    }
    return true;
};
exports.sendWhatsAppApplicationCompletion = sendWhatsAppApplicationCompletion;

/**
 * Replaced WhatsApp Application Rejection with Email Notification
 */
const sendWhatsAppApplicationRejection = async (mobile, applicationId, customerName, loanAmount, applicationDate) => {
    console.log(`[Notification] Dispatching Application Rejection via Email for #${applicationId}`);
    const email = await findUserEmail(mobile || applicationId);
    if (email) {
        return (0, emailService_1.sendApplicationRejectionEmail)(email, applicationId, customerName, loanAmount, applicationDate);
    }
    return true;
};
exports.sendWhatsAppApplicationRejection = sendWhatsAppApplicationRejection;

/**
 * Replaced WhatsApp Document Request with Email Notification
 */
const sendWhatsAppDocumentRequest = async (mobile, applicationId, customerName, link) => {
    console.log(`[Notification] Dispatching Document Request Link via Email for #${applicationId}`);
    const email = await findUserEmail(mobile || applicationId);
    const { normalizeCustomerUploadLink } = require('./shareLinkUrl');
    const cleanLink = normalizeCustomerUploadLink(link);
    if (email) {
        return (0, emailService_1.sendDocumentRequestEmail)(email, applicationId, customerName, cleanLink);
    }
    return true;
};
exports.sendWhatsAppDocumentRequest = sendWhatsAppDocumentRequest;

/**
 * Replaced WhatsApp Loan Repayment Confirmation with Email Notification
 */
const sendWhatsAppLoanRepaymentConfirmation = async (mobile, applicationId, customerName, amount) => {
    console.log(`[Notification] Dispatching Repayment Confirmation via Email for #${applicationId}`);
    const email = await findUserEmail(mobile || applicationId);
    if (email) {
        return (0, emailService_1.sendLoanRepaymentConfirmationEmail)(email, applicationId, customerName, amount);
    }
    return true;
};
exports.sendWhatsAppLoanRepaymentConfirmation = sendWhatsAppLoanRepaymentConfirmation;
