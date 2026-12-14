import pool from '../src/config/db.js';

async function main() {
  console.log('=== SEARCHING FOR RITIK LEADS IN LOGS / WORKFLOWS / LEADS ===');

  // Check application_logs for Ritik
  const [ritikLogs] = await pool.query(`
    SELECT id, user_id, action, status, details, performed_by_name, officer_name, created_at
    FROM application_logs
    WHERE details LIKE '%Ritik%' 
       OR performed_by_name LIKE '%Ritik%' 
       OR officer_name LIKE '%Ritik%'
       OR details LIKE '%EMP-CR04%'
    ORDER BY id DESC
  `);
  console.log(`=== APPLICATION LOGS WITH RITIK (${ritikLogs.length}) ===`);
  console.table(ritikLogs);

  // Check unique user_ids from Ritik logs
  const ritikUserIds = [...new Set(ritikLogs.map(l => l.user_id).filter(Boolean))];
  console.log('Unique user_ids in Ritik logs:', ritikUserIds);

  // Check leads for these user_ids
  if (ritikUserIds.length > 0) {
    const [ritikLeads] = await pool.query(`
      SELECT l.id, l.user_id, l.lead_id, l.status, l.credit_manager_id, l.reviewed_by, l.updated_at,
             p.full_name, u.mobile_number
      FROM leads l
      LEFT JOIN user_profiles p ON l.user_id = p.user_id
      LEFT JOIN users u ON l.user_id = u.id
      WHERE l.user_id IN (?)
    `, [ritikUserIds]);
    console.log(`=== LEADS CORRESPONDING TO RITIK LOGS (${ritikLeads.length}) ===`);
    console.table(ritikLeads);
  }

  // Check credit_manager_logs for Ritik
  try {
    const [cmLogs] = await pool.query(`
      SELECT * FROM credit_manager_logs WHERE officer_name LIKE '%Ritik%' OR officer_name LIKE '%Sanjana%'
    `);
    console.log(`=== CREDIT MANAGER LOGS (${cmLogs.length}) ===`);
    console.table(cmLogs);
  } catch (e) {
    console.log('credit_manager_logs table error:', e.message);
  }

  process.exit(0);
}

main();
