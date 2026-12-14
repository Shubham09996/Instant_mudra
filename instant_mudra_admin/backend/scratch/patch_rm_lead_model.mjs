import fs from 'fs';

const filePath = 'D:/friendly_salary/friendly_salary_front_RM/server/src/telecaller/models/TelecallerLeadModel.js';
let code = fs.readFileSync(filePath, 'utf8');

// 1. Replace the problematic list query select in getLeads
const targetGetLeadsSelect = `                l.team_leader_id,
                pu_tl.name as team_leader_name,
                COALESCE((CASE WHEN pu.role IN ('TELECALLER', 'TELLECALLER', 'RM') THEN pu.id ELSE NULL END), (SELECT panel_user_id FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.action IN ('STATUS_UPDATE', 'LEAD_FIELD_EDIT', 'CALL_LOG', 'DOCUMENT_UPLOAD', 'AUTO_DISTRIBUTED') ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 1), pu.id, l.assigned_to) as telecaller_id,
                COALESCE((CASE WHEN pu.role IN ('TELECALLER', 'TELLECALLER', 'RM') THEN pu.name ELSE NULL END), (SELECT user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.action IN ('STATUS_UPDATE', 'LEAD_FIELD_EDIT', 'CALL_LOG', 'DOCUMENT_UPLOAD', 'AUTO_DISTRIBUTED') ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 1), pu.name, l.assigned_to) as assigned_agent_name,
                COALESCE((CASE WHEN pu.role IN ('TELECALLER', 'TELLECALLER', 'RM') THEN pu.id ELSE NULL END), (SELECT panel_user_id FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.panel_user_id IS NOT NULL ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 1), pu.id, l.assigned_to) as assigned_to,
                l.team_member_id,
                l.created_by_user_id,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.fi_assigned_to,
                l.FC_agent,
                l.collection_agent
            FROM leads l
            LEFT JOIN users u ON (l.user_id = u.id OR (l.user_id IS NULL AND (l.mobile = u.mobile_number OR l.mobile = u.phone)))
            LEFT JOIN panel_users pu ON (l.assigned_to = CAST(pu.id AS CHAR) OR l.assigned_to COLLATE utf8mb4_unicode_ci = pu.name COLLATE utf8mb4_unicode_ci)
            LEFT JOIN panel_users pu_tl ON (l.team_leader_id = CAST(pu_tl.id AS CHAR) OR l.team_leader_id = pu_tl.id)`;

const replaceGetLeadsSelect = `                l.team_leader_id,
                pu_tl.name as team_leader_name,
                pu_bm.name as branch_manager_name,
                pu_cr.name as credit_officer_name,
                pu_sa.name as sanction_officer_name,
                pu.name as assigned_agent_name,
                l.assigned_to,
                l.assigned_to as telecaller_id,
                l.branch_manager_id,
                l.team_member_id,
                l.created_by_user_id,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.sanction_assigned_to,
                l.sanction_manager_id,
                l.fi_assigned_to,
                l.FC_agent,
                l.collection_agent
            FROM leads l
            LEFT JOIN users u ON (l.user_id = u.id OR (l.user_id IS NULL AND (l.mobile = u.mobile_number OR l.mobile = u.phone)))
            LEFT JOIN panel_users pu ON (l.assigned_to = pu.id OR (l.assigned_to REGEXP '^[0-9]+$' AND CAST(l.assigned_to AS UNSIGNED) = pu.id) OR l.assigned_to COLLATE utf8mb4_unicode_ci = pu.name COLLATE utf8mb4_unicode_ci)
            LEFT JOIN panel_users pu_tl ON (l.team_leader_id = pu_tl.id)
            LEFT JOIN panel_users pu_bm ON (l.branch_manager_id = pu_bm.id OR (l.branch_manager_id IS NULL AND pu_bm.branch_id = l.branch_id AND pu_bm.role = 'BRANCH_MANAGER'))
            LEFT JOIN panel_users pu_cr ON (l.credit_assigned_to = pu_cr.id OR (l.credit_assigned_to IS NULL AND l.credit_manager_id = pu_cr.id))
            LEFT JOIN panel_users pu_sa ON (l.sanction_assigned_to = pu_sa.id OR (l.sanction_assigned_to IS NULL AND l.sanction_manager_id = pu_sa.id))`;

