const mysql = require('mysql2/promise');
async function inspect() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== ALL LOANS FOR 465 / 235212 ===');
  const [loans] = await conn.execute("SELECT * FROM loans WHERE lead_id = 465 OR user_id = 465 OR loan_account_number LIKE '%235212%'");
  console.log('loans:', JSON.stringify(loans, null, 2));

  console.log('=== ALL LOAN_ACCOUNTS FOR 465 / 235212 ===');
  const [la] = await conn.execute("SELECT * FROM loan_accounts WHERE lead_id = 465 OR user_id = 465 OR id LIKE '%235212%' OR loan_account_number LIKE '%235212%'");
  console.log('loan_accounts:', JSON.stringify(la, null, 2));

  await conn.end();
}
inspect().catch(e => console.error(e));
