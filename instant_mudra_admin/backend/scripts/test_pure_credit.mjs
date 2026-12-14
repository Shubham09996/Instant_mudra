import pool from '../src/config/db.js';

async function check() {
  const [cases] = await pool.query(`
    SELECT id, lead_number, name, status, current_stage, credit_manager_id, credit_assigned_to 
    FROM leads 
    WHERE (
      status IN (
        'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_FCU_BY_CREDIT', 'SENT_TO_CREDIT_BY_TELECALLER',
        'CREDIT_REVIEW', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_APPROVED', 'CREDIT_REJECTED', 'CREDIT_HOLD', 'HOLD',
        'PROCEED_TO_CAM', 'CAM_PENDING', 'CAM_SAVED', 'CAM_APPROVED',
        'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_APPROVED', 'SANCTION_REJECTED',
        'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'LOAN_AGREEMENT_SENT', 'LOAN_AGREEMENT_ACCEPTED',
        'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_REJECTED',
        'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACCEPTED', 'ENACH_ACTIVE', 'ENACH_FAILED',
        'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED', 'DISBURSED', 'FUNDS_TRANSFERRED'
      ) OR (
        status = 'REJECTED' AND current_stage = 'CREDIT'
      )
    )
    AND status NOT IN (
      'NEW', 'NEW_LEAD', 'PENDING',
      'ONBOARDING_PENDING', 'ONBOARDING_COMPLETED',
      'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED',
      'FOLLOW_UP', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER', 'BUSY', 'NUMBER_NOT_REACHABLE',
      'SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'FCU_APPROVED', 'FCU_REJECTED', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE'
    )
    ORDER BY id ASC
  `);

  console.log(`Found ${cases.length} pure Credit cases:`);
  cases.forEach(c => {
    console.log(`ID: ${c.id}, Num: ${c.lead_number}, Name: ${c.name}, Status: ${c.status}, Stage: ${c.current_stage}, CM: ${c.credit_manager_id}`);
  });

  process.exit(0);
}

check().catch(console.error);
