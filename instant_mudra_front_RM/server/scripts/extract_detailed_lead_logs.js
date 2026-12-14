const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function getDetailedLogs() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const targetLeads = [1010, 874, 123, 594, 131, 520];

  for (const leadId of targetLeads) {
    console.log(`\n================================================================================`);
    console.log(`DETAILED AUDIT LOGS FOR LEAD #${leadId}`);
    console.log(`================================================================================`);

    // Fetch lead details
    const [leadInfo] = await conn.query(`
      SELECT id, name, mobile, pan_number, crif_score, created_at 
      FROM leads 
      WHERE id = ? LIMIT 1
    `, [leadId]);
    if (leadInfo.length > 0) {
      console.log(`Customer: ${leadInfo[0].name} | Mobile: ${leadInfo[0].mobile} | PAN: ${leadInfo[0].pan_number || 'N/A'}`);
    }

    const [logs] = await conn.query(`
      SELECT 
        id,
        DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%d-%m-%Y %r') as date_time_ist,
        caller_name,
        caller_role,
        api_name,
        status,
        unit_cost
      FROM api_logs
      WHERE (lead_id = ? OR user_id = ? OR lead_id = ? OR user_id = ?)
        AND (api_name LIKE '%CRIF%' OR api_name LIKE '%Experian%' OR api_name LIKE '%CIBIL%')
      ORDER BY id ASC
    `, [leadId, leadId, `FL-LEAD-${leadId}`, `FL-LEAD-${leadId}`]);

    console.table(logs);
    console.log(`Total Bureau Pulls for Lead #${leadId}: ${logs.length}`);
  }

  await conn.end();
}

getDetailedLogs().catch(console.error);
