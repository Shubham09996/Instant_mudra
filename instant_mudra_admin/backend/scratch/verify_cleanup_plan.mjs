import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function verifyPlan() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  // 1. Identify real leads
  // Real leads are all leads that have actual applicant details (not name = 'Applicant', not test)
  const [realLeads] = await conn.query(`
    SELECT l.id, l.user_id, l.lead_number, l.name, l.mobile, l.pan_number, l.status, l.created_at
    FROM leads l
    WHERE l.name != 'Applicant' AND l.id != 132
    ORDER BY l.id ASC
  `);

  console.log(`=== REAL LEADS TO KEEP (${realLeads.length}) ===`);
  for (const l of realLeads) {
    console.log(`Lead #${l.id} | User #${l.user_id} | ${l.lead_number} | ${l.name} | ${l.mobile} | PAN: ${l.pan_number} | ${l.status}`);
  }

  // 2. Identify test leads
  const [testLeads] = await conn.query(`
    SELECT l.id, l.user_id, l.lead_number, l.name, l.mobile, l.pan_number, l.status, l.created_at
    FROM leads l
    WHERE l.name = 'Applicant' OR l.id = 132
  `);
  console.log(`\n=== TEST LEADS TO DELETE (${testLeads.length}) ===`);
  for (const l of testLeads) {
    console.log(`Lead #${l.id} | User #${l.user_id} | ${l.lead_number} | ${l.name} | ${l.mobile} | PAN: ${l.pan_number}`);
  }

  // 3. Identify users to KEEP: users associated with real leads
  const preservedUserIds = [...new Set(realLeads.map(l => l.user_id).filter(Boolean))];
  const preservedMobiles = [...new Set(realLeads.map(l => l.mobile).filter(Boolean))];

  const [keptUsers] = await conn.query(`
    SELECT u.id, u.name, u.mobile_number, u.pan_number, u.created_at
    FROM users u
    WHERE u.id IN (?) OR u.mobile_number IN (?)
    ORDER BY u.id ASC
  `, [preservedUserIds, preservedMobiles]);

  console.log(`\n=== USERS TO KEEP (${keptUsers.length}) ===`);
  for (const u of keptUsers) {
    console.log(`User #${u.id} | ${u.name} | ${u.mobile_number} | PAN: ${u.pan_number}`);
  }

  // 4. Identify users to DELETE
  const keptUserIds = keptUsers.map(u => u.id);
  const [delUsers] = await conn.query(`
    SELECT u.id, u.name, u.mobile_number, u.pan_number, u.created_at
    FROM users u
    WHERE u.id NOT IN (?)
    ORDER BY u.id ASC
  `, [keptUserIds]);

  console.log(`\n=== TEST / NON-LEAD USERS TO DELETE (${delUsers.length}) ===`);
  console.log(`Count: ${delUsers.length}`);
  console.log('Sample of users to delete:');
  console.log(delUsers.slice(0, 10));

  await conn.end();
}

verifyPlan().catch(console.error);
