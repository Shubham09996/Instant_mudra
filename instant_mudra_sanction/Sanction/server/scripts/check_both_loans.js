const mysql = require('mysql2/promise');

async function run() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306, user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}', database: 'salary_backend'
  });
  const [rows] = await conn.execute('SELECT id, loan_account_number, lead_id, user_id, principal_amount, total_payable, status FROM loans WHERE lead_id IN (465, 888) OR user_id IN (465, 888)');
  console.log('LOANS table for 465 & 888:', rows);
  await conn.end();
}
run().catch(console.error);
