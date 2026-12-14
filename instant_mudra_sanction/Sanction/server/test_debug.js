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
  console.log('Connected to MySQL successfully!');

  // 1. Check panel_users for Joti Jaipal
  const [panelUsers] = await conn.query('SELECT * FROM panel_users WHERE name LIKE "%Joti%" OR email LIKE "%joti%" OR role LIKE "%SANCTION%" LIMIT 10');
  console.log('--- PANEL USERS ---');
  console.table(panelUsers);

  // 2. Check user columns in `users`
  const [userCols] = await conn.query('DESCRIBE users');
  console.log('Users columns:', userCols.map(c => c.Field).join(', '));

  // 3. Look up lead 888 and its user
  const [lead888] = await conn.query('SELECT * FROM leads WHERE id = 888');
  if (lead888.length > 0) {
    console.log('Lead 888:', JSON.stringify(lead888[0], null, 2));
    const [user888] = await conn.query('SELECT * FROM users WHERE id = ?', [lead888[0].user_id]);
    console.log('User 888 details:');
    console.log(JSON.stringify(user888[0], null, 2));
  }

  // 4. Look up documents for lead 888
  const [docs888] = await conn.query('SELECT * FROM documents WHERE lead_id = 888 OR file_path LIKE "%888%" LIMIT 20');
  console.log('Documents for 888:');
  console.table(docs888.map(d => ({
    id: d.id,
    lead_id: d.lead_id,
    document_type: d.document_type,
    name: d.name,
    file_path: d.file_path,
    is_reloan: d.is_reloan,
    reloan_cycle: d.reloan_cycle,
    status: d.status
  })));

  await conn.end();
}

run().catch(console.error);
