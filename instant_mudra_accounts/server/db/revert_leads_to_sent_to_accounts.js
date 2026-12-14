const { pool } = require('c:/Users/piyus/Downloads/fundlelo account panel/server/config/db');

async function revertLeadsToSentToAccounts() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    console.log('1. Reverting leads 3 and 355 to SENT_TO_ACCOUNT in leads table...');
    await connection.query(`
      UPDATE leads
      SET status = 'SENT_TO_ACCOUNT',
          current_stage = 'ACCOUNTS',
          loan_id = 'LN-LEAD-858101',
          updated_at = NOW()
      WHERE id = 3 OR lead_number = 'LEAD-858101';
    `);

    await connection.query(`
      UPDATE leads
      SET status = 'SENT_TO_ACCOUNT',
          current_stage = 'ACCOUNTS',
          loan_id = 'LN-LEAD-200071',
          updated_at = NOW()
      WHERE id = 355 OR lead_number = 'LEAD-200071';
    `);

    console.log('2. Removing test cam_details row (id: 130, lead_id: 9999)...');
    await connection.query(`DELETE FROM cam_details WHERE id = 130 AND lead_id = '9999'`);

    console.log('3. Removing premature disbursements for user_id 3 and 355...');
    await connection.query(`DELETE FROM disbursements WHERE user_id IN (3, 355)`);

    console.log('4. Removing loans entries for lead_id 3 and 355...');
    await connection.query(`DELETE FROM loans WHERE lead_id IN (3, 355) OR user_id IN (3, 355)`);

    await connection.query(`
      VALUES (3, 'PENDING', 'PENDING', 'PENDING', 0, NOW(), NOW())
          `);
    await connection.query(`
      VALUES (355, 'PENDING', 'PENDING', 'PENDING', 0, NOW(), NOW())
          `);

    await connection.commit();
    console.log('SUCCESS: All 3 leads reverted to SENT_TO_ACCOUNT stage successfully!');
    process.exit(0);
  } catch (err) {
    await connection.rollback();
    console.error('Error during revert:', err);
    process.exit(1);
  } finally {
    connection.release();
  }
}

revertLeadsToSentToAccounts();
