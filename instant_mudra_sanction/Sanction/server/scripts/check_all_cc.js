const mysql = require('mysql2/promise');
async function checkAllCC() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [cc] = await conn.execute("SELECT id, name, loan_id, loan_amount, amount_due, status FROM collection_customers");
  console.log('ALL collection_customers:');
  console.log(cc);

  await conn.end();
}
checkAllCC().catch(e => console.error(e));
