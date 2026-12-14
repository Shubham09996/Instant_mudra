const mysql = require('mysql2/promise');
require('dotenv').config({ path: 'server/.env' });

async function check() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [rows] = await conn.query(`
    SELECT 
      api_name,
      COUNT(*) as total_calls,
      COUNT(DISTINCT COALESCE(lead_id, user_id)) as unique_leads,
      COUNT(*) - COUNT(DISTINCT COALESCE(lead_id, user_id)) as duplicate_calls,
      ROUND((COUNT(*) - COUNT(DISTINCT COALESCE(lead_id, user_id))) * 100.0 / COUNT(*), 1) as dupe_percentage,
      SUM(COALESCE(unit_cost, base_cost, 0)) as total_cost_inr,
      ROUND(AVG(unit_cost), 2) as cost_per_call
    FROM api_logs
    WHERE caller_role = 'TELECALLER' OR module_stage = 'TELECALLER'
    GROUP BY api_name
    ORDER BY total_calls DESC
  `);
  console.log('--- TELECALLER PANEL APIS: CALLS & DUPLICATES ---');
  console.table(rows);

  // Top duplicated leads for telecaller calls
  const [topLeadDupes] = await conn.query(`
    SELECT 
      COALESCE(lead_id, user_id) as lead_id,
      api_name,
      COUNT(*) as times_called,
      SUM(COALESCE(unit_cost, base_cost, 0)) as total_cost,
      GROUP_CONCAT(DISTINCT caller_name SEPARATOR ', ') as called_by
    FROM api_logs
    WHERE caller_role = 'TELECALLER' OR module_stage = 'TELECALLER'
    GROUP BY COALESCE(lead_id, user_id), api_name
    HAVING times_called > 1
    ORDER BY times_called DESC
    LIMIT 30
  `);
  console.log('\n--- TOP DUPLICATED LEADS IN TELECALLER PANEL ---');
  console.table(topLeadDupes);

  // Check how much total money was spent on DUPLICATE calls in telecaller panel
  const [wastedSummary] = await conn.query(`
    SELECT 
      api_name,
      SUM(COALESCE(unit_cost, base_cost, 0)) as total_spent,
      ROUND(SUM(COALESCE(unit_cost, base_cost, 0)) * (COUNT(*) - COUNT(DISTINCT COALESCE(lead_id, user_id))) / COUNT(*), 2) as estimated_wasted_money
    FROM api_logs
    WHERE caller_role = 'TELECALLER' OR module_stage = 'TELECALLER'
    GROUP BY api_name
    ORDER BY estimated_wasted_money DESC
  `);
  console.log('\n--- ESTIMATED MONEY WASTED ON TELECALLER DUPLICATE CALLS ---');
  console.table(wastedSummary);

  await conn.end();
}
check().catch(console.error);
