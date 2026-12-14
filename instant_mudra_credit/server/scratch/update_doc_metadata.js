import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  const [rows] = await pool.query(
    'SELECT id, doc_type, metadata FROM customer_documents WHERE id IN (1282, 1283, 1284)'
  );
  
  for (const r of rows) {
    let meta = {};
    try {
      meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : (r.metadata || {});
    } catch {
      meta = {};
    }
    meta.docType = r.doc_type;
    meta.originalFileName = meta.originalFileName || r.file_name;
    await pool.query(
      'UPDATE customer_documents SET metadata = ? WHERE id = ?',
      [JSON.stringify(meta), r.id]
    );
    console.log(`Updated metadata for doc ${r.id} to ${r.doc_type}`);
  }
  
  process.exit(0);
})();
