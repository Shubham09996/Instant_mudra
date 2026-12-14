import pool from '../src/config/db.js';

async function run() {
  const [desc] = await pool.query('DESCRIBE customer_documents');
  console.log('Columns:');
  console.table(desc.map(d => d.Field));

  const [sampleDocs] = await pool.query(`
    SELECT id, user_id, lead_id, doc_type, file_name, file_path 
    FROM customer_documents 
    WHERE doc_type LIKE '%sanction%' 
       OR doc_type LIKE '%agreement%' 
       OR file_name LIKE '%sanction%' 
       OR file_name LIKE '%agreement%'
  `);
  console.log('Sanction / Agreement docs:');
  console.table(sampleDocs);

  // Check all docs for user 1
  const [user1Docs] = await pool.query('SELECT id, user_id, lead_id, doc_type, file_name, file_path FROM customer_documents WHERE user_id = 1');
  console.log('User 1 all docs:');
  console.table(user1Docs);

  process.exit(0);
}

run().catch(console.error);
