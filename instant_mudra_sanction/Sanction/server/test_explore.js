const fs = require('fs');
const path = require('path');
const envContent = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const idx = line.indexOf('=');
  if (idx > -1) {
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    env[k] = v;
  }
});

const mysql = require('mysql2/promise');

async function run() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST || '161.248.37.49',
    user: env.DB_USER || 'salary_salary',
    password: env.DB_PASSWORD,
    database: env.DB_NAME || 'salary_backend',
    port: Number(env.DB_PORT) || 3306
  });

  const [tables] = await conn.query('SHOW TABLES');
  const tableNames = tables.map(t => Object.values(t)[0]);
  console.log('--- ALL TABLES ---');
  console.log(tableNames.join(', '));

  // Find doc-related tables
  const docTables = tableNames.filter(t => t.includes('doc') || t.includes('file') || t.includes('upload') || t.includes('kyc') || t.includes('cam'));
  console.log('Doc/File tables:', docTables);

  for (const dt of docTables) {
    const [cols] = await conn.query(`DESCRIBE \`${dt}\``);
    console.log(`Table ${dt} columns:`, cols.map(c => c.Field).join(', '));
  }

  // Check 888 in these doc tables
  for (const dt of docTables) {
    try {
      const [rows] = await conn.query(`SELECT * FROM \`${dt}\` WHERE lead_id = 888 OR user_id = 888 LIMIT 5`);
      console.log(`Rows in ${dt} for 888:`, rows.length);
      if (rows.length > 0) console.log(rows);
    } catch (e) {
      // ignore
    }
  }

  await conn.end();
}

run().catch(console.error);
