import pool from '../src/config/db.js';

async function testBackendModel() {
  try {
    // 1. Fetch registered FCU Officers
    const [officers] = await pool.query('SELECT id, name, email, role, status, current_status, last_login_at, created_at, updated_at FROM fcu_users ORDER BY id ASC');

    // 2. Fetch all strict FCU pipeline leads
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
      WHERE l.status IN ('Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'fcu_hold', 'FCU_APPROVED', 'fcu_approved', 'rejected_by_fcu', 'sent_to_credit', 'SENT_TO_CREDIT')
         OR l.current_stage = 'FCU'
         OR l.fcu_status IN ('HOLD', 'APPROVED', 'VERIFIED', 'FAILED', 'REJECTED')
         OR l.status = 'DISBURSED'
         OR (l.status LIKE '%reject%' AND (l.status = 'rejected_by_fcu' OR l.FC_agent = 'Kalam' OR l.reviewed_by = 'Kalam' OR l.fcu_assigned_to = 4))
      ORDER BY l.id DESC
    `);

    let sentToFcuCount = 0;
    let fcuHoldCount = 0;
    let fcuApprovedCount = 0;
    let disbursedCount = 0;
    let fcuRejectedCount = 0;

    const queue = cases.map(r => {
      const appNo = r.loan_id || r.application_number || `APP-${String(r.lead_db_id).padStart(4, '0')}`;
      const leadNo = r.lead_id || (r.user_id ? `GP-LEAD-${r.user_id}` : `GP-LEAD-${r.lead_db_id}`);
      const s = (r.lead_status || '').trim();
      const sLower = s.toLowerCase();
      const fcuSt = (r.fcu_status || '').toUpperCase().trim();
      const isKalam = (r.fcu_assigned_to === 4 || r.fcu_assigned_to === '4' || (r.FC_agent && r.FC_agent.toLowerCase().includes('kalam')) || (r.reviewed_by && r.reviewed_by.toLowerCase().includes('kalam')));
      const assignedOfficer = isKalam ? 'Kalam' : (r.FC_agent || r.reviewed_by || 'Kalam');

      let fcuCategory = 'SENT_TO_FCU';
      let stageDisplay = s;

      if (s === 'Sent to FCU' || s === 'sent_to_fcu' || (r.current_stage === 'FCU' && !sLower.includes('hold') && !sLower.includes('reject') && !sLower.includes('approv'))) {
        fcuCategory = 'SENT_TO_FCU';
        stageDisplay = 'Sent to FCU';
        sentToFcuCount++;
      } else if (s === 'FCU_HOLD' || s === 'fcu_hold' || s === 'hold' || fcuSt === 'HOLD' || (r.current_stage === 'FCU' && sLower.includes('hold'))) {
        fcuCategory = 'FCU_HOLD';
        stageDisplay = 'FCU Hold';
        fcuHoldCount++;
      } else if (s === 'DISBURSED' || sLower.includes('disburs')) {
        fcuCategory = 'DISBURSED';
        stageDisplay = 'Disbursed';
        disbursedCount++;
      } else if (s === 'FCU_APPROVED' || s === 'fcu_approved' || s === 'sent_to_credit' || s === 'SENT_TO_CREDIT' || fcuSt === 'APPROVED' || fcuSt === 'VERIFIED') {
        fcuCategory = 'FCU_APPROVED';
        stageDisplay = 'FCU Approved (Sent to Credit)';
        fcuApprovedCount++;
      } else if (s === 'rejected_by_fcu' || fcuSt === 'FAILED' || fcuSt === 'REJECTED' || (sLower.includes('reject') && (r.FC_agent === 'Kalam' || r.reviewed_by === 'Kalam' || r.fcu_assigned_to === 4))) {
        fcuCategory = 'FCU_REJECTED';
        stageDisplay = 'Rejected by FCU';
        fcuRejectedCount++;
      } else {
        fcuCategory = 'SENT_TO_FCU';
        sentToFcuCount++;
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
        stage: stageDisplay,
        rawStatus: s,
        currentStage: r.current_stage,
        fcuStatus: r.fcu_status || (fcuCategory === 'FCU_APPROVED' || fcuCategory === 'DISBURSED' ? 'VERIFIED' : fcuCategory === 'FCU_HOLD' ? 'HOLD' : fcuCategory === 'FCU_REJECTED' ? 'FAILED' : 'PENDING'),
        fcuCategory,
        fcuRemarks: r.fcu_remarks || `Status: ${s}`,
        category: (fcuCategory === 'FCU_APPROVED' || fcuCategory === 'DISBURSED') ? 'APPROVED' : fcuCategory === 'FCU_REJECTED' ? 'REJECTED' : 'PENDING',
        lastRemarks: r.fcu_remarks || `Status: ${s}`,
        createdAt: new Date(r.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        lastActivity: r.updated_at ? new Date(r.updated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '—'
      };
    });

    const currentlyInFcu = sentToFcuCount + fcuHoldCount;
    const passedLeads = fcuApprovedCount + disbursedCount;
    const totalCases = queue.length;
    const perfRate = totalCases > 0 ? Math.round((passedLeads / totalCases) * 100) : 0;

    // Build Roster
    const roster = officers.map(o => {
      const lastAct = o.last_login_at ? new Date(o.last_login_at) : new Date(o.created_at || Date.now());
      return {
        id: `EMP-FC${String(o.id).padStart(2, '0')}`,
        dbId: o.id,
        name: o.name || 'Kalam',
        role: o.role || 'FCU Reviewer',
        email: o.email || 'kalam@friendlysalary.com',
        phone: '—',
        status: o.status === 'active' ? 'Active' : 'Locked',
        presenceStatus: o.current_status || 'ONLINE',
        assigned: totalCases,
        toCredit: fcuApprovedCount,
        rejected: fcuRejectedCount,
        hold: fcuHoldCount,
        pending: sentToFcuCount,
        disbursed: disbursedCount,
        closed: passedLeads + fcuRejectedCount,
        perf: perfRate,
        lastActive: lastAct.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }),
        joined: new Date(o.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      };
    });

    const summary = {
      totalCases,
      currentlyInFcu,
      sentToFcu: sentToFcuCount,
      fcuHold: fcuHoldCount,
      passedLeads,
      fcuApproved: fcuApprovedCount,
      disbursed: disbursedCount,
      fcuRejected: fcuRejectedCount,
      perfRate,
      activeOfficers: roster.filter(r => r.status === 'Active').length
    };

    const leadMetrics = {
      totalLeads: totalCases,
      currentlyInFcu,
      passedLeads,
      fcuRejected: fcuRejectedCount,
      tabs: {
        allLeads: totalCases,
        currentlyInFcu,
        sentToFcu: sentToFcuCount,
        fcuHold: fcuHoldCount,
        fcuApproved: fcuApprovedCount,
        disbursed: disbursedCount,
        fcuRejected: fcuRejectedCount
      }
    };

    console.log('=== VERIFIED METRICS ===');
    console.log('Summary:', summary);
    console.log('LeadMetrics tabs:', leadMetrics.tabs);
    console.log('Roster:', roster);

  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}

testBackendModel();
