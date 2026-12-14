/**
 * Shared Role-Scoped Staff & Lead Custody Resolution Helpers
 * Ensures Telecaller/RM, Credit, Sanction, FCU, Accounts, and Collection buckets
 * are strictly isolated by role and never cross-contaminate across pipeline stages.
 */

export const TC_ROLES = ['TELECALLER', 'TELLECALLER', 'RM', 'RELATIONSHIP', 'CALLER'];
export const TL_ROLES = ['TEAM_LEADER', 'TL'];
export const BM_ROLES = ['BRANCH_MANAGER', 'BM', 'MANAGER'];
export const CR_ROLES = ['CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER', 'CREDIT_TEAM_LEADER'];
export const SN_ROLES = ['SANCTION', 'SANCTION_TEAM', 'SANCTION_MANAGER', 'SANCTION_OFFICER'];
export const ACC_ROLES = ['OPERATIONS', 'ACCOUNTANT', 'ACCOUNTS', 'DISBURSAL', 'DISBURSEMENT', 'PAYOUT'];
export const COL_ROLES = ['COLLECTION', 'COLLECTION_TEAM', 'COLLECTION_MANAGEMENT', 'COLLECTION_TEAM_LEADER', 'RECOVERY'];
export const FCU_ROLES = ['FCU', 'FIELD', 'VERIFIER'];

export const TC_ROLE_SQL = `('TELECALLER', 'TELLECALLER', 'RM', 'RELATIONSHIP_MANAGER', 'CALLER')`;

export const GENERIC_STAFF_PLACEHOLDERS = new Set([
  '', 'system', 'admin', 'super admin', 'super administrator', 'system auto-distributor',
  'system (bre engine)', 'sanction officer', 'sanction manager', 'sanction authority',
  'sanction desk', 'account manager', 'accounts desk', 'accounts & disbursal',
  'accounts & disbursal desk', 'operations officer', 'operations desk', 'credit desk',
  'credit manager', 'credit officer', 'credit underwriting', 'credit underwriting desk',
  'fcu officer', 'fcu desk', 'recovery desk', 'collection desk', 'standard queue',
  'telecalling desk', 'telecaller', 'telecaller team', 'telecaller support', 'operational staff',
  'pending sanction', 'pending disbursal', 'unassigned', 'authority', 'customer', 'applicant'
]);

export function isRealStaffName(val) {
  const cleaned = String(val || '').trim();
  if (!cleaned || /^\d+$/.test(cleaned)) return false;
  return !GENERIC_STAFF_PLACEHOLDERS.has(cleaned.toLowerCase());
}

export function cleanOfficerLabel(val) {
  if (!val) return '';
  let str = String(val).trim();
  if (!str) return '';
  str = str
    .replace(/^(Credit Manager|Credit Officer|CM|RM|FCU Officer|FCU|Officer):\s*/i, '')
    .replace(/\s*\((Collection|Accounts|FCU|Telecaller|RM|Staff|Admin|Credit|Sanction)\)/gi, '')
    .trim();
  return str;
}

export function matchesRoleList(roleStr, roleFilter) {
  const upper = String(roleStr || '').toUpperCase().trim();
  if (!upper) return false;
  if (!Array.isArray(roleFilter) || roleFilter.length === 0) return true;
  return roleFilter.some((r) => {
    const rf = String(r).toUpperCase().trim();
    if (rf === 'TL') return upper === 'TL' || upper === 'TEAM_LEADER';
    if (rf === 'RM') return upper === 'RM' || upper === 'RELATIONSHIP_MANAGER' || upper.includes('RELATIONSHIP');
    if (rf === 'MANAGER') return upper === 'MANAGER' || upper === 'BRANCH_MANAGER';
    if (rf === 'COLLECT' || rf === 'COLLECTION') return upper.includes('COLLECT');
    if (rf === 'CREDIT') return upper === 'CREDIT' || upper.startsWith('CREDIT_');
    if (rf === 'SANCTION') return upper === 'SANCTION' || upper.startsWith('SANCTION_');
    return upper === rf || upper.includes(rf);
  });
}

export function findStaffByRoleList(staffList, idOrName, roleFilter = null) {
  if (!idOrName || !Array.isArray(staffList) || staffList.length === 0) return null;
  const cleaned = cleanOfficerLabel(idOrName);
  const str = String(cleaned || idOrName).trim().toLowerCase();
  if (!str) return null;
  const isNum = /^\d+$/.test(str);
  return (
    staffList.find((s) => {
      if (!s) return false;
      const matchId = isNum && String(s.id) === str;
      const matchName = !isNum && String(s.name || '').trim().toLowerCase() === str;
      if (!matchId && !matchName) return false;
      return roleFilter ? matchesRoleList(s.role, roleFilter) : true;
    }) || null
  );
}

let cachedLahCols = null;
let cachedLahColsTs = 0;

