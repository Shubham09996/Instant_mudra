import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import fs from 'fs';
dotenv.config({ path: './backend/.env' });

async function executeClean() {
  console.log('Connecting to production DB:', process.env.DB_HOST, process.env.DB_NAME);
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  await conn.query('SET FOREIGN_KEY_CHECKS = 0');

  // 1. Identify real leads & real users to preserve
  const realUserIds = [
    111, 114, 120, 121, 122, 123, 127, 128, 129, 130, 
    131, 133, 134, 135, 136, 257, 346, 356, 372, 378, 
    389, 399, 404, 405, 406, 407, 408, 409, 410, 411, 412
  ];

  const realLeadIds = [
    111, 114, 120, 121, 122, 123, 127, 128, 129, 130, 
    131, 133, 134, 135, 136, 257, 346, 356, 372, 378, 
    389, 399, 404, 405, 406, 407, 408, 409, 410, 411, 412
  ];

  console.log(`\nPreserving ${realUserIds.length} REAL Users and ${realLeadIds.length} REAL Leads.`);

  // 2. Fetch all test users to be deleted for backup
  const [testUsers] = await conn.query(`
    SELECT * FROM users WHERE id NOT IN (?)
  `, [realUserIds]);

  console.log(`Found ${testUsers.length} test/unlinked users to delete.`);
  fs.writeFileSync('./backend/scratch/backup_unlinked_users.json', JSON.stringify(testUsers, null, 2));
  console.log('✓ Backup saved to ./backend/scratch/backup_unlinked_users.json');

  const testUserIds = testUsers.map(u => u.id);

  // 3. Delete orphaned / test leads (anything not in realLeadIds)
  const [delLeads] = await conn.query(`
    DELETE FROM leads WHERE id NOT IN (?)
  `, [realLeadIds]);
  console.log(`✓ Deleted ${delLeads.affectedRows} test/orphan lead(s) from leads table`);

  // 4. Delete child records for test users
  if (testUserIds.length > 0) {
    const [delDocs] = await conn.query(`
      DELETE FROM customer_documents WHERE user_id IN (?)
    `, [testUserIds]);
    console.log(`✓ Deleted ${delDocs.affectedRows} document(s) from customer_documents`);

    const [delPan] = await conn.query(`
      DELETE FROM pan_card_details WHERE user_id IN (?)
    `, [testUserIds]);
    console.log(`✓ Deleted ${delPan.affectedRows} row(s) from pan_card_details`);

    const [delCredit] = await conn.query(`
      DELETE FROM credit_report_details WHERE user_id IN (?)
    `, [testUserIds]);
    console.log(`✓ Deleted ${delCredit.affectedRows} row(s) from credit_report_details`);

    const [delLogs] = await conn.query(`
      DELETE FROM api_logs WHERE user_id IN (?)
    `, [testUserIds]);
    console.log(`✓ Deleted ${delLogs.affectedRows} row(s) from api_logs`);

    // 5. Delete test users from users table
    const [delUsers] = await conn.query(`
      DELETE FROM users WHERE id IN (?)
    `, [testUserIds]);
    console.log(`✓ Deleted ${delUsers.affectedRows} test user(s) from users table`);
  }

  await conn.query('SET FOREIGN_KEY_CHECKS = 1');

  // 6. Verify final state
  const [fLeads] = await conn.query('SELECT count(*) as count FROM leads');
  const [fUsers] = await conn.query('SELECT count(*) as count FROM users');
  console.log('\n=============================================');
  console.log(`FINAL DATABASE COUNTS:`);
  console.log(`Leads: ${fLeads[0].count}`);
  console.log(`Users: ${fUsers[0].count}`);
  console.log('=============================================');

  const [remaining] = await conn.query(`
    SELECT u.id as user_id, l.id as lead_id, l.lead_number, u.name, u.mobile_number, u.pan_number, l.status
    FROM users u
    INNER JOIN leads l ON l.user_id = u.id
    ORDER BY u.id DESC
  `);
  console.log(`Remaining verified customers in DB: ${remaining.length}`);
  console.table(remaining);

  await conn.end();
}

executeClean().catch(console.error);
