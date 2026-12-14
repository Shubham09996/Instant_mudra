import pool from '../src/config/db.js';

async function main() {
  try {
    const [cms] = await pool.query('SELECT * FROM credit_managers');
    console.log('=== CREDIT MANAGERS ===');
    console.log(JSON.stringify(cms, null, 2));

    const [activeLeads] = await pool.query(`
      SELECT l.id, l.user_id, l.lead_id, l.status, l.credit_manager_id, l.reviewed_by, l.updated_at,
             u.mobile_number, p.full_name
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN user_profiles p ON l.user_id = p.user_id
      WHERE l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED')
    `);
    console.log(`=== ACTIVE CREDIT LEADS (${activeLeads.length}) ===`);
    console.log(JSON.stringify(activeLeads, null, 2));

    const [otherLeads] = await pool.query(`
      SELECT l.id, l.user_id, l.lead_id, l.status, l.credit_manager_id, l.reviewed_by, l.updated_at,
             u.mobile_number, p.full_name
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN user_profiles p ON l.user_id = p.user_id
      WHERE (l.credit_manager_id IS NOT NULL OR l.reviewed_by LIKE '%Ritik%' OR l.reviewed_by LIKE '%Sanjana%')
        AND l.status NOT IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED')
    `);
    console.log(`=== OTHER LEADS WITH CM / REVIEWED_BY (${otherLeads.length}) ===`);
    console.log(JSON.stringify(otherLeads, null, 2));

  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}

main();
