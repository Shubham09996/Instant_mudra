import pool from '../src/config/db.js';

async function main() {
  const [ritikAssignedLeads] = await pool.query(`
    SELECT 
      l.id as lead_pk,
      l.user_id,
      l.lead_id,
      u.application_number,
      u.mobile_number,
      p.full_name,
      l.status,
      l.credit_manager_id,
      l.credit_assigned_to,
      l.reviewed_by,
      u.credit_manager_id as user_cm_id,
      cw.credit_manager_id as cw_cm_id
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN user_profiles p ON l.user_id = p.user_id
    LEFT JOIN credit_manager_lead_workflows cw ON l.user_id = cw.user_id
    WHERE l.credit_assigned_to = 4 OR u.credit_manager_id = 4 OR l.credit_manager_id = 4
  `);

  console.log(`=== ALL LEADS WITH RITIK (ID: 4) (Total: ${ritikAssignedLeads.length}) ===`);
  console.table(ritikAssignedLeads);

  process.exit(0);
}

main();
