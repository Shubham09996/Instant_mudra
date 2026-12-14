"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkDsaStatus = exports.loginDsa = exports.registerDsa = void 0;
const DsaModel_1 = require("../models/DsaModel");
const OtpModel_1 = require("../models/OtpModel");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const registerDsa = async (req, res) => {
    try {
        const { fullName, mobile, email, city, accountHolder, accountNumber, ifscCode, bankName, bankBranch, otp } = req.body;
        if (!fullName || !mobile || !email || !city || !accountHolder || !accountNumber || !ifscCode) {
            res.status(400).json({ status: 'error', message: 'All registration and bank details are required.' });
            return;
        }
        const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
        // Verify OTP strictly for mobile verification
        if (!otp) {
            res.status(400).json({ status: 'error', message: 'OTP is required to verify your mobile number for DSA partner registration.' });
            return;
        }
        const otpRecord = await OtpModel_1.OtpModel.getOtp(cleanMobile);
        if (!otpRecord) {
            res.status(400).json({ status: 'error', message: 'No OTP request found for this mobile number.' });
            return;
        }
        if (new Date() > new Date(otpRecord.expires_at)) {
            res.status(400).json({ status: 'error', message: 'OTP has expired. Please request a new one.' });
            return;
        }
        if (otpRecord.otp !== String(otp).trim()) {
            res.status(400).json({ status: 'error', message: 'Invalid OTP entered.' });
            return;
        }
        // Clean up verified OTP
        await OtpModel_1.OtpModel.deleteOtp(cleanMobile);
        // Check if DSA already registered with this mobile or email
        const existingMobile = await DsaModel_1.DsaModel.findByMobile(cleanMobile);
        if (existingMobile) {
            if (existingMobile.status === 'PENDING' || existingMobile.status === 'PENDING_APPROVAL') {
                res.status(200).json({
                    status: 'pending_approval',
                    message: 'Your DSA application is already submitted and currently under review by our Admin team. You will be notified via Email once approved.',
                    data: {
                        id: existingMobile.id,
                        fullName: existingMobile.full_name,
                        mobile: existingMobile.mobile,
                        referralCode: existingMobile.referral_code,
                        status: 'PENDING_APPROVAL'
                    }
                });
                return;
            }
            else if (existingMobile.status === 'ACTIVE' || existingMobile.status === 'APPROVED') {
                res.status(400).json({
                    status: 'error',
                    message: 'A DSA account with this mobile number is already registered and approved. Please use the Login tab.'
                });
                return;
            }
            else if (existingMobile.status === 'REJECTED') {
                res.status(400).json({
                    status: 'rejected',
                    message: 'Your previous DSA application was rejected by the admin team. Please contact partner support.'
                });
                return;
            }
        }
        const existingEmail = await DsaModel_1.DsaModel.findByEmail(email);
        if (existingEmail) {
            res.status(400).json({ status: 'error', message: 'A DSA partner with this email address already exists.' });
            return;
        }
        // Create new DSA in dsa_users with PENDING status
        const { id, referralCode } = await DsaModel_1.DsaModel.createDsa({
            fullName,
            mobile: cleanMobile,
            email,
            city,
            accountHolder,
            accountNumber,
            ifscCode,
            bankName,
            bankBranch
        });
        res.status(201).json({
            status: 'pending_approval',
            message: 'Registration submitted successfully! Your DSA partner application is now under review by our Admin team. Once approved, you will be notified via Email to access your dashboard.',
            data: {
                id,
                fullName,
                mobile: cleanMobile,
                email,
                city,
                referralCode,
                status: 'PENDING_APPROVAL'
            }
        });
    }
    catch (error) {
        console.error('DSA register error:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to submit DSA registration.' });
    }
};
exports.registerDsa = registerDsa;
const loginDsa = async (req, res) => {
    try {
        const { mobile, otp } = req.body;
        if (!mobile || !otp) {
            res.status(400).json({ status: 'error', message: 'Mobile number and OTP are required.' });
            return;
        }
        const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
        // Verify OTP
        const otpRecord = await OtpModel_1.OtpModel.getOtp(cleanMobile);
        if (!otpRecord) {
            res.status(400).json({ status: 'error', message: 'No OTP request found for this mobile number.' });
            return;
        }
        if (new Date() > new Date(otpRecord.expires_at)) {
            res.status(400).json({ status: 'error', message: 'OTP has expired. Please request a new one.' });
            return;
        }
        if (otpRecord.otp !== String(otp).trim()) {
            res.status(400).json({ status: 'error', message: 'Invalid OTP.' });
            return;
        }
        await OtpModel_1.OtpModel.deleteOtp(cleanMobile);
        // Look up DSA partner
        const dsa = await DsaModel_1.DsaModel.findByMobile(cleanMobile);
        if (!dsa) {
            res.status(404).json({
                status: 'error',
                message: 'No registered DSA partner account found for this mobile number. Please register first.'
            });
            return;
        }
        // Check Approval Status
        if (dsa.status === 'PENDING' || dsa.status === 'PENDING_APPROVAL') {
            res.status(200).json({
                status: 'pending_approval',
                message: 'Your DSA application is currently under review by our Admin team. Access to the partner dashboard will be unlocked once approved.',
                data: {
                    id: dsa.id,
                    fullName: dsa.full_name,
                    mobile: dsa.mobile,
                    referralCode: dsa.referral_code,
                    status: 'PENDING_APPROVAL',
                    createdAt: dsa.created_at
                }
            });
            return;
        }
        if (dsa.status === 'REJECTED') {
            res.status(403).json({
                status: 'rejected',
                message: 'Your DSA partner application was rejected by the admin team. Please contact partner support.',
                adminNotes: dsa.admin_notes || null
            });
            return;
        }
        if (dsa.status === 'SUSPENDED' || dsa.status === 'LOCKED') {
            res.status(403).json({
                status: 'suspended',
                message: 'Your DSA partner account has been suspended. Please contact Friendly Salary administrator.'
            });
            return;
        }
        // If APPROVED, create session token
        const token = jsonwebtoken_1.default.sign({ id: dsa.id, mobile: dsa.mobile, role: 'dsa', name: dsa.full_name, referralCode: dsa.referral_code }, process.env.JWT_SECRET || 'Friendly SalarySuperSecureSecretKey2026!', { expiresIn: '30d' });
        const baseUrl = (process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '');
        const referralLink = `${baseUrl}/?ref=${dsa.referral_code}`;
        res.status(200).json({
            status: 'success',
            message: 'Logged in successfully as Friendly Salary DSA Partner.',
            token,
            data: {
                id: dsa.id,
                fullName: dsa.full_name,
                mobile: dsa.mobile,
                email: dsa.email,
                city: dsa.city,
                referralCode: dsa.referral_code,
                referralLink,
                status: dsa.status
            }
        });
    }
    catch (error) {
        console.error('DSA login error:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to login DSA partner.' });
    }
};
exports.loginDsa = loginDsa;
const checkDsaStatus = async (req, res) => {
    try {
        const { mobile } = req.params;
        const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
        const dsa = await DsaModel_1.DsaModel.findByMobile(cleanMobile);
        if (!dsa) {
            res.status(404).json({ status: 'not_found', message: 'No application found for this mobile number.' });
            return;
        }
        res.status(200).json({
            status: 'success',
            data: {
                id: dsa.id,
                fullName: dsa.full_name,
                mobile: dsa.mobile,
                city: dsa.city,
                referralCode: dsa.referral_code,
                status: dsa.status,
                createdAt: dsa.created_at,
                approvedAt: dsa.approved_at
            }
        });
    }
    catch (error) {
        res.status(500).json({ status: 'error', message: error.message || 'Failed to check DSA status.' });
    }
};
exports.checkDsaStatus = checkDsaStatus;
