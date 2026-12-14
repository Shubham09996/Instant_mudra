"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyStatusOtp = exports.sendStatusOtp = exports.getApplicantNextRoute = exports.verifyOtp = exports.sendOtp = void 0;
const CustomerModel_1 = require("../models/CustomerModel");
const ApplicationModel_1 = require("../models/ApplicationModel");
const emailService_1 = require("../../utils/emailService");
const smsService_1 = require("../../utils/smsService");
const whatsapp_1 = require("../../utils/whatsapp");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
// In-memory OTP Cache (mobile -> { otp, expiresAt })
const otpStore = new Map();
function extractDeviceDetails(req) {
    const userAgent = req.headers['user-agent'] || req.body?.userAgent || req.body?.user_agent || '';
    const forwarded = req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'];
    const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket?.remoteAddress || req.ip || '').replace(/^::ffff:/, '');
    let deviceModel = req.body?.deviceModel || req.body?.device_model || '';
    let deviceType = req.body?.deviceType || req.body?.device_type || '';
    let browser = req.body?.browser || req.body?.browserInfo || req.body?.browser_info || '';
    if (!deviceType || !deviceModel || !browser) {
        const ua = userAgent.toLowerCase();
        if (!deviceType) {
            if (/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua)) {
                deviceType = 'Mobile';
            }
            else if (/ipad|tablet|playbook|silk/i.test(ua)) {
                deviceType = 'Tablet';
            }
            else {
                deviceType = 'Desktop';
            }
        }
        if (!deviceModel) {
            if (/windows nt 10\.0/i.test(ua))
                deviceModel = 'Windows 10/11 (PC)';
            else if (/windows nt 6\.3/i.test(ua))
                deviceModel = 'Windows 8.1 (PC)';
            else if (/windows nt 6\.1/i.test(ua))
                deviceModel = 'Windows 7 (PC)';
            else if (/windows/i.test(ua))
                deviceModel = 'Windows PC (x64)';
            else if (/iphone/i.test(ua)) {
                const match = ua.match(/iphone os ([\d_]+)/i);
                deviceModel = match ? `Apple iPhone (iOS ${match[1].replace(/_/g, '.')})` : 'Apple iPhone';
            }
            else if (/ipad/i.test(ua)) {
                deviceModel = 'Apple iPad';
            }
            else if (/macintosh|mac os x/i.test(ua)) {
                deviceModel = 'Apple Mac (macOS)';
            }
            else if (/android/i.test(ua)) {
                const match = userAgent.match(/Android\s+([\d\.]+);?\s*([^;)]+)?/i);
                const osVer = match ? match[1] : '';
                const model = match && match[2] ? match[2].trim() : '';
                deviceModel = model ? `${model} (Android ${osVer})` : `Android ${osVer} Device`;
            }
            else if (/linux/i.test(ua)) {
                deviceModel = 'Linux Desktop';
            }
            else {
                deviceModel = 'Windows PC (x64)';
            }
        }
        if (!browser) {
            if (/edg\/([\d\.]+)/i.test(userAgent)) {
                const ver = userAgent.match(/edg\/([\d\.]+)/i);
                browser = `Microsoft Edge ${ver ? ver[1].split('.')[0] : ''}`;
            }
            else if (/chrome\/([\d\.]+)/i.test(userAgent) && !/edg/i.test(userAgent)) {
                const ver = userAgent.match(/chrome\/([\d\.]+)/i);
                browser = `Google Chrome ${ver ? ver[1].split('.')[0] : ''}`;
            }
            else if (/safari\/([\d\.]+)/i.test(userAgent) && !/chrome/i.test(userAgent)) {
                const ver = userAgent.match(/version\/([\d\.]+)/i);
                browser = `Apple Safari ${ver ? ver[1].split('.')[0] : ''}`;
            }
            else if (/firefox\/([\d\.]+)/i.test(userAgent)) {
                const ver = userAgent.match(/firefox\/([\d\.]+)/i);
                browser = `Mozilla Firefox ${ver ? ver[1].split('.')[0] : ''}`;
            }
            else {
                browser = 'Chrome 128.0 (Windows)';
            }
        }
    }
    return {
        deviceModel: deviceModel || 'Windows PC (x64)',
        deviceType: deviceType || 'Desktop',
        browser: browser || 'Chrome 128.0 (Windows)',
        ipAddress: ip || null,
        userAgent: userAgent || null
    };
}
// Helper to determine customer next onboarding step
async function getApplicantNextRoute(customerId) {
    const customer = await CustomerModel_1.CustomerModel.getById(customerId);
    if (!customer)
        return '/login';
    // 1. If application onboarding was already fully completed:
    const isCompleted = Boolean(Number(customer.onboarding_completed) === 1 ||
        customer.status === 'COMPLETED');
    // Also check if lead has already moved beyond initial lead generation stage or is rejected:
    let latestApp = null;
    try {
        latestApp = await ApplicationModel_1.ApplicationModel.getLatestApplication(customerId);
    }
    catch (_) { }
    const isRejected = customer.status === 'REJECTED' || (latestApp && ['REJECTED', 'DECLINED'].includes(String(latestApp.status).toUpperCase()));
    const isAdvancedStage = latestApp && !['NEW', 'NEW_LEAD', 'DRAFT', 'ONBOARDING_PENDING'].includes(latestApp.status);
    if (isCompleted || isAdvancedStage || isRejected) {
        return '/loan-dashboard';
    }
    // Step 3: PAN Card Verification
    if (!customer.pan_number || String(customer.pan_number).trim().length !== 10) {
        return '/apply?step=3';
    }
    // Step 4: Aadhaar DigiLocker eKYC
    const hasAadhaar = Boolean(customer.aadhaar_number && (customer.aadhaar_data || customer.aadhaar_name || customer.care_of));
    if (!hasAadhaar) {
        return '/apply?step=4';
    }
    // Step 5: Personal Profile & Address (Father, Mother, Address, Pincode, City, State, Marital, Alternate Mobile, Residence Type, Residence Since)
    const hasPersonal = Boolean(customer.father_name &&
        customer.mother_name &&
        (customer.current_address || customer.address) &&
        customer.pincode && String(customer.pincode).length === 6 &&
        customer.city &&
        customer.state &&
        customer.marital_status &&
        customer.alternate_mobile && String(customer.alternate_mobile).replace(/\D/g, '').length === 10 &&
        customer.residence_type &&
        customer.residence_since);
    if (!hasPersonal) {
        return '/apply?step=5';
    }
    // Step 6: Employment Details & Workplace
    const hasEmployment = Boolean((customer.employer_name || customer.company_name || customer.company) &&
        customer.monthly_income && Number(customer.monthly_income) > 0 &&
        customer.employment_type &&
        (customer.salary_mode || customer.salaryMode) &&
        customer.designation &&
        customer.official_email &&
        (customer.work_address || customer.workAddress) &&
        (customer.work_city || customer.workCity) &&
        (customer.work_state || customer.workState));
    if (!hasEmployment) {
        return '/apply?step=6';
    }
    // Step 7: Bank Account Details
    const hasBank = Boolean(customer.account_number && customer.ifsc_code && (customer.bank_name || customer.bank));
    if (!hasBank) {
        return '/apply?step=7';
    }
    // Step 8: Emergency References
    const hasRefs = Boolean(customer.reference1_name && customer.reference1_phone &&
        customer.reference2_name && customer.reference2_phone);
    if (!hasRefs) {
        return '/apply?step=8';
    }
    // Step 9: Live Selfie KYC
    const hasSelfie = Boolean(customer.selfie_url || customer.selfie_path);
    if (!hasSelfie) {
        return '/apply?step=9';
    }
    try {
        const db = require('../../config/db').default;
        await db.query('UPDATE users SET onboarding_completed = 1 WHERE id = ?', [customerId]);
    }
    catch (_) { }
    return '/loan-dashboard';
}
exports.getApplicantNextRoute = getApplicantNextRoute;
// Send OTP
const sendOtp = async (req, res) => {
    try {
        const { mobile, email, personalEmail, identifier, fullName, name, isLogin, authMethod, method } = req.body;
        const input = (mobile || identifier || email || personalEmail || '').trim();
        if (!input) {
            res.status(400).json({ status: 'error', message: 'Valid mobile number or email address is required' });
            return;
        }
        const isEmail = method === 'email' || authMethod === 'email' || input.includes('@') || (!mobile && Boolean(email || personalEmail));
        const isWhatsApp = method === 'whatsapp' || authMethod === 'whatsapp';
        let userEmail = isEmail ? (email || personalEmail || input).trim().toLowerCase() : (email || personalEmail || '').trim().toLowerCase();
        let cleanMobile = !isEmail ? input.replace(/\D/g, '').slice(-10) : (mobile ? String(mobile).replace(/\D/g, '').slice(-10) : '');
        let userName = (fullName || name || '').trim();
        let customer = null;
        if (isEmail) {
            if (!userEmail || !userEmail.includes('@')) {
                res.status(400).json({ status: 'error', message: 'Please enter a valid email address' });
                return;
            }
            customer = await CustomerModel_1.CustomerModel.getByEmail(userEmail) || await CustomerModel_1.CustomerModel.getByIdentifier(userEmail);
            if (!customer && isLogin) {
                res.status(404).json({
                    status: 'error',
                    code: 'ACCOUNT_NOT_FOUND',
                    accountExists: false,
                    message: 'No registered account found with this email address. Please apply for a loan first to create your account.'
                });
                return;
            }
            if (customer && !isLogin) {
                // If the user already fully completed onboarding, direct them to sign in
                if (customer.onboarding_completed || customer.status === 'COMPLETED') {
                    res.status(400).json({
                        status: 'error',
                        code: 'ACCOUNT_ALREADY_EXISTS',
                        accountExists: true,
                        message: 'An account is already registered with this email address. Please sign in to access your dashboard or track your application.'
                    });
                    return;
                }
                // Otherwise, incomplete application: proceed to send OTP so user can resume
                console.log(`[sendOtp] Incomplete onboarding detected for email ${userEmail}. Resuming application.`);
            }
            if (customer) {
                cleanMobile = (customer.mobile_number || customer.phone || customer.mobile || '').replace(/\D/g, '').slice(-10);
                if (customer.first_name && !userName)
                    userName = `${customer.first_name} ${customer.last_name || ''}`.trim();
            }
            // Generate 6-digit OTP
            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            const expiresAt = new Date(Date.now() + 10 * 60000); // 10 minutes
            otpStore.set(userEmail.toLowerCase(), { otp, expiresAt, mobile: cleanMobile || null, email: userEmail });
            if (cleanMobile)
                otpStore.set(cleanMobile, { otp, expiresAt, mobile: cleanMobile, email: userEmail });
            console.log('\n=============================================');
            console.log(` 🔑 EMAIL OTP for ${userEmail} is: ${otp} `);
            console.log('=============================================\n');
            // Dispatch Email OTP via Hostinger SMTP SSL
            const emailResult = await (0, emailService_1.sendOtpEmail)(userEmail, otp, userName || 'Applicant');
            res.status(200).json({
                status: 'success',
                message: `OTP sent successfully to ${userEmail}`,
                emailSent: Boolean(emailResult),
                email: userEmail,
                authMethod: 'email',
                sentTo: userEmail
            });
            return;
        }
        else {
            if (!cleanMobile || cleanMobile.length !== 10) {
                res.status(400).json({ status: 'error', message: 'Please enter a valid 10-digit mobile number' });
                return;
            }
            customer = await CustomerModel_1.CustomerModel.getByMobile(cleanMobile);
            // Case 1: Login attempted with non-existent mobile number
            if (!customer && isLogin) {
                res.status(404).json({
                    status: 'error',
                    code: 'ACCOUNT_NOT_FOUND',
                    accountExists: false,
                    message: 'No registered account found with this mobile number. Please apply for a loan first to create your account.'
                });
                return;
            }
            // Case 2: Apply / Registration attempted with already registered mobile number
            if (customer && !isLogin) {
                // If user has completed onboarding, direct them to sign in
                if (customer.onboarding_completed || customer.status === 'COMPLETED') {
                    res.status(400).json({
                        status: 'error',
                        code: 'ACCOUNT_ALREADY_EXISTS',
                        accountExists: true,
                        message: 'An account is already registered with this mobile number. Please sign in to access your dashboard or track your application.'
                    });
                    return;
                }
                // Otherwise, incomplete application: proceed to send OTP so user can resume
                console.log(`[sendOtp] Incomplete onboarding detected for mobile ${cleanMobile}. Resuming application.`);
            }
            // Also check if email is already registered during signup
            if (!isLogin && userEmail) {
                const existingEmailCustomer = await CustomerModel_1.CustomerModel.getByEmail(userEmail);
                if (existingEmailCustomer && (existingEmailCustomer.onboarding_completed || existingEmailCustomer.status === 'COMPLETED')) {
                    res.status(400).json({
                        status: 'error',
                        code: 'ACCOUNT_ALREADY_EXISTS',
                        accountExists: true,
                        message: 'An account is already registered with this email address. Please sign in to access your dashboard or track your application.'
                    });
                    return;
                }
            }
            if (customer) {
                if (customer.email && !userEmail)
                    userEmail = customer.email;
                if (customer.first_name && !userName)
                    userName = `${customer.first_name} ${customer.last_name || ''}`.trim();
            }
            // Generate 6-digit OTP
            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            const expiresAt = new Date(Date.now() + 10 * 60000); // 10 minutes
            if (cleanMobile)
                otpStore.set(cleanMobile, { otp, expiresAt, mobile: cleanMobile, email: userEmail });
            if (userEmail)
                otpStore.set(userEmail.toLowerCase(), { otp, expiresAt, mobile: cleanMobile, email: userEmail });
            console.log('\n=============================================');
            console.log(` 🔑 OTP for +91 ${cleanMobile}${userEmail ? ' & ' + userEmail : ''} is: ${otp} `);
            console.log('=============================================\n');
            // Dispatch SMS OTP via Mishtel
            const smsPromise = (0, smsService_1.sendSmsOtp)(cleanMobile, otp);
            // Dispatch WhatsApp OTP via MessageInbox concurrently
            const waPromise = (0, whatsapp_1.sendWhatsAppOTP)(cleanMobile, otp, userName || 'Applicant');
            // Dispatch Email OTP via Hostinger SMTP SSL if email is present
            const emailPromise = userEmail ? (0, emailService_1.sendOtpEmail)(userEmail, otp, userName || 'Applicant') : Promise.resolve(false);
            // Await all dispatches concurrently
            const [smsResult, waResult, emailResult] = await Promise.all([
                smsPromise.catch(err => {
                    console.error('SMS OTP dispatch error:', err);
                    return { success: false };
                }),
                waPromise.catch(err => {
                    console.error('WhatsApp OTP dispatch error:', err);
                    return { success: false };
                }),
                emailPromise.catch(err => {
                    console.error('Email OTP dispatch error:', err);
                    return false;
                })
            ]);
            res.status(200).json({
                status: 'success',
                message: userEmail
                    ? `OTP sent successfully via WhatsApp/SMS to +91 ${cleanMobile} and Email to ${userEmail}`
                    : `OTP sent successfully via WhatsApp & SMS to +91 ${cleanMobile}`,
                smsSent: smsResult?.success ?? true,
                whatsappSent: waResult?.success ?? true,
                emailSent: Boolean(emailResult),
                mobile: cleanMobile,
                email: userEmail || null,
                authMethod: userEmail ? 'both' : 'mobile',
                sentToMobile: `+91 ${cleanMobile}`,
                sentToEmail: userEmail || null
            });
        }
    }
    catch (error) {
        console.error('sendOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to send OTP' });
    }
};
exports.sendOtp = sendOtp;
// Verify OTP
const verifyOtp = async (req, res) => {
    try {
        const { mobile, email, identifier, otp, isLogin, leadSource = 'Website' } = req.body;
        const referralCode = req.body.referralCode || req.body.payday || req.body.ref || req.body.dsaCode || req.body.sourceReference || null;
        const isTcRef = referralCode && /^TC-/i.test(String(referralCode).trim());
        const resolvedLeadSource = req.body.leadSource === 'Telecaller Referral' || isTcRef
            ? 'Telecaller Referral'
            : (req.body.leadSource || 'Website (Direct Application)');
        const input = (mobile || identifier || email || '').trim();
        if (!input || !otp) {
            res.status(400).json({ status: 'error', message: 'Mobile number or email and OTP are required' });
            return;
        }
        const isEmailInput = input.includes('@') || (Boolean(email) && !mobile);
        const cleanEmail = isEmailInput ? (email || input).trim().toLowerCase() : (email ? String(email).trim().toLowerCase() : '');
        const cleanMobile = !isEmailInput ? input.replace(/\D/g, '').slice(-10) : (mobile ? String(mobile).replace(/\D/g, '').slice(-10) : '');
        const cached = (cleanEmail ? otpStore.get(cleanEmail) : null) || (cleanMobile ? otpStore.get(cleanMobile) : null);
        if (!cached) {
            res.status(400).json({ status: 'error', message: 'No OTP requested for this account. Please request a new OTP.' });
            return;
        }
        if (new Date() > new Date(cached.expiresAt)) {
            res.status(400).json({ status: 'error', message: 'OTP has expired. Please request a new OTP.' });
            return;
        }
        if (cached.otp !== otp.toString().trim()) {
            res.status(400).json({ status: 'error', message: `Invalid OTP. Please enter the correct 6-digit OTP sent to your ${isEmailInput ? 'email address' : 'mobile number'}.` });
            return;
        }
        if (cleanEmail)
            otpStore.delete(cleanEmail);
        if (cleanMobile)
            otpStore.delete(cleanMobile);
        let customer = cleanEmail
            ? (await CustomerModel_1.CustomerModel.getByEmail(cleanEmail) || await CustomerModel_1.CustomerModel.getByIdentifier(cleanEmail))
            : (cleanMobile ? await CustomerModel_1.CustomerModel.getByMobile(cleanMobile) : null);
        let leadId = null;
        let appId = null;
        let leadNumber = null;
        let appNumber = null;
        let isNewCustomer = false;
        if (!customer) {
            if (isLogin) {
                res.status(404).json({
                    status: 'error',
                    code: 'ACCOUNT_NOT_FOUND',
                    accountExists: false,
                    message: `No registered account found with this ${cleanEmail ? 'email address' : 'mobile number'}. Please apply for a loan first to create your account.`
                });
                return;
            }
            const newCust = await CustomerModel_1.CustomerModel.createCustomer({
                mobile: cleanMobile || null,
                email: cleanEmail || null,
                firstName: 'Applicant',
                status: 'ACTIVE'
            });
            customer = await CustomerModel_1.CustomerModel.getById(newCust.id);
            isNewCustomer = true;
            const leadApp = await ApplicationModel_1.ApplicationModel.createLeadAndApplication(customer.id, {
                source: resolvedLeadSource,
                sourceReference: referralCode,
                referralCode: referralCode,
                mobile: cleanMobile || null,
                email: cleanEmail || null
            });
            leadId = leadApp.leadId;
            appId = leadApp.appId;
            leadNumber = leadApp.leadNumber;
            appNumber = leadApp.applicationNumber;
        }
        else {
            // If already fully registered / completed onboarding, reject duplicate registration
            if (!isLogin && (customer.onboarding_completed || customer.status === 'COMPLETED')) {
                res.status(400).json({
                    status: 'error',
                    code: 'ACCOUNT_ALREADY_EXISTS',
                    accountExists: true,
                    message: 'An account is already registered with this mobile number. Please sign in to access your dashboard or track your application.'
                });
                return;
            }
            let latestApp = await ApplicationModel_1.ApplicationModel.getLatestApplication(customer.id);
            if (!latestApp) {
                const leadApp = await ApplicationModel_1.ApplicationModel.createLeadAndApplication(customer.id, {
                    source: resolvedLeadSource,
                    sourceReference: referralCode,
                    referralCode: referralCode,
                    mobile: cleanMobile || customer.mobile_number || customer.phone || null,
                    email: cleanEmail || customer.email || null
                });
                leadId = leadApp.leadId;
                appId = leadApp.appId;
                leadNumber = leadApp.leadNumber;
                appNumber = leadApp.applicationNumber;
            }
            else {
                appId = latestApp.id;
                appNumber = latestApp.application_number;
                leadId = latestApp.lead_id || latestApp.id;
            }
        }
        if (customer) {
            const passSalaryMode = req.body.salaryMode || req.body.salary_mode;
            if (passSalaryMode) {
                await CustomerModel_1.CustomerModel.updateCustomer(customer.id, { salaryMode: passSalaryMode }).catch(() => { });
            }
            // Only capture and save device info during signup / onboarding, not on simple login
            if (!isLogin && (isNewCustomer || req.body.isOnboarding)) {
                const device = extractDeviceDetails(req);
                await CustomerModel_1.CustomerModel.updateCustomer(customer.id, {
                    deviceModel: device.deviceModel,
                    deviceType: device.deviceType,
                    browser: device.browser,
                    ipAddress: device.ipAddress,
                    userAgent: device.userAgent
                }).catch(() => { });
                if (appId) {
                    await ApplicationModel_1.ApplicationModel.updateApplicationDetails(appId, {
                        deviceModel: device.deviceModel,
                        deviceType: device.deviceType,
                        browser: device.browser,
                        ipAddress: device.ipAddress,
                        userAgent: device.userAgent
                    }).catch(() => { });
                }
            }
            if (isNewCustomer || req.body.isOnboarding) {
                try {
                    const { fetchAndSaveUserUan } = require('./enrichmentController');
                    fetchAndSaveUserUan(customer.id, cleanMobile).catch(() => { });
                }
                catch (e) { }
            }
        }
        const token = jsonwebtoken_1.default.sign({
            userId: customer.id,
            customerId: customer.id,
            uuid: customer.uuid,
            customerCode: customer.customer_code,
            mobile: customer.mobile
        }, process.env.JWT_SECRET || 'Friendly SalarySuperSecureSecretKey2026!', { expiresIn: '30d' });
        res.cookie('token', token, {
            httpOnly: true, // Prevents JavaScript/XSS reading
            secure: process.env.NODE_ENV === 'production', // Transmitted strictly via HTTPS
            sameSite: 'strict', // Defends against Cross-Site Request Forgery
            path: '/',
            maxAge: 30 * 24 * 60 * 60 * 1000
        });
        const nextRoute = await getApplicantNextRoute(customer.id);
        res.status(200).json({
            status: 'success',
            message: 'OTP verified successfully',
            token,
            data: {
                userId: customer.id,
                customerId: customer.id,
                uuid: customer.uuid,
                customerCode: customer.customer_code,
                mobile: customer.mobile,
                firstName: customer.first_name,
                lastName: customer.last_name,
                email: customer.email,
                leadId: leadNumber || `LEAD-${customer.id}`,
                applicationId: appNumber || `APP-${customer.id}`,
                nextRoute
            }
        });
    }
    catch (error) {
        console.error('verifyOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to verify OTP' });
    }
};
exports.verifyOtp = verifyOtp;
// Send Status Check OTP
const sendStatusOtp = async (req, res) => {
    try {
        const { identifier } = req.body;
        if (!identifier) {
            res.status(400).json({ status: 'error', message: 'Identifier is required' });
            return;
        }
        const customer = await CustomerModel_1.CustomerModel.getByIdentifier(identifier);
        if (!customer) {
            res.status(404).json({ status: 'error', message: 'No loan application found for this identifier' });
            return;
        }
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const cleanMob = String(customer.mobile || customer.mobile_number || customer.phone || '').replace(/\D/g, '').slice(-10);
        if (cleanMob) {
            otpStore.set(cleanMob, { otp, expiresAt: new Date(Date.now() + 10 * 60000), mobile: cleanMob, email: customer.email });
            await Promise.all([
                (0, smsService_1.sendSmsOtp)(cleanMob, otp).catch(() => { }),
                (0, whatsapp_1.sendWhatsAppOTP)(cleanMob, otp, customer.first_name || customer.name || 'Applicant').catch(() => { })
            ]);
        }
        if (customer.email) {
            otpStore.set(customer.email.toLowerCase(), { otp, expiresAt: new Date(Date.now() + 10 * 60000), mobile: cleanMob, email: customer.email });
            await (0, emailService_1.sendOtpEmail)(customer.email, otp, customer.first_name || customer.name || 'Applicant').catch(() => { });
        }
        console.log(`\n🔑 Status OTP for ${cleanMob || customer.email}: ${otp}\n`);
        res.status(200).json({
            status: 'success',
            message: cleanMob ? `OTP sent via SMS/Email to registered contacts` : `OTP sent to ${customer.email}`,
            maskedMobile: cleanMob ? `XXXXXX${cleanMob.slice(-4)}` : undefined,
            email: customer.email
        });
    }
    catch (error) {
        console.error('sendStatusOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to send status OTP' });
    }
};
exports.sendStatusOtp = sendStatusOtp;
// Verify Status Check OTP
const verifyStatusOtp = async (req, res) => {
    try {
        const { identifier, otp } = req.body;
        if (!identifier || !otp) {
            res.status(400).json({ status: 'error', message: 'Identifier and OTP are required' });
            return;
        }
        const customer = await CustomerModel_1.CustomerModel.getByIdentifier(identifier);
        if (!customer) {
            res.status(404).json({ status: 'error', message: 'Customer not found' });
            return;
        }
        const cached = otpStore.get(customer.email?.toLowerCase()) || (customer.mobile ? otpStore.get(customer.mobile) : null);
        if (!cached || cached.otp !== otp.toString().trim()) {
            res.status(400).json({ status: 'error', message: 'Invalid OTP. Please enter the correct code.' });
            return;
        }
        const latestApp = await ApplicationModel_1.ApplicationModel.getLatestApplication(customer.id);
        res.status(200).json({
            status: 'success',
            data: {
                customer,
                application: latestApp
            }
        });
    }
    catch (error) {
        console.error('verifyStatusOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to verify status OTP' });
    }
};
exports.verifyStatusOtp = verifyStatusOtp;
const testEmail = async (req, res) => {
    try {
        const targetEmail = req.query.to || req.body?.to || 'noreply@friendlysalary.com';
        const testOtp = Math.floor(100000 + Math.random() * 900000).toString();
        const result = await (0, emailService_1.sendMailWithFailover)({
            from: `"Friendly Salary" <${process.env.EMAIL_USER || 'noreply@friendlysalary.com'}>`,
            to: targetEmail,
            subject: `${testOtp} is your Friendly Salary Test Verification Code`,
            text: `Your Friendly Salary verification code is: ${testOtp}.`
        });
        res.status(200).json({
            status: result.success ? 'success' : 'error',
            message: result.success ? `Test OTP email dispatched to ${targetEmail}` : `Failed to send email to ${targetEmail}`,
            testOtp,
            targetEmail,
            provider: result.provider || null,
            messageId: result.messageId || null,
            attempts: result.attempts || []
        });
    }
    catch (err) {
        res.status(500).json({ status: 'error', message: err.message, stack: err.stack });
    }
};
exports.testEmail = testEmail;
