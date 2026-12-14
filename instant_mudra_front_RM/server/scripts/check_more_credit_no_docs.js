const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function checkMoreCases() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  // Let's check telecaller_panel_logs for action 'SENT_TO_CREDIT' or similar
  const [logActions] = await conn.query(`
    SELECT action, count(*) FROM telecaller_panel_logs GROUP BY action LIMIT 20
  `);
  console.log('Panel log actions:', logActions);

  // Check all leads where status contains CREDIT or credit_assigned_to is not null
  const [allCreditCases] = await conn.query(`
    SELECT 
      l.id,
      l.lead_number,
      l.name,
      l.mobile,
      l.status,
      l.assigned_to,
      pu.name as rm_name,
      b.name as branch_name,
      tl.name as tl_name,
      (SELECT COUNT(*) FROM customer_documents cd WHERE cd.lead_id = l.id OR (cd.user_id = l.user_id AND l.user_id IS NOT NULL)) as doc_count,
      (SELECT GROUP_CONCAT(DISTINCT cd.doc_type) FROM customer_documents cd WHERE cd.lead_id = l.id OR (cd.user_id = l.user_id AND l.user_id IS NOT NULL)) as doc_types
    FROM leads l
    LEFT JOIN panel_users pu ON l.assigned_to = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE (l.status LIKE '%CREDIT%' OR l.credit_assigned_to IS NOT NULL OR l.credit_status IS NOT NULL)
      AND l.assigned_to IS NOT NULL
    HAVING doc_count <= 3
    ORDER BY doc_count ASC, l.id DESC
  `);

  console.log(`\nCases in Credit with <= 3 docs: ${allCreditCases.length}`);
  console.table(allCreditCases);

  await conn.end();
}

checkMoreCases().catch(console.error);
