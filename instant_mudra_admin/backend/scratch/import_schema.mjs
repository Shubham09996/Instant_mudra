import fs from 'fs';
import pool from '../src/config/db.js';

async function importSchema() {
  console.log('Starting schema import from Desktop SQL...');
  const sql = fs.readFileSync('C:/Users/shubh/Desktop/salary_backend_import.sql', 'utf8').replace(/\r\n/g, '\n');
  const rawStatements = sql.split(';\n');

  let successCount = 0;
  let failCount = 0;

  // First drop ransom note table
  await pool.query('DROP TABLE IF EXISTS `RECOVER_YOUR_DATA_info`').catch(() => {});

  for (let s of rawStatements) {
    s = s.trim();
    if (!s || s.startsWith('--') || s.startsWith('/*')) continue;
    try {
      await pool.query(s);
      successCount++;
    } catch (err) {
      console.warn('Statement failed:', s.slice(0, 60), 'Error:', err.message);
      failCount++;
    }
  }

  console.log(`Import complete! Succeeded: ${successCount}, Failed: ${failCount}`);

  const [tables] = await pool.query('SHOW TABLES');
  console.log('Current tables in salary_backend (' + tables.length + '):');
  console.log(tables.map(t => Object.values(t)[0]));

  process.exit(0);
}

importSchema().catch(err => {
  console.error('Fatal import error:', err);
  process.exit(1);
});
