import pool from '../src/config/db.js';

async function checkPalak() {
  const [palak] = await pool.query('SELECT * FROM panel_users WHERE id = 178 OR name LIKE "%Palak%"');
  console.log('Panel users:', palak);

  const [leads] = await pool.query(`
    SELECT id, lead_number, user_id, assigned_to, credit_manager_id, credit_assigned_to, 
           reviewed_by, team_leader_id, status, current_stage, created_at, updated_at 
    FROM leads 
    WHERE assigned_to = 178 
       OR assigned_to = 'Palak Kumari' 
       OR credit_manager_id = 178 
       OR credit_assigned_to = 178 
       OR reviewed_by LIKE '%Palak%'
  `);
  console.log(`Leads matching Palak by assignment columns (${leads.length}):`, leads);

  // Check lead assignment history
  const [assignHist] = await pool.query(`
    SELECT * FROM lead_assignment_history 
    WHERE assigned_to = 178 OR assigned_by = 178
  `).catch(() => [[]]);
  console.log(`Lead assignment history for Palak (${assignHist.length}):`, assignHist);

  // Check credit_manager_lead_workflows
  const [cmw] = await pool.query(`
    SELECT * FROM credit_manager_lead_workflows 
    WHERE credit_manager_id = 178 OR reviewer_id = 178
  `).catch(() => [[]]);
  console.log(`Credit workflows for Palak (${cmw.length}):`, cmw);

  // Check panel_logs
  const [pl] = await pool.query(`
    SELECT lead_id, action, status, created_at 
    FROM panel_logs 
    WHERE user_id = 178
    ORDER BY id DESC LIMIT 20
  `).catch(() => [[]]);
  console.log(`Panel logs for Palak (${pl.length}):`, pl);

  // Check credit_panel_logs
  const [cpl] = await pool.query(`
    SELECT lead_id, action, status, created_at 
    FROM credit_panel_logs 
    WHERE user_id = 178
    ORDER BY id DESC LIMIT 20
  `).catch(() => [[]]);
  console.log(`Credit panel logs for Palak (${cpl.length}):`, cpl);

  process.exit(0);
}

checkPalak().catch(err => {
  console.error(err);
  process.exit(1);
});
