const mysql = require('mysql2/promise');

async function checkOm() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('--- LEADS ---');
  const [leads] = await conn.execute(
    'SELECT id, lead_number, loan_id, status, current_stage, is_reloan, reloan_cycle, user_id FROM leads WHERE id = 888 OR lead_number = "LEAD-918560"'
  );
  console.log(leads);

  console.log('--- RELOANS ---');
  const [reloans] = await conn.execute(
    'SELECT id, lead_id, reloan_number, reloan_cycle, status, current_stage, user_id FROM reloans WHERE lead_id = 888 OR lead_id = (SELECT id FROM leads WHERE lead_number = "LEAD-918560")'
  );
  console.log(reloans);

  console.log('--- LOANS ---');
  const [loans] = await conn.execute(
    'SELECT id, loan_account_number, lead_id, user_id, status FROM loans WHERE lead_id = 888 OR loan_account_number LIKE "%918560%"'
  );
  console.log(loans);

  console.log('--- LOAN_ACCOUNTS ---');
  const [loanAccounts] = await conn.execute(
    'SELECT id, loan_account_number, lead_id, user_id, status FROM loan_accounts WHERE lead_id = 888 OR id LIKE "%918560%" OR loan_account_number LIKE "%918560%"'
  );
  console.log(loanAccounts);

  await conn.end();
}

checkOm().catch(e => console.error(e));
