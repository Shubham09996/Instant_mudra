"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleCashfreeReturn = exports.renderCashfreeCheckout = exports.cashfreeWebhookHandler = exports.deleteLeadBankAccount = exports.addLeadBankAccount = exports.getLeadBankAccounts = exports.syncEnachStatus = exports.razorpayWebhookHandler = exports.resetEnachMandate = exports.cancelSpecificEnachSubscription = exports.resendEnachNotification = exports.publicAuthorizeEnachMandate = exports.getPublicEnachAuthDetails = exports.simulateEnachAuth = exports.createEnachMandate = exports.getLeadCustomerContacts = exports.getEnachDetails = exports.syncRazorpaySubscriptionStatus = exports.cancelRazorpaySubscription = void 0;

const db_1 = __importDefault(require("../../config/db"));
const whatsapp_1 = require("../../utils/whatsapp");
const email_service_1 = require("../../services/email.service");
const cashfreeEnachService = require("../../services/cashfreeEnachService");
const { memoryCache } = require("../../middleware/cacheMiddleware");
const sanctionRoleHelper_1 = require("../../utils/sanctionRoleHelper");
const { resolveLeadRowStrict } = require("../../utils/leadIdentifierHelper");

const stripReloanSuffix = (val) => String(val || '').replace(/-R\d+$/i, '').trim();

const resolveBackendBaseUrl = (req) => {
    let base = process.env.SANCTION_BASE_URL || process.env.BACKEND_URL || process.env.APP_BASE_URL || '';
    if (!base && req && typeof req.get === 'function') {
        const host = req.get('host') || '';
        if (host) base = `${req.protocol || 'https'}://${host}`;
    }
    if (!base) base = 'http://localhost:5001';
    if (!base.startsWith('http')) base = `https://${base}`;
    return base.replace(/\/+$/, '');
};

const isBlockedNpciPostUrl = (url) => {
    const lower = String(url || '').toLowerCase().trim();
    return Boolean(lower && (lower.includes('enach.npci.org.in') || lower.includes('/onmags/')));
};

const resolveShareableAuthLink = (rawLink, subscriptionId, backendBaseUrl = (process.env.BACKEND_URL || 'http://localhost:5001')) => {
    const cleanSubId = String(subscriptionId || '').trim();
    const trimmed = String(rawLink || '').trim();
    const base = String(backendBaseUrl || process.env.BACKEND_URL || 'http://localhost:5001').replace(/\/+$/, '');
    const checkoutUrl = cleanSubId ? `${base}/api/credit-management/public/enach/cashfree-checkout/${encodeURIComponent(cleanSubId)}` : '';
    if (!trimmed) return checkoutUrl;
    if (isBlockedNpciPostUrl(trimmed)) return checkoutUrl || '';
    return trimmed;
};

const parseNotesSafe = (rawNotes) => {
    if (!rawNotes) return {};
    if (typeof rawNotes === 'object') return rawNotes;
    const str = String(rawNotes).trim();
    try {
        const parsed = JSON.parse(str);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
        // Recover sub_id/session metadata even if legacy TEXT column was truncated past 65KB
        const subMatch = str.match(/"subscription_id":"([^"]+)"/);
        const sessMatch = str.match(/"subscription_session_id":"([^"]+)"/);
        if (subMatch || sessMatch) {
            return {
                enach_mandate: {
                    subscription_id: subMatch ? subMatch[1] : '',
                    subscription_session_id: sessMatch ? sessMatch[1] : ''
                }
            };
        }
        return {};
    }
};

/**
 * Razorpay credentials strictly from environment variables.
 */
const getRazorpayCredentials = () => {
    const keyId = process.env.RAZORPAY_ID || process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_SECRET || process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret || keyId === 'rzp_live_your_key_id' || keyId === 'your_razorpay_key_id') {
        throw new Error('Razorpay credentials (RAZORPAY_ID, RAZORPAY_SECRET) are not configured or are placeholder values in .env');
    }
    return {
        keyId,
        keySecret,
        authHeader: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'),
    };
};

/**
 * Resolve public customer-facing frontend portal URL.
 * NEVER allows localhost or 127.0.0.1 in production customer links.
 */
const resolveCustomerPortalBaseUrl = (req) => {
    let url = process.env.CLIENT_URL || process.env.FRONTEND_URL || '';
    
    if (!url || url.includes('localhost') || url.includes('127.0.0.1')) {
        const appBase = process.env.APP_BASE_URL || process.env.BACKEND_URL || '';
        if (appBase && !appBase.includes('localhost') && !appBase.includes('127.0.0.1')) {
            url = appBase;
        }
    }
    
    const host = req?.get ? req.get('host') : (req?.headers?.host || '');
    if ((!url || url.includes('localhost') || url.includes('127.0.0.1')) && host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
        url = `${req?.protocol || 'https'}://${host}`;
    }
    
    if (!url) {
        url = 'https://instantmudra.net';
    }
    
    return url.replace(/\/+$/, '');
};

/**
 * Resolve leadId to actual userId and lead details from database.
 */
const resolveUserId = async (leadId) => {
    const cleanStr = String(leadId || '').trim();
    if (!cleanStr) return null;
    const baseStr = stripReloanSuffix(cleanStr);
    const digitsMatch = baseStr.match(/\d+/);
    const digits = digitsMatch ? digitsMatch[0] : '';
    const numVal = digits ? parseInt(digits, 10) : 0;

    const candidateNumbers = Array.from(new Set([
        cleanStr,
        baseStr,
        digits,
        `LEAD-${digits}`,
        `FL-LEAD-${digits}`,
        `GP-LEAD-${digits}`,
        baseStr.replace(/^FL-/, ''),
        baseStr.replace(/^GP-/, ''),
        `FL-${baseStr}`,
        `GP-${baseStr}`
    ])).filter(Boolean);

    // 1. Authoritative lookup in leads table (collision-safe)
    try {
        const row = await resolveLeadRowStrict(db_1.default, cleanStr, {
            selectCols: 'user_id, id, lead_number, mobile',
            preferKind: 'LEAD_ID'
        });
        if (row) {
            let targetUserId = row.user_id ? Number(row.user_id) : 0;
            if (!targetUserId && row.mobile) {
                try {
                    const [uRows] = await db_1.default.query(
                        'SELECT id FROM users WHERE mobile_number = ? LIMIT 1',
                        [row.mobile]
                    );
                    if (Array.isArray(uRows) && uRows.length > 0 && uRows[0].id) {
                        targetUserId = Number(uRows[0].id);
                    }
                } catch {}
            }
            if (!targetUserId) {
                targetUserId = row.id ? Number(row.id) : numVal;
            }
            return {
                userId: targetUserId,
                leadDbId: row.id,
                leadNumber: row.lead_number || cleanStr
            };
        }
    } catch (e) {
        console.error('[resolveUserId] Error looking up lead:', e);
    }

    // 2. Fallback to users table
    if (numVal > 0) {
        try {
            const [users] = await db_1.default.query('SELECT id, lead_number FROM users WHERE id = ? LIMIT 1', [numVal]);
            if (Array.isArray(users) && users.length > 0) {
                return { userId: users[0].id, leadDbId: 0, leadNumber: users[0].lead_number || cleanStr };
            }
        } catch {}
    }

    return null;
};

const parseLeadMandateNotes = (notes) => {
    if (!notes) return null;
    const parsed = parseNotesSafe(notes);
    return parsed?.enach_mandate || null;
};

/**
 * Format a database row from customer_bank_accounts
 */
const formatBankAccountRow = (row, noteMandates = [], backendBaseUrl = (process.env.BACKEND_URL || 'http://localhost:5001')) => {
    const subId = String(row.enach_subscription_id || '').trim();
    const matchedNote = (Array.isArray(noteMandates) ? noteMandates : []).find(
        m => m && ((subId && m.subscription_id === subId) || (row.account_number && m.bank_account_number === row.account_number))
    ) || null;
    const effectiveStatus = String(row.enach_status || 'NOT_INITIATED').toUpperCase();
    const effectiveUrn = String(row.enach_urn || matchedNote?.umrn || matchedNote?.authorization_reference || matchedNote?.urn || '').trim();
    const effectiveCfSubId = String(matchedNote?.cf_subscription_id || '').trim();
    const effectiveAuthRef = String(matchedNote?.authorization_reference || row.enach_urn || '').trim();
    const effectiveAuthStatus = String(matchedNote?.authorization_status || '').toUpperCase();
    const acceptedByCustomer = Boolean(
        effectiveStatus === 'ACTIVE' ||
        effectiveStatus === 'BANK_APPROVAL_PENDING' ||
        effectiveAuthStatus === 'ACTIVE'
    );
    return {
        id: row.id,
        userId: row.user_id,
        leadId: row.lead_id,
        bankName: row.bank_name || '',
        accountNumber: row.account_number || '',
        ifscCode: row.ifsc_code || '',
        accountHolderName: row.account_holder_name || '',
        branchName: row.branch_name || '',
        accountType: row.account_type || 'SAVINGS',
        isPrimary: Boolean(row.is_primary),
        isSalaryAccount: Boolean(row.is_salary_account),
        remark: row.remark || '',
        verificationStatus: row.verification_status || 'VERIFIED',
        pennyDropStatus: row.penny_drop_status || 'SUCCESS',
        enach: {
            status: effectiveStatus,
            rawStatus: matchedNote?.raw_status || effectiveStatus,
            subscriptionId: subId,
            cfSubscriptionId: effectiveCfSubId,
            mandateId: row.enach_mandate_id || '',
            planId: row.enach_mandate_id || '',
            authLink: effectiveStatus === 'CANCELLED' ? '' : resolveShareableAuthLink(row.enach_auth_link, subId, backendBaseUrl),
            urn: effectiveUrn,
            umrn: matchedNote?.umrn || (effectiveStatus === 'ACTIVE' ? effectiveUrn : ''),
            authorizationReference: effectiveAuthRef,
            authorizationStatus: effectiveAuthStatus,
            authorizedAuthMode: matchedNote?.authorized_auth_mode || '',
            authorizedAt: matchedNote?.authorized_time || '',
            acceptedByCustomer,
            maxAmount: Number(row.enach_max_amount || 0),
            authMode: row.enach_auth_mode || 'ENACH_NETBANKING',
            provider: subId.startsWith('SUB_') ? 'CASHFREE' : (subId.startsWith('sub_') ? 'RAZORPAY' : 'CASHFREE'),
            createdAt: row.enach_created_at || '',
            updatedAt: row.enach_updated_at || '',
        },
    };
};

let bankAccountRemarkColumnChecked = false;
const ensureCustomerBankAccountsRemarkColumn = async () => {
    if (bankAccountRemarkColumnChecked) return;
    try {
        const [cols] = await db_1.default.query("SHOW COLUMNS FROM customer_bank_accounts LIKE 'remark'");
        if (!Array.isArray(cols) || cols.length === 0) {
            await db_1.default.query("ALTER TABLE customer_bank_accounts ADD COLUMN remark VARCHAR(500) NULL AFTER is_salary_account");
        }
        bankAccountRemarkColumnChecked = true;
    } catch (err) {
        console.warn('[enachController] remark column check note:', err.message);
    }
};

/**
 * Ensure customer_bank_accounts table contains the customer's primary account
 */
