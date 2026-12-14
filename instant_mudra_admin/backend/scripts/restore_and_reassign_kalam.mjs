import pool from '../src/config/db.js';

async function main() {
  const [fcuWf] = await pool.query('SELECT * FROM fcu_case_workflows');
  console.log('fcu_case_workflows total rows:', fcuWf.length);
  console.log('Sample fcu_case_workflows:', fcuWf.slice(0, 5));

  const [apps] = await pool.query('SELECT id, user_id, status FROM applications WHERE status IN ("sent to fcu", "pending", "approved", "rejected", "disbursed", "sent_to_accounts")');
  console.log('Relevant apps:', apps.length);

  // Check application_logs for assignment
  const [assignLogs] = await pool.query(`
    SELECT DISTINCT user_id 
    FROM application_logs 
    WHERE details LIKE '%FCU%' OR details LIKE '%Moni%' OR details LIKE '%Rahul%' OR details LIKE '%Kalam%' OR action LIKE '%FCU%'
  `);
  console.log('Distinct user_ids in FCU logs:', assignLogs.length);

  process.exit(0);
}

main().catch(console.error);
