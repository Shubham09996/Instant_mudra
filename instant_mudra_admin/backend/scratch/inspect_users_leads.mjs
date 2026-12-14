import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function inspectUsers() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [usersWithoutLead] = await conn.query(`
    SELECT u.id, u.name, u.mobile_number, u.email, u.pan_number, u.aadhaar_number, u.created_at
    FROM users u
    LEFT JOIN leads l ON l.user_id = u.id
    WHERE l.id IS NULL
    ORDER BY u.id ASC
  `);

  console.log(`Total users WITHOUT any lead: ${usersWithoutLead.length}`);
  console.log('Sample of users without lead:');
  console.log(usersWithoutLead.slice(0, 10));
  console.log('End sample:');
  console.log(usersWithoutLead.slice(-10));

  // Check if any of these users without lead have loans, customer_documents, etc.
  const userIds = usersWithoutLead.map(u => u.id);
  const [docs] = await conn.query(`SELECT count(*) as c FROM customer_documents WHERE user_id IN (?)`, [userIds]);
  const [loans] = await conn.query(`SELECT count(*) as c FROM loans WHERE user_id IN (?)`, [userIds]);
  const [reloans] = await conn.query(`SELECT count(*) as c FROM reloans WHERE user_id IN (?)`, [userIds]);

  console.log(`Docs linked to users without leads: ${docs[0].c}`);
  console.log(`Loans linked to users without leads: ${loans[0].c}`);
  console.log(`Reloans linked to users without leads: ${reloans[0].c}`);

  // Also check which users have leads
  const [usersWithLead] = await conn.query(`
    SELECT u.id, u.name, u.mobile_number, l.id as lead_id, l.lead_number, l.name as lead_name
    FROM users u
    JOIN leads l ON l.user_id = u.id
    ORDER BY u.id ASC
  `);
  console.log(`\nTotal users WITH leads: ${usersWithLead.length}`);
  console.log(usersWithLead);

  // Are there leads whose user_id is null or not matching users?
  const [leadsNoUser] = await conn.query(`
    SELECT l.id, l.lead_number, l.name, l.mobile, l.user_id
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    WHERE u.id IS NULL
  `);
  console.log(`\nLeads whose user_id does NOT exist in users: ${leadsNoUser.length}`);
  if (leadsNoUser.length > 0) {
    console.log(leadsNoUser);
  }

  await conn.end();
}

inspectUsers().catch(console.error);
