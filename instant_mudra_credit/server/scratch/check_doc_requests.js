import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  const [rows] = await pool.query(
    'SELECT * FROM credit_document_requests WHERE lead_id = 573 ORDER BY id DESC LIMIT 5'
  );
  console.log('Doc requests for 573:', rows);
  process.exit(0);
})();