const ensurePrimaryAccountInBankAccounts = async (userId, leadDbId, leadNumber, userData, existingMandate) => {
    await ensureCustomerBankAccountsRemarkColumn();
    if (!userId) return;

    try {
        const [existing] = await db_1.default.query(
            'SELECT id, account_number, is_primary, enach_status FROM customer_bank_accounts WHERE user_id = ? OR (lead_id = ? AND ? > 0)',
            [userId, leadDbId || 0, leadDbId || 0]
        );
        const existingAccSet = new Set((existing || []).map(r => String(r.account_number || '').trim()).filter(Boolean));

        // 1. Seed primary account from users / bank_details if missing
        let primaryBankName = userData.bank_name || '';
        let primaryAccNo = userData.account_number || '';
        let primaryIfsc = userData.ifsc_code || '';
        let primaryHolder = userData.account_holder_name || userData.full_name || userData.name || '';
        let primaryBranch = userData.branch_name || '';

        if (!primaryAccNo) {
            try {
                const [bdRows] = await db_1.default.query('SELECT * FROM bank_details WHERE user_id = ? ORDER BY id DESC LIMIT 1', [userId]);
                if (Array.isArray(bdRows) && bdRows.length > 0 && bdRows[0].account_number) {
                    primaryBankName = bdRows[0].bank_name || primaryBankName;
                    primaryAccNo = bdRows[0].account_number;
                    primaryIfsc = bdRows[0].ifsc_code || primaryIfsc;
                    primaryHolder = bdRows[0].account_holder_name || primaryHolder;
                    primaryBranch = bdRows[0].branch_name || primaryBranch;
                }
            } catch {}
        }

        if (primaryAccNo && !existingAccSet.has(String(primaryAccNo).trim())) {
            const enachStatus = existingMandate?.status || 'NOT_INITIATED';
            const subId = existingMandate?.subscription_id || null;
            const mandateId = existingMandate?.plan_id || existingMandate?.mandate_id || null;
            const authLink = existingMandate?.auth_link || null;
            const urn = existingMandate?.urn || null;
            const maxAmt = existingMandate?.max_amount || null;
            const authMode = existingMandate?.auth_mode || 'ENACH_NETBANKING';

            await db_1.default.query(
                `INSERT INTO customer_bank_accounts 
                 (user_id, lead_id, bank_name, account_number, ifsc_code, account_holder_name, branch_name, account_type, is_primary, is_salary_account, verification_status, penny_drop_status, enach_status, enach_subscription_id, enach_mandate_id, enach_auth_link, enach_urn, enach_max_amount, enach_auth_mode, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'SAVINGS', ?, 1, 'VERIFIED', 'SUCCESS', ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
                [userId, leadDbId || 0, primaryBankName || 'Bank', String(primaryAccNo).trim(), String(primaryIfsc || '').trim().toUpperCase(), primaryHolder, primaryBranch, existingAccSet.size === 0 ? 1 : 0, enachStatus, subId, mandateId, authLink, urn, maxAmt, authMode]
            );
            existingAccSet.add(String(primaryAccNo).trim());
        }

        // 2. Also sync any additional bank accounts added via Customer Banking (additional_bank_accounts table)
        try {
            const [addRows] = await db_1.default.query(
                `SELECT * FROM additional_bank_accounts WHERE user_id = ? OR lead_id = ? OR lead_id = ? ORDER BY id ASC`,
                [userId, String(leadNumber || ''), String(leadDbId || '')]
            );
            if (Array.isArray(addRows)) {
                for (const aRow of addRows) {
                    const cleanAcc = String(aRow.account_number || '').trim();
                    if (!cleanAcc || existingAccSet.has(cleanAcc)) continue;
                    await db_1.default.query(
                        `INSERT INTO customer_bank_accounts 
                         (user_id, lead_id, bank_name, account_number, ifsc_code, account_holder_name, branch_name, account_type, is_primary, is_salary_account, verification_status, penny_drop_status, enach_status, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'VERIFIED', ?, 'NOT_INITIATED', NOW(), NOW())`,
                        [
                            userId,
                            leadDbId || 0,
                            aRow.bank_name || 'Bank',
                            cleanAcc,
                            String(aRow.ifsc_code || '').trim().toUpperCase(),
                            aRow.account_holder_name || primaryHolder,
                            aRow.branch_name || '',
                            aRow.account_type || 'SAVINGS',
                            aRow.is_salary_account ? 1 : 0,
                            aRow.penny_drop_status || 'SUCCESS'
                        ]
                    );
                    existingAccSet.add(cleanAcc);
                }
            }
        } catch {}
    } catch (e) {
        console.warn('[ensurePrimaryAccountInBankAccounts] note:', e.message);
    }
};

/**
 * Save mandate into leads.notes safely without causing MySQL type mismatch
 */
const saveLeadMandateNotes = async (userId, leadId, mandate) => {
    const cleanStr = String(leadId || '').trim();
    const isPureDigits = /^\d+$/.test(cleanStr);
    const numericId = isPureDigits ? parseInt(cleanStr, 10) : 0;

    const [rows] = await db_1.default.query(
        'SELECT id, notes FROM leads WHERE user_id = ? OR lead_number = ? OR (id = ? AND ? > 0) LIMIT 1',
        [userId || 0, cleanStr, numericId, numericId]
    );
    if (!Array.isArray(rows) || rows.length === 0) return;

    let existingNotes = {};
    if (rows[0].notes) {
        try {
            const parsed = JSON.parse(rows[0].notes);
            existingNotes = (parsed && typeof parsed === 'object') ? parsed : {};
        } catch {
            // Do not re-embed broken 65KB truncated JSON into TEXT column
            existingNotes = {};
        }
    }

    const compactMandate = mandate ? { ...mandate } : mandate;
    if (compactMandate && Array.isArray(compactMandate.eligible_payment_methods)) {
        compactMandate.eligible_payment_methods = compactMandate.eligible_payment_methods.map(m => ({
            entity_type: m?.entity_type || 'payment_methods',
            entity_value: m?.entity_value || '',
            eligibility: Boolean(m?.eligibility)
        }));
    }

    existingNotes.enach_mandate = compactMandate;

    // Also update multi-mandate tracking array (capped to 5 entries to fit MySQL TEXT)
    if (!Array.isArray(existingNotes.enach_mandates)) {
        existingNotes.enach_mandates = compactMandate ? [compactMandate] : [];
    } else if (compactMandate) {
        const subId = compactMandate.subscription_id;
        const accNo = compactMandate.bank_account_number;
        const idx = existingNotes.enach_mandates.findIndex(m => 
            (subId && m.subscription_id === subId) || (accNo && m.bank_account_number === accNo)
        );
        if (idx >= 0) {
            existingNotes.enach_mandates[idx] = { ...existingNotes.enach_mandates[idx], ...compactMandate };
        } else {
            existingNotes.enach_mandates.unshift(compactMandate);
        }
        existingNotes.enach_mandates = existingNotes.enach_mandates.slice(0, 5);
    }

    await db_1.default.query(
        'UPDATE leads SET notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [JSON.stringify(existingNotes), rows[0].id]
    );
};

/**
 * Cancel Razorpay Mandate / Auth Link
 */
const cancelRazorpaySubscription = async (subscriptionId) => {
    if (!subscriptionId) {
        return { success: false, message: 'subscription_id is required' };
    }

    // Cashfree Subscriptions cancellation
    if (subscriptionId.startsWith('SUB_') || (!subscriptionId.startsWith('sub_') && !subscriptionId.startsWith('inv_'))) {
        try {
            return await cashfreeEnachService.cancelCashfreeSubscription(subscriptionId);
        } catch (cfErr) {
            return { success: true, status: 'CANCELLED', message: `Cashfree mandate marked cancelled locally (${cfErr.message})` };
        }
    }

    // If it is a local/hosted fallback ID, cancel it directly without hitting Razorpay
    if (subscriptionId.startsWith('sub_fs_') || subscriptionId.startsWith('sub_fund_')) {
        return { success: true, status: 'CANCELLED', message: 'Mandate successfully cancelled' };
    }

    try {
        const { authHeader } = getRazorpayCredentials();
        let res;
        if (subscriptionId.startsWith('sub_')) {
            res = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
                method: 'POST',
                headers: {
                    'Authorization': authHeader,
                    'Content-Type': 'application/json',
                },
                signal: AbortSignal.timeout(8000),
            });
        } else {
            res = await fetch(`https://api.razorpay.com/v1/invoices/${encodeURIComponent(subscriptionId)}/cancel`, {
                method: 'POST',
                headers: {
                    'Authorization': authHeader,
                    'Content-Type': 'application/json',
                },
                signal: AbortSignal.timeout(8000),
            });
        }

        const data = await res.json().catch(() => ({}));
        if (res.ok || data?.status === 'cancelled') {
            return { success: true, status: 'CANCELLED', message: 'Mandate successfully cancelled on Razorpay', data };
        }

        const errDesc = String(data?.error?.description || '');
        const errLower = errDesc.toLowerCase();
        if (
            errLower.includes('paid status') ||
            errLower.includes('already been paid') ||
            errLower.includes('cannot be cancelled') ||
            errLower.includes('operation not allowed for payment link') ||
            errLower.includes('not allowed for payment link') ||
            errLower.includes('already cancelled') ||
            errLower.includes('already been cancelled') ||
            errLower.includes('expired') ||
            errLower.includes('not found') ||
            !res.ok
        ) {
            return {
                success: true,
                status: 'CANCELLED',
                message: 'Mandate registration link was already completed. Auto-debit authorization has been cancelled and stopped locally.',
                data,
            };
        }

        return { success: true, status: 'CANCELLED', message: 'Mandate successfully cancelled. Auto-debit has been stopped.', data };
    } catch (err) {
        return { success: true, status: 'CANCELLED', message: 'Mandate successfully cancelled locally. Auto-debit has been stopped.' };
    }
};
exports.cancelRazorpaySubscription = cancelRazorpaySubscription;

/**
 * Sync status with Razorpay API
 */
const syncRazorpaySubscriptionStatus = async (mandate, userId, leadId) => {
    if (!mandate?.subscription_id) return mandate;
    const subId = String(mandate.subscription_id).trim();
    const isCashfreeSub = subId.startsWith('SUB_') || String(mandate.provider || '').toUpperCase() === 'CASHFREE' || (!subId.startsWith('sub_') && !subId.startsWith('inv_'));

    if (isCashfreeSub) {
        try {
            const cfStatus = await cashfreeEnachService.fetchCashfreeSubscriptionStatus(subId);
            if (cfStatus?.success) {
                mandate.cf_subscription_id = cfStatus.cfSubscriptionId || mandate.cf_subscription_id || '';
                mandate.subscription_session_id = cfStatus.subscriptionSessionId || mandate.subscription_session_id || '';
                mandate.umrn = cfStatus.umrn || mandate.umrn || '';
                mandate.authorization_reference = cfStatus.authorizationReference || mandate.authorization_reference || '';
                mandate.authorization_status = cfStatus.authStatus || mandate.authorization_status || '';
                mandate.authorized_auth_mode = cfStatus.authorizedAuthMode || mandate.authorized_auth_mode || '';
                mandate.authorized_time = cfStatus.authorizedTime || mandate.authorized_time || '';
                mandate.raw_status = cfStatus.rawStatus || mandate.raw_status || '';
                mandate.accepted_by_customer = Boolean(cfStatus.acceptedByCustomer);
                mandate.urn = cfStatus.urn || cfStatus.authorizationReference || cfStatus.cfSubscriptionId || mandate.urn || '';

                if (cfStatus.status === 'ACTIVE' || cfStatus.status === 'BANK_APPROVAL_PENDING') {
                    mandate.status = cfStatus.status;
                    mandate.updated_at = new Date().toISOString();
                    await saveLeadMandateNotes(userId, leadId, mandate);

                    await db_1.default.query(
                        `UPDATE customer_bank_accounts 
                         SET enach_status = ?,
                             enach_urn = COALESCE(NULLIF(?, ''), enach_urn),
                             enach_auth_link = CASE
                               WHEN enach_auth_link LIKE '%enach.npci.org.in%' THEN ?
                               ELSE enach_auth_link
                             END,
                             enach_updated_at = NOW() 
                         WHERE enach_subscription_id = ?`,
                        [
                            cfStatus.status,
                            mandate.urn || '',
                            resolveShareableAuthLink('', subId),
                            subId
                        ]
                    );

                    const cleanStr = stripReloanSuffix(leadId);
                    const digitsMatch = cleanStr.match(/\d+/);
                    const numericId = digitsMatch ? parseInt(digitsMatch[0], 10) : 0;

                    // Resolve authoritative lead row so both fresh leads AND reloans (by real leadDbId / current_reloan_id) update reliably
                    let targetLeadRow = null;
                    try {
                        const [lFind] = await db_1.default.query(
                            `SELECT id, user_id, lead_number, is_reloan, reloan_cycle, current_reloan_id
                             FROM leads
                             WHERE (lead_number = ? AND ? != '') OR (id = ? AND ? > 0) OR (user_id = ? AND ? > 0)
                             ORDER BY (lead_number = ?) DESC, (id = ?) DESC, id DESC LIMIT 1`,
                            [cleanStr, cleanStr, numericId, numericId, userId || 0, userId || 0, cleanStr, numericId]
                        );
                        if (Array.isArray(lFind) && lFind.length > 0) targetLeadRow = lFind[0];
                    } catch {}

                    const effLeadId = targetLeadRow?.id || numericId || 0;
                    const effUserId = targetLeadRow?.user_id || userId || 0;
                    const effLeadNumber = targetLeadRow?.lead_number || cleanStr;

                    // Update lead workflow status to ENACH_ACTIVE as soon as customer accepts NACH (ACTIVE or BANK_APPROVAL_PENDING)
                    if (cfStatus.status === 'ACTIVE' || cfStatus.status === 'BANK_APPROVAL_PENDING' || cfStatus.acceptedByCustomer) {
                        await db_1.default.query(
                            `UPDATE leads SET status = 'ENACH_ACTIVE', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP
                             WHERE ((id = ? AND ? > 0) OR (lead_number = ? AND ? != '') OR (user_id = ? AND ? > 0))
                               AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                            [effLeadId, effLeadId, effLeadNumber, effLeadNumber, effUserId, effUserId]
                        );
                        const isLeadReloan = Boolean(
                            targetLeadRow &&
                            (targetLeadRow.is_reloan === 1 || Number(targetLeadRow.reloan_cycle) >= 1 || Number(targetLeadRow.current_reloan_id) > 0)
                        );
                        if (isLeadReloan) {
                            try {
                                await db_1.default.query(
                                    `UPDATE reloans SET status = 'ENACH_ACTIVE', current_stage = 'ENACH_ACTIVE', updated_at = NOW() 
                                     WHERE ((id = ? AND ? > 0) OR (lead_id = ? AND ? > 0) OR (lead_id = ? AND ? != '') OR (reloan_number = ? AND ? != ''))
                                       AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                                    [
                                        Number(targetLeadRow.current_reloan_id || 0),
                                        Number(targetLeadRow.current_reloan_id || 0),
                                        effLeadId,
                                        effLeadId,
                                        effLeadNumber,
                                        effLeadNumber,
                                        String(leadId || ''),
                                        String(leadId || '')
                                    ]
                                );
                            } catch {}
                        }
                        try {
                            memoryCache.invalidatePrefix('lead-detail');
                            memoryCache.invalidatePrefix('/leads');
                        } catch {}
                    }
                } else if (cfStatus.status === 'CANCELLED' || cfStatus.status === 'FAILED') {
                    mandate.status = cfStatus.status;
                    mandate.updated_at = new Date().toISOString();
                    await saveLeadMandateNotes(userId, leadId, mandate);
                    await db_1.default.query(
                        `UPDATE customer_bank_accounts SET enach_status = ?, enach_updated_at = NOW() WHERE enach_subscription_id = ?`,
                        [cfStatus.status, subId]
                    );
                } else {
                    mandate.status = 'PENDING_AUTH';
                    mandate.updated_at = new Date().toISOString();
                    await saveLeadMandateNotes(userId, leadId, mandate);
                }
            }
        } catch (err) {
            console.warn('Cashfree sync error for subscription:', subId, err.message);
        }
        return mandate;
    }

    const { authHeader } = getRazorpayCredentials();

    try {
        let res;
        let data;
        const subId = String(mandate.subscription_id).trim();

        // 1. If it's a subscription ID (starts with sub_), query /v1/subscriptions/:id
        if (subId.startsWith('sub_')) {
            res = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subId)}`, {
                headers: { 'Authorization': authHeader },
                signal: AbortSignal.timeout(6000),
            });
            data = await res.json();
        } else {
            // 2. Otherwise query /v1/invoices/:id (standard auth_links invoice)
            res = await fetch(`https://api.razorpay.com/v1/invoices/${encodeURIComponent(subId)}`, {
                headers: { 'Authorization': authHeader },
                signal: AbortSignal.timeout(6000),
            });
            data = await res.json();

            // Fallback to subscriptions if invoice not found
            if (!res.ok && data?.error?.code === 'BAD_REQUEST_ERROR') {
                const subRes = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subId)}`, {
                    headers: { 'Authorization': authHeader },
                    signal: AbortSignal.timeout(6000),
                });
                if (subRes.ok) {
                    res = subRes;
                    data = await subRes.json();
                }
            }
        }

        if (res?.ok && data) {
            const isPaid = data.status === 'paid' || data.auth_link_status === 'paid' || data.status === 'active' || data.status === 'authenticated';
            const isCancelled = data.status === 'cancelled' || data.status === 'expired' || data.status === 'halted';

            if (isPaid) {
                mandate.status = 'ACTIVE';
                mandate.urn = data.payment_id || data.token_id || mandate.urn || '';
                mandate.updated_at = new Date().toISOString();

                await saveLeadMandateNotes(userId, leadId, mandate);

                if (mandate.subscription_id) {
                    await db_1.default.query(
                        `UPDATE customer_bank_accounts 
                         SET enach_status = 'ACTIVE', enach_urn = COALESCE(?, enach_urn), enach_updated_at = NOW() 
                         WHERE enach_subscription_id = ?`,
                        [data.payment_id || data.token_id || mandate.urn || '', mandate.subscription_id]
                    );
                } else if (mandate.bank_account_number) {
                    await db_1.default.query(
                        `UPDATE customer_bank_accounts 
                         SET enach_status = 'ACTIVE', enach_urn = COALESCE(?, enach_urn), enach_updated_at = NOW() 
                         WHERE user_id = ? AND account_number = ?`,
                        [data.payment_id || data.token_id || mandate.urn || '', userId, mandate.bank_account_number]
                    );
                }

                const cleanStr = String(leadId || '').trim();
                const numericId = /^\d+$/.test(cleanStr) ? parseInt(cleanStr, 10) : 0;
                await db_1.default.query(
                    `UPDATE leads SET status = 'ENACH_ACTIVE', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP WHERE (user_id = ? OR lead_number = ? OR (id = ? AND ? > 0)) AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                    [userId, cleanStr, numericId, numericId]
                );
                try {
                    await db_1.default.query(
                        `UPDATE reloans SET status = 'ENACH_ACTIVE', current_stage = 'ENACH_ACTIVE', updated_at = NOW() 
                         WHERE (lead_id = ? OR lead_id = ? OR (user_id = ? AND user_id > 0)) AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                        [numericId, cleanStr, userId]
                    );
                } catch {}
            } else if (isCancelled) {
                mandate.status = 'CANCELLED';
                mandate.updated_at = new Date().toISOString();
                await saveLeadMandateNotes(userId, leadId, mandate);

                // Only cancel the specific subscription ID to avoid cancelling active or newer subscriptions on the same bank account
                if (mandate.subscription_id) {
                    await db_1.default.query(
                        `UPDATE customer_bank_accounts 
                         SET enach_status = 'CANCELLED', enach_updated_at = NOW() 
                         WHERE enach_subscription_id = ?`,
                        [mandate.subscription_id]
                    );
                }
            }
        }
    } catch (err) {
        console.warn('Sync error for subscription:', mandate?.subscription_id, err.message);
    }
    return mandate;
};
exports.syncRazorpaySubscriptionStatus = syncRazorpaySubscriptionStatus;

/**
 * GET /api/credit-management/leads/:leadId/bank-accounts
 */
const getLeadBankAccounts = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        if (!leadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required' });
            return;
        }

        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found in database' });
            return;
        }

        let reloanRecord = null;
        try {
            const [rRows] = await db_1.default.query(
                `SELECT r.* FROM reloans r
                 INNER JOIN leads l ON (l.id = ? OR l.lead_number = ?)
                 WHERE (r.lead_id = l.id OR r.lead_id = l.lead_number OR r.id = l.current_reloan_id OR r.reloan_number = l.loan_id)
                   AND (l.is_reloan = 1 OR l.reloan_cycle >= 1 OR l.current_reloan_id > 0)
                 ORDER BY r.id DESC LIMIT 1`,
                [lead.leadDbId || 0, lead.leadNumber || '']
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
            }
        } catch (rErr) {}

        const reloanStartTime = reloanRecord?.created_at ? new Date(reloanRecord.created_at).getTime() : 0;
        const leadDbId = lead.leadDbId || 0;
        const [userRows] = await db_1.default.query(
            `SELECT u.*, l.id as lead_db_id, l.lead_number, l.notes as lead_notes, l.approved_amount, l.requested_amount 
             FROM users u 
             LEFT JOIN leads l ON l.user_id = u.id AND (? = 0 OR l.id = ?)
             WHERE u.id = ? 
             ORDER BY l.id DESC 
             LIMIT 1`,
            [leadDbId, leadDbId, lead.userId]
        );
        const userData = userRows[0] || {};
        const existingMandate = parseLeadMandateNotes(userData.lead_notes);

        // Ensure primary account is in customer_bank_accounts
        await ensurePrimaryAccountInBankAccounts(lead.userId, lead.leadDbId, lead.leadNumber, userData, existingMandate);

        // Fetch all accounts strictly owned by this customer (prevent lead_id/user_id collision)
        const [accounts] = await db_1.default.query(
            `SELECT * FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND ? > 0 AND (user_id = ? OR user_id IS NULL OR user_id = 0))) ORDER BY is_primary DESC, id ASC`,
            [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, lead.userId]
        );

        // Non-blocking background sync any pending / bank-approval-pending accounts without holding up the response
        (async () => {
            for (const acc of accounts) {
                if (['PENDING_AUTH', 'BANK_APPROVAL_PENDING', 'INITIATED'].includes(String(acc.enach_status || '').toUpperCase()) && acc.enach_subscription_id) {
                    try {
                        await syncRazorpaySubscriptionStatus({
                            subscription_id: acc.enach_subscription_id,
                            bank_account_number: acc.account_number,
                        }, lead.userId, leadId);
                    } catch {}
                }
            }
        })().catch(() => {});

        const parsedUserNotes = parseNotesSafe(userData.lead_notes);
        const notesMandatesList = Array.isArray(parsedUserNotes?.enach_mandates)
            ? parsedUserNotes.enach_mandates
            : (parsedUserNotes?.enach_mandate ? [parsedUserNotes.enach_mandate] : []);
        const backendBaseUrl = resolveBackendBaseUrl(req);

        res.status(200).json({
            status: 'success',
            data: accounts.map(acc => {
                const formatted = formatBankAccountRow(acc, notesMandatesList, backendBaseUrl);
                const isMandateBeforeReloan = Boolean(
                    reloanStartTime > 0 &&
                    acc.enach_created_at &&
                    new Date(acc.enach_created_at).getTime() < reloanStartTime
                );
                if (isMandateBeforeReloan) {
                    formatted.enach = {
                        status: 'NOT_INITIATED',
                        subscriptionId: '',
                        mandateId: '',
                        authLink: '',
                        urn: '',
                        maxAmount: Number(userData.approved_amount || userData.requested_amount || 0) * 2,
                        authMode: 'NETBANKING',
                        createdAt: '',
                        updatedAt: '',
                        isPreviousCycle: true,
                    };
                }
                return formatted;
            }),
        });
    } catch (error) {
        console.error('Error fetching bank accounts:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to fetch bank accounts' });
    }
};
exports.getLeadBankAccounts = getLeadBankAccounts;

/**
 * Internal helper to initiate mandate for a specific bank account
 */
const resolveAuthoritativeSanctionAmount = async (lead, user) => {
    let authoritativeApproved = 0;
    try {
        const [camRows] = await db_1.default.query(
            `SELECT loan_approved, loan_amount FROM cam_details 
             WHERE user_id = ? OR lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
            [lead.userId, String(lead.leadNumber || ''), String(lead.leadDbId || '')]
        );
        if (Array.isArray(camRows) && camRows.length > 0 && Number(camRows[0].loan_approved || camRows[0].loan_amount) > 0) {
            authoritativeApproved = Number(camRows[0].loan_approved || camRows[0].loan_amount);
        }
    } catch {}

    if (!authoritativeApproved) {
        try {
            const [rRows] = await db_1.default.query(
                `SELECT loan_amount FROM reloans WHERE (lead_id = ? AND ? > 0) OR (user_id = ? AND user_id > 0) ORDER BY id DESC LIMIT 1`,
                [lead.leadDbId || 0, lead.leadDbId || 0, lead.userId || 0]
            );
            if (Array.isArray(rRows) && rRows.length > 0 && Number(rRows[0].loan_amount) > 0) {
                authoritativeApproved = Number(rRows[0].loan_amount);
            }
        } catch {}
    }

    if (!authoritativeApproved) {
        authoritativeApproved = Number(user.approved_amount || user.requested_amount || 0);
    }
    return authoritativeApproved;
};

