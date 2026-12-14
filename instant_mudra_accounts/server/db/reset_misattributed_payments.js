const { pool } = require('../config/db');

async function resetMisattributedPayments() {
  try {
    const [res] = await pool.query(`
      UPDATE loan_accounts
      SET total_paid = 0.00,
          outstanding = total_repayable,
          status = 'Active',
          updated_at = NOW()
      WHERE id IN ('LN-1333', 'LN-1766', 'LN-3993');
    `);
    console.log(`✅ Reset ${res.affectedRows} loans in loan_accounts to total_paid = 0.00, outstanding = total_repayable.`);

    const [rows] = await pool.query(`
      SELECT id, borrower, phone, principal, total_repayable, total_paid, outstanding, status, disbursed_on
      FROM loan_accounts
      WHERE id IN ('LN-1333', 'LN-1766', 'LN-3993');
    `);
    console.log('\n=== VERIFIED STATE IN loan_accounts ===');
    console.table(rows);
  } catch (err) {
    console.error('❌ Error resetting loans:', err.message);
  } finally {
    process.exit(0);
  }
}

resetMisattributedPayments();
