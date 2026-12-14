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
  // Check panel_users with CREDIT or SANCTION
  const [users] = await pool.query("SELECT id, name, email, role, branch_id FROM panel_users WHERE role LIKE '%CREDIT%' OR role LIKE '%SANCTION%'");
  console.log('CREDIT AND SANCTION USERS:');
  console.log(users);

  // Check leads with credit or sanction assigned
  const [leads] = await pool.query(`
    SELECT id, user_id, lead_number, assigned_to, team_leader_id, 
           credit_assigned_to, credit_manager_id, sanction_assigned_to, sanction_manager_id,
           status, current_stage
    FROM leads
    WHERE credit_assigned_to IS NOT NULL 
       OR credit_manager_id IS NOT NULL 
       OR sanction_assigned_to IS NOT NULL 
       OR sanction_manager_id IS NOT NULL
    ORDER BY id DESC LIMIT 10
  `);
  console.log('LEADS WITH CREDIT/SANCTION ASSIGNED:');
  console.log(leads);

  // Check panel_logs with panel_name CREDIT or SANCTION
  const [plogs] = await pool.query(`
    SELECT id, lead_id, panel_user_id, panel_name, user_name, action, created_at
    FROM panel_logs
    WHERE panel_name IN ('CREDIT', 'SANCTION', 'SANCTION_OFFICER')
       OR action LIKE '%SANCTION%' OR action LIKE '%CREDIT%'
    ORDER BY id DESC LIMIT 15
  `);
  console.log('RECENT CREDIT/SANCTION PANEL LOGS:');
  console.log(plogs);

  // Check credit_panel_logs
  const [clogs] = await pool.query(`
    SELECT id, lead_id, panel_user_id, user_name, action, created_at
    FROM credit_panel_logs
    ORDER BY id DESC LIMIT 10
  `);
  console.log('RECENT CREDIT_PANEL_LOGS:');
  console.log(clogs);

  await pool.end();
}
run().catch(console.error);