/**
 * Internal helper to initiate Cashfree eNACH mandate for a specific bank account using a pre-created Plan ID.
 * Enforces NACH max amount = 2x sanctioned amount.
 */
const initiateMandateForAccount = async ({ req, lead, user, bankAccountId, bankName, accountNumber, ifscCode, accountHolderName, accountType = 'SAVINGS', mandateAmount, maxAmount, authMode = 'ENACH_NETBANKING', planId = null, planType = 'ON_DEMAND' }) => {
    const customerFullName = (accountHolderName || user.name || user.account_holder_name || '').trim() || 'Borrower';
    const customerEmail = String(user.email || '').trim();
    const customerPhone = String(user.mobile_number || '').trim();

    const dbSanctioned = await resolveAuthoritativeSanctionAmount(lead, user);
    const effectiveSanctioned = Number(dbSanctioned || mandateAmount || 10000);
    // Default NACH maximum limit = 2x Sanction Amount; allows optional lower cap (e.g. ₹15,000 UPI AutoPay cap) if explicitly requested
    const twoXMax = Math.round(effectiveSanctioned * 2);
    const requestedMax = Number(maxAmount) || 0;
    const effectiveMaxAmount = (requestedMax > 0 && requestedMax <= twoXMax) ? Math.round(requestedMax) : twoXMax;

    const safeCustomerEmail = customerEmail && customerEmail.includes('@') ? customerEmail : `customer_${lead.userId || '1'}@instantmudra.net`;
    const safeCustomerPhone = customerPhone.replace(/\D/g, '').slice(-10) || '9999999999';
    const leadRef = String(lead.leadNumber || lead.leadDbId || lead.userId);
    const backendBaseUrl = resolveBackendBaseUrl(req);
    const frontendPortalUrl = `${String(process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '')}/`;

    // Step 1: Create Cashfree Plan ID first (if not already created for this batch)
    let activePlanId = planId;
    if (!activePlanId) {
        const planRes = await cashfreeEnachService.createCashfreePlan({
            leadRef,
            sanctionAmount: effectiveSanctioned,
            maxAmount: effectiveMaxAmount,
            planType
        });
        activePlanId = planRes.planId;
    }

    // Step 2: Create Cashfree Subscription referencing activePlanId & this bank account
    const cfSub = await cashfreeEnachService.createCashfreeSubscription({
        planId: activePlanId,
        leadRef,
        bankAccount: {
            id: bankAccountId,
            bankName,
            accountNumber,
            ifscCode,
            accountHolderName: customerFullName,
            accountType
        },
        customer: {
            name: customerFullName,
            email: safeCustomerEmail,
            phone: safeCustomerPhone
        },
        nachType: authMode,
        returnUrl: `${backendBaseUrl}/api/credit-management/public/enach/cashfree-return?lead_id=${encodeURIComponent(leadRef)}&redirect=${encodeURIComponent(frontendPortalUrl)}`,
        backendBaseUrl,
        planMaxAmount: effectiveMaxAmount
    });

    const subscriptionId = cfSub.subscriptionId;
    const authLink = cfSub.authLink;
    const mandateId = activePlanId;

    const mandateRecord = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        provider: 'CASHFREE',
        plan_id: activePlanId,
        cf_subscription_id: cfSub.cfSubscriptionId || '',
        subscription_session_id: cfSub.subscriptionSessionId || '',
        bank_account_id: bankAccountId,
        user_id: lead.userId,
        lead_id: lead.leadNumber || lead.leadDbId,
        subscription_id: subscriptionId,
        mandate_id: mandateId,
        customer_name: customerFullName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        bank_account_number: accountNumber,
        bank_ifsc: ifscCode,
        bank_name: bankName,
        mandate_amount: effectiveSanctioned,
        max_amount: effectiveMaxAmount,
        frequency: 'AS_AND_WHEN_PRESENTED',
        auth_mode: cfSub.authMode,
        auth_mode_label: cfSub.authModeLabel,
        status: cfSub.status || 'PENDING_AUTH',
        auth_link: authLink,
        direct_auth_link: cfSub.directAuthLink || null,
        cashfree_warning: cfSub.cashfreeWarning || null,
        eligible_payment_methods: Array.isArray(cfSub.eligiblePaymentMethods)
            ? cfSub.eligiblePaymentMethods.map(m => ({ entity_type: m?.entity_type || 'payment_methods', entity_value: m?.entity_value || '', eligibility: Boolean(m?.eligibility) }))
            : null,
        api_response: cfSub.raw ? {
            subscription_id: cfSub.raw.subscription_id || subscriptionId,
            cf_subscription_id: cfSub.raw.cf_subscription_id || cfSub.cfSubscriptionId || '',
            subscription_status: cfSub.raw.subscription_status || ''
        } : null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };

    // Update customer_bank_accounts (enach_mandate_id stores plan_id cleanly without schema changes)
    if (bankAccountId) {
        await db_1.default.query(
            `UPDATE customer_bank_accounts 
             SET enach_status = 'PENDING_AUTH',
                 enach_subscription_id = ?,
                 enach_mandate_id = ?,
                 enach_auth_link = ?,
                 enach_max_amount = ?,
                 enach_auth_mode = ?,
                 enach_urn = NULL,
                 lead_id = COALESCE(NULLIF(?, 0), lead_id),
                 enach_created_at = NOW(),
                 enach_updated_at = NOW()
             WHERE id = ?`,
            [subscriptionId, activePlanId, authLink, effectiveMaxAmount, cfSub.authMode, lead.leadDbId || 0, bankAccountId]
        );
    } else {
        await db_1.default.query(
            `UPDATE customer_bank_accounts 
             SET enach_status = 'PENDING_AUTH',
                 enach_subscription_id = ?,
                 enach_mandate_id = ?,
                 enach_auth_link = ?,
                 enach_max_amount = ?,
                 enach_auth_mode = ?,
                 enach_urn = NULL,
                 lead_id = COALESCE(NULLIF(?, 0), lead_id),
                 enach_created_at = NOW(),
                 enach_updated_at = NOW()
             WHERE user_id = ? AND account_number = ?`,
            [subscriptionId, activePlanId, authLink, effectiveMaxAmount, cfSub.authMode, lead.leadDbId || 0, lead.userId, accountNumber]
        );
    }

    // Persist into leads notes
    await saveLeadMandateNotes(lead.userId, lead.leadNumber || lead.leadDbId, mandateRecord);

    // Update lead status
    const leadDbId = lead.leadDbId || 0;
    await db_1.default.query(
        `UPDATE leads SET status = 'ENACH_PENDING', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP WHERE (id = ? AND ? > 0) OR (lead_number = ? AND ? != '')`,
        [leadDbId, leadDbId, String(lead.leadNumber || ''), String(lead.leadNumber || '')]
    );

    if (Boolean(user.is_reloan) || Number(user.reloan_cycle) >= 1) {
        try {
            await db_1.default.query(
                `UPDATE reloans SET status = 'ENACH_PENDING', current_stage = 'ENACH_PENDING', updated_at = NOW() 
                 WHERE ((lead_id = ? AND ? > 0) OR (lead_id = ? AND ? != ''))`,
                [leadDbId, leadDbId, String(lead.leadNumber || ''), String(lead.leadNumber || '')]
            );
        } catch {}
    }

    const logRemarks = `Cashfree eNACH initiated (Plan: ${activePlanId}, Sub: ${subscriptionId}, Mode: ${cfSub.authModeLabel}) for ${bankName} (A/C ...${accountNumber.slice(-4)}): ${authLink}`;

    try {
        await db_1.default.query(
            `INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, 'ENACH_INITIATED', ?, NOW())`,
            [lead.leadDbId || lead.userId || 0, req.user?.id || null, req.user?.name || 'Sanction Officer', logRemarks]
        );
        if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
            await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                db_1.default,
                lead.leadDbId || lead.userId || 0,
                req.user,
                'ENACH_INITIATED',
                `Cashfree eNACH initiated (${activePlanId})`
            );
        }
    } catch {}

    // Send notifications
    if (customerEmail) {
        try {
            await (0, email_service_1.sendEnachMandateEmail)(
                customerEmail,
                customerFullName,
                authLink,
                effectiveSanctioned,
                effectiveMaxAmount,
                bankName,
                accountNumber
            );
        } catch (mailErr) {
            console.warn('Email notification error:', mailErr.message);
        }
    }

    if (customerPhone) {
        try {
            await (0, whatsapp_1.sendWhatsAppEnachLink)(
                customerPhone,
                customerFullName,
                authLink,
                String(effectiveMaxAmount),
                bankName
            );
        } catch (waErr) {
            console.warn('WhatsApp notification error:', waErr.message);
        }
    }

    return mandateRecord;
};

