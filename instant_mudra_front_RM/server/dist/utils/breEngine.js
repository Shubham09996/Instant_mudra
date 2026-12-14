"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeBreCheck = exports.checkDuplicateDocument = exports.calculateAge = void 0;

const db_1 = __importDefault(require("../config/db"));
const emailService_1 = require("./emailService");
const CustomerModel_1 = require("../user/models/CustomerModel");
const ApplicationModel_1 = require("../user/models/ApplicationModel");
const AuditLogModel_1 = require("../user/models/AuditLogModel");

/**
 * Calculate age in full years from DOB string (supports YYYY-MM-DD, DD-MM-YYYY, or DD/MM/YYYY)
 */
function calculateAge(dobStr) {
    if (!dobStr) return null;
    let birthDate = null;
    if (dobStr instanceof Date) {
        birthDate = dobStr;
    } else {
        const s = String(dobStr).trim();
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

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }
    return age;
}
exports.calculateAge = calculateAge;

/**
 * Check if a sensitive identity document or bank account is already registered under another customer
 */
async function checkDuplicateDocument(customerId, docType, docValue) {
    if (!docValue || !customerId) return null;
    const cleanVal = String(docValue).trim();
    if (!cleanVal) return null;

    try {
        if (docType === 'PAN') {
            const pan = cleanVal.toUpperCase();
            if (pan.length >= 10) {
                const [rows] = await db_1.default.query(
                    'SELECT id, name, mobile_number, email FROM users WHERE UPPER(pan_number) = ? AND id != ? LIMIT 1',
                    [pan, customerId]
                );
                if (rows.length > 0) {
                    return {
                        field: 'pan_number',
                        matchedCustomer: rows[0],
                        reason: `Duplicate PAN Card: PAN ${pan} is already registered with another customer (ID #${rows[0].id})`
                    };
                }
            }
        } else if (docType === 'AADHAAR') {
            const aadhaar = cleanVal.replace(/\D/g, '');
            if (aadhaar.length >= 12) {
                const [rows] = await db_1.default.query(
                    'SELECT id, name, mobile_number, email FROM users WHERE REPLACE(COALESCE(aadhaar_number, ""), " ", "") = ? AND id != ? LIMIT 1',
                    [aadhaar, customerId]
                );
                if (rows.length > 0) {
                    return {
                        field: 'aadhaar_number',
                        matchedCustomer: rows[0],
                        reason: `Duplicate Aadhaar: Aadhaar ${aadhaar.slice(0, 4)}XXXX is already registered with another customer (ID #${rows[0].id})`
                    };
                }
            }
        } else if (docType === 'BANK_ACCOUNT') {
            const acc = cleanVal.replace(/\D/g, '');
            if (acc.length >= 8) {
                const [rows] = await db_1.default.query(
                    'SELECT id, name, mobile_number, email FROM users WHERE account_number = ? AND id != ? LIMIT 1',
                    [acc, customerId]
                );
                if (rows.length > 0) {
                    return {
                        field: 'account_number',
                        matchedCustomer: rows[0],
                        reason: `Duplicate Bank Account: Account number ending in ${acc.slice(-4)} is already registered with another customer (ID #${rows[0].id})`
                    };
                }
            }
        }
    } catch (err) {
        console.warn(`[checkDuplicateDocument] Warning checking ${docType}:`, err.message);
    }
    return null;
}
exports.checkDuplicateDocument = checkDuplicateDocument;

/**
 * Execute Business Rule Engine (BRE) checks on applicant data
 * Rules enforced:
 * 1. Minimum Monthly Salary >= ₹70,000
 * 2. Employment Type: Salaried only (Self-Employed / Business / Freelance rejected)
 * 3. Applicant Age must be between 19 and 55 years
 * 4. Salary Mode must NOT be Cash (Online / Bank Transfer / Cheque only)
 * 5. Document Uniqueness: PAN, Aadhaar, and Disbursal Bank Account must not be duplicates of another user
 * 
 * Note: Enforced internally. The customer completes onboarding smoothly without exposing internal criteria.
 */
