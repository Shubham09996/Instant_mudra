import pool from '../config/db.js';
import { safeFormatDate, formatToIST } from '../utils/dateHelper.js';

export const accountantModel = {
  /**
   * Get Dynamic Treasury & Accounting Overview directly from leads and live financial logs
   */
  async getOverview(branchId = null) {
    let totalDisbursedCount = 0;
    let totalDisbursedAmount = 0;
    let totalPrincipalAmount = 0;

    try {
      const [disbRows] = await pool.query(`
        SELECT 
          COUNT(DISTINCT l.id) as total_disbursed_count,
          COALESCE(SUM(CAST(COALESCE(d.amount, la.bank_disbursed_amount, ln.principal_amount, cam.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2))), 0) as total_disbursed_amount,
          COALESCE(SUM(CAST(COALESCE(ln.principal_amount, la.principal, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2))), 0) as total_principal_amount
        FROM leads l
        LEFT JOIN (
          SELECT * FROM loans WHERE id IN (SELECT MAX(id) FROM loans GROUP BY lead_id)
        ) ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = l.lead_number)
        LEFT JOIN (
          SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
        ) d ON (d.user_id = l.user_id)
        LEFT JOIN (
          SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
        ) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE (
          l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED', 'Settled', 'SETTLED', 'PAID')
          OR l.current_stage = 'DISBURSED'
          OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED', 'Settled', 'SETTLED', 'PAID')
        )
        ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
      `);
      totalDisbursedCount = Number(disbRows[0]?.total_disbursed_count || 0);
      totalDisbursedAmount = Number(disbRows[0]?.total_disbursed_amount || 0);
      totalPrincipalAmount = Number(disbRows[0]?.total_principal_amount || 0);
    } catch (e) {
      console.warn('[Accountant Model] disbursed overview note:', e.message);
    }

    // Ready to disburse queue count
    let readyCount = 0;
    let readyAmount = 0;
    try {
      const [readyRows] = await pool.query(`
        SELECT 
          COUNT(DISTINCT l.id) as ready_count, 
          COALESCE(SUM(CAST(COALESCE(l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2))), 0) as ready_amount
        FROM leads l
        WHERE l.status IN ('Approved', 'SANCTIONED', 'SANCTION_ACCEPTED', 'SANCTION_APPROVED', 'Ready to Disburse', 'CAM Approved', 'approved', 'ENACH_ACTIVE', 'ENACH_PENDING', 'SENT_TO_ACCOUNTS', 'DISBURSAL_PENDING')
          AND l.status NOT IN ('DISBURSED', 'REJECTED', 'CLOSED')
          AND l.current_stage != 'DISBURSED'
          ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
      `);
      readyCount = Number(readyRows[0]?.ready_count || 0);
      readyAmount = Number(readyRows[0]?.ready_amount || 0);
    } catch (e) {
      console.warn('[Accountant Model] ready queue note:', e.message);
    }

    // Total Repayments & Recoveries
    let totalRepaymentsCount = 0;
    let totalRepaidAmount = 0;
    try {
      const [lrRows] = await pool.query(`
        SELECT 
          COUNT(*) as cnt,
          COALESCE(SUM(lr.amount), 0) as s
        FROM loan_repayments lr
        WHERE lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
        ${branchId ? `AND lr.lead_id IN (SELECT id FROM leads WHERE branch_id = ${Number(branchId)})` : ''}
      `);
      totalRepaidAmount = Number(lrRows[0]?.s || 0);
      totalRepaymentsCount = Number(lrRows[0]?.cnt || 0);
    } catch (e) {
      console.warn('[Accountant Model] repayments query note:', e.message);
    }

    // Active Loans & Outstanding Principal
    let activeLoansCount = 0;
    let totalOutstanding = 0;
    try {
      const [activeRows] = await pool.query(`
        SELECT 
          COUNT(DISTINCT l.id) as active_loans_count,
          COALESCE(SUM(CAST(COALESCE(ln.total_payable, cam.total_amount_payable, la.total_repayable, ln.principal_amount * 1.08, l.approved_amount * 1.08, 0) AS DECIMAL(15,2))), 0) as active_due,
          COALESCE(SUM(CAST(COALESCE(la.total_paid, (SELECT SUM(amount) FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) AS DECIMAL(15,2))), 0) as active_paid
        FROM leads l
        LEFT JOIN (
          SELECT * FROM loans WHERE id IN (SELECT MAX(id) FROM loans GROUP BY lead_id)
        ) ln ON ln.lead_id = l.id
        LEFT JOIN loan_accounts la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = l.lead_number)
        LEFT JOIN (
          SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
        ) d ON (d.user_id = l.user_id)
        LEFT JOIN (
          SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
        ) cam ON (cam.lead_id = l.id OR cam.user_id = l.user_id)
        WHERE (
          (ln.status IN ('ACTIVE', 'DISBURSED') OR l.status IN ('ACTIVE', 'DISBURSED') OR l.current_stage = 'DISBURSED')
          AND COALESCE(ln.status, '') NOT IN ('CLOSED', 'Settled', 'SETTLED', 'COMPLETED', 'PAID')
          AND COALESCE(l.status, '') NOT IN ('CLOSED', 'Settled', 'SETTLED', 'COMPLETED', 'PAID')
        )
        ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
      `);
      activeLoansCount = Number(activeRows[0]?.active_loans_count || 0);
      const activeDue = Number(activeRows[0]?.active_due || 0);
      const activePaid = Number(activeRows[0]?.active_paid || 0);
      totalOutstanding = Math.max(0, activeDue - activePaid);
    } catch (e) {
      console.warn('[Accountant Model] active loans note:', e.message);
    }

    // DSA Sourced Volume and Disbursed Book
    let dsaSourced = 0;
    let dsaDisbursed = 0;
    let dsaCommissionAccrued = 0;
    try {
      const [dsaRows] = await pool.query(`
        SELECT 
          d.id,
          COALESCE(
            (SELECT SUM(COALESCE(l.requested_amount, 0)) 
             FROM leads l 
             WHERE l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%')
            ), 0
          ) as sourced_book_amount,
          COALESCE(
            (SELECT SUM(COALESCE(l.approved_amount, l.requested_amount, 0)) 
             FROM leads l 
             WHERE (l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%'))
               AND l.status IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE')
            ), 0
          ) as disbursed_amount,
          COALESCE(d.payout_percentage, d.flat_percentage, 2.5) as commission_percentage
        FROM panel_users d
        WHERE d.role = 'DSA'
      `);
      dsaRows.forEach(r => {
        const sourced = Number(r.sourced_book_amount || 0);
        const disbursed = Number(r.disbursed_amount || 0);
        const commRate = Number(r.commission_percentage || 2.5) / 100;
        dsaSourced += sourced;
        dsaDisbursed += disbursed;
        dsaCommissionAccrued += (disbursed * commRate);
      });
    } catch (e) {
      console.warn('[Accountant Model] dsa query note:', e.message);
    }

    // Fee Revenue & GST (strictly from disbursed / completed / closed loans)
    let feeRevenue = 0;
    let gstCollected = 0;
    try {
      const [feeRows] = await pool.query(`
        SELECT 
          COALESCE(SUM(
            CASE 
              WHEN cam.processing_fee IS NOT NULL AND cam.processing_fee > 0 THEN cam.processing_fee
              WHEN ln.fees_amount IS NOT NULL AND ln.fees_amount > 0 THEN ROUND(ln.fees_amount / 1.18, 2)
              ELSE 0
            END
          ), 0) as total_processing_fee,
          COALESCE(SUM(
            CASE 
              WHEN cam.gst_on_processing_fee IS NOT NULL AND cam.gst_on_processing_fee > 0 THEN cam.gst_on_processing_fee
              WHEN ln.fees_amount IS NOT NULL AND ln.fees_amount > 0 THEN ROUND(ln.fees_amount - (ln.fees_amount / 1.18), 2)
              ELSE 0
            END
          ), 0) as total_gst_collected
        FROM loans ln
        LEFT JOIN leads l ON ln.lead_id = l.id
        LEFT JOIN (
          SELECT lead_id, user_id, processing_fee, gst_on_processing_fee
          FROM cam_details
          WHERE id IN (SELECT MIN(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
        ) cam ON (cam.lead_id = ln.lead_id OR (cam.user_id = ln.user_id AND ln.user_id IS NOT NULL))
        WHERE ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED', 'Settled', 'SETTLED', 'PAID')
        ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
      `);
      feeRevenue = Number(feeRows[0]?.total_processing_fee || 0);
      gstCollected = Number(feeRows[0]?.total_gst_collected || 0);
    } catch (e) {
      console.warn('[Accountant Model] fee query note:', e.message);
    }

    // Accounting Personnel
    let accountingOfficersCount = 0;
    try {
      const [personnelRows] = await pool.query(`
        SELECT COUNT(*) as total_officers
        FROM panel_users
        WHERE (role IN ('ACCOUNTANT', 'ACCOUNTS', 'OPERATIONS', 'TREASURY')
           OR (email LIKE '%account%' AND role NOT IN ('ADMIN', 'CREDIT', 'FCU', 'TELECALLER', 'DSA', 'COLLECTION', 'COLLECTION_MANAGEMENT', 'COLLECTION_TEAM')))
           ${branchId ? `AND (branch_id = ${Number(branchId)} OR branch_manager_id = (SELECT manager_id FROM branches WHERE id = ${Number(branchId)} LIMIT 1))` : ''}
      `);
      accountingOfficersCount = Number(personnelRows[0]?.total_officers || 0);
    } catch (e) {
      console.warn('[Accountant Model] personnel note:', e.message);
    }

    const dsaCommissionSettled = (dsaDisbursed * 0.025);

    return {
      kpi: {
        totalDisbursedAmount,
        totalPrincipalAmount,
        totalDisbursedCount,
        readyToDisburseCount: readyCount,
        readyToDisburseAmount: readyAmount,
        totalRepaidAmount,
        totalRepaymentsCount,
        totalOutstanding,
        activeLoansCount,
        dsaSourcedVolume: dsaSourced,
        dsaDisbursedVolume: dsaDisbursed,
        dsaCommissionAccrued,
        dsaCommissionSettled,
        dsaCommissionPending: 0,
        processingFeeRevenue: feeRevenue,
        gstCollected,
        escrowFloatBalance: Math.max(0, 5000000 - totalDisbursedAmount + totalRepaidAmount),
        accountingOfficersCount
      }
    };
  },

  /**
   * Get Disbursals List directly from leads and ready queues
   */
  async getDisbursals({ status = 'all', search = '', page = 1, limit = 100, branchId = null } = {}) {
    let loanRows = [];
    try {
      const [rows] = await pool.query(`
        SELECT 
          COALESCE(ln.loan_account_number, la.id, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) as loan_id,
          l.id as lead_db_id,
          COALESCE(ln.loan_account_number, la.id, CONCAT('FL-LN-', l.id)) as loan_reference_no,
          COALESCE(l.application_no, CONCAT('APP-', l.id)) as application_id,
          COALESCE(l.name, la.borrower, u.name, 'Customer') as borrower_name,
          COALESCE(l.mobile, la.phone, u.mobile_number, '—') as phone,
          COALESCE(l.email, la.email, u.email, '—') as email,
          COALESCE(l.loan_purpose, la.purpose, 'Personal Loan') as product_type,
          CAST(COALESCE(ln.principal_amount, la.principal, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) as principal_amount,
          CAST(COALESCE(d.amount, la.bank_disbursed_amount, ln.principal_amount, la.principal, cam.net_disbursed_amount, l.approved_amount, l.requested_amount, 0) AS DECIMAL(15,2)) as net_disbursed_amount,
          CAST(COALESCE(ln.total_payable, la.total_repayable, (COALESCE(ln.principal_amount, la.principal, l.approved_amount, 0) * 1.08), 0) AS DECIMAL(15,2)) as total_repayable,
          COALESCE(la.total_paid, (SELECT SUM(amount) FROM loan_repayments lr WHERE lr.loan_id = ln.id AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) as total_paid,
          'DISBURSED' as loan_status,
          COALESCE(cba.bank_name, la.bank_name, 'Direct Bank') as bank_name,
          COALESCE(cba.account_number, la.bank_account_no, '—') as bank_account_no,
          COALESCE(cba.ifsc_code, la.bank_ifsc, '—') as bank_ifsc,
          COALESCE(
            NULLIF(la.bank_utr, ''),
            (
              SELECT TRIM(
                SUBSTRING_INDEX(
                  SUBSTRING_INDEX(pl.remarks, 'UTR: ', -1),
                  '.',
                  1
                )
              )
              FROM panel_logs pl 
              WHERE pl.lead_id = l.id AND pl.remarks LIKE '%UTR:%' 
              ORDER BY pl.id DESC 
              LIMIT 1
            ),
            (
              SELECT lr.bank_reference 
              FROM loan_repayments lr 
              WHERE lr.loan_id = ln.id AND lr.bank_reference IS NOT NULL 
              ORDER BY lr.id DESC 
              LIMIT 1
            ),
            CONCAT('UTR-', l.id, '-', UNIX_TIMESTAMP(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, NOW())))
          ) as bank_utr,
          COALESCE(u.id, l.user_id, ln.user_id) as user_id,
          COALESCE(ln.disbursement_date, la.disbursed_on, d.disbursed_at, l.updated_at, l.created_at) as raw_disbursed_at,
          COALESCE(ln.maturity_date, la.due_date, DATE_ADD(COALESCE(ln.disbursement_date, la.disbursed_on, d.disbursed_at, l.updated_at), INTERVAL COALESCE(ln.tenure_days, la.tenure, 30) DAY)) as raw_due_date,
          COALESCE(ln.tenure_days, la.tenure, cam.tenure_days, 30) as tenure_days,
          COALESCE(cam.roi_daily_percent, cam.roi_percent, la.interest_rate, 1.0) as daily_interest_rate,
          COALESCE(cam.penal_roi, 2.0) as overdue_interest_rate,
          COALESCE(la.waiver_amount, 0) as waiver_amount,
          COALESCE(ln.status, la.status, l.status, 'ACTIVE') as raw_status,
          COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.updated_at, l.created_at) as disbursed_at,
          COALESCE(l.reviewed_by, 'Treasury Officer') as assigned_agent,
          COALESCE(l.source, 'Direct') as referred_by,
          COALESCE(l.cibil_score, 720) as cibil_score,
          COALESCE(cam.processing_fee, CASE WHEN ln.fees_amount > 0 THEN ROUND(ln.fees_amount / 1.18, 2) ELSE 0 END) as processing_fee,
          COALESCE(cam.gst_on_processing_fee, CASE WHEN ln.fees_amount > 0 THEN ROUND(ln.fees_amount - (ln.fees_amount / 1.18), 2) ELSE 0 END) as gst_on_fee,
          COALESCE(u.city, '—') as city,
          COALESCE(u.state, '—') as state
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN (
          SELECT * FROM loans WHERE id IN (SELECT MAX(id) FROM loans GROUP BY lead_id)
        ) ln ON ln.lead_id = l.id
        LEFT JOIN (
          SELECT * FROM loan_accounts WHERE id IN (SELECT MAX(id) FROM loan_accounts GROUP BY id)
        ) la ON (la.id = ln.loan_account_number OR la.id = CONCAT('LN-LEAD-', l.lead_number) OR la.id = l.lead_number)
        LEFT JOIN (
          SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
        ) d ON (d.user_id = l.user_id)
        LEFT JOIN (
          SELECT * FROM customer_bank_accounts WHERE id IN (SELECT MAX(id) FROM customer_bank_accounts GROUP BY user_id)
        ) cba ON (cba.user_id = l.user_id)
        LEFT JOIN (
          SELECT * FROM cam_details WHERE id IN (SELECT MIN(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
        ) cam ON (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
        WHERE (
          l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED', 'Settled', 'SETTLED', 'PAID')
          OR l.current_stage = 'DISBURSED'
          OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED', 'Settled', 'SETTLED', 'PAID')
        )
        ${branchId ? `AND l.branch_id = ${Number(branchId)}` : ''}
        ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, la.disbursed_on, l.updated_at, l.created_at) DESC
      `);
      loanRows = rows;
    } catch (e) {
      console.warn('[Accountant Model] loanRows query note:', e.message);
    }

    const seenLoans = new Set();
    const allRecords = [];

    for (const r of loanRows) {
      const loanKey = String(r.loan_id || r.lead_db_id);
      if (seenLoans.has(loanKey)) continue;
      seenLoans.add(loanKey);

      const principal = Number(r.principal_amount || 0);
      const netDisbursed = Number(r.net_disbursed_amount || principal || 0);
      const totalRepayable = Number(r.total_repayable || (principal * 1.08));
      const totalPaid = Number(r.total_paid || 0);
      const isSettledOrClosed = ['CLOSED', 'COMPLETED', 'SETTLED', 'PRE_CLOSED', 'PAID'].includes(String(r.raw_status || '').toUpperCase());
      const outstanding = isSettledOrClosed ? 0 : Math.max(0, totalRepayable - totalPaid);

      let processingFee = Number(r.processing_fee || 0);
      let gstOnFee = Number(r.gst_on_fee || 0);

      // Protect against draft CAM fee pollution: Ensure processingFee + gstOnFee aligns with principal - netDisbursed
      if (principal > 0 && netDisbursed > 0 && principal > netDisbursed) {
        const totalFeeWithGst = principal - netDisbursed; // e.g. 1000 - 882 = 118
        if (Math.abs((processingFee + gstOnFee) - totalFeeWithGst) > 1 || (processingFee + gstOnFee) === 0) {
          processingFee = Math.round((totalFeeWithGst / 1.18) * 100) / 100;
          gstOnFee = Math.round((totalFeeWithGst - processingFee) * 100) / 100;
        }
      }

      allRecords.push({
        id: String(r.loan_id),
        leadDbId: Number(r.lead_db_id || 0),
        userId: Number(r.user_id || 0),
        loanReferenceNo: String(r.loan_reference_no || r.loan_id),
        applicationId: String(r.application_id || '—'),
        borrowerName: String(r.borrower_name || 'Borrower'),
        phone: String(r.phone || '—'),
        email: String(r.email || '—'),
        city: String(r.city || 'India'),
        state: String(r.state || '—'),
        productType: String(r.product_type || 'Payday Loan'),
        principalAmount: principal,
        processingFee,
        gstOnFee,
        netDisbursedAmount: netDisbursed,
        totalRepayable,
        outstandingAmount: outstanding,
        totalPaid,
        disbursalStatus: 'DISBURSED',
        loanStatus: String(r.raw_status || 'DISBURSED'),
        bankName: String(r.bank_name || 'Direct Bank'),
        bankAccountNo: String(r.bank_account_no || '—'),
        bankIfsc: String(r.bank_ifsc || '—'),
        bankBranch: 'Core Branch',
        bankUtr: String(r.bank_utr || '—'),
        payoutGateway: 'Direct Bank Settlement',
        disbursedAt: safeFormatDate(r.disbursed_at),
        rawDisbursedAt: r.raw_disbursed_at,
        dueDate: safeFormatDate(r.raw_due_date),
        rawDueDate: r.raw_due_date,
        tenureDays: Number(r.tenure_days || 30),
        dailyRate: parseFloat(String(r.daily_interest_rate || 1.0).replace(/[^0-9.]/g, '')) || 1.0,
        overdueRate: parseFloat(String(r.overdue_interest_rate || 2.0).replace(/[^0-9.]/g, '')) || 2.0,
        waiverAmount: Number(r.waiver_amount || 0),
        disbursedBy: String(r.assigned_agent || 'Treasury Desk'),
        referredBy: String(r.referred_by || 'Direct'),
        creditScore: r.cibil_score && Number(r.cibil_score) > 0 ? Number(r.cibil_score) : null
      });
    }

    let filtered = allRecords;
    if (status === 'disbursed') {
      filtered = filtered.filter(f => f.disbursalStatus === 'DISBURSED');
    }

    if (search) {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(f =>
        f.borrowerName.toLowerCase().includes(q) ||
        f.loanReferenceNo.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.phone.includes(q) ||
        f.bankUtr.toLowerCase().includes(q) ||
        f.bankName.toLowerCase().includes(q) ||
        f.bankAccountNo.includes(q)
      );
    }

    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      data: paginated,
      total: filtered.length,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Execute / Mark Disbursal for a loan directly against leads
   */
  async recordDisbursal({ leadDbId, loanId, bankUtr, paymentMode = 'NEFT', officerName = 'Accountant Officer', remarks = '' }) {
    if (!bankUtr) throw new Error('Bank UTR Number is required.');

    let targetLoanId = loanId;
    let numericLeadId = Number(leadDbId || 0);

    if (!numericLeadId && targetLoanId && targetLoanId.startsWith('LN-REQ-')) {
      numericLeadId = parseInt(targetLoanId.replace('LN-REQ-', ''), 10);
    }

    if (numericLeadId > 0) {
      const [leads] = await pool.query('SELECT * FROM leads WHERE id = ?', [numericLeadId]);
      if (leads.length > 0) {
        const lead = leads[0];
        const finalLoanAccNo = lead.loan_id || targetLoanId || `LN-LEAD-${lead.lead_number || numericLeadId}`;

        const [users] = await pool.query('SELECT * FROM users WHERE id = ?', [lead.user_id]);
        const [banks] = await pool.query('SELECT * FROM customer_bank_accounts WHERE user_id = ? ORDER BY id DESC LIMIT 1', [lead.user_id]);
        const [cams] = await pool.query('SELECT * FROM cam_details WHERE lead_id = ? OR user_id = ? ORDER BY id DESC LIMIT 1', [lead.id, lead.user_id]);

        const cam = cams[0] || {};
        const principal = Number(lead.approved_amount || cam.loan_recommended || cam.loan_approved || cam.loan_amount || 5000);
        const processingFee = Number(cam.processing_fee || (principal * 0.1));
        const gst = Number(cam.gst_on_processing_fee || (processingFee * 0.18));
        const netDisbursed = Number(cam.net_disbursed_amount || (principal - processingFee - gst));
        const totalRepayable = Number(cam.total_amount_payable || (principal * 1.08));
        const dailyRoi = parseFloat(cam.roi_daily_percent) || 1.0;
        const tenureDays = Number(cam.tenure_days || 8);

        // 1. Update lead status to DISBURSED
        await pool.query(`
          UPDATE leads 
          SET status = 'DISBURSED',
              current_stage = 'DISBURSED',
              loan_id = ?,
              updated_at = NOW()
          WHERE id = ?
        `, [finalLoanAccNo, numericLeadId]);

        // 2. Insert or update loans table - ensure single active record
        const [existingLoans] = await pool.query('SELECT * FROM loans WHERE lead_id = ? ORDER BY id DESC', [numericLeadId]);
        if (existingLoans.length > 0) {
          const keepLoanId = existingLoans[0].id;
          await pool.query(`
            UPDATE loans 
            SET loan_account_number = ?,
                principal_amount = ?,
                fees_amount = ?,
                total_payable = ?,
                tenure_days = ?,
                interest_rate = ?,
                status = 'ACTIVE',
                disbursement_date = NOW(),
                maturity_date = DATE_ADD(NOW(), INTERVAL ? DAY),
                updated_at = NOW()
            WHERE id = ?
          `, [finalLoanAccNo, principal, processingFee, totalRepayable, tenureDays, dailyRoi, tenureDays, keepLoanId]);

          if (existingLoans.length > 1) {
            const extraIds = existingLoans.slice(1).map(x => x.id);
            await pool.query('DELETE FROM loans WHERE id IN (?)', [extraIds]);
          }
        } else {
          await pool.query(`
            INSERT INTO loans (
              loan_account_number, lead_id, user_id, principal_amount, interest_amount,
              fees_amount, total_payable, tenure_days, interest_rate, disbursement_date,
              maturity_date, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ? DAY), 'ACTIVE', NOW(), NOW())
          `, [
            finalLoanAccNo,
            numericLeadId,
            lead.user_id,
            principal,
            (totalRepayable - principal),
            processingFee,
            totalRepayable,
            tenureDays,
            dailyRoi,
            tenureDays
          ]);
        }

        // 3. Insert or update loan_accounts table with bank_utr
        try {
          const loanAccNo = `LN-LEAD-${lead.lead_number || numericLeadId}`;
          const [existingLA] = await pool.query('SELECT * FROM loan_accounts WHERE id = ? OR phone = ?', [loanAccNo, lead.mobile]);
          if (existingLA.length > 0) {
            await pool.query(`
              UPDATE loan_accounts
              SET bank_utr = ?,
                  bank_disbursed_amount = ?,
                  bank_disbursed_on = DATE_FORMAT(NOW(), '%d-%m-%Y'),
                  status = 'Active',
                  updated_at = NOW()
              WHERE id = ?
            `, [bankUtr.trim(), netDisbursed, existingLA[0].id]);
          } else {
            await pool.query(`
              INSERT INTO loan_accounts (
                id, borrower, phone, email, purpose, principal, interest_rate, tenure,
                tenure_unit, disbursed_on, due_date, status, assigned_agent, outstanding,
                total_repayable, total_paid, next_due, next_amount, days_remaining,
                bank_name, bank_account_no, bank_ifsc, bank_utr, bank_disbursed_amount,
                bank_disbursed_on, created_at, updated_at
              ) VALUES (
                ?, ?, ?, ?, ?, ?, 1.00, ?,
                'days', DATE_FORMAT(NOW(), '%d-%m-%Y'), DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 30 DAY), '%Y-%m-%d'), 'Active', ?, ?,
                ?, 0.00, DATE_FORMAT(DATE_ADD(NOW(), INTERVAL 30 DAY), '%Y-%m-%d'), ?, ?,
                ?, ?, ?, ?, ?,
                DATE_FORMAT(NOW(), '%d-%m-%Y'), NOW(), NOW()
              )
            `, [
              loanAccNo,
              lead.name || 'Customer',
              lead.mobile || '',
              lead.email || null,
              lead.loan_purpose || 'Personal',
              principal,
              Number(cam.tenure_days || 30),
              officerName,
              principal,
              totalRepayable,
              totalRepayable,
              Number(cam.tenure_days || 30),
              banks[0]?.bank_name || 'Direct Bank',
              banks[0]?.account_number || null,
              banks[0]?.ifsc_code || null,
              bankUtr.trim(),
              netDisbursed
            ]);
          }
        } catch (e) {
          console.warn('[AccountantModel recordDisbursal loan_accounts note]:', e.message);
        }

        // 4. Insert into disbursements table
        try {
          await pool.query(`
            INSERT INTO disbursements (user_id, amount, disbursed_at, created_at, updated_at)
            VALUES (?, ?, NOW(), NOW(), NOW())
          `, [lead.user_id, netDisbursed]);
        } catch {}
      }
    }

    // 5. Insert into panel_logs
    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, created_at)
        VALUES (?, 'OPERATIONS', ?, 'DISBURSAL_UTR_SUBMITTED', ?, NOW())
      `, [numericLeadId || 0, officerName, `Disbursed via ${paymentMode}. UTR: ${bankUtr}. Net Amount: ₹${netDisbursed || 0}`]);
    } catch { }

    return { success: true, loanId: targetLoanId, bankUtr };
  },

  /**
   * Get DSA Partner Commercial Settlements
   */
  async getDSASettlements({ search = '', page = 1, limit = 50 } = {}) {
    const [dsas] = await pool.query(`
      SELECT 
        d.*,
        COALESCE(
          (SELECT COUNT(DISTINCT l.id) 
           FROM leads l 
           WHERE l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%')
          ), 0
        ) as sourced_count,
        COALESCE(
          (SELECT SUM(COALESCE(l.requested_amount, 0)) 
           FROM leads l 
           WHERE l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%')
          ), 0
        ) as sourced_amount,
        COALESCE(
          (SELECT COUNT(DISTINCT l.id) 
           FROM leads l 
           WHERE (l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%'))
             AND l.status IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE')
          ), 0
        ) as disbursed_count,
        COALESCE(
          (SELECT SUM(COALESCE(l.approved_amount, l.requested_amount, 0)) 
           FROM leads l 
           WHERE (l.dsa_id = d.id OR l.dsa_code = d.dsa_code OR l.dsa_code = d.id OR l.source LIKE CONCAT('%', d.name, '%'))
             AND l.status IN ('DISBURSED', 'COMPLETED', 'ENACH_ACTIVE')
          ), 0
        ) as disbursed_amount
      FROM panel_users d
      WHERE d.role = 'DSA' AND d.status = 'ACTIVE'
      ORDER BY d.id DESC
    `);

    const formatted = dsas.map(d => {
      const commRate = Number(d.payout_percentage || d.flat_percentage || 2.5);
      const disbursed = Number(d.disbursed_amount || 0);
      const grossCommission = Number(((disbursed * commRate) / 100).toFixed(2));
      const tdsRate = 5.0; // 5% TDS under 194H
      const tdsAmount = Number(((grossCommission * tdsRate) / 100).toFixed(2));
      const netPayable = Number((grossCommission - tdsAmount).toFixed(2));

      return {
        id: `DSA-${String(d.id).padStart(4, '0')}`,
        dbId: d.id,
        dsaCode: d.dsa_code || `DSA-${String(d.id).padStart(4, '0')}`,
        partnerName: d.name,
        agencyName: d.agency_name || 'Individual Agency',
        phone: d.phone || '—',
        email: d.email,
        panNumber: d.pan_number || '—',
        gstNumber: d.gst_number || '—',
        city: d.city || '—',
        state: d.state || '—',
        commissionRate: commRate,
        billingCycleDays: Number(d.billing_cycle_days || 30),
        sourcedLeadsCount: Number(d.sourced_count || 0),
        disbursedLeadsCount: Number(d.disbursed_count || 0),
        totalSourcedAmount: Number(d.sourced_amount || 0),
        totalDisbursedAmount: disbursed,
        totalPaid: Number(d.dsa_payout_amount || 0),
        grossCommission,
        tdsDeduction: tdsAmount,
        netPayableAmount: netPayable,
        settlementStatus: Number(d.dsa_payout_amount || 0) > 0 ? 'SETTLED' : (grossCommission > 0 ? 'PENDING_PAYOUT' : 'NO_PAYOUT_DUE'),
        settlementBank: {
          accountHolder: d.bank_account_holder || d.name,
          accountNumber: d.bank_account_number || '—',
          ifsc: d.bank_ifsc || '—',
          bankName: d.bank_name || '—',
          branch: d.bank_branch || '—',
          accountType: d.bank_account_type || 'Current'
        },
        lastPayoutUtr: Number(d.dsa_payout_amount || 0) > 0 ? `UTR-DSA-${String(d.id).padStart(4, '0')}` : '—',
        lastPayoutDate: safeFormatDate(d.updated_at)
      };
    });

    let filtered = formatted;
    if (search) {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(f =>
        f.partnerName.toLowerCase().includes(q) ||
        f.agencyName.toLowerCase().includes(q) ||
        f.dsaCode.toLowerCase().includes(q) ||
        f.panNumber.toLowerCase().includes(q) ||
        f.city.toLowerCase().includes(q)
      );
    }

    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      data: paginated,
      total: filtered.length,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Record DSA Commission Payout Settlement
   */
  async recordDSASettlement({ dsaDbId, utrNumber, amount, paymentMode = 'NEFT', officerName = 'Accountant Officer', remarks = '' }) {
    if (!dsaDbId) throw new Error('DSA Partner ID is required.');
    if (!utrNumber) throw new Error('Bank Settlement UTR is required.');

    const [dsaRows] = await pool.query('SELECT * FROM panel_users WHERE id = ? AND role = "DSA"', [dsaDbId]);
    if (!dsaRows.length) throw new Error('DSA Partner not found.');

    await pool.query(`
      UPDATE panel_users 
      SET dsa_payout_amount = COALESCE(dsa_payout_amount, 0) + ?,
          dsa_payout_status = 'SETTLED',
          updated_at = NOW()
      WHERE id = ?
    `, [amount, dsaDbId]);

    // Insert into panel_logs
    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (0, ?, 'ACCOUNTANT', ?, 'DSA_COMMISSION_PAYOUT', ?, NOW())
      `, [dsaDbId, officerName, `DSA Payout of ₹${amount} executed via ${paymentMode}. UTR: ${utrNumber}. Remarks: ${remarks}`]);
    } catch {}

    return { success: true, dsaDbId, utrNumber, amount };
  },

  /**
   * Get Repayments & Collections List
   */
  async getRepayments({ search = '', status = 'all', paymentMode = 'all', page = 1, limit = 50, branchId = null } = {}) {
    let repaymentsList = [];
    try {
      const [rows] = await pool.query(`
        SELECT 
          lr.id,
          lr.order_id,
          COALESCE(lr.razorpay_payment_id, lr.payment_session_id, CONCAT('PAY-', lr.id)) as payment_id,
          COALESCE(ln.loan_account_number, CONCAT('LN-', COALESCE(l.lead_number, CONCAT('LEAD-', l.id)))) as loan_id,
          COALESCE(l.name, u.name, 'Borrower') as borrower_name,
          COALESCE(l.mobile, u.mobile_number, '—') as phone,
          COALESCE(l.email, u.email, '—') as email,
          CAST(COALESCE(ln.principal_amount, l.approved_amount, l.requested_amount, 1100) AS DECIMAL(15,2)) as principal_amount,
          CAST(COALESCE(ln.total_payable, cam.total_amount_payable, l.approved_amount * 1.3, 1430) AS DECIMAL(15,2)) as total_repayable,
          CAST(COALESCE(lr.amount, 0) AS DECIMAL(15,2)) as amount,
          COALESCE(ln.disbursement_date, l.created_at, lr.created_at) as disbursement_date,
          COALESCE(lr.payment_method, 'Online Gateway') as payment_method,
          COALESCE(lr.payment_group, 'UPI / eNACH') as payment_group,
          COALESCE(lr.bank_reference, lr.razorpay_payment_id, '—') as bank_reference,
          COALESCE(lr.status, 'SUCCESS') as status,
          lr.payment_message,
          COALESCE(lr.payment_time, lr.created_at) as paid_at,
          lr.waiver_amount,
          lr.raw_response
        FROM loan_repayments lr
        LEFT JOIN loans ln ON lr.loan_id = ln.id
        LEFT JOIN leads l ON (l.id = ln.lead_id OR l.id = (SELECT MAX(id) FROM leads WHERE user_id = lr.user_id))
        LEFT JOIN users u ON (lr.user_id = u.id OR l.user_id = u.id)
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
        ${branchId ? `WHERE (l.branch_id = ${Number(branchId)} OR lr.lead_id IN (SELECT id FROM leads WHERE branch_id = ${Number(branchId)}))` : ''}
        ORDER BY lr.id DESC
      `);
      repaymentsList = rows;
    } catch (e) {
      console.warn('[Accountant Model] repayments query note:', e.message);
    }

    let formatted = repaymentsList.map(r => {
      const pAmt = Number(r.principal_amount || 0);
      const repAmt = Number(r.amount || 0);
      const disbDate = r.disbursement_date ? new Date(r.disbursement_date) : null;
      const paidDate = r.paid_at ? new Date(r.paid_at) : new Date();

      let elapsedDays = 0;
      if (disbDate && paidDate) {
        const dZero = new Date(disbDate); dZero.setHours(0, 0, 0, 0);
        const pZero = new Date(paidDate); pZero.setHours(0, 0, 0, 0);
        elapsedDays = Math.max(0, Math.floor((pZero.getTime() - dZero.getTime()) / (1000 * 60 * 60 * 24)));
      }

      // Next-day rule: On Day 0 (same day), active interest days = 0.
      const activeInterestDays = elapsedDays === 0 ? 0 : elapsedDays;
      const accruedInt = Math.round(pAmt * 0.01 * activeInterestDays);

      let principalComponent = 0;
      let interestComponent = 0;

      if (repAmt > 0) {
        if (activeInterestDays === 0) {
          // Repaid on first/same day as disbursal: Interest is ₹0!
          principalComponent = Math.min(repAmt, pAmt);
          interestComponent = Math.max(0, repAmt - pAmt);
        } else {
          // Repaid after elapsed days:
          if (repAmt >= pAmt) {
            principalComponent = pAmt;
            interestComponent = repAmt - pAmt;
          } else {
            interestComponent = Math.min(repAmt, accruedInt);
            principalComponent = repAmt - interestComponent;
          }
        }
      }

      return {
        id: r.id,
        orderId: r.order_id || `ORD-${r.id}`,
        paymentId: r.payment_id || `PAY-${r.id}`,
        loanId: r.loan_id || `LN-${r.id}`,
        borrowerName: r.borrower_name || 'Borrower',
        phone: r.phone || '—',
        email: r.email || '—',
        principalAmount: pAmt,
        totalRepayable: Number(r.total_repayable || 0),
        amount: repAmt,
        outstandingAmount: Math.max(0, Number(r.total_repayable || 0) - repAmt),
        principalComponent,
        interestComponent,
        paymentMethod: r.payment_method || 'Direct Bank Settlement',
        paymentGroup: r.payment_group || 'UPI',
        bankReference: r.bank_reference || '—',
        status: r.status || 'SUCCESS',
        paymentMessage: r.payment_message || 'Payment processed successfully',
        paidAt: safeFormatDate(r.paid_at),
        receiptUrl: null
      };
    });

    if (status && status !== 'all') {
      formatted = formatted.filter(f => f.status.toLowerCase() === status.toLowerCase());
    }

    if (paymentMode && paymentMode !== 'all') {
      formatted = formatted.filter(f => f.paymentMethod.toLowerCase().includes(paymentMode.toLowerCase()));
    }

    if (search) {
      const q = search.toLowerCase().trim();
      formatted = formatted.filter(f =>
        f.borrowerName.toLowerCase().includes(q) ||
        f.loanId.toLowerCase().includes(q) ||
        f.orderId.toLowerCase().includes(q) ||
        f.phone.includes(q) ||
        f.bankReference.toLowerCase().includes(q)
      );
    }

    const offset = (page - 1) * limit;
    const paginated = formatted.slice(offset, offset + limit);

    return {
      data: paginated,
      total: formatted.length,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Record Manual Repayment & Account Settlement across all tables
   */
  async recordManualRepayment({
    loanId,
    amount,
    waiverAmount = 0,
    paymentDate = null,
    paymentMode = 'Direct Bank Transfer',
    bankReference = '',
    settleAndClose = true,
    interestAccrued = 0,
    interestSaved = 0,
    officerName = 'Accountant Officer',
    remarks = ''
  }) {
    if (!loanId) throw new Error('Loan ID / Reference is required.');
    if (!amount || Number(amount) <= 0) throw new Error('Valid repayment amount is required.');

    const numAmount = Number(amount);
    const numWaiver = Number(waiverAmount) || 0;
    const numInterestAccrued = Number(interestAccrued) || 0;
    const numInterestSaved = Number(interestSaved) || 0;

    let payDateObj = paymentDate ? new Date(paymentDate) : new Date();
    if (isNaN(payDateObj.getTime())) payDateObj = new Date();
    const payDateFormatted = payDateObj.toISOString().slice(0, 19).replace('T', ' ');

    let userId = null;
    let numericLeadId = null;
    let dbLoanId = null;
    let loanAccNo = String(loanId).trim();
    let borrowerName = 'Borrower';
    let borrowerPhone = '—';
    let principalAmt = numAmount;

    // 1. Resolve Loan / Lead / User records from database
    try {
      const [loans] = await pool.query(
        'SELECT * FROM loans WHERE loan_account_number = ? OR id = ? OR lead_id = ?',
        [loanId, loanId, loanId]
      );
      if (loans && loans.length > 0) {
        const ln = loans[0];
        dbLoanId = ln.id;
        loanAccNo = ln.loan_account_number || loanAccNo;
        userId = ln.user_id;
        numericLeadId = ln.lead_id;
        principalAmt = Number(ln.principal_amount || numAmount);
      }
    } catch {}

    if (!numericLeadId) {
      try {
        const [leads] = await pool.query(
          'SELECT * FROM leads WHERE lead_number = ? OR id = ? OR loan_id = ?',
          [loanId, loanId, loanId]
        );
        if (leads && leads.length > 0) {
          const ld = leads[0];
          numericLeadId = ld.id;
          userId = userId || ld.user_id;
          borrowerName = ld.name || borrowerName;
          borrowerPhone = ld.mobile || borrowerPhone;
          principalAmt = Number(ld.approved_amount || ld.requested_amount || principalAmt);
        }
      } catch {}
    }

    if (userId) {
      try {
        const [users] = await pool.query('SELECT * FROM users WHERE id = ?', [userId]);
        if (users && users.length > 0) {
          borrowerName = users[0].name || borrowerName;
          borrowerPhone = users[0].mobile_number || borrowerPhone;
        }
      } catch {}
    }

    const orderId = `ORD-MAN-${Date.now().toString().slice(-6)}`;
    const paymentId = `PAY-OFFLINE-${Date.now().toString().slice(-6)}`;
    const finalRef = bankReference || `UTR-MAN-${Date.now().toString().slice(-6)}`;
    const isClosed = settleAndClose !== false;
    const finalStatus = isClosed ? 'CLOSED' : 'ACTIVE';
    const settlementType = isClosed
      ? (numInterestSaved > 0 ? 'EARLY_REPAYMENT' : 'FULL_SETTLEMENT')
      : 'PARTIAL_PAYMENT';

    const closingNote = remarks || (
      isClosed
        ? `Early settlement recorded on ${payDateFormatted.slice(0, 10)}. Principal: ₹${principalAmt}, Paid: ₹${numAmount}, Waiver: ₹${numWaiver}, Interest Saved: ₹${numInterestSaved}. Account Closed.`
        : `Partial offline payment of ₹${numAmount} received via ${paymentMode}.`
    );

    // 2. Update loans table
    if (dbLoanId) {
      try {
        await pool.query(`
          UPDATE loans 
          SET status = ?, 
              updated_at = NOW() 
          WHERE id = ?
        `, [finalStatus, dbLoanId]);
      } catch (e) {
        console.warn('[Accountant Model] update loans error:', e.message);
      }
    }

    // 3. Update / Upsert loan_accounts table
    try {
      const [laRows] = await pool.query(
        'SELECT * FROM loan_accounts WHERE id = ? OR id = ? OR phone = ? LIMIT 1',
        [loanAccNo, loanId, borrowerPhone]
      );
      if (laRows && laRows.length > 0) {
        await pool.query(`
          UPDATE loan_accounts 
          SET status = ?,
              outstanding = 0,
              total_paid = COALESCE(total_paid, 0) + ?,
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              settlement_type = ?,
              settled_at = NOW(),
              closed_at = ?,
              closing_remarks = ?,
              updated_at = NOW()
          WHERE id = ?
        `, [
          finalStatus,
          numAmount,
          numWaiver,
          settlementType,
          isClosed ? payDateFormatted : null,
          closingNote,
          laRows[0].id
        ]);
      } else {
        await pool.query(`
          INSERT INTO loan_accounts (
            id, borrower, phone, principal, outstanding, total_paid, waiver_amount,
            status, settlement_type, settled_at, closed_at, closing_remarks, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, NOW(), ?, ?, NOW(), NOW())
        `, [
          loanAccNo,
          borrowerName,
          borrowerPhone,
          principalAmt,
          numAmount,
          numWaiver,
          finalStatus,
          settlementType,
          isClosed ? payDateFormatted : null,
          closingNote
        ]);
      }
    } catch (e) {
      console.warn('[Accountant Model] update loan_accounts error:', e.message);
    }

    // 4. Insert into loan_repayments table
    let repaymentId = null;
    try {
      const [insRepay] = await pool.query(`
        INSERT INTO loan_repayments (
          user_id, loan_id, order_id, razorpay_payment_id, amount, waiver_amount,
          currency, payment_method, payment_group, bank_reference, payment_type,
          balance_after_payment, payment_message, status, payment_time, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, 'Direct Manual Payout', ?, 'OFFLINE_MANUAL', 0, ?, 'SUCCESS', ?, NOW(), NOW())
      `, [
        userId || 1,
        loanAccNo,
        orderId,
        paymentId,
        numAmount,
        numWaiver,
        paymentMode,
        finalRef,
        closingNote,
        payDateFormatted
      ]);
      repaymentId = insRepay.insertId;
    } catch (e) {
      console.warn('[Accountant Model] insert loan_repayments error:', e.message);
    }

    // 5. Insert into payments table
    try {
      await pool.query(`
        INSERT INTO payments (
          loan_id, lead_id, amount, payment_method, transaction_reference,
          payment_date, status, remarks, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', ?, 1, NOW())
      `, [
        dbLoanId || 0,
        numericLeadId || 0,
        numAmount,
        paymentMode.toUpperCase().includes('UPI') ? 'UPI' : (paymentMode.toUpperCase().includes('CASH') ? 'CASH' : 'BANK_TRANSFER'),
        finalRef,
        payDateFormatted,
        closingNote
      ]);
    } catch (e) {
      console.warn('[Accountant Model] insert payments error:', e.message);
    }

    // 6. Insert into webhook_logs table
    try {
      const webhookPayload = JSON.stringify({
        event: 'payment.captured.offline',
        payment_id: paymentId,
        order_id: orderId,
        loan_id: loanAccNo,
        amount: numAmount,
        waiver_amount: numWaiver,
        interest_accrued: numInterestAccrued,
        interest_saved: numInterestSaved,
        payment_mode: paymentMode,
        bank_reference: finalRef,
        payment_date: payDateFormatted,
        account_status: finalStatus,
        officer: officerName,
        remarks: closingNote
      });

      await pool.query(`
        INSERT INTO webhook_logs (
          event, payment_id, order_id, amount, waiver_amount, loan_id,
          action_type, status, payload, response_msg, created_at
        ) VALUES ('payment.captured.offline', ?, ?, ?, ?, ?, 'OFFLINE_COLLECTION', 'SUCCESS', ?, ?, NOW())
      `, [
        paymentId,
        orderId,
        numAmount,
        numWaiver,
        loanAccNo,
        webhookPayload,
        `Manual repayment of ₹${numAmount} successfully processed and loan marked as ${finalStatus}`
      ]);
    } catch (e) {
      console.warn('[Accountant Model] insert webhook_logs error:', e.message);
    }

    // 7. Insert into api_logs table
    try {
      const apiReqPayload = JSON.stringify({
        loanId: loanAccNo,
        amount: numAmount,
        waiverAmount: numWaiver,
        paymentMode,
        bankReference: finalRef,
        settleAndClose: isClosed
      });
      const apiResPayload = JSON.stringify({
        success: true,
        loanId: loanAccNo,
        status: finalStatus,
        paid: numAmount,
        waiver: numWaiver,
        interestSaved: numInterestSaved
      });

      await pool.query(`
        INSERT INTO api_logs (
          request_id, module_stage, api_category, api_name, service_provider,
          user_id, lead_id, caller_name, status, request_payload, response_payload, created_at
        ) VALUES (?, 'ACCOUNTANT', 'REPAYMENT', 'Record Manual Offline Payment', 'Internal Admin Treasury', ?, ?, ?, 'SUCCESS', ?, ?, NOW())
      `, [
        `REQ-OFFLINE-${Date.now()}`,
        userId || 1,
        numericLeadId ? `FL-LEAD-${numericLeadId}` : loanAccNo,
        officerName,
        apiReqPayload,
        apiResPayload
      ]);
    } catch (e) {
      console.warn('[Accountant Model] insert api_logs error:', e.message);
    }

    // 8. Insert into panel_logs table
    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, created_at)
        VALUES (?, 'ACCOUNTANT', ?, ?, ?, NOW())
      `, [
        numericLeadId || 0,
        officerName,
        isClosed ? 'EARLY_REPAYMENT_LOAN_CLOSED' : 'MANUAL_REPAYMENT_RECORDED',
        `Offline Repayment of ₹${numAmount} (Waiver: ₹${numWaiver}) recorded via ${paymentMode}. UTR/Ref: ${finalRef}. Status: ${finalStatus}. ${closingNote}`
      ]);
    } catch (e) {
      console.warn('[Accountant Model] insert panel_logs error:', e.message);
    }

    // 9. Update leads table if loan is closed
    if (numericLeadId && isClosed) {
      try {
        await pool.query(`
          UPDATE leads 
          SET status = 'CLOSED', 
              current_stage = 'CLOSED', 
              updated_at = NOW() 
          WHERE id = ?
        `, [numericLeadId]);
      } catch (e) {
        console.warn('[Accountant Model] update leads error:', e.message);
      }
    }

    return {
      success: true,
      loanId: loanAccNo,
      repaymentId,
      amount: numAmount,
      waiverAmount: numWaiver,
      interestAccrued: numInterestAccrued,
      interestSaved: numInterestSaved,
      loanStatus: finalStatus,
      settlementType,
      bankReference: finalRef,
      newOutstanding: 0,
      newPaid: numAmount
    };
  },

  /**
   * Get Accounting Personnel
   */
  async getPersonnel(branchId = null) {
    let query = `
      SELECT 
        id,
        name,
        email,
        phone as username,
        role,
        status,
        created_at
      FROM panel_users
      WHERE (role IN ('ACCOUNTANT', 'ACCOUNTS', 'OPERATIONS', 'TREASURY')
         OR (email LIKE '%account%' AND role NOT IN ('ADMIN', 'CREDIT', 'FCU', 'TELECALLER', 'DSA', 'COLLECTION', 'COLLECTION_MANAGEMENT', 'COLLECTION_TEAM')))
    `;
    const params = [];
    if (branchId) {
      query += ` AND (branch_id = ? OR branch_manager_id = (SELECT manager_id FROM branches WHERE id = ? LIMIT 1))`;
      params.push(Number(branchId), Number(branchId));
    }
    query += ` ORDER BY id ASC`;
    const [officers] = await pool.query(query, params);

    return officers.map(o => ({
      id: o.id,
      name: o.name || 'Accounts Officer',
      email: o.email || '—',
      username: o.username || o.email || `EMP-${o.id}`,
      role: 'Treasury & Accounts Officer',
      status: o.status || 'ACTIVE',
      createdAt: safeFormatDate(o.created_at)
    }));
  }
};

export default accountantModel;
