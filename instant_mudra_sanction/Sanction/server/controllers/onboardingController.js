"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardData = exports.getUserData = exports.saveMetadata = exports.uploadSelfie = exports.saveAadhaarDetails = exports.saveReferenceDetails = exports.saveBankDetails = exports.saveEmploymentDetails = exports.savePersonalDetails = exports.saveBasicDetails = void 0;

const db_1 = __importDefault(require("../config/db"));
const fileUtils_1 = require("../utils/fileUtils");

/**
 * Save Basic Details - Centralized in 'users' and 'leads'
 */
const saveBasicDetails = async (req, res) => {
    try {
        const { userId, employment, salary, loanAmount, purpose, runningLoan, email, officialEmail } = req.body;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        // 1. Update native users table
        await db_1.default.query(`
            UPDATE users 
            SET email = COALESCE(?, email),
                official_email = COALESCE(?, official_email),
                employment_type = COALESCE(?, employment_type),
                monthly_income = COALESCE(?, monthly_income),
                updated_at = NOW()
            WHERE id = ?
        `, [email || null, officialEmail || null, employment || null, salary || 0, userId]);

        // 2. Update or insert lead in native leads table
        const [leadRows] = await db_1.default.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [userId]);
        if (Array.isArray(leadRows) && leadRows.length > 0) {
            await db_1.default.query(`
                UPDATE leads 
                SET requested_amount = ?, loan_purpose = ?, monthly_income = ?
                WHERE id = ?
            `, [loanAmount || 0, purpose || 'Personal Loan', salary || 0, leadRows[0].id]);
        } else {
            const leadNum = `FL-${Math.floor(100000 + Math.random() * 900000)}`;
            await db_1.default.query(`
                INSERT INTO leads (lead_number, user_id, requested_amount, loan_purpose, monthly_income, status, created_at)
                VALUES (?, ?, ?, ?, ?, 'NEW', NOW())
            `, [leadNum, userId, loanAmount || 0, purpose || 'Personal Loan', salary || 0]);
        }

        res.status(200).json({ status: 'success', message: 'Basic details saved successfully' });
    }
    catch (error) {
        console.error('saveBasicDetails error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save basic details', error: error?.message });
    }
};
exports.saveBasicDetails = saveBasicDetails;

/**
 * Save Personal Details - Centralized in 'users'
 */
const savePersonalDetails = async (req, res) => {
    try {
        const { userId, name, father, mother, dob, gender, marital, education, address, city, state, pincode, rent, addressType } = req.body;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        await db_1.default.query(`
            UPDATE users 
            SET name = COALESCE(?, name),
                father_name = ?,
                mother_name = ?,
                date_of_birth = ?,
                gender = ?,
                marital_status = ?,
                education = ?,
                residence_type = ?,
                current_address = ?,
                city = ?,
                state = ?,
                pincode = ?,
                updated_at = NOW()
            WHERE id = ?
        `, [
            name || null,
            father || null,
            mother || null,
            dob || null,
            gender || null,
            marital || null,
            education || null,
            addressType || null,
            address || null,
            city || null,
            state || null,
            pincode || null,
            userId
        ]);

        // Sync name into leads table if present
        if (name) {
            await db_1.default.query(`UPDATE leads SET name = ? WHERE user_id = ?`, [name, userId]);
        }

        res.status(200).json({ status: 'success', message: 'Personal details saved successfully' });
    }
    catch (error) {
        console.error('savePersonalDetails error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save personal details', error: error?.message });
    }
};
exports.savePersonalDetails = savePersonalDetails;

/**
 * Save Employment Details - Centralized in 'users'
 */
const saveEmploymentDetails = async (req, res) => {
    try {
        const { userId, company, companyType, industry, role, salary, email, salaryDate } = req.body;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        await db_1.default.query(`
            UPDATE users 
            SET employer_name = ?,
                company_type = ?,
                industry = ?,
                designation = ?,
                monthly_income = ?,
                official_email = ?,
                salary_date = ?,
                updated_at = NOW()
            WHERE id = ?
        `, [
            company || null,
            companyType || null,
            industry || null,
            role || null,
            salary || 0,
            email || null,
            salaryDate || null,
            userId
        ]);

        if (salary) {
            await db_1.default.query(`UPDATE leads SET monthly_income = ? WHERE user_id = ?`, [salary, userId]);
        }

        res.status(200).json({ status: 'success', message: 'Employment details saved successfully' });
    }
    catch (error) {
        console.error('saveEmploymentDetails error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save employment details', error: error?.message });
    }
};
exports.saveEmploymentDetails = saveEmploymentDetails;

