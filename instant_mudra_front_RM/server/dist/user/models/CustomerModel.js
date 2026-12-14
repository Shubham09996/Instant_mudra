"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));
function safeDateForDb(dob) {
    if (!dob)
        return null;
    if (dob instanceof Date) {
        if (isNaN(dob.getTime()))
            return null;
        return dob.toISOString().split('T')[0];
    }
    const str = String(dob).trim();
    if (!str || str === '0' || str === '0000-00-00' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') {
        return null;
    }
    const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (ddmmyyyy) {
        return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    }
    const yyyymmdd = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (yyyymmdd) {
        return `${yyyymmdd[1]}-${yyyymmdd[2].padStart(2, '0')}-${yyyymmdd[3].padStart(2, '0')}`;
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
    }
    return null;
}
class CustomerModel {
    /**
     * Get customer by mobile number (checks users table)
     */
    static async getByMobile(mobile) {
        if (!mobile)
            return null;
        const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
        if (!cleanMobile || cleanMobile.length !== 10)
            return null;
        const [rows] = await db_1.default.query('SELECT * FROM users WHERE mobile_number = ? OR phone = ? OR mobile_number LIKE ? LIMIT 1', [cleanMobile, cleanMobile, `%${cleanMobile}`]);
        if (rows.length > 0) {
            const u = rows[0];
            const nameParts = (u.name || '').trim().split(' ');
            return {
                ...u,
                customer_id: u.id,
                first_name: nameParts[0] || u.name || 'Applicant',
                last_name: nameParts.slice(1).join(' ') || '',
                mobile: u.mobile_number || u.phone
            };
        }
        // Also check leads table
        const [leadRows] = await db_1.default.query('SELECT * FROM leads WHERE mobile = ? OR mobile LIKE ? LIMIT 1', [cleanMobile, `%${cleanMobile}`]);
        if (leadRows.length > 0) {
            const l = leadRows[0];
            const nameParts = (l.name || '').trim().split(' ');
            return {
                ...l,
                id: l.user_id || l.id,
                customer_id: l.user_id || l.id,
                first_name: nameParts[0] || 'Applicant',
                last_name: nameParts.slice(1).join(' ') || '',
                mobile: l.mobile,
                phone: l.mobile,
                mobile_number: l.mobile,
                email: l.email,
                status: l.status
            };
        }
        return null;
    }
    /**
     * Get customer by internal ID (from users table)
     */
    static async getById(customerId) {
        if (!customerId)
            return null;
        const [rows] = await db_1.default.query('SELECT * FROM users WHERE id = ? LIMIT 1', [customerId]);
        if (rows.length === 0)
            return null;
        const u = rows[0];
        const nameParts = (u.name || '').trim().split(' ');
        return {
            ...u,
            customer_id: u.id,
            first_name: nameParts[0] || u.name || 'Applicant',
            last_name: nameParts.slice(1).join(' ') || '',
            mobile: u.mobile_number || u.phone
        };
    }
    /**
     * Alias for getById for consistency
     */
    static async getCustomerById(customerId) {
        return this.getById(customerId);
    }
    /**
     * Get customer by Email address
     */
    static async getByEmail(email) {
        if (!email)
            return null;
        const cleanEmail = String(email).trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@'))
            return null;
        const [rows] = await db_1.default.query('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1', [cleanEmail]);
        if (rows.length > 0) {
            const u = rows[0];
            const nameParts = (u.name || '').trim().split(' ');
            return {
                ...u,
                customer_id: u.id,
                first_name: nameParts[0] || u.name || 'Applicant',
                last_name: nameParts.slice(1).join(' ') || '',
                mobile: u.mobile_number || u.phone
            };
        }
        const [leadRows] = await db_1.default.query('SELECT * FROM leads WHERE LOWER(email) = ? LIMIT 1', [cleanEmail]);
        if (leadRows.length > 0) {
            const l = leadRows[0];
            const nameParts = (l.name || '').trim().split(' ');
            return {
                ...l,
                id: l.user_id || l.id,
                customer_id: l.user_id || l.id,
                first_name: nameParts[0] || 'Applicant',
                last_name: nameParts.slice(1).join(' ') || '',
                mobile: l.mobile,
                phone: l.mobile,
                mobile_number: l.mobile,
                email: l.email,
                status: l.status
            };
        }
        return null;
    }
    /**
     * Get customer by Identifier (ID, mobile, or email)
     */
    static async getByIdentifier(identifier) {
        if (!identifier)
            return null;
        const clean = String(identifier).trim();
        if (clean.includes('@')) {
            return this.getByEmail(clean);
        }
        const cleanMobile = clean.replace(/\D/g, '').slice(-10);
        const [rows] = await db_1.default.query('SELECT * FROM users WHERE id = ? OR (mobile_number = ? AND ? != "") OR (phone = ? AND ? != "") OR LOWER(email) = ? LIMIT 1', [clean, cleanMobile, cleanMobile, cleanMobile, cleanMobile, clean.toLowerCase()]);
        if (rows.length > 0) {
            const u = rows[0];
            const nameParts = (u.name || '').trim().split(' ');
            return {
                ...u,
                customer_id: u.id,
                first_name: nameParts[0] || u.name || 'Applicant',
                last_name: nameParts.slice(1).join(' ') || '',
                mobile: u.mobile_number || u.phone
            };
        }
        // Also check leads table by mobile or email
        const [leadRows] = await db_1.default.query('SELECT * FROM leads WHERE (? != "" AND (mobile = ? OR mobile LIKE ?)) OR LOWER(email) = ? LIMIT 1', [cleanMobile, cleanMobile, `%${cleanMobile}`, clean.toLowerCase()]);
        if (leadRows.length > 0) {
            const l = leadRows[0];
            const nameParts = (l.name || '').trim().split(' ');
            return {
                ...l,
                id: l.user_id || l.id,
                customer_id: l.user_id || l.id,
                first_name: nameParts[0] || 'Applicant',
                last_name: nameParts.slice(1).join(' ') || '',
                mobile: l.mobile,
                phone: l.mobile,
                mobile_number: l.mobile,
                email: l.email,
                status: l.status
            };
        }
        return null;
    }
    /**
     * Create a new customer record in users table
     */
    static async createCustomer(data) {
        const cleanMobile = String(data.mobile || data.mobile_number || data.phone || '').replace(/\D/g, '').slice(-10);
        const fullName = data.name || `${data.firstName || ''} ${data.lastName || ''}`.trim() || 'Applicant';
        const [result] = await db_1.default.query(`INSERT INTO users (
                name, mobile_number, email, phone, pan_number, aadhaar_number,
                monthly_income, employer_name, salary_mode, residence_type, residence_since, status,
                device_model, device_type, browser, ip_address, user_agent
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                name = VALUES(name),
                pan_number = COALESCE(VALUES(pan_number), pan_number),
                monthly_income = COALESCE(VALUES(monthly_income), monthly_income),
                employer_name = COALESCE(VALUES(employer_name), employer_name),
                salary_mode = COALESCE(VALUES(salary_mode), salary_mode),
                residence_type = COALESCE(VALUES(residence_type), residence_type),
                residence_since = COALESCE(VALUES(residence_since), residence_since),
                ip_address = COALESCE(VALUES(ip_address), ip_address),
                device_model = COALESCE(VALUES(device_model), device_model),
                browser = COALESCE(VALUES(browser), browser)`, [
            fullName,
            cleanMobile || null,
            data.email ? String(data.email).trim().toLowerCase() : null,
            cleanMobile || null,
            data.panNumber || data.pan_number || null,
            data.aadhaarNumber || data.aadhaar_number || data.aadhaarLast4 || null,
            data.monthlyIncome || data.monthly_income || null,
            data.employerName || data.employer_name || null,
            data.salaryMode || data.salary_mode || null,
            data.residenceType || data.residence_type || null,
            data.residenceSince || data.residence_since || null,
            data.status || 'ACTIVE',
            data.deviceModel || data.device_model || null,
            data.deviceType || data.device_type || null,
            data.browser || data.browserInfo || null,
            data.ipAddress || data.ip_address || data.ip || null,
            data.userAgent || data.user_agent || null
        ]);
        let insertId = result.insertId;
        if (!insertId && cleanMobile) {
            const existing = await CustomerModel.getByMobile(cleanMobile);
            insertId = existing?.id;
        }
        return { id: insertId, customer_id: insertId, customerCode: `CUST-${insertId}` };
    }
    /**
     * Update customer profile info in users table
     */
    static async updateCustomer(customerId, data) {
        if (!customerId || !data)
            return;
        const fields = [];
        const params = [];
        const addField = (col, val) => {
            if (val !== undefined) {
                fields.push(`${col} = ?`);
                params.push(val);
            }
        };
        if (data.name !== undefined) {
            addField('name', data.name);
        }
        else if (data.firstName !== undefined || data.lastName !== undefined) {
            const fullName = `${data.firstName || ''} ${data.lastName || ''}`.trim();
            if (fullName)
                addField('name', fullName);
        }
        addField('first_name', data.firstName || data.first_name);
        addField('last_name', data.lastName || data.last_name);
        addField('gender', data.gender ? String(data.gender).toUpperCase() : undefined);
        if (data.dateOfBirth || data.dob || data.date_of_birth) {
            addField('date_of_birth', safeDateForDb(data.dateOfBirth || data.dob || data.date_of_birth));
        }
        if (data.mobile || data.mobile_number || data.phone || data.mobileNumber) {
            const cleanMob = String(data.mobile || data.mobile_number || data.phone || data.mobileNumber).replace(/\D/g, '').slice(-10);
            if (cleanMob && cleanMob.length === 10) {
                addField('mobile_number', cleanMob);
                addField('phone', cleanMob);
            }
        }
        if (data.alternateMobile || data.alternate_mobile || data.alternateNumber || data.alternate_number || data.alternatePhone || data.alternate_phone) {
            const rawAlt = data.alternateMobile || data.alternate_mobile || data.alternateNumber || data.alternate_number || data.alternatePhone || data.alternate_phone;
            const cleanAlt = String(rawAlt).replace(/\D/g, '').slice(-10);
            if (cleanAlt) {
                addField('alternate_mobile', cleanAlt);
            }
        }
        if (data.isWhatsapp !== undefined || data.is_whatsapp !== undefined) {
            const val = (data.isWhatsapp === true || data.isWhatsapp === 1 || data.isWhatsapp === '1' || data.is_whatsapp === true || data.is_whatsapp === 1 || data.is_whatsapp === '1') ? 1 : 0;
            addField('is_whatsapp', val);
        }
        if (data.whatsappNumber || data.whatsapp_number) {
            const cleanWp = String(data.whatsappNumber || data.whatsapp_number).replace(/\D/g, '').slice(-10);
            if (cleanWp) {
                addField('whatsapp_number', cleanWp);
            }
        }
        addField('pan_number', data.panNumber || data.pan_number ? String(data.panNumber || data.pan_number).toUpperCase() : undefined);
        addField('aadhaar_number', data.aadhaarNumber || data.aadhaar_number || data.aadhaarLast4);
        addField('city', data.city);
        addField('state', data.state);
        addField('pincode', data.pincode);
        addField('current_address', data.currentAddress || data.current_address || data.rentedAddress || data.rented_address || data.addressLine1 || data.address || data.fullAddress);
        addField('work_address', data.workAddress || data.work_address || data.officeAddress || data.office_address || data.workplaceAddress);
        addField('work_city', data.workCity || data.work_city || data.officeCity || data.office_city);
        addField('work_state', data.workState || data.work_state || data.officeState || data.office_state);
        addField('employment_type', data.employmentType || data.employment_type || data.employment);
        addField('monthly_income', data.monthlyIncome || data.monthly_income || data.salary);
        addField('employer_name', data.employerName || data.employer_name || data.companyName || data.company);
        addField('company_type', data.companyType || data.company_type);
        addField('industry', data.industry);
        addField('designation', data.designation);
        addField('official_email', data.officialEmail || data.official_email);
        addField('salary_date', data.salaryDate || data.salary_date);
        addField('salary_mode', data.salaryMode || data.salary_mode);
        addField('bank_name', data.bankName || data.bank_name || data.bank);
        addField('account_number', data.accountNumber || data.account_number || data.account);
        addField('ifsc_code', data.ifscCode || data.ifsc_code || data.ifsc);
        addField('account_holder_name', data.accountHolderName || data.account_holder_name || data.holder);
        addField('branch_name', data.branchName || data.branch_name || data.branch);
        addField('father_name', data.fatherName || data.father_name);
        addField('mother_name', data.motherName || data.mother_name);
        addField('marital_status', data.maritalStatus || data.marital_status);
        addField('religion', data.religion);
        addField('education', data.education || data.qualification);
        addField('residence_type', data.residenceType || data.residence_type || data.residence);
        addField('residence_since', data.residenceSince || data.residence_since);
        addField('uan', data.uan);
        if (data.panData !== undefined || data.pan_data !== undefined) {
            const raw = data.panData || data.pan_data;
            addField('pan_data', typeof raw === 'object' ? JSON.stringify(raw) : raw);
        }
        if (data.aadhaarData !== undefined || data.aadhaar_data !== undefined) {
            const raw = data.aadhaarData || data.aadhaar_data;
            addField('aadhaar_data', typeof raw === 'object' ? JSON.stringify(raw) : raw);
        }
        addField('aadhaar_name', data.aadhaarName || data.aadhaar_name);
        addField('care_of', data.careOf || data.care_of);
        if (data.uanData !== undefined || data.uan_data !== undefined) {
            const raw = data.uanData || data.uan_data;
            addField('uan_data', typeof raw === 'object' ? JSON.stringify(raw) : raw);
        }
        addField('selfie_url', data.selfieUrl || data.selfie_url || data.image || data.imageBase64);
        addField('latitude', data.latitude || data.lat);
        addField('longitude', data.longitude || data.lng || data.long);
        addField('reference1_name', data.reference1Name || data.reference1_name);
        addField('reference1_phone', data.reference1Phone || data.reference1_phone);
        addField('reference1_relation', data.reference1Relation || data.reference1_relation);
        addField('reference1_dob', data.reference1Dob || data.reference1_dob);
        addField('reference1_age', data.reference1Age || data.reference1_age);
        addField('reference1_gender', data.reference1Gender || data.reference1_gender);
        addField('reference1_pan', data.reference1Pan || data.reference1_pan);
        addField('reference1_email', data.reference1Email || data.reference1_email);
        addField('reference1_address', data.reference1Address || data.reference1_address);
        addField('reference1_loan_id', data.reference1LoanId || data.reference1_loan_id);
        addField('reference1_score', data.reference1Score || data.reference1_score);
        addField('reference1_api_response', data.reference1ApiResponse || data.reference1_api_response);
        addField('reference1_status', data.reference1Status || data.reference1_status);
        addField('reference2_name', data.reference2Name || data.reference2_name);
        addField('reference2_phone', data.reference2Phone || data.reference2_phone);
        addField('reference2_relation', data.reference2Relation || data.reference2_relation);
        addField('reference2_dob', data.reference2Dob || data.reference2_dob);
        addField('reference2_age', data.reference2Age || data.reference2_age);
        addField('reference2_gender', data.reference2Gender || data.reference2_gender);
        addField('reference2_pan', data.reference2Pan || data.reference2_pan);
        addField('reference2_email', data.reference2Email || data.reference2_email);
        addField('reference2_address', data.reference2Address || data.reference2_address);
        addField('reference2_loan_id', data.reference2LoanId || data.reference2_loan_id);
        addField('reference2_score', data.reference2Score || data.reference2_score);
        addField('reference2_api_response', data.reference2ApiResponse || data.reference2_api_response);
        addField('reference2_status', data.reference2Status || data.reference2_status);
        addField('reference3_name', data.reference3Name || data.reference3_name);
        addField('reference3_phone', data.reference3Phone || data.reference3_phone);
        addField('reference3_relation', data.reference3Relation || data.reference3_relation);
        addField('reference3_dob', data.reference3Dob || data.reference3_dob);
        addField('reference3_age', data.reference3Age || data.reference3_age);
        addField('reference3_gender', data.reference3Gender || data.reference3_gender);
        addField('reference3_pan', data.reference3Pan || data.reference3_pan);
        addField('reference3_email', data.reference3Email || data.reference3_email);
        addField('reference3_address', data.reference3Address || data.reference3_address);
        addField('reference3_loan_id', data.reference3LoanId || data.reference3_loan_id);
        addField('reference3_score', data.reference3Score || data.reference3_score);
        addField('reference3_api_response', data.reference3ApiResponse || data.reference3_api_response);
        addField('reference3_status', data.reference3Status || data.reference3_status);
        addField('reference4_name', data.reference4Name || data.reference4_name);
        addField('reference4_phone', data.reference4Phone || data.reference4_phone);
        addField('reference4_relation', data.reference4Relation || data.reference4_relation);
        addField('reference4_dob', data.reference4Dob || data.reference4_dob);
        addField('reference4_age', data.reference4Age || data.reference4_age);
        addField('reference4_gender', data.reference4Gender || data.reference4_gender);
        addField('reference4_pan', data.reference4Pan || data.reference4_pan);
        addField('reference4_email', data.reference4Email || data.reference4_email);
        addField('reference4_address', data.reference4Address || data.reference4_address);
        addField('reference4_loan_id', data.reference4LoanId || data.reference4_loan_id);
        addField('reference4_score', data.reference4Score || data.reference4_score);
        addField('reference4_api_response', data.reference4ApiResponse || data.reference4_api_response);
        addField('reference4_status', data.reference4Status || data.reference4_status);
        if (data.mobilePrefillData !== undefined || data.mobile_prefill_data !== undefined) {
            const raw = data.mobilePrefillData || data.mobile_prefill_data;
            addField('mobile_prefill_data', typeof raw === 'object' ? JSON.stringify(raw) : raw);
        }
        addField('device_model', data.deviceModel || data.device_model || data.device);
        addField('device_type', data.deviceType || data.device_type);
        addField('browser', data.browser || data.browserInfo || data.browser_info);
        addField('ip_address', data.ipAddress || data.ip_address || data.ip);
        if (data.onboarding_completed !== undefined || data.onboardingCompleted !== undefined) {
            addField('onboarding_completed', (data.onboarding_completed || data.onboardingCompleted) ? 1 : 0);
        }
        if (data.telecaller_stage || data.telecallerStage) {
            addField('telecaller_stage', data.telecaller_stage || data.telecallerStage);
        }
        if (data.status !== undefined && data.status !== null) {
            const validUserStatuses = ['ACTIVE', 'INACTIVE', 'BLOCKED'];
            const uStatus = String(data.status).toUpperCase().trim();
            if (validUserStatuses.includes(uStatus)) {
                addField('status', uStatus);
            }
            else if (uStatus === 'COMPLETED' || uStatus === 'ONBOARDING_COMPLETED') {
                addField('status', 'ACTIVE');
            }
            else {
                addField('status', data.status);
            }
        }
        if (fields.length === 0)
            return;
        params.push(customerId);
        await db_1.default.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
        // Sync relevant fields to leads table
        try {
            const leadSyncFields = [];
            const leadSyncParams = [];
            if (data.name || data.firstName || data.lastName) {
                const fullName = data.name || `${data.firstName || ''} ${data.lastName || ''}`.trim();
                if (fullName) {
                    leadSyncFields.push('name = ?');
                    leadSyncParams.push(fullName);
                }
            }
            if (data.email) {
                leadSyncFields.push('email = ?');
                leadSyncParams.push(String(data.email).trim().toLowerCase());
            }
            if (data.mobile || data.mobile_number || data.phone) {
                const mob = String(data.mobile || data.mobile_number || data.phone).replace(/\D/g, '').slice(-10);
                if (mob) {
                    leadSyncFields.push('mobile = ?');
                    leadSyncParams.push(mob);
                }
            }
            if (data.panNumber || data.pan_number) {
                leadSyncFields.push('pan_number = ?');
                leadSyncParams.push(String(data.panNumber || data.pan_number).toUpperCase());
            }
            if (data.monthlyIncome || data.monthly_income || data.salary) {
                leadSyncFields.push('monthly_income = ?');
                leadSyncParams.push(Number(data.monthlyIncome || data.monthly_income || data.salary));
            }
            if (data.residenceSince || data.residence_since) {
                leadSyncFields.push('residence_since = ?');
                leadSyncParams.push(data.residenceSince || data.residence_since);
            }
            if (data.alternateMobile || data.alternate_mobile || data.alternateNumber || data.alternate_number) {
                const altMob = String(data.alternateMobile || data.alternate_mobile || data.alternateNumber || data.alternate_number).replace(/\D/g, '').slice(-10);
                if (altMob) {
                    leadSyncFields.push('alternate_mobile = ?');
                    leadSyncParams.push(altMob);
                }
            }
            if (data.isWhatsapp !== undefined || data.is_whatsapp !== undefined) {
                const val = (data.isWhatsapp === true || data.isWhatsapp === 1 || data.isWhatsapp === '1' || data.is_whatsapp === true || data.is_whatsapp === 1 || data.is_whatsapp === '1') ? 1 : 0;
                leadSyncFields.push('is_whatsapp = ?');
                leadSyncParams.push(val);
            }
            if (data.whatsappNumber || data.whatsapp_number) {
                const wp = String(data.whatsappNumber || data.whatsapp_number).replace(/\D/g, '').slice(-10);
                if (wp) {
                    leadSyncFields.push('whatsapp_number = ?');
                    leadSyncParams.push(wp);
                }
            }
            if (leadSyncFields.length > 0) {
                leadSyncParams.push(customerId);
                await db_1.default.query(`UPDATE leads SET ${leadSyncFields.join(', ')} WHERE user_id = ?`, leadSyncParams);
            }
        }
        catch (_) { }
    }
    /**
     * Save/Update customer address
     */
    static async saveAddress(customerId, addressData) {
        if (!customerId || !addressData)
            return customerId;
        if (addressData.addressType === 'OFFICE' || addressData.type === 'OFFICE') {
            await CustomerModel.updateCustomer(customerId, {
                workAddress: addressData.addressLine1 || addressData.address || addressData.workAddress || addressData.fullAddress,
                workCity: addressData.city || addressData.workCity,
                workState: addressData.state || addressData.workState
            });
            return customerId;
        }
        await CustomerModel.updateCustomer(customerId, {
            city: addressData.city,
            state: addressData.state,
            pincode: addressData.pincode,
            currentAddress: addressData.addressLine1 || addressData.address || addressData.fullAddress,
            residence_since: addressData.residenceSince || addressData.residence_since
        });
        return customerId;
    }
    /**
     * Get addresses for a customer
     */
    static async getAddresses(customerId) {
        if (!customerId)
            return [];
        const [rows] = await db_1.default.query('SELECT city, state, pincode, current_address FROM users WHERE id = ? LIMIT 1', [customerId]);
        return rows || [];
    }
    /**
     * Customer reference contacts
     */
    static async addContact(customerId, contactData) {
        if (!customerId || !contactData)
            return 1;
        try {
            const [rows] = await db_1.default.query('SELECT reference1_name FROM users WHERE id = ? LIMIT 1', [customerId]);
            if (!rows || rows.length === 0)
                return 1;
            if (!rows[0].reference1_name) {
                await CustomerModel.updateCustomer(customerId, {
                    reference1_name: contactData.name || contactData.referenceName,
                    reference1_phone: contactData.phone || contactData.mobile,
                    reference1_relation: contactData.relationship || contactData.relation
                });
            }
            else {
                await CustomerModel.updateCustomer(customerId, {
                    reference2_name: contactData.name || contactData.referenceName,
                    reference2_phone: contactData.phone || contactData.mobile,
                    reference2_relation: contactData.relationship || contactData.relation
                });
            }
        }
        catch (e) {
            console.warn('[CustomerModel] addContact warning:', e.message);
        }
        return 1;
    }
    static async getContacts(customerId) {
        if (!customerId)
            return [];
        const [rows] = await db_1.default.query('SELECT reference1_name, reference1_phone, reference1_relation, reference2_name, reference2_phone, reference2_relation FROM users WHERE id = ? LIMIT 1', [customerId]);
        return rows || [];
    }
    static async deleteContact(customerId, contactId) {
        return true;
    }
}
exports.CustomerModel = CustomerModel;