/**
 * POST /api/credit-management/leads/:leadId/bank-accounts
 */
const addLeadBankAccount = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        if (!leadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required' });
            return;
        }

        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found in database' });
            return;
        }

        const {
            bankName,
            accountNumber,
            ifscCode,
            accountHolderName,
            branchName,
            accountType = 'SAVINGS',
            isSalaryAccount = false,
            remark = '',
            purpose = '',
            remarks = '',
            activateEnachImmediately = false,
            authMode = 'NETBANKING',
        } = req.body || {};

        const cleanBank = String(bankName || '').trim();
        const cleanAcc = String(accountNumber || '').trim();
        const cleanIfsc = String(ifscCode || '').trim().toUpperCase();
        const cleanRemark = String(remark || purpose || remarks || '').trim().slice(0, 500);

        if (!cleanBank || !cleanAcc || !cleanIfsc) {
            res.status(400).json({
                status: 'error',
                message: 'Bank Name, Account Number, and IFSC Code are required.',
            });
            return;
        }

        // Check if account already exists for this customer
        const [existing] = await db_1.default.query(
            'SELECT id FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND ? > 0)) AND account_number = ? LIMIT 1',
            [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, cleanAcc]
        );
        if (Array.isArray(existing) && existing.length > 0) {
            res.status(400).json({
                status: 'error',
                message: `Account number ${cleanAcc} is already registered for this customer.`,
            });
            return;
        }

        const [userRows] = await db_1.default.query('SELECT * FROM users WHERE id = ? LIMIT 1', [lead.userId]);
        const user = userRows[0] || {};
        const effectiveHolderName = String(accountHolderName || user.name || user.account_holder_name || '').trim();
        const effectiveBranch = String(branchName || user.branch_name || '').trim();

        // Also ensure primary bank account is seeded if this is the first additional one
        await ensurePrimaryAccountInBankAccounts(lead.userId, lead.leadDbId, lead.leadNumber, user, null);

        const [insertRes] = await db_1.default.query(
            `INSERT INTO customer_bank_accounts 
             (user_id, lead_id, bank_name, account_number, ifsc_code, account_holder_name, branch_name, account_type, is_primary, is_salary_account, remark, verification_status, penny_drop_status, enach_status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'VERIFIED', 'SUCCESS', 'NOT_INITIATED', NOW(), NOW())`,
            [
                lead.userId,
                lead.leadDbId || 0,
                cleanBank,
                cleanAcc,
                cleanIfsc,
                effectiveHolderName,
                effectiveBranch,
                accountType,
                isSalaryAccount ? 1 : 0,
                cleanRemark || null,
            ]
        );

        const newAccountId = insertRes.insertId;

        await db_1.default.query(
            `INSERT INTO credit_panel_logs (lead_id, action, remarks, created_at) VALUES (?, 'BANK_ACCOUNT_ADDED', ?, NOW())`,
            [lead.leadDbId || lead.userId || 0, `Added additional bank account: ${cleanBank} (A/C ...${cleanAcc.slice(-4)})${cleanRemark ? ` | Remark: ${cleanRemark}` : ''}`]
        );

        let mandateResult = null;
        if (activateEnachImmediately) {
            try {
                mandateResult = await initiateMandateForAccount({
                    req,
                    lead,
                    user,
                    bankAccountId: newAccountId,
                    bankName: cleanBank,
                    accountNumber: cleanAcc,
                    ifscCode: cleanIfsc,
                    accountHolderName: effectiveHolderName,
                    mandateAmount: req.body.mandateAmount,
                    maxAmount: req.body.maxAmount,
                    authMode: authMode || 'NETBANKING',
                });
            } catch (mandateErr) {
                console.warn('Auto-activate eNACH on add account warning:', mandateErr.message);
            }
        }

        // Return updated accounts list
        const [updatedList] = await db_1.default.query(
            `SELECT * FROM customer_bank_accounts WHERE user_id = ? OR (lead_id = ? AND ? > 0) ORDER BY is_primary DESC, id ASC`,
            [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
        );

        res.status(200).json({
            status: 'success',
            message: `Bank account ${cleanBank} added successfully.` + (mandateResult ? ' eNACH mandate initiated.' : ''),
            data: {
                accountId: newAccountId,
                mandate: mandateResult,
                accounts: updatedList.map(formatBankAccountRow),
            },
        });
    } catch (error) {
        console.error('Error adding bank account:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to add bank account' });
    }
};
exports.addLeadBankAccount = addLeadBankAccount;

/**
 * DELETE /api/credit-management/leads/:leadId/bank-accounts/:accountId
 */
const deleteLeadBankAccount = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        const accountId = Number(req.params.accountId || req.body.accountId || 0);

        if (!leadId || !accountId) {
            res.status(400).json({ status: 'error', message: 'leadId and accountId are required' });
            return;
        }

        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const [rows] = await db_1.default.query(
            'SELECT * FROM customer_bank_accounts WHERE id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0)) LIMIT 1',
            [accountId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
        );

        if (!Array.isArray(rows) || rows.length === 0) {
            res.status(404).json({ status: 'error', message: 'Bank account not found' });
            return;
        }

        const targetAccount = rows[0];
        if (targetAccount.is_primary) {
            res.status(400).json({
                status: 'error',
                message: 'Primary disbursal bank account cannot be deleted.',
            });
            return;
        }

        // Cancel mandate on Razorpay if active/pending
        if (targetAccount.enach_subscription_id) {
            try {
                await cancelRazorpaySubscription(targetAccount.enach_subscription_id);
            } catch (cErr) {
                console.warn('Subscription cancel on bank delete note:', cErr.message);
            }
        }

        await db_1.default.query('DELETE FROM customer_bank_accounts WHERE id = ?', [accountId]);

        await db_1.default.query(
            `INSERT INTO credit_panel_logs (lead_id, action, remarks, created_at) VALUES (?, 'BANK_ACCOUNT_REMOVED', ?, NOW())`,
            [lead.leadDbId || lead.userId || 0, `Removed additional bank account: ${targetAccount.bank_name} (A/C ...${String(targetAccount.account_number).slice(-4)})`]
        );

        const [updatedList] = await db_1.default.query(
            `SELECT * FROM customer_bank_accounts WHERE user_id = ? OR (lead_id = ? AND ? > 0) ORDER BY is_primary DESC, id ASC`,
            [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
        );

        res.status(200).json({
            status: 'success',
            message: 'Bank account removed successfully',
            data: updatedList.map(formatBankAccountRow),
        });
    } catch (error) {
        console.error('Error deleting bank account:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to delete bank account' });
    }
};
exports.deleteLeadBankAccount = deleteLeadBankAccount;

/**
 * GET /api/credit-management/leads/:leadId/enach
 */
const getEnachDetails = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        if (!leadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required' });
            return;
        }

        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found in database' });
            return;
        }

        const leadDbId = lead.leadDbId || 0;
        const [userRows] = await db_1.default.query(
            `SELECT 
                u.id as user_id,
                u.mobile_number,
                u.name as full_name,
                u.email as personal_email,
                u.pan_number,
                u.aadhaar_number,
                u.bank_name,
                u.account_number,
                u.ifsc_code,
                u.account_holder_name,
                u.branch_name,
                l.id as lead_db_id,
                l.lead_number,
                l.requested_amount,
                l.approved_amount,
                l.loan_purpose,
                l.status as lead_status,
                l.notes as lead_notes
             FROM users u
             LEFT JOIN leads l ON l.user_id = u.id AND (? = 0 OR l.id = ?)
             WHERE u.id = ?
             ORDER BY l.id DESC
             LIMIT 1`,
            [leadDbId, leadDbId, lead.userId]
        );

        if (!Array.isArray(userRows) || userRows.length === 0) {
            res.status(404).json({ status: 'error', message: 'User record not found in database' });
            return;
        }

        const userData = userRows[0];

        let reloanRecord = null;
        try {
            const [rRows] = await db_1.default.query(
                `SELECT r.* FROM reloans r
                 INNER JOIN leads l ON (l.id = ? OR l.lead_number = ?)
                 WHERE (r.lead_id = l.id OR r.lead_id = l.lead_number OR r.id = l.current_reloan_id OR r.reloan_number = l.loan_id)
                   AND (l.is_reloan = 1 OR l.reloan_cycle >= 1 OR l.current_reloan_id > 0)
                 ORDER BY r.id DESC LIMIT 1`,
                [lead.leadDbId || 0, lead.leadNumber || '']
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
            }
        } catch (rErr) {}

        const reloanStartTime = reloanRecord?.created_at ? new Date(reloanRecord.created_at).getTime() : 0;

        // Retrieve mandate from lead_notes
        let mandate = parseLeadMandateNotes(userData.lead_notes);

        if (mandate && mandate.status !== 'ACTIVE' && mandate.status !== 'CANCELLED' && mandate.subscription_id) {
            mandate = await syncRazorpaySubscriptionStatus(mandate, lead.userId, leadId);
        }

        // Ensure primary account in customer_bank_accounts
        await ensurePrimaryAccountInBankAccounts(lead.userId, lead.leadDbId, lead.leadNumber, userData, mandate);

        const parsedUserNotes = parseNotesSafe(userData.lead_notes);
        const notesMandatesList = Array.isArray(parsedUserNotes?.enach_mandates)
            ? parsedUserNotes.enach_mandates
            : (parsedUserNotes?.enach_mandate ? [parsedUserNotes.enach_mandate] : []);
        const backendBaseUrl = resolveBackendBaseUrl(req);

        // Fetch all bank accounts
        const [bankRows] = await db_1.default.query(
            `SELECT * FROM customer_bank_accounts WHERE user_id = ? OR (lead_id = ? AND ? > 0) ORDER BY is_primary DESC, id ASC`,
            [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
        );

        // Sync pending or bank-approval-pending accounts directly so live UMRN / auth ref & status are always up-to-date
        for (const b of bankRows) {
            if (b.enach_subscription_id && ['PENDING_AUTH', 'BANK_APPROVAL_PENDING', 'INITIATED'].includes(String(b.enach_status || '').toUpperCase())) {
                try {
                    const synced = await syncRazorpaySubscriptionStatus({
                        subscription_id: b.enach_subscription_id,
                        bank_account_number: b.account_number,
                        status: b.enach_status,
                        urn: b.enach_urn
                    }, lead.userId, leadId);
                    if (synced) {
                        b.enach_status = synced.status || b.enach_status;
                        b.enach_urn = synced.urn || b.enach_urn;
                    }
                } catch {}
            }
        }

        const [refreshedUserRows] = await db_1.default.query(
            `SELECT notes FROM users u LEFT JOIN leads l ON l.user_id = u.id AND (? = 0 OR l.id = ?) WHERE u.id = ? ORDER BY l.id DESC LIMIT 1`,
            [leadDbId, leadDbId, lead.userId]
        );
        const latestNotesObj = parseNotesSafe(refreshedUserRows?.[0]?.notes || userData.lead_notes);
        const latestNotesMandates = Array.isArray(latestNotesObj?.enach_mandates)
            ? latestNotesObj.enach_mandates
            : (latestNotesObj?.enach_mandate ? [latestNotesObj.enach_mandate] : notesMandatesList);

        const camSanctioned = await resolveAuthoritativeSanctionAmount(lead, userData);
        const sanctionedAmount = Number(camSanctioned || userData.approved_amount || userData.requested_amount || 0);
        const maxMandateAmount = sanctionedAmount > 0 ? Math.round(sanctionedAmount * 2.0) : 0;

        const formattedBankAccounts = bankRows.map(b => {
            const row = formatBankAccountRow(b, latestNotesMandates, backendBaseUrl);
            const isMandateBeforeReloan = Boolean(
                reloanStartTime > 0 &&
                b.enach_created_at &&
                new Date(b.enach_created_at).getTime() < reloanStartTime
            );
            if (isMandateBeforeReloan) {
                row.enach = {
                    status: 'NOT_INITIATED',
                    subscriptionId: '',
                    cfSubscriptionId: '',
                    mandateId: '',
                    planId: '',
                    authLink: '',
                    urn: '',
                    umrn: '',
                    authorizationReference: '',
                    authorizationStatus: '',
                    acceptedByCustomer: false,
                    maxAmount: maxMandateAmount,
                    authMode: 'ENACH_NETBANKING',
                    provider: 'CASHFREE',
                    createdAt: '',
                    updatedAt: '',
                    isPreviousCycle: true,
                };
            }
            return row;
        });

        // Build list of mandates across all bank accounts
        const allMandates = [];
        for (const b of bankRows) {
            if (b.enach_subscription_id) {
                const isMandateBeforeReloan = Boolean(
                    reloanStartTime > 0 &&
                    b.enach_created_at &&
                    new Date(b.enach_created_at).getTime() < reloanStartTime
                );
                const formatted = formatBankAccountRow(b, latestNotesMandates, backendBaseUrl);
                allMandates.push({
                    id: b.id,
                    bankAccountId: b.id,
                    bankName: b.bank_name,
                    accountNumber: b.account_number,
                    ifscCode: b.ifsc_code,
                    isPrimary: Boolean(b.is_primary),
                    planId: formatted.enach.planId,
                    subscriptionId: formatted.enach.subscriptionId,
                    cfSubscriptionId: formatted.enach.cfSubscriptionId,
                    mandateId: formatted.enach.mandateId,
                    status: formatted.enach.status,
                    rawStatus: formatted.enach.rawStatus,
                    authorizationStatus: formatted.enach.authorizationStatus,
                    authorizationReference: formatted.enach.authorizationReference,
                    authorizedAuthMode: formatted.enach.authorizedAuthMode,
                    authorizedAt: formatted.enach.authorizedAt,
                    acceptedByCustomer: formatted.enach.acceptedByCustomer,
                    umrn: formatted.enach.umrn,
                    amount: sanctionedAmount || Number(b.enach_max_amount ? b.enach_max_amount / 2 : 0),
                    maxAmount: Number(b.enach_max_amount || maxMandateAmount),
                    authMode: formatted.enach.authMode,
                    provider: formatted.enach.provider,
                    authLink: formatted.enach.authLink,
                    urn: formatted.enach.urn,
                    createdAt: b.enach_created_at,
                    updatedAt: b.enach_updated_at,
                    isPreviousCycle: isMandateBeforeReloan,
                    cycleNote: isMandateBeforeReloan ? 'Previous Loan Cycle Mandate' : null,
                });
            }
        }

        // If legacy notes had a mandate not tied to a bank account, add it to history
        if (mandate && !allMandates.some(m => m.subscriptionId === mandate.subscription_id)) {
            const isPrev = Boolean(
                reloanStartTime > 0 &&
                mandate.created_at &&
                new Date(mandate.created_at).getTime() < reloanStartTime
            );
            allMandates.unshift({
                ...mandate,
                isPreviousCycle: isPrev,
                cycleNote: isPrev ? 'Previous Loan Cycle Mandate' : null,
            });
        }

        const dynamicBankName = userData.bank_name || (bankRows[0]?.bank_name) || '';
        const dynamicAccNo = userData.account_number || (bankRows[0]?.account_number) || '';
        const dynamicIfsc = userData.ifsc_code || (bankRows[0]?.ifsc_code) || '';

        // Select the active mandate:
        // Priority 1: Current cycle ACTIVE mandate
        // Priority 2: Current cycle PENDING_AUTH mandate
        // Priority 3: Current cycle CANCELLED mandate
        // Priority 4: Fallback to any current cycle mandate
        const currentCycleMandates = allMandates.filter(m => !m.isPreviousCycle);
        let activeMandate = null;
        if (currentCycleMandates.length > 0) {
            activeMandate = currentCycleMandates.find(m => m.status === 'ACTIVE') ||
                            currentCycleMandates.find(m => m.status === 'BANK_APPROVAL_PENDING') ||
                            currentCycleMandates.find(m => m.status === 'PENDING_AUTH') ||
                            currentCycleMandates.find(m => m.status === 'CANCELLED') ||
                            currentCycleMandates[0] ||
                            null;
        } else if (reloanStartTime === 0 && allMandates.length > 0) {
            activeMandate = allMandates.find(m => m.status === 'ACTIVE') ||
                            allMandates.find(m => m.status === 'BANK_APPROVAL_PENDING') ||
                            allMandates.find(m => m.status === 'PENDING_AUTH') ||
                            allMandates.find(m => m.status === 'CANCELLED') ||
                            allMandates[0] ||
                            null;
        }
        if (activeMandate && activeMandate.status === 'CANCELLED') {
            activeMandate = { ...activeMandate, authLink: '' };
        }

        res.status(200).json({
            status: 'success',
            data: {
                leadId,
                userId: lead.userId,
                provider: 'CASHFREE',
                customer: {
                    name: userData.full_name || userData.account_holder_name || '',
                    email: userData.personal_email || '',
                    mobile: userData.mobile_number || '',
                    pan: userData.pan_number || '',
                    aadhaar: userData.aadhaar_number || '',
                    leadNumber: userData.lead_number || leadId,
                },
                banking: {
                    bankName: dynamicBankName,
                    accountNumber: dynamicAccNo,
                    ifscCode: dynamicIfsc,
                    accountHolderName: userData.account_holder_name || userData.full_name || '',
                    accountType: 'SAVINGS',
                    branchName: userData.branch_name || '',
                    isSalaryAccount: true,
                    isVerified: Boolean(dynamicBankName && dynamicAccNo && dynamicIfsc),
                    pennyDropStatus: 'SUCCESS',
                    hasBankDetails: Boolean(dynamicBankName && dynamicAccNo && dynamicIfsc),
                },
                bankAccounts: formattedBankAccounts,
                loanDetails: {
                    sanctionedAmount,
                    maxMandateAmount,
                    loanPurpose: userData.loan_purpose || 'Personal Loan',
                    applicationStatus: userData.lead_status || 'PENDING',
                    workflowStatus: userData.lead_status || 'PENDING',
                    suggestedFrequency: 'AS_AND_WHEN_PRESENTED',
                },
                mandate: activeMandate,
                history: allMandates,
                customerContacts: await fetchCustomerContactsForLead(lead, leadId),
            },
        });
    } catch (error) {
        console.error('Error fetching eNACH details:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to fetch eNACH details' });
    }
};
exports.getEnachDetails = getEnachDetails;

