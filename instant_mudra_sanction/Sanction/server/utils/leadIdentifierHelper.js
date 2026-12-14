"use strict";

/**
 * Shared identifier & ownership helper preventing any collision/collapse
 * between `leads.id` (application/lead PK) and `leads.user_id` (`users.id`).
 */

const stripReloanSuffix = (val) => String(val || '').replace(/-R\d+$/i, '').trim();

function parseLeadIdentifierInput(rawInput) {
    const raw = String(Array.isArray(rawInput) ? (rawInput[0] || '') : (rawInput || '')).trim();
    const baseRaw = stripReloanSuffix(raw);
    const hasReloanSuffix = baseRaw !== raw && /-R\d+$/i.test(raw);
    const isUserPrefixed = /^(USR|user)[-_]/i.test(baseRaw);
    const isLegacyWrapper = /^(FL-LEAD-|GP-LEAD-)/i.test(baseRaw);
    const isLeadPrefixed = /^(LEAD|FL-LEAD|GP-LEAD|APP|BLP|LN)[-_]?/i.test(baseRaw) && !/^\d+$/.test(baseRaw);
    const isStrictLeadCode = isLeadPrefixed && !isLegacyWrapper;
    const isPureNumeric = /^\d+$/.test(baseRaw);
    const digitsMatch = baseRaw.match(/\d+/);
    const digits = digitsMatch ? digitsMatch[0] : '';
    const numId = digits ? Number(digits) : 0;

    return {
        raw,
        baseRaw,
        hasReloanSuffix,
        isUserPrefixed,
        isLegacyWrapper,
        isLeadPrefixed,
        isStrictLeadCode,
        isPureNumeric,
        digits,
        numId: Number.isFinite(numId) && numId > 0 ? numId : 0
    };
}

/**
 * Authoritatively resolves a single row from `leads` without letting `leads.id`
 * and `leads.user_id` silently hijack each other.
 *
 * Options:
 *  - selectCols: SQL column list (default '*')
 *  - preferKind: 'LEAD_ID' (default for panel lead routes) | 'USER_ID' (for customer/user routes)
 *  - expectedLeadId: optional disambiguating leads.id
 *  - expectedUserId: optional disambiguating users.id
 */
