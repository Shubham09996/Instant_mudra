import { createPool } from '../node_modules/mysql2/promise.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const env = readFileSync(join(__dirname, '../.env'), 'utf8');
env.split('\n').forEach(line => {
  const [k, ...v] = line.split('=');
  if (k && v.length) process.env[k.trim()] = v.join('=').trim();
});

const pool = createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS || process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

async function run() {
  const [leads] = await pool.query(`
    SELECT id, credit_assigned_to, credit_manager_id, reviewed_by, 
           sanction_assigned_to, sanction_manager_id, status, current_stage 
    FROM leads 
    WHERE status LIKE '%CREDIT%' OR current_stage = 'CREDIT' 
       OR status LIKE '%SANCTION%' OR current_stage = 'SANCTION' 
    ORDER BY id DESC LIMIT 20
  `);
  console.log('RECENT CREDIT/SANCTION LEADS:');
  console.log(leads);

  // Check what staff members exist with roles
  const [staff] = await pool.query(`
    SELECT id, name, role FROM panel_users WHERE id IN (38, 44, 221, 222, 284)
  `);
  console.log('STAFF:');
  console.log(staff);

  await pool.end();
}
run().catch(console.error);
