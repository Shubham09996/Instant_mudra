const mysql = require('mysql2/promise');
require('dotenv').config({ path: 'server/.env' });

async function audit() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  console.log('--- 1. OVERALL API CALLS BY API NAME & PROVIDER ---');
  const [apiSummary] = await conn.query(`
    SELECT 
      api_name, 
      service_provider, 
      api_category,
      COUNT(*) as total_calls,
      COUNT(DISTINCT COALESCE(lead_id, user_id)) as unique_targets,
      COUNT(*) - COUNT(DISTINCT COALESCE(lead_id, user_id)) as duplicate_calls,
      SUM(COALESCE(unit_cost, base_cost, 0)) as total_cost
    FROM api_logs
    GROUP BY api_name, service_provider, api_category
    ORDER BY total_calls DESC
  `);
  console.table(apiSummary);

  console.log('\n--- 2. CALLS INITIATED BY CALLER ROLE ---');
  const [byRole] = await conn.query(`
    SELECT 
      COALESCE(caller_role, 'UNKNOWN') as caller_role,
      api_name,
      COUNT(*) as total_calls,
      COUNT(DISTINCT COALESCE(lead_id, user_id)) as unique_targets
    FROM api_logs
    GROUP BY caller_role, api_name
    ORDER BY total_calls DESC
  `);
  console.table(byRole);

  console.log('\n--- 3. SPECIFIC CRIF / BUREAU / CREDIT AUDIT ---');
  const [bureauLogs] = await conn.query(`
    SELECT 
      id,
      api_name,
      service_provider,
      caller_name,
      caller_role,
      user_id,
      lead_id,
      endpoint_url,
      unit_cost,
      status,
      created_at
    FROM api_logs
    WHERE api_name LIKE '%crif%' 
       OR api_name LIKE '%cibil%' 
       OR api_name LIKE '%experian%' 
       OR api_name LIKE '%bureau%'
       OR endpoint_url LIKE '%crif%'
       OR endpoint_url LIKE '%bureau%'
       OR service_provider LIKE '%crif%'
    ORDER BY id DESC
    LIMIT 50
  `);
  console.log('Bureau/CRIF logs count in api_logs:', bureauLogs.length);
  if (bureauLogs.length > 0) {
    console.table(bureauLogs);
  }

  console.log('\n--- 4. DUPLICATES PER LEAD IN API_LOGS (TOP DUPLICATED) ---');
  const [topDupes] = await conn.query(`
    SELECT 
      api_name,
      COALESCE(lead_id, user_id) as target_id,
      COUNT(*) as call_count,
      SUM(COALESCE(unit_cost, base_cost, 0)) as wasted_cost,
      MIN(created_at) as first_call,
      MAX(created_at) as last_call
    FROM api_logs
    GROUP BY api_name, COALESCE(lead_id, user_id)
    HAVING call_count > 1
    ORDER BY call_count DESC
    LIMIT 30
  `);
  console.table(topDupes);

  console.log('\n--- 5. CHECK CREDIT_REPORT_DETAILS TABLE ---');
  const [crDetails] = await conn.query(`
    SELECT 
      user_id, 
      lead_id, 
      COUNT(*) as count,
      cibil_score,
      crif_score,
      experian_score,
      created_at,
      updated_at
    FROM credit_report_details
    GROUP BY user_id, lead_id
    HAVING count > 1
    LIMIT 20
  `);
  console.log('Duplicate records in credit_report_details:', crDetails.length);
  if (crDetails.length > 0) {
    console.table(crDetails);
  }

  // Also count total in credit_report_details
  const [totalCR] = await conn.query('SELECT COUNT(*) as total, COUNT(DISTINCT user_id) as unique_users, COUNT(DISTINCT lead_id) as unique_leads FROM credit_report_details');
  console.log('credit_report_details total stats:', totalCR[0]);

  await conn.end();
}

audit().catch(console.error);