// 2. Replace officers assignment in getLeads
const targetGetLeadsOfficers = `                const rawSt = String(l.status || '').toUpperCase();
                const isDisb = ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID', 'SENT_TO_ACCOUNTS', 'DISBURSEMENT_IN_PROCESS'].includes(rawSt);
                const crId = Number(l.credit_assigned_to || l.credit_manager_id);
                let crName = (crId && uMap.get(crId)) ? uMap.get(crId) : 'Unassigned';
                if ((!crName || crName === 'Unassigned') && l.reviewed_by) {
                    const cleanRev = String(l.reviewed_by).replace(/^Credit Manager:\\s*/i, '').trim();
                    if (cleanRev && cleanRev !== 'Unassigned') crName = cleanRev;
                }
                const fiId = Number(l.fi_assigned_to);
                const fiName = (fiId && uMap.get(fiId)) ? uMap.get(fiId) : (l.FC_agent && String(l.FC_agent).trim() !== '' && String(l.FC_agent).trim() !== 'Unassigned' ? String(l.FC_agent).trim() : 'Unassigned');
                const rmId = Number(l.assigned_to);
                const rmName = (rmId && uMap.get(rmId)) ? uMap.get(rmId) : (l.assigned_agent_name || (l.assigned_to ? String(l.assigned_to) : 'Unassigned'));
                const accName = isDisb ? 'Charanjeet' : 'Pending Disbursal';
                const colName = (l.collection_agent && String(l.collection_agent).trim() !== '' && String(l.collection_agent).trim().toLowerCase() !== 'null' && String(l.collection_agent).trim() !== 'unassigned') ? String(l.collection_agent).trim() : 'Unassigned';

                l.credit_officer_name = crName;
                l.fcu_officer_name = fiName;
                l.accounts_officer_name = accName;
                l.collection_officer_name = colName;
                l.rm_name = rmName;
                l.officers = {
                    rm: rmName,
                    credit: crName,
                    fcu: fiName,
                    accounts: accName,
                    collection: colName
                };`;

const replaceGetLeadsOfficers = `                const rawSt = String(l.status || '').toUpperCase();
                const isDisb = ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID', 'SENT_TO_ACCOUNTS', 'DISBURSEMENT_IN_PROCESS'].includes(rawSt);
                const crId = Number(l.credit_assigned_to || l.credit_manager_id);
                let crName = l.credit_officer_name || ((crId && uMap.get(crId)) ? uMap.get(crId) : 'Unassigned');
                if ((!crName || crName === 'Unassigned') && l.reviewed_by) {
                    const cleanRev = String(l.reviewed_by).replace(/^Credit Manager:\\s*/i, '').trim();
                    if (cleanRev && cleanRev !== 'Unassigned') crName = cleanRev;
                }
                const fiId = Number(l.fi_assigned_to);
                const fiName = (fiId && uMap.get(fiId)) ? uMap.get(fiId) : (l.FC_agent && String(l.FC_agent).trim() !== '' && String(l.FC_agent).trim() !== 'Unassigned' ? String(l.FC_agent).trim() : 'Unassigned');
                const rmId = Number(l.assigned_to);
                const rmName = l.assigned_agent_name || ((rmId && uMap.get(rmId)) ? uMap.get(rmId) : (l.assigned_to ? String(l.assigned_to) : 'Unassigned'));
                const tlName = l.team_leader_name || 'Unassigned';
                const bmName = l.branch_manager_name || 'Unassigned';
                const saName = l.sanction_officer_name || 'Unassigned';
                const accName = isDisb ? 'Accounts Desk (Disbursed)' : 'Pending Disbursal';
                const colName = (l.collection_agent && String(l.collection_agent).trim() !== '' && String(l.collection_agent).trim().toLowerCase() !== 'null' && String(l.collection_agent).trim() !== 'unassigned') ? String(l.collection_agent).trim() : 'Unassigned';

                l.credit_officer_name = crName;
                l.fcu_officer_name = fiName;
                l.accounts_officer_name = accName;
                l.collection_officer_name = colName;
                l.rm_name = rmName;
                l.team_leader_name = tlName;
                l.branch_manager_name = bmName;
                l.manager_name = bmName;
                l.sanction_officer_name = saName;
                l.officers = {
                    rm: rmName,
                    telecaller: rmName,
                    credit: crName,
                    teamLeader: tlName,
                    manager: bmName,
                    sanction: saName,
                    fcu: fiName,
                    accounts: accName,
                    collection: colName
                };`;

