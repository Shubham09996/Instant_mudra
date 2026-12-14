import { pool } from '../src/config/db.js';
import { leadDistributionEngine } from '../src/services/leadDistributionEngine.js';
import { staffModel } from '../src/models/staffModel.js';

async function runTests() {
  console.log('================================================================');
  console.log('🧪 VERIFICATION: OFFLINE AGENT PROTECTION & BRANCH-WISE TL CREDIT');
  console.log('================================================================\n');

  try {
    // TEST 1: Check how many staff are currently online (active in last 15 min)
    const [onlineStaff] = await pool.query(`
      SELECT id, name, role, branch_id, last_seen_at, last_login_at
      FROM panel_users
      WHERE (status = 'ACTIVE' OR status = '1')
        AND (
          last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
          OR (last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND last_seen_at IS NULL)
        )
    `);
    console.log(`[Test 1] Currently Online Staff in DB: ${onlineStaff.length}`);
    if (onlineStaff.length > 0) {
      console.table(onlineStaff);
    } else {
      console.log('ℹ️ All staff/telecallers/TLs are currently OFFLINE.');
    }

    // TEST 2: Reclaim stale offline leads
    console.log('\n[Test 2] Testing reclaimStaleOfflineLeads...');
    const reclaimResult = await leadDistributionEngine.reclaimStaleOfflineLeads(45);
    console.log('Reclaim result:', reclaimResult);

    // TEST 3: Create a fresh unassigned test lead in Branch 1 (HO)
    console.log('\n[Test 3] Testing auto-distribution when agents are OFFLINE...');
    const [branchRows] = await pool.query('SELECT id, name FROM branches WHERE status = "ACTIVE" LIMIT 1');
    const testBranchId = branchRows[0]?.id || 1;
    const testBranchName = branchRows[0]?.name || 'HO';

    const [insertLead] = await pool.query(`
      INSERT INTO leads (
        lead_number, user_id, name, mobile, email, status, current_stage,
        requested_amount, branch_id, created_at, updated_at
      ) VALUES (
        CONCAT('TEST-OFFLINE-', FLOOR(1000 + RAND() * 9000)), 99999, 'Offline Test Lead', '9999988888',
        'offline-test@test.com', 'NEW_LEAD', 'TELECALLER', 15000.00, ?, NOW(), NOW()
      )
    `, [testBranchId]);
    const testLeadId = insertLead.insertId;
    console.log(`Created test lead #${testLeadId} in Branch #${testBranchId} (${testBranchName})`);

    // Run single lead distribution
    const distResult = await leadDistributionEngine.distributeSingleLead(testLeadId, 'Automated Test Engine');
    console.log('distributeSingleLead Result:', distResult);

    // Verify lead was NOT assigned to any offline telecaller/RM
    const [leadCheck] = await pool.query(`
      SELECT id, lead_number, branch_id, team_leader_id, assigned_to, current_stage, status
      FROM leads WHERE id = ?
    `, [testLeadId]);
    const leadState = leadCheck[0];
    console.log('Lead state after distribution:', leadState);

    if (onlineStaff.length === 0) {
      if (leadState.assigned_to === null || leadState.assigned_to === '') {
        console.log('✅ PASS: assigned_to is strictly NULL! No offline agent received the lead.');
      } else {
        console.error('❌ FAIL: assigned_to was assigned to offline user ID:', leadState.assigned_to);
      }
    } else {
      console.log('ℹ️ Staff are online, assigned_to:', leadState.assigned_to);
    }

    // TEST 4: Branch Boundary Protection Test
    console.log('\n[Test 4] Testing Branch Boundary Protection...');
    // Verify that all assigned leads match their telecaller's branch_id
    const [crossBranchCheck] = await pool.query(`
      SELECT l.id as lead_id, l.branch_id as lead_branch, pu.id as agent_id, pu.branch_id as agent_branch, pu.name
      FROM leads l
      JOIN panel_users pu ON pu.id = l.assigned_to
      WHERE l.branch_id IS NOT NULL 
        AND pu.branch_id IS NOT NULL 
        AND l.branch_id != pu.branch_id
        AND l.created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)
      LIMIT 10
    `);
    if (crossBranchCheck.length === 0) {
      console.log('✅ PASS: Zero cross-branch lead assignments in recent records!');
    } else {
      console.warn('⚠️ Found potential cross-branch records:', crossBranchCheck);
    }

    // TEST 5: Team Leader Credit Attribution Test
    console.log('\n[Test 5] Testing Team Leader Credit Attribution...');
    // Create an artificial online telecaller under a known TL to verify credit assignment
    const [tlRows] = await pool.query(`
      SELECT id, name, branch_id FROM panel_users WHERE role IN ('TEAM_LEADER', 'TL') AND status = 'ACTIVE' LIMIT 1
    `);
    if (tlRows.length > 0) {
      const mockTL = tlRows[0];
      console.log(`Found active TL: #${mockTL.id} (${mockTL.name}) in Branch #${mockTL.branch_id}`);

      // Find an RM under this TL
      const [rmRows] = await pool.query(`
        SELECT id, name, team_leader_id, branch_id FROM panel_users 
        WHERE (team_leader_id = ? OR CAST(team_leader_id AS CHAR) = ?) AND status = 'ACTIVE' LIMIT 1
      `, [mockTL.id, String(mockTL.id)]);

      if (rmRows.length > 0) {
        const mockRM = rmRows[0];
        console.log(`Found RM under this TL: #${mockRM.id} (${mockRM.name})`);

        // Test reassignTelecallerQueueItem
        await staffModel.reassignTelecallerQueueItem(testLeadId, mockRM.id, {
          adminName: 'Attribution Test Admin',
          remarks: 'Testing TL Credit Attribution'
        });

        const [attributedLead] = await pool.query(
          'SELECT id, branch_id, team_leader_id, assigned_to FROM leads WHERE id = ?',
          [testLeadId]
        );
        console.log('Attributed Lead State:', attributedLead[0]);

        if (String(attributedLead[0].team_leader_id) === String(mockTL.id)) {
          console.log(`✅ PASS: TL Attribution verified! Lead credited to TL #${mockTL.id} ("jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye")`);
        } else {
          console.error(`❌ FAIL: Expected team_leader_id #${mockTL.id}, got ${attributedLead[0].team_leader_id}`);
        }
      }
    }

    // Clean up test lead
    await pool.query('DELETE FROM leads WHERE id = ?', [testLeadId]);
    await pool.query('DELETE FROM panel_logs WHERE lead_id = ?', [testLeadId]);
    await pool.query('DELETE FROM telecaller_panel_logs WHERE lead_id = ?', [testLeadId]);
    console.log(`\n🧹 Cleaned up test lead #${testLeadId}`);

    console.log('\n================================================================');
    console.log('🎉 ALL INTEGRATION & PROTECTION VERIFICATION CHECKS COMPLETED');
    console.log('================================================================');
    process.exit(0);
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  }
}

runTests();
