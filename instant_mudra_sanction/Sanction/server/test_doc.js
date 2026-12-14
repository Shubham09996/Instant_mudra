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

  // Query document 4056
  const [doc4056] = await conn.query('SELECT * FROM customer_documents WHERE id = 4056');
  console.log('Doc 4056:', doc4056);

  // Check all docs for user 888 or lead 888
  const [allDocs888] = await conn.query('SELECT id, doc_type, file_name, uploaded_by, created_at FROM customer_documents WHERE user_id = 888 ORDER BY id ASC');
  console.log('All docs for user 888:', allDocs888);

  await conn.end();
}

run().catch(console.error);
