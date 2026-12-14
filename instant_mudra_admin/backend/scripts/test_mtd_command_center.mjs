import pool from '../src/config/db.js';
import { safeQuery } from '../src/config/db.js';

async function testMtdFcu() {
  const officers = await safeQuery('SELECT id, name, email, status, last_login_at, created_at FROM fcu_users ORDER BY id ASC');

  const fcuLeadStats = await safeQuery(`
    SELECT 
      FC_agent,
      COUNT(*) as total_assigned,
      SUM(CASE WHEN status IN ('sent_to_credit', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'VIDEO_KYC_APPROVED', 'approved') THEN 1 ELSE 0 END) as closed_cases,
      SUM(CASE WHEN field_assigned_to IS NOT NULL AND field_assigned_to != '' THEN 1 ELSE 0 END) as field_cases,
      SUM(CASE WHEN status LIKE '%reject%' OR status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as rejected_cases,
      SUM(CASE WHEN status LIKE '%hold%' OR status = 'FCU_HOLD' THEN 1 ELSE 0 END) as hold_cases
    FROM leads
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01') AND FC_agent IS NOT NULL AND FC_agent != ''
    GROUP BY FC_agent
  `);

  console.log('FCU Lead Stats (MTD 170):', fcuLeadStats);

  const cases = await safeQuery(`
    SELECT 
      l.id as lead_db_id,
      l.lead_id,
      l.user_id,
      l.loan_id,
      l.loan_applied,
      l.loan_purpose,
      l.status as lead_status,
      l.FC_agent,
      l.reviewed_by,
      l.field_assigned_to,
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
    WHERE l.created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY l.id DESC
  `);

  console.log('Total Cases in Queue (MTD):', cases.length);

  const kalamCases = cases.filter(c => c.FC_agent === 'Kalam').length;
  const unassignedCases = cases.filter(c => !c.FC_agent).length;
  console.log('Kalam Cases in 170:', kalamCases);
  console.log('Unassigned Cases in 170:', unassignedCases);
  console.log('Sum:', kalamCases + unassignedCases);

  process.exit(0);
}

testMtdFcu().catch(console.error);
