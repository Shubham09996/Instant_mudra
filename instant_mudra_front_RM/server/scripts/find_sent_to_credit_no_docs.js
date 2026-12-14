const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function inspectDocDetails() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [cols] = await conn.query('DESCRIBE customer_documents');
  console.log('customer_documents columns:', cols.map(c => c.Field));

  const [sample] = await conn.query('SELECT * FROM customer_documents LIMIT 5');
  console.log('Sample customer_documents:', sample);

  // Check leads with assigned_to (RM) and status SENT_TO_CREDIT (or sent to credit stages)
  const [sentToCredit] = await conn.query(`
    SELECT 
      l.id as lead_id,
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
    WHERE l.status IN ('SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'CAM_SAVED', 'CREDIT_HOLD')
      AND l.assigned_to IS NOT NULL
    ORDER BY doc_count ASC, l.id DESC
  `);

  console.log(`\nTotal cases with RM assigned and sent to credit: ${sentToCredit.length}`);
  
  const zeroDocs = sentToCredit.filter(c => c.doc_count === 0);
  console.log(`Cases with ZERO documents: ${zeroDocs.length}`);
  console.table(zeroDocs);

  // Also check cases where only system-generated CRIF PDF exists or < 2 docs (no bank statement, no salary slip, no Aadhaar/PAN)
  console.log('\n--- ALL SENT TO CREDIT CASES WITH FEW OR NO REAL DOCS ---');
  const fewDocs = sentToCredit.filter(c => c.doc_count <= 2);
  console.table(fewDocs);

  await conn.end();
}

inspectDocDetails().catch(console.error);
