const mysql = require('./backend/node_modules/mysql2/promise');

async function cleanOlderData() {
  console.log('Connecting EXCLUSIVELY to LOCAL friendly_salary_db (127.0.0.1)...');
  
  const local = await mysql.createConnection({
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: 'Shubham@59610',
    database: 'friendly_salary_db',
    multipleStatements: true
  });

  console.log('Connected to local database only!');

  await local.query('SET FOREIGN_KEY_CHECKS = 0;');

  // 1. Identify today's lead(s)
  const [todayLeads] = await local.query(`
    SELECT id, lead_number, user_id, name, created_at 
    FROM leads 
    WHERE DATE(created_at) >= '2026-11-13' OR DATE(created_at) = CURDATE();
  `);

  console.log('--- TODAY LEADS TO PRESERVE ---');
  console.log(todayLeads);

  const preservedLeadIds = todayLeads.map(l => l.id);
  const preservedLeadNumbers = todayLeads.map(l => l.lead_number).filter(Boolean);
  const preservedUserIds = todayLeads.map(l => l.user_id).filter(Boolean);

  console.log('Preserved Lead IDs:', preservedLeadIds);
  console.log('Preserved User IDs:', preservedUserIds);

  // 2. Delete older leads from local DB
  const [delLeads] = await local.query(`
    DELETE FROM leads 
    WHERE DATE(created_at) < '2026-11-13' AND id NOT IN (${preservedLeadIds.length ? preservedLeadIds.join(',') : '0'});
  `);
  console.log(`Deleted ${delLeads.affectedRows} older leads from local DB.`);

  // 3. Delete older users from local DB (keep users associated with today's leads or created today)
  let userWhere = `DATE(created_at) < '2026-11-13'`;
  if (preservedUserIds.length > 0) {
    userWhere += ` AND id NOT IN (${preservedUserIds.join(',')})`;
  }
  const [delUsers] = await local.query(`DELETE FROM users WHERE ${userWhere};`);
  console.log(`Deleted ${delUsers.affectedRows} older users from local DB.`);

  // 4. Clean older loans, loan_accounts, loan_repayments, disbursements
  await local.query(`DELETE FROM loans WHERE DATE(created_at) < '2026-11-13' OR lead_id NOT IN (${preservedLeadIds.concat(preservedLeadNumbers).map(x => local.escape(x)).join(',') || "''"});`);
  await local.query(`DELETE FROM loan_accounts WHERE DATE(created_at) < '2026-11-13' OR user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM loan_repayments WHERE DATE(created_at) < '2026-11-13' OR user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM disbursements WHERE DATE(created_at) < '2026-11-13' OR user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM collections WHERE DATE(created_at) < '2026-11-13' OR user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM payments WHERE DATE(created_at) < '2026-11-13' OR user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM cam_details WHERE DATE(created_at) < '2026-11-13' OR lead_id NOT IN (${preservedLeadIds.concat(preservedLeadNumbers).map(x => local.escape(x)).join(',') || "''"});`);
  await local.query(`DELETE FROM reloans WHERE DATE(created_at) < '2026-11-13' OR user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM customer_documents WHERE DATE(created_at) < '2026-11-13' AND user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM customer_share_links WHERE DATE(created_at) < '2026-11-13' AND user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM credit_report_details WHERE DATE(created_at) < '2026-11-13' AND user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM pan_card_details WHERE DATE(created_at) < '2026-11-13' AND user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM face_match_details WHERE DATE(created_at) < '2026-11-13' AND user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM salary_credits WHERE DATE(created_at) < '2026-11-13' AND user_id NOT IN (${preservedUserIds.join(',') || '0'});`);
  await local.query(`DELETE FROM loan_agreements WHERE DATE(created_at) < '2026-11-13';`);
  await local.query(`DELETE FROM sanction_letters WHERE DATE(created_at) < '2026-11-13';`);
  await local.query(`DELETE FROM video_kyc WHERE DATE(created_at) < '2026-11-13';`);

  console.log('Cleaned older records across financial and document tables!');

  await local.query('SET FOREIGN_KEY_CHECKS = 1;');

  // Check final counts in local DB
  const [lCount] = await local.query('SELECT COUNT(*) as c FROM leads;');
  const [uCount] = await local.query('SELECT COUNT(*) as c FROM users;');
  const [lnCount] = await local.query('SELECT COUNT(*) as c FROM loans;');
  const [dCount] = await local.query('SELECT COUNT(*) as c FROM disbursements;');
  const [cCount] = await local.query('SELECT COUNT(*) as c FROM collections;');
  const [camCount] = await local.query('SELECT COUNT(*) as c FROM cam_details;');

  console.log('\n--- FINAL LOCAL friendly_salary_db STATE ---');
  console.log({
    leads: lCount[0].c,
    users: uCount[0].c,
    loans: lnCount[0].c,
    disbursements: dCount[0].c,
    collections: cCount[0].c,
    cams: camCount[0].c
  });

  const [remainingLeads] = await local.query('SELECT id, lead_number, name, mobile, status, created_at FROM leads;');
  console.log('Remaining Lead in local DB:', remainingLeads);

  await local.end();
  console.log('✅ Local database cleanup completed safely. Remote database was NEVER touched!');
}

cleanOlderData().catch(console.error);

