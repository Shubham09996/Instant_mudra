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

  // Check columns of user_contacts
  const [cols] = await conn.query('SHOW COLUMNS FROM user_contacts');
  console.log('user_contacts cols:', cols.map(c => c.Field));

  const [uc] = await conn.query("SELECT * FROM user_contacts WHERE user_id = 888 LIMIT 5");
  console.log('user_contacts for 888:', uc);

  // Check users row
  const [users] = await conn.query("SELECT id, name, mobile FROM users WHERE id = 888");
  console.log('User 888:', users);

  // Check leads row
  const [leadRow] = await conn.query("SELECT id, name, mobile, reference1_name, reference1_phone, reference1_relation, reference2_name, reference2_phone, reference2_relation, notes FROM leads WHERE id = 888");
  console.log('Lead 888:', leadRow);

  await conn.end();
}
run().catch(console.error);
