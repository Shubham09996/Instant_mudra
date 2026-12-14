import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  await pool.query(
    `UPDATE customer_documents 
     SET doc_type = 'Bank Statement (Last 3 Months)' 
     WHERE id = 1282`
  );
  await pool.query(
    `UPDATE customer_documents 
     SET doc_type = 'Last 2 Months Bank Statement' 
     WHERE id = 1283`
  );
  await pool.query(
    `UPDATE customer_documents 
     SET doc_type = 'Last 3 Months Bank Statement' 
     WHERE id = 1284`
  );
  console.log('Updated rows 1282, 1283, 1284 with proper document names!');
  
  const [rows] = await pool.query(
    'SELECT id, doc_type, file_name FROM customer_documents WHERE id IN (1282, 1283, 1284)'
  );
  console.log('Verified:', rows);
  process.exit(0);
})();
