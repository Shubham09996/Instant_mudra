import { readFileSync } from 'fs';
import { createPool } from '../node_modules/mysql2/promise.js';

const env = readFileSync('../.env', 'utf8');
env.split('\n').forEach(line => {
  const [k, ...v] = line.split('=');
  if (k && v.length) process.env[k.trim()] = v.join('=').trim();
});

const pool = createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS || process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 2
});

// All roles
const [rows] = await pool.query("SELECT id, name, role FROM panel_users WHERE status = 'ACTIVE' OR status = '1' ORDER BY role");
console.log('\n=== ALL STAFF ROLES ===');
const roleGroups = {};
rows.forEach(r => { const k = r.role || 'NULL'; if (!roleGroups[k]) roleGroups[k] = []; roleGroups[k].push(`${r.name}(${r.id})`); });
Object.entries(roleGroups).forEach(([role, names]) => console.log(role + ':\n  ' + names.join(', ')));

// Specific names from screenshot
const [specific] = await pool.query("SELECT id, name, role FROM panel_users WHERE name LIKE '%Azad%' OR name LIKE '%Gaurav%' OR name LIKE '%Ambavane%' OR name LIKE '%Ghorpade%' OR name LIKE '%Sankesh%'");
console.log('\n=== SCREENSHOT STAFF ===');
specific.forEach(s => console.log(`  id=${s.id} name="${s.name}" role="${s.role}"`));

// Check leads for a sample - latest leads with credit/sanction assignment
const [sampleLeads] = await pool.query("SELECT id, user_id, assigned_to, team_leader_id, credit_assigned_to, credit_manager_id, sanction_manager_id, sanction_assigned_to, sanction_officer FROM leads ORDER BY id DESC LIMIT 10");
console.log('\n=== LATEST 10 LEADS credit/sanction fields ===');
sampleLeads.forEach(l => console.log(`  lead_id=${l.id} user=${l.user_id} credit_assigned_to=${l.credit_assigned_to} credit_mgr=${l.credit_manager_id} sanction_mgr=${l.sanction_manager_id} sanction_assigned=${l.sanction_assigned_to} sanction_officer="${l.sanction_officer}"`));

await pool.end();
