import { pool } from '../src/config/db.js';

async function check() {
  const [rows] = await pool.query("SELECT * FROM credit_document_requests ORDER BY id DESC LIMIT 5");
  console.log("Recent credit_document_requests:");
  for (const r of rows) {
    console.log({
      id: r.id,
      token: r.token,
      lead_id: r.lead_id,
      requested_documents: r.requested_documents,
      created_at: r.created_at
    });
  }

  const [docRows] = await pool.query("SELECT id, user_id, lead_id, doc_type, file_name, file_path, original_filename, created_at FROM customer_documents ORDER BY id DESC LIMIT 10");
  console.log("\nRecent customer_documents:");
  for (const d of docRows) {
    console.log(d);
  }
  process.exit(0);
}

check().catch(e => { console.error(e); process.exit(1); });
