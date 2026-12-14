const mysql = require('mysql2/promise');

async function inspectCam() {
  const conn = await mysql.createConnection({
    host: '161.248.37.49',
    port: 3306,
    user: 'salary_salary',
    password: '.qUPfZV_2M0J9Yx}',
    database: 'salary_backend'
  });

  const [cams] = await conn.execute("SELECT * FROM cam_details WHERE lead_id = '888' OR lead_id = 'LEAD-918560' OR user_id = 888");
  console.log('cam_details:', cams.map(c => ({ id: c.id, lead_id: c.lead_id, loan_amount: c.loan_amount, loan_approved: c.loan_approved, net_disbursed_amount: c.net_disbursed_amount, tenure_days: c.tenure_days })));

  const [cc] = await conn.execute("SELECT * FROM credit_cam WHERE lead_id = '888' OR lead_id = 'LEAD-918560' OR user_id = 888");
  console.log('credit_cam:', cc.map(c => ({ id: c.id, lead_id: c.lead_id, loan_amount: c.loan_amount, loan_approved: c.loan_approved })));

  const [loans] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, principal_amount, total_payable, tenure_days, status FROM loans WHERE lead_id = 888 OR user_id = 888 OR loan_account_number LIKE '%918560%'");
  console.log('loans:', loans);

  const [la] = await conn.execute("SELECT id, loan_account_number, lead_id, user_id, principal, total_repayable, total_paid, tenure, status FROM loan_accounts WHERE lead_id = '888' OR user_id = '888' OR id LIKE '%918560%'");
  console.log('loan_accounts:', la);

  await conn.end();
}

inspectCam().catch(console.error);