async function executeBreCheck(customerId, {
    monthlyIncome,
    salaryMode,
    employmentType,
    dob,
    panNumber,
    aadhaarNumber,
    accountNumber,
    isFinalStep = false
} = {}) {
    if (!customerId) return { passed: true, rejected: false };

    try {
        const customer = await CustomerModel_1.CustomerModel.getById(customerId);
        const effSalary = monthlyIncome !== undefined && monthlyIncome !== null ? Number(monthlyIncome) : (customer?.monthly_income ? Number(customer.monthly_income) : null);
        const effSalaryMode = String(salaryMode || customer?.salary_mode || '').toLowerCase().trim();
        const effEmp = String(employmentType || customer?.employment_type || customer?.company_type || '').toLowerCase().trim();
        const effDob = dob || customer?.dob || customer?.date_of_birth;
        const effPan = panNumber || customer?.pan_number;
        const effAadhaar = aadhaarNumber || customer?.aadhaar_number;
        const effAccount = accountNumber || customer?.account_number;

        let failureReason = null;
        let failureCode = null;

        // 1. Silent Age Limit Check (Eligible Age: 19 to 55 years)
        // Evaluated silently - does not show UI validation errors during application filling.
        // If age is outside 19-55, application is silently marked REJECTED on final submission.
        if (!failureReason && effDob) {
            const age = calculateAge(effDob);
            if (age !== null && !isNaN(age)) {
                if (age < 19 || age > 55) {
                    failureReason = `[BRE Policy] Applicant age is ${age} years. Policy requires age between 19 and 55 years.`;
                    failureCode = 'AGE_CRITERIA_NOT_MET';
                }
            }
        }

        // 2. Minimum Monthly Salary Check (< ₹70,000)
        if (!failureReason && effSalary !== null && !isNaN(effSalary) && effSalary > 0) {
            if (effSalary < 70000) {
                failureReason = `[BRE Policy] Monthly salary ₹${effSalary.toLocaleString('en-IN')} is below the minimum required threshold of ₹70,000.`;
                failureCode = 'SALARY_BELOW_70K';
            }
        }

        // 3. Employment Type Check (Only Salaried accepted)
        if (!failureReason && effEmp) {
            const isSalaried = (effEmp.includes('salaried') || effEmp.includes('salary')) && !effEmp.includes('self');
            const isSelfEmployed = effEmp.includes('self') || effEmp.includes('business') || effEmp.includes('freelanc') || effEmp.includes('propriet');
            if (!isSalaried || isSelfEmployed) {
                failureReason = `[BRE Policy] Employment type is '${customer?.employment_type || employmentType || effEmp}'. Policy strictly requires Salaried applicants only.`;
                failureCode = 'ONLY_SALARIED_ELIGIBLE';
            }
        }

        // 4. Cash Salary Mode Check
        if (!failureReason && effSalaryMode) {
            if (effSalaryMode === 'cash' || effSalaryMode.includes('cash')) {
                failureReason = `[BRE Policy] Cash salary mode is not eligible for lending criteria. Only Online / Bank Transfer / Cheque salary is accepted.`;
                failureCode = 'CASH_SALARY_MODE';
            }
        }

        // 5. Duplicate Document Fraud Checks
        if (!failureReason && effPan) {
            const dupPan = await checkDuplicateDocument(customerId, 'PAN', effPan);
            if (dupPan) {
                failureReason = `[BRE Policy] PAN ${effPan.toUpperCase()} is already registered with another account in our system.`;
                failureCode = 'DUPLICATE_PAN';
            }
        }

        if (!failureReason && effAadhaar) {
            const dupAadhaar = await checkDuplicateDocument(customerId, 'AADHAAR', effAadhaar);
            if (dupAadhaar) {
                failureReason = `[BRE Policy] This Aadhaar number is already registered with another account in our system.`;
                failureCode = 'DUPLICATE_AADHAAR';
            }
        }

        if (!failureReason && effAccount) {
            const dupBank = await checkDuplicateDocument(customerId, 'BANK_ACCOUNT', effAccount);
            if (dupBank) {
                failureReason = `[BRE Policy] This Bank account number is already registered with another account in our system.`;
                failureCode = 'DUPLICATE_BANK_ACCOUNT';
            }
        }

        // If any rule failed -> execute internal automatic rejection workflow
        if (failureReason && (isFinalStep || failureCode.startsWith('DUPLICATE_') || failureCode === 'ONLY_SALARIED_ELIGIBLE' || failureCode === 'SALARY_BELOW_70K' || failureCode === 'AGE_CRITERIA_NOT_MET')) {
            console.warn(`\n⛔ [BRE Auto-Rejection Triggered] Customer #${customerId}`);
            console.warn(`   Rule: ${failureCode}`);
            console.warn(`   Reason: ${failureReason}\n`);

            // Update customer status to REJECTED
            await CustomerModel_1.CustomerModel.updateCustomer(customerId, { status: 'REJECTED' }).catch(() => {});

            // Update latest lead / application in database (strictly verify user_id ownership)
            let latestApp = await ApplicationModel_1.ApplicationModel.getLatestApplication(customerId);
            const ownsLead = Boolean(latestApp && (!latestApp.user_id || Number(latestApp.user_id) === Number(customerId)));
            const safeLeadId = ownsLead ? latestApp.id : null;
            if (safeLeadId) {
                const prevStatus = latestApp.status || 'NEW_LEAD';
                const protectedStages = new Set(['DISBURSED', 'CLOSED', 'SETTLED', 'PRECLOSED', 'ACTIVE']);
                if (!protectedStages.has(String(prevStatus).toUpperCase())) {
                    await db_1.default.query(
                        `UPDATE leads 
                         SET status = 'REJECTED', 
                             rejection_reason = ?, 
                             rejected_by = 'System (BRE Engine)', 
                             rejected_at = NOW() 
                         WHERE id = ? AND (user_id = ? OR user_id IS NULL)
                           AND COALESCE(status, '') NOT IN ('DISBURSED', 'CLOSED', 'SETTLED', 'PRECLOSED', 'ACTIVE')`,
                        [failureReason, safeLeadId, customerId]
                    ).catch(() => {});

                    // Log into panel_logs so Telecaller, Credit, FCU, and Admin see it in Application Logs
                    try {
                        await db_1.default.query(
                            `INSERT INTO panel_logs (
                                lead_id, panel_name, user_name, action, old_status, new_status, remarks, details
                            ) VALUES (?, 'ADMIN', 'System (BRE Engine)', 'BRE_AUTO_REJECTED', ?, 'REJECTED', ?, ?)`,
                            [
                                safeLeadId,
                                prevStatus,
                                failureReason,
                                JSON.stringify({
                                    rule: failureCode,
                                    customerId,
                                    failureReason,
                                    evaluatedAt: new Date().toISOString()
                                })
                            ]
                        );
                    } catch (pErr) {
                        console.warn('[BRE] panel_logs insert note:', pErr.message);
                    }
                }
            }

            // Audit log the rejection event against the customer's actual lead
            await AuditLogModel_1.AuditLogModel.log({
                entityType: 'CUSTOMER',
                entityId: customerId,
                leadId: safeLeadId,
                action: 'BRE_REJECTION',
                newValues: { rule: failureCode, customerId, reason: failureReason, timestamp: new Date().toISOString() }
            }).catch(() => {});

            // Send polite rejection email only at final step (isFinalStep) without revealing specific internal reason to user
            const userEmail = customer?.email || customer?.personal_email;
            if (isFinalStep && userEmail) {
                const customerName = customer?.name || `${customer?.first_name || ''} ${customer?.last_name || ''}`.trim() || 'Applicant';
                const appId = latestApp?.application_number || `FL-${String(customerId).padStart(6, '0')}`;
                const reqAmount = latestApp?.loan_amount || effSalary || 50000;

                // Pass null for rejectionReason so user gets general polite policy rejection
                (0, emailService_1.sendApplicationRejectionEmail)(userEmail, appId, customerName, reqAmount, null, null).catch(err => {
                    console.warn('[BRE Email Error]:', err.message);
                });
            }

            return {
                passed: false,
                rejected: true,
                internalReason: failureReason,
                failureCode,
                message: 'Application recorded' // Strictly do not leak internal rejection reason to applicant
            };
        }

        return { passed: true, rejected: false };
    } catch (error) {
        console.error('[executeBreCheck] Error running BRE rules:', error);
        return { passed: true, rejected: false, errored: true };
    }
}
exports.executeBreCheck = executeBreCheck;
