const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function findEmptyDocLeads() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  // Check all leads where status = 'SENT_TO_CREDIT' or status was ever SENT_TO_CREDIT
  const [allSent] = await conn.query(`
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
      DATE_FORMAT(CONVERT_TZ(l.updated_at, '+00:00', '+05:30'), '%d-%b-%Y %h:%i %p') as updated_at_ist
    FROM leads l
    LEFT JOIN panel_users pu ON l.assigned_to = pu.id
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    WHERE l.status IN ('SENT_TO_CREDIT', 'CREDIT_HOLD', 'SENT_TO_SANCTION', 'CAM_SAVED')
    ORDER BY l.id DESC
  `);

  console.log(`Checking ${allSent.length} total active credit cases...`);

  const emptyCases = [];

  for (const l of allSent) {
    // Check customer_documents
    const [cdRows] = await conn.query(`
      SELECT doc_type, file_name, file_path, uploaded_by 
      FROM customer_documents 
      WHERE lead_id = ? OR lead_id = ? OR (user_id = (SELECT user_id FROM leads WHERE id = ?) AND user_id IS NOT NULL)
    `, [l.id, String(l.id), l.id]);

    const realDocs = cdRows.filter(d => {
      const t = (d.doc_type || '').toLowerCase();
      return !t.includes('crif') && !t.includes('cibil') && !t.includes('bureau') && !t.includes('cam');
    });

    // Also check users table for uploaded document paths (e.g. pan_card, aadhaar, salary slips, etc.)
    const [userRows] = await conn.query(`
      SELECT selfie_url, pan_data, aadhaar_data FROM users WHERE id = (SELECT user_id FROM leads WHERE id = ?)
    `, [l.id]);

    if (realDocs.length === 0) {
      emptyCases.push({
        lead_id: l.id,
        lead_number: l.lead_number,
        customer: l.name,
        mobile: l.mobile,
        rm_name: l.rm_name || (l.assigned_to ? `RM #${l.assigned_to}` : 'Unassigned'),
        branch: l.branch_name || 'N/A',
        tl: l.tl_name || 'N/A',
        status: l.status,
        updated_at: l.updated_at_ist,
        total_system_docs: cdRows.length,
        system_doc_types: cdRows.map(d => d.doc_type).join(', ') || 'NONE'
      });
    }
  }

  console.log(`\nFound ${emptyCases.length} GENUINE cases where RM allotted and sent to credit with 0 customer docs:`);
  console.table(emptyCases);

  // Check details for each of these empty cases
  for (const c of emptyCases) {
    console.log(`\n--- Details for Lead #${c.lead_id} (${c.customer}) ---`);
    const [history] = await conn.query(`
      SELECT user_name, action, old_status, new_status, remarks, created_at 
      FROM telecaller_panel_logs 
      WHERE lead_id = ? 
      ORDER BY id ASC
    `, [c.lead_id]);
    console.table(history);
  }

  await conn.end();
}

findEmptyDocLeads().catch(console.error);
