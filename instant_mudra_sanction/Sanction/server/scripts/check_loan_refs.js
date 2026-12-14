const mysql = require('mysql2/promise');

async function inspectTables() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  // Find all tables that have a column containing 'loan'
  const [cols] = await conn.execute(`
    SELECT TABLE_NAME, COLUMN_NAME 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'salary_backend' 
      AND (COLUMN_NAME LIKE '%loan_id%' OR COLUMN_NAME LIKE '%loan_account%' OR COLUMN_NAME = 'loan_number' OR COLUMN_NAME = 'reloan_number')
  `);
  console.log('Columns matching loan identifiers:', cols);

  for (const c of cols) {
    try {
      const [r] = await conn.execute(
        `SELECT COUNT(*) as count FROM \`${c.TABLE_NAME}\` WHERE \`${c.COLUMN_NAME}\` LIKE '%918560%'`
      );
      if (r[0].count > 0) {
        console.log(`Found ${r[0].count} in ${c.TABLE_NAME}.${c.COLUMN_NAME}`);
      }
    } catch (e) {}
  }

  await conn.end();
}

inspectTables().catch(e => console.error(e));
