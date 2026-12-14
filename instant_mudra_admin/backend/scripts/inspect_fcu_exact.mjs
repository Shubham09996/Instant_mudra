import pool from '../src/config/db.js';

async function main() {
  console.log('=== 1. fcu_users ===');
  const [fcuUsers] = await pool.query('SELECT * FROM fcu_users');
  console.log(fcuUsers);

  console.log('\n=== 2. leads FC_agent breakdown ===');
  const [fcAgents] = await pool.query('SELECT FC_agent, COUNT(*) as cnt FROM leads GROUP BY FC_agent');
  console.log(fcAgents);

  console.log('\n=== 3. applications table status breakdown ===');
  const [appStatuses] = await pool.query('SELECT status, COUNT(*) as cnt FROM applications GROUP BY status');
  console.log(appStatuses);

  console.log('\n=== 4. applications table MTD & Last 7 days ===');
  const [appSummary] = await pool.query(`
    SELECT
      COUNT(*) as total_apps,
      SUM(CASE WHEN created_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN 1 ELSE 0 END) as mtd_cases,
      SUM(CASE WHEN created_at >= NOW() - INTERVAL 7 DAY THEN 1 ELSE 0 END) as last_7_days
    FROM applications
  `);
  console.log(appSummary[0]);

  console.log('\n=== 5. leads table MTD & Last 7 days ===');
  const [leadsSummary] = await pool.query(`
    SELECT
      COUNT(*) as total_leads,
      SUM(CASE WHEN created_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN 1 ELSE 0 END) as mtd_leads,
      SUM(CASE WHEN created_at >= NOW() - INTERVAL 7 DAY THEN 1 ELSE 0 END) as last_7_days_leads
    FROM leads
  `);
  console.log(leadsSummary[0]);

  console.log('\n=== 6. leads table status breakdown ===');
  const [leadsStatuses] = await pool.query('SELECT status, COUNT(*) as cnt FROM leads GROUP BY status ORDER BY cnt DESC');
  console.log(leadsStatuses);

  process.exit(0);
}

main().catch(console.error);
