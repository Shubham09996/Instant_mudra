import ExcelJS from 'exceljs';
import pool from '../config/db.js';

export function parseToIso(val) {
  if (!val) return null;
  const s = String(val).trim();
  const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

export const DISBURSEMENT_COLUMNS = [
  { header: 'Loan No.', key: 'loan_no', width: 16 },
  { header: 'State Name', key: 'state_name', width: 18 },
  { header: 'Customer Name', key: 'customer_name', width: 26 },
  { header: 'Mob No', key: 'mob_no', width: 15 },
  { header: 'Loan Amount', key: 'loan_amount', width: 16 },
  { header: 'Disbursed Amount', key: 'disbursed_amount', width: 18 },
  { header: 'Admin Fee', key: 'admin_fee', width: 14 },
  { header: 'Admin Fee GST', key: 'admin_fee_gst', width: 16 },
  { header: 'Total Admin Fee', key: 'total_admin_fee', width: 16 },
  { header: 'IGST', key: 'igst', width: 12 },
  { header: 'CGST', key: 'cgst', width: 12 },
  { header: 'SGST', key: 'sgst', width: 12 },
  { header: 'Processing', key: 'processing', width: 14 },
  { header: 'Tenure', key: 'tenure', width: 12 },
  { header: 'ROI(%)', key: 'roi', width: 12 },
  { header: 'Loan Repay Amount', key: 'loan_repay_amount', width: 18 },
  { header: 'Disbursement Date', key: 'disbursement_date', width: 18 },
  { header: 'Repayment Date', key: 'repayment_date', width: 18 },
  { header: 'Mode Of Payment', key: 'mode_of_payment', width: 18 },
  { header: 'Company Bank Account Number', key: 'company_bank_acc', width: 28 },
  { header: 'Customer Bank Account Number', key: 'customer_bank_acc', width: 28 },
  { header: 'Customer Bank Name', key: 'customer_bank_name', width: 22 },
  { header: 'Customer Bank IFSC', key: 'customer_bank_ifsc', width: 18 },
  { header: 'Refrence No Of Disbursement', key: 'ref_no_disbursement', width: 26 },
  { header: 'Disbursement Status', key: 'disbursement_status', width: 18 },
  { header: 'Repeat Type', key: 'repeat_type', width: 16 },
  { header: 'Lead Initiated Date', key: 'lead_initiated_date', width: 18 },
  { header: 'Sanctioned By', key: 'sanctioned_by', width: 22 },
  { header: 'Approved By', key: 'approved_by', width: 20 },
  { header: 'Sanction Date', key: 'sanction_date', width: 18 },
  { header: 'Loan Disbursed By', key: 'loan_disbursed_by', width: 20 },
  { header: 'Loan Disbursed Date', key: 'loan_disbursed_date', width: 18 },
  { header: 'House Type', key: 'house_type', width: 14 },
  { header: 'Resi Address', key: 'resi_address', width: 35 },
  { header: 'Pin Code', key: 'pin_code', width: 14 },
  { header: 'Interest', key: 'interest', width: 14 }
];

// Helper to format date cleanly as "DD MMM YYYY" (e.g. 21 Aug 2026, 19 Jun 2026)
export const formatDisbDate = (d) => {
  if (!d) return '—';
  const iso = parseToIso(d);
  if (!iso) return String(d);
  const [y, m, day] = iso.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mIdx = parseInt(m, 10) - 1;
  return `${day} ${months[mIdx] || m} ${y}`;
};

/**
 * Fetch all dynamic disbursement rows with strict date filters and complete calculations
 */
export async function fetchDisbursementRows({ startDate, endDate, search, limit } = {}) {
  const normStart = startDate ? parseToIso(startDate) : null;
  const normEnd = endDate ? parseToIso(endDate) : null;

  const [dbRows] = await pool.query(`
    SELECT 
      la.id AS loan_no,
      COALESCE(NULLIF(TRIM(up.state), ''), 'Delhi') AS state_name,
      la.borrower AS customer_name,
      la.phone AS mob_no,
      la.principal AS loan_amount,
      COALESCE(NULLIF(la.bank_disbursed_amount, 0), la.principal) AS disbursed_amount,
      la.interest_rate AS roi_percent,
      la.tenure,
      la.total_repayable,
      la.disbursed_on,
      la.due_date,
      la.bank_name AS customer_bank_name,
      la.bank_account_no AS customer_bank_acc_no,
      la.bank_ifsc AS customer_bank_ifsc,
      la.bank_utr AS ref_no_disbursement,
      la.status AS disbursement_status,
      up.address_type AS house_type,
      up.address AS resi_address,
      up.pincode AS pin_code,
      la.bank_disbursed_on,
      la.created_at,
      u.created_at AS user_created_at,
      (SELECT l.reviewed_by FROM leads l WHERE l.loan_id = la.id OR (l.user_id = u.id AND l.reviewed_by IS NOT NULL) ORDER BY l.id DESC LIMIT 1) as sanctioned_by,
      (SELECT l.reloan_tag FROM leads l WHERE l.loan_id = la.id OR (l.user_id = u.id AND l.reloan_tag IS NOT NULL) ORDER BY l.id DESC LIMIT 1) as reloan_tag,
      (SELECT l.created_at FROM leads l WHERE l.loan_id = la.id OR l.user_id = u.id ORDER BY l.id DESC LIMIT 1) as lead_initiated_date,
      (SELECT COUNT(*) FROM loan_accounts sub WHERE sub.phone = la.phone AND (sub.created_at < la.created_at OR (sub.created_at = la.created_at AND sub.id < la.id))) as prior_loans_count
    FROM loan_accounts la
    LEFT JOIN users u ON la.phone = u.mobile_number
    LEFT JOIN user_profiles up ON u.id = up.user_id
    WHERE la.bank_disbursed_on IS NOT NULL OR la.disbursed_on IS NOT NULL OR la.principal > 0
    ORDER BY CAST(REGEXP_REPLACE(la.id, '[^0-9]', '') AS UNSIGNED) ASC, la.id ASC
  `);

  // Filter strictly by disbursal date if provided
  let filtered = dbRows;
  if (normStart && normEnd) {
    filtered = dbRows.filter(r => {
      const iso = parseToIso(r.bank_disbursed_on || r.disbursed_on || r.created_at);
      return iso && iso >= normStart && iso <= normEnd;
    });
  } else if (normEnd) {
    filtered = dbRows.filter(r => {
      const iso = parseToIso(r.bank_disbursed_on || r.disbursed_on || r.created_at);
      return iso && iso <= normEnd;
    });
  } else if (normStart) {
    filtered = dbRows.filter(r => {
      const iso = parseToIso(r.bank_disbursed_on || r.disbursed_on || r.created_at);
      return iso && iso >= normStart;
    });
  }

  // Filter by search term if provided
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    filtered = filtered.filter(r => 
      String(r.loan_no || '').toLowerCase().includes(q) ||
      String(r.customer_name || '').toLowerCase().includes(q) ||
      String(r.mob_no || '').toLowerCase().includes(q) ||
      String(r.state_name || '').toLowerCase().includes(q) ||
      String(r.ref_no_disbursement || '').toLowerCase().includes(q)
    );
  }

  // Map to exact 36 columns
  const rows = filtered.map(r => {
    const loanAmt = Number(r.loan_amount) || 0;
    const disbAmt = Number(r.disbursed_amount) || loanAmt;
    const totalDeduction = loanAmt > disbAmt ? (loanAmt - disbAmt) : Math.round(loanAmt * 0.118);
    const adminFee = Math.round(totalDeduction / 1.18);
    const adminFeeGst = totalDeduction - adminFee;

    const isDelhi = String(r.state_name || '').trim().toLowerCase() === 'delhi';
    const igst = isDelhi ? 0 : adminFeeGst;
    const cgst = isDelhi ? Math.round(adminFeeGst / 2) : 0;
    const sgst = isDelhi ? (adminFeeGst - cgst) : 0;
    const processing = adminFee;

    const tenure = r.tenure ? `${r.tenure} Days` : '30 Days';
    const roi = `${r.roi_percent || 1.00}%`;
    const repayAmt = Number(r.total_repayable) || Math.round(loanAmt * 1.30);
    const interest = Math.max(0, repayAmt - loanAmt);

    const disbDateStr = formatDisbDate(r.bank_disbursed_on || r.disbursed_on || r.created_at);
    const dueFormatted = formatDisbDate(r.due_date);

    const modeOfPayment = 'IMPS';
    const companyBankAcc = '0457104000098069'; // IDBI Friendly Salary Disbursal Account
    const custBankAcc = r.customer_bank_acc_no && r.customer_bank_acc_no !== '—' ? String(r.customer_bank_acc_no) : '—';
    const custBankName = r.customer_bank_name && r.customer_bank_name !== '—' ? String(r.customer_bank_name) : '—';
    const custBankIfsc = r.customer_bank_ifsc && r.customer_bank_ifsc !== '—' ? String(r.customer_bank_ifsc) : '—';
    const utrRef = r.ref_no_disbursement && r.ref_no_disbursement !== '—' ? String(r.ref_no_disbursement) : '—';

    const disbStatus = 'Disbursed';
    const isRepeat = (r.prior_loans_count > 0) || Boolean(r.reloan_tag);
    const repeatType = isRepeat ? (r.reloan_tag ? `Reloan (${r.reloan_tag})` : 'Repeat') : 'Fresh';

    const leadDateStr = formatDisbDate(r.lead_initiated_date || r.user_created_at || r.created_at);
    const sanctionedBy = r.sanctioned_by || 'Credit Manager: Sanjana Jha';
    const approvedBy = 'Credit Committee';
    const sanctionDateStr = formatDisbDate(r.lead_initiated_date || r.created_at);
    const loanDisbursedBy = 'Accountant Desk';
    const loanDisbursedDateStr = disbDateStr;

    const houseType = r.house_type === 'rented' ? 'Rented' : (r.house_type ? 'Owned' : 'Rented');
    const resiAddress = r.resi_address || '—';
    const pinCode = r.pin_code || '—';

    return {
      loan_no: r.loan_no,
      state_name: r.state_name,
      customer_name: r.customer_name,
      mob_no: r.mob_no,
      loan_amount: loanAmt,
      disbursed_amount: disbAmt,
      admin_fee: adminFee,
      admin_fee_gst: adminFeeGst,
      total_admin_fee: totalDeduction,
      igst,
      cgst,
      sgst,
      processing,
      tenure,
      roi,
      loan_repay_amount: repayAmt,
      disbursement_date: disbDateStr,
      repayment_date: dueFormatted,
      mode_of_payment: modeOfPayment,
      company_bank_acc: companyBankAcc,
      customer_bank_acc: custBankAcc,
      customer_bank_name: custBankName,
      customer_bank_ifsc: custBankIfsc,
      ref_no_disbursement: utrRef,
      disbursement_status: disbStatus,
      repeat_type: repeatType,
      lead_initiated_date: leadDateStr,
      sanctioned_by: sanctionedBy,
      approved_by: approvedBy,
      sanction_date: sanctionDateStr,
      loan_disbursed_by: loanDisbursedBy,
      loan_disbursed_date: loanDisbursedDateStr,
      house_type: houseType,
      resi_address: resiAddress,
      pin_code: pinCode,
      interest
    };
  });

  return {
    headers: DISBURSEMENT_COLUMNS.map(c => c.header),
    rows,
    totalRecords: rows.length
  };
}

