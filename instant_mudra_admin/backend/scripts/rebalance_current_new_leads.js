import { pool } from '../src/config/db.js';

async function rebalanceNewLeads() {
  console.log('=== Rebalancing Existing NEW_LEADs to Team Leaders ===');

  // 1. Fetch active TLs per branch
  const [activeTLs] = await pool.query(`
    SELECT pu.id, pu.name, pu.branch_id, pu.branch_manager_id, b.name as branch_name
    FROM panel_users pu
    LEFT JOIN branches b ON b.id = pu.branch_id
    WHERE pu.role IN ('TEAM_LEADER', 'TL') AND pu.status = 'ACTIVE'
    ORDER BY pu.branch_id ASC, pu.id ASC;
  `);

  console.log(`Found ${activeTLs.length} active Team Leaders.`);

  // 2. Fetch all NEW_LEAD records
  const [newLeads] = await pool.query(`
    SELECT id, lead_number, name, mobile, branch_id, team_leader_id, assigned_to
    FROM leads
    WHERE status = 'NEW_LEAD'
    ORDER BY id ASC;
  `);

  console.log(`Found ${newLeads.length} NEW_LEADs to rebalance.`);

  // Group TLs by branch
  const branchTLMap = new Map();
  for (const tl of activeTLs) {
    const bId = Number(tl.branch_id);
    if (!branchTLMap.has(bId)) branchTLMap.set(bId, []);
    branchTLMap.get(bId).push({
      ...tl,
      leadCount: 0
    });
  }

  // 3. For each lead, assign to active TL with lowest leadCount in that branch, set assigned_to = NULL
  for (const lead of newLeads) {
    let bId = Number(lead.branch_id) || 1;
    let branchTLs = branchTLMap.get(bId);
    if (!branchTLs || branchTLs.length === 0) {
      branchTLs = Array.from(branchTLMap.values()).flat();
    }

    branchTLs.sort((a, b) => a.leadCount - b.leadCount || a.id - b.id);
    const chosenTL = branchTLs[0];

    await pool.query(`
      UPDATE leads
      SET branch_id = ?,
          branch_manager_id = ?,
          team_leader_id = ?,
          assigned_to = NULL,
          updated_at = NOW()
      WHERE id = ?
    `, [chosenTL.branch_id, chosenTL.branch_manager_id, String(chosenTL.id), lead.id]);

    chosenTL.leadCount += 1;
    console.log(`Lead #${lead.id} (${lead.lead_number}) -> Branch: ${chosenTL.branch_name} -> TL: ${chosenTL.name} (assigned_to: NULL)`);
  }

  // 4. Verify distribution
  const [summary] = await pool.query(`
    SELECT 
      pu.id as tl_id, 
      pu.name as tl_name, 
      b.name as branch_name,
      COUNT(l.id) as new_lead_count,
      SUM(CASE WHEN l.assigned_to IS NULL THEN 1 ELSE 0 END) as unassigned_to_tc
    FROM panel_users pu
    LEFT JOIN branches b ON b.id = pu.branch_id
    LEFT JOIN leads l ON (l.team_leader_id = pu.id OR l.team_leader_id = CAST(pu.id AS CHAR)) AND l.status = 'NEW_LEAD'
    WHERE pu.role IN ('TEAM_LEADER', 'TL') AND pu.status = 'ACTIVE'
    GROUP BY pu.id, pu.name, b.name
    ORDER BY pu.branch_id ASC, new_lead_count DESC;
  `);

  console.log('\n--- Final NEW_LEAD Distribution per Team Leader ---');
  console.table(summary);
}

rebalanceNewLeads().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});
