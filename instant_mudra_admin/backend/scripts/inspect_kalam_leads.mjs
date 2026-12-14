import pool from '../src/config/db.js';

async function check() {
  const [rows] = await pool.query(`
    SELECT status, count(*) as cnt 
    FROM leads 
    WHERE FC_agent = 'Kalam' 
    GROUP BY status
  `);
  console.log('KALAM 48 LEADS BREAKDOWN:', rows);
  process.exit(0);
}

check().catch(console.error);
