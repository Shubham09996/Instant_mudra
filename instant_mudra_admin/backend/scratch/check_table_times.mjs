import pool from '../src/config/db.js';

async function check() {
  const [rows] = await pool.query(`
    SELECT TABLE_NAME, CREATE_TIME, UPDATE_TIME 
    FROM information_schema.tables 
    WHERE TABLE_SCHEMA = 'salary_backend'
    ORDER BY CREATE_TIME DESC
  `);
  console.log(rows);
  process.exit(0);
}

check().catch(console.error);
