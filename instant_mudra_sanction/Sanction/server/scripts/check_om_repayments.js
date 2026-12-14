const mysql = require('mysql2/promise');

async function checkRepayments() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [cr] = await conn.execute("SELECT * FROM customer_repayments WHERE loan_id LIKE '%918560%'");
  console.log('customer_repayments:', cr);

  const [lr] = await conn.execute("SELECT * FROM loan_repayments WHERE loan_id LIKE '%918560%'");
  console.log('loan_repayments:', lr);

  await conn.end();
}

checkRepayments().catch(e => console.error(e));
