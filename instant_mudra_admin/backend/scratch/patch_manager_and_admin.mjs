import fs from 'fs';

// 1. Patch friendly_salary_admin/backend/src/models/userModel.js
{
  const filePath = 'D:/friendly_salary/friendly_salary_admin/backend/src/models/userModel.js';
  let code = fs.readFileSync(filePath, 'utf8');

  const targetTL = `  // 2. RESOLVE TEAM LEADER (TL)`;
  const bmSection = `  // 1.5 RESOLVE BRANCH MANAGER
  let manager = 'Unassigned';
  let manager_id = null;
  const directBM = findStaff(l.branch_manager_id, ['BRANCH_MANAGER', 'BM', 'MANAGER']);
  if (directBM) {
    manager = directBM.name;
    manager_id = directBM.id;
  }
  if (manager === 'Unassigned' && l.branch_id) {
    const bmUser = activeStaff.find(s => s.branch_id == l.branch_id && String(s.role || '').toUpperCase().includes('BRANCH_MANAGER'));
    if (bmUser) {
      manager = bmUser.name;
      manager_id = bmUser.id;
    }
  }

`;

  if (!code.includes("let manager = 'Unassigned';") && code.includes(targetTL)) {
    code = code.replace(targetTL, bmSection + targetTL);
  }

  const targetOfficers = `    officers: {
      tl,
      rm,
      credit,`;
  const replaceOfficers = `    officers: {
      tl,
      teamLeader: tl,
      manager,
      branch_manager_id: manager_id,
      rm,
      credit,`;

  if (code.includes(targetOfficers)) {
    code = code.replace(targetOfficers, replaceOfficers);
  }

  fs.writeFileSync(filePath, code, 'utf8');
  console.log('✓ Patched admin userModel.js');
}

// 2. Patch friendly_salary_admin/backend/src/models/staffModel.js
{
  const filePath = 'D:/friendly_salary/friendly_salary_admin/backend/src/models/staffModel.js';
  let code = fs.readFileSync(filePath, 'utf8');

  // A: reassignTelecallerQueueItem
  const tTele = `    try {
      await pool.query(
        'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "MANUALLY_REASSIGNED", ?, NOW())',
        [cleanLeadId, caller.id, caller.name, \`Lead #\${cleanLeadId} reassigned to \${caller.name} by \${adminName}. Remarks: \${remarks}\`]
      );
    } catch { }`;

  const rTele = `    try {
      await pool.query(
        'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "MANUALLY_REASSIGNED", ?, NOW())',
        [cleanLeadId, caller.id, caller.name, \`Lead #\${cleanLeadId} reassigned to \${caller.name} by \${adminName}. Remarks: \${remarks}\`]
      );
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "TELECALLER", ?, "LEAD_REASSIGNED", ?, NOW())',
        [cleanLeadId, caller.id, adminName, \`Lead #\${cleanLeadId} reassigned to \${caller.name} (RM) by \${adminName}\`]
      );
      await pool.query(
        'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "TELECALLER", ?, ?, ?, ?, ?)',
        [cleanLeadId, caller.id, caller.name, adminName, remarks || 'RM Reassignment', \`Reassigned to \${caller.name} by \${adminName}\`]
      ).catch(() => {});
    } catch { }`;

  if (code.includes(tTele)) {
    code = code.replace(tTele, rTele);
    console.log('✓ Patched admin reassignTelecallerQueueItem');
  }

  // B: reassignCreditCase
  const tCredit = `    try {
      await pool.query(
        'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "MANUALLY_REASSIGNED", ?, NOW())',
        [cleanLeadId, manager.id, manager.name, \`Credit case #\${cleanLeadId} reassigned to \${manager.name} by \${adminName}. Remarks: \${remarks}\`]
      );
    } catch { }`;

  const rCredit = `    try {
      await pool.query(
        'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "MANUALLY_REASSIGNED", ?, NOW())',
        [cleanLeadId, manager.id, manager.name, \`Credit case #\${cleanLeadId} reassigned to \${manager.name} by \${adminName}. Remarks: \${remarks}\`]
      );
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "CREDIT", ?, "LEAD_REASSIGNED", ?, NOW())',
        [cleanLeadId, manager.id, adminName, \`Credit case #\${cleanLeadId} reassigned to \${manager.name} by \${adminName}\`]
      );
      await pool.query(
        'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "CREDIT", ?, ?, ?, ?, ?)',
        [cleanLeadId, manager.id, manager.name, adminName, remarks || 'Credit Reassignment', \`Credit case reassigned to \${manager.name} by \${adminName}\`]
      ).catch(() => {});
    } catch { }`;

  if (code.includes(tCredit)) {
    code = code.replace(tCredit, rCredit);
    console.log('✓ Patched admin reassignCreditCase');
  }

  // C: Under actionType === 'REASSIGN_OFFICER', add lead_assignment_history insert
  const tOfficerLog = `        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, ?, ?, "REASSIGN_OFFICER", ?, NOW())',
          [actualId, assignedStaffId || null, targetP, staffName, remarks || \`Lead reassigned to \${staffName} (\${targetP})\`]
        );`;

  const rOfficerLog = `        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, ?, ?, "REASSIGN_OFFICER", ?, NOW())',
          [actualId, assignedStaffId || null, targetP, staffName, remarks || \`Lead reassigned to \${staffName} (\${targetP})\`]
        );
        await pool.query(
          'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [actualId, targetP, assignedStaffId || null, staffName, staffName, remarks || \`Reassigned to \${staffName} (\${targetP})\`, remarks || \`Lead reassigned to \${staffName} (\${targetP})\`]
        ).catch(() => {});`;

  if (code.includes(tOfficerLog)) {
    code = code.replace(tOfficerLog, rOfficerLog);
    console.log('✓ Patched admin REASSIGN_OFFICER history logging');
  }

  // Fix FCU assigned_to overwrite
  code = code.replace("updates.push('assigned_to = ?', 'fi_assigned_to = ?', 'reviewed_by = ?');", "updates.push('fi_assigned_to = ?', 'reviewed_by = ?');");
  // Fix Accountant assigned_to overwrite
  code = code.replace("updates.push('assigned_to = ?', 'reviewed_by = ?');\n          params.push(assignedStaffId, staffName);", "updates.push('reviewed_by = ?');\n          params.push(staffName);");

  fs.writeFileSync(filePath, code, 'utf8');
  console.log('✓ Patched admin staffModel.js');
}

