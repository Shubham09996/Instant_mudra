const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function checkAllSentToCreditInHistory() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [rows] = await conn.query(`
    SELECT DISTINCT 
      tpl.lead_id,
      l.lead_number,
      l.name as customer,
      l.mobile,
      l.status as current_status,
      tpl.user_name as sent_by_rm,
      b.name as branch_name,
      tl.name as tl_name,
      DATE_FORMAT(CONVERT_TZ(tpl.created_at, '+00:00', '+05:30'), '%d-%b-%Y %h:%i %p') as sent_at_ist
    FROM telecaller_panel_logs tpl
    JOIN leads l ON tpl.lead_id = l.id
    LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE tpl.new_status = 'SENT_TO_CREDIT'
    ORDER BY tpl.id DESC
  `);

  console.log(`Auditing all ${rows.length} historical SENT_TO_CREDIT actions from logs...`);

  const zeroOrLow = [];

  for (const r of rows) {
    const [docs] = await conn.query(`
      SELECT doc_type, file_name 
      FROM customer_documents 
      WHERE lead_id = ? OR lead_id = ? OR (user_id = (SELECT user_id FROM leads WHERE id = ?) AND user_id IS NOT NULL)
    `, [r.lead_id, String(r.lead_id), r.lead_id]);

    const realDocs = docs.filter(d => {
      const t = (d.doc_type || '').toLowerCase();
      return !t.includes('crif') && !t.includes('cibil') && !t.includes('bureau') && !t.includes('cam');
    });

    if (realDocs.length === 0) {
      zeroOrLow.push({
        ...r,
        customer_docs_count: 0,
        system_docs: docs.map(d => d.doc_type).join(', ') || 'NONE'
      });
    }
  }

  console.log(`\nFound ${zeroOrLow.length} cases in history sent to credit with 0 customer docs:`);
  console.table(zeroOrLow);

  await conn.end();
}

checkAllSentToCreditInHistory().catch(console.error);
