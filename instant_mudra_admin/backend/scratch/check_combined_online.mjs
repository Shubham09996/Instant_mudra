import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkCombinedOnline() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // 1. From telecaller_sessions
  const [tcOnline] = await connection.query(`
    SELECT DISTINCT ts.telecaller_id, pu.name, pu.role, b.name as branch_name, ts.last_heartbeat_at, ts.ip_address
    FROM telecaller_sessions ts
    JOIN panel_users pu ON pu.id = ts.telecaller_id
    LEFT JOIN branches b ON b.id = pu.branch_id
    WHERE ts.status = 'ONLINE' AND ts.last_heartbeat_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
  `);
  console.log(`Online telecallers in telecaller_sessions (last 15m): ${tcOnline.length}`);

  // 2. From panel_users
  const [puOnline] = await connection.query(`
    SELECT pu.id, pu.name, pu.role, b.name as branch_name, pu.last_seen_at
    FROM panel_users pu
    LEFT JOIN branches b ON b.id = pu.branch_id
    WHERE pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
  `);
  console.log(`Online staff in panel_users (last 15m): ${puOnline.length}`);

  // 3. Combined unique staff
  const combinedMap = new Map();
  for (const t of tcOnline) {
    combinedMap.set(t.telecaller_id, { id: t.telecaller_id, name: t.name, role: t.role, branch: t.branch_name, source: 'telecaller_sessions' });
  }
  for (const p of puOnline) {
    if (!combinedMap.has(p.id)) {
      combinedMap.set(p.id, { id: p.id, name: p.name, role: p.role, branch: p.branch_name, source: 'panel_users' });
    }
  }

  console.log(`\nTOTAL UNIQUE STAFF CURRENTLY ONLINE: ${combinedMap.size}`);
  console.table(Array.from(combinedMap.values()));

  await connection.end();
}

checkCombinedOnline().catch(console.error);
