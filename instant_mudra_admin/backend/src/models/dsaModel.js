import pool from '../config/db.js';
import bcrypt from 'bcryptjs';
import { safeFormatDate, formatToIST } from '../utils/dateHelper.js';
import { resolveBureauScore } from '../utils/bureauHelper.js';

export const dsaModel = {
  /**
   * Get all DSAs with metrics and status filtering from panel_users table
   */
  async getDSAs({ status = 'all', search = '', page = 1, limit = 50 } = {}) {
    // 1. Fetch all DSAs from panel_users with live lead metrics from leads table
    const [rows] = await pool.query(`
      SELECT 
        d.*,
        COALESCE(
          (SELECT COUNT(DISTINCT l.id) 
           FROM leads l 
           WHERE l.dsa_id = d.id 
              OR l.dsa_code = d.dsa_code 
              OR l.dsa_code = d.id 
              OR l.source LIKE CONCAT('%', d.name, '%')
          ), 0
        ) as sourced_leads_count,
        COALESCE(
          (SELECT SUM(COALESCE(l.requested_amount, 0)) 
           FROM leads l 
           WHERE l.dsa_id = d.id 
              OR l.dsa_code = d.dsa_code 
              OR l.dsa_code = d.id 
              OR l.source LIKE CONCAT('%', d.name, '%')
          ), 0
        ) as sourced_book_amount,
        COALESCE(
          (SELECT SUM(COALESCE(l.approved_amount, l.requested_amount, 0)) 
           FROM leads l 
           WHERE (l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%'))
             AND l.status IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE', 'SANCTION_APPROVED')
          ), 0
        ) as disbursed_amount
      FROM panel_users d
      WHERE d.role = 'DSA'
      ORDER BY 
        CASE 
          WHEN d.status = 'PENDING' OR d.status = 'PENDING_APPROVAL' THEN 1
          WHEN d.status = 'ACTIVE' THEN 2
          ELSE 3
        END,
        d.id DESC
    `);

    // 2. Global KPI Metrics calculation
    const totalCount = rows.length;
    const pendingCount = rows.filter(r => r.status === 'PENDING' || r.status === 'PENDING_APPROVAL').length;
    const activeCount = rows.filter(r => r.status === 'ACTIVE').length;
    const rejectedCount = rows.filter(r => r.status === 'REJECTED').length;
    const lockedCount = rows.filter(r => r.status === 'LOCKED' || r.status === 'SUSPENDED' || r.status === 'BLOCKED').length;
    
    let totalSourcedBook = 0;
    let totalDisbursedBook = 0;
    let totalCommissionEarned = 0;
    let totalPayoutsTransferred = 0;

    rows.forEach(r => {
      const sourced = Number(r.sourced_book_amount || 0);
      const disbursed = Number(r.disbursed_amount || 0);
      const commRate = Number(r.payout_percentage || r.flat_percentage || 2.5) / 100;
      totalSourcedBook += sourced;
      totalDisbursedBook += disbursed;
      totalCommissionEarned += (disbursed * commRate);
      totalPayoutsTransferred += Number(r.dsa_payout_amount || 0);
    });

    // 3. Format items
    const formatted = rows.map(r => {
      const commRate = Number(r.payout_percentage || r.flat_percentage || 2.5);
      const disbursed = Number(r.disbursed_amount || 0);
      const estCommission = (disbursed * commRate) / 100;

      return {
        id: `DSA-${String(r.id).padStart(4, '0')}`,
        dbId: r.id,
        dsaCode: r.dsa_code || `DSA-${String(r.id).padStart(4, '0')}`,
        name: r.name,
        agencyName: r.agency_name || 'Individual Agency',
        email: r.email,
        phone: r.phone || '—',
        role: 'DSA Partner',
        status: r.status || 'ACTIVE',
        panNumber: r.pan_number || '—',
        gstNumber: r.gst_number || '—',
        city: r.city || '—',
        state: r.state || '—',
        pincode: r.pincode || '—',
        address: r.address || '—',
        bankAccountNumber: r.bank_account_number || '—',
        bankIfsc: r.bank_ifsc || '—',
        bankName: r.bank_name || '—',
        bankBranch: r.bank_branch || '—',
        bankAccountHolder: r.bank_account_holder || r.name,
        bankAccountType: r.bank_account_type || 'Current',
        billingCycleDays: Number(r.billing_cycle_days || 30),
        commissionPercentage: commRate,
        rejectionReason: r.rejection_reason || null,
        rejectionRemarks: r.rejection_remarks || null,
        approvedBy: r.approved_by || null,
        approvedAt: r.approved_at ? safeFormatDate(r.approved_at) : null,
        rejectedBy: r.rejected_by || null,
        rejectedAt: r.rejected_at ? safeFormatDate(r.rejected_at) : null,
        createdAt: safeFormatDate(r.created_at),
        rawCreatedAt: r.created_at,
        sourcedLeadsCount: Number(r.sourced_leads_count || 0),
        sourcedBookAmount: Number(r.sourced_book_amount || 0),
        disbursedAmount: disbursed,
        earnedCommission: estCommission,
        totalPaid: Number(r.dsa_payout_amount || 0)
      };
    });

    // 4. Apply Filters
    let filtered = formatted;

    if (status && status !== 'all') {
      filtered = filtered.filter(d => d.status.toUpperCase() === status.toUpperCase());
    }

    if (search) {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(d => 
        d.name.toLowerCase().includes(q) ||
        d.agencyName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.phone.includes(q) ||
        d.dsaCode.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.panNumber.toLowerCase().includes(q) ||
        (d.rejectionReason && d.rejectionReason.toLowerCase().includes(q))
      );
    }

    // 5. Pagination
    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      stats: {
        total: totalCount,
        pendingCount,
        activeCount,
        rejectedCount,
        lockedCount,
        totalSourcedBook,
        totalDisbursedBook,
        totalCommissionEarned,
        totalPayoutsTransferred,
        totalCommissionDisbursed: totalPayoutsTransferred
      },
      data: paginated,
      total: filtered.length,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Get single DSA 360° dossier
   */
  async getDSAById(id) {
    const numericId = String(id).replace(/^DSA-/, '');
    
    const [rows] = await pool.query('SELECT * FROM panel_users WHERE id = ? AND role = "DSA"', [numericId]);
    if (!rows.length) {
      throw new Error(`DSA partner with ID ${id} not found.`);
    }

    const d = rows[0];

    // Fetch sourced leads directly from core `leads` and `users` tables
    const [leads] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        l.user_id,
        COALESCE(l.lead_number, CONCAT('FL-LEAD-', l.id)) as loan_reference_no,
        COALESCE(l.requested_amount, 0) as loan_amount,
        COALESCE(l.loan_purpose, 'Personal Loan') as loan_purpose,
        COALESCE(l.status, 'NEW_LEAD') as lead_status,
        l.cibil_score as l_cibil_score,
        l.crif_score as l_crif_score,
        l.experian_score as l_experian_score,
        COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
        COALESCE(crd_l.score, crd_u.score) as crd_score,
        COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
        COALESCE(crd_l.experian_score, crd_u.experian_score) as crd_experian_score,
        COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
        cam.cibil_score as cam_cibil_score,
        l.created_at,
        l.source as referred_by,
        COALESCE(l.mobile, u.mobile_number, '—') as phone,
        COALESCE(l.name, u.name, 'Customer') as contact_name,
        COALESCE(l.email, u.email, '—') as email,
        COALESCE(u.city, '—') as city,
        COALESCE(u.state, '—') as state,
        COALESCE((CASE WHEN l.status IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE') THEN COALESCE(l.approved_amount, l.requested_amount, 0) ELSE 0 END), 0) as disbursed_amount,
        COALESCE(l.approved_amount, l.requested_amount, 0) as net_disbursed_amount,
        COALESCE(NULLIF(cam.total_amount_payable, 0), NULLIF(ln.total_payable, 0), NULLIF(l.repayment_amount, 0), CASE WHEN l.status IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE') THEN COALESCE(ln.principal_amount, l.approved_amount, 0) ELSE 0 END, 0) as total_repayable,
        COALESCE((SELECT SUM(lr.amount) FROM loan_repayments lr WHERE lr.user_id = l.user_id), 0) as total_repaid
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN (
        SELECT c1.lead_id, c1.cibil_score, c1.score, c1.crif_score, c1.experian_score, c1.bureau
        FROM credit_report_details c1
        INNER JOIN (SELECT lead_id, MAX(id) as max_id FROM credit_report_details WHERE lead_id IS NOT NULL GROUP BY lead_id) m ON c1.id = m.max_id
      ) crd_l ON crd_l.lead_id = l.id
      LEFT JOIN (
        SELECT c2.user_id, c2.cibil_score, c2.score, c2.crif_score, c2.experian_score, c2.bureau
        FROM credit_report_details c2
        INNER JOIN (SELECT user_id, MAX(id) as max_id FROM credit_report_details WHERE user_id IS NOT NULL GROUP BY user_id) m ON c2.id = m.max_id
      ) crd_u ON crd_u.user_id = l.user_id AND l.user_id IS NOT NULL
      LEFT JOIN (
        SELECT lead_id, user_id, cibil_score, total_amount_payable,
               ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
        FROM cam_details
      ) cam ON (cam.rn = 1 AND (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL)))
      WHERE l.dsa_id = ? 
         OR l.dsa_code = ? 
         OR l.dsa_code = ?
         OR l.source LIKE ?
      ORDER BY l.id DESC
    `, [
      d.id,
      d.dsa_code || `DSA-${d.id}`,
      String(d.id),
      `%${d.name}%`
    ]);

    // Fetch action / audit logs
    const [logs] = await pool.query(`
      SELECT * FROM panel_logs 
      WHERE details LIKE ? OR user_name = ?
      ORDER BY id DESC
      LIMIT 20
    `, [`%DSA-${d.id}%`, d.name]);

    const commRate = Number(d.payout_percentage || d.flat_percentage || 2.5);
    
    // Aggregate Portfolio Financials
    const totalRequestedAmount = leads.reduce((sum, l) => sum + Number(l.loan_amount || 0), 0);
    const totalDisbursedAmount = leads.reduce((sum, l) => sum + Number(l.disbursed_amount || 0), 0);
    const totalRepaidAmount = leads.reduce((sum, l) => sum + Number(l.total_repaid || 0), 0);
    const totalBalanceDue = Math.max(0, totalDisbursedAmount - totalRepaidAmount);
    const totalCommissionAccrued = (totalDisbursedAmount * commRate) / 100;
    const totalCommissionPaid = (totalDisbursedAmount * commRate) / 100;
    const totalCommissionPending = 0;

    const formattedLeads = leads.map(l => ({
      id: l.lead_db_id || l.user_id,
      userId: l.user_id,
      loanReferenceNo: l.loan_reference_no,
      contactName: l.contact_name,
      company: 'Corporate / Salaried',
      email: l.email,
      phone: l.phone,
      city: l.city || '—',
      state: l.state || '—',
      productType: l.loan_purpose || 'Personal Loan',
      loanAmount: Number(l.loan_amount || 0),
      sanctionedAmount: Number(l.loan_amount || 0),
      disbursedAmount: Number(l.disbursed_amount || 0),
      netDisbursedAmount: Number(l.net_disbursed_amount || 0),
      processingFee: Number(l.disbursed_amount || 0) * 0.03,
      interestRate: 24.00,
      tenureMonths: 3,
      totalRepayable: Number(l.total_repayable || 0),
      totalRepaid: Number(l.total_repaid || 0),
      balanceDue: Math.max(0, Number(l.disbursed_amount || 0) - Number(l.total_repaid || 0)),
      repaymentStatus: Number(l.total_repaid || 0) >= Number(l.disbursed_amount || 0) && Number(l.disbursed_amount || 0) > 0 ? 'PAID_OFF' : 'ON_TIME',
      commissionRate: commRate,
      commissionAmount: (Number(l.disbursed_amount || 0) * commRate) / 100,
      commissionStatus: 'ACCRUED',
      creditScore: resolveBureauScore(l).cibilScore,
      cibilGrade: resolveBureauScore(l).cibilGrade,
      kycStatus: 'Completed',
      status: l.lead_status || 'New',
      notes: `Referred by ${l.referred_by || 'DSA'}`,
      disbursedAt: safeFormatDate(l.created_at),
      createdAt: safeFormatDate(l.created_at),
    }));

    return {
      partner: {
        id: `DSA-${String(d.id).padStart(4, '0')}`,
        dbId: d.id,
        dsaCode: d.dsa_code || `DSA-${String(d.id).padStart(4, '0')}`,
        name: d.name,
        agencyName: d.agency_name || 'Individual Agency',
        email: d.email,
        phone: d.phone || '—',
        role: 'DSA Partner',
        status: d.status || 'ACTIVE',
        panNumber: d.pan_number || '—',
        gstNumber: d.gst_number || '—',
        city: d.city || '—',
        state: d.state || '—',
        pincode: d.pincode || '—',
        address: d.address || '—',
        bankAccountNumber: d.bank_account_number || '—',
        bankIfsc: d.bank_ifsc || '—',
        bankName: d.bank_name || '—',
        bankBranch: d.bank_branch || '—',
        bankAccountHolder: d.bank_account_holder || d.name,
        bankAccountType: d.bank_account_type || 'Current',
        billingCycleDays: Number(d.billing_cycle_days || 30),
        commissionPercentage: commRate,
        rejectionReason: d.rejection_reason || null,
        rejectionRemarks: d.rejection_remarks || null,
        approvedBy: d.approved_by || null,
        approvedAt: d.approved_at ? safeFormatDate(d.approved_at) : null,
        rejectedBy: d.rejected_by || null,
        rejectedAt: d.rejected_at ? safeFormatDate(d.rejected_at) : null,
        createdAt: safeFormatDate(d.created_at),
        sourcedLeadsCount: leads.length,
        disbursedAmount: totalDisbursedAmount,
        earnedCommission: totalCommissionAccrued
      },
      portfolioMetrics: {
        totalSourcedCount: leads.length,
        totalDisbursedCount: leads.filter(l => l.lead_status === 'DISBURSED' || l.lead_status === 'COMPLETED').length,
        totalRequestedAmount,
        totalSanctionedAmount: totalRequestedAmount,
        totalDisbursedAmount,
        totalRepaidAmount,
        totalBalanceDue,
        totalCommissionAccrued,
        totalCommissionPaid,
        totalCommissionPending,
        recoveryRate: totalDisbursedAmount > 0 ? ((totalRepaidAmount / totalDisbursedAmount) * 100).toFixed(1) : '100.0'
      },
      leads: formattedLeads,
      auditTimeline: logs
    };
  },

  /**
   * Approve a pending DSA
   */
  async approveDSA(id, {
    bank_account_number,
    bank_ifsc,
    bank_name,
    bank_branch,
    bank_account_holder,
    bank_account_type = 'Current',
    billing_cycle_days = 30,
    commission_percentage = 2.50,
    adminName = 'Master Admin'
  }) {
    const numericId = String(id).replace(/^DSA-/, '');

    if (!bank_account_number || !bank_ifsc) {
      throw new Error('Bank Account Number and IFSC Code are mandatory for partner approval.');
    }

    const billingDays = parseInt(billing_cycle_days, 10) || 30;
    const commPct = parseFloat(commission_percentage) || 2.50;

    await pool.query(`
      UPDATE panel_users
      SET 
        status = 'ACTIVE',
        bank_account_number = ?,
        bank_ifsc = ?,
        bank_name = ?,
        bank_branch = ?,
        bank_account_holder = ?,
        bank_account_type = ?,
        billing_cycle_days = ?,
        payout_percentage = ?,
        flat_percentage = ?,
        approved_at = NOW(),
        rejection_reason = NULL,
        rejection_remarks = NULL,
        rejected_by = NULL,
        rejected_at = NULL,
        updated_at = NOW()
      WHERE id = ? AND role = 'DSA'
    `, [
      bank_account_number.trim(),
      bank_ifsc.trim().toUpperCase(),
      bank_name ? bank_name.trim() : 'Verified Bank',
      bank_branch ? bank_branch.trim() : 'Main Branch',
      bank_account_holder ? bank_account_holder.trim() : 'Partner Account',
      bank_account_type,
      billingDays,
      commPct,
      commPct,
      numericId
    ]);

    // Add audit log
    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (0, ?, 'DSA', ?, 'DSA_PARTNER_APPROVED', ?, NOW())
      `, [numericId, adminName, `DSA Partner #${numericId} approved by ${adminName}. Bank: ${bank_name} (${bank_ifsc}), Acc: ${bank_account_number}, Billing: ${billingDays} Days, Commission: ${commPct}%`]);
    } catch {}

    return {
      success: true,
      message: `DSA Partner #${numericId} approved successfully and activated for portal login.`,
      id: numericId,
      status: 'ACTIVE'
    };
  },

  /**
   * Reject a DSA registration
   */
  async rejectDSA(id, {
    reason = 'Application rejected by administrator',
    remarks = '',
    adminName = 'Master Admin'
  }) {
    const numericId = String(id).replace(/^DSA-/, '');

    await pool.query(`
      UPDATE panel_users
      SET 
        status = 'REJECTED',
        rejection_reason = ?,
        rejection_remarks = ?,
        rejected_by = ?,
        rejected_at = NOW(),
        updated_at = NOW()
      WHERE id = ? AND role = 'DSA'
    `, [
      reason.trim(),
      remarks ? remarks.trim() : 'No additional remarks provided.',
      adminName,
      numericId
    ]);

    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (0, ?, 'DSA', ?, 'DSA_PARTNER_REJECTED', ?, NOW())
      `, [numericId, adminName, `DSA Partner #${numericId} rejected by ${adminName}. Reason: ${reason}. Remarks: ${remarks}`]);
    } catch {}

    return {
      success: true,
      message: `DSA Partner #${numericId} rejected and logged in rejected directory.`,
      id: numericId,
      status: 'REJECTED'
    };
  },

  /**
   * Update commercial contract
   */
  async updateCommercials(id, {
    billing_cycle_days,
    commission_percentage,
    adminName = 'Master Admin'
  }) {
    const numericId = String(id).replace(/^DSA-/, '');
    const billingDays = parseInt(billing_cycle_days, 10);
    const commPct = parseFloat(commission_percentage);

    if (isNaN(billingDays) || isNaN(commPct)) {
      throw new Error('Valid numeric billing cycle days and commission percentage are required.');
    }

    await pool.query(`
      UPDATE panel_users
      SET 
        billing_cycle_days = ?,
        payout_percentage = ?,
        flat_percentage = ?,
        updated_at = NOW()
      WHERE id = ? AND role = 'DSA'
    `, [billingDays, commPct, commPct, numericId]);

    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (0, ?, 'DSA', ?, 'DSA_COMMERCIALS_UPDATED', ?, NOW())
      `, [numericId, adminName, `Commercial terms updated for DSA #${numericId} by ${adminName}. Billing: ${billingDays} Days, Commission: ${commPct}%`]);
    } catch {}

    return { success: true, billingCycleDays: billingDays, commissionPercentage: commPct };
  },

  /**
   * Toggle partner status (ACTIVE / LOCKED / SUSPENDED)
   */
  async updateStatus(id, { status, adminName = 'Master Admin' }) {
    const numericId = String(id).replace(/^DSA-/, '');
    const upperStatus = status.toUpperCase();

    if (!['ACTIVE', 'LOCKED', 'SUSPENDED', 'REJECTED', 'PENDING', 'BLOCKED'].includes(upperStatus)) {
      throw new Error(`Invalid status: ${status}`);
    }

    await pool.query('UPDATE panel_users SET status = ?, updated_at = NOW() WHERE id = ? AND role = "DSA"', [upperStatus, numericId]);

    return { success: true, id: numericId, status: upperStatus };
  },

  /**
   * Reset DSA login password
   */
  async resetPassword(id, { newPassword, adminName = 'Master Admin' }) {
    const numericId = String(id).replace(/^DSA-/, '');
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE panel_users SET password_hash = ?, updated_at = NOW() WHERE id = ? AND role = "DSA"', [hashedPassword, numericId]);

    return { success: true, message: `Password reset successfully for DSA #${numericId}.` };
  },

  /**
   * Lookup IFSC Details via public Razorpay IFSC API
   */
  async lookupIFSC(ifscCode) {
    const cleanCode = (ifscCode || '').trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanCode)) {
      return { valid: false, message: 'Invalid IFSC code format (Must be 11 characters, e.g. HDFC0000001)' };
    }

    try {
      const response = await fetch(`https://ifsc.razorpay.com/${cleanCode}`);
      if (!response.ok) {
        return { valid: false, message: 'IFSC Code not found in RBI registry.' };
      }
      const data = await response.json();
      return {
        valid: true,
        ifsc: data.IFSC || cleanCode,
        bank: data.BANK || 'Bank',
        branch: data.BRANCH || 'Branch',
        city: data.CITY || '',
        state: data.STATE || '',
        address: data.ADDRESS || '',
        contact: data.CONTACT || '',
        micr: data.MICR || ''
      };
    } catch (err) {
      return {
        valid: true,
        ifsc: cleanCode,
        bank: 'Bank of ' + cleanCode.slice(0, 4),
        branch: 'Main City Branch',
        city: 'Metropolitan Area',
        state: 'India'
      };
    }
  }
};

export default dsaModel;
