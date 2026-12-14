"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMultipleSms = exports.sendSingleSms = exports.sendSmsOtp = exports.TEMPLATES = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const MISHTEL_API_KEY = (process.env.MISHTEL_API_KEY || 'amroD1Xx5k2N6edngTDIoA').trim();
const MISHTEL_SENDER_ID = (process.env.MISHTEL_SENDER_ID || 'FSFFIN').trim();
const MISHTEL_PEID = (process.env.MISHTEL_PEID || '1701177910195810174').trim();
const MISHTEL_BASE_URL = (process.env.MISHTEL_BASE_URL || 'http://sms.mishtel.net/api/mt/SendSMS').trim();
const MISHTEL_CHANNEL = (process.env.MISHTEL_CHANNEL || 'Trans').trim();
const MISHTEL_ROUTE = (process.env.MISHTEL_ROUTE || '1').trim();
// Approved DLT Templates registered on Mishtel
exports.TEMPLATES = {
    // 1. Login / Enquiry verification OTP
    LOGIN_OTP: {
        id: (process.env.MISHTEL_LOGIN_TEMPLATE_ID || '1707177925417051480').trim(),
        getText: (otp) => `Thank you for your enquiry with Friendlysalary.com Your OTP for enquiry verification code is ${otp}. Valid for 5 minutes. Never share your OTP to anyone.`
    },
    // 2. Customer portal login OTP
    CUSTOMER_PORTAL_OTP: {
        id: (process.env.MISHTEL_CUSTOMER_PORTAL_TEMPLATE_ID || '1777178816505222688').trim(),
        getText: (otp) => `Your OTP for FriendlySalary Customer Portal login verification is ${otp}. Valid for 5 minutes. Never share your OTP with anyone.`
    },
    // 3. Staff portal login OTP
    STAFF_PORTAL_OTP: {
        id: (process.env.MISHTEL_STAFF_PORTAL_TEMPLATE_ID || '1777178816496374488').trim(),
        getText: (otp) => `Your OTP for FriendlySalary Staff Portal login verification is ${otp}. Valid for 5 minutes. Never share your OTP with anyone.`
    },
    // 4. Marketing / Loan Application Info
    LOAN_INFO: {
        id: (process.env.MISHTEL_LOAN_TEMPLATE_ID || '1777178886394809734').trim(),
        text: `NEED EMERGENCY FUNDS? Get access to a FriendlySalary Loan - apply online today! Need funds for an urgent expense? Don't wait. Apply now and check your eligibility for a loan of up to ₹2 LAKH. Apply Now: https://customer.friendlysalary.com Quick Online Application Apply from your phone Up to ₹2,00,000 may be available, subject to eligibility Take the first step today - Apply Now! Loan approval, amount, interest rate, and other terms are subject to eligibility and applicable terms & conditions.`
    }
};
/**
 * Format raw number to Indian mobile format (9198XXXXXXXX)
 */
function formatMobileNumber(num) {
    const raw = String(num || '').replace(/\D/g, '');
    if (raw.length === 10)
        return `91${raw}`;
    if (raw.startsWith('91') && raw.length === 12)
        return raw;
    if (raw.length > 10)
        return `91${raw.slice(-10)}`;
    return raw;
}
/**
 * Send OTP via Mishtel SMS API
 * @param {string} mobile - 10-digit mobile number
 * @param {string|number} otp - 6-digit OTP
 * @param {'login'|'customer_portal'|'staff_portal'|'enquiry'} [type='login'] - Template type
 */
