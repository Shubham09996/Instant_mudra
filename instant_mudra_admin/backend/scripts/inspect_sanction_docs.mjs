import pool from '../src/config/db.js';

async function run() {
  const [tables] = await pool.query("SHOW TABLES LIKE '%doc%'");
  console.log('Doc tables:', tables);

  const [cols] = await pool.query(`
    SELECT TABLE_NAME, COLUMN_NAME 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = DATABASE() 
      AND (COLUMN_NAME LIKE '%agreement%' OR COLUMN_NAME LIKE '%sanction%' OR COLUMN_NAME LIKE '%letter%')
  `);
  console.log('Columns matching agreement/sanction/letter:', cols);

  // Check leads columns
  const [leadCols] = await pool.query(`
    SELECT COLUMN_NAME 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leads' AND (COLUMN_NAME LIKE '%doc%' OR COLUMN_NAME LIKE '%file%' OR COLUMN_NAME LIKE '%url%')
  `);
  console.log('Leads doc columns:', leadCols);

  // Check customer 1 documents in 360 profile
  const [docs1] = await pool.query('SELECT * FROM documents WHERE user_id = 1 OR lead_id = 1 LIMIT 20').catch(e => [[{ err: e.message }]]);
  console.log('Documents for user 1:', docs1);

  process.exit(0);
}

run().catch(console.error);
