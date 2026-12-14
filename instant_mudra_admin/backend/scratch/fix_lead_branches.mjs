import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function fixLeadBranches() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [branches] = await conn.query('SELECT id, name, code, city, state FROM branches WHERE status = "ACTIVE"');
  console.log('Active Branches in DB:', branches);

  const [leads] = await conn.query(`
    SELECT l.id, l.name, u.city, u.state, l.branch_id
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
  `);

  console.log(`\nUpdating branch_id for ${leads.length} leads based on actual branch existence...`);

  let updatedCount = 0;
  for (const l of leads) {
    const city = (l.city || '').toLowerCase();
    const state = (l.state || '').toLowerCase();

    let newBranchId = null;
    let newManagerId = null;

    if (city.includes('mumbai') || city.includes('thane') || city.includes('navi mumbai')) {
      newBranchId = 2; // Mumbai Central Branch
      newManagerId = 25;
    } else if (city.includes('ranchi') || state.includes('jharkhand')) {
      newBranchId = 1; // Ranchi Central Branch
      newManagerId = 23;
    } else if (city.includes('kolkata') || state.includes('west bengal')) {
      newBranchId = 5; // Kolkata Central Branch
      newManagerId = 24;
    } else if (city.includes('hubli') || city.includes('dharwad')) {
      newBranchId = 6; // HUBLI Central Branch
      newManagerId = 206;
    } else {
      // No operational branch exists in this city/location!
      newBranchId = null;
      newManagerId = null;
    }

    if (l.branch_id !== newBranchId) {
      await conn.query('UPDATE leads SET branch_id = ?, branch_manager_id = ? WHERE id = ?', [newBranchId, newManagerId, l.id]);
      updatedCount++;
      console.log(`Lead #${l.id} (${l.name}) [City: ${l.city || 'N/A'}] branch_id: ${l.branch_id} -> ${newBranchId}`);
    }
  }

  console.log(`\n✓ Successfully updated branch_id for ${updatedCount} leads.`);

  // Verify final customer mapping
  const [verified] = await conn.query(`
    SELECT 
      l.id, l.name, u.city, 
      b.name as branch_name, b.code as branch_code
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    LEFT JOIN branches b ON b.id = l.branch_id
    ORDER BY l.id DESC
  `);

  console.log('\n=== FINAL VERIFIED CUSTOMER BRANCHES ===');
  console.table(verified);

  await conn.end();
}

fixLeadBranches().catch(console.error);
