import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function checkUserData() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  // Check how many users have leads
  const [usersWithLeads] = await conn.query(`
    SELECT DISTINCT u.id 
    FROM users u 
    INNER JOIN leads l ON (l.user_id = u.id OR l.mobile = u.mobile_number)
  `);
  console.log('Users linked to leads by user_id OR mobile:', usersWithLeads.length);

  // Check users not linked to any lead
  const [unlinked] = await conn.query(`
    SELECT u.id, u.name, u.mobile_number, u.pan_number, u.created_at
    FROM users u
    WHERE u.id NOT IN (
      SELECT DISTINCT user_id FROM leads WHERE user_id IS NOT NULL
    )
    AND u.mobile_number NOT IN (
      SELECT DISTINCT mobile FROM leads WHERE mobile IS NOT NULL
    )
  `);
  console.log('Total unlinked users (no lead by id AND no lead by mobile):', unlinked.length);

  // Check what tables have data for unlinked users
  const unlinkedIds = unlinked.map(u => u.id);
  const [docs] = await conn.query(`SELECT count(DISTINCT user_id) as c FROM customer_documents WHERE user_id IN (?)`, [unlinkedIds]);
  const [loans] = await conn.query(`SELECT count(DISTINCT user_id) as c FROM loans WHERE user_id IN (?)`, [unlinkedIds]);
  const [pans] = await conn.query(`SELECT count(DISTINCT user_id) as c FROM pan_card_details WHERE user_id IN (?)`, [unlinkedIds]);
  const [cams] = await conn.query(`SELECT count(DISTINCT user_id) as c FROM cam_details WHERE user_id IN (?)`, [unlinkedIds]);
  
  console.log('Unlinked users with docs:', docs[0].c);
  console.log('Unlinked users with loans:', loans[0].c);
  console.log('Unlinked users with pan_card_details:', pans[0].c);
  console.log('Unlinked users with cam_details:', cams[0].c);

  await conn.end();
}

checkUserData().catch(console.error);
