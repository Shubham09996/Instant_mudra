import { pool } from '../src/config/db.js';

async function main() {
  const targetLeads = ['LEAD-231744', 'LEAD-666458', 'LEAD-657572', 'LEAD-641073', 'LEAD-235212'];

  // Test the improved query
  const sql = `
    SELECT 
      l.id AS lead_id,
      l.lead_number,
      COALESCE(ln.loan_account_number, l.loan_id, '') AS loan_no,
      UPPER(COALESCE(u.name, l.name, '')) AS customer_name,
      l.current_stage,
      l.status,
      COALESCE(
        pu_tc.name,
        (SELECT tpl.user_name FROM telecaller_panel_logs tpl WHERE tpl.lead_id = l.id AND tpl.user_name IS NOT NULL AND tpl.user_name != '' AND tpl.user_name != 'System' ORDER BY tpl.id DESC LIMIT 1),
        (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'TELECALLER' OR pl.panel_name = 'SCREENER') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
        ''
      ) AS telecaller_name,
      COALESCE(
        pu_cm.name,
        (SELECT cpl.user_name FROM credit_panel_logs cpl WHERE cpl.lead_id = l.id AND cpl.user_name IS NOT NULL AND cpl.user_name != '' AND cpl.user_name != 'System' ORDER BY cpl.id DESC LIMIT 1),
        (SELECT pl.user_name FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.panel_name = 'CREDIT' OR pl.action LIKE '%CREDIT%') AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' ORDER BY pl.id DESC LIMIT 1),
        ''
      ) AS credit_manager,
      COALESCE(
        pu_sn.name,
        (SELECT spl.user_name FROM sanction_panel_logs spl WHERE spl.lead_id = l.id AND spl.user_name IS NOT NULL AND spl.user_name != '' AND spl.user_name != 'System' ORDER BY spl.id DESC LIMIT 1),
        (SELECT pl.user_name FROM panel_logs pl 
         LEFT JOIN panel_users pu_chk ON pl.panel_user_id = pu_chk.id
         WHERE pl.lead_id = l.id 
           AND (pl.panel_name = 'SANCTION' OR pu_chk.role = 'SANCTION')
           AND pl.action NOT IN ('SENT_TO_SANCTION', 'CAM_APPROVED', 'CREDIT_APPROVED')
           AND pl.user_name IS NOT NULL AND pl.user_name != '' AND pl.user_name != 'System' 
         ORDER BY pl.id DESC LIMIT 1),
        ''
      ) AS sanction_officer
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN branches b ON l.branch_id = b.id
    LEFT JOIN panel_users pu_bm ON pu_bm.id = COALESCE(NULLIF(l.branch_manager_id, ''), NULLIF(b.manager_id, ''))
    LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
    LEFT JOIN panel_users pu_tc ON pu_tc.id = COALESCE(NULLIF(l.assigned_to, ''), NULLIF(l.FC_agent, ''))
    LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
    LEFT JOIN panel_users pu_sn ON pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
    LEFT JOIN (
      SELECT lead_id, MAX(id) as max_cam_id FROM cam_details GROUP BY lead_id
    ) cam_max ON (cam_max.lead_id = l.id OR cam_max.lead_id = l.lead_number)
    LEFT JOIN cam_details cam ON cam.id = cam_max.max_cam_id
    LEFT JOIN (
      SELECT lead_id, MAX(id) as max_loan_id FROM loans GROUP BY lead_id
    ) ln_max ON (ln_max.lead_id = l.id OR ln_max.lead_id = l.lead_number)
    LEFT JOIN loans ln ON ln.id = ln_max.max_loan_id
    LEFT JOIN (
      SELECT lead_id, MAX(id) as max_crd_id FROM credit_report_details GROUP BY lead_id
    ) crd_max ON crd_max.lead_id = l.id
    LEFT JOIN credit_report_details crd ON crd.id = crd_max.max_crd_id
    WHERE l.lead_number IN (?)
    GROUP BY l.id
    ORDER BY l.id DESC
  `;

  const [rows] = await pool.query(sql, [targetLeads]);
  console.log(`Total rows returned: ${rows.length} (Expected: 4)`);
  for (const r of rows) {
    console.log({
      lead_number: r.lead_number,
      loan_no: r.loan_no,
      customer_name: r.customer_name,
      current_stage: r.current_stage,
      status: r.status,
      telecaller: r.telecaller_name || '-',
      credit_underwriter: r.credit_manager || '-',
      sanction_officer: r.sanction_officer || '-'
    });
  }

  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
