import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'friendly_salary'
  });

  const testUserIds = [35, 102, 106, 110, 112, 126, 9999];
  const testLeadIds = [35, 102, 106, 110, 112, 126, 9999];
  const testLeadDocKeys = [
    '35', '102', '106', '110', '112', '126', '9999',
    'GP-LEAD-35', 'GP-LEAD-106', 'GP-LEAD-110', 'GP-LEAD-112', 'GP-LEAD-126',
    'LEAD-155963', 'LEAD-408112', 'LEAD-295803', 'LEAD-10102'
  ];

  console.log('=== STARTING COMPLETE DELETION OF TEST LEADS ===');
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');

  // 1. loans
  const [resLoans] = await conn.query(
    'DELETE FROM loans WHERE user_id IN (?) OR lead_id IN (?)',
    [testUserIds, testLeadIds]
  );
  console.log(`✓ Deleted ${resLoans.affectedRows} row(s) from loans`);

  // 2. cam_details
  const [resCam] = await conn.query(
    'DELETE FROM cam_details WHERE user_id IN (?) OR lead_id IN (?)',
    [testUserIds, testLeadDocKeys]
  );
  console.log(`✓ Deleted ${resCam.affectedRows} row(s) from cam_details`);

  // 3. customer_documents
  const [resDocs] = await conn.query(
    'DELETE FROM customer_documents WHERE user_id IN (?) OR lead_id IN (?)',
    [testUserIds, testLeadDocKeys]
  );
  console.log(`✓ Deleted ${resDocs.affectedRows} row(s) from customer_documents`);

  // 4. pan_card_details
  const [resPan] = await conn.query(
    'DELETE FROM pan_card_details WHERE user_id IN (?)',
    [testUserIds]
  );
  console.log(`✓ Deleted ${resPan.affectedRows} row(s) from pan_card_details`);

  // 5. uan_details
  const [resUan] = await conn.query(
    'DELETE FROM uan_details WHERE user_id IN (?)',
    [testUserIds]
  );
  console.log(`✓ Deleted ${resUan.affectedRows} row(s) from uan_details`);

  // 6. face_match_details
  const [resFace] = await conn.query(
    'DELETE FROM face_match_details WHERE user_id IN (?) OR lead_id IN (?)',
    [testUserIds, testLeadIds]
  );
  console.log(`✓ Deleted ${resFace.affectedRows} row(s) from face_match_details`);

  // 7. panel_notes
  const [resNotes] = await conn.query(
    'DELETE FROM panel_notes WHERE lead_id IN (?)',
    [testLeadIds]
  );
  console.log(`✓ Deleted ${resNotes.affectedRows} row(s) from panel_notes`);

  // 8. credit_panel_logs
  const [resCreditLogs] = await conn.query(
    'DELETE FROM credit_panel_logs WHERE lead_id IN (?)',
    [testLeadIds]
  );
  console.log(`✓ Deleted ${resCreditLogs.affectedRows} row(s) from credit_panel_logs`);

  // 9. fcu_panel_logs
  const [resFcuLogs] = await conn.query(
    'DELETE FROM fcu_panel_logs WHERE lead_id IN (?)',
    [testLeadIds]
  );
  console.log(`✓ Deleted ${resFcuLogs.affectedRows} row(s) from fcu_panel_logs`);

  // 10. telecaller_panel_logs
  const [resTeleLogs] = await conn.query(
    'DELETE FROM telecaller_panel_logs WHERE lead_id IN (?)',
    [testLeadIds]
  );
  console.log(`✓ Deleted ${resTeleLogs.affectedRows} row(s) from telecaller_panel_logs`);

  // 11. panel_logs
  const [resPanelLogs] = await conn.query(
    'DELETE FROM panel_logs WHERE lead_id IN (?)',
    [testLeadIds]
  );
  console.log(`✓ Deleted ${resPanelLogs.affectedRows} row(s) from panel_logs`);

  // 12. leads
  const [resLeads] = await conn.query(
    'DELETE FROM leads WHERE id IN (?) OR user_id IN (?)',
    [testLeadIds, testUserIds]
  );
  console.log(`✓ Deleted ${resLeads.affectedRows} row(s) from leads`);

  // 13. users
  const [resUsers] = await conn.query(
    'DELETE FROM users WHERE id IN (?)',
    [testUserIds]
  );
  console.log(`✓ Deleted ${resUsers.affectedRows} row(s) from users`);

  await conn.query('SET FOREIGN_KEY_CHECKS = 1');

  // Verify remaining leads
  const [remainingLeads] = await conn.query('SELECT id, user_id, name, mobile, status, created_at FROM leads ORDER BY id ASC');
  console.log(`\n===========================================`);
  console.log(`REMAINING CLEAN LEADS IN DB: ${remainingLeads.length}`);
  console.log(`===========================================`);
  for (const l of remainingLeads) {
    console.log(`Lead #${l.id} | User #${l.user_id} | ${l.name} | ${l.mobile} | Status: ${l.status}`);
  }

  await conn.end();
}

main().catch(console.error);
