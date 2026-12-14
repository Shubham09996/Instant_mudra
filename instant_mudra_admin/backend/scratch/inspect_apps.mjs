import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [cols] = await pool.query(`DESCRIBE applications`);
    console.log('applications cols:', cols.map(c => `${c.Field} (${c.Type})`));

    const [appRows] = await pool.query(`SELECT * FROM applications ORDER BY id DESC LIMIT 3`);
    console.log('Sample applications:', appRows);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
