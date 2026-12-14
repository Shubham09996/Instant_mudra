import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [cols] = await pool.query(`DESCRIBE panel_logs`);
    console.log('panel_logs cols:', cols.map(c => `${c.Field} (${c.Type})`));

    const [tcols] = await pool.query(`DESCRIBE telecaller_panel_logs`);
    console.log('telecaller_panel_logs cols:', tcols.map(c => `${c.Field} (${c.Type})`));

    const [sample] = await pool.query(`SELECT id, lead_id, panel_name, user_name, action FROM panel_logs WHERE lead_id != 0 AND lead_id IS NOT NULL LIMIT 10`);
    console.log('Sample non-zero lead_id in panel_logs:', sample);

    const [typeCheck] = await pool.query(`SELECT COUNT(*) as cnt FROM panel_logs WHERE lead_id = '736'`);
    console.log('Count for lead_id = string 736:', typeCheck[0].cnt);

    const [typeCheckInt] = await pool.query(`SELECT COUNT(*) as cnt FROM panel_logs WHERE lead_id = 736`);
    console.log('Count for lead_id = int 736:', typeCheckInt[0].cnt);

    const [typeCheckZero] = await pool.query(`SELECT COUNT(*) as cnt FROM panel_logs WHERE lead_id = 0 OR lead_id = '0'`);
    console.log('Count for lead_id = 0:', typeCheckZero[0].cnt);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
