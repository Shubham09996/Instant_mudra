import pool from '../config/db.js';

export const applicationModel = {
  async getAllApplications({ page = 1, limit = 50, stage = 'all', search = '', branchId = null } = {}) {
    const offset = (page - 1) * limit;
    let query = `
      SELECT 
        l.id,
        l.lead_number,
        l.user_id,
        l.name as lead_name,
        l.mobile as lead_mobile,
        l.email as lead_email,
        l.requested_amount,
        l.approved_amount,
        l.loan_purpose,
        l.existing_loan,
        l.status,
        l.current_stage,
        l.assigned_to,
        l.credit_assigned_to,
        l.credit_manager_id,
        l.branch_id,
        l.reviewed_by,
        l.created_at,
        l.cibil_score,
        b.name as branch_name,
        b.code as branch_code,
        u.name as user_name,
        u.mobile_number as user_mobile,
        u.email as user_email,
        pu_tc.name as telecaller_name,
        pu_cm.name as credit_manager_name,
        pu_tl.name as team_leader_name,
        pu_bm.name as branch_manager_name,
        pu_sa.name as sanction_officer_name,
        crd.cibil_score as bureau_cibil_score,
        crd.ai_score_interpretation as cibil_grade,
        crd.experian_score,
        crd.crif_score
      FROM leads l
      LEFT JOIN branches b ON b.id = l.branch_id
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN panel_users pu_tc ON l.assigned_to = pu_tc.id
      LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), l.credit_manager_id))
      LEFT JOIN panel_users pu_tl ON (pu_tl.id = l.team_leader_id)
      LEFT JOIN panel_users pu_bm ON (pu_bm.id = l.branch_manager_id OR (l.branch_manager_id IS NULL AND pu_bm.branch_id = l.branch_id AND pu_bm.role = 'BRANCH_MANAGER'))
      LEFT JOIN panel_users pu_sa ON (pu_sa.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), l.sanction_manager_id))
      LEFT JOIN credit_report_details crd ON (l.user_id = crd.user_id OR l.id = crd.lead_id)
    `;

    const params = [];
    const conditions = [];

    if (branchId) {
      conditions.push('l.branch_id = ?');
      params.push(Number(branchId));
    }

    if (search) {
      conditions.push('(l.mobile LIKE ? OR l.name LIKE ? OR l.lead_number LIKE ? OR u.mobile_number LIKE ? OR u.name LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s, s, s);
    }

    if (stage && stage !== 'all') {
      conditions.push('(l.status LIKE ? OR l.current_stage LIKE ?)');
      params.push(`%${stage}%`, `%${stage}%`);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')} `;
    }

    query += ` ORDER BY l.id DESC LIMIT ? OFFSET ? `;
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const [rows] = await pool.query(query, params);

    const countSql = branchId ? 'SELECT COUNT(*) as total FROM leads WHERE branch_id = ?' : 'SELECT COUNT(*) as total FROM leads';
    const countParams = branchId ? [Number(branchId)] : [];
    const [countResult] = await pool.query(countSql, countParams);

    return {
      data: rows.map(r => {
        const rawScore = r.cibil_score || r.bureau_cibil_score || r.experian_score || r.crif_score;
        let cibil = '—';
        let grade = 'Not Generated';
        if (rawScore !== null && rawScore !== undefined && String(rawScore).trim() !== '') {
          const numScore = Number(rawScore);
          if (numScore > 0) {
            cibil = String(numScore);
            grade = r.cibil_grade || (numScore >= 750 ? 'Excellent' : numScore >= 700 ? 'Good' : numScore >= 600 ? 'Fair' : 'High Risk');
          } else if (numScore === -1 || String(rawScore).trim() === '-1') {
            cibil = 'NTC (-1)';
            grade = 'New to Credit';
          }
        }

        const stageFormatted = 
          r.status === 'SENT_TO_FCU' ? 'FCU Check' :
          r.status === 'FCU_APPROVED' || r.status === 'SENT_TO_CREDIT' ? 'Credit Underwriting' :
          r.status === 'DISBURSED' ? 'Disbursed' :
          r.status === 'REJECTED' ? 'Rejected' :
          r.status === 'SANCTION_ACCEPTED' ? 'Sanction Accepted' :
          r.status === 'AGREEMENT_ACCEPTED' ? 'Agreement Accepted' :
          'Telecalling';

        return {
          id: r.lead_number || `APP-${String(r.id).padStart(4, '0')}`,
          dbId: r.id,
          userId: r.user_id || r.id,
          customer: r.lead_name || r.user_name || `Applicant ${r.lead_mobile || r.user_mobile || r.id}`,
          mobile: r.lead_mobile || r.user_mobile || '—',
          product: r.loan_purpose ? String(r.loan_purpose).replace(/_/g, ' ').toUpperCase() : 'Flexi Payday',
          amount: Number(r.approved_amount || r.requested_amount || 0),
          stage: stageFormatted,
          assigned: r.telecaller_name || r.credit_manager_name || 'Unassigned',
          officers: {
            rm: r.telecaller_name || 'Unassigned',
            credit: r.credit_manager_name || 'Unassigned',
            teamLeader: r.team_leader_name || 'Unassigned',
            manager: r.branch_manager_name || 'Unassigned',
            sanction: r.sanction_officer_name || 'Unassigned'
          },
          rm_name: r.telecaller_name || 'Unassigned',
          credit_officer_name: r.credit_manager_name || 'Unassigned',
          team_leader_name: r.team_leader_name || 'Unassigned',
          branch_manager_name: r.branch_manager_name || 'Unassigned',
          branchId: r.branch_id,
          branchName: r.branch_name,
          branchCode: r.branch_code,
          applied: r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
          status: r.status === 'DISBURSED' ? 'Disbursed' : 
                  r.status === 'REJECTED' ? 'Rejected' : 
                  r.status === 'SANCTION_ACCEPTED' ? 'Sanction Accepted' :
                  r.status === 'AGREEMENT_ACCEPTED' ? 'Agreement Accepted' :
                  (r.status?.includes('APPROV') ? 'Sanction Accepted' : 'In Progress'),
          cibilScore: cibil !== '—' && cibil !== 'NTC (-1)' ? Number(cibil) : cibil,
          cibilGrade: grade,
          experianScore: r.experian_score || null
        };
      }),
      total: countResult[0]?.total || 0,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  }
};

export default applicationModel;
