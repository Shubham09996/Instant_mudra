import pool from '../src/config/db.js';

async function testFullStaffLogic() {
  const [staff] = await pool.query(`
    SELECT 
      pu.id, 
      pu.name, 
      pu.email, 
      pu.phone, 
      pu.role, 
      pu.status, 
      pu.branch_id
    FROM panel_users pu
    WHERE pu.role != 'ADMIN' AND (pu.status != 'DELETED' OR pu.status IS NULL)
    ORDER BY pu.id ASC
  `);

  const [allLeads] = await pool.query(`
    SELECT 
      id,
      status,
      current_stage,
      assigned_to,
      credit_assigned_to,
      credit_manager_id,
      sanction_assigned_to,
      sanction_manager_id,
      collection_agent,
      team_leader_id,
      branch_id,
      dsa_id,
      dsa_code
    FROM leads
  `);

  const result = staff.map(m => {
    let cases = 0;
    let closed = 0;

    const roleUpper = String(m.role || '').toUpperCase();
    const mIdStr = String(m.id);
    const mNameLower = String(m.name || '').toLowerCase().trim();

    const isCreditRole = ['CREDIT', 'UNDERWRITER', 'FCU', 'CREDIT_OFFICER'].some(r => roleUpper.includes(r)) && !roleUpper.includes('TL') && !roleUpper.includes('LEADER');
    const isSanctionRole = roleUpper.includes('SANCTION') && !roleUpper.includes('TL') && !roleUpper.includes('LEADER');
    const isTelecallerRole = ['TELECALLER', 'RM', 'CALLING'].some(r => roleUpper.includes(r)) && !roleUpper.includes('TL') && !roleUpper.includes('LEADER');
    const isCollectionRole = roleUpper.includes('COLLECTION') && !roleUpper.includes('TL') && !roleUpper.includes('LEADER') && !roleUpper.includes('HEAD') && !roleUpper.includes('MANAGER');
    const isTLRole = ['TEAM_LEADER', 'TL', 'RM_TL', 'TELECALLER_TL', 'CREDIT_TL', 'SANCTION_TL', 'COLLECTION_TL'].some(r => roleUpper.includes(r));
    const isBMRole = roleUpper.includes('BRANCH_MANAGER') || roleUpper === 'BM';
    const isAccountantRole = ['ACCOUNTANT', 'ACCOUNTS', 'OPERATIONS', 'TREASURY', 'DISBURSAL'].some(r => roleUpper.includes(r));
    const isDSARole = roleUpper.includes('DSA');

    allLeads.forEach(l => {
      const stUpper = String(l.status || '').toUpperCase();
      const isLeadClosed = ['DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'SANCTION_APPROVED'].includes(stUpper);

      let isAssignedToThisStaff = false;
      let isStaffDone = false;

      if (isCreditRole) {
        const leadCreditId = l.credit_assigned_to ? String(l.credit_assigned_to).trim() : (l.credit_manager_id ? String(l.credit_manager_id).trim() : null);
        if (leadCreditId === mIdStr) {
          isAssignedToThisStaff = true;
          isStaffDone = ['SANCTION_APPROVED', 'SENT_TO_SANCTION', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE'].includes(stUpper);
        }
      } else if (isSanctionRole) {
        const leadSanctionId = l.sanction_assigned_to ? String(l.sanction_assigned_to).trim() : (l.sanction_manager_id ? String(l.sanction_manager_id).trim() : null);
        if (leadSanctionId === mIdStr) {
          isAssignedToThisStaff = true;
          isStaffDone = ['SANCTION_APPROVED', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE'].includes(stUpper);
        }
      } else if (isTelecallerRole) {
        const leadTc = l.assigned_to ? String(l.assigned_to).trim() : null;
        if (leadTc === mIdStr || (leadTc && leadTc.toLowerCase() === mNameLower)) {
          isAssignedToThisStaff = true;
          isStaffDone = ['SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'SANCTION_APPROVED', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'TELECALLER_COMPLETED'].includes(stUpper);
        }
      } else if (isCollectionRole) {
        const leadCol = l.collection_agent ? String(l.collection_agent).trim() : null;
        if (leadCol === mIdStr || (leadCol && leadCol.toLowerCase() === mNameLower)) {
          isAssignedToThisStaff = true;
          isStaffDone = isLeadClosed;
        }
      } else if (isTLRole) {
        if (l.team_leader_id && String(l.team_leader_id).trim() === mIdStr) {
          isAssignedToThisStaff = true;
          isStaffDone = isLeadClosed;
        }
      } else if (isBMRole) {
        if (l.branch_id && String(l.branch_id).trim() === String(m.branch_id)) {
          isAssignedToThisStaff = true;
          isStaffDone = isLeadClosed;
        }
      } else if (isAccountantRole) {
        const leadAcc = l.assigned_to ? String(l.assigned_to).trim() : null;
        if (leadAcc === mIdStr && (l.current_stage === 'ACCOUNTANT' || ['SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE'].includes(stUpper))) {
          isAssignedToThisStaff = true;
          isStaffDone = ['DISBURSED', 'COMPLETED', 'ENACH_ACTIVE'].includes(stUpper);
        }
      } else if (isDSARole) {
        if ((l.dsa_id && String(l.dsa_id).trim() === mIdStr) || (m.dsa_code && l.dsa_code && String(l.dsa_code).trim() === String(m.dsa_code).trim())) {
          isAssignedToThisStaff = true;
          isStaffDone = isLeadClosed;
        }
      } else {
        const leadAssigned = l.assigned_to ? String(l.assigned_to).trim() : null;
        if (leadAssigned === mIdStr || (leadAssigned && leadAssigned.toLowerCase() === mNameLower)) {
          isAssignedToThisStaff = true;
          isStaffDone = isLeadClosed;
        }
      }

      if (isAssignedToThisStaff) {
        cases++;
        if (isStaffDone) closed++;
      }
    });

    return {
      id: m.id,
      name: m.name,
      role: m.role,
      cases,
      closed
    };
  });

  const palak = result.find(r => r.id === 178);
  console.log('Palak Kumari:', palak);

  const vidya = result.find(r => r.id === 176);
  console.log('Vidyanand Kumar:', vidya);

  const irfan = result.find(r => r.name.includes('Irfan Ali'));
  console.log('Irfan Ali (TL):', irfan);

  process.exit(0);
}

testFullStaffLogic().catch(console.error);
