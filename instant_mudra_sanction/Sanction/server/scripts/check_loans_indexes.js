const mysql = require('mysql2/promise');
async function checkLoansIndexes() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [indexes] = await conn.execute("SHOW INDEX FROM loans");
  console.log('LOANS INDEXES:');
  indexes.forEach(idx => console.log(idx.Key_name, idx.Column_name, 'Non_unique:', idx.Non_unique));

  const [loans] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, status FROM loans");
  console.log('\nALL ROWS IN LOANS TABLE:');
  console.log(loans);

  await conn.end();
}
checkLoansIndexes().catch(e => console.error(e));
