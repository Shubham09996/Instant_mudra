import pool from '../src/config/db.js';

async function main() {
  const [cases] = await pool.query(`
    SELECT 
      l.id as lead_pk,
      l.user_id,
      l.lead_id,
      u.application_number,
      u.mobile_number,
      p.full_name,
      l.status as lead_status,
      l.credit_manager_id as lead_cm_id,
      l.credit_assigned_to as lead_credit_assigned_to,
      l.reviewed_by as lead_reviewed_by,
      u.credit_manager_id as user_cm_id,
      cw.credit_manager_id as cw_cm_id,
      cw.reviewed_by as cw_reviewed_by,
      cw.workflow_status as cw_workflow_status,
      cw.case_status as cw_case_status
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN user_profiles p ON l.user_id = p.user_id
    LEFT JOIN credit_manager_lead_workflows cw ON l.user_id = cw.user_id
    WHERE l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED')
    ORDER BY l.id DESC
  `);

  console.log(`=== 17 ACTIVE CREDIT LEADS DETAILED MAPPING ===`);
  console.table(cases);

  process.exit(0);
}

main();
