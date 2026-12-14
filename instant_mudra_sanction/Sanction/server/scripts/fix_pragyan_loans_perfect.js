const mysql = require('mysql2/promise');
async function fixLoansTable() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  // 1. Fix row 106 (LN-LEAD-235212, fresh loan) in loans table
  await conn.execute(`
    UPDATE loans SET 
      principal_amount = '100000.00',
      interest_amount = '7000.00',
      total_payable = '107000.00',
      tenure_days = 7,
      status = 'CLOSED',
      updated_at = NOW()
    WHERE id = 106 OR loan_account_number = 'LN-LEAD-235212'
  `);
  console.log('Fixed loans row 106 (LN-LEAD-235212) -> principal 100k, payable 107k, tenure 7d ✓');

  // 2. Check if LN-LEAD-235212-R1 exists in loans table
  const [existR1] = await conn.execute("SELECT id FROM loans WHERE loan_account_number = 'LN-LEAD-235212-R1'");
  if (existR1.length === 0) {
    await conn.execute(`
      INSERT INTO loans 
        (loan_account_number, lead_id, user_id, principal_amount, interest_amount, total_payable, tenure_days, interest_rate, status, disbursement_date, maturity_date, created_at, updated_at)
      VALUES 
        ('LN-LEAD-235212-R1', 465, 465, '125000.00', '30000.00', '155000.00', 24, '1.0000', 'ACTIVE', NOW(), DATE_ADD(NOW(), INTERVAL 24 DAY), NOW(), NOW())
    `);
    console.log('Inserted reloan in loans table: LN-LEAD-235212-R1 (ACTIVE) ✓');
  } else {
    await conn.execute(`
      UPDATE loans SET 
        principal_amount = '125000.00',
        total_payable = '155000.00',
        tenure_days = 24,
        status = 'ACTIVE',
        updated_at = NOW()
      WHERE loan_account_number = 'LN-LEAD-235212-R1'
    `);
    console.log('Updated reloan in loans table: LN-LEAD-235212-R1 (ACTIVE) ✓');
  }

  // 3. Fix next_amount in loan_accounts for LN-LEAD-235212
  await conn.execute(`
    UPDATE loan_accounts SET 
      principal = '100000.00',
      principal_amount = '100000.00',
      total_repayable = '107000.00',
      total_payable = '107000.00',
      total_paid = '107000.00',
      outstanding = '0.00',
      next_amount = '0.00',
      tenure = 7,
      status = 'Paid',
      settlement_type = 'FULL_CLOSURE',
      updated_at = NOW()
    WHERE id = 'LN-LEAD-235212'
  `);
  console.log('Fixed loan_accounts row LN-LEAD-235212 -> next_amount 0, total_repayable 107k ✓');

  // Verify
  const [allLoans] = await conn.execute("SELECT id, loan_account_number, principal_amount, total_payable, tenure_days, status FROM loans WHERE lead_id = 465");
  console.log('loans after fix:', allLoans);

  const [allLA] = await conn.execute("SELECT id, loan_account_number, principal, total_repayable, total_paid, next_amount, tenure, status FROM loan_accounts WHERE lead_id = 465");
  console.log('loan_accounts after fix:', allLA);

  await conn.end();
}
fixLoansTable().catch(e => console.error(e));