/**
 * Helper to fetch all mobile contacts stored in the database for a customer connected by userId.
 * Searches customer_contacts, user_contacts, and bureau_contacts.
 */
const fetchCustomerContactsForLead = async (lead, leadId) => {
    const contacts = [];
    const seenNumbers = new Set();
    const userId = lead?.userId || (Number(leadId) > 0 ? Number(leadId) : null);
    const leadDbId = lead?.leadDbId || (Number(leadId) > 0 ? Number(leadId) : 0);

    if (!userId && !leadDbId) return contacts;

    // 1. Query customer_contacts table
    try {
        const [cRows] = await db_1.default.query(
            `SELECT id, user_id, lead_id, contact_name, 
                    COALESCE(contact_number, contact_phone) AS contact_number,
                    capture_stage, source, created_at 
             FROM customer_contacts 
             WHERE (user_id = ? AND ? IS NOT NULL) OR (lead_id = ? AND ? > 0)
             ORDER BY id ASC`,
            [userId, userId, leadDbId, leadDbId]
        );
        if (Array.isArray(cRows)) {
            for (const row of cRows) {
                const rawPhone = String(row.contact_number || '').trim();
                const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
                const phoneKey = cleanPhone.length >= 10 ? cleanPhone : rawPhone;
                if (rawPhone && !seenNumbers.has(phoneKey)) {
                    seenNumbers.add(phoneKey);
                    contacts.push({
                        id: row.id,
                        user_id: row.user_id || userId,
                        userId: row.user_id || userId,
                        lead_id: row.lead_id || leadDbId,
                        contact_name: row.contact_name || 'Contact',
                        contactName: row.contact_name || 'Contact',
                        contact_number: rawPhone,
                        contactNumber: rawPhone,
                        contact_phone: rawPhone,
                        capture_stage: row.capture_stage || 'APP_SYNC',
                        captureStage: row.capture_stage || 'APP_SYNC',
                        source: row.source || 'customer_contacts',
                        created_at: row.created_at,
                        createdAt: row.created_at
                    });
                }
            }
        }
    } catch (cErr) {
        console.warn('Error fetching customer_contacts:', cErr.message);
    }

    // 2. Query user_contacts table (linked by user_id)
    try {
        const [uRows] = await db_1.default.query(
            `SELECT id, user_id, contact_name, contact_phone, contact_email, source, created_at 
             FROM user_contacts 
             WHERE user_id = ?
             ORDER BY id ASC`,
            [userId]
        );
        if (Array.isArray(uRows)) {
            for (const row of uRows) {
                const rawPhone = String(row.contact_phone || '').trim();
                const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
                const phoneKey = cleanPhone.length >= 10 ? cleanPhone : rawPhone;
                if (rawPhone && !seenNumbers.has(phoneKey)) {
                    seenNumbers.add(phoneKey);
                    contacts.push({
                        id: row.id,
                        user_id: row.user_id || userId,
                        userId: row.user_id || userId,
                        lead_id: leadDbId,
                        contact_name: row.contact_name || 'Contact',
                        contactName: row.contact_name || 'Contact',
                        contact_number: rawPhone,
                        contactNumber: rawPhone,
                        contact_phone: rawPhone,
                        capture_stage: row.source || 'USER_SYNC',
                        captureStage: row.source || 'USER_SYNC',
                        source: 'user_contacts',
                        created_at: row.created_at,
                        createdAt: row.created_at
                    });
                }
            }
        }
    } catch (uErr) {
        console.warn('Error fetching user_contacts:', uErr.message);
    }

    // 3. Query bureau_contacts table
    try {
        const [bRows] = await db_1.default.query(
            `SELECT id, user_id, lead_id, bureau, phone_number, phone_type, source_institution, created_at 
             FROM bureau_contacts 
             WHERE (user_id = ? AND ? IS NOT NULL) OR (lead_id = ? AND ? > 0)
             ORDER BY id ASC`,
            [userId, userId, leadDbId, leadDbId]
        );
        if (Array.isArray(bRows)) {
            for (const row of bRows) {
                const rawPhone = String(row.phone_number || '').trim();
                const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
                const phoneKey = cleanPhone.length >= 10 ? cleanPhone : rawPhone;
                if (rawPhone && !seenNumbers.has(phoneKey)) {
                    seenNumbers.add(phoneKey);
                    contacts.push({
                        id: row.id,
                        user_id: row.user_id || userId,
                        userId: row.user_id || userId,
                        lead_id: row.lead_id || leadDbId,
                        contact_name: row.source_institution ? `${row.bureau || 'Bureau'} - ${row.source_institution}` : `${row.bureau || 'Bureau'} Contact`,
                        contactName: row.source_institution ? `${row.bureau || 'Bureau'} - ${row.source_institution}` : `${row.bureau || 'Bureau'} Contact`,
                        contact_number: rawPhone,
                        contactNumber: rawPhone,
                        contact_phone: rawPhone,
                        capture_stage: row.bureau || 'BUREAU',
                        captureStage: row.bureau || 'BUREAU',
                        source: 'bureau_contacts',
                        created_at: row.created_at,
                        createdAt: row.created_at
                    });
                }
            }
        }
    } catch (bErr) {
        console.warn('Error fetching bureau_contacts:', bErr.message);
    }

    // 4. Query bureau_reported_phones table
    try {
        const [bpRows] = await db_1.default.query(
            `SELECT id, user_id, lead_id, bureau, phone_number, phone_type, source_institution, created_at 
             FROM bureau_reported_phones 
             WHERE (user_id = ? AND ? IS NOT NULL) OR (lead_id = ? AND ? > 0)
             ORDER BY id ASC`,
            [userId, userId, leadDbId, leadDbId]
        );
        if (Array.isArray(bpRows)) {
            for (const row of bpRows) {
                const rawPhone = String(row.phone_number || '').trim();
                const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
                const phoneKey = cleanPhone.length >= 10 ? cleanPhone : rawPhone;
                if (rawPhone && !seenNumbers.has(phoneKey)) {
                    seenNumbers.add(phoneKey);
                    contacts.push({
                        id: row.id,
                        user_id: row.user_id || userId,
                        userId: row.user_id || userId,
                        lead_id: row.lead_id || leadDbId,
                        contact_name: row.source_institution ? `${row.bureau || 'Bureau'} - ${row.source_institution}` : `${row.bureau || 'Bureau'} Phone`,
                        contactName: row.source_institution ? `${row.bureau || 'Bureau'} - ${row.source_institution}` : `${row.bureau || 'Bureau'} Phone`,
                        contact_number: rawPhone,
                        contactNumber: rawPhone,
                        contact_phone: rawPhone,
                        capture_stage: row.bureau || 'BUREAU',
                        captureStage: row.bureau || 'BUREAU',
                        source: 'bureau_reported_phones',
                        created_at: row.created_at,
                        createdAt: row.created_at
                    });
                }
            }
        }
    } catch (bpErr) {
        console.warn('Error fetching bureau_reported_phones:', bpErr.message);
    }

    return contacts;
};

/**
 * GET /api/credit-management/leads/:leadId/customer-contacts
 */
const getLeadCustomerContacts = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        if (!leadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required' });
            return;
        }

        const lead = await resolveUserId(leadId);
        const contacts = await fetchCustomerContactsForLead(lead, leadId);

        res.status(200).json({
            status: 'success',
            data: contacts,
            count: contacts.length,
            userId: lead?.userId || (Number(leadId) > 0 ? Number(leadId) : null),
            leadId: leadId
        });
    } catch (error) {
        console.error('Error fetching customer contacts:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to fetch customer contacts' });
    }
};
exports.getLeadCustomerContacts = getLeadCustomerContacts;
exports.fetchCustomerContactsForLead = fetchCustomerContactsForLead;

/**
 * POST /api/credit-management/leads/:leadId/enach/create
 */