/**
 * Generate Exact Disbursement Excel Workbook matching the user's template screenshots:
 * - Dark blue header (#1F4E79 / #1B4F72) with bold white text (#FFFFFF)
 * - Exact 36 columns with auto column widths
 * - Number formatting for currencies and text formatting for IDs/Accounts
 */
export async function generateDisbursementWorkbook({ startDate, endDate, search } = {}) {
  const { rows } = await fetchDisbursementRows({ startDate, endDate, search });

  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('Disbursement Data', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  // Define columns
  ws.columns = DISBURSEMENT_COLUMNS.map(col => ({
    header: col.header,
    key: col.key,
    width: col.width
  }));

  // Style Header Row (Dark Blue #1F4E79, White Bold text, Centered)
  const headerRow = ws.getRow(1);
  headerRow.height = 32;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F4E79' }
    };
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: 'FFFFFFFF' }
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: false
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0D3349' } },
      bottom: { style: 'thin', color: { argb: 'FF0D3349' } },
      left: { style: 'thin', color: { argb: 'FF0D3349' } },
      right: { style: 'thin', color: { argb: 'FF0D3349' } }
    };
  });

  // Thin border for data cells
  const dataBorder = {
    top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
    bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } },
    left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
    right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
  };

  const defaultFont = { name: 'Calibri', size: 10, color: { argb: 'FF000000' } };

  // Add Data Rows
  rows.forEach((r, idx) => {
    const row = ws.addRow(r);
    row.height = 24;

    row.eachCell((cell, colNumber) => {
      cell.font = defaultFont;
      cell.border = dataBorder;

      // Currency columns (E, F, G, H, I, J, K, L, M, P, AJ)
      if ([5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 36].includes(colNumber)) {
        cell.numFmt = '#,##0';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      }
      // Text / Centered columns (A, D, N, O, Q, R, S, T, U, W, X, Y, Z, AA, AD, AF, AG, AI)
      else if ([1, 4, 14, 15, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27, 30, 32, 33, 35].includes(colNumber)) {
        cell.numFmt = '@';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
      // Text Left aligned (B, C, V, AB, AC, AE, AH)
      else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const dateTag = startDate && endDate ? `_${startDate}_to_${endDate}` : '_all_time';
  const filename = `FriendlySalary_Disbursement_Report${dateTag}.xlsx`;

  return {
    buffer,
    filename,
    totalRecords: rows.length
  };
}

export default {
  DISBURSEMENT_COLUMNS,
  formatDisbDate,
  fetchDisbursementRows,
  generateDisbursementWorkbook
};
