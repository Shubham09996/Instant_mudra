"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });

const db_1 = __importDefault(require("../../config/db"));
const { resolveLeadRowStrict } = require("../../utils/leadIdentifierHelper");

const DISBURSED_LOCKED_STATUSES = new Set([
    'DISBURSED',
    'ACTIVE',
    'ACTIVE_LOAN',
    'LOAN_ACTIVE',
    'LOAN_DISBURSED',
    'COLLECTION',
    'CLOSED',
    'SETTLED',
    'REPAID',
    'LOAN_CLOSED',
    'WRITTEN_OFF'
]);

const SANCTION_PIPELINE_STATUSES = new Set([
    'SENT_TO_SANCTION',
    'SENT TO SANCTION',
    'PROCEED_TO_CAM',
    'CAM_SAVED',
    'CAM_COMPLETED',
    'SANCTION_PENDING',
    'SANCTION_SENT',
    'SANCTION_ACCEPTED',
    'AGREEMENT_PENDING',
    'AGREEMENT_SENT',
    'AGREEMENT_ACCEPTED',
    'AGREEMENT_SIGNED',
    'LOAN_AGREEMENT_SENT',
    'LOAN_AGREEMENT_ACCEPTED',
    'VIDEO_KYC_PENDING',
    'VIDEO_KYC_SENT',
    'VIDEO_KYC_ACCEPTED',
    'VIDEO_KYC_APPROVED',
    'VIDEO_KYC_REJECTED',
    'ENACH_PENDING',
    'ENACH_SENT',
    'ENACH_INITIATED',
    'ENACH_ACTIVE'
]);

const NON_SANCTION_STATUSES = new Set([
    'NEW',
    'NEW_LEAD',
    'DRAFT',
    'PENDING',
    'ONBOARDING_PENDING',
    'TELECALLER_DRAFT',
    'TELECALLER_PENDING',
    'TELECALLER_IN_PROGRESS',
    'TELECALLER_COMPLETED',
    'FORWARDED_REJECT',
    'LOAN_REJECT',
    'TL_ASSIGNED',
    'SENT_TO_CREDIT',
    'CAM_PENDING',
    'APPROVED',
    'SENT_TO_ACCOUNTS',
    'SENT_TO_ACCOUNT',
    'SENT TO ACCOUNTS',
    'SENT TO ACCOUNT'
]);

function isRowDisbursedLocked(row) {
    if (!row || typeof row !== 'object') return false;
    const st = String(row.status || row.lead_status || '').toUpperCase().trim();
    const stage = String(row.current_stage || '').toUpperCase().trim();
    return DISBURSED_LOCKED_STATUSES.has(st) || stage === 'DISBURSED' || stage === 'CLOSED';
}

function isRowRejectedLocked(row) {
    if (!row || typeof row !== 'object') return false;
    const st = String(row.status || row.lead_status || '').toUpperCase().trim();
    const stage = String(row.current_stage || '').toUpperCase().trim();
    if (stage === 'REJECTED') return true;
    if (st === 'REJECTED' || st === 'DECLINED' || st === 'LOAN_REJECTED') return true;
    if ((st.includes('REJECT') || st.includes('DECLINE')) && st !== 'VIDEO_KYC_REJECTED') {
        return true;
    }
    return false;
}

