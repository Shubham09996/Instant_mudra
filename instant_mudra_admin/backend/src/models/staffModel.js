import pool, { safeQuery } from '../config/db.js';
import bcrypt from 'bcryptjs';
import telecallerTrackingModel from './telecallerTrackingModel.js';
import { formatToIST, formatDateIST, safeFormatDate, parseSafeDate } from '../utils/dateHelper.js';
import { resolveBureauScore } from '../utils/bureauHelper.js';
import { computeLoanAmounts } from '../utils/loanMathHelper.js';
import { sendSanctionNotificationEmail } from '../services/otpNotificationService.js';
import leadDistributionEngine from '../services/leadDistributionEngine.js';
import { TC_ROLE_SQL, preserveTelecallerBeforeOverwrite } from '../utils/officerRoleHelper.js';

/**
 * Helper to dispatch Sanction Sent email with APK link when Credit Manager sends sanction
 */
async function triggerSanctionSentNotification(leadId) {
  try {
    const cleanId = String(leadId).replace(/\D/g, '');
    const [lRows] = await pool.query(
      `SELECT l.*, u.email as user_email, u.mobile_number as user_mobile, u.name as user_name 
       FROM leads l 
       LEFT JOIN users u ON u.id = l.user_id 
       WHERE l.id = ? LIMIT 1`,
      [cleanId]
    ).catch(() => [[]]);

    if (!lRows || !lRows[0]) return;
    const ld = lRows[0];
    const targetEmail = ld.email || ld.user_email;
    const targetName = ld.name || ld.user_name || 'Borrower';
    const approvedAmt = Number(ld.approved_amount || ld.requested_amount || 10000);
    const leadNum = ld.lead_number || `FL-LEAD-${cleanId}`;

    if (targetEmail) {
      console.log(`[SanctionEmail Trigger] Dispatching sanction sent email to ${targetEmail} for lead #${cleanId} (₹${approvedAmt})`);
      await sendSanctionNotificationEmail({
        toEmail: targetEmail,
        customerName: targetName,
        loanAmount: approvedAmt,
        leadNumber: leadNum,
        apkUrl: process.env.APK_DOWNLOAD_URL || '/api/app/download'
      });
    } else {
      console.warn(`[SanctionEmail Trigger] No valid email found for lead #${cleanId}`);
    }
  } catch (err) {
    console.error('[SanctionEmail Trigger Error]:', err.message);
  }
}

/**
 * Cancels un-disbursed orphan loans / approved loan_accounts entries whenever a lead is rejected
 * so rejected leads never leak into Disbursed / Collection / Outstanding reports.
 */
async function cancelUndisbursedLoanArtifacts(leadId) {
  const numericId = Number(String(leadId || '').replace(/\D/g, ''));
  if (!Number.isFinite(numericId) || numericId <= 0) return;

  try {
    await pool.query(
      `UPDATE loans ln
       JOIN leads l ON l.id = ln.lead_id
       SET ln.status = 'CANCELLED', ln.updated_at = NOW()
       WHERE ln.lead_id = ?
         AND ln.status IN ('PENDING', 'ACTIVE')
         AND NOT EXISTS (SELECT 1 FROM disbursements d WHERE d.user_id = COALESCE(ln.user_id, l.user_id))
         AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.loan_id = ln.id AND p.status = 'SUCCESS')
         AND NOT EXISTS (
           SELECT 1 FROM loan_repayments lr
           WHERE (lr.loan_id = ln.loan_account_number OR lr.loan_id = CAST(ln.id AS CHAR))
             AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
         )`,
      [numericId]
    ).catch(() => {});

    await pool.query(
      `UPDATE loan_accounts
       SET status = 'CANCELLED', updated_at = NOW()
       WHERE lead_id = ?
         AND COALESCE(bank_disbursed_amount, 0) = 0
         AND COALESCE(total_paid, 0) = 0
         AND status IN ('APPROVED', 'PENDING')`,
      [String(numericId)]
    ).catch(() => {});

    await pool.query(
      `UPDATE leads
       SET disbursed_amount = NULL, disbursement_date = NULL
       WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM disbursements d WHERE d.user_id = leads.user_id)
         AND NOT EXISTS (SELECT 1 FROM loans ln WHERE ln.lead_id = leads.id AND ln.status IN ('ACTIVE', 'CLOSED', 'OVERDUE'))`,
      [numericId]
    ).catch(() => {});
  } catch (err) {
    console.warn('[CancelUndisbursedLoanArtifacts Notice]:', err.message);
  }
}

