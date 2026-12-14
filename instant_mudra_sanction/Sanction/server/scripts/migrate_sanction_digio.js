const { testConnection, pool } = require('../config/db');

async function runMigration() {
  await testConnection();
  const alters = [
    "ALTER TABLE sanction_letters ADD COLUMN file_name VARCHAR(255) NULL",
    "ALTER TABLE sanction_letters ADD COLUMN mime_type VARCHAR(100) DEFAULT 'application/pdf'",
    "ALTER TABLE sanction_letters ADD COLUMN pdf_data LONGBLOB NULL",
    "ALTER TABLE sanction_letters ADD COLUMN digio_request_id VARCHAR(255) NULL",
    "ALTER TABLE sanction_letters ADD COLUMN digio_document_id VARCHAR(255) NULL",
    "ALTER TABLE sanction_letters ADD COLUMN signing_url TEXT NULL",
    "ALTER TABLE sanction_letters ADD COLUMN sent_at DATETIME NULL",
    "ALTER TABLE sanction_letters ADD COLUMN signed_at DATETIME NULL"
  ];
  for (const alt of alters) {
    try {
      await pool.query(alt);
      console.log('Executed:', alt);
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log('Already exists');
      } else {
        console.error('Error on', alt, e.message);
      }
    }
  }
  const [cols] = await pool.query('SHOW COLUMNS FROM sanction_letters');
  console.log('Updated sanction_letters columns:', cols.map(c => c.Field));
  process.exit(0);
}

runMigration().catch(err => {
  console.error(err);
  process.exit(1);
});