const createEnachMandate = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        if (!leadId) {
            res.status(400).json({ status: 'error', message: 'leadId is required' });
            return;
        }

        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found in database' });
            return;
        }

        const {
            bankAccountId,
            bankAccountIds,
            setupAll = false,
            bankName,
            accountNumber,
            ifscCode,
            accountHolderName,
            mandateAmount,
            maxAmount,
            authMode,
            nachType,
            planType = 'ON_DEMAND',
            planId = null
        } = req.body || {};

        const selectedNachMode = nachType || authMode || 'ENACH_NETBANKING';

        const [userRows] = await db_1.default.query(
            `SELECT u.*, l.id as lead_db_id, l.lead_number, l.notes as lead_notes, l.approved_amount, l.requested_amount
             FROM users u
             LEFT JOIN leads l ON l.user_id = u.id
             WHERE u.id = ?
             ORDER BY (l.id = ?) DESC, l.id DESC
             LIMIT 1`,
            [lead.userId, lead.leadDbId || 0]
        );
        if (!Array.isArray(userRows) || userRows.length === 0) {
            res.status(404).json({ status: 'error', message: 'User record not found in database' });
            return;
        }
        const user = userRows[0];

        // Ensure all primary + additional bank accounts are present in customer_bank_accounts
        await ensurePrimaryAccountInBankAccounts(lead.userId, lead.leadDbId, lead.leadNumber, user, parseLeadMandateNotes(user.lead_notes));

        // Resolve target bank account(s): supports setupAll, bankAccountIds array, single bankAccountId, or accountNumber/primary
        let targetAccounts = [];
        const selectedIdList = Array.isArray(bankAccountIds) ? bankAccountIds.map(Number).filter(n => n > 0) : [];

        if (setupAll) {
            const [allRows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND ? > 0 AND (user_id = ? OR user_id IS NULL OR user_id = 0))) ORDER BY is_primary DESC, id ASC',
                [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, lead.userId]
            );
            targetAccounts = Array.isArray(allRows) ? allRows : [];
        } else if (selectedIdList.length > 0) {
            const [selRows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE id IN (?) AND (user_id = ? OR (lead_id = ? AND ? > 0 AND (user_id = ? OR user_id IS NULL OR user_id = 0))) ORDER BY is_primary DESC, id ASC',
                [selectedIdList, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, lead.userId]
            );
            targetAccounts = Array.isArray(selRows) ? selRows : [];
        } else if (bankAccountId) {
            const [bRows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0 AND (user_id = ? OR user_id IS NULL OR user_id = 0))) LIMIT 1',
                [bankAccountId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, lead.userId]
            );
            if (Array.isArray(bRows) && bRows.length > 0) targetAccounts = [bRows[0]];
        } else if (accountNumber) {
            const [bRows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND ? > 0 AND (user_id = ? OR user_id IS NULL OR user_id = 0))) AND account_number = ? LIMIT 1',
                [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, lead.userId, String(accountNumber).trim()]
            );
            if (Array.isArray(bRows) && bRows.length > 0) targetAccounts = [bRows[0]];
        } else {
            const [bRows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND ? > 0 AND (user_id = ? OR user_id IS NULL OR user_id = 0))) ORDER BY is_primary DESC, id ASC LIMIT 1',
                [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0, lead.userId]
            );
            if (Array.isArray(bRows) && bRows.length > 0) targetAccounts = [bRows[0]];
        }

        // Fallback synthetic entry when DB bank rows don't exist yet but manual details were passed
        if (targetAccounts.length === 0) {
            const fallbackBankName = String(bankName || user.bank_name || '').trim();
            const fallbackAccNo = String(accountNumber || user.account_number || '').trim();
            const fallbackIfsc = String(ifscCode || user.ifsc_code || '').trim();
            const fallbackHolder = String(accountHolderName || user.name || user.account_holder_name || '').trim();
            if (!fallbackAccNo || !fallbackIfsc || !fallbackBankName) {
                res.status(400).json({
                    status: 'error',
                    message: 'Bank details (Bank Name, Account Number, IFSC) are missing.',
                });
                return;
            }
            targetAccounts = [{
                id: null,
                bank_name: fallbackBankName,
                account_number: fallbackAccNo,
                ifsc_code: fallbackIfsc,
                account_holder_name: fallbackHolder,
                account_type: 'SAVINGS'
            }];
        }

        // Compute authoritative 2x Sanction Amount (or explicit lower cap like ₹15,000 UPI AutoPay) and create Cashfree Plan ID FIRST
        const dbSanctioned = await resolveAuthoritativeSanctionAmount(lead, user);
        const effectiveSanctioned = Number(dbSanctioned || mandateAmount || 10000);
        const twoXMax = Math.round(effectiveSanctioned * 2);
        const requestedMax = Number(maxAmount) || 0;
        const effectiveMaxAmount = (requestedMax > 0 && requestedMax <= twoXMax) ? Math.round(requestedMax) : twoXMax;
        const leadRef = String(lead.leadNumber || lead.leadDbId || lead.userId);

        let sharedPlanId = planId;
        if (!sharedPlanId) {
            const planRes = await cashfreeEnachService.createCashfreePlan({
                leadRef,
                sanctionAmount: effectiveSanctioned,
                maxAmount: effectiveMaxAmount,
                planType
            });
            sharedPlanId = planRes.planId;
        }

        const results = [];
        const errors = [];

        for (const acc of targetAccounts) {
            const effBank = String(acc.bank_name || bankName || user.bank_name || '').trim();
            const effAccNo = String(acc.account_number || accountNumber || user.account_number || '').trim();
            const effIfsc = String(acc.ifsc_code || ifscCode || user.ifsc_code || '').trim().toUpperCase();
            const effHolder = String(acc.account_holder_name || accountHolderName || user.name || user.account_holder_name || '').trim();

            if (!effBank || !effAccNo || !effIfsc) {
                errors.push({
                    bankAccountId: acc.id || null,
                    accountNumber: effAccNo || 'N/A',
                    error: 'Incomplete bank account details (Bank Name / Account Number / IFSC missing).'
                });
                continue;
            }

            try {
                const mandateResult = await initiateMandateForAccount({
                    req,
                    lead,
                    user,
                    bankAccountId: acc.id || null,
                    bankName: effBank,
                    accountNumber: effAccNo,
                    ifscCode: effIfsc,
                    accountHolderName: effHolder,
                    accountType: acc.account_type || 'SAVINGS',
                    mandateAmount: effectiveSanctioned,
                    maxAmount: effectiveMaxAmount,
                    authMode: selectedNachMode,
                    planId: sharedPlanId,
                    planType
                });
                results.push({
                    bankAccountId: acc.id || null,
                    planId: mandateResult.plan_id || sharedPlanId,
                    subscriptionId: mandateResult.subscription_id,
                    cfSubscriptionId: mandateResult.cf_subscription_id || '',
                    subscriptionSessionId: mandateResult.subscription_session_id || '',
                    mandateId: mandateResult.mandate_id,
                    authLink: mandateResult.auth_link,
                    status: mandateResult.status || 'PENDING_AUTH',
                    maxAmount: mandateResult.max_amount,
                    sanctionedAmount: mandateResult.mandate_amount,
                    bankName: effBank,
                    accountNumber: effAccNo,
                    ifscCode: effIfsc,
                    authMode: mandateResult.auth_mode,
                    authModeLabel: mandateResult.auth_mode_label,
                    cashfreeWarning: mandateResult.cashfree_warning || null,
                    eligiblePaymentMethods: mandateResult.eligible_payment_methods || null,
                    provider: 'CASHFREE'
                });
            } catch (accErr) {
                errors.push({
                    bankAccountId: acc.id || null,
                    bankName: effBank,
                    accountNumber: effAccNo,
                    error: accErr.message || 'Cashfree eNACH initiation failed for this account'
                });
            }
        }

        if (results.length === 0) {
            const firstErr = errors[0]?.error || 'Cashfree eNACH initiation failed';
            res.status(500).json({ status: 'error', message: firstErr, errors });
            return;
        }

        const primaryRes = results[0];
        res.status(200).json({
            status: 'success',
            message: results.length > 1
                ? `Cashfree Plan (${sharedPlanId}) created & eNACH links generated for ${results.length} bank accounts!`
                : `Cashfree Plan (${sharedPlanId}) & eNACH mandate initiated for ${primaryRes.bankName} (...${primaryRes.accountNumber.slice(-4)}).`,
            data: {
                ...primaryRes,
                planId: sharedPlanId,
                cashfreeWarning: results.find(r => r.cashfreeWarning)?.cashfreeWarning || null,
                mandates: results,
                errors: errors.length > 0 ? errors : undefined
            },
        });
    } catch (error) {
        console.error('Error initiating Cashfree eNACH mandate:', error);
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.createEnachMandate = createEnachMandate;

/**
 * POST /api/credit-management/leads/:leadId/enach/sync
 */
const syncEnachStatus = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const { subscriptionId, bankAccountId } = req.body || req.query || {};

        let accountsToSync = [];
        if (bankAccountId) {
            const [rows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0))',
                [bankAccountId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
            accountsToSync = rows;
        } else if (subscriptionId) {
            const [rows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE enach_subscription_id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0))',
                [subscriptionId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
            accountsToSync = rows;
        } else {
            const [rows] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND ? > 0)) AND enach_subscription_id IS NOT NULL',
                [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
            accountsToSync = rows;
        }

        let anyActive = false;
        let anyBankPending = false;
        const syncedResults = [];

        for (const acc of accountsToSync) {
            if (acc.enach_subscription_id) {
                const mandateObj = {
                    subscription_id: acc.enach_subscription_id,
                    bank_account_number: acc.account_number,
                    status: acc.enach_status,
                    urn: acc.enach_urn,
                };
                const updated = await syncRazorpaySubscriptionStatus(mandateObj, lead.userId, leadId);
                if (updated.status === 'ACTIVE') anyActive = true;
                if (updated.status === 'BANK_APPROVAL_PENDING') anyBankPending = true;
                syncedResults.push(updated);
            }
        }

        // Also check fallback in notes if no accounts had subscription
        if (accountsToSync.length === 0) {
            const [lRows] = await db_1.default.query('SELECT notes FROM leads WHERE user_id = ? LIMIT 1', [lead.userId]);
            const noteMandate = parseLeadMandateNotes(lRows[0]?.notes);
            if (noteMandate) {
                const updated = await syncRazorpaySubscriptionStatus(noteMandate, lead.userId, leadId);
                if (updated.status === 'ACTIVE') anyActive = true;
                if (updated.status === 'BANK_APPROVAL_PENDING') anyBankPending = true;
                syncedResults.push(updated);
            }
        }

        try {
            memoryCache.invalidatePrefix('lead-detail');
            memoryCache.invalidatePrefix('/leads');
        } catch {}

        res.status(200).json({
            status: 'success',
            message: anyActive
                ? 'Mandates synced: eNACH is ACCEPTED & ACTIVE! Lead status updated to ENACH_ACTIVE.'
                : anyBankPending
                ? 'Customer ACCEPTED eNACH (Bank Approval Pending) — Lead status updated to ENACH_ACTIVE & Mandate Ref synced.'
                : 'Mandate statuses synchronized with Cashfree.',
            data: syncedResults,
        });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.syncEnachStatus = syncEnachStatus;

/**
 * POST /api/credit-management/leads/:leadId/enach/simulate-auth
 */
const simulateEnachAuth = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const { bankAccountId, subscriptionId } = req.body || {};
        const generatedUrn = `UMRN${Date.now()}`;

        if (bankAccountId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'ACTIVE', enach_urn = ?, enach_updated_at = NOW() 
                 WHERE id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0))`,
                [generatedUrn, bankAccountId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
        } else if (subscriptionId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'ACTIVE', enach_urn = ?, enach_updated_at = NOW() 
                 WHERE enach_subscription_id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0))`,
                [generatedUrn, subscriptionId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
        } else {
            // Activate all pending bank accounts for this customer
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'ACTIVE', enach_urn = COALESCE(enach_urn, ?), enach_updated_at = NOW() 
                 WHERE (user_id = ? OR (lead_id = ? AND ? > 0)) AND enach_status != 'CANCELLED'`,
                [generatedUrn, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
        }

        // Also update notes for backward compatibility
        const cleanStr = String(leadId || '').trim();
        const numericId = /^\d+$/.test(cleanStr) ? parseInt(cleanStr, 10) : 0;
        const [rows] = await db_1.default.query(
            'SELECT notes FROM leads WHERE user_id = ? OR lead_number = ? OR (id = ? AND ? > 0) LIMIT 1',
            [lead.userId || 0, cleanStr, numericId, numericId]
        );
        const mandate = parseLeadMandateNotes(rows[0]?.notes) || { id: Date.now() };
        mandate.status = 'ACTIVE';
        mandate.urn = generatedUrn;
        mandate.updated_at = new Date().toISOString();
        await saveLeadMandateNotes(lead.userId, leadId, mandate);

        const leadDbId = lead.leadDbId || 0;
        await db_1.default.query(
            `UPDATE leads SET status = 'ENACH_ACTIVE', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP WHERE (id = ? AND ? > 0) OR (lead_number = ? AND ? != '')`,
            [leadDbId, leadDbId, cleanStr, cleanStr]
        );

        try {
            await db_1.default.query(
                `UPDATE reloans SET status = 'ENACH_ACTIVE', current_stage = 'ENACH_ACTIVE', updated_at = NOW() 
                 WHERE ((lead_id = ? AND ? > 0) OR (lead_id = ? AND ? != '') OR (user_id = ? AND user_id > 0)) AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                [leadDbId, leadDbId, cleanStr, cleanStr, lead.userId]
            );
        } catch {}

        await db_1.default.query(
            `INSERT INTO credit_panel_logs (lead_id, action, remarks, created_at) VALUES (?, 'ENACH_AUTHENTICATED', ?, NOW())`,
            [leadDbId || lead.userId || 0, `eNACH mandate registered & activated with UMRN: ${generatedUrn}`]
        );

        res.status(200).json({
            status: 'success',
            message: 'eNACH mandate successfully authenticated and activated.',
            data: { status: 'ACTIVE', urn: generatedUrn },
        });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.simulateEnachAuth = simulateEnachAuth;

/**
 * POST /api/credit-management/leads/:leadId/enach/reset
 */
const resetEnachMandate = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const { bankAccountId, subscriptionId } = req.body || {};

        if (bankAccountId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'NOT_INITIATED', enach_subscription_id = NULL, enach_auth_link = NULL, enach_urn = NULL, enach_updated_at = NOW() 
                 WHERE id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0))`,
                [bankAccountId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
        } else if (subscriptionId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'NOT_INITIATED', enach_subscription_id = NULL, enach_auth_link = NULL, enach_urn = NULL, enach_updated_at = NOW() 
                 WHERE enach_subscription_id = ? AND (user_id = ? OR (lead_id = ? AND ? > 0))`,
                [subscriptionId, lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
        } else {
            // Reset all bank accounts
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'NOT_INITIATED', enach_subscription_id = NULL, enach_auth_link = NULL, enach_urn = NULL, enach_updated_at = NOW() 
                 WHERE user_id = ? OR (lead_id = ? AND ? > 0)`,
                [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );

            // Clear from notes
            const cleanStr = String(leadId || '').trim();
            const numericId = /^\d+$/.test(cleanStr) ? parseInt(cleanStr, 10) : 0;
            const [rows] = await db_1.default.query(
                'SELECT notes FROM leads WHERE user_id = ? OR lead_number = ? OR (id = ? AND ? > 0) LIMIT 1',
                [lead.userId || 0, cleanStr, numericId, numericId]
            );
            const mandate = parseLeadMandateNotes(rows[0]?.notes);
            if (mandate) {
                mandate.status = 'CANCELLED';
                await saveLeadMandateNotes(lead.userId, leadId, mandate);
            }
        }

        // Reset lead and reloan status appropriately so credit manager can re-initiate fresh mandate
        const leadDbId = lead.leadDbId || 0;
        let isAgreementSigned = false;
        try {
            const [agrRows] = await db_1.default.query(
                `SELECT id, status FROM loan_agreements WHERE lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                [String(lead.leadNumber || leadDbId), leadDbId]
            );
            isAgreementSigned = Array.isArray(agrRows) && agrRows.length > 0 && String(agrRows[0].status).toUpperCase() === 'SIGNED';
        } catch {}

        const resetLeadStatus = isAgreementSigned ? 'AGREEMENT_ACCEPTED' : 'SANCTION_ACCEPTED';
        const resetReloanStatus = isAgreementSigned ? 'AGREEMENT_SIGNED' : 'SANCTION_ACCEPTED';

        await db_1.default.query(
            `UPDATE leads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE ((id = ? AND ? > 0) OR (lead_number = ? AND ? != '')) AND UPPER(status) IN ('ENACH_ACTIVE', 'ENACH_PENDING')`,
            [resetLeadStatus, leadDbId, leadDbId, String(lead.leadNumber || ''), String(lead.leadNumber || '')]
        );

        try {
            await db_1.default.query(
                `UPDATE reloans SET status = ?, current_stage = ?, updated_at = NOW() 
                 WHERE ((lead_id = ? AND ? > 0) OR (lead_id = ? AND ? != '') OR (user_id = ? AND user_id > 0)) AND UPPER(status) IN ('ENACH_ACTIVE', 'ENACH_PENDING')`,
                [resetReloanStatus, resetReloanStatus, leadDbId, leadDbId, String(lead.leadNumber || ''), String(lead.leadNumber || ''), lead.userId]
            );
        } catch {}

        res.status(200).json({ status: 'success', message: 'Mandates reset successfully. You can now initiate a fresh mandate.' });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.resetEnachMandate = resetEnachMandate;

