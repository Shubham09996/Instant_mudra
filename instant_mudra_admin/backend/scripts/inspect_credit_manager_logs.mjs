import pool from '../src/config/db.js';

async function main() {
  const [cmLogsCount] = await pool.query(`
    SELECT officer_name, COUNT(*) as cnt, MIN(created_at) as earliest, MAX(created_at) as latest
    FROM credit_manager_logs
    GROUP BY officer_name
  `);
  console.log('=== CREDIT MANAGER LOGS BY OFFICER ===');
  console.table(cmLogsCount);

  const [ritikLogs] = await pool.query(`
    SELECT * FROM credit_manager_logs WHERE officer_name LIKE '%Ritik%' ORDER BY id DESC LIMIT 20
  `);
  console.log('=== RITIK RECENT CREDIT LOGS ===');
  console.table(ritikLogs);

  // Let's check how many total leads exist in credit_manager_logs or what Ritik worked on
  const [ritikCases] = await pool.query(`
    SELECT DISTINCT lead_id, action, officer_name
    FROM credit_manager_logs
    WHERE officer_name LIKE '%Ritik%'
  `);
  console.log('=== DISTINCT LEADS RITIK TOUCHED IN CREDIT_MANAGER_LOGS ===');
  console.table(ritikCases);

  process.exit(0);
}

main();
