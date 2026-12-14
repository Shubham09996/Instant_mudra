const mysql = require('mysql2/promise');
async function search125k() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  // Search for tables with 125000
  const [cols] = await conn.execute(`
    SELECT TABLE_NAME, COLUMN_NAME 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_SCHEMA = 'salary_backend' 
      AND (DATA_TYPE IN ('varchar', 'text', 'decimal', 'int', 'bigint', 'double', 'float'))
  `);

  for (const c of cols) {
    try {
      const [r] = await conn.execute(
        `SELECT COUNT(*) as count FROM \`${c.TABLE_NAME}\` WHERE CAST(\`${c.COLUMN_NAME}\` AS CHAR) LIKE '%125000%'`
      );
      if (r[0].count > 0) {
        console.log(`Found in ${c.TABLE_NAME}.${c.COLUMN_NAME}: ${r[0].count}`);
      }
    } catch (e) {}
  }

  await conn.end();
}
search125k().catch(e => console.error(e));
