import { pool } from '../src/config/db.js';

async function checkPanelUsers() {
  const [users] = await pool.query("SELECT id, name, email, phone, role, status FROM panel_users");
  console.log('PANEL USERS:', users);

  const [stages] = await pool.query("SELECT current_stage, count(*) as count FROM leads GROUP BY current_stage");
  console.log('CURRENT STAGES IN LEADS:', stages);

  process.exit(0);
}

checkPanelUsers();
