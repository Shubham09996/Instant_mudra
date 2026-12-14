import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [rows1] = await pool.query(`SELECT id, lead_id, user_name FROM panel_logs WHERE lead_id IN ('LEAD-278104') LIMIT 5`);
    console.log('Query with string LEAD-278104:', rows1);

    const [rows2] = await pool.query(`SELECT id, lead_id, user_name FROM panel_logs WHERE lead_id = 'LEAD-278104' LIMIT 5`);
    console.log('Query WHERE lead_id = LEAD-278104:', rows2);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
