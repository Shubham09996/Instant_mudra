import pool from '../src/config/db.js';

async function testLeadsOnlyFcu() {
  console.log('=== PURE LEADS TABLE BASED FCU STATS ===');

  // 1. All leads in `leads` table
  const [leads] = await pool.query(`
    SELECT 
      l.id,
      l.user_id,
      l.lead_id,
      l.loan_id,
      l.loan_applied,
      l.loan_purpose,
      l.FC_agent,
      l.reviewed_by,
      l.field_assigned_to,
      l.credit_manager_id,
      l.status,
      l.created_at,
      l.updated_at,
      u.mobile_number,
      u.application_number,
      p.full_name as customer_name,
      p.city,
      pan.pan_number,
      pan.is_verified as pan_verified,
      aadh.aadhaar_number,
      aadh.is_verified as aadhaar_verified,
      emp.company_name,
      emp.monthly_income
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN user_profiles p ON l.user_id = p.user_id
    LEFT JOIN pan_card_details pan ON l.user_id = pan.user_id
    LEFT JOIN aadhaar_card_details aadh ON l.user_id = aadh.user_id
    LEFT JOIN employment_details emp ON l.user_id = emp.user_id
    ORDER BY l.id DESC
  `);
  console.log('Total Leads:', leads.length);

  // 2. Summary stats exclusively from leads table
  const [[summary]] = await pool.query(`
    SELECT
      COUNT(*) as total_leads,
      SUM(CASE WHEN created_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN 1 ELSE 0 END) as mtd_leads,
      SUM(CASE WHEN created_at >= NOW() - INTERVAL 7 DAY THEN 1 ELSE 0 END) as last_7_days,
      SUM(CASE WHEN status IN ('sent_to_credit', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'VIDEO_KYC_APPROVED', 'approved') THEN 1 ELSE 0 END) as sent_to_credit,
      SUM(CASE WHEN status LIKE '%reject%' OR status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as rejected,
      SUM(CASE WHEN status LIKE '%hold%' OR status = 'FCU_HOLD' THEN 1 ELSE 0 END) as hold,
      SUM(CASE WHEN status IN ('New Lead', 'NEW_LEAD', 'Sent to FCU', 'sent_to_fcu') THEN 1 ELSE 0 END) as new_leads,
      SUM(CASE WHEN status = 'DISBURSED' THEN 1 ELSE 0 END) as disbursed_exact,
      SUM(CASE WHEN status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as fraud_exact,
      SUM(CASE WHEN status IN ('sent_to_credit', 'credit_hold') THEN 1 ELSE 0 END) as credit_team_exact
    FROM leads
  `);
  console.log('Pure Leads Summary:', summary);

  // 3. FCU Officers in leads table
  const [officers] = await pool.query(`
    SELECT id, name, email, status, created_at, last_login_at FROM fcu_users
  `);
  console.log('FCU Officers:', officers);

  process.exit(0);
}

testLeadsOnlyFcu().catch(e => {
  console.error(e);
  process.exit(1);
});
