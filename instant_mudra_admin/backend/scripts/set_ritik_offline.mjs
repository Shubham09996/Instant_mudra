import pool from '../src/config/db.js';

async function main() {
  await pool.query(`
    UPDATE credit_managers 
    SET current_status = 'OFFLINE' 
    WHERE id = 4 OR name LIKE '%Ritik%'
  `);

  await pool.query(`
    UPDATE credit_managers 
    SET current_status = 'ONLINE', last_active_at = NOW(), last_seen_at = NOW() 
    WHERE id = 2 OR name LIKE '%Sanjana%'
  `);

  const [res] = await pool.query('SELECT id, name, email, status, current_status, last_active_at FROM credit_managers');
  console.log('=== Updated credit_managers ===', res);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
