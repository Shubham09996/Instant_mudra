const mysql = require('mysql2/promise');

async function fixOmKumar() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('=== FIXING OM KUMAR JHA (lead 888 / LEAD-918560) ===');

  // 1. Update leads table: loan_id = 'LN-LEAD-918560-R1' (reloan)
  await conn.execute("UPDATE leads SET loan_id = 'LN-LEAD-918560-R1' WHERE id = 888");
  console.log('1. leads.loan_id -> LN-LEAD-918560-R1 ✓');

  // 2. Update reloans table: reloan_number = 'LN-LEAD-918560-R1'
  await conn.execute("UPDATE reloans SET reloan_number = 'LN-LEAD-918560-R1' WHERE lead_id = 888");
  console.log('2. reloans.reloan_number -> LN-LEAD-918560-R1 ✓');

  // 3. Update loans table (id 112 is the active reloan): loan_account_number = 'LN-LEAD-918560-R1'
  await conn.execute("UPDATE loans SET loan_account_number = 'LN-LEAD-918560-R1' WHERE id = 112");
  console.log('3. loans.loan_account_number -> LN-LEAD-918560-R1 ✓');

  // 4. Update/Insert in loan_accounts:
  // Fresh loan entry: LN-LEAD-918560 (CLOSED)
  // Check if LEAD-918560 exists in loan_accounts
  const [laOld] = await conn.execute("SELECT id FROM loan_accounts WHERE id = 'LEAD-918560'");
  if (laOld.length > 0) {
    await conn.execute(`
      UPDATE loan_accounts 
      SET id = 'LN-LEAD-918560',
          loan_account_number = 'LN-LEAD-918560',
          lead_id = '888',
          user_id = '888',
          borrower = 'OM KUMAR JHA',
          name = 'OM KUMAR JHA',
          status = 'CLOSED',
          updated_at = NOW()
      WHERE id = 'LEAD-918560'
    `);
    console.log('4a. loan_accounts fresh loan updated: LN-LEAD-918560 (CLOSED) ✓');
  } else {
    await conn.execute(`
      INSERT INTO loan_accounts 
        (id, loan_account_number, lead_id, user_id, borrower, name, status, created_at, updated_at)
      VALUES 
        ('LN-LEAD-918560', 'LN-LEAD-918560', '888', '888', 'OM KUMAR JHA', 'OM KUMAR JHA', 'CLOSED', NOW(), NOW())
      ON DUPLICATE KEY UPDATE status = 'CLOSED', updated_at = NOW()
    `);
    console.log('4a. loan_accounts fresh loan inserted: LN-LEAD-918560 (CLOSED) ✓');
  }

  // Reloan entry: LN-LEAD-918560-R1 (ACTIVE / DISBURSED)
  const [laR1] = await conn.execute("SELECT id FROM loan_accounts WHERE id = 'LN-LEAD-918560-R1'");
  if (laR1.length === 0) {
    await conn.execute(`
      INSERT INTO loan_accounts 
        (id, loan_account_number, lead_id, user_id, borrower, name, phone, email, purpose, principal, status, created_at, updated_at)
      VALUES 
        ('LN-LEAD-918560-R1', 'LN-LEAD-918560-R1', '888', '888', 'OM KUMAR JHA', 'OM KUMAR JHA', '8882746176', '', 'Personal Loan', '63800.00', 'ACTIVE', NOW(), NOW())
    `);
    console.log('4b. loan_accounts reloan inserted: LN-LEAD-918560-R1 (ACTIVE) ✓');
  } else {
    await conn.execute("UPDATE loan_accounts SET status = 'ACTIVE', updated_at = NOW() WHERE id = 'LN-LEAD-918560-R1'");
    console.log('4b. loan_accounts reloan already exists, status confirmed ACTIVE ✓');
  }

  // 5. Verify everything
  console.log('\n=== VERIFICATION ===');
  const [lead] = await conn.execute('SELECT id, lead_number, loan_id, status FROM leads WHERE id = 888');
  console.log('leads:', lead[0]);

  const [reloan] = await conn.execute('SELECT id, lead_id, reloan_number, reloan_cycle, status FROM reloans WHERE lead_id = 888');
  console.log('reloans:', reloan[0]);

  const [loan] = await conn.execute('SELECT id, loan_account_number, lead_id, status FROM loans WHERE lead_id = 888');
  console.log('loans:', loan[0]);

  const [las] = await conn.execute("SELECT id, loan_account_number, lead_id, status FROM loan_accounts WHERE lead_id = '888' ORDER BY id ASC");
  console.log('loan_accounts:', las);

  await conn.end();
}

fixOmKumar().catch(e => console.error(e));
