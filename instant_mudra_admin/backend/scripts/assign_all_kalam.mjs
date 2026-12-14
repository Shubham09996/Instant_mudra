import pool from '../src/config/db.js';

async function updateAllToKalam() {
  console.log('1. Updating all FC_agent and FCU reviewed_by in leads table to Kalam...');
  const [res1] = await pool.query(`
    UPDATE leads 
    SET FC_agent = 'Kalam', 
        reviewed_by = CASE 
          WHEN reviewed_by LIKE '%Credit Manager%' THEN reviewed_by 
          ELSE 'Kalam' 
        END,
        updated_at = NOW()
  `);
  console.log('Updated leads:', res1.affectedRows);

  console.log('2. Ensuring only Kalam in fcu_users...');
  const [res2] = await pool.query(`
    DELETE FROM fcu_users 
    WHERE email != 'kalam@friendlysalary.com' AND name != 'Kalam'
  `);
  console.log('Deleted other fcu_users:', res2.affectedRows);

  const [fcuUsers] = await pool.query('SELECT * FROM fcu_users');
  console.log('Current fcu_users:', fcuUsers);

  const [leadAgents] = await pool.query('SELECT FC_agent, COUNT(*) as cnt FROM leads GROUP BY FC_agent');
  console.log('Current FC_agents in leads:', leadAgents);

  process.exit(0);
}

updateAllToKalam().catch(console.error);
