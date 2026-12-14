const mysql = require('mysql2/promise');
async function inspectPragyan() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [cam] = await conn.execute("SELECT id, lead_id, loan_amount, loan_approved, loan_recommended, cam_data FROM cam_details WHERE lead_id = '465' OR lead_id = 'LEAD-235212'");
  console.log('CAM DETAILS:');
  cam.forEach(c => console.log(c.id, c.lead_id, 'approved:', c.loan_approved, 'recommended:', c.loan_recommended));

  const [la] = await conn.execute("SELECT id, loan_account_number, lead_id, principal, total_payable, total_paid, status, tenure, disbursed_on, due_date FROM loan_accounts WHERE lead_id = '465' OR user_id = '465'");
  console.log('LOAN ACCOUNTS:');
  console.log(JSON.stringify(la, null, 2));

  const [l] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, principal_amount, total_payable, status FROM loans WHERE lead_id = '465' OR user_id = '465'");
  console.log('LOANS:');
  console.log(JSON.stringify(l, null, 2));

  const [leads] = await conn.execute("SELECT id, lead_number, loan_id, status, is_reloan, reloan_cycle FROM leads WHERE id = 465");
  console.log('LEADS:', leads[0]);

  const [rel] = await conn.execute("SELECT id, lead_id, reloan_number, reloan_cycle, status, requested_amount, approved_amount FROM reloans WHERE lead_id = '465'");
  console.log('RELOANS:', rel);

  await conn.end();
}
inspectPragyan().catch(e => console.error(e));
