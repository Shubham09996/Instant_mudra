import { pool } from '../src/config/db.js';

async function resolveDepartmentOfficersTest({ lead, leadIds = [], staff = [], pool }) {
  const l = lead || {};
  
  // Extract strictly positive numeric IDs — CRITICAL to prevent MySQL string-to-zero type coercion
  const numericLeadIds = Array.from(new Set([
    l.id,
    ...leadIds.map(id => {
      if (typeof id === 'number') return id;
      const parsed = parseInt(String(id).replace(/\D/g, ''), 10);
      return !isNaN(parsed) && parsed > 0 ? parsed : null;
    })
  ])).filter(id => typeof id === 'number' && !isNaN(id) && id > 0);

  const strLeadNumbers = Array.from(new Set([
    l.lead_number,
    ...leadIds.map(id => String(id).trim())
  ])).filter(s => s && s.startsWith('LEAD-'));

  // Strictly filter only live, active staff members from panel_users
  let activeStaff = (staff || []).filter(s => s && (s.status === 'ACTIVE' || s.status === '1' || s.status === true || s.status === undefined));
  if ((!activeStaff || activeStaff.length === 0) && pool) {
    const [freshStaff] = await pool.query('SELECT id, name, email, phone, role, status, branch_id, team_leader_id FROM panel_users WHERE status = "ACTIVE" OR status = "1"').catch(() => [[]]);
    activeStaff = freshStaff || [];
  }

  // Helper to find staff by ID or Name
  const findStaff = (idOrName, roleFilter = null) => {
    if (!idOrName) return null;
    const str = String(idOrName).trim().toLowerCase();
    const isNum = /^\d+$/.test(str);
    return activeStaff.find(s => {
      const matchId = isNum && String(s.id) === str;
      const matchName = String(s.name || '').trim().toLowerCase() === str;
      if (!matchId && !matchName) return false;
      if (!roleFilter) return true;
      const roleStr = String(s.role || '').toUpperCase();
      return roleFilter.some(r => roleStr.includes(r.toUpperCase()));
    }) || null;
  };

  // Determine Current Active Stage and Custodian Department
  const upperStatus = String(l.status || '').toUpperCase();
  const upperStage = String(l.current_stage || '').toUpperCase();

  let activeDepartment = 'TEAM_LEADER';
  let activeDeptLabel = 'Team Leader Custody';
  let stageDescription = 'Awaiting Telecaller Allocation';

  if (upperStatus === 'REJECTED' || upperStage === 'REJECTED') {
    activeDepartment = 'REJECTED';
    activeDeptLabel = 'Rejected Lead';
    stageDescription = `Rejected by ${l.rejected_by || 'Authority'}${l.rejection_reason ? `: ${l.rejection_reason}` : ''}`;
  } else if (upperStatus === 'CLOSED' || upperStage === 'CLOSED') {
    activeDepartment = 'CLOSED';
    activeDeptLabel = 'Closed Loan Account';
    stageDescription = 'Loan successfully repaid & closed';
  } else if (upperStatus === 'DISBURSED' || upperStage === 'DISBURSED') {
    activeDepartment = 'DISBURSED';
    activeDeptLabel = 'Disbursed / Active Portfolio';
    stageDescription = 'Funds credited to applicant • Active recovery & servicing';
  } else if (upperStatus === 'SENT_TO_ACCOUNTS' || upperStage === 'ACCOUNTS') {
    activeDepartment = 'ACCOUNTS';
    activeDeptLabel = 'Accounts & Disbursal Desk';
    stageDescription = 'Disbursal authorization & payment queue';
  } else if (upperStatus === 'SENT_TO_SANCTION' || upperStage === 'SANCTION') {
    activeDepartment = 'SANCTION';
    activeDeptLabel = 'Sanction Authority';
    stageDescription = 'Sanction letter & loan terms review';
  } else if (upperStatus === 'SENT_TO_CREDIT' || upperStatus === 'TELECALLER_COMPLETED' || upperStage === 'CREDIT') {
    activeDepartment = 'CREDIT';
    activeDeptLabel = 'Credit Underwriting Desk';
    stageDescription = 'Underwriting assessment & CAM computation';
  } else if (['RINGING', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'DOCUMENTS_PENDING'].includes(upperStatus) || ['TELECALLER', 'FOLLOW_UP'].includes(upperStage)) {
    activeDepartment = 'RM';
    activeDeptLabel = 'RM / Telecaller Calling';
    stageDescription = 'KYC, telecalling verification & document collection';
  } else if (['NEW_LEAD', 'ONBOARDING_PENDING'].includes(upperStatus) || upperStage === 'TEAM_LEADER') {
    activeDepartment = 'TEAM_LEADER';
    activeDeptLabel = 'Team Leader Custody';
    stageDescription = 'New lead received • Telecaller allocation pending';
  }

  // 1. RESOLVE RM / TELECALLER
  let rm = 'Unassigned';
  let rm_id = null;
  // A: Direct match from leads.assigned_to (only if role is telecaller)
  const directCaller = findStaff(l.assigned_to, ['TELECALLER', 'TELLECALLER', 'RM', 'RELATIONSHIP']);
  if (directCaller) {
    rm = directCaller.name;
    rm_id = directCaller.id;
  }
  // B: If not found, check lead_assignment_history
  if (rm === 'Unassigned' && (numericLeadIds.length > 0 || strLeadNumbers.length > 0) && pool) {
    const params = [...numericLeadIds, ...strLeadNumbers];
    const placeholders = params.map(() => '?').join(',');
    const [lahRows] = await pool.query(
      `SELECT user_id, user_name FROM lead_assignment_history 
       WHERE (lead_pk IN (${placeholders}) OR lead_id IN (${placeholders}))
         AND stage IN ('RM', 'TELECALLER')
       ORDER BY id DESC LIMIT 5`,
      [...params, ...params]
    ).catch(() => [[]]);
    if (lahRows && lahRows.length > 0) {
      for (const row of lahRows) {
        const staffMatch = findStaff(row.user_id || row.user_name, ['TELECALLER', 'RM']);
        if (staffMatch) {
          rm = staffMatch.name;
          rm_id = staffMatch.id;
          break;
        }
      }
    }
  }
  // C: If still unassigned, check telecaller_panel_logs with VALID numeric lead IDs only
  if (rm === 'Unassigned' && numericLeadIds.length > 0 && pool) {
    const [tcLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM telecaller_panel_logs 
       WHERE lead_id IN (${numericLeadIds.map(() => '?').join(',')}) 
         AND lead_id > 0
         AND user_name NOT IN ('System', 'Admin', 'System Auto-Distributor')
         AND action IN ('STATUS_UPDATE', 'ASSIGNED', 'LEAD_ASSIGNED', 'CALL_RECORDED', 'DISPOSITION_UPDATE', 'LEAD_FIELD_EDIT')
       ORDER BY id DESC LIMIT 5`,
      numericLeadIds
    ).catch(() => [[]]);
    if (tcLogs && tcLogs.length > 0) {
      for (const tlog of tcLogs) {
        const staffMatch = findStaff(tlog.panel_user_id || tlog.user_name, ['TELECALLER', 'RM']);
        if (staffMatch) {
          rm = staffMatch.name;
          rm_id = staffMatch.id;
          break;
        }
      }
    }
  }
  // D: Last fallback if assigned_to is set and matches any active staff
  if (rm === 'Unassigned' && l.assigned_to) {
    const fallbackCaller = findStaff(l.assigned_to);
    if (fallbackCaller && !['CREDIT', 'SANCTION', 'OPERATIONS'].some(r => String(fallbackCaller.role || '').toUpperCase().includes(r))) {
      rm = fallbackCaller.name;
      rm_id = fallbackCaller.id;
    }
  }

  // 2. RESOLVE TEAM LEADER (TL)
  let tl = 'Unassigned';
  let tl_id = null;
  let tl_branch_name = null;
  let tl_branch_code = null;
  let tl_branch_id = null;
  // A: From lead.team_leader_id
  const directTL = findStaff(l.team_leader_id, ['TEAM_LEADER', 'TL']);
  if (directTL) {
    tl = directTL.name;
    tl_id = directTL.id;
  }
  // B: From assigned telecaller's team_leader_id
  if (tl === 'Unassigned' && rm_id) {
    const rmUser = activeStaff.find(s => s.id === rm_id);
    if (rmUser && rmUser.team_leader_id) {
      const parentTL = findStaff(rmUser.team_leader_id, ['TEAM_LEADER', 'TL']);
      if (parentTL) {
        tl = parentTL.name;
        tl_id = parentTL.id;
      }
    }
  }
  // C: From lead_assignment_history
  if (tl === 'Unassigned' && (numericLeadIds.length > 0 || strLeadNumbers.length > 0) && pool) {
    const params = [...numericLeadIds, ...strLeadNumbers];
    const placeholders = params.map(() => '?').join(',');
    const [lahRows] = await pool.query(
      `SELECT user_id, user_name FROM lead_assignment_history 
       WHERE (lead_pk IN (${placeholders}) OR lead_id IN (${placeholders}))
         AND (stage = 'TL' OR assignment_type LIKE '%TL%')
       ORDER BY id DESC LIMIT 5`,
      [...params, ...params]
    ).catch(() => [[]]);
    if (lahRows && lahRows.length > 0) {
      for (const row of lahRows) {
        const staffMatch = findStaff(row.user_id || row.user_name, ['TEAM_LEADER', 'TL']);
        if (staffMatch) {
          tl = staffMatch.name;
          tl_id = staffMatch.id;
          break;
        }
      }
    }
  }
  // Resolve TL branch info
  if (tl_id && pool) {
    const [bRows] = await pool.query(
      `SELECT b.id, b.name, b.code FROM panel_users pu LEFT JOIN branches b ON b.id = pu.branch_id WHERE pu.id = ? LIMIT 1`,
      [tl_id]
    ).catch(() => [[]]);
    if (bRows && bRows[0]?.name) {
      tl_branch_name = bRows[0].name;
      tl_branch_code = bRows[0].code;
      tl_branch_id = bRows[0].id;
    }
  }
  if (!tl_branch_name && l.branch_id && pool) {
    const [bRows] = await pool.query('SELECT id, name, code FROM branches WHERE id = ? LIMIT 1', [l.branch_id]).catch(() => [[]]);
    if (bRows && bRows[0]?.name) {
      tl_branch_name = bRows[0].name;
      tl_branch_code = bRows[0].code;
      tl_branch_id = bRows[0].id;
    }
  }

  // 3. RESOLVE CREDIT UNDERWRITING
  let credit = 'Unassigned';
  let credit_id = null;
  // A: From credit_assigned_to or credit_manager_id
  const directCredit = findStaff(l.credit_assigned_to || l.credit_manager_id, ['CREDIT', 'UNDERWRITER']);
  if (directCredit) {
    credit = directCredit.name;
    credit_id = directCredit.id;
  }
  // B: From reviewed_by
  if (credit === 'Unassigned' && l.reviewed_by) {
    const revCredit = findStaff(l.reviewed_by, ['CREDIT', 'UNDERWRITER']);
    if (revCredit) {
      credit = revCredit.name;
      credit_id = revCredit.id;
    }
  }
  // C: From credit_manager_lead_workflows
  if (credit === 'Unassigned' && numericLeadIds.length > 0 && pool) {
    const [cmlwRows] = await pool.query(
      `SELECT credit_manager_id, reviewed_by FROM credit_manager_lead_workflows 
       WHERE application_id IN (${numericLeadIds.map(() => '?').join(',')}) 
       ORDER BY id DESC LIMIT 1`,
      numericLeadIds
    ).catch(() => [[]]);
    if (cmlwRows && cmlwRows.length > 0) {
      const match = findStaff(cmlwRows[0].credit_manager_id || cmlwRows[0].reviewed_by, ['CREDIT', 'UNDERWRITER']);
      if (match) {
        credit = match.name;
        credit_id = match.id;
      }
    }
  }
  // D: From lead_assignment_history
  if (credit === 'Unassigned' && (numericLeadIds.length > 0 || strLeadNumbers.length > 0) && pool) {
    const params = [...numericLeadIds, ...strLeadNumbers];
    const placeholders = params.map(() => '?').join(',');
    const [lahRows] = await pool.query(
      `SELECT user_id, user_name FROM lead_assignment_history 
       WHERE (lead_pk IN (${placeholders}) OR lead_id IN (${placeholders}))
         AND stage = 'CREDIT'
       ORDER BY id DESC LIMIT 3`,
      [...params, ...params]
    ).catch(() => [[]]);
    if (lahRows && lahRows.length > 0) {
      for (const row of lahRows) {
        const staffMatch = findStaff(row.user_id || row.user_name, ['CREDIT', 'UNDERWRITER']);
        if (staffMatch) {
          credit = staffMatch.name;
          credit_id = staffMatch.id;
          break;
        }
      }
    }
  }

  // 4. RESOLVE SANCTION TEAM
  let sanction = 'Pending Sanction / Unassigned';
  let sanction_id = null;
  const directSanction = findStaff(l.sanction_assigned_to || l.sanction_manager_id, ['SANCTION']);
  if (directSanction) {
    sanction = directSanction.name;
    sanction_id = directSanction.id;
  }
  if (sanction === 'Pending Sanction / Unassigned' && (numericLeadIds.length > 0 || strLeadNumbers.length > 0) && pool) {
    const params = [...numericLeadIds, ...strLeadNumbers];
    const placeholders = params.map(() => '?').join(',');
    const [lahRows] = await pool.query(
      `SELECT user_id, user_name FROM lead_assignment_history 
       WHERE (lead_pk IN (${placeholders}) OR lead_id IN (${placeholders}))
         AND stage = 'SANCTION'
       ORDER BY id DESC LIMIT 3`,
      [...params, ...params]
    ).catch(() => [[]]);
    if (lahRows && lahRows.length > 0) {
      for (const row of lahRows) {
        const staffMatch = findStaff(row.user_id || row.user_name, ['SANCTION']);
        if (staffMatch) {
          sanction = staffMatch.name;
          sanction_id = staffMatch.id;
          break;
        }
      }
    }
  }

  // 5. RESOLVE FCU / FIELD
  let fcu = 'Pending Trigger / Unassigned';
  let fcu_id = null;
  const directFcu = findStaff(l.fi_assigned_to || l.FC_agent, ['FCU', 'FIELD']);
  if (directFcu) {
    fcu = directFcu.name;
    fcu_id = directFcu.id;
  }

  // 6. RESOLVE ACCOUNTS / DISBURSAL
  let accounts = 'Pending Disbursal';
  let accounts_id = null;
  if (['DISBURSED', 'ACTIVE', 'SENT_TO_ACCOUNTS', 'CLOSED'].includes(upperStatus) || ['ACCOUNTS', 'DISBURSED', 'CLOSED'].includes(upperStage)) {
    const [lahRows] = await pool.query(
      `SELECT user_id, user_name FROM lead_assignment_history 
       WHERE (lead_pk IN (${numericLeadIds.map(() => '?').join(',')}))
         AND stage = 'ACCOUNTS'
       ORDER BY id DESC LIMIT 1`,
      numericLeadIds
    ).catch(() => [[]]);
    if (lahRows && lahRows[0]) {
      const match = findStaff(lahRows[0].user_id || lahRows[0].user_name, ['OPERATIONS', 'ACCOUNTANT', 'ACCOUNTS', 'DISBURSAL']);
      if (match) {
        accounts = `${match.name} (Accounts)`;
        accounts_id = match.id;
      }
    }
    if (accounts === 'Pending Disbursal') {
      const defaultAcc = activeStaff.find(s => ['OPERATIONS', 'ACCOUNTANT', 'ACCOUNTS'].some(r => String(s.role || '').toUpperCase().includes(r)));
      if (defaultAcc) {
        accounts = `${defaultAcc.name} (Accounts)`;
        accounts_id = defaultAcc.id;
      }
    }
  }

  // 7. RESOLVE COLLECTION
  let collection = 'Standard Queue';
  let collection_id = null;
  const directCol = findStaff(l.collection_agent, ['COLLECT']);
  if (directCol) {
    collection = `${directCol.name} (Collection)`;
    collection_id = directCol.id;
  }

  // Active Custodian Details
  let activeOfficerName = 'Unassigned';
  let activeOfficerId = null;
  if (activeDepartment === 'TEAM_LEADER') {
    activeOfficerName = tl;
    activeOfficerId = tl_id;
  } else if (activeDepartment === 'RM') {
    activeOfficerName = rm;
    activeOfficerId = rm_id;
  } else if (activeDepartment === 'CREDIT') {
    activeOfficerName = credit;
    activeOfficerId = credit_id;
  } else if (activeDepartment === 'SANCTION') {
    activeOfficerName = sanction;
    activeOfficerId = sanction_id;
  } else if (activeDepartment === 'ACCOUNTS') {
    activeOfficerName = accounts;
    activeOfficerId = accounts_id;
  } else if (activeDepartment === 'DISBURSED' || activeDepartment === 'CLOSED') {
    activeOfficerName = accounts !== 'Pending Disbursal' ? accounts : rm;
    activeOfficerId = accounts_id || rm_id;
  } else if (activeDepartment === 'REJECTED') {
    activeOfficerName = l.rejected_by || 'Authority';
  }

  return {
    officers: {
      tl, rm, credit, sanction, fcu, accounts, collection,
      tl_id, tl_branch_name, tl_branch_code, tl_branch_id,
      rm_id, credit_id, sanction_id, fcu_id, accounts_id, collection_id
    },
    current_active_desk: {
      department: activeDepartment,
      department_label: activeDeptLabel,
      officer_name: activeOfficerName,
      officer_id: activeOfficerId,
      status: l.status,
      stage: l.current_stage,
      stage_description: stageDescription
    },
    tl_name: tl,
    tl_branch_name,
    tl_branch_code,
    tl_branch_id,
    rm_name: rm,
    credit_officer_name: credit,
    sanction_officer_name: sanction,
    fcu_officer_name: fcu,
    accounts_officer_name: accounts,
    collection_officer_name: collection
  };
}

async function main() {
  try {
    const testLeadIds = [736, 735, 784, 829, 481];
    for (const lid of testLeadIds) {
      const [leads] = await pool.query('SELECT * FROM leads WHERE id = ?', [lid]);
      if (!leads || leads.length === 0) continue;
      const res = await resolveDepartmentOfficersTest({ lead: leads[0], leadIds: [leads[0].id, leads[0].lead_number], pool });
      console.log(`\n================== LEAD ${lid} (${leads[0].lead_number}) ==================`);
      console.log('Status:', leads[0].status);
      console.log('ACTIVE CUSTODY:', res.current_active_desk);
      console.log('Officers:', {
        TL: res.officers.tl,
        RM: res.officers.rm,
        Credit: res.officers.credit,
        Sanction: res.officers.sanction,
        Accounts: res.officers.accounts
      });
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