/**
 * Safely query lead_assignment_history supporting BOTH schemas:
 * - New/TL/Sanction schema: (lead_id, lead_pk, user_id, user_name, stage, assignment_type)
 * - Legacy schema: (lead_id, stage, assigned_to, assigned_to_name, reason)
 */
export async function fetchLeadAssignmentHistoryRows(pool, { numericLeadIds = [], strLeadNumbers = [], all = false } = {}) {
  if (!pool) return [];
  try {
    if (!cachedLahCols || (Date.now() - cachedLahColsTs > 5 * 60 * 1000)) {
      const [cols] = await pool.query('SHOW COLUMNS FROM lead_assignment_history').catch(() => [[]]);
      if (Array.isArray(cols) && cols.length > 0) {
        cachedLahCols = new Set(cols.map((c) => String(c.Field || '').toLowerCase()));
        cachedLahColsTs = Date.now();
      } else {
        cachedLahCols = new Set();
      }
    }
    if (!cachedLahCols || cachedLahCols.size === 0) return [];

    const hasUserId = cachedLahCols.has('user_id');
    const hasUserName = cachedLahCols.has('user_name');
    const hasAssignedTo = cachedLahCols.has('assigned_to');
    const hasAssignedToName = cachedLahCols.has('assigned_to_name');
    const hasLeadPk = cachedLahCols.has('lead_pk');
    const hasLeadId = cachedLahCols.has('lead_id');
    const hasAssignType = cachedLahCols.has('assignment_type');
    const hasStage = cachedLahCols.has('stage');

    const userIdExpr = hasUserId && hasAssignedTo
      ? 'COALESCE(user_id, assigned_to) AS user_id'
      : hasUserId
        ? 'user_id'
        : hasAssignedTo
          ? 'assigned_to AS user_id'
          : 'NULL AS user_id';

    const userNameExpr = hasUserName && hasAssignedToName
      ? 'COALESCE(user_name, assigned_to_name) AS user_name'
      : hasUserName
        ? 'user_name'
        : hasAssignedToName
          ? 'assigned_to_name AS user_name'
          : 'NULL AS user_name';

    const selectCols = [
      hasLeadId ? 'lead_id' : 'NULL AS lead_id',
      hasLeadPk ? 'lead_pk' : 'NULL AS lead_pk',
      userIdExpr,
      userNameExpr,
      hasStage ? 'stage' : 'NULL AS stage',
      hasAssignType ? 'assignment_type' : 'NULL AS assignment_type'
    ].join(', ');

    if (all) {
      const [rows] = await pool.query(
        `SELECT ${selectCols} FROM lead_assignment_history ORDER BY id DESC LIMIT 2000`
      ).catch(() => [[]]);
      return rows || [];
    }

    const whereParts = [];
    const params = [];
    if (hasLeadPk && numericLeadIds.length > 0) {
      whereParts.push(`lead_pk IN (${numericLeadIds.map(() => '?').join(',')})`);
      params.push(...numericLeadIds);
    }
    if (hasLeadId) {
      const leadIdVals = [...numericLeadIds.map((id) => String(id)), ...strLeadNumbers];
      if (leadIdVals.length > 0) {
        whereParts.push(`lead_id IN (${leadIdVals.map(() => '?').join(',')})`);
        params.push(...leadIdVals);
      }
    }
    if (whereParts.length === 0) return [];

    const [rows] = await pool.query(
      `SELECT ${selectCols} FROM lead_assignment_history WHERE ${whereParts.join(' OR ')} ORDER BY id DESC LIMIT 40`,
      params
    ).catch(() => [[]]);
    return rows || [];
  } catch {
    return [];
  }
}

/**
 * Snapshot existing RM/Telecaller into telecaller_panel_logs / lead_assignment_history
 * BEFORE an Accounts/down-pipeline operation overwrites leads.assigned_to.
 */
export async function preserveTelecallerBeforeOverwrite(pool, leadId) {
  if (!pool || !leadId) return;
  try {
    const [rows] = await pool.query(
      `SELECT l.id, l.lead_number, l.assigned_to, pu.name, pu.email, pu.role
       FROM leads l
       JOIN panel_users pu ON (pu.id = l.assigned_to OR pu.name = l.assigned_to)
       WHERE l.id = ? AND UPPER(pu.role) IN ${TC_ROLE_SQL}
       LIMIT 1`,
      [leadId]
    ).catch(() => [[]]);
    const tc = rows?.[0];
    if (!tc) return;

    const [existingLog] = await pool.query(
      `SELECT id FROM telecaller_panel_logs WHERE lead_id = ? AND panel_user_id = ? LIMIT 1`,
      [tc.id, tc.assigned_to]
    ).catch(() => [[]]);

    if (!existingLog || existingLog.length === 0) {
      await pool.query(
        `INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at)
         VALUES (?, ?, ?, 'RM_PRESERVED', ?, NOW())`,
        [tc.id, tc.assigned_to, tc.name, `RM ownership preserved (${tc.name}) prior to downstream desk handoff`]
      ).catch(() => {});
    }
  } catch {
    // Non-blocking safeguard
  }
}