async function resolveLeadRowStrict(db, rawInput, options = {}) {
    const {
        selectCols = '*',
        preferKind = 'LEAD_ID',
        expectedLeadId = 0,
        expectedUserId = 0
    } = options;

    const parsed = parseLeadIdentifierInput(rawInput);
    if (!parsed.raw || parsed.raw === 'undefined' || parsed.raw === 'null') {
        return null;
    }

    const { raw, baseRaw, isUserPrefixed, isLegacyWrapper, isStrictLeadCode, isPureNumeric, digits, numId } = parsed;

    // 1. Explicit user prefix (`USR-123` / `user-123`) -> ONLY match user_id
    if (isUserPrefixed) {
        if (!numId) return null;
        const [uRows] = await db.query(
            `SELECT ${selectCols} FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
            [numId]
        );
        return (Array.isArray(uRows) && uRows.length > 0) ? uRows[0] : null;
    }

    // 2. Explicit lead / application / loan code (`LEAD-xxx`, `APP-xxx`, `BLP...`, `FL-LEAD-xxx`)
    if (isStrictLeadCode || isLegacyWrapper) {
        const refCandidates = Array.from(new Set([
            raw,
            baseRaw,
            digits ? `LEAD-${digits}` : null,
            digits ? `FL-LEAD-${digits}` : null,
            digits ? `GP-LEAD-${digits}` : null,
            baseRaw.replace(/^FL-/i, ''),
            baseRaw.replace(/^GP-/i, '')
        ])).filter(Boolean);

        if (refCandidates.length > 0) {
            const [exactRows] = await db.query(
                `SELECT ${selectCols} FROM leads
                 WHERE lead_number IN (?) OR application_no IN (?) OR lead_reference_no IN (?) OR loan_id IN (?)
                 ORDER BY (lead_number = ?) DESC, id DESC LIMIT 1`,
                [refCandidates, refCandidates, refCandidates, refCandidates, baseRaw]
            );
            if (Array.isArray(exactRows) && exactRows.length > 0) {
                return exactRows[0];
            }
        }

        // Legacy wrapper fallback ONLY for FL-LEAD-<uid> / GP-LEAD-<uid>
        if (isLegacyWrapper && numId > 0) {
            const [byUser] = await db.query(
                `SELECT ${selectCols} FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
                [numId]
            );
            if (Array.isArray(byUser) && byUser.length > 0) {
                return byUser[0];
            }
        }

        // Suffix fallback only for explicit codes >= 4 digits
        if (isStrictLeadCode && digits && digits.length >= 4) {
            const [bySuffix] = await db.query(
                `SELECT ${selectCols} FROM leads
                 WHERE lead_number LIKE CONCAT('%', ?) OR application_no LIKE CONCAT('%', ?)
                 ORDER BY id DESC LIMIT 1`,
                [digits, baseRaw]
            );
            if (Array.isArray(bySuffix) && bySuffix.length > 0) {
                return bySuffix[0];
            }
        }

        return null;
    }

    // 3. Pure numeric input (e.g., "2040"): strictly check pk vs user_id without silent cross-hijack
    if (isPureNumeric && numId > 0) {
        const [numCodeRows] = await db.query(
            `SELECT ${selectCols} FROM leads WHERE lead_number = ? LIMIT 1`,
            [baseRaw]
        );
        if (Array.isArray(numCodeRows) && numCodeRows.length > 0) {
            return numCodeRows[0];
        }

        const [pkRows] = await db.query(
            `SELECT ${selectCols} FROM leads WHERE id = ? LIMIT 1`,
            [numId]
        );
        const [uidRows] = await db.query(
            `SELECT ${selectCols} FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
            [numId]
        );

        const pkRow = (Array.isArray(pkRows) && pkRows.length > 0) ? pkRows[0] : null;
        const uidRow = (Array.isArray(uidRows) && uidRows.length > 0) ? uidRows[0] : null;

        if (pkRow && uidRow && Number(pkRow.id) !== Number(uidRow.id)) {
            if (Number(expectedLeadId) > 0) {
                if (Number(pkRow.id) === Number(expectedLeadId)) return pkRow;
                if (Number(uidRow.id) === Number(expectedLeadId)) return uidRow;
            }
            if (Number(expectedUserId) > 0) {
                if (Number(uidRow.user_id) === Number(expectedUserId)) return uidRow;
                if (Number(pkRow.user_id) === Number(expectedUserId)) return pkRow;
            }
            console.warn(
                `[ID_COLLISION_GUARD] Bare numeric identifier "${rawInput}" matches both leads.id=${pkRow.id} (user_id=${pkRow.user_id}) and leads.user_id=${uidRow.user_id} (leads.id=${uidRow.id}); resolving by ${preferKind}`
            );
            return preferKind === 'USER_ID' ? uidRow : pkRow;
        }

        if (preferKind === 'USER_ID') {
            return uidRow || pkRow || null;
        }
        return pkRow || uidRow || null;
    }

    // 4. Any other string (e.g. direct lead_reference_no / loan_id without standard prefix)
    const [otherRows] = await db.query(
        `SELECT ${selectCols} FROM leads
         WHERE lead_number = ? OR application_no = ? OR lead_reference_no = ? OR loan_id = ?
         ORDER BY id DESC LIMIT 1`,
        [raw, raw, raw, raw]
    );
    return (Array.isArray(otherRows) && otherRows.length > 0) ? otherRows[0] : null;
}

/**
 * Builds strict non-colliding identifier arrays for child table queries.
 * Specifically ensures `leads.id` and `leads.user_id` are never merged into the
 * same bare numeric `lead_id` bag when `leads.id !== leads.user_id`.
 */
function buildStrictChildMatchContext(leadRow) {
    const appId = Number(leadRow?.id || 0) || 0;
    const userId = Number(leadRow?.user_id || 0) || 0;
    const leadNumber = leadRow?.lead_number ? String(leadRow.lead_number).trim() : '';
    const sameNumericIds = appId > 0 && userId > 0 && appId === userId;

    const leadIdStrings = Array.from(new Set([
        leadNumber,
        appId > 0 ? String(appId) : null
    ].filter(Boolean)));

    return {
        appId,
        userId,
        leadNumber,
        sameNumericIds,
        leadIdStrings,
        userIds: userId > 0 ? [userId] : [],
        applicationIds: appId > 0 ? [appId] : []
    };
}

/**
 * Verifies a fetched child row (e.g. document, video_kyc, cam, bank account, sanction letter)
 * actually belongs to the resolved lead/user and has not leaked via ID collision.
 */
function isChildRowOwnedByLead(row, leadCtx) {
    if (!row || !leadCtx) return false;
    const expectedUid = Number(leadCtx.userId || 0);
    const expectedAppId = Number(leadCtx.appId || 0);
    const expectedLeadNum = stripReloanSuffix(leadCtx.leadNumber || '').toUpperCase();

    const rowUid = Number(row.user_id || 0);
    if (expectedUid > 0 && rowUid > 0 && rowUid !== expectedUid) {
        return false;
    }

    const rowAppId = Number(row.application_id || 0);
    if (expectedAppId > 0 && rowAppId > 0 && rowAppId !== expectedAppId && !(expectedUid > 0 && rowUid === expectedUid)) {
        return false;
    }

    const rowLeadStr = String(row.lead_id || '').trim();
    if (rowLeadStr) {
        const rowLeadBase = stripReloanSuffix(rowLeadStr).toUpperCase();
        if (expectedLeadNum && /^(LEAD|APP|BLP)-/i.test(rowLeadBase) && rowLeadBase !== expectedLeadNum) {
            return false;
        }
        // Pure numeric row.lead_id when row has no user_id must not hijack another lead's user_id
        if (/^\d+$/.test(rowLeadBase) && rowUid === 0 && expectedAppId > 0 && Number(rowLeadBase) !== expectedAppId && Number(rowLeadBase) !== expectedUid) {
            return false;
        }
    }

    return true;
}

module.exports = {
    stripReloanSuffix,
    parseLeadIdentifierInput,
    resolveLeadRowStrict,
    buildStrictChildMatchContext,
    isChildRowOwnedByLead
};
