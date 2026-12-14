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

async function checkSanctionLeads() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST || '161.248.37.49',
    user: env.DB_USER || 'salary_salary',
    password: env.DB_PASSWORD,
    database: env.DB_NAME || 'salary_backend',
    port: Number(env.DB_PORT) || 3306
  });

  // Check all leads where sanction_assigned_to IS NOT NULL or status contains SANCTION
  const [sLeads] = await conn.query(`
    SELECT id, lead_number, user_id, name, status, current_stage, sanction_assigned_to, sanction_manager_id, is_reloan, reloan_cycle, created_at 
    FROM leads 
    WHERE sanction_assigned_to IS NOT NULL 
       OR sanction_manager_id IS NOT NULL 
       OR status LIKE '%SANCTION%' 
       OR current_stage LIKE '%SANCTION%'
    ORDER BY id DESC
  `);
  console.log(`Found ${sLeads.length} leads with Sanction association:`);
  console.table(sLeads);

  // Check reloans table
  const [rRows] = await conn.query(`SELECT * FROM reloans ORDER BY id DESC LIMIT 10`);
  console.log(`Found ${rRows.length} reloans:`);
  console.table(rRows);

  await conn.end();
}

checkSanctionLeads().catch(console.error);
