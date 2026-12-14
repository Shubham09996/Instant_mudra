const mysql = require('mysql2/promise');

async function fix() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  // Fix LN-LEAD-235212 (fresh loan) — fill NULL fields
  await conn.execute(`
    UPDATE loan_accounts
    SET
      loan_account_number = 'LN-LEAD-235212',
      lead_id = '465',
      user_id = '465',
      borrower = 'PRAGYANJYOTI KALITA',
      name = 'Borrower',
      phone = '9953216168',
      email = 'k.pragyan@yahoo.com',
      purpose = 'Personal Loan',
      status = 'CLOSED',
      updated_at = NOW()
    WHERE id = 'LN-LEAD-235212'
  `);
  console.log('Fixed LN-LEAD-235212 (fresh loan) — NULL fields updated ✓');

  // Final state
  const [final] = await conn.execute(
    "SELECT id, loan_account_number, lead_id, status FROM loan_accounts WHERE id LIKE '%235212%' ORDER BY id ASC"
  );
  console.log('\n=== FINAL STATE ===');
  final.forEach(r => console.log(`${r.id} | account_no: ${r.loan_account_number} | lead_id: ${r.lead_id} | status: ${r.status}`));

  await conn.end();
}

fix().catch(e => console.error('ERR:', e.message));
