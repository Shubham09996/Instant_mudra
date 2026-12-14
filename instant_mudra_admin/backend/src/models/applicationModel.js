import pool from '../config/db.js';
import { resolveBureauScore } from '../utils/bureauHelper.js';
import { TC_ROLE_SQL } from '../utils/officerRoleHelper.js';

export const applicationModel = {
  async getAllApplications({ page = 1, limit = 50, stage = 'all', search = '' } = {}) {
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
        l.reviewed_by,
        l.created_at,
        l.cibil_score as l_cibil_score,
        l.crif_score as l_crif_score,
        l.experian_score as l_experian_score,
        u.name as user_name,
        u.mobile_number as user_mobile,
        u.email as user_email,
        COALESCE(
          pu_tc.name,
          (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1)
        ) as telecaller_name,
        pu_cm.name as credit_manager_name,
        COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
        COALESCE(crd_l.score, crd_u.score) as crd_score,
        COALESCE(crd_l.ai_score_interpretation, crd_u.ai_score_interpretation) as cibil_grade,
        COALESCE(crd_l.experian_score, crd_u.experian_score) as experian_score,
        COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
        COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
        cam.cibil_score as cam_cibil_score
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
      LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), l.credit_manager_id))
      LEFT JOIN (
        SELECT c1.lead_id, c1.cibil_score, c1.score, c1.crif_score, c1.experian_score, c1.bureau, c1.ai_score_interpretation
        FROM credit_report_details c1
        INNER JOIN (SELECT lead_id, MAX(id) as max_id FROM credit_report_details WHERE lead_id IS NOT NULL GROUP BY lead_id) m ON c1.id = m.max_id
      ) crd_l ON crd_l.lead_id = l.id
      LEFT JOIN (
        SELECT c2.user_id, c2.cibil_score, c2.score, c2.crif_score, c2.experian_score, c2.bureau, c2.ai_score_interpretation
        FROM credit_report_details c2
        INNER JOIN (SELECT user_id, MAX(id) as max_id FROM credit_report_details WHERE user_id IS NOT NULL GROUP BY user_id) m ON c2.id = m.max_id
      ) crd_u ON crd_u.user_id = l.user_id AND l.user_id IS NOT NULL
      LEFT JOIN (
        SELECT lead_id, user_id, cibil_score,
               ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
        FROM cam_details
      ) cam ON (cam.rn = 1 AND (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL)))
    `;

    const params = [];
    const conditions = [];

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
    const [countResult] = await pool.query('SELECT COUNT(*) as total FROM leads');

    return {
      data: rows.map(r => {
        const bureau = resolveBureauScore(r);
        const cibil = bureau.cibilScore !== null ? String(bureau.cibilScore) : '—';
        const grade = bureau.cibilGrade;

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
          customer: r.name || r.user_name || `Applicant ${r.mobile || r.user_mobile || r.id}`,
          mobile: r.mobile || r.user_mobile || '—',
          product: r.loan_purpose ? String(r.loan_purpose).replace(/_/g, ' ').toUpperCase() : 'Flexi Payday',
          amount: Number(r.approved_amount || r.requested_amount || 0),
          stage: stageFormatted,
          assigned: ['SENT_TO_CREDIT', 'FCU_APPROVED'].includes(r.status)
            ? (r.credit_manager_name || r.reviewed_by || 'Credit Underwriting')
            : ['SENT_TO_SANCTION', 'SANCTION_ACCEPTED', 'AGREEMENT_ACCEPTED'].includes(r.status)
            ? (r.sanction_officer_name || 'Sanction Authority')
            : ['SENT_TO_ACCOUNTS', 'DISBURSED'].includes(r.status)
            ? 'Accounts & Disbursal'
            : r.status === 'REJECTED'
            ? (r.rejected_by ? `Rejected (${r.rejected_by})` : 'Rejected')
            : (r.telecaller_name || 'Telecalling Desk'),
          applied: r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
          status: r.status === 'DISBURSED' ? 'Disbursed' : 
                  r.status === 'REJECTED' ? 'Rejected' : 
                  r.status === 'SANCTION_ACCEPTED' ? 'Sanction Accepted' :
                  r.status === 'AGREEMENT_ACCEPTED' ? 'Agreement Accepted' :
                  (r.status?.includes('APPROV') ? 'Sanction Accepted' : 'In Progress'),
          cibilScore: bureau.cibilScore ?? '—',
          cibilGrade: grade,
          crifScore: bureau.crifScore,
          experianScore: bureau.experianScore
        };
      }),
      total: countResult[0]?.total || 0,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  }
};

export default applicationModel;
