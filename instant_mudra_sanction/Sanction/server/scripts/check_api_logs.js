const db = require('../config/db').default;

async function check() {
  await new Promise(r => setTimeout(r, 1200));
  const [cols] = await db.query('DESCRIBE customer_documents');
  console.log('customer_documents columns:', cols.map(c => c.Field));
  const [rows] = await db.query("SELECT * FROM customer_documents WHERE file_name LIKE '%481%' OR file_name LIKE '%bank%' ORDER BY id DESC LIMIT 5");
  console.log('customer_documents rows:', rows);
  process.exit(0);
}

check();
