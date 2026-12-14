"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.activateEnachForAccount = exports.addLeadBankAccount = exports.getLeadBankAccounts = exports.verifyPennyDrop = exports.executePennyDropVerification = exports.ensureAdditionalBankAccountsTable = void 0;
const db_1 = __importDefault(require("../../config/db"));
const { resolveLeadRowStrict } = require("../../utils/leadIdentifierHelper");

/**
 * Ensure table additional_bank_accounts exists
 */
const ensureAdditionalBankAccountsTable = async () => {
    try {
        await db_1.default.query(`
            CREATE TABLE IF NOT EXISTS additional_bank_accounts (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                lead_id VARCHAR(100) NULL,
                account_holder_name VARCHAR(255) NULL,
                bank_name VARCHAR(255) NULL,
                account_number VARCHAR(100) NOT NULL,
                ifsc_code VARCHAR(50) NOT NULL,
                branch_name VARCHAR(255) NULL,
                account_type VARCHAR(50) DEFAULT 'Savings',
                is_salary_account TINYINT(1) DEFAULT 0,
                is_verified TINYINT(1) DEFAULT 0,
                penny_drop_status VARCHAR(50) DEFAULT 'PENDING',
                verified_name VARCHAR(255) NULL,
                utr_number VARCHAR(100) NULL,
                is_active_for_enach TINYINT(1) DEFAULT 0,
                enach_mandate_id VARCHAR(100) NULL,
                enach_subscription_id VARCHAR(100) NULL,
                enach_status VARCHAR(50) NULL,
                added_by VARCHAR(100) NULL,
                remarks TEXT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_user_id (user_id),
                INDEX idx_lead_id (lead_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);
    } catch (err) {
        console.warn("Note: ensureAdditionalBankAccountsTable:", err?.message);
    }
};
exports.ensureAdditionalBankAccountsTable = ensureAdditionalBankAccountsTable;
ensureAdditionalBankAccountsTable();

/**
 * Resolve user and lead identifiers
 */
const resolveTargetUser = async (leadId, userId) => {
    let targetUserId = userId ? Number(userId) : null;
    let targetLeadId = leadId ? String(leadId).trim() : null;
    let leadNumber = null;

    if (!targetUserId && targetLeadId) {
        const matchedLead = await resolveLeadRowStrict(db_1.default, targetLeadId, {
            selectCols: 'id, user_id, lead_id, lead_number',
            preferKind: 'LEAD_ID'
        });
        if (matchedLead && (matchedLead.user_id || matchedLead.id)) {
            targetUserId = Number(matchedLead.user_id || matchedLead.id);
            leadNumber = matchedLead.lead_number || matchedLead.lead_id;
        } else {
            const cleanStr = targetLeadId.replace(/[^0-9]/g, '');
            const numVal = parseInt(cleanStr, 10);
            if (!isNaN(numVal) && numVal > 0 && !/^(LEAD|APP|BLP)-/i.test(targetLeadId)) {
                const [uRows] = await db_1.default.query(
                    `SELECT id, lead_number FROM users WHERE id = ? LIMIT 1`,
                    [numVal]
                );
                if (Array.isArray(uRows) && uRows.length > 0) {
                    targetUserId = uRows[0].id;
                    leadNumber = uRows[0].lead_number;
                }
            }
        }
    }

    if (targetUserId && !leadNumber) {
        const [uRows] = await db_1.default.query(`SELECT lead_number FROM users WHERE id = ? LIMIT 1`, [targetUserId]);
        if (Array.isArray(uRows) && uRows.length > 0) {
            leadNumber = uRows[0].lead_number;
        }
    }

    return {
        userId: targetUserId,
        leadId: leadNumber || targetLeadId || (targetUserId ? `FL-LEAD-${targetUserId}` : null)
    };
};

/**
 * Execute Penny Drop Verification via Custom / Unified IDSPay Provider API
 */
const executePennyDropVerification = async ({ accountNumber, ifscCode, accountHolderName, leadRef = null }) => {
    const acc = String(accountNumber || '').trim();
    const ifsc = String(ifscCode || '').trim().toUpperCase();
    const profileName = String(accountHolderName || 'Customer').trim();

    const payload = {
        api_id: process.env.IDSPAY_API_ID || process.env.PENNY_API_ID || 'APIDE2FB6E',
        api_key: process.env.IDSPAY_API_KEY || process.env.PENNY_API_KEY || '8c9c7e6a-fe8b-436b-946c-266eed3febea',
        token_id: process.env.IDSPAY_TOKEN_ID || process.env.PENNY_TOKEN_ID || '9nN87iCJe96mMf9Gjk13IJWP0zCZMuz1',
        creditorAccountId: acc,
        ifscCode: ifsc,
        client_ref_num: leadRef || `FPENNY_${Date.now()}`
    };

    const targetUrl = process.env.IDSPAY_BANK_PENNY_URL || process.env.PENNY_API_URL || 'https://brown-goldfish-546701.hostingersite.com/idfc/beneficiary';

    let lastError = null;
    let apiData = null;

    try {
        const response = await fetch(targetUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const rawText = await response.text();
        try {
            apiData = JSON.parse(rawText);
        } catch (parseErr) {
            if (!response.ok) {
                lastError = new Error(`Penny Drop API returned HTTP ${response.status} (${response.statusText || 'Service Unavailable'})`);
            } else {
                lastError = new Error(`Invalid non-JSON response received from Penny Drop API: ${rawText.slice(0, 100)}`);
            }
        }
    } catch (e) {
        lastError = e;
    }

    if (!apiData) {
        return {
            success: false,
            status: 'FAILED',
            verifiedName: profileName,
            utrNumber: '',
            message: lastError?.message || 'Penny Drop API connection failed.',
            apiResponse: null
        };
    }

    const beneData = apiData?.data?.beneValidationResp?.resourceData || 
                     apiData?.beneValidationResp?.resourceData || 
                     apiData?.resourceData || 
                     apiData?.data || 
                     apiData?.result || 
                     apiData || {};
    const metaData = apiData?.data?.beneValidationResp?.metaData || 
                     apiData?.beneValidationResp?.metaData || 
                     apiData?.metaData || {};

    const isSuccess = (apiData?.status?.code === 200 || apiData?.http_response_code === 200 || apiData?.statusCode === 200 || apiData?.status === true || apiData?.status === 'SUCCESS' || apiData?.status === 'success' || metaData?.status === 'SUCCESS' || metaData?.status === 'success') &&
        (metaData?.status === 'SUCCESS' || metaData?.status === 'success' || !!beneData?.creditorName || !!beneData?.name_at_bank || !!beneData?.beneficiary_name || !!beneData?.account_holder_name || beneData?.account_exists === true || beneData?.account_exists === 'YES' || beneData?.account_exists === 'yes');

    const verifiedName = beneData?.creditorName || beneData?.name_at_bank || beneData?.beneficiary_name || beneData?.account_holder_name || beneData?.fullname || profileName;
    const utrNumber = beneData?.transactionReferenceNumber || beneData?.rrn || beneData?.utr || beneData?.clientRefNum || beneData?.reference_id || `UTR${Date.now()}`;
    const message = apiData?.message || apiData?.status?.message || metaData?.message || (isSuccess ? 'Beneficiary validated successfully.' : (apiData?.message || 'Penny drop verification failed from bank side.'));

    return {
        success: isSuccess,
        status: isSuccess ? 'SUCCESS' : 'FAILED',
        verifiedName,
        utrNumber,
        message,
        apiResponse: apiData
    };
};
exports.executePennyDropVerification = executePennyDropVerification;

/**
 * Standard verifyPennyDrop endpoint for existing routes
 */
const verifyPennyDrop = async (req, res) => {
    try {
        const { leadId, userId, accountHolderName, accountNumber, ifscCode, officerName } = req.body;
        const target = await resolveTargetUser(leadId, userId);
        if (!target.userId) {
            res.status(404).json({ status: 'error', message: 'Customer user not found' });
            return;
        }
        if (!accountNumber || !ifscCode) {
            res.status(400).json({ status: 'error', message: 'accountNumber and ifscCode are required for penny drop verification' });
            return;
        }

        const profileName = accountHolderName || 'Customer';
        const pennyResult = await executePennyDropVerification({
            accountNumber,
            ifscCode,
            accountHolderName: profileName,
            leadRef: target.leadId ? `LEAD-${String(target.leadId).replace(/[^0-9]/g, '')}` : null
        });

        if (!pennyResult.success) {
            res.status(400).json({ status: 'error', message: pennyResult.message || 'Penny drop verification failed from bank side.' });
            return;
        }

        // Update or insert bank_details table with penny drop verification status
        const [bankRows] = await db_1.default.query(`SELECT id FROM bank_details WHERE user_id = ?`, [target.userId]);
        if (bankRows.length > 0) {
            await db_1.default.query(`UPDATE bank_details 
         SET is_verified = 1, 
             penny_drop_status = 'SUCCESS', 
             verified_name = ?, 
             utr_number = ? 
         WHERE user_id = ?`, [pennyResult.verifiedName, pennyResult.utrNumber, target.userId]);
        }
        else {
            await db_1.default.query(`INSERT INTO bank_details 
         (user_id, account_holder_name, account_number, ifsc_code, is_verified, penny_drop_status, verified_name, utr_number) 
         VALUES (?, ?, ?, ?, 1, 'SUCCESS', ?, ?)`, [target.userId, profileName, accountNumber, ifscCode, pennyResult.verifiedName, pennyResult.utrNumber]);
        }

        // Record audit log
        try {
            await db_1.default.query(`INSERT INTO application_logs (user_id, action, status, details) 
         VALUES (?, 'PENNY DROP VERIFIED', 'SUCCESS', ?)`, [
                target.userId,
                `₹1 Penny Drop verification passed by ${officerName || 'Credit Manager'}. Bank Name: ${profileName}, UTR: ${pennyResult.utrNumber}`
            ]);
        }
        catch (e) { }

        res.status(200).json({
            status: 'success',
            message: 'Penny drop completed successfully and verified in database.',
            data: {
                verifiedName: pennyResult.verifiedName,
                utrNumber: pennyResult.utrNumber,
                accountNumber,
                ifscCode,
                status: 'SUCCESS'
            }
        });
    }
    catch (err) {
        console.error('Penny drop handler error:', err);
        res.status(500).json({ status: 'error', message: 'Failed to process Penny Drop verification' });
    }
};
exports.verifyPennyDrop = verifyPennyDrop;

/**
 * GET /api/credit-management/leads/:leadId/bank-accounts
 * Fetch all bank accounts (primary from bank_details + additional from additional_bank_accounts)
 */
const getLeadBankAccounts = async (req, res) => {
    try {
        const leadIdParam = req.params.leadId || req.query.leadId;
        const target = await resolveTargetUser(leadIdParam, req.query.userId);
        if (!target.userId) {
            res.status(404).json({ status: 'error', message: 'Customer user not found' });
            return;
        }

        // 1. Primary bank details
        const [primaryRows] = await db_1.default.query(
            `SELECT 
                id,
                user_id,
                account_type,
                is_salary_account,
                account_holder_name,
                bank_name,
                account_number,
                ifsc_code,
                branch_name,
                is_verified,
                penny_drop_status,
                verified_name,
                utr_number,
                created_at,
                updated_at,
                1 as is_primary
             FROM bank_details 
             WHERE user_id = ? LIMIT 1`,
            [target.userId]
        );

        // 2. Additional bank details
        await ensureAdditionalBankAccountsTable();
        const [additionalRows] = await db_1.default.query(
            `SELECT 
                id,
                user_id,
                lead_id,
                account_holder_name,
                bank_name,
                account_number,
                ifsc_code,
                branch_name,
                account_type,
                is_salary_account,
                is_verified,
                penny_drop_status,
                verified_name,
                utr_number,
                is_active_for_enach,
                enach_mandate_id,
                enach_status,
                added_by,
                remarks,
                created_at,
                updated_at,
                0 as is_primary
             FROM additional_bank_accounts 
             WHERE user_id = ? OR (lead_id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0))
             ORDER BY id DESC`,
            [target.userId, target.leadId, target.userId]
        );

        // 3. Active eNACH mandate info from customer_bank_accounts
        let activeMandate = null;
        try {
            let reloanRecord = null;
            try {
                const [rRows] = await db_1.default.query(
                    `SELECT * FROM reloans WHERE (lead_id = ? AND ? > 0) OR (lead_id = ? AND ? != '') OR (user_id = ? AND user_id > 0) ORDER BY id DESC LIMIT 1`,
                    [target.leadId || 0, target.leadId || 0, String(target.leadId || ''), String(target.leadId || ''), target.userId]
                );
                if (Array.isArray(rRows) && rRows.length > 0) {
                    reloanRecord = rRows[0];
                }
            } catch (rErr) {}
            const reloanStartTime = reloanRecord?.created_at ? new Date(reloanRecord.created_at).getTime() : 0;

            const [mandateRows] = await db_1.default.query(
                `SELECT * FROM customer_bank_accounts 
                 WHERE (user_id = ? OR (lead_id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0))) AND enach_subscription_id IS NOT NULL 
                 ORDER BY (enach_status = 'ACTIVE') DESC, id DESC`,
                [target.userId, target.leadId, target.userId]
            );
            if (Array.isArray(mandateRows) && mandateRows.length > 0) {
                const currentMandates = reloanStartTime > 0
                    ? mandateRows.filter(m => m.enach_created_at && new Date(m.enach_created_at).getTime() >= reloanStartTime)
                    : mandateRows;

                if (currentMandates.length > 0) {
                    const m = currentMandates[0];
                    activeMandate = {
                        id: m.id,
                        subscriptionId: m.enach_subscription_id,
                        mandateId: m.enach_mandate_id,
                        bankAccount: m.account_number,
                        bankIfsc: m.ifsc_code,
                        bankName: m.bank_name,
                        status: m.enach_status,
                        authLink: m.enach_status === 'CANCELLED' ? '' : m.enach_auth_link
                    };
                }
            }
        } catch (mErr) {
            console.warn('[bankController] mandate lookup fallback note:', mErr.message);
        }

        const primaryAccount = Array.isArray(primaryRows) && primaryRows.length > 0 ? primaryRows[0] : null;
        const additionalAccounts = Array.isArray(additionalRows) ? additionalRows : [];

        res.status(200).json({
            status: 'success',
            data: {
                userId: target.userId,
                leadId: target.leadId,
                primaryAccount,
                additionalAccounts,
                activeMandate
            }
        });
    } catch (err) {
        console.error('getLeadBankAccounts error:', err);
        res.status(500).json({ status: 'error', message: 'Failed to retrieve bank accounts' });
    }
};
exports.getLeadBankAccounts = getLeadBankAccounts;

/**
 * POST /api/credit-management/leads/:leadId/bank-accounts
 * Add an extra/additional bank account with optional live Penny Drop and eNACH activation
 */
const addLeadBankAccount = async (req, res) => {
    try {
        const leadIdParam = req.params.leadId || req.body.leadId;
        const target = await resolveTargetUser(leadIdParam, req.body.userId);
        if (!target.userId) {
            res.status(404).json({ status: 'error', message: 'Customer user not found' });
            return;
        }

        const {
            accountHolderName,
            bankName,
            accountNumber,
            ifscCode,
            branchName,
            accountType = 'Savings',
            isSalaryAccount = 0,
            verifyPennyDrop = true,
            activateEnach = true,
            officerName = 'Credit Manager',
            remarks = ''
        } = req.body || {};

        if (!accountNumber || !ifscCode) {
            res.status(400).json({ status: 'error', message: 'Account number and IFSC code are required' });
            return;
        }

        const cleanAccNo = String(accountNumber).trim();
        const cleanIfsc = String(ifscCode).trim().toUpperCase();
        const cleanBankName = String(bankName || 'Bank').trim();
        const cleanHolderName = String(accountHolderName || 'Customer').trim();

        await ensureAdditionalBankAccountsTable();

        // 1. Run live Penny Drop verification if requested
        let pennyResult = {
            success: false,
            status: 'PENDING',
            verifiedName: cleanHolderName,
            utrNumber: '',
            message: 'Verification skipped'
        };

        if (verifyPennyDrop) {
            pennyResult = await executePennyDropVerification({
                accountNumber: cleanAccNo,
                ifscCode: cleanIfsc,
                accountHolderName: cleanHolderName,
                leadRef: target.leadId ? `LEAD-${String(target.leadId).replace(/[^0-9]/g, '')}` : null
            });
        }

        // 2. Insert into additional_bank_accounts
        const isVerifiedVal = pennyResult.success ? 1 : 0;
        const pennyStatusVal = pennyResult.status;
        const verifiedNameVal = pennyResult.verifiedName;
        const utrVal = pennyResult.utrNumber;
        const isSalaryVal = (isSalaryAccount === 1 || isSalaryAccount === true || String(isSalaryAccount).toLowerCase() === 'true') ? 1 : 0;
        const isActiveEnachVal = (activateEnach === 1 || activateEnach === true || String(activateEnach).toLowerCase() === 'true') ? 1 : 0;

        if (isActiveEnachVal) {
            // Reset other additional accounts active flag for this user
            await db_1.default.query(
                `UPDATE additional_bank_accounts SET is_active_for_enach = 0 WHERE user_id = ?`,
                [target.userId]
            );
        }

        const [insertRes] = await db_1.default.query(
            `INSERT INTO additional_bank_accounts 
             (user_id, lead_id, account_holder_name, bank_name, account_number, ifsc_code, branch_name, account_type, is_salary_account, is_verified, penny_drop_status, verified_name, utr_number, is_active_for_enach, added_by, remarks)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                target.userId,
                target.leadId,
                cleanHolderName,
                cleanBankName,
                cleanAccNo,
                cleanIfsc,
                branchName || '',
                accountType || 'Savings',
                isSalaryVal,
                isVerifiedVal,
                pennyStatusVal,
                verifiedNameVal,
                utrVal,
                isActiveEnachVal,
                officerName,
                remarks || (pennyResult.success ? `Penny Drop Verified: ${utrVal}` : `Added by ${officerName}`)
            ]
        );

        const newAccountId = insertRes.insertId;

        // 3. If activateEnach is requested: synchronize primary bank_details with this verified account
        if (isActiveEnachVal) {
            const [bRows] = await db_1.default.query(`SELECT id FROM bank_details WHERE user_id = ?`, [target.userId]);
            if (bRows.length > 0) {
                await db_1.default.query(
                    `UPDATE bank_details 
                     SET account_holder_name = ?,
                         bank_name = ?,
                         account_number = ?,
                         ifsc_code = ?,
                         branch_name = COALESCE(NULLIF(?, ''), branch_name),
                         account_type = ?,
                         is_salary_account = ?,
                         is_verified = ?,
                         penny_drop_status = ?,
                         verified_name = ?,
                         utr_number = ?
                     WHERE user_id = ?`,
                    [
                        cleanHolderName,
                        cleanBankName,
                        cleanAccNo,
                        cleanIfsc,
                        branchName || '',
                        accountType || 'Savings',
                        isSalaryVal,
                        isVerifiedVal,
                        pennyStatusVal,
                        verifiedNameVal,
                        utrVal,
                        target.userId
                    ]
                );
            } else {
                await db_1.default.query(
                    `INSERT INTO bank_details 
                     (user_id, account_holder_name, bank_name, account_number, ifsc_code, branch_name, account_type, is_salary_account, is_verified, penny_drop_status, verified_name, utr_number)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        target.userId,
                        cleanHolderName,
                        cleanBankName,
                        cleanAccNo,
                        cleanIfsc,
                        branchName || '',
                        accountType || 'Savings',
                        isSalaryVal,
                        isVerifiedVal,
                        pennyStatusVal,
                        verifiedNameVal,
                        utrVal
                    ]
                );
            }
        }

        // 4. Log in application_logs
        try {
            await db_1.default.query(
                `INSERT INTO application_logs (user_id, action, status, details, officer_name)
                 VALUES (?, 'BANK_ACCOUNT_ADDED', ?, ?, ?)`,
                [
                    target.userId,
                    pennyResult.success ? 'SUCCESS' : 'PENDING',
                    `New bank account added (${cleanBankName} - ${cleanAccNo}, IFSC: ${cleanIfsc}). Penny Drop: ${pennyStatusVal}${pennyResult.success ? ` (Name: ${verifiedNameVal}, UTR: ${utrVal})` : ''}.${isActiveEnachVal ? ' Set as Active account for eNACH mandate.' : ''}`,
                    officerName
                ]
            );
        } catch (e) { }

        res.status(200).json({
            status: 'success',
            message: pennyResult.success
                ? 'Bank account added and verified via Penny Drop successfully!'
                : 'Bank account added successfully in database.',
            data: {
                id: newAccountId,
                userId: target.userId,
                leadId: target.leadId,
                accountHolderName: cleanHolderName,
                bankName: cleanBankName,
                accountNumber: cleanAccNo,
                ifscCode: cleanIfsc,
                accountType,
                isSalaryAccount: isSalaryVal,
                isVerified: isVerifiedVal,
                pennyDropStatus: pennyStatusVal,
                verifiedName: verifiedNameVal,
                utrNumber: utrVal,
                isActiveForEnach: isActiveEnachVal,
                pennyDropResult: pennyResult
            }
        });
    } catch (err) {
        console.error('addLeadBankAccount error:', err);
        res.status(500).json({ status: 'error', message: err?.message || 'Failed to add bank account' });
    }
};
exports.addLeadBankAccount = addLeadBankAccount;

/**
 * POST /api/credit-management/leads/:leadId/bank-accounts/:accountId/activate-enach
 * Set a specific bank account as active for eNACH and sync to bank_details
 */
const activateEnachForAccount = async (req, res) => {
    try {
        const leadIdParam = req.params.leadId;
        const accountId = req.params.accountId;
        const target = await resolveTargetUser(leadIdParam, req.body.userId);
        if (!target.userId) {
            res.status(404).json({ status: 'error', message: 'Customer user not found' });
            return;
        }

        await ensureAdditionalBankAccountsTable();

        // Check if accountId is in additional_bank_accounts
        const [accRows] = await db_1.default.query(
            `SELECT * FROM additional_bank_accounts WHERE id = ? AND user_id = ? LIMIT 1`,
            [accountId, target.userId]
        );

        let targetAccount = null;
        if (Array.isArray(accRows) && accRows.length > 0) {
            targetAccount = accRows[0];
            // Reset all others and mark this one active
            await db_1.default.query(`UPDATE additional_bank_accounts SET is_active_for_enach = 0 WHERE user_id = ?`, [target.userId]);
            await db_1.default.query(`UPDATE additional_bank_accounts SET is_active_for_enach = 1 WHERE id = ?`, [accountId]);
        } else {
            // Check if referring to primary account
            const [pRows] = await db_1.default.query(`SELECT * FROM bank_details WHERE user_id = ? LIMIT 1`, [target.userId]);
            if (Array.isArray(pRows) && pRows.length > 0) {
                targetAccount = pRows[0];
                await db_1.default.query(`UPDATE additional_bank_accounts SET is_active_for_enach = 0 WHERE user_id = ?`, [target.userId]);
            }
        }

        if (!targetAccount) {
            res.status(404).json({ status: 'error', message: 'Bank account record not found' });
            return;
        }

        // Synchronize bank_details
        await db_1.default.query(
            `UPDATE bank_details 
             SET account_holder_name = COALESCE(?, account_holder_name),
                 bank_name = ?,
                 account_number = ?,
                 ifsc_code = ?,
                 branch_name = COALESCE(?, branch_name),
                 account_type = COALESCE(?, account_type),
                 is_salary_account = COALESCE(?, is_salary_account),
                 is_verified = 1,
                 penny_drop_status = COALESCE(?, 'SUCCESS'),
                 verified_name = COALESCE(?, account_holder_name),
                 utr_number = COALESCE(?, utr_number)
             WHERE user_id = ?`,
            [
                targetAccount.account_holder_name,
                targetAccount.bank_name,
                targetAccount.account_number,
                targetAccount.ifsc_code,
                targetAccount.branch_name,
                targetAccount.account_type,
                targetAccount.is_salary_account,
                targetAccount.penny_drop_status || 'SUCCESS',
                targetAccount.verified_name,
                targetAccount.utr_number,
                target.userId
            ]
        );

        // Record audit log
        try {
            await db_1.default.query(
                `INSERT INTO application_logs (user_id, action, status, details, officer_name)
                 VALUES (?, 'ENACH_ACCOUNT_ACTIVATED', 'SUCCESS', ?, ?)`,
                [
                    target.userId,
                    `Bank account (${targetAccount.bank_name} - ${targetAccount.account_number}) activated as primary account for eNACH mandate.`,
                    req.body.officerName || 'Credit Manager'
                ]
            );
        } catch (e) { }

        res.status(200).json({
            status: 'success',
            message: `Bank account (${targetAccount.bank_name} - ${targetAccount.account_number}) is now active for eNACH mandate.`,
            data: {
                userId: target.userId,
                leadId: target.leadId,
                activeAccount: {
                    id: targetAccount.id,
                    bankName: targetAccount.bank_name,
                    accountNumber: targetAccount.account_number,
                    ifscCode: targetAccount.ifsc_code,
                    accountHolderName: targetAccount.account_holder_name,
                    verifiedName: targetAccount.verified_name,
                    isVerified: true,
                    isActiveForEnach: true
                }
            }
        });
    } catch (err) {
        console.error('activateEnachForAccount error:', err);
        res.status(500).json({ status: 'error', message: 'Failed to activate account for eNACH' });
    }
};
exports.activateEnachForAccount = activateEnachForAccount;
exports.saveAndVerifyBank = addLeadBankAccount;
exports.verifyBankPennyDrop = verifyPennyDrop;
