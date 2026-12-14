import pool from '../src/config/db.js';

async function updateDbAndVerify() {
  console.log('--- 1. Updating FCU user Kalam ---');
  await pool.query("UPDATE fcu_users SET name = 'Kalam', role = 'FCU Officer' WHERE id = 4 AND (name = '' OR name IS NULL)");

  console.log('--- 2. Updating orphaned FCU cases to Kalam (id 4) ---');
  const [fcuUpdateResult] = await pool.query(`
    UPDATE fcu_case_workflows 
    SET reviewed_by = 4 
    WHERE reviewed_by IS NULL OR reviewed_by NOT IN (SELECT id FROM fcu_users)
  `);
  console.log('FCU cases updated to officer 4:', fcuUpdateResult.affectedRows);

  console.log('--- 3. Checking FCU workflows after update ---');
  const [fcuStats] = await pool.query(`
    SELECT 
      fu.id as officer_id,
      fu.name as officer_name,
      fu.email as officer_email,
      COUNT(fc.id) as total_assigned,
      SUM(CASE WHEN fc.case_status = 'SENT_TO_CREDIT' OR fc.stage = 'FCU_APPROVED' THEN 1 ELSE 0 END) as sent_to_credit,
      SUM(CASE WHEN fc.case_status = 'FIELD_VERIFICATION' OR fc.stage = 'FIELD_ASSIGNED' THEN 1 ELSE 0 END) as field_cases,
      SUM(CASE WHEN fc.case_status IN ('REJECTED', 'FORWARDED_REJECT') OR fc.stage = 'REJECTED' THEN 1 ELSE 0 END) as rejected,
      SUM(CASE WHEN fc.case_status = 'HOLD' OR fc.stage = 'HOLD' THEN 1 ELSE 0 END) as hold
    FROM fcu_users fu
    LEFT JOIN fcu_case_workflows fc ON fc.reviewed_by = fu.id
    GROUP BY fu.id, fu.name, fu.email
  `);
  console.log('FCU Officer Stats:', fcuStats);

  console.log('--- 4. Distributing telecaller 9 leads equally between Seema (5) and Ashika (10) ---');
  const [tc9Leads] = await pool.query('SELECT id FROM users WHERE telecaller_id = 9 ORDER BY id ASC');
  console.log(`Found ${tc9Leads.length} leads assigned to deleted telecaller 9`);
  for (let i = 0; i < tc9Leads.length; i++) {
    const targetTc = (i % 2 === 0) ? 5 : 10;
    await pool.query('UPDATE users SET telecaller_id = ? WHERE id = ?', [targetTc, tc9Leads[i].id]);
  }

  console.log('--- 5. Verifying Telecaller leads distribution ---');
  const [tcDist] = await pool.query(`
    SELECT tc.id, tc.name, tc.email, COUNT(u.id) as assigned_leads
    FROM telecallers tc
    LEFT JOIN users u ON u.telecaller_id = tc.id
    GROUP BY tc.id, tc.name, tc.email
  `);
  console.log('Telecaller distribution:', tcDist);

  process.exit(0);
}

updateDbAndVerify().catch(e => {
  console.error(e);
  process.exit(1);
});
