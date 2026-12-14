import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  const [uRows] = await pool.query(
    'SELECT id, name, uan, uan_data FROM users WHERE id = 573'
  );
  console.log('users row 573:', uRows[0]?.id, uRows[0]?.name, 'uan:', uRows[0]?.uan, 'has uan_data:', Boolean(uRows[0]?.uan_data));
  if (uRows[0]?.uan_data) {
    console.log('uan_data snippet:', uRows[0]?.uan_data.slice(0, 300));
  }

  const [uanRows] = await pool.query(
    'SELECT * FROM uan_details WHERE user_id = 573 OR lead_id = 573 LIMIT 5'
  );
  console.log('uan_details rows for 573:', uanRows);

  const [anyUan] = await pool.query(
    'SELECT * FROM uan_details ORDER BY id DESC LIMIT 2'
  );
  console.log('Sample uan_details from DB:', anyUan);

  process.exit(0);
})();
