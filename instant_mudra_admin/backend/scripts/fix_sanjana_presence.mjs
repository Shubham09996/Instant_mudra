import pool from '../src/config/db.js';

async function main() {
  console.log('=== Updating credit_managers to ONLINE ===');
  const [res] = await pool.query(`
    UPDATE credit_managers 
    SET current_status = 'ONLINE', 
        status = 'active',
        last_active_at = NOW(), 
        last_seen_at = NOW() 
    WHERE id = 2 OR name LIKE '%Sanjana%'
  `);
  console.log('Update result for Sanjana Jha:', res);

  const [allCm] = await pool.query('SELECT id, name, email, status, current_status, last_active_at FROM credit_managers');
  console.log('Current credit_managers in DB:', allCm);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
