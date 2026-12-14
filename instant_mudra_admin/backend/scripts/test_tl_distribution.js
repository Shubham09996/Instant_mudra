import { pool } from '../src/config/db.js';
import leadDistributionEngine from '../src/services/leadDistributionEngine.js';

async function testDistribution() {
  console.log('=== Testing Team Leader Auto-Distribution Engine ===');

  // 1. Fetch current TL status & active counts
  const [tlsBefore] = await pool.query(`
    SELECT 
      pu.id as tl_id, 
      pu.name as tl_name, 
      pu.branch_id, 
      b.name as branch_name,
      COALESCE(act.active_count, 0) as active_leads,
      COALESCE(today_q.today_count, 0) as today_leads
    FROM panel_users pu
    LEFT JOIN branches b ON b.id = pu.branch_id
    LEFT JOIN (
      SELECT team_leader_id, COUNT(*) as active_count
      FROM leads
      WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
      GROUP BY team_leader_id
    ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
    LEFT JOIN (
      SELECT team_leader_id, COUNT(*) as today_count
      FROM leads
      WHERE DATE(created_at) = CURDATE()
      GROUP BY team_leader_id
    ) today_q ON (today_q.team_leader_id = pu.id OR today_q.team_leader_id = CAST(pu.id AS CHAR))
    WHERE pu.role IN ('TEAM_LEADER', 'TL') AND pu.status = 'ACTIVE'
    ORDER BY pu.branch_id ASC, active_leads ASC;
  `);

  console.log('\n--- Current TL Load Status Before ---');
  console.table(tlsBefore);

  // 2. Insert a simulated fresh test lead (no telecaller, no branch, no TL)
  const [insertRes] = await pool.query(`
    INSERT INTO leads (
      lead_number, user_id, name, mobile, email, status, current_stage,
      requested_amount, loan_purpose, created_at, updated_at
    ) VALUES (
      CONCAT('TEST-LEAD-', FLOOR(1000 + RAND() * 9000)), 9999, 'Test Applicant', '9111222333', 'test@example.com',
      'NEW_LEAD', 'TELECALLER', 10000.00, 'Personal', NOW(), NOW()
    )
  `);

  const testLeadId = insertRes.insertId;
  console.log(`\nCreated fresh test lead #${testLeadId}`);

  // 3. Run distributeSingleLead on this test lead
  const result = await leadDistributionEngine.distributeSingleLead(testLeadId, 'Test Auto-Distributor');
  console.log('\nDistribution Result:', result);

  // 4. Verify test lead in DB
  const [checkRows] = await pool.query(`
    SELECT id, lead_number, branch_id, branch_manager_id, team_leader_id, assigned_to, status, current_stage
    FROM leads WHERE id = ?
  `, [testLeadId]);

  console.log('\nVerification of Lead Record:');
  console.log(checkRows[0]);

  if (checkRows[0].assigned_to === null) {
    console.log('✅ PASS: assigned_to is strictly NULL (Direct telecaller distribution prevented!)');
  } else {
    console.error('❌ FAIL: assigned_to was set to:', checkRows[0].assigned_to);
  }

  if (checkRows[0].team_leader_id) {
    console.log(`✅ PASS: lead assigned to Team Leader #${checkRows[0].team_leader_id}`);
  } else {
    console.error('❌ FAIL: team_leader_id is null');
  }

  // Clean up test lead
  await pool.query('DELETE FROM leads WHERE id = ?', [testLeadId]);
  await pool.query('DELETE FROM panel_logs WHERE lead_id = ?', [testLeadId]);
  console.log(`Cleaned up test lead #${testLeadId}`);
}

testDistribution().then(() => process.exit(0)).catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