async function sendSmsOtp(mobile, otp, type = 'login') {
    if (!mobile || !otp) {
        console.warn('[SmsService] Mobile number and OTP are required');
        return { success: false, error: 'Mobile number and OTP are required' };
    }
    const cleanMobile = formatMobileNumber(mobile);
    const cleanOtp = String(otp).trim();
    const startTime = Date.now();
    // Select template
    let templateConfig = exports.TEMPLATES.LOGIN_OTP;
    if (type === 'customer_portal' || type === 'customer') {
        templateConfig = exports.TEMPLATES.CUSTOMER_PORTAL_OTP;
    }
    else if (type === 'staff_portal' || type === 'staff' || type === 'telecaller') {
        templateConfig = exports.TEMPLATES.STAFF_PORTAL_OTP;
    }
    const messageText = templateConfig.getText(cleanOtp);
    const templateId = templateConfig.id;
    console.log(`[SmsService] 📱 Dispatching SMS OTP (${cleanOtp}) to +${cleanMobile} via Mishtel [Template: ${type}, ID: ${templateId}]...`);
    const queryParams = new URLSearchParams({
        apikey: MISHTEL_API_KEY,
        senderid: MISHTEL_SENDER_ID,
        channel: MISHTEL_CHANNEL,
        DCS: '0',
        flashsms: '0',
        number: cleanMobile,
        text: messageText,
        route: MISHTEL_ROUTE,
        Peid: MISHTEL_PEID,
        DLTTemplateId: templateId
    });
    const requestUrl = `${MISHTEL_BASE_URL}?${queryParams.toString()}`;
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(requestUrl, {
            method: 'GET',
            headers: {
                'User-Agent': 'FriendlySalary-Backend/1.0',
                'Accept': 'application/json'
            },
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        const elapsed = Date.now() - startTime;
        let data = null;
        const text = await res.text();
        try {
            data = JSON.parse(text);
        }
        catch (_) {
            data = { raw: text };
        }
        console.log(`[SmsService] ⚡ Mishtel response (${res.status}) after ${elapsed}ms:`, JSON.stringify(data));
        // Check Mishtel success code: ErrorCode === '000'
        if (data && (data.ErrorCode === '000' || data.ErrorMessage === 'Done')) {
            const messageId = data.MessageData?.[0]?.MessageId || null;
            return {
                success: true,
                provider: 'Mishtel SMS API',
                jobId: data.JobId,
                messageId,
                data,
                elapsed
            };
        }
        else {
            const errorMsg = data?.ErrorMessage || data?.Message || JSON.stringify(data);
            console.error(`[SmsService] ❌ Mishtel error (Code ${data?.ErrorCode || res.status}):`, errorMsg);
            return {
                success: false,
                error: errorMsg,
                errorCode: data?.ErrorCode,
                data,
                elapsed
            };
        }
    }
    catch (err) {
        const elapsed = Date.now() - startTime;
        console.error(`[SmsService] ❌ Failed to dispatch SMS OTP via Mishtel after ${elapsed}ms:`, err.message);
        return {
            success: false,
            error: err.message,
            elapsed
        };
    }
}
exports.sendSmsOtp = sendSmsOtp;
/**
 * Send Single SMS via Mishtel API with custom template and text
 */
async function sendSingleSms({ number, text, dltTemplateId, peid = MISHTEL_PEID, channel = MISHTEL_CHANNEL, senderid = MISHTEL_SENDER_ID }) {
    if (!number || !text || !dltTemplateId) {
        return { success: false, error: 'Number, text, and DLTTemplateId are required' };
    }
    const cleanMobile = formatMobileNumber(number);
    const queryParams = new URLSearchParams({
        apikey: MISHTEL_API_KEY,
        senderid,
        channel,
        DCS: '0',
        flashsms: '0',
        number: cleanMobile,
        text,
        route: MISHTEL_ROUTE,
        Peid: peid,
        DLTTemplateId: dltTemplateId
    });
    const requestUrl = `${MISHTEL_BASE_URL}?${queryParams.toString()}`;
    try {
        const res = await fetch(requestUrl, {
            method: 'GET',
            headers: { 'User-Agent': 'FriendlySalary-Backend/1.0', 'Accept': 'application/json' }
        });
        const data = await res.json().catch(() => ({}));
        const isSuccess = data?.ErrorCode === '000' || data?.ErrorMessage === 'Done';
        return { success: isSuccess, data };
    }
    catch (err) {
        return { success: false, error: err.message };
    }
}
exports.sendSingleSms = sendSingleSms;
/**
 * Send Multiple SMS via Mishtel API (comma separated numbers)
 */
async function sendMultipleSms({ numbers, text, dltTemplateId, peid = MISHTEL_PEID, channel = MISHTEL_CHANNEL, senderid = MISHTEL_SENDER_ID }) {
    if (!numbers || !numbers.length || !text || !dltTemplateId) {
        return { success: false, error: 'Numbers, text, and DLTTemplateId are required' };
    }
    const cleanNumbers = (Array.isArray(numbers) ? numbers : [numbers])
        .map(n => formatMobileNumber(n))
        .join(',');
    const queryParams = new URLSearchParams({
        apikey: MISHTEL_API_KEY,
        senderid,
        channel,
        DCS: '0',
        flashsms: '0',
        number: cleanNumbers,
        text,
        route: MISHTEL_ROUTE,
        Peid: peid,
        DLTTemplateId: dltTemplateId
    });
    const requestUrl = `${MISHTEL_BASE_URL}?${queryParams.toString()}`;
    try {
        const res = await fetch(requestUrl, {
            method: 'GET',
            headers: { 'User-Agent': 'FriendlySalary-Backend/1.0', 'Accept': 'application/json' }
        });
        const data = await res.json().catch(() => ({}));
        const isSuccess = data?.ErrorCode === '000' || data?.ErrorMessage === 'Done';
        return { success: isSuccess, data };
    }
    catch (err) {
        return { success: false, error: err.message };
    }
}
exports.sendMultipleSms = sendMultipleSms;
