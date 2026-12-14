const mysql = require('mysql2/promise');
require('dotenv').config({ path: 'server/.env' });

async function checkCallers() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [crifCallers] = await conn.query(`
    SELECT 
      api_name,
      COALESCE(caller_role, 'UNKNOWN') as caller_role,
      COALESCE(caller_name, 'UNKNOWN') as caller_name,
      endpoint_url,
      http_method,
      COUNT(*) as call_count,
      COUNT(DISTINCT COALESCE(lead_id, user_id)) as unique_targets
    FROM api_logs
    WHERE api_name IN ('Official CRIF CIBIL PDF + JSON', 'CRIF High Mark Credit Report V4', 'Reverse Geocoding', 'IP Lookup Advance', 'Domain Age Checker', 'Statement Analyzer AI (Advance)')
    GROUP BY api_name, caller_role, caller_name, endpoint_url, http_method
    ORDER BY api_name, call_count DESC
  `);
  console.table(crifCallers);

  // Let's also check lead 131 specifically for CRIF calls
  console.log('\n--- DETAILED LOGS FOR LEAD 131 (CRIF) ---');
  const [lead131Logs] = await conn.query(`
    SELECT id, api_name, caller_name, caller_role, endpoint_url, unit_cost, status, created_at
    FROM api_logs
    WHERE (lead_id = 131 OR user_id = 131)
      AND api_name LIKE '%CRIF%'
    ORDER BY id ASC
  `);
  console.table(lead131Logs);

  await conn.end();
}

checkCallers().catch(console.error);
