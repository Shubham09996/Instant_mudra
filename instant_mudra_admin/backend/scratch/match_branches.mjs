import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function analyzeAndFixBranches() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  // Get active branches
  const [branches] = await conn.query('SELECT id, name, code, city, state FROM branches WHERE status = "ACTIVE"');
  console.log('Active Branches:', branches);

  const [leads] = await conn.query(`
    SELECT l.id, l.name, u.city, u.state, l.branch_id
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    ORDER BY l.id DESC
  `);

  console.log('\n--- LEAD TO BRANCH MATCHING ---');
  for (const l of leads) {
    const city = (l.city || '').toLowerCase();
    const state = (l.state || '').toLowerCase();

    let matchedBranch = null;
    if (city.includes('mumbai') || city.includes('thane') || city.includes('navi mumbai')) {
      matchedBranch = branches.find(b => b.city.toLowerCase() === 'mumbai');
    } else if (city.includes('ranchi') || state.includes('jharkhand')) {
      matchedBranch = branches.find(b => b.city.toLowerCase() === 'ranchi');
    } else if (city.includes('kolkata') || state.includes('west bengal')) {
      matchedBranch = branches.find(b => b.city.toLowerCase() === 'kolkata');
    } else if (city.includes('hubli') || city.includes('dharwad')) {
      matchedBranch = branches.find(b => b.city.toLowerCase() === 'hubli');
    }

    console.log(
      `Lead #${l.id} | ` +
      `${(l.name || '-').padEnd(30)} | ` +
      `City: ${(l.city || '-').padEnd(16)} | ` +
      `State: ${(l.state || '-').padEnd(16)} | ` +
      `Current Branch: ${String(l.branch_id).padEnd(4)} | ` +
      `Matched Branch: ${matchedBranch ? `${matchedBranch.name} (id: ${matchedBranch.id})` : 'NO LOCAL BRANCH (NULL)'}`
    );
  }

  await conn.end();
}

analyzeAndFixBranches().catch(console.error);
