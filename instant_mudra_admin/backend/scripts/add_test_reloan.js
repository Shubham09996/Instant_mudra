import pool from '../src/config/db.js';

async function main() {
  // Check if test lead 9999 already exists and clean up
  await pool.query('DELETE FROM cam_details WHERE lead_id = 9999').catch(() => {});
  await pool.query('DELETE FROM loans WHERE loan_account_number = "LN-LEAD-858102" OR lead_id = 9999').catch(() => {});
  await pool.query('DELETE FROM disbursements WHERE user_id = 3 AND amount = 22050').catch(() => {});
  await pool.query('DELETE FROM leads WHERE id = 9999 OR lead_number = "LEAD-858102"').catch(() => {});

  // Mark 1st lead as CLOSED so it represents a successfully settled 1st cycle
  await pool.query('UPDATE leads SET status = "CLOSED", current_stage = "CLOSED" WHERE id = 3');
  await pool.query('UPDATE loans SET status = "CLOSED" WHERE lead_id = 3');

  // Insert 2nd Reloan Lead (Cycle 2 - Reloan R1)
  await pool.query(`
    INSERT INTO leads (
      id, lead_number, user_id, name, mobile, email, pan_number, 
      monthly_income, source, requested_amount, approved_amount, loan_purpose, 
      status, current_stage, is_reloan, reloan_cycle, created_at, updated_at
    ) VALUES (
      9999, 'LEAD-858102', 3, 'SHUBHAM GUPTA', '8287270925', 'shubhamgupta0996@gmail.com', 'EHMPG2091E',
      80000.00, 'Website', 25000.00, 25000.00, 'Personal Reloan',
      'DISBURSED', 'DISBURSED', 1, 'R1', '2026-09-26 10:00:00', '2026-09-26 10:30:00'
    )
  `);

  // Insert 2nd Loan in loans table
  await pool.query(`
    INSERT INTO loans (
      loan_account_number, lead_id, user_id, principal_amount, interest_amount, 
      fees_amount, total_payable, tenure_days, interest_rate, 
      disbursement_date, maturity_date, status, created_at, updated_at
    ) VALUES (
      'LN-LEAD-858102', 9999, 3, 25000.00, 7500.00, 
      2500.00, 32500.00, 30, '1.0000', 
      '2026-09-26 10:30:00', '2026-10-26 23:59:59', 'ACTIVE', '2026-09-26 10:30:00', NOW()
    )
  `);

  // Insert CAM details for Reloan
  await pool.query(`
    INSERT INTO cam_details (
      lead_id, user_id, net_disbursed_amount, processing_fee, gst_on_processing_fee, 
      roi_daily_percent, interest_amount, total_amount_payable, tenure_days
    ) VALUES (
      9999, 3, 22050.00, 2500.00, 450.00, 
      '1.0', 7500.00, 32500.00, 30
    )
  `);

  // Insert Disbursement record
  await pool.query(`
    INSERT INTO disbursements (
      user_id, amount, disbursed_at, created_at, updated_at
    ) VALUES (
      3, 22050.00, '2026-09-26 10:30:00', '2026-09-26 10:30:00', NOW()
    )
  `);

  console.log('✅ Test Reloan R1 inserted successfully for Shubham Gupta (User 3)!');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
