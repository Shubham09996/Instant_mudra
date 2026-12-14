const mysql = require('mysql2/promise');
async function check() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== LOANS TABLE ===');
  const [loans] = await conn.execute("SELECT * FROM loans WHERE lead_id = 465 OR loan_account_number LIKE '%235212%'");
  console.log(loans);

  console.log('=== LOAN_ACCOUNTS TABLE ===');
  const [la] = await conn.execute("SELECT id, loan_account_number, lead_id, principal, principal_amount, total_payable, total_paid, status, created_at, updated_at FROM loan_accounts WHERE lead_id = 465 OR id LIKE '%235212%' OR loan_account_number LIKE '%235212%'");
  console.log(la);

  console.log('=== REPAYMENTS ===');
  const [cr] = await conn.execute("SELECT id, loan_id, user_id, amount, status FROM customer_repayments WHERE user_id = 465 OR loan_id LIKE '%235212%'");
  console.log('customer_repayments:', cr);

  const [lr] = await conn.execute("SELECT id, loan_id, user_id, amount, status FROM loan_repayments WHERE user_id = 465 OR loan_id LIKE '%235212%'");
  console.log('loan_repayments:', lr);

  await conn.end();
}
check().catch(e => console.error(e));
