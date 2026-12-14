const mysql = require('mysql2/promise');
async function inspectClosed() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('--- LEADS ---');
  const [l] = await conn.execute("SELECT id, lead_number, status, current_stage, loan_id FROM leads WHERE id = 465 OR user_id = 465");
  console.log(l);

  console.log('--- RELOANS ---');
  const [rel] = await conn.execute("SELECT id, lead_id, reloan_number, reloan_cycle, status, current_stage FROM reloans WHERE lead_id = 465 OR user_id = 465");
  console.log(rel);

  console.log('--- LOANS ---');
  const [loans] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, status FROM loans WHERE lead_id = 465 OR user_id = 465 OR loan_account_number LIKE '%235212%'");
  console.log(loans);

  console.log('--- LOAN_ACCOUNTS ---');
  const [la] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, status, principal, total_payable, total_paid FROM loan_accounts WHERE lead_id = 465 OR user_id = 465 OR id LIKE '%235212%' OR loan_account_number LIKE '%235212%'");
  console.log(la);

  await conn.end();
}
inspectClosed().catch(e => console.error(e));
