import pool from '../src/config/db.js';

async function main() {
  const [cm] = await pool.query('SELECT * FROM credit_managers');
  console.log('--- credit_managers ---');
  console.log(cm);

  const [fcu] = await pool.query('SELECT * FROM fcu_users').catch(e => [e.message]);
  console.log('--- fcu_users ---');
  console.log(fcu);

  const [tc] = await pool.query('SELECT id, name, email, phone, status, current_status, last_active_at FROM telecallers LIMIT 5').catch(e => [e.message]);
  console.log('--- telecallers ---');
  console.log(tc);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
