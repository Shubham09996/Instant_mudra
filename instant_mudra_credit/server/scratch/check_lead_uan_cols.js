import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  const [cols] = await pool.query(`
    SELECT COLUMN_NAME, DATA_TYPE 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'salary_backend' 
      AND TABLE_NAME = 'leads'
      AND (
        COLUMN_NAME LIKE '%uan%' 
        OR COLUMN_NAME LIKE '%employer%' 
        OR COLUMN_NAME LIKE '%company%'
        OR COLUMN_NAME LIKE '%salary%'
      )
  `);
  console.log('leads columns:', cols);
  process.exit(0);
})();
