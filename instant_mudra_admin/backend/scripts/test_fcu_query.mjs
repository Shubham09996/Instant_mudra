import pool from '../src/config/db.js';

async function test() {
  const [rows] = await pool.query(`
    SELECT l.id, l.name, l.status, l.current_stage, l.reviewed_by
    FROM leads l
    LEFT JOIN panel_users pu_fcu ON (
      (pu_fcu.role = 'FCU' OR pu_fcu.role = 'FCU_OFFICER') AND 
      (l.reviewed_by = pu_fcu.name OR l.reviewed_by LIKE CONCAT('%', pu_fcu.name, '%') OR CAST(l.reviewed_by AS CHAR) = CAST(pu_fcu.id AS CHAR))
    )
    WHERE (
      l.status IN (
        'SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'FCU_REVIEW', 'FCU_SAMPLING_REQUIRED',
        'FCU_HOLD', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE', 'SENT_TO_FCU_BY_CREDIT',
        'FCU_APPROVED', 'SENT_TO_CREDIT_BY_FCU', 'FCU_REJECTED', 'REJECTED_BY_FCU'
      )
      OR l.current_stage = 'FCU'
      OR l.id IN (SELECT DISTINCT lead_id FROM fcu_panel_logs WHERE lead_id IS NOT NULL)
      OR (l.status IN ('REJECTED', 'FRAUD') AND (l.rejection_reason LIKE '%Fraud%' OR l.rejection_reason LIKE '%FCU%' OR l.rejected_by IN (SELECT name FROM panel_users WHERE role = 'FCU' OR role = 'FCU_OFFICER')))
      OR l.reviewed_by IN (SELECT name FROM panel_users WHERE role = 'FCU' OR role = 'FCU_OFFICER')
    )
    AND l.status NOT IN (
      'NEW', 'NEW_LEAD', 'PENDING',
      'ONBOARDING_PENDING', 'ONBOARDING_COMPLETED',
      'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED',
      'FOLLOW_UP', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER', 'BUSY', 'NUMBER_NOT_REACHABLE'
    )
    ORDER BY l.id DESC
  `);
  console.log('FCU cases count:', rows.length);
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
}

test();
