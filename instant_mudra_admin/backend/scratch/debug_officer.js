import { pool } from '../src/config/db.js';

async function main() {
  const [samples] = await pool.query(`
    SELECT id, lead_number, current_stage, status, 
           assigned_to, credit_assigned_to, credit_manager_id, 
           sanction_assigned_to, sanction_manager_id 
    FROM leads 
    WHERE current_stage = 'SANCTION' OR status LIKE '%SANCTION%' 
    ORDER BY id DESC LIMIT 10
  `);
  console.log('Sanction lead samples:', samples);

  // Check how sanction panel assigns officers or logs actions
  const [sanctionLogs] = await pool.query(`
    SELECT * FROM panel_logs WHERE panel_name = 'SANCTION' ORDER BY id DESC LIMIT 5
  `).catch(() => [[]]);
  console.log('Sanction logs:', sanctionLogs);

  const [splLogs] = await pool.query(`
    SELECT * FROM sanction_panel_logs ORDER BY id DESC LIMIT 5
  `).catch(() => [[]]);
  console.log('Sanction_panel_logs:', splLogs);

  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
