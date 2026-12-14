import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [statuses] = await pool.query(`SELECT DISTINCT status FROM leads`);
    console.log('Distinct lead statuses:', statuses.map(s => s.status));

    const [stages] = await pool.query(`SELECT DISTINCT current_stage FROM leads`);
    console.log('Distinct current_stage:', stages.map(s => s.current_stage));

    const [cstatuses] = await pool.query(`SELECT DISTINCT credit_status FROM leads`);
    console.log('Distinct credit_status:', cstatuses.map(s => s.credit_status));

    const [sstatuses] = await pool.query(`SELECT DISTINCT sanction_status FROM leads`);
    console.log('Distinct sanction_status:', sstatuses.map(s => s.sanction_status));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
