const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function checkPanelLogs() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [cols] = await conn.query('DESCRIBE telecaller_panel_logs');
  console.log('Columns of telecaller_panel_logs:', cols.map(c => c.Field));

  const [logs] = await conn.query(`
    SELECT 
      tpl.id,
      tpl.lead_id,
      tpl.panel_user_id,
      tpl.user_name as telecaller_name,
      b.name as branch_name,
      tl.name as tl_name,
      tpl.action,
      tpl.old_status,
      tpl.new_status,
      tpl.remarks,
      tpl.created_at
    FROM telecaller_panel_logs tpl
    LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE tpl.new_status = 'SENT_TO_CREDIT' OR tpl.remarks LIKE '%SENT_TO_CREDIT%'
    ORDER BY tpl.id DESC
    LIMIT 30
  `);

  console.log('Sample logs for SENT_TO_CREDIT:');
  console.table(logs);

  // Check specifically for leads 665, 589, 539, 736
  const [specificLogs] = await conn.query(`
    SELECT 
      tpl.id,
      tpl.lead_id,
      tpl.panel_user_id,
      tpl.user_name as telecaller_name,
      b.name as branch_name,
      tl.name as tl_name,
      tpl.action,
      tpl.old_status,
      tpl.new_status,
      tpl.remarks,
      tpl.created_at
    FROM telecaller_panel_logs tpl
    LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE tpl.lead_id IN (665, 589, 539, 736, 681, 427, 405)
    ORDER BY tpl.id DESC
  `);
  console.log('\nLogs for target zero/low doc leads:');
  console.table(specificLogs);

  await conn.end();
}

checkPanelLogs().catch(console.error);
