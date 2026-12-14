import pool from '../src/config/db.js';

async function testGetFcuCommandCenter() {
  try {
    // 1. Fetch registered FCU Officers
    const [officers] = await pool.query('SELECT id, name, email, status, current_status, last_login_at, created_at FROM fcu_users ORDER BY id ASC');

    // 2. Fetch all FCU / Kalam leads
    const [cases] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        l.lead_id,
        l.user_id,
        l.loan_id,
        l.loan_applied,
        l.loan_purpose,
        l.status as lead_status,
        l.current_stage,
        l.FC_agent,
        l.reviewed_by,
        l.fcu_assigned_to,
        l.fcu_assigned_at,
        l.fcu_status,
        l.fcu_remarks,
        l.credit_assigned_to,
        l.credit_status,
        l.field_assigned_to,
        l.cibil_score,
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
      WHERE l.fcu_assigned_to = 4 
         OR l.fcu_assigned_to = '4'
         OR l.FC_agent LIKE '%kalam%' 
         OR l.reviewed_by LIKE '%kalam%'
         OR l.fcu_status IS NOT NULL
         OR l.current_stage = 'FCU'
         OR l.status IN ('Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'FCU_APPROVED', 'rejected_by_fcu', 'sent_to_credit', 'Fraud Blacklisted')
      ORDER BY l.id DESC
    `);

    // Categorize
    const queue = cases.map(r => {
      const appNo = r.loan_id || r.application_number || `APP-${String(r.lead_db_id).padStart(4, '0')}`;
      const leadNo = r.lead_id || (r.user_id ? `GP-LEAD-${r.user_id}` : `GP-LEAD-${r.lead_db_id}`);
      const stageRaw = r.lead_status || 'Sent to FCU';
      const fcuSt = (r.fcu_status || '').toUpperCase().trim();
      const stLower = stageRaw.toLowerCase();
      const isKalam = (r.fcu_assigned_to === 4 || r.fcu_assigned_to === '4' || (r.FC_agent && r.FC_agent.toLowerCase().includes('kalam')) || (r.reviewed_by && r.reviewed_by.toLowerCase().includes('kalam')));
      const assignedOfficer = isKalam ? 'Kalam' : (r.FC_agent || r.reviewed_by || 'Kalam');

      let fcuCategory = 'APPLICATIONS';
      if (stLower.includes('disburs') || stageRaw === 'DISBURSED') {
        fcuCategory = 'DISBURSED';
      } else if (stLower.includes('reject') || stageRaw === 'Fraud Blacklisted' || fcuSt === 'FAILED' || fcuSt === 'REJECTED') {
        fcuCategory = 'REJECTED';
      } else if (stageRaw === 'FCU_HOLD' || fcuSt === 'HOLD' || (stLower.includes('hold') && r.current_stage === 'FCU')) {
        fcuCategory = 'FCU_HOLD';
      } else if (fcuSt === 'APPROVED' || fcuSt === 'VERIFIED' || stageRaw === 'FCU_APPROVED' || stageRaw === 'sent_to_credit' || (r.current_stage === 'CREDIT' && (fcuSt === 'VERIFIED' || fcuSt === 'APPROVED'))) {
        fcuCategory = 'FCU_APPROVED';
      } else if (r.current_stage === 'CREDIT' || stageRaw === 'credit_hold' || stageRaw === 'SENT_TO_ACCOUNTS' || stageRaw === 'VIDEO_KYC_SENT' || stageRaw === 'ENACH_ACTIVE') {
        fcuCategory = 'CREDIT_TEAM';
      } else {
        fcuCategory = 'APPLICATIONS';
      }

      return {
        workflowId: r.lead_db_id,
        applicationId: r.lead_db_id,
        appNumber: appNo,
        userId: r.user_id,
        leadNumber: leadNo,
        name: r.customer_name || `Applicant ${r.mobile_number || r.lead_db_id}`,
        mobile: r.mobile_number || '—',
        city: r.city || 'Delhi / NCR',
        pan: r.pan_number || '—',
        panVerified: Boolean(r.pan_verified || r.pan_number),
        aadhaar: r.aadhaar_number ? `XXXX-XXXX-${r.aadhaar_number.slice(-4)}` : '—',
        aadhaarVerified: Boolean(r.aadhaar_verified || r.aadhaar_number),
        employer: r.company_name || 'Self Employed',
        salary: Number(r.monthly_income || 0),
        loanAmount: Number(r.loan_applied || 0),
        cibilScore: r.cibil_score || null,
        fieldStatus: r.field_assigned_to || 'Waived / Digital KYC',
        reviewedBy: assignedOfficer,
        officerName: assignedOfficer,
        stage: stageRaw,
        rawStatus: stageRaw,
        currentStage: r.current_stage,
        fcuStatus: r.fcu_status || (fcuCategory === 'FCU_APPROVED' ? 'VERIFIED' : fcuCategory === 'FCU_HOLD' ? 'HOLD' : fcuCategory === 'REJECTED' ? 'FAILED' : 'PENDING'),
        fcuCategory,
        fcuRemarks: r.fcu_remarks || `Status: ${stageRaw}`,
        category: ['sent_to_credit', 'SENT_TO_CREDIT', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'FCU_APPROVED'].includes(stageRaw) ? 'APPROVED' : stLower.includes('reject') ? 'REJECTED' : 'PENDING',
        createdAt: new Date(r.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        lastActivity: r.updated_at ? new Date(r.updated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '—'
      };
    });

    const kalamCases = queue.filter(q => q.officerName.toLowerCase().includes('kalam'));
    const appsCount = queue.filter(q => q.fcuCategory === 'APPLICATIONS').length;
    const holdCount = queue.filter(q => q.fcuCategory === 'FCU_HOLD').length;
    const approvedCount = queue.filter(q => q.fcuCategory === 'FCU_APPROVED').length;
    const creditTeamCount = queue.filter(q => q.fcuCategory === 'CREDIT_TEAM' || q.fcuCategory === 'FCU_APPROVED').length;
    const disbursedCount = queue.filter(q => q.fcuCategory === 'DISBURSED').length;
    const rejectedCount = queue.filter(q => q.fcuCategory === 'REJECTED').length;
    const fraudCount = queue.filter(q => q.stage === 'Fraud Blacklisted' || q.stage === 'rejected_by_fcu').length;

    console.log('Result Stats:');
    console.log({
      totalQueue: queue.length,
      kalamAssigned: kalamCases.length,
      appsCount,
      holdCount,
      approvedCount,
      creditTeamCount,
      disbursedCount,
      rejectedCount,
      fraudCount
    });

  } catch (e) {
    console.error(e);
  } finally {
    process.exit(0);
  }
}

testGetFcuCommandCenter();
