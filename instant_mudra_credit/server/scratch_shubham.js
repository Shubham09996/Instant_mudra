import { pool, testConnection } from './src/config/db.js';

async function main() {
  await testConnection();
  await pool.query("UPDATE users SET ifsc_code = 'ICIC0000411' WHERE id = 721");
  const [u] = await pool.query("SELECT id, name, ifsc_code, bank_name, account_number, account_holder_name FROM users WHERE id = 721");
  console.log('Updated user 721 bank details:', u[0]);
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
