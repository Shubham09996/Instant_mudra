const mysql = require('mysql2/promise');
async function check() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });
  const [cols] = await conn.execute("SHOW COLUMNS FROM reloans LIKE 'reloan_cycle'");
  console.log('reloans.reloan_cycle type:', cols[0].Type);
  const [distinctCycles] = await conn.execute("SELECT DISTINCT reloan_cycle FROM reloans");
  console.log('Distinct cycles in reloans:', distinctCycles);
  await conn.end();
}
check().catch(e => console.error(e.message));