/**
 * Save Bank Details - Centralized in 'users'
 */
const saveBankDetails = async (req, res) => {
    try {
        const { userId, holder, bank, account, ifsc, branch, salaryAccount } = req.body;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        await db_1.default.query(`
            UPDATE users 
            SET account_holder_name = ?,
                bank_name = ?,
                account_number = ?,
                ifsc_code = ?,
                branch_name = ?,
                salary_mode = ?,
                updated_at = NOW()
            WHERE id = ?
        `, [
            holder || null,
            bank || null,
            account || null,
            ifsc || null,
            branch || null,
            salaryAccount === 'yes' ? 'Bank Transfer' : 'Direct Deposit',
            userId
        ]);

        res.status(200).json({ status: 'success', message: 'Bank details saved successfully' });
    }
    catch (error) {
        console.error('saveBankDetails error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save bank details', error: error?.message });
    }
};
exports.saveBankDetails = saveBankDetails;

/**
 * Save Reference Details - Centralized in 'users'
 */
const saveReferenceDetails = async (req, res) => {
    try {
        const { userId, references } = req.body;
        if (!userId || !Array.isArray(references)) {
            res.status(400).json({ status: 'error', message: 'userId and references array are required' });
            return;
        }

        const ref1 = references[0] || {};
        const ref2 = references[1] || {};

        await db_1.default.query(`
            UPDATE users 
            SET reference1_name = ?,
                reference1_phone = ?,
                reference1_relation = ?,
                reference2_name = ?,
                reference2_phone = ?,
                reference2_relation = ?,
                updated_at = NOW()
            WHERE id = ?
        `, [
            ref1.name || null,
            ref1.mobile || null,
            ref1.relationship || null,
            ref2.name || null,
            ref2.mobile || null,
            ref2.relationship || null,
            userId
        ]);

        res.status(200).json({ status: 'success', message: 'Reference details saved successfully' });
    }
    catch (error) {
        console.error('saveReferenceDetails error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save reference details', error: error?.message });
    }
};
exports.saveReferenceDetails = saveReferenceDetails;

/**
 * Save Aadhaar Details - Centralized in 'users'
 */
const saveAadhaarDetails = async (req, res) => {
    try {
        const { userId, aadhaarNumber } = req.body;
        if (!userId || !aadhaarNumber) {
            res.status(400).json({ status: 'error', message: 'userId and aadhaarNumber are required' });
            return;
        }

        await db_1.default.query(`
            UPDATE users 
            SET aadhaar_number = ?,
                updated_at = NOW()
            WHERE id = ?
        `, [aadhaarNumber, userId]);

        res.status(200).json({ status: 'success', message: 'Aadhaar details saved successfully' });
    }
    catch (error) {
        console.error('saveAadhaarDetails error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save Aadhaar details', error: error?.message });
    }
};
exports.saveAadhaarDetails = saveAadhaarDetails;

/**
 * Upload Selfie - Centralized in 'users.selfie_url' and 'customer_documents'
 */
const uploadSelfie = async (req, res) => {
    try {
        const { userId, imageBase64 } = req.body;
        if (!userId || !imageBase64) {
            res.status(400).json({ status: 'error', message: 'userId and imageBase64 are required' });
            return;
        }

        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');
        const fileName = (0, fileUtils_1.generateUnifiedFilename)(userId, 'selfie', 'selfie.jpg');
        
        let finalPath = `/customer_documents/${fileName}`;
        try {
            const cloudRes = await (0, cloudinary_service_1.uploadBufferToCloudinary)(buffer, {
                folder: 'friendlysalary_documents/selfies',
                publicId: `${userId}_selfie_${Date.now()}`,
                resourceType: 'image'
            });
            if (cloudRes?.secureUrl) {
                finalPath = cloudRes.secureUrl;
            }
        }
        catch (cErr) {
            console.warn('[uploadSelfie] Cloudinary upload note:', cErr?.message);
        }

        // Update centralized users table
        await db_1.default.query(`UPDATE users SET selfie_url = ?, updated_at = NOW() WHERE id = ?`, [finalPath, userId]);

        // Insert into customer_documents table
        try {
            await db_1.default.query(`
                INSERT INTO customer_documents (user_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_by, panel_source, created_at)
                VALUES (?, 'SELFIE', ?, ?, ?, 'image/jpeg', 'Customer', 'CUSTOMER_PORTAL', CURRENT_TIMESTAMP)
            `, [userId, fileName, finalPath, buffer.length]);
        } catch (docErr) {
            console.warn('[uploadSelfie] customer_documents insert note:', docErr?.message);
        }

        res.status(200).json({ status: 'success', message: 'Selfie uploaded successfully', path: finalPath, secureUrl: finalPath });
    }
    catch (error) {
        console.error('uploadSelfie error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to upload selfie', error: error?.message });
    }
};
exports.uploadSelfie = uploadSelfie;

