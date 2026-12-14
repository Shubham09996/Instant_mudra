const path = require('path');
const db = require(path.join(__dirname, '../server/dist/config/db.js')).default;

async function seedLeads() {
  console.log('Seeding demo leads & loans...');

  const leadsData = [
    {
      id: 101,
      user_id: 101,
      lead_number: 'LEAD-10101',
      application_no: 'APP-101-1',
      lead_reference_no: 'REF-10101',
      name: 'SHUBHAM GUPTA',
      mobile: '9650843194',
      email: 'shubhamgupta0996@gmail.com',
      pan_number: 'ABCDE1234F',
      monthly_income: 45000,
      requested_amount: 25000,
      approved_amount: 25000,
      disbursed_amount: 25000,
      loan_id: 'FS-LN-2026-001',
      status: 'DISBURSED',
      assigned_to: 7,
      source_reference: 'TC-TELE7',
      loan_purpose: 'Personal / Medical',
      cibil_score: 745,
      crif_score: 752,
      work_city: 'New Delhi',
      work_state: 'Delhi',
      tenure_days: 30,
      roi: 36,
      processing_fee: 1250,
      disbursement_date: '2026-11-10 10:30:00',
      repayment_date: '2026-12-10 23:59:59',
      repayment_amount: 27500
    },
    {
      id: 102,
      user_id: 102,
      lead_number: 'LEAD-10102',
      application_no: 'APP-102-1',
      lead_reference_no: 'REF-10102',
      name: 'HIMANSHU SHEKHAR PRAMANIK',
      mobile: '9088017558',
      email: 'himanshu@gmail.com',
      pan_number: 'PRMNK7890K',
      monthly_income: 60000,
      requested_amount: 35000,
      approved_amount: 35000,
      disbursed_amount: 35000,
      loan_id: 'FS-LN-2026-002',
      status: 'DISBURSED',
      assigned_to: 7,
      source_reference: 'TC-TELE7',
      loan_purpose: 'Home Improvement',
      cibil_score: 760,
      crif_score: 765,
      work_city: 'Kolkata',
      work_state: 'West Bengal',
      tenure_days: 30,
      roi: 36,
      processing_fee: 1750,
      disbursement_date: '2026-11-12 14:15:00',
      repayment_date: '2026-12-12 23:59:59',
      repayment_amount: 38500
    },
    {
      id: 103,
      user_id: 103,
      lead_number: 'LEAD-10103',
      application_no: 'APP-103-1',
      lead_reference_no: 'REF-10103',
      name: 'AMIT KUMAR VERMA',
      mobile: '9811223344',
      email: 'amit.verma@gmail.com',
      pan_number: 'VRMAA4567M',
      monthly_income: 38000,
      requested_amount: 20000,
      approved_amount: 20000,
      disbursed_amount: null,
      loan_id: 'FS-LN-2026-003',
      status: 'APPROVED',
      assigned_to: 7,
      source_reference: 'TC-TELE7',
      loan_purpose: 'Salary Advance',
      cibil_score: 720,
      crif_score: 725,
      work_city: 'Noida',
      work_state: 'Uttar Pradesh',
      tenure_days: 30,
      roi: 36,
      processing_fee: 1000
    },
    {
      id: 104,
      user_id: 104,
      lead_number: 'LEAD-10104',
      application_no: 'APP-104-1',
      lead_reference_no: 'REF-10104',
      name: 'PRIYA SHARMA',
      mobile: '9877112233',
      email: 'priya.sharma@gmail.com',
      pan_number: 'SHRMP9012N',
      monthly_income: 75000,
      requested_amount: 40000,
      approved_amount: 40000,
      disbursed_amount: null,
      loan_id: 'FS-LN-2026-004',
      status: 'IN REVIEW',
      assigned_to: 7,
      source_reference: 'TC-TELE7',
      loan_purpose: 'Education',
      cibil_score: 780,
      crif_score: 790,
      work_city: 'Mumbai',
      work_state: 'Maharashtra',
      tenure_days: 30,
      roi: 36,
      processing_fee: 2000
    },
    {
      id: 105,
      user_id: 105,
      lead_number: 'LEAD-10105',
      application_no: 'APP-105-1',
      lead_reference_no: 'REF-10105',
      name: 'ROHIT MEHTA',
      mobile: '9822334455',
      email: 'rohit.mehta@gmail.com',
      pan_number: 'MHTAR3456Q',
      monthly_income: 30000,
      requested_amount: 15000,
      approved_amount: 15000,
      disbursed_amount: null,
      loan_id: 'FS-LN-2026-005',
      status: 'PENDING',
      assigned_to: 7,
      source_reference: 'TC-TELE7',
      loan_purpose: 'Travel',
      cibil_score: 690,
      crif_score: 695,
      work_city: 'Bengaluru',
      work_state: 'Karnataka',
      tenure_days: 30,
      roi: 36,
      processing_fee: 750
    }
  ];

  for (const item of leadsData) {
    // 1. Upsert users
    await db.query(
      `INSERT INTO users (id, name, mobile_number, email, pan_number, monthly_income, city, state, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
       ON DUPLICATE KEY UPDATE name=VALUES(name), mobile_number=VALUES(mobile_number), email=VALUES(email)`,
      [item.user_id, item.name, item.mobile, item.email, item.pan_number, item.monthly_income, item.work_city, item.work_state]
    );

    // 2. Upsert leads
    await db.query(
      `INSERT INTO leads (
        id, user_id, lead_number, application_no, lead_reference_no,
        name, mobile, email, pan_number, monthly_income, requested_amount,
        approved_amount, disbursed_amount, loan_id, status, assigned_to,
        source_reference, loan_purpose, cibil_score, crif_score, work_city,
        work_state, tenure_days, roi, processing_fee, disbursement_date,
        repayment_date, repayment_amount
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?
      ) ON DUPLICATE KEY UPDATE
        name=VALUES(name), mobile=VALUES(mobile), email=VALUES(email),
        status=VALUES(status), assigned_to=VALUES(assigned_to),
        disbursed_amount=VALUES(disbursed_amount), loan_id=VALUES(loan_id),
        approved_amount=VALUES(approved_amount)`,
      [
        item.id, item.user_id, item.lead_number, item.application_no, item.lead_reference_no,
        item.name, item.mobile, item.email, item.pan_number, item.monthly_income, item.requested_amount,
        item.approved_amount, item.disbursed_amount, item.loan_id, item.status, item.assigned_to,
        item.source_reference, item.loan_purpose, item.cibil_score, item.crif_score, item.work_city,
        item.work_state, item.tenure_days, item.roi, item.processing_fee, item.disbursement_date || null,
        item.repayment_date || null, item.repayment_amount || null
      ]
    );

    // 3. Upsert loans for disbursed items
    if (item.status === 'DISBURSED') {
      await db.query(
        `INSERT INTO loans (
          id, loan_account_number, lead_id, user_id, principal_amount,
          interest_amount, fees_amount, total_payable, tenure_days,
          interest_rate, disbursement_date, maturity_date, status
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, 'ACTIVE'
        ) ON DUPLICATE KEY UPDATE
          principal_amount=VALUES(principal_amount),
          total_payable=VALUES(total_payable),
          status=VALUES(status)`,
        [
          item.id, item.loan_id, item.id, item.user_id, item.disbursed_amount,
          (item.repayment_amount - item.disbursed_amount - item.processing_fee),
          item.processing_fee, item.repayment_amount, item.tenure_days,
          item.roi, item.disbursement_date, item.repayment_date
        ]
      );
    }
  }

  // Also update existing lead 69 assigned_to = 7
  try {
    await db.query('UPDATE leads SET assigned_to = 7, source_reference = "TC-TELE7" WHERE id = 69');
  } catch (_) {}

  const [count] = await db.query('SELECT count(*) as total, sum(CASE WHEN status="DISBURSED" THEN 1 ELSE 0 END) as disbursed FROM leads');
  console.log('✅ Seeding complete! Total leads:', count[0].total, '| Disbursed leads:', count[0].disbursed);
  process.exit(0);
}

seedLeads().catch(err => {
  console.error('Error seeding leads:', err);
  process.exit(1);
});