// 3. Patch friendly_salary_manager/backend/src/models/staffModel.js
{
  const filePath = 'D:/friendly_salary/friendly_salary_manager/backend/src/models/staffModel.js';
  let code = fs.readFileSync(filePath, 'utf8');

  // A: reassignTelecallerQueueItem
  const tTeleM = `await pool.query('UPDATE leads SET assigned_to = ?, updated_at = NOW() WHERE id = ?', [caller.id, cleanLeadId]);`;
  const rTeleM = `await pool.query('UPDATE leads SET assigned_to = ?, updated_at = NOW() WHERE id = ?', [caller.id, cleanLeadId]);
    try {
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "TELECALLER", ?, "LEAD_REASSIGNED", ?, NOW())',
        [cleanLeadId, caller.id, adminName, \`Lead #\${cleanLeadId} reassigned to \${caller.name} (RM) by \${adminName}\`]
      ).catch(() => {});
      await pool.query(
        'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "TELECALLER", ?, ?, ?, ?, ?)',
        [cleanLeadId, caller.id, caller.name, adminName, remarks || 'RM Reassignment', \`Reassigned to \${caller.name} by \${adminName}\`]
      ).catch(() => {});
    } catch {}`;

  if (code.includes(tTeleM)) {
    code = code.replace(tTeleM, rTeleM);
    console.log('✓ Patched manager reassignTelecallerQueueItem');
  }

  // B: reassignCreditCase
  const tCreditM = `'UPDATE leads SET credit_manager_id = ?, credit_assigned_to = ?, reviewed_by = ?, updated_at = NOW() WHERE id = ?',
      [manager.id, manager.id, manager.name, cleanLeadId]`;
  const rCreditM = `'UPDATE leads SET credit_manager_id = ?, credit_assigned_to = ?, reviewed_by = ?, updated_at = NOW() WHERE id = ?',
      [manager.id, manager.id, manager.name, cleanLeadId];
    try {
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "CREDIT", ?, "LEAD_REASSIGNED", ?, NOW())',
        [cleanLeadId, manager.id, adminName, \`Credit case #\${cleanLeadId} reassigned to \${manager.name} by \${adminName}\`]
      ).catch(() => {});
      await pool.query(
        'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "CREDIT", ?, ?, ?, ?, ?)',
        [cleanLeadId, manager.id, manager.name, adminName, remarks || 'Credit Reassignment', \`Credit case reassigned to \${manager.name} by \${adminName}\`]
      ).catch(() => {});
    } catch {}`;

  if (code.includes(tCreditM)) {
    code = code.replace(tCreditM, rCreditM);
    console.log('✓ Patched manager reassignCreditCase');
  }

  fs.writeFileSync(filePath, code, 'utf8');
  console.log('✓ Patched manager staffModel.js');
}

// 4. Patch friendly_salary_manager/backend/src/models/applicationModel.js
{
  const filePath = 'D:/friendly_salary/friendly_salary_manager/backend/src/models/applicationModel.js';
  let code = fs.readFileSync(filePath, 'utf8');

  code = code.replace(
    'LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(l.credit_manager_id, l.credit_assigned_to))',
    `LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), l.credit_manager_id))
      LEFT JOIN panel_users pu_tl ON (pu_tl.id = l.team_leader_id)
      LEFT JOIN panel_users pu_bm ON (pu_bm.id = l.branch_manager_id OR (l.branch_manager_id IS NULL AND pu_bm.branch_id = l.branch_id AND pu_bm.role = 'BRANCH_MANAGER'))
      LEFT JOIN panel_users pu_sa ON (pu_sa.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), l.sanction_manager_id))`
  );

  code = code.replace(
    'pu_cm.name as credit_manager_name,',
    `pu_cm.name as credit_manager_name,
        pu_tl.name as team_leader_name,
        pu_bm.name as branch_manager_name,
        pu_sa.name as sanction_officer_name,`
  );

  code = code.replace(
    "assigned: r.telecaller_name || r.credit_manager_name || 'Unassigned',",
    `assigned: r.telecaller_name || r.credit_manager_name || 'Unassigned',
          officers: {
            rm: r.telecaller_name || 'Unassigned',
            credit: r.credit_manager_name || 'Unassigned',
            teamLeader: r.team_leader_name || 'Unassigned',
            manager: r.branch_manager_name || 'Unassigned',
            sanction: r.sanction_officer_name || 'Unassigned'
          },
          rm_name: r.telecaller_name || 'Unassigned',
          credit_officer_name: r.credit_manager_name || 'Unassigned',
          team_leader_name: r.team_leader_name || 'Unassigned',
          branch_manager_name: r.branch_manager_name || 'Unassigned',`
  );

  fs.writeFileSync(filePath, code, 'utf8');
  console.log('✓ Patched manager applicationModel.js');
}
