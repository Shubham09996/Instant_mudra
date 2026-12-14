import pool from '../src/config/db.js';

async function main() {
  const [cms] = await pool.query('SELECT * FROM credit_managers');
  console.log('=== CREDIT MANAGERS ===');
  console.table(cms);

  const [activeLeads] = await pool.query(`
    SELECT l.id, l.user_id, l.lead_id, l.status, l.credit_manager_id, l.reviewed_by, l.updated_at,
           u.mobile_number, p.full_name
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN user_profiles p ON l.user_id = p.user_id
    WHERE l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED')
  `);
  console.log(`=== ACTIVE CREDIT LEADS (${activeLeads.length}) ===`);
  console.table(activeLeads);

  process.exit(0);
}

main();
