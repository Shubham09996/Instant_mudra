import { testConnection, pool } from '../src/config/db.js';

(async () => {
  await testConnection();
  const [cols] = await pool.query(`
    SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'salary_backend' 
      AND (
        COLUMN_NAME LIKE '%uan%' 
        OR COLUMN_NAME LIKE '%epfo%' 
        OR TABLE_NAME LIKE '%uan%' 
        OR TABLE_NAME LIKE '%epfo%' 
        OR TABLE_NAME LIKE '%telecaller%'
      )
  `);
  console.log('Columns:');
  cols.forEach(c => console.log(`${c.TABLE_NAME}.${c.COLUMN_NAME} (${c.DATA_TYPE})`));
  process.exit(0);
})();
