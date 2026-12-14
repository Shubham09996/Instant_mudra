const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function investigate() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  console.log('=== 1. RECENT CRIF & BUREAU CALLS (LAST 50) ===');
  const [recentBureau] = await conn.query(`
    SELECT 
      id,
      created_at,
      api_name,
      caller_name,
      caller_role,
      module_stage,
      lead_id,
      user_id,
      status,
      unit_cost
    FROM api_logs
    WHERE api_name LIKE '%CRIF%' 
       OR api_name LIKE '%Experian%' 
       OR api_name LIKE '%CIBIL%' 
       OR api_category = 'BUREAU_PULL'
    ORDER BY id DESC
    LIMIT 50
  `);
  console.table(recentBureau);

  console.log('\n=== 2. WHO CALLED CRIF & HOW MANY TIMES (GROUPED BY CALLER) ===');
  const [callerSummary] = await conn.query(`
    SELECT 
      COALESCE(caller_name, 'Unknown') as caller_name,
      COALESCE(caller_role, 'Unknown') as caller_role,
      api_name,
      COUNT(*) as total_calls,
      COUNT(DISTINCT COALESCE(lead_id, user_id)) as unique_leads,
      COUNT(*) - COUNT(DISTINCT COALESCE(lead_id, user_id)) as repeat_calls,
      MAX(created_at) as last_call_time
    FROM api_logs
    WHERE api_name LIKE '%CRIF%' 
       OR api_name LIKE '%Experian%' 
       OR api_name LIKE '%CIBIL%' 
       OR api_category = 'BUREAU_PULL'
    GROUP BY caller_name, caller_role, api_name
    ORDER BY total_calls DESC
  `);
  console.table(callerSummary);

  console.log('\n=== 3. LEADS WITH MULTIPLE CRIF / BUREAU PULLS ===');
  const [multiPullLeads] = await conn.query(`
    SELECT 
      COALESCE(lead_id, user_id) as target_lead_user,
      api_name,
      COUNT(*) as pull_count,
      GROUP_CONCAT(DISTINCT caller_name SEPARATOR ', ') as callers,
      MIN(created_at) as first_pulled,
      MAX(created_at) as last_pulled
    FROM api_logs
    WHERE api_name LIKE '%CRIF%' 
       OR api_name LIKE '%Experian%' 
       OR api_name LIKE '%CIBIL%' 
       OR api_category = 'BUREAU_PULL'
    GROUP BY target_lead_user, api_name
    HAVING pull_count > 1
    ORDER BY pull_count DESC
    LIMIT 30
  `);
  console.table(multiPullLeads);

  console.log('\n=== 4. TODAY & YESTERDAY DETAILED CRIF ACTIVITY ===');
  const [todayActivity] = await conn.query(`
    SELECT 
      id,
      created_at,
      api_name,
      caller_name,
      caller_role,
      lead_id,
      user_id,
      status,
      endpoint_url
    FROM api_logs
    WHERE (api_name LIKE '%CRIF%' OR api_name LIKE '%Experian%' OR api_name LIKE '%CIBIL%')
      AND created_at >= NOW() - INTERVAL 48 HOUR
    ORDER BY id DESC
    LIMIT 50
  `);
  console.table(todayActivity);

  console.log('\n=== 5. ALL OTHER APIS PULLED REPEATEDLY BY TELECALLERS ===');
  const [otherApis] = await conn.query(`
    SELECT 
      caller_name,
      api_name,
      COUNT(*) as total_calls,
      COUNT(DISTINCT COALESCE(lead_id, user_id)) as unique_leads,
      COUNT(*) - COUNT(DISTINCT COALESCE(lead_id, user_id)) as duplicate_calls,
      ROUND(SUM(COALESCE(unit_cost, base_cost, 0)), 2) as total_spent
    FROM api_logs
    WHERE (caller_role = 'TELECALLER' OR module_stage = 'TELECALLER')
      AND caller_name NOT IN ('Telecaller Risk Bureau Pull', 'Customer Self-KYC')
    GROUP BY caller_name, api_name
    HAVING duplicate_calls >= 3
    ORDER BY duplicate_calls DESC
    LIMIT 25
  `);
  console.table(otherApis);

  console.log('\n=== 6. TODAY REPEAT PULLS BY TELECALLERS (30 NOV 2026) ===');
  const [todayRepeat] = await conn.query(`
    SELECT 
      caller_name,
      api_name,
      COALESCE(lead_id, user_id) as target_lead,
      COUNT(*) as times_called_today,
      GROUP_CONCAT(DATE_FORMAT(created_at, '%H:%i:%s') SEPARATOR ', ') as pull_times
    FROM api_logs
    WHERE DATE(created_at) = CURRENT_DATE()
      AND (caller_role = 'TELECALLER' OR module_stage = 'TELECALLER')
    GROUP BY caller_name, api_name, target_lead
    HAVING times_called_today > 1
    ORDER BY times_called_today DESC
  `);
  console.table(todayRepeat);

  console.log('\n=== 7. DETAILED LOGS FOR LEAD 1048 AND 1077 (TODAY) ===');
  const [leadDetail] = await conn.query(`
    SELECT id, created_at, caller_name, lead_id, user_id, status, error_message, LEFT(response_payload, 200) as resp_snippet
    FROM api_logs 
    WHERE lead_id IN ('1048', '1077') AND api_name LIKE '%CRIF%' 
    ORDER BY id DESC
  `);
  console.table(leadDetail);

  console.log('\n=== 8. CHECK CREDIT_REPORT_DETAILS FOR LEAD 1048 AND 1077 ===');
  const [crDetails] = await conn.query(`
    SELECT id, user_id, lead_id, crif_score, crif_pdf_url, updated_at
    FROM credit_report_details
    WHERE lead_id IN ('1048', '1077') OR user_id IN ('1048', '1077')
  `);
  console.table(crDetails);

  console.log('\n=== 9. CHECK LEADS TABLE FOR 1048 AND 1077 ===');
  const [leadsCheck] = await conn.query(`
    SELECT id, user_id, name, mobile, pan_number, crif_score, crif_pdf_url, status
    FROM leads
    WHERE id IN (1048, 1077)
  `);
  console.table(leadsCheck);

  await conn.end();
}

investigate().catch(console.error);
