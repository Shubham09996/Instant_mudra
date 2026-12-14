import pool from '../src/config/db.js';

async function main() {
  await pool.query('DELETE FROM cam_details WHERE lead_id = 9999').catch(() => {});
  await pool.query('DELETE FROM loans WHERE loan_account_number = "LN-LEAD-858102" OR lead_id = 9999').catch(() => {});
  await pool.query('DELETE FROM disbursements WHERE user_id = 3 AND amount = 22050').catch(() => {});
  await pool.query('DELETE FROM leads WHERE id = 9999 OR lead_number = "LEAD-858102"').catch(() => {});

  // Revert 1st lead back to active
  await pool.query('UPDATE leads SET status = "SENT_TO_CREDIT_BY_FCU", current_stage = "CREDIT" WHERE id = 3');
  await pool.query('UPDATE loans SET status = "ACTIVE" WHERE lead_id = 3');

  console.log('✅ Test Reloan R1 removed and restored original status for User 3!');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
