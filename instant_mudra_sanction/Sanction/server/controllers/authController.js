"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyStatusOtp = exports.sendStatusOtp = exports.verifyOtp = exports.sendOtp = void 0;

const db_1 = __importDefault(require("../config/db"));
const email_service_1 = require("../services/email.service");
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));

/**
 * In-memory OTP storage for transient 10-minute authentication codes.
 * Operates without altering database schema or needing phantom 'otp_requests' table.
 */
const otpStore = new Map();
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

const saveOtp = (mobile, otp) => {
    otpStore.set(String(mobile).trim(), {
        otp: String(otp).trim(),
        expiresAt: Date.now() + OTP_EXPIRY_MS
    });
};

const getOtp = (mobile) => {
    const record = otpStore.get(String(mobile).trim());
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
        otpStore.delete(String(mobile).trim());
        return null;
    }
    return record;
};

const deleteOtp = (mobile) => {
    otpStore.delete(String(mobile).trim());
};

// Send OTP function via Email
const sendOtp = async (req, res) => {
    try {
        const { mobile, email: bodyEmail, isLogin } = req.body;
        if (!mobile || !/^[6-9]\d{9}$/.test(mobile)) {
            res.status(400).json({ status: 'error', message: 'Valid 10-digit mobile number is required' });
            return;
        }

        if (isLogin) {
            const [userRows] = await db_1.default.query('SELECT id FROM users WHERE mobile_number = ? LIMIT 1', [mobile]);
            if (!Array.isArray(userRows) || userRows.length === 0) {
                res.status(404).json({ status: 'error', message: 'You need to register first. Please apply for a loan.' });
                return;
            }
        }

        // Generate a 6 digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        saveOtp(mobile, otp);

        console.log('\n=============================================');
        console.log(` 🔑 OTP for ${mobile} is: ${otp} `);
        console.log('=============================================\n');

        // Resolve Email Address from live users or leads
        let targetEmail = bodyEmail;
        let customerName = 'Customer';
        try {
            const [userRows] = await db_1.default.query(`
                SELECT COALESCE(l.email, u.email) as personal_email,
                       COALESCE(l.name, u.name, CONCAT_WS(' ', u.first_name, u.last_name)) as full_name 
                FROM users u 
                LEFT JOIN leads l ON (l.user_id = u.id OR l.mobile = u.mobile_number)
                WHERE u.mobile_number = ? 
                ORDER BY l.id DESC LIMIT 1
            `, [mobile]);
            if (Array.isArray(userRows) && userRows.length > 0) {
                if (!targetEmail && userRows[0].personal_email) {
                    targetEmail = userRows[0].personal_email;
                }
                if (userRows[0].full_name) {
                    customerName = userRows[0].full_name;
                }
            }
        } catch (dbE) {
            console.warn('[sendOtp] User lookup note:', dbE?.message);
        }

        if (!targetEmail) {
            targetEmail = process.env.EMAIL_USER || 'care@friendlysalary.in';
        }

        // Send Email OTP
        try {
            await (0, email_service_1.sendOtpEmail)(targetEmail, otp, customerName, 'Login Verification');
            console.log(`✓ [OTP] Email sent to ${targetEmail}`);
        } catch (emailErr) {
            console.warn('[sendOtp] Email send note:', emailErr?.message);
        }

        const maskedMobile = mobile.substring(0, 2) + '******' + mobile.substring(8);
        const maskedEmail = targetEmail.includes('@')
            ? targetEmail.replace(/(.{2})(.*)(?=@)/, (_m, a, b) => a + '*'.repeat(b.length))
            : targetEmail;

        res.status(200).json({
            status: 'success',
            message: `OTP sent successfully to ${maskedEmail}`,
            data: {
                maskedMobile,
                maskedEmail
            },
            ...(process.env.NODE_ENV !== 'production' && { devOtp: otp })
        });
    }
    catch (error) {
        console.error('sendOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to send OTP' });
    }
};
exports.sendOtp = sendOtp;

