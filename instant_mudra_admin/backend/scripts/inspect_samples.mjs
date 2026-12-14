import pool from '../src/config/db.js';

async function main() {
  const [cols] = await pool.query('DESCRIBE api_logs');
  console.log('api_logs columns:', cols.map(c => c.Field));
  const [logs] = await pool.query('SELECT * FROM api_logs LIMIT 5');
  console.log('api_logs sample:', logs);
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
