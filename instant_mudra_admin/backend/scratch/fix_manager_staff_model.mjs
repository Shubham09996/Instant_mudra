import fs from 'fs';

const filePath = 'D:/friendly_salary/friendly_salary_manager/backend/src/models/staffModel.js';
let code = fs.readFileSync(filePath, 'utf8');

const wrongBlock = `    await pool.query(
      'UPDATE leads SET credit_manager_id = ?, credit_assigned_to = ?, reviewed_by = ?, updated_at = NOW() WHERE id = ?',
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
    } catch {}
    );`;

const correctBlock = `    await pool.query(
      'UPDATE leads SET credit_manager_id = ?, credit_assigned_to = ?, reviewed_by = ?, updated_at = NOW() WHERE id = ?',
      [manager.id, manager.id, manager.name, cleanLeadId]
    );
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

if (code.includes(wrongBlock)) {
  code = code.replace(wrongBlock, correctBlock);
  fs.writeFileSync(filePath, code, 'utf8');
  console.log('✓ Corrected manager staffModel.js');
} else {
  console.log('Pattern not matched directly, normalizing...');
  const nCode = code.replace(/\r\n/g, '\n');
  const nWrong = wrongBlock.replace(/\r\n/g, '\n');
  if (nCode.includes(nWrong)) {
    code = nCode.replace(nWrong, correctBlock);
    fs.writeFileSync(filePath, code, 'utf8');
    console.log('✓ Corrected manager staffModel.js (normalized)');
  }
}
