const { pool } = require('../config/db');

function normalizeBaseLoanKey(val) {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/^(?:LN-|LEAD-)+/i, '')
    .replace(/-R\d+$/i, '');
}

const PaymentModel = {
  /**
   * Retrieve all paid payment records across all repayment sources (loan_repayments, payments, payment_records)
   */
  async getPaidPayments() {
    try {
      // High-Performance Parallel Queries: Fetch payments from all 3 tables + loan alias lookup simultaneously
      const [
        [lrRows],
        [prRows],
        [pRows],
        [loanAccountRows],
        [loanLookupRows],
      ] = await Promise.all([
        pool.query(`
          SELECT 
            lr.id,
            lr.loan_id,
            lr.amount,
            lr.payment_method AS method,
            COALESCE(NULLIF(TRIM(lr.bank_reference), ''), NULLIF(TRIM(lr.razorpay_payment_id), ''), NULLIF(TRIM(lr.cf_payment_id), ''), NULLIF(TRIM(lr.order_id), ''), CONCAT('REC-', lr.id)) AS reference_id,
            lr.status,
            COALESCE(lr.payment_time, lr.created_at) AS created_at
          FROM loan_repayments lr
          WHERE UPPER(TRIM(lr.status)) IN ('SUCCESS', 'PAID', 'VERIFIED')
          ORDER BY COALESCE(lr.payment_time, lr.created_at) DESC, lr.id DESC
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            pr.id,
            pr.loan_id,
            pr.amount,
            pr.method,
            pr.reference_id,
            pr.status,
            pr.created_at,
            pr.date_str
          FROM payment_records pr
          WHERE UPPER(TRIM(pr.status)) IN ('PAID', 'VERIFIED', 'SUCCESS')
          ORDER BY pr.created_at DESC, pr.id DESC
        `).catch(() => [[]]),
        pool.query(`
          SELECT 
            p.id,
            COALESCE(l.loan_account_number, CAST(p.loan_id AS CHAR)) AS loan_id,
            p.amount,
            p.payment_method AS method,
            p.transaction_reference AS reference_id,
            p.status,
            COALESCE(p.payment_date, p.created_at) AS created_at
          FROM payments p
          LEFT JOIN loans l ON p.loan_id = l.id
          WHERE UPPER(TRIM(p.status)) IN ('SUCCESS', 'PAID', 'VERIFIED')
          ORDER BY COALESCE(p.payment_date, p.created_at) DESC, p.id DESC
        `).catch(() => [[]]),
        pool.query('SELECT id, borrower FROM loan_accounts').catch(() => [[]]),
        pool.query('SELECT id, loan_account_number FROM loans').catch(() => [[]]),
      ]);

      // Map numeric loans.id -> loan_account_number (so payment_records.loan_id='106' resolves cleanly)
      const numericLoanIdToAcc = new Map();
      (loanLookupRows || []).forEach((l) => {
        if (l.id != null && l.loan_account_number) {
          numericLoanIdToAcc.set(String(l.id).trim(), String(l.loan_account_number).trim());
        }
      });

      // Build borrower lookup across exact loan_account id and normalized base key
      const borrowerByExactId = new Map();
      const borrowerByBaseKey = new Map();
      (loanAccountRows || []).forEach((b) => {
        if (!b.id) return;
        const exact = String(b.id).trim().toUpperCase();
        const base = normalizeBaseLoanKey(exact);
        if (b.borrower) {
          borrowerByExactId.set(exact, b.borrower);
          if (base && !borrowerByBaseKey.has(base)) borrowerByBaseKey.set(base, b.borrower);
        }
      });

      const resolveCanonicalLoanAndBorrower = (rawLoanId) => {
        const raw = String(rawLoanId || '').trim();
        const mapped = numericLoanIdToAcc.get(raw) || raw;
        const exactUpper = mapped.toUpperCase();
        const base = normalizeBaseLoanKey(exactUpper);
        const borrower =
          borrowerByExactId.get(exactUpper) ||
          borrowerByExactId.get(`LN-${exactUpper}`) ||
          (base && borrowerByBaseKey.get(base)) ||
          'Borrower';
        return { loanId: mapped, base, borrower };
      };

      const seenRefs = new Set();
      const seenFallback = new Set();
      const combined = [];

      const addRow = (row) => {
        const { loanId, base, borrower } = resolveCanonicalLoanAndBorrower(row.loan_id);
        const ref = String(row.reference_id || '').trim();
        const amt = Number(row.amount || 0);
        const dateStr = row.date_str || (row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '');

        // Deduplicate mirrored rows across loan_repayments / payment_records / payments
        const isUniqueTxnRef = Boolean(ref && ref.length >= 4 && !/^REC-\d+$/i.test(ref));
        if (isUniqueTxnRef) {
          const refKey = `${ref.toLowerCase()}_${amt}`;
          if (seenRefs.has(refKey)) return;
          seenRefs.add(refKey);
        } else {
          const fbKey = `${base || loanId.toLowerCase()}_${ref.toLowerCase()}_${dateStr}_${amt}`;
          if (seenFallback.has(fbKey)) return;
          seenFallback.add(fbKey);
        }

        combined.push({
          id: row.id,
          loan_id: loanId,
          loanId: loanId,
          amount: amt,
          method: row.method || 'Online Payment',
          reference_id: ref || `REC-${row.id}`,
          status: 'Paid',
          created_at: row.created_at || new Date(),
          date_str: dateStr,
          borrower: borrower,
        });
      };

      // Priority order: loan_repayments (has exact Fresh/Reloan loan_id like LN-LEAD-918560-R1) -> payment_records -> payments
      (lrRows || []).forEach(addRow);
      (prRows || []).forEach(addRow);
      (pRows || []).forEach(addRow);

      return combined;
    } catch (err) {
      console.warn('PaymentModel.getPaidPayments warning:', err.message);
      return [];
    }
  },

  /**
   * Retrieve payments by loan ID
   */
  async getPaymentsByLoanId(loanId) {
    try {
      const all = await this.getPaidPayments();
      const cleanTarget = String(loanId || '').replace(/^LN-/i, '').trim().toLowerCase();
      return all.filter((p) => {
        const cleanP = String(p.loan_id || '').replace(/^LN-/i, '').trim().toLowerCase();
        return cleanP === cleanTarget || cleanP === String(loanId).trim().toLowerCase();
      });
    } catch (err) {
      console.warn('PaymentModel.getPaymentsByLoanId warning:', err.message);
      return [];
    }
  },

  /**
   * Retrieve structured payments ledger for dashboard and frontend consumption
   */
  async getPaymentsLedger() {
    try {
      const paidPayments = await this.getPaidPayments();
      return paidPayments.map((row) => {
        const dateObj = row.created_at ? new Date(row.created_at) : new Date();
        const day = dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const time = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        const formattedTime = `${day}, ${time}`;

        const ref = row.reference_id || `REC-${dateObj.getFullYear()}-${String(row.loan_id || '').replace(/\D/g, '') || row.id}`;

        return {
          id: row.id,
          loanId: row.loan_id,
          rec: ref,
          name: row.borrower || 'Borrower',
          amount: Number(row.amount) || 0,
          mode: row.method || 'Online Payment',
          time: formattedTime,
          status: 'Verified',
        };
      });
    } catch (err) {
      console.warn('PaymentModel.getPaymentsLedger warning:', err.message);
      return [];
    }
  },
};

module.exports = PaymentModel;
