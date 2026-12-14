const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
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
async function run() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST || '161.248.37.49',
    user: env.DB_USER || 'salary_salary',
    password: env.DB_PASSWORD,
    database: env.DB_NAME || 'salary_backend',
    port: Number(env.DB_PORT) || 3306
  });

  const [tables] = await conn.query('SHOW TABLES');
  const tNames = tables.map(t => Object.values(t)[0]);
  const refTables = tNames.filter(t => t.includes('ref') || t.includes('contact'));
  console.log('Tables with ref or contact:', refTables);

  for (const t of refTables) {
    try {
      const [rows] = await conn.query(`SELECT * FROM ${t} WHERE lead_id LIKE '%888%' OR user_id = 888 LIMIT 10`);
      console.log(`Rows in ${t}:`, rows);
    } catch (e) {
      console.log(`Query error in ${t}:`, e.message);
    }
  }

  // Also check leads table reference columns for 888
  const [leadCols] = await conn.query('SELECT * FROM leads WHERE id = 888');
  const l = leadCols[0] || {};
  const refFields = Object.keys(l).filter(k => k.includes('ref'));
  console.log('Lead 888 ref fields:');
  refFields.forEach(k => console.log(`  ${k}: ${l[k]}`));

  // Check reloans table reference columns
  const [reloanCols] = await conn.query('SELECT * FROM reloans WHERE user_id = 888');
  const r = reloanCols[0] || {};
  const rRefFields = Object.keys(r).filter(k => k.includes('ref'));
  console.log('Reloan 888 ref fields:');
  rRefFields.forEach(k => console.log(`  ${k}: ${r[k]}`));

  await conn.end();
}
run().catch(console.error);
