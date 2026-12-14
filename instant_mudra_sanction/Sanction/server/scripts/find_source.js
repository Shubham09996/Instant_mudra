const mysql = require('mysql2/promise');
async function findSource() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49', port: 3306,
    user: 'salary_salary', password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  console.log('1. Check loan_accounts where id = "LN-LEAD-235212":');
  const [la1] = await conn.execute("SELECT * FROM loan_accounts WHERE id = 'LN-LEAD-235212'");
  console.log(la1[0]);

  console.log('\n2. Check loans where id = 106:');
  const [l106] = await conn.execute("SELECT * FROM loans WHERE id = 106");
  console.log(l106[0]);

  console.log('\n3. Check leads where id = 465:');
  const [lead465] = await conn.execute("SELECT id, loan_id, requested_amount, approved_amount, loan_amount FROM leads WHERE id = 465");
  console.log(lead465[0]);

  console.log('\n4. Check reloans where lead_id = 465:');
  const [rel465] = await conn.execute("SELECT * FROM reloans WHERE lead_id = 465");
  console.log(rel465[0]);

  await conn.end();
}
findSource().catch(e => console.error(e));