/**
 * Save Metadata - Centralized in 'users'
 */
const saveMetadata = async (req, res) => {
    try {
        const { userId, ipAddress, browserInfo, deviceType, deviceModel, latitude, longitude } = req.body;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        await db_1.default.query(`
            UPDATE users 
            SET ip_address = COALESCE(?, ip_address),
                browser = COALESCE(?, browser),
                device_type = COALESCE(?, device_type),
                device_model = COALESCE(?, device_model),
                latitude = COALESCE(?, latitude),
                longitude = COALESCE(?, longitude),
                updated_at = NOW()
            WHERE id = ?
        `, [ipAddress || null, browserInfo || null, deviceType || null, deviceModel || null, latitude || null, longitude || null, userId]);

        // Update lead status to IN_REVIEW
        await db_1.default.query(`UPDATE leads SET status = 'IN_REVIEW' WHERE user_id = ? AND status = 'NEW'`, [userId]);

        res.status(200).json({ status: 'success', message: 'Metadata saved successfully' });
    }
    catch (error) {
        console.error('saveMetadata error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to save metadata', error: error?.message });
    }
};
exports.saveMetadata = saveMetadata;

/**
 * Get User Data - Live from 'users'
 */
const getUserData = async (req, res) => {
    try {
        const { userId } = req.params;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        const [rows] = await db_1.default.query('SELECT pan_data, aadhaar_data, pan_number, aadhaar_number FROM users WHERE id = ? LIMIT 1', [userId]);
        let panData = null;
        let aadhaarData = null;
        if (Array.isArray(rows) && rows.length > 0) {
            const u = rows[0];
            if (u.pan_data) {
                try { panData = typeof u.pan_data === 'string' ? JSON.parse(u.pan_data) : u.pan_data; } catch (e) { }
            }
            if (u.aadhaar_data) {
                try { aadhaarData = typeof u.aadhaar_data === 'string' ? JSON.parse(u.aadhaar_data) : u.aadhaar_data; } catch (e) { }
            }
        }

        res.status(200).json({
            status: 'success',
            data: {
                pan: panData,
                aadhaar: aadhaarData
            }
        });
    }
    catch (error) {
        console.error('getUserData error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch user data' });
    }
};
exports.getUserData = getUserData;

/**
 * Get Dashboard Data - Live from 'leads' and 'users'
 */
const getDashboardData = async (req, res) => {
    try {
        const { userId } = req.params;
        if (!userId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }

        const [leads] = await db_1.default.query('SELECT * FROM leads WHERE user_id = ? ORDER BY id DESC', [userId]);
        const [users] = await db_1.default.query('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
        const user = Array.isArray(users) && users.length > 0 ? users[0] : {};

        const activeLoans = (Array.isArray(leads) ? leads : []).map((lead) => {
            const amount = Number(lead.approved_amount || lead.requested_amount) || 0;
            const interestRate = 8.5;
            const tenureDays = 30;
            const interestAmount = amount > 0 ? (amount * (interestRate / 100)) * (tenureDays / 365) : 0;
            const totalRepayment = Math.round(amount + interestAmount);
            const createdAt = new Date(lead.created_at || new Date());
            const nextRepaymentDate = new Date(createdAt);
            nextRepaymentDate.setDate(nextRepaymentDate.getDate() + 30);

            return {
                id: lead.lead_number || `FL-${String(lead.id).padStart(3, '0')}`,
                amount: amount,
                disbursedDate: createdAt.toISOString(),
                repaymentDate: nextRepaymentDate.toISOString(),
                repaymentAmount: totalRepayment,
                outstandingBalance: totalRepayment,
                tenureTotal: tenureDays,
                tenurePaid: 0,
                status: lead.status || 'active',
                isOverdue: false,
                purpose: lead.loan_purpose || 'Personal Use',
                appStatus: lead.status
            };
        });

        const dashboardData = {
            applicantName: user.name || [user.first_name, user.last_name].filter(Boolean).join(' ') || 'User',
            email: user.email || user.mobile_number || 'No Email',
            activeLoans,
            closedLoans: []
        };
        res.status(200).json({ status: 'success', data: dashboardData });
    }
    catch (error) {
        console.error('getDashboardData error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch dashboard data' });
    }
};
exports.getDashboardData = getDashboardData;