function isRowInSanction(row) {
    if (!row || typeof row !== 'object') return true;
    if (isRowDisbursedLocked(row) || isRowRejectedLocked(row)) return false;

    const rawReloanSt = String(row.reloan_status || row.reloan_record?.status || '').toUpperCase().trim();
    const useReloanSt = Boolean(rawReloanSt && !['DISBURSED', 'CLOSED', 'SETTLED'].includes(rawReloanSt));
    const st = useReloanSt ? rawReloanSt : String(row.status || row.lead_status || '').toUpperCase().trim();
    const stage = String(row.current_stage || '').toUpperCase().trim();

    if (['ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'COLLECTION'].includes(stage)) return false;
    if (NON_SANCTION_STATUSES.has(st)) return false;
    if (st.includes('TELECALLER') || st.includes('ONBOARDING') || st.startsWith('TL_')) return false;

    if (st === 'CREDIT_HOLD' && stage !== 'SANCTION') return false;
    if (['HOLD', 'ON_HOLD', 'SANCTION_HOLD'].includes(st) && ['CREDIT', 'TELECALLER', 'TEAM_LEADER', 'RM'].includes(stage)) {
        return false;
    }
    if (stage === 'HOLD' && st === 'CREDIT_HOLD') return false;

    if (SANCTION_PIPELINE_STATUSES.has(st)) return true;
    if (['HOLD', 'ON_HOLD', 'SANCTION_HOLD', 'CREDIT_HOLD'].includes(st) && stage === 'SANCTION') return true;
    if (['SANCTION_HOLD', 'HOLD', 'ON_HOLD'].includes(st) && !stage) return true;
    if (['TELECALLER', 'RM', 'TEAM_LEADER', 'CREDIT'].includes(stage)) return false;
    if (stage === 'SANCTION') return true;

    return false;
}

function isRowNotInSanctionLocked(row) {
    if (!row || typeof row !== 'object') return false;
    if (isRowDisbursedLocked(row) || isRowRejectedLocked(row)) return false;
    return !isRowInSanction(row);
}

function isRowImmutableLocked(row) {
    return isRowDisbursedLocked(row) || isRowRejectedLocked(row) || isRowNotInSanctionLocked(row);
}

async function resolveLeadStatusRow(rawIdentifier, expectedUserId = 0) {
    if (!rawIdentifier) return null;
    const raw = String(rawIdentifier).trim();
    if (!raw || raw === 'undefined' || raw === 'null') return null;

    try {
        return await resolveLeadRowStrict(db_1.default, raw, {
            selectCols: 'id, user_id, lead_number, status, current_stage, is_reloan, reloan_cycle',
            preferKind: 'LEAD_ID',
            expectedUserId: Number(expectedUserId) || 0
        });
    } catch (err) {
        console.warn('[disbursedLockMiddleware] Lookup warning:', err.message);
    }
    return null;
}

/**
 * Blocks any write/edit mutation on a lead whose case is already DISBURSED / ACTIVE / CLOSED
 * or REJECTED (or when targeting the historical R0 cycle of a reloan).
 */
const guardDisbursedLeadImmutable = async (req, res, next) => {
    try {
        const cycleParam = String(req.body?.cycle || req.query?.cycle || '').toUpperCase().trim();
        if (cycleParam === 'R0') {
            return res.status(403).json({
                status: 'error',
                success: false,
                code: 'DISBURSED_LEAD_LOCKED',
                message: 'Historical Fresh Cycle (R0) is disbursed/closed and cannot be modified.'
            });
        }

        let candidateId =
            req.params?.leadId ||
            req.params?.userId ||
            req.params?.loanId ||
            req.body?.leadId ||
            req.body?.lead_id ||
            req.body?.loanId ||
            req.query?.leadId ||
            null;

        const hintUserId = req.body?.userId || req.query?.userId || 0;

        if (!candidateId && req.params?.documentId) {
            try {
                const [docRows] = await db_1.default.query(
                    `SELECT lead_id, application_id, user_id FROM customer_documents WHERE id = ? LIMIT 1`,
                    [req.params.documentId]
                );
                if (Array.isArray(docRows) && docRows.length > 0) {
                    candidateId = docRows[0].lead_id || docRows[0].application_id || docRows[0].user_id;
                }
            } catch {}
        }

        if (!candidateId) {
            // Bulk reassign case: inspect req.body.leadIds if provided
            if (Array.isArray(req.body?.leadIds) && req.body.leadIds.length > 0) {
                const placeholders = req.body.leadIds.map(() => '?').join(',');
                const [bulkRows] = await db_1.default.query(
                    `SELECT id, lead_number, status, current_stage FROM leads WHERE id IN (${placeholders}) OR lead_number IN (${placeholders})`,
                    [...req.body.leadIds, ...req.body.leadIds]
                );
                const lockedLead = (bulkRows || []).find(isRowImmutableLocked);
                if (lockedLead) {
                    const rejected = isRowRejectedLocked(lockedLead);
                    return res.status(403).json({
                        status: 'error',
                        success: false,
                        code: rejected ? 'REJECTED_LEAD_LOCKED' : 'DISBURSED_LEAD_LOCKED',
                        message: rejected
                            ? `Lead ${lockedLead.lead_number || lockedLead.id} is ${lockedLead.status}. Rejected leads are strictly read-only and cannot be edited.`
                            : `Lead ${lockedLead.lead_number || lockedLead.id} is already ${lockedLead.status} and cannot be edited after disbursement.`
                    });
                }
            }
            return next();
        }

        const leadRow = await resolveLeadStatusRow(candidateId, hintUserId);
        if (leadRow && isRowRejectedLocked(leadRow)) {
            return res.status(403).json({
                status: 'error',
                success: false,
                code: 'REJECTED_LEAD_LOCKED',
                message: `Case ${leadRow.lead_number || candidateId} is ${leadRow.status || leadRow.current_stage}. Rejected leads are strictly read-only and nothing can be edited.`
            });
        }
        if (leadRow && isRowDisbursedLocked(leadRow)) {
            return res.status(403).json({
                status: 'error',
                success: false,
                code: 'DISBURSED_LEAD_LOCKED',
                message: `Case ${leadRow.lead_number || candidateId} is already ${leadRow.status || leadRow.current_stage}. Editing is strictly disabled after disbursement.`
            });
        }
        if (leadRow && isRowNotInSanctionLocked(leadRow)) {
            return res.status(403).json({
                status: 'error',
                success: false,
                code: 'NOT_IN_SANCTION_LOCKED',
                message: `Case ${leadRow.lead_number || candidateId} is currently ${leadRow.status || leadRow.current_stage} and is not in Sanction. Leads outside Sanction are strictly read-only.`
            });
        }
    } catch (err) {
        console.warn('[guardDisbursedLeadImmutable] Check note:', err.message);
    }
    return next();
};

exports.guardDisbursedLeadImmutable = guardDisbursedLeadImmutable;
exports.isRowDisbursedLocked = isRowDisbursedLocked;
exports.isRowRejectedLocked = isRowRejectedLocked;
exports.isRowInSanction = isRowInSanction;
exports.isRowNotInSanctionLocked = isRowNotInSanctionLocked;
exports.isRowImmutableLocked = isRowImmutableLocked;
exports.resolveLeadStatusRow = resolveLeadStatusRow;