// Verify OTP function
const verifyOtp = async (req, res) => {
    try {
        const { mobile, otp, leadSource, isLogin } = req.body;
        if (!mobile || !otp) {
            res.status(400).json({ status: 'error', message: 'Mobile and OTP are required' });
            return;
        }

        const request = getOtp(mobile);
        if (!request) {
            res.status(400).json({ status: 'error', message: 'No OTP requested or OTP has expired' });
            return;
        }

        if (request.otp !== otp.toString().trim()) {
            res.status(400).json({ status: 'error', message: 'Invalid OTP' });
            return;
        }

        deleteOtp(mobile);

        // Find existing user or register new user
        const [userRows] = await db_1.default.query(
            `SELECT u.*, l.id as lead_id, l.lead_number 
             FROM users u 
             LEFT JOIN leads l ON l.user_id = u.id 
             WHERE u.mobile_number = ? 
             ORDER BY l.id DESC LIMIT 1`,
            [mobile]
        );

        let user = Array.isArray(userRows) && userRows.length > 0 ? userRows[0] : null;

        if (!user) {
            if (isLogin) {
                res.status(404).json({ status: 'error', message: 'You need to register first. Please apply for a loan.' });
                return;
            }
            const leadNum = `FL-${Math.floor(100000 + Math.random() * 900000)}`;
            const [insertResult] = await db_1.default.query(
                `INSERT INTO users (mobile_number, status, created_at, updated_at) VALUES (?, 'active', NOW(), NOW())`,
                [mobile]
            );
            const newUserId = insertResult.insertId;

            const [leadResult] = await db_1.default.query(
                `INSERT INTO leads (lead_number, user_id, mobile, source, status, created_at) VALUES (?, ?, ?, ?, 'NEW', NOW())`,
                [leadNum, newUserId, mobile, leadSource || 'Website']
            );

            user = {
                id: newUserId,
                mobile_number: mobile,
                lead_id: leadResult.insertId,
                lead_number: leadNum,
                status: 'active'
            };
        }

        // Determine next onboarding route based on populated centralized user fields
        let nextRoute = '/basic-details';
        if (user.status === 'approved') {
            nextRoute = '/user-dashboard';
        } else if (!user.pan_number) {
            nextRoute = '/pan-verification';
        } else if (!user.aadhaar_number) {
            nextRoute = '/aadhaar-verification';
        } else if (!user.current_address) {
            nextRoute = '/personal-details';
        } else if (!user.employer_name && !user.monthly_income) {
            nextRoute = '/employment-details';
        } else if (!user.bank_name && !user.account_number) {
            nextRoute = '/bank-details';
        } else if (!user.reference1_name) {
            nextRoute = '/reference-details';
        } else if (!user.selfie_url) {
            nextRoute = '/kcy-verification';
        } else {
            nextRoute = '/loan-dashboard';
        }

        // Generate JWT token (15 mins expiry)
        const token = jsonwebtoken_1.default.sign(
            { userId: user.id, mobile: user.mobile_number },
            process.env.JWT_SECRET || 'FriendlySalarySuperSecureSecretKey2026!',
            { expiresIn: '15m' }
        );

        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 15 * 60 * 1000
        });

        res.status(200).json({
            status: 'success',
            message: 'OTP verified successfully',
            data: {
                userId: user.id,
                leadNumber: user.lead_number || `FL-${user.id}`,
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

// Send Status OTP (using mobile number, PAN, or application ID) via Email
const sendStatusOtp = async (req, res) => {
    try {
        const { identifier, email: bodyEmail } = req.body;
        if (!identifier) {
            res.status(400).json({ status: 'error', message: 'Mobile number, PAN, or Application ID is required' });
            return;
        }

        const idStr = String(identifier).trim();
        const cleanNum = Number(idStr.replace(/\D/g, '')) || 0;

        // Centralized query searching leads and users
        const [rows] = await db_1.default.query(`
            SELECT u.id as user_id, l.id as lead_id, l.lead_number,
                   COALESCE(l.mobile, u.mobile_number) as mobile_number,
                   COALESCE(l.email, u.email) as personal_email,
                   COALESCE(l.name, u.name, CONCAT_WS(' ', u.first_name, u.last_name), 'Customer') as full_name
            FROM leads l
            LEFT JOIN users u ON u.id = l.user_id
            WHERE l.lead_number = ? OR l.id = ? OR u.id = ? OR u.mobile_number = ? OR l.mobile = ? OR u.pan_number = ? OR l.pan_number = ?
            ORDER BY l.id DESC LIMIT 1
        `, [idStr, cleanNum, cleanNum, idStr, idStr, idStr.toUpperCase(), idStr.toUpperCase()]);

        let user = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;

        if (!user) {
            // Fallback direct user check by mobile or pan
            const [uDirect] = await db_1.default.query(`
                SELECT u.id as user_id, NULL as lead_id, NULL as lead_number,
                       u.mobile_number, u.email as personal_email,
                       COALESCE(u.name, CONCAT_WS(' ', u.first_name, u.last_name), 'Customer') as full_name
                FROM users u
                WHERE u.mobile_number = ? OR u.pan_number = ? OR u.id = ?
                LIMIT 1
            `, [idStr, idStr.toUpperCase(), cleanNum]);
            if (Array.isArray(uDirect) && uDirect.length > 0) {
                user = uDirect[0];
            }
        }

        if (!user || !user.mobile_number) {
            res.status(404).json({ status: 'error', message: 'No application found with this identifier' });
            return;
        }

        const mobile = user.mobile_number;
        const targetEmail = bodyEmail || user.personal_email || process.env.EMAIL_USER || 'care@friendlysalary.in';
        const customerName = user.full_name || 'Customer';

        // Generate a 6 digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        saveOtp(mobile, otp);

        // Send Email OTP
        try {
            await (0, email_service_1.sendOtpEmail)(targetEmail, otp, customerName, 'Application Status Verification');
            console.log(`✓ [Status OTP] Email sent to ${targetEmail}`);
        } catch (emailErr) {
            console.warn('[sendStatusOtp] Email note:', emailErr?.message);
        }

        const maskedMobile = mobile.substring(0, 2) + '******' + mobile.substring(8);
        const maskedEmail = targetEmail.includes('@')
            ? targetEmail.replace(/(.{2})(.*)(?=@)/, (_m, a, b) => a + '*'.repeat(b.length))
            : targetEmail;

        res.status(200).json({
            status: 'success',
            message: `OTP sent successfully to ${maskedEmail}`,
            data: {
                maskedMobile,
                maskedEmail
            },
            ...(process.env.NODE_ENV !== 'production' && { devOtp: otp })
        });
    }
    catch (error) {
        console.error('sendStatusOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to send OTP' });
    }
};
exports.sendStatusOtp = sendStatusOtp;

// Verify Status OTP
const verifyStatusOtp = async (req, res) => {
    try {
        const { identifier, otp } = req.body;
        if (!identifier || !otp) {
            res.status(400).json({ status: 'error', message: 'Identifier and OTP are required' });
            return;
        }

        const idStr = String(identifier).trim();
        const cleanNum = Number(idStr.replace(/\D/g, '')) || 0;

        const [rows] = await db_1.default.query(`
            SELECT u.id as user_id, l.id as lead_id, l.lead_number,
                   COALESCE(u.mobile_number, l.mobile) as mobile_number
            FROM leads l
            LEFT JOIN users u ON u.id = l.user_id
            WHERE l.lead_number = ? OR l.id = ? OR u.id = ? OR u.mobile_number = ? OR l.mobile = ? OR u.pan_number = ? OR l.pan_number = ?
            ORDER BY l.id DESC LIMIT 1
        `, [idStr, cleanNum, cleanNum, idStr, idStr, idStr.toUpperCase(), idStr.toUpperCase()]);

        let user = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;

        if (!user) {
            const [uDirect] = await db_1.default.query(`
                SELECT u.id as user_id, NULL as lead_id, NULL as lead_number, u.mobile_number
                FROM users u
                WHERE u.mobile_number = ? OR u.pan_number = ? OR u.id = ?
                LIMIT 1
            `, [idStr, idStr.toUpperCase(), cleanNum]);
            if (Array.isArray(uDirect) && uDirect.length > 0) {
                user = uDirect[0];
            }
        }

        if (!user || !user.mobile_number) {
            res.status(404).json({ status: 'error', message: 'No application found with this identifier' });
            return;
        }

        const mobile = user.mobile_number;
        const request = getOtp(mobile);
        if (!request) {
            res.status(400).json({ status: 'error', message: 'No OTP requested or OTP has expired' });
            return;
        }

        if (request.otp !== otp.toString().trim()) {
            res.status(400).json({ status: 'error', message: 'Invalid OTP' });
            return;
        }

        deleteOtp(mobile);

        // Generate JWT token (15 mins expiry)
        const token = jsonwebtoken_1.default.sign(
            { userId: user.user_id, mobile: user.mobile_number },
            process.env.JWT_SECRET || 'FriendlySalarySuperSecureSecretKey2026!',
            { expiresIn: '15m' }
        );

        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 15 * 60 * 1000
        });

        res.status(200).json({
            status: 'success',
            message: 'Status OTP verified successfully',
            data: {
                userId: user.user_id,
                leadId: user.lead_id,
                leadNumber: user.lead_number,
                nextRoute: '/loan-dashboard'
            }
        });
    }
    catch (error) {
        console.error('verifyStatusOtp error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to verify status OTP' });
    }
};
exports.verifyStatusOtp = verifyStatusOtp;
