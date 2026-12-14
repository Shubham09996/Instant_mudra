"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureTokenTable = ensureTokenTable;
exports.createActionToken = createActionToken;
exports.validateTokenOnly = validateTokenOnly;
exports.validateAndConsumeToken = validateAndConsumeToken;
const db_1 = __importDefault(require("../config/db"));
const crypto_1 = __importDefault(require("crypto"));

const getSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET environment variable is required for token generation.');
    }
    return secret;
};

async function ensureTokenTable() {
    // No-op: using HMAC cryptographic tokens and credit_panel_logs to avoid unapproved table creations
}

async function createActionToken(loanUserId, action, expiresMinutes = 60) {
    const payload = {
        u: String(loanUserId),
        a: action,
        e: Date.now() + expiresMinutes * 60 * 1000,
        r: crypto_1.default.randomBytes(3).toString('hex')
    };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto_1.default.createHmac('sha256', getSecret()).update(b64).digest('base64url').slice(0, 32);
    return `${b64}.${sig}`;
}

async function validateTokenOnly(token, action) {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
        return { valid: false, reason: 'not_found' };
    }
    const [b64, sig] = token.split('.');
    if (!b64 || !sig) {
        return { valid: false, reason: 'not_found' };
    }

    const fullExpectedSig = crypto_1.default.createHmac('sha256', getSecret()).update(b64).digest('base64url');
    const shortExpectedSig = fullExpectedSig.slice(0, 32);
    if (sig !== fullExpectedSig && sig !== shortExpectedSig) {
        return { valid: false, reason: 'not_found' };
    }

    let payload;
    try {
        payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    } catch {
        return { valid: false, reason: 'not_found' };
    }

    const resolvedAct = payload.a || payload.act;
    if (resolvedAct !== action) {
        return { valid: false, reason: 'not_found' };
    }

    const resolvedExp = payload.e || payload.exp;
    if (resolvedExp < Date.now()) {
        return { valid: false, reason: 'expired' };
    }

    // Check if token was already consumed in credit_panel_logs
    try {
        const [usedRows] = await db_1.default.query(
            `SELECT id FROM credit_panel_logs WHERE action = 'TOKEN_CONSUMED' AND remarks = ? LIMIT 1`,
            [sig]
        );
        if (Array.isArray(usedRows) && usedRows.length > 0) {
            return { valid: false, reason: 'used' };
        }
    } catch (dbErr) {
        console.warn('[token.service] Consumption check notice:', dbErr.message);
    }

    return { valid: true, loanUserId: payload.u || payload.uid };
}

async function validateAndConsumeToken(token, action) {
    const result = await validateTokenOnly(token, action);
    if (!result.valid) {
        return result;
    }
    const [, sig] = token.split('.');
    try {
        let numericLeadId = Number(String(result.loanUserId || '').replace(/\D/g, '')) || null;
        if (numericLeadId) {
            const [leadCheck] = await db_1.default.query(
                `SELECT id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1`,
                [numericLeadId, result.loanUserId]
            );
            if (Array.isArray(leadCheck) && leadCheck.length > 0) {
                numericLeadId = leadCheck[0].id;
            }
        }
        if (numericLeadId) {
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, action, remarks, created_at) VALUES (?, 'TOKEN_CONSUMED', ?, NOW())`,
                [numericLeadId, sig]
            );
        }
    } catch (dbErr) {
        console.warn('[token.service] Token consumption log notice:', dbErr.message);
    }
    return result;
}
