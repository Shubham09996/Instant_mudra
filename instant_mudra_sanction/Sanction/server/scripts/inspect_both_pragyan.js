const mysql = require('mysql2/promise');
async function inspectBoth() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== loan_accounts rows ===');
  const [la] = await conn.execute("SELECT id, loan_account_number, principal, principal_amount, total_payable, total_paid, tenure, next_amount, status FROM loan_accounts WHERE id LIKE '%235212%' OR loan_account_number LIKE '%235212%'");
  console.log(la);

  console.log('\n=== loans table rows ===');
  const [l] = await conn.execute("SELECT id, loan_account_number, lead_id, principal_amount, total_payable, tenure_days, status FROM loans WHERE loan_account_number LIKE '%235212%' OR lead_id = 465");
  console.log(l);

  console.log('\n=== leads table row 465 ===');
  const [lead] = await conn.execute("SELECT id, lead_number, loan_id, approved_amount, requested_amount, status, current_stage FROM leads WHERE id = 465");
  console.log(lead[0]);

  console.log('\n=== reloans table row for 465 ===');
  const [rel] = await conn.execute("SELECT id, lead_id, reloan_number, reloan_cycle, requested_amount, approved_amount, tenure_days, status FROM reloans WHERE lead_id = 465");
  console.log(rel[0]);

  await conn.end();
}
inspectBoth().catch(e => console.error(e));
