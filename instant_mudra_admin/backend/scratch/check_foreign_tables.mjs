import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function checkForeignTables() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  // Real users to preserve: users who are linked to active leads
  const [realLeads] = await conn.query(`
    SELECT DISTINCT user_id 
    FROM leads 
    WHERE user_id IS NOT NULL 
      AND id != 132 
      AND name != 'Applicant'
  `);
  const realUserIds = realLeads.map(l => l.user_id);
  console.log('Real User IDs to PRESERVE:', realUserIds);

  // Unlinked / test users to delete
  const [testUsers] = await conn.query(`
    SELECT id, name, mobile_number, email 
    FROM users 
    WHERE id NOT IN (?)
  `, [realUserIds]);
  const testUserIds = testUsers.map(u => u.id);
  console.log(`Test / Unlinked Users to DELETE: ${testUserIds.length}`);

  // Check all tables in the DB
  const [tables] = await conn.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = ?
  `, [process.env.DB_NAME]);

  console.log('\nChecking test user rows across all database tables:');
  for (const { TABLE_NAME: tbl } of tables) {
    if (['users', 'panel_users', 'admin_users', 'branches', 'api_rate_card'].includes(tbl)) continue;

    // Check if table has user_id column
    const [cols] = await conn.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_schema = ? AND table_name = ? AND column_name IN ('user_id', 'userId')
    `, [process.env.DB_NAME, tbl]);

    if (cols.length > 0) {
      const colName = cols[0].COLUMN_NAME;
      const [cnt] = await conn.query(`
        SELECT count(*) as c FROM \`${tbl}\` WHERE \`${colName}\` IN (?)
      `, [testUserIds]);
      if (cnt[0].c > 0) {
        console.log(`  Table [${tbl}]: ${cnt[0].c} records belonging to test users`);
      }
    }
  }

  await conn.end();
}

checkForeignTables().catch(console.error);
