import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [cols] = await pool.query(`DESCRIBE credit_manager_lead_workflows`);
    console.log('credit_manager_lead_workflows cols:', cols.map(c => `${c.Field} (${c.Type})`));

    const [rows] = await pool.query(`SELECT * FROM credit_manager_lead_workflows ORDER BY id DESC LIMIT 5`);
    console.log('Sample credit_manager_lead_workflows:', rows);

    // Also check for lead 736 / LEAD-278104
    const [rows736] = await pool.query(
      `SELECT * FROM credit_manager_lead_workflows WHERE lead_id = 736 OR lead_id = 'LEAD-278104' OR lead_number = 'LEAD-278104'`
    ).catch(e => [[{ err: e.message }]]);
    console.log('Rows for 736 in credit_manager_lead_workflows:', rows736);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
