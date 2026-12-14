import pool from '../src/config/db.js';

async function main() {
  const [timeRes] = await pool.query(`
    SELECT 
      NOW() as mysql_now, 
      UTC_TIMESTAMP() as mysql_utc, 
      @@global.time_zone as global_tz, 
      @@session.time_zone as session_tz
  `);
  console.log('Time query:', timeRes[0]);
  console.log('JS Date.now():', new Date().toISOString());
  console.log('JS Date.now() local:', new Date().toString());

  const [cmRes] = await pool.query('SELECT id, name, current_status, last_active_at, UNIX_TIMESTAMP(last_active_at) as unix_last, UNIX_TIMESTAMP(NOW()) as unix_now FROM credit_managers');
  console.log('Credit managers timestamps:', cmRes);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
