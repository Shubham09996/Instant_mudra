const mysql = require('mysql2/promise');
async function verify() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== PRAGYANJYOTI KALITA (lead 465 / LEAD-235212) ===');
  const [la] = await conn.execute("SELECT id, loan_account_number, principal, total_repayable, total_paid, outstanding, tenure, disbursed_on, due_date, status, settlement_type FROM loan_accounts WHERE id LIKE '%235212%' OR loan_account_number LIKE '%235212%' ORDER BY id ASC");
  console.log('loan_accounts:', la);

  const [loans] = await conn.execute("SELECT id, loan_account_number, lead_id, principal_amount, total_payable, tenure_days, status FROM loans WHERE loan_account_number LIKE '%235212%'");
  console.log('loans:', loans);

  const [rep] = await conn.execute("SELECT id, loan_id, amount, status FROM customer_repayments WHERE user_id = 465 OR loan_id LIKE '%235212%'");
  console.log('customer_repayments:', rep);

  console.log('\n=== OM KUMAR JHA (lead 888 / LEAD-918560) ===');
  const [laOm] = await conn.execute("SELECT id, loan_account_number, principal, total_repayable, total_paid, outstanding, status FROM loan_accounts WHERE id LIKE '%918560%' OR loan_account_number LIKE '%918560%' ORDER BY id ASC");
  console.log('loan_accounts (Om):', laOm);

  const [loansOm] = await conn.execute("SELECT id, loan_account_number, lead_id, principal_amount, total_payable, status FROM loans WHERE loan_account_number LIKE '%918560%'");
  console.log('loans (Om):', loansOm);

  // Total closed loans across entire panel
  const [closedCount] = await conn.execute("SELECT COUNT(*) as count FROM loan_accounts WHERE status IN ('Paid', 'PAID', 'Closed', 'CLOSED', 'Settled', 'SETTLED')");
  console.log('\nTotal Closed Loans across panel:', closedCount[0].count);

  await conn.end();
}
verify().catch(e => console.error(e));
