const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function dumpMarkdown() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const targetLeads = [1010, 874, 123, 594, 131, 520];
  const out = [];

  for (const leadId of targetLeads) {
    const [leadInfo] = await conn.query('SELECT id, name, mobile, pan_number, crif_score FROM leads WHERE id = ? LIMIT 1', [leadId]);
    const lead = leadInfo[0] || {};
    
    const [logs] = await conn.query(`
      SELECT 
        id,
        DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%d-%b-%Y %h:%i:%s %p') as date_time_ist,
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

    out.push({
      leadId,
      customer: lead.name,
      mobile: lead.mobile,
      pan: lead.pan_number,
      totalPulls: logs.length,
      logs
    });
  }

  fs.writeFileSync(path.join(__dirname, 'lead_audit_dump.json'), JSON.stringify(out, null, 2));
  console.log('Dumped json successfully');
  await conn.end();
}

dumpMarkdown().catch(console.error);
