import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [tables] = await pool.query(`SHOW TABLES LIKE '%lead%'`);
    console.log('Tables with "lead":', tables.map(t => Object.values(t)[0]));

    const [logTables] = await pool.query(`SHOW TABLES LIKE '%log%'`);
    console.log('Tables with "log":', logTables.map(t => Object.values(t)[0]));

    const [leadCols] = await pool.query(`DESCRIBE leads`);
    console.log('Leads columns:', leadCols.map(c => `${c.Field} (${c.Type})`));

    // Get 3 recent leads and their assignments & logs
    const [recentLeads] = await pool.query(`
      SELECT id, lead_number, customer_name, name, mobile, status, 
             assigned_to, team_leader_id, credit_manager_id, credit_assigned_to, 
             sanction_manager_id, sanction_assigned_to, fi_assigned_to, 
             collection_agent, branch_id
      FROM leads 
      ORDER BY id DESC LIMIT 5
    `);
    console.log('Recent 5 leads in DB:', JSON.stringify(recentLeads, null, 2));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
