import dotenv from 'dotenv';
dotenv.config({ path: './.env' });
import { pool } from '../src/config/db.js';

async function main() {
  const [rows] = await pool.query(`
    SELECT id, user_id, status, credit_manager_id, reviewed_by 
    FROM leads
    WHERE (
      status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED', 'SENT_TO_ACCOUNTS', 'REJECTED BY Sanjana Jha', 'REJECTED BY Ritik', 'AGREEMENT_SENT', 'ENACH_ACTIVE', 'VIDEO_KYC_SENT', 'DISBURSED')
      OR credit_manager_id IS NOT NULL
      OR reviewed_by LIKE '%Sanjana%'
      OR reviewed_by LIKE '%Ritik%'
      OR reviewed_by LIKE '%Credit Manager%'
    )
    AND status NOT IN ('New Lead', 'NEW_LEAD', 'new lead', 'Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'rejected by telecaller', 'rejected_by_fcu', 'Fraud Blacklisted')
    AND (status = 'rejected' OR status LIKE '%reject%')
  `);
  console.log('All rejected leads matching query:');
  console.table(rows);
  process.exit(0);
}
main();