// 3. Replace getLeadById query
const targetGetLeadById = `                l.team_leader_id,
                pu_tl.name as team_leader_name,
                COALESCE(pu.name, l.assigned_to) as assigned_agent_name,
                COALESCE((CASE WHEN pu.role IN ('TELECALLER', 'TELLECALLER', 'RM') THEN pu.id ELSE NULL END), (SELECT panel_user_id FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.panel_user_id IS NOT NULL ORDER BY (tpl.action = 'STATUS_UPDATE' AND tpl.new_status = 'SENT_TO_CREDIT') DESC, tpl.id DESC LIMIT 1), pu.id, l.assigned_to) as assigned_to,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.fi_assigned_to,
                l.FC_agent,
                l.collection_agent
            FROM leads l
            LEFT JOIN users u ON (l.user_id = u.id OR (l.user_id IS NULL AND (l.mobile = u.mobile_number OR l.mobile = u.phone)))
            LEFT JOIN panel_users pu ON (l.assigned_to = CAST(pu.id AS CHAR) OR l.assigned_to COLLATE utf8mb4_unicode_ci = pu.name COLLATE utf8mb4_unicode_ci)
            LEFT JOIN panel_users pu_tl ON (l.team_leader_id = CAST(pu_tl.id AS CHAR) OR l.team_leader_id = pu_tl.id)`;

const replaceGetLeadById = `                l.team_leader_id,
                pu_tl.name as team_leader_name,
                pu_bm.name as branch_manager_name,
                pu_cr.name as credit_officer_name,
                pu_sa.name as sanction_officer_name,
                pu.name as assigned_agent_name,
                l.assigned_to,
                l.assigned_to as telecaller_id,
                l.branch_manager_id,
                l.credit_assigned_to,
                l.credit_manager_id,
                l.sanction_assigned_to,
                l.sanction_manager_id,
                l.fi_assigned_to,
                l.FC_agent,
                l.collection_agent
            FROM leads l
            LEFT JOIN users u ON (l.user_id = u.id OR (l.user_id IS NULL AND (l.mobile = u.mobile_number OR l.mobile = u.phone)))
            LEFT JOIN panel_users pu ON (l.assigned_to = pu.id OR (l.assigned_to REGEXP '^[0-9]+$' AND CAST(l.assigned_to AS UNSIGNED) = pu.id) OR l.assigned_to COLLATE utf8mb4_unicode_ci = pu.name COLLATE utf8mb4_unicode_ci)
            LEFT JOIN panel_users pu_tl ON (l.team_leader_id = pu_tl.id)
            LEFT JOIN panel_users pu_bm ON (l.branch_manager_id = pu_bm.id OR (l.branch_manager_id IS NULL AND pu_bm.branch_id = l.branch_id AND pu_bm.role = 'BRANCH_MANAGER'))
            LEFT JOIN panel_users pu_cr ON (l.credit_assigned_to = pu_cr.id OR (l.credit_assigned_to IS NULL AND l.credit_manager_id = pu_cr.id))
            LEFT JOIN panel_users pu_sa ON (l.sanction_assigned_to = pu_sa.id OR (l.sanction_assigned_to IS NULL AND l.sanction_manager_id = pu_sa.id))`;

// 4. In getLeadById: update officers resolution
const targetLeadByIdOfficers = `            // 1. RM / Telecaller
            if (lead.assigned_to) {
                const assignedVal = String(lead.assigned_to).trim();
                const [rmUsers] = await db_1.default.query(
                    \`SELECT id, name, role FROM panel_users WHERE (id = CAST(NULLIF(?, '') AS UNSIGNED) AND CAST(NULLIF(?, '') AS UNSIGNED) > 0) OR name = ? LIMIT 1\`,
                    [assignedVal, assignedVal, assignedVal]
                );
                if (rmUsers && rmUsers.length > 0) {
                    officers.rm = rmUsers[0].name;
                    officers.rm_id = rmUsers[0].id;
                } else {
                    officers.rm = assignedVal;
                }
            } else if (lead.assigned_agent_name && String(lead.assigned_agent_name).trim() !== '' && String(lead.assigned_agent_name).trim() !== 'Unassigned') {
                officers.rm = String(lead.assigned_agent_name).trim();
            } else {
                officers.rm = 'Unassigned';
                officers.rm_id = null;
            }

            // 2. Credit Officer / Underwriter
            const creditId = lead.credit_assigned_to || lead.credit_manager_id;
            if (creditId) {
                const [crUsers] = await db_1.default.query(
                    \`SELECT id, name FROM panel_users WHERE id = ? OR name = ? LIMIT 1\`,
                    [creditId, creditId]
                );
                if (crUsers && crUsers.length > 0) {
                    officers.credit = crUsers[0].name;
                    officers.credit_id = crUsers[0].id;
                } else {
                    officers.credit = String(creditId);
                }
            } else {
                officers.credit = 'Unassigned';
                officers.credit_id = null;
            }`;

