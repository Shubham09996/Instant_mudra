const mysql = require('mysql2/promise');

async function check() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== OM KUMAR JHA (lead 888 / LEAD-918560) ===');
  const [lead] = await conn.execute(
    'SELECT id, lead_number, loan_id, status, current_stage, is_reloan, reloan_cycle FROM leads WHERE id = 888'
  );
  console.log('leads:', JSON.stringify(lead[0], null, 2));

  const [reloans] = await conn.execute(
    'SELECT id, reloan_number, reloan_cycle, status, current_stage FROM reloans WHERE lead_id = 888 ORDER BY id ASC'
  );
  console.log('reloans:', JSON.stringify(reloans, null, 2));

  const [loanAcc] = await conn.execute(
    "SELECT id, loan_account_number, lead_id, status FROM loan_accounts WHERE id LIKE '%918560%' OR loan_account_number LIKE '%918560%' ORDER BY id ASC"
  );
  console.log('loan_accounts:', JSON.stringify(loanAcc, null, 2));

  // Also check loan_accounts by lead_id=888
  const [loanAcc2] = await conn.execute(
    "SELECT id, loan_account_number, lead_id, status FROM loan_accounts WHERE lead_id = '888' ORDER BY id ASC"
  );
  console.log('loan_accounts (lead_id=888):', JSON.stringify(loanAcc2, null, 2));

  await conn.end();
}

check().catch(e => console.error('ERR:', e.message));
