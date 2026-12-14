import pool from '../src/config/db.js';

async function main() {
  console.log('=== STARTING DATABASE SYNC FOR CREDIT MANAGER ASSIGNMENTS ===');

  // 1. Update all leads assigned to Sanjana (id: 2) to have credit_assigned_to = 2, credit_manager_id = 2, reviewed_by = 'Sanjana Jha'
  const [res1] = await pool.query(`
    UPDATE leads 
    SET credit_manager_id = 2,
        credit_assigned_to = 2,
        reviewed_by = 'Sanjana Jha',
        updated_at = NOW()
    WHERE (credit_manager_id = 2 OR credit_assigned_to = 4 OR reviewed_by = 'Credit Manager #2')
      AND status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED', 'ENACH_ACTIVE')
  `);
  console.log(`Updated ${res1.affectedRows} leads to Sanjana Jha (credit_assigned_to = 2, credit_manager_id = 2, reviewed_by = 'Sanjana Jha')`);

  // 2. Synchronize users table credit_manager_id for all users who have active leads assigned to Sanjana
  const [res2] = await pool.query(`
    UPDATE users u
    JOIN leads l ON u.id = l.user_id
    SET u.credit_manager_id = 2,
        u.updated_at = NOW()
    WHERE l.credit_manager_id = 2
      AND l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED', 'ENACH_ACTIVE')
  `);
  console.log(`Updated ${res2.affectedRows} users to credit_manager_id = 2`);

  // 3. Synchronize credit_manager_lead_workflows table for all users assigned to Sanjana
  const [res3] = await pool.query(`
    UPDATE credit_manager_lead_workflows cw
    JOIN leads l ON cw.user_id = l.user_id
    SET cw.credit_manager_id = 2,
        cw.reviewed_by = 'Sanjana Jha',
        cw.updated_at = NOW()
    WHERE l.credit_manager_id = 2
  `);
  console.log(`Updated ${res3.affectedRows} credit_manager_lead_workflows to credit_manager_id = 2`);

  // 4. Also check if any remaining active leads have credit_assigned_to = 4
  const [remainingRitik] = await pool.query(`
    SELECT l.id, l.user_id, l.lead_id, l.status, l.credit_manager_id, l.credit_assigned_to, l.reviewed_by, u.credit_manager_id as user_cm_id
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    WHERE l.credit_assigned_to = 4 OR u.credit_manager_id = 4 OR l.credit_manager_id = 4
  `);
  console.log('=== REMAINING LEADS WITH RITIK (ID: 4) ===');
  console.table(remainingRitik);

  // 5. Check all 17 active credit leads state
  const [activeLeads] = await pool.query(`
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
    WHERE l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED')
    ORDER BY l.id DESC
  `);
  console.log('=== ACTIVE 17 CREDIT LEADS AFTER FIX ===');
  console.table(activeLeads);

  process.exit(0);
}

main();
