"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BREService = void 0;
const db_1 = __importDefault(require("../config/db"));
const ApplicationModel_1 = require("../user/models/ApplicationModel");
const CustomerModel_1 = require("../user/models/CustomerModel");

class BREService {
    /**
     * Helper to calculate age from DOB
     */
    static calculateAge(dobInput) {
        if (!dobInput) return null;
        let birthDate = null;
        if (dobInput instanceof Date) {
            birthDate = dobInput;
        } else {
            const s = String(dobInput).trim();
            if (s.includes('/')) {
                const parts = s.split('/');
                if (parts.length === 3) {
                    if (parts[0].length === 4) {
                        birthDate = new Date(`${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`);
                    } else {
                        birthDate = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`);
                    }
                }
            } else if (s.includes('-')) {
                const parts = s.split('-');
                if (parts.length === 3) {
                    if (parts[0].length === 4) {
                        birthDate = new Date(s);
                    } else {
                        birthDate = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`);
                    }
                }
            } else {
                birthDate = new Date(s);
            }
        }
        if (!birthDate || isNaN(birthDate.getTime())) return null;
        const year = birthDate.getFullYear();
        if (year < 1920 || year > new Date().getFullYear()) return null;
        const today = new Date();
        let age = today.getFullYear() - year;
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return (age >= 0 && age <= 110) ? age : null;
    }

    /**
     * Check for duplicate identity in users table
     */
    static async checkDuplicateIdentity(customerId) {
        const reasons = [];
        try {
            const customer = await CustomerModel_1.CustomerModel.getById(customerId);
            if (!customer) return reasons;

            // 1. Check Duplicate PAN
            if (customer.pan_number) {
                const [dupPan] = await db_1.default.query(
                    'SELECT id, name, mobile_number as mobile FROM users WHERE pan_number = ? AND id != ? LIMIT 1',
                    [customer.pan_number, customerId]
                );
                if (dupPan && dupPan.length > 0) {
                    reasons.push(`Duplicate PAN: ${customer.pan_number} is already associated with Customer ID ${dupPan[0].id}`);
                }
            }

            // 2. Check Duplicate Email
            if (customer.email) {
                const [dupEmail] = await db_1.default.query(
                    'SELECT id, name FROM users WHERE email = ? AND id != ? LIMIT 1',
                    [customer.email, customerId]
                );
                if (dupEmail && dupEmail.length > 0) {
                    reasons.push(`Duplicate Email: ${customer.email} is already associated with Customer ID ${dupEmail[0].id}`);
                }
            }
        } catch (e) {
            console.warn('[BRE] Duplicate identity check warning:', e.message);
        }
        return reasons;
    }


    /**
     * Check basic eligibility (Age, Salary, Requested Loan)
     */
    static async checkBasicEligibility(customerId, appId = null) {
        const reasons = [];
        try {
            const customer = await CustomerModel_1.CustomerModel.getById(customerId);
            if (!customer) return reasons;

            // 1. Age Rule (19 to 55 years)
            const dobVal = customer.date_of_birth || customer.dob;
            if (dobVal) {
                const age = this.calculateAge(dobVal);
                if (age !== null && (age < 19 || age > 55)) {
                    reasons.push(`[BRE Policy] Applicant age is ${age} years. Policy requires age between 19 and 55 years.`);
                }
            }

            // 2. Minimum Monthly Income Rule (>= ₹70,000)
            if (customer.monthly_income !== null && customer.monthly_income !== undefined) {
                const income = Number(customer.monthly_income);
                if (income < 70000) {
                    reasons.push(`[BRE Policy] Monthly income requirement not met: ₹${income.toLocaleString('en-IN')} is below required minimum threshold of ₹70,000.`);
                }
            }

            // 3. Employment Type Rule (Only Salaried accepted - Self-Employed auto-rejected)
            const empType = String(customer.employment_type || '').toLowerCase().trim();
            const isSal = (empType.includes('salaried') || empType.includes('salary')) && !empType.includes('self');
            const isSelf = empType.includes('self') || empType.includes('business') || empType.includes('freelanc') || empType.includes('propriet');
            if (empType && (!isSal || isSelf)) {
                reasons.push(`[BRE Policy] Employment type is '${customer.employment_type}'. Policy strictly requires Salaried applicants only.`);
            }

            // 4. Application requested amount check
            const app = appId ? await ApplicationModel_1.ApplicationModel.getApplicationById(appId) : await ApplicationModel_1.ApplicationModel.getLatestApplication(customerId);
            if (app && Number(app.requested_amount) > 500000) {
                reasons.push('[BRE Policy] Requested loan amount exceeds maximum unsecured payday limit of ₹5,00,000.');
            }
        } catch (e) {
            console.warn('[BRE] Eligibility check warning:', e.message);
        }
        return reasons;
    }

    /**
     * Process BRE Rules and update Application Status
     */
    static async processAndApplyBRE(customerId, appId = null) {
        try {
            const dupReasons = await this.checkDuplicateIdentity(customerId);
            const eligReasons = await this.checkBasicEligibility(customerId, appId);
            const allReasons = [...dupReasons, ...eligReasons];

            const isEligible = allReasons.length === 0;

            const app = appId ? await ApplicationModel_1.ApplicationModel.getApplicationById(appId) : await ApplicationModel_1.ApplicationModel.getLatestApplication(customerId);
            if (app) {
                if (!isEligible) {
                    await ApplicationModel_1.ApplicationModel.updateApplicationStatus(
                        app.id,
                        'REJECTED',
                        null,
                        `BRE Automated Decision: ${allReasons.join('; ')}`
                    );
                    await ApplicationModel_1.ApplicationModel.updateApplicationDetails(app.id, {
                        rejectionReason: allReasons.join('; ')
                    });
                }
            }

            return {
                isEligible,
                rejectionReasons: allReasons
            };
        } catch (err) {
            console.error('[BRE] Evaluation error:', err);
            return { isEligible: true, rejectionReasons: [] };
        }
    }
}

exports.BREService = BREService;
