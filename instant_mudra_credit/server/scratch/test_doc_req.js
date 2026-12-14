import { pool, testConnection } from '../src/config/db.js';

async function run() {
  await testConnection();
  try {
    const [cols] = await pool.query('DESCRIBE credit_document_requests');
    console.log('Columns of credit_document_requests:', cols.map(c => `${c.Field} (${c.Type})`));

    const token = 'test_' + Date.now();
    const [ins] = await pool.query(
      `INSERT INTO credit_document_requests 
       (token, lead_id, user_id, requested_documents, customer_name, customer_email, customer_phone, status, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', DATE_ADD(NOW(), INTERVAL ? DAY))
       ON DUPLICATE KEY UPDATE requested_documents = VALUES(requested_documents), status = 'ACTIVE', expires_at = VALUES(expires_at)`,
      [token, 573, 1, JSON.stringify([{ id: 1, document_name: 'Salary Slips', status: 'PENDING' }]), 'Om Kumar', 'test@test.com', '1234567890', 7]
    );
    console.log('Insert success! insertId:', ins.insertId);

    const [sel] = await pool.query('SELECT * FROM credit_document_requests WHERE token = ?', [token]);
    console.log('Fetched successfully! token:', sel[0]?.token);

    await pool.query('DELETE FROM credit_document_requests WHERE token = ?', [token]);
    console.log('Cleaned up.');
  } catch (err) {
    console.error('Test failed with error:', err);
  }
  process.exit(0);
}

run();
