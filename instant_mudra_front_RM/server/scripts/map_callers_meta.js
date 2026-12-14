const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function mapCallersToBranchAndTL() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const callerNames = [
    'RAFIYA PEERZADE',
    'SANIYA BEPARE',
    'Rasika Mangesh Kanerkar',
    'Yash Shahaji Patil',
    'Ruba Baug',
    'Shabnam Kumari',
    'Zeenat Shaikh',
    'MUBASHIRIN DHALAYAT',
    'Shraddha Deepak battulaka',
    'Husna shaikh',
    'Md Asim',
    'Shivani Panchal',
    'Parul Maisi',
    'Tushar Kumar',
    'Kavita',
    'MD Salman',
    'Telecaller Risk Bureau Pull',
    'Sachin Kumar Singh',
    'Ritik Kumar',
    'Isha Sikder',
    'Nikhat Parween'
  ];

  console.log('=== MATCHING CALLERS WITH PANEL_USERS, BRANCHES & TEAM LEADERS ===');
  const [users] = await conn.query(`
    SELECT 
      pu.id,
      pu.name,
      pu.role,
      b.name as branch_name,
      b.city as branch_city,
      tl.name as team_leader_name,
      tl.role as team_leader_role,
      bm.name as branch_manager_name
    FROM panel_users pu
    LEFT JOIN branches b ON pu.branch_id = b.id
    LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    LEFT JOIN panel_users bm ON pu.branch_manager_id = bm.id
    WHERE pu.name IN (?)
    ORDER BY b.name, pu.name
  `, [callerNames]);

  console.table(users);

  // If some are not found by exact string, let's search with LIKE or find all panel_users
  const foundNames = users.map(u => u.name.toLowerCase());
  const missing = callerNames.filter(n => !foundNames.includes(n.toLowerCase()));
  if (missing.length > 0) {
    console.log('\nMissing callers from exact match:', missing);
    const [allPanel] = await conn.query(`
      SELECT 
        pu.id,
        pu.name,
        pu.role,
        b.name as branch_name,
        tl.name as team_leader_name
      FROM panel_users pu
      LEFT JOIN branches b ON pu.branch_id = b.id
      LEFT JOIN panel_users tl ON pu.team_leader_id = tl.id
    `);
    console.log('\nAll panel users count:', allPanel.length);
    for (const m of missing) {
      const match = allPanel.filter(p => p.name.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(p.name.toLowerCase()));
      if (match.length > 0) {
        console.log(`Partial match for "${m}":`, match);
      }
    }
  }

  await conn.end();
}

mapCallersToBranchAndTL().catch(console.error);