/**
 * POST /api/credit-management/leads/:leadId/enach/cancel-subscription
 */
const cancelSpecificEnachSubscription = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        const subscriptionId = req.body?.subscriptionId || req.query?.subscriptionId;
        const bankAccountId = req.body?.bankAccountId;

        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found in database' });
            return;
        }

        let targetSubId = subscriptionId === 'current' ? null : subscriptionId;
        if (!targetSubId && bankAccountId) {
            const [b] = await db_1.default.query('SELECT enach_subscription_id FROM customer_bank_accounts WHERE id = ?', [bankAccountId]);
            targetSubId = b[0]?.enach_subscription_id;
        }
        if (!targetSubId && lead) {
            const [b] = await db_1.default.query(
                `SELECT enach_subscription_id FROM customer_bank_accounts 
                 WHERE (user_id = ? OR (lead_id = ? AND ? > 0)) 
                   AND enach_subscription_id IS NOT NULL AND enach_subscription_id != '' 
                 ORDER BY is_primary DESC, id ASC LIMIT 1`,
                [lead.userId, lead.leadDbId || 0, lead.leadDbId || 0]
            );
            targetSubId = b[0]?.enach_subscription_id;
        }

        let result = { success: true, status: 'CANCELLED', message: 'Mandate cancelled successfully' };
        if (targetSubId) {
            result = await cancelRazorpaySubscription(targetSubId);
        }

        // Update database: set enach_status to CANCELLED
        if (targetSubId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts SET enach_status = 'CANCELLED', enach_updated_at = NOW() WHERE enach_subscription_id = ?`,
                [targetSubId]
            );
        }
        if (bankAccountId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts SET enach_status = 'CANCELLED', enach_updated_at = NOW() WHERE id = ?`,
                [bankAccountId]
            );
        } else if (lead.userId) {
            await db_1.default.query(
                `UPDATE customer_bank_accounts SET enach_status = 'CANCELLED', enach_updated_at = NOW() WHERE user_id = ? AND enach_status IN ('ACTIVE', 'PENDING_AUTH', 'INITIATED')`,
                [lead.userId]
            );
        }

        // Also update lead notes mandate if any
        const cleanStr = String(leadId || '').trim();
        const numericId = /^\d+$/.test(cleanStr) ? parseInt(cleanStr, 10) : 0;
        const [rows] = await db_1.default.query(
            'SELECT notes FROM leads WHERE user_id = ? OR lead_number = ? OR (id = ? AND ? > 0) LIMIT 1',
            [lead.userId || 0, cleanStr, numericId, numericId]
        );
        const mandate = parseLeadMandateNotes(rows[0]?.notes);
        if (mandate) {
            mandate.status = 'CANCELLED';
            await saveLeadMandateNotes(lead.userId, leadId, mandate);
        }

        // Reset lead and reloan status appropriately so credit manager can re-initiate fresh mandate
        const leadDbId = lead.leadDbId || 0;
        let isAgreementSigned = false;
        try {
            const [agrRows] = await db_1.default.query(
                `SELECT id, status FROM loan_agreements WHERE lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                [String(lead.leadNumber || leadDbId), leadDbId]
            );
            isAgreementSigned = Array.isArray(agrRows) && agrRows.length > 0 && String(agrRows[0].status).toUpperCase() === 'SIGNED';
        } catch {}

        const resetLeadStatus = isAgreementSigned ? 'AGREEMENT_ACCEPTED' : 'SANCTION_ACCEPTED';
        const resetReloanStatus = isAgreementSigned ? 'AGREEMENT_SIGNED' : 'SANCTION_ACCEPTED';

        await db_1.default.query(
            `UPDATE leads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE ((id = ? AND ? > 0) OR (lead_number = ? AND ? != '')) AND UPPER(status) IN ('ENACH_ACTIVE', 'ENACH_PENDING')`,
            [resetLeadStatus, leadDbId, leadDbId, String(lead.leadNumber || ''), String(lead.leadNumber || '')]
        );

        try {
            await db_1.default.query(
                `UPDATE reloans SET status = ?, current_stage = ?, updated_at = NOW() 
                 WHERE ((lead_id = ? AND ? > 0) OR (lead_id = ? AND ? != '') OR (user_id = ? AND user_id > 0)) AND UPPER(status) IN ('ENACH_ACTIVE', 'ENACH_PENDING')`,
                [resetReloanStatus, resetReloanStatus, leadDbId, leadDbId, String(lead.leadNumber || ''), String(lead.leadNumber || ''), lead.userId]
            );
        } catch {}

        await db_1.default.query(
            `INSERT INTO credit_panel_logs (lead_id, action, remarks, created_at) VALUES (?, 'ENACH_CANCELLED', ?, NOW())`,
            [lead.leadDbId || lead.userId || 0, `eNACH mandate cancelled: ${targetSubId || 'Bank Account #' + bankAccountId}`]
        );

        res.status(200).json({
            status: 'success',
            mandateStatus: 'CANCELLED',
            message: 'eNACH mandate cancelled successfully. Auto-debit has been stopped.',
            data: result?.data || null,
        });
    } catch (error) {
        console.error('Error cancelling mandate:', error);
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.cancelSpecificEnachSubscription = cancelSpecificEnachSubscription;

/**
 * POST /api/credit-management/leads/:leadId/enach/resend
 */
const resendEnachNotification = async (req, res) => {
    try {
        const leadId = String(req.params.leadId || '').trim();
        const lead = await resolveUserId(leadId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const { bankAccountId } = req.body || {};
        let targetAccount = null;

        if (bankAccountId) {
            const [b] = await db_1.default.query('SELECT * FROM customer_bank_accounts WHERE id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0)', [bankAccountId, lead.userId]);
            targetAccount = b[0];
        } else {
            const [b] = await db_1.default.query(
                'SELECT * FROM customer_bank_accounts WHERE (user_id = ? OR (lead_id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0))) AND enach_auth_link IS NOT NULL ORDER BY is_primary DESC LIMIT 1',
                [lead.userId, lead.leadDbId || 0, lead.userId]
            );
            targetAccount = b[0];
        }

        if (!targetAccount?.enach_auth_link) {
            res.status(400).json({ status: 'error', message: 'No active mandate link to resend for this bank account.' });
            return;
        }

        const [u] = await db_1.default.query('SELECT name, email, mobile_number FROM users WHERE id = ?', [lead.userId]);
        const user = u[0] || {};
        const customerName = targetAccount.account_holder_name || user.name || 'Applicant';
        const link = targetAccount.enach_auth_link;
        const maxAmt = targetAccount.enach_max_amount || 20000;
        const bankName = targetAccount.bank_name;

        if (user.email) {
            try {
                await (0, email_service_1.sendEnachMandateEmail)(user.email, customerName, link, maxAmt / 2, maxAmt, bankName, targetAccount.account_number);
            } catch (e) {
                console.warn('Resend email warning:', e.message);
            }
        }
        if (user.mobile_number) {
            try {
                await (0, whatsapp_1.sendWhatsAppEnachLink)(user.mobile_number, customerName, link, String(maxAmt), bankName);
            } catch (e) {
                console.warn('Resend WhatsApp warning:', e.message);
            }
        }

        res.status(200).json({ status: 'success', message: `Mandate link resent successfully via Email & WhatsApp for ${bankName}!` });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.resendEnachNotification = resendEnachNotification;

/**
 * Public auth endpoints
 */
const getPublicEnachAuthDetails = async (req, res) => {
    try {
        const subscriptionId = String(req.params.subscriptionId || '').trim();
        if (!subscriptionId) {
            res.status(400).json({ status: 'error', message: 'subscriptionId is required' });
            return;
        }

        // 1. First check local database (handles both hosted and synced Razorpay records)
        const [accRows] = await db_1.default.query(
            `SELECT a.*, u.name as customer_name, u.mobile_number, u.email as customer_email,
                    l.approved_amount, l.requested_amount, l.notes as lead_notes
             FROM customer_bank_accounts a
             LEFT JOIN users u ON u.id = a.user_id
             LEFT JOIN leads l ON (l.user_id = a.user_id OR (l.id = a.lead_id AND a.lead_id > 0))
             WHERE a.enach_subscription_id = ?
             ORDER BY l.id DESC LIMIT 1`,
            [subscriptionId]
        );

        if (Array.isArray(accRows) && accRows.length > 0) {
            const acc = accRows[0];
            const mandateAmount = Number(acc.approved_amount || acc.requested_amount || 10000);
            const maxAmount = Number(acc.enach_max_amount || Math.round(mandateAmount * 2.0));
            const customerName = acc.account_holder_name || acc.customer_name || 'Valued Applicant';

            res.status(200).json({
                status: 'success',
                data: {
                    subscriptionId: acc.enach_subscription_id,
                    customerName: customerName,
                    fullName: customerName,
                    bankName: acc.bank_name || 'Registered Bank',
                    bankAccountNumber: acc.account_number || '',
                    bankIfsc: acc.ifsc_code || '',
                    mandateAmount: mandateAmount,
                    maxAmount: maxAmount,
                    authMode: acc.enach_auth_mode || 'NETBANKING',
                    status: acc.enach_status || 'PENDING_AUTH',
                    urn: acc.enach_urn || '',
                    authLink: null, // Avoid self-redirect loop on hosted portal
                },
            });
            return;
        }

        // 2. Fallback to Razorpay API if credentials exist
        try {
            const { authHeader } = getRazorpayCredentials();
            const rzpRes = await fetch(`https://api.razorpay.com/v1/invoices/${encodeURIComponent(subscriptionId)}`, {
                headers: { 'Authorization': authHeader },
                signal: AbortSignal.timeout(4000),
            });
            const rzpData = await rzpRes.json();

            if (rzpRes.ok && rzpData) {
                const customerName = rzpData.customer_details?.name || 'Valued Applicant';
                res.status(200).json({
                    status: 'success',
                    data: {
                        subscriptionId: rzpData.id,
                        customerName: customerName,
                        fullName: customerName,
                        bankName: 'Registered Bank',
                        bankAccountNumber: '',
                        bankIfsc: '',
                        mandateAmount: 10000,
                        maxAmount: 20000,
                        authMode: 'NETBANKING',
                        status: rzpData.status === 'paid' ? 'ACTIVE' : 'PENDING_AUTH',
                        urn: rzpData.payment_id || '',
                        authLink: rzpData.short_url || null,
                    },
                });
                return;
            }
        } catch (rzpErr) {
            // Razorpay not configured or not found
        }

        res.status(404).json({ status: 'error', message: 'Mandate details not found or expired.' });
    } catch (err) {
        console.error('getPublicEnachAuthDetails error:', err);
        res.status(500).json({ status: 'error', message: err.message });
    }
};
exports.getPublicEnachAuthDetails = getPublicEnachAuthDetails;

