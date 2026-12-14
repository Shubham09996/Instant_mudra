import pool from '../src/config/db.js';

async function test() {
  const query = `
    SELECT 
      pu.id, 
      pu.name, 
      pu.email, 
      pu.role, 
      pu.branch_id, 
      b.name as branch_name,
      (SELECT COUNT(*) FROM panel_users WHERE team_leader_id = pu.id AND status = 'ACTIVE') as team_member_count
    FROM panel_users pu
    LEFT JOIN branches b ON b.id = pu.branch_id
    WHERE (
      pu.role IN ('TEAM_LEADER', 'TL', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER')
      OR pu.role LIKE '%LEADER%' 
      OR pu.role LIKE '%_TL'
      OR pu.role IN ('COLLECTION_MANAGEMENT', 'COLLECTION_MANAGER')
    ) AND (pu.status = 'ACTIVE' OR pu.status = '1')
    ORDER BY pu.name ASC
  `;
  const [tls] = await pool.query(query);
  console.log('Total TLs found:', tls.length);
  tls.forEach(t => console.log(`[${t.role}] ${t.name} (Branch: ${t.branch_name || 'HO'}, Members: ${t.team_member_count})`));
  process.exit(0);
}

test().catch(console.error);
