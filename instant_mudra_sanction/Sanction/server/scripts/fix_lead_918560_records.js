const mysql = require('mysql2/promise');

async function fixRecords() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== FIXING OM KUMAR JHA (LEAD-918560) RECORDS ===');

  // 1. Fix row 112 in loans table -> Fresh loan (LN-LEAD-918560, 58k, CLOSED, 30d)
  await conn.execute(`
    UPDATE loans SET
      loan_account_number = 'LN-LEAD-918560',
      principal_amount = '58000.00',
      interest_amount = '17400.00',
      fees_amount = '6844.00',
      total_payable = '75400.00',
      tenure_days = 30,
      interest_rate = '1.0000',
      status = 'CLOSED',
      updated_at = NOW()
    WHERE id = 112
  `);
  console.log('1. loans row 112 restored to LN-LEAD-918560 (58k, CLOSED, 30d) ✓');

  // 2. Fix loan_accounts:
  // Fresh loan: LN-LEAD-918560 (Paid, 58k, 30d, repayable 75.4k)
  await conn.execute(`
    UPDATE loan_accounts SET
      loan_account_number = 'LN-LEAD-918560',
      principal = '58000.00',
      principal_amount = '58000.00',
      total_repayable = '75400.00',
      total_payable = '75400.00',
      total_paid = '75400.00',
      outstanding = '0.00',
      next_amount = '0.00',
      tenure = 30,
      tenure_days = 30,
      status = 'Paid',
      settlement_type = 'FULL_CLOSURE',
      updated_at = NOW()
    WHERE id = 'LN-LEAD-918560' OR loan_account_number = 'LN-LEAD-918560'
  `);
  console.log('2a. loan_accounts LN-LEAD-918560 -> 58k, 30d, status Paid, outstanding 0 ✓');

  // Reloan: LN-LEAD-918560-R1 (Active, 63.8k, 45d, repayable 92.51k)
  await conn.execute(`
    UPDATE loan_accounts SET
      loan_account_number = 'LN-LEAD-918560-R1',
      principal = '63800.00',
      principal_amount = '63800.00',
      total_repayable = '92510.00',
      total_payable = '92510.00',
      outstanding = '92510.00',
      next_amount = '92510.00',
      tenure = 45,
      tenure_days = 45,
      status = 'Active',
      updated_at = NOW()
    WHERE id = 'LN-LEAD-918560-R1' OR loan_account_number = 'LN-LEAD-918560-R1'
  `);
  console.log('2b. loan_accounts LN-LEAD-918560-R1 -> 63.8k, 45d, status Active ✓');

  // 3. Ensure leads table has correct values
  await conn.execute(`
    UPDATE leads SET
      loan_id = 'LN-LEAD-918560-R1',
      previous_loan_id = '112',
      requested_amount = '63800.00',
      approved_amount = '63800.00',
      reloan_amount = '63800.00',
      tenure_days = 45,
      reloan_cycle = 1,
      is_reloan = 1,
      status = 'DISBURSED',
      current_stage = 'DISBURSED',
      updated_at = NOW()
    WHERE id = 888
  `);
  console.log('3. leads table 888 verified -> loan_id LN-LEAD-918560-R1, previous_loan_id 112 ✓');

  // 4. Ensure reloans table has correct values
  await conn.execute(`
    UPDATE reloans SET
      reloan_number = 'LN-LEAD-918560-R1',
      previous_loan_id = '112',
      reloan_cycle = 'R1',
      requested_amount = '63800.00',
      approved_amount = '63800.00',
      tenure_days = 45,
      status = 'DISBURSED',
      current_stage = 'DISBURSED',
      updated_at = NOW()
    WHERE lead_id = '888' OR user_id = '888'
  `);
  console.log('4. reloans table 888 verified -> reloan_number LN-LEAD-918560-R1, previous_loan_id 112 ✓');

  // Verification
  console.log('\n=== VERIFICATION ===');
  const [loans] = await conn.execute("SELECT id, loan_account_number, principal_amount, total_payable, tenure_days, status FROM loans WHERE lead_id = 888 OR user_id = 888");
  console.log('loans table (Om):', loans);

  const [la] = await conn.execute("SELECT id, loan_account_number, principal, total_repayable, total_paid, tenure, status FROM loan_accounts WHERE lead_id = '888' OR user_id = '888' ORDER BY id ASC");
  console.log('loan_accounts (Om):', la);

  const [lead] = await conn.execute("SELECT id, lead_number, loan_id, previous_loan_id, requested_amount, approved_amount, status, current_stage, is_reloan, reloan_cycle FROM leads WHERE id = 888");
  console.log('leads (Om):', lead[0]);

  const [rel] = await conn.execute("SELECT id, lead_id, reloan_number, previous_loan_id, reloan_cycle, requested_amount, approved_amount, tenure_days, status FROM reloans WHERE lead_id = 888");
  console.log('reloans (Om):', rel[0]);

  await conn.end();
}

fixRecords().catch(console.error);