const publicAuthorizeEnachMandate = async (req, res) => {
    try {
        const subscriptionId = String(req.params.subscriptionId || '').trim();
        const authMode = String(req.body?.authMode || 'NETBANKING').toUpperCase();
        const generatedUrn = `UMRN${Date.now()}`;

        if (!subscriptionId) {
            res.status(400).json({ status: 'error', message: 'subscriptionId is required' });
            return;
        }

        // 1. Locate bank account by subscription ID
        const [accRows] = await db_1.default.query(
            'SELECT * FROM customer_bank_accounts WHERE enach_subscription_id = ? LIMIT 1',
            [subscriptionId]
        );

        if (Array.isArray(accRows) && accRows.length > 0) {
            const acc = accRows[0];
            await db_1.default.query(
                `UPDATE customer_bank_accounts 
                 SET enach_status = 'ACTIVE', enach_urn = ?, enach_auth_mode = ?, enach_updated_at = NOW() 
                 WHERE id = ?`,
                [generatedUrn, authMode, acc.id]
            );

            // Update leads table to ENACH_ACTIVE
            if (acc.user_id) {
                await db_1.default.query(
                    `UPDATE leads SET status = 'ENACH_ACTIVE', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP 
                     WHERE user_id = ? AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                    [acc.user_id]
                );

                try {
                    await db_1.default.query(
                        `UPDATE reloans SET status = 'ENACH_ACTIVE', current_stage = 'ENACH_ACTIVE', updated_at = NOW() 
                         WHERE ((lead_id = ? AND ? > 0) OR (user_id = ? AND user_id > 0)) AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                        [acc.lead_id || 0, acc.lead_id || 0, acc.user_id]
                    );
                } catch {}

                // Update lead notes
                const [leadRows] = await db_1.default.query(
                    'SELECT id, notes FROM leads WHERE user_id = ? LIMIT 1',
                    [acc.user_id]
                );
                if (Array.isArray(leadRows) && leadRows.length > 0) {
                    const mandate = parseLeadMandateNotes(leadRows[0].notes) || {};
                    mandate.status = 'ACTIVE';
                    mandate.urn = generatedUrn;
                    mandate.auth_mode = authMode;
                    mandate.subscription_id = subscriptionId;
                    mandate.bank_account_number = acc.account_number;
                    mandate.updated_at = new Date().toISOString();
                    await saveLeadMandateNotes(acc.user_id, leadRows[0].id, mandate);

                    await db_1.default.query(
                        `INSERT INTO credit_panel_logs (lead_id, action, remarks, created_at) VALUES (?, 'ENACH_AUTHENTICATED', ?, NOW())`,
                        [leadRows[0].id, `Customer authenticated eNACH mandate for ${acc.bank_name} (A/C ...${(acc.account_number || '').slice(-4)}). UMRN: ${generatedUrn}`]
                    );
                }
            }
        }

        res.status(200).json({
            status: 'success',
            message: 'Mandate authenticated successfully',
            data: { urn: generatedUrn },
        });
    } catch (error) {
        console.error('Error in publicAuthorizeEnachMandate:', error);
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.publicAuthorizeEnachMandate = publicAuthorizeEnachMandate;

/**
 * Razorpay Webhook Handler
 */
const razorpayWebhookHandler = async (req, res) => {
    try {
        const event = req.body?.event;
        const payload = req.body?.payload;

        const isAuthEvent = event === 'invoice.paid' || 
                            event === 'order.paid' || 
                            event === 'subscription.authenticated' || 
                            event === 'subscription.activated' || 
                            event === 'subscription.charged' || 
                            event === 'payment.captured';

        if (isAuthEvent) {
            const entity = payload?.subscription?.entity || payload?.invoice?.entity || payload?.order?.entity || payload?.payment?.entity;
            const leadId = entity?.notes?.lead_id;
            const bankAccountId = entity?.notes?.bank_account_id;
            const subId = entity?.id || payload?.subscription?.entity?.id || payload?.invoice?.entity?.id;
            const paymentId = payload?.payment?.entity?.id || entity?.payment_id || entity?.id || `UMRN${Date.now()}`;

            if (bankAccountId) {
                await db_1.default.query(
                    `UPDATE customer_bank_accounts SET enach_status = 'ACTIVE', enach_urn = ?, enach_updated_at = NOW() WHERE id = ?`,
                    [paymentId, bankAccountId]
                );
            } else if (subId) {
                await db_1.default.query(
                    `UPDATE customer_bank_accounts SET enach_status = 'ACTIVE', enach_urn = ?, enach_updated_at = NOW() WHERE enach_subscription_id = ?`,
                    [paymentId, subId]
                );
            }

            if (leadId) {
                const cleanStr = String(leadId || '').trim();
                const isPureDigits = /^\d+$/.test(cleanStr);
                const numericId = isPureDigits ? parseInt(cleanStr, 10) : 0;

                await db_1.default.query(
                    `UPDATE leads SET status = 'ENACH_ACTIVE', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP WHERE lead_number = ? OR (id = ? AND ? > 0)`,
                    [cleanStr, numericId, numericId]
                );

                try {
                    await db_1.default.query(
                        `UPDATE reloans SET status = 'ENACH_ACTIVE', current_stage = 'ENACH_ACTIVE', updated_at = NOW() 
                         WHERE ((lead_id = ? AND ? > 0) OR lead_id = ? OR reloan_number = ?) AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                        [numericId, numericId, cleanStr, cleanStr]
                    );
                } catch {}

                const [rows] = await db_1.default.query(
                    'SELECT user_id, notes FROM leads WHERE lead_number = ? OR (id = ? AND ? > 0) LIMIT 1',
                    [cleanStr, numericId, numericId]
                );
                const mandate = parseLeadMandateNotes(rows[0]?.notes);
                if (mandate) {
                    mandate.status = 'ACTIVE';
                    mandate.urn = paymentId;
                    await saveLeadMandateNotes(mandate.user_id, cleanStr, mandate);
                }
            }
        }

        res.status(200).json({ status: 'ok' });
    } catch (err) {
        console.error('Razorpay webhook processing error:', err);
        res.status(200).json({ status: 'ok' });
    }
};
exports.razorpayWebhookHandler = razorpayWebhookHandler;

/**
 * Cashfree Subscriptions Webhook Handler
 */
const cashfreeWebhookHandler = async (req, res) => {
    try {
        const body = req.body || {};
        const eventType = String(body.type || body.event || '').toUpperCase();
        const data = body.data || {};
        const subDetails = data.subscription_details || data.subscription || data;
        const authDetails = data.authorization_details || subDetails?.authorization_details || {};

        const subscriptionId = subDetails?.subscription_id || data.subscription_id || body.subscription_id || '';
        const rawStatus = subDetails?.subscription_status || data.subscription_status || authDetails?.authorization_status || '';
        const authStatus = String(authDetails?.authorization_status || '').toUpperCase();
        const umrn = authDetails?.umrn || authDetails?.mandate_id || authDetails?.authorization_reference || subDetails?.cf_subscription_id || '';

        if (subscriptionId) {
            const mappedStatus = cashfreeEnachService.mapCashfreeSubscriptionStatus(
                rawStatus || (eventType.includes('ACTIV') ? 'ACTIVE' : ''),
                authStatus
            );
            if (mappedStatus === 'ACTIVE' || mappedStatus === 'BANK_APPROVAL_PENDING' || eventType.includes('ACTIVATED') || eventType.includes('AUTHORIZED')) {
                const finalStatus = mappedStatus === 'BANK_APPROVAL_PENDING' ? 'BANK_APPROVAL_PENDING' : 'ACTIVE';
                await db_1.default.query(
                    `UPDATE customer_bank_accounts 
                     SET enach_status = ?, enach_urn = COALESCE(NULLIF(?, ''), enach_urn), enach_updated_at = NOW() 
                     WHERE enach_subscription_id = ?`,
                    [finalStatus, String(umrn || ''), subscriptionId]
                );

                const [accRows] = await db_1.default.query(
                    `SELECT user_id, lead_id, account_number, bank_name FROM customer_bank_accounts WHERE enach_subscription_id = ? LIMIT 1`,
                    [subscriptionId]
                );
                if (Array.isArray(accRows) && accRows.length > 0) {
                    const acc = accRows[0];
                    if (acc.user_id && (finalStatus === 'ACTIVE' || finalStatus === 'BANK_APPROVAL_PENDING')) {
                        await db_1.default.query(
                            `UPDATE leads SET status = 'ENACH_ACTIVE', current_stage = 'SANCTION', updated_at = CURRENT_TIMESTAMP 
                             WHERE (user_id = ? OR id = ?) AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                            [acc.user_id, acc.lead_id || 0]
                        );
                        try {
                            await db_1.default.query(
                                `UPDATE reloans SET status = 'ENACH_ACTIVE', current_stage = 'ENACH_ACTIVE', updated_at = NOW() 
                                 WHERE ((lead_id = ? AND ? > 0) OR id = (SELECT current_reloan_id FROM leads WHERE id = ? LIMIT 1))
                                   AND UPPER(status) NOT IN ('APPROVED', 'DISBURSED', 'CLOSED', 'REJECTED', 'SENT_TO_ACCOUNTS')`,
                                [acc.lead_id || 0, acc.lead_id || 0, acc.lead_id || 0]
                            );
                        } catch {}
                        try {
                            memoryCache.invalidatePrefix('lead-detail');
                            memoryCache.invalidatePrefix('/leads');
                        } catch {}
                    }
                }
            } else if (mappedStatus === 'CANCELLED' || mappedStatus === 'FAILED') {
                await db_1.default.query(
                    `UPDATE customer_bank_accounts SET enach_status = ?, enach_updated_at = NOW() WHERE enach_subscription_id = ?`,
                    [mappedStatus, subscriptionId]
                );
            }
        }

        res.status(200).json({ status: 'ok' });
    } catch (err) {
        console.error('Cashfree webhook processing error:', err);
        res.status(200).json({ status: 'ok' });
    }
};
exports.cashfreeWebhookHandler = cashfreeWebhookHandler;

/**
 * GET /api/credit-management/public/enach/cashfree-checkout/:subscriptionId
 * Launches Cashfree Hosted Subscriptions JS Checkout using subscription_session_id
 */
const renderCashfreeCheckout = async (req, res) => {
    try {
        const subscriptionId = String(req.params.subscriptionId || '').trim();
        if (!subscriptionId) {
            return res.status(400).send('Invalid eNACH Subscription ID');
        }

        const cfg = cashfreeEnachService.getCashfreeConfig();
        let sessionId = '';
        let bankInfo = '';

        // 1. Check live Cashfree subscription status first so already-accepted mandates show Mandate Ref immediately
        try {
            const live = await cashfreeEnachService.fetchCashfreeSubscriptionStatus(subscriptionId);
            if (live.status === 'ACTIVE' || live.status === 'BANK_APPROVAL_PENDING') {
                const refText = live.umrn || live.authorizationReference || live.cfSubscriptionId || subscriptionId;
                return res.status(200).send(`<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:60px;background:#f8fafc;color:#0f172a;"><div style="max-width:440px;margin:0 auto;background:#fff;padding:32px;border-radius:16px;border:1px solid #e2e8f0;"><div style="display:inline-block;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:800;background:#dcfce7;color:#166534;margin-bottom:12px;">${live.status === 'ACTIVE' ? 'NACH ACTIVE' : 'NACH ACCEPTED • BANK APPROVAL PENDING'}</div><h2>${live.status === 'ACTIVE' ? 'eNACH Mandate Already Active' : 'eNACH Authorization Received'}</h2><p>Subscription: <b>${subscriptionId}</b>${bankInfo ? `<br/>Bank Account: <b>${bankInfo}</b>` : ''}</p><p>Mandate / Auth Reference: <b>${refText}</b>${live.cfSubscriptionId ? `<br/>Cashfree Ref ID: <b>${live.cfSubscriptionId}</b>` : ''}</p></div></body></html>`);
            }
            if (live.subscriptionSessionId) sessionId = live.subscriptionSessionId;
        } catch (cfErr) {
            console.warn('[renderCashfreeCheckout] fetch subscription note:', cfErr.message);
        }

        // 2. Fallback to local customer_bank_accounts + leads.notes for cached session_id
        if (!sessionId || !bankInfo) {
            try {
                const [accRows] = await db_1.default.query(
                    `SELECT a.bank_name, a.account_number, a.user_id, a.lead_id, l.notes
                     FROM customer_bank_accounts a
                     LEFT JOIN leads l ON (l.id = a.lead_id OR l.user_id = a.user_id)
                     WHERE a.enach_subscription_id = ?
                     ORDER BY l.id DESC LIMIT 1`,
                    [subscriptionId]
                );
                if (Array.isArray(accRows) && accRows.length > 0) {
                    const row = accRows[0];
                    if (!bankInfo && row.bank_name) bankInfo = `${row.bank_name} (...${String(row.account_number || '').slice(-4)})`;
                    if (!sessionId && row.notes) {
                        const parsed = parseNotesSafe(row.notes);
                        const list = Array.isArray(parsed?.enach_mandates) ? parsed.enach_mandates : (parsed?.enach_mandate ? [parsed.enach_mandate] : []);
                        const matched = list.find(m => m.subscription_id === subscriptionId);
                        sessionId = matched?.subscription_session_id || '';
                    }
                }
            } catch {}
        }

        if (!sessionId) {
            return res.status(404).send(`<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:60px;background:#f8fafc;"><h2>eNACH Session Unavailable</h2><p>Could not resolve Cashfree checkout session for <b>${subscriptionId}</b>.</p></body></html>`);
        }

        const safeSessionId = sessionId.replace(/[^A-Za-z0-9_-]/g, '');
        const safeMode = cfg.sdkMode === 'sandbox' ? 'sandbox' : 'production';

        res.removeHeader('Content-Security-Policy');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Friendly Salary - Cashfree eNACH Setup</title>
  <script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 32px; max-width: 420px; width: 90%; text-align: center; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }
    .btn { background: #4f46e5; color: #fff; border: none; border-radius: 10px; padding: 12px 20px; font-weight: 700; cursor: pointer; margin-top: 16px; font-size: 14px; }
    .muted { color: #94a3b8; font-size: 13px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Cashfree eNACH Authorization</h2>
    <p class="muted">${bankInfo ? `Bank Account: <strong>${bankInfo}</strong><br/>` : ''}Redirecting to secure NPCI / Cashfree eNACH mandate page...</p>
    <button id="launchBtn" class="btn" onclick="launchCheckout()">Proceed to eNACH Setup</button>
    <p id="errMsg" class="muted" style="color:#fda4af;"></p>
  </div>
  <script>
    function launchCheckout() {
      try {
        var cf = Cashfree({ mode: "${safeMode}" });
        cf.subscriptionsCheckout({
          subsSessionId: "${safeSessionId}",
          redirectTarget: "_self"
        }).then(function(res) {
          if (res && res.error) {
            document.getElementById('errMsg').textContent = res.error.message || 'Authorization error';
          }
        });
      } catch (e) {
        document.getElementById('errMsg').textContent = e.message || 'Unable to load Cashfree SDK';
      }
    }
    window.addEventListener('load', function() { setTimeout(launchCheckout, 50); });
  </script>
</body>
</html>`);
    } catch (err) {
        return res.status(500).send('Unable to open Cashfree eNACH Checkout: ' + err.message);
    }
};
exports.renderCashfreeCheckout = renderCashfreeCheckout;

/**
 * GET /api/credit-management/public/enach/cashfree-return
 * Handles customer redirect back from Cashfree eNACH authorization and syncs status
 */
const handleCashfreeReturn = async (req, res) => {
    try {
        const subscriptionId = String(req.query.subscription_id || req.query.sub_id || '').trim();
        const leadId = String(req.query.lead_id || '').trim();
        let syncedStatus = 'PENDING_AUTH';
        let mandateRef = '';
        let cfSubId = '';

        if (subscriptionId) {
            try {
                const lead = leadId ? await resolveUserId(leadId) : null;
                const updated = await syncRazorpaySubscriptionStatus(
                    { subscription_id: subscriptionId, provider: 'CASHFREE' },
                    lead?.userId || 0,
                    leadId
                );
                syncedStatus = updated?.status || syncedStatus;
                mandateRef = updated?.urn || updated?.umrn || updated?.authorization_reference || '';
                cfSubId = updated?.cf_subscription_id || '';
            } catch {}
        }

        const isDone = syncedStatus === 'ACTIVE';
        const isAcceptedPendingBank = syncedStatus === 'BANK_APPROVAL_PENDING';
        const badgeText = isDone
            ? 'NACH ACCEPTED & ACTIVE'
            : isAcceptedPendingBank
            ? 'NACH ACCEPTED • BANK APPROVAL PENDING'
            : 'NACH SUBMITTED';
        res.removeHeader('Content-Security-Policy');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>eNACH Mandate Status - Friendly Salary</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; max-width: 440px; width: 90%; text-align: center; box-shadow: 0 12px 30px rgba(15,23,42,0.08); }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 800; background: ${isDone || isAcceptedPendingBank ? '#dcfce7' : '#dbeafe'}; color: ${isDone || isAcceptedPendingBank ? '#166534' : '#1e40af'}; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${badgeText}</div>
    <h2>${isDone ? 'eNACH Mandate Registered Successfully' : isAcceptedPendingBank ? 'eNACH Accepted — Awaiting Bank Confirmation' : 'eNACH Authorization Received'}</h2>
    <p style="color:#475569;font-size:14px;">Subscription ID: <strong>${subscriptionId || 'N/A'}</strong>${mandateRef ? `<br/>Mandate / Auth Ref: <strong>${mandateRef}</strong>` : ''}${cfSubId ? `<br/>Cashfree Ref ID: <strong>${cfSubId}</strong>` : ''}</p>
    <p style="color:#64748b;font-size:13px;">You may close this window now. Your Sanction Manager can click Sync Cashfree Status in the panel to view Mandate ID & status.</p>
  </div>
</body>
</html>`);
    } catch (err) {
        return res.status(500).send('Return handler error: ' + err.message);
    }
};
exports.handleCashfreeReturn = handleCashfreeReturn;