const replaceLeadByIdOfficers = `            // 1. RM / Telecaller
            if (lead.assigned_agent_name && lead.assigned_agent_name !== 'Unassigned') {
                officers.rm = lead.assigned_agent_name;
                officers.rm_id = lead.assigned_to;
            } else if (lead.assigned_to) {
                const assignedVal = String(lead.assigned_to).trim();
                const [rmUsers] = await db_1.default.query(
                    \`SELECT id, name, role FROM panel_users WHERE (id = CAST(NULLIF(?, '') AS UNSIGNED) AND CAST(NULLIF(?, '') AS UNSIGNED) > 0) OR name = ? LIMIT 1\`,
                    [assignedVal, assignedVal, assignedVal]
                );
                if (rmUsers && rmUsers.length > 0) {
                    officers.rm = rmUsers[0].name;
                    officers.rm_id = rmUsers[0].id;
                } else {
                    officers.rm = assignedVal;
                }
            } else {
                officers.rm = 'Unassigned';
                officers.rm_id = null;
            }

            // 2. Credit Officer / Underwriter
            const creditId = lead.credit_assigned_to || lead.credit_manager_id;
            if (lead.credit_officer_name && lead.credit_officer_name !== 'Unassigned') {
                officers.credit = lead.credit_officer_name;
                officers.credit_id = creditId;
            } else if (creditId) {
                const [crUsers] = await db_1.default.query(
                    \`SELECT id, name FROM panel_users WHERE id = ? OR name = ? LIMIT 1\`,
                    [creditId, creditId]
                );
                if (crUsers && crUsers.length > 0) {
                    officers.credit = crUsers[0].name;
                    officers.credit_id = crUsers[0].id;
                } else {
                    officers.credit = String(creditId);
                }
            } else if (lead.reviewed_by) {
                const cleanRev = String(lead.reviewed_by).replace(/^Credit Manager:\\s*/i, '').trim();
                if (cleanRev && cleanRev !== 'Unassigned') {
                    officers.credit = cleanRev;
                }
            } else {
                officers.credit = 'Unassigned';
                officers.credit_id = null;
            }

            // 2.5 Team Leader & Branch Manager & Sanction
            officers.teamLeader = lead.team_leader_name || 'Unassigned';
            officers.team_leader_id = lead.team_leader_id || null;
            officers.manager = lead.branch_manager_name || 'Unassigned';
            officers.branch_manager_id = lead.branch_manager_id || null;
            officers.sanction = lead.sanction_officer_name || 'Unassigned';
            officers.sanction_id = lead.sanction_assigned_to || lead.sanction_manager_id || null;`;

let modified = code;
// Handle CRLF vs LF
function safeReplace(str, target, replacement) {
  const normTarget = target.replace(/\r\n/g, '\n');
  const normStr = str.replace(/\r\n/g, '\n');
  if (!normStr.includes(normTarget)) {
    console.error('Target not found for replacement!');
    return str;
  }
  return normStr.replace(normTarget, replacement);
}

modified = safeReplace(modified, targetGetLeadsSelect, replaceGetLeadsSelect);
modified = safeReplace(modified, targetGetLeadsOfficers, replaceGetLeadsOfficers);
modified = safeReplace(modified, targetGetLeadById, replaceGetLeadById);
modified = safeReplace(modified, targetLeadByIdOfficers, replaceLeadByIdOfficers);

fs.writeFileSync(filePath, modified, 'utf8');
console.log('Successfully patched TelecallerLeadModel.js');
