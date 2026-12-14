import dotenv from 'dotenv';
dotenv.config({ path: './.env' });
import { pool } from '../src/config/db.js';

async function main() {
  const [cases] = await pool.query(`
    SELECT 
      l.id as lead_pk,
      l.user_id,
      l.status as lead_status,
      l.credit_manager_id,
      l.reviewed_by
    FROM leads l
    WHERE (
      l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED', 'SENT_TO_ACCOUNTS', 'REJECTED BY Sanjana Jha', 'REJECTED BY Ritik', 'AGREEMENT_SENT', 'ENACH_ACTIVE', 'VIDEO_KYC_SENT', 'DISBURSED')
      OR l.credit_manager_id IS NOT NULL
      OR l.reviewed_by LIKE '%Sanjana%'
      OR l.reviewed_by LIKE '%Ritik%'
      OR l.reviewed_by LIKE '%Credit Manager%'
    )
    AND l.status NOT IN ('New Lead', 'NEW_LEAD', 'new lead', 'Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'rejected by telecaller', 'rejected_by_fcu', 'Fraud Blacklisted', 'rejected')
    ORDER BY l.id DESC
  `);
  console.log('Total cases count with generic rejected excluded:', cases.length);

  const sanjanaCases = cases.filter(c => !(c.credit_manager_id === 4 || (c.reviewed_by && c.reviewed_by.includes('Ritik') && !c.reviewed_by.includes('Sanjana'))));
  const ritikCases = cases.filter(c => c.credit_manager_id === 4 || (c.reviewed_by && c.reviewed_by.includes('Ritik') && !c.reviewed_by.includes('Sanjana')));

  console.log('Sanjana count:', sanjanaCases.length);
  console.log('Ritik count:', ritikCases.length);
  console.log('Total (Sanjana + Ritik):', sanjanaCases.length + ritikCases.length);

  process.exit(0);
}

main();
