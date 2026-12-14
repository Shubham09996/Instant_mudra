import pool from '../config/db.js';
import { resolveDepartmentOfficers } from './userModel.js';

export const searchModel = {
  async universalSearch(query) {
    if (!query || query.trim().length < 2) {
      return { matches: [], customers: [], loans: [], applications: [], staff: [] };
    }

    const raw = query.trim();
    const s = `%${raw}%`;
    const upperS = `%${raw.toUpperCase()}%`;

    // 1. Unified rich 360 matches (Lead ID, Loan A/C, PAN, Mobile, Email, Name) with Branch & Active Holder ("kiske pass hai")
    const misData = await this.misUniversalSearch(raw).catch(() => ({ results: [], total: 0 }));
    const matches = misData.results || [];

    // 2. Search Loans directly (fixed loan_account_number + PAN + mobile)
    const [loans] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        COALESCE(ln.loan_account_number, l.lead_number, CONCAT('LEAD-', l.id)) as id,
        COALESCE(l.name, u.name, 'Customer') as customer,
        COALESCE(l.mobile, u.mobile_number, '—') as phone,
        COALESCE(l.loan_purpose, 'Personal Loan') as product,
        CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) as applied,
        CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.repayment_amount, 0), NULLIF(ln.principal_amount, 0), NULLIF(l.approved_amount, 0), 0) AS DECIMAL(15,2)) as outstanding,
        CASE WHEN l.status IN ('CLOSED', 'COMPLETED') THEN 'Closed' ELSE 'Active' END as status,
        l.user_id,
        b.name as branch_name
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN branches b ON l.branch_id = b.id
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN (SELECT lead_id, user_id, total_amount_payable FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
      WHERE (
        l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED')
        OR l.current_stage = 'DISBURSED'
        OR (
          ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED')
          AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED')
        )
      ) AND (
        l.name LIKE ? 
        OR u.name LIKE ? 
        OR l.id LIKE ? 
        OR l.lead_number LIKE ? 
        OR COALESCE(ln.loan_account_number, '') LIKE ?
        OR UPPER(COALESCE(u.pan_number, l.pan_number, '')) LIKE ?
        OR l.loan_purpose LIKE ? 
        OR l.mobile LIKE ?
        OR u.mobile_number LIKE ?
      )
      LIMIT 10
    `, [s, s, s, s, s, upperS, s, s, s]);

    // 3. Search Staff from live panel_users table
    const [staff] = await pool.query(`
      SELECT id, name, email, phone, role
      FROM panel_users
      WHERE name LIKE ? OR email LIKE ? OR phone LIKE ? OR role LIKE ?
      LIMIT 10
    `, [s, s, s, s]);

    const customers = matches.slice(0, 10).map(m => ({
      id: m.customerId || `CUST-${String(m.userId).padStart(3, '0')}`,
      dbId: m.userId,
      userId: m.userId,
      leadId: m.leadId,
      leadNumber: m.leadNumber,
      loanAccountNumber: m.loanAccountNumber,
      name: m.name,
      mobile: m.mobile,
      email: m.email,
      city: m.city,
      pan: m.pan,
      branchName: m.branchName,
      branchCode: m.branchCode,
      activeDesk: m.activeDesk,
      status: m.status,
      currentStage: m.currentStage,
    }));

    const applications = matches.filter(m => m.type === 'LEAD').slice(0, 10).map(m => ({
      id: m.leadNumber,
      dbId: m.leadId || m.userId,
      leadId: m.leadId,
      userId: m.userId,
      mobile: m.mobile,
      pan: m.pan,
      customer: m.name,
      product: 'Flexi Payday',
      amount: Number(m.approvedAmount || m.requestedAmount || 0),
      stage: m.status,
      branchName: m.branchName,
      activeDesk: m.activeDesk,
    }));

    return {
      matches,
      customers,
      loans: loans.map(l => ({
        id: l.id,
        dbId: l.lead_db_id,
        leadId: l.lead_db_id,
        userId: l.user_id || l.lead_db_id,
        mobile: l.phone,
        customer: l.customer,
        product: l.product || 'Flexi Payday',
        applied: Number(l.applied || 0),
        outstanding: Number(l.outstanding || 0),
        status: l.status || 'Active',
        branchName: l.branch_name || '—',
      })),
      applications,
      staff: staff.map(st => ({
        id: `EMP-${st.id}`,
        name: st.name || `Staff #${st.id}`,
        role: st.role || 'Staff Member',
        contact: st.email || st.phone || 'Active'
      }))
    };
  },

  /**
   * Rich Universal Search for MIS Panel:
   * Supports Lead ID, Loan Account Number, Reloan Number, Customer ID, Mobile Number, PAN Number, Email, or Name.
   * Returns branch, status, stage, and live custodian ("kiske pass hai").
   */
  async misUniversalSearch(query) {
    const raw = String(query || '').trim();
    if (!raw || raw.length < 2) {
      return { results: [], total: 0 };
    }

    const strippedNum = raw
      .replace(/^(CUST-|FL-LEAD-|GP-LEAD-|LEAD-|APP-|LN-)/i, '')
      .replace(/-R\d+$/i, '')
      .trim();
    const likeQ = `%${raw}%`;
    const upperQ = raw.toUpperCase();
    const numericId = /^\d+$/.test(strippedNum) ? Number(strippedNum) : -1;

    // 1. Search Leads + linked User + Branch + Loan + Reloan
    const [leadRows] = await pool.query(`
      SELECT
        l.*,
        u.id as u_id,
        u.name as u_name,
        u.mobile_number as u_mobile,
        u.email as u_email,
        u.pan_number as u_pan,
        u.city as u_city,
        b.name as branch_name,
        b.code as branch_code,
        b.city as branch_city,
        ln.loan_account_number as loan_account_number,
        rl.reloan_number as reloan_number
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN branches b ON l.branch_id = b.id
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN reloans rl ON rl.id = l.current_reloan_id
      WHERE l.lead_number LIKE ?
         OR l.application_no LIKE ?
         OR l.lead_reference_no LIKE ?
         OR UPPER(COALESCE(l.pan_number, '')) LIKE ?
         OR UPPER(COALESCE(u.pan_number, '')) LIKE ?
         OR l.mobile LIKE ?
         OR COALESCE(l.alternate_mobile, '') LIKE ?
         OR COALESCE(u.mobile_number, '') LIKE ?
         OR COALESCE(l.email, '') LIKE ?
         OR COALESCE(u.email, '') LIKE ?
         OR COALESCE(l.name, '') LIKE ?
         OR COALESCE(u.name, '') LIKE ?
         OR COALESCE(ln.loan_account_number, '') LIKE ?
         OR COALESCE(rl.reloan_number, '') LIKE ?
         OR l.id = ?
         OR l.user_id = ?
      ORDER BY
        CASE
          WHEN l.lead_number = ? OR l.application_no = ? OR UPPER(COALESCE(u.pan_number, l.pan_number, '')) = ? OR COALESCE(u.mobile_number, l.mobile, '') = ? OR COALESCE(ln.loan_account_number, '') = ? THEN 0
          WHEN l.id = ? THEN 1
          ELSE 2
        END,
        l.id DESC
      LIMIT 25
    `, [
      likeQ, likeQ, likeQ, `%${upperQ}%`, `%${upperQ}%`,
      likeQ, likeQ, likeQ, likeQ, likeQ, likeQ, likeQ, likeQ, likeQ,
      numericId, numericId,
      raw, raw, upperQ, raw, raw, numericId
    ]).catch(() => [[]]);

    // 2. Also find users without any lead yet (or unmatched by lead_id)
    const [directUsers] = await pool.query(`
      SELECT u.*
      FROM users u
      WHERE UPPER(COALESCE(u.pan_number, '')) LIKE ?
         OR COALESCE(u.mobile_number, '') LIKE ?
         OR COALESCE(u.email, '') LIKE ?
         OR COALESCE(u.name, '') LIKE ?
         OR u.id = ?
      ORDER BY u.id DESC
      LIMIT 15
    `, [`%${upperQ}%`, likeQ, likeQ, likeQ, numericId]).catch(() => [[]]);

    const [staff] = await pool.query(
      'SELECT id, name, email, phone, role, status, branch_id, team_leader_id FROM panel_users ORDER BY (status = "ACTIVE" OR status = "1") DESC, id ASC'
    ).catch(() => [[]]);

    const seenKeys = new Set();
    const dedupedLeads = [];
    for (const r of leadRows || []) {
      const key = `L-${r.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      dedupedLeads.push(r);
    }

    const results = await Promise.all(
      dedupedLeads.map(async (r) => {
        const officerInfo = await resolveDepartmentOfficers({
          lead: r,
          leadIds: [r.id],
          staff,
          pool
        }).catch(() => ({
          current_active_desk: null,
          officers: {},
          tl_branch_name: null,
          tl_branch_code: null
        }));

        return {
          type: 'LEAD',
          leadId: r.id,
          userId: r.user_id || r.u_id || r.id,
          customerId: r.user_id || r.u_id ? `CUST-${String(r.user_id || r.u_id).padStart(3, '0')}` : null,
          leadNumber: r.lead_number || `LEAD-${r.id}`,
          loanAccountNumber: r.loan_account_number || r.reloan_number || null,
          name: r.u_name || r.name || 'Customer',
          mobile: r.u_mobile || r.mobile || '—',
          email: r.u_email || r.email || '—',
          pan: r.u_pan || r.pan_number || '—',
          city: r.u_city || r.work_city || '—',
          branchId: r.branch_id || null,
          branchName: r.branch_name || officerInfo?.tl_branch_name || 'Unassigned Branch',
          branchCode: r.branch_code || officerInfo?.tl_branch_code || null,
          status: r.status || 'NEW_LEAD',
          currentStage: r.current_stage || r.status || 'TELECALLER',
          requestedAmount: Number(r.requested_amount || 0),
          approvedAmount: Number(r.approved_amount || 0),
          activeDesk: officerInfo?.current_active_desk || null,
          officers: officerInfo?.officers || {},
          createdAt: r.created_at,
          updatedAt: r.updated_at
        };
      })
    );

    const representedUserIds = new Set(results.map(x => Number(x.userId)).filter(Boolean));
    for (const u of directUsers || []) {
      if (representedUserIds.has(Number(u.id))) continue;
      results.push({
        type: 'USER',
        leadId: null,
        userId: u.id,
        customerId: `CUST-${String(u.id).padStart(3, '0')}`,
        leadNumber: `FL-LEAD-${u.id}`,
        loanAccountNumber: null,
        name: u.name || `User ${u.mobile_number}`,
        mobile: u.mobile_number || '—',
        email: u.email || '—',
        pan: u.pan_number || '—',
        city: u.city || '—',
        branchId: null,
        branchName: 'Direct Onboarding',
        branchCode: null,
        status: 'ONBOARDED',
        currentStage: 'ONBOARDING',
        requestedAmount: 0,
        approvedAmount: 0,
        activeDesk: {
          department: 'ONBOARDING',
          department_label: 'Onboarding Queue',
          officer_name: 'Self / Direct',
          status: 'ONBOARDED',
          stage: 'ONBOARDING'
        },
        officers: {},
        createdAt: u.created_at,
        updatedAt: u.updated_at
      });
    }

    return { results: results.slice(0, 25), total: results.length };
  }
};

export default searchModel;
