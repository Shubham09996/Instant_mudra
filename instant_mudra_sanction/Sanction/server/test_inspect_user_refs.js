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

  const [userCols] = await conn.query('SHOW COLUMNS FROM users');
  const uFields = userCols.map(c => c.Field);
  console.log('User fields with ref or contact:', uFields.filter(f => f.includes('ref') || f.includes('contact')));

  const [u] = await conn.query('SELECT * FROM users WHERE id = 888');
  if (u[0]) {
    for (const k of Object.keys(u[0])) {
      if (k.includes('ref') || k.includes('contact') || k.includes('mother') || k.includes('father') || k.includes('relative')) {
        console.log(`User 888 ${k}:`, u[0][k]);
      }
    }
  }

  // Check lead_references table schema
  const [lrCols] = await conn.query('SHOW COLUMNS FROM lead_references');
  console.log('lead_references cols:', lrCols.map(c => c.Field));
  const [allLR] = await conn.query('SELECT * FROM lead_references LIMIT 10');
  console.log('Any rows in lead_references:', allLR);

  await conn.end();
}
run().catch(console.error);
