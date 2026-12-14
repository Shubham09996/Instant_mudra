/**
 * Centralized read-only lock helpers.
 * Once a case is DISBURSED / ACTIVE / CLOSED (or viewing historical R0 cycle),
 * REJECTED / DECLINED, OR NOT IN SANCTION (e.g. Telecaller, Credit, Accounts,
 * Collection), zero fields, documents, bank accounts, CAM, Sanction, Decision,
 * or eNACH settings are editable.
 *
 * NOTE: Explicitly does NOT lock `ENACH_ACTIVE` or `VIDEO_KYC_REJECTED` (re-uploadable step).
 */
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

export function isLeadDisbursedLocked(lead) {
  if (!lead || typeof lead !== 'object') return false;
  if (lead.is_cycle_r0_view) return true;

  const statusUpper = String(lead.status || lead.lead_status || '').toUpperCase().trim();
  const stageUpper = String(lead.current_stage || '').toUpperCase().trim();

  const lockedStatuses = new Set([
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

  if (lockedStatuses.has(statusUpper)) return true;
  if (stageUpper === 'DISBURSED' || stageUpper === 'CLOSED') return true;
  return false;
}

export function isLeadRejectedLocked(lead) {
  if (!lead || typeof lead !== 'object') return false;
  const statusUpper = String(lead.status || lead.lead_status || '').toUpperCase().trim();
  const stageUpper = String(lead.current_stage || '').toUpperCase().trim();

  if (stageUpper === 'REJECTED') return true;
  if (statusUpper === 'REJECTED' || statusUpper === 'DECLINED' || statusUpper === 'LOAN_REJECTED') return true;
  if ((statusUpper.includes('REJECT') || statusUpper.includes('DECLINE')) && statusUpper !== 'VIDEO_KYC_REJECTED') {
    return true;
  }
  return false;
}

export function isLeadInSanction(lead) {
  if (!lead || typeof lead !== 'object') return true;
  if (isLeadDisbursedLocked(lead) || isLeadRejectedLocked(lead)) return false;

  const rawReloanSt = String(lead.reloan_status || lead.reloan_record?.status || '').toUpperCase().trim();
  const useReloanSt = Boolean(rawReloanSt && !['DISBURSED', 'CLOSED', 'SETTLED'].includes(rawReloanSt));
  const statusUpper = useReloanSt ? rawReloanSt : String(lead.status || lead.lead_status || '').toUpperCase().trim();
  const stageUpper = String(lead.current_stage || '').toUpperCase().trim();

  if (['ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'COLLECTION'].includes(stageUpper)) return false;
  if (NON_SANCTION_STATUSES.has(statusUpper)) return false;
  if (statusUpper.includes('TELECALLER') || statusUpper.includes('ONBOARDING') || statusUpper.startsWith('TL_')) return false;

  if (statusUpper === 'CREDIT_HOLD' && stageUpper !== 'SANCTION') return false;
  if (['HOLD', 'ON_HOLD', 'SANCTION_HOLD'].includes(statusUpper) && ['CREDIT', 'TELECALLER', 'TEAM_LEADER', 'RM'].includes(stageUpper)) {
    return false;
  }
  if (stageUpper === 'HOLD' && statusUpper === 'CREDIT_HOLD') return false;

  if (SANCTION_PIPELINE_STATUSES.has(statusUpper)) return true;
  if (['HOLD', 'ON_HOLD', 'SANCTION_HOLD', 'CREDIT_HOLD'].includes(statusUpper) && stageUpper === 'SANCTION') return true;
  if (['SANCTION_HOLD', 'HOLD', 'ON_HOLD'].includes(statusUpper) && !stageUpper) return true;
  if (['TELECALLER', 'RM', 'TEAM_LEADER', 'CREDIT'].includes(stageUpper)) return false;
  if (stageUpper === 'SANCTION') return true;

  if (typeof lead.inSanction === 'boolean') return lead.inSanction;
  if (typeof lead.in_sanction === 'boolean') return lead.in_sanction;
  return false;
}

export function isLeadNotInSanctionLocked(lead) {
  if (!lead || typeof lead !== 'object') return false;
  if (isLeadDisbursedLocked(lead) || isLeadRejectedLocked(lead)) return false;
  return !isLeadInSanction(lead);
}

export function isLeadReadOnly(lead) {
  return isLeadDisbursedLocked(lead) || isLeadRejectedLocked(lead) || isLeadNotInSanctionLocked(lead);
}
