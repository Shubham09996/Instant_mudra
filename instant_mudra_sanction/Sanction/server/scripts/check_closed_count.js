const mysql = require('mysql2/promise');
async function inspectClosedLoans() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [rows] = await conn.execute("SELECT id, loan_account_number, lead_id, borrower, name, status, principal, total_payable, total_paid FROM loan_accounts WHERE status IN ('Closed', 'CLOSED', 'Settled', 'SETTLED', 'Paid', 'PAID')");
  console.log('TOTAL CLOSED/PAID LOAN_ACCOUNTS:', rows.length);
  rows.forEach(r => console.log(r.id, '|', r.loan_account_number, '|', r.borrower, '|', r.status));

  const [loansRows] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, status, principal_amount, total_payable FROM loans WHERE status IN ('Closed', 'CLOSED', 'Settled', 'SETTLED', 'Paid', 'PAID')");
  console.log('\nTOTAL CLOSED/PAID LOANS TABLE:', loansRows.length);
  loansRows.forEach(r => console.log(r.id, '|', r.loan_account_number, '|', r.user_id, '|', r.status));

  await conn.end();
}
inspectClosedLoans().catch(e => console.error(e));
