const { pool } = require('../config/db');

async function clearPennyDropUtrs() {
  try {
    const [res] = await pool.query(
      "UPDATE bank_details SET utr_number = NULL WHERE utr_number LIKE '1788%' OR user_id IN (216, 260, 261, 266, 269, 276);"
    );
    console.log(`✅ Cleared UTR for ${res.affectedRows} row(s) in bank_details.`);

    const [check] = await pool.query(
      "SELECT user_id, bank_name, utr_number FROM bank_details WHERE user_id IN (216, 260, 261, 266, 269, 276);"
    );
    console.log('\n=== VERIFIED STATE IN bank_details ===');
    console.table(check);
  } catch (err) {
    console.error('❌ Error clearing UTRs:', err.message);
  } finally {
    process.exit(0);
  }
}

clearPennyDropUtrs();
