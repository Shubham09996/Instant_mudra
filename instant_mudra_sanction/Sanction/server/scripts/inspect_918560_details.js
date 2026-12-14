const mysql = require('mysql2/promise');

async function inspect() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [lead] = await conn.execute('SELECT * FROM leads WHERE lead_number = "LEAD-918560" OR id = 888');
  console.log('=== LEAD ===\n', JSON.stringify(lead, null, 2));

  const [reloans] = await conn.execute('SELECT * FROM reloans WHERE lead_id = 888 OR user_id = 888');
  console.log('=== RELOANS ===\n', JSON.stringify(reloans, null, 2));

  const [loans] = await conn.execute('SELECT * FROM loans WHERE lead_id = 888 OR user_id = 888 OR loan_account_number LIKE "%918560%"');
  console.log('=== LOANS ===\n', JSON.stringify(loans, null, 2));

  const [loanAccounts] = await conn.execute('SELECT * FROM loan_accounts WHERE lead_id = 888 OR user_id = 888 OR id LIKE "%918560%"');
  console.log('=== LOAN_ACCOUNTS ===\n', JSON.stringify(loanAccounts, null, 2));

  await conn.end();
}

inspect().catch(console.error);
