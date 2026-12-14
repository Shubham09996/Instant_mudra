import pool from '../src/config/db.js';

async function test() {
  try {
    // 1. Hold Cases:
    const [holds] = await pool.query(`
      SELECT 
        l.id as id,
        l.id as lead_id,
        l.lead_number,
        l.name as customer_name,
        l.mobile,
        l.status as lead_status,
        l.credit_status,
        l.sanction_status,
        l.requested_amount,
        l.approved_amount,
        COALESCE(l.notes, l.rejection_reason, 'Case on operational hold') as hold_reason,
        l.updated_at,
        l.created_at,
        u.name as telecaller_name,
        cu.name as credit_name,
        su.name as sanction_name,
        CASE 
          WHEN l.status LIKE '%CREDIT%' OR l.credit_status = 'HOLD' THEN 'Credit Underwriting'
          WHEN l.status LIKE '%SANCTION%' OR l.sanction_status = 'HOLD' THEN 'Sanction Panel'
          WHEN l.status LIKE '%TELECALLER%' THEN 'Telecalling Team'
          WHEN l.status LIKE '%DISBURSAL%' OR l.status LIKE '%ACCOUNT%' THEN 'Accounts & Disbursal'
          ELSE 'Operations / LOS'
        END as panel_source,
        COALESCE(cu.name, su.name, u.name, 'Admin') as officer_name
      FROM leads l
      LEFT JOIN panel_users u ON l.assigned_to = u.id
      LEFT JOIN panel_users cu ON l.credit_assigned_to = cu.id
      LEFT JOIN panel_users su ON l.sanction_assigned_to = su.id
      WHERE l.status LIKE '%HOLD%' 
         OR l.credit_status = 'HOLD' 
         OR l.sanction_status = 'HOLD'
         OR l.notes LIKE '%HOLD%'
      ORDER BY l.updated_at DESC
    `);

    // 2. Scheduled Follow-ups
    const [tcFollowups] = await pool.query(`
      SELECT 
        CONCAT('TC-', tf.id) as id,
        'Telecaller' as panel,
        tf.user_id,
        l.id as lead_id,
        COALESCE(l.lead_number, CONCAT('LEAD-', l.id), CONCAT('USR-', tf.user_id)) as lead_number,
        COALESCE(l.name, u.name, 'Customer') as customer_name,
        COALESCE(l.mobile, u.mobile_number, u.phone, '') as mobile,
        l.requested_amount,
        l.status as lead_status,
        tf.followed_by as officer_name,
        'Telecaller' as officer_role,
        tf.scheduled_on as followup_time,
        tf.mode,
        tf.note as remarks,
        'Customer Callback' as purpose,
        'HIGH' as priority,
        tf.status,
        tf.created_at,
        tf.updated_at
      FROM telecaller_follow_ups tf
      LEFT JOIN users u ON tf.user_id = u.id
      LEFT JOIN leads l ON l.user_id = tf.user_id OR l.id = tf.user_id
      ORDER BY tf.scheduled_on DESC
    `);

    const [leadFollowups] = await pool.query(`
      SELECT 
        CONCAT('CR-', f.id) as id,
        'Credit' as panel,
        f.user_id,
        f.lead_id,
        COALESCE(l.lead_number, f.lead_number, CONCAT('LEAD-', f.lead_id)) as lead_number,
        COALESCE(l.name, u.name, 'Customer') as customer_name,
        COALESCE(l.mobile, u.mobile_number, u.phone, '') as mobile,
        l.requested_amount,
        l.status as lead_status,
        f.officer_name,
        f.officer_role,
        f.followup_time,
        'CALL' as mode,
        f.remarks,
        f.purpose,
        f.priority,
        f.status,
        f.created_at,
        f.updated_at
      FROM lead_followups f
      LEFT JOIN leads l ON f.lead_id = l.id
      LEFT JOIN users u ON f.user_id = u.id
      ORDER BY f.followup_time DESC
    `);

    const allFollowups = [...leadFollowups, ...tcFollowups].sort((a, b) => new Date(b.followup_time) - new Date(a.followup_time));

    // 3. Customer Document Required
    const [rejDocs] = await pool.query(`
      SELECT 
        CONCAT('REJ-', cd.id) as id,
        cd.id as doc_id,
        cd.user_id,
        cd.lead_id,
        IF(cd.lead_id LIKE 'LEAD-%', cd.lead_id, COALESCE(l.lead_number, CONCAT('LEAD-', cd.lead_id))) as lead_number,
        COALESCE(l.name, u.name, 'Applicant') as customer_name,
        COALESCE(l.mobile, u.mobile_number, u.phone, '') as mobile,
        cd.doc_type,
        cd.file_name,
        cd.panel_verification_status as upload_status,
        cd.rejection_reason as reason,
        cd.created_at,
        'REUPLOAD_REQUIRED' as requirement_type
      FROM customer_documents cd
      LEFT JOIN leads l ON cd.lead_id = l.id
      LEFT JOIN users u ON cd.user_id = u.id
      WHERE cd.panel_verification_status = 'REJECTED'
      ORDER BY cd.id DESC
    `);

    const [onboardingPending] = await pool.query(`
      SELECT 
        CONCAT('ONB-', l.id) as id,
        NULL as doc_id,
        l.user_id,
        l.id as lead_id,
        l.lead_number,
        l.name as customer_name,
        l.mobile,
        'KYC & Income Documents' as doc_type,
        NULL as file_name,
        'PENDING_UPLOAD' as upload_status,
        'Customer initial registration done, documents not submitted yet' as reason,
        l.created_at,
        'ONBOARDING_INCOMPLETE' as requirement_type
      FROM leads l
      WHERE l.status IN ('ONBOARDING_PENDING', 'DOCUMENT_PENDING', 'DOCS_REQUIRED')
      ORDER BY l.id DESC
    `);

    const [creditDocReqs] = await pool.query(`
      SELECT 
        CONCAT('REQ-', cdr.id) as id,
        cdr.id as request_id,
        cdr.user_id,
        cdr.lead_id,
        COALESCE(l.lead_number, CONCAT('LEAD-', cdr.lead_id)) as lead_number,
        COALESCE(cdr.customer_name, l.name, 'Customer') as customer_name,
        COALESCE(cdr.customer_phone, l.mobile, '') as mobile,
        cdr.requested_documents as doc_type,
        cdr.token,
        cdr.status as upload_status,
        'Specific Document Upload Link Sent to Customer' as reason,
        cdr.created_at,
        cdr.expires_at,
        'DIRECT_REQUEST' as requirement_type
      FROM credit_document_requests cdr
      LEFT JOIN leads l ON cdr.lead_id = l.id
      ORDER BY cdr.id DESC
    `);

    const allDocRequests = [...creditDocReqs, ...rejDocs, ...onboardingPending];

    const summary = {
      totalHolds: holds.length,
      totalFollowups: allFollowups.length,
      pendingFollowups: allFollowups.filter(f => f.status === 'PENDING').length,
      dueFollowups: allFollowups.filter(f => f.status === 'PENDING' && new Date(f.followup_time) <= new Date()).length,
      todayFollowups: allFollowups.filter(f => f.status === 'PENDING' && new Date(f.followup_time).toDateString() === new Date().toDateString()).length,
      totalDocsRequired: allDocRequests.length,
      rejectedDocsCount: rejDocs.length,
      onboardingPendingCount: onboardingPending.length,
      creditDocRequestsCount: creditDocReqs.length
    };

    console.log('LIVE SUMMARY RESULT:', summary);
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

test();
