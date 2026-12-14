import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  const [rows] = await pool.query(
    'SELECT id, user_id, lead_id, doc_type, file_name, created_at FROM customer_documents WHERE user_id = 573 OR lead_id LIKE ? OR lead_id = "573" ORDER BY id DESC LIMIT 10',
    ['%620444%']
  );
  console.log('Customer docs for 573:', rows);
  process.exit(0);
})();