export const staffModel = {
  /**
   * Get all employee staff unified from panel_users with live dynamic metrics
   */
  async getAllEmployees() {
    try {
      // 1. Fetch all staff members from panel_users table with branch & hierarchy
      const [staff] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name, 
          pu.email, 
          pu.phone, 
          pu.role, 
          pu.status, 
          pu.branch_id,
          b.name as branch_name,
          b.code as branch_code,
          pu.branch_manager_id,
          bm.name as branch_manager_name,
          pu.team_leader_id,
          tl.name as team_leader_name,
          pu.last_login_at, 
          pu.last_seen_at, 
          pu.created_at 
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        LEFT JOIN panel_users bm ON bm.id = pu.branch_manager_id
        LEFT JOIN panel_users tl ON tl.id = pu.team_leader_id
        WHERE (pu.status != 'DELETED' OR pu.status IS NULL)
        ORDER BY CASE 
          WHEN UPPER(pu.role) IN ('ADMIN', 'SUPERADMIN', 'SUPER_ADMIN') THEN 0
          WHEN UPPER(pu.role) = 'BRANCH_MANAGER' THEN 1
          WHEN UPPER(pu.role) LIKE '%LEADER%' OR UPPER(pu.role) LIKE '%TL%' THEN 2
          ELSE 3
        END ASC, pu.id ASC
      `);

      // 2. Ultra-Fast Parallel Pre-Aggregation in MySQL (sub-10ms using existing indexes)
      const [
        [tcStats],
        [creditStats],
        [sanctionStats],
        [colStats],
        [tlStats],
        [bmStats]
      ] = await Promise.all([
        pool.query(`
          SELECT 
            assigned_to,
            COUNT(*) as cases,
            SUM(CASE WHEN UPPER(status) IN ('SENT_TO_CREDIT', 'SENT_TO_SANCTION', 'SANCTION_APPROVED', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'TELECALLER_COMPLETED') THEN 1 ELSE 0 END) as closed
          FROM leads 
          WHERE assigned_to IS NOT NULL AND assigned_to != '' AND assigned_to != '0'
          GROUP BY assigned_to
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            COALESCE(NULLIF(credit_assigned_to, ''), credit_manager_id) as staff_ref,
            COUNT(*) as cases,
            SUM(CASE WHEN UPPER(status) IN ('SANCTION_APPROVED', 'SENT_TO_SANCTION', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE') THEN 1 ELSE 0 END) as closed
          FROM leads 
          WHERE (credit_assigned_to IS NOT NULL AND credit_assigned_to != '') 
             OR (credit_manager_id IS NOT NULL AND credit_manager_id != '')
          GROUP BY staff_ref
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            COALESCE(NULLIF(sanction_assigned_to, ''), sanction_manager_id) as staff_ref,
            COUNT(*) as cases,
            SUM(CASE WHEN UPPER(status) IN ('SANCTION_APPROVED', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ENACH_ACTIVE') THEN 1 ELSE 0 END) as closed
          FROM leads 
          WHERE (sanction_assigned_to IS NOT NULL AND sanction_assigned_to != '') 
             OR (sanction_manager_id IS NOT NULL AND sanction_manager_id != '')
          GROUP BY staff_ref
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            collection_agent,
            COUNT(*) as cases,
            SUM(CASE WHEN UPPER(status) IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'SANCTION_APPROVED') THEN 1 ELSE 0 END) as closed
          FROM leads 
          WHERE collection_agent IS NOT NULL AND collection_agent != '' AND collection_agent != '0'
          GROUP BY collection_agent
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            team_leader_id,
            COUNT(*) as cases,
            SUM(CASE WHEN UPPER(status) IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'SANCTION_APPROVED') THEN 1 ELSE 0 END) as closed
          FROM leads 
          WHERE team_leader_id IS NOT NULL AND team_leader_id != '' AND team_leader_id != '0'
          GROUP BY team_leader_id
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            branch_id,
            COUNT(*) as cases,
            SUM(CASE WHEN UPPER(status) IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'SANCTION_APPROVED') THEN 1 ELSE 0 END) as closed
          FROM leads 
          WHERE branch_id IS NOT NULL AND branch_id != 0
          GROUP BY branch_id
        `).catch(() => [[]])
      ]);

      // 3. Build instant O(1) lookup maps
      const tcMap = new Map();
      (tcStats || []).forEach(r => {
        const key = String(r.assigned_to).trim().toLowerCase();
        tcMap.set(key, { cases: Number(r.cases || 0), closed: Number(r.closed || 0) });
      });

      const creditMap = new Map();
      (creditStats || []).forEach(r => {
        const key = String(r.staff_ref).trim().toLowerCase();
        creditMap.set(key, { cases: Number(r.cases || 0), closed: Number(r.closed || 0) });
      });

      const sanctionMap = new Map();
      (sanctionStats || []).forEach(r => {
        const key = String(r.staff_ref).trim().toLowerCase();
        sanctionMap.set(key, { cases: Number(r.cases || 0), closed: Number(r.closed || 0) });
      });

      const colMap = new Map();
      (colStats || []).forEach(r => {
        const key = String(r.collection_agent).trim().toLowerCase();
        colMap.set(key, { cases: Number(r.cases || 0), closed: Number(r.closed || 0) });
      });

      const tlMap = new Map();
      (tlStats || []).forEach(r => {
        const key = String(r.team_leader_id).trim();
        tlMap.set(key, { cases: Number(r.cases || 0), closed: Number(r.closed || 0) });
      });

      const bmMap = new Map();
      (bmStats || []).forEach(r => {
        const key = String(r.branch_id).trim();
        bmMap.set(key, { cases: Number(r.cases || 0), closed: Number(r.closed || 0) });
      });

      // 4. Map unified staff objects in O(N) linear time
      const combined = staff.map(m => {
        const roleUpper = String(m.role || '').toUpperCase();
        const mIdStr = String(m.id);
        const mNameLower = String(m.name || '').toLowerCase().trim();

        let stat = { cases: 0, closed: 0 };
        const isAdminRole = roleUpper === 'ADMIN' || roleUpper === 'SUPERADMIN' || roleUpper === 'SUPER_ADMIN';

        if (isAdminRole) {
          stat = { cases: 0, closed: 0 };
        } else if (roleUpper.includes('BRANCH_MANAGER') || roleUpper === 'BM') {
          stat = bmMap.get(String(m.branch_id)) || { cases: 0, closed: 0 };
        } else if (['TEAM_LEADER', 'TL', 'RM_TL', 'TELECALLER_TL', 'CREDIT_TL', 'SANCTION_TL', 'COLLECTION_TL'].some(r => roleUpper.includes(r))) {
          stat = tlMap.get(mIdStr) || { cases: 0, closed: 0 };
        } else if (roleUpper.includes('SANCTION')) {
          stat = sanctionMap.get(mIdStr) || { cases: 0, closed: 0 };
        } else if (['CREDIT', 'UNDERWRITER', 'FCU', 'CREDIT_OFFICER'].some(r => roleUpper.includes(r))) {
          stat = creditMap.get(mIdStr) || { cases: 0, closed: 0 };
        } else if (roleUpper.includes('COLLECTION')) {
          stat = colMap.get(mIdStr) || colMap.get(mNameLower) || { cases: 0, closed: 0 };
        } else {
          // Telecallers, accountants, and general staff
          stat = tcMap.get(mIdStr) || tcMap.get(mNameLower) || { cases: 0, closed: 0 };
        }

        const cases = stat.cases;
        const closed = stat.closed;

        const perf = cases > 0 ? Math.min(100, Math.round((closed / cases) * 100)) : 100;
        const lastAct = m.last_seen_at ? new Date(m.last_seen_at) : (m.last_login_at ? new Date(m.last_login_at) : new Date(m.created_at || Date.now()));

        let panelName = 'telecaller';

        if (isAdminRole) panelName = 'admin';
        else if (m.role === 'BRANCH_MANAGER') panelName = 'branch_manager';
        else if (m.role === 'TEAM_LEADER' || m.role === 'TL' || m.role === 'RM_TL' || m.role === 'TELECALLER_TL') panelName = 'team_leader';
        else if (m.role === 'COLLECTION_TEAM_LEADER' || m.role === 'COLLECTION_TL') panelName = 'collection_team_leader';
        else if (m.role === 'CREDIT_TEAM_LEADER' || m.role === 'CREDIT_TL') panelName = 'credit_team_leader';
        else if (m.role === 'SANCTION_TEAM_LEADER' || m.role === 'SANCTION_TL') panelName = 'sanction_team_leader';
        else if (m.role === 'CREDIT' || m.role === 'CREDIT_OFFICER' || m.role === 'UNDERWRITER' || m.role === 'FCU') panelName = 'credit';
        else if (m.role === 'SANCTION' || m.role === 'SANCTION_OFFICER' || m.role === 'SANCTION_MANAGER' || m.role === 'CREDIT_MANAGER') panelName = 'sanction';
        else if (m.role === 'COLLECTION_MANAGEMENT' || m.role === 'COLLECTION_MANAGER' || m.role === 'COLLECTION_HEAD') panelName = 'collection_manager';
        else if (m.role === 'COLLECTION_TEAM' || m.role === 'COLLECTION' || m.role.includes('COLLECTION') || m.role.includes('CLN')) panelName = 'collection';
        else if (m.role === 'MIS' || m.role === 'MIS_OFFICER' || m.role === 'MIS_ADMIN') panelName = 'mis';
        else if (m.role === 'FIELD' || m.role === 'FIELD_OFFICER') panelName = 'field';
        else if (m.role === 'OPERATIONS' || m.role === 'ACCOUNTANT' || m.role === 'ACCOUNTS' || m.role === 'TREASURY') panelName = 'accountant';

        let empCodePrefix = 'TC';
        if (isAdminRole) empCodePrefix = 'ADM';
        else if (m.role === 'BRANCH_MANAGER') empCodePrefix = 'BM';
        else if (m.role === 'TEAM_LEADER' || m.role === 'TL') empCodePrefix = 'TL';
        else if (m.role === 'COLLECTION_TEAM_LEADER' || m.role === 'COLLECTION_TL') empCodePrefix = 'CTL';
        else if (m.role === 'CREDIT_TEAM_LEADER' || m.role === 'CREDIT_TL') empCodePrefix = 'CRTL';
        else if (m.role === 'SANCTION_TEAM_LEADER' || m.role === 'SANCTION_TL') empCodePrefix = 'SNTL';
        else if (m.role === 'CREDIT' || m.role === 'CREDIT_OFFICER' || m.role === 'UNDERWRITER' || m.role === 'FCU') empCodePrefix = 'CR';
        else if (m.role === 'SANCTION' || m.role === 'SANCTION_OFFICER' || m.role === 'SANCTION_MANAGER' || m.role === 'CREDIT_MANAGER') empCodePrefix = 'SN';
        else if (m.role === 'COLLECTION_MANAGEMENT' || m.role === 'COLLECTION_MANAGER' || m.role === 'COLLECTION_HEAD') empCodePrefix = 'CM';
        else if (m.role === 'COLLECTION_TEAM' || m.role === 'COLLECTION' || m.role.includes('COLLECTION') || m.role.includes('CLN')) empCodePrefix = 'CO';
        else if (m.role === 'MIS' || m.role === 'MIS_OFFICER' || m.role === 'MIS_ADMIN') empCodePrefix = 'MS';
        else if (m.role === 'FIELD' || m.role === 'FIELD_OFFICER') empCodePrefix = 'FO';
        else if (m.role === 'OPERATIONS' || m.role === 'ACCOUNTANT' || m.role === 'ACCOUNTS' || m.role === 'TREASURY') empCodePrefix = 'OP';

        let branchName = m.branch_name || 'Unassigned Branch';
        let branchCode = m.branch_code || '—';
        let branchManagerName = m.branch_manager_name || '—';
        let teamLeaderName = m.team_leader_name || '—';

        const isCentralRole = isAdminRole || ['MIS', 'MIS_OFFICER', 'MIS_ADMIN', 'ACCOUNTANT', 'ACCOUNTS', 'OPERATIONS'].includes(m.role);

        if (isCentralRole && !m.branch_id) {
          branchName = (m.role === 'MIS' || m.role === 'MIS_OFFICER' || m.role === 'MIS_ADMIN') 
            ? 'Head Office (Central MIS)' 
            : (m.role === 'ACCOUNTANT' || m.role === 'ACCOUNTS' ? 'Head Office (Accounts & Finance)' : 'Head Office (All Branches)');
          branchCode = 'HO-01';
          branchManagerName = 'Apex Board';
          teamLeaderName = 'Executive Leadership';
        }

        return {
          id: `EMP-${empCodePrefix}${String(m.id).padStart(2, '0')}`,
          dbId: m.id,
          name: m.name || 'Officer',
          email: m.email,
          phone: m.phone || '—',
          status: m.status === 'ACTIVE' ? 'Active' : 'Locked',
          cases,
          closed,
          lastLogin: formatToIST(lastAct),
          joined: new Date(m.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          perf,
          panel: panelName,
          role: m.role,
          branch_id: isAdminRole ? null : m.branch_id,
          branch_name: branchName,
          branch_code: branchCode,
          branch_manager_id: isAdminRole ? null : m.branch_manager_id,
          branch_manager_name: branchManagerName,
          team_leader_id: isAdminRole ? null : m.team_leader_id,
          team_leader_name: teamLeaderName
        };
      });

      return combined;
    } catch (err) {
      console.error('[Staff Model getAllEmployees Error]:', err.message);
      return [];
    }
  },

  /**
   * Update staff status in panel_users (Active / Locked / Blocked / Inactive)
   */
  async updateStaffStatus(panel, id, status, adminName = 'Master Admin') {
    const cleanId = String(id).replace(/\D/g, '');
    if (!cleanId) {
      throw new Error(`Invalid staff member ID: ${id}`);
    }
    const numericId = parseInt(cleanId, 10);

    const sVal = String(status || '').toUpperCase().trim();
    let newDbStatus = 'ACTIVE';

    if (sVal === 'LOCKED' || sVal === 'BLOCKED' || sVal === 'BLOCK' || sVal === 'LOCK' || sVal === 'SUSPENDED') {
      newDbStatus = 'BLOCKED';
    } else if (sVal === 'INACTIVE' || sVal === 'DISABLED') {
      newDbStatus = 'INACTIVE';
    } else if (sVal === 'REJECTED') {
      newDbStatus = 'REJECTED';
    } else if (sVal === 'PENDING' || sVal === 'PENDING_APPROVAL') {
      newDbStatus = 'PENDING';
    } else {
      newDbStatus = 'ACTIVE';
    }

    await pool.query('UPDATE panel_users SET status = ?, updated_at = NOW() WHERE id = ?', [newDbStatus, numericId]);

    const displayStatus = newDbStatus === 'ACTIVE' ? 'Active' : 'Locked';

    try {
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (0, ?, ?, ?, "STATUS_UPDATED", ?, NOW())',
        [numericId, (panel || 'STAFF').toUpperCase(), adminName, `Staff member #${numericId} status set to ${newDbStatus} (${displayStatus}) by ${adminName}`]
      );
    } catch { }

    return { success: true, id: numericId, status: displayStatus, dbStatus: newDbStatus };
  },

  /**
   * Reset staff password in panel_users
   */
  async resetStaffPassword(panel, id, newPassword, adminName = 'Master Admin') {
    const cleanId = String(id).replace(/\D/g, '');
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE panel_users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, cleanId]);

    try {
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (0, ?, ?, ?, "PASSWORD_RESET", ?, NOW())',
        [cleanId, (panel || 'STAFF').toUpperCase(), adminName, `Staff #${cleanId} password reset by ${adminName}`]
      );
    } catch { }

    return { success: true, id: cleanId, message: 'Password updated successfully' };
  },

  /**
   * Add new staff member to panel_users
   */
  async addStaffMember(panel, { name, email, phone, password = 'password123', role }) {
    let assignedRole = (role || panel || 'TELECALLER').toUpperCase();
    if (assignedRole === 'ACCOUNTANT') assignedRole = 'OPERATIONS';
    if (assignedRole === 'COLLECTION_MANAGER' || assignedRole === 'COLLECTION_MANAGEMENT') assignedRole = 'COLLECTION_MANAGEMENT';
    if (assignedRole === 'COLLECTION' || assignedRole === 'COLLECTION_TEAM') assignedRole = 'COLLECTION_TEAM';
    if (assignedRole === 'FIELD' || assignedRole === 'FIELD_OFFICER') assignedRole = 'FIELD_OFFICER';
    if (assignedRole === 'CREDIT' || assignedRole === 'CREDIT_MANAGER') assignedRole = 'CREDIT';

    const hashedPassword = await bcrypt.hash(password, 10);

    const [res] = await pool.query(
      'INSERT INTO panel_users (name, email, phone, password_hash, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, "ACTIVE", NOW(), NOW())',
      [name, email.toLowerCase().trim(), phone || null, hashedPassword, assignedRole]
    );

    return {
      id: res.insertId,
      name,
      email: email.toLowerCase().trim(),
      role: assignedRole,
      status: 'ACTIVE'
    };
  },

  /**
   * Get KPIs for a specific operational panel
   */
  async getPanelKPIs(panel) {
    const p = (panel || 'telecaller').toLowerCase();

    try {
      if (p === 'telecaller') {
        const [callers] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE role = "TELECALLER"');
        const [leads] = await pool.query('SELECT COUNT(*) as total, SUM(CASE WHEN status IN ("TELECALLER_PENDING", "NEW_LEAD") THEN 1 ELSE 0 END) as pending FROM leads WHERE current_stage = "TELECALLER" OR status IN ("NEW_LEAD", "TELECALLER_PENDING", "DOCUMENTS_PENDING")');
        return [
          { label: 'Active Callers', val: String(callers[0]?.c || 0), change: 'Online' },
          { label: 'Calling Queue', val: String(leads[0]?.pending || 0), change: 'In Pipeline' },
          { label: 'Total Leads', val: String(leads[0]?.total || 0), change: 'All Time' }
        ];
      }

      if (p === 'fcu') {
        const [officers] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE role = "FCU"');
        const [cases] = await pool.query(`
          SELECT COUNT(*) as total, 
                 SUM(CASE WHEN status IN ('SENT_TO_FCU', 'FCU_HOLD', 'FCU_IN_PROGRESS', 'FCU_VERIFICATION', 'FCU_PENDING') THEN 1 ELSE 0 END) as in_review 
          FROM leads 
          WHERE (status IN ('SENT_TO_FCU', 'FCU_HOLD', 'FCU_IN_PROGRESS', 'FCU_VERIFICATION', 'FCU_PENDING', 'FCU_REVIEW', 'FCU_SAMPLING_REQUIRED')
                 OR (current_stage = 'FCU' AND status NOT IN ('NEW_LEAD', 'TELECALLER_PENDING', 'DOCUMENTS_PENDING', 'FOLLOW_UP', 'CALL_BACK', 'CONNECTED', 'NOT_INTERESTED', 'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_HOLD', 'CREDIT_APPROVED', 'CAM_SAVED', 'CAM_APPROVED', 'PROCEED_TO_CAM', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_CONFIRMED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'AGREEMENT_ACCEPTED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'ENACH_INITIATED', 'ENACH_COMPLETED', 'READY_FOR_DISBURSEMENT', 'READY_TO_DISBURSE', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'CLOSED', 'REJECTED', 'REJECTED_BY_FCU', 'REJECTED_BY_TELECALLER', 'REJECTED_BY_CREDIT', 'REJECTED_BY_ADMIN')))
        `);
        return [
          { label: 'FCU Officers', val: String(officers[0]?.c || 0), change: 'Online' },
          { label: 'Under Investigation', val: String(cases[0]?.in_review || 0), change: 'Pending' },
          { label: 'Total Verifications', val: String(cases[0]?.total || 0), change: 'All Time' }
        ];
      }

      if (p === 'credit') {
        const [managers] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE (role = "CREDIT" OR role = "CREDIT_MANAGER") AND status = "ACTIVE"');
        const [cases] = await pool.query(`
          SELECT COUNT(*) as total, 
                 SUM(CASE WHEN status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER', 'SANCTION_PENDING', 'CREDIT_HOLD', 'CREDIT_REVIEW', 'CREDIT_PENDING') THEN 1 ELSE 0 END) as pending 
          FROM leads 
          WHERE (status IN (
            'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER',
            'CREDIT_REVIEW', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_HOLD', 'HOLD', 'SENT_TO_FCU_BY_CREDIT',
            'PROCEED_TO_CAM', 'CAM_PENDING', 'CAM_SAVED', 'CAM_APPROVED',
            'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_APPROVED', 'SANCTION_REJECTED',
            'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'LOAN_AGREEMENT_SENT', 'LOAN_AGREEMENT_ACCEPTED',
            'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_REJECTED',
            'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACCEPTED', 'ENACH_ACTIVE', 'ENACH_FAILED',
            'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED', 'DISBURSED', 'FUNDS_TRANSFERRED'
          ) OR (status = 'REJECTED' AND current_stage = 'CREDIT'))
          AND status NOT IN (
            'NEW', 'NEW_LEAD', 'PENDING',
            'ONBOARDING_PENDING', 'ONBOARDING_COMPLETED',
            'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED',
            'FOLLOW_UP', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER', 'BUSY', 'NUMBER_NOT_REACHABLE',
            'SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'FCU_APPROVED', 'FCU_REJECTED', 'FCU_FIELD_VERIFICATION', 'FCU_FIELD_WAIVE'
          )
        `);
        return [
          { label: 'Credit Managers', val: String(managers[0]?.c || 0), change: 'Active' },
          { label: 'Underwriting Queue', val: String(cases[0]?.pending || 0), change: 'Pending' },
          { label: 'Total Assessed', val: String(cases[0]?.total || 0), change: 'All Time' }
        ];
      }

      if (p === 'field') {
        const [officers] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE role = "FIELD" OR role = "FCU"');
        const [cases] = await pool.query('SELECT COUNT(*) as total, SUM(CASE WHEN status IN ("SENT_TO_FIELD", "FIELD_PENDING", "FIELD_IN_PROGRESS") THEN 1 ELSE 0 END) as pending FROM leads WHERE current_stage = "FIELD" OR status LIKE "%FIELD%"');
        return [
          { label: 'Field Agents', val: String(officers[0]?.c || 0), change: 'Active' },
          { label: 'Pending Visits', val: String(cases[0]?.pending || 0), change: 'In Progress' },
          { label: 'Total Verification Reports', val: String(cases[0]?.total || 0), change: 'All Time' }
        ];
      }

      if (p.includes('collection') || p.includes('recovery')) {
        const [officers] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE role LIKE "%COLLECTION%"');
        const [col] = await pool.query('SELECT COUNT(*) as total, COALESCE(SUM(balance_due), 0) as balance FROM collections');
        const [disb] = await pool.query('SELECT COUNT(*) as total, COALESCE(SUM(approved_amount), 0) as balance FROM leads WHERE status = "DISBURSED"');
        const totalCases = Number(col[0]?.total || 0) + Number(disb[0]?.total || 0);
        const totalBalance = Number(col[0]?.balance || 0) + Number(disb[0]?.balance || 0);
        return [
          { label: 'Recovery Officers', val: String(officers[0]?.c || 0), change: 'Active' },
          { label: 'Active Collection Book', val: `₹${totalBalance.toLocaleString('en-IN')}`, change: 'Open Dues' },
          { label: 'Total Accounts', val: String(totalCases), change: 'All Time' }
        ];
      }

      return [];
    } catch (err) {
      console.warn('[Staff Model] getPanelKPIs note:', err.message);
      return [];
    }
  },

  /**
   * Get cases for a specific panel
   */
  async getPanelCases(panel) {
    const p = (panel || 'telecaller').toLowerCase();

    try {
      if (p === 'telecaller') {
        const [rows] = await pool.query(`
          SELECT 
            l.id,
            COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
            COALESCE(l.name, u.name, 'Customer') as customer_name,
            COALESCE(l.mobile, u.mobile_number, u.phone, '—') as mobile,
            COALESCE(l.requested_amount, 0) as amount,
            COALESCE(l.status, 'NEW_LEAD') as status,
            COALESCE(
              pu_tc.name,
              (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1),
              'Unassigned'
            ) as assigned_to,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
          WHERE (l.current_stage = 'TELECALLER' OR l.status IN ('NEW_LEAD', 'TELECALLER_PENDING', 'DOCUMENTS_PENDING', 'FOLLOW_UP', 'CONNECTED', 'CALL_BACK', 'NOT_INTERESTED', 'DOCUMENTS_UPLOADED', 'FRESH_LEAD'))
            AND l.status NOT IN ('SENT_TO_FCU', 'FCU_HOLD', 'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SANCTION_APPROVED', 'DISBURSED', 'REJECTED')
          ORDER BY l.id DESC
          LIMIT 100
        `);

        return {
          headers: ['Lead ID', 'Customer Name', 'Mobile', 'Requested Amount', 'Status', 'Assigned Caller', 'Created Date'],
          rows: rows.map(r => [
            r.lead_number,
            r.customer_name,
            r.mobile,
            `₹${Number(r.amount).toLocaleString('en-IN')}`,
            r.status,
            r.assigned_to,
            formatToIST(r.created_at)
          ])
        };
      }

      if (p === 'fcu') {
        const [rows] = await pool.query(`
          SELECT 
            l.id,
            COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
            COALESCE(l.name, u.name, 'Customer') as customer_name,
            COALESCE(l.pan_number, u.pan_number, '—') as pan,
            COALESCE(l.status, 'SENT_TO_FCU') as status,
            COALESCE(pu_fcu.name, l.reviewed_by, 'FCU Desk') as reviewer,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN panel_users pu_fcu ON (pu_fcu.role = 'FCU' AND (l.reviewed_by LIKE CONCAT('%', pu_fcu.name, '%')))
          WHERE (l.status IN ('SENT_TO_FCU', 'FCU_HOLD', 'FCU_IN_PROGRESS', 'FCU_VERIFICATION', 'FCU_PENDING', 'FCU_REVIEW', 'FCU_SAMPLING_REQUIRED')
                 OR (l.current_stage = 'FCU' AND l.status NOT IN ('NEW_LEAD', 'TELECALLER_PENDING', 'DOCUMENTS_PENDING', 'FOLLOW_UP', 'CALL_BACK', 'CONNECTED', 'NOT_INTERESTED', 'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_HOLD', 'CREDIT_APPROVED', 'CAM_SAVED', 'CAM_APPROVED', 'PROCEED_TO_CAM', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_CONFIRMED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'AGREEMENT_ACCEPTED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'ENACH_INITIATED', 'ENACH_COMPLETED', 'READY_FOR_DISBURSEMENT', 'READY_TO_DISBURSE', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'CLOSED', 'REJECTED', 'REJECTED_BY_FCU', 'REJECTED_BY_TELECALLER', 'REJECTED_BY_CREDIT', 'REJECTED_BY_ADMIN')))
          ORDER BY l.id DESC
          LIMIT 100
        `);

        return {
          headers: ['Lead ID', 'Customer Name', 'PAN Number', 'Status', 'FCU Reviewer', 'Created Date'],
          rows: rows.map(r => [
            r.lead_number,
            r.customer_name,
            r.pan,
            r.status,
            r.reviewer,
            formatToIST(r.created_at)
          ])
        };
      }

      if (p === 'field') {
        const fieldData = await this.getFieldCommandCenter();
        return {
          headers: ['Report ID', 'Customer Name', 'Mobile', 'City / Address', 'Outcome', 'Agent', 'Created Date'],
          rows: (fieldData.cases || []).map(c => [
            c.reportId || c.id,
            c.customerName || c.name,
            c.mobile || c.phone,
            `${c.city || '—'} · ${c.address || 'Address'}`,
            c.outcome || 'IN_PROGRESS',
            c.agentName || 'Field Desk',
            c.createdAt || '—'
          ])
        };
      }

      if (p === 'credit') {
        const [rows] = await pool.query(`
          SELECT 
            l.id,
            COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
            COALESCE(l.name, u.name, 'Customer') as customer_name,
            COALESCE(l.approved_amount, l.requested_amount, 0) as amount,
            l.cibil_score as l_cibil_score,
            l.crif_score as l_crif_score,
            l.experian_score as l_experian_score,
            COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
            COALESCE(crd_l.score, crd_u.score) as crd_score,
            COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
            COALESCE(crd_l.experian_score, crd_u.experian_score) as crd_experian_score,
            COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
            COALESCE(crd_l.ai_score_interpretation, crd_u.ai_score_interpretation) as ai_score_interpretation,
            cam.cibil_score as cam_cibil_score,
            COALESCE(l.status, 'SENT_TO_CREDIT') as status,
            COALESCE(pu_cm.name, l.reviewed_by, 'Credit Desk') as reviewer,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN (
            SELECT c1.* FROM credit_report_details c1
            INNER JOIN (SELECT lead_id, MAX(id) as max_id FROM credit_report_details WHERE lead_id IS NOT NULL GROUP BY lead_id) m ON c1.id = m.max_id
          ) crd_l ON crd_l.lead_id = l.id
          LEFT JOIN (
            SELECT c2.* FROM credit_report_details c2
            INNER JOIN (SELECT user_id, MAX(id) as max_id FROM credit_report_details WHERE user_id IS NOT NULL GROUP BY user_id) m ON c2.id = m.max_id
          ) crd_u ON crd_u.user_id = l.user_id AND l.user_id IS NOT NULL
          LEFT JOIN (
            SELECT lead_id, user_id, cibil_score,
                   ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
            FROM cam_details
          ) cam ON (cam.rn = 1 AND (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL)))
          LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
          WHERE (l.current_stage = 'CREDIT' OR l.status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER', 'CREDIT_PENDING', 'CREDIT_HOLD', 'CAM_SAVED', 'CAM_APPROVED', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'AGREEMENT_PENDING', 'AGREEMENT_SIGNED'))
            AND l.status NOT IN ('NEW_LEAD', 'TELECALLER_PENDING', 'DOCUMENTS_PENDING', 'SENT_TO_FCU', 'FCU_HOLD', 'REJECTED')
          ORDER BY l.id DESC
          LIMIT 100
        `);

        return {
          headers: ['Lead ID', 'Customer Name', 'Loan Amount', 'CIBIL Score', 'Status', 'Credit Underwriter', 'Created Date'],
          rows: rows.map(r => {
            const bureau = resolveBureauScore(r);
            return [
              r.lead_number,
              r.customer_name,
              `₹${Number(r.amount).toLocaleString('en-IN')}`,
              bureau.cibilScore !== null ? String(bureau.cibilScore) : 'Not Generated',
              r.status,
              r.reviewer,
              formatToIST(r.created_at)
            ];
          })
        };
      }

      if (p.includes('collection') || p.includes('recovery')) {
        const colData = await this.getCollectionCommandCenter();
        return {
          headers: ['Case / Loan ID', 'Customer Name', 'Total Amount', 'Balance Due', 'Due Date', 'Status', 'Assigned Officer'],
          rows: (colData.cases || []).map(c => [
            c.loanId || c.id,
            c.customerName,
            `₹${Number(c.invoiceAmount || 0).toLocaleString('en-IN')}`,
            `₹${Number(c.balanceDue || 0).toLocaleString('en-IN')}`,
            c.dueDate || '—',
            c.status || 'Active',
            c.assignedOfficer || 'Recovery Desk'
          ])
        };
      }

      return { headers: [], rows: [] };
    } catch (err) {
      console.warn('[Staff Model] getPanelCases note:', err.message);
      return { headers: [], rows: [] };
    }
  },

  /**
   * Get logs for a specific panel
   */
  async getPanelLogs(panel) {
    const p = (panel || 'telecaller').toUpperCase();

    try {
      if (p === 'SANCTION') {
        const [rows] = await pool.query(`
          SELECT id, action, remarks as detail, user_name as user, created_at 
          FROM (
            SELECT id, action, remarks, user_name, created_at FROM panel_logs WHERE panel_name = 'SANCTION'
            UNION ALL
            SELECT id + 500000 as id, action, remarks, user_name, created_at FROM sanction_panel_logs
            UNION ALL
            SELECT id + 1000000 as id, action, remarks, user_name, created_at
            FROM credit_panel_logs
            WHERE action NOT IN ('TAB_VIEW', 'DOC_VIEW')
              AND (
                panel_user_id IN (221, 222, 284)
                OR user_name IN ('Rajesh Mishra', 'Joti Jaipal', 'Sanction Officer', 'Sanction Head', 'Sanction Manager', 'Sanction Authority')
                OR action LIKE '%SANCTION%'
                OR action LIKE '%VIDEO_KYC%'
                OR action LIKE '%VIDEO KYC%'
              )
          ) combined
          ORDER BY created_at DESC, id DESC 
          LIMIT 50
        `);
        return rows.map(l => ({
          id: `LOG-${l.id}`,
          detail: l.detail || l.action,
          user: l.user || 'Sanction Officer',
          time: formatToIST(l.created_at)
        }));
      }

      if (p === 'CREDIT') {
        const [rows] = await pool.query(`
          SELECT id, action, remarks as detail, user_name as user, created_at 
          FROM panel_logs 
          WHERE panel_name = 'CREDIT'
            AND action NOT LIKE '%SANCTION%'
            AND action NOT LIKE '%VIDEO_KYC%'
            AND user_name NOT IN ('Rajesh Mishra', 'Joti Jaipal', 'Sanction Officer', 'Sanction Head', 'Sanction Manager', 'Sanction Authority')
          ORDER BY created_at DESC, id DESC 
          LIMIT 50
        `);
        return rows.map(l => ({
          id: `LOG-${l.id}`,
          detail: l.detail || l.action,
          user: l.user || 'Credit Officer',
          time: formatToIST(l.created_at)
        }));
      }

      const [rows] = await pool.query(`
        SELECT id, action, remarks as detail, user_name as user, created_at 
        FROM panel_logs 
        WHERE panel_name = ? OR panel_name = 'STAFF'
        ORDER BY id DESC 
        LIMIT 50
      `, [p]);

      return rows.map(l => ({
        id: `LOG-${l.id}`,
        detail: l.detail || l.action,
        user: l.user || 'System',
        time: formatToIST(l.created_at)
      }));
    } catch (err) {
      console.warn('[Staff Model] getPanelLogs note:', err.message);
      return [];
    }
  },

  /**
   * Get complete Telecaller Command Center data
   */
  async getTelecallerCommandCenter() {
    try {
      // 1. Fetch telecaller staff from panel_users with branch details
      const [callers] = await pool.query(`
        SELECT 
          pu.id, pu.name, pu.email, pu.phone, pu.referral_code, pu.status, pu.last_login_at, pu.last_seen_at, pu.created_at,
          pu.branch_id, b.name as branch_name, b.code as branch_code, b.city as branch_city
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE pu.role = 'TELECALLER'
        ORDER BY pu.id ASC
      `);

      // 2. Fetch live lead metrics per telecaller
      const [tcStats] = await pool.query(`
        SELECT 
          assigned_to,
          COUNT(*) as total_assigned,
          SUM(CASE WHEN status IN ('SENT_TO_FCU', 'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'DISBURSED', 'COMPLETED') THEN 1 ELSE 0 END) as closed
        FROM leads
        WHERE assigned_to IS NOT NULL
        GROUP BY assigned_to
      `);

      // 3. Today's calls from telecaller_panel_logs
      const [todayCalls] = await pool.query(`
        SELECT 
          panel_user_id,
          COUNT(*) as calls_today,
          MAX(created_at) as last_active
        FROM telecaller_panel_logs
        WHERE created_at >= CURDATE()
        GROUP BY panel_user_id
      `);

      const roster = callers.map(c => {
        const stat = tcStats.find(s => String(s.assigned_to) === String(c.id) || s.assigned_to === c.name);
        const callStat = todayCalls.find(s => s.panel_user_id === c.id);
        const assigned = Number(stat?.total_assigned || 0);
        const closed = Number(stat?.closed || 0);
        const perf = assigned > 0 ? Math.min(100, Math.round((closed / assigned) * 100)) : 100;
        const lastAct = callStat?.last_active ? new Date(callStat.last_active) : (c.last_seen_at ? new Date(c.last_seen_at) : (c.last_login_at ? new Date(c.last_login_at) : new Date(c.created_at || Date.now())));
        const lastActTs = c.last_seen_at ? new Date(c.last_seen_at).getTime() : (c.last_login_at ? new Date(c.last_login_at).getTime() : null);
        const diffSecs = lastActTs ? Math.max(0, Math.floor((Date.now() - lastActTs) / 1000)) : 999999;
        const isOnline = (c.status === 'ACTIVE' || c.status === '1') && diffSecs < 900;
        const isIdle = (c.status === 'ACTIVE' || c.status === '1') && !isOnline && diffSecs < 28800;

        return {
          id: `EMP-TC${String(c.id).padStart(2, '0')}`,
          dbId: c.id,
          name: c.name,
          email: c.email,
          phone: c.phone || '—',
          status: c.status === 'ACTIVE' ? 'Active' : 'Locked',
          currentStatus: isOnline ? 'ONLINE' : (c.status === 'ACTIVE' ? 'IDLE' : 'OFFLINE'),
          presenceStatus: isOnline ? 'ONLINE' : 'OFFLINE',
          isOnline,
          isIdle: !isOnline && c.status === 'ACTIVE',
          isOffline: c.status !== 'ACTIVE',
          branchId: c.branch_id || null,
          branchName: c.branch_name || null,
          branchCode: c.branch_code || null,
          branchCity: c.branch_city || null,
          assigned,
          assignedCount: assigned,
          closed,
          perf,
          callsToday: Number(callStat?.calls_today || 0),
          lastActive: formatToIST(lastAct),
          joined: new Date(c.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        };
      });

      // 4. Fetch Master Calling Queue
      const [leads] = await pool.query(`
        SELECT 
          l.id as lead_db_id,
          l.user_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as application_number,
          COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), 'Customer') as full_name,
          COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), NULLIF(TRIM(u.phone), ''), NULLIF(TRIM(l.whatsapp_number), ''), NULLIF(TRIM(l.alternate_mobile), ''), '—') as mobile_number,
          COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(u.email), ''), '—') as personal_email,
          COALESCE(u.city, '—') as city,
          COALESCE(NULLIF(TRIM(l.pan_number), ''), NULLIF(TRIM(u.pan_number), ''), '—') as pan_number,
          COALESCE(u.aadhaar_number, '—') as aadhaar_number,
          COALESCE(l.monthly_income, u.monthly_income, 0) as monthly_income,
          COALESCE(NULLIF(TRIM(u.employer_name), ''), NULLIF(TRIM(l.work_address), ''), '—') as company_name,
          COALESCE(l.approved_amount, l.requested_amount, 0) as loan_amount,
          COALESCE(l.requested_amount, 0) as requested_amount,
          COALESCE(l.approved_amount, 0) as approved_amount,
          COALESCE(l.loan_purpose, 'Personal Loan') as loan_purpose,
          COALESCE(l.status, 'TELECALLER_PENDING') as telecaller_stage,
          l.assigned_to as telecaller_id,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1),
            'Unassigned'
          ) as assigned_to,
          COALESCE(l.branch_id, pu_tc.branch_id) as branch_id,
          COALESCE(b.name, b_tc.name) as branch_name,
          COALESCE(b.code, b_tc.code) as branch_code,
          COALESCE(b.city, b_tc.city, null) as branch_city,
          (SELECT remarks FROM telecaller_panel_logs WHERE lead_id = l.id ORDER BY id DESC LIMIT 1) as last_remarks,
          (SELECT created_at FROM telecaller_panel_logs WHERE lead_id = l.id ORDER BY id DESC LIMIT 1) as last_call_time,
          l.created_at,
          l.updated_at,
          l.source as lead_source
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_tc ON pu_tc.branch_id = b_tc.id
        WHERE (l.current_stage = 'TELECALLER' OR l.status IN ('NEW_LEAD', 'TELECALLER_PENDING', 'DOCUMENTS_PENDING', 'FOLLOW_UP', 'CONNECTED', 'CALL_BACK', 'NOT_INTERESTED', 'DOCUMENTS_UPLOADED', 'FRESH_LEAD'))
          AND l.status NOT IN ('SENT_TO_FCU', 'FCU_HOLD', 'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SANCTION_APPROVED', 'DISBURSED', 'REJECTED', 'ONBOARDING_PENDING')
          AND (
            (l.name IS NOT NULL AND TRIM(l.name) != '')
            OR (u.name IS NOT NULL AND TRIM(u.name) != '')
            OR (l.mobile IS NOT NULL AND TRIM(l.mobile) != '')
            OR (u.mobile_number IS NOT NULL AND TRIM(u.mobile_number) != '')
            OR (l.whatsapp_number IS NOT NULL AND TRIM(l.whatsapp_number) != '')
          )
        ORDER BY l.id DESC
        LIMIT 200
      `);

      // 5. Activity stream from telecaller_panel_logs joined with leads & users
      const [logs] = await pool.query(`
        SELECT 
          tpl.id,
          tpl.lead_id,
          tpl.panel_user_id,
          tpl.user_name as caller_name,
          tpl.action,
          tpl.call_disposition,
          tpl.remarks,
          tpl.created_at,
          COALESCE(l.lead_number, CONCAT('LEAD-', tpl.lead_id)) AS lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', tpl.lead_id)) AS application_no,
          COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), ''), l.name, 'Customer') AS customer_name,
          COALESCE(NULLIF(u.mobile_number, ''), NULLIF(u.phone, ''), l.mobile, '—') AS mobile,
          COALESCE(l.branch_id, pu.branch_id) as branch_id,
          COALESCE(b.name, b_pu.name) as branch_name,
          COALESCE(b.code, b_pu.code) as branch_code
        FROM telecaller_panel_logs tpl
        LEFT JOIN leads l ON l.id = tpl.lead_id
        LEFT JOIN users u ON u.id = COALESCE(l.user_id, tpl.lead_id)
        LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_pu ON pu.branch_id = b_pu.id
        ORDER BY tpl.id DESC
        LIMIT 60
      `).catch(() => [[]]);

      const queue = leads.map(l => ({
        id: l.lead_number || `LEAD-${l.lead_db_id}`,
        workflowId: l.lead_db_id,
        dbId: l.lead_db_id,
        userId: l.user_id || l.lead_db_id,
        leadId: l.lead_db_id,
        leadNumber: l.lead_number,
        appNumber: l.lead_number,
        applicationNumber: l.lead_number,
        name: l.full_name,
        customerName: l.full_name,
        mobile: l.mobile_number,
        phone: l.mobile_number,
        email: l.personal_email,
        city: l.city,
        pan: l.pan_number,
        aadhaar: l.aadhaar_number ? `XXXX-XXXX-${l.aadhaar_number.slice(-4)}` : '—',
        salary: Number(l.monthly_income || 0),
        monthlyIncome: Number(l.monthly_income || 0),
        employer: l.company_name,
        companyName: l.company_name,
        loanAmount: Number(l.loan_amount || 0),
        requestedAmount: Number(l.requested_amount || 0),
        approvedAmount: Number(l.approved_amount || 0),
        purpose: l.loan_purpose,
        stage: l.telecaller_stage,
        rawStatus: l.telecaller_stage,
        status: l.telecaller_stage,
        branchId: l.branch_id || null,
        branchName: l.branch_name || null,
        branchCode: l.branch_code || null,
        branchCity: l.branch_city || null,
        telecallerId: l.telecaller_id || null,
        telecallerName: l.assigned_to || 'Unassigned',
        assignedTo: l.assigned_to || 'Unassigned',
        lastRemarks: l.last_remarks || '—',
        lastActivity: l.last_call_time ? formatToIST(l.last_call_time) : safeFormatDate(l.updated_at || l.created_at),
        source: l.lead_source || 'Direct',
        stageDate: l.last_call_time || l.updated_at || l.created_at,
        createdAt: safeFormatDate(l.created_at),
        created_at: l.created_at,
        updatedAt: safeFormatDate(l.updated_at || l.created_at),
        updated_at: l.updated_at || l.created_at
      }));

      const activityLogs = logs.map(l => ({
        id: `LOG-${l.id}`,
        dbId: l.id,
        leadId: l.lead_id,
        leadNumber: l.lead_number || (l.lead_id ? `FL-LEAD-${l.lead_id}` : 'General'),
        customerName: l.customer_name || 'Customer',
        mobile: l.mobile || '—',
        phone: l.mobile || '—',
        branchId: l.branch_id || null,
        branchName: l.branch_name || null,
        branchCode: l.branch_code || null,
        action: l.action || 'CALL_LOGGED',
        status: l.call_disposition || l.action || 'LOGGED',
        detail: l.remarks || l.action,
        details: l.remarks || l.action,
        caller: l.caller_name || 'Telecaller',
        callerName: l.caller_name || 'Telecaller',
        callerId: `EMP-TC${String(l.panel_user_id || 1).padStart(2, '0')}`,
        telecallerId: l.panel_user_id || 1,
        time: formatToIST(l.created_at),
        createdAt: safeFormatDate(l.created_at),
        created_at: l.created_at
      }));

      return {
        roster,
        queue,
        cases: queue,
        activity: activityLogs,
        activityLogs,
        summary: {
          totalLeads: leads.length,
          unassigned: leads.filter(l => !l.assigned_to || l.assigned_to === 'Unassigned').length,
          assigned: leads.filter(l => l.assigned_to && l.assigned_to !== 'Unassigned').length,
          onlineStaff: roster.filter(r => r.status === 'Active').length
        }
      };
    } catch (err) {
      console.error('[Staff Model getTelecallerCommandCenter Error]:', err);
      throw err;
    }
  },

  /**
   * Auto-distribute unassigned leads to active telecallers strictly according to Admin-Configured Branch Percentages
   */
  async autoDistributeTelecallerQueue({ adminName = 'System Auto-Distributor', forceAllStaff = true } = {}) {
    try {
      const result = await leadDistributionEngine.distributePendingQueue(100, adminName);
      return result;
    } catch (err) {
      console.warn('[Staff Model autoDistributeTelecallerQueue Note]:', err.message);
      return { distributedCount: 0, message: err.message };
    }
  },

  /**
   * Reassign a telecaller queue item manually (Syncs TL attribution & Branch hierarchy)
   */
  async reassignTelecallerQueueItem(leadId, targetCallerId, { adminName = 'Master Admin', remarks = '' } = {}) {
    const cleanLeadId = String(leadId).replace(/\D/g, '');
    const cleanCallerId = String(targetCallerId).replace(/\D/g, '');

    const [callers] = await pool.query(
      'SELECT id, name, role, branch_id, branch_manager_id, team_leader_id, status, last_seen_at, last_login_at FROM panel_users WHERE id = ?',
      [cleanCallerId]
    );
    if (!callers || callers.length === 0) throw new Error('Target telecaller not found.');

    const caller = callers[0];
    const updateFields = [
      'assigned_to = ?',
      'reviewed_by = ?',
      'current_stage = "TELECALLER"',
      'updated_at = NOW()'
    ];
    const updateParams = [caller.id, caller.name];

    if (caller.branch_id) {
      updateFields.push('branch_id = ?');
      updateParams.push(caller.branch_id);

      let bmId = caller.branch_manager_id || null;
      if (!bmId) {
        const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ? LIMIT 1', [caller.branch_id]).catch(() => [[]]);
        bmId = bRows?.[0]?.manager_id || null;
      }
      updateFields.push('branch_manager_id = ?');
      updateParams.push(bmId);
    }

    // "jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye"
    // Attribute team_leader_id strictly to a valid TEAM_LEADER/TL in the caller's branch
    const callerRoleUpper = String(caller.role || '').toUpperCase();
    let tlCredit = null;
    if (['TEAM_LEADER', 'TL'].includes(callerRoleUpper)) {
      tlCredit = caller.id;
    } else if (caller.team_leader_id) {
      const [tlRows] = await pool.query(
        'SELECT id, branch_id, role FROM panel_users WHERE id = ? LIMIT 1',
        [caller.team_leader_id]
      ).catch(() => [[]]);
      const tlObj = tlRows?.[0];
      if (tlObj && ['TEAM_LEADER', 'TL'].includes(String(tlObj.role || '').toUpperCase()) && (!caller.branch_id || Number(tlObj.branch_id) === Number(caller.branch_id))) {
        tlCredit = tlObj.id;
      }
    }
    if (!tlCredit && caller.branch_id) {
      const [branchTLRows] = await pool.query(
        'SELECT id FROM panel_users WHERE branch_id = ? AND role IN ("TEAM_LEADER", "TL") AND (status = "ACTIVE" OR status = "1") ORDER BY id ASC LIMIT 1',
        [caller.branch_id]
      ).catch(() => [[]]);
      tlCredit = branchTLRows?.[0]?.id || null;
    }
    if (tlCredit) {
      updateFields.push('team_leader_id = ?');
      updateParams.push(String(tlCredit));
    } else if (caller.branch_id) {
      updateFields.push('team_leader_id = NULL');
    }

    updateParams.push(cleanLeadId);
    await pool.query(`UPDATE leads SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

    try {
      await pool.query(
        'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "MANUALLY_REASSIGNED", ?, NOW())',
        [cleanLeadId, caller.id, caller.name, `Lead #${cleanLeadId} reassigned to ${caller.name} (TL Credit: #${caller.team_leader_id || 'HO'}) by ${adminName}. Remarks: ${remarks}`]
      );
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "TELECALLER", ?, "LEAD_REASSIGNED", ?, NOW())',
        [cleanLeadId, caller.id, adminName, `Lead #${cleanLeadId} reassigned to ${caller.name} (RM) by ${adminName}`]
      );
      await pool.query(
        'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "TELECALLER", ?, ?, ?, ?, ?)',
        [cleanLeadId, caller.id, caller.name, adminName, remarks || 'RM Reassignment', `Reassigned to ${caller.name} by ${adminName}`]
      ).catch(() => {});
    } catch { }

    return { success: true, leadId: cleanLeadId, assignedTo: caller.name, teamLeaderId: caller.team_leader_id };
  },

  /**
   * Get FCU Command Center Data
   */
  async getFCUCommandCenter() {
    try {
      const ALL_FCU_STATUS_ENUMS = [
        'SENT_TO_FCU',
        'FCU_PENDING',
        'FCU_IN_PROGRESS',
        'FCU_APPROVED',
        'FCU_REJECTED',
        'FCU_FIELD_VERIFICATION',
        'FCU_FIELD_WAIVE',
        'SENT_TO_CREDIT_BY_FCU',
        'SENT_TO_CREDIT',
        'CREDIT_PENDING',
        'CREDIT_IN_PROGRESS',
        'CREDIT_HOLD',
        'CREDIT_APPROVED',
        'CREDIT_REJECTED',
        'SENT_TO_SANCTION',
        'SANCTION_HOLD',
        'SENT_TO_CREDIT_BY_SANCTION',
        'SENT_TO_FCU_BY_CREDIT'
      ];

      const [officers] = await pool.query(`
        SELECT 
          pu.id, pu.name, pu.email, pu.phone, pu.role, pu.status, pu.last_login_at, pu.last_seen_at, pu.created_at,
          pu.branch_id, b.name as branch_name, b.code as branch_code, b.city as branch_city
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (pu.role IN ('CREDIT', 'CREDIT_OFFICER', 'UNDERWRITER', 'FCU', 'CREDIT_TEAM_LEADER', 'CREDIT_MANAGER')) AND (pu.status = 'ACTIVE' OR pu.status = '1')
        ORDER BY pu.id ASC
      `);

      const [cases] = await pool.query(`
        SELECT 
          l.id as lead_db_id,
          l.user_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as application_number,
          COALESCE(l.name, u.name, 'Customer') as full_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '—') as mobile_number,
          COALESCE(l.email, u.email, '—') as email,
          COALESCE(u.city, '—') as city,
          COALESCE(l.pan_number, u.pan_number, pan.pan_number, '—') as pan_number,
          COALESCE(u.aadhaar_number, '—') as aadhaar_number,
          COALESCE(l.monthly_income, u.monthly_income, cam.appraised_salary, 0) as monthly_income,
          COALESCE(u.employer_name, '—') as employer_name,
          COALESCE(l.requested_amount, 0) as requested_amount,
          COALESCE(l.approved_amount, cam.loan_approved, cam.loan_amount, l.requested_amount, 0) as loan_amount,
          COALESCE(l.approved_amount, cam.loan_approved, cam.loan_amount, 0) as approved_amount,
          l.cibil_score as l_cibil_score,
          l.crif_score as l_crif_score,
          l.experian_score as l_experian_score,
          COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
          COALESCE(crd_l.score, crd_u.score) as crd_score,
          COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
          COALESCE(crd_l.experian_score, crd_u.experian_score) as crd_experian_score,
          COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
          COALESCE(crd_l.ai_score_interpretation, crd_u.ai_score_interpretation) as ai_score_interpretation,
          cam.cibil_score as cam_cibil_score,
          u.pan_data,
          u.aadhaar_data,
          pan.is_verified as pan_is_verified,
          CASE WHEN (u.aadhaar_number IS NOT NULL AND u.aadhaar_number != '') OR u.aadhaar_data IS NOT NULL THEN 1 ELSE 0 END as aadhaar_is_verified,
          COALESCE(l.status, 'SENT_TO_FCU') as fcu_status,
          COALESCE(l.current_stage, 'FCU') as current_stage,
          pu_fcu.id as officer_db_id,
          COALESCE(pu_fcu.name, pu_cm_fcu.name, 'Unassigned') as reviewer_name,
          COALESCE(pu_fcu.id, pu_cm_fcu.id) as resolved_officer_id,
          COALESCE(l.branch_id, pu_cm_fcu.branch_id, pu_fcu.branch_id) as branch_id,
          COALESCE(b.name, b_cm_fcu.name, b_fcu.name) as branch_name,
          COALESCE(b.code, b_cm_fcu.code, b_fcu.code) as branch_code,
          COALESCE(b.city, b_cm_fcu.city, b_fcu.city, null) as branch_city,
          l.reviewed_by,
          l.rejection_reason,
          l.rejected_by,
          l.rejected_at,
          l.fi_assigned_at,
          l.credit_assigned_at,
          l.sanction_assigned_at,
          l.disbursement_date,
          l.created_at,
          l.updated_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN (
          SELECT user_id, pan_number, is_verified,
                 ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY id DESC) as rn
          FROM pan_card_details
        ) pan ON (pan.rn = 1 AND pan.user_id = l.user_id AND l.user_id IS NOT NULL)
        LEFT JOIN (
          SELECT lead_id, user_id, appraised_salary, loan_approved, loan_amount, cibil_score,
                 ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
          FROM cam_details
        ) cam ON (cam.rn = 1 AND (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL)))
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
        LEFT JOIN panel_users pu_cm_fcu ON (
          pu_cm_fcu.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
          AND pu_cm_fcu.role IN ('CREDIT', 'CREDIT_OFFICER', 'UNDERWRITER', 'FCU', 'CREDIT_TEAM_LEADER', 'CREDIT_MANAGER')
        )
        LEFT JOIN panel_users pu_fcu ON (
          pu_fcu.role IN ('CREDIT', 'CREDIT_OFFICER', 'UNDERWRITER', 'FCU', 'CREDIT_TEAM_LEADER', 'CREDIT_MANAGER') AND 
          (l.reviewed_by = pu_fcu.name OR l.reviewed_by LIKE CONCAT('%', pu_fcu.name, '%') OR CAST(l.reviewed_by AS CHAR) = CAST(pu_fcu.id AS CHAR))
        )
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_cm_fcu ON pu_cm_fcu.branch_id = b_cm_fcu.id
        LEFT JOIN branches b_fcu ON pu_fcu.branch_id = b_fcu.id
        WHERE (
          l.status IN (
            'SENT_TO_FCU',
            'FCU_PENDING',
            'FCU_IN_PROGRESS',
            'FCU_APPROVED',
            'FCU_REJECTED',
            'FCU_FIELD_VERIFICATION',
            'FCU_FIELD_WAIVE',
            'SENT_TO_CREDIT_BY_FCU',
        'SENT_TO_CREDIT',
        'CREDIT_PENDING',
        'CREDIT_IN_PROGRESS',
        'CREDIT_HOLD',
        'CREDIT_APPROVED',
        'CREDIT_REJECTED',
        'SENT_TO_SANCTION',
        'SANCTION_HOLD',
        'SENT_TO_CREDIT_BY_SANCTION',
        'SENT_TO_FCU_BY_CREDIT'
          )
          OR (l.current_stage = 'FCU' AND l.status NOT IN (
            'NEW', 'NEW_LEAD', 'PENDING',
            'ONBOARDING_PENDING', 'ONBOARDING_COMPLETED',
            'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED',
            'FOLLOW_UP', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER', 'BUSY', 'NUMBER_NOT_REACHABLE',
            'CREDIT_REVIEW', 'CREDIT_PENDING', 'CREDIT_HOLD', 'CAM_SAVED', 'CAM_APPROVED', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED'
          ))
        )
        ORDER BY l.id DESC
      `);

      const [logs] = await pool.query(`
        SELECT 
          fpl.id,
          fpl.lead_id,
          fpl.panel_user_id,
          fpl.user_name as officer_name,
          fpl.action,
          fpl.verification_type,
          fpl.verification_status,
          fpl.old_status,
          fpl.new_status,
          fpl.remarks,
          fpl.created_at,
          COALESCE(l.lead_number, CONCAT('LEAD-', fpl.lead_id)) AS lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', fpl.lead_id)) AS application_no,
          COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), ''), l.name, 'Applicant') AS customer_name,
          COALESCE(NULLIF(u.mobile_number, ''), NULLIF(u.phone, ''), l.mobile, '—') AS mobile,
          COALESCE(l.branch_id, pu.branch_id) as branch_id,
          COALESCE(b.name, b_pu.name) as branch_name,
          COALESCE(b.code, b_pu.code) as branch_code
        FROM fcu_panel_logs fpl
        LEFT JOIN leads l ON l.id = fpl.lead_id
        LEFT JOIN users u ON u.id = COALESCE(l.user_id, fpl.lead_id)
        LEFT JOIN panel_users pu ON fpl.panel_user_id = pu.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_pu ON pu.branch_id = b_pu.id
        ORDER BY fpl.id DESC
        LIMIT 100
      `).catch(() => [[]]);

      const formattedCases = cases.map(c => {
        const s = String(c.fcu_status || '').toUpperCase();

        const isApproved = ['SENT_TO_CREDIT_BY_FCU', 'FCU_APPROVED', 'DISBURSED', 'COMPLETED', 'ACTIVE'].includes(s);
        const isRejected = s.includes('REJECT') || s.includes('FRAUD') || s === 'FRAUD';
        const isHold = s.includes('HOLD') || s === 'FCU_HOLD';
        const isField = s.includes('FIELD') || s === 'FCU_FIELD_VERIFICATION';

        const fcuCategory = isRejected ? 'FCU_REJECTED' :
          isApproved ? 'FCU_APPROVED' :
            isHold ? 'FCU_HOLD' :
              isField ? 'FCU_FIELD_VERIFICATION' : 'SENT_TO_FCU';

        const panVerified = Boolean(c.pan_data || c.pan_is_verified || (c.pan_number && c.pan_number.length === 10 && c.pan_number !== '—'));
        const aadhaarVerified = Boolean(c.aadhaar_data || (c.aadhaar_number && c.aadhaar_number.length >= 12));
        const fieldStatus = 'Digital Verified ✓';

        const rawReviewer = (c.reviewed_by || '').trim();
        let officerName = 'Unassigned';
        let officerId = null;

        if (c.resolved_officer_id) {
          officerId = c.resolved_officer_id;
          officerName = c.reviewer_name;
        } else if (c.officer_db_id) {
          officerId = c.officer_db_id;
          officerName = c.reviewer_name;
        } else if (rawReviewer && rawReviewer !== 'Credit Desk' && rawReviewer !== 'FCU Desk' && rawReviewer !== 'Unassigned') {
          const matched = officers.find(o => o.name.toLowerCase() === rawReviewer.toLowerCase() || rawReviewer.toLowerCase().includes(o.name.toLowerCase()) || String(o.id) === rawReviewer);
          if (matched) {
            officerName = matched.name;
            officerId = matched.id;
          }
        }

        const bureau = resolveBureauScore(c);

        return {
          id: c.lead_number || `LEAD-${c.lead_db_id}`,
          workflowId: c.lead_db_id,
          dbId: c.lead_db_id,
          userId: c.user_id || c.lead_db_id,
          leadId: c.lead_db_id,
          leadNumber: c.lead_number,
          appNumber: c.lead_number,
          applicationNumber: c.lead_number,
          name: c.full_name,
          customerName: c.full_name,
          mobile: c.mobile_number,
          phone: c.mobile_number,
          email: c.email,
          city: c.city,
          pan: c.pan_number,
          aadhaar: c.aadhaar_number ? (c.aadhaar_number.length >= 4 ? `XXXX-XXXX-${c.aadhaar_number.slice(-4)}` : c.aadhaar_number) : '—',
          panVerified,
          aadhaarVerified,
          employer: c.employer_name,
          salary: Number(c.monthly_income || 0),
          monthlyIncome: Number(c.monthly_income || 0),
          loanAmount: Number(c.loan_amount || 0),
          requestedAmount: Number(c.requested_amount || 0),
          approvedAmount: Number(c.approved_amount || 0),
          cibilScore: bureau.cibilScore,
          cibilGrade: bureau.cibilGrade,
          bureauSource: bureau.bureauSource,
          crifScore: bureau.crifScore,
          experianScore: bureau.experianScore,
          fieldStatus,
          branchId: c.branch_id || null,
          branchName: c.branch_name || null,
          branchCode: c.branch_code || null,
          branchCity: c.branch_city || null,
          reviewedBy: c.reviewed_by,
          officerId,
          officerName,
          assignedOfficer: officerName,
          stage: c.fcu_status,
          rawStatus: c.fcu_status,
          status: c.fcu_status,
          fcuCategory,
          rejectionReason: c.rejection_reason,
          rejectedBy: c.rejected_by,
          rejectedAt: c.rejected_at ? formatToIST(c.rejected_at) : null,
          creditAssignedAt: c.credit_assigned_at ? formatToIST(c.credit_assigned_at) : null,
          credit_assigned_at: c.credit_assigned_at || null,
          sanctionAssignedAt: c.sanction_assigned_at ? formatToIST(c.sanction_assigned_at) : null,
          sanction_assigned_at: c.sanction_assigned_at || null,
          disbursedAt: c.disbursement_date ? formatToIST(c.disbursement_date) : null,
          stageDate: c.sanction_assigned_at || c.credit_assigned_at || c.updated_at || c.created_at,
          createdAt: safeFormatDate(c.created_at),
          created_at: c.created_at,
          updatedAt: safeFormatDate(c.updated_at),
          updated_at: c.updated_at
        };
      });

      const fcuActivityLogs = logs.map(l => ({
        id: `LOG-${l.id}`,
        dbId: l.id,
        leadId: l.lead_id,
        leadNumber: l.lead_number || (l.lead_id ? `FL-LEAD-${l.lead_id}` : 'General'),
        customerName: l.customer_name || 'Applicant',
        mobile: l.mobile || '—',
        phone: l.mobile || '—',
        branchId: l.branch_id || null,
        branchName: l.branch_name || null,
        branchCode: l.branch_code || null,
        action: l.action || 'VERIFICATION_LOGGED',
        status: l.action || l.verification_status || 'VERIFIED',
        detail: l.remarks || l.action,
        details: l.remarks || l.action,
        officer: l.officer_name || 'Credit Officer',
        officerName: l.officer_name || 'Credit Officer',
        officerId: l.panel_user_id ? `EMP-CR${String(l.panel_user_id).padStart(2, '0')}` : 'CREDIT-DESK',
        time: formatToIST(l.created_at),
        createdAt: safeFormatDate(l.created_at),
        created_at: l.created_at
      }));

      // Initialize global status counts for EVERY FCU enum with 0
      const globalStatusCounts = {};
      ALL_FCU_STATUS_ENUMS.forEach(st => {
        globalStatusCounts[st] = 0;
      });

      formattedCases.forEach(c => {
        const st = c.status;
        if (globalStatusCounts[st] !== undefined) {
          globalStatusCounts[st]++;
        } else {
          globalStatusCounts[st] = 1;
        }
      });

      const roster = officers.map(o => {
        const officerCases = formattedCases.filter(c =>
          (c.officerId && Number(c.officerId) === Number(o.id)) ||
          (c.reviewedBy && (c.reviewedBy === o.name || c.reviewedBy.toLowerCase().includes(o.name.toLowerCase()) || String(c.reviewedBy) === String(o.id))) ||
          (c.officerName && c.officerName.toLowerCase() === o.name.toLowerCase())
        );

        const assigned = officerCases.length;
        const closed = officerCases.filter(c => c.fcuCategory === 'FCU_APPROVED' || c.fcuCategory === 'DISBURSED').length;
        const rejected = officerCases.filter(c => c.fcuCategory === 'FCU_REJECTED').length;
        const hold = officerCases.filter(c => c.fcuCategory === 'FCU_HOLD').length;
        const pending = officerCases.filter(c => c.fcuCategory === 'SENT_TO_FCU' || c.fcuCategory === 'FCU_FIELD_VERIFICATION').length;
        const perf = assigned > 0 ? Math.min(100, Math.round((closed / assigned) * 100)) : 100;

        const lastAct = o.last_seen_at ? new Date(o.last_seen_at) : (o.last_login_at ? new Date(o.last_login_at) : new Date(o.created_at || Date.now()));
        const lastActTs = o.last_seen_at ? new Date(o.last_seen_at).getTime() : (o.last_login_at ? new Date(o.last_login_at).getTime() : null);
        const diffSecs = lastActTs ? Math.max(0, Math.floor((Date.now() - lastActTs) / 1000)) : 999999;
        const isOnline = (o.status === 'ACTIVE' || o.status === '1') && diffSecs < 900;
        const isIdle = (o.status === 'ACTIVE' || o.status === '1') && !isOnline && diffSecs < 28800;

        // Individual Status Breakdown for this officer
        const officerStatusCounts = {};
        ALL_FCU_STATUS_ENUMS.forEach(st => {
          officerStatusCounts[st] = 0;
        });
        officerCases.forEach(c => {
          const st = c.status;
          if (officerStatusCounts[st] !== undefined) {
            officerStatusCounts[st]++;
          } else {
            officerStatusCounts[st] = 1;
          }
        });

        const freshCount = officerCases.filter(x => ['sent_to_fcu', 'fcu_pending'].includes(String(x.rawStatus || x.stage || '').toLowerCase())).length;
        const inProgressCount = officerCases.filter(x => ['fcu_in_progress', 'fcu_review', 'fcu_verification'].includes(String(x.rawStatus || x.stage || '').toLowerCase())).length;
        const samplingCount = officerCases.filter(x => String(x.rawStatus || x.stage || '').toLowerCase().includes('sampling')).length;
        const holdCount = officerCases.filter(x => String(x.rawStatus || x.stage || '').toLowerCase().includes('hold')).length;
        const fieldCount = officerCases.filter(x => String(x.rawStatus || x.stage || '').toLowerCase().includes('field_verification')).length;
        const waiveCount = officerCases.filter(x => String(x.rawStatus || x.stage || '').toLowerCase().includes('field_waive')).length;
        const creditRecheckCount = officerCases.filter(x => String(x.rawStatus || x.stage || '').toLowerCase().includes('fcu_by_credit')).length;
        const approvedCount = officerCases.filter(x => ['fcu_approved', 'sent_to_credit_by_fcu', 'sent_to_credit'].includes(String(x.rawStatus || x.stage || '').toLowerCase())).length;
        const disbursedCount = officerCases.filter(x => ['disbursed', 'completed', 'active'].includes(String(x.rawStatus || x.stage || '').toLowerCase())).length;
        const rejectedCount = officerCases.filter(x => String(x.rawStatus || x.stage || '').toLowerCase().includes('reject') || String(x.rawStatus || x.stage || '').toLowerCase().includes('fraud')).length;

        return {
          id: `EMP-FC${String(o.id).padStart(2, '0')}`,
          dbId: o.id,
          name: o.name,
          email: o.email,
          phone: o.phone || '—',
          status: o.status === 'ACTIVE' ? 'Active' : 'Locked',
          currentStatus: isOnline ? 'ONLINE' : (o.status === 'ACTIVE' ? 'IDLE' : 'OFFLINE'),
          presenceStatus: isOnline ? 'ONLINE' : (o.status === 'ACTIVE' ? 'IDLE' : 'OFFLINE'),
          isOnline,
          isIdle: !isOnline && o.status === 'ACTIVE',
          isOffline: o.status !== 'ACTIVE',
          branchId: o.branch_id || null,
          branchName: o.branch_name || null,
          branchCode: o.branch_code || null,
          branchCity: o.branch_city || null,
          assigned,
          assignedCount: assigned,
          closed,
          rejected,
          hold,
          pending,
          perf,
          statusCounts: officerStatusCounts,
          statusBreakdown: {
            fresh: freshCount,
            inProgress: inProgressCount,
            sampling: samplingCount,
            hold: holdCount,
            fieldVerification: fieldCount,
            fieldWaived: waiveCount,
            creditRecheck: creditRecheckCount,
            approved: approvedCount,
            disbursed: disbursedCount,
            rejected: rejectedCount
          },
          lastLogin: formatToIST(o.last_login_at || o.created_at),
          lastActive: formatToIST(lastAct),
          joined: new Date(o.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        };
      });

      const unassignedCases = formattedCases.filter(c => !c.officerId && (c.officerName === 'Unassigned' || !c.reviewedBy));

      return {
        roster,
        cases: formattedCases,
        queue: formattedCases,
        activity: fcuActivityLogs,
        activityLogs: fcuActivityLogs,
        statusEnums: ALL_FCU_STATUS_ENUMS,
        leadMetrics: {
          tabs: globalStatusCounts,
          groups: {
            freshSentToFcu: (globalStatusCounts['SENT_TO_FCU'] || 0) + (globalStatusCounts['FCU_PENDING'] || 0),
            fcuInProgress: (globalStatusCounts['FCU_IN_PROGRESS'] || 0) + (globalStatusCounts['FCU_REVIEW'] || 0),
            samplingRequired: globalStatusCounts['FCU_SAMPLING_REQUIRED'] || 0,
            fcuHold: (globalStatusCounts['FCU_HOLD'] || 0) + (globalStatusCounts['HOLD'] || 0),
            fieldVerification: globalStatusCounts['FCU_FIELD_VERIFICATION'] || 0,
            fieldWaived: globalStatusCounts['FCU_FIELD_WAIVE'] || 0,
            creditRecheck: globalStatusCounts['SENT_TO_FCU_BY_CREDIT'] || 0,
            fcuApproved: (globalStatusCounts['FCU_APPROVED'] || 0) + (globalStatusCounts['SENT_TO_CREDIT_BY_FCU'] || 0) + (globalStatusCounts['SENT_TO_CREDIT'] || 0),
            disbursed: globalStatusCounts['DISBURSED'] || 0,
            fcuRejected: (globalStatusCounts['FCU_REJECTED'] || 0) + (globalStatusCounts['REJECTED_BY_FCU'] || 0) + (globalStatusCounts['REJECTED'] || 0) + (globalStatusCounts['FRAUD'] || 0)
          }
        },
        summary: {
          totalCases: formattedCases.length,
          unassigned: unassignedCases.length,
          pending: formattedCases.filter(c => c.fcuCategory !== 'FCU_APPROVED').length,
          currentlyInFcu: formattedCases.filter(c => ['SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'FCU_REVIEW', 'FCU_HOLD'].includes(c.fcuCategory) || String(c.rawStatus).includes('FCU')).length,
          sentToFcu: formattedCases.filter(c => ['SENT_TO_FCU', 'FCU_PENDING'].includes(String(c.rawStatus || c.stage))).length,
          fcuHold: formattedCases.filter(c => String(c.rawStatus || c.stage).includes('HOLD')).length,
          passedLeads: formattedCases.filter(c => c.fcuCategory === 'FCU_APPROVED' || c.fcuCategory === 'DISBURSED').length,
          fcuApproved: formattedCases.filter(c => ['FCU_APPROVED', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT'].includes(String(c.rawStatus || c.stage))).length,
          disbursed: formattedCases.filter(c => String(c.rawStatus || c.stage) === 'DISBURSED').length,
          fcuRejected: formattedCases.filter(c => c.fcuCategory === 'FCU_REJECTED').length,
          activeOfficers: officers.filter(o => o.status === 'ACTIVE').length,
          onlineOfficers: officers.filter(o => o.status === 'ACTIVE' && o.last_login_at && (new Date() - new Date(o.last_login_at)) < (4 * 3600 * 1000)).length
        }
      };
    } catch (err) {
      console.error('[Staff Model getFCUCommandCenter Error]:', err);
      throw err;
    }
  },

  /**
   * Auto-distribute unassigned FCU queue equally to FCU officers (Smart Load-Balanced)
   */
  async autoDistributeFcuQueue({ adminName = 'System Auto-Distributor', forceAllStaff = false } = {}) {
    try {
      const [unassigned] = await pool.query(`
        SELECT id, name, user_id 
        FROM leads 
        WHERE (reviewed_by IS NULL OR reviewed_by = '' OR reviewed_by = 'Unassigned' OR reviewed_by = 'Credit Desk' OR reviewed_by = 'FCU Desk')
          AND (
            status IN ('SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'FCU_REVIEW', 'FCU_HOLD', 'SENT_TO_FCU_BY_CREDIT')
            OR current_stage = 'FCU'
          )
        LIMIT 50
      `);

      if (!unassigned || unassigned.length === 0) {
        return { distributedCount: 0, message: 'No unassigned FCU cases.' };
      }

      const [officers] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name, 
          pu.email,
          pu.last_login_at,
          pu.last_seen_at,
          COALESCE(active_q.active_count, 0) AS active_cases,
          COALESCE(last_assign_q.last_assigned_at, '2000-01-01 00:00:00') AS last_assigned_at
        FROM panel_users pu
        LEFT JOIN (
          SELECT reviewed_by, COUNT(*) as active_count
          FROM leads
          WHERE reviewed_by IS NOT NULL 
            AND (current_stage = 'FCU' OR status LIKE '%FCU%')
            AND status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED')
          GROUP BY reviewed_by
        ) active_q ON (active_q.reviewed_by = pu.name OR active_q.reviewed_by = pu.id)
        LEFT JOIN (
          SELECT panel_user_id, MAX(created_at) as last_assigned_at
          FROM fcu_panel_logs
          WHERE action = 'AUTO_DISTRIBUTED' OR action = 'REASSIGNED_FCU'
          GROUP BY panel_user_id
        ) last_assign_q ON last_assign_q.panel_user_id = pu.id
        WHERE (pu.role = 'FCU' OR pu.role = 'FCU_OFFICER') 
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
          AND (
            pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            OR (pu.last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND pu.last_seen_at IS NULL)
          )
      `);

      if (!officers || officers.length === 0) {
        return { distributedCount: 0, message: 'All FCU officers are currently OFFLINE. Cases remain safely in queue.' };
      }

      const officerPool = officers.map(o => ({
        ...o,
        active_cases: Number(o.active_cases || 0),
        last_assigned_time: new Date(o.last_assigned_at).getTime(),
        isOnline: true
      }));

      let count = 0;
      for (const item of unassigned) {
        officerPool.sort((a, b) => {
          if (a.active_cases !== b.active_cases) return a.active_cases - b.active_cases;
          if (a.last_assigned_time !== b.last_assigned_time) return a.last_assigned_time - b.last_assigned_time;
          return a.id - b.id;
        });

        const chosenOfficer = officerPool[0];
        if (!chosenOfficer) continue;

        await pool.query(
          'UPDATE leads SET reviewed_by = ?, updated_at = NOW() WHERE id = ?',
          [chosenOfficer.name, item.id]
        );

        try {
          await pool.query(
            'INSERT INTO fcu_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "AUTO_DISTRIBUTED", ?, NOW())',
            [item.id, chosenOfficer.id, chosenOfficer.name, `FCU case #${item.id} assigned to ${chosenOfficer.name} by ${adminName} (Load-Balanced)`]
          );
        } catch { }

        chosenOfficer.active_cases += 1;
        chosenOfficer.last_assigned_time = Date.now();
        count++;
      }

      return { distributedCount: count, message: `Successfully distributed ${count} FCU cases across officers.` };
    } catch (err) {
      console.warn('[Staff Model autoDistributeFcuQueue Note]:', err.message);
      return { distributedCount: 0, message: err.message };
    }
  },

  /**
   * Reassign FCU case
   */
  async reassignFCUCase(leadId, targetOfficerId, { adminName = 'Master Admin', remarks = '' } = {}) {
    const cleanLeadId = String(leadId).replace(/\D/g, '');
    const cleanOfficerId = String(targetOfficerId).replace(/\D/g, '');

    const [officers] = await pool.query('SELECT id, name FROM panel_users WHERE id = ?', [cleanOfficerId]);
    if (!officers || officers.length === 0) throw new Error('Target FCU officer not found.');

    const officer = officers[0];
    await pool.query('UPDATE leads SET reviewed_by = ?, updated_at = NOW() WHERE id = ?', [officer.name, cleanLeadId]);

    try {
      await pool.query(
        'INSERT INTO fcu_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "REASSIGNED_FCU", ?, NOW())',
        [cleanLeadId, officer.id, officer.name, `FCU Case #${cleanLeadId} reassigned to ${officer.name} by ${adminName}. Remarks: ${remarks}`]
      );
    } catch { }

    return { success: true, leadId: cleanLeadId, assignedTo: officer.name };
  },

  /**
   * Get Credit Command Center Data
   */

  /**
   * Get Sanction Team Command Center Data
   */
  async getSanctionCommandCenter(branchId = null) {
    try {
      const ALL_SANCTION_STATUS_ENUMS = [
        'SENT_TO_SANCTION',
        'SANCTION_HOLD',
        'SANCTION_PENDING',
        'CAM_PENDING',
        'CAM_SAVED',
        'CAM_APPROVED',
        'SANCTION_SENT',
        'SANCTION_ACCEPTED',
        'SANCTION_APPROVED',
        'SANCTION_REJECTED',
        'AGREEMENT_PENDING',
        'AGREEMENT_SENT',
        'AGREEMENT_ACCEPTED',
        'LOAN_AGREEMENT_SENT',
        'LOAN_AGREEMENT_ACCEPTED',
        'VIDEO_KYC_PENDING',
        'VIDEO_KYC_SENT',
        'VIDEO_KYC_ACCEPTED',
        'VIDEO_KYC_APPROVED',
        'VIDEO_KYC_REJECTED',
        'ENACH_PENDING',
        'ENACH_SENT',
        'ENACH_ACCEPTED',
        'ENACH_ACTIVE',
        'ENACH_FAILED',
        'SENT_TO_ACCOUNTS',
        'SENT_TO_ACCOUNT',
        'DISBURSEMENT_PENDING',
        'DISBURSEMENT_INITIATED',
        'DISBURSED',
        'FUNDS_TRANSFERRED',
        'REJECTED'
      ];

      let officersQuery = `
        SELECT 
          pu.id, pu.name, pu.email, pu.phone, pu.role, pu.status, pu.last_login_at, pu.last_seen_at, pu.created_at,
          pu.branch_id, b.name as branch_name, b.code as branch_code, b.city as branch_city
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (pu.role = 'SANCTION' OR pu.role = 'SANCTION_OFFICER' OR pu.role = 'SANCTION_MANAGER' OR pu.role = 'CREDIT_MANAGER') AND (pu.status = 'ACTIVE' OR pu.status = '1')
      `;
      const officersParams = [];
      if (branchId) {
        officersQuery += ` AND (branch_id = ? OR branch_id IS NULL OR branch_manager_id = (SELECT manager_id FROM branches WHERE id = ? LIMIT 1))`;
        officersParams.push(Number(branchId), Number(branchId));
      }
      officersQuery += ` ORDER BY id ASC`;

      const [managers] = await pool.query(officersQuery, officersParams);
      const sanctionManagerIds = new Set(managers.map(m => Number(m.id)));

      let casesQuery = `
        SELECT 
          l.id as lead_db_id,
          l.user_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as application_number,
          COALESCE(l.name, u.name, 'Customer') as full_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '—') as mobile_number,
          COALESCE(l.email, u.email, '—') as email,
          COALESCE(u.city, '—') as city,
          COALESCE(l.pan_number, u.pan_number, '—') as pan_number,
          COALESCE(u.aadhaar_number, '—') as aadhaar_number,
          COALESCE(l.monthly_income, u.monthly_income, cam.appraised_salary, 0) as monthly_income,
          COALESCE(u.employer_name, '—') as employer_name,
          COALESCE(l.approved_amount, cam.loan_approved, cam.loan_amount, l.requested_amount, 0) as loan_amount,
          COALESCE(l.requested_amount, 0) as requested_amount,
          COALESCE(l.approved_amount, cam.loan_approved, cam.loan_amount, 0) as approved_amount,
          l.cibil_score as l_cibil_score,
          l.crif_score as l_crif_score,
          l.experian_score as l_experian_score,
          COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
          COALESCE(crd_l.score, crd_u.score) as crd_score,
          COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
          COALESCE(crd_l.experian_score, crd_u.experian_score) as crd_experian_score,
          COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
          COALESCE(crd_l.ai_score_interpretation, crd_u.ai_score_interpretation) as ai_score_interpretation,
          cam.cibil_score as cam_cibil_score,
          cam.risk_profile,
          COALESCE(l.status, 'SENT_TO_SANCTION') as credit_status,
          COALESCE(l.status, 'SENT_TO_SANCTION') as sanction_status,
          COALESCE(l.current_stage, 'SANCTION') as current_stage,
          COALESCE(l.branch_id, pu_sn.branch_id, pu_cm.branch_id) as branch_id,
          COALESCE(b.name, b_sn.name, b_cm.name) as branch_name,
          COALESCE(b.code, b_sn.code, b_cm.code) as branch_code,
          COALESCE(b.city, b_sn.city, null) as branch_city,
          l.sanction_manager_id,
          l.sanction_assigned_to,
          l.credit_manager_id,
          l.credit_assigned_to,
          COALESCE(pu_sn.name, 'Unassigned') as sanction_manager_name,
          COALESCE(pu_cm.name, pu_assign.name, 'Unassigned') as credit_manager_name,
          l.reviewed_by,
          l.fi_assigned_at,
          l.created_at,
          l.updated_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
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
          SELECT lead_id, user_id, risk_profile, appraised_salary, loan_approved, loan_amount, cibil_score,
                 ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
          FROM cam_details
        ) cam ON (cam.rn = 1 AND (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL)))
        LEFT JOIN panel_users pu_sn ON (
          (pu_sn.role = 'SANCTION' OR pu_sn.role LIKE '%SANCTION%') AND 
          pu_sn.id = COALESCE(NULLIF(l.sanction_assigned_to, ''), NULLIF(l.sanction_manager_id, ''))
        )
        LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, '')))
        LEFT JOIN panel_users pu_assign ON (l.credit_assigned_to = pu_assign.id)
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_sn ON pu_sn.branch_id = b_sn.id
        LEFT JOIN branches b_cm ON pu_cm.branch_id = b_cm.id
        WHERE (
          l.status IN (
            'SENT_TO_SANCTION', 'SANCTION_HOLD', 'SANCTION_PENDING', 'CAM_PENDING', 'CAM_SAVED', 'CAM_APPROVED',
            'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_APPROVED', 'SANCTION_REJECTED',
            'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED',
            'LOAN_AGREEMENT_SENT', 'LOAN_AGREEMENT_ACCEPTED',
            'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_REJECTED',
            'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACCEPTED', 'ENACH_ACTIVE', 'ENACH_FAILED',
            'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED', 'DISBURSED', 'FUNDS_TRANSFERRED'
          )
          OR (l.current_stage = 'SANCTION' AND l.status NOT IN (
            'NEW', 'NEW_LEAD', 'PENDING', 'ONBOARDING_PENDING',
            'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS',
            'SENT_TO_CREDIT', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_HOLD'
          ))
        )
      `;
      const casesParams = [];
      if (branchId) {
        casesQuery += ` AND (l.branch_id = ? OR l.branch_id IS NULL)`;
        casesParams.push(Number(branchId));
      }
      casesQuery += ` ORDER BY l.id DESC`;

      const [cases] = await pool.query(casesQuery, casesParams);

      const [logs] = await pool.query(`
        SELECT 
          cpl.id,
          cpl.lead_id,
          cpl.panel_user_id,
          cpl.user_name as manager_name,
          cpl.action,
          cpl.old_status,
          cpl.new_status,
          cpl.remarks,
          cpl.created_at,
          COALESCE(l.lead_number, CONCAT('LEAD-', cpl.lead_id)) AS lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', cpl.lead_id)) AS application_no,
          COALESCE(NULLIF(TRIM(u.name), ''), l.name, 'Applicant') AS customer_name,
          COALESCE(NULLIF(u.mobile_number, ''), l.mobile, '—') AS mobile,
          COALESCE(l.branch_id, pu.branch_id) as branch_id,
          COALESCE(b.name, b_pu.name) as branch_name,
          COALESCE(b.code, b_pu.code) as branch_code
        FROM credit_panel_logs cpl
        LEFT JOIN leads l ON l.id = cpl.lead_id
        LEFT JOIN users u ON u.id = COALESCE(l.user_id, cpl.lead_id)
        LEFT JOIN panel_users pu ON cpl.panel_user_id = pu.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_pu ON pu.branch_id = b_pu.id
        ORDER BY cpl.id DESC
        LIMIT 100
      `).catch(() => [[]]);

      const formattedCases = cases.map(c => {
        const rawSanctionId = c.sanction_assigned_to || c.sanction_manager_id || null;
        let sanctionMgrId = rawSanctionId ? Number(rawSanctionId) : null;
        let sanctionMgrName = sanctionMgrId && c.sanction_manager_name && c.sanction_manager_name !== 'Unassigned'
          ? c.sanction_manager_name
          : null;

        if (!sanctionMgrId && c.reviewed_by) {
          const matchedSn = managers.find(m =>
            m.name.toLowerCase() === String(c.reviewed_by).toLowerCase() ||
            String(c.reviewed_by).toLowerCase().includes(m.name.toLowerCase()) ||
            String(m.id) === String(c.reviewed_by)
          );
          if (matchedSn) {
            sanctionMgrName = matchedSn.name;
            sanctionMgrId = matchedSn.id;
          }
        }

        const cmId = sanctionMgrId;
        const cmName = sanctionMgrName || 'Unassigned';
        const underwriterId = c.credit_assigned_to || c.credit_manager_id || null;
        const underwriterName = (c.credit_manager_name && c.credit_manager_name !== 'Unassigned') ? c.credit_manager_name : 'Unassigned';

        const bureau = resolveBureauScore(c);

        return {
          id: c.lead_number || `SN-${c.lead_db_id}`,
          workflowId: c.lead_db_id,
          dbId: c.lead_db_id,
          userId: c.user_id || c.lead_db_id,
          leadId: c.lead_db_id,
          leadNumber: c.lead_number,
          appNumber: c.lead_number,
          applicationNumber: c.lead_number,
          name: c.full_name,
          customerName: c.full_name,
          mobile: c.mobile_number,
          phone: c.mobile_number,
          email: c.email,
          city: c.city,
          pan: c.pan_number,
          aadhaar: c.aadhaar_number ? (c.aadhaar_number.length >= 4 ? `XXXX-XXXX-${c.aadhaar_number.slice(-4)}` : c.aadhaar_number) : '—',
          employer: c.employer_name,
          salary: Number(c.monthly_income || 0),
          monthlyIncome: Number(c.monthly_income || 0),
          loanAmount: Number(c.loan_amount || 0),
          requestedAmount: Number(c.requested_amount || 0),
          approvedAmount: Number(c.approved_amount || 0),
          cibilScore: bureau.cibilScore ?? 'Not Generated',
          cibilGrade: bureau.cibilGrade,
          bureauSource: bureau.bureauSource,
          crifScore: bureau.crifScore,
          experianScore: bureau.experianScore,
          creditManagerId: cmId,
          creditManagerName: cmName,
          sanctionManagerId: sanctionMgrId,
          sanctionManagerName: cmName,
          underwriterId,
          underwriterName,
          officerName: cmName,
          assignedOfficer: cmName,
          branchId: c.branch_id || null,
          branchName: c.branch_name || null,
          branchCode: c.branch_code || null,
          branchCity: c.branch_city || null,
          stage: c.sanction_status,
          rawStatus: c.sanction_status,
          status: c.sanction_status,
          credit_status: c.sanction_status,
          sanction_status: c.sanction_status,
          createdAt: safeFormatDate(c.created_at),
          created_at: c.created_at,
          updatedAt: safeFormatDate(c.updated_at),
          updated_at: c.updated_at
        };
      });

      const sanctionActivityLogs = logs.map(l => ({
        id: `LOG-${l.id}`,
        dbId: l.id,
        leadId: l.lead_id,
        leadNumber: l.lead_number || (l.lead_id ? `FL-LEAD-${l.lead_id}` : 'General'),
        customerName: l.customer_name || 'Applicant',
        mobile: l.mobile || '—',
        branchId: l.branch_id || null,
        branchName: l.branch_name || null,
        branchCode: l.branch_code || null,
        managerName: l.manager_name || 'Sanction Officer',
        action: l.action,
        status: l.new_status || l.old_status || 'UPDATE',
        remarks: l.remarks || '—',
        timestamp: formatToIST(l.created_at),
        createdAt: formatToIST(l.created_at),
        created_at: l.created_at
      }));

      const globalStatusCounts = {};
      ALL_SANCTION_STATUS_ENUMS.forEach(st => {
        globalStatusCounts[st] = 0;
      });
      formattedCases.forEach(c => {
        const st = c.status;
        if (globalStatusCounts[st] !== undefined) {
          globalStatusCounts[st]++;
        } else {
          globalStatusCounts[st] = 1;
        }
      });

      const roster = managers.map(m => {
        const officerCases = formattedCases.filter(c =>
          (c.creditManagerId && Number(c.creditManagerId) === Number(m.id)) ||
          (c.creditManagerName && c.creditManagerName.toLowerCase() === m.name.toLowerCase())
        );

        const assigned = officerCases.length;
        const closed = officerCases.filter(c => ['SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'DISBURSED', 'SENT_TO_ACCOUNTS'].includes(c.status)).length;
        const rejected = officerCases.filter(c => ['REJECTED', 'SANCTION_REJECTED'].includes(c.status)).length;
        const hold = officerCases.filter(c => c.status === 'SANCTION_HOLD').length;
        const pending = officerCases.filter(c => !['SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'DISBURSED', 'SENT_TO_ACCOUNTS', 'REJECTED', 'SANCTION_REJECTED'].includes(c.status)).length;
        const perf = assigned > 0 ? Math.min(100, Math.round((closed / assigned) * 100)) : 100;

        const lastActTs = m.last_seen_at ? new Date(m.last_seen_at).getTime() : (m.last_login_at ? new Date(m.last_login_at).getTime() : null);
        const diffSecs = lastActTs ? Math.max(0, Math.floor((Date.now() - lastActTs) / 1000)) : 999999;
        const isOnline = (m.status === 'ACTIVE' || m.status === '1') && diffSecs < 900;
        const isIdle = (m.status === 'ACTIVE' || m.status === '1') && !isOnline && diffSecs < 28800;

        return {
          id: `EMP-SN${String(m.id).padStart(2, '0')}`,
          dbId: m.id,
          name: m.name,
          email: m.email,
          phone: m.phone || '—',
          role: m.role,
          status: m.status === 'ACTIVE' ? 'Active' : 'Locked',
          currentStatus: isOnline ? 'ONLINE' : (m.status === 'ACTIVE' ? 'IDLE' : 'OFFLINE'),
          presenceStatus: isOnline ? 'ONLINE' : (m.status === 'ACTIVE' ? 'IDLE' : 'OFFLINE'),
          isOnline,
          branchId: m.branch_id || null,
          branchName: m.branch_name || 'Head Office',
          branchCode: m.branch_code || 'HO',
          branchCity: m.branch_city || null,
          assigned,
          assignedCount: assigned,
          closed,
          rejected,
          hold,
          pending,
          perf,
          lastLogin: formatToIST(m.last_login_at || m.created_at),
          lastActive: formatToIST(m.last_seen_at || m.last_login_at || m.created_at),
          joined: new Date(m.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        };
      });

      return {
        roster,
        cases: formattedCases,
        queue: formattedCases,
        activity: sanctionActivityLogs,
        activityLogs: sanctionActivityLogs,
        statusEnums: ALL_SANCTION_STATUS_ENUMS,
        leadMetrics: {
          tabs: globalStatusCounts,
          groups: {
            awaitingSanction: (globalStatusCounts['SENT_TO_SANCTION'] || 0) + (globalStatusCounts['SANCTION_PENDING'] || 0),
            sanctionHold: globalStatusCounts['SANCTION_HOLD'] || 0,
            camAppraisal: (globalStatusCounts['CAM_PENDING'] || 0) + (globalStatusCounts['CAM_SAVED'] || 0) + (globalStatusCounts['CAM_APPROVED'] || 0),
            sanctionsIssued: (globalStatusCounts['SANCTION_SENT'] || 0) + (globalStatusCounts['SANCTION_ACCEPTED'] || 0),
            sanctionsApproved: (globalStatusCounts['SANCTION_APPROVED'] || 0) + (globalStatusCounts['DISBURSEMENT_PENDING'] || 0),
            disbursed: (globalStatusCounts['DISBURSED'] || 0) + (globalStatusCounts['SENT_TO_ACCOUNTS'] || 0),
            rejected: (globalStatusCounts['SANCTION_REJECTED'] || 0) + (globalStatusCounts['REJECTED'] || 0)
          }
        },
        summary: {
          totalCases: formattedCases.length,
          approved: formattedCases.filter(c => ['SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'DISBURSED', 'SENT_TO_ACCOUNTS'].includes(c.status)).length,
          pending: formattedCases.filter(c => ['SENT_TO_SANCTION', 'SANCTION_PENDING', 'CAM_PENDING', 'CAM_SAVED'].includes(c.status)).length,
          sanctionHold: formattedCases.filter(c => c.status === 'SANCTION_HOLD').length,
          rejected: formattedCases.filter(c => ['REJECTED', 'SANCTION_REJECTED'].includes(c.status)).length,
          activeManagers: roster.filter(m => m.status === 'Active').length,
          onlineManagers: roster.filter(m => m.isOnline).length
        }
      };
    } catch (err) {
      console.error('[Staff Model getSanctionCommandCenter Error]:', err);
      throw err;
    }
  },

  /**
   * Auto-distribute sanction queue
   */
  async autoDistributeSanctionQueue({ adminName = 'System Auto-Distributor', forceAllStaff = false, branchId = null } = {}) {
    try {
      let query = `
        SELECT id, name, user_id 
        FROM leads 
        WHERE (credit_manager_id IS NULL OR credit_manager_id = 0)
          AND (
            status IN ('SENT_TO_SANCTION', 'SANCTION_PENDING', 'CAM_PENDING', 'CAM_SAVED')
            OR current_stage = 'SANCTION'
          )
      `;
      const params = [];
      if (branchId) {
        query += ` AND (branch_id = ? OR branch_id IS NULL)`;
        params.push(Number(branchId));
      }
      query += ` LIMIT 50`;
      const [unassigned] = await pool.query(query, params);

      if (!unassigned || unassigned.length === 0) {
        return { distributedCount: 0, message: 'No unassigned sanction cases.' };
      }

      let officersQuery = `
        SELECT 
          pu.id, 
          pu.name, 
          pu.email,
          pu.last_login_at,
          COALESCE(active_q.active_count, 0) AS active_cases,
          COALESCE(last_assign_q.last_assigned_at, '2000-01-01 00:00:00') AS last_assigned_at
        FROM panel_users pu
        LEFT JOIN (
          SELECT sanction_manager_id, COUNT(*) as active_count
          FROM leads
          WHERE sanction_manager_id IS NOT NULL 
            AND (current_stage = 'SANCTION' OR status LIKE '%SANCTION%')
            AND status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED')
          GROUP BY sanction_manager_id
        ) active_q ON active_q.sanction_manager_id = pu.id
        LEFT JOIN (
          SELECT panel_user_id, MAX(created_at) as last_assigned_at
          FROM panel_logs
          WHERE panel_name = 'SANCTION' AND (action = 'AUTO_DISTRIBUTED' OR action = 'REASSIGN_OFFICER')
          GROUP BY panel_user_id
        ) last_assign_q ON last_assign_q.panel_user_id = pu.id
        WHERE (pu.role = 'SANCTION' OR pu.role = 'SANCTION_OFFICER' OR pu.role = 'SANCTION_MANAGER')
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
          AND (
            pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            OR (pu.last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND pu.last_seen_at IS NULL)
          )
      `;
      const officersParams = [];
      if (branchId) {
        officersQuery += ` AND (pu.branch_id = ? OR pu.branch_id IS NULL)`;
        officersParams.push(Number(branchId));
      }

      const [officers] = await pool.query(officersQuery, officersParams);
      if (!officers || officers.length === 0) {
        return { distributedCount: 0, message: 'All Sanction officers are currently OFFLINE. Cases remain safely in queue.' };
      }

      const poolOfficers = officers.map(o => ({
        ...o,
        active_cases: Number(o.active_cases || 0),
        last_assigned_time: new Date(o.last_assigned_at).getTime(),
        isOnline: true
      }));

      let count = 0;
      for (const item of unassigned) {
        let candidates = poolOfficers;

        candidates.sort((a, b) => {
          if (a.active_cases !== b.active_cases) return a.active_cases - b.active_cases;
          if (a.last_assigned_time !== b.last_assigned_time) return a.last_assigned_time - b.last_assigned_time;
          return a.id - b.id;
        });

        const chosen = candidates[0];
        if (!chosen) continue;

        await pool.query(
          'UPDATE leads SET sanction_manager_id = ?, sanction_assigned_to = ?, sanction_assigned_at = NOW(), updated_at = NOW() WHERE id = ?',
          [chosen.id, chosen.id, item.id]
        );

        try {
          await pool.query(
            'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "SANCTION", ?, "AUTO_DISTRIBUTED", ?, NOW())',
            [item.id, chosen.id, chosen.name, `Sanction case #${item.id} assigned to ${chosen.name} by ${adminName} (Load-Balanced)`]
          );
        } catch { }

        chosen.active_cases += 1;
        chosen.last_assigned_time = Date.now();
        count++;
      }

      return { distributedCount: count, message: `Successfully distributed ${count} sanction cases across officers.` };
    } catch (err) {
      console.warn('[Staff Model autoDistributeSanctionQueue Note]:', err.message);
      return { distributedCount: 0, message: err.message };
    }
  },

  /**
   * Update sanction case
   */
  async updateSanctionCase(id, { stage, caseStatus, creditManagerId, rejectionReason, remarks, notes, adminName = 'Master Admin' }) {
    const cleanId = String(id || '').replace(/\D/g, '');
    const updates = [];
    const params = [];

    let targetStage = stage || null;
    const isReject = (caseStatus && caseStatus.toUpperCase().includes('REJECT')) || (stage && stage.toUpperCase().includes('REJECT'));
    const isHold = (caseStatus && caseStatus.toUpperCase().includes('HOLD')) || (stage && stage.toUpperCase().includes('HOLD'));

    if (caseStatus === 'SENT_TO_CREDIT' || (stage && stage.toUpperCase() === 'CREDIT')) {
      targetStage = 'CREDIT';
    } else if (isHold) {
      targetStage = 'SANCTION';
    } else if (caseStatus && (caseStatus.toUpperCase().includes('DISBURS') || caseStatus.toUpperCase().includes('ACCOUNTS') || caseStatus.toUpperCase().includes('SANCTION_APPROV'))) {
      targetStage = 'ACCOUNTANT';
    } else if (!targetStage) {
      targetStage = 'SANCTION';
    }

    if (targetStage) { updates.push('current_stage = ?'); params.push(targetStage); }
    if (caseStatus) { updates.push('status = ?'); params.push(isReject ? 'SANCTION_REJECTED' : isHold ? 'SANCTION_HOLD' : caseStatus); }

    if (creditManagerId !== undefined) {
      if (creditManagerId && creditManagerId !== 'unassigned') {
        const cmNum = Number(creditManagerId);
        updates.push('sanction_manager_id = ?', 'sanction_assigned_to = ?', 'sanction_assigned_at = NOW()');
        params.push(cmNum, cmNum);
      } else {
        updates.push('sanction_manager_id = NULL', 'sanction_assigned_to = NULL', 'sanction_assigned_at = NULL');
      }
    }

    if (isReject) {
      updates.push('rejection_reason = ?', 'rejected_by = ?', 'rejected_at = NOW()');
      params.push(rejectionReason || remarks || notes || 'Declined at Sanction Desk', adminName);
    } else {
      updates.push('rejection_reason = NULL', 'rejected_by = NULL', 'rejected_at = NULL');
    }

    updates.push('updated_at = NOW()');
    params.push(cleanId);
    await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

    try {
      const sanctionAction = isReject ? 'SANCTION_REJECTED' : isHold ? 'SANCTION_HOLD' : (caseStatus || 'SANCTION_UPDATE');
      const sanctionRemarks = remarks || notes || caseStatus;
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, NULL, "SANCTION", ?, ?, ?, NOW())',
        [cleanId, adminName || 'Sanction Officer', sanctionAction, sanctionRemarks]
      );
      await pool.query(
        'INSERT INTO sanction_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, NULL, ?, ?, ?, NOW())',
        [cleanId, adminName || 'Sanction Officer', sanctionAction, sanctionRemarks]
      );
    } catch { }

    return { success: true, id: cleanId };
  },

  async getCreditCommandCenter(branchId = null) {
    return this.getFCUCommandCenter(branchId);
  },

  async autoDistributeCreditQueue({ adminName = 'System Auto-Distributor', forceAllStaff = false } = {}) {
    try {
      const [unassigned] = await pool.query(`
        SELECT id, name, user_id, branch_id
        FROM leads 
        WHERE (credit_manager_id IS NULL OR credit_manager_id = 0 OR credit_assigned_to IS NULL OR credit_assigned_to = 0)
          AND status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER', 'PROCEED_TO_CAM', 'CAM_SAVED')
        LIMIT 50
      `);

      if (!unassigned || unassigned.length === 0) {
        return { distributedCount: 0, message: 'No unassigned credit cases.' };
      }

      const [managers] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name, 
          pu.email,
          pu.branch_id,
          pu.branch_manager_id,
          pu.last_login_at,
          pu.last_seen_at,
          COALESCE(active_q.active_count, 0) AS active_cases,
          COALESCE(last_assign_q.last_assigned_at, '2000-01-01 00:00:00') AS last_assigned_at
        FROM panel_users pu
        LEFT JOIN (
          SELECT credit_manager_id, COUNT(*) as active_count
          FROM leads
          WHERE credit_manager_id IS NOT NULL 
            AND status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED')
          GROUP BY credit_manager_id
        ) active_q ON active_q.credit_manager_id = pu.id
        LEFT JOIN (
          SELECT panel_user_id, MAX(created_at) as last_assigned_at
          FROM credit_panel_logs
          WHERE action = 'AUTO_DISTRIBUTED' OR action = 'MANUALLY_REASSIGNED'
          GROUP BY panel_user_id
        ) last_assign_q ON last_assign_q.panel_user_id = pu.id
        WHERE pu.role IN ('CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER')
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
          AND (
            pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            OR (pu.last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND pu.last_seen_at IS NULL)
          )
      `);

      if (!managers || managers.length === 0) {
        return { distributedCount: 0, message: 'All Credit Managers are currently OFFLINE. Cases remain safely in queue.' };
      }

      const managerPool = managers.map(m => ({
        ...m,
        active_cases: Number(m.active_cases || 0),
        last_assigned_time: new Date(m.last_assigned_at).getTime(),
        isOnline: true
      }));

      let count = 0;
      for (const item of unassigned) {
        // Strict Branch Boundary: only assign to online Credit staff in the SAME branch!
        const eligibleManagers = item.branch_id
          ? managerPool.filter(m => Number(m.branch_id) === Number(item.branch_id))
          : managerPool;

        if (!eligibleManagers || eligibleManagers.length === 0) {
          continue;
        }

        eligibleManagers.sort((a, b) => {
          if (a.active_cases !== b.active_cases) return a.active_cases - b.active_cases;
          if (a.last_assigned_time !== b.last_assigned_time) return a.last_assigned_time - b.last_assigned_time;
          return a.id - b.id;
        });

        const chosenManager = eligibleManagers[0];
        if (!chosenManager) continue;

        await pool.query(
          `UPDATE leads 
           SET credit_manager_id = ?, 
               credit_assigned_to = ?, 
               credit_assigned_at = NOW(), 
               reviewed_by = ?,
               branch_id = COALESCE(branch_id, ?),
               branch_manager_id = COALESCE(branch_manager_id, ?),
               current_stage = 'CREDIT',
               credit_status = COALESCE(credit_status, 'IN_ASSESSMENT'),
               rejection_reason = NULL,
               rejected_by = NULL,
               rejected_at = NULL,
               updated_at = NOW() 
           WHERE id = ?`,
          [chosenManager.id, chosenManager.id, chosenManager.name, chosenManager.branch_id || null, chosenManager.branch_manager_id || null, item.id]
        );

        try {
          await pool.query(
            'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "AUTO_DISTRIBUTED", ?, NOW())',
            [item.id, chosenManager.id, chosenManager.name, `Credit case #${item.id} assigned to ${chosenManager.name} by ${adminName} (Load-Balanced)`]
          );
        } catch { }

        chosenManager.active_cases += 1;
        chosenManager.last_assigned_time = Date.now();
        count++;
      }

      return { distributedCount: count, message: `Successfully distributed ${count} credit cases across underwriters.` };
    } catch (err) {
      console.warn('[Staff Model autoDistributeCreditQueue Note]:', err.message);
      return { distributedCount: 0, message: err.message };
    }
  },

  /**
   * Reassign Credit Case
   */
  async reassignCreditCase(leadId, targetManagerId, { adminName = 'Master Admin', remarks = '' } = {}) {
    const cleanLeadId = String(leadId).replace(/\D/g, '');
    const cleanManagerId = String(targetManagerId).replace(/\D/g, '');

    const [managers] = await pool.query('SELECT id, name, branch_id, branch_manager_id FROM panel_users WHERE id = ?', [cleanManagerId]);
    if (!managers || managers.length === 0) throw new Error('Target Credit Manager not found.');

    const manager = managers[0];
    const [leadRows] = await pool.query('SELECT id, branch_id FROM leads WHERE id = ? LIMIT 1', [cleanLeadId]).catch(() => [[]]);
    const leadBranchId = leadRows?.[0]?.branch_id;
    if (leadBranchId && manager.branch_id && Number(leadBranchId) !== Number(manager.branch_id)) {
      throw new Error('Cross-branch assignment blocked: Target Credit Manager belongs to a different branch.');
    }

    await pool.query(
      'UPDATE leads SET credit_manager_id = ?, credit_assigned_to = ?, reviewed_by = ?, branch_id = COALESCE(branch_id, ?), branch_manager_id = COALESCE(branch_manager_id, ?), updated_at = NOW() WHERE id = ?',
      [manager.id, manager.id, manager.name, manager.branch_id || null, manager.branch_manager_id || null, cleanLeadId]
    );

    try {
      await pool.query(
        'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "MANUALLY_REASSIGNED", ?, NOW())',
        [cleanLeadId, manager.id, manager.name, `Credit case #${cleanLeadId} reassigned to ${manager.name} by ${adminName}. Remarks: ${remarks}`]
      );
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "CREDIT", ?, "LEAD_REASSIGNED", ?, NOW())',
        [cleanLeadId, manager.id, adminName, `Credit case #${cleanLeadId} reassigned to ${manager.name} by ${adminName}`]
      );
      await pool.query(
        'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "CREDIT", ?, ?, ?, ?, ?)',
        [cleanLeadId, manager.id, manager.name, adminName, remarks || 'Credit Reassignment', `Credit case reassigned to ${manager.name} by ${adminName}`]
      ).catch(() => {});
    } catch { }

    return { success: true, leadId: cleanLeadId, assignedTo: manager.name };
  },

  /**
   * Get Collection Command Center Data
   */
  async getCollectionCommandCenter() {
    try {
      const [officers] = await pool.query(`
        SELECT 
          pu.id, pu.name, pu.email, pu.phone, pu.role, pu.status, pu.last_login_at, pu.created_at,
          pu.branch_id, b.name as branch_name, b.code as branch_code
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (pu.role LIKE '%COLLECTION%' OR pu.role LIKE '%CLN%') AND (pu.status = 'ACTIVE' OR pu.status = '1')
        ORDER BY pu.id ASC
      `);

      // Ensure any loans in loan_accounts or loans table exist in collections table
      try {
        const [existingCount] = await pool.query('SELECT COUNT(*) as c FROM collections');
        if (existingCount[0]?.c === 0) {
          const [loanAccounts] = await pool.query(`
            SELECT la.*,
                   COALESCE(NULLIF(NULLIF(NULLIF(TRIM(u.name), ''), 'Borrower'), 'Customer'), NULLIF(TRIM(l.name), ''), NULLIF(NULLIF(TRIM(la.borrower), ''), 'Borrower'), 'Customer') AS resolved_borrower
            FROM loan_accounts la
            LEFT JOIN leads l ON l.id = CAST(NULLIF(la.lead_id, '') AS UNSIGNED)
            LEFT JOIN users u ON u.id = COALESCE(l.user_id, CAST(NULLIF(la.user_id, '') AS UNSIGNED))
            WHERE (COALESCE(la.bank_disbursed_amount, 0) > 0
                   OR COALESCE(la.total_paid, 0) > 0
                   OR (COALESCE(la.principal, 0) > 0 AND UPPER(COALESCE(la.status, '')) IN ('ACTIVE', 'OVERDUE', 'NPA', 'PAID', 'CLOSED', 'DISBURSED')))
              AND UPPER(COALESCE(la.status, '')) NOT IN ('CANCELLED', 'REJECTED')
              AND UPPER(COALESCE(l.status, '')) NOT IN ('REJECTED', 'FCU_REJECTED', 'FRAUD BLACKLISTED', 'CANCELLED')
          `).catch(() => [[]]);
          for (const la of loanAccounts) {
            const dueDate = la.due_date ? new Date(la.due_date) : null;
            let daysOverdue = 0;
            let payStatus = 'ACTIVE';
            if (dueDate && !isNaN(dueDate.getTime())) {
              const now = new Date();
              const diffDays = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
              if (diffDays > 0) {
                daysOverdue = diffDays;
                payStatus = daysOverdue > 90 ? 'NPA' : 'OVERDUE';
              }
            }

            await pool.query(`
              INSERT INTO collections (
                collection_id, customer_name, invoice_no, invoice_date, invoice_amount,
                amount_received, balance_due, due_date, days_overdue, payment_status,
                assigned_to, remarks, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            `, [
              `COL-${String(la.id).replace(/[^0-9]/g, '') || Math.floor(100000 + Math.random() * 900000)}`,
              la.resolved_borrower || la.borrower || 'Customer',
              la.id,
              la.disbursed_on ? new Date(la.disbursed_on) : null,
              Number(la.total_repayable || la.principal || 0),
              Number(la.total_paid || 0),
              Number(la.outstanding > 0 ? la.outstanding : (Number(la.total_paid || 0) >= Number(la.total_repayable || 0) ? 0 : (la.total_repayable || 0))),
              dueDate,
              daysOverdue,
              payStatus,
              la.assigned_agent || officers[0]?.name || 'Collection Manager',
              `Loan account ${la.id}`
            ]).catch(() => { });
          }
        }
      } catch (syncErr) {
        console.warn('[Staff Model Collection sync note]:', syncErr.message);
      }

      // 1. Fetch from collections table with user, lead, loan details (1:1 keys only - never match on customer_name or c.user_id = l.id)
      const [colCases] = await pool.query(`
        SELECT 
          c.*,
          COALESCE(u.id, l.user_id) as user_db_id,
          COALESCE(
            NULLIF(NULLIF(NULLIF(TRIM(c.customer_name), ''), 'Borrower'), 'Customer'),
            NULLIF(TRIM(u.name), ''),
            NULLIF(TRIM(l.name), ''),
            NULLIF(NULLIF(NULLIF(TRIM(la.borrower), ''), 'Borrower'), 'Customer'),
            'Customer'
          ) as resolved_name,
          COALESCE(NULLIF(u.mobile_number, ''), NULLIF(u.phone, ''), l.mobile, la.phone, '—') as resolved_mobile,
          COALESCE(NULLIF(u.email, ''), l.email, la.email, '—') as resolved_email,
          COALESCE(NULLIF(u.pan_number, ''), l.pan_number, '—') as resolved_pan,
          COALESCE(NULLIF(u.city, ''), '—') as resolved_city,
          COALESCE(NULLIF(u.state, ''), '—') as resolved_state,
          COALESCE(l.id, la.id, c.user_id) as lead_ref_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id), c.invoice_no) as lead_number,
          COALESCE(ln.loan_account_number, la.id, c.invoice_no) as loan_number,
          COALESCE(NULLIF(ln.principal_amount, 0), NULLIF(la.principal, 0), NULLIF(l.approved_amount, 0), NULLIF(c.invoice_amount, 0), 0) as resolved_principal,
          COALESCE(NULLIF(ln.total_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(c.invoice_amount, 0), 0) as resolved_payable,
          COALESCE(c.amount_received, la.total_paid, 0) as resolved_received,
          CASE
            WHEN COALESCE(c.balance_due, 0) <= 0
             AND COALESCE(c.amount_received, 0) <= 0
             AND COALESCE(la.total_paid, 0) <= 0
             AND COALESCE(UPPER(la.status), '') NOT IN ('PAID', 'CLOSED', 'SETTLED')
             AND COALESCE(UPPER(ln.status), '') NOT IN ('CLOSED', 'SETTLED')
            THEN COALESCE(NULLIF(la.outstanding, 0), NULLIF(ln.total_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(c.invoice_amount, 0), 0)
            ELSE COALESCE(c.balance_due, la.outstanding, ln.total_payable, 0)
          END as resolved_balance,
          COALESCE(c.due_date, la.due_date, ln.maturity_date) as final_due_date,
          COALESCE(c.invoice_date, la.disbursed_on, ln.disbursement_date, l.created_at) as disbursal_date,
          l.branch_id as branch_id,
          b.name as branch_name,
          b.code as branch_code
        FROM collections c
        LEFT JOIN loan_accounts la ON la.id = c.invoice_no
        LEFT JOIN loans ln ON ln.loan_account_number = c.invoice_no
        LEFT JOIN leads l ON (
          l.id = COALESCE(ln.lead_id, CAST(NULLIF(la.lead_id, '') AS UNSIGNED))
          OR l.lead_number = c.invoice_no
          OR l.loan_id = c.invoice_no
        )
        LEFT JOIN users u ON u.id = COALESCE(c.user_id, l.user_id, CAST(NULLIF(la.user_id, '') AS UNSIGNED))
        LEFT JOIN branches b ON (l.branch_id = b.id)
        WHERE COALESCE(UPPER(la.status), '') NOT IN ('CANCELLED', 'REJECTED')
          AND COALESCE(UPPER(ln.status), '') NOT IN ('CANCELLED', 'REJECTED')
          AND COALESCE(UPPER(l.status), '') NOT IN ('REJECTED', 'FCU_REJECTED', 'FRAUD BLACKLISTED', 'CANCELLED')
          AND COALESCE(NULLIF(ln.principal_amount, 0), NULLIF(la.principal, 0), NULLIF(c.invoice_amount, 0), 0) > 0
          AND (
            COALESCE(la.bank_disbursed_amount, 0) > 0
            OR COALESCE(la.total_paid, 0) > 0
            OR COALESCE(c.amount_received, 0) > 0
            OR ln.id IS NOT NULL
            OR UPPER(COALESCE(la.status, '')) IN ('ACTIVE', 'OVERDUE', 'NPA', 'PAID', 'CLOSED', 'DISBURSED')
          )
        GROUP BY c.id
        ORDER BY c.id DESC
      `);

      // 2. Fetch payments from loan_repayments table
      const [repaymentRows] = await pool.query(`
        SELECT COALESCE(SUM(CAST(amount AS DECIMAL(15,2))), 0) as total_collected 
        FROM loan_repayments 
        WHERE status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
      `).catch(() => [[{ total_collected: 0 }]]);
      const dbRepaymentTotal = Number(repaymentRows[0]?.total_collected || 0);

      // 3. Fetch activity logs strictly from panel_logs (as per user instruction)
      const [rawLogs] = await pool.query(`
        SELECT 
          pl.id,
          pl.lead_id,
          pl.panel_user_id,
          pl.panel_name,
          pl.user_name,
          pl.action,
          pl.old_status,
          pl.new_status,
          pl.remarks,
          pl.details,
          pl.created_at,
          COALESCE(l.lead_number, CONCAT('LEAD-', pl.lead_id)) as lead_number,
          COALESCE(NULLIF(TRIM(u.name), ''), l.name, 'Customer') as customer_name,
          COALESCE(NULLIF(u.mobile_number, ''), NULLIF(u.phone, ''), l.mobile, '—') as mobile,
          COALESCE(l.branch_id, pu.branch_id) as branch_id,
          COALESCE(b.name, b_pu.name) as branch_name,
          COALESCE(b.code, b_pu.code) as branch_code
        FROM panel_logs pl
        LEFT JOIN leads l ON pl.lead_id = l.id
        LEFT JOIN users u ON (u.id = l.user_id OR u.id = pl.lead_id)
        LEFT JOIN panel_users pu ON pl.panel_user_id = pu.id
        LEFT JOIN branches b ON l.branch_id = b.id
        LEFT JOIN branches b_pu ON pu.branch_id = b_pu.id
        WHERE pl.panel_name IN ('COLLECTION', 'COLLECTION_TEAM', 'COLLECTION_MANAGER', 'RECOVERY')
           OR pl.action IN ('LOAN_FORECLOSED_FEES_COLLECTED', 'FEE_INTEREST_WAIVEOFF', 'DISBURSAL_UTR_SUBMITTED')
           OR pl.action LIKE '%COLLECT%'
           OR pl.action LIKE '%RECOVERY%'
           OR pl.action LIKE '%REPAY%'
           OR pl.action LIKE '%OVERDUE%'
           OR pl.action LIKE '%WAIVE%'
        ORDER BY pl.id DESC
        LIMIT 100
      `).catch(() => [[]]);

      const now = new Date();

      // Transform queue items
      const queue = colCases.map(c => {
        const dueDate = parseSafeDate(c.final_due_date || c.due_date);
        const disbursalDate = parseSafeDate(c.disbursal_date || c.invoice_date);
        const ptpDate = parseSafeDate(c.promise_date);
        const createdAtDate = parseSafeDate(c.created_at);
        const balDue = Number(c.resolved_balance || 0);
        let daysOverdue = 0;
        let dpdBucket = 'CURRENT';
        let dpdLabel = 'Current (0 DPD)';
        let calculatedStatus = c.payment_status || 'ACTIVE';

        if (dueDate && !isNaN(dueDate.getTime())) {
          const diffDays = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
          if (diffDays > 0 && balDue > 0) {
            daysOverdue = diffDays;
            if (daysOverdue <= 30) {
              dpdBucket = 'BUCKET_1';
              dpdLabel = `Bucket 1 (${daysOverdue} DPD)`;
              if (calculatedStatus === 'ACTIVE') calculatedStatus = 'OVERDUE';
            } else if (daysOverdue <= 60) {
              dpdBucket = 'BUCKET_2';
              dpdLabel = `Bucket 2 (${daysOverdue} DPD)`;
              if (calculatedStatus === 'ACTIVE') calculatedStatus = 'OVERDUE';
            } else if (daysOverdue <= 90) {
              dpdBucket = 'BUCKET_3';
              dpdLabel = `Bucket 3 (${daysOverdue} DPD)`;
              if (calculatedStatus === 'ACTIVE') calculatedStatus = 'OVERDUE';
            } else {
              dpdBucket = 'NPA';
              dpdLabel = `NPA (${daysOverdue} DPD)`;
              calculatedStatus = 'NPA';
            }
          } else if (diffDays === 0 && balDue > 0) {
            dpdBucket = 'DUE_TODAY';
            dpdLabel = 'Due Today';
          }
        }

        if (balDue <= 0 && Number(c.resolved_received || 0) > 0) {
          calculatedStatus = 'CLOSED';
          dpdBucket = 'CLOSED';
          dpdLabel = 'Fully Recovered';
        }

        if (ptpDate && ptpDate >= now && balDue > 0) {
          dpdBucket = 'PTP';
          dpdLabel = `PTP (${safeFormatDate(ptpDate)})`;
        }

        return {
          id: c.collection_id || `COL-${c.id}`,
          dbId: c.id,
          leadId: c.lead_ref_id || c.user_db_id || c.id,
          userId: c.user_db_id || c.lead_ref_id,
          loanNumber: c.loan_number || c.invoice_no || `LN-${c.id}`,
          customerName: c.resolved_name,
          mobile: c.resolved_mobile,
          email: c.resolved_email,
          panNumber: c.resolved_pan,
          city: c.resolved_city,
          state: c.resolved_state,
          principalAmount: Number(c.resolved_principal || 0),
          totalPayable: Number(c.resolved_payable || 0),
          amountReceived: Number(c.resolved_received || 0),
          balanceDue: balDue,
          dueDate: dueDate ? safeFormatDate(dueDate) : '—',
          rawDueDate: dueDate ? dueDate.toISOString().split('T')[0] : null,
          disbursalDate: disbursalDate ? safeFormatDate(disbursalDate) : '—',
          rawDisbursalDate: disbursalDate ? disbursalDate.toISOString().split('T')[0] : null,
          daysOverdue,
          dpdBucket,
          dpdLabel,
          status: calculatedStatus,
          branchId: c.branch_id || null,
          branchName: c.branch_name || null,
          branchCode: c.branch_code || null,
          assignedOfficer: c.assigned_to || 'Unassigned',
          lastFollowUp: c.last_follow_up ? safeFormatDate(c.last_follow_up) : null,
          nextFollowUp: c.next_follow_up ? safeFormatDate(c.next_follow_up) : null,
          promiseDate: ptpDate ? safeFormatDate(ptpDate) : null,
          rawPromiseDate: ptpDate ? ptpDate.toISOString().split('T')[0] : null,
          followUpStatus: c.follow_up_status || null,
          remarks: c.remarks || '—',
          createdAt: createdAtDate || c.created_at,
          created_at: createdAtDate || c.created_at,
          date: dueDate ? dueDate.toISOString().split('T')[0] : (createdAtDate ? createdAtDate.toISOString().split('T')[0] : null),
          updatedAt: c.updated_at
        };
      });

      // Calculate summary metrics
      const totalCases = queue.length;
      const overdueCases = queue.filter(q => q.daysOverdue > 0 && q.balanceDue > 0);
      const overdueAccountsCount = overdueCases.length;
      const totalOverdue = overdueCases.reduce((sum, q) => sum + q.balanceDue, 0);
      const totalCollected = queue.reduce((sum, q) => sum + q.amountReceived, 0) + dbRepaymentTotal;
      const npaCases = queue.filter(q => q.daysOverdue > 90 && q.balanceDue > 0);
      const npaAccountsCount = npaCases.length;
      const npaAtRiskAmount = npaCases.reduce((sum, q) => sum + q.balanceDue, 0);
      const activeCurrentCount = queue.filter(q => q.daysOverdue === 0 && q.balanceDue > 0).length;
      const dueTodayCount = queue.filter(q => q.dpdBucket === 'DUE_TODAY').length;
      const bucket1Count = queue.filter(q => q.dpdBucket === 'BUCKET_1').length;
      const bucket2Count = queue.filter(q => q.dpdBucket === 'BUCKET_2').length;
      const bucket3Count = queue.filter(q => q.dpdBucket === 'BUCKET_3').length;
      const ptpCount = queue.filter(q => q.dpdBucket === 'PTP' || q.status === 'PTP').length;
      const closedCount = queue.filter(q => q.status === 'CLOSED' || ((q.principalAmount > 0 || q.totalPayable > 0 || q.amountReceived > 0) && q.balanceDue <= 0)).length;

      const summary = {
        totalCases,
        overdueAccountsCount,
        totalOverdue,
        totalCollected,
        npaAccountsCount,
        npaAtRiskAmount,
        activeCurrentCount,
        dueTodayCount,
        bucket1Count,
        bucket2Count,
        bucket3Count,
        ptpCount,
        closedCount
      };

      // Transform activity logs (strictly from panel_logs)
      const activityLogs = rawLogs.map(l => ({
        id: `LOG-${l.id}`,
        leadId: l.lead_id,
        loanNumber: l.lead_number,
        customerName: l.customer_name,
        mobile: l.mobile,
        branchId: l.branch_id || null,
        branchName: l.branch_name || null,
        branchCode: l.branch_code || null,
        officerName: l.user_name || 'Collection Officer',
        action: l.action,
        remarks: l.remarks || '—',
        oldStatus: l.old_status,
        newStatus: l.new_status,
        timestamp: formatToIST(l.created_at),
        rawTime: l.created_at
      }));

      // Roster with live assigned counts
      const roster = officers.map(o => {
        const assignedQueue = queue.filter(q => q.assignedOfficer && (q.assignedOfficer.toLowerCase() === o.name.toLowerCase() || String(q.assignedOfficer) === String(o.id)));
        const collectedAmount = assignedQueue.reduce((acc, q) => acc + q.amountReceived, 0);
        const lastActTs = o.last_seen_at ? new Date(o.last_seen_at).getTime() : (o.last_login_at ? new Date(o.last_login_at).getTime() : null);
        const diffSecs = lastActTs ? Math.max(0, Math.floor((Date.now() - lastActTs) / 1000)) : 999999;
        const isOnline = (o.status === 'ACTIVE' || o.status === '1') && diffSecs < 900;
        const isIdle = (o.status === 'ACTIVE' || o.status === '1') && !isOnline && diffSecs < 28800;

        return {
          id: `EMP-CO${String(o.id).padStart(2, '0')}`,
          dbId: o.id,
          name: o.name,
          email: o.email,
          phone: o.phone || '—',
          role: o.role,
          status: o.status === 'ACTIVE' ? 'Active' : 'Locked',
          isOnline,
          isIdle,
          isOffline: !isOnline && !isIdle,
          currentStatus: isOnline ? 'ONLINE' : (isIdle ? 'IDLE' : 'OFFLINE'),
          presenceStatus: isOnline ? 'ONLINE' : (isIdle ? 'IDLE' : 'OFFLINE'),
          branchId: o.branch_id || null,
          branchName: o.branch_name || null,
          branchCode: o.branch_code || null,
          lastLogin: formatToIST(o.last_login_at || o.created_at),
          joined: new Date(o.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          assignedCount: assignedQueue.length,
          collectedCount: assignedQueue.filter(q => q.amountReceived > 0).length,
          collectedAmount,
          overdueCount: assignedQueue.filter(q => q.daysOverdue > 0).length
        };
      });

      return {
        roster,
        queue,
        cases: queue, // Backwards-compatible
        activityLogs,
        summary
      };
    } catch (err) {
      console.error('[Staff Model getCollectionCommandCenter Error]:', err);
      throw err;
    }
  },

  /**
   * Record Collection Action (Follow-up, PTP, Payment, Demand Notice)
   * Strictly logs to panel_logs
   */
  async recordCollectionAction(caseId, payload, { adminName = 'Collection Admin', adminId = null } = {}) {
    try {
      const cleanId = String(caseId).replace(/[^0-9]/g, '');
      const [existing] = await pool.query('SELECT * FROM collections WHERE id = ? OR collection_id = ?', [cleanId, caseId]);
      if (!existing || existing.length === 0) {
        throw new Error(`Collection case #${caseId} not found.`);
      }
      const colCase = existing[0];
      const leadId = colCase.user_id || cleanId;
      const { actionType, amount, paymentMode, referenceId, nextFollowUpDate, promiseDate, status, remarks } = payload;

      let newStatus = status || colCase.payment_status;
      let newBalance = Number(colCase.balance_due || 0);
      let newReceived = Number(colCase.amount_received || 0);
      let logAction = actionType || 'FOLLOW_UP_RECORDED';
      let logRemarks = remarks || `Collection action ${actionType} recorded by ${adminName}`;

      if (actionType === 'RECORD_PAYMENT') {
        const payAmt = Number(amount || 0);
        if (payAmt > 0) {
          newReceived += payAmt;
          newBalance = Math.max(0, newBalance - payAmt);
          if (newBalance === 0) newStatus = 'CLOSED';
          logAction = 'PAYMENT_COLLECTED';
          logRemarks = `Payment of ₹${payAmt.toLocaleString('en-IN')} received via ${paymentMode || 'UPI'}. Ref/UTR: ${referenceId || 'N/A'}. Remaining Balance: ₹${newBalance.toLocaleString('en-IN')}. ${remarks || ''}`.trim();
        }
      } else if (actionType === 'PROMISE_TO_PAY') {
        newStatus = 'PTP';
        logAction = 'PROMISE_TO_PAY_RECORDED';
        logRemarks = `Promise to pay committed for ${promiseDate || 'upcoming date'} of ₹${Number(amount || newBalance).toLocaleString('en-IN')}. Notes: ${remarks || 'None'}`;
      } else if (actionType === 'DEMAND_NOTICE_SENT') {
        logAction = 'DEMAND_NOTICE_DISPATCHED';
        logRemarks = `Recovery notice sent to borrower. Notes: ${remarks || 'Formal demand notice dispatched'}`;
      } else if (actionType === 'WAIVEOFF_RECORDED') {
        logAction = 'FEE_INTEREST_WAIVEOFF';
        const waiveAmt = Number(amount || 0);
        if (waiveAmt > 0) {
          newBalance = Math.max(0, newBalance - waiveAmt);
          logRemarks = `Late fee / interest waiver of ₹${waiveAmt.toLocaleString('en-IN')} applied. Balance adjusted to ₹${newBalance.toLocaleString('en-IN')}. Reason: ${remarks || 'Manager approval'}`;
        }
      }

      await pool.query(`
        UPDATE collections SET
          amount_received = ?,
          balance_due = ?,
          payment_status = ?,
          last_follow_up = NOW(),
          next_follow_up = COALESCE(?, next_follow_up),
          promise_date = COALESCE(?, promise_date),
          remarks = ?,
          updated_at = NOW()
        WHERE id = ?
      `, [
        newReceived,
        newBalance,
        newStatus,
        nextFollowUpDate ? new Date(nextFollowUpDate) : null,
        promiseDate ? new Date(promiseDate) : null,
        logRemarks,
        colCase.id
      ]);

      // Strictly log to panel_logs
      try {
        await pool.query(`
          INSERT INTO panel_logs (
            lead_id, panel_user_id, panel_name, user_name, action,
            old_status, new_status, remarks, details, created_at
          ) VALUES (?, ?, 'COLLECTION', ?, ?, ?, ?, ?, ?, NOW())
        `, [
          leadId,
          adminId,
          adminName,
          logAction,
          colCase.payment_status,
          newStatus,
          logRemarks,
          JSON.stringify({ ...payload, balanceDue: newBalance, amountReceived: newReceived })
        ]);
      } catch (logErr) {
        console.warn('[Staff Model Collection Log Note]:', logErr.message);
      }

      return {
        success: true,
        message: 'Collection action recorded successfully',
        caseId: colCase.id,
        newBalance,
        newStatus
      };
    } catch (err) {
      console.error('[Staff Model recordCollectionAction Error]:', err);
      throw err;
    }
  },

  /**
   * Reassign a collection case manually
   */
  async reassignCollectionCase(caseId, targetOfficerId, { adminName = 'Collection Admin', adminId = null, remarks = '' } = {}) {
    try {
      const cleanCaseId = String(caseId).replace(/[^0-9]/g, '');
      const cleanOfficerId = String(targetOfficerId).replace(/[^0-9]/g, '');

      const [officers] = await pool.query('SELECT id, name, branch_id FROM panel_users WHERE id = ?', [cleanOfficerId]);
      if (!officers || officers.length === 0) throw new Error('Target collection officer not found.');
      const officer = officers[0];

      const [existing] = await pool.query('SELECT * FROM collections WHERE id = ? OR collection_id = ?', [cleanCaseId, caseId]);
      if (!existing || existing.length === 0) throw new Error(`Collection case #${caseId} not found.`);
      const colCase = existing[0];

      // Enforce strict same-branch boundary for collection assignment
      const [caseBranchRows] = await pool.query(
        `SELECT COALESCE(l.branch_id, l2.branch_id) AS branch_id
         FROM collections c
         LEFT JOIN leads l ON (l.lead_number = c.invoice_no OR (c.user_id IS NOT NULL AND l.user_id = c.user_id))
         LEFT JOIN loans ln ON ln.loan_account_number = c.invoice_no
         LEFT JOIN leads l2 ON l2.id = ln.lead_id
         WHERE c.id = ?
         LIMIT 1`,
        [colCase.id]
      ).catch(() => [[]]);
      const caseBranchId = caseBranchRows?.[0]?.branch_id;
      if (caseBranchId && officer.branch_id && Number(caseBranchId) !== Number(officer.branch_id)) {
        throw new Error('Cross-branch assignment blocked: Collection officer belongs to a different branch.');
      }

      await pool.query('UPDATE collections SET assigned_to = ?, updated_at = NOW() WHERE id = ?', [officer.name, colCase.id]);

      // Strictly log to panel_logs
      try {
        await pool.query(`
          INSERT INTO panel_logs (
            lead_id, panel_user_id, panel_name, user_name, action,
            old_status, new_status, remarks, details, created_at
          ) VALUES (?, ?, 'COLLECTION', ?, 'CASE_REASSIGNED', ?, ?, ?, ?, NOW())
        `, [
          colCase.user_id || colCase.id,
          adminId,
          adminName,
          colCase.payment_status,
          colCase.payment_status,
          `Case #${colCase.invoice_no || colCase.collection_id} reassigned from ${colCase.assigned_to || 'Unassigned'} to ${officer.name} by ${adminName}. Notes: ${remarks || 'None'}`,
          JSON.stringify({ from: colCase.assigned_to, to: officer.name, remarks })
        ]);
      } catch (logErr) {
        console.warn('[Staff Model Collection Reassign Log Note]:', logErr.message);
      }

      return { success: true, caseId: colCase.id, assignedTo: officer.name };
    } catch (err) {
      console.error('[Staff Model reassignCollectionCase Error]:', err);
      throw err;
    }
  },

  /**
   * Auto-distribute unassigned collection cases (Smart Load-Balanced)
   */
  async autoDistributeCollectionQueue({ adminName = 'Collection Admin', adminId = null, forceAllStaff = false } = {}) {
    try {
      const [officers] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name,
          pu.branch_id,
          pu.last_login_at,
          pu.last_seen_at,
          COALESCE(active_q.active_count, 0) AS active_cases,
          COALESCE(last_assign_q.last_assigned_at, '2000-01-01 00:00:00') AS last_assigned_at
        FROM panel_users pu
        LEFT JOIN (
          SELECT assigned_to, COUNT(*) as active_count
          FROM collections
          WHERE assigned_to IS NOT NULL AND payment_status NOT IN ('PAID', 'SETTLED', 'CLOSED')
          GROUP BY assigned_to
        ) active_q ON (active_q.assigned_to = pu.name OR active_q.assigned_to = pu.id)
        LEFT JOIN (
          SELECT panel_user_id, MAX(created_at) as last_assigned_at
          FROM panel_logs
          WHERE panel_name = 'COLLECTION' AND action = 'AUTO_DISTRIBUTED'
          GROUP BY panel_user_id
        ) last_assign_q ON last_assign_q.panel_user_id = pu.id
        WHERE (pu.role LIKE '%COLLECTION%' OR pu.role LIKE '%CLN%') 
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
          AND (
            pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            OR (pu.last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND pu.last_seen_at IS NULL)
          )
      `);
      if (!officers || officers.length === 0) {
        return { distributedCount: 0, message: 'All collection officers are currently OFFLINE. Cases remain safely in queue.' };
      }

      const [unassigned] = await pool.query(`
        SELECT c.id, c.invoice_no, c.collection_id, c.user_id, c.payment_status,
               COALESCE(l.branch_id, l2.branch_id) AS branch_id
        FROM collections c
        LEFT JOIN leads l ON (l.lead_number = c.invoice_no OR (c.user_id IS NOT NULL AND l.user_id = c.user_id))
        LEFT JOIN loans ln ON ln.loan_account_number = c.invoice_no
        LEFT JOIN leads l2 ON l2.id = ln.lead_id
        WHERE c.assigned_to IS NULL OR c.assigned_to = '' OR c.assigned_to = 'Unassigned'
      `);

      if (!unassigned || unassigned.length === 0) {
        return { distributedCount: 0, message: 'No unassigned collection cases.' };
      }

      const officerPool = officers.map(o => ({
        ...o,
        active_cases: Number(o.active_cases || 0),
        last_assigned_time: new Date(o.last_assigned_at).getTime(),
        isOnline: true
      }));

      let count = 0;
      for (const item of unassigned) {
        // Strict Branch Boundary: only assign to online Collection officers in the SAME branch!
        const eligibleOfficers = item.branch_id
          ? officerPool.filter(o => Number(o.branch_id) === Number(item.branch_id))
          : officerPool;

        if (!eligibleOfficers || eligibleOfficers.length === 0) {
          continue;
        }

        eligibleOfficers.sort((a, b) => {
          if (a.active_cases !== b.active_cases) return a.active_cases - b.active_cases;
          if (a.last_assigned_time !== b.last_assigned_time) return a.last_assigned_time - b.last_assigned_time;
          return a.id - b.id;
        });

        const chosenOfficer = eligibleOfficers[0];
        if (!chosenOfficer) continue;

        await pool.query('UPDATE collections SET assigned_to = ?, updated_at = NOW() WHERE id = ?', [chosenOfficer.name, item.id]);

        try {
          await pool.query(`
            INSERT INTO panel_logs (
              lead_id, panel_user_id, panel_name, user_name, action,
              old_status, new_status, remarks, details, created_at
            ) VALUES (?, ?, 'COLLECTION', ?, 'AUTO_DISTRIBUTED', ?, ?, ?, ?, NOW())
          `, [
            item.user_id || item.id,
            adminId,
            adminName,
            item.payment_status,
            item.payment_status,
            `Case #${item.invoice_no || item.collection_id} auto-distributed to ${chosenOfficer.name} by ${adminName} (Load-Balanced)`,
            JSON.stringify({ assignedTo: chosenOfficer.name })
          ]);
        } catch { }

        chosenOfficer.active_cases += 1;
        chosenOfficer.last_assigned_time = Date.now();
        count++;
      }

      return { distributedCount: count, message: `Successfully distributed ${count} collection cases across ${officers.length} officers.` };
    } catch (err) {
      console.warn('[Staff Model autoDistributeCollectionQueue Error]:', err.message);
      return { distributedCount: 0, message: err.message };
    }
  },

  async getFcuCommandCenter() {
    return this.getFCUCommandCenter();
  },

  async getFieldCommandCenter() {
    try {
      const [officers] = await pool.query(`
        SELECT 
          pu.id, pu.name, pu.email, pu.phone, pu.status, pu.last_login_at, pu.last_seen_at, pu.created_at,
          pu.branch_id, b.name as branch_name, b.code as branch_code
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE pu.role = 'FCU' OR pu.role = 'FIELD'
        ORDER BY pu.id ASC
      `);

      const [cases] = await pool.query(`
        SELECT 
          l.id as lead_db_id,
          l.user_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as application_number,
          COALESCE(l.name, u.name, 'Customer') as full_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '—') as mobile_number,
          COALESCE(u.city, '—') as city,
          COALESCE(u.current_address, u.city, 'Address on record') as address,
          u.latitude,
          u.longitude,
          COALESCE(u.employer_name, '—') as employer_name,
          COALESCE(l.monthly_income, u.monthly_income, 0) as monthly_income,
          COALESCE(l.status, 'SENT_TO_FCU') as status,
          l.branch_id,
          b.name as branch_name,
          b.code as branch_code,
          l.reviewed_by,
          l.fi_assigned_at,
          l.created_at,
          l.updated_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN branches b ON l.branch_id = b.id
        WHERE (l.current_stage = 'FIELD' OR l.status IN ('SENT_TO_FIELD', 'FIELD_PENDING', 'FIELD_VERIFICATION', 'FIELD_IN_PROGRESS', 'FIELD_HOLD', 'FIELD_COMPLETED', 'FIELD_POSITIVE', 'FIELD_NEGATIVE'))
          AND l.status NOT IN ('NEW_LEAD', 'TELECALLER_PENDING', 'DOCUMENTS_PENDING', 'SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SANCTION_APPROVED', 'DISBURSED', 'REJECTED')
        ORDER BY l.id DESC
        LIMIT 100
      `);

      const queue = cases.map(c => {
        const isPositive = c.status === 'SENT_TO_CREDIT' || c.status === 'FCU_APPROVED' || c.status === 'DISBURSED';
        const isNegative = String(c.status).includes('REJECT') || String(c.status).includes('FRAUD');
        const outcome = isPositive ? 'POSITIVE' : isNegative ? 'NEGATIVE' : 'IN_PROGRESS';
        const coordinates = (c.latitude && c.longitude) ? `${Number(c.latitude).toFixed(4)}, ${Number(c.longitude).toFixed(4)}` : 'Geo-Tagged Active';
        const agentName = c.reviewed_by || 'Field Desk';

        return {
          id: c.lead_number || `FLD-${c.lead_db_id}`,
          reportId: `FLD-REP-${c.lead_db_id}`,
          workflowId: c.lead_db_id,
          dbId: c.lead_db_id,
          userId: c.user_id || c.lead_db_id,
          leadNumber: c.lead_number,
          appNumber: c.lead_number,
          name: c.full_name,
          customerName: c.full_name,
          mobile: c.mobile_number,
          phone: c.mobile_number,
          city: c.city,
          address: c.address,
          coordinates,
          employer: c.employer_name,
          salary: Number(c.monthly_income || 0),
          agentId: c.reviewed_by ? 1 : null,
          agentName,
          outcome,
          branchId: c.branch_id || null,
          branchName: c.branch_name || null,
          branchCode: c.branch_code || null,
          submittedAt: safeFormatDate(c.updated_at || c.created_at),
          stageDate: c.fi_assigned_at || c.updated_at || c.created_at,
          createdAt: safeFormatDate(c.created_at),
          created_at: c.created_at,
          updatedAt: safeFormatDate(c.updated_at || c.created_at),
          updated_at: c.updated_at || c.created_at
        };
      });

      return {
        roster: officers.map(o => ({
          id: `EMP-FC${String(o.id).padStart(2, '0')}`,
          dbId: o.id,
          name: o.name,
          email: o.email,
          phone: o.phone || '—',
          status: o.status === 'ACTIVE' ? 'Active' : 'Locked',
          branchId: o.branch_id || null,
          branchName: o.branch_name || null,
          branchCode: o.branch_code || null,
          lastLogin: formatToIST(o.last_login_at || o.created_at),
          joined: new Date(o.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        })),
        cases: queue,
        queue,
        activity: [],
        activityLogs: [],
        summary: {
          totalReports: queue.length,
          positive: queue.filter(q => q.outcome === 'POSITIVE').length,
          pending: queue.filter(q => q.outcome === 'IN_PROGRESS').length
        }
      };
    } catch (err) {
      console.error('[Staff Model getFieldCommandCenter Error]:', err);
      throw err;
    }
  },

  async getAccountantCommandCenter() {
    try {
      const ALL_ACCOUNTANT_STATUS_ENUMS = [
        'SENT_TO_ACCOUNTS',
        'SENT_TO_ACCOUNT',
        'BANK_VERIFIED',
        'ENACH_PENDING',
        'ENACH_SENT',
        'ENACH_ACTIVE',
        'READY_FOR_DISBURSEMENT',
        'DISBURSEMENT_PENDING',
        'DISBURSEMENT_INITIATED',
        'DISBURSED',
        'FUNDS_TRANSFERRED',
        'COMPLETED',
        'CLOSED',
        'ON_HOLD',
        'HOLD',
        'ACCOUNTS_HOLD',
        'REJECTED'
      ];

      // 1. Fetch all active Accounts / Operations staff (track online status via last_seen_at)
      const [officers] = await pool.query(`
        SELECT 
          pu.id, pu.name, pu.email, pu.phone, pu.role, pu.status, pu.last_login_at, pu.last_seen_at, pu.created_at,
          pu.branch_id, b.name as branch_name, b.code as branch_code, b.city as branch_city
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (pu.role = 'ACCOUNTANT' OR pu.role = 'OPERATIONS' OR pu.role = 'DISBURSAL' OR pu.role = 'PAYOUT' OR pu.email LIKE '%account%')
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
        ORDER BY pu.id ASC
      `);

      const officerIds = new Set(officers.map(o => Number(o.id)));
      const activeOfficers = officers.filter(o => {
        const lastActTs = o.last_seen_at ? new Date(o.last_seen_at).getTime() : (o.last_login_at ? new Date(o.last_login_at).getTime() : null);
        return Boolean(lastActTs && (Date.now() - lastActTs) < 15 * 60 * 1000);
      });

      // Auto-assign any leads currently in Accounts ONLY if online Accounts Officers exist
      const validOfficerIds = activeOfficers.map(o => parseInt(o.id, 10)).filter(id => !isNaN(id) && id > 0);
      if (activeOfficers.length > 0 && validOfficerIds.length > 0) {
        const officerIdList = validOfficerIds.join(',');
        const [unassignedLeads] = await pool.query(`
          SELECT id FROM leads
          WHERE (
            current_stage IN ('ACCOUNTANT', 'ACCOUNTS', 'DISBURSED', 'DISBURSEMENT')
            OR status IN (
              'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT',
              'READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED',
              'DISBURSED', 'FUNDS_TRANSFERRED',
              'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'BANK_VERIFIED'
            )
          )
          AND (assigned_to IS NULL OR assigned_to = 0 OR assigned_to NOT IN (${officerIdList}))
          ORDER BY id ASC
        `).catch(() => [[]]);

        if (unassignedLeads && unassignedLeads.length > 0) {
          for (let i = 0; i < unassignedLeads.length; i++) {
            const chosen = activeOfficers[i % activeOfficers.length];
            await preserveTelecallerBeforeOverwrite(pool, unassignedLeads[i].id);
            await pool.query(
              'UPDATE leads SET assigned_to = ?, reviewed_by = ?, updated_at = NOW() WHERE id = ?',
              [chosen.id, chosen.name, unassignedLeads[i].id]
            ).catch(() => { });
          }
        }
      }

      // 2. Fetch all cases in Accounts / Disbursals
      const [cases] = await pool.query(`
        SELECT 
          l.id as lead_db_id,
          l.user_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as application_number,
          COALESCE(
            CASE WHEN (l.is_reloan = 1 OR rel.id IS NOT NULL) AND l.loan_id IS NOT NULL THEN l.loan_id
                 WHEN (l.is_reloan = 1 OR rel.id IS NOT NULL) THEN CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)), '-R1')
                 ELSE ln.loan_account_number END,
            la.id,
            ln.loan_account_number,
            CONCAT('LN-', l.lead_number)
          ) as loan_id,
          COALESCE(l.name, u.name, 'Customer') as full_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '—') as mobile_number,
          COALESCE(l.email, u.email, '—') as email,
          COALESCE(u.city, '—') as city,
          COALESCE(u.state, '—') as state,
          COALESCE(l.pan_number, u.pan_number, '—') as pan_number,
          COALESCE(u.aadhaar_number, '—') as aadhaar_number,
          COALESCE(u.employer_name, '—') as employer_name,
          COALESCE(
            CASE WHEN l.is_reloan = 1 OR rel.id IS NOT NULL THEN COALESCE(rel.approved_amount, cam.loan_approved, cam.loan_amount, l.approved_amount)
                 ELSE COALESCE(l.approved_amount, cam.loan_approved, cam.loan_amount, l.requested_amount) END,
            0
          ) as approved_amount,
          COALESCE(l.requested_amount, 0) as requested_amount,
          COALESCE(
            d.amount,
            cam.net_disbursed_amount,
            (COALESCE(l.approved_amount, l.requested_amount, 0) - COALESCE(cam.processing_fee, 0) - COALESCE(cam.gst_on_processing_fee, 0)),
            0
          ) as net_disbursed_amount,
          COALESCE(cam.processing_fee, 0) as processing_fee,
          COALESCE(cam.gst_on_processing_fee, 0) as gst_on_fee,
          COALESCE(NULLIF(cam.total_amount_payable, 0), NULLIF(ln.total_payable, 0), NULLIF(la.total_repayable, 0), NULLIF(l.repayment_amount, 0), 0) as total_payable,
          COALESCE(NULLIF(cam.roi_daily_percent, 0), NULLIF(cam.roi_percent, 0), NULLIF(ln.interest_rate, 0), NULLIF(rel.interest_rate, 0), NULLIF(l.roi, 0), 0) as daily_rate,
          COALESCE(NULLIF(cam.tenure_days, 0), NULLIF(ln.tenure_days, 0), NULLIF(rel.tenure_days, 0), NULLIF(l.tenure_days, 0), 0) as tenure_days,
          COALESCE(ln.maturity_date, STR_TO_DATE(cam.repay_date, '%d-%m-%Y'), l.repayment_date, NULL) as due_date,
          COALESCE(la.total_paid, (SELECT SUM(lr.amount) FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) as total_paid,
          COALESCE(NULLIF(cba.bank_name, ''), NULLIF(u.bank_name, ''), 'Direct Bank') as bank_name,
          COALESCE(NULLIF(cba.account_number, ''), NULLIF(u.account_number, ''), '—') as account_number,
          COALESCE(NULLIF(cba.ifsc_code, ''), NULLIF(u.ifsc_code, ''), '—') as ifsc_code,
          COALESCE(NULLIF(cba.branch_name, ''), NULLIF(u.branch_name, ''), 'Core Branch') as branch_name,
          COALESCE(NULLIF(cba.account_holder_name, ''), NULLIF(u.account_holder_name, ''), l.name, u.name) as beneficiary_name,
          COALESCE(NULLIF(cba.verification_status, ''), CASE WHEN u.account_number IS NOT NULL AND u.account_number != '' THEN 'VERIFIED' ELSE 'PENDING' END) as bank_verification_status,
          COALESCE(cba.enach_status, 'PENDING') as enach_status,
          cba.enach_mandate_id as enach_mandate_id,
          cba.enach_urn as enach_urn,
          l.cibil_score as l_cibil_score,
          l.crif_score as l_crif_score,
          l.experian_score as l_experian_score,
          COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
          COALESCE(crd_l.score, crd_u.score) as crd_score,
          COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
          COALESCE(crd_l.experian_score, crd_u.experian_score) as crd_experian_score,
          COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
          COALESCE(crd_l.ai_score_interpretation, crd_u.ai_score_interpretation) as ai_score_interpretation,
          cam.cibil_score as cam_cibil_score,
          COALESCE(l.status, 'SENT_TO_ACCOUNTS') as status,
          COALESCE(l.current_stage, 'ACCOUNTANT') as current_stage,
          l.assigned_to as accountant_id,
          COALESCE(pu_acc.name, l.reviewed_by, 'Unassigned') as accountant_name,
          COALESCE(
            la.bank_utr,
            (SELECT TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1), '.', 1)) FROM panel_logs pl WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' ORDER BY pl.id DESC LIMIT 1),
            NULL
          ) as bank_utr,
          COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at) as disbursed_at,
          COALESCE(l.branch_id, pu_tl.branch_id, pu_acc.branch_id) as branch_id,
          b.name as operational_branch_name,
          b.code as operational_branch_code,
          b.city as operational_branch_city,
          l.notes,
          l.created_at,
          l.updated_at
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN panel_users pu_tl ON (pu_tl.id = l.team_leader_id)
        LEFT JOIN panel_users pu_acc ON (pu_acc.id = l.assigned_to AND (pu_acc.status = 'ACTIVE' OR pu_acc.status = '1'))
        LEFT JOIN branches b ON b.id = COALESCE(l.branch_id, pu_tl.branch_id, pu_acc.branch_id)
        LEFT JOIN (
          SELECT * FROM reloans WHERE id IN (SELECT MAX(id) FROM reloans GROUP BY user_id)
        ) rel ON (rel.user_id = l.user_id OR rel.lead_id = l.id)
        LEFT JOIN (
          SELECT * FROM customer_bank_accounts WHERE id IN (SELECT MAX(id) FROM customer_bank_accounts GROUP BY user_id)
        ) cba ON cba.user_id = l.user_id
        LEFT JOIN (
          SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
        ) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        LEFT JOIN (
          SELECT * FROM loans WHERE id IN (SELECT MAX(id) FROM loans GROUP BY lead_id)
        ) ln ON ln.lead_id = l.id
        LEFT JOIN (
          SELECT * FROM loan_accounts WHERE id IN (SELECT MAX(id) FROM loan_accounts GROUP BY id)
        ) la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number, '-R1') OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = l.lead_number)
        LEFT JOIN (
          SELECT user_id, amount, disbursed_at, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY id DESC) as rn FROM disbursements
        ) d ON (d.user_id = l.user_id AND d.rn = 1)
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
        WHERE (
          l.current_stage IN ('ACCOUNTANT', 'ACCOUNTS', 'DISBURSED', 'DISBURSEMENT')
          OR l.status IN (
            'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT',
            'READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED',
            'DISBURSED', 'FUNDS_TRANSFERRED',
            'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'ENACH_FAILED',
            'BANK_VERIFIED', 'BANK_VERIFICATION'
          )
          OR (l.status = 'REJECTED' AND l.current_stage IN ('ACCOUNTANT', 'ACCOUNTS', 'DISBURSED'))
          OR (l.status = 'HOLD' AND l.current_stage IN ('ACCOUNTANT', 'ACCOUNTS', 'DISBURSED'))
        )
        AND l.status NOT IN (
          'NEW', 'NEW_LEAD',
          'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'CONNECTED', 'FOLLOW_UP', 'CALL_BACK',
          'SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS',
          'SENT_TO_CREDIT', 'CREDIT_REVIEW', 'CREDIT_PENDING', 'PROCEED_TO_CAM'
        )
        ORDER BY l.id DESC
      `);

      // 3. Fetch activity logs with branch info
      const [logs] = await pool.query(`
        SELECT 
          pl.id,
          pl.lead_id,
          l.lead_number,
          COALESCE(l.branch_id, pu_tl.branch_id) as branch_id,
          b.name as branch_name,
          b.code as branch_code,
          u.name as customer_name,
          u.mobile_number as mobile,
          pl.panel_user_id,
          pl.user_name as officer_name,
          pl.action,
          pl.remarks,
          pl.created_at
        FROM panel_logs pl
        LEFT JOIN leads l ON l.id = pl.lead_id
        LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
        LEFT JOIN branches b ON b.id = COALESCE(l.branch_id, pu_tl.branch_id)
        LEFT JOIN users u ON u.id = l.user_id
        WHERE pl.panel_name IN ('ACCOUNTANT', 'ACCOUNTS', 'OPERATIONS', 'DISBURSAL')
           OR pl.action LIKE '%DISBURS%'
           OR pl.action LIKE '%ACCOUNT%'
           OR pl.action = 'RESTORE_AND_ROUTE'
        ORDER BY pl.id DESC
        LIMIT 100
      `).catch(() => [[]]);

      const seenAccLeadIds = new Set();
      const formattedCases = cases.filter(c => {
        if (seenAccLeadIds.has(c.lead_db_id)) return false;
        seenAccLeadIds.add(c.lead_db_id);
        return true;
      }).map(c => {
        const bureau = resolveBureauScore(c);
        const principal = Number(c.approved_amount || c.requested_amount || 0);
        const feesAmt = Number(c.processing_fee || 0) + Number(c.gst_on_fee || 0);
        const rawNet = Number(c.net_disbursed_amount || 0);
        const isClosed = ['CLOSED', 'COMPLETED', 'SETTLED'].includes(String(c.status || '').toUpperCase());
        const mAcc = computeLoanAmounts({
          principal,
          netDisbursed: rawNet,
          feesAmount: feesAmt,
          storedTotalPayable: Number(c.total_payable || 0),
          rawDailyRate: Number(c.daily_rate || 0),
          tenureDays: Number(c.tenure_days || 0),
          disbursedOn: c.disbursed_at || c.created_at,
          dueDate: c.due_date,
          totalPaid: Number(c.total_paid || 0),
          isClosed
        });
        const netDisbursed = mAcc.netDisbursed;

        const isAssigned = c.accountant_id && officerIds.has(Number(c.accountant_id));
        const officerName = isAssigned ? c.accountant_name : 'Unassigned';

        return {
          id: c.lead_number || `ACC-${c.lead_db_id}`,
          workflowId: c.lead_db_id,
          dbId: c.lead_db_id,
          leadDbId: c.lead_db_id,
          leadId: c.lead_db_id,
          userId: c.user_id || c.lead_db_id,
          leadNumber: c.lead_number,
          appNumber: c.application_number || c.lead_number,
          loanId: c.loan_id || (c.lead_number ? `LN-${c.lead_number}` : `LN-${c.lead_db_id}`),
          name: c.full_name,
          customerName: c.full_name,
          mobile: c.mobile_number,
          phone: c.mobile_number,
          email: c.email,
          city: c.city,
          state: c.state,
          pan: c.pan_number,
          aadhaar: c.aadhaar_number ? `XXXX-XXXX-${c.aadhaar_number.slice(-4)}` : '—',
          employer: c.employer_name,
          loanAmount: principal,
          approvedAmount: principal,
          requestedAmount: Number(c.requested_amount || 0),
          processingFee: Number(c.processing_fee || 0),
          gstOnFee: Number(c.gst_on_fee || 0),
          netDisbursedAmount: netDisbursed,
          netDisbursalAmount: netDisbursed,
          totalPayable: mAcc.totalPayable,
          accruedDue: mAcc.accruedDue,
          totalPaid: mAcc.totalPaid,
          outstandingToday: mAcc.outstandingToday,
          outstandingTotal: mAcc.outstandingTotal,
          bankName: c.bank_name,
          accountNumber: c.account_number,
          accountNumberFull: c.account_number,
          ifscCode: c.ifsc_code,
          bankBranchName: c.branch_name,
          branchName: c.operational_branch_name || null,
          operationalBranchName: c.operational_branch_name || null,
          branchId: c.branch_id || null,
          branchCode: c.operational_branch_code || null,
          branchCity: c.operational_branch_city || null,
          beneficiaryName: c.beneficiary_name,
          bankVerificationStatus: c.bank_verification_status || 'PENDING',
          enachStatus: c.enach_status || 'PENDING',
          enachMandateId: c.enach_mandate_id || null,
          enachUrn: c.enach_urn || null,
          cibilScore: bureau.cibilScore ?? 'Not Generated',
          cibilGrade: bureau.cibilGrade,
          bureauSource: bureau.bureauSource,
          crifScore: bureau.crifScore,
          experianScore: bureau.experianScore,
          officerId: isAssigned ? Number(c.accountant_id) : null,
          assignedOfficerId: isAssigned ? Number(c.accountant_id) : null,
          officerName,
          assignedOfficer: officerName,
          reviewer: officerName,
          stage: c.status,
          rawStatus: c.status,
          status: c.status,
          currentStage: c.current_stage,
          bankUtr: c.bank_utr || null,
          disbursedAt: c.disbursed_at ? formatToIST(c.disbursed_at) : null,
          stageDate: c.disbursed_at || c.updated_at || c.created_at,
          createdAt: safeFormatDate(c.created_at),
          created_at: c.created_at,
          updatedAt: safeFormatDate(c.updated_at || c.created_at),
          updated_at: c.updated_at || c.created_at
        };
      });

      const globalStatusCounts = {};
      ALL_ACCOUNTANT_STATUS_ENUMS.forEach(st => {
        globalStatusCounts[st] = 0;
      });

      formattedCases.forEach(c => {
        const st = c.status;
        if (globalStatusCounts[st] !== undefined) {
          globalStatusCounts[st]++;
        } else {
          globalStatusCounts[st] = 1;
        }
      });

      const roster = officers.map(o => {
        const oCases = formattedCases.filter(c =>
          String(c.officerId) === String(o.id) ||
          (c.officerName && c.officerName.toLowerCase() === o.name.toLowerCase())
        );
        const assigned = oCases.length;
        const disbursedCases = oCases.filter(c => ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(c.status));
        const disbursedCount = disbursedCases.length;
        const disbursedAmount = disbursedCases.reduce((sum, c) => sum + Number(c.netDisbursedAmount || c.loanAmount || 0), 0);
        const lastActTs = o.last_seen_at ? new Date(o.last_seen_at).getTime() : (o.last_login_at ? new Date(o.last_login_at).getTime() : null);
        const diffSecs = lastActTs ? Math.max(0, Math.floor((Date.now() - lastActTs) / 1000)) : 999999;
        const isOnline = (o.status === 'ACTIVE' || o.status === '1') && diffSecs < 900;
        const isIdle = (o.status === 'ACTIVE' || o.status === '1') && !isOnline && diffSecs < 28800;
        const lastAct = o.last_seen_at ? new Date(o.last_seen_at) : (o.last_login_at ? new Date(o.last_login_at) : new Date(o.created_at || Date.now()));

        return {
          id: `EMP-AC${String(o.id).padStart(2, '0')}`,
          dbId: o.id,
          name: o.name,
          email: o.email,
          phone: o.phone || '—',
          role: o.role,
          status: o.status === 'ACTIVE' ? 'Active' : 'Locked',
          isOnline,
          isIdle: !isOnline && o.status === 'ACTIVE',
          isOffline: o.status !== 'ACTIVE',
          branchId: o.branch_id || null,
          branchName: o.branch_name || null,
          branchCode: o.branch_code || null,
          branchCity: o.branch_city || null,
          assigned,
          assignedCount: assigned,
          disbursedCount,
          disbursedAmount,
          lastLogin: formatToIST(o.last_login_at || o.created_at),
          lastActive: formatToIST(lastAct),
          joined: new Date(o.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        };
      });

      const totalDisbursedAmt = formattedCases
        .filter(c => ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(c.status))
        .reduce((sum, c) => sum + Number(c.netDisbursedAmount || c.loanAmount || 0), 0);

      const readyToDisburseCases = formattedCases.filter(c => ['READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'ENACH_ACTIVE'].includes(c.status));
      const readyToDisburseAmt = readyToDisburseCases.reduce((sum, c) => sum + Number(c.netDisbursedAmount || c.loanAmount || 0), 0);

      const activityLogs = (logs || []).map(l => ({
        id: `LOG-AC-${l.id}`,
        dbId: l.id,
        leadId: l.lead_id,
        leadNumber: l.lead_number || (l.lead_id ? `LEAD-${l.lead_id}` : 'General'),
        branchId: l.branch_id || null,
        branchName: l.branch_name || null,
        branchCode: l.branch_code || null,
        customerName: l.customer_name || 'Borrower',
        mobile: l.mobile || '—',
        phone: l.mobile || '—',
        action: l.action || 'ACCOUNT_ACTION',
        status: l.action || 'PROCESSED',
        detail: l.remarks || 'Accounts workflow update',
        details: l.remarks || 'Accounts workflow update',
        manager: l.officer_name || 'Accounts Desk',
        managerName: l.officer_name || 'Accounts Desk',
        managerEmpId: l.panel_user_id ? `EMP-AC${String(l.panel_user_id).padStart(2, '0')}` : 'ACCOUNTS-DESK',
        time: formatToIST(l.created_at),
        createdAt: safeFormatDate(l.created_at),
        created_at: l.created_at
      }));

      return {
        roster,
        cases: formattedCases,
        queue: formattedCases,
        activity: activityLogs,
        activityLogs,
        statusEnums: ALL_ACCOUNTANT_STATUS_ENUMS,
        leadMetrics: {
          tabs: globalStatusCounts,
          groups: {
            freshInAccounts: (globalStatusCounts['SENT_TO_ACCOUNTS'] || 0) + (globalStatusCounts['SENT_TO_ACCOUNT'] || 0) + (globalStatusCounts['BANK_VERIFIED'] || 0),
            enachMandate: (globalStatusCounts['ENACH_PENDING'] || 0) + (globalStatusCounts['ENACH_SENT'] || 0) + (globalStatusCounts['ENACH_ACTIVE'] || 0),
            readyToDisburse: (globalStatusCounts['READY_FOR_DISBURSEMENT'] || 0) + (globalStatusCounts['DISBURSEMENT_PENDING'] || 0),
            disbursementInitiated: (globalStatusCounts['DISBURSEMENT_INITIATED'] || 0),
            disbursed: (globalStatusCounts['DISBURSED'] || 0) + (globalStatusCounts['FUNDS_TRANSFERRED'] || 0),
            onHold: (globalStatusCounts['ON_HOLD'] || 0) + (globalStatusCounts['HOLD'] || 0) + (globalStatusCounts['ACCOUNTS_HOLD'] || 0),
            rejected: (globalStatusCounts['REJECTED'] || 0)
          }
        },
        summary: {
          totalCases: formattedCases.length,
          readyToDisburseCount: readyToDisburseCases.length,
          readyToDisburseAmount: readyToDisburseAmt,
          disbursedCount: formattedCases.filter(c => ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(c.status)).length,
          totalDisbursedAmount: totalDisbursedAmt,
          enachActiveCount: globalStatusCounts['ENACH_ACTIVE'] || 0,
          enachPendingCount: (globalStatusCounts['ENACH_PENDING'] || 0) + (globalStatusCounts['ENACH_SENT'] || 0),
          onHoldCount: (globalStatusCounts['ON_HOLD'] || 0) + (globalStatusCounts['HOLD'] || 0) + (globalStatusCounts['ACCOUNTS_HOLD'] || 0),
          rejectedCount: globalStatusCounts['REJECTED'] || 0,
          activeOfficers: roster.filter(m => m.status === 'Active').length,
          onlineOfficers: roster.filter(m => m.isOnline).length
        }
      };
    } catch (err) {
      console.error('[Staff Model getAccountantCommandCenter Error]:', err);
      throw err;
    }
  },

  async updateAccountantCase(id, { stage, caseStatus, officerId, rejectionReason, remarks, notes, adminName = 'Accounts Manager' }) {
    const cleanId = String(id || '').replace(/\D/g, '');
    const rawId = String(id || '').trim();

    let targetLead = null;
    const [leads] = await pool.query(
      'SELECT id, user_id, lead_number, current_stage, status FROM leads WHERE id = ? OR lead_number = ? OR user_id = ? ORDER BY (id = ?) DESC LIMIT 1',
      [cleanId || 0, rawId, cleanId || 0, cleanId || 0]
    );
    if (leads && leads.length > 0) {
      targetLead = leads[0];
    }
    const actualId = targetLead ? targetLead.id : cleanId;

    const updates = [];
    const params = [];

    let targetStage = stage || null;
    const isReject = (caseStatus && caseStatus.toUpperCase().includes('REJECT')) || (stage && stage.toUpperCase().includes('REJECT'));
    if (!targetStage && caseStatus) {
      targetStage = 'ACCOUNTANT';
    }

    if (targetStage) { updates.push('current_stage = ?'); params.push(targetStage); }
    if (caseStatus) { updates.push('status = ?'); params.push(isReject ? 'REJECTED' : caseStatus); }

    if (officerId !== undefined) {
      await preserveTelecallerBeforeOverwrite(pool, actualId);
      if (officerId && officerId !== 'unassigned') {
        const offNum = Number(officerId);
        updates.push('assigned_to = ?');
        params.push(offNum);
        const [offRows] = await pool.query('SELECT name FROM panel_users WHERE id = ?', [offNum]).catch(() => [[]]);
        if (offRows && offRows[0]?.name) {
          updates.push('reviewed_by = ?');
          params.push(offRows[0].name);
        }
      } else {
        updates.push('assigned_to = NULL');
      }
    }

    if (isReject) {
      updates.push('rejection_reason = ?');
      params.push(rejectionReason || remarks || notes || 'Accounts verification decline');
      updates.push('rejected_by = ?', 'rejected_at = NOW()');
      params.push(adminName);
    } else {
      updates.push('rejection_reason = NULL', 'rejected_by = NULL', 'rejected_at = NULL');
      if (caseStatus === 'DISBURSED' || caseStatus === 'FUNDS_TRANSFERRED') {
        updates.push('credit_status = "APPROVED"');
      }
    }

    updates.push('updated_at = NOW()');
    params.push(actualId);
    await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

    const logNote = remarks || notes || (isReject ? rejectionReason : null) || (officerId ? `Assigned to Accounts Officer #${officerId}` : null) || caseStatus || 'Accounts decision';
    const logAction = isReject ? 'ACCOUNTS_REJECTED' : (officerId !== undefined ? 'ACCOUNTS_REASSIGNED' : 'ACCOUNTS_UPDATE');

    try {
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "ACCOUNTANT", ?, ?, ?, NOW())',
        [actualId, officerId && officerId !== 'unassigned' ? Number(officerId) : null, adminName, logAction, logNote]
      );
    } catch { }

    return { success: true, id: actualId };
  },

  async autoDistributeAccountantQueue({ adminName = 'System Auto-Distributor', forceAllStaff = false } = {}) {
    try {
      // Strictly query online accounts staff (active within last 15 min)
      const [officers] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name, 
          pu.email,
          pu.last_login_at,
          pu.last_seen_at,
          COALESCE(active_q.active_count, 0) AS active_cases
        FROM panel_users pu
        LEFT JOIN (
          SELECT assigned_to, COUNT(*) as active_count
          FROM leads
          WHERE assigned_to IS NOT NULL 
            AND current_stage IN ('ACCOUNTANT', 'ACCOUNTS')
            AND status NOT IN ('REJECTED', 'CLOSED')
          GROUP BY assigned_to
        ) active_q ON active_q.assigned_to = pu.id
        WHERE (pu.role = 'ACCOUNTANT' OR pu.role = 'OPERATIONS' OR pu.role = 'DISBURSAL' OR pu.role = 'PAYOUT' OR pu.email LIKE '%account%') 
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
          AND (
            pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            OR (pu.last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND pu.last_seen_at IS NULL)
          )
      `);

      if (!officers || officers.length === 0) {
        return { distributedCount: 0, message: 'All Accounts officers are currently OFFLINE. Cases remain safely in queue.' };
      }

      const validOfficerIds = officers.map(o => parseInt(o.id, 10)).filter(id => !isNaN(id) && id > 0);
      if (validOfficerIds.length === 0) {
        return { distributedCount: 0, message: 'No valid online accounts officers IDs found.' };
      }
      const officerIdList = validOfficerIds.join(',');
      const [unassigned] = await pool.query(`
        SELECT id, name, user_id 
        FROM leads 
        WHERE (assigned_to IS NULL OR assigned_to = 0 OR assigned_to NOT IN (${officerIdList}))
          AND (
            current_stage IN ('ACCOUNTANT', 'ACCOUNTS', 'DISBURSED', 'DISBURSEMENT')
            OR status IN (
              'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT',
              'READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED',
              'DISBURSED', 'FUNDS_TRANSFERRED',
              'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE', 'BANK_VERIFIED'
            )
          )
          AND status NOT IN ('REJECTED', 'CLOSED')
        LIMIT 50
      `);

      if (!unassigned || unassigned.length === 0) {
        return { distributedCount: 0, message: 'No unassigned accounts cases.' };
      }

      const officerPool = officers.map(o => ({
        ...o,
        active_cases: Number(o.active_cases || 0),
        isOnline: true
      }));

      let count = 0;
      for (const item of unassigned) {
        let candidates = officerPool;

        candidates.sort((a, b) => a.active_cases - b.active_cases || a.id - b.id);
        const chosen = candidates[0];
        if (!chosen) continue;

        await preserveTelecallerBeforeOverwrite(pool, item.id);
        await pool.query(
          `UPDATE leads 
           SET assigned_to = ?, 
               reviewed_by = ?, 
               current_stage = 'ACCOUNTANT',
               credit_status = 'APPROVED',
               rejection_reason = NULL,
               rejected_by = NULL,
               rejected_at = NULL,
               updated_at = NOW() 
           WHERE id = ?`,
          [chosen.id, chosen.name, item.id]
        );

        try {
          await pool.query(
            'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "ACCOUNTANT", ?, "AUTO_DISTRIBUTED", ?, NOW())',
            [item.id, chosen.id, chosen.name, `Accounts case #${item.id} auto-distributed to ${chosen.name} by ${adminName}`]
          );
        } catch { }

        chosen.active_cases += 1;
        count++;
      }

      return { distributedCount: count, message: `Successfully distributed ${count} accounts cases across officers.` };
    } catch (err) {
      console.warn('[Staff Model autoDistributeAccountantQueue Note]:', err.message);
      return { distributedCount: 0, message: err.message };
    }
  },

  async executeDisbursalDirect({ leadId, bankUtr, paymentMode = 'NEFT', adminName = 'Accounts Manager', remarks = '' }) {
    const cleanId = String(leadId || '').replace(/\D/g, '');
    const { accountantModel } = await import('./accountantModel.js');
    return await accountantModel.recordDisbursal({
      leadDbId: cleanId,
      bankUtr,
      paymentMode,
      officerName: adminName,
      remarks
    });
  },

  async getAllStaffOfficers() {
    try {
      const [rows] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name, 
          pu.email, 
          pu.phone, 
          pu.role, 
          pu.status,
          pu.branch_id,
          b.name as branch_name,
          b.code as branch_code,
          b.city as branch_city,
          pu.team_leader_id,
          pu.last_login_at, 
          pu.created_at 
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE pu.role != 'ADMIN' AND (pu.status = 'ACTIVE' OR pu.status = '1')
        ORDER BY b.name ASC, pu.role ASC, pu.name ASC
      `);

      const [branchRows] = await pool.query(`
        SELECT id, name, code, city, state, status, lead_percentage
        FROM branches 
        WHERE status = 'ACTIVE' OR status = '1'
        ORDER BY name ASC
      `).catch(() => [[]]);

      const team_leaders = [];
      const telecallers = [];
      const fcu = [];
      const field = [];
      const credit = [];
      const sanction = [];
      const accountant = [];
      const collection = [];

      for (const u of rows) {
        const r = String(u.role || '').toUpperCase();
        if (r === 'TEAM_LEADER' || r === 'TL') {
          team_leaders.push(u);
        } else if (r === 'TELECALLER' || r === 'CALLING' || r === 'RM') {
          telecallers.push(u);
        } else if (r === 'SANCTION' || r.includes('SANCTION')) {
          sanction.push(u);
        } else if (r === 'CREDIT' || r.includes('CREDIT') || r === 'UNDERWRITER') {
          credit.push(u);
        } else if (r === 'FCU' || r === 'DOCUMENT_CHECK') {
          fcu.push(u);
        } else if (r === 'FIELD' || r === 'FIELD_EXECUTIVE') {
          field.push(u);
        } else if (r.includes('COLLECT')) {
          collection.push(u);
        } else if (r === 'ACCOUNTANT' || r.includes('ACCOUNT') || r.includes('OPERATION') || r.includes('DISBURS') || r.includes('PAYOUT')) {
          accountant.push(u);
        } else {
          // Other roles
          telecallers.push(u);
        }
      }

      return {
        team_leaders,
        telecallers,
        credit,
        sanction,
        fcu: fcu.length > 0 ? fcu : credit,
        field: field.length > 0 ? field : rows,
        accountant,
        collection: collection.length > 0 ? collection : rows.filter(u => String(u.role || '').toUpperCase().includes('COLLECT')),
        branches: branchRows || [],
        all: rows
      };
    } catch (err) {
      console.error('[Staff Model getAllStaffOfficers Error]:', err);
      return { team_leaders: [], telecallers: [], fcu: [], field: [], credit: [], sanction: [], accountant: [], collection: [], branches: [], all: [] };
    }
  },

  async resetPassword(panel, id, credential, adminName = 'Master Admin') {
    const cleanId = String(id).replace(/\D/g, '');
    const pass = typeof credential === 'object' ? (credential.password || 'FriendlySalary@2026') : (credential || 'FriendlySalary@2026');
    const hash = await bcrypt.hash(pass, 10);
    await pool.query('UPDATE panel_users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [hash, cleanId]);
    return { success: true, id: cleanId };
  },

  async updateEmployeeProfile(panel, id, { name, email, phone, role, branch_id, branch_manager_id, team_leader_id }, adminName = 'Master Admin') {
    const cleanId = String(id).replace(/\D/g, '');
    const numericId = parseInt(cleanId, 10);
    if (!numericId) throw new Error(`Invalid employee ID: ${id}`);

    // Pre-check current user details
    const [currRows] = await pool.query('SELECT id, role, branch_id, branch_manager_id, team_leader_id FROM panel_users WHERE id = ?', [numericId]);
    if (!currRows || currRows.length === 0) throw new Error(`Staff member #${numericId} not found`);
    const currUser = currRows[0];

    let newRole = currUser.role;
    if (role) {
      const rUpper = String(role).toUpperCase().trim();
      if (rUpper === 'ACCOUNTANT') newRole = 'OPERATIONS';
      else if (rUpper === 'BRANCH_MANAGER' || rUpper === 'MANAGER' || rUpper === 'BM') newRole = 'BRANCH_MANAGER';
      else if (rUpper === 'TEAM_LEADER' || rUpper === 'TL' || rUpper === 'RM_TL' || rUpper === 'TELECALLER_TL') newRole = 'TEAM_LEADER';
      else if (rUpper === 'COLLECTION_TEAM_LEADER' || rUpper === 'COLLECTION_TL') newRole = 'COLLECTION_TEAM_LEADER';
      else if (rUpper === 'CREDIT_TEAM_LEADER' || rUpper === 'CREDIT_TL') newRole = 'CREDIT_TEAM_LEADER';
      else if (rUpper === 'SANCTION_TEAM_LEADER' || rUpper === 'SANCTION_TL') newRole = 'SANCTION_TEAM_LEADER';
      else if (rUpper === 'COLLECTION_MANAGER' || rUpper === 'COLLECTION_MANAGEMENT') newRole = 'COLLECTION_MANAGEMENT';
      else if (rUpper === 'COLLECTION' || rUpper === 'COLLECTION_TEAM') newRole = 'COLLECTION_TEAM';
      else if (rUpper === 'FIELD' || rUpper === 'FIELD_OFFICER') newRole = 'FIELD_OFFICER';
      else if (rUpper === 'CREDIT' || rUpper === 'CREDIT_MANAGER') newRole = 'CREDIT';
      else if (rUpper === 'SANCTION') newRole = 'SANCTION';
      else if (rUpper === 'MIS' || rUpper === 'MIS_OFFICER') newRole = 'MIS';
      else if (rUpper === 'TELECALLER' || rUpper === 'RM' || rUpper === 'CALLING') newRole = 'TELECALLER';
      else newRole = rUpper;
    }

    let finalBranchId = branch_id !== undefined ? (branch_id ? Number(branch_id) : null) : currUser.branch_id;
    let finalBMId = branch_manager_id !== undefined ? (branch_manager_id ? Number(branch_manager_id) : null) : currUser.branch_manager_id;
    let finalTLId = team_leader_id !== undefined ? (team_leader_id ? Number(team_leader_id) : null) : currUser.team_leader_id;

    // If new role is BRANCH_MANAGER
    if (newRole === 'BRANCH_MANAGER') {
      finalBMId = null;
      finalTLId = null;
      if (finalBranchId) {
        await pool.query('UPDATE branches SET manager_id = ? WHERE id = ?', [numericId, finalBranchId]);
      }
    } else if (currUser.role === 'BRANCH_MANAGER' && newRole !== 'BRANCH_MANAGER') {
      // Demoted or switched from BM
      await pool.query('UPDATE branches SET manager_id = NULL WHERE manager_id = ?', [numericId]);
    }

    // If role is any TEAM_LEADER or COLLECTION_MANAGEMENT
    if (['TEAM_LEADER', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER', 'COLLECTION_MANAGEMENT'].includes(newRole)) {
      finalTLId = null; // TLs don't report to other TLs
      if (finalBranchId && !finalBMId) {
        const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ?', [finalBranchId]);
        if (bRows && bRows[0]?.manager_id) finalBMId = Number(bRows[0].manager_id);
      }
    }

    // Auto-resolve BM if branch changed and staff has no BM
    if (finalBranchId && !finalBMId && newRole !== 'BRANCH_MANAGER') {
      const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ?', [finalBranchId]);
      if (bRows && bRows[0]?.manager_id) finalBMId = Number(bRows[0].manager_id);
    }

    await pool.query(
      `UPDATE panel_users 
       SET name = COALESCE(?, name), 
           email = COALESCE(?, email), 
           phone = COALESCE(?, phone), 
           role = ?, 
           branch_id = ?, 
           branch_manager_id = ?, 
           team_leader_id = ?, 
           updated_at = NOW() 
       WHERE id = ?`,
      [name, email, phone, newRole, finalBranchId, finalBMId, finalTLId, numericId]
    );

    return { id: numericId, name, email, phone, role: newRole, branch_id: finalBranchId, branch_manager_id: finalBMId, team_leader_id: finalTLId };
  },

  async reassignQueue(panel, fromOfficer, toOfficer, justification, caseId, adminName = 'Master Admin') {
    if (caseId) {
      const cleanCaseId = String(caseId).replace(/\D/g, '');
      const rawCaseId = String(caseId).trim();

      // Resolve actual lead record reliably
      let targetLead = null;
      const [leads] = await pool.query(
        'SELECT id, user_id, lead_number, current_stage, status FROM leads WHERE id = ? OR lead_number = ? OR user_id = ? ORDER BY (id = ?) DESC LIMIT 1',
        [cleanCaseId || 0, rawCaseId, cleanCaseId || 0, cleanCaseId || 0]
      );
      if (leads && leads.length > 0) {
        targetLead = leads[0];
      }
      const actualId = targetLead ? targetLead.id : cleanCaseId;

      let toOfficerId = null;
      let toOfficerName = String(toOfficer || '');
      if (typeof toOfficer === 'number' || (typeof toOfficer === 'string' && /^\d+$/.test(toOfficer))) {
        toOfficerId = parseInt(toOfficer, 10);
        const [matched] = await pool.query('SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1', [toOfficerId]);
        if (matched && matched.length > 0) {
          toOfficerName = matched[0].name;
        }
      } else if (toOfficer) {
        const [matched] = await pool.query('SELECT id, name, role FROM panel_users WHERE name = ? LIMIT 1', [toOfficer]);
        if (matched && matched.length > 0) {
          toOfficerId = matched[0].id;
          toOfficerName = matched[0].name;
        }
      }

      const pLower = String(panel || '').toLowerCase();
      if (pLower === 'credit') {
        const updates = [
          'current_stage = "CREDIT"',
          'credit_status = "IN_ASSESSMENT"',
          'rejection_reason = NULL',
          'rejected_by = NULL',
          'rejected_at = NULL',
          'updated_at = NOW()'
        ];
        const params = [];

        // If lead status was rejected or non-credit, reset to SENT_TO_CREDIT
        if (!targetLead || targetLead.status === 'REJECTED' || !String(targetLead.status).includes('CREDIT')) {
          updates.push('status = "SENT_TO_CREDIT"');
        }

        if (toOfficerId) {
          updates.push('credit_manager_id = ?', 'credit_assigned_to = ?', 'credit_assigned_at = NOW()', 'reviewed_by = ?');
          params.push(toOfficerId, toOfficerId, toOfficerName);
        } else {
          updates.push('reviewed_by = ?');
          params.push(toOfficerName);
        }

        params.push(actualId);
        await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

        try {
          await pool.query(
            'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "CREDIT_REASSIGNED", ?, NOW())',
            [actualId, toOfficerId || null, adminName, justification || `Case reassigned to ${toOfficerName} by ${adminName}`]
          );
        } catch { }
      } else if (pLower === 'accountant' || pLower === 'accounts' || pLower === 'disbursal' || pLower === 'payout') {
        const updates = [
          'current_stage = "ACCOUNTANT"',
          'credit_status = "APPROVED"',
          'rejection_reason = NULL',
          'rejected_by = NULL',
          'rejected_at = NULL',
          'updated_at = NOW()'
        ];
        const params = [];

        // If lead was in telecaller or rejected, reset to valid accounts status
        const accountsStatuses = [
          'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'BANK_VERIFIED',
          'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE',
          'READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING',
          'DISBURSEMENT_INITIATED', 'DISBURSED', 'FUNDS_TRANSFERRED'
        ];
        if (!targetLead || targetLead.status === 'REJECTED' || !accountsStatuses.includes(String(targetLead.status).toUpperCase())) {
          updates.push('status = "SENT_TO_ACCOUNTS"');
        }

        if (toOfficerId) {
          updates.push('assigned_to = ?', 'reviewed_by = ?');
          params.push(toOfficerId, toOfficerName);
        } else {
          updates.push('reviewed_by = ?');
          params.push(toOfficerName);
        }

        params.push(actualId);
        await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

        try {
          await pool.query(
            'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "ACCOUNTANT", ?, "REASSIGN_OFFICER", ?, NOW())',
            [actualId, toOfficerId || null, adminName, justification || `Case reassigned to ${toOfficerName} (Accounts) by ${adminName}`]
          );
        } catch { }
      } else if (pLower === 'team_leader' || pLower === 'tl') {
        const updates = ['updated_at = NOW()'];
        const params = [];
        if (toOfficerId) {
          const [st] = await pool.query('SELECT id, role, branch_id, branch_manager_id, team_leader_id FROM panel_users WHERE id = ?', [toOfficerId]).catch(() => [[]]);
          const stObj = st?.[0];
          const sRoleUpper = String(stObj?.role || '').toUpperCase();
          if (['TELECALLER', 'RM', 'CALLING'].includes(sRoleUpper)) {
            updates.push('assigned_to = ?');
            params.push(toOfficerId);
            if (stObj?.team_leader_id) {
              updates.push('team_leader_id = ?');
              params.push(String(stObj.team_leader_id));
            }
          } else {
            updates.push('team_leader_id = ?');
            params.push(String(toOfficerId));
          }
          if (stObj?.branch_id) {
            let bmId = stObj.branch_manager_id || null;
            if (!bmId) {
              const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ? LIMIT 1', [stObj.branch_id]).catch(() => [[]]);
              bmId = bRows?.[0]?.manager_id || null;
            }
            updates.push('branch_id = ?', 'branch_manager_id = ?');
            params.push(stObj.branch_id, bmId);
          }
        }
        params.push(actualId);
        await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

        try {
          await pool.query(
            'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "TEAM_LEADER", ?, "REASSIGN_OFFICER", ?, NOW())',
            [actualId, toOfficerId || null, adminName, justification || `TL custody reassigned to ${toOfficerName} by ${adminName}`]
          );
        } catch { }
      } else {
        const updates = ['reviewed_by = ?', 'updated_at = NOW()'];
        const params = [toOfficerName];
        if (toOfficerId) {
          updates.push('assigned_to = ?');
          params.push(toOfficerId);
          const [st] = await pool.query('SELECT branch_id, branch_manager_id, team_leader_id FROM panel_users WHERE id = ?', [toOfficerId]).catch(() => [[]]);
          if (st && st[0]?.branch_id) {
            let bmId = st[0].branch_manager_id || null;
            if (!bmId) {
              const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ? LIMIT 1', [st[0].branch_id]).catch(() => [[]]);
              bmId = bRows?.[0]?.manager_id || null;
            }
            updates.push('branch_id = ?', 'branch_manager_id = ?');
            params.push(st[0].branch_id, bmId);
          }
          if (st && st[0]?.team_leader_id) {
            updates.push('team_leader_id = ?');
            params.push(String(st[0].team_leader_id));
          }
        }
        params.push(actualId);
        await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);
      }
    }
    return { success: true, fromOfficer, toOfficer, caseId };
  },

  async createEmployee({ name, email, phone, panel, role: explicitRole, password, branch_id, team_leader_id, branch_manager_id }) {
    let role = (explicitRole || panel || 'TELECALLER').toUpperCase();
    if (role === 'ACCOUNTANT') role = 'OPERATIONS';
    if (role === 'BRANCH_MANAGER' || role === 'MANAGER') role = 'BRANCH_MANAGER';
    if (role === 'TEAM_LEADER' || role === 'TL' || role === 'RM_TL' || role === 'TELECALLER_TL') role = 'TEAM_LEADER';
    if (role === 'COLLECTION_TEAM_LEADER' || role === 'COLLECTION_TL') role = 'COLLECTION_TEAM_LEADER';
    if (role === 'CREDIT_TEAM_LEADER' || role === 'CREDIT_TL') role = 'CREDIT_TEAM_LEADER';
    if (role === 'SANCTION_TEAM_LEADER' || role === 'SANCTION_TL') role = 'SANCTION_TEAM_LEADER';
    if (role === 'COLLECTION_MANAGER' || role === 'COLLECTION_MANAGEMENT') role = 'COLLECTION_MANAGEMENT';
    if (role === 'COLLECTION' || role === 'COLLECTION_TEAM') role = 'COLLECTION_TEAM';
    if (role === 'FIELD' || role === 'FIELD_OFFICER') role = 'FIELD_OFFICER';
    if (role === 'CREDIT' || role === 'CREDIT_MANAGER') role = 'CREDIT';
    if (role === 'MIS' || role === 'MIS_OFFICER') role = 'MIS';

    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail) {
      throw new Error('Email address is required.');
    }
    const [dupEmail] = await pool.query('SELECT id, name FROM panel_users WHERE LOWER(email) = ? LIMIT 1', [cleanEmail]);
    if (dupEmail && dupEmail.length > 0) {
      throw new Error(`An employee with email "${cleanEmail}" already exists (${dupEmail[0].name}).`);
    }

    const cleanBranchId = branch_id ? Number(branch_id) : null;
    let cleanTLId = team_leader_id ? Number(team_leader_id) : null;
    let cleanBMId = branch_manager_id ? Number(branch_manager_id) : null;

    // Validate hierarchical constraints
    if (role === 'BRANCH_MANAGER') {
      if (!cleanBranchId) {
        throw new Error('Please select a Branch for the Branch Manager.');
      }
    } else if (['MIS', 'ACCOUNTANT', 'OPERATIONS', 'SANCTION'].includes(role)) {
      // MIS Officers, Accountants, Operations, and Sanction Team can operate at Branch or Central HO level
      if (cleanBranchId && !cleanBMId) {
        const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ?', [cleanBranchId]);
        if (bRows && bRows[0]?.manager_id) cleanBMId = Number(bRows[0].manager_id);
      }
    } else if (['TEAM_LEADER', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER', 'COLLECTION_MANAGEMENT'].includes(role)) {
      if (!cleanBranchId) {
        throw new Error(`Please select a Branch for the Team Leader / Manager.`);
      }
      if (!cleanBMId) {
        const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ?', [cleanBranchId]);
        if (bRows && bRows[0]?.manager_id) {
          cleanBMId = Number(bRows[0].manager_id);
        }
      }
      cleanTLId = null; // TLs report directly to Branch Manager
    } else if (role !== 'ADMIN') {
      // General staff (Telecaller, Credit, FCU, Collection, Operations)
      if (!cleanBranchId) {
        throw new Error('Please select a Branch for this employee.');
      }
      if (!cleanTLId) {
        // Auto-fallback: check if branch has an active matching TL or Collection Manager
        const [leadRows] = await pool.query(
          `SELECT id, branch_manager_id FROM panel_users 
           WHERE branch_id = ? AND role IN ('TEAM_LEADER', 'TL', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'COLLECTION_MANAGEMENT') AND status = 'ACTIVE' 
           ORDER BY (role IN ('COLLECTION_MANAGEMENT', 'COLLECTION_TEAM_LEADER') AND ? = 'COLLECTION_TEAM') DESC, id ASC LIMIT 1`,
          [cleanBranchId, role]
        );
        if (leadRows && leadRows[0]) {
          cleanTLId = leadRows[0].id;
          if (!cleanBMId) cleanBMId = leadRows[0].branch_manager_id ? Number(leadRows[0].branch_manager_id) : null;
        } else {
          // If no TL in branch, link directly to Branch Manager
          const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ?', [cleanBranchId]);
          if (bRows && bRows[0]?.manager_id) {
            cleanBMId = Number(bRows[0].manager_id);
          }
        }
      } else {
        const [tlRows] = await pool.query('SELECT branch_id, branch_manager_id FROM panel_users WHERE id = ?', [cleanTLId]);
        if (tlRows && tlRows[0]) {
          if (!cleanBMId) cleanBMId = tlRows[0].branch_manager_id ? Number(tlRows[0].branch_manager_id) : null;
        }
      }
    }

    const rawPass = password || 'FriendlySalary@2026';
    const hash = await bcrypt.hash(rawPass, 10);
    const [res] = await pool.query(
      `INSERT INTO panel_users (
        name, email, phone, role, password_hash, status, 
        branch_id, branch_manager_id, team_leader_id, 
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, "ACTIVE", ?, ?, ?, NOW(), NOW())`,
      [String(name || '').trim(), cleanEmail, phone ? String(phone).trim() : null, role, hash, cleanBranchId, cleanBMId, cleanTLId]
    );

    const newStaffId = res.insertId;

    // If role is BRANCH_MANAGER, assign as manager of the branch
    if (role === 'BRANCH_MANAGER' && cleanBranchId) {
      await pool.query('UPDATE branches SET manager_id = ? WHERE id = ?', [newStaffId, cleanBranchId]);
    }

    // If role is ADMIN or SUPER_ADMIN, also ensure synchronized into admin_users table for dual-table compatibility
    if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
      try {
        const username = email ? email.split('@')[0] : name.toLowerCase().replace(/\s+/g, '');
        await pool.query(
          `INSERT INTO admin_users (name, email, phone, username, password, role, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'admin', 'Active', NOW(), NOW())
           ON DUPLICATE KEY UPDATE name = VALUES(name), phone = VALUES(phone), password = VALUES(password), status = 'Active', updated_at = NOW()`,
          [name, email, phone || null, username, hash]
        );
      } catch (err) {
        console.warn('[createEmployee admin_users sync note]:', err.message);
      }
    }

    return {
      id: newStaffId,
      name,
      email,
      phone,
      role,
      branch_id: cleanBranchId,
      branch_manager_id: cleanBMId,
      team_leader_id: cleanTLId
    };
  },

  async deleteEmployee(panel, id, adminName = 'Master Admin') {
    const cleanId = String(id).replace(/\D/g, '');
    if (!cleanId) throw new Error('Invalid staff member ID');

    // 1. Fetch employee details BEFORE deleting so we have their name to unassign any matching rows
    const [empRows] = await pool.query('SELECT id, name, email, role FROM panel_users WHERE id = ?', [cleanId]).catch(() => [[]]);
    const emp = empRows && empRows[0] ? empRows[0] : null;
    const empName = emp?.name ? emp.name.trim() : null;

    // 2. Unassign any pending leads assigned to this employee across all columns
    if (empName) {
      await pool.query('UPDATE leads SET assigned_to = NULL WHERE assigned_to = ? OR assigned_to = ?', [cleanId, empName]).catch(() => { });
      await pool.query('UPDATE leads SET credit_manager_id = NULL WHERE credit_manager_id = ? OR credit_manager_id = ?', [cleanId, empName]).catch(() => { });
      await pool.query('UPDATE leads SET credit_assigned_to = NULL WHERE credit_assigned_to = ? OR credit_assigned_to = ?', [cleanId, empName]).catch(() => { });
      await pool.query('UPDATE leads SET collection_agent = NULL WHERE collection_agent = ? OR collection_agent = ?', [cleanId, empName]).catch(() => { });
      await pool.query('UPDATE leads SET fi_assigned_to = NULL WHERE fi_assigned_to = ? OR fi_assigned_to = ?', [cleanId, empName]).catch(() => { });
      await pool.query('UPDATE leads SET FC_agent = NULL WHERE FC_agent = ? OR FC_agent = ?', [cleanId, empName]).catch(() => { });
      await pool.query('UPDATE leads SET reviewed_by = NULL WHERE reviewed_by = ?', [empName]).catch(() => { });
      await pool.query('UPDATE collections SET assigned_to = "Unassigned" WHERE assigned_to = ? OR assigned_to = ?', [cleanId, empName]).catch(() => { });
    } else {
      await pool.query('UPDATE leads SET assigned_to = NULL WHERE assigned_to = ?', [cleanId]).catch(() => { });
      await pool.query('UPDATE leads SET credit_manager_id = NULL WHERE credit_manager_id = ?', [cleanId]).catch(() => { });
      await pool.query('UPDATE leads SET credit_assigned_to = NULL WHERE credit_assigned_to = ?', [cleanId]).catch(() => { });
      await pool.query('UPDATE leads SET collection_agent = NULL WHERE collection_agent = ?', [cleanId]).catch(() => { });
      await pool.query('UPDATE leads SET fi_assigned_to = NULL WHERE fi_assigned_to = ?', [cleanId]).catch(() => { });
      await pool.query('UPDATE leads SET FC_agent = NULL WHERE FC_agent = ?', [cleanId]).catch(() => { });
      await pool.query('UPDATE collections SET assigned_to = "Unassigned" WHERE assigned_to = ?', [cleanId]).catch(() => { });
    }

    // 3. Clear foreign keys in child log / transaction tables where possible
    await pool.query('UPDATE panel_logs SET panel_user_id = NULL WHERE panel_user_id = ?', [cleanId]).catch(() => { });
    await pool.query('UPDATE telecaller_panel_logs SET panel_user_id = NULL WHERE panel_user_id = ?', [cleanId]).catch(() => { });
    await pool.query('UPDATE fcu_panel_logs SET panel_user_id = NULL WHERE panel_user_id = ?', [cleanId]).catch(() => { });
    await pool.query('UPDATE credit_panel_logs SET panel_user_id = NULL WHERE panel_user_id = ?', [cleanId]).catch(() => { });
    await pool.query('UPDATE panel_notes SET panel_user_id = NULL WHERE panel_user_id = ?', [cleanId]).catch(() => { });
    await pool.query('UPDATE payments SET created_by = NULL WHERE created_by = ?', [cleanId]).catch(() => { });

    // 4. Delete or soft-delete
    try {
      await pool.query('DELETE FROM panel_users WHERE id = ?', [cleanId]);
    } catch (e) {
      await pool.query('UPDATE panel_users SET status = "DELETED", email = CONCAT(email, "_del_", UNIX_TIMESTAMP()), updated_at = NOW() WHERE id = ?', [cleanId]);
    }
    return { success: true, message: `Staff member #${cleanId} deleted successfully.` };
  },

  async updateTelecallerLead(id, { stage, telecallerId, disposition, remarks, adminName = 'Master Admin' }) {
    const cleanId = String(id).replace(/\D/g, '');
    const updates = [];
    const params = [];

    let targetStage = stage || null;
    const isReject = (disposition && disposition.toUpperCase().includes('REJECT')) || (stage && stage.toUpperCase().includes('REJECT'));
    if (!targetStage && disposition) {
      const dUpper = disposition.toUpperCase();
      if (dUpper.includes('FCU')) targetStage = 'FCU';
      else if (dUpper.includes('CREDIT')) targetStage = 'CREDIT';
      else if (dUpper.includes('FIELD')) targetStage = 'FIELD';
      else if (dUpper.includes('REJECT')) targetStage = 'TELECALLER';
      else if (dUpper.includes('DISBURS')) targetStage = 'ACCOUNTANT';
    }

    if (targetStage) { updates.push('current_stage = ?'); params.push(targetStage); }
    if (disposition) { updates.push('status = ?'); params.push(isReject ? 'REJECTED' : disposition); }
    if (remarks) { updates.push('notes = ?'); params.push(remarks); }
    if (telecallerId) {
      const cleanTcId = String(telecallerId).replace(/\D/g, '');
      if (cleanTcId) {
        updates.push('assigned_to = ?');
        params.push(parseInt(cleanTcId, 10));
      }
    }

    // Resolve telecaller staff name and preserve branch & team_leader_id hierarchy
    let tcName = adminName;
    let tcBranchId = null;
    let tcIdNum = telecallerId ? parseInt(String(telecallerId).replace(/\D/g, ''), 10) : null;
    if (tcIdNum) {
      const [tcRows] = await pool.query('SELECT name, role, team_leader_id, branch_id, branch_manager_id FROM panel_users WHERE id = ?', [tcIdNum]).catch(() => [[]]);
      if (tcRows && tcRows[0]) {
        if (tcRows[0].name) tcName = tcRows[0].name;
        tcBranchId = tcRows[0].branch_id || null;
        // "jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye"
        const tlCredit = tcRows[0].team_leader_id || (['TEAM_LEADER', 'TL'].includes(String(tcRows[0].role || '').toUpperCase()) ? tcRows[0].id : null);
        if (tlCredit) {
          updates.push('team_leader_id = ?');
          params.push(String(tlCredit));
        }
        if (tcRows[0].branch_id) {
          let bmId = tcRows[0].branch_manager_id || null;
          if (!bmId) {
            const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ? LIMIT 1', [tcRows[0].branch_id]).catch(() => [[]]);
            bmId = bRows?.[0]?.manager_id || null;
          }
          updates.push('branch_id = ?', 'branch_manager_id = ?');
          params.push(tcRows[0].branch_id, bmId);
        }
      }
    }

    // If forwarding to CREDIT, assign strictly to an active Credit officer in the SAME branch!
    if (!isReject && targetStage === 'CREDIT') {
      const [leadCheck] = await pool.query('SELECT branch_id, credit_manager_id, credit_assigned_to FROM leads WHERE id = ? LIMIT 1', [cleanId]).catch(() => [[]]);
      const resolvedBranchId = tcBranchId || leadCheck?.[0]?.branch_id || null;
      const existingCreditId = leadCheck?.[0]?.credit_assigned_to || leadCheck?.[0]?.credit_manager_id || null;
      let needsBranchCreditAssign = !existingCreditId;

      if (existingCreditId && resolvedBranchId) {
        const [exCr] = await pool.query('SELECT branch_id, status FROM panel_users WHERE id = ? LIMIT 1', [existingCreditId]).catch(() => [[]]);
        if (!exCr?.[0] || Number(exCr[0].branch_id) !== Number(resolvedBranchId) || !['ACTIVE', '1'].includes(String(exCr[0].status))) {
          needsBranchCreditAssign = true;
        }
      }

      if (needsBranchCreditAssign && resolvedBranchId) {
        const [branchCredits] = await pool.query(
          `SELECT pu.id, pu.name, COALESCE(q.active_count, 0) as active_count
           FROM panel_users pu
           LEFT JOIN (
             SELECT credit_manager_id, COUNT(*) as active_count FROM leads
             WHERE credit_manager_id IS NOT NULL AND status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED')
             GROUP BY credit_manager_id
           ) q ON q.credit_manager_id = pu.id
           WHERE pu.branch_id = ?
             AND pu.role IN ('CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER')
             AND (pu.status = 'ACTIVE' OR pu.status = '1')
           ORDER BY active_count ASC, pu.id ASC
           LIMIT 1`,
          [resolvedBranchId]
        ).catch(() => [[]]);
        if (branchCredits && branchCredits[0]?.id) {
          updates.push('credit_manager_id = ?', 'credit_assigned_to = ?', 'credit_assigned_at = NOW()', 'reviewed_by = ?', 'credit_status = "IN_ASSESSMENT"');
          params.push(branchCredits[0].id, branchCredits[0].id, branchCredits[0].name);
        } else {
          // Never keep cross-branch credit assignment
          updates.push('credit_manager_id = NULL', 'credit_assigned_to = NULL');
        }
      }
    }

    if (isReject) {
      updates.push('rejected_by = ?');
      params.push(tcName);
      updates.push('rejection_reason = ?');
      params.push(remarks || disposition || 'Rejected by Telecaller');
      updates.push('rejected_at = NOW()');
    }

    updates.push('updated_at = NOW()');
    params.push(cleanId);
    await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

    if (isReject) {
      await cancelUndisbursedLoanArtifacts(cleanId);
    }

    // Insert into panel_logs and telecaller_panel_logs
    try {
      if (isReject) {
        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "TELECALLER", ?, "LEAD_REJECTED", ?, NOW())',
          [cleanId, tcIdNum, tcName, remarks || disposition || 'Lead rejected during telecalling call']
        );
        await pool.query(
          'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "LEAD_REJECTED", ?, NOW())',
          [cleanId, tcIdNum, tcName, remarks || disposition || 'Lead rejected during telecalling call']
        );
      } else {
        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "TELECALLER", ?, "STATUS_UPDATED", ?, NOW())',
          [cleanId, tcIdNum, tcName, remarks || disposition || `Stage updated to ${targetStage}`]
        );
      }
    } catch { }

    return { success: true, id: cleanId };
  },

  async getTelecallerDistributionPolicy() {
    return {
      policy: 'ROUND_ROBIN',
      description: 'Evenly distributes incoming leads across online and active telecallers in real-time.',
      batchSize: 10,
      active: true
    };
  },


  async updateFieldReport(id, { outcome, fieldUserId, rejectionReason, remarks, notes, adminName = 'Master Admin' }) {
    const cleanId = String(id).replace(/\D/g, '');
    let targetStage = 'FCU';
    const isReject = outcome && String(outcome).toUpperCase().includes('REJECT');
    if (outcome && String(outcome).toUpperCase().includes('CREDIT')) targetStage = 'CREDIT';
    else if (isReject) targetStage = 'FIELD';

    const updates = ['current_stage = ?', 'status = ?', 'updated_at = NOW()'];
    const params = [targetStage, isReject ? 'REJECTED' : (outcome || 'VISIT_DONE')];

    if (fieldUserId !== undefined) {
      updates.push('field_user_id = ?');
      params.push(fieldUserId && fieldUserId !== 'unassigned' ? fieldUserId : null);
    }

    if (isReject) {
      updates.push('rejection_reason = ?');
      params.push(rejectionReason || remarks || notes || 'Field verification negative');
      updates.push('rejected_by = ?');
      params.push(adminName || 'Field Verification Officer');
      updates.push('rejected_at = NOW()');
    }

    params.push(cleanId);
    await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);
    if (isReject) {
      await cancelUndisbursedLoanArtifacts(cleanId);
    }
    return { success: true, id: cleanId };
  },

  async updateFcuCase(id, { stage, caseStatus, reviewedBy, rejectionReason, remarks, notes, adminName = 'Master Admin' }) {
    const cleanId = String(id).replace(/\D/g, '');
    const updates = [];
    const params = [];

    let targetStage = stage || null;
    const isReject = (caseStatus && (caseStatus.toUpperCase().includes('REJECT') || caseStatus.toUpperCase().includes('FRAUD'))) || (stage && stage.toUpperCase().includes('REJECT'));

    if (!targetStage && caseStatus) {
      const cUpper = caseStatus.toUpperCase();
      if (cUpper.includes('CREDIT')) targetStage = 'CREDIT';
      else if (cUpper.includes('FIELD')) targetStage = 'FIELD';
      else if (cUpper.includes('REJECT')) targetStage = 'FCU';
      else if (cUpper.includes('FCU')) targetStage = 'FCU';
    }

    if (targetStage) { updates.push('current_stage = ?'); params.push(targetStage); }
    if (caseStatus) { updates.push('status = ?'); params.push(isReject ? 'FCU_REJECTED' : caseStatus); }
    if (reviewedBy !== undefined) {
      if (typeof reviewedBy === 'number' || (typeof reviewedBy === 'string' && /^\d+$/.test(reviewedBy))) {
        const [matched] = await pool.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [parseInt(reviewedBy, 10)]);
        if (matched && matched.length > 0) {
          updates.push('reviewed_by = ?');
          params.push(matched[0].name);
        } else {
          updates.push('reviewed_by = ?');
          params.push(null);
        }
      } else if (reviewedBy === 'unassigned' || reviewedBy === null) {
        updates.push('reviewed_by = ?');
        params.push(null);
      } else {
        updates.push('reviewed_by = ?');
        params.push(reviewedBy);
      }
    }
    if (isReject) {
      updates.push('rejection_reason = ?');
      params.push(rejectionReason || remarks || notes || 'FCU verification failed');
      updates.push('rejected_by = ?');
      params.push(adminName);
      updates.push('rejected_at = NOW()');
    } else if (caseStatus && (caseStatus.toUpperCase().includes('CREDIT') || caseStatus.toUpperCase().includes('APPROV'))) {
      updates.push('rejection_reason = NULL', 'rejected_by = NULL', 'rejected_at = NULL');
    }
    updates.push('updated_at = NOW()');
    params.push(cleanId);
    await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

    if (isReject) {
      await cancelUndisbursedLoanArtifacts(cleanId);
    }

    try {
      const logNote = remarks || notes || (isReject ? rejectionReason : null) || caseStatus || 'FCU verification update';
      await pool.query(
        'INSERT INTO fcu_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, NULL, ?, ?, ?, NOW())',
        [cleanId, adminName, isReject ? 'FCU_REJECTED' : (caseStatus || 'FCU_UPDATE'), logNote]
      );
    } catch { }

    return { success: true, id: cleanId };
  },

  async updateCreditCase(id, { stage, caseStatus, creditManagerId, rejectionReason, remarks, notes, adminName = 'Master Admin' }) {
    const cleanId = String(id || '').replace(/\D/g, '');
    const rawId = String(id || '').trim();

    // Resolve actual lead record reliably
    let targetLead = null;
    const [leads] = await pool.query(
      'SELECT id, user_id, lead_number, branch_id, current_stage, status, credit_status FROM leads WHERE id = ? OR lead_number = ? OR user_id = ? ORDER BY (id = ?) DESC LIMIT 1',
      [cleanId || 0, rawId, cleanId || 0, cleanId || 0]
    );
    if (leads && leads.length > 0) {
      targetLead = leads[0];
    }
    const actualId = targetLead ? targetLead.id : cleanId;

    const updates = [];
    const params = [];

    let targetStage = stage || null;
    const isReject = (caseStatus && caseStatus.toUpperCase().includes('REJECT')) || (stage && stage.toUpperCase().includes('REJECT'));
    if (!targetStage && caseStatus) {
      const cUpper = caseStatus.toUpperCase();
      if (cUpper.includes('DISBURS') || cUpper.includes('SANCTION') || cUpper.includes('ACCOUNTS') || cUpper.includes('ENACH')) targetStage = 'ACCOUNTANT';
      else if (cUpper.includes('REJECT')) targetStage = 'CREDIT';
      else if (cUpper.includes('FCU')) targetStage = 'FCU';
      else if (cUpper.includes('CREDIT')) targetStage = 'CREDIT';
    }

    if (targetStage) { updates.push('current_stage = ?'); params.push(targetStage); }
    if (caseStatus) { updates.push('status = ?'); params.push(isReject ? 'REJECTED' : caseStatus); }

    if (creditManagerId !== undefined) {
      if (creditManagerId && creditManagerId !== 'unassigned') {
        const cmNum = Number(creditManagerId);
        const [cmRows] = await pool.query('SELECT id, name, branch_id, branch_manager_id FROM panel_users WHERE id = ?', [cmNum]).catch(() => [[]]);
        const cmObj = cmRows?.[0];
        if (targetLead?.branch_id && cmObj?.branch_id && Number(targetLead.branch_id) !== Number(cmObj.branch_id)) {
          throw new Error('Cross-branch assignment blocked: Selected Credit Manager belongs to a different branch.');
        }
        updates.push('credit_manager_id = ?');
        params.push(cmNum);
        updates.push('credit_assigned_to = ?');
        params.push(cmNum);
        updates.push('credit_assigned_at = NOW()');
        if (cmObj?.name) {
          updates.push('reviewed_by = ?');
          params.push(cmObj.name);
        }
        if (!targetLead?.branch_id && cmObj?.branch_id) {
          updates.push('branch_id = ?', 'branch_manager_id = COALESCE(branch_manager_id, ?)');
          params.push(cmObj.branch_id, cmObj.branch_manager_id || null);
        }
        // If assigning underwriter, ensure lead is in CREDIT stage and has valid credit status
        if (!targetStage) {
          updates.push('current_stage = "CREDIT"');
        }
        if (!caseStatus && (!targetLead || targetLead.status === 'REJECTED' || !String(targetLead.status).includes('CREDIT'))) {
          updates.push('status = "SENT_TO_CREDIT"');
        }
        if (!isReject) {
          updates.push('credit_status = "IN_ASSESSMENT"');
        }
      } else {
        updates.push('credit_manager_id = NULL');
        updates.push('credit_assigned_to = NULL');
      }
    }

    if (isReject) {
      updates.push('credit_status = "REJECTED"');
      updates.push('rejection_reason = ?');
      params.push(rejectionReason || remarks || notes || 'Credit Underwriting decline / High default risk');
      let cmName = adminName;
      if (creditManagerId && creditManagerId !== 'unassigned') {
        const [cmRows] = await pool.query('SELECT name FROM panel_users WHERE id = ?', [Number(creditManagerId)]).catch(() => [[]]);
        if (cmRows && cmRows[0]?.name) cmName = cmRows[0].name;
      }
      updates.push('rejected_by = ?');
      params.push(cmName);
      updates.push('rejected_at = NOW()');
    } else {
      // Whenever assigning an underwriter or updating a non-reject case, always clear previous rejections!
      updates.push('rejection_reason = NULL', 'rejected_by = NULL', 'rejected_at = NULL');
      if (caseStatus && (caseStatus === 'SENT_TO_ACCOUNTS' || caseStatus === 'DISBURSED' || caseStatus === 'SANCTION_APPROVED')) {
        updates.push('credit_status = "APPROVED"');
        if (caseStatus === 'SENT_TO_ACCOUNTS' || targetStage === 'ACCOUNTANT') {
          const [accOfficers] = await pool.query(
            `SELECT pu.id, pu.name, COALESCE(q.active_count, 0) as active_count
             FROM panel_users pu
             LEFT JOIN (
               SELECT assigned_to, COUNT(*) as active_count FROM leads
               WHERE current_stage = 'ACCOUNTANT' AND status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED')
               GROUP BY assigned_to
             ) q ON q.assigned_to = pu.id
             WHERE (pu.role = 'ACCOUNTANT' OR pu.role = 'OPERATIONS' OR pu.role = 'DISBURSAL' OR pu.email LIKE '%account%') AND pu.status = 'ACTIVE'
             ORDER BY active_count ASC, pu.id ASC LIMIT 1`
          ).catch(() => [[]]);
          if (accOfficers && accOfficers[0]?.id) {
            await preserveTelecallerBeforeOverwrite(pool, actualId);
            updates.push('assigned_to = ?', 'reviewed_by = ?');
            params.push(accOfficers[0].id, accOfficers[0].name);
          }
        }
      } else if (!isReject) {
        updates.push('credit_status = COALESCE(credit_status, "IN_ASSESSMENT")');
      }
    }

    updates.push('updated_at = NOW()');
    params.push(actualId);
    await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

    if (isReject) {
      await cancelUndisbursedLoanArtifacts(actualId);
    }

    const logNote = remarks || notes || (isReject ? rejectionReason : null) || (!isReject && creditManagerId !== undefined ? (creditManagerId && creditManagerId !== 'unassigned' ? `Assigned to underwriter (ID ${creditManagerId}) by Admin` : 'Unassigned by Admin') : null) || caseStatus || 'Credit assessment decision';
    const logAction = isReject ? 'LEAD_REJECTED' : (creditManagerId !== undefined ? 'CREDIT_REASSIGNED' : 'CREDIT_DECISION');

    try {
      const cmUser = adminName || 'Credit Manager';
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "CREDIT", ?, ?, ?, NOW())',
        [actualId, creditManagerId && creditManagerId !== 'unassigned' ? Number(creditManagerId) : null, cmUser, logAction, logNote]
      );
      await pool.query(
        'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
        [actualId, creditManagerId && creditManagerId !== 'unassigned' ? Number(creditManagerId) : null, cmUser, logAction, logNote]
      ).catch(() => { });
    } catch { }

    // If Credit Manager marked sanction as sent, immediately dispatch sanction notification email with APK download link
    const isSanctionSent = (caseStatus && caseStatus.toUpperCase() === 'SANCTION_SENT') ||
      (stage && stage.toUpperCase() === 'SANCTION_SENT');
    if (isSanctionSent) {
      triggerSanctionSentNotification(actualId);
    }

    return { success: true, id: actualId };
  },

  async getCreditDistributionPolicy() {
    return {
      policy: 'WEIGHTED_CAPACITY',
      description: 'Allocates high-ticket and standard credit underwriting cases based on manager capacity and active backlog.',
      maxDailyCasesPerManager: 25,
      active: true
    };
  },

  async executeLeadOmniAction(leadId, actionData = {}) {
    const cleanId = String(leadId || '').replace(/\D/g, '');
    const rawId = String(leadId || '').trim();
    const lNum = actionData.leadNumber ? String(actionData.leadNumber).trim() : null;

    // 1. Reliably resolve target lead from database
    let targetLead = null;
    const queryCandidates = [];
    const paramsCandidates = [];

    if (lNum) {
      queryCandidates.push('lead_number = ?');
      paramsCandidates.push(lNum);
    }
    if (rawId && rawId.startsWith('LEAD-')) {
      queryCandidates.push('lead_number = ?');
      paramsCandidates.push(rawId);
    }
    if (cleanId) {
      queryCandidates.push('id = ?');
      paramsCandidates.push(Number(cleanId));
      queryCandidates.push('lead_number = ?');
      paramsCandidates.push(`LEAD-${cleanId}`);
      queryCandidates.push('user_id = ?');
      paramsCandidates.push(Number(cleanId));
    }

    if (queryCandidates.length > 0) {
      const [foundRows] = await pool.query(
        `SELECT id, user_id, lead_number, current_stage, status, credit_status, assigned_to, credit_manager_id, credit_assigned_to 
         FROM leads 
         WHERE ${queryCandidates.join(' OR ')} 
         ORDER BY (id = ${Number(cleanId) || 0}) DESC, id DESC 
         LIMIT 1`,
        paramsCandidates
      );
      if (foundRows && foundRows.length > 0) {
        targetLead = foundRows[0];
      }
    }

    const actualId = targetLead ? targetLead.id : (cleanId ? Number(cleanId) : null);
    const resolvedLeadNumber = targetLead?.lead_number || lNum || (actualId ? `LEAD-${actualId}` : 'LEAD-UNKNOWN');

    const {
      actionType,
      action,
      targetPanel,
      targetStage,
      status,
      assignedStaffId,
      rejectionReasons,
      fraudStatus,
      isPermanentBan,
      canReapplyAfter,
      remarks,
      adminName = 'Super Admin'
    } = actionData;

    // Resolve assigned staff member name if provided
    let staffName = adminName;
    let staffRole = 'Operations';
    if (assignedStaffId) {
      const [sRows] = await pool.query('SELECT name, role FROM panel_users WHERE id = ?', [assignedStaffId]).catch(() => [[]]);
      if (sRows && sRows[0]?.name) {
        staffName = sRows[0].name;
        staffRole = sRows[0].role;
      }
    }

    if (actionType === 'REJECT_LEAD' || (action && action.toUpperCase().includes('REJECT'))) {
      const panelKey = (targetPanel || 'telecaller').toLowerCase();
      let panelNameUpper = panelKey.toUpperCase();
      if (panelKey === 'telecaller') panelNameUpper = 'TELECALLER';
      else if (panelKey === 'fcu') panelNameUpper = 'FCU';
      else if (panelKey === 'credit') panelNameUpper = 'CREDIT';
      else if (panelKey === 'admin') panelNameUpper = 'ADMIN';

      const finalReasons = rejectionReasons && Array.isArray(rejectionReasons) && rejectionReasons.length > 0
        ? JSON.stringify(rejectionReasons)
        : (remarks || 'Rejected by Panel Officer');

      const isFraud = fraudStatus === 'REPORT_FRAUD' || isPermanentBan;
      const leadStatus = isFraud ? 'Fraud Blacklisted' : 'REJECTED';

      await pool.query(`
        UPDATE leads 
        SET current_stage = ?,
            status = ?,
            credit_status = 'REJECTED',
            notes = ?,
            rejected_by = ?,
            rejection_reason = ?,
            rejected_at = NOW(),
            updated_at = NOW()
        WHERE id = ?
      `, [panelNameUpper, leadStatus, remarks || 'Lead rejected', staffName, finalReasons, actualId]);

      await cancelUndisbursedLoanArtifacts(actualId);

      try {
        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, ?, ?, "LEAD_REJECTED", ?, NOW())',
          [actualId, assignedStaffId || null, panelNameUpper, staffName, remarks || (Array.isArray(rejectionReasons) ? rejectionReasons.join(' | ') : finalReasons)]
        );
        if (panelNameUpper === 'CREDIT') {
          await pool.query(
            'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "LEAD_REJECTED", ?, NOW())',
            [actualId, assignedStaffId || null, staffName, remarks || (Array.isArray(rejectionReasons) ? rejectionReasons.join(' | ') : finalReasons)]
          ).catch(() => { });
        }
      } catch { }

      return { success: true, leadId: actualId, actionType: 'REJECT_LEAD', message: `Lead #${resolvedLeadNumber} marked as REJECTED by ${staffName} (${panelNameUpper})` };
    }

    if (actionType === 'RESTORE_AND_ROUTE' || actionType === 'MOVE_PANEL' || actionType === 'RESTORE') {
      const targetP = (targetPanel || 'telecaller').toUpperCase();
      const targetS = targetStage || (targetP === 'CREDIT' ? 'SENT_TO_CREDIT' : targetP === 'FCU' ? 'SENT TO FCU' : targetP === 'ACCOUNTANT' ? 'SENT_TO_ACCOUNTS' : 'IN_PROGRESS');

      const updates = [
        'current_stage = ?',
        'status = ?',
        'rejected_by = NULL',
        'rejection_reason = NULL',
        'rejected_at = NULL',
        'updated_at = NOW()'
      ];
      const params = [targetP, targetS];

      if (targetP === 'CREDIT') {
        updates.push('credit_status = "IN_ASSESSMENT"');
        if (assignedStaffId) {
          const [cmSt] = await pool.query('SELECT branch_id, branch_manager_id FROM panel_users WHERE id = ? LIMIT 1', [assignedStaffId]).catch(() => [[]]);
          updates.push('credit_manager_id = ?', 'credit_assigned_to = ?', 'credit_assigned_at = NOW()', 'reviewed_by = ?');
          params.push(assignedStaffId, assignedStaffId, staffName);
          if (cmSt?.[0]?.branch_id) {
            updates.push('branch_id = ?', 'branch_manager_id = COALESCE(?, branch_manager_id)');
            params.push(cmSt[0].branch_id, cmSt[0].branch_manager_id || null);
          }
        } else {
          // Auto-assign strictly to an active Credit Manager in the lead's SAME branch!
          const branchFilterSql = targetLead?.branch_id ? 'AND pu.branch_id = ?' : '';
          const branchFilterParams = targetLead?.branch_id ? [Number(targetLead.branch_id)] : [];
          const [cms] = await pool.query(
            `SELECT pu.id, pu.name, COALESCE(q.active_count, 0) as active_count 
             FROM panel_users pu
             LEFT JOIN (
               SELECT credit_manager_id, COUNT(*) as active_count FROM leads 
               WHERE credit_manager_id IS NOT NULL AND status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED') 
               GROUP BY credit_manager_id
             ) q ON q.credit_manager_id = pu.id
             WHERE pu.role IN ('CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER')
               AND (pu.status = 'ACTIVE' OR pu.status = '1')
               ${branchFilterSql}
             ORDER BY active_count ASC, pu.id ASC LIMIT 1`,
            branchFilterParams
          ).catch(() => [[]]);
          if (cms && cms[0]?.id) {
            updates.push('credit_manager_id = ?', 'credit_assigned_to = ?', 'credit_assigned_at = NOW()', 'reviewed_by = ?');
            params.push(cms[0].id, cms[0].id, cms[0].name);
            staffName = cms[0].name;
          }
        }
      } else if (targetP === 'FCU') {
        updates.push('credit_status = NULL');
        if (assignedStaffId) {
          updates.push('reviewed_by = ?');
          params.push(staffName);
        }
      } else if (targetP === 'SANCTION') {
        updates.push('current_stage = "SANCTION"');
        if (assignedStaffId) {
          updates.push('sanction_manager_id = ?', 'sanction_assigned_to = ?', 'sanction_assigned_at = NOW()');
          params.push(assignedStaffId, assignedStaffId);
        }
      } else if (targetP === 'ACCOUNTANT') {
        await preserveTelecallerBeforeOverwrite(pool, actualId);
        updates.push('credit_status = "APPROVED"');
        if (assignedStaffId) {
          updates.push('assigned_to = ?', 'reviewed_by = ?');
          params.push(assignedStaffId, staffName);
        } else {
          const [accs] = await pool.query(
            `SELECT pu.id, pu.name, COALESCE(q.active_count, 0) as active_count
             FROM panel_users pu
             LEFT JOIN (
               SELECT assigned_to, COUNT(*) as active_count FROM leads
               WHERE current_stage = 'ACCOUNTANT' AND status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED')
               GROUP BY assigned_to
             ) q ON q.assigned_to = pu.id
             WHERE (pu.role = 'ACCOUNTANT' OR pu.role = 'OPERATIONS' OR pu.role = 'DISBURSAL') AND pu.status = 'ACTIVE'
             ORDER BY active_count ASC, pu.id ASC LIMIT 1`
          ).catch(() => [[]]);
          if (accs && accs[0]?.id) {
            updates.push('assigned_to = ?', 'reviewed_by = ?');
            params.push(accs[0].id, accs[0].name);
            staffName = accs[0].name;
          }
        }
      } else {
        // TELECALLER, TEAM_LEADER or other
        updates.push('credit_status = NULL');
        if (assignedStaffId) {
          const [stRows] = await pool.query(
            'SELECT id, name, role, branch_id, branch_manager_id, team_leader_id FROM panel_users WHERE id = ? LIMIT 1',
            [assignedStaffId]
          ).catch(() => [[]]);
          const staffObj = stRows?.[0];
          const sRoleUpper = String(staffObj?.role || '').toUpperCase();
          if (staffObj?.branch_id) {
            let bmId = staffObj.branch_manager_id || null;
            if (!bmId) {
              const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ? LIMIT 1', [staffObj.branch_id]).catch(() => [[]]);
              bmId = bRows?.[0]?.manager_id || null;
            }
            updates.push('branch_id = ?', 'branch_manager_id = ?');
            params.push(staffObj.branch_id, bmId);
          }
          if (sRoleUpper === 'TEAM_LEADER' || sRoleUpper === 'TL') {
            updates.push('team_leader_id = ?');
            params.push(String(assignedStaffId));
          } else {
            updates.push('assigned_to = ?', 'reviewed_by = ?');
            params.push(assignedStaffId, staffName);
            if (staffObj?.team_leader_id) {
              updates.push('team_leader_id = ?');
              params.push(String(staffObj.team_leader_id));
            }
          }
        }
      }

      if (remarks) {
        updates.push('notes = ?');
        params.push(remarks);
      }

      params.push(actualId);
      await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

      try {
        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, ?, ?, "RESTORE_AND_ROUTE", ?, NOW())',
          [actualId, assignedStaffId || null, targetP, staffName, remarks || `Lead restored and routed to ${targetP} (${targetS})`]
        );
        if (targetP === 'CREDIT') {
          await pool.query(
            'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "ROUTED_TO_CREDIT", ?, NOW())',
            [actualId, assignedStaffId || null, staffName, remarks || `Lead routed to Credit Underwriting (${targetS})`]
          ).catch(() => { });
        }
      } catch { }

      return { success: true, leadId: actualId, actionType: 'RESTORE_AND_ROUTE', message: `Lead #${resolvedLeadNumber} routed to ${targetP} (${targetS})` };
    }

    if (actionType === 'REASSIGN_OFFICER') {
      const targetP = (targetPanel || 'telecaller').toUpperCase();
      const updates = [
        'rejected_by = NULL',
        'rejection_reason = NULL',
        'rejected_at = NULL',
        'updated_at = NOW()'
      ];
      const params = [];

      // Check if assigned staff has a branch_id to keep branch hierarchy synchronized
      let staffBranchId = null;
      let staffBranchManagerId = null;
      let staffObj = null;
      if (assignedStaffId) {
        const [stRows] = await pool.query(
          'SELECT id, name, role, branch_id, branch_manager_id, team_leader_id FROM panel_users WHERE id = ?',
          [assignedStaffId]
        ).catch(() => [[]]);
        if (stRows && stRows[0]) {
          staffObj = stRows[0];
          staffBranchId = stRows[0].branch_id || null;
          staffBranchManagerId = stRows[0].branch_manager_id || null;
          if (staffBranchId && !staffBranchManagerId) {
            const [bRows] = await pool.query('SELECT manager_id FROM branches WHERE id = ? LIMIT 1', [staffBranchId]).catch(() => [[]]);
            staffBranchManagerId = bRows?.[0]?.manager_id || null;
          }
        }
      }

      if (targetP === 'TEAM_LEADER' || targetP === 'TL' || targetP.includes('LEADER')) {
        // Team Leader Lead Custody — verify actual staff role so a Telecaller is never stored as team_leader_id
        if (assignedStaffId) {
          const sRoleUpper = String(staffObj?.role || '').toUpperCase();
          if (['TELECALLER', 'RM', 'CALLING'].includes(sRoleUpper)) {
            updates.push('assigned_to = ?', 'reviewed_by = ?', 'current_stage = "TELECALLER"');
            params.push(assignedStaffId, staffName);
            if (staffObj?.team_leader_id) {
              updates.push('team_leader_id = ?');
              params.push(String(staffObj.team_leader_id));
            }
          } else {
            updates.push('team_leader_id = ?');
            params.push(String(assignedStaffId));
            // If lead's current assigned_to RM belongs to another branch, clear assigned_to so branch RM picks it up
            if (staffBranchId && targetLead?.assigned_to) {
              const [rmRows] = await pool.query('SELECT branch_id FROM panel_users WHERE id = ? LIMIT 1', [targetLead.assigned_to]).catch(() => [[]]);
              if (rmRows?.[0]?.branch_id && Number(rmRows[0].branch_id) !== Number(staffBranchId)) {
                updates.push('assigned_to = NULL');
              }
            }
            // If lead was unassigned or in telecaller stage, keep it in telecaller stage awaiting telecaller allocation
            if (!targetLead?.current_stage || targetLead?.current_stage === 'NEW_LEAD' || targetLead?.current_stage === 'TELECALLER') {
              updates.push('current_stage = "TELECALLER"');
            }
          }
          // Sync branch if TL/RM belongs to an operational branch
          if (staffBranchId) {
            updates.push('branch_id = ?', 'branch_manager_id = ?');
            params.push(staffBranchId, staffBranchManagerId);
          }
        }
      } else if (targetP === 'CREDIT') {
        updates.push('current_stage = "CREDIT"', 'credit_status = "IN_ASSESSMENT"');
        // If lead was in telecaller or rejected, reset to valid credit status
        if (!targetLead || targetLead.status === 'REJECTED' || !String(targetLead.status).includes('CREDIT')) {
          updates.push('status = "SENT_TO_CREDIT"');
        }
        if (assignedStaffId) {
          updates.push('credit_manager_id = ?', 'credit_assigned_to = ?', 'credit_assigned_at = NOW()', 'reviewed_by = ?');
          params.push(assignedStaffId, assignedStaffId, staffName);
        }
      } else if (targetP === 'FCU') {
        updates.push('current_stage = "FCU"');
        if (!targetLead || targetLead.status === 'REJECTED' || !String(targetLead.status).includes('FCU')) {
          updates.push('status = "SENT TO FCU"');
        }
        if (assignedStaffId) {
          updates.push('fi_assigned_to = ?', 'reviewed_by = ?');
          params.push(assignedStaffId, staffName);
        }
      } else if (targetP === 'SANCTION') {
        updates.push('current_stage = "SANCTION"');
        const sanctionStatuses = [
          'SENT_TO_SANCTION', 'SANCTION_HOLD', 'SANCTION_PENDING',
          'CAM_PENDING', 'CAM_SAVED', 'CAM_APPROVED',
          'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_APPROVED',
          'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED'
        ];
        if (!targetLead || targetLead.status === 'REJECTED' || !sanctionStatuses.includes(String(targetLead?.status || '').toUpperCase())) {
          updates.push('status = "SENT_TO_SANCTION"');
        }
        if (assignedStaffId) {
          updates.push('sanction_manager_id = ?', 'sanction_assigned_to = ?', 'sanction_assigned_at = NOW()');
          params.push(assignedStaffId, assignedStaffId);
        }
      } else if (targetP === 'COLLECTION' || targetP === 'RECOVERY') {
        if (assignedStaffId) {
          updates.push('collection_agent = ?');
          params.push(assignedStaffId);
        }
      } else if (targetP === 'ACCOUNTANT' || targetP === 'DISBURSAL') {
        await preserveTelecallerBeforeOverwrite(pool, actualId);
        updates.push('current_stage = "ACCOUNTANT"', 'credit_status = "APPROVED"');
        const accountsStatuses = [
          'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'BANK_VERIFIED',
          'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACTIVE',
          'READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING',
          'DISBURSEMENT_INITIATED', 'DISBURSED', 'FUNDS_TRANSFERRED'
        ];
        if (!targetLead || targetLead.status === 'REJECTED' || !accountsStatuses.includes(String(targetLead?.status || '').toUpperCase())) {
          updates.push('status = "SENT_TO_ACCOUNTS"');
        }
        if (assignedStaffId) {
          updates.push('assigned_to = ?', 'reviewed_by = ?');
          params.push(assignedStaffId, staffName);
        }
      } else {
        // TELECALLER / RM
        updates.push('current_stage = "TELECALLER"');
        if (assignedStaffId) {
          updates.push('assigned_to = ?', 'reviewed_by = ?');
          params.push(assignedStaffId, staffName);

          if (staffBranchId) {
            updates.push('branch_id = ?', 'branch_manager_id = ?');
            params.push(staffBranchId, staffBranchManagerId);
          }

          // Always sync team_leader_id with the telecaller's TL (or branch TL) so cross-branch TL never persists
          let resolvedTLId = staffObj?.team_leader_id || null;
          if (!resolvedTLId && staffBranchId) {
            const [bTLRows] = await pool.query(
              'SELECT id FROM panel_users WHERE branch_id = ? AND role IN ("TEAM_LEADER", "TL") AND (status = "ACTIVE" OR status = "1") ORDER BY id ASC LIMIT 1',
              [staffBranchId]
            ).catch(() => [[]]);
            resolvedTLId = bTLRows?.[0]?.id || null;
          }
          if (resolvedTLId) {
            updates.push('team_leader_id = ?');
            params.push(String(resolvedTLId));
          }
        }
      }

      if (remarks) {
        updates.push('notes = ?');
        params.push(remarks);
      }

      params.push(actualId);
      await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`, params);

      try {
        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, ?, ?, "REASSIGN_OFFICER", ?, NOW())',
          [actualId, assignedStaffId || null, targetP, staffName, remarks || `Lead reassigned to ${staffName} (${targetP})`]
        );
        await pool.query(
          'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [actualId, targetP, assignedStaffId || null, staffName, staffName, remarks || `Reassigned to ${staffName} (${targetP})`, remarks || `Lead reassigned to ${staffName} (${targetP})`]
        ).catch(() => {});
        if (targetP === 'CREDIT') {
          await pool.query(
            'INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "CREDIT_REASSIGNED", ?, NOW())',
            [actualId, assignedStaffId || null, staffName, remarks || `Lead reassigned to ${staffName} (Credit Underwriter)`]
          ).catch(() => { });
        }
      } catch { }

      return { success: true, leadId: actualId, actionType: 'REASSIGN_OFFICER', message: `Lead #${resolvedLeadNumber} successfully reassigned to ${staffName} (${targetP})` };
    }

    // Generic stage update fallback
    let computedStage = targetStage || null;
    if (!computedStage && status) {
      const sUpper = status.toUpperCase();
      if (sUpper.includes('FCU')) computedStage = 'FCU';
      else if (sUpper.includes('CREDIT')) computedStage = 'CREDIT';
      else if (sUpper.includes('FIELD')) computedStage = 'FIELD';
      else if (sUpper.includes('REJECT')) computedStage = 'REJECTED';
      else if (sUpper.includes('DISBURS') || sUpper.includes('SANCTION')) computedStage = 'ACCOUNTANT';
    }

    await pool.query(
      'UPDATE leads SET current_stage = COALESCE(?, current_stage), status = COALESCE(?, status), notes = COALESCE(?, notes), reviewed_by = COALESCE(?, reviewed_by), updated_at = NOW() WHERE id = ?',
      [computedStage, status || null, remarks || null, staffName || null, actualId]
    );

    if (
      (status && (status.toUpperCase().includes('REJECT') || status.toUpperCase().includes('FRAUD'))) ||
      (targetStage && targetStage.toUpperCase().includes('REJECT'))
    ) {
      await cancelUndisbursedLoanArtifacts(actualId);
    }

    // If omni action set status or stage to SANCTION_SENT, dispatch email with APK download link
    const isOmniSanctionSent = (status && status.toUpperCase() === 'SANCTION_SENT') ||
      (targetStage && targetStage.toUpperCase() === 'SANCTION_SENT') ||
      actionType === 'SEND_SANCTION';
    if (isOmniSanctionSent) {
      triggerSanctionSentNotification(actualId);
    }

    return { success: true, leadId: actualId, action: action || 'STAGE_UPDATE' };
  },

  /**
   * Bulk Import Staff Members from Excel / CSV Dataset
   * Efficiently inserts or updates 300+ staff members with branch & TL auto-resolution
   */
  async bulkImportStaff(staffRows, adminName = 'Master Admin') {
    if (!Array.isArray(staffRows) || staffRows.length === 0) {
      throw new Error('No staff records provided for bulk import.');
    }

    // Helper: Flexible key extraction across varied Excel headers
    const findVal = (obj, patterns, excludeKeywords = []) => {
      if (!obj || typeof obj !== 'object') return '';
      // Exact or prefix match first
      for (const pat of patterns) {
        for (const key of Object.keys(obj)) {
          const cleanKey = key.trim().toLowerCase();
          if (excludeKeywords.some(ex => cleanKey.includes(ex))) continue;
          if (cleanKey === pat.toLowerCase()) return obj[key];
        }
      }
      // Substring match second
      for (const pat of patterns) {
        for (const key of Object.keys(obj)) {
          const cleanKey = key.trim().toLowerCase();
          if (excludeKeywords.some(ex => cleanKey.includes(ex))) continue;
          if (cleanKey.includes(pat.toLowerCase())) return obj[key];
        }
      }
      return '';
    };

    // Helper: Standardized Role Normalizer
    const normalizeRole = (raw) => {
      if (!raw) return 'TELECALLER';
      const clean = String(raw).trim().toLowerCase();
      if (clean.includes('underwrit') || clean.includes('credit')) {
        if (clean.includes('leader') || clean.includes('tl')) return 'CREDIT_TEAM_LEADER';
        return 'CREDIT';
      }
      if (clean === 'manager' || clean.includes('branch manager') || clean === 'bm') return 'BRANCH_MANAGER';
      if (clean.includes('collection manager') || clean.includes('collection_manager') || clean.includes('collection management')) return 'COLLECTION_MANAGEMENT';
      if (clean.includes('collection') || clean.includes('recovery')) {
        if (clean.includes('leader') || clean.includes('tl')) return 'COLLECTION_TEAM_LEADER';
        return 'COLLECTION_TEAM';
      }
      if (clean.includes('team leader') || clean === 'tl' || clean.includes('lead')) return 'TEAM_LEADER';
      if (clean.includes('telecall') || clean.includes('onboard') || clean.includes('caller') || clean.includes('calling')) return 'TELECALLER';
      if (clean.includes('sanction')) {
        if (clean.includes('leader') || clean.includes('tl')) return 'SANCTION_TEAM_LEADER';
        return 'SANCTION';
      }
      if (clean.includes('account') || clean.includes('operat') || clean.includes('disburs')) return 'OPERATIONS';
      if (clean.includes('mis')) return 'MIS';
      if (clean.includes('field')) return 'FIELD_OFFICER';
      if (clean.includes('fcu')) return 'CREDIT';
      if (clean.includes('admin')) return 'ADMIN';
      return clean.toUpperCase();
    };

    // 1. Preload branches for intelligent lookup (by ID, Name, Code)
    const [branchRows] = await pool.query('SELECT id, name, code, manager_id FROM branches');
    const branchById = new Map();
    const branchByName = new Map();
    const branchByCode = new Map();
    const normName = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    for (const b of branchRows || []) {
      branchById.set(Number(b.id), b);
      if (b.name) branchByName.set(normName(b.name), b);
      if (b.code) branchByCode.set(normName(b.code), b);
    }
    const defaultBranch = branchRows && branchRows.length > 0 ? branchRows[0] : null;

    // 2. Preload Team Leaders for auto-hierarchy resolution
    const [tlRows] = await pool.query(
      `SELECT id, name, email, member_code, branch_id, branch_manager_id, role 
       FROM panel_users 
       WHERE (role IN ('TEAM_LEADER', 'TL', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER') OR role LIKE '%LEADER%' OR role LIKE '%_TL') AND status = 'ACTIVE'`
    );
    const tlById = new Map();
    const tlByName = new Map();
    const tlByEmail = new Map();
    const tlByCode = new Map();
    const tlsByBranch = new Map();
    for (const tl of tlRows || []) {
      tlById.set(Number(tl.id), tl);
      if (tl.name) tlByName.set(tl.name.trim().toLowerCase(), tl);
      if (tl.email) tlByEmail.set(tl.email.trim().toLowerCase(), tl);
      if (tl.member_code) tlByCode.set(tl.member_code.trim().toLowerCase(), tl);
      const bId = Number(tl.branch_id);
      if (!tlsByBranch.has(bId)) tlsByBranch.set(bId, []);
      tlsByBranch.get(bId).push(tl);
    }

    // 3. Preload existing panel_users for insert vs update resolution
    const [existingUsers] = await pool.query('SELECT id, email, member_code, role, branch_id FROM panel_users');
    const existingByEmail = new Map();
    for (const u of existingUsers || []) {
      if (u.email) existingByEmail.set(u.email.trim().toLowerCase(), u);
    }

    const results = {
      total: staffRows.length,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: [],
      importedRecords: []
    };

    // Pre-hash default password for high performance over 300+ items
    const defaultHash = await bcrypt.hash('FriendlySalary@2026', 10);

    // Pre-sort rows to establish hierarchy:
    // Pass 1: BRANCH_MANAGER (creates branch manager & updates branches.manager_id)
    // Pass 2: Any TEAM_LEADER (creates RM TLs, Collection TLs, Credit TLs & registers in tlByName / tlsByBranch)
    // Pass 3: All other staff (Credit, Telecaller, Collection, etc. - links seamlessly to BM & TL)
    const isAnyTLRole = (r) => ['TEAM_LEADER', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER'].includes(r) || String(r).includes('LEADER') || String(r).endsWith('_TL');
    const normalizedRows = staffRows.map((row, index) => {
      const rawRole = findVal(row, ['role', 'department', 'designation', 'position', 'profile', 'post']);
      const role = normalizeRole(rawRole);
      let priority = 3;
      if (role === 'BRANCH_MANAGER') priority = 1;
      else if (isAnyTLRole(role)) priority = 2;
      return { row, index, role, priority };
    });

    normalizedRows.sort((a, b) => a.priority - b.priority || a.index - b.index);

    for (const item of normalizedRows) {
      const { row, index, role } = item;
      const rowNum = index + 1;

      const name = String(findVal(row, ['full name', 'name', 'employee name', 'staff name'])).trim();
      let email = String(findVal(row, ['official email', 'email', 'email address', 'official_email', 'mail'])).trim().toLowerCase();
      if (email.includes('@')) {
        const [l, ...d] = email.split('@');
        email = `${l.trim().replace(/[^a-z0-9._-]/g, '.').replace(/\.+/g, '.').replace(/^\.|\.$/g, '')}@${d.join('@').trim().replace(/\s+/g, '')}`;
      } else if (name) {
        email = `${name.toLowerCase().replace(/[^a-z0-9._-]/g, '.').replace(/\.+/g, '.').replace(/^\.|\.$/g, '')}@friendlysalary.com`;
      }

      const rawPhone = String(findVal(row, ['phone number', 'phone', 'mobile', 'contact'])).trim();
      const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10) || rawPhone;
      const memberCode = String(findVal(row, ['employee code', 'emp code', 'staff id', 'employee id', 'member_code', 'code'])).trim() || null;
      const branchRef = String(findVal(row, ['branch', 'branch name', 'branch code', 'branch_id'])).trim();
      const tlRef = String(findVal(row, ['reproting manager', 'reporting manager', 'reporting to', 'reporting', 'reproting', 'team leader', 'team_leader', 'tl', 'tl name'], ['role', 'designation', 'department'])).trim();
      const rawPassword = String(findVal(row, ['password', 'pass'])).trim();
      const rawStatus = String(findVal(row, ['status']) || 'ACTIVE').trim().toUpperCase();
      const status = ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(rawStatus) ? rawStatus : 'ACTIVE';

      // Basic Validation
      if (!name) {
        results.skipped++;
        results.errors.push(`Row #${rowNum}: Missing employee name.`);
        continue;
      }
      if (!email || !email.includes('@') || !email.includes('.')) {
        results.skipped++;
        results.errors.push(`Row #${rowNum} (${name}): Missing or invalid email address '${email}'.`);
        continue;
      }

      // Branch Resolution (prefer exact match, then longest specific name match so sub-branches never fall back to parent city name)
      let matchedBranch = null;
      if (branchRef) {
        const cleanRef = normName(branchRef);
        if (branchById.has(Number(branchRef))) {
          matchedBranch = branchById.get(Number(branchRef));
        } else if (branchByCode.has(cleanRef)) {
          matchedBranch = branchByCode.get(cleanRef);
        } else if (branchByName.has(cleanRef)) {
          matchedBranch = branchByName.get(cleanRef);
        } else {
          const candidates = [];
          for (const [bName, bObj] of branchByName.entries()) {
            if (bName.includes(cleanRef) || cleanRef.includes(bName)) {
              candidates.push({ bName, bObj });
            }
          }
          if (candidates.length > 0) {
            candidates.sort((a, b) => b.bName.length - a.bName.length);
            matchedBranch = candidates[0].bObj;
          }
        }
      }
      if (!matchedBranch) {
        matchedBranch = defaultBranch;
      }
      const branchId = matchedBranch ? matchedBranch.id : 1;
      let branchManagerId = matchedBranch ? (matchedBranch.manager_id || null) : null;

      // Team Leader Resolution
      let teamLeaderId = null;
      if (role !== 'BRANCH_MANAGER' && role !== 'ADMIN' && !isAnyTLRole(role)) {
        if (tlRef) {
          const cleanTlRef = tlRef.toLowerCase();
          if (tlById.has(Number(tlRef))) {
            teamLeaderId = tlById.get(Number(tlRef)).id;
          } else if (tlByEmail.has(cleanTlRef)) {
            teamLeaderId = tlByEmail.get(cleanTlRef).id;
          } else if (tlByCode.has(cleanTlRef)) {
            teamLeaderId = tlByCode.get(cleanTlRef).id;
          } else if (tlByName.has(cleanTlRef)) {
            teamLeaderId = tlByName.get(cleanTlRef).id;
          } else {
            for (const [tlName, tlObj] of tlByName.entries()) {
              if (tlName.includes(cleanTlRef) || cleanTlRef.includes(tlName)) {
                teamLeaderId = tlObj.id;
                break;
              }
            }
          }
        }
        // Auto-link to first active TL of the branch if not explicitly mapped
        if (!teamLeaderId && branchId && tlsByBranch.has(Number(branchId))) {
          const branchTls = tlsByBranch.get(Number(branchId));
          if (branchTls && branchTls.length > 0) {
            teamLeaderId = branchTls[0].id;
          }
        }
      }

      // Password hashing
      const passHash = rawPassword ? await bcrypt.hash(rawPassword, 10) : defaultHash;

      try {
        const existing = existingByEmail.get(email);
        let staffId = null;

        if (existing) {
          // Update existing staff record
          await pool.query(
            `UPDATE panel_users 
             SET name = ?, phone = ?, role = ?, branch_id = ?, branch_manager_id = ?, 
                 team_leader_id = COALESCE(?, team_leader_id), 
                 member_code = COALESCE(?, member_code), 
                 status = ?, updated_at = NOW() 
             WHERE id = ?`,
            [name, cleanPhone, role, branchId, branchManagerId, teamLeaderId, memberCode, status, existing.id]
          );
          staffId = existing.id;
          results.updated++;
          results.importedRecords.push({ id: existing.id, name, email, role, action: 'UPDATED' });
        } else {
          // Insert fresh staff record
          const [ins] = await pool.query(
            `INSERT INTO panel_users (
              name, email, phone, role, password_hash, status, 
              branch_id, branch_manager_id, team_leader_id, member_code, 
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [name, email, cleanPhone, role, passHash, status, branchId, branchManagerId, teamLeaderId, memberCode]
          );
          staffId = ins.insertId;
          results.created++;
          results.importedRecords.push({ id: ins.insertId, name, email, role, action: 'CREATED' });
          existingByEmail.set(email, { id: ins.insertId, email, role, branch_id: branchId });
        }

        // If role is BRANCH_MANAGER, assign as manager of the branch and update in-memory
        if (role === 'BRANCH_MANAGER' && branchId && staffId) {
          await pool.query('UPDATE branches SET manager_id = ? WHERE id = ?', [staffId, branchId]);
          if (matchedBranch) matchedBranch.manager_id = staffId;
        }

        // If role is any TEAM_LEADER, register dynamically for subsequent rows in the batch
        if (isAnyTLRole(role) && staffId) {
          const newTl = { id: staffId, name, email, member_code: memberCode, branch_id: branchId };
          tlById.set(staffId, newTl);
          tlByName.set(name.toLowerCase(), newTl);
          tlByEmail.set(email, newTl);
          if (memberCode) tlByCode.set(memberCode.toLowerCase(), newTl);
          if (!tlsByBranch.has(Number(branchId))) tlsByBranch.set(Number(branchId), []);
          tlsByBranch.get(Number(branchId)).push(newTl);
        }
      } catch (dbErr) {
        results.skipped++;
        results.errors.push(`Row #${rowNum} (${email}): ${dbErr.message}`);
      }
    }

    console.log(`[Staff Bulk Import] Successfully processed by ${adminName}: ${results.created} created, ${results.updated} updated, ${results.skipped} skipped out of ${results.total} records.`);
    return results;
  },
  triggerSanctionSentNotification
};

export { triggerSanctionSentNotification };
export default staffModel;
